# Harness adapters

All adapters call the same dependency-free core (`core/sim.mjs`) through the CLI or MCP.
They contain no harness-optimization logic of their own.

| Harness | Instruction adapter | MCP config | Automatic switch detection |
| --- | --- | --- | --- |
| OpenCode | Root `AGENTS.md` + `skills/harness-memory/` | `opencode/mcp.jsonc` | Yes, via `src/index.ts` plugin |
| Claude Code | `claude-code/CLAUDE.md` + `.claude/skills/` | `claude-code/mcp.json` | Manual (`sim consult` / `sim switch`) |
| Cursor | `cursor/.cursor/rules/sim.mdc` | `cursor/mcp.json` | Manual |
| Cline | `cline/.clinerules/sim.md` | `cline/mcp.json` | Manual |

The MCP snippets use the published package runner:
`npx -y -p opencode-sim sim mcp`.
For a local checkout, replace that command with `node /absolute/path/to/opencode-sim/mcp.mjs`.

MCP capability varies by client/version. Where MCP is unavailable, the same operations
work through the CLI and instruction adapter.
