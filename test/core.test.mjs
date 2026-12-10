import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  appendSwitch,
  bootstrap,
  consult,
  readMemory,
  recordAttempt,
  status,
  updateAttempt,
  validate,
  validateText,
} from "../core/sim.mjs"

async function project(name) {
  return mkdtemp(join(tmpdir(), `sim-core-${name}-`))
}

const baseInput = {
  rootCause: "Agent skips verification",
  modification: "Require test output before completion",
  rationale: "False completion claims hide regressions",
  predicted: "Fewer false claims",
  model: "kimi",
}

test("bootstrap creates memory and status is readable", async () => {
  const dir = await project("bootstrap")
  const first = await bootstrap(dir)
  assert.equal(first.created, true)
  const second = await bootstrap(dir)
  assert.equal(second.created, false)
  assert.match(second.text, /## Model switches/)
  const info = await status(dir)
  assert.equal(info.entries, 1)
})

test("record merges same root cause and creates/indexes new entries", async () => {
  const dir = await project("record")
  const first = await recordAttempt(dir, baseInput)
  assert.equal(first.createdEntry, true)
  assert.equal(first.entryId, "P-02")
  const second = await recordAttempt(dir, { ...baseInput, modification: "Add CI gate", model: "claude" })
  assert.equal(second.createdEntry, false)
  assert.equal(second.attemptId, "A02")
  const third = await recordAttempt(dir, { ...baseInput, rootCause: "Prompt overfires search", modelSpecific: "yes (kimi)" })
  assert.equal(third.entryId, "P-03")
  const text = await readMemory(dir)
  assert.match(text, /\| P-02 \| Agent skips verification/)
  assert.match(text, /\| P-03 \| Prompt overfires search/)
  assert.match(text, /##### A02/)
})

test("update fills observed, decision, and status on the selected attempt", async () => {
  const dir = await project("update")
  await recordAttempt(dir, baseInput)
  const result = await updateAttempt(dir, {
    id: "P-02",
    attemptId: "A01",
    observed: "Worked on kimi; no change on claude",
    decision: "kept",
    status: "active",
  })
  assert.equal(result.updated, true)
  const text = await readMemory(dir)
  assert.match(text, /\*\*Observed:\*\* Worked on kimi; no change on claude/)
  assert.match(text, /\*\*Decision:\*\* kept/)
})

test("switch replaces placeholder then appends while preserving CRLF", async () => {
  const dir = await project("switch")
  const created = await bootstrap(dir)
  await writeFile(join(dir, ".opencode", "harness-memory", "SIM.md"), created.text.replace(/\n/g, "\r\n"), "utf8")
  await appendSwitch(dir, { from: "kimi", to: "claude", outcome: "kept all" })
  await appendSwitch(dir, { from: "claude", to: "openai", outcome: "revised P-02" })
  const text = await readFile(join(dir, ".opencode", "harness-memory", "SIM.md"), "utf8")
  assert.ok(!text.includes("— | — | —"))
  assert.match(text, /\| kimi \| claude \| kept all \|\r\n\| \d{4}-\d{2}-\d{2} \| claude \| openai \| revised P-02 \|/)
  assert.ok(text.includes("\r\n"))
})

test("consult distinguishes agnostic, model-specific, unverified, target failure, and reverted", async () => {
  const dir = await project("consult")
  await bootstrap(dir)
  await recordAttempt(dir, baseInput)
  await recordAttempt(dir, { ...baseInput, rootCause: "Kimi bullet parsing", modelSpecific: "yes (kimi)", observed: "helped on kimi" })
  await recordAttempt(dir, { ...baseInput, rootCause: "OpenAI JSON parser", modelSpecific: "yes (openai)", observed: "failed on openai" })
  await recordAttempt(dir, { ...baseInput, rootCause: "Old workaround", status: "reverted" })
  const result = await consult(dir, "openai")
  const byCause = Object.fromEntries(result.entries.map((entry) => [entry.rootCause, entry]))
  assert.equal(byCause["Agent skips verification"].keep, "keep")
  assert.equal(byCause["Kimi bullet parsing"].keep, "re-verify")
  assert.equal(byCause["OpenAI JSON parser"].keep, "replace/remove")
  assert.equal(byCause["Old workaround"].keep, "remove")
})

test("validator catches malformed memory and accepts valid memory", async () => {
  const dir = await project("validate")
  await recordAttempt(dir, baseInput)
  assert.equal((await validate(dir)).valid, true)
  const bad = validateText("# Self-Improvement Memory\n")
  assert.equal(bad.valid, false)
  assert.ok(bad.errors.length > 0)
})
