# harness-sim — Architecture

## 1. Problem statement

An LLM-agent **harness** is the scaffolding around the model: `AGENTS.md`, skills,
plans, client config, MCP servers, and model settings. When the **policy model**
changes (Kimi → Claude → Nemotron → …), every tuned instruction silently
regresses, and the *why* behind each edit is forgotten. There is no durable,
structured record connecting a harness edit to the root cause that motivated it
and the observed outcome under a specific model.

**harness-sim** provides that record: a per-project, git-native
**Self-Improvement Memory (SIM)** plus tooling to detect model switches,
consult the memory, and verify the new model with canary evaluations.

## 2. Design principles

| Principle | How it is enforced |
| --- | --- |
| **Local-first, git-native** | Memory is a plain `SIM.md` inside the project; no SaaS, no API keys, no network at runtime. |
| **One core, thin adapters** | All logic lives in dependency-free ESM (`core/`). Harnesses (OpenCode, Claude Code, Cursor, Cline) get config files + instructions only. |
| **Harness-agnostic core** | `core/sim.mjs` knows nothing about any client; it operates on a directory path. |
| **Automatic detection where possible** | Only OpenCode exposes a plugin API, so only its adapter auto-detects switches; other adapters call `sim switch` manually. |
| **Append-only history** | Entries merge by root cause; attempts are never deleted — regressions are recorded, not erased. |
| **Never break the host** | The OpenCode plugin wraps everything in try/catch and never throws into the model call. |
| **Concurrency-safe** | Cross-process file lock + atomic temp-file rename on every mutation. |

## 3. Component map

```
harness-sim/
├── core/
│   ├── sim.mjs        # Universal memory engine: paths, locking, record/update/switch/consult/validate/status/bootstrap
│   └── evals.mjs      # Canary engine: run trusted commands, store per-model reports, compare for regressions
├── bin/sim.mjs        # Universal CLI (`sim …`) — thin wrapper over core/
├── mcp.mjs            # MCP stdio JSON-RPC server exposing sim_* tools (same operations as CLI)
├── src/index.ts       # OpenCode plugin `sim.model-detect` (auto switch detection)
├── install.mjs        # Safe installer: copies adapters/skill into a project, never overwrites without --force
├── memory/
│   ├── SIM.md         # Memory template (drop-in per project)
│   ├── validate.mjs   # Structural validator for SIM.md
│   └── advise.mjs     # Proactive advisory summary after a model switch
├── skills/harness-memory/SKILL.md   # Agent workflow skill (record/update/consult/bootstrap)
├── adapters/
│   ├── opencode/      # AGENTS.md + mcp.jsonc
│   ├── claude-code/   # CLAUDE.md + mcp.json + skill
│   ├── cursor/        # .cursor/rules/sim.mdc + mcp.json
│   └── cline/         # .clinerules/sim.md + mcp.json
└── test/              # 19 dependency-free node:test tests
```

**Data flow:** `CLI / MCP / plugin` → `core/sim.mjs` (or `core/evals.mjs`) →
filesystem under `<project>/.opencode/harness-memory/` (or `$SIM_HOME`).

## 4. Storage layout (per project)

```
<project>/
└── .opencode/harness-memory/          # override with SIM_HOME=…
    ├── SIM.md                         # the memory (committed to git)
    ├── .model-state.json              # per-session model state (gitignored)
    ├── .sim.lock                      # transient cross-process lock (gitignored)
    └── evals/
        └── reports.jsonl              # one JSON line per canary run (committed)
```

- `resolvePaths(projectDir)` in `core/sim.mjs` computes all four paths.
- `SIM_HOME` env var relocates the whole memory dir without changing `projectDir`.

### SIM.md structure

1. **When to use** — trigger table.
2. **Model switches** — ledger table `| Date | From | To | Outcome |`.
3. **Schema** — entry anatomy.
4. **Index** — table `| ID | Root cause | Model-specific | Status |`, kept in sync with entries on every mutation.
5. **Entries** — one block per root cause (`### P-01 — …`) with fields
   `Root cause`, `Model-specific`, `Status`, `Artifact`, and an append-only
   `#### Attempts` list (`A01`, `A02`, …) each holding `Modification`,
   `Rationale`, `Predicted`, `Observed`, `Decision`, `Model`.

## 5. Concurrency & atomicity

Every mutating operation in `core/sim.mjs` runs inside `withLock(projectDir, …)`:

