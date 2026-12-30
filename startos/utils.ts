import { createHash } from 'crypto'
import { schnorr, secp256k1 } from '@noble/curves/secp256k1.js'
import { createBase58check } from '@scure/base'
import { z } from '@start9labs/start-sdk'
import { i18n } from './i18n'
import { bitcoinDescription, bitcoinTestnetDescription } from './manifest/i18n'

// Downstream listener that translators and JD clients connect to.
export const poolPort = 3333
export const poolHostId = 'pool'
export const poolInterfaceId = 'pool'

// Embedded Job Declaration Server, present only while it is enabled.
export const jdsPort = 3334
export const jdsHostId = 'jds'
export const jdsInterfaceId = 'jds'

// Read-only HTTP monitoring API.
export const monitoringPort = 9090
export const monitoringHostId = 'monitoring'

// SV2 extension 0x0002, Worker-Specific Hashrate Tracking.
export const workerHashrateExtension = 0x0002

// Bitcoin's IPC directory, mounted read-only. It holds `bitcoin-core.sock`,
// but the pool resolves its socket as `${dataDir}/[network/]node.sock`, so
// ipcDataDir holds a symlink under that name rather than being the mount.
export const bitcoindIpcMount = '/mnt/bitcoind-ipc'
export const bitcoindSocketName = 'bitcoin-core.sock'
export const ipcDataDir = '/data/ipc'

export function rewardAddressFromScript(script: string | undefined) {
  const match = script?.match(
    /^addr(?:\(([^()]*)\)|\{([^{}]*)\})(?:#[a-z0-9]{8})?$/,
  )
  return match?.[1] ?? match?.[2]
}

// Bitcoin (testnet4) restored IPC in 31.3:0 and 32.1:3 (remcoros/bitcoind-testnet4-startos#20).
// Its 32.x releases before 32.1:3 lack it.
const testnetIpcVersions = { v31: '31.3:0', v32: '32.1:3' } as const
const testnetIpcRange = `(>=${testnetIpcVersions.v31} && <32.0.0:0) || >=${testnetIpcVersions.v32}`
const testnetSetupMessage = i18n(
  'Add the registry ${url} in System → Registries, then install or update Bitcoin (testnet4): ${v31} or later on 31.x, or ${v32} or later',
  {
    ...testnetIpcVersions,
    url: 'https://registry.testnet4.info',
  },
)

// The pool does not check its payout address's network.
export const bitcoinNetworks = {
  mainnet: {
    dependencyId: 'bitcoind',
    dependency: {
      description: bitcoinDescription,
      metadata: {
        title: 'Bitcoin',
        icon: 'https://raw.githubusercontent.com/Start9Labs/bitcoin-core-startos/feec0b1dae42961a257948fe39b40caf8672fce1/dep-icon.svg',
      },
      versionRange: '>=31.0:12',
    },
    socketLink: `${ipcDataDir}/node.sock`,
    addressPattern:
      /^(?:[13][a-km-zA-HJ-NP-Z1-9]{25,39}|bc1[a-z0-9]{6,90}|BC1[A-Z0-9]{6,90})$/,
    setup: {
      install: i18n('Install Bitcoin.'),
      update: i18n('Update Bitcoin to a version with IPC support.'),
    },
  },
  testnet4: {
    dependencyId: 'bitcoind-testnet',
    dependency: {
      description: bitcoinTestnetDescription,
      metadata: {
        title: 'Bitcoin (testnet4)',
        icon: 'https://raw.githubusercontent.com/remcoros/bitcoind-testnet4-startos/93373ff2cc6808b72e0472893a7dcaa693babcc1/dep-icon.svg',
      },
      versionRange: testnetIpcRange,
    },
    socketLink: `${ipcDataDir}/testnet4/node.sock`,
    addressPattern:
      /^(?:[mn2][a-km-zA-HJ-NP-Z1-9]{25,39}|tb1[a-z0-9]{6,90}|TB1[A-Z0-9]{6,90})$/,
    setup: {
      install: testnetSetupMessage,
      update: testnetSetupMessage,
    },
  },
} as const
export type BitcoinNetwork = keyof typeof bitcoinNetworks
export const defaultBitcoinNetwork: BitcoinNetwork = 'mainnet'

// SRI's key encoding: base58check of the bare 32-byte secret, and of the
// x-only public key behind a little-endian u16 version 1.
const base58check = createBase58check((data: Uint8Array) =>
  createHash('sha256').update(data).digest(),
)

const daySecs = 24 * 60 * 60

/**
 * A new static key and the certificate the authority key signs for it.
 * An expired certificate stops the pool from mining until it is relaunched.
 */
export function issueStaticKey(authoritySecretKey: string) {
  const secret = secp256k1.utils.randomSecretKey()
  const now = Math.floor(Date.now() / 1000)
  // Little-endian u16 version 0, u32 valid_from and u32 not_valid_after.
  const header = Buffer.alloc(10)
  header.writeUInt32LE(now - daySecs, 2)
  header.writeUInt32LE(now + 3650 * daySecs, 6)
  const digest = createHash('sha256')
    .update(header)
    .update(schnorr.getPublicKey(secret))
    .digest()
  const signature = schnorr.sign(digest, base58check.decode(authoritySecretKey))
  return {
    staticPrivateKey: base58check.encode(secret),
    certificate: base58check.encode(Uint8Array.from([...header, ...signature])),
  }
}

export function poolEnv(s: {
  authorityPublicKey: string
  authoritySecretKey: string
  bitcoinNetwork: BitcoinNetwork
  jdsEnabled: boolean
}) {
  const { staticPrivateKey, certificate } = issueStaticKey(s.authoritySecretKey)
  return {
    POOL__LISTEN_ADDRESS: `[::]:${poolPort}`,
    POOL__AUTHORITY_PUBLIC_KEY: s.authorityPublicKey,
    POOL__STATIC_PRIVATE_KEY: staticPrivateKey,
    POOL__CERTIFICATE: certificate,
    POOL__MONITORING_ADDRESS: `0.0.0.0:${monitoringPort}`,
    POOL__TEMPLATE_PROVIDER_TYPE__BITCOINCOREIPC__NETWORK: s.bitcoinNetwork,
    POOL__TEMPLATE_PROVIDER_TYPE__BITCOINCOREIPC__DATA_DIR: ipcDataDir,
    ...(s.jdsEnabled ? { POOL__JDS__LISTEN_ADDRESS: `[::]:${jdsPort}` } : {}),
  }
}

export function generateAuthorityKeypair() {
  const secret = secp256k1.utils.randomSecretKey()
  const versioned = new Uint8Array(34)
  versioned[0] = 1
  versioned.set(secp256k1.getPublicKey(secret, true).subarray(1), 2)
  return {
    secretKey: base58check.encode(secret),
    publicKey: base58check.encode(versioned),
  }
}

const poolStateShape = z.object({
  ready: z.boolean(),
  reason: z.string().nullable(),
})

/** Null while the pool's monitoring API does not answer. */
export async function readPoolState(signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(1000)
  try {
    const response = await fetch(
      `http://127.0.0.1:${monitoringPort}/api/v1/state`,
      { signal: signal ? AbortSignal.any([signal, deadline]) : deadline },
    )
    return poolStateShape.parse(await response.json())
  } catch {
    return null
  }
}
