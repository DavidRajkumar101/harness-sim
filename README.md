<h1 align="center">harness-sim</h1>

<p align="center">
  <b>Self-Improvement Memory for LLM-agent harnesses</b><br>
  Switch models without losing what worked — remember <i>why</i> every prompt, rule, and skill exists.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/harness-sim"><img src="https://img.shields.io/npm/v/harness-sim.svg" alt="npm version"></a>
  <a href="https://github.com/DavidRajkumar101/harness-sim/actions"><img src="https://img.shields.io/github/actions/workflow/status/DavidRajkumar101/harness-sim/ci.yml?label=CI" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="License: MIT"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D22-blue.svg" alt="Node >= 22"></a>
</p>

<p align="center">
  <b>One shared core · thin adapters for OpenCode, Claude Code, Cursor, Cline · local-first · git-native · no SaaS · no API keys</b>
</p>

---

## The problem

You spent weeks tuning `AGENTS.md`, skills, and rules for **Kimi**. Then you
switch to **Claude** — and half of it silently regresses. Worse, nobody
remembers *why* each rule was added in the first place.

## The fix

```
                 ┌──────────────────────────────────────────────┐
   model switch  │  🔍 detect (OpenCode plugin) / sim switch    │
   kimi ───────► │  📒 log to Model-switches ledger in SIM.md   │
                 │  🧭 consult → keep / revise / remove per rule│
                 │  🚨 proactive advisory + canary eval compare │
                 └──────────────┬───────────────────────────────┘
                                ▼
              <project>/.opencode/harness-memory/SIM.md   (plain git-committed Markdown)
              evals/reports.jsonl                            (per-model canary evidence)
```

Every harness tuning decision is recorded as **root cause → edit → predicted
vs. observed outcome → model**, so the next model switch is a deliberate
review, not a silent regression.

| | Doing nothing | Ad-hoc notes | **harness-sim** |
| --- | --- | --- | --- |
| Remembers *why* each rule exists | ❌ | ⚠️ scattered | ✅ structured, per-project |
| Detects model switches automatically | ❌ | ❌ | ✅ OpenCode plugin (others: one command) |
| Tells you what to keep/revise/remove on switch | ❌ | ❌ | ✅ `sim consult` |
| Proves the new model didn't regress | ❌ | ❌ | ✅ canary eval + compare |
| Git-native, local-first, no SaaS | — | ⚠️ | ✅ plain Markdown in your repo |

## Demo

> 🎬 **Demo GIF goes here** — record a 20-second terminal session:
> `sim bootstrap` → `sim record` → switch model in OpenCode → ledger row
> appears → advisory fires. (Use `asciinema rec` + `agg`, or `terminalizer`.)

![demo placeholder](docs/assets/demo.gif)

## Quick start (30 seconds)

```sh
git clone https://github.com/DavidRajkumar101/harness-sim.git
cd harness-sim
node bin/sim.mjs bootstrap --project /path/to/your/project
node bin/sim.mjs status    --project /path/to/your/project
```

> Once `harness-sim` is published on npm, the same commands work as a
> one-liner: `npx -y -p harness-sim sim bootstrap --project .`

OpenCode users get **automatic** switch detection:

```sh
opencode plugin add github:DavidRajkumar101/harness-sim
```

## What is universal vs. harness-specific?

| Capability | Universal core + CLI | MCP adapter | OpenCode native plugin |
| --- | --- | --- | --- |
| Record/update/validate memory | ✅ | ✅ | ✅ (through agent instructions) |
| Log model switches | ✅ | ✅ | ✅ automatic |
| Consult keep/revise/remove | ✅ | ✅ | ✅ |
| Auto-detect model switches | ❌ | ❌ (client-dependent) | ✅ |
| Works without an LLM/API key | ✅ | ✅ | ✅ |

There is **no single native plug-in ABI shared by every harness**. This package
therefore ships one dependency-free implementation with thin adapters rather
than pretending the same binary hooks into every client.

## How it works

```sh
# Record a tuning decision
sim record --root-cause "Agent claims completion without testing" \
  --modification "Require verification output before success claims" \
  --model kimi --project .

# After observing it
sim update --id P-02 --attempt A01 --observed "Worked on kimi" --decision kept --project .

# When changing models
sim consult --model claude --project .
sim switch  --from kimi --to claude --outcome pending --project .

# Prove the new model didn't regress (canary)
sim eval run     --name unit --command "npm test" --model kimi     --project .
sim eval run     --name unit --command "npm test" --model claude   --project .
sim eval compare --name unit --from kimi --to claude               --project .
```

The OpenCode plugin performs switch detection and the ledger write
automatically on a real model change; other adapters call `consult`/`switch`
when you report the change.

## Package contents

