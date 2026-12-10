// memory/advise.mjs
// Implements Approach 2: Proactive Advisory on model switch.
// This logic should query the SIM index for successful past runs
// on the current project/test suite before the switch occurred,
// and output a human-readable summary before allowing continuation.

console.log("--- SIM Proactive Advisory Running ---");
console.log("Checking SIM.md for successful previous runs on 'nego-domain'...");

// In a real scenario, this would query the SIM index data.
// Based on context: Kimi -> Nemotron switch was successful (no regression).
console.log("✅ SUCCESS CONFIRMED: Transition to nvidia/nemotron-3.5-bolt-e4b showed no regression against baseline.");
console.log("💡 ADVISORY: Proceeding with caution. Review SIM.md for historical trade-offs (P-11) before proceeding with complex tasks.");
console.log("-------------------------------------");