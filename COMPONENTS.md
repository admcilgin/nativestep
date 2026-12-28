# Components

This document describes the parts of the toolkit, where they live and how they talk to each other. The rules are in ARCHITECTURE.md and the wire format is in PROTOCOL.md; neither is repeated here.

**Find it fast**

| You want | Go to |
|---|---|
| What a `nativestep` command does, its flags and exit codes | §1 |
| How to write a behavior test | §2 |
| What the iOS, Android or Flutter kit gives you | §3, §4, §5 |
| What a new project contains, and the conformance tests | §6 |
| Which skill does what | §7 |
| What a project file is for, and the fields of `nativestep.json` and `inventory.json` | §8 |
| What passes a gate, and when it runs | §9 |

```
skills ───calls──────► nativestep CLI ──reads/writes──► nativestep.json, spec/
                          │
                          ├── nativestep ls · do · shot ───────────────────┐
                          └── nativestep test ──► @nativestep/test (bun) ──┤   PROTOCOL.md (NDJSON)
                                                                           ▼
            ┌──────────────────────┬──────────────────────┬──────────────────────┐
            │ flutter              │ ios                  │ android              │
            │ nativestep_adapter   │ NativeStepKit        │ nativestep-kit       │
            │ + binding            │ + Core               │ + core               │
            └──────────────────────┴──────────────────────┴──────────────────────┘
```

| # | Component | In the nativestep repo | In the target project | Language |
|---|---|---|---|---|
| 1 | nativestep CLI | `cli/` | Global install | TypeScript (Bun) |
| 2 | @nativestep/test | `kits/test-sdk/` | `kits/test-sdk/` | TypeScript (Bun) |
| 3 | NativeStepKit | `kits/ios/` | `kits/ios/` | Swift |
| 4 | nativestep-kit | `kits/android/` | `kits/android/` | Kotlin |
| 5 | nativestep_adapter | `kits/flutter/` | `kits/flutter/` + `spec/adapters/flutter/` | Dart |
| 6 | Templates | `templates/` | Expanded as `ios/`, `android/`, `spec/` | — |
| 7 | Skills | `skills/` | Installed as a plugin | Markdown |
| 8 | Project files | — | `nativestep.json`, `spec/` | JSON, Markdown |
| 9 | Gates | `skills/step-feature/` | — | — |

In v1 the kits are copied into the target project. The version of the copy is recorded in the `kits` field of `nativestep.json`; this repo's version is in `kits/VERSION`, and `nativestep kits update` brings a copy up to it.

## 1. nativestep CLI

The single command through which agents and engineers talk to the toolkit. It makes no assumptions about the source project: it knows only `nativestep.json`, the `spec/` files and the protocol. It contains no target-specific code; how to reach each target is written in `nativestep.json` (§8).

It ships as one archive per platform (`darwin-arm64`, `darwin-x64`, `linux-x64`, `linux-arm64`): `bin/nativestep`, built with `bun build --compile`, and beside it the `kits/` and `templates/` that `init` and `kits update` copy. `bun cli/release.ts [target...]` builds them into `dist/` from the committed files; a `v*` tag builds them in CI and attaches them to a GitHub release. Running the tests still needs Bun, since `nativestep test` runs `bun test`.

