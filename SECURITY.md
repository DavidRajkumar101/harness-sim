# Security Policy

## Reporting a vulnerability

Please report security issues privately via GitHub's
[private vulnerability reporting](https://github.com/DavidRajkumar101/harness-sim/security/advisories/new)
or by opening a security advisory — **do not** open a public issue for
vulnerabilities. We'll acknowledge within 72 hours.

## Scope and threat model

harness-sim is a **local-first developer tool**. It has:

- **No network calls** in the core (`core/sim.mjs`, `core/evals.mjs`), CLI, or MCP server.
- **No telemetry, no API keys, no SaaS.**
- All state lives in your project directory (`.opencode/harness-memory/` or `$SIM_HOME`).

## ⚠️ `sim eval run` executes arbitrary shell commands

`sim eval run --command "…"` runs the given command through the local shell
(`child_process.exec`) with a timeout, in the project directory. This is by
design — canaries are meant to run trusted project commands like `npm test`.

**Rules:**

1. Only run commands you fully trust, in projects you fully trust.
2. **Do not expose the `sim_eval_run` / `sim_eval_compare` MCP tools in untrusted
   workspaces.** An MCP client that can call `sim_eval_run` can execute
   arbitrary commands on your machine. In shared or untrusted repos, configure
   your MCP client to omit those two tools.
3. Prefer pinning commands (`--command "npm test"`) over anything that reads
   remote input (e.g. `curl … | sh`).
4. Eval output (stdout/stderr, capped at 20 000 chars) is stored in
   `evals/reports.jsonl` — treat it as potentially sensitive project data.

## Files written and their sensitivity

| File | Committed? | Notes |
| --- | --- | --- |
| `SIM.md` | yes (your choice) | May contain project-specific root causes and outcomes — review before pushing to a public repo. |
| `evals/reports.jsonl` | yes (your choice) | Contains command output; may leak internal details. |
| `.model-state.json` | **gitignored** | Per-session model IDs; machine-local. |
| `.sim.lock` | transient | Cross-process lock; safe to delete. |

## Concurrency

All mutations to `SIM.md` go through an exclusive file lock (`.sim.lock`,
created with `O_EXCL` + retry) and atomic temp-file rename, so concurrent CLI
processes cannot corrupt the memory file.

## Plugin safety

The OpenCode plugin (`src/index.ts`) wraps all of its work in try/catch and
never throws into a model call — plugin bookkeeping cannot break your session.
It only writes to `.opencode/harness-memory/` inside the project directory.

## Supported versions

Security fixes are applied to the latest release on `main`. We recommend
always running the latest version (`npm update -g harness-sim` / fresh clone).
