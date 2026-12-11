# harness-sim

**Self-Improvement Memory (SIM) for LLM-agent harnesses.**

When you switch the LLM behind your coding agent (Kimi → Claude → OpenAI → anything), prompts, rules, skills, and plans tuned for the old model silently regress — and the *why* behind each one is forgotten. SIM keeps a structured memory of every harness tuning decision (root cause → edit → predicted vs. observed outcome → model) and helps you revisit those decisions deliberately.

**One shared core. Multiple harness adapters. Local-first. Git-native. No SaaS. No API keys.**

## What is universal vs. harness-specific?

| Capability | Universal core + CLI | MCP adapter | OpenCode native plugin |
| --- | --- | --- | --- |
| Record/update/validate memory | ✅ | ✅ | ✅ (through agent instructions) |
| Log model switches | ✅ | ✅ | ✅ automatic |
| Consult keep/revise/remove | ✅ | ✅ | ✅ |
| Auto-detect model switches | ❌ | ❌ (client-dependent) | ✅ |
| Works without an LLM/API key | ✅ | ✅ | ✅ |

There is **no single native plug-in ABI shared by every harness**. This package therefore ships one dependency-free implementation with thin adapters rather than pretending the same binary hooks into every client.

## Package contents

| Piece | Path | Role |
| --- | --- | --- |
| Universal core | `core/sim.mjs` | Memory, validation, switch logging, consult recommendations |
| Canary engine | `core/evals.mjs` | Real command execution, per-model reports, regression comparison |
| Universal CLI | `bin/sim.mjs` | `sim status|record|update|switch|consult|validate|bootstrap|eval|mcp` |
| MCP server | `mcp.mjs` | Stdio JSON-RPC tools for MCP-capable clients |
| OpenCode plugin | `src/index.ts` | Automatic per-session model-switch detection |
| OpenCode skill | `skills/harness-memory/` | Record/update/consult/bootstrap workflow |
| Memory template | `memory/SIM.md` | Drop-in per-project memory |
| Validators/tests | `memory/validate.mjs`, `test/` | Structural guard + dependency-free test suite |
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

## Everyday use

Record a tuning decision:

```sh
sim record \
  --root-cause "Agent claims completion without testing" \
  --modification "Require verification output before success claims" \
  --rationale "False completion hides regressions" \
  --predicted "Fewer false completion claims" \
  --model kimi \
  --model-specific no \
  --project /path/to/project
```

After observing it:

```sh
sim update --id P-02 --attempt A01 \
  --observed "Worked on kimi; untested on claude" \
  --decision kept --project /path/to/project
```

When changing models:

```sh
sim consult --model claude --project /path/to/project
sim switch --from kimi --to claude --outcome pending --project /path/to/project
```

The OpenCode plugin performs the switch detection and ledger write automatically on a real model change; other adapters call `consult`/`switch` when the user reports the change.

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
npm test                         # core + CLI + MCP + adapter tests
node memory/validate.mjs         # validate the template
```

Tests require no LLM, harness installation, network, or API key.

## Notes and limits

- Automatic switch detection is guaranteed only by the OpenCode plugin. MCP cannot magically expose the active model in clients that do not provide it.
- State is per-session in `.opencode/harness-memory/.model-state.json` (gitignored), preventing false switches between concurrent sessions.
- Memory is per-project by design.
- This is the **memory + evidence layer**, not an automated harness optimizer. Canaries measure trusted commands; they do not LLM-judge free-form output quality.

## License

MIT — see `LICENSE`. Change the copyright holder to your name before publishing.
