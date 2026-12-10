#!/usr/bin/env node
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"
import {
  appendSwitch,
  bootstrap,
  consult,
  recordAttempt,
  status,
  updateAttempt,
  validate,
} from "./core/sim.mjs"
import { compareEvals, listEvals, runEval } from "./core/evals.mjs"

const VERSION = "0.3.0"

export const toolDefinitions = [
  { name: "sim_status", description: "Read SIM memory status", inputSchema: { type: "object", properties: {} } },
  { name: "sim_bootstrap", description: "Create SIM.md if absent", inputSchema: { type: "object", properties: {} } },
  {
    name: "sim_record",
    description: "Record a harness tuning attempt under a root cause",
    inputSchema: {
      type: "object",
      properties: {
        rootCause: { type: "string" }, modification: { type: "string" }, rationale: { type: "string" },
        predicted: { type: "string" }, observed: { type: "string" }, decision: { type: "string" },
        model: { type: "string" }, modelSpecific: { type: "string" }, status: { type: "string" }, artifact: { type: "string" },
      },
      required: ["rootCause", "modification"],
    },
  },
  {
    name: "sim_update",
    description: "Update observed outcome, decision, or entry status",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" }, attemptId: { type: "string" }, observed: { type: "string" }, decision: { type: "string" }, status: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "sim_switch",
    description: "Append a policy-model switch to the ledger",
    inputSchema: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" }, outcome: { type: "string" }, date: { type: "string" } },
      required: ["from", "to"],
    },
  },
  {
    name: "sim_consult",
    description: "Recommend keep/revise/replace/remove for a target model",
    inputSchema: { type: "object", properties: { targetModel: { type: "string" } }, required: ["targetModel"] },
  },
  {
    name: "sim_eval_run",
    description: "Run a trusted local canary command and store its result",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" }, command: { type: "string" }, model: { type: "string" },
        timeoutMs: { type: "number" }, entryId: { type: "string" }, attemptId: { type: "string" }, decision: { type: "string" },
      },
      required: ["command", "model"],
    },
  },
  {
    name: "sim_eval_compare",
    description: "Compare the latest canary reports for two models",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" }, from: { type: "string" }, to: { type: "string" } },
      required: ["from", "to"],
    },
  },
  { name: "sim_eval_list", description: "List stored canary reports", inputSchema: { type: "object", properties: {} } },
  { name: "sim_validate", description: "Validate SIM.md structure", inputSchema: { type: "object", properties: {} } },
]

export async function executeTool(name, args = {}, projectDir = process.cwd()) {
  switch (name) {
    case "sim_status": return status(projectDir)
    case "sim_bootstrap": return bootstrap(projectDir)
    case "sim_record": return recordAttempt(projectDir, args)
    case "sim_update": return updateAttempt(projectDir, args)
    case "sim_switch": return appendSwitch(projectDir, args)
    case "sim_consult": return consult(projectDir, args.targetModel)
    case "sim_eval_run": return runEval(projectDir, args)
    case "sim_eval_compare": return compareEvals(projectDir, args)
    case "sim_eval_list": return listEvals(projectDir)
    case "sim_validate": return validate(projectDir)
    default: throw new Error(`unknown tool: ${name}`)
  }
}

function response(id, result) {
  return { jsonrpc: "2.0", id, result }
}

function errorResponse(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } }
}

export async function handleRequest(request, { projectDir = process.cwd() } = {}) {
  const id = request?.id
  const notification = id === undefined
  try {
    if (!request || request.jsonrpc !== "2.0" || typeof request.method !== "string") {
      return notification ? null : errorResponse(id, -32600, "invalid JSON-RPC request")
    }
    if (request.method.startsWith("notifications/")) return null
    switch (request.method) {
      case "initialize":
        return response(id, {
          protocolVersion: request.params?.protocolVersion ?? "2024-11-05",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "opencode-sim", version: VERSION },
        })
      case "ping":
        return response(id, {})
      case "tools/list":
        return response(id, { tools: toolDefinitions })
      case "tools/call": {
        const name = request.params?.name
        if (!toolDefinitions.some((tool) => tool.name === name)) {
          return errorResponse(id, -32602, `unknown tool: ${name}`)
        }
        const args = request.params?.arguments ?? {}
        if (typeof args !== "object" || args === null || Array.isArray(args)) {
          return errorResponse(id, -32602, "arguments must be an object")
        }
        try {
          const result = await executeTool(name, args, projectDir)
          return response(id, {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
            structuredContent: result,
          })
        } catch (error) {
          return response(id, { content: [{ type: "text", text: error.message }], isError: true })
        }
      }
      default:
        return notification ? null : errorResponse(id, -32601, `method not found: ${request.method}`)
    }
  } catch (error) {
    return notification ? null : errorResponse(id, -32603, error.message)
  }
}

export function startMcpServer({ projectDir = process.cwd() } = {}) {
  let buffer = ""
  let queue = Promise.resolve()
  const handleLine = (line) => {
    queue = queue.then(async () => {
      if (!line.trim()) return
      let request
      try {
        request = JSON.parse(line)
      } catch {
        process.stdout.write(JSON.stringify(errorResponse(null, -32700, "parse error")) + "\n")
        return
      }
      const result = await handleRequest(request, { projectDir })
      if (result) process.stdout.write(JSON.stringify(result) + "\n")
    }).catch((error) => {
      process.stderr.write(`sim mcp: ${error.message}\n`)
    })
  }
  process.stdin.on("data", (chunk) => {
    buffer += chunk.toString("utf8")
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) handleLine(line)
  })
  process.stdin.on("end", async () => {
    if (buffer.trim()) handleLine(buffer)
    await queue
  })
  process.stdin.resume()
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startMcpServer()
}
