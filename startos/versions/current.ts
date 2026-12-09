import { IMPOSSIBLE, VersionInfo, z } from '@start9labs/start-sdk'
import { poolMiningSettings, poolToml } from '../fileModels/poolToml'
import { storeJson } from '../fileModels/storeJson'
import { generateAuthorityKeypair } from '../utils'

const legacyPool = z.looseObject({
  authority_public_key: z.string().min(1).optional().catch(undefined),
  authority_secret_key: z.string().min(1).optional().catch(undefined),
})

export const current = VersionInfo.of({
  version: '0.9.2:3',
  releaseNotes: {
    en_US:
      'Stratum V2 Pool now starts and reports what it is waiting for when Bitcoin is not installed, running or ready, then begins serving work once it is. The Bitcoin Network setting is removed: the pool builds templates from your mainnet Bitcoin node. If you used a test-network payout address, enter a mainnet address in Configure to resume serving work.',
    es_ES:
      'Stratum V2 Pool ahora se inicia e indica qué está esperando cuando Bitcoin no está instalado, en ejecución o listo, y empieza a servir trabajo en cuanto lo está. Se elimina el ajuste Red de Bitcoin: el pool construye plantillas desde tu nodo Bitcoin de mainnet. Si usabas una dirección de pago de una red de pruebas, introduce una dirección de mainnet en Configurar para volver a servir trabajo.',
    de_DE:
      'Stratum V2 Pool startet jetzt und zeigt an, worauf es wartet, wenn Bitcoin nicht installiert, gestartet oder bereit ist, und beginnt, Arbeit zu verteilen, sobald es so weit ist. Die Einstellung Bitcoin-Netzwerk entfällt: Der Pool erstellt Vorlagen aus deinem Mainnet-Bitcoin-Node. Falls du eine Auszahlungsadresse aus einem Testnetz verwendet hast, gib unter Konfigurieren eine Mainnet-Adresse ein, damit der Pool wieder Arbeit verteilt.',
    pl_PL:
      'Stratum V2 Pool uruchamia się teraz i pokazuje, na co czeka, gdy Bitcoin nie jest zainstalowany, uruchomiony ani gotowy, a zaczyna dostarczać pracę, gdy tylko będzie. Usunięto ustawienie Sieć Bitcoin: pula tworzy szablony z twojego węzła Bitcoin w sieci mainnet. Jeśli używasz adresu wypłaty z sieci testowej, wpisz adres sieci mainnet w akcji Konfiguruj, aby pula znów dostarczała pracę.',
    fr_FR:
      "Stratum V2 Pool démarre désormais et indique ce qu'il attend lorsque Bitcoin n'est pas installé, démarré ou prêt, puis commence à distribuer du travail dès qu'il l'est. Le réglage Réseau Bitcoin est supprimé : le pool construit ses modèles depuis votre nœud Bitcoin mainnet. Si vous utilisiez une adresse de paiement d'un réseau de test, saisissez une adresse mainnet dans Configurer pour que le pool distribue à nouveau du travail.",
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
          })
        }
        return config && poolMiningSettings(config)
      })
    },
    down: IMPOSSIBLE,
  },
})
