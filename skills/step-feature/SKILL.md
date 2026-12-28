---
name: step-feature
description: Take one nativestep feature through its checkpoints, one at a time, with a commit per checkpoint, and through the six gates (G0–G5). During a migration every gate runs at every checkpoint; without a reference the tests and lint run per checkpoint and the device run, the reviews and the engineer's approval once, when the feature closes. The main loop of a migration and of native development afterwards. Use when the engineer names a feature, or for the next feature in `spec/inventory.json` whose dependencies are done.
---

# step-feature

Input: one feature from `spec/inventory.json`. Output, per checkpoint: tests, native code on iOS and Android, the checkpoint marked `done`, and one commit; and the feature's evidence in `spec/evidence/`.

The gates, their pass conditions and when each runs are in [COMPONENTS.md](../../COMPONENTS.md) §9. This skill runs them; it does not redefine them. A failed gate is fixed and run again. A gate is never skipped, except G3 for logic-only work and G5 in autonomous mode.

The project has one of two lanes:

- **With a reference** (`nativestep.json` has a `flutter` target): every gate at every checkpoint. Run steps 1–7 for each checkpoint.
- **Without a reference** (an app started with step-start, or after `nativestep migrate finish`): run steps 1–3 and 7 for each checkpoint, then close the feature once (§8), which runs steps 4–6 for the whole feature. Ask the engineer nothing between checkpoints.

## 0. Before the first checkpoint

- Read `spec/memory.md`. Every entry is a decision the engineer already made; follow it.
- Check that every feature in `dependsOn` is done (`nativestep status --features`). If one is not, stop and say which. Without a reference, a done feature that `nativestep status` names as `next … close` is closed first (§8).
- `nativestep test --target ios,android` must be green before you start. Red tests from earlier work are fixed first (step-fix), not carried into this feature.

Then, for each checkpoint of the feature in order, set its `status` to `in_progress` in `inventory.json` and run the steps of the project's lane.

## 1. Tests (G0)

Run step-test for the checkpoint. Its tests go to `spec/tests/<feature>/`.

- With a reference, they pass on the reference before any native code is written. A test that cannot pass on the reference is an engineer decision (step-test §4); wait for it.
- Without a reference, every acceptance criterion of the checkpoint has a test whose title starts with its id. Check it by machine:

  ```bash
  nativestep status --features
  ```

  The feature's line must show its criteria count and must not list any of this checkpoint's criteria under `no test`. `criteria 0/0` means the doc's criteria could not be read: rewrite them as `- AC<n>: …` lines first. No approval is asked here; the engineer reads the tests against the doc at the close.

A checkpoint whose behavior is already covered by an earlier checkpoint's tests still gets at least one test of its own: the test that would fail if this checkpoint's code were removed.

## 2. Native code (G1)

Run step-screen once for `ios` and once for `android`, each in its own subagent and both at the same time: the two runs need nothing from each other, and the main context stays free for the gates. Only without subagents run them one after the other. Then the gate runs on both together:

```bash
nativestep test --target ios,android
```

All tests, not only the feature's: a new checkpoint must not break an old one.

With a reference, then run the feature's tests on the devices (`nativestep test <feature>/ --target ios,android --device`): the real views add timing that the headless hosts do not have. Without a reference the device run waits for the close.

## 3. Lint (G2)

```bash
nativestep lint
```

Without a reference, go to step 7 now, with one exception: a checkpoint that adds a real service (network, storage, authentication, a permission) runs step 5 first, with its two isolated runs. Those are the checkpoints where a late finding costs most. Write both verdicts into the checkpoint's commit message: the close copies them from there, not from memory.

## 4. UI review (G3)

Skip this step only when no view changed; write `Result: skipped — logic only` under G3.

Take screenshots of the states the checkpoint adds (without a reference: the states the feature adds), on the reference and on both platforms, with the feature's own tests:

```bash
nativestep shot spec/tests/<feature>/<topic>.test.ts --name "<test>" --target flutter,ios,android --out spec/evidence/<feature>-<cp>/shots
```

Without a reference, drop `flutter` from `--target` and write the shots to the close's evidence folder (step 6); step-ui-review compares them with `docs/design/<feature>/` instead. In `foundation`, also run this step at the first checkpoint that shows a screen, and write its result into that checkpoint's commit message: theme and inset problems are app-wide, and every later screen copies them.

