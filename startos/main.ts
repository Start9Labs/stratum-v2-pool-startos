import { manifest as bitcoinManifest } from 'bitcoin-core-startos/startos/manifest'
import type { T } from '@start9labs/start-sdk'
import { dependencies, ipcReplayId, raiseIpcTask } from './dependencies'
import { readPoolForStartup } from './fileModels/poolToml'
import { storeJson } from './fileModels/storeJson'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  bitcoindIpcMount,
  bitcoindSocketName,
  bitcoinNetworks,
  jdsPort,
  observePoolStdout,
  bitcoinCoreMajor,
  poolEnv,
  poolPort,
  rewardAddressFromScript,
  type BitcoinNetwork,
} from './utils'

// The testnet4 package shares the mainnet package's `main` volume layout.
type BitcoinManifest = Omit<typeof bitcoinManifest, 'id'> & {
  id: (typeof bitcoinNetworks)[BitcoinNetwork]['dependencyId']
}

async function bitcoinReady(effects: T.Effects, network: BitcoinNetwork) {
  const { dependencyId: id, setup } = bitcoinNetworks[network]
  const deps = await dependencies.check(effects, [id])
  const notReady = (message: string) => ({
    result: 'failure' as const,
    message,
  })
  if (!deps.installedSatisfied(id)) {
    return notReady(setup.install)
  }
  if (!deps.installedVersionSatisfied(id)) {
    return notReady(setup.update)
  }
  if (!deps.runningSatisfied(id)) {
    return notReady(i18n('Start Bitcoin.'))
  }
  const ipcTask = deps.infoFor(id).result.tasks[ipcReplayId(network)]
  if (!ipcTask) {
    // Dismissed: the user must still enable IPC, so put the prompt back.
    await raiseIpcTask(effects, network)
    return notReady(i18n('Waiting for Bitcoin to be ready.'))
  }
  if (ipcTask.active) {
    return notReady(i18n("Complete Bitcoin's task to enable IPC."))
  }
  if (!deps.satisfied(id)) {
    return notReady(i18n('Waiting for Bitcoin to be ready.'))
  }
  return { result: 'success' as const, message: i18n('Bitcoin is ready') }
}

export const main = sdk.setupMain(async ({ effects }) => {
  console.info('Starting Stratum V2 Pool!')

  const store = await storeJson.read().const(effects)
  if (!store?.authorityPublicKey || !store.authoritySecretKey) {
    throw new Error('The pool has no authority keypair.')
  }
  const pool = await readPoolForStartup(effects)
  if (!pool?.rewardScript) {
    throw new Error(
      'Stratum V2 Pool is not configured — run the Configure action.',
    )
  }
  const network = store.bitcoinNetwork
  const { dependencyId, socketLink, addressPattern } = bitcoinNetworks[network]
  const rewardAddress = rewardAddressFromScript(pool.rewardScript)
  if (rewardAddress !== undefined && !addressPattern.test(rewardAddress)) {
    throw new Error(
      i18n(
        'Run Configure and enter a payout address for the selected Bitcoin network.',
      ),
    )
  }

  const sub = sdk.SubContainer.of(
    effects,
    { imageId: 'pool' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.main,
      subpath: null,
      mountpoint: '/data',
      readonly: false,
    }),
    'pool-sub',
  )
  const ipcMount = sdk.Mounts.of().mountDependency<BitcoinManifest>({
    dependencyId,
    volumeId: 'main',
    subpath: 'ipc',
    mountpoint: bitcoindIpcMount,
    readonly: true,
  })

  const poolSettings = {
    authorityPublicKey: store.authorityPublicKey,
    authoritySecretKey: store.authoritySecretKey,
    bitcoinNetwork: network,
    jdsEnabled: pool.jdsEnabled,
  }
  let poolReady = false

  const daemons = sdk.Daemons.of(effects)
    .addHealthCheck('bitcoin', {
      ready: {
        display: i18n('Bitcoin'),
        fn: () => bitcoinReady(effects, network),
      },
      requires: [],
    })
    .addOneshot('link-ipc-socket', {
      subcontainer: sub,
      exec: {
        command: [
          'sh',
          '-c',
          `mkdir -p "$(dirname "${socketLink}")" && ln -sfn "${bitcoindIpcMount}/${bitcoindSocketName}" "${socketLink}"`,
        ],
        user: 'root',
      },
      requires: ['bitcoin'],
    })
    .addDaemon('pool', {
      subcontainer: sub,
      exec: {
        fn: async (subcontainer) => {
          poolReady = false
          // Bitcoin can replace its IPC directory between readiness checks.
          await subcontainer.mount(ipcMount)
          const installed = (
            await dependencies.check(effects, [dependencyId])
          ).infoFor(dependencyId).result.installedVersion
          if (!installed) {
            throw new Error(`No installed Bitcoin version for ${dependencyId}`)
          }
          return {
            command: ['/app/pool_sv2', '-c', '/data/pool.toml'],
            cwd: '/app',
            env: {
              RUST_LOG: 'info',
              ...poolEnv({
                ...poolSettings,
                coreMajor: bitcoinCoreMajor(installed),
              }),
            },
            onStdout: observePoolStdout(() => {
              poolReady = true
            }),
            onStderr: (chunk: Buffer | string) => {
              process.stderr.write(chunk)
            },
          }
        },
      },
      ready: {
        display: i18n('Pool Server'),
        gracePeriod: 30_000,
        fn: async () => {
          const listening = await sdk.healthCheck.checkPortListening(
            effects,
            poolPort,
            {
              successMessage: i18n('The pool is serving work'),
              errorMessage: i18n('The pool is not serving work'),
            },
          )
          if (listening.result !== 'success' || poolReady) return listening
          return {
            result: 'loading',
            message: i18n('Waiting for a block template from Bitcoin'),
          }
        },
      },
      requires: ['link-ipc-socket'],
    })

  return pool.jdsEnabled
    ? daemons.addHealthCheck('jds', {
        ready: {
          display: i18n('Job Declaration Server'),
          gracePeriod: 30_000,
          fn: () =>
            sdk.healthCheck.checkPortListening(effects, jdsPort, {
              successMessage: i18n('The Job Declaration Server is ready'),
              errorMessage: i18n('The Job Declaration Server is not ready'),
            }),
        },
        requires: ['pool'],
      })
    : daemons
})
