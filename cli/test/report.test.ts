// `nativestep report` writes one HTML page from the inventory, the evidence, the docs and memory.md.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reportOf } from "../src/report.ts";

test("report lists features, steps with their gates, criteria and decisions, and escapes what it reads", () => {
  const root = mkdtempSync(join(tmpdir(), "nativestep-report-"));
  for (const d of ["docs/features", "spec/tests/auth", "spec/evidence/auth-cp1/shots"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, "spec/inventory.json"), JSON.stringify({
    screens: [{ name: "Login", feature: "auth", status: "done" }],
    features: [
      { name: "auth", checkpoints: [{ id: "cp1", title: "Sign in with <email>", status: "done" }, { id: "cp2", title: "Sign-in errors", status: "in_progress" }] },
      { name: "feed", dependsOn: ["auth"], checkpoints: [{ id: "cp1" }] },
    ],
  }));
  writeFileSync(join(root, "docs/features/auth.md"), "- AC1: a.\n- AC2: b.\n\n## Decisions\n\n- Decision: sessions last `30` days.\n");
  writeFileSync(join(root, "spec/tests/auth/login.test.ts"), 'test("AC1: a", () => {});\n');
  writeFileSync(join(root, "spec/evidence/auth-cp1/README.md"), "## G1 · Behavior\n\nResult: pass\n\n## G5 · Engineer\n\nResult: pending\n");
  for (const t of ["ios", "android"]) writeFileSync(join(root, `spec/evidence/auth-cp1/shots/sign-in-wrong-password-${t}.png`), "");
  writeFileSync(join(root, "spec/memory.md"), "# Memory\n\n- Tabs, not a drawer & **no** sign-up.\n");

  const html = reportOf(root, "Demo", ["ios", "android"], "..", new Date("2026-12-22T10:00:00Z"));
  expect(html).toContain("<title>Demo · nativestep report</title>");
  expect(html).toContain("2026-12-22 10:00 UTC");
  expect(html).toContain('auth <small class="in_progress">in progress</small>');
  expect(html).toContain("Sign in with &lt;email&gt;");
  expect(html).toContain('<span class="g pass" title="G1: pass">1✓</span>');
  expect(html).toContain("criteria 1/2 tested (no test: AC2)");
  expect(html).toContain('<a href="../docs/features/auth.md">feature doc</a>');
  expect(html).toContain("depends on auth");
  expect(html).toContain("<li>Tabs, not a drawer &amp; <strong>no</strong> sign-up.</li>");
  expect(html).toContain("<li><b>auth</b> sessions last <code>30</code> days.</li>");
  expect(html).toContain("gate without a pass: auth/cp1 (G5)");
  // Each step links its evidence, and a feature shows its shots one state per row, the targets side by side.
  expect(html).toContain('<a href="../spec/evidence/auth-cp1/README.md">evidence</a>');
  expect(html).toContain("Shots · 1 state</summary>");
  expect(html).toContain("auth-cp1 · sign in wrong password");
  expect(html).toContain('src="../spec/evidence/auth-cp1/shots/sign-in-wrong-password-android.png"');
  expect(html).toContain('<div class="bar" role="img" aria-label="1 of 3">');
});
