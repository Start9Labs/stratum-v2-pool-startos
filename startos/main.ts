import { manifest as bitcoinManifest } from 'bitcoin-core-startos/startos/manifest'
import type { T } from '@start9labs/start-sdk'
import { bitcoinIpcReplayId, dependencies, raiseIpcTask } from './dependencies'
import { readPoolForStartup } from './fileModels/poolToml'
import { storeJson } from './fileModels/storeJson'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  bitcoindIpcMount,
  bitcoindSocketName,
  ipcSocketLink,
  mainnetAddressPattern,
  jdsPort,
  observePoolStdout,
  poolEnv,
  poolPort,
  rewardAddressFromScript,
} from './utils'

async function bitcoinReady(effects: T.Effects) {
  const deps = await dependencies.check(effects, ['bitcoind'])
  const notReady = (message: string) => ({
    result: 'failure' as const,
    message,
  })
  if (!deps.installedSatisfied('bitcoind')) {
    return notReady(i18n('Install Bitcoin.'))
  }
  if (!deps.installedVersionSatisfied('bitcoind')) {
    return notReady(i18n('Update Bitcoin to a version with IPC support.'))
  }
  if (!deps.runningSatisfied('bitcoind')) {
    return notReady(i18n('Start Bitcoin.'))
  }
  const ipcTask = deps.infoFor('bitcoind').result.tasks[bitcoinIpcReplayId]
  if (!ipcTask) {
    // Dismissed: the user must still enable IPC, so put the prompt back.
    await raiseIpcTask(effects)
    return notReady(i18n('Waiting for Bitcoin to be ready.'))
  }
  if (ipcTask.active) {
    return notReady(i18n("Complete Bitcoin's task to enable IPC."))
  }
  if (!deps.satisfied('bitcoind')) {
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
  const rewardAddress = rewardAddressFromScript(pool.rewardScript)
  if (
    rewardAddress !== undefined &&
    !mainnetAddressPattern.test(rewardAddress)
  ) {
    throw new Error(
      i18n('Run Configure and enter a mainnet Bitcoin payout address.'),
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
  const ipcMount = sdk.Mounts.of().mountDependency<typeof bitcoinManifest>({
    dependencyId: 'bitcoind',
    volumeId: 'main',
    subpath: 'ipc',
    mountpoint: bitcoindIpcMount,
    readonly: true,
  })

  const env = {
    RUST_LOG: 'info',
    ...poolEnv({
      authorityPublicKey: store.authorityPublicKey,
      authoritySecretKey: store.authoritySecretKey,
      jdsEnabled: pool.jdsEnabled,
    }),
  }
  let poolReady = false

  const daemons = sdk.Daemons.of(effects)
    .addHealthCheck('bitcoin', {
      ready: { display: i18n('Bitcoin'), fn: () => bitcoinReady(effects) },
      requires: [],
    })
    .addOneshot('link-ipc-socket', {
      subcontainer: sub,
      exec: {
        command: [
          'sh',
          '-c',
          `mkdir -p "$(dirname "${ipcSocketLink}")" && ln -sfn "${bitcoindIpcMount}/${bitcoindSocketName}" "${ipcSocketLink}"`,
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
          return {
            command: ['/app/pool_sv2', '-c', '/data/pool.toml'],
            cwd: '/app',
            env,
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
