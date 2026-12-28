// `nativestep test` and `nativestep shot` (COMPONENTS.md §1).
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { type Args, build, flag, loadProject, type Mode, modeFor, type Project, setup, target, targetEnv, UsageError } from "./config.ts";
import { type Capture, differences, findings, unwired } from "./layout.ts";

/** Lets spec files import `@nativestep/test` from the project's vendored kit, without an install step. */
function linkTestSdk(project: Project) {
  if (!existsSync(project.testsDir)) throw new UsageError(`missing tests directory ${project.testsDir}`);
  const sdk = join(project.root, "kits/test-sdk");
  if (!existsSync(sdk)) throw new UsageError(`missing ${sdk}`);
  // Bun resolves imports from a file's real path, so the link goes next to the real tests directory.
  const link = join(dirname(realpathSync(project.testsDir)), "node_modules/@nativestep/test");
  const want = realpathSync(sdk);
  if (existsSync(link) && realpathSync(link) === want) return;
  mkdirSync(dirname(link), { recursive: true });
  rmSync(link, { force: true, recursive: true });
  symlinkSync(want, link, "dir");
}

function targets(project: Project, args: Args): string[] {
  const names = (flag(args, "target") ?? "").split(",").filter(Boolean);
  if (!names.length) return Object.keys(project.config.targets);
  for (const n of names) target(project, n);
  return names;
}