| Piece | Path | Role |
| --- | --- | --- |
| Universal core | `core/sim.mjs` | Memory, validation, switch logging, consult recommendations |
| Canary engine | `core/evals.mjs` | Real command execution, per-model reports, regression comparison |
| Universal CLI | `bin/sim.mjs` | `sim status\|record\|update\|switch\|consult\|validate\|bootstrap\|eval\|mcp` |
| MCP server | `mcp.mjs` | Stdio JSON-RPC tools (`sim_status`, `sim_record`, …) for MCP-capable clients |
| OpenCode plugin | `src/index.ts` | Automatic per-session model-switch detection |
| OpenCode skill | `skills/harness-memory/` | Record/update/consult/bootstrap workflow |
| Memory template | `memory/SIM.md` | Drop-in per-project memory |
| Validators/tests | `memory/validate.mjs`, `test/` | Structural guard + dependency-free test suite (19 tests) |
| Adapters | `adapters/` | Claude Code, Cursor, Cline, OpenCode config/instructions |
| Safe installer | `install.mjs` | Opt-in copies; never overwrites without `--force` |

See **[ARCHITECTURE.md](ARCHITECTURE.md)** for the full component map, data
model, concurrency model, switch-detection flow, and consult algorithm.

## Install

### Universal CLI (any harness, or no harness)

From a checkout:

```sh
node bin/sim.mjs bootstrap --project /path/to/project
node bin/sim.mjs status --project /path/to/project
```

When published:

```sh
npx -y -p harness-sim sim bootstrap --project /path/to/project
```

### MCP (Claude Code, Cursor, Cline, OpenCode, other MCP clients)

Use the adapter config for your client from [`adapters/`](adapters/README.md). The standard command is:

```sh
npx -y -p harness-sim sim mcp
```

For a local checkout, use:

```json
{
  "mcpServers": {
    "sim": {
      "command": "node",
      "args": ["/absolute/path/to/harness-sim/mcp.mjs"]
    }
  }
}
```

MCP tools: `sim_status`, `sim_bootstrap`, `sim_record`, `sim_update`, `sim_switch`, `sim_consult`, `sim_validate`, `sim_eval_run`, `sim_eval_compare`, `sim_eval_list`.

### OpenCode automatic detection

```sh
opencode plugin add github:DavidRajkumar101/harness-sim
```

or copy `src/index.ts` to `~/.config/opencode/plugins/sim-model-detect/index.ts`.

Install the workflow skill and memory safely:

```sh
node install.mjs --harness opencode --project /path/to/project
# also supports: claude-code, cursor, cline
# inspect first: add --dry-run; replace existing destinations only with --force
```

Then `/reload` OpenCode (or restart).

## Canary evaluations

Run a trusted local command against each model and compare the latest reports:

```sh
sim eval run --name unit --command "npm test" --model kimi --project /path/to/project
sim eval run --name unit --command "npm test" --model claude --project /path/to/project
sim eval compare --name unit --from kimi --to claude --project /path/to/project
```

Reports are appended to `evals/reports.jsonl` under the memory directory. Add `--entry P-02`
(and optionally `--attempt A01`) to write a PASS/FAIL evidence line into that SIM attempt.

**Security:** `eval run` executes arbitrary local shell commands. Use only commands and projects
you trust; MCP clients should expose it only in trusted workspaces.

## Memory paths

The default is `.opencode/harness-memory/SIM.md` for compatibility. Set `SIM_HOME` to relocate
memory for other harnesses:

```sh
SIM_HOME=.sim sim status --project /path/to/project
```

## Memory model

Each `SIM.md` entry is one **root cause** with append-only **attempts**: modification, rationale, predicted outcome, observed outcome, and model provenance. Entries merge by root cause; history is never deleted. The `Model switches` ledger records model transitions and their outcomes.

## Verification

```sh
npm test                         # core + CLI + MCP + adapter tests (19 tests)
node memory/validate.mjs         # validate the template
```

Tests require no LLM, harness installation, network, or API key.

## Notes and limits

- Automatic switch detection is guaranteed only by the OpenCode plugin. MCP cannot magically expose the active model in clients that do not provide it.
- State is per-session in `.opencode/harness-memory/.model-state.json` (gitignored), preventing false switches between concurrent sessions.
- Memory is per-project by design.
- This is the **memory + evidence layer**, not an automated harness optimizer. Canaries measure trusted commands; they do not LLM-judge free-form output quality.

## Contributing

PRs welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) — new harness adapters are the highest-impact contribution.

## Security

`sim eval run` executes local shell commands — only use it in trusted projects,
and don't expose the eval MCP tools in untrusted workspaces. See
[SECURITY.md](SECURITY.md) for the full policy and how to report vulnerabilities.

## License

MIT — see `LICENSE`.
