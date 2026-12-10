# Self-Improvement Memory (SIM) — maintain in every project

Every project keeps a **Self-Improvement Memory** that records *why* each harness
decision (rules, skills, instructions, plans) exists and how it actually
performed, so the harness can be re-tuned deliberately — not blind — when the
policy model changes. Use the `harness-memory` skill throughout.

1. **Bootstrap** `.opencode/harness-memory/SIM.md` in any project that lacks one.
2. **Record** every harness edit — root cause → edit → predicted/observed outcome
   → model — into that project's `SIM.md`. Append; never delete history.
3. **Consult** SIM before and after any policy-model change (e.g. Kimi → Claude,
   Claude → OpenAI, or anything): report a keep/revise/replace/remove table per
   entry, driven by each entry's `model-specific` flag and per-model `observed`
   history.
4. **Log** every model switch in the project's *Model switches* ledger, even if
   nothing needed to change.

When the user mentions switching models, or the session's model differs from the
latest ledger entry, run the consult pass proactively.
