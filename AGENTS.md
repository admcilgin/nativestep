# Working on nativestep (for agents)

This file is for an agent changing **this repository**. To use nativestep on an app, read [GUIDE.md](GUIDE.md); a generated project has its own `CLAUDE.md`.

## What this repo is

A toolkit for building native iOS (SwiftUI) and Android (Compose) apps with agents: two codebases, one set of behavior tests. It ships three things from one repo:

| Ships as | From | Contract |
|---|---|---|
| The `nativestep` CLI (one binary per platform) | `cli/` | [COMPONENTS.md](COMPONENTS.md) §1 |
| The kits and templates the CLI copies into a project | `kits/`, `templates/` | [ARCHITECTURE.md](ARCHITECTURE.md), [PROTOCOL.md](PROTOCOL.md) |
| The skills, as a Claude Code plugin | `skills/`, `.claude-plugin/` | [COMPONENTS.md](COMPONENTS.md) §7, §9 |

## Check your change

Run the narrowest one that covers what you touched, then the last one before you hand over.

| You changed | Run |
|---|---|
| `cli/` | `cd cli && bun test` |
| `kits/test-sdk/` | `cd kits/test-sdk && bun test` |
| `templates/`, `kits/ios`, `kits/android` | the end-to-end check below |
| A document or a skill | nothing runs; check the references named under "Things that break quietly" |

End to end, as CI does (`.github/workflows/ci.yml`); needs Xcode, XcodeGen and a JDK:

```bash
bun cli/src/main.ts init /tmp/demo --app Demo --ios-bundle-id com.demo.app --android-package com.demo.app
cd /tmp/demo && bun <repo>/cli/src/main.ts lint && bun <repo>/cli/src/main.ts test _sample --target ios,android
```

Device runs (`--device`, `nativestep shot`) need a booted simulator and a running emulator; nothing in `bun test` does.

## Where to change what

| To change | Edit | Then |
|---|---|---|
| A CLI command | `cli/src/<command>.ts`, its row in COMPONENTS.md §1, the usage text in `cli/src/main.ts` | add or update `cli/test/<command>.test.ts` |
| What a new project looks like | `templates/` (the only source) | regenerate `examples/native-sample` (README, "Develop nativestep itself") |
| A kit | `kits/<platform>/` | the conformance tests: `nativestep test _sample` in a fresh project |
| A lint rule | `cli/src/lint.ts` and the rule's *lint* tag in ARCHITECTURE.md | `cli/test/lint.test.ts` |
| The wire format | PROTOCOL.md first, then all three kits and `kits/test-sdk` together | `templates/spec/tests/_sample/` |
| How agents work | `skills/<name>/SKILL.md` | the skills table in COMPONENTS.md §7 |
| Tool versions of new projects | `templates/android/gradle/libs.versions.toml`, the Gradle wrapper, `kits/android/build.gradle.kts`, `templates/ios/project.yml` | the end-to-end check, plus both app builds |

## Things that break quietly

- **Section numbers are references.** Code comments, skills and the website link to `COMPONENTS.md §1`, `PROTOCOL.md §7`, `step-feature §8`, and to GUIDE.md headings by anchor (`how.html`). Add sections at the end; do not renumber or rename.
- **Rule numbers are an API.** `nativestep lint`, `nativestep shot` and the review skill report `R1`–`R22`. Never reuse or renumber one.
- **Four version fields move together** at a release: `cli/package.json`, `kits/VERSION`, `.claude-plugin/plugin.json`, and the `kits` field of `templates/nativestep.json`. The release tag must equal `v<cli version>` (`.github/workflows/release.yml`).
- **A release holds committed files only** (`cli/release.ts` archives `HEAD`). Uncommitted template or kit edits are not in the binary you just built.
- **In `examples/`, `kits/` is a symlink** to this repo's kits. `nativestep kits update` refuses it on purpose.

## Conventions

- Everything shipped is in English: documents, skills, CLI output, code and comments. PLAN.md and the maintainer's conversations are in Turkish.
- CLI output is plain text; `--json` is for machines. No colors, spinners or prompts. Exit codes: `0` success, `1` a test, lint rule or gate failed, `2` usage or configuration error.
- The CLI holds no target-specific code: how to build, launch and reach a target is in the project's `nativestep.json`.
- A skill carries questions and methods, not answers about one source project; what it discovers goes into the project's files (COMPONENTS.md §7).
- Lint is text patterns over comment-free source, not a parser. A known limit is marked in code as `// shortcut: <limit>, <when to upgrade>`.
- No runtime dependencies in `cli/` or `kits/test-sdk/`: Bun's standard library only.
- Work on a branch, one commit per coherent change. Do not push, tag or release unless asked.
