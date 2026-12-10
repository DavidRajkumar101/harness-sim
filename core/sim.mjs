import { mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises"
import { dirname, isAbsolute, join, resolve } from "node:path"

const MEMORY_REL = join(".opencode", "harness-memory")
const STATE_FILE = ".model-state.json"
const LOCK_FILE = ".sim.lock"

export function resolvePaths(projectDir = ".") {
  const root = resolve(projectDir)
  const configured = process.env.SIM_HOME?.trim()
  const memoryDir = configured
    ? isAbsolute(configured) ? resolve(configured) : resolve(root, configured)
    : join(root, MEMORY_REL)
  return {
    projectDir: root,
    memoryDir,
    simPath: join(memoryDir, "SIM.md"),
    statePath: join(memoryDir, STATE_FILE),
    lockPath: join(memoryDir, LOCK_FILE),
  }
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms))

async function withLock(projectDir, operation) {
  const { memoryDir, lockPath } = resolvePaths(projectDir)
  await mkdir(memoryDir, { recursive: true })
  let handle
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      handle = await open(lockPath, "wx")
      await handle.writeFile(JSON.stringify({ pid: process.pid, at: new Date().toISOString() }))
      break
    } catch (error) {
      if (error?.code !== "EEXIST") throw error
      if (attempt === 199) throw new Error(`SIM memory is locked by another process: ${lockPath}`)
      await sleep(25)
    }
  }
  try {
    return await operation()
  } finally {
    if (handle) await handle.close().catch(() => {})
    await unlink(lockPath).catch(() => {})
  }
}

const MINIMAL_SIM = `# Self-Improvement Memory (SIM)\n\n## When to use\n\nUse the harness-memory skill to record, update, and consult this file.\n\n## Model switches\n\n| Date | From | To | Outcome (kept / revised / removed) |\n| --- | --- | --- | --- |\n| — | — | — | *(record the first real switch here)* |\n\n## Schema\n\nEach entry is one root cause with append-only attempts.\n\n## Index\n\n| ID | Root cause | Model-specific | Status |\n| --- | --- | --- | --- |\n\n## Entries\n`

function eolOf(text) {
  return text.includes("\r\n") ? "\r\n" : "\n"
}

function cleanCell(value) {
  return String(value ?? "").replace(/[|\r\n]+/g, " ").trim()
}

function required(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${name} is required and must be a non-empty string`)
  }
  return value.trim()
}

async function readText(path) {
  try {
    return await readFile(path, "utf8")
  } catch (error) {
    if (error?.code === "ENOENT") return undefined
    throw error
  }
}

async function writeText(path, text) {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temp, text, "utf8")
  await rename(temp, path)
}

async function templateText() {
  const packaged = await readText(new URL("../memory/SIM.md", import.meta.url))
  return packaged ?? MINIMAL_SIM
}

export async function bootstrap(projectDir = ".") {
  const paths = resolvePaths(projectDir)
  const existing = await readText(paths.simPath)
  if (existing !== undefined) return { created: false, path: paths.simPath, text: existing }
  const text = await templateText()
  await writeText(paths.simPath, text)
  return { created: true, path: paths.simPath, text }
}

export async function readMemory(projectDir = ".") {
  return (await bootstrap(projectDir)).text
}

export async function writeMemory(projectDir, text) {
  required(text, "text")
  const paths = resolvePaths(projectDir)
  await writeText(paths.simPath, text)
  return text
}

function parseEntries(text) {
  const lines = text.split(/\r?\n/)
  const starts = []
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^### (P-\d+)\s+—\s+(.*)$/)
    if (match) starts.push({ index: i, id: match[1], title: match[2].trim() })
  }
  return starts.map((start, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : lines.length
    const body = lines.slice(start.index, end).join("\n")
    const field = (name) => body.match(new RegExp(`^- \\*\\*${name}:\\*\\*\\s*(.*)$`, "m"))?.[1]?.trim() ?? ""
    const attempts = [...body.matchAll(/^##### (A\d+)\s+—\s+(.*)$/gm)].map((m) => ({
      id: m[1],
      heading: m[2],
      observed: body.slice(m.index).match(/^- \*\*Observed:\*\*\s*(.*)$/m)?.[1]?.trim() ?? "",
      decision: body.slice(m.index).match(/^- \*\*Decision:\*\*\s*(.*)$/m)?.[1]?.trim() ?? "",
    }))
    return {
      ...start,
      end,
      body,
      rootCause: field("Root cause"),
      modelSpecific: field("Model-specific"),
      status: field("Status") || "open",
      artifact: field("Artifact"),
      attempts,
    }
  })
}

function sameCause(entry, cause) {
  const wanted = cause.trim().toLowerCase().replace(/\s+/g, " ")
  return [entry.title, entry.rootCause].some((value) =>
    value.trim().toLowerCase().replace(/\s+/g, " ") === wanted
  )
}

function nextId(entries, prefix, width) {
  const max = entries.reduce((n, entry) => Math.max(n, Number(entry.id.slice(prefix.length)) || 0), 0)
  return `${prefix}${String(max + 1).padStart(width, "0")}`
}

function formatAttempt(id, input) {
  return [
    `##### ${id} — ${input.date ?? new Date().toISOString().slice(0, 10)} · ${cleanCell(input.model ?? "unknown")}`,
    `- **Modification:** ${cleanCell(input.modification)}`,
    `- **Rationale:** ${cleanCell(input.rationale)}`,
    `- **Predicted:** ${cleanCell(input.predicted)}`,
    `- **Observed:** ${cleanCell(input.observed)}`,
    `- **Decision:** ${cleanCell(input.decision ?? "pending")}`,
  ].join("\n")
}

