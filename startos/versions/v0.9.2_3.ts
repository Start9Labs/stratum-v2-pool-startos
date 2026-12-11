import { IMPOSSIBLE, VersionInfo, z } from '@start9labs/start-sdk'
import { poolMiningSettings, poolToml } from '../fileModels/poolToml'
import { storeJson } from '../fileModels/storeJson'
import { defaultBitcoinNetwork, generateAuthorityKeypair } from '../utils'

const legacyPool = z.looseObject({
  authority_public_key: z.string().min(1).optional().catch(undefined),
  authority_secret_key: z.string().min(1).optional().catch(undefined),
  // Signet and regtest have no StartOS Bitcoin package; they become mainnet.
  template_provider_type: z
    .looseObject({
      BitcoinCoreIpc: z.looseObject({
        network: z.enum(['mainnet', 'testnet4']).optional().catch(undefined),
      }),
    })
    .optional()
    .catch(undefined),
})

export const v_0_9_2_3 = VersionInfo.of({
  version: '0.9.2:3',
  releaseNotes: {
    en_US:
      'Stratum V2 Pool now starts and reports what it is waiting for when Bitcoin is not installed, running or ready, then begins serving work once it is. Bitcoin Network now offers Mainnet and Testnet4, which uses the separate Bitcoin (testnet4) service; a pool set to Signet or Regtest now uses Mainnet. The payout address must belong to the selected network: if it does not, enter one in Configure to resume serving work.',
    es_ES:
      'Stratum V2 Pool ahora se inicia e indica qué está esperando cuando Bitcoin no está instalado, en ejecución o listo, y empieza a servir trabajo en cuanto lo está. Red de Bitcoin ahora ofrece Mainnet y Testnet4, que usa el servicio aparte Bitcoin (testnet4); un pool configurado en Signet o Regtest pasa a usar Mainnet. La dirección de pago debe pertenecer a la red seleccionada: si no es así, introduce una en Configurar para volver a servir trabajo.',
    de_DE:
      'Stratum V2 Pool startet jetzt und zeigt an, worauf es wartet, wenn Bitcoin nicht installiert, gestartet oder bereit ist, und beginnt, Arbeit zu verteilen, sobald es so weit ist. Bitcoin-Netzwerk bietet jetzt Mainnet und Testnet4, das den separaten Dienst Bitcoin (testnet4) nutzt; ein auf Signet oder Regtest eingestellter Pool nutzt jetzt Mainnet. Die Auszahlungsadresse muss zum gewählten Netzwerk gehören: Andernfalls gib unter Konfigurieren eine passende ein, damit der Pool wieder Arbeit verteilt.',
    pl_PL:
      'Stratum V2 Pool uruchamia się teraz i pokazuje, na co czeka, gdy Bitcoin nie jest zainstalowany, uruchomiony ani gotowy, a zaczyna dostarczać pracę, gdy tylko będzie. Sieć Bitcoin oferuje teraz Mainnet i Testnet4, który korzysta z osobnej usługi Bitcoin (testnet4); pula ustawiona na Signet lub Regtest używa teraz Mainnet. Adres wypłaty musi należeć do wybranej sieci: jeśli nie należy, wpisz właściwy w akcji Konfiguruj, aby pula znów dostarczała pracę.',
    fr_FR:
      "Stratum V2 Pool démarre désormais et indique ce qu'il attend lorsque Bitcoin n'est pas installé, démarré ou prêt, puis commence à distribuer du travail dès qu'il l'est. Réseau Bitcoin propose désormais Mainnet et Testnet4, qui utilise le service distinct Bitcoin (testnet4) ; un pool réglé sur Signet ou Regtest utilise désormais Mainnet. L'adresse de paiement doit appartenir au réseau sélectionné : sinon, saisissez-en une dans Configurer pour que le pool distribue à nouveau du travail.",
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
              defaultBitcoinNetwork,
          })
        }
        return config && poolMiningSettings(config)
      })
    },
    down: IMPOSSIBLE,
  },
})
