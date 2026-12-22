# ajo-ledger

[![CI](https://github.com/DashDiv-Dev/ajo-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/DashDiv-Dev/ajo-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Transparent **ajo / esusu** rotating savings ledger with Stellar-anchored cycle
proofs. **No custody, no money moves** — members keep paying each other the
way they already do; ajo-ledger is the shared record nobody can quietly edit.

## The problem

Ajo (esusu, adashe) is how millions of Nigerians save: a group contributes a
fixed amount every cycle and one member takes the whole pot, rotating until
everyone has received. It runs on trust — and on one person's notebook or
memory. When there's a dispute ("I paid in March", "you collected twice"),
there is often no neutral record to settle it.

ajo-ledger keeps that record: contributions, arrears, payout rotation — and a
SHA-256 hash of the whole ledger state that can be anchored on the Stellar
network, so any later edit is detectable.

## How it works

1. Create a group: members, fixed contribution (integer kobo), cycle length.
2. Record contributions as members pay (part payments supported).
3. The payout rotation is deterministic: cycle 1 → first member, cycle 2 →
   second, and so on. The pot is `contribution × members`.
4. Balances show paid / expected / arrears per member per cycle.
5. `stateHash()` hashes the canonical ledger. `anchorPayload()` packages that
   hash as a Stellar `MEMO_HASH` (exactly 32 bytes) plus a ≤28-byte
   `MEMO_TEXT` label.

## Quickstart

Node.js 20+, zero dependencies.

```js
import {
  createGroup, recordContribution, payoutSchedule,
  cycleBalances, stateHash, anchorPayload, formatNaira,
} from "ajo-ledger";

const group = createGroup({
  name: "Kaduna Traders Ajo",
  members: ["Amina", "Bala", "Chidi", "Damilola"],
  contributionKobo: 2_000_000, // ₦20,000 — integer kobo, never floats
  cycleDays: 30,
});

recordContribution(group, { member: "Amina", cycle: 1, amountKobo: 2_000_000, date: "2026-12-22" });

console.log(payoutSchedule(group));
// [ { cycle: 1, recipient: "Amina", potKobo: 8000000 }, ... ]

console.log(cycleBalances(group, 1)); // paid / expected / arrears per member
console.log(stateHash(group));        // 64-char hex SHA-256
console.log(anchorPayload(group));    // { memoType: "MEMO_HASH", memoHashHex, memoText, ... }
console.log(formatNaira(8_000_000));  // ₦80,000.00
```

Run the demo:

```bash
npm run demo
npm test
```

## Stellar anchoring, explained

A Stellar transaction memo can carry a 32-byte hash (`MEMO_HASH`). Our ledger
hash is exactly 32 bytes. Anchoring means submitting any Stellar transaction
— for example a payment to yourself, or a `manageData` entry — carrying that
hash in the memo. From then on, anyone holding the ledger can recompute the
hash and check it against the on-chain memo: if a contribution record was
changed after anchoring, the hashes will not match.

This package builds the anchor payload only. Submitting the transaction needs
a Stellar SDK and a funded account, which is deliberately out of scope here:
ajo-ledger never holds keys and never touches funds. Testnet anchoring is
free via [Horizon testnet](https://horizon-testnet.stellar.org) and
[Friendbot](https://friendbot.stellar.org).

## Limitations — read this

- **Not a bank, not a wallet, not custody.** It records; it does not collect,
  hold, or pay out money.
- The hash proves the record hasn't changed *since anchoring*; it cannot
  prove a contribution actually happened. Members should still confirm
  payments to each other.
- Single-writer model for now: one organizer maintains the ledger and shares
  the hash each cycle. Multi-party signing is on the roadmap.

## Roadmap

- [ ] Optional Stellar SDK adapter to submit anchor transactions (testnet first)
- [ ] WhatsApp-friendly cycle summary export (text members can forward)
- [ ] Hausa / Pidgin summary strings
- [ ] Member acknowledgment signatures per cycle
- [ ] JSON import/export + CLI for real groups

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues labeled
[`good first issue`](https://github.com/DashDiv-Dev/ajo-ledger/labels/good%20first%20issue)
are scoped with acceptance criteria.

## License

[MIT](LICENSE) — built by [Naajih Siraj](https://github.com/Naajih09), Kaduna,
Nigeria, under [DashDiv-Dev](https://github.com/DashDiv-Dev).
