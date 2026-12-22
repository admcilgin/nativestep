// `nativestep status` (COMPONENTS.md §1): progress from spec/inventory.json and the latest test results.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type Args, loadProject } from "./config.ts";

interface Screen {
  name: string;
  feature?: string;
  reference?: string;
  status?: string;
}
type Gate = "pass" | "skipped" | "pending" | "fail" | "unknown";
interface Checkpoint {
  id: string;
  title?: string;
  status?: string;
  /** G0–G5 from the checkpoint's evidence README, when it has one. */
  gates?: Record<string, Gate>;
}
interface Feature {
  name: string;
  dependsOn?: string[];
  checkpoints?: Checkpoint[];
  /** Acceptance criteria of the feature's doc and the ones no behavior test names; absent without a doc. */
  criteria?: { total: number; missing: string[] };
}
export interface Status {
  app: string;
  screens: { total: number; migrated: number; inProgress: number; pending: number; list: Screen[] };
  features: { total: number; done: number; checkpoints: { total: number; done: number }; list: Feature[] };
  /** The checkpoint to work on: in progress, or the first planned one whose feature's dependencies are done. `close` is a done feature's close, which comes first. */
  next?: { feature: string; checkpoint: string; title?: string; status: string };
  /** Done checkpoints with a gate that did not pass (pending, failed, or no result line). */
  attention: string[];
  /** Acceptance criteria over all feature docs; `missing` names those of done features that no test covers. */
  criteria: { total: number; tested: number; missing: string[] };
  tests: Record<string, { tests: number; failures: number; skipped: number; at: string }>;
}

export function status(args: Args): number {
  const project = loadProject();
  const s = statusOf(project.root, project.config.app.name, Object.keys(project.config.targets));
  if (args.flags.json) {
    console.log(JSON.stringify(s, null, 2));
    return 0;
  }
  const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");
  if (args.flags.screens) {
    for (const x of s.screens.list) console.log(`${x.name.padEnd(24)} ${(x.feature ?? "").padEnd(16)} ${(x.reference ?? "").padEnd(10)} ${x.status ?? "pending"}`);
    return 0;
  }
  if (args.flags.features) {
    for (const f of s.features.list) {
      const cps = f.checkpoints ?? [];
      const ac = f.criteria;
      const criteria = ac ? `  criteria ${ac.total - ac.missing.length}/${ac.total} tested${ac.missing.length ? ` (no test: ${ac.missing.join(" ")})` : ""}` : "";
      console.log(`${f.name}  ${cps.filter((c) => c.status === "done").length}/${cps.length} checkpoints${criteria}`);
      for (const c of cps) console.log(`  ${c.id.padEnd(6)} ${(c.status ?? "planned").padEnd(12)} ${gateLine(c.gates).padEnd(20)} ${c.title ?? ""}`);
    }
    return 0;
  }
  const { screens: sc, features: fe } = s;
  console.log(`${s.app}`);
  console.log(`  screens   ${sc.migrated}/${sc.total} done (${pct(sc.migrated, sc.total)}), ${sc.inProgress} in progress, ${sc.pending} pending`);
  console.log(`  features  ${fe.done}/${fe.total} done, checkpoints ${fe.checkpoints.done}/${fe.checkpoints.total}`);
  if (s.next) console.log(`  next      ${s.next.feature} ${s.next.checkpoint} (${s.next.status})${s.next.title ? `: ${s.next.title}` : ""}`);
  if (s.attention.length) console.log(`  attention ${s.attention.length} done checkpoints have a gate without a pass: ${s.attention.slice(0, 5).join(", ")}`);
  if (s.criteria.total) console.log(`  criteria  ${s.criteria.tested}/${s.criteria.total} tested${s.criteria.missing.length ? `; done features without a test: ${s.criteria.missing.join(", ")}` : ""}`);
  const runs = Object.entries(s.tests);
  if (!runs.length) console.log("  tests     no results yet; run nativestep test");
  for (const [t, r] of runs) {
    const pass = r.tests - r.failures - r.skipped;
    console.log(`  ${`tests ${t}`.padEnd(22)}${pass}/${r.tests} pass${r.failures ? `, ${r.failures} fail` : ""}  (${r.at})`);
  }
  return 0;
}

