import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { spawnSync } from "node:child_process"
import { compareEvals, listEvals, runEval } from "../core/evals.mjs"
import { readMemory, recordAttempt } from "../core/sim.mjs"
import { handleRequest } from "../mcp.mjs"

const root = resolve(import.meta.dirname, "..")
const bin = join(root, "bin", "sim.mjs")
const passing = `"${process.execPath}" -e "process.exit(0)"`
const failing = `"${process.execPath}" -e "process.exit(1)"`

async function project(name) {
  return mkdtemp(join(tmpdir(), `sim-eval-${name}-`))
}

test("eval runs real commands and records evidence in a SIM attempt", async () => {
  const dir = await project("evidence")
  await recordAttempt(dir, { rootCause: "Eval evidence", modification: "Add canary", model: "kimi" })
  const report = await runEval(dir, {
    name: "unit",
    command: passing,
    model: "nvidia/moonshotai/kimi-k3.1-pro",
    entryId: "P-02",
    attemptId: "A01",
  })
  assert.equal(report.passed, true)
  assert.equal(report.exitCode, 0)
  assert.match(report.evidence, /PASS/)
  const memory = await readMemory(dir)
  assert.match(memory, /eval "unit" on nvidia\/moonshotai\/kimi-k3\.1-pro: PASS/)
})

test("compare detects regression between model reports", async () => {
  const dir = await project("compare")
  await runEval(dir, { name: "unit", command: passing, model: "kimi" })
  await runEval(dir, { name: "unit", command: failing, model: "claude" })
  const comparison = await compareEvals(dir, { name: "unit", from: "kimi", to: "claude" })
  assert.equal(comparison.regression, true)
  assert.equal(comparison.deltaPassed, -1)
  assert.equal((await listEvals(dir)).length, 2)
})

test("CLI and MCP expose the same canary operations", async () => {
  const dir = await project("interfaces")
  let result = spawnSync(process.execPath, [bin, "eval", "run", "--command", passing, "--model", "kimi", "--project", dir], { encoding: "utf8" })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).passed, true)
  result = spawnSync(process.execPath, [bin, "eval", "run", "--command", failing, "--model", "claude", "--project", dir], { encoding: "utf8" })
  assert.equal(JSON.parse(result.stdout).passed, false)
  result = spawnSync(process.execPath, [bin, "eval", "compare", "--from", "kimi", "--to", "claude", "--project", dir], { encoding: "utf8" })
  assert.equal(JSON.parse(result.stdout).regression, true)

  const mcp = await handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "sim_eval_compare", arguments: { from: "kimi", to: "claude" } },
  }, { projectDir: dir })
  assert.equal(mcp.result.structuredContent.regression, true)
})
