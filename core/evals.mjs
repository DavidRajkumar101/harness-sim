import { exec } from "node:child_process"
import { appendFile, mkdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import { normalizeModel, resolvePaths, updateAttempt } from "./sim.mjs"

const execute = promisify(exec)
const MAX_OUTPUT = 20_000

function required(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} is required`)
  return value.trim()
}

function capped(value) {
  return String(value ?? "").slice(-MAX_OUTPUT)
}

async function reportsPath(projectDir) {
  const paths = resolvePaths(projectDir)
  await mkdir(join(paths.memoryDir, "evals"), { recursive: true })
  return join(paths.memoryDir, "evals", "reports.jsonl")
}

export async function listEvals(projectDir = ".") {
  const path = await reportsPath(projectDir)
  let text
  try {
    text = await readFile(path, "utf8")
  } catch (error) {
    if (error?.code === "ENOENT") return []
    throw error
  }
  return text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line))
}

export async function runEval(projectDir, input = {}) {
  const name = input.name?.trim() || "canary"
  const command = required(input.command, "command")
  const model = required(input.model, "model")
  const timeoutMs = Number(input.timeoutMs ?? 120_000)
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("timeoutMs must be positive")

  const startedAt = new Date().toISOString()
  const started = Date.now()
  let exitCode = 0
  let stdout = ""
  let stderr = ""
  let timedOut = false

  try {
    const result = await execute(command, {
      cwd: resolvePaths(projectDir).projectDir,
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    })
    stdout = result.stdout
    stderr = result.stderr
  } catch (error) {
    exitCode = typeof error.code === "number" ? error.code : null
    stdout = error.stdout ?? ""
    stderr = error.stderr ?? error.message
    timedOut = Boolean(error.killed) || /timed out/i.test(error.message)
  }

  const report = {
    name,
    command,
    model,
    normalizedModel: normalizeModel(model),
    startedAt,
    durationMs: Date.now() - started,
    exitCode,
    passed: exitCode === 0 && !timedOut,
    timedOut,
    stdout: capped(stdout),
    stderr: capped(stderr),
  }
  const path = await reportsPath(projectDir)
  await appendFile(path, JSON.stringify(report) + "\n", "utf8")

  if (input.entryId) {
    const evidence = `eval "${name}" on ${model}: ${report.passed ? "PASS" : "FAIL"} (exit ${exitCode ?? "unknown"}, ${report.durationMs}ms, ${startedAt})`
    await updateAttempt(projectDir, {
      id: input.entryId,
      attemptId: input.attemptId,
      observed: evidence,
      decision: input.decision,
    })
    report.evidence = evidence
  }

  return { ...report, reportPath: path }
}

function latest(reports, name, model) {
  const normalized = normalizeModel(model)
  return reports.filter((report) =>
    report.name === name && normalizeModel(report.normalizedModel ?? report.model) === normalized
  ).at(-1)
}

export async function compareEvals(projectDir, input = {}) {
  const from = required(input.from, "from")
  const to = required(input.to, "to")
  const name = input.name?.trim() || "canary"
  const reports = await listEvals(projectDir)
  const baseline = latest(reports, name, from)
  const candidate = latest(reports, name, to)
  if (!baseline) throw new Error(`no "${name}" eval report for model ${from}`)
  if (!candidate) throw new Error(`no "${name}" eval report for model ${to}`)

  const deltaPassed = Number(candidate.passed) - Number(baseline.passed)
  return {
    name,
    from: baseline,
    to: candidate,
    deltaPassed,
    regression: baseline.passed && !candidate.passed,
    improved: !baseline.passed && candidate.passed,
    exitCodeDelta: typeof baseline.exitCode === "number" && typeof candidate.exitCode === "number"
      ? candidate.exitCode - baseline.exitCode
      : null,
  }
}
