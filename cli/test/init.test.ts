import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { init, runnerBundleId } from "../src/init.ts";

const settings = (plist: string, id: string) =>
  `buildSettings = {\n\t\t\t\tINFOPLIST_FILE = ${plist};\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = ${id};\n\t\t\t};`;

test("runnerBundleId skips app extensions and tests that come before the Runner target", () => {
  const pbxproj = [
    settings("WatchlistWidget/Info.plist", "com.example.app.Widget"),
    `buildSettings = {\n\t\t\t\tGENERATE_INFOPLIST_FILE = YES;\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.example.app.RunnerTests;\n\t\t\t};`,
    settings("Runner/Info.plist", "com.example.app"),
  ].join("\n");
  expect(runnerBundleId(pbxproj)).toBe("com.example.app");
  expect(runnerBundleId(settings("Widget/Info.plist", "x"))).toBeUndefined();
});

test("init refuses an Android package with a Java or Kotlin keyword, before writing anything", () => {
  const flags = { app: "Demo", "ios-bundle-id": "com.demo.app" };
  for (const pkg of ["com.myapp.native", "com.in.app", "com.demo.object"]) {
    expect(() => init({ positional: ["/nonexistent/demo"], flags: { ...flags, "android-package": pkg } })).toThrow("keyword");
  }
});

test("init writes the design mode: shared unless --design native, and refuses anything else", () => {
  const flags = { app: "Demo", "ios-bundle-id": "com.demo.app", "android-package": "com.demo.app" };
  expect(() => init({ positional: ["/nonexistent/demo"], flags: { ...flags, design: "pixel" } })).toThrow("shared or native");
  const dir = mkdtempSync(join(tmpdir(), "nativestep-init-"));
  try {
    for (const [extra, design] of [[{}, "shared"], [{ design: "native", force: true }, "native"]] as const) {
      init({ positional: [dir], flags: { ...flags, ...extra } });
      expect(JSON.parse(readFileSync(join(dir, "nativestep.json"), "utf8")).design).toBe(design);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
