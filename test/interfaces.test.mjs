import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { spawnSync } from "node:child_process"
import { handleRequest } from "../mcp.mjs"

const root = resolve(import.meta.dirname, "..")
const bin = join(root, "bin", "sim.mjs")

async function project(name) {
  return mkdtemp(join(tmpdir(), `sim-if-${name}-`))
}

function cli(dir, ...args) {
  return spawnSync(process.execPath, [bin, ...args, "--project", dir], { encoding: "utf8" })
}

test("CLI bootstraps, records, consults, switches, and validates", async () => {
  const dir = await project("cli")
  let result = cli(dir, "bootstrap")
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).created, true)

  result = cli(dir, "record", "--root-cause", "Parser drops fields", "--modification", "Tighten schema", "--model", "kimi", "--model-specific", "yes (kimi)")
  assert.equal(result.status, 0, result.stderr)
  assert.equal(JSON.parse(result.stdout).entryId, "P-02")

  result = cli(dir, "consult", "--model", "claude")
  assert.equal(JSON.parse(result.stdout).entries.at(-1).keep, "re-verify")

  result = cli(dir, "switch", "--from", "kimi", "--to", "claude")
  assert.equal(JSON.parse(result.stdout).logged, true)

  result = cli(dir, "validate")
  assert.equal(JSON.parse(result.stdout).valid, true)
})

test("MCP handler covers initialize, list, calls, notifications, and errors", async () => {
  const dir = await project("handler")
  const options = { projectDir: dir }
  const init = await handleRequest({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, options)
  assert.equal(init.result.serverInfo.name, "opencode-sim")
  const notification = await handleRequest({ jsonrpc: "2.0", method: "notifications/initialized" }, options)
  assert.equal(notification, null)
  const list = await handleRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" }, options)
  assert.ok(list.result.tools.some((tool) => tool.name === "sim_consult"))
  const call = await handleRequest({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "sim_bootstrap", arguments: {} } }, options)
  assert.equal(call.result.structuredContent.created, true)
  const unknownTool = await handleRequest({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "nope", arguments: {} } }, options)
  assert.equal(unknownTool.error.code, -32602)
  const unknownMethod = await handleRequest({ jsonrpc: "2.0", id: 5, method: "nope" }, options)
  assert.equal(unknownMethod.error.code, -32601)
})

test("MCP stdio accepts newline-delimited JSON-RPC and ignores notifications", async () => {
  const dir = await project("stdio")
  const requests = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "sim_bootstrap", arguments: {} } },
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "sim_switch", arguments: {} } },
    { jsonrpc: "2.0", id: 5, method: "no/such-method" },
  ]
  const run = spawnSync(process.execPath, [join(root, "mcp.mjs")], {
    cwd: dir,
    input: requests.map((request) => JSON.stringify(request)).join("\n") + "\n",
    encoding: "utf8",
    timeout: 15000,
  })
  assert.equal(run.status, 0, run.stderr)
  const responses = run.stdout.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
  assert.equal(responses.length, 5)
  assert.equal(responses[0].result.serverInfo.name, "opencode-sim")
  assert.equal(responses[2].result.structuredContent.created, true)
  assert.equal(responses[3].result.isError, true)
  assert.equal(responses[4].error.code, -32601)
  const text = await readFile(join(dir, ".opencode", "harness-memory", "SIM.md"), "utf8")
  assert.match(text, /## Model switches/)
})
