# nativestep guide

From a clean Mac to the first checkpoint of a native iOS and Android app, either migrated from Flutter (§3) or new (§4), and the daily loop after that (§5–§7). Claude Code does the work with the nativestep skills; you make the decisions they hand you.

**The short version**

| # | Do | Where | Section |
|---|---|---|---|
| 1 | Install Xcode, XcodeGen, Android Studio, Bun and Claude Code; boot a simulator and an emulator | your Mac | §1 |
| 2 | `curl -fsSL https://admcilgin.github.io/nativestep/install.sh \| bash`, then `nativestep doctor` | a terminal | §2 |
| 3 | `/nativestep:step-adopt` for a Flutter app, or `/nativestep:step-start` for a new one | a new Claude Code session | §3, §4 |
| 4 | `/nativestep:step-plan`, then `/nativestep:step-feature`; approve what they hand you | the same session | §3–§5 |
| 5 | `nativestep status` to see what is done and what is next, `nativestep report` to review it | the project | §5, §7 |

Something failed? The fixes are at the end of §7.

## 1. The machine

A Mac: Xcode builds the iOS app, and a Flutter app being migrated runs on the iOS simulator.

| Tool | Why | Check |
|---|---|---|
| Xcode, with an iOS simulator runtime | the native iOS app and the reference app | `xcrun simctl list runtimes` |
| XcodeGen | the iOS project is generated from `project.yml` | `brew install xcodegen` |
| Android Studio, with an emulator image | the native Android app; its JDK builds Gradle | `emulator -list-avds` |
| Flutter (migration only) | the source app, built as the reference | `flutter doctor` |
| Bun 1.4.4 or later | `nativestep test` runs the tests with `bun test` | `bun --version` |
| Claude Code | runs the skills | `claude --version` |

