import { Plugin } from "@opencode/plugin"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

/**
 * sim-model-detect
 *
 * Detects a change of the policy model *within a session* (or when a session is
 * resumed on a different model), then:
 *   1. appends the from -> to row to the "Model switches" ledger in SIM.md, and
 *   2. injects a one-time instruction telling the agent to run the SIM consult
 *      pass and fill in the outcome.
 *
 * Brand-new sessions are covered too: a project-level `lastModel` hint in the
 * state file lets a session that starts fresh on a different model than the
 * project last ran on be logged as a switch ("new session" reason).
 *
 * State is tracked PER SESSION (`.opencode/harness-memory/.model-state.json`,
 * a map keyed by sessionID). This deliberately avoids the false positives that
 * a single project-wide "current model" produces when several sessions run
 * different models concurrently on the same project.
 */

const STATE_REL = join(".opencode", "harness-memory", ".model-state.json")
const SIM_REL = join(".opencode", "harness-memory", "SIM.md")

interface SessionRecord {
  model: string
  at: string
}

interface State {
  sessions: Record<string, SessionRecord>
  /** Project-level hint: last model any session ran on. Used only to detect
   *  brand-new sessions that start on a different model. */
  lastModel?: string
}

function modelKey(model: { providerID: string; id: string; variant?: string }): string {
  return `${model.providerID}/${model.id}`
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8")
  } catch {
    return undefined
  }
}

async function readState(dir: string): Promise<State> {
  const raw = await readIfExists(join(dir, STATE_REL))
  if (!raw) return { sessions: {} }
  try {
    const parsed = JSON.parse(raw) as Partial<State>
    return {
      sessions: parsed && parsed.sessions ? parsed.sessions : {},
      lastModel: typeof parsed?.lastModel === "string" ? parsed.lastModel : undefined,
    }
  } catch {
    return { sessions: {} }
  }
}

async function writeState(dir: string, state: State): Promise<void> {
  await mkdir(join(dir, ".opencode", "harness-memory"), { recursive: true })
  await writeFile(join(dir, STATE_REL), JSON.stringify(state, null, 2) + "\n")
}

/**
 * Append (or write the first) row to the "Model switches" ledger in SIM.md.
 * Robust to CRLF/LF line endings and to the presence/absence of the placeholder
 * row. Returns false when SIM.md is missing or the ledger cannot be located, so
 * the caller can fall back to the injected note.
 */
async function appendLedgerSwitch(dir: string, from: string, to: string): Promise<boolean> {
  const text = await readIfExists(join(dir, SIM_REL))
  if (!text) return false

  const eol = text.includes("\r\n") ? "\r\n" : "\n"
  const lines = text.split(eol)

  const headerIdx = lines.findIndex((l) => l.includes("| Date |") && l.includes("| From |"))
  if (headerIdx === -1) return false

  let sepIdx = -1
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (/^\|\s*---/.test(lines[i])) {
      sepIdx = i
      break
    }
  }
  if (sepIdx === -1) return false

  const newRow = `| ${today()} | ${from} | ${to} | pending |`

  let placeholderIdx = -1
  for (let i = sepIdx + 1; i < lines.length; i++) {
    const l = lines[i]
    if (!l.startsWith("|")) break
    if (/^\|\s*—\s*\|\s*—\s*\|/.test(l)) {
      placeholderIdx = i
      break
    }
  }

  if (placeholderIdx !== -1) {
    lines[placeholderIdx] = newRow
  } else {
    let lastDataIdx = sepIdx
    for (let i = sepIdx + 1; i < lines.length; i++) {
      if (lines[i].startsWith("|")) lastDataIdx = i
      else break
    }
    lines.splice(lastDataIdx + 1, 0, newRow)
  }

  await writeFile(join(dir, SIM_REL), lines.join(eol))
  return true
}

export default Plugin.define({
  id: "sim.model-detect",
  async setup(ctx) {
    // In-memory cache: sessionID -> last model seen in this server run.
    // Avoids file I/O on every tool-driven continuation while still detecting
    // mid-session model changes.
    const cache = new Map<string, string>()

    async function persist(dir: string, sessionID: string, model: string, setLast = false): Promise<void> {
      const state = await readState(dir)
      state.sessions[sessionID] = { model, at: new Date().toISOString() }
      if (setLast) state.lastModel = model
      await writeState(dir, state)
    }

    async function resolveDir(sessionID: string): Promise<string | undefined> {
      try {
        const session = (await ctx.session.get({ sessionID })) as {
          directory?: string
          location?: { directory?: string }
        }
        return session.directory ?? session.location?.directory
      } catch {
        return undefined
      }
    }

    function injectNote(from: string, to: string, logged: boolean, reason?: "new-session"): string {
      const why =
        reason === "new-session"
          ? `A new session started on "${to}" while this project last ran on "${from}". `
          : `Policy model changed from "${from}" to "${to}". `
      return (
        `[sim-model-detect] ${why}` +
        (logged
          ? `The switch has been logged to the "Model switches" ledger in SIM.md. `
          : `Please log the switch in the "Model switches" ledger in SIM.md. `) +
        `Load the harness-memory skill, run its Consult pass (keep / revise / replace / remove ` +
        `per entry) against .opencode/harness-memory/SIM.md, then record the outcome in the ledger.`
      )
    }

    await ctx.session.hook("context", async (event) => {
      try {
        const model = modelKey(event.model)
        if (!event.model.id || event.model.id === "auto") return

        const cached = cache.get(event.sessionID)
        if (cached !== undefined) {
          if (cached === model) return
          // Mid-session model change.
          cache.set(event.sessionID, model)
          const dir = await resolveDir(event.sessionID)
          if (!dir) return
          await persist(dir, event.sessionID, model, true)
          const logged = await appendLedgerSwitch(dir, cached, model)
          event.system.push({ type: "text", text: injectNote(cached, model, logged) })
          return
        }

        // First observation of this session in this run.
        cache.set(event.sessionID, model)
        const dir = await resolveDir(event.sessionID)
        if (!dir) return

        const state = await readState(dir)
        const prev = state.sessions[event.sessionID]

        if (prev && prev.model !== model) {
          // Session resumed on a different model than it last ran with.
          await persist(dir, event.sessionID, model, true)
          const logged = await appendLedgerSwitch(dir, prev.model, model)
          event.system.push({ type: "text", text: injectNote(prev.model, model, logged) })
          return
        }

        if (!prev) {
          // Brand-new session: compare against the project-level lastModel hint
          // so a fresh session on a different model is still detected.
          if (state.lastModel && state.lastModel !== model) {
            await persist(dir, event.sessionID, model, true)
            const logged = await appendLedgerSwitch(dir, state.lastModel, model)
            event.system.push({ type: "text", text: injectNote(state.lastModel, model, logged, "new-session") })
            return
          }
          await persist(dir, event.sessionID, model)
        }
      } catch (err) {
        // Never break the model call because of plugin bookkeeping.
        console.error("[sim-model-detect]", err)
      }
    })
  },
})