1. `open(lockPath, "wx")` — exclusive create; retry 200×25 ms, then throw.
2. The lock file stores `{ pid, at }` for debugging.
3. Writes go to `<path>.<pid>.<ts>.tmp` then `rename()` — atomic on POSIX and Windows.
4. Lock is always released in `finally`.

CRLF vs LF is detected per file (`eolOf`) and preserved on rewrite, so the
memory file stays byte-stable across editors on different OSes.

## 6. Model-switch detection (OpenCode plugin)

`src/index.ts` hooks `ctx.session.hook("context", …)`:

```
context event (model, sessionID)
        │
        ▼
in-memory cache[sessionID]?
   ├─ yes, same model  → ignore
   ├─ yes, changed     → mid-session switch: persist + append ledger row + inject note
   └─ no (first sight) → persist; compare with .model-state.json
                          ├─ resumed on different model → append ledger row + inject note
                          └─ same/new → just persist
```

- **Per-session state** (`.model-state.json` keyed by `sessionID`) avoids false
  positives when concurrent sessions run different models on one project.
- The ledger row is appended by `appendLedgerSwitch()` — it replaces the
  `| — | — | — |` placeholder on first use, then appends; robust to CRLF.
- A one-time **system note** is injected telling the agent to run the
  `harness-memory` consult pass and fill in the ledger outcome.
- All errors are caught and logged — plugin bookkeeping can never break a
  model call.

Other harnesses have no plugin ABI, so their adapters instruct the agent to
run `sim switch --from … --to …` when the user reports a change.

## 7. Consult algorithm

`consult(projectDir, { model })` classifies every entry for the target model:

| Class | Rule | Recommendation |
| --- | --- | --- |
| Agnostic | `model-specific: no` and no model-specific attempt | **keep** |
| Model-specific, verified on target | an attempt with `model: target` and decision kept/revised | **keep** (cite attempt) |
| Model-specific, failed on target | attempt with target model and decision removed/reverted | **replace/remove** |
| Unverified on target | model-specific but no attempt for target model | **verify before relying** |
| Reverted | latest decision is `reverted` | **removed** |

Model matching uses `normalizeModel()` — friendly aliases (`kimi`, `claude`)
map to full `provider/id` keys, so `kimi` matches `nvidia/moonshotai/kimi-k3.1-pro`.

## 8. Canary evaluations (`core/evals.mjs`)

```
sim eval run --name unit --command "npm test" --model kimi
        │  exec(command, { timeout }) — output capped at 20 000 chars
        ▼
append { name, model, command, exitCode, stdout, stderr, durationMs, at } to evals/reports.jsonl
        │  optionally write a PASS/FAIL evidence line into a SIM attempt (--entry P-02 --attempt A01)
        ▼
sim eval compare --name unit --from kimi --to nemotron
        │  latest report per model → deltaPassed / deltaFailed
        ▼
{ regression: boolean, improved: boolean, details… }
```

**Security:** `eval run` executes arbitrary local shell commands. It is meant
for trusted commands in trusted workspaces only; MCP clients should expose it
accordingly.

## 9. Proactive advisory (`memory/advise.mjs`)

After a detected switch (or on demand via `npm run advise`), the advisory
script reads the latest eval comparison and the ledger, then prints a short
summary — e.g. *"Transition to `nemotron-3.5-bolt-e4b` showed no regression
against baseline; review entry P-11 before complex tasks."* — so the agent
continues with the same quality instead of silently regressing.

## 10. Extension: adding a new harness

1. Create `adapters/<harness>/` with an MCP config pointing at
   `npx -y -p harness-sim sim mcp` and a short instruction file telling the
   agent when to call `sim_record` / `sim_switch` / `sim_consult`.
2. Add a dry-run test in `test/adapters.test.mjs` asserting the files exist
   and contain no absolute paths.
3. If the harness exposes a plugin API, add a small `src/<harness>.ts` that
   mirrors `src/index.ts` (detect model change → append ledger → inject note).

No changes to `core/` should be needed — that is the point of the adapter split.

## 11. Testing

`npm test` runs 19 `node:test` suites covering: core CRUD + locking +
concurrency, model-alias matching, `SIM_HOME`, validator, consult
classification, eval run/compare, CLI end-to-end, MCP handler + stdio
JSON-RPC, adapter file presence, and installer dry-run/force semantics.
No LLM, network, harness install, or API key is required.
