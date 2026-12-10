# Universal SIM Design

## Intent and why

Make Self-Improvement Memory usable across agent harnesses from one open-source package, while keeping the existing OpenCode native auto-detection.

## Goals

- One dependency-free Node core for reading/writing SIM.md, logging switches, validating entries, and producing consult recommendations.
- One universal CLI and one MCP stdio server exposing the same operations.
- Thin, checked-in adapters for OpenCode, Claude Code, Cursor, and Cline.
- Deterministic tests that run without an LLM, API key, or harness installation.

## Non-goals / anti-goals

- Do not claim one native plugin binary works unchanged in every harness.
- Do not silently edit a project's AGENTS.md, CLAUDE.md, or rules during install.
- Do not auto-generate harness edits or add an eval/optimizer in this change.
- Do not leak nego-specific memory into the universal package.

## Approaches

1. **Shared core + MCP/CLI + thin adapters (chosen).** Maximum reuse; MCP works in MCP-capable harnesses; instructions work everywhere. Automatic model detection remains an OpenCode adapter because hook APIs differ.
2. **Native plugin per harness.** Would reproduce hooks where available, but duplicates logic and still cannot cover every harness.
3. **Instruction-only package.** Universally simple, but loses programmatic record/consult/switch operations and testable shared behavior.

The user approved approach 1 by repeatedly asking to continue.

## Constraints and calls

- Node 22+ (matches nego); ESM; no runtime npm dependencies.
- `SIM.md` remains the human source of truth; `.model-state.json` remains per-session machine state.
- Universal operations default to `.opencode/harness-memory/SIM.md` under an explicit project directory.
- Automatic switch detection is only guaranteed by the existing OpenCode plugin; elsewhere the agent calls `sim consult` or `sim switch` when the user mentions a model change.
- MCP is newline-delimited JSON-RPC 2.0 over stdio, with `initialize`, `tools/list`, `tools/call`, `ping`, and notifications tolerated.
