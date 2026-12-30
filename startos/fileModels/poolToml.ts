import { FileHelper, TOML, utils, z, type T } from '@start9labs/start-sdk'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { workerHashrateExtension } from '../utils'

const ipcTuning = z.looseObject({
  fee_threshold: z
    .union([z.number().int().nonnegative(), z.bigint().nonnegative()])
    .catch(100),
  min_interval: z.number().int().min(0).max(255).catch(5),
})
const templateProvider = z.looseObject({
  BitcoinCoreIpc: ipcTuning.catch(() => ipcTuning.parse({})),
})
const jdsTable = z.looseObject({})
const rewardScriptKey = 'coinbase_reward_script'

// Mining settings only; the host's settings, keypair included, come from poolEnv.
const shape = z.looseObject({
  [rewardScriptKey]: z.string().catch(''),
  server_id: z.number().int().catch(1),
  pool_signature: z.string().catch('Stratum V2 Pool on StartOS'),
  shares_per_minute: z.number().catch(6),
  share_batch_size: z.number().int().catch(10),
  max_past_jobs: z.number().int().positive().optional().catch(undefined),
  supported_extensions: z.array(z.number()).catch([workerHashrateExtension]),
  required_extensions: z.array(z.number()).catch([]),
  monitoring_cache_refresh_secs: z.number().int().nonnegative().catch(15),
  template_provider_type: templateProvider.catch(() =>
    templateProvider.parse({}),
  ),
  jds: jdsTable.optional().catch(undefined),
})

export const poolDefaults = shape.parse({})

type PoolSettings = z.infer<typeof shape>

const savedPoolShape = z.looseObject({})
const toml = FileHelper.toml(
  { base: sdk.volumes.main, subpath: 'pool.toml' },
  savedPoolShape,
)

class InvalidPoolToml extends Error {
  constructor(error: TOML.TomlError) {
    super(
      `Correct the TOML syntax in pool.toml at ${error.line}:${error.column}.`,
    )
  }
}

// Parser errors can quote a legacy authority secret.
function parsePoolToml(raw: string) {
  try {
    return TOML.parse(raw)
  } catch (error) {
    if (!(error instanceof TOML.TomlError)) throw error
    throw new InvalidPoolToml(error)
  }
}

// The payout key keeps its spelling: startup refuses any other than the exact one.
const caseInsensitiveKeys = Object.keys(shape.shape).filter(
  (key) => key !== rewardScriptKey,
)

function withExactKeys(table: Record<string, unknown>, names: string[]) {
  const exact = { ...table }
  for (const name of names) {
    if (Object.hasOwn(exact, name)) continue
    const key = Object.keys(exact).find(
      (key) => key.toLowerCase() === name.toLowerCase(),
    )
    if (key === undefined) continue
    exact[name] = exact[key]
    delete exact[key]
  }
  return exact
}

/** Upstream ignores key case; a default beside another spelling sets it twice. */
function withModelKeys(config: Record<string, unknown>) {
  const mining = withExactKeys(config, caseInsensitiveKeys)
  const provider = savedPoolShape.safeParse(mining.template_provider_type)
  if (!provider.success) return mining
  const variants = withExactKeys(
    provider.data,
    Object.keys(templateProvider.shape),
  )
  const ipc = savedPoolShape.safeParse(variants.BitcoinCoreIpc)
  if (ipc.success) {
    variants.BitcoinCoreIpc = withExactKeys(
      ipc.data,
      Object.keys(ipcTuning.shape),
    )
  }
  return { ...mining, template_provider_type: variants }
}

export const poolToml = FileHelper.string<PoolSettings, unknown>(
  toml.path,
  shape,
  {
    onRead: (raw) => withModelKeys(parsePoolToml(raw)),
    onWrite: toml.writeData,
  },
)
const savedPoolToml = FileHelper.string<Record<string, unknown>, unknown>(
  toml.path,
  savedPoolShape,
  { onRead: parsePoolToml, onWrite: toml.writeData },
)

