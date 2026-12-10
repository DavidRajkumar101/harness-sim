# opencode-sim

**Self-Improvement Memory (SIM) for OpenCode harnesses.**

When you switch the LLM behind your coding agent (Kimi → Claude → OpenAI → anything), the prompts, rules, skills, and plans you tuned for the old model silently regress — and you've forgotten *why* each one was added. SIM fixes that: it keeps a structured memory of every harness tuning decision (root cause → edit → predicted vs. observed outcome → which model), and a plugin that **auto-detects the model switch** and prompts you to re-verify what to keep, revise, replace, or remove.

Local-first. Git-native. No SaaS. No API keys.

## What's in the box

| Piece | Path | Role |
| --- | --- | --- |
| **Plugin** | `src/index.ts` | `sim.model-detect` — detects model changes (per-session) and auto-appends to the switch ledger |
| **Skill** | `skills/harness-memory/SKILL.md` | `harness-memory` — the record / update / consult / bootstrap workflow |
| **Memory template** | `memory/SIM.md` | The `SIM.md` store you drop into each project |
| **Validator** | `memory/validate.mjs` | Structural guard (`node memory/validate.mjs`) |
| **Guidance** | `AGENTS.md` | Instructions to add to your global/project `AGENTS.md` |

## How it works

```
Kimi (baseline) ──you switch──▶ Claude
                                  │
      your first message ────────▶ plugin detects ≠ baseline
                                  │
                        appends "Kimi → Claude" to the ledger + injects a note
                                  │
                        agent runs the Consult pass → keep / revise / remove
```

Every harness edit gets a **SIM entry**:

```
### P-01 — short root-cause label
- Root cause:      the recurring problem
- Model-specific:  yes | no   (+ which model)
- Status:          open | active | superseded | reverted
- Artifact:        path to the harness file it modified
#### Attempts
##### A01 — 2026-01-01 · kimi-k3.1-pro
- Modification:  what changed
- Rationale:     why it should fix the root cause
- Predicted:     what you expected before trying
- Observed:      what actually happened, on which model
- Decision:      kept | reverted | revised
```

## Install

### 1. Plugin (auto model-switch detection)

```sh
opencode plugin add github:<you>/opencode-sim
```

or, manually:

```sh
mkdir -p ~/.config/opencode/plugins/sim-model-detect
cp src/index.ts ~/.config/opencode/plugins/sim-model-detect/index.ts
```

### 2. Skill (record / consult workflow)

```sh
node install.mjs
```

or manually:

```sh
mkdir -p ~/.config/opencode/skills/harness-memory
cp skills/harness-memory/SKILL.md ~/.config/opencode/skills/harness-memory/SKILL.md
```

### 3. Guidance + per-project memory

- Append `AGENTS.md` to `~/.config/opencode/AGENTS.md` (or your project's `AGENTS.md`).
- Copy `memory/SIM.md` into each project at `.opencode/harness-memory/SIM.md`, or let the
  agent bootstrap it on first use.

Then `/reload` OpenCode (or restart).

## Verify

```sh
node memory/validate.mjs            # validate a project's SIM.md (or pass a path)
```

## Project layout

```
src/index.ts                 plugin (server part)
skills/harness-memory/       the workflow skill
memory/SIM.md                SIM template (copy into projects)
memory/validate.mjs          structural validator
AGENTS.md                    guidance snippet
install.mjs                  installs the skill globally
```

## Notes

- State is **per-session** (`.opencode/harness-memory/.model-state.json`, gitignored), so
  concurrent sessions running different models don't false-trigger.
- The memory is **per-project** by design — a prompt tweak for Claude in project A shouldn't
  leak into project B.
- This is the *memory layer*. It does not auto-generate harness edits (no optimizer) and does
  not measure output quality (no evals) — it records *why* decisions exist and flags when to
  revisit them.

## License

MIT — see `LICENSE`. (Change the copyright holder in `LICENSE` to your name.)
