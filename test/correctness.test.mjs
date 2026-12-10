import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  bootstrap,
  modelMatches,
  normalizeModel,
  readMemory,
  recordAttempt,
  resolvePaths,
  status,
  updateAttempt,
  validate,
} from "../core/sim.mjs"

const base = {
  rootCause: "Index correctness",
  modification: "Add a guard",
  rationale: "Keep memory consistent",
  predicted: "No stale metadata",
}

test("update synchronizes entry fields and the Index table", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sim-index-"))
  await recordAttempt(dir, base)
  await updateAttempt(dir, {
    id: "P-02",
    status: "superseded",
    modelSpecific: "yes (claude)",
    artifact: ".claude/skills/harness-memory/SKILL.md",
  })
  const text = await readMemory(dir)
  assert.match(text, /\| P-02 \| Index correctness \| yes \(claude\) \| superseded \|/)
  assert.match(text, /\*\*Artifact:\*\* \.claude\/skills\/harness-memory\/SKILL\.md/)
})

test("model aliases match friendly names and full provider IDs", () => {
  assert.equal(normalizeModel("nvidia/moonshotai/kimi-k3.1-pro"), "kimi")
  assert.equal(normalizeModel("anthropic/claude-opus-5.5"), "claude")
  assert.equal(normalizeModel("opencode-go/deepseek-v4-pro"), "deepseek")
  assert.equal(normalizeModel("openai/gpt-5.2"), "openai")
  assert.ok(modelMatches("kimi", "helped on nvidia/moonshotai/kimi-k3.1-pro"))
  assert.ok(modelMatches("claude", "worked on claude-opus-5.5"))
  assert.ok(!modelMatches("openai", "worked on claude"))
})

test("SIM_HOME redirects memory without changing projectDir", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sim-home-"))
  const previous = process.env.SIM_HOME
  process.env.SIM_HOME = ".sim"
  try {
    const paths = resolvePaths(dir)
    assert.equal(paths.simPath, join(dir, ".sim", "SIM.md"))
    assert.equal(paths.projectDir, dir)
    await bootstrap(dir)
    assert.equal((await status(dir)).path, join(dir, ".sim", "SIM.md"))
  } finally {
    if (previous === undefined) delete process.env.SIM_HOME
    else process.env.SIM_HOME = previous
  }
})

test("concurrent mutations are serialized without losing entries", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sim-concurrent-"))
  await Promise.all(Array.from({ length: 8 }, (_, i) =>
    recordAttempt(dir, { ...base, rootCause: `Concurrent cause ${i}`, modification: `Edit ${i}` })
  ))
  const info = await status(dir)
  assert.equal(info.entries, 9) // template example + eight new entries
  assert.equal((await validate(dir)).valid, true)
  const text = await readMemory(dir)
  for (let i = 0; i < 8; i++) assert.ok(text.includes(`Concurrent cause ${i}`))
})
