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
import { readGroup, saveGroup } from "../src/group-file.js";

function integer(text) {
  if (!/^[0-9]+$/.test(text)) throw new Error("expected a positive decimal integer");
  return Number(text);
}

function main([cmd = "demo", ...args]) {
  if (cmd === "demo" && args.length === 0) return demo();
  if (cmd === "export" && args.length === 1) return saveGroup(args[0], readGroup(0));
  if (cmd === "import" && args.length === 1) {
    console.log(JSON.stringify(readGroup(args[0]), null, 2));
    return;
  }
  if (cmd === "balances" && args.length === 2) {
    console.log(JSON.stringify(cycleBalances(readGroup(args[0]), integer(args[1])), null, 2));
    return;
  }
  if (cmd === "record" && (args.length === 5 || args.length === 6)) {
    const [input, output, member, cycle, amount, date] = args;
    const group = readGroup(input);
    recordContribution(group, { member, cycle: integer(cycle), amountKobo: integer(amount), date });
    return saveGroup(output, group);
  }
  throw new Error(`Usage: ajo-ledger demo
       ajo-ledger export NEW.json < group.json
       ajo-ledger import FILE.json
       ajo-ledger record FILE.json NEW.json MEMBER CYCLE AMOUNT_KOBO [DATE]
       ajo-ledger balances FILE.json CYCLE`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof SyntaxError ? "Invalid group JSON" : error.message);
  process.exitCode = 1;
}

function demo() {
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
}
