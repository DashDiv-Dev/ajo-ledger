import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createGroup,
  recordContribution,
  payoutSchedule,
  cycleBalances,
  isCycleComplete,
  canonicalState,
  stateHash,
  anchorPayload,
  formatNaira,
} from "../src/ledger.js";

const make = () =>
  createGroup({ name: "Test Ajo", members: ["Amina", "Bala", "Chidi"], contributionKobo: 500_000 });

test("createGroup validates members and contribution", () => {
  assert.throws(() => createGroup({ name: "x", members: ["solo"], contributionKobo: 100 }));
  assert.throws(() => createGroup({ name: "x", members: ["a", "a"], contributionKobo: 100 }));
  assert.throws(() => createGroup({ name: "x", members: ["a", "b"], contributionKobo: 0 }));
  assert.throws(() => createGroup({ name: "x", members: ["a", "b"], contributionKobo: 10.5 }));
  assert.throws(() => createGroup({ name: "", members: ["a", "b"], contributionKobo: 100 }));
});

test("payout rotation cycles through members in order", () => {
  const s = payoutSchedule(make(), 5);
  assert.deepEqual(s.map((p) => p.recipient), ["Amina", "Bala", "Chidi", "Amina", "Bala"]);
});

test("pot equals contribution times member count", () => {
  assert.equal(payoutSchedule(make())[0].potKobo, 1_500_000);
});

test("recordContribution rejects unknown member and bad amounts", () => {
  const g = make();
  assert.throws(() => recordContribution(g, { member: "Zainab", cycle: 1, amountKobo: 100 }));
  assert.throws(() => recordContribution(g, { member: "Amina", cycle: 0, amountKobo: 100 }));
  assert.throws(() => recordContribution(g, { member: "Amina", cycle: 1, amountKobo: -5 }));
  assert.throws(() => recordContribution(g, { member: "Amina", cycle: 1, amountKobo: 1.5 }));
});

test("part payments accumulate toward the cycle contribution", () => {
  const g = make();
  recordContribution(g, { member: "Amina", cycle: 1, amountKobo: 200_000 });
  recordContribution(g, { member: "Amina", cycle: 1, amountKobo: 300_000 });
  const b = cycleBalances(g, 1).find((x) => x.member === "Amina");
  assert.equal(b.paidKobo, 500_000);
  assert.equal(b.complete, true);
  assert.equal(b.arrearsKobo, 0);
});

test("arrears and overpayment are reported per member", () => {
  const g = make();
  recordContribution(g, { member: "Bala", cycle: 1, amountKobo: 100_000 });
  recordContribution(g, { member: "Chidi", cycle: 1, amountKobo: 600_000 });
  const bal = Object.fromEntries(cycleBalances(g, 1).map((b) => [b.member, b]));
  assert.equal(bal.Amina.arrearsKobo, 500_000);
  assert.equal(bal.Bala.arrearsKobo, 400_000);
  assert.equal(bal.Chidi.overpaidKobo, 100_000);
});

test("isCycleComplete only when everyone paid in full", () => {
  const g = make();
  for (const m of g.members) recordContribution(g, { member: m, cycle: 1, amountKobo: 500_000 });
  assert.equal(isCycleComplete(g, 1), true);
  assert.equal(isCycleComplete(g, 2), false);
});

test("contributions in other cycles do not leak into balances", () => {
  const g = make();
  recordContribution(g, { member: "Amina", cycle: 2, amountKobo: 500_000 });
  assert.equal(cycleBalances(g, 1).find((b) => b.member === "Amina").paidKobo, 0);
});

test("state hash is deterministic regardless of insertion order", () => {
  const a = make();
  const b = make();
  recordContribution(a, { member: "Amina", cycle: 1, amountKobo: 500_000, date: "2026-12-22" });
  recordContribution(a, { member: "Bala", cycle: 1, amountKobo: 500_000, date: "2026-12-22" });
  recordContribution(b, { member: "Bala", cycle: 1, amountKobo: 500_000, date: "2026-12-22" });
  recordContribution(b, { member: "Amina", cycle: 1, amountKobo: 500_000, date: "2026-12-22" });
  assert.equal(stateHash(a), stateHash(b));
  assert.match(stateHash(a), /^[0-9a-f]{64}$/);
});

test("state hash changes when history changes", () => {
  const g = make();
  const before = stateHash(g);
  recordContribution(g, { member: "Amina", cycle: 1, amountKobo: 1 });
  assert.notEqual(stateHash(g), before);
});

test("canonical state is stable JSON with sorted keys", () => {
  const parsed = JSON.parse(canonicalState(make()));
  assert.deepEqual(Object.keys(parsed), [
    "contributionKobo",
    "contributions",
    "cycleDays",
    "members",
    "name",
  ]);
});

test("anchor payload carries 32-byte hash memo and <=28 byte text memo", () => {
  const g = createGroup({
    name: "A very long ajo group name that exceeds memo limits",
    members: ["a", "b"],
    contributionKobo: 100,
  });
  const p = anchorPayload(g);
  assert.equal(p.memoType, "MEMO_HASH");
  assert.equal(Buffer.from(p.memoHashHex, "hex").length, 32);
  assert.equal(Buffer.from(p.memoHashBase64, "base64").length, 32);
  assert.ok(Buffer.byteLength(p.memoText, "utf8") <= 28);
  assert.equal(p.horizonUrl, "https://horizon-testnet.stellar.org");
  assert.equal(anchorPayload(g, { network: "public" }).horizonUrl, "https://horizon.stellar.org");
  assert.throws(() => anchorPayload(g, { network: "mainnet" }));
});

test("formatNaira renders kobo as naira", () => {
  assert.equal(formatNaira(2_000_000), "₦20,000.00");
  assert.equal(formatNaira(150), "₦1.50");
  assert.equal(formatNaira(0), "₦0.00");
});
