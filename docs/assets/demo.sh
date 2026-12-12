#!/usr/bin/env bash
# Demo script for the README GIF (record with: asciinema rec demo.cast --command "bash docs/assets/demo.sh"; then: agg demo.cast docs/assets/demo.gif)
set -euo pipefail
DEMO=$(mktemp -d)
trap 'rm -rf "$DEMO"' EXIT
cd "$(dirname "$0")/../.."

echo '$ npx -y -p harness-sim sim bootstrap --project '"$DEMO"
node bin/sim.mjs bootstrap --project "$DEMO" >/dev/null

echo '$ sim record --root-cause "Agent claims done without running tests" --modification "Require verification output first" --model kimi --project '"$DEMO"
node bin/sim.mjs record --root-cause "Agent claims done without running tests" --modification "Require verification output before success claims" --rationale "False completion hides regressions" --predicted "Fewer false claims" --model kimi --model-specific no --project "$DEMO" >/dev/null

echo '$ sim switch --from kimi --to nemotron --outcome pending --project '"$DEMO"
node bin/sim.mjs switch --from kimi --to nemotron --outcome pending --project "$DEMO"

echo '$ sim consult --model nemotron --project '"$DEMO"
node bin/sim.mjs consult --model nemotron --project "$DEMO"

echo '$ sim eval run --name smoke --command "npm test" --model kimi --project '"$DEMO"
node bin/sim.mjs eval run --name smoke --command "node -e console.log(2)" --model kimi --project "$DEMO" | tail -n 4

echo '$ sim eval compare --name smoke --from kimi --to nemotron --project '"$DEMO"
node bin/sim.mjs eval run --name smoke --command "node -e console.log(2)" --model nemotron --project "$DEMO" >/dev/null
node bin/sim.mjs eval compare --name smoke --from kimi --to nemotron --project "$DEMO" | tail -n 6

echo
echo 'Ledger row written to SIM.md:'
grep -A2 'Model switches' "$DEMO/.opencode/harness-memory/SIM.md" | grep '| 20'
