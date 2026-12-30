import {
  hasJdsConfig,
  poolDefaults,
  poolToml,
  removeObsoleteResponderFields,
  withJdsEnabled,
  withRewardScript,
} from '../fileModels/poolToml'
import { i18n } from '../i18n'
import { requireConfigureReplayId } from '../init/taskRequireConfigure'
import { sdk } from '../sdk'
import { storeJson } from '../fileModels/storeJson'
import {
  bitcoinNetworks,
  defaultBitcoinNetwork,
  rewardAddressFromScript,
  type BitcoinNetwork,
} from '../utils'

const { InputSpec, Value } = sdk

export const inputSpec = InputSpec.of({
  coinbaseRewardAddress: Value.text({
    name: i18n('Pool Payout Address'),
    description: i18n(
      'Bitcoin address on the selected network that receives a block when the miner who found it did not name a payout address of its own, and the pool share of any donation.',
    ),
    required: true,
    default: null,
    patterns: [
      {
        // Either network's form; the save checks it against the selected network.
        regex: Object.values(bitcoinNetworks)
          .map(({ addressPattern }) => addressPattern.source)
          .join('|'),
        description: i18n('Must be a Bitcoin address on the selected network.'),
      },
    ],
  }),
  bitcoinNetwork: Value.select({
    name: i18n('Bitcoin Network'),
    description: i18n(
      'The network your Bitcoin node runs on.\n- Mainnet: the real Bitcoin network, using the Bitcoin service\n- Testnet4: the public test network, whose coins have no value, using the separate Bitcoin (testnet4) service',
    ),
    default: defaultBitcoinNetwork,
    values: {
      mainnet: i18n('Mainnet'),
      testnet4: i18n('Testnet4'),
    } satisfies Record<BitcoinNetwork, string>,
  }),
  poolSignature: Value.text({
    name: i18n('Pool Signature'),
    description: i18n('Short label embedded in the blocks this pool mines.'),
    required: true,
    default: poolDefaults.pool_signature,
    maxLength: 32,
  }),
  sharesPerMinute: Value.number({
    name: i18n('Shares Per Minute'),
    description: i18n(
      'Target share submission rate per miner; the pool adjusts difficulty to hold it.',
    ),
    required: true,
    default: poolDefaults.shares_per_minute,
    integer: false,
    min: 1,
  }),
  maxPastJobs: Value.number({
    name: i18n('Past Jobs Per Channel'),
    description: i18n(
      'Leave blank for the upstream default. Increase to retain more jobs for late shares, using more memory. Avoid lowering retention when serving job-declaration clients.',
    ),
    required: false,
    default: null,
    integer: true,
    min: 1,
    max: Number.MAX_SAFE_INTEGER,
  }),
  jdsEnabled: Value.toggle({
    name: i18n('Job Declaration Server'),
    description: i18n(
      'Accept block templates that miners build from their own node. Turning it off removes the Job Declaration Server interface.',
    ),
    default: true,
  }),
})

type Config = typeof inputSpec._TYPE

export function toPoolSettings(
  input: Pick<Config, 'poolSignature' | 'sharesPerMinute' | 'maxPastJobs'> & {
    coinbaseRewardAddress: string | null
  },
) {
  return {
    coinbase_reward_script: input.coinbaseRewardAddress
      ? `addr(${input.coinbaseRewardAddress})`
      : poolDefaults.coinbase_reward_script,
    pool_signature: input.poolSignature,
    shares_per_minute: input.sharesPerMinute,
    max_past_jobs: input.maxPastJobs ?? undefined,
  }
}

export const configure = sdk.Action.withInput(
  'configure',

  async ({ effects }) => ({
    name: i18n('Configure'),
    description: i18n('Set the payout address, network, and pool settings.'),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const p = await poolToml.read().once()
    return {
      coinbaseRewardAddress:
        rewardAddressFromScript(p?.coinbase_reward_script) || undefined,
      bitcoinNetwork:
        (await storeJson.read((s) => s.bitcoinNetwork).once()) ?? undefined,
      poolSignature: p?.pool_signature,
      sharesPerMinute: p?.shares_per_minute,
      maxPastJobs: p ? (p.max_past_jobs ?? null) : undefined,
      jdsEnabled: p ? hasJdsConfig(p) : undefined,
    }
  },

  async ({ effects, input }) => {
    if (
      !bitcoinNetworks[input.bitcoinNetwork].addressPattern.test(
        input.coinbaseRewardAddress,
      )
    ) {
      throw new Error(
        i18n('Must be a Bitcoin address on the selected network.'),
      )
    }
    const { coinbase_reward_script: rewardScript, ...settings } =
      toPoolSettings(input)
    await poolToml.update(effects, (config) => {
      const next = withJdsEnabled(
        withRewardScript(
          { ...(config ?? poolDefaults), ...settings },
          rewardScript,
        ),
        input.jdsEnabled,
      )
      removeObsoleteResponderFields(next)
      return next
    })
    await storeJson.merge(effects, { bitcoinNetwork: input.bitcoinNetwork })
    await sdk.action.clearTask(effects, requireConfigureReplayId)
  },
)
