#!/usr/bin/env bun
import { findJdk, JAVA_HOME_GIVEN, parseArgs, UsageError } from "./config.ts";
import { doctor } from "./doctor.ts";
import { init } from "./init.ts";
import pkg from "../package.json";
import { kits, KITS_VERSION } from "./kits.ts";
import { lint } from "./lint.ts";
import { migrate } from "./migrate.ts";
import { report } from "./report.ts";
import { scan } from "./scan.ts";
import { status } from "./status.ts";
import { daemon, doAction, layout, ls, sessionStart, sessionStop } from "./session.ts";
import { shot, test } from "./test.ts";

const USAGE = `usage: nativestep <command>   (--json where shown prints JSON for scripts and agents)

where things stand
  nativestep status [--screens | --features] [--json]    progress, the next checkpoint, gates that need attention
  nativestep report [--out <file>]                       one HTML page: features, steps, gates, shots, decisions
  nativestep doctor [--json]                             checks the machine and the project

check the work
  nativestep test [filter...] [--target a,b] [--device]  the behavior tests on each target (headless unless --device)
  nativestep lint [--json]                               the architecture rules a machine can check
  nativestep shot <test-file> [--name <test>] --target a,b [--out <dir>] [--no-wait]
                                                         a screenshot and the layout of each target at the test's
                                                         final state; fails when the layouts differ

drive a running app
  nativestep session start --target <t> [--fixtures a,b] [--route <url>] [--device] [--json]
  nativestep ls [--target <t>] [--json]                  the focused screen: state and actions
  nativestep do <action> [json] [--target <t>] [--no-wait] [--json]
  nativestep layout [--target <t>] [--json]              what a device session's screen draws, one line per element
  nativestep session stop [--target <t>]

set up and maintain
  nativestep init <dir> --app <Name> --ios-bundle-id <id> --android-package <package> [--design shared|native] [--reference <flutter-path>] [--force]
  nativestep scan [<flutter-path>] [--json]              raw facts of a Flutter project, into spec/inventory.json
  nativestep kits update [--dry-run]                     brings the project's kits/ up to this nativestep's
  nativestep migrate finish [--dry-run] [--force]        retires the Flutter reference
  nativestep --version`;

const BOOLEANS = ["device", "json", "no-wait", "force", "screens", "features", "dry-run"];

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  // Gradle and the Android host need a JDK. Without JAVA_HOME, Android Studio's is used for every command this one runs.
  const jdk = JAVA_HOME_GIVEN ? undefined : findJdk();
  if (jdk) process.env.JAVA_HOME = jdk;
  if (command === undefined || ["help", "--help", "-h"].includes(command) || rest.includes("--help") || rest.includes("-h")) {
    console.log(USAGE);
    return command === undefined ? 2 : 0;
  }
  if (command === "--version" || command === "version") {
    console.log(`nativestep ${pkg.version} (kits ${KITS_VERSION})`);
    return 0;
  }
  if (command === "__session-daemon") {
    await daemon(rest[0], rest[1]);
    return -1; // keeps running
  }
  if (command === "session") {
    const [sub, ...more] = rest;
    if (sub === "start") return sessionStart(parseArgs(more, BOOLEANS));
    if (sub === "stop") return sessionStop(parseArgs(more, BOOLEANS));
  }
  const args = parseArgs(rest, BOOLEANS);
  switch (command) {
    case "doctor":
      return doctor(args);
    case "init":
      return init(args);
    case "kits":
      return kits(args);
    case "lint":
      return lint(args);
    case "migrate":
      return migrate(args);
    case "report":
      return report(args);
    case "scan":
      return scan(args);
    case "status":
      return status(args);
    case "ls":
      return ls(args);
    case "do":
      return doAction(args);
    case "layout":
      return layout(args);
    case "test":
      return test(args);
    case "shot":
      return shot(args);
  }
  console.error(USAGE);
  return 2;
}

try {
  const code = await main(Bun.argv.slice(2));
  if (code >= 0) process.exit(code);
} catch (e) {
  if (!(e instanceof UsageError)) throw e;
  console.error(`nativestep: ${e.message}`);
  process.exit(2);
}
