# Self-Improvement Memory (SIM)

> Memory of the **OpenCode harness improvement process**, so that when the policy
> model changes (or the harness is otherwise re-tuned), the optimizer knows *why*
> each instruction, rule, skill, or plan exists and *how it actually performed* —
> instead of re-deriving that knowledge from scratch.

This file implements **SIM** — the running log of harness tuning decisions for
this project. It works with the `harness-memory` skill and the `sim.model-detect`
plugin from [`harness-sim`](https://github.com/DavidRajkumar101/harness-sim).

- **Harness** = the prompt/instruction scaffolding that wraps the LLM:
  `AGENTS.md`, project skills (`.opencode/skills/`), plans, `opencode.json(c)`,
  MCP/model settings.
- **Policy model** = the LLM OpenCode is configured to run.
- **Record** here every time a harness edit is *proposed* and (after it is tried)
  its *observed* outcome, even when the edit regresses or fails.

---

## When to use

| Trigger | Action |
| --- | --- |
| You (or the agent) add/change/remove a rule, skill, instruction, or plan | **Record** a new attempt under its root cause (create the entry if new) |
| A harness edit has been tried and you saw how it behaved | **Update** the attempt's *Observed outcome* + *Decision* |
| You are changing the policy model (or deciding what to keep) | **Consult** — run the keep/revise/replace/remove pass |
| You actually switched the policy model | **Record** the switch in the *Model switches* ledger + append outcomes |

Use the `harness-memory` skill for the full workflow.

---

## Model switches

Append-only log of policy-model transitions and the outcome of each consult
pass. With arbitrary switching (e.g. Kimi → Claude → OpenAI, or any model),
this is the running record of which harness edits survived each transition and
which had to be revised.

| Date | From | To | Outcome (kept / revised / removed) |
| --- | --- | --- | --- |
| — | — | — | *(record the first real switch here)* |

---

## Schema

Each entry is one **root cause** (a recurring harness problem). It accumulates an
append-only list of **attempts** (edits made to fix it), each with its rationale,
predicted vs. observed outcome, and provenance.

```text
### P-<NN> — <short root-cause label>

- **Root cause:**   <the recurring problem, one or two sentences>
- **Model-specific:** yes | no   (+ which model, if yes)
- **Status:**       open | active | superseded | reverted
- **Artifact:**     <path to the harness file(s) this modifies>

#### Attempts

##### A<NN> — <YYYY-MM-DD> · <model>
- **Modification:** <what changed, concretely>
- **Rationale:**    <why this should fix the root cause>
- **Predicted:**    <what we expected before trying>
- **Observed:**     <what actually happened, and on which model>
- **Decision:**     kept | reverted | revised  (+ why)
```

Rules:

- **Merge, don't duplicate.** Two edits that address the same root cause go under
  one entry; do not create a second entry with the same root-cause text.
- **Append.** Never delete older attempts; mark the entry `superseded`/`reverted`
  instead. History is the whole point.
- **Record before evaluating predictions, fill in after.** *Predicted* is written
  at proposal time; *Observed* and *Decision* after the edit has been tried.
- **Record failures too.** A reverted or regressing edit is evidence.

---

## Index

| ID | Root cause | Model-specific | Status |
| --- | --- | --- | --- |
| P-01 | (example) Agent claims completion without running verification | no | active |

---

## Entries

*(Add your first entry here. Example below — delete when you record a real one.)*

### P-01 — (example) Agent claims completion without running verification

- **Root cause:** The agent reports tasks as done without running the build/tests,
  so regressions slip through unnoticed.
- **Model-specific:** no
- **Status:** active
- **Artifact:** `.opencode/skills/`

#### Attempts

##### A01 — 2026-01-01 · <model>
- **Modification:** Added a verification-before-completion rule.
- **Rationale:** The failure mode is a missing step, not a model-specific parse
  issue, so a model-agnostic rule should apply everywhere.
- **Predicted:** Fewer false "done" claims; regressions caught before commit.
- **Observed:** *(fill in after trying)*
- **Decision:** kept
