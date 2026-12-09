import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// This volume is not mounted in the pool subcontainer.
const shape = z.looseObject({
  authorityPublicKey: z.string().nullable().catch(null),
  authoritySecretKey: z.string().nullable().catch(null),
})

export const storeJson = FileHelper.json(
  { base: sdk.volumes.startos, subpath: 'store.json' },
  shape,
)
