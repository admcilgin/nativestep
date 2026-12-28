# __APP_NAME__ · a nativestep project

Two native apps, iOS (SwiftUI) in `ios/` and Android (Compose) in `android/`, written separately and held to the same behavior tests in `spec/`. Work goes through the nativestep skills and the `nativestep` CLI. This file is the map; the rules are in the [nativestep docs](https://admcilgin.github.io/nativestep/docs.html).

## Start every session here

```bash
nativestep status
```

It names the next checkpoint and the gates that need attention. `nativestep status --features` shows each checkpoint's gates and the acceptance criteria without a test. Then read `spec/memory.md`: every entry is a decision the engineer already made.

## Which skill for which request

| The engineer wants | Use |
|---|---|
| A new feature, or a change to one | its doc in `docs/features/` first, then `step-plan`, then `step-feature`. During a migration (`nativestep.json` has a `flutter` target) the Flutter app is the reference instead of a doc |
| The next piece of planned work | `step-feature` on the checkpoint `nativestep status` names |
| A bug fixed | `step-fix`: a red test first, then the fix on both platforms |
| To see where things stand | `nativestep status`; `nativestep report` for one HTML page with gates, shots and decisions |

`step-feature` calls `step-test`, `step-screen`, `step-ui-review` and `step-arch-review` itself.

## Where things are

| Path | What | Who writes it |
|---|---|---|
| `nativestep.json` | Targets: how each one is built, launched and reached; `design`: one design system for both platforms (`shared`) or each platform's own look (`native`) | `nativestep init`, the engineer |
| `docs/features/<feature>.md` | The reference: screens, service calls, acceptance criteria (`- AC<n>: …`) | the engineer approves |
| `docs/design/system.md` | With `design: shared`, the design system: named tokens and components | the engineer approves |
| `spec/inventory.json` | Screens, features, checkpoints and their status | `step-plan`, `step-feature` |
| `spec/tests/`, `spec/fixtures/` | The behavior contract, one file for both platforms | `step-test` |
| `spec/evidence/` | Each gate's `Result:` line, shots and review verdicts | `step-feature` |
| `spec/memory.md` | Engineer feedback and project decisions | `step-feature`, `step-plan` |
| `ios/Core`, `android/core` | ViewModels, navigation, service protocols; no UI framework | `step-screen` |
| `ios/App`, `android/app` | Views and real services | `step-screen` |
| `kits/` | Copies of the nativestep kits; `nativestep kits update` overwrites them | never by hand |

## Before you call work done

```bash
nativestep test --target ios,android
```

```bash
nativestep lint
```

Both must pass, on all tests and not only the feature's. A gate you could not run is written as `Result: pending — <why>`, never as a pass.

## Rules that are easy to break

- **Tests come first.** A checkpoint's tests exist, and name its acceptance criteria (`AC3: …`), before its native code.
- **Both platforms, same names.** Node, action, service, method and parameter names are identical on iOS and Android (R5, R12). A change on one side is half a change.
- **Core knows no platform.** No UIKit, SwiftUI, `android.*` or `androidx.*` in Core (R1); time, randomness and ids come from the `Clock` and `IdGenerator` services (R6).
- **With `design: shared`, a view draws only with `Shared/Design`** (R21). A color, size or component the system lacks goes into `docs/design/system.md` and both platforms first.
- **A control carries the name of the action it sends** as its id, the same on both platforms: `.accessibilityIdentifier("signOut")`, `Modifier.testTag("signOut")` (R22). `nativestep shot` fails on an action without a control and, with `design: shared`, on a text or control only one platform shows.
- **A `done` checkpoint is never edited.** New behavior is a new acceptance criterion and a new checkpoint.
- **One commit per checkpoint**, named `<feature> <cp>: <what the user can do>`.
- **Drive the app over the protocol**, not by tapping: `nativestep session start --target ios`, then `nativestep ls` and `nativestep do <action>`.
