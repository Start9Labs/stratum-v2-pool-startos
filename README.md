<p align="center">
  <img src="icon.png" alt="Stratum V2 Pool Logo" width="21%">
</p>

# Stratum V2 Pool on StartOS

> Everything not listed in this document should behave the same as upstream
> Stratum V2 Pool. If a feature, setting, or behavior is not mentioned here, the
> upstream documentation is accurate and fully applicable — see the
> Documentation section of `instructions.md` for links.

Packages the Pool Server of the [Stratum Reference Implementation](https://github.com/stratum-mining/sv2-apps), with its embedded Job Declaration Server, as a native StartOS daemon. The pool builds block templates from the local Bitcoin node over IPC, authenticates to miners with a keypair generated for this install, and pays each block to the address the finding miner named in its username.

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

The official upstream image, unmodified. Its entrypoint is a shell wrapper that drops arguments, so the daemon runs the binary directly.

| Property      | Value                                                     |
| ------------- | --------------------------------------------------------- |
| Image source  | `stratumv2/pool_sv2`, official upstream image, unmodified |
| Architectures | x86_64, aarch64                                           |
| Entrypoint    | Not used — `/app/pool_sv2 -c /data/pool.toml`             |

One subcontainer, **`pool-sub`**, runs the `link-ipc-socket` oneshot and then the `pool` daemon. Attach with `start-cli package attach stratum-v2-pool -n pool-sub`.

## Volume and Data Layout

Two volumes: the pool's own files, and the package's state, which no daemon mounts. Bitcoin's IPC directory is mounted in from the dependency.

| Volume          | Mount point         | Purpose                                                                                                                                                                                                        |
| --------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`          | `/data`             | `pool.toml` (mining settings) and `ipc/`, which holds the socket symlink and saved blocks in `solutions/`                                                                                            |
| `startos`       | not mounted         | `store.json`: the authority keypair and Bitcoin network |
| `bitcoind:main` or `bitcoind-testnet:main` | `/mnt/bitcoind-ipc` | The selected Bitcoin package's IPC directory, read-only — it holds only the socket. The pool resolves its socket as `<data_dir>/node.sock` on mainnet and `<data_dir>/testnet4/node.sock` on testnet4, so a oneshot symlinks that name under `/data/ipc` and `data_dir` points there |

## File Models

StartOS passes the listener addresses, authority public key, server certificate, and Bitcoin IPC layout as `POOL__*` environment variables. Each launch generates a static key and signs its certificate with the authority secret key, which never enters the container. The certificate is valid from one day before launch to ten years after. It passes the JDS listener address only when `pool.toml` enables the JDS.

- **`pool.toml`** (`main`) — mining settings only, never rewritten on startup. Configure merges in `coinbase_reward_script`, `pool_signature`, `shares_per_minute` and `max_past_jobs` (removed when left blank, so upstream's default applies). Upstream refuses to start with `cert_validity_sec` or `authority_secret_key` set; the upgrade and Configure remove both fields. Configure seeds defaults for `server_id`, `share_batch_size`, the extension lists, `monitoring_cache_refresh_secs`, and Bitcoin IPC template tuning (`fee_threshold`, `min_interval`) when it creates `pool.toml`. It leaves those settings alone in an existing file. The presence of `[jds]` enables the JDS listener and interface. The table can also tune JDS extensions. A syntax error alone doesn't reload or stop the pool.
- **`store.json`** (`startos`) — the keypair, generated at install and replaced by Rotate Authority Key, and the Bitcoin network (`mainnet` or `testnet4`), which picks the Bitcoin package, the socket path and the network passed to the pool.

`main` watches both files for config changes and restarts the daemon. The pool starts only with one payout setting under the exact `coinbase_reward_script` key. Configure replaces any alternate spellings. If the script names an address, it must be on the selected Bitcoin network.

## Dependencies

**`bitcoind` (Bitcoin 31.0:12 or later) or `bitcoind-testnet` (Bitcoin (testnet4) 31.3:0 or later on 31.x, or 32.1:3 or later), whichever the Bitcoin Network setting selects.** Both are declared optional so only the selected one is a dependency; the **Bitcoin** check tells the user to add its developer's registry, [registry.testnet4.info](https://registry.testnet4.info), when `bitcoind-testnet` is missing or too old. The pool builds every block template from the selected node over its IPC socket, so it needs Bitcoin running and healthy, mounts its IPC directory read-only at `/mnt/bitcoind-ipc`, and raises a task on Bitcoin to enable IPC (see [Tasks](#tasks)). An unmet dependency never stops the service: the **Bitcoin** health check names what is missing and the pool waits on it, starting by itself once Bitcoin is ready and stopping again if Bitcoin goes away. The pool launcher binds the current IPC directory on every launch attempt. The pool binds its listener before receiving a template but accepts miners only after receiving both the initial template and previous-block hash. When it loses the IPC socket it closes its listener and retries; the **Bitcoin** check then fails, which relaunches it against the current IPC directory.

## Network Access and Interfaces

Three interfaces, all bound by the package. The first two are meant to be reached by machines the operator may not own — a pool exists to be connected to — so where they are exposed is the operator's decision.

| Interface id | Type  | Port | Protocol                  | Purpose                                                                                                          |
| ------------ | ----- | ---- | ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pool`       | `p2p` | 3333 | Stratum V2 over Noise TCP | Where translators, JD clients, and native SV2 miners connect                                                     |
| `jds`        | `p2p` | 3334 | Stratum V2 over Noise TCP | The Job Declaration Server; present only while enabled in Configure                                              |
| `monitoring` | `api` | 9090 | HTTP                      | Read-only JSON at `/api/v1/*` (`health`, `state`, `global`, `server`, `clients`), Prometheus at `/metrics`, `/swagger-ui` |

Outbound, the pool reaches only Bitcoin's socket.

## Installation and First-Run Flow

Install generates the authority keypair into `store.json`, raises the critical **Configure** task because the pool cannot start without a payout address, and — through the dependency declaration — raises Bitcoin's IPC task if IPC is off there. Saving Configure clears its task. The service can start right away; it serves work once Bitcoin is running with IPC on, and **Connection Info** then hands the operator what every miner needs.

## Actions

Three user-facing actions; none is hidden.

- **Configure** (`configure`) — run at install and whenever the payout address, Bitcoin network, pool signature, shares-per-minute target, past-job retention, or the Job Declaration Server toggle should change. Bitcoin Network offers Mainnet and Testnet4, and the payout address must be on the selected network. Saves the network to `store.json` and the mining settings to `pool.toml`; the daemon restarts, dropping connected miners. Turning the JDS on adds `[jds]` if absent. Turning it off removes the table and any custom JDS settings.
- **Connection Info** (`connection-info`) — run whenever a miner is being pointed at the pool. Reads `store.json` and the package's own hosts; changes nothing. Returns the authority public key and the non-local `host:port` pairs of the `pool` interface, plus the `jds` interface while enabled.
- **Rotate Authority Key** (`rotate-authority-key`) — run when the secret key may have been exposed. Generates a fresh keypair into `store.json`; the daemon restarts and refuses every miner still holding the old public key. Returns the new public key. Safe to repeat; each run invalidates the previous key.

## Tasks

- **Configure** — raised at install, `critical`, so the service cannot start and shows no ordinary controls until it is saved. Cleared by saving Configure; never returns on its own.
- **Bitcoin → Enable IPC** — raised on the Bitcoin service by this package's dependency declaration whenever Bitcoin's `ipc` setting is off, `important`, so it never stops the pool from starting; the **Bitcoin** health check reports it until it is done and raises it again if it is dismissed while the service runs. Appears on Bitcoin's page, not this one. Cleared when Bitcoin's IPC action has `enableIpc: true`; returns if IPC is later turned off.

## Health Checks

The checks distinguish a running pool from one that has received mining work.

- **Bitcoin** (`bitcoin`) — fails, naming the step, until Bitcoin is installed in a supported version, running, healthy, and its IPC task is done, and while the running pool reports `template_provider_unreachable`. The pool waits on it.

- **Pool Server** (`pool`) — reads the pool's own `/api/v1/state`, green once `ready` is true: the initial template and previous-block hash have arrived and miners are accepted. The reason `starting` reports loading; Bitcoin may still be in initial block download. If the check remains red after its 30 s grace period, `/api/v1/state` and the service log name the reason; `Pool config error` in the log means the configuration was refused.
- **Job Declaration Server** (`jds`) — present only while the JDS is enabled; probes port 3334 once `pool` is green. A failure means its listener is absent; inspect the service log for bind or shutdown errors. The embedded JDS attaches to Bitcoin before the pool becomes ready.

## Backups and Restore

`sdk.Backups.ofVolumes('main', 'startos')` — both volumes are copied wholesale, so a restore brings back the settings and the authority keypair, and miners keep working against the same public key. Nothing is excluded. Both files come back as they were, and the restored pool waits for Bitcoin with IPC enabled before serving work.

## Limitations and Differences

1. Mainnet and testnet4 only. Testnet4 uses the separate Bitcoin (testnet4) service (`bitcoind-testnet`, from its developer's registry, [registry.testnet4.info](https://registry.testnet4.info)); signet and regtest have no StartOS Bitcoin package.
2. Only the Bitcoin Core IPC template provider is supported; upstream's `Sv2Tp` (a hosted or local SV2 Template Provider) is not offered, and Bitcoin must run on the same server.
3. The Job Declaration Server is embedded in the pool and shares its certificate and coinbase script; it cannot be pointed at a different node or run on its own.
4. `supported_extensions` defaults to Worker-Specific Hashrate Tracking and `required_extensions` to none.
5. The package does not pass `--log-file`; logs go to the service log by default.
6. The authority keypair is generated per install. Upstream's published example keypair is never used, so a miner following an upstream tutorial must take the key from Connection Info.
7. Each downstream connection has one payout policy, bound by its first successful channel open. A later channel requesting different coinbase outputs is rejected with `incompatible-payout-mode`; miners sharing a translator connection must use the same policy.
8. On Bitcoin Core 31, the embedded JDS validates declared jobs but cannot propagate solved blocks received through `PushSolution`: upstream requires Bitcoin IPC schema 32 for that path. This does not disable submission of solutions to the pool's own templates.

---

## Quick Reference for AI Consumers

```yaml
package_id: 'stratum-v2-pool'
image: stratumv2/pool_sv2
architectures: [x86_64, aarch64]
subcontainers:
  - pool-sub
volumes:
  main: /data
  startos: null # not mounted
file_models:
  - pool.toml # main, mining settings and JDS enablement
  - store.json # startos, keypair and Bitcoin network
startos_managed_env_vars: [POOL__*] # host settings; override pool.toml
dependencies: [bitcoind, bitcoind-testnet] # whichever Bitcoin Network selects
interfaces:
  pool: { type: p2p, port: 3333 }
  jds: { type: p2p, port: 3334 } # only while the Job Declaration Server is enabled
  monitoring: { type: api, port: 9090 }
actions:
  - configure
  - connection-info
  - rotate-authority-key
tasks:
  - { action: configure, severity: critical }
  - { action: 'bitcoind:ipc', severity: important }
health_checks:
  - bitcoin
  - pool
  - jds # only while the Job Declaration Server is enabled
```
