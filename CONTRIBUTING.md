# Contributing to harness-sim

Thanks for your interest! harness-sim is MIT-licensed and welcomes
contributions of all sizes — code, docs, adapters for new harnesses, and
bug reports.

## Quick start for contributors

```sh
git clone https://github.com/DavidRajkumar101/harness-sim.git
cd harness-sim
npm install        # only needed for the @opencode/plugin types
npm test           # 19 dependency-free tests, no LLM/network/API key needed
node memory/validate.mjs   # validate the SIM.md template
```

## What makes a good contribution

- **New harness adapter** — the highest-impact contribution. See
  `adapters/README.md` and `ARCHITECTURE.md` §10 ("Extension: adding a new
  harness"). Add a dry-run test in `test/adapters.test.mjs`.
- **Core improvements** in `core/sim.mjs` / `core/evals.mjs` — keep them
  dependency-free and harness-agnostic; all harness-specific behavior goes
  in adapters or `src/index.ts`.
- **Docs** — clearer examples, a demo GIF, translations.
- **Bug reports** — please include your OS, Node version, harness, and the
  exact `sim` command that failed.

## Ground rules

1. **Never break the host.** The OpenCode plugin must catch its own errors —
   plugin bookkeeping must not fail a model call.
2. **Append-only memory.** Never delete or rewrite SIM history; record
   regressions instead of erasing them.
3. **Local-first.** No network calls, no API keys, no telemetry in the core.
4. **Tests first.** Every behavior change needs a `node:test` case. Run
   `npm test` before opening a PR — CI runs it too.
5. **Concurrency-safe.** All `SIM.md` mutations go through the file lock in
   `core/sim.mjs` (`withLock`) and atomic temp-file rename.

## Pull requests

1. Fork, branch (`feat/…`, `fix/…`, `docs/…`), commit with clear messages.
2. Run `npm test` and `node memory/validate.mjs`.
3. Open a PR against `main` with: what changed, why, and how you tested it.
4. Keep PRs small and focused — one change per PR.

## Good first issues

Look for issues labeled `good first issue` — typically new adapters,
documentation, or small validator improvements.

## Code of conduct

Be respectful and constructive. This project follows the
[Contributor Covenant](https://www.contributor-covenant.org/) — harassment
of any kind is not tolerated.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](../LICENSE).
