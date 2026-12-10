import type { T } from '@start9labs/start-sdk'
import { ipc } from 'bitcoin-core-startos/startos/actions/ipc'
import { storeJson } from './fileModels/storeJson'
import { i18n } from './i18n'
import { sdk } from './sdk'
import { bitcoinNetworks, type BitcoinNetwork } from './utils'

export const ipcReplayId = (network: BitcoinNetwork) =>
  `${bitcoinNetworks[network].dependencyId}:${ipc.id}`

// Both dependencies accept the same IPC action input.
// A critical task would block the Bitcoin health check.
export const raiseIpcTask = (effects: T.Effects, network: BitcoinNetwork) =>
  sdk.action.createTask(
    effects,
    bitcoinNetworks[network].dependencyId,
    ipc,
    'important',
    {
      replayId: ipcReplayId(network),
      input: {
        kind: 'partial',
        accept: [{ enableIpc: true }],
        set: { enableIpc: true },
      },
      when: { condition: 'input-not-matches', once: false },
      reason: i18n(
        'The pool reads block templates from Bitcoin over its IPC socket.',
      ),
    },
  )

function bitcoinDependency(network: BitcoinNetwork) {
  const { dependencyId, dependency } = bitcoinNetworks[network]
  return sdk.Dependency.optional(dependencyId, {
    ...dependency,
    kind: 'running',
    healthChecks: ['bitcoind'],
    enabled: async ({ effects }) => {
      const selected = await storeJson
        .read((s) => s.bitcoinNetwork)
        .const(effects)
      return selected === network
    },
  }).withInit((effects) => raiseIpcTask(effects, network))
}

export const dependencies = sdk.Dependencies.of()
  .addDependency(bitcoinDependency('mainnet'))
  .addDependency(bitcoinDependency('testnet4'))
