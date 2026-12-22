import { createHash } from "node:crypto";

/**
 * ajo-ledger: a transparent ledger for ajo/esusu rotating savings groups.
 *
 * The ledger records who contributed what, in which cycle, and who receives
 * the pot in each cycle. It never moves or custodies money: members keep
 * paying each other the way they already do (transfer, cash, POS). What the
 * ledger adds is a shared, tamper-evident record whose state hash can be
 * anchored on Stellar so nobody can quietly rewrite history later.
 *
 * All money is integer kobo (100 kobo = 1 naira). No floats, ever.
 */

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

export function createGroup({ name, members, contributionKobo, cycleDays = 30 } = {}) {
  assert(typeof name === "string" && name.trim().length > 0, "group name is required");
  assert(Array.isArray(members) && members.length >= 2, "an ajo group needs at least 2 members");
  const cleaned = members.map((m) => String(m).trim());
  assert(cleaned.every((m) => m.length > 0), "member names must not be empty");
  assert(new Set(cleaned).size === cleaned.length, "member names must be unique");
  assert(
    Number.isSafeInteger(contributionKobo) && contributionKobo > 0,
    "contributionKobo must be a positive integer (kobo)"
  );
  assert(Number.isSafeInteger(cycleDays) && cycleDays > 0, "cycleDays must be a positive integer");
  return {
    name: name.trim(),
    members: cleaned,
    contributionKobo,
    cycleDays,
    contributions: [], // { member, cycle, amountKobo, date }
  };
}

export function recordContribution(group, { member, cycle, amountKobo, date } = {}) {
  assert(group && Array.isArray(group.members), "invalid group");
  assert(group.members.includes(member), `unknown member: ${member}`);
  assert(Number.isSafeInteger(cycle) && cycle >= 1, "cycle must be a positive integer (1-based)");
  assert(
    Number.isSafeInteger(amountKobo) && amountKobo > 0,
    "amountKobo must be a positive integer (kobo)"
  );
  const entry = {
    member,
    cycle,
    amountKobo,
    date: date ?? null,
  };
  if (entry.date !== null) {
    assert(!Number.isNaN(Date.parse(entry.date)), "date must be an ISO date string");
  }
  group.contributions.push(entry);
  return entry;
}

/** Who receives the pot in each cycle, and how much the pot is. */
export function payoutSchedule(group, cycles = group.members.length) {
  assert(Number.isSafeInteger(cycles) && cycles >= 1, "cycles must be a positive integer");
  const potKobo = group.contributionKobo * group.members.length;
  return Array.from({ length: cycles }, (_, i) => ({
    cycle: i + 1,
    recipient: group.members[i % group.members.length],
    potKobo,
  }));
}

/** Per-member paid / expected / arrears for one cycle. */
export function cycleBalances(group, cycle) {
  assert(Number.isSafeInteger(cycle) && cycle >= 1, "cycle must be a positive integer (1-based)");
  return group.members.map((member) => {
    const paidKobo = group.contributions
      .filter((c) => c.member === member && c.cycle === cycle)
      .reduce((sum, c) => sum + c.amountKobo, 0);
    const expectedKobo = group.contributionKobo;
    return {
      member,
      paidKobo,
      expectedKobo,
      arrearsKobo: Math.max(0, expectedKobo - paidKobo),
      overpaidKobo: Math.max(0, paidKobo - expectedKobo),
      complete: paidKobo >= expectedKobo,
    };
  });
}

/** Is a cycle fully funded (every member paid in full)? */
export function isCycleComplete(group, cycle) {
  return cycleBalances(group, cycle).every((b) => b.complete);
}

/** Canonical JSON: stable key order so the hash is deterministic. */
export function canonicalState(group) {
  const contributions = [...group.contributions]
    .map((c) => ({ amountKobo: c.amountKobo, cycle: c.cycle, date: c.date, member: c.member }))
    .sort(
      (a, b) =>
        a.cycle - b.cycle ||
        a.member.localeCompare(b.member) ||
        a.amountKobo - b.amountKobo ||
        String(a.date).localeCompare(String(b.date))
    );
  return JSON.stringify({
    contributionKobo: group.contributionKobo,
    contributions,
    cycleDays: group.cycleDays,
    members: group.members,
    name: group.name,
  });
}

/** SHA-256 of the canonical state, hex encoded (64 chars / 32 bytes). */
export function stateHash(group) {
  return createHash("sha256").update(canonicalState(group), "utf8").digest("hex");
}

/**
 * Build the payload used to anchor the current ledger state on Stellar.
 *
 * Stellar transaction memos support:
 *  - MEMO_HASH: exactly 32 bytes — our SHA-256 state hash fits perfectly.
 *  - MEMO_TEXT: up to 28 bytes of UTF-8 — a short human label.
 *
 * Anchoring = submitting any Stellar transaction (e.g. a 0-value payment to
 * self, or a manageData entry) carrying the MEMO_HASH. Anyone can later
 * recompute the ledger hash and check it matches the on-chain memo, proving
 * the record existed in this exact form at that ledger time. This module
 * only builds the payload; submitting needs a Stellar SDK + funded account
 * (see README) and is intentionally not done here — no keys, no custody.
 */
export function anchorPayload(group, { network = "testnet" } = {}) {
  assert(network === "testnet" || network === "public", "network must be testnet or public");
  const hash = stateHash(group);
  const label = `ajo:${group.name}`;
  const memoText = Buffer.from(label, "utf8").subarray(0, 28).toString("utf8");
  return {
    network,
    memoType: "MEMO_HASH",
    memoHashHex: hash,
    memoHashBase64: Buffer.from(hash, "hex").toString("base64"),
    memoText,
    horizonUrl:
      network === "testnet"
        ? "https://horizon-testnet.stellar.org"
        : "https://horizon.stellar.org",
  };
}

export function formatNaira(kobo) {
  assert(Number.isSafeInteger(kobo), "kobo must be an integer");
  const sign = kobo < 0 ? "-" : "";
  const abs = Math.abs(kobo);
  const naira = Math.floor(abs / 100).toLocaleString("en-NG");
  const rem = String(abs % 100).padStart(2, "0");
  return `${sign}₦${naira}.${rem}`;
}