function formatEntry(id, input) {
  return [
    `### ${id} — ${cleanCell(input.rootCause)}`,
    "",
    `- **Root cause:** ${cleanCell(input.rootCause)}`,
    `- **Model-specific:** ${cleanCell(input.modelSpecific ?? "no")}`,
    `- **Status:** ${cleanCell(input.status ?? "active")}`,
    `- **Artifact:** ${cleanCell(input.artifact ?? "AGENTS.md")}`,
    "",
    "#### Attempts",
    "",
    formatAttempt("A01", input),
  ].join("\n")
}

function addIndexRow(text, id, input) {
  const eol = eolOf(text)
  const lines = text.split(eol)
  const indexStart = lines.findIndex((line) => line.trim() === "## Index")
  if (indexStart === -1) return text
  let insertAt = -1
  for (let i = indexStart + 1; i < lines.length; i++) {
    if (/^\| P-\d+ \|/.test(lines[i])) insertAt = i
    else if (insertAt !== -1) break
    else if (i > indexStart + 4 && lines[i].startsWith("## ")) break
  }
  const row = `| ${id} | ${cleanCell(input.rootCause)} | ${cleanCell(input.modelSpecific ?? "no")} | ${cleanCell(input.status ?? "active")} |`
  if (insertAt !== -1) lines.splice(insertAt + 1, 0, row)
  else {
    const separator = lines.findIndex((line, i) => i > indexStart && /^\|\s*---/.test(line))
    if (separator === -1) return text
    lines.splice(separator + 1, 0, row)
  }
  return lines.join(eol)
}

async function recordAttemptUnlocked(projectDir, input = {}) {
  required(input.rootCause, "rootCause")
  required(input.modification, "modification")
  let text = await readMemory(projectDir)
  const eol = eolOf(text)
  const normalized = text.replace(/\r\n/g, "\n")
  const entries = parseEntries(normalized)
  const existing = entries.find((entry) => sameCause(entry, input.rootCause))

  if (existing) {
    const lines = normalized.split("\n")
    const attemptId = nextId(existing.attempts.map((a) => ({ id: a.id })), "A", 2)
    const blockEnd = existing.end
    let insertAt = blockEnd
    while (insertAt > existing.index + 1 && (lines[insertAt - 1].trim() === "" || lines[insertAt - 1].trim() === "---")) {
      insertAt--
    }
    lines.splice(insertAt, 0, "", formatAttempt(attemptId, input))
    text = lines.join("\n")
    await writeMemory(projectDir, text.replace(/\n/g, eol))
    return { entryId: existing.id, attemptId, createdEntry: false, path: resolvePaths(projectDir).simPath }
  }

  const id = nextId(entries, "P-", 2)
  const entryText = formatEntry(id, input)
  const separator = normalized.includes("### P-") ? "\n\n---\n\n" : "\n\n"
  text = normalized.replace(/\s*$/, "") + separator + entryText + "\n"
  text = addIndexRow(text, id, input)
  await writeMemory(projectDir, text.replace(/\n/g, eol))
  return { entryId: id, attemptId: "A01", createdEntry: true, path: resolvePaths(projectDir).simPath }
}

