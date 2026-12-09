import { storeJson } from '../fileModels/storeJson'
import { sdk } from '../sdk'
import { generateAuthorityKeypair } from '../utils'

export const initAuthorityKeypair = sdk.setupOnInit(async (effects, kind) => {
  if (kind === 'install') {
    const { publicKey, secretKey } = generateAuthorityKeypair()
    // Seeds store.json, with the Job Declaration Server on by default.
    await storeJson.merge(effects, {
      authorityPublicKey: publicKey,
      authoritySecretKey: secretKey,
    })
  }
})
