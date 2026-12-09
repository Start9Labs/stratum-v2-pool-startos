import { FileHelper, T, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import {
  bitcoinNetworks,
  ipcDataDir,
  jdsPort,
  monitoringPort,
  poolPort,
  workerHashrateExtension,
} from '../utils'

const ipcShape = z.looseObject({
  version: z.literal(31).catch(31),
  network: z.enum(bitcoinNetworks).catch('mainnet'),
  data_dir: z.literal(ipcDataDir).catch(ipcDataDir),
  fee_threshold: z.number().catch(100),
  min_interval: z.number().catch(5),
})

const templateProviderShape = z.looseObject({
  BitcoinCoreIpc: ipcShape.catch(() => ipcShape.parse({})),
})

const jdsListen = `[::]:${jdsPort}`
const jdsShape = z.looseObject({
  listen_address: z.literal(jdsListen).catch(jdsListen),
})

const listenAddress = `[::]:${poolPort}`
const monitoringAddress = `0.0.0.0:${monitoringPort}`

const shape = z.looseObject({
  authority_public_key: z.string().catch(''),
  authority_secret_key: z.string().catch(''),
  cert_validity_sec: z.number().int().catch(3600),
  listen_address: z.literal(listenAddress).catch(listenAddress),
  coinbase_reward_script: z.string().catch(''),
  server_id: z.number().int().catch(1),
  pool_signature: z.string().catch('Stratum V2 Pool on StartOS'),
  shares_per_minute: z.number().catch(6),
  share_batch_size: z.number().int().catch(10),
  max_past_jobs: z.number().int().positive().optional().catch(undefined),
  supported_extensions: z.array(z.number()).catch([workerHashrateExtension]),
  required_extensions: z.array(z.number()).catch([]),
  monitoring_address: z.literal(monitoringAddress).catch(monitoringAddress),
  monitoring_cache_refresh_secs: z.literal(15).catch(15),
  template_provider_type: templateProviderShape.catch(() =>
    templateProviderShape.parse({}),
  ),
  jds: jdsShape.optional().catch(undefined),
})

export const poolDefaults = shape.parse({})

const invalidTomlMessage = 'Correct the TOML syntax in pool.toml.'

const toml = FileHelper.toml(
  { base: sdk.volumes.main, subpath: 'pool.toml' },
  shape,
)

function parseToml(text: string) {
  try {
    return { data: toml.readData(text) }
  } catch {
    // Parser errors can quote the authority secret.
    return { data: null }
  }
}

export const poolToml = FileHelper.string<z.infer<typeof shape>, unknown>(
  toml.path,
  shape,
  {
    // Syntax errors abort edits without replacing the keypair or settings.
    onRead: (text) => {
      const { data } = parseToml(text)
      if (data === null) throw new Error(invalidTomlMessage)
      return data
    },
    onWrite: toml.writeData,
  },
)

const poolTomlText = FileHelper.string(poolToml.path)
const runtimeLayout = z.looseObject({
  listen_address: shape.shape.listen_address.unwrap(),
  monitoring_address: shape.shape.monitoring_address.unwrap(),
  template_provider_type: z.strictObject({
    BitcoinCoreIpc: z.looseObject({
      version: ipcShape.shape.version.unwrap(),
      network: ipcShape.shape.network.unwrap(),
      data_dir: ipcShape.shape.data_dir.unwrap(),
    }),
  }),
  jds: z
    .looseObject({ listen_address: jdsShape.shape.listen_address.unwrap() })
    .optional(),
})

/** StartOS bindings and the IPC link must match the file the daemon reads. */
export async function readPoolForStartup(effects: T.Effects) {
  const file = await poolTomlText.read(parseToml).const(effects)
  if (file === null) return null

  const { data } = file
  if (data === null) throw new Error(invalidTomlMessage)
  if (!runtimeLayout.safeParse(data).success) {
    throw new Error(
      'pool.toml must use the StartOS listener addresses and Bitcoin IPC settings.',
    )
  }
  return poolToml.validate(data)
}

export function readJdsEnabled(effects: T.Effects) {
  return poolTomlText
    .read((text) => {
      const { data } = parseToml(text)
      return data !== null && !!poolToml.validate(data).jds
    })
    .const(effects)
}
