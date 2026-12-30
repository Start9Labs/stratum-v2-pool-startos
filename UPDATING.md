# Updating the upstream version

Upstream is [stratum-mining/sv2-apps](https://github.com/stratum-mining/sv2-apps), the Stratum Reference Implementation. It publishes an official multi-arch `stratumv2/pool_sv2` image on Docker Hub per release, tagged with the release tag, and this package pins that tag in `startos/manifest/index.ts`.

Bump this package together with `stratum-v2`, the miner-side package: the two speak a versioned wire protocol to each other, and a user running both on one box will assume they match.

## Determining the upstream version

Fetch the latest release tag:

```sh
gh release view -R stratum-mining/sv2-apps --json tagName -q .tagName
```

The current pin is the `dockerTag` in `startos/manifest/index.ts`. Confirm the image carries the tag before bumping:

```sh
curl -s "https://hub.docker.com/v2/repositories/stratumv2/pool_sv2/tags/<tag>" | jq -r '.name // "missing"'
```

Don't trust `pool_sv2 --version` to tell you what an image contains — upstream does not bump the crate version with every release, so the binary can report an older version than its tag.

## Applying the bump

1. Set the new tag in `dockerTag` in `startos/manifest/index.ts`.
2. **Diff the config schema** against `startos/fileModels/poolToml.ts`. If the new release needs changes to saved config, migrate `pool.toml` on upgrade. The authority is the serde structs, not the example configs:

   - `pool-apps/pool/src/lib/config.rs` — `PoolConfig`
   - `pool-apps/jd-server/src/lib/config.rs` — `JDSPartialConfig`, the `[jds]` section
   - `stratum-apps/src/network_helpers/responder_credentials.rs` — `ResponderCredentials`, the server's keys and the fields it refuses
   - `stratum-apps/src/tp_type.rs` — `TemplateProviderType`

3. **Validate the package's config against the new binary** before opening a PR. Use a Configure-written `pool.toml` and a temporary `pool.env` with the host settings from `poolEnv` (`startos/utils.ts`). Run with `[jds]` and `POOL__JDS__LISTEN_ADDRESS`, then without either. The binary parses the whole file before opening a socket, so `CannotConnectToUnixSocket` means the config was accepted. The pool then keeps retrying until it is stopped:

   ```sh
   docker run --rm --network none --entrypoint /app/pool_sv2 \
     --env-file "$PWD/pool.env" -v "$PWD/pool.toml:/cfg.toml:ro" \
     stratumv2/pool_sv2:<tag> -c /cfg.toml
   ```

   The log names the IPC socket path it resolved; check it matches the network's `socketLink` in `bitcoinNetworks` (`startos/utils.ts`), for testnet4 as well as mainnet.

4. If upstream changes its Bitcoin IPC compatibility, update the affected dependency's version range in `bitcoinNetworks` (`startos/utils.ts`). Upstream detects the node's version on every connection; `bitcoin-core-sv2` lists the ones it accepts.
5. **Re-check the key and certificate encoding.** `generateAuthorityKeypair()` and `issueStaticKey()` in `startos/utils.ts` reproduce `stratum-apps/src/key_utils/` and the `noise_sv2` crate's `signature_message.rs`. If either changes, confirm the generator still derives upstream's published example public key from its example secret key. The run in step 3 checks the certificate: the pool verifies it against `POOL__AUTHORITY_PUBLIC_KEY` at startup.
6. **Re-check `/api/v1/state`.** The health checks in `startos/main.ts` read `ready` and the reasons `starting` and `template_provider_unreachable`, and upstream does not promise a stable monitoring API. The authority is `stratum-apps/src/app_state.rs`.