export async function recordAttempt(projectDir, input = {}) {
  return withLock(projectDir, () => recordAttemptUnlocked(projectDir, input))
}

async function updateAttemptUnlocked(projectDir, input = {}) {
  const id = required(input.id, "id")
  let text = (await readMemory(projectDir)).replace(/\r\n/g, "\n")
  const eol = eolOf(await readMemory(projectDir))
  const entries = parseEntries(text)
  const entry = entries.find((candidate) => candidate.id === id)
  if (!entry) throw new Error(`entry ${id} not found`)
  const attemptId = input.attemptId ?? entry.attempts.at(-1)?.id
  if (!attemptId) throw new Error(`entry ${id} has no attempts`)

  const lines = text.split("\n")
  const attemptStart = lines.findIndex((line, i) =>
    i >= entry.index && i < entry.end && line.startsWith(`##### ${attemptId} `)
  )
  if (attemptStart === -1) throw new Error(`attempt ${attemptId} not found in ${id}`)
  let attemptEnd = entry.end
  for (let i = attemptStart + 1; i < entry.end; i++) {
    if (lines[i].startsWith("##### ") || lines[i].startsWith("### ")) {
      attemptEnd = i
      break
    }
  }
  const replaceAttemptField = (field, value) => {
    if (value === undefined) return
    const index = lines.findIndex((line, i) =>
      i >= attemptStart && i < attemptEnd && line.startsWith(`- **${field}:**`)
    )
    if (index !== -1) lines[index] = `- **${field}:** ${cleanCell(value)}`
  }
  const replaceEntryField = (field, value, indexCell) => {
    if (value === undefined) return
    const cleaned = cleanCell(value)
    const index = lines.findIndex((line, i) =>
      i >= entry.index && i < entry.end && line.startsWith(`- **${field}:**`)
    )
    if (index !== -1) lines[index] = `- **${field}:** ${cleaned}`
    const indexRow = lines.findIndex((line) => line.startsWith(`| ${id} |`))
    if (indexRow !== -1) {
      const cells = lines[indexRow].split("|")
      cells[indexCell] = ` ${cleaned} `
      lines[indexRow] = cells.join("|")
    }
  }
  replaceAttemptField("Observed", input.observed)
  replaceAttemptField("Decision", input.decision)
  replaceEntryField("Status", input.status, 4)
  replaceEntryField("Model-specific", input.modelSpecific, 3)
  replaceEntryField("Artifact", input.artifact)
  await writeMemory(projectDir, lines.join("\n").replace(/\n/g, eol))
  return { entryId: id, attemptId, updated: true }
}

export async function updateAttempt(projectDir, input = {}) {
  return withLock(projectDir, () => updateAttemptUnlocked(projectDir, input))
}

async function appendSwitchUnlocked(projectDir, input = {}) {
  const from = required(input.from, "from")
  const to = required(input.to, "to")
  const original = await readMemory(projectDir)
  const eol = eolOf(original)
  const lines = original.split(eol)
  const headerIdx = lines.findIndex((line) => line.includes("| Date |") && line.includes("| From |"))
  if (headerIdx === -1) throw new Error("Model switches ledger not found")
  let separator = -1
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (/^\|\s*---/.test(lines[i])) {
      separator = i
      break
    }
  }
  if (separator === -1) throw new Error("Model switches ledger separator not found")
  const date = input.date ?? new Date().toISOString().slice(0, 10)
  const row = `| ${cleanCell(date)} | ${cleanCell(from)} | ${cleanCell(to)} | ${cleanCell(input.outcome ?? "pending")} |`
  let placeholder = -1
  let lastData = separator
  for (let i = separator + 1; i < lines.length; i++) {
    if (!lines[i].startsWith("|")) break
    lastData = i
    if (/^\|\s*—\s*\|\s*—\s*\|/.test(lines[i])) {
      placeholder = i
      break
    }
  }
  if (placeholder !== -1) lines[placeholder] = row
  else lines.splice(lastData + 1, 0, row)
  await writeMemory(projectDir, lines.join(eol))
  return { from, to, outcome: input.outcome ?? "pending", logged: true }
}

export async function appendSwitch(projectDir, input = {}) {
  return withLock(projectDir, () => appendSwitchUnlocked(projectDir, input))
}

