// `nativestep status` counts screens, features and checkpoints, and reads the JUnit results.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { statusOf } from "../src/status.ts";

test("status sums up the inventory and the latest results", () => {
  const root = mkdtempSync(join(tmpdir(), "nativestep-status-"));
  mkdirSync(join(root, "spec"));
  mkdirSync(join(root, ".nativestep/results"), { recursive: true });
  writeFileSync(join(root, "spec/inventory.json"), JSON.stringify({
    screens: [{ name: "Catalog", status: "migrated" }, { name: "Basket", status: "in_progress" }, { name: "Login" }],
    features: [
      { name: "catalog", checkpoints: [{ id: "cp1", status: "done" }, { id: "cp2", status: "done" }] },
      { name: "basket", checkpoints: [{ id: "cp1", status: "done" }, { id: "cp2", status: "planned" }] },
      { name: "login", checkpoints: [] },
    ],
  }));
  writeFileSync(join(root, ".nativestep/results/ios.xml"), '<?xml version="1.0"?>\n<testsuites name="bun test" tests="15" failures="1" skipped="2">\n</testsuites>\n');
  writeFileSync(join(root, ".nativestep/results/ios-device.xml"), '<testsuites tests="3">\n</testsuites>\n');
  writeFileSync(join(root, ".nativestep/results/flutter.xml"), '<testsuites tests="46" failures="1">\n</testsuites>\n');

  const s = statusOf(root, "Basket", ["ios", "android"]);
  expect(s.screens).toMatchObject({ total: 3, migrated: 1, inProgress: 1, pending: 1 });
  expect(s.features).toMatchObject({ total: 3, done: 1, checkpoints: { total: 4, done: 3 } });
  expect(s.tests.ios).toMatchObject({ tests: 15, failures: 1, skipped: 2 });
  expect(s.tests["ios-device"]).toMatchObject({ tests: 3 });
  // flutter is no longer a target (after `migrate finish`): its old result is not shown.
  expect(Object.keys(s.tests).sort()).toEqual(["ios", "ios-device"]);
});

test("status reads each gate's Result line and names the next checkpoint", () => {
  const root = mkdtempSync(join(tmpdir(), "nativestep-status-"));
  mkdirSync(join(root, "spec/evidence/auth-cp1-cp2"), { recursive: true });
  writeFileSync(join(root, "spec/inventory.json"), JSON.stringify({
    screens: [{ name: "Login", status: "done" }],
    features: [
      { name: "auth", checkpoints: [{ id: "cp1", status: "done" }, { id: "cp2", status: "done" }] },
      { name: "feed", dependsOn: ["auth", "profile"], checkpoints: [{ id: "cp1" }] },
      { name: "profile", dependsOn: ["auth"], checkpoints: [{ id: "cp1", title: "Profile shows the name" }] },
    ],
  }));
  writeFileSync(join(root, "spec/evidence/auth-cp1-cp2/README.md"),
    "# auth\n\n## G0 · Reference\n\nResult: pass\n\n## G3 · UI review\n\nResult: skipped — logic only\n\n## G4 · Architecture review\n\nOne run.\n\n## G5 · Engineer\n\nResult: pending — autonomous\n");

  const s = statusOf(root, "App");
  expect(s.screens.migrated).toBe(1);
  expect(s.features.list[0]!.checkpoints![1]!.gates).toEqual({ G0: "pass", G3: "skipped", G4: "unknown", G5: "pending" });
  expect(s.next).toEqual({ feature: "profile", checkpoint: "cp1", title: "Profile shows the name", status: "planned" });
  expect(s.attention).toEqual(["auth/cp1 (G4 G5)", "auth/cp2 (G4 G5)"]);
});

test("status counts the acceptance criteria that tests name, and names a feature's close when a done checkpoint has no evidence", () => {
  const root = mkdtempSync(join(tmpdir(), "nativestep-status-"));
  for (const d of ["docs/features", "spec/tests/today", "spec/tests/habits", "spec/evidence/foundation-cp1", "spec/evidence/today-cp1"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, "spec/inventory.json"), JSON.stringify({
    features: [
      { name: "foundation", checkpoints: [{ id: "cp1", status: "done" }] },
      { name: "today", checkpoints: [{ id: "cp1", status: "done" }, { id: "cp2", status: "done" }] },
      { name: "habits", checkpoints: [{ id: "cp1", status: "in_progress" }] },
      { name: "legacy", checkpoints: [{ id: "cp1", status: "done" }] },
      { name: "loose", checkpoints: [{ id: "cp1" }] },
    ],
  }));
  // A doc whose criteria are not `- AC<n>:` lines cannot be read: 0/0, not silence.
  writeFileSync(join(root, "docs/features/loose.md"), "* AC1: a.\n- **AC2:** b.\n");
  writeFileSync(join(root, "spec/evidence/foundation-cp1/README.md"), "## G1 · Behavior\n\nResult: pass\n");
  writeFileSync(join(root, "docs/features/foundation.md"), "## Acceptance criteria\n\n- AC1: start → Today.\n- AC2: `formatBytes(1)` is \"1 B\" (unit test).\n");
  writeFileSync(join(root, "docs/features/today.md"), "- AC1: a.\n- AC2: b.\n- AC3: c.\n- AC4: d.\n");
  writeFileSync(join(root, "docs/features/habits.md"), "- AC1: a.\n- AC2: b.\n- AC3: c.\n- AC4: the file keeps its tables (real-service test).\n");
  writeFileSync(join(root, "spec/tests/today/list.test.ts"),
    'test("foundation AC1: start opens Today", () => {});\ntest.skip("AC1: a", () => {});\nit(`AC2, AC3: b and c`, () => {});\ntest("no criterion", () => {});\n');
  writeFileSync(join(root, "spec/tests/habits/form.test.ts"), "test('AC2: b', () => {});\n");
  // Titles built from a table of cases: the ids are read from the table.
  writeFileSync(join(root, "spec/tests/habits/errors.test.ts"), 'for (const [ac, code] of [["AC3", "offline"]]) test(`${ac}: ${code} shows the error`, () => {});\n');
  writeFileSync(join(root, "spec/evidence/today-cp1/README.md"), "# today\n\n## G1 · Behavior\n\nResult: pass\n\n## G5 · Engineer\n\nResult: pending — approval owed\n");

  const s = statusOf(root, "App");
  const [foundation, today, habits, legacy, loose] = s.features.list;
  // AC2 of foundation is a unit test by its doc; AC1 is named from another feature's folder.
  expect(foundation!.criteria).toEqual({ total: 1, missing: [] });
  expect(today!.criteria).toEqual({ total: 4, missing: ["AC4"] });
  expect(habits!.criteria).toEqual({ total: 3, missing: ["AC1"] });
  expect(legacy!.criteria).toBeUndefined();
  expect(loose!.criteria).toEqual({ total: 0, missing: [] });
  // Only done features count as missing; habits is still in progress.
  expect(s.criteria).toEqual({ total: 8, tested: 6, missing: ["today AC4"] });
  // cp2 was added after the close that covered cp1: it does not inherit cp1's results.
  expect(today!.checkpoints!.map((c) => c.gates)).toEqual([{ G1: "pass", G5: "pending" }, undefined]);
  expect(s.attention).toEqual(["today/cp1 (G5)"]);
  // today is done with a checkpoint that has no evidence: its close comes before habits' checkpoint in progress.
  expect(s.next).toMatchObject({ feature: "today", checkpoint: "close" });
});