| Command | What it does |
|---|---|
| `nativestep --version` | Prints the CLI's version (`cli/package.json`, which the release tag must match) and the kits version it copies. |
| `nativestep doctor [--json]` | Checks the machine and, inside a project, the project: Bun's version, Xcode and a booted simulator, XcodeGen, a JDK (`JAVA_HOME`, or Android Studio's, see below), adb and a running emulator (a phone on adb does not count, and with several devices it asks for `ANDROID_SERIAL`), Flutter (only without a project or with a reference target), and whether the project's kits match this nativestep's. One line per check, `ok`, `warn` or `fail`; exits 1 on a `fail`. |
| `nativestep init <dir> --app <Name> --ios-bundle-id <id> --android-package <package> [--design shared|native] [--reference <flutter-path>] [--force]` | Sets up the native repo from the templates, copies the kits into `kits/`, writes `nativestep.json`. `--reference` adds the Flutter app as the `flutter` target. `--design` writes how the screens are drawn: `shared` (the default), one design system on both platforms, or `native`, each platform's own look (ARCHITECTURE.md §10). A non-empty directory needs `--force`, which writes over the template's files and deletes nothing. An Android package with a Java or Kotlin keyword as a segment (`com.app.native`) is refused: Gradle rejects it as a namespace. |
| `nativestep kits update [--dry-run]` | Makes the project's `kits/` equal to this repo's kits: adds, updates and removes files (build output such as `.build/` is left alone), prints one line per file, and sets the `kits` field to `kits/VERSION`. Local edits in `kits/` are overwritten; a fix belongs in this repo. `--dry-run` only prints. A `kits/` that is a symlink is refused: it has no copy to update. |
| `nativestep scan [<flutter-path>] [--json]` | Writes the raw facts that look the same in every Flutter project to the `raw` section of `spec/inventory.json`: packages from `pubspec.lock`, the number of Dart files under `lib/`, the asset and font files in `pubspec.yaml`, and the native code and platform channels under `ios/` and `android/` (generated and vendored code such as `Pods/` and `GeneratedPluginRegistrant` is skipped). The import graph of `lib/` goes to `.nativestep/scan/imports.json`. Without a path it reads `targets.flutter.path`. It never writes to the Flutter project. |
| `nativestep session start --target <t> [--device] [--fixtures a,b] [--route <url>]` · `nativestep session stop [--target <t>]` | Starts a background session on the target, headless or (with `--device`) on the simulator or emulator; `ls` and `do` use this session. On a running session it sends a new `start`. |
| `nativestep ls [--target <t>]` | The focused node: name, state, actions |
| `nativestep do <action> [json] [--target <t>] [--no-wait]` | Runs an action and waits until `busy` is `false`; `--no-wait` returns the state right after the action |
| `nativestep layout [--target <t>]` | What the session's screen draws, one line per element: kind, id, text, value and state. Device sessions only (PROTOCOL.md §3 `layout`) |
| `nativestep test [filter] [--target a,b] [--device]` | Runs `bun test` under `spec/` for each target. The targets' build commands run at the same time; setup and the tests run one target after the other, since on a simulator only the app in front listens (PROTOCOL.md §1). The last lines give each target's result with its build and test time, or which step kept it from starting. A run without a filter writes its results to `.nativestep/results/<target>.xml` (`<target>-device.xml` with `--device`), which `status` shows |
| `nativestep lint [--json]` | Checks the rules tagged *lint* in ARCHITECTURE.md (R1, R5, R6, R10, R12, R17, R20) and prints one line per violation: rule, file and line, message |
| `nativestep shot <test-file> [--name <test>] --target a,b [--out <dir>] [--no-wait]` | Replays the test on device targets, takes a screenshot at the test's final state and saves each target's layout next to it. Exits 1 when a layout has an action no control sends, or, with `design: shared`, when the targets' layouts differ (see below) |
| `nativestep status [--screens \| --features] [--json]` | Progress from `inventory.json`, the evidence and the latest test results in `.nativestep/results/`. A feature counts as done when all its checkpoints are done. It names the next checkpoint (the one in progress, else the first planned one whose feature's dependencies are done; before either, `<feature> close` for a done feature that has a doc and a checkpoint without evidence, §9) and, under `attention`, done checkpoints whose evidence has a gate that is not `pass` or `skipped` (§9). `--features` shows each checkpoint's gates: `✓` pass, `-` skipped, `…` pending, `✗` fail, `?` no `Result:` line. For a feature with a doc it also counts the acceptance criteria that a behavior test names (`criteria 5/7 tested (no test: AC4 AC6)`; `0/0` when the doc has no `- AC<n>:` line it can read): a test names a criterion at the start of its title (`AC3: …`, or `foundation AC2: …` from another feature's folder), and a criterion whose line says where else it is checked, `(unit test)`, `(real-service test)` or `(on device)`, is not counted. The summary's `criteria` line names the untested criteria of done features. |
| `nativestep report [--out <file>]` | Writes one HTML page (`.nativestep/report.html` by default) and prints its path: the counts `status` shows and a progress bar, every feature with its steps (checkpoints), their gates, a link to each step's evidence and its closing commit, the shots in the evidence folders (one state per row, the targets side by side), the decisions in `spec/memory.md` and the `Decision:` lines of the feature docs, and the screens. Links and images are relative to the page, so it opens from the project as it is. It reads files and `git log` only, runs no build or test, and no gate depends on it. |
| `nativestep migrate finish [--dry-run] [--force]` | Ends a migration (§5): removes the two marked binding lines from the Flutter repo, the reference target from `nativestep.json` and `spec/adapters/flutter/`, moves `spec/profile.md` to `spec/archive/`, and notes the date in `spec/memory.md`. Refuses while a checkpoint is not done, unless `--force`. `--dry-run` only prints. |

Shared behavior:

- Output is plain text for people by default; `--json` gives JSON for machines. No TUI, colors or spinners. `nativestep` alone prints every command, grouped by what it is for.
- Gradle and the Android host need a JDK. When `JAVA_HOME` is not set, the CLI sets it to Android Studio's bundled JDK, if it finds one, for every command it runs; a `JAVA_HOME` that is set is never changed.
- Exit codes: `0` success, `1` a test, lint rule or gate failed, `2` usage or configuration error.
- `lint` reads source text with comments blanked out; it does not parse Swift or Kotlin. That is enough for names, imports, calls and folders; a rule that needs types will need a parser.
- `.nativestep/` is the runtime directory (session sockets, results, screenshots, scan output) and stays out of git.
- A session is a background process that holds one connection to the target and listens on `.nativestep/sessions/<target>.sock`; its log is next to the socket.
- `shot` runs the test with `NATIVESTEP_SHOT_CMD` and `NATIVESTEP_SHOT_OUT` set. After each test the SDK waits until `busy` is `false`, then `NATIVESTEP_SHOT_SETTLE_MS` (800 ms by default) for animations, and runs the target's `device.screenshot`. With `--no-wait` (`NATIVESTEP_SHOT_WAIT=0`) it does not wait for `busy` and settles for 200 ms, so a test that ends while a call is in flight shows its loading state; the call's fixture needs a `delayMs` longer than that. Files are named `<file>[-<test>]-<target>.png` under `.nativestep/shots/`.
- `shot` writes `<stem>-<target>.layout.json` next to each screenshot, for the targets that answer `layout` (iOS and Android; the Flutter reference does not): the focused node's name and actions, the screen size, and one element per line. It then checks the files and prints each finding:
  - **Controls.** Every action of the focused node has an element whose id is the action's name, or the name, a colon and a key (ARCHITECTURE.md R22). Lent actions and the screen's `noControl` actions (§8) are left out. Only the screens in `spec/inventory.json` are checked; for any other node, such as the template's Sample, `shot` says so and compares the platforms only.
  - **Parity.** Each element becomes one line of kind, id, text, value and state; a line that one target has and another lacks is a finding. With `design: shared` it fails the run. With `native`, where a platform may draw a screen its own way (a menu for a row of buttons, a swipe for a delete button), the lines are printed under `to review` and the run passes; step-ui-review decides. Where an element sits and in which order is not compared. Screens differ in height, so a line that is `clipped`, or that sits below the line the other screen is cut at, is not a finding. An id counts only when it names an action, since platforms give ids of their own; a value counts only for a field or a switch; a plain text is split at `, `, since Compose merges the texts of a row and SwiftUI does not; a control that sends a lent action is compared by its id alone, since a back button says "Back" on one platform and the last screen's title on the other.
  - Colors, fonts, spacing and anything the accessibility tree lacks (a tab's badge on Android) are not checked here; they stay with the UI review. A control the system hides (an iOS search field that collapses on a short list) reads as missing.

## 2. @nativestep/test

The SDK behavior tests are written with. It is built on the Bun test runner and has no runtime dependencies.

```ts
import { test } from "bun:test";
import { session } from "@nativestep/test";

test("decrement does nothing when stock is zero", async () => {
  const app = await session({ fixtures: ["inventory/stock-zero"], route: "basket://stock/s1" });
  await app.precondition("StockAdjust", s => s.quantity === 0);
  await app.do("decrement", {}, s => s.quantity === 0);
  await app.unavailable("confirm");
});
```

| API | Behavior |
|---|---|
| `session({ fixtures, route? })` | Reads the fixture files under `spec/fixtures/`, merges them (PROTOCOL.md §7) and sends `start` |
| `precondition(name, pred?)` | Polls with `ls` until the focused node is `name` and `pred(state)` returns true |
| `do(action, input?, pred?)` | Sends the action. With `pred`, polls until it returns true; without it, until `busy` is `false` |
| `unavailable(action)` | Asserts that the action is not available |
| `layout()` | What the screen draws now: `{ screen, elements }` (PROTOCOL.md §3 `layout`). Device targets only; a headless host answers `unsupported` |
| `node`, `path` | The last node and path seen |

- Polling defaults to a 3 s timeout and a 25 ms interval; `NATIVESTEP_TIMEOUT_MS` changes the timeout. No `sleep`.
- On timeout, the error message includes the last node and path.
- The target comes from the `NATIVESTEP_TARGET` environment variable, which `nativestep test` sets for each target. One host process per target stays up for the whole test run, and each `session` sends a new `start`.
- `network_blocked` and `fixture_missing` fail the test with a clear message.
- On a device target the SDK connects to `device.connect` and retries until a `hello` gets an answer, for up to `NATIVESTEP_CONNECT_TIMEOUT_MS` (20 s by default). A port forwarder such as `adb forward` accepts connections before the app listens, so only an answer counts. The answer's `app` must be `app.name` from `nativestep.json` (`NATIVESTEP_APP`): another project's debug app still holding the port fails the run at once, with its name, instead of every test timing out.

## 3. NativeStepKit (iOS)

The Swift package used by Core and the host. It is platform-independent and builds on macOS.

| Product | Contents | Used by |
|---|---|---|
| `NativeStepKit` | `IntrospectionNode`, `NodeAction`, `NodeInput` and `InputSchema`, `JSONValue`, `AppError`, `Effect`, `EffectRunner` and `Effects` (the in-flight count behind `busy`), `StackNavigator`, `TabNavigator`, `ModalNavigator` | Core |
| `NativeStepHostKit` | Node tree, focus and lent-action resolution, stdio and TCP protocol server, `FixtureStore`, default `Clock` and `IdGenerator` fixtures, `NetworkGuard` (`URLProtocol`) | `nativestep-host`, the App's debug build |

In v1, input schemas are written by hand. A macro that derives the schema from the `NodeInput` type comes later. `Router` and `Route` are not in the kit: each app's Core defines them (ARCHITECTURE.md R14).

The fixture services live in a `CoreHost` library product of `ios/Core`, next to `fixtureCore(fixtures, route:)`, which builds Core with them. The headless host and the App's debug build both use it. The App starts `NativeStepHost.listen(app:makeRoot:)` (port 7358) inside `#if DEBUG`; `makeRoot` also swaps the core the views draw. The host closes the port when the app goes to the background and opens it when it comes back (PROTOCOL.md §1). The Xcode project is generated from `ios/project.yml` with XcodeGen.

On a device, `NativeStepHostKit` answers `layout` (PROTOCOL.md §3) from the accessibility tree of the app's windows. SwiftUI builds that tree only for a client that asks for it, so at the first `hello` the host turns on the switch UI tests use, a private function of the system's accessibility library. That call is compiled into debug builds only (R20).

## 4. nativestep-kit (Android)

The Kotlin/JVM counterpart of NativeStepKit, with the same API names.

| Module | Contents | Used by |
|---|---|---|
| `nativestep-kit-core` | `IntrospectionNode`, `NodeAction`, `InputSchema`, `NodeJson` (state encoding settings), `AppError`, `Effect`, `EffectRunner` and `Effects`, navigators | `:core` |
| `nativestep-kit-host` | Node tree, focus, stdio and TCP server, `FixtureStore`, default fixtures, `NetworkGuard` | `:host`, the debug build of `:app` |

In a fixture session the host never constructs the real services (R4), so the network guard is the second line of defense. It is a default `ProxySelector` that records the first URL and sends every connection to a closed local port. That covers `HttpURLConnection`, `java.net.http`, OkHttp and plain sockets; code that passes `Proxy.NO_PROXY` gets through.

`:host` is a library with the fixture services and `fixtureCore(fixtures, route, scope)`, plus the headless entry point. `:app` takes it as a `debugImplementation` dependency. `NativeStepLauncher` exists twice: in `src/debug` it builds the `NativeStepHost` on the main dispatcher, swaps the app's core on `start`, and listens on 7359 while one of the app's activities is started (`listen` and `close`); in `src/release` it does nothing.

`nativestep-kit-host` is a JVM library and cannot see views. The debug source set's `NativeStepLayout.kt` reads the Compose semantics tree of the app's windows, and `NativeStepLauncher` passes it to the host as `layout`; without it the host answers `layout` with `unsupported`.

## 5. nativestep_adapter (Flutter)

The Dart package that connects the reference Flutter app to the protocol. It has two layers:

| Layer | Where | What |
|---|---|---|
| Core (fixed) | `kits/flutter/` | A pure Dart package with no dependencies: `StepServer` (TCP protocol server), `StepNode`, `StepAction`, `InputSchema`, `FixtureStore`, and a network guard on `HttpOverrides`. `busy` is the number of fixture calls in flight. `StepRecorder` (fixture recording) comes in M5. Knows no state management or routing package. |
| Binding (per project) | `spec/adapters/flutter/nativestep_binding/` | Code the `step-reference` skill writes for that one project. It connects the project's state management and navigation to `StepNode`s and its repositories to fixtures. |

The binding's duties:

1. Register the state and actions of driven screens as `StepNode`s.
2. On `start`, rebuild the app with fixture-backed services, for example with a Riverpod provider override or a BLoC repository provider. A binding that cannot do this does not report the `start` capability in `hello`.
3. Map Flutter repository and method names to target service names. Fixtures and recordings are always written with the target names; the mapping is in `spec/profile.md`.
4. In recording mode, write real service responses to `spec/fixtures/` with `StepRecorder`, in the PROTOCOL.md §7 format.

The reference runs as a debug app on the iOS simulator (`flutter build ios --simulator --debug --dart-define=NATIVESTEP=true`), so `simctl` takes its screenshots like the iOS target's. `StepServer` listens on port 7357; the binding closes it when the app is hidden and listens again when it is shown (`AppLifecycleListener`).

Only two places change in the Flutter repo: `pubspec.yaml` gets a path dependency on the binding, and `main.dart` gets one startup line that runs only in debug builds with `--dart-define=NATIVESTEP=true`. Both are reverted when the migration is done: `nativestep migrate finish` removes them, with the binding and the reference target.

## 6. Templates

The compilable projects that `nativestep init` sets up. The template decides the architecture; the agent fills it in.

| Template | Contents |
|---|---|
| `templates/ios` | `project.yml` (XcodeGen), `Core/Package.swift` (the Core library, the `CoreHost` fixture library, the `nativestep-host` executable, a dependency on `../kits/ios`), `App/`, the `Sample` and `About` features |
| `templates/android` | `settings.gradle.kts`, version catalog (`gradle/libs.versions.toml`), Gradle wrapper, `:core` (JVM), `:host` (JVM library and application), `:app` (Compose), `includeBuild` for `../kits/android`, the `sample` and `about` features |
| `templates/spec` | `package.json`, `tests/_sample/`, `fixtures/_sample/`, empty `inventory.json` and `memory.md`. `nativestep test` links `@nativestep/test` to `kits/test-sdk`. |
| `templates/.github/workflows/parity.yml` | `nativestep lint` and `nativestep test --target ios,android` on every PR |
| `templates/nativestep.json`, `templates/.gitignore` | The `ios` and `android` targets (§8) |
| `templates/CLAUDE.md` | The project's map for an agent: `nativestep status` first, which skill fits which request, where each file lives, the rules that are easy to break. It holds nothing about one project; that goes into the files of §8 |

The templates map one to one onto the project root. The placeholders are `__APP_NAME__`, `__IOS_BUNDLE_ID__` and `__ANDROID_PACKAGE__`. They are filled by plain text replacement in file names and in text files; in paths, `__ANDROID_PACKAGE__` becomes directories (`com/basket/app`). The `Sample` and `About` screens are the conformance screens; a migrated app keeps them until the migration ends. Every conformance session sends the flag `conformance: true` (`fixtures/_sample/conformance.json`, through `tests/_sample/conformance.ts`). At `init` the app's shell is the Sample tree, so the flag changes nothing. The template keeps that tree in `Sample/SampleCore`, and `AppCore` only wraps it; the host's `hostRoot` builds `SampleCore` for sessions with the flag. When the app gets its own shell (its `foundation` feature), `AppCore`'s body is replaced and `SampleCore` stays. The conformance tests then run headless only; the debug app draws the app's own shell.

**Sample screen and conformance tests.** The `Sample` screen implements the same behavior on every platform, and the `tests/_sample/` tests are the protocol's conformance tests. A target that does not pass them does not follow the protocol. `nativestep test` skips `tests/_sample/` unless a filter names `_sample` on a reference target (a migrated app's reference has no Sample screen, while `examples/flutter-sample`'s binding implements one) and on any `--device` run (once the app has its own shell, its debug build refuses conformance sessions; they run headless). When `_sample` is all there is, the target is reported as skipped.

| Behavior | Checks |
|---|---|
| `count` starts at 0; `increment` and `decrement` (no effect at 0) | state, actions |
| `set` takes `{ value: integer ≥ 0 }` | input schema, `invalid_input` |
| `load` → `SampleService.list` | effects, `busy`, fixture matching, `delayMs` |
| Missing fixture | `fixture_missing` |
| `openDetail({ id })` → `SampleDetail`, then `goBack` | stack navigator, lent actions |
| `selectTab({ tab })` → `About`, and back to the stack the tab left | tab navigator, `enum` input |
| `openLicense` on `About` → `License` modal, then `dismiss` | modal navigator; a modal hides what the navigators under it lend |
| Nonexistent action | `action_unavailable` and the `available` list |
| `_probeNetwork` (sample only) | `network_blocked` |
| Starting with `route` (`detail/<id>`, `license`) | deep links (R16) |

Acceptance: a freshly created project passes `nativestep lint` cleanly and `nativestep test _sample --target ios,android` is green. This check runs on every PR in the nativestep repo's CI.

## 7. Skills

The agent's method. Each skill is a `skills/<name>/SKILL.md` file, plus `references/` files where needed. The toolkit ships as a Claude Code plugin: `.claude-plugin/plugin.json` at the repo root, which is also its own marketplace (`.claude-plugin/marketplace.json`); the plugin's skills are `skills/`.

Writing rules:

- A skill carries questions and methods, not answers. It contains no package names, architectures or library rules about the source project.
- Everything discovered is written to the project's files (§8), not into the skill.
- Skills point to ARCHITECTURE.md for the output architecture and to PROTOCOL.md for the wire format; they do not copy their content.
- Every step that can be checked is done with a `nativestep` command.

| Skill | Phase | Input | Output | Commands used |
|---|---|---|---|---|
| `step-start` | new app | The engineer's idea, designs, API spec | `nativestep.json`, `docs/features/`, `screens` in `spec/inventory.json`, native skeleton, `docs/design/system.md` in `shared` design | `nativestep init`, `nativestep lint`, `nativestep test`, `nativestep status` |
| `step-adopt` | migration | Flutter repo | `nativestep.json`, `spec/profile.md`, `spec/inventory.json`, native skeleton, `docs/design/system.md` in `shared` design | `nativestep init`, `nativestep scan`, `nativestep lint`, `nativestep test` |
| `step-reference` | migration | `profile.md` | `spec/adapters/flutter/nativestep_binding/`, two changes in the Flutter repo | `nativestep ls`, `nativestep do` (flutter) |
| `step-plan` | always | Reference: Flutter code, or `docs/features/` and `docs/design/` | Features, order and checkpoints in `inventory.json` | `nativestep status` |
| `step-feature` | always | One feature | A commit per checkpoint, and `spec/evidence/` | All; runs the gates |
| `step-fix` | always | Bug description | A red test, then the fix on both platforms | `nativestep test` |
| `step-test` | always | Reference | `spec/tests/`, `spec/fixtures/` | `nativestep test`, `nativestep session` |
| `step-screen` | always | Tests and reference, one platform | ViewModel, node, view | `nativestep test`, `nativestep lint` |
| `step-ui-review` | always | `nativestep shot` screenshots | List of differences: severity, location, `INVALID` when needed | `nativestep shot` |
| `step-arch-review` | always | Changed code | Findings with ARCHITECTURE.md rule numbers | — |

A project starts one of two ways: `step-adopt` then `step-reference` for a Flutter app, or `step-start` for a new app. Neither is used again. The other seven skills are the same in both: once a migration is finished (`nativestep migrate finish`), a migrated project and a new one are developed alike, with `docs/features/` as the reference.

## 8. Project files

Every piece of project-specific knowledge is in these files. The number of documents is kept small on purpose.

| File | What | Written by | Lifetime |
|---|---|---|---|
| `nativestep.json` | Targets, app identity and the design mode | `nativestep init`, engineer | Permanent |
| `CLAUDE.md` | Where an agent starts in this project (§6) | `nativestep init` | Permanent |
| `spec/inventory.json` | Raw scan summary, screens, features, checkpoints and their status | `nativestep scan`, `step-plan`, `step-feature` | Permanent |
| `spec/profile.md` | How the source code works; mappings and decisions specific to this project | `step-adopt`; the engineer approves | Moved to `spec/archive/` by `nativestep migrate finish` |
| `docs/features/<feature>.md` | The reference without a Flutter app: screens and their states, service calls with error codes, numbered acceptance criteria (`skills/step-start/references/feature-doc.md`) | `step-start`, then the engineer or product; the engineer approves (`Status: approved <date>`) | Permanent |
| `docs/design/<feature>/<stem>.png` | Design exports, named after the shot of the test that ends in that state (§1 `shot`) | Designer | Permanent |
| `docs/design/system.md` | In `shared` design, the design system: named tokens and components that both platforms implement (ARCHITECTURE.md §10) | `step-adopt` from the Flutter theme and shared widgets, or `step-start`; the engineer approves | Permanent |
| `spec/memory.md` | Engineer feedback and project decisions | `step-feature`, `step-plan` | Permanent |
| `spec/tests/`, `spec/fixtures/` | The behavior contract | `step-test` | Permanent |
| `spec/evidence/<feature>-<cp>/`, or `spec/evidence/<feature>-<cp>-<cp>…/` without a reference | UI reviews, test results, reviewer verdicts; one `## G<n> · <name>` section per gate with a `Result:` line (§9). During a migration each checkpoint has its own folder; without a reference a feature's close writes one, named after the checkpoints it covers (`catalog-cp1-cp2-cp3`) | `step-feature` | Permanent |
| `kits/` | Kit copies | `nativestep init`, `nativestep kits update` | Permanent |
| `.nativestep/` | Sessions, results, screenshots, scan output | `nativestep` | Outside git |

### `nativestep.json`

```json
{
  "protocol": 1,
  "kits": "0.2.2",
  "design": "shared",
  "app": { "name": "Basket", "iosBundleId": "com.basket.app", "androidPackage": "com.basket.app" },
  "paths": { "tests": "spec/tests", "fixtures": "spec/fixtures" },
  "targets": {
    "flutter": {
      "role": "reference",
      "path": "../basket-flutter",
      "device": {
        "build": "cd ../basket-flutter && flutter build ios --simulator --debug --dart-define=NATIVESTEP=true && xcrun simctl install booted build/ios/iphonesimulator/Runner.app",
        "setup": "xcrun simctl launch --terminate-running-process booted com.basket.flutter",
        "connect": "tcp://127.0.0.1:7357",
        "screenshot": "xcrun simctl io booted screenshot {out} 2>/dev/null || xcrun simctl io booted screenshot --display=primary {out}"
      }
    },
    "ios": {
      "build": "swift build --package-path ios/Core --product nativestep-host",
      "headless": "ios/Core/.build/debug/nativestep-host",
      "device": {
        "build": "cd ios && xcodegen generate --quiet && xcodebuild -project Basket.xcodeproj -scheme Basket -configuration Debug -destination 'generic/platform=iOS Simulator' -derivedDataPath build -quiet build && xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/Basket.app",
        "setup": "xcrun simctl launch --terminate-running-process booted com.basket.app",
        "connect": "tcp://127.0.0.1:7358",
        "screenshot": "xcrun simctl io booted screenshot {out} 2>/dev/null || xcrun simctl io booted screenshot --display=primary {out}"
      }
    },
    "android": {
      "build": "android/gradlew -p android -q :host:installDist",
      "headless": "android/host/build/install/host/bin/host",
      "device": {
        "build": "android/gradlew -p android -q :app:installDebug",
        "setup": "adb forward tcp:7359 tcp:7359 && adb shell am start -S -W -n com.basket.app/.MainActivity",
        "connect": "tcp://127.0.0.1:7359",
        "screenshot": "adb exec-out screencap -p > {out}"
      }
    }
  }
}
```

| Field | Meaning |
|---|---|
| `design` | `shared` or `native`: how the screens are drawn (ARCHITECTURE.md §10). `init` writes `shared` unless it is given `--design native`. A file without the field means `native`, which is how projects were built before the field existed. The skills read it; no command does. |
| `role` | `reference` makes the target the source of behavior (G0). The target is removed when the migration is done. |
| `path` | The reference Flutter project, relative to `nativestep.json`; `nativestep scan` reads it. `init --reference` writes it. |
| `build` | Build command that runs once before the tests |
| `headless` | Command that starts the host speaking the protocol over stdio. It calls the compiled binary so that build tools do not pollute stdout. |
| `device.build` | Builds and installs the debug app; runs once before device tests, in place of `build` |
| `device.setup` | Starts the app (and forwards the port where needed); runs after `device.build` |
| `device.connect` / `screenshot` | Connection address and screenshot command for the device target (`{out}` is the file path) |

Commands run from the directory that contains `nativestep.json`.

### `spec/inventory.json`

```json
{
  "raw": {
    "packages": [{ "name": "dio", "version": "5.7.0", "direct": true }],
    "dartFiles": 212,
    "assets": 38,
    "nativeCode": [{ "path": "ios/Runner/AppDelegate.swift", "channels": ["basket/biometrics"] }]
  },
  "screens": [
    { "name": "Catalog", "feature": "catalog", "reference": "driven",
      "source": ["lib/features/catalog/catalog_screen.dart"],
      "deepLinks": ["basket://category/:id"], "status": "migrated" }
  ],
  "features": [
    { "name": "catalog", "dependsOn": ["foundation"],
      "checkpoints": [{ "id": "cp1", "title": "Product list", "status": "done", "commit": "a1b2c3d" }] }
  ]
}
```

- A screen's `reference` value: `driven` (can be driven over the protocol in Flutter), `read-only` (tests are written by reading the code only) or `none` (from a feature doc: a new app, or a screen added after the migration). A `none` screen has `doc` instead of `source`: the feature doc it is in.
- A screen's `status` value: `pending`, `in_progress`, and `migrated` (a migration) or `done` (a new app).
- A checkpoint's `status` value: `planned`, `in_progress` or `done`.
- A screen's optional `noControl`: the actions of its node that no tagged control sends, such as `["refresh", "search"]`: a gesture, or a control the system draws and the view cannot tag (ARCHITECTURE.md R22). `nativestep shot` does not ask for a control for them.

## 9. Gates

Gates run in order. When a gate fails, the agent fixes the problem and runs the gate again; it cannot skip a failed gate. During a migration every gate runs at every checkpoint. Without a reference the cheap gates run at every checkpoint and the others once per feature (see "When each gate runs" below).

| Gate | What | Pass condition | Without a reference (new app, or after `migrate finish`) |
|---|---|---|---|
| G0 Reference | New tests run on the Flutter target | All pass. For `read-only` screens, the engineer approves the tests as the spec. | Every acceptance criterion of the checkpoint has a test that names it: `nativestep status --features` lists none of them under `no test`. The engineer's approval of the tests against the doc is part of G5 |
| G1 Behavior | `nativestep test --target ios,android` | All pass | Same |
| G2 Lint | `nativestep lint` | 0 violations | Same |
| G3 UI review | `nativestep shot` and `step-ui-review` | `nativestep shot` exits 0: every action has a control and, with `design: shared`, the platforms' layouts agree (§1). No blocking differences. On `INVALID`, the screenshots are taken again. In `shared` design the two native shots must also match each other and `docs/design/system.md`. | Compared with `docs/design/`; without a design, iOS with Android and both with the doc |
| G4 Architecture review | Two isolated `step-arch-review` runs | Both approve. After a fix, G1 runs again, and G3 too if the change is visible. | One run over the feature's diff at its close approves; a checkpoint that adds a real service has two runs, and both approve |
| G5 Engineer | The code and the running app | Approval. Feedback is written to `memory.md`. | The same, once per feature, with the tests against the feature doc; `nativestep report` is the page to review from |

### When each gate runs

| Gate | With a reference (migration) | Without a reference |
|---|---|---|
| G0, G1 headless, G2 | Every checkpoint | Every checkpoint |
| G1 on devices, and the debug and release builds | Every checkpoint | Once, when the feature's last checkpoint is done |
| G3 | Every checkpoint that changes a view | Once per feature, at its close; in `foundation` also at the first checkpoint that shows a screen, since theme and inset problems are app-wide |
| G4 | Every checkpoint, two isolated runs | One run over the feature's whole diff at its close. A checkpoint that adds a real service (network, storage, authentication, a permission) gets its two isolated runs right away |
| G5 | Every checkpoint | Once per feature, at its close |

A migration has a reference that answers G0 and G3 by machine, so every gate is cheap enough to run each time. Without one, G0 and G5 were an approval the engineer owed at every checkpoint, and the reviews, shots and device runs were a fixed cost each small checkpoint paid again. Parity between the platforms does not wait for the close: G1 runs the same tests on both at every checkpoint.

Each gate's result goes into the evidence as a `Result:` line (`pass`, `fail`, `skipped — <why>`, `pending — <why>`); `nativestep status` reads them. During a migration that is the checkpoint's evidence; without a reference it is the evidence a feature's close writes, and its results count for the checkpoints its folder names.

G3 is skipped for checkpoints (or features) that change only logic. In autonomous mode G5 can be skipped; the other gates always run.
