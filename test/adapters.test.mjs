import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { spawnSync } from "node:child_process"

const root = resolve(import.meta.dirname, "..")
const required = [
  "adapters/opencode/AGENTS.md",
  "adapters/opencode/mcp.jsonc",
  "adapters/claude-code/CLAUDE.md",
  "adapters/claude-code/.claude/skills/harness-memory/SKILL.md",
  "adapters/claude-code/mcp.json",
  "adapters/cursor/.cursor/rules/sim.mdc",
  "adapters/cursor/mcp.json",
  "adapters/cline/.clinerules/sim.md",
  "adapters/cline/mcp.json",
]

test("all harness adapters are present, complete, and project-agnostic", async () => {
  for (const relative of required) {
    const text = await readFile(join(root, relative), "utf8")
    assert.ok(text.length > 20, `${relative} should not be empty`)
    assert.ok(!/nego|integer paise|Terminal-Bench/i.test(text), `${relative} leaks project-specific content`)
  }
  for (const relative of ["adapters/claude-code/mcp.json", "adapters/cursor/mcp.json", "adapters/cline/mcp.json"]) {
    const config = JSON.parse(await readFile(join(root, relative), "utf8"))
    assert.equal(config.mcpServers.sim.command, "npx")
  }
})

test("installer dry-run makes no files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sim-install-dry-"))
  const run = spawnSync(process.execPath, [join(root, "install.mjs"), "--harness", "cursor", "--project", dir, "--dry-run"], { encoding: "utf8" })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /would-write/)
  await assert.rejects(readFile(join(dir, ".cursor", "rules", "sim.mdc"), "utf8"))
})

test("installer preserves existing files without --force", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sim-install-safe-"))
  const destination = join(dir, ".opencode", "skills", "harness-memory", "SKILL.md")
  await mkdir(join(dir, ".opencode", "skills", "harness-memory"), { recursive: true })
  await writeFile(destination, "DO NOT OVERWRITE", "utf8")
  const run = spawnSync(process.execPath, [join(root, "install.mjs"), "--harness", "opencode", "--project", dir], { encoding: "utf8" })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /skipped/)
  assert.equal(await readFile(destination, "utf8"), "DO NOT OVERWRITE")
})