// Upstream interprets top-level keys as case-insensitive paths.
function rootKey(key: string) {
  return key.split(/\.|\[/, 1)[0].toLowerCase()
}

function removeRoots(
  config: Record<string, unknown>,
  roots: readonly string[],
) {
  let removed = false
  for (const key of Object.keys(config)) {
    if (!roots.includes(rootKey(key))) continue
    delete config[key]
    removed = true
  }
  return removed
}

const obsoleteResponderFields = ['authority_secret_key', 'cert_validity_sec']

function removeObsoleteResponderFields(config: Record<string, unknown>) {
  return removeRoots(config, obsoleteResponderFields)
}

/** Keeps other TOML values intact without applying Configure defaults. */
export function migratePoolCredentials(effects: T.Effects) {
  return savedPoolToml.update(effects, (config) =>
    config && removeObsoleteResponderFields(config) ? config : null,
  )
}

/** Replaces Configure's fields without defaulting unrelated saved values. */
export function savePoolSettings(
  effects: T.Effects,
  settings: Partial<PoolSettings>,
  jdsEnabled: boolean,
) {
  return savedPoolToml.update(effects, (config) => {
    const next = config ?? { ...poolDefaults }
    removeRoots(next, Object.keys(settings))
    Object.assign(next, settings)
    removeObsoleteResponderFields(next)
    setJdsEnabled(next, jdsEnabled)
    return next
  })
}

/** The JDS section enables its listener and StartOS interface. */
export function hasJdsConfig(config: Record<string, unknown>) {
  return Object.entries(config).some(([key, value]) => {
    if (rootKey(key) !== 'jds') return false
    return key.toLowerCase() !== 'jds' || jdsTable.safeParse(value).success
  })
}

function setJdsEnabled(config: Record<string, unknown>, enabled: boolean) {
  if (enabled && hasJdsConfig(config)) return
  removeRoots(config, ['jds'])
  if (enabled) config.jds = {}
}

export function poolMiningSettings(config: PoolSettings): PoolSettings {
  const mining: PoolSettings = { ...config }
  const ipc = { ...config.template_provider_type.BitcoinCoreIpc }
  removeRoots(mining, [
    'authority_public_key',
    ...obsoleteResponderFields,
    'listen_address',
    'monitoring_address',
    'template_provider_type',
  ])
  removeRoots(ipc, ['version', 'network', 'data_dir'])
  for (const [key, value] of Object.entries(mining)) {
    switch (key.toLowerCase()) {
      case 'jds': {
        const table = jdsTable.safeParse(value)
        if (table.success) {
          removeRoots(table.data, ['listen_address'])
          mining[key] = table.data
        }
        break
      }
      case 'jds.listen_address':
        delete mining[key]
        break
    }
  }
  mining.template_provider_type = { BitcoinCoreIpc: ipc }
  setJdsEnabled(mining, hasJdsConfig(config))
  return mining
}

function watchPoolToml<A>(
  effects: T.Effects,
  select: (config: Record<string, unknown>) => A,
) {
  return FileHelper.string(poolToml.path)
    .read(
      (raw) => {
        try {
          return select(parsePoolToml(raw))
        } catch (error) {
          if (!(error instanceof InvalidPoolToml)) throw error
          console.warn(error.message)
          return error
        }
      },
      (previous, next) =>
        next instanceof InvalidPoolToml || utils.deepEqual(previous, next),
    )
    .const(effects)
}

export async function readPoolForStartup(effects: T.Effects) {
  const config = await watchPoolToml(effects, (config) => config)
  if (config instanceof InvalidPoolToml) throw config
  if (!config) return null
  if (
    Object.keys(config).some(
      (key) => key !== rewardScriptKey && rootKey(key) === rewardScriptKey,
    )
  ) {
    throw new Error(
      i18n('Run Configure to fix the payout setting in pool.toml.'),
    )
  }
  return {
    rewardScript: poolToml.validate(config)[rewardScriptKey],
    jdsEnabled: hasJdsConfig(config),
  }
}

export async function watchJdsEnabled(effects: T.Effects) {
  return (await watchPoolToml(effects, hasJdsConfig)) === true
}