interface Run {
  name: string;
  mode: Mode;
  bunArgs: string[];
  env?: Record<string, string>;
  report: string;
  /** Why the target is not run; it counts as passed. */
  skip?: string;
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

async function runAll(project: Project, runs: Run[]): Promise<number> {
  linkTestSdk(project);
  const active = runs.filter((r) => !r.skip);
  // The targets' builds share nothing, so they run at the same time. Setup and the tests run one target at a time:
  // on a simulator only the app in front listens (PROTOCOL.md §1).
  if (active.length > 1) console.log(`building ${active.map((r) => r.name).join(", ")} …`);
  const built = new Map(await Promise.all(active.map(async (r) => [r.name, await build(project, r.name, r.mode)] as const)));
  const summary: string[] = [];
  let failed = false;
  for (const run of runs) {
    if (run.skip) {
      summary.push(`${run.name}: skipped (${run.skip})`);
      continue;
    }
    console.log(`\n── ${run.name} (${run.mode}) ──`);
    const b = built.get(run.name)!;
    let ok = b.ok && setup(project, run.name, run.mode);
    if (ok) {
      const started = performance.now();
      // A device run's first test waits for a cold app start and the connection; bun's 5 s default is too short.
      const timeout = run.mode === "device" ? ["--timeout", "30000"] : [];
      const r = Bun.spawnSync(["bun", "test", ...timeout, ...run.bunArgs], {
        cwd: project.testsDir,
        env: { ...process.env, ...targetEnv(project, run.name, run.mode), ...run.env },
        stdout: "inherit",
        stderr: "inherit",
      });
      ok = r.exitCode === 0;
      summary.push(`${run.name}: ${ok ? "pass" : "FAIL"} (build ${secs(b.ms)}, tests ${secs(performance.now() - started)})${run.report}`);
    } else {
      summary.push(`${run.name}: FAIL (not started: ${b.ok ? "device.setup" : "build"} failed)`);
    }
    failed ||= !ok;
  }
  console.log(`\n${summary.join("\n")}`);
  return failed ? 1 : 0;
}

export function test(args: Args): Promise<number> {
  const project = loadProject();
  const results = join(project.stateDir, "results");
  mkdirSync(results, { recursive: true });
  // Every path or name given; bun test runs the files matching any of them.
  const filters = args.positional;
  const onlySample = Array.from(new Bun.Glob("**/*.test.ts").scanSync({ cwd: project.testsDir })).every((f) => f.startsWith("_sample/"));
  return runAll(
    project,
    targets(project, args).map((name) => {
      const mode = modeFor(target(project, name), args.flags.device === true);
      // The conformance tests run when named. Otherwise a reference skips them (it has the Sample screen only when its
      // binding was written for it, as examples/native-sample's), and so does a device run: a migrated app's debug
      // build refuses conformance sessions, which run headless (COMPONENTS.md §6).
      const named = filters.some((f) => f.includes("_sample"));
      const why = named ? undefined : target(project, name).role === "reference" ? "reference" : mode === "device" ? "device; run them headless" : undefined;
      return {
        name,
        mode,
        // Only a full run speaks for the target in `nativestep status`; a filtered one would show a part as the whole.
        bunArgs: [
          ...filters,
          ...(why ? ["--path-ignore-patterns=**/_sample/**"] : []),
          ...(filters.length ? [] : ["--reporter=junit", `--reporter-outfile=${join(results, `${name}${mode === "device" ? "-device" : ""}.xml`)}`]),
        ],
        report: why ? ` (_sample skipped: ${why})` : "",
        skip: why && onlySample ? `only _sample tests, which run here when named: nativestep test _sample` : undefined,
      };
    }),
  );
}

/**
 * Replays a test on device targets and saves a screenshot and the layout of each target at the test's final state.
 * Fails when a layout has an action no control sends, or when the targets' layouts differ (COMPONENTS.md §1).
 */
export async function shot(args: Args): Promise<number> {
  const [file] = args.positional;
  if (!file) throw new UsageError("usage: nativestep shot <test-file> [--name <test>] --target a,b [--out <dir>] [--no-wait]");
  const project = loadProject();
  const testFile = resolve(file);
  if (!existsSync(testFile)) throw new UsageError(`no such test file ${file}`);
  const out = resolve(flag(args, "out") ?? join(project.stateDir, "shots"));
  mkdirSync(out, { recursive: true });
  const testName = flag(args, "name");
  const stem = basename(testFile).replace(/\.test\.ts$/, "") + (testName ? `-${testName.replace(/\W+/g, "-").toLowerCase()}` : "");
  const names = targets(project, args);
  const layoutFile = (name: string) => join(out, `${stem}-${name}.layout.json`);
  for (const name of names) rmSync(layoutFile(name), { force: true });
  const code = await runAll(
    project,
    names.map((name) => {
      const t = target(project, name);
      if (!t.device?.screenshot) throw new UsageError(`target ${name} has no device.screenshot in nativestep.json`);
      const png = join(out, `${stem}-${name}.png`);
      return {
        name,
        mode: "device" as const,
        bunArgs: [testFile, ...(testName ? ["-t", testName] : [])],
        env: { NATIVESTEP_SHOT_CMD: t.device.screenshot, NATIVESTEP_SHOT_OUT: png, ...(args.flags["no-wait"] ? { NATIVESTEP_SHOT_WAIT: "0" } : {}) },
        report: ` → ${png}`,
      };
    }),
  );
  // A target without the `layout` capability (the Flutter reference) writes no file and is left out.
  const captures: Capture[] = names.filter((n) => existsSync(layoutFile(n))).map((n) => JSON.parse(readFileSync(layoutFile(n), "utf8")));
  const screens = noControl(project);
  // One design system on both platforms: a difference is a defect. Each platform's own look: it is reviewed (§10).
  const shared = project.config.design === "shared";
  const review = shared ? [] : differences(captures, screens);
  const found = shared ? findings(captures, screens) : unwired(captures, screens);
  const unlisted = [...new Set(captures.map((c) => c.node).filter((n) => !(n in screens)))];
  if (unlisted.length) console.log(`\nlayout: ${unlisted.join(", ")} is not a screen in spec/inventory.json; its actions are not checked for controls`);
  if (captures.length) console.log(`\nlayout (${captures.map((c) => c.target).join(", ")}): ${found.length ? `${found.length} to fix\n  ${found.join("\n  ")}` : "ok"}`);
  if (review.length) console.log(`layout, to review (design: native, a platform may draw this its own way): ${review.length}\n  ${review.join("\n  ")}`);
  return code || (found.length ? 1 : 0);
}

/** Per screen, the actions that have no control on purpose (`noControl` in spec/inventory.json, COMPONENTS.md §8). */
function noControl(project: Project): Record<string, string[]> {
  const file = join(project.root, "spec/inventory.json");
  const screens: { name: string; noControl?: string[] }[] = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")).screens ?? []) : [];
  return Object.fromEntries(screens.map((s) => [s.name, s.noControl ?? []]));
}
