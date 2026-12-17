---
tags: [study, codemyrules, tests]
---
# Test-selection safety of the codemyrules test loop

## Question

The codemyrules test loop runs, at the end of a turn, `vitest related <files> --run` per tests entry over the changed files.
When a change to a source file breaks some test anywhere in the repo, how often does the related run over that file catch at least one of the broken tests?
The target is a safety of at least 0.98.

## Pilot decision rule (written before the pilot)

Safety is caught / breaks, with a 95% Wilson interval.
The primary number is the related run of the entry that contains the file (the entry a person would name).
A second number counts a catch by any entry's related run, since the loop sends every changed file to every entry.
- Pass: point safety is at least 0.98 and no miss is caused by a gap in the related mode itself.
- Fail: point safety is below 0.98, or a miss reason applies to a whole class of files (for example every file behind a path alias).
- With about 30 mutants and some 20 breaks, the lower Wilson bound cannot reach 0.98 even with zero misses (20 of 20 gives a lower bound near 0.84).
  So this pilot can only reject the target or say it is not rejected; a confirming study needs several hundred breaks.
- A miss counts only when a re-run confirms it: the missed test file fails with the mutant and passes without it.
  An unconfirmed new failure is flaky and is not a break.


## Full run: decision rule (written 2026-12-16, before the first mutant of the full run)

