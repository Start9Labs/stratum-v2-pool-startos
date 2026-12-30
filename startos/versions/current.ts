import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'
import { poolMiningSettings, poolToml } from '../fileModels/poolToml'

export const current = VersionInfo.of({
  version: '0.10.0:0',
  releaseNotes: {
    en_US: `Updated Stratum V2 Pool to 0.10.0. Miners keep connecting with the same authority public key.

- Accepted shares are acknowledged within 30 seconds, instead of only once a full batch arrives
- A miner connecting while a new template arrives no longer stops the pool
- The Job Declaration Server checks declared jobs more strictly and limits how much each client can leave waiting
- The Monitoring API adds \`/api/v1/state\`, which says whether the pool is mining and, if not, why
- The \`cert_validity_sec\` setting no longer exists and is removed from \`pool.toml\`

[Full release notes](https://github.com/stratum-mining/sv2-apps/releases/tag/v0.10.0)`,
    es_ES: `Stratum V2 Pool se actualiza a 0.10.0. Los mineros siguen conectándose con la misma clave pública de autoridad.

- Los shares aceptados se confirman en un máximo de 30 segundos, en lugar de solo al completarse un lote
- Un minero que se conecta mientras llega una nueva plantilla ya no detiene el pool
- El Job Declaration Server comprueba los trabajos declarados con más rigor y limita cuánto puede dejar pendiente cada cliente
- La API de monitorización añade \`/api/v1/state\`, que indica si el pool está minando y, si no, por qué
- El ajuste \`cert_validity_sec\` ya no existe y se elimina de \`pool.toml\`

[Notas de la versión completas](https://github.com/stratum-mining/sv2-apps/releases/tag/v0.10.0)`,
    de_DE: `Stratum V2 Pool wurde auf 0.10.0 aktualisiert. Miner verbinden sich weiterhin mit demselben öffentlichen Autoritätsschlüssel.

- Akzeptierte Shares werden innerhalb von 30 Sekunden bestätigt, statt erst nach einem vollen Stapel
- Ein Miner, der sich beim Eintreffen einer neuen Vorlage verbindet, stoppt den Pool nicht mehr
- Der Job Declaration Server prüft deklarierte Jobs strenger und begrenzt, wie viel jeder Client ausstehen lassen kann
- Die Monitoring-API bietet neu \`/api/v1/state\`: Dort steht, ob der Pool Mining betreibt und, falls nicht, warum
- Die Einstellung \`cert_validity_sec\` gibt es nicht mehr; sie wird aus \`pool.toml\` entfernt

[Vollständige Versionshinweise](https://github.com/stratum-mining/sv2-apps/releases/tag/v0.10.0)`,
    pl_PL: `Zaktualizowano Stratum V2 Pool do 0.10.0. Koparki nadal łączą się z tym samym kluczem publicznym autorytetu.

- Zaakceptowane udziały są potwierdzane w ciągu 30 sekund, a nie dopiero po zebraniu pełnej partii
- Koparka łącząca się w chwili nadejścia nowego szablonu nie zatrzymuje już puli
- Job Declaration Server dokładniej sprawdza deklarowane zadania i ogranicza, ile każdy klient może pozostawić w oczekiwaniu
- API monitorowania ma nowy adres \`/api/v1/state\`, który informuje, czy pula kopie, a jeśli nie, to dlaczego
- Ustawienie \`cert_validity_sec\` już nie istnieje i jest usuwane z \`pool.toml\`

[Pełne informacje o wydaniu](https://github.com/stratum-mining/sv2-apps/releases/tag/v0.10.0)`,
    fr_FR: `Stratum V2 Pool passe à la version 0.10.0. Les mineurs continuent de se connecter avec la même clé publique d'autorité.

- Les shares acceptés sont confirmés en 30 secondes au plus, au lieu d'attendre un lot complet
- Un mineur qui se connecte pendant l'arrivée d'un nouveau modèle n'arrête plus le pool
- Le Job Declaration Server vérifie plus strictement les travaux déclarés et limite ce que chaque client peut laisser en attente
- L'API de surveillance ajoute \`/api/v1/state\`, qui indique si le pool mine et, sinon, pourquoi
- Le réglage \`cert_validity_sec\` n'existe plus et est retiré de \`pool.toml\`

[Notes de version complètes](https://github.com/stratum-mining/sv2-apps/releases/tag/v0.10.0)`,
  },
  migrations: {
    up: async ({ effects }) => {
      await poolToml.update(
        effects,
        (config) => config && poolMiningSettings(config),
      )
    },
    down: IMPOSSIBLE,
  },
})
