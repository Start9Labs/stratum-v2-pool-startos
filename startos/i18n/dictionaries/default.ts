export const DEFAULT_LANG = 'en_US'

const dict = {
  // interfaces.ts
  Pool: 0,
  'Point Stratum V2 miners, translators, and JD clients here.': 1,
  'Monitoring API': 2,
  'Read-only HTTP API exposing connected miners, channels, and hashrate.': 3,
  'Job Declaration Server': 4,
  'Point JD clients here to declare their own block templates.': 5,

  // main.ts
  'Pool Server': 10,
  'The pool is serving work': 11,
  'The pool is not serving work': 12,
  'The Job Declaration Server is ready': 13,
  'The Job Declaration Server is not ready': 14,

  // dependencies.ts
  'The pool reads block templates from Bitcoin over its IPC socket.': 20,

  // init/taskRequireConfigure.ts
  'Set the pool payout address before starting.': 30,

  // actions/configure.ts
  Configure: 40,
  'Set the payout address, network, and pool settings.': 41,
  'Pool Payout Address': 42,
  'Bitcoin address on the selected network that receives a block when the miner who found it did not name a payout address of its own, and the pool share of any donation.': 43,
  'Must be a Bitcoin address on the selected network.': 44,
  'Pool Signature': 45,
  'Short label embedded in the blocks this pool mines.': 46,
  'Shares Per Minute': 53,
  'Target share submission rate per miner; the pool adjusts difficulty to hold it.': 54,
  'Accept block templates that miners build from their own node. Turning it off removes the Job Declaration Server interface.': 55,

  // actions/connectionInfo.ts
  'Connection Info': 60,
  'Show the authority public key and addresses miners need to connect to this pool.': 61,
  'The pool has no authority keypair.': 62,
  'Give these to anyone pointing a Stratum V2 miner, translator, or JD client at this pool.': 63,
  'Authority Public Key': 64,
  'Miners verify the pool against this key; it changes only when the key is rotated.': 65,
  'Host and port for miners, translators, and JD clients.': 66,
  'Host and port for JD clients declaring their own templates.': 67,
  Address: 68,

  // actions/rotateAuthorityKey.ts
  'Rotate Authority Key': 70,
  'Generate a new authority keypair. Every miner must be given the new public key before it can connect again.': 71,
  'Miners that still hold the old public key will be refused until they update it.': 72,
  'Authority Key Rotated': 73,
  'Update every miner with the new public key.': 74,
  'Waiting for a block template from Bitcoin': 75,
  'Past Jobs Per Channel': 76,
  'Leave blank for the upstream default. Increase to retain more jobs for late shares, using more memory. Avoid lowering retention when serving job-declaration clients.': 77,

  // main.ts: the Bitcoin health check
  Bitcoin: 78,
  'Bitcoin is ready': 79,
  'Install Bitcoin.': 80,
  'Update Bitcoin to a version with IPC support.': 81,
  'Start Bitcoin.': 82,
  "Complete Bitcoin's task to enable IPC.": 83,
  'Waiting for Bitcoin to be ready.': 84,
  'Run Configure and enter a payout address for the selected Bitcoin network.': 85,
  'Run Configure to fix the payout setting in pool.toml.': 86,
  'Bitcoin Network': 47,
  'The network your Bitcoin node runs on.\n- Mainnet: the real Bitcoin network, using the Bitcoin service\n- Testnet4: the public test network, whose coins have no value, using the separate Bitcoin (testnet4) service': 48,
  Mainnet: 49,
  Testnet4: 50,
  'Add the registry ${url} in System → Registries, then install or update Bitcoin (testnet4): ${v31} or later on 31.x, or ${v32} or later': 87,
} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
