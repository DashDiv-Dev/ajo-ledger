import { readFileSync, writeFileSync } from "node:fs";
import { createGroup, recordContribution } from "./ledger.js";

function fields(value, allowed, label) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error(`invalid ${label} fields`);
  }
}

// Reject unknown fields instead of silently discarding them in the next snapshot.
export function readGroup(file) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  fields(data, ["name", "members", "contributionKobo", "cycleDays", "contributions"], "group");
  if (!Array.isArray(data.members) || !data.members.every((m) => typeof m === "string")) {
    throw new Error("members must be an array of strings");
  }
  if (!Array.isArray(data.contributions)) throw new Error("contributions must be an array");
  const group = createGroup(data);
  for (const [i, entry] of data.contributions.entries()) {
    fields(entry, ["member", "cycle", "amountKobo", "date"], `contributions[${i}]`);
    if (typeof entry.member !== "string" || (entry.date != null && typeof entry.date !== "string")) {
      throw new Error(`invalid member or date in contributions[${i}]`);
    }
    recordContribution(group, entry);
  }
  return group;
}

export function saveGroup(file, group) {
  writeFileSync(file, JSON.stringify(group, null, 2) + "\n", { flag: "wx", mode: 0o600 });
}
