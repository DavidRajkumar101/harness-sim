#!/usr/bin/env node
import {
  appendSwitch,
  bootstrap,
  consult,
  readMemory,
  recordAttempt,
  status,
  updateAttempt,
  validate,
} from "../core/sim.mjs"

const USAGE = `Usage: sim <command> [--project DIR] [options]

Commands:
  bootstrap                 Create SIM.md if absent
  status                    Show memory path, entries, and switches
  record                    Add a root-cause attempt
  update                    Fill observed outcome/decision/status
  switch                    Log a model switch (--from OLD --to NEW)
  consult                   Recommend keep/revise/remove (--model MODEL)
  validate                  Validate SIM.md structure
  eval run                  Run a canary command (--command CMD --model MODEL)
  eval compare              Compare latest reports (--from OLD --to NEW)
  eval list                 List stored eval reports
  mcp                       Start the MCP stdio server

Record options: --root-cause TEXT --modification TEXT [--rationale TEXT]
  [--predicted TEXT] [--observed TEXT] [--decision TEXT] [--model MODEL]
  [--model-specific VALUE] [--status VALUE] [--artifact PATH] [--date YYYY-MM-DD]
Update options: --id P-01 [--attempt A01] [--observed TEXT] [--decision TEXT] [--status VALUE]
Any input-taking command also accepts --input '{"json":"object"}'.`

function parseArgs(argv) {
  const options = {}
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--help" || arg === "-h") options.help = true
    else if (arg.startsWith("--")) {
      const [rawKey, inline] = arg.slice(2).split("=", 2)
      const key = rawKey.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
      if (inline !== undefined) options[key] = inline
      else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) options[key] = argv[++i]
      else options[key] = true
    } else positional.push(arg)
  }
  return { options, positional }
}

function inputFrom(options) {
  const input = options.input ? JSON.parse(options.input) : { ...options }
  delete input.input
  delete input.project
  delete input.help
  return input
}

async function main() {
  const { options, positional } = parseArgs(process.argv.slice(2))
  const command = positional[0]
  if (options.help || !command) {
    console.log(USAGE)
    return
  }
  const project = options.project ?? process.cwd()
  const input = inputFrom(options)
  let result
  switch (command) {
    case "bootstrap":
      result = await bootstrap(project)
      break
    case "status":
      result = await status(project)
      break
    case "record":
      result = await recordAttempt(project, input)
      break
    case "update":
      result = await updateAttempt(project, { ...input, attemptId: input.attemptId ?? input.attempt })
      break
    case "switch":
      result = await appendSwitch(project, input)
      break
    case "consult":
      result = await consult(project, input.model ?? input.targetModel)
      break
    case "validate":
      result = await validate(project)
      break
    case "eval": {
      const { runEval, compareEvals } = await import("../core/evals.mjs")
      const action = positional[1]
      if (action === "run") result = await runEval(project, { ...input, entryId: input.entryId ?? input.entry })
      else if (action === "compare") result = await compareEvals(project, input)
      else if (action === "list") {
        const { listEvals } = await import("../core/evals.mjs")
        result = await listEvals(project)
      } else throw new Error("eval requires run, compare, or list")
      break
    }
    case "mcp": {
      const { startMcpServer } = await import("../mcp.mjs")
      startMcpServer({ projectDir: project })
      return
    }
    default:
      throw new Error(`unknown command "${command}"\n\n${USAGE}`)
  }
  console.log(JSON.stringify(result, null, 2))
}

main().catch((error) => {
  console.error(`sim: ${error.message}`)
  process.exitCode = 1
})