A shot shows the state where the test ends. Pick the tests that end in the states to review; a state that no test ends in needs a test of its own, not a shot taken by hand. For a loading state, write a test that ends while the call is in flight (a fixture with `delayMs`) and shoot it with `--no-wait`.

`nativestep shot` also compares the two native layouts and exits 1 on a finding (COMPONENTS.md §1): an action no control sends (R22), or, in `shared` design, a text, a control or a state that one platform lacks. In `native` design those differences are listed for step-ui-review and do not fail the run. Fix each in the view, or list an action that has no control on purpose in the screen's `noControl`, and take the shots again.

Then run step-ui-review on each set. Blocking differences are fixed in the view (step-screen §5) and the shots are taken again. `INVALID` means the shots do not show the same state; fix the test or the fixture timing and take them again. Do not judge an `INVALID` set.

## 5. Architecture review (G4)

Run step-arch-review in an isolated context (a subagent with only the skill, the diff and ARCHITECTURE.md).

- With a reference, and for a real-service checkpoint without one: two runs, so that the second does not see the first one's verdict. If subagents are not available, run it once and write `Result: pending — second isolated review missing`. Both must approve.
- At a feature's close without a reference: one run over the feature's whole diff, from the commit before its first checkpoint.

After a fix, run G1 again, and G3 too if the fix changed a view; then review again.

## 6. Evidence and engineer (G5)

Write the evidence README: `spec/evidence/<feature>-<cp>/README.md` with a reference; without one, once at the close, in a folder named after the checkpoints the close covers (`spec/evidence/catalog-cp1-cp2-cp3/README.md`). `nativestep status` gives those checkpoints its results and no others: a checkpoint added to the feature later has none until its own close. Each gate has its own section, headed `## G<n> · <name>`, whose first line is its result: `Result: pass`, `Result: fail`, `Result: skipped — <why>` or `Result: pending — <why>` (an approval the engineer still owes, a second review that could not run). `nativestep status` reads these lines; a done checkpoint with a gate that is not `pass` or `skipped` shows under `attention`. The sections hold:

- the checkpoint ids and titles;
- the tests added and the G0 result;
- the G1 and G2 results;
- the G3 shots and differences, or why G3 was skipped;
- the G4 verdicts, including those of real-service checkpoints, copied from their commit messages.

Copy results; do not summarize them into a pass, and do not retell the diff. Then show the engineer the diff, the evidence and how to run the app. Without a reference this is the feature's one approval, and it covers the tests against the feature doc too; give the engineer the page to review from:

```bash
nativestep report
```

Every piece of feedback that is a decision goes into `spec/memory.md`, and the gates it touches run again.

In autonomous mode G5 is skipped. Write `Result: skipped — autonomous` under G5 and go on.

## 7. Close the checkpoint

1. Set the checkpoint's `status` to `done`. With a reference, when the feature's last checkpoint is done, set its screens' `status` to `migrated`.
2. `nativestep status` must show the change.
3. Commit the checkpoint alone: tests, fixtures, native code and `inventory.json`, and with a reference its evidence. The message names the feature and checkpoint, for example `catalog cp1: product list loads and shows names and prices`.

Then start the next checkpoint at step 1.

## 8. Close the feature (without a reference)

When the feature's last checkpoint is done, `nativestep status` names `<feature> close` as `next`, as it does again when checkpoints added later are done. Run, once for the checkpoints that have no evidence yet:

1. The feature's tests on the devices, and the debug and release builds of both apps:

   ```bash
   nativestep test <feature>/ --target ios,android --device
   ```

2. Step 4 (G3) for the states the feature added.
3. Step 5 (G4), one run over the feature's diff.
4. Step 6: the evidence, `nativestep report`, and the engineer's approval.
5. Set the feature's screens' `status` to `done` and commit the close: the evidence, the shots, any fixes and `inventory.json`, with a message such as `catalog: close, devices and reviews pass`.

A fix made here runs G1 and G2 again before the commit.

## 9. Hand over

When the feature is done, report its checkpoints with their commits, the gates that passed or were skipped, the decisions added to `memory.md`, and the next feature whose dependencies are now done.
