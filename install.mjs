import { copyFile, mkdir } from "node:fs/promises"
import { homedir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const skillsDest = join(homedir(), ".config", "opencode", "skills", "harness-memory")

async function main() {
  await mkdir(skillsDest, { recursive: true })
  await copyFile(join(here, "skills", "harness-memory", "SKILL.md"), join(skillsDest, "SKILL.md"))
  console.log("Installed harness-memory skill to:", skillsDest)

  console.log("\nNext steps:")
  console.log("  1. Install the plugin (auto model-switch detection):")
  console.log("       opencode plugin add github:<you>/opencode-sim")
  console.log("     or copy src/index.ts to ~/.config/opencode/plugins/sim-model-detect/index.ts")
  console.log("  2. Append AGENTS.md to ~/.config/opencode/AGENTS.md (or your project AGENTS.md)")
  console.log("  3. Copy memory/SIM.md into each project at .opencode/harness-memory/SIM.md")
  console.log("  4. Run /reload in OpenCode")
}

main().catch((err) => {
  console.error("install failed:", err)
  process.exit(1)
})