export function normalizeModel(value) {
  const text = String(value ?? "").trim().toLowerCase()
  if (!text) return ""
  if (/kimi|moonshot/.test(text)) return "kimi"
  if (/claude|anthropic|opus|sonnet|haiku/.test(text)) return "claude"
  if (/openai|gpt-|\bgpt\b|\bo[134](?:-|\b)/.test(text)) return "openai"
  if (/gemini|google/.test(text)) return "gemini"
  if (/deepseek/.test(text)) return "deepseek"
  if (/grok|xai/.test(text)) return "grok"
  return text
}

export function modelMatches(target, text) {
  const wanted = normalizeModel(target)
  const haystack = String(text ?? "").toLowerCase()
  return Boolean(wanted) && (normalizeModel(haystack).includes(wanted) || haystack.includes(String(target).toLowerCase()))
}

function targetInText(target, text) {
  return modelMatches(target, text)
}

export async function consult(projectDir, targetModel) {
  const target = required(targetModel, "targetModel")
  const text = await readMemory(projectDir)
  const entries = parseEntries(text.replace(/\r\n/g, "\n"))
  const decisions = entries.map((entry) => {
    const observed = entry.attempts.map((attempt) => attempt.observed).join("; ")
    const modelField = entry.modelSpecific.toLowerCase()
    const specific = !/^(no\b|no\s*\(|false\b)/.test(modelField)
    if (entry.status === "reverted") {
      return { id: entry.id, rootCause: entry.title, keep: "remove", action: "leave reverted", reason: "entry is reverted" }
    }
    if (entry.status === "superseded") {
      return { id: entry.id, rootCause: entry.title, keep: "replace", action: "review superseding attempt", reason: "entry is superseded" }
    }
    if (/regress|failed|failure|worse|revert/i.test(observed) && targetInText(target, observed)) {
      return { id: entry.id, rootCause: entry.title, keep: "replace/remove", action: `replace or remove on ${target}`, reason: "observed regression on target" }
    }
    if (!specific) {
      return { id: entry.id, rootCause: entry.title, keep: "keep", action: `re-verify on ${target}`, reason: "model-agnostic root cause" }
    }
    if (targetInText(target, observed)) {
      return { id: entry.id, rootCause: entry.title, keep: "keep", action: `keep and re-verify on ${target}`, reason: "already observed on target" }
    }
    return {
      id: entry.id,
      rootCause: entry.title,
      keep: "re-verify",
      action: `re-verify on ${target}; revise/remove if the failure is absent`,
      reason: `model-specific (${entry.modelSpecific}); no target observation`,
    }
  })
  return { targetModel: target, entries: decisions, total: decisions.length }
}

export function validateText(text) {
  const errors = []
  for (const section of ["## When to use", "## Model switches", "## Schema", "## Index", "## Entries"]) {
    if (!text.includes(section)) errors.push(`missing section ${section}`)
  }
  const entries = parseEntries(text.replace(/\r\n/g, "\n"))
  if (entries.length === 0) errors.push("no entries found")
  for (const entry of entries) {
    for (const field of ["Root cause", "Model-specific", "Status", "Artifact"]) {
      if (!entry.body.includes(`**${field}:**`)) errors.push(`${entry.id} missing ${field}`)
    }
    if (!entry.body.includes("#### Attempts")) errors.push(`${entry.id} missing Attempts`)
    for (const field of ["Modification", "Rationale", "Predicted", "Observed", "Decision"]) {
      if (!entry.body.includes(`**${field}:**`)) errors.push(`${entry.id} missing ${field}`)
    }
  }
  const indexRows = [...text.matchAll(/^\| P-\d+ \|/gm)].length
  if (indexRows !== entries.length) errors.push(`index rows ${indexRows} != entries ${entries.length}`)
  if (new Set(entries.map((entry) => entry.id)).size !== entries.length) errors.push("duplicate entry IDs")
  return { valid: errors.length === 0, errors, stats: { entries: entries.length, indexRows } }
}

export async function validate(projectDir = ".") {
  const text = await readMemory(projectDir)
  return { path: resolvePaths(projectDir).simPath, ...validateText(text) }
}

export async function status(projectDir = ".") {
  const paths = resolvePaths(projectDir)
  const text = await readMemory(projectDir)
  const entries = parseEntries(text.replace(/\r\n/g, "\n"))
  const switches = [...text.matchAll(/^\| \d{4}-\d{2}-\d{2} \|/gm)].length
  return { path: paths.simPath, entries: entries.length, switches, entriesDetail: entries.map((e) => ({ id: e.id, rootCause: e.title, status: e.status })) }
}
