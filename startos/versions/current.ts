import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '0.9.2:5',
  releaseNotes: {
    en_US: 'Fixes submitting found blocks to Bitcoin Core 32.',
    es_ES: 'Corrige el envío de bloques encontrados a Bitcoin Core 32.',
    de_DE: 'Behebt das Einreichen gefundener Blöcke bei Bitcoin Core 32.',
    pl_PL: 'Naprawia przesyłanie znalezionych bloków do Bitcoin Core 32.',
    fr_FR: 'Corrige la soumission des blocs trouvés à Bitcoin Core 32.',
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
