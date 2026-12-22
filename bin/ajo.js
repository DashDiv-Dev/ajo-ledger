#!/usr/bin/env node
import {
  createGroup,
  recordContribution,
  payoutSchedule,
  cycleBalances,
  stateHash,
  anchorPayload,
  formatNaira,
} from "../src/ledger.js";

const cmd = process.argv[2] ?? "demo";
if (cmd !== "demo") {
  console.error("Usage: ajo-ledger demo");
  process.exit(1);
}

const group = createGroup({
  name: "Kaduna Traders Ajo",
  members: ["Amina", "Bala", "Chidi", "Damilola"],
  contributionKobo: 2_000_000, // ₦20,000
  cycleDays: 30,
});
for (const m of group.members) {
  recordContribution(group, { member: m, cycle: 1, amountKobo: 2_000_000, date: "2026-12-22" });
}
recordContribution(group, { member: "Amina", cycle: 2, amountKobo: 2_000_000, date: "2027-01-21" });
recordContribution(group, { member: "Bala", cycle: 2, amountKobo: 1_000_000, date: "2027-01-21" });

console.log(`${group.name} — ${group.members.length} members, ${formatNaira(group.contributionKobo)}/cycle`);
console.log("\nPayout rotation:");
for (const p of payoutSchedule(group)) {
  console.log(`  Cycle ${p.cycle}: ${p.recipient} receives ${formatNaira(p.potKobo)}`);
}
console.log("\nCycle 2 balances:");
for (const b of cycleBalances(group, 2)) {
  console.log(
    `  ${b.member}: paid ${formatNaira(b.paidKobo)} / ${formatNaira(b.expectedKobo)}` +
      (b.arrearsKobo ? ` (arrears ${formatNaira(b.arrearsKobo)})` : " ✓")
  );
}
console.log(`\nState hash (SHA-256): ${stateHash(group)}`);
console.log("Stellar anchor payload:", JSON.stringify(anchorPayload(group), null, 2));
