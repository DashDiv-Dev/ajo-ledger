import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/ajo.js", import.meta.url));
const sample = {
  name: "Example",
  members: ["Member A", "Member B"],
  contributionKobo: 1000,
  cycleDays: 7,
  contributions: [],
};

function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(), "ajo-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (args, input) => spawnSync(process.execPath, [cli, ...args], {
    cwd, input, encoding: "utf8",
  });
  return { cwd, run };
}

test("export, record a partial payment, import and read separate cycles", (t) => {
  const { cwd, run } = workspace(t);
  const ok = (...args) => {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  ok(["export", "first.json"], JSON.stringify(sample));
  ok(["record", "first.json", "second.json", "Member A", "2", "700", "2026-02-02"]);
  const updated = ok(["import", "second.json"]);
  assert.deepEqual(JSON.parse(updated).contributions, [
    { member: "Member A", cycle: 2, amountKobo: 700, date: "2026-02-02" },
  ]);
  ok(["export", "copy.json"], updated);
  assert.equal(readFileSync(join(cwd, "copy.json"), "utf8"), updated);
  assert.deepEqual(JSON.parse(ok(["import", "first.json"])), sample);
  assert.equal(JSON.parse(ok(["balances", "second.json", "1"]))[0].paidKobo, 0);
  assert.equal(JSON.parse(ok(["balances", "second.json", "2"]))[0].arrearsKobo, 300);
});

test("reject malformed snapshots before creating the destination", (t) => {
  const { cwd, run } = workspace(t);
  for (const input of [
    "{", "null", JSON.stringify({ ...sample, members: [1, "B"] }),
    JSON.stringify({ ...sample, contributions: {} }),
    JSON.stringify({ ...sample, extra: true }),
    JSON.stringify({ ...sample, contributions: [{ member: "X", cycle: 1, amountKobo: 50 }] }),
  ]) {
    const result = run(["export", "out.json"], input);
    assert.equal(result.status, 1);
    assert.ok(result.stderr);
    assert.equal(existsSync(join(cwd, "out.json")), false);
  }
});

test("record refuses unsafe amounts and never replaces an existing file", (t) => {
  const { cwd, run } = workspace(t);
  assert.equal(run(["export", "saved.json"], JSON.stringify(sample)).status, 0);
  const original = readFileSync(join(cwd, "saved.json"), "utf8");
  for (const amount of ["0", "-1", "1.2", "1e2", "9007199254740992"]) {
    assert.equal(run(["record", "saved.json", "out.json", "Member A", "1", amount]).status, 1);
  }
  assert.equal(existsSync(join(cwd, "out.json")), false);
  assert.equal(run(["record", "saved.json", "saved.json", "Member A", "1", "50"]).status, 1);
  assert.equal(readFileSync(join(cwd, "saved.json"), "utf8"), original);
});