The pilot could only fail to reject the 0.98 target.
The full run is sized to test it: at least 300 confirmed breaks in total (the pilot's 21 included), in five repos, with at least one jest repo.

- Caught: the loop's end-of-turn selection, the related run of every tests entry over the mutated file, has a new failure that the full suite also has.
  Each entry's related run has its own 160 s budget; a catch within one shared 160 s budget, in entry order as the loop runs them, is reported next to it.
- Break: the full suite of every entry has a new failure, that is a failure in neither of the two baseline runs.
  A test that failed in only one of the two baselines is flaky and never counts.
  A break that the related runs did not catch is confirmed by running each failing test file alone with and without the mutant; it is a break only when a test fails with the mutant and passes without it.
- Safety is caught / breaks, with a 95% Wilson interval, pooled over all breaks of all repos and the pilot.
- Pass: the Wilson 95% lower bound of pooled safety is at least 0.98, and no repo has a point safety below 0.95, and no miss comes from a gap that covers a whole class of files (for example every file behind a path alias or a barrel).
  At 300 breaks this allows one miss (300 of 300 gives a lower bound of 0.987, 299 of 300 gives 0.981, 298 of 300 gives 0.976).
- Fail: pooled point safety below 0.98, or a repo below 0.95, or a class-wide miss.
- Otherwise (point safety at or above 0.98 but the lower bound below 0.98) the target is not rejected and not confirmed.
- Reported separately, not part of the rule: the caller-break subset (a confirmed new failure in a test that is not the test named for the file), whether a caller test itself was caught, the barrel subset, the shared-budget catch, and the related run time against the full suite.

### Method of the full run

- Script: [`bench/selection-safety-full.mjs`](../../bench/selection-safety-full.mjs), results in `<repo>/results.json` and `<repo>/run.log` next to this file, resumable after a crash.
  It imports `runEntry`, `parseReport` and `detect` from codemyrules `local/test-loop` at `deac5ac`, so the related and full commands are the loop's own.
- Entries are what `codemyrules tests detect` finds; react-hook-form needs `--config ./scripts/jest/jest.config.js` (its `test` script), which the loop keeps as hand-set entry args.
- Population: exported functions in source files (not tests, test helpers, stories, configs, generated code or `dist`) that the tests reach through the static import graph.
  Imports are resolved through relative paths, the nearest tsconfig `paths` (with `extends`), workspace package `exports` that point to source, and per-repo aliases (the jest `moduleNameMapper` or the pilot's Formbricks prefixes).
  The pilot only took functions that a test other than the named test imports by name; the other repos have too few of those, so the full run takes three kinds:
  barrel (a test reaches the function through `export * from`, `export { x } from` or `import * as`, or a module the tests reach re-exports it), direct (a test imports it by name from its file), and transitive (no test names it; other modules reach it).
- Sampling, seed 20261216: two pools, barrel and the rest, each a round-robin over the repo's packages in seeded order; every third mutant comes from the barrel pool, so about a third are barrel mutants where the repo has enough.
  One mutant per file first; a second and a third pass over files with more functions only when the first is used up.
  The ranking is prefix-stable: a larger N appends mutants and leaves the earlier ones unchanged.
- Mutation operators are the pilot's: `===`/`!==`, `>`/`<=`, `&&`/`||`, `+`/`-`, `true`/`false`, or a returned string literal, one per mutant; esbuild must parse the result.
- Formbricks leaves out the 30 files the pilot mutated.
- Planned mutants: Formbricks 110, excalidraw 220, hatchet SDK 60, react-hook-form 33 and bulletproof-react 31 (the last two are all their selectable mutants).
  If the pool then has fewer than 300 breaks, excalidraw and then Formbricks are extended in steps of 40 mutants with the same seed until it has 300.
  The stop depends only on the break count, never on catches.

### Repos of the full run

| repo | runner | commit | path |
|---|---|---|---|
| Formbricks | vitest, 20 entries | `48d49406f4` | bench workdir `codemyrules-tests-formbricks/main` |
| bulletproof-react | vitest, 3 entries (`apps/*`) | `9506629ed0` | `~/.cache/agent-rules-bench/safety/bulletproof-react` |
| hatchet TypeScript SDK | jest (ts-jest), 1 entry | `3ac00193af` | `~/.cache/agent-rules-bench/safety/hatchet/sdks/typescript` |
| react-hook-form | jest (@swc/jest), 1 entry | `d27da76201` | `~/.cache/agent-rules-bench/safety/react-hook-form` |
| excalidraw | vitest, 1 entry | `0d01218078` | `~/.cache/agent-rules-bench/safety/excalidraw` |

- The hatchet frontend (`frontend/app`) was the planned hatchet repo, but the loop cannot measure it: its unit tests run with `node --test`, which the loop does not run, and its only vitest config runs Storybook stories in a headless Chromium.
  Its TypeScript SDK in the same repo and commit is measured instead.
- Installs used each repo's lockfile and package manager with `--ignore-scripts` (pnpm through corepack: react-hook-form with pnpm 10, excalidraw and the hatchet SDK with their `packageManager` pnpm; bulletproof-react with yarn 1.22 per app); every suite ran without install scripts.
- bulletproof-react needs `cp .env.example .env` per app, as its READMEs say; the `.env` files are ignored by git.
- No suite needs a network, Docker or a database (all were run once before the decision rule was written, to check this).

## Full run results (2026-12-17)

### Decision

By the rule as written: **not rejected, not confirmed.**
The pool has 309 confirmed breaks and the related runs caught 307 of them.
Point safety is 0.994 (at or above 0.98), but the Wilson 95% lower bound is 0.977, just below 0.98.
No repo is below 0.95 (Formbricks, pilot and full run together, is 105 of 107, 0.981).

Both misses are one known flaky test, not a selection gap (sensitivity check, made after the run and not part of the rule):

- The two missed mutants, m009 (`packages/surveys/src/lib/utils.ts#isFulfilled`) and m097 (`packages/api-v3-schemas/scripts/build.ts#REPO_ROOT`), each had one new failure, the same test: `docker/__tests__/formbricks-script.test.ts` "rejects a missing PostgreSQL password".
- That test imports nothing from the repo. It runs `docker/formbricks.sh` and `docker compose` with 20 s timeouts, so neither mutated file can change its result, and no import-based selection can reach it.
- The pilot already listed it as flaky (see Pilot results).
- Run alone 10 times on the clean workdir, without any mutant, it failed 2 times.
- The confirm step ran it once with and once without the mutant, and both times it failed and passed the "right" way by chance.
- With this test counted as flaky, the pool is 307 of 307, Wilson 95% interval 0.988 to 1.00, which would pass.

The confirm step of the rule is too weak for a test that fails about 1 run in 5: one run with and one without the mutant labels it a break about 16% of the time.
A next study should confirm a miss with several runs each way (for example 5 and 5) and write that into its rule before the first mutant.

### Per repo

| repo | runner | mutants | breaks | caught | Wilson 95% low | barrel caught | caller caught | related median / p90 | full suite median |
|---|---|---|---|---|---|---|---|---|---|
| Formbricks (pilot) | vitest | 30 | 21 | 21 | 0.845 | - | 10 / 10 | 19.4 s / 55.7 s | 138.9 s |
| Formbricks | vitest | 110 | 86 | 84 | 0.919 | 18 / 18 | 50 / 52 | 16.0 s / 36.4 s | 130.8 s |
| bulletproof-react | vitest | 31 | 13 | 13 | 0.772 | - | 13 / 13 | 5.1 s / 6.0 s | 13.5 s |
| react-hook-form | jest | 33 | 29 | 29 | 0.883 | 5 / 5 | 25 / 25 | 4.0 s / 14.6 s | 4.1 s |
| hatchet TypeScript SDK | jest | 60 | 38 | 38 | 0.908 | 14 / 14 | 34 / 34 | 12.7 s / 14.1 s | 10.0 s |
| excalidraw | vitest | 220 | 122 | 122 | 0.969 | 71 / 71 | 104 / 104 | 40.2 s / 45.7 s | 43.0 s |
| **pooled** | | **484** | **309** | **307** | **0.977** | **108 / 108** | **236 / 238** | | |

- Every catch also landed inside one shared 160 s budget (307 of 307).
- Barrel and `import *` paths: 108 of 108 caught; the gap the pilot could not sample does not show here.
- Caller breaks (a failing test that is not the test named for the file): 236 of 238 caught; the 2 misses are the flaky test above.
  In 229 of the 236 the caller test itself was among the caught failures.
- Time: the related run is much faster than the full suite only in multi-entry repos (Formbricks about 8 times, bulletproof-react about 2.6 times).
  In the three single-entry repos it takes about as long as the full suite, because the edited file reaches most test files through the import graph or the runner start-up dominates.

### Hangs

Three mutants made the code loop forever: react-hook-form m010 (`src/useForm.ts#useForm`), excalidraw m004 (`packages/sloppy/src/pathData/parser.ts#parsePath`) and m152.
The full suite ran out of time, so there is no report and, by the rule, no break; they are listed apart.
The related run also ran out of time on all three, so the loop would only have said "run the tests yourself".

### Related-only failures

Some related runs had a failure that the full suite did not have; this never changes a catch, but the agent would see a false failure.
Re-run alone 10 times each on the clean workdir, without a mutant:

- excalidraw m044: `excalidraw-app/tests/collabMessageFormat.test.tsx` ("sends a pointer and the change it made as one message") failed 7 of 10, flaky; `excalidraw-app/tests/collabJoin.test.tsx` passed 10 of 10.
- excalidraw m047: `packages/excalidraw/tests/element/cropElement.test.tsx` ("Preserve aspect ratio") passed 10 of 10.

The two that pass alone are probably timing tests that fail under the load of a related run of 100 or more files; this is not confirmed.

### Limits of the full run

- The confirm step is weak against flaky tests (see Decision); the sensitivity check was made after the run.
- The planned hatchet frontend was replaced by the hatchet TypeScript SDK, because the loop does not run `node --test`.
- Tests that run shell scripts or Docker (like `formbricks-script.test.ts`) import no source file, so no import-based selection can ever pick them for a code change.
- The loop's flaky re-run is not simulated: a related run counts as caught on its first new failure.
- Simple operator mutants, one function each; the full suite is the ground truth, so a break that no test detects is invisible to this study by design.

## Pilot setup

- Script: [`bench/selection-safety.mjs`](../../bench/selection-safety.mjs), Node 22 ESM, no dependencies.
  It imports `runEntry`, `parseReport` and `detect` from the codemyrules checkout, so the related and full commands are the loop's own.
- Repo: the Formbricks bench workdir `codemyrules-tests-formbricks/main` (vitest monorepo, 20 tests entries found by `codemyrules tests detect`).
- Mutants: exported functions in `.ts`/`.tsx` sources under `apps/web` and `packages` that a test other than the function's sibling test imports by name.
  Imports are resolved through relative paths, the `@/` alias of each package's tsconfig and the `@formbricks/types`, `@formbricks/database/types` and `@formbricks/email/src` source exports; barrels and `dist` builds are not followed.
  Candidates are shuffled with a fixed seed (20261215), at most one mutant per file.
  One mutation in the function body: `===`/`!==`, `>`/`<=`, `&&`/`||`, `+`/`-`, `true`/`false`, or a returned string literal.
  A mutant whose file esbuild cannot parse is skipped and counted.
- Per mutant:
  (a) the related run of every entry, `vitest related <abs file> --run --reporter=json --outputFile=...` from the entry's folder, 160 s budget each, timed on its own;
  (b) the full suite of every entry with the JSON reporter as ground truth.
  New failures are failures not in the baseline run.
  A mutant breaks when (b) has a new failure; it is caught when (a) has a new failure.
- Runs are sequential in one workdir; every mutated file is restored in a `finally` block and the run ends with `git diff --quiet`.
- Results: `results.json` (resumable), progress in `run.log`.

## Pilot results

Run on 2026-12-15 at Formbricks commit `48d49406f4` with codemyrules `local/test-loop` at `deac5ac`, Node 24 on an arm Mac.
The baseline full suite of the 20 entries took 159 s and had 10 failing tests (9 in `docker/__tests__/formbricks-script.test.ts`, 1 in `docker/__tests__/image-promotion.test.ts`), not the 18 that were expected.
Selection found 971 candidate functions; 21 had no mutation site, no mutant failed to parse.

| | value |
|---|---|
| mutants | 30 |
| breaks (confirmed) | 21 |
| caught by the own entry's related run | 21 |
| safety, own entry | 1.00 (95% Wilson 0.85 to 1.00) |
| caught by any entry's related run | 21 (same interval) |
| caught within one shared 160 s budget | 21 |
| breaks with a broken caller test (not the sibling test) | 10, all 10 caught (Wilson 0.72 to 1.00) |
| related run, own entry: median / p90 / max | 10.1 s / 43.8 s / 53.3 s |
| related run, all 20 entries: median / p90 / max | 19.4 s / 55.7 s / 63.1 s |
| full suite of all entries: median | 139 s |

The own entry's related run selected 1 to 329 test files.
The slow related runs (35 to 53 s) are `apps/web` files that a large part of the app imports, such as `lib/i18n/utils.ts`, `modules/storage/utils.ts` and `lib/authorization/context.ts`.
Every related run stayed under the 90 s default budget, so the 160 s maximum was never needed.
Running all 20 entries adds about 9 s over the own entry, mostly vitest start-up in the packages.

### Pilot misses

There was no miss.
No broken test was outside the related set.
Three mutants (m08, m22, m25) had new failures in the full suite that the related runs did not have.
Each of those failing test files was run again with and without the mutant, and none failed either way, so they are flaky and do not count as breaks.
The flaky tests were `docker/__tests__/formbricks-script.test.ts` ("rejects a missing PostgreSQL password"), `docker/__tests__/docker-apt-install.test.ts`, `apps/web/modules/ee/analysis/api/lib/cube-client.test.ts` and two timing tests in `apps/web/modules/ee/auth/saml/lib/saml-parse-budget.test.ts`.
The same flaky tests also show up as extra new failures next to five caught mutants (m09, m10, m16, m23, m30); they do not change any result.
Six mutants broke nothing (m05, m11, m21, m27, m28, m29): the tests do not check that branch or value.

### Pilot decision

Point safety is 1.00, at or above the 0.98 target, and no miss points to a gap in the related mode.
By the rule written before the run, the target is not rejected.
The interval is wide (lower bound 0.85), so this pilot does not confirm 0.98; that needs several hundred breaks.

## Pilot limits

- One repo, one runner (vitest 4), 30 mutants, 21 breaks; the interval is too wide to confirm the target.
- 28 of 30 mutants are in `apps/web`; cross-package breaks are rare here because most workspace packages are consumed through their `dist` builds, which a source edit does not change until a build.
- The selection follows only direct imports by name, so functions reached through barrels (`index.ts`) or `import *` are not sampled; those are exactly the paths where a related mode could miss.
- Only 10 breaks reached a caller test; the other 11 broke only the sibling test, the easy case for any related mode.
  Two of the 10 caller tests sit in a `tests/` folder next to the source and are close to sibling tests.
- Simple operator mutants; a real agent change can touch several files, a config or a test setup file, where the loop runs the whole suite or (setup files) does not see the change.
- The loop's flaky re-run is not simulated: a related run counts as caught on its first new failure.
- The full suite is the ground truth, so a break that no test detects is invisible to this study by design.
