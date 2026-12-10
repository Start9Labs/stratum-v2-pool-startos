# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

**Start every task at the recipe index** — `../start-technologies/projects/start-sdk/docs/src/recipes.md`
(or <https://docs.start9.com/packaging/recipes.html>). It maps an intent ("prompt the user to create
admin credentials", "expose a web UI") to the constructs, the reference pages, and a named production
package to copy. Find the recipe before you read this package's neighbours: a package you reach by
grepping may be non-conformant, and the recipe outranks it.

Freshly scaffolded? Work the
[New Package Checklist](../start-technologies/projects/start-sdk/docs/src/new-package-checklist.md)
(or <https://docs.start9.com/packaging/new-package-checklist.html>) from top to bottom. It is a
guide page, not a file in this repo — read it, don't copy it in.

Keep `README.md` (technical reference for an AI support or administering agent) and
`instructions.md` (end-user docs) in sync with your changes. This file restates neither:
whoever changes the package has both, so it carries only what they don't — repo mechanics,
a change that looks right and is not, where the next thing gets added, a naming trap, a
build or test invocation particular to this repo.

**Fix a defect you spot rather than reporting it** — you have the package open and the
context to be sure. File **a GitHub issue on this repo** only when the call isn't yours to
make: you can't pin the cause down, two defensible fixes exist, or it's too large to ride on
the work in hand. An open issue is a report, not a queue — implement one when you're asked
to or when it's labelled `Approved`, then close it with `Closes #<n>`.

Don't record work in the repo instead: no `TODO.md`, no `NOTES.md`, no `PLAN.md`. What you
verified, tried, and decided belongs in the commit message and the PR body.

## This repo

- **Merge into the live `pool.toml`; never regenerate it at startup.**
- **Pass StartOS listener addresses, keys and Bitcoin IPC wiring through `poolEnv`.** Upstream merges the environment into its TOML input; an omitted env var cannot clear a table.
- **Never fall back to upstream's published example keypair, and never log the secret half.** `generateAuthorityKeypair()` must keep SRI's encoding — base58check of the bare secret, and of the x-only public key behind a little-endian u16 version 1; check it against upstream's example pair after touching it.
- **Mount Bitcoin's `ipc` directory, not its socket, and keep the `link-ipc-socket` oneshot.** A dependency mount is always a directory, and upstream looks for `<data_dir>/[testnet4/]node.sock` while Bitcoin publishes `bitcoin-core.sock`; each network's `socketLink` in `utils.ts` must reproduce that layout exactly, or the pool fails at connect time.