Gradle needs a JDK. `nativestep` uses Android Studio's bundled one when `JAVA_HOME` is not set, so its own commands need nothing more. Set `JAVA_HOME` to use another JDK (17 or later), or to run `android/gradlew` yourself:

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
```

Device runs need a booted simulator and a running emulator. Keep both open while you migrate. Use a phone-sized iPhone simulator, not an iPad or the iPhone Duo: on a wide screen SwiftUI's `TabView` becomes an icon-only rail, so the shots G3 compares stop matching a phone layout.

```bash
xcrun simctl boot "<device name from xcrun simctl list devices available>"
```

```bash
emulator -avd <avd-name> &
```

A phone plugged in over adb is not an emulator, and with two devices adb refuses to choose. `nativestep doctor` warns about both; pick the emulator for the shell you work in:

```bash
export ANDROID_SERIAL=emulator-5554
```

## 2. Install

```bash
curl -fsSL https://admcilgin.github.io/nativestep/install.sh | bash
```

This puts the latest release's CLI in `~/.nativestep` (macOS or Linux, arm64 or x64), adds `~/.nativestep/bin` to `PATH` in `~/.zshrc` or `~/.bashrc`, and installs the skills plugin into Claude Code. Open a new terminal afterwards. Run it again to update; it replaces `~/.nativestep` as a whole. `curl` also keeps macOS from quarantining the binary, which a browser download does.

`kits/` and `templates/` must stay beside `bin/`: `init` and `kits update` copy them.

Without the `claude` command on `PATH`, the script prints the two commands to run in Claude Code instead:

```
/plugin marketplace add admcilgin/nativestep
/plugin install nativestep@nativestep
```

To check that the skills are installed:

```bash
claude plugin list
```

`nativestep@nativestep` should be listed as enabled. Open a new Claude Code session after installing: a session that was already open does not have the skills. In the new one, typing `/nativestep` lists them (`/nativestep:step-start` and the rest).

Then check the machine:

```bash
nativestep doctor
```

Every line should say `ok`; a `fail` names the fix. `warn` lines (no booted simulator, no running emulator, a phone instead of an emulator) matter only for device runs. `nativestep --version` names the installed release, and `nativestep` with no arguments prints every command.

## 3. Start: migrate a Flutter app

Open Claude Code in the Flutter project's parent directory and call the skills in this order. You can name them (`/nativestep:step-adopt`) or ask in words ("start a nativestep migration of `./my_app`").

| Step | Skill | What you get | What you decide |
|---|---|---|---|
| 1 | `step-adopt` | The native project next to the Flutter one (`nativestep init`), the scan, `spec/profile.md`, and the screen list in `spec/inventory.json` | The app name, bundle id, package, location and the design mode (§8), asked up front; then approve the profile, the `Decision:` lines first |
| 2 | `step-reference` | The Flutter app as a test target: a binding under `spec/adapters/flutter/` and two marked lines in the Flutter repo | Nothing, unless the binding needs more than those two lines |
| 3 | `step-plan` | Features, their order and their checkpoints in `spec/inventory.json` | Approve the plan |
| 4 | `step-feature` | One feature, checkpoint by checkpoint, each through the gates below, with a commit and `spec/evidence/<feature>-<cp>/` | Approve each checkpoint (G5) |

`step-feature` calls the other skills itself: `step-test` writes the tests, `step-screen` builds each platform, `step-ui-review` compares screenshots, `step-arch-review` reviews the code. `step-fix` is for bugs: it captures one as a failing test first.

Then follow §5 for the gates, and §6 when every checkpoint is done.

## 4. Start: a new app

Open Claude Code where the app should live and call the skills in this order (`/nativestep:step-start`, or "start a new nativestep app for …").

| Step | Skill | What you get | What you decide |
|---|---|---|---|
| 1 | `step-start` | Both native projects (`nativestep init`), a feature doc in `docs/features/` for `foundation` and for the first feature, with screens, service calls and numbered acceptance criteria, the other features as a list in build order, and the screen list in `spec/inventory.json` | The app name, bundle id, package, location and the design mode (§8); what the app is for and what ships first; then approve the two docs, the `Decision:` lines first |
| 2 | `step-plan` | Features, their order and their checkpoints in `spec/inventory.json`, `foundation` first | Approve the plan |
| 3 | `step-feature` | One feature, checkpoint by checkpoint: tests and lint at each one, the device run and the reviews once at the feature's close (§5) | Approve each feature once, at its close (G5): the running app, and the tests against the doc. `nativestep report` is the page to review from |

The feature docs are the reference. Tests are written from their acceptance criteria, and each test's title starts with the criterion's id (`AC3: …`); `nativestep status` counts the criteria that have one. The next feature's doc is written when its turn comes, not up front. Put design exports in `docs/design/<feature>/`, named after the state they show (`step-start` §4); G3 compares the screenshots with them, or the two platforms with each other when there is no design.

## 5. The gates

During a migration every checkpoint passes six gates before it is committed. In a new app, and after a migration is finished, G0 to G2 run at every checkpoint and the device run, G3, G4 and G5 once per feature, when it closes; a checkpoint that adds a real service gets its G4 right away. The pass conditions and the timing are in [COMPONENTS.md](COMPONENTS.md) §9.

| Gate | Checks |
|---|---|
| G0 | The new behavior tests pass on the Flutter reference; without one, every acceptance criterion has a test (`nativestep status --features`) |
| G1 | The same tests pass on iOS and Android |
| G2 | `nativestep lint` is clean |
| G3 | Screenshots of the same state show no blocking difference from the reference: the Flutter app, or the design in `docs/design/`. `nativestep shot` also reads each platform's layout: every action has a control, and with `design: shared` both platforms show the same texts, controls and states |
| G4 | Two independent architecture reviews approve; in a new app one review per feature, and two for a checkpoint that adds a real service |
| G5 | You review the code and the running app and approve, per checkpoint in a migration and per feature otherwise; your feedback goes to `spec/memory.md` |

Each gate's result is a `Result:` line in `spec/evidence/<feature>-<cp>/README.md` (in a new app, one folder per close, named after the checkpoints it covers, such as `spec/evidence/catalog-cp1-cp2/`). The first checkpoint is reached when `nativestep status` shows it `done`, and `nativestep status --features` shows its gates:

```
auth  1/2 checkpoints
  cp1    done         0✓ 1✓ 2✓ 3✓ 4✓ 5✓    Sign in with email and password
  cp2    in_progress                       Sign-in errors
