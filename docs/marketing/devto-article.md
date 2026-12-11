# Dev.to article draft

**Title:** What happens to your AGENTS.md when you switch models? I built harness-sim to find out.

**Tags:** ai, llm, opensource, webdev, agents

---

## The quiet tax of switching models

You spent weeks tuning your coding agent. The `AGENTS.md` is perfect. The
skills are dialed in. Then you switch from Kimi to Claude (or Nemotron, or
whatever's cheapest this week) — and suddenly the agent "feels off."

Some rules silently stop working. Some produce worse output. And because
nobody wrote down *why* each rule exists, you're reverse-engineering your own
harness from scratch.

I hit this enough times that I built **harness-sim**: a local-first,
git-native "self-improvement memory" for LLM-agent harnesses.

## What it actually does

Every harness tuning decision gets recorded in a per-project `SIM.md` as:

```
root cause → edit → predicted outcome → observed outcome → model
```

When you switch models:

1. **Detection** — the OpenCode plugin watches the session and logs the
   switch to a `Model switches` ledger automatically (per-session state, so
   parallel sessions running different models don't false-trigger).
2. **Consult** — `sim consult --model <new>` classifies every entry:
   keep / revise / remove / verify-first, based on what was *observed* on
   that model before.
3. **Advisory** — a short proactive summary of past performance prints
   before you continue, so quality carries over instead of silently dropping.
4. **Evidence** — `sim eval run --command "npm test" --model <m>` for each
   model, then `sim eval compare` tells you with hard numbers whether the
   new model regressed.

```
                 ┌──────────────────────────────────────────────┐
   model switch  │  🔍 detect  →  📒 ledger  →  🧭 consult      │
   kimi ───────► │  🚨 advisory + canary compare                │
                 └──────────────┬───────────────────────────────┘
                                ▼
        .opencode/harness-memory/SIM.md  +  evals/reports.jsonl
```

## Why not just a notes file?

Notes are passive. harness-sim is structured (one entry per root cause,
append-only attempts), per-model (so `kimi` vs `claude` outcomes are
separate), auto-detected (in OpenCode), and backed by canary evidence —
regression flags, not vibes.

## Try it in 30 seconds

```sh
npx -y -p harness-sim sim bootstrap --project .
opencode plugin add github:DavidRajkumar101/harness-sim
```

Works with **OpenCode, Claude Code, Cursor, and Cline** via thin adapters —
one dependency-free Node core, CLI + MCP server, no SaaS, no API keys.
Inspired by the SIM paper (arXiv:2611.18856).

- Repo: https://github.com/DavidRajkumar101/harness-sim
- Architecture deep-dive: ARCHITECTURE.md in the repo
- 19 tests, zero network: `npm test`

## What's next

- Close the brand-new-session detection gap in the OpenCode plugin
- More harness adapters (Windsurf, Zed, …) — PRs welcome
- Richer consult heuristics from accumulated SIM data

If you've ever switched models and felt your agent "get worse" for no reason
you could name — this is for you. Stars/PRs/feedback welcome! ⭐

---

*Originally published on Dev.to — cross-post to Hashnode with the same body.*
