# nativestep

**Build native iOS and Android apps with agents: two codebases, one set of behavior tests.**

[Website](https://admcilgin.github.io/nativestep/) · [Guide](GUIDE.md) · [Docs](https://admcilgin.github.io/nativestep/docs.html) · [Releases](https://github.com/admcilgin/nativestep/releases)

nativestep is a CLI, a set of kits and templates, and a Claude Code plugin. Together they let an agent write a SwiftUI app and a Compose app separately, in small checkpoints, while the same tests hold both to the same behavior.

| You have | You get | Start with |
|---|---|---|
| A Flutter app | The same app, native, migrated screen by screen with the Flutter app as the test reference | [Guide §3](GUIDE.md#3-start-migrate-a-flutter-app) |
| An idea | A new native app built from feature docs with numbered acceptance criteria | [Guide §4](GUIDE.md#4-start-a-new-app) |
| A nativestep app | Features, changes and bug fixes, each through the same gates | [Guide §7](GUIDE.md#7-daily-work) |

The approach is adapted from Shopify's [Reflex](https://shopify.engineering/reflex) and [Helix](https://shopify.engineering/helix) posts.

## Quick start

Needs a Mac with Xcode, XcodeGen, Android Studio, Bun 1.4.4 or later and Claude Code ([Guide §1](GUIDE.md#1-the-machine)).

1. Install the CLI and the skills:

   ```bash
   curl -fsSL https://admcilgin.github.io/nativestep/install.sh | bash
   ```

2. Open a new terminal and check the machine. Every line should say `ok`; a `fail` names its fix:

   ```bash
   nativestep doctor
   ```

3. Open a new Claude Code session and ask for one of the two starts:

   ```
   /nativestep:step-start     a new app
   /nativestep:step-adopt     a migration of a Flutter app
   ```

The skills ask for the app's name, bundle id and package, and whether both platforms share one design system (the default) or each keeps its own look ([Guide §8](GUIDE.md#8-design-one-system-or-each-platforms-own)). They create both projects and hand you each decision to approve. The [guide](GUIDE.md) walks through both starts to the first finished checkpoint.

## How the work flows

```
   idea or Flutter app
            │   step-start · step-adopt
            ▼
   feature docs / profile ──► step-plan ──► features → checkpoints   (spec/inventory.json)
                                                │
                    ┌───────────────────────────┘   step-feature, one checkpoint at a time
                    ▼
     tests first ──► iOS and Android in parallel ──► gates G0–G5 ──► commit
     (step-test)      (step-screen × 2)               evidence in spec/evidence/
                                                │
                                                ▼
                       nativestep status · nativestep report   (what is done, what is next)
```

Every checkpoint passes the same gates before it counts as done:

| Gate | Question it answers | Checked by |
|---|---|---|
| G0 Reference | Do the tests describe the right behavior? | The Flutter app, or acceptance criteria that each have a test |
| G1 Behavior | Do iOS and Android behave the same? | `nativestep test`: the same test files on both |
| G2 Lint | Is the architecture kept? | `nativestep lint` |
| G3 UI review | Does it look right, and does every action have a control? | `nativestep shot`: a screenshot review, and the two layouts compared |
| G4 Architecture review | Is the code sound where lint cannot see? | Isolated review agents |
| G5 Engineer | Do you accept it? | You, from `nativestep report` |

When each gate runs, and what passes it, is in [COMPONENTS.md §9](COMPONENTS.md#9-gates).

## Everyday commands

| To | Run |
|---|---|
| See progress, the next checkpoint and gates that need attention | `nativestep status` |
| See each checkpoint's gates and untested acceptance criteria | `nativestep status --features` |
| Get one HTML page of features, gates, screenshots and decisions | `nativestep report` |
| Run the behavior tests on both platforms | `nativestep test --target ios,android` |
| Run them on the simulator and the emulator | `nativestep test --target ios,android --device` |
| Check the architecture rules | `nativestep lint` |
| Drive a running app by hand | `nativestep session start --target ios`, then `nativestep ls` and `nativestep do <action>`; with `--device`, `nativestep layout` lists what the screen draws |
| Check the machine and the project | `nativestep doctor` |

`nativestep` with no arguments lists every command. All of them are described in [COMPONENTS.md §1](COMPONENTS.md#1-nativestep-cli).

## Principles

1. **Unknown input, fixed output.** Every source project has its own architecture, packages and networking. The toolkit assumes nothing about them: it discovers them in each project and writes what it finds into that project's own files. The target native architecture is the same in every project.
2. **Tests once, code twice.** iOS and Android are written separately and share no code. What they share is the behavior contract: the protocol, the tests and the fixtures.
3. **The CLI does the mechanical work; agents do the work that needs judgment.** Rules that can be checked go to the linter. Discovery and writing go to skills.
4. **Few documents, many templates and tests.** Templates that compile and tests that must pass describe the architecture. The documents in this repo are the contract itself; a project gets only its own profile, feature docs and decisions.

## Documents

| Read | When you want to |
|---|---|
| [GUIDE.md](GUIDE.md) | Install, start a migration or a new app, understand the gates, work day to day, fix a failing run. **Start here.** |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Know the target native architecture and its rules R1–R22, which `nativestep lint`, `nativestep shot` and the review agents report against |
| [PROTOCOL.md](PROTOCOL.md) | Know the JSON protocol every target speaks, the fixture format and the error codes |
| [COMPONENTS.md](COMPONENTS.md) | Look up a CLI command, the test SDK, a kit, the templates, a skill, a project file or a gate |
| [AGENTS.md](AGENTS.md) | Change this repository, as an agent or a person |
| [PLAN.md](PLAN.md) | Read the build plan, the decisions and the risks (in Turkish) |

All of them, and the skills, are also on the [website](https://admcilgin.github.io/nativestep/docs.html).

## For agents

- **In an app built with nativestep**, the project's `CLAUDE.md` is the map: run `nativestep status` first, read `spec/memory.md`, then use the skill the request calls for.
- **In this repository**, read [AGENTS.md](AGENTS.md): what to run for each kind of change, and the references that break quietly.
- **From outside**, [llms.txt](llms.txt) indexes every document and skill as plain Markdown.
- Commands that report something take `--json`. Exit codes are `0` success, `1` a test, lint rule or gate failed, `2` usage or configuration error. Output has no colors, spinners or prompts.
- Section numbers (`COMPONENTS.md §1`) and rule numbers (`R1`–`R22`) are stable references; cite them.

## Repository layout

```
nativestep/
├── README.md · GUIDE.md · ARCHITECTURE.md · PROTOCOL.md · COMPONENTS.md · AGENTS.md · PLAN.md
├── cli/            the nativestep command-line tool (TypeScript, Bun)
├── kits/
│   ├── test-sdk/   @nativestep/test: the behavior test SDK
│   ├── ios/        NativeStepKit: nodes, navigators, effects, protocol server, fixtures, network guard
│   ├── android/    nativestep-kit: the Kotlin/JVM counterpart of NativeStepKit
│   └── flutter/    nativestep_adapter: protocol server and fixtures for the Flutter reference app
├── templates/      the project `nativestep init` creates: ios/, android/, spec/, nativestep.json, CLAUDE.md, CI
├── skills/         step-start (new app), step-adopt and step-reference (migration),
│                   step-plan, step-feature, step-fix, step-test, step-screen,
│                   step-ui-review, step-arch-review
├── examples/       sample apps for development and pilots
└── index.html · how.html · deck.html · docs.html · site/ · install.sh · llms.txt
                    the GitHub Pages site, served from main as-is (.nojekyll);
                    docs.html renders the Markdown files above
```

## Status

Version 0.3.0 is [released](https://github.com/admcilgin/nativestep/releases/latest): the CLI for macOS and Linux (arm64, x64), kits 0.3.0, and the skills plugin 0.3.0, under the MIT license. Two apps were migrated autonomously with the skills: Basket (12/12 checkpoints) and a movie tracker (13/13), each passing the same tests on Flutter, iOS and Android. New apps start with `step-start`, with feature docs as the reference; `nativestep migrate finish` turns a finished migration into the same kind of project.

New in 0.3.0:

- **Design mode.** A project draws both platforms with one design system (`design: shared`, the default of `nativestep init`) or each with its own look (`--design native`); ARCHITECTURE.md §10, R21.
- **Layout check.** The debug apps answer a new protocol command, `layout`, with what the screen draws. `nativestep shot` saves it next to each screenshot and fails when an action has no control on the screen (R22) and, in `shared` design, when a text, a control or a state is on one platform only; in `native` design it lists those for the review. `nativestep layout` prints a device session's screen.

In a project made with an earlier release, `nativestep kits update` brings the kits up to 0.3.0. For the layout check on Android, also copy [`NativeStepLayout.kt`](templates/android/app/src/debug/kotlin/__ANDROID_PACKAGE__/NativeStepLayout.kt) into the app's debug source set and pass `layout = { screenLayout(activity) }` to `NativeStepHost`, as the template's `NativeStepLauncher.kt` does; then give each control its action's name as its id. Such a project has no `design` field and counts as `native`.

Still open ([PLAN.md](PLAN.md)): runs with an engineer for the approval gates (G0, G5) and a second independent architecture review (G4), and [GUIDE.md](GUIDE.md) followed end to end on a clean Mac. The install itself is checked: `install.sh` from the live site installs the CLI and the plugin into an empty home directory.

## Develop nativestep itself

[install.sh](install.sh) puts the `nativestep` CLI from the latest [release](https://github.com/admcilgin/nativestep/releases) in `~/.nativestep`, adds it to `PATH`, and installs the skills: the repo is a Claude Code plugin and its own marketplace ([GUIDE.md](GUIDE.md) §2). For the skills alone, in Claude Code 2.1.275 or later: `/plugin install nativestep --marketplace admcilgin/nativestep`.

From a checkout, `bun cli/src/main.ts` is the CLI, and `bun cli/release.ts <target>` builds the release archive. Tests need Bun either way.

```bash
cd cli && bun test
```

A new project from the templates, with its conformance tests on both platforms:

```bash
NS=$PWD
bun cli/src/main.ts init ../demo --app Demo --ios-bundle-id com.demo.app --android-package com.demo.app
cd ../demo && bun "$NS/cli/src/main.ts" test _sample --target ios,android
```

`examples/native-sample` is generated from the templates too; only its Flutter binding (`spec/adapters/`) is written by hand. Edit `templates/`, then regenerate it:

```bash
bun cli/src/main.ts init examples/native-sample --app Sample --ios-bundle-id dev.nativestep.sample --android-package dev.nativestep.sample --reference examples/flutter-sample --force
```

In the examples `kits/` is a symlink to this repo's `kits/`, so a change to a kit is tested at once. To copy an example out of the repo, follow the link (`cp -RL`, `rsync -L`). Otherwise the copy's `kits/` points nowhere and `nativestep test` stops at `missing …/kits/test-sdk`.

Device runs (`--device`, and always for the Flutter reference) need a booted iOS simulator, a running Android emulator and XcodeGen; each target's `device.build` builds and installs the debug app.

```bash
cd examples/native-sample
bun ../../cli/src/main.ts test _sample --target flutter,ios,android --device
bun ../../cli/src/main.ts session start --target ios --device
bun ../../cli/src/main.ts do load
```

## License

[MIT](LICENSE)
