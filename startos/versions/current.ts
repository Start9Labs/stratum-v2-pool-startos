import { IMPOSSIBLE, VersionInfo, z } from '@start9labs/start-sdk'
import { poolMiningSettings, poolToml } from '../fileModels/poolToml'
import { storeDefaults, storeJson } from '../fileModels/storeJson'
import { bitcoinNetworks, generateAuthorityKeypair } from '../utils'

const legacyPool = z.looseObject({
  authority_public_key: z.string().min(1).optional().catch(undefined),
  authority_secret_key: z.string().min(1).optional().catch(undefined),
  template_provider_type: z
    .looseObject({
      BitcoinCoreIpc: z.looseObject({
        network: z.enum(bitcoinNetworks).optional().catch(undefined),
      }),
    })
    .optional()
    .catch(undefined),
})

export const current = VersionInfo.of({
  version: '0.9.2:3',
  releaseNotes: {
    en_US:
      'Stratum V2 Pool now starts and reports what it is waiting for when Bitcoin is not installed, running or ready, then begins serving work once it is.',
    es_ES:
      'Stratum V2 Pool ahora se inicia e indica qué está esperando cuando Bitcoin no está instalado, en ejecución o listo, y empieza a servir trabajo en cuanto lo está.',
    de_DE:
      'Stratum V2 Pool startet jetzt und zeigt an, worauf es wartet, wenn Bitcoin nicht installiert, gestartet oder bereit ist, und beginnt, Arbeit zu verteilen, sobald es so weit ist.',
    pl_PL:
      'Stratum V2 Pool uruchamia się teraz i pokazuje, na co czeka, gdy Bitcoin nie jest zainstalowany, uruchomiony ani gotowy, a zaczyna dostarczać pracę, gdy tylko będzie.',
    fr_FR:
      "Stratum V2 Pool démarre désormais et indique ce qu'il attend lorsque Bitcoin n'est pas installé, démarré ou prêt, puis commence à distribuer du travail dès qu'il l'est.",
  },
  migrations: {
    up: async ({ effects }) => {
      await poolToml.update(effects, async (config) => {
        // The store owns the identity once written, including on migration retries.
        if (!(await storeJson.read().once())) {
          const legacy = legacyPool.parse(config ?? {})
          const {
            authority_public_key: publicKey,
            authority_secret_key: secretKey,
          } = legacy
          if (Boolean(publicKey) !== Boolean(secretKey)) {
            throw new Error(
              'Restore the complete authority keypair in pool.toml before updating.',
            )
          }
          const keys =
            publicKey && secretKey
              ? { publicKey, secretKey }
              : generateAuthorityKeypair()
          await storeJson.merge(effects, {
            authorityPublicKey: keys.publicKey,
            authoritySecretKey: keys.secretKey,
            bitcoinNetwork:
              legacy.template_provider_type?.BitcoinCoreIpc.network ??
              storeDefaults.bitcoinNetwork,
          })
        }
        return config && poolMiningSettings(config)
      })
    },
    down: IMPOSSIBLE,
  },
})
