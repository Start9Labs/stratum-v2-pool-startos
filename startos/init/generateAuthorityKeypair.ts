import { poolToml } from '../fileModels/poolToml'
import { sdk } from '../sdk'
import { generateAuthorityKeypair } from '../utils'

export const initAuthorityKeypair = sdk.setupOnInit(async (effects, kind) => {
  if (kind === 'install') {
    const { publicKey, secretKey } = generateAuthorityKeypair()
    // Seeds pool.toml, with the Job Declaration Server on by default.
    await poolToml.merge(effects, {
      authority_public_key: publicKey,
      authority_secret_key: secretKey,
      jds: {},
    })
  }
})