```

`✓` pass, `-` skipped, `…` pending (an approval you owe, a review that could not run), `✗` fail. `nativestep status` lists done checkpoints with a pending or failed gate under `attention`, and names the next checkpoint to work on.

To review a feature, open the page `nativestep report` writes: every step with its gates, a link to its evidence, the screenshots G3 compared (one state per row, the targets side by side), and the decisions so far.

## 6. Finish a migration

When every checkpoint is done, retire the Flutter reference:

```bash
nativestep migrate finish --dry-run
```

It lists what it will change: the two marked lines leave the Flutter repo, the `flutter` target and `spec/adapters/flutter/` leave the native project, and `spec/profile.md` moves to `spec/archive/`. Run it without `--dry-run`, then commit both repos. From then on the project works like a new app (§4): new behavior is written into `docs/features/` first, and §7 is the daily loop. Keep the Flutter app around while you still compare older screens with it; the command refuses while a checkpoint is open unless you pass `--force`.

## 7. Daily work

| You want to | Ask Claude Code for | It runs |
|---|---|---|
| Add a feature | the feature, with its doc in `docs/features/` (or "write the doc for …" first) | `step-plan` for its checkpoints, then `step-feature` |
| Change a feature | the new behavior, added to its doc as new acceptance criteria | `step-plan` adds checkpoints; `done` ones are never edited |
| Fix a bug | the bug, with the steps to reproduce it | `step-fix`: a red test first, then the fix on both platforms |
| See where things stand | — | `nativestep status`, `nativestep status --features` |
| See what was done | — | `nativestep report`: one HTML page with the features, their steps and gates, the screenshots and the decisions |

A new Claude Code session finds its way from the project's `CLAUDE.md`: it says to run `nativestep status` first, which skill fits which request, and where each file lives.

```bash
nativestep status
```

```bash
nativestep test --target ios,android --device
```

```bash
nativestep session start --target ios --device
```

`nativestep test` builds its targets at the same time and then runs them one after the other; the last lines give each target's result with its build and test time. `nativestep ls` then shows the focused screen's state and actions, and `nativestep do <action>` runs one: the same view the tests have. `nativestep shot <test-file> --target ios,android` (with `flutter` during a migration) takes the screenshots G3 compares.

### One app per port

Every nativestep app uses the same port: 7357 for the Flutter reference, 7358 on iOS, 7359 on Android. Only the app in front listens, so you can switch between projects on one simulator and emulator. An app built with kits older than 0.2.2 keeps the port in the background, and the tests stop with "another nativestep app … holds" or "nothing answers hello". Quit it and run again, or rebuild it after `nativestep kits update`:

```bash
xcrun simctl terminate booted <its bundle id>
```

```bash
adb shell am force-stop <its package>
```

### Keeping the kits current

The project holds a copy of the kits; `nativestep.json` records its version. After installing a newer `nativestep`:

```bash
nativestep kits update --dry-run
```

It lists the files it would add, update or remove. Run it without `--dry-run` to apply, then `nativestep test --target ios,android`. Local edits under `kits/` are overwritten: a kit fix belongs in the nativestep repo.

### When a run fails

| You see | Cause | Fix |
|---|---|---|
| `nativestep doctor` prints a `fail` | A tool is missing or too old | The line names the fix; run `doctor` again afterwards |
| `<target>: FAIL (not started: build failed)` | The target's `build` or `device.build` command in `nativestep.json` failed; its output is printed above | Fix the compile error, or run the printed command yourself to see it alone |
| `another nativestep app … holds`, or `nothing answers hello` | Another project's debug app still has the port | Quit it ("One app per port" above) |
| `fixture_missing`, with a service, method and arguments | A service was called and no fixture entry matches | Add the entry to a fixture file of the test (PROTOCOL.md §7) |
| `network_blocked`, with a URL | Core reached the network in a session; a real service was built where a fixture one belongs | Pass the fixture service in the host (ARCHITECTURE.md R4, R19) |
| A test times out and prints the last node and path | The screen never reached the expected state | `nativestep session start --target <t>`, then `nativestep ls` and `nativestep do` to walk the same steps |
| `missing …/kits/test-sdk` | The project's `kits/` is gone, or a copied example's link points nowhere | `nativestep kits update`, or copy with `cp -RL` |
| adb: `more than one device/emulator` | A phone and an emulator are both connected | `export ANDROID_SERIAL=emulator-5554` |
| Shots of an iPad-like layout on iOS | A wide simulator is booted | Boot a phone-sized iPhone simulator (§1) |

## 8. Design: one system or each platform's own

`step-adopt` and `step-start` ask how the screens should be drawn and pass the answer to `nativestep init --design`. It is written to `nativestep.json` as `design`.

| `--design` | You get | Choose it when |
|---|---|---|
| `shared` (default) | One design system on both platforms. In a migration, the Flutter app's theme and shared widgets are carried over as named tokens and components; in a new app, they come from your designs. The same screen looks the same on iOS and Android | The app has a look of its own: a brand, a designer, an existing Flutter design system |
| `native` | Each platform's own bars, controls, fonts and spacing. Texts, formatting, states and the brand and error colors still match | The app should feel like a system app on each platform |

In `shared`, the design system is one document, `docs/design/system.md`, that you approve. `foundation` builds it on both platforms before the first screen, every view draws only with it, and G3 fails a screen whose color, type, spacing or component differs from it or from the other platform. The comparison is a review of screenshots, not a pixel diff: text rendering and screen sizes differ between the platforms. The rules are in [ARCHITECTURE.md](ARCHITECTURE.md) §10.

A project created before this choice existed has no `design` and is `native`.