export function statusOf(root: string, app: string, targets?: string[]): Status {
  const file = join(root, "spec/inventory.json");
  const inventory = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const screens: Screen[] = inventory.screens ?? [];
  const features: Feature[] = inventory.features ?? [];
  for (const f of features) for (const c of f.checkpoints ?? []) c.gates = gatesOf(root, f.name, c.id);
  // shortcut: reads spec/tests, not `paths.tests` of nativestep.json; pass the project's testsDir when one overrides it.
  const tested = testedCriteria(join(root, "spec/tests"));
  for (const f of features) f.criteria = criteriaOf(root, f.name, tested);
  const checkpoints = features.flatMap((f) => f.checkpoints ?? []);
  const featureDone = (f: Feature) => Boolean(f.checkpoints?.length && f.checkpoints.every((c) => c.status === "done"));
  const byName = new Map(features.map((f) => [f.name, f]));
  const ready = (f: Feature) => (f.dependsOn ?? []).every((d) => byName.get(d) && featureDone(byName.get(d)!));
  const pick = (f: Feature | undefined, status: string) => {
    const c = f?.checkpoints?.find((c) => (c.status ?? "planned") === status);
    return f && c ? { feature: f.name, checkpoint: c.id, title: c.title, status } : undefined;
  };
  // Without a reference a feature's evidence is written at its close (step-feature §8): done, with a doc and no evidence, means the close is owed.
  const unclosed = features.find((f) => featureDone(f) && f.criteria && f.checkpoints!.every((c) => !c.gates));
  const next =
    (unclosed ? { feature: unclosed.name, checkpoint: "close", title: "device run, UI review, architecture review, engineer approval", status: "planned" } : undefined) ??
    pick(features.find((f) => f.checkpoints?.some((c) => c.status === "in_progress")), "in_progress") ??
    pick(features.find((f) => ready(f) && f.checkpoints?.some((c) => (c.status ?? "planned") === "planned")), "planned");
  const attention = features.flatMap((f) =>
    (f.checkpoints ?? []).flatMap((c) => {
      const open = Object.entries(c.gates ?? {}).filter(([, g]) => g !== "pass" && g !== "skipped").map(([name]) => name);
      return c.status === "done" && open.length ? [`${f.name}/${c.id} (${open.join(" ")})`] : [];
    }),
  );
  const count = (status: string) => screens.filter((x) => (x.status ?? "pending") === status).length;
  // An app started without a migration marks built screens `done`.
  const built = count("migrated") + count("done");

  const tests: Status["tests"] = {};
  const results = join(root, ".nativestep/results");
  // Results of a target no longer in nativestep.json (the reference after `migrate finish`) are stale.
  const current = (f: string) => !targets || targets.includes(f.slice(0, -4).replace(/-device$/, ""));
  for (const name of existsSync(results) ? readdirSync(results).filter((f) => f.endsWith(".xml") && current(f)).sort() : []) {
    const xml = readFileSync(join(results, name), "utf8");
    const suites = xml.match(/<testsuites\b[^>]*>/)?.[0] ?? "";
    const attr = (key: string) => Number(suites.match(new RegExp(`\\b${key}="(\\d+)"`))?.[1] ?? 0);
    const at = statSync(join(results, name)).mtime;
    tests[name.slice(0, -4)] = {
      tests: attr("tests"),
      failures: attr("failures") + attr("errors"),
      skipped: attr("skipped"),
      at: `${at.toISOString().slice(0, 16).replace("T", " ")} UTC`,
    };
  }

  return {
    app,
    screens: { total: screens.length, migrated: built, inProgress: count("in_progress"), pending: count("pending"), list: screens },
    features: {
      total: features.length,
      // A feature is done when it has checkpoints and all of them are done.
      done: features.filter(featureDone).length,
      checkpoints: { total: checkpoints.length, done: checkpoints.filter((c) => c.status === "done").length },
      list: features,
    },
    next,
    attention,
    criteria: {
      total: features.reduce((n, f) => n + (f.criteria?.total ?? 0), 0),
      tested: features.reduce((n, f) => n + (f.criteria ? f.criteria.total - f.criteria.missing.length : 0), 0),
      missing: features.filter((f) => featureDone(f) && f.criteria?.missing.length).map((f) => `${f.name} ${f.criteria!.missing.join(" ")}`),
    },
    tests,
  };
}

