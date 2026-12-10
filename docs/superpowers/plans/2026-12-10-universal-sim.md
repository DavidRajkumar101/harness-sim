# Universal SIM Implementation Plan

> **For agentic workers:** Implement task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Ship one dependency-free universal SIM core with CLI/MCP interfaces and thin harness adapters.

**Architecture:** A shared ESM core owns all Markdown/state operations. CLI and a minimal stdio MCP server call that core; adapters contain only harness-specific instructions/config. The existing OpenCode plugin remains the native automatic detector.

**Tech Stack:** Node 22+ ESM, node:test, Model Context Protocol stdio JSON-RPC 2.0.

**Spec:** `docs/superpowers/specs/2026-12-10-universal-sim-design.md`

## Global Constraints

- No runtime npm dependencies; no LLM/API key required for tests.
- Never overwrite project instruction files during install.
- Default memory path is `<project>/.opencode/harness-memory/SIM.md`.
- Do not change the existing live OpenCode plugin while extracting shared code in this task.

## Review Focus

- CRLF input must not duplicate/garble ledger rows (Task 1 tests).
- Missing SIM.md must bootstrap rather than crash (Task 1 tests).
- Consult must distinguish model-agnostic, model-specific, unverified, and reverted entries (Task 1 tests).
- MCP must ignore notifications and return structured JSON-RPC errors for bad tools/arguments (Task 2 tests).
- Install/adapters must not overwrite existing instruction files (Task 3 tests/docs).

---

### Task 1: Universal core

**Files:**
- Create: `core/sim.mjs`
- Create: `test/core.test.mjs`

**Interfaces:**
- Produces: `resolvePaths(projectDir)`, `readMemory(projectDir)`, `writeMemory(projectDir,text)`, `recordAttempt(projectDir,input)`, `updateAttempt(projectDir,input)`, `appendSwitch(projectDir,input)`, `consult(projectDir,targetModel)`, `validateText(text)`, `validate(projectDir)`.

- [ ] Write tests for bootstrap, record+index merge, observed/decision update, ledger append+CRLF, consult categories, and malformed files.
- [ ] Run `node --test test/core.test.mjs`; expect failures because the core does not exist.
- [ ] Implement the exact exported functions above using atomic-ish write-temp-then-rename and existing SIM.md schema.
- [ ] Re-run `node --test test/core.test.mjs`; expect all pass.
- [ ] Commit `core/sim.mjs test/core.test.mjs`.

### Task 2: CLI and MCP interfaces

**Files:**
- Create: `bin/sim.mjs`, `mcp.mjs`
- Modify: `package.json`
- Test: `test/interfaces.test.mjs`

**Interfaces:**
- Consumes Task 1 exports.
- Produces CLI: `sim status|record|update|switch|consult|validate|bootstrap [--project DIR]`; MCP tools `sim_status`, `sim_record`, `sim_update`, `sim_switch`, `sim_consult`, `sim_validate`, `sim_bootstrap`.

- [ ] Write CLI subprocess tests and MCP newline-JSON-RPC tests for initialize, tools/list, tools/call, notification, unknown method, and invalid arguments.
- [ ] Run `node --test test/interfaces.test.mjs`; expect failures.
- [ ] Implement thin argument validation and dispatch over Task 1; add `bin` and `mcp` package metadata without runtime deps.
- [ ] Re-run interface tests; expect all pass.
- [ ] Commit Task 2 files.

### Task 3: Harness adapters and safe install

**Files:**
- Create: `adapters/opencode/`, `adapters/claude-code/`, `adapters/cursor/`, `adapters/cline/`
- Modify: `install.mjs`, `README.md`, `package.json`
- Test: `test/adapters.test.mjs`

**Interfaces:**
- Consumes CLI/MCP command strings from Task 2.
- Produces documented per-harness MCP configuration snippets and instruction files.

- [ ] Test every adapter has instructions, MCP config where applicable, and no nego-specific entries; test installer dry-run and no-overwrite behavior.
- [ ] Run adapter tests; expect failures.
- [ ] Add thin adapters and an opt-in installer that copies only with `--force` or when destination is absent.
- [ ] Re-run adapter tests; expect all pass.
- [ ] Commit Task 3 files.

### Task 4: Whole-package verification and documentation

**Files:**
- Modify: `README.md`, `package.json`

- [ ] Add `npm test` = `node --test` and run it; expect all suites pass.
- [ ] Compile-check the existing OpenCode plugin with `@opencode/plugin` external.
- [ ] Run `node memory/validate.mjs`; expect template valid.
- [ ] Document universal vs harness-specific behavior and exact MCP config.
- [ ] Commit and report what was verified.
