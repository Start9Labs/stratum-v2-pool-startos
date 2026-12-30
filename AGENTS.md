# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **Merge into the live `pool.toml`; never regenerate it at startup.**
- **Pass StartOS listener addresses, keys and Bitcoin IPC wiring through `poolEnv`.** Upstream merges the environment into its TOML input; an omitted env var cannot clear a table.
- **Never fall back to upstream's published example keypair, and never log the secret half.** `generateAuthorityKeypair()` must keep SRI's encoding — base58check of the bare secret, and of the x-only public key behind a little-endian u16 version 1; check it against upstream's example pair after touching it.
- **Keep the authority secret key out of the container.** Upstream refuses to start when given it; `issueStaticKey()` signs a certificate for each launch instead.
- **Mount Bitcoin's `ipc` directory, not its socket, and keep the `link-ipc-socket` oneshot.** A dependency mount is always a directory, and upstream looks for `<data_dir>/[testnet4/]node.sock` while Bitcoin publishes `bitcoin-core.sock`; each network's `socketLink` in `utils.ts` must reproduce that layout exactly, or the pool fails at connect time.
