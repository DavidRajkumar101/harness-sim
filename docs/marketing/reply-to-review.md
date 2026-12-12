# Draft reply to the review/summary

Thanks for the accurate write-up! Two quick responses to the flagged gaps:

1. **Demo GIF placeholder** — the recording script is now in the repo at
   `docs/assets/demo.sh` (`asciinema rec` + `agg`), so the GIF is a one-command
   job; will land with the next release.

2. **`eval run` security** — agreed, and it's called out in the README: it
   executes arbitrary local shell commands, so it should only be exposed in
   trusted workspaces. A `SECURITY.md` making that explicit is on the roadmap.

On the "memory + evidence layer, not an optimizer" point — that's deliberate:
SIM records *why* each harness edit exists and gives you per-model evidence
(canary compare), but it never auto-rewrites your prompts. The consult pass
recommends keep/revise/remove; you decide.

Happy to walk through `ARCHITECTURE.md` (component map, per-session switch
detection, consult algorithm) if useful — and PRs for new harness adapters
(Windsurf, Zed, Aider) are very welcome.
