import { copyFile, mkdir, readFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))

function args(argv) {
  const result = { harness: "opencode", project: process.cwd(), global: false, dryRun: false, force: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--global") result.global = true
    else if (arg === "--dry-run") result.dryRun = true
    else if (arg === "--force") result.force = true
    else if (arg === "--harness") result.harness = argv[++i]
    else if (arg === "--project") result.project = argv[++i]
    else if (arg === "--help" || arg === "-h") result.help = true
    else throw new Error(`unknown option: ${arg}`)
  }
  return result
}

const USAGE = `Usage: node install.mjs [--harness opencode|claude-code|cursor|cline]
  [--project DIR] [--global] [--dry-run] [--force]

Installs only skill/rule files and a SIM.md template. It never edits your
AGENTS.md, CLAUDE.md, Cursor rules, Cline rules, or MCP configuration.
--global installs the skill under your home config (OpenCode/Claude Code only).
--dry-run prints the plan without writing; --force replaces existing destinations.`

function planFor(options) {
  const home = homedir()
  const project = options.project
  if (options.global) {
    if (options.harness === "opencode") {
      return [{ from: join(here, "skills", "harness-memory", "SKILL.md"), to: join(home, ".config", "opencode", "skills", "harness-memory", "SKILL.md") }]
    }
    if (options.harness === "claude-code") {
      return [{ from: join(here, "adapters", "claude-code", ".claude", "skills", "harness-memory", "SKILL.md"), to: join(home, ".claude", "skills", "harness-memory", "SKILL.md") }]
    }
    throw new Error(`--global is not supported for ${options.harness}; use --project`)
  }

  const skill = {
    "opencode": { from: join(here, "skills", "harness-memory", "SKILL.md"), to: join(project, ".opencode", "skills", "harness-memory", "SKILL.md") },
    "claude-code": { from: join(here, "adapters", "claude-code", ".claude", "skills", "harness-memory", "SKILL.md"), to: join(project, ".claude", "skills", "harness-memory", "SKILL.md") },
    "cursor": { from: join(here, "adapters", "cursor", ".cursor", "rules", "sim.mdc"), to: join(project, ".cursor", "rules", "sim.mdc") },
    "cline": { from: join(here, "adapters", "cline", ".clinerules", "sim.md"), to: join(project, ".clinerules", "sim.md") },
  }[options.harness]
  if (!skill) throw new Error(`unknown harness: ${options.harness}`)
  return [skill, { from: join(here, "memory", "SIM.md"), to: join(project, ".opencode", "harness-memory", "SIM.md") }]
}

async function exists(path) {
  try {
    await readFile(path)
    return true
  } catch {
    return false
  }
}

async function main() {
  const options = args(process.argv.slice(2))
  if (options.help) {
    console.log(USAGE)
    return
  }
  const plan = planFor(options)
  const results = []
  for (const item of plan) {
    const present = await exists(item.to)
    if (present && !options.force) {
      results.push({ ...item, action: options.dryRun ? "would-skip" : "skipped" })
      continue
    }
    results.push({ ...item, action: options.dryRun ? "would-write" : "written" })
    if (!options.dryRun) {
      await mkdir(dirname(item.to), { recursive: true })
      await copyFile(item.from, item.to)
    }
  }
  console.log(JSON.stringify({ harness: options.harness, global: options.global, dryRun: options.dryRun, results }, null, 2))
  console.log("\nMCP/instruction setup is manual and non-destructive; see adapters/README.md.")
  console.log("Automatic model-switch detection requires the OpenCode plugin; other adapters use `sim consult` or `sim switch`.")
}

main().catch((error) => {
  console.error(`install: ${error.message}`)
  process.exitCode = 1
})