/**
 * The acceptance criteria that behavior tests name, as `<feature> AC<n>`. A test names them at the start of its
 * title (`AC3: …`, `AC3, AC4: …`); in another feature's folder the title says whose they are (`foundation AC2: …`).
 */
function testedCriteria(testsDir: string): Set<string> {
  const tested = new Set<string>();
  if (!existsSync(testsDir)) return tested;
  for (const file of readdirSync(testsDir, { recursive: true }) as string[]) {
    if (!file.endsWith(".test.ts")) continue;
    const folder = file.split(/[\\/]/)[0]!;
    const source = readFileSync(join(testsDir, file), "utf8");
    for (const [, , title] of source.matchAll(/\b(?:test|it)(?:\.\w+)*\(\s*(["'`])([^"'`\n]*)/g)) {
      // A title built from a table of cases (`${ac}: …`) cannot be read; the ids are the table's "AC<n>" strings.
      if (title!.startsWith("${")) for (const [, id] of source.matchAll(/["'`](AC\d+)["'`]/g)) tested.add(`${folder} ${id}`);
      const head = title!.split(":")[0]!;
      const owner = head.match(/^([a-z][\w-]*)\s+AC\d/)?.[1] ?? folder;
      for (const id of head.match(/\bAC\d+\b/g) ?? []) tested.add(`${owner} ${id}`);
    }
  }
  return tested;
}

/** The `- AC<n>: …` lines of `docs/features/<feature>.md`. One that says where else it is checked, `(unit test)`, `(real-service test)` or `(on device)`, is left out. */
function criteriaOf(root: string, feature: string, tested: Set<string>): Feature["criteria"] {
  const doc = join(root, "docs/features", `${feature}.md`);
  if (!existsSync(doc)) return undefined;
  const ids = [...readFileSync(doc, "utf8").matchAll(/^- (AC\d+):(.*)$/gm)].filter(([, , text]) => !/\((unit test|real-service test|on device)/i.test(text!)).map(([, id]) => id!);
  return ids.length ? { total: ids.length, missing: ids.filter((id) => !tested.has(`${feature} ${id}`)) } : undefined;
}

/** The evidence folder of a checkpoint: `<feature>-<cp>`, one shared with neighbours (`auth-cp1-cp2`), or the feature's own (`auth`). */
function evidenceDir(root: string, feature: string, cp: string): string | undefined {
  const dir = join(root, "spec/evidence");
  if (!existsSync(dir)) return undefined;
  const dirs = readdirSync(dir);
  const name = dirs.find((d) => d.startsWith(`${feature}-`) && d.slice(feature.length + 1).split("-").includes(cp)) ?? dirs.find((d) => d === feature);
  return name && join(dir, name);
}

/** Each `## G<n> · …` section's `Result:` line (step-feature §6). A section without one is `unknown`. */
export function gatesOf(root: string, feature: string, cp: string): Record<string, Gate> | undefined {
  const dir = evidenceDir(root, feature, cp);
  const readme = dir && join(dir, "README.md");
  if (!readme || !existsSync(readme)) return undefined;
  const gates: Record<string, Gate> = {};
  for (const section of readFileSync(readme, "utf8").split(/^## /m).slice(1)) {
    const gate = section.match(/^(G[0-5])\b/)?.[1];
    if (!gate) continue;
    const result = section.match(/^Result:\s*(\w+)/m)?.[1]?.toLowerCase();
    gates[gate] = result === "pass" || result === "skipped" || result === "pending" || result === "fail" ? result : "unknown";
  }
  return gates;
}

function gateLine(gates: Record<string, Gate> | undefined): string {
  if (!gates) return "";
  const mark = { pass: "✓", skipped: "-", pending: "…", fail: "✗", unknown: "?" };
  return ["G0", "G1", "G2", "G3", "G4", "G5"].map((g) => `${g.slice(1)}${gates[g] ? mark[gates[g]!] : " "}`).join(" ");
}
