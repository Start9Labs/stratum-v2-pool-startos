import { FileHelper, IMPOSSIBLE, VersionInfo, z } from '@start9labs/start-sdk'
import { rm } from 'node:fs/promises'
import { toPoolSettings } from '../actions/configure'
import { poolToml } from '../fileModels/poolToml'
import { sdk } from '../sdk'
import { jdsPort } from '../utils'

// Before 0.9.2:2, only store.json is authoritative.
const legacyStore = FileHelper.json(
  { base: sdk.volumes.main, subpath: 'store.json' },
  z.looseObject({
    authorityPublicKey: z.string().nullable().catch(null),
    authoritySecretKey: z.string().nullable().catch(null),
    coinbaseRewardAddress: z.string().nullable().catch(null),
    poolSignature: z.string().catch('Stratum V2 Pool on StartOS'),
    bitcoinNetwork: z
      .enum(['mainnet', 'testnet4', 'signet', 'regtest'])
      .catch('mainnet'),
    sharesPerMinute: z.number().catch(6),
    maxPastJobs: z.number().int().positive().nullable().catch(null),
    jdsEnabled: z.boolean().catch(true),
  }),
)

export const v_0_9_2_2 = VersionInfo.of({
  version: '0.9.2:2',
  releaseNotes: {
    en_US:
      'Requires StartOS 0.4.3 or later. Changes made directly to pool.toml are now kept instead of being overwritten when the service starts.',
    es_ES:
      'Requiere StartOS 0.4.3 o posterior. Los cambios hechos directamente en pool.toml ahora se conservan en lugar de sobrescribirse al iniciar el servicio.',
    de_DE:
      'Erfordert StartOS 0.4.3 oder neuer. Änderungen, die direkt an pool.toml vorgenommen werden, bleiben jetzt erhalten, statt beim Start des Dienstes überschrieben zu werden.',
    pl_PL:
      'Wymaga StartOS 0.4.3 lub nowszego. Zmiany wprowadzone bezpośrednio w pool.toml są teraz zachowywane, zamiast być nadpisywane przy uruchomieniu usługi.',
    fr_FR:
      "Nécessite StartOS 0.4.3 ou une version ultérieure. Les modifications apportées directement à pool.toml sont désormais conservées au lieu d'être écrasées au démarrage du service.",
  },
  migrations: {
    up: async ({ effects }) => {
      const legacy = await legacyStore.read().once()
      if (!legacy) return

      // 0.9.2:2 kept the keypair, network and JDS switch in pool.toml;
      // 0.9.2:3 moves them to store.json.
      await poolToml.write(
        effects,
        poolToml.validate({
          ...toPoolSettings(legacy),
          authority_public_key: legacy.authorityPublicKey ?? undefined,
          authority_secret_key: legacy.authoritySecretKey ?? undefined,
          template_provider_type: {
            BitcoinCoreIpc: { network: legacy.bitcoinNetwork },
          },
          jds: legacy.jdsEnabled
            ? { listen_address: `[::]:${jdsPort}` }
            : undefined,
        }),
      )
      await rm(legacyStore.path)
    },
    down: IMPOSSIBLE,
  },
})
