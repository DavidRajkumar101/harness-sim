# Show HN draft

**Title (pick one):**
- Show HN: harness-sim – git-native memory so switching LLM models doesn't silently break your agent setup
- Show HN: harness-sim – remember why every prompt/rule exists, across model switches (OpenCode, Claude Code, Cursor, Cline)

**Body:**

Hi HN — I built **harness-sim**, an MIT-licensed, local-first "self-improvement
memory" for LLM coding-agent harnesses.

The problem: you tune AGENTS.md, skills, and rules for one model (say Kimi),
then switch to another (Claude, Nemotron, …) and half of it silently
regresses — and nobody remembers *why* each rule was added.

harness-sim keeps a per-project, git-committed `SIM.md` recording every tuning
decision as **root cause → edit → predicted vs. observed outcome → model**.
When the model changes:

- the OpenCode plugin **auto-detects the switch** (per-session state, so
  concurrent sessions don't false-trigger) and logs it to a ledger,
- `sim consult` tells you **keep / revise / remove** per entry for the new model,
- a **proactive advisory** summarizes past performance before you continue,
- `sim eval run/compare` runs a canary command (e.g. `npm test`) on both
  models and flags **regressions with hard evidence** in `evals/reports.jsonl`.

One dependency-free core (Node ≥22, no API keys, no network) with thin
adapters for **OpenCode, Claude Code, Cursor, and Cline** — CLI + MCP server
(`npx -y -p harness-sim sim mcp`). Inspired by the SIM paper
(arXiv:2611.18856).

```sh
npx -y -p harness-sim sim bootstrap --project .
opencode plugin add github:DavidRajkumar101/harness-sim   # auto switch detection
```

Repo: https://github.com/DavidRajkumar101/harness-sim
Architecture: https://github.com/DavidRajkumar101/harness-sim/blob/main/ARCHITECTURE.md

19 dependency-free tests, `npm test`. Happy to answer questions — especially
"how is this different from just a notes file?" (short answer: it's structured,
per-model, auto-detected, and gives you regression evidence, not vibes.)

**Best time to post:** Tuesday–Thursday, 9–11am ET.
