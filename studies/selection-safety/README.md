---
tags: [study, codemyrules, tests]
---
# Test-selection safety of the codemyrules test loop (pilot)

## Question

The codemyrules test loop runs, at the end of a turn, `vitest related <files> --run` per tests entry over the changed files.
When a change to a source file breaks some test anywhere in the repo, how often does the related run over that file catch at least one of the broken tests?
The target is a safety of at least 0.98.

## Decision rule (written before the run)

Safety is caught / breaks, with a 95% Wilson interval.
The primary number is the related run of the entry that contains the file (the entry a person would name).
A second number counts a catch by any entry's related run, since the loop sends every changed file to every entry.
- Pass: point safety is at least 0.98 and no miss is caused by a gap in the related mode itself.
- Fail: point safety is below 0.98, or a miss reason applies to a whole class of files (for example every file behind a path alias).
- With about 30 mutants and some 20 breaks, the lower Wilson bound cannot reach 0.98 even with zero misses (20 of 20 gives a lower bound near 0.84).
  So this pilot can only reject the target or say it is not rejected; a confirming study needs several hundred breaks.
- A miss counts only when a re-run confirms it: the missed test file fails with the mutant and passes without it.
  An unconfirmed new failure is flaky and is not a break.

## Setup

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

## Results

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

### Misses

There was no miss.
No broken test was outside the related set.
Three mutants (m08, m22, m25) had new failures in the full suite that the related runs did not have.
Each of those failing test files was run again with and without the mutant, and none failed either way, so they are flaky and do not count as breaks.
The flaky tests were `docker/__tests__/formbricks-script.test.ts` ("rejects a missing PostgreSQL password"), `docker/__tests__/docker-apt-install.test.ts`, `apps/web/modules/ee/analysis/api/lib/cube-client.test.ts` and two timing tests in `apps/web/modules/ee/auth/saml/lib/saml-parse-budget.test.ts`.
The same flaky tests also show up as extra new failures next to five caught mutants (m09, m10, m16, m23, m30); they do not change any result.
Six mutants broke nothing (m05, m11, m21, m27, m28, m29): the tests do not check that branch or value.

### Decision

Point safety is 1.00, at or above the 0.98 target, and no miss points to a gap in the related mode.
By the rule written before the run, the target is not rejected.
The interval is wide (lower bound 0.85), so this pilot does not confirm 0.98; that needs several hundred breaks.

## Limits

- One repo, one runner (vitest 4), 30 mutants, 21 breaks; the interval is too wide to confirm the target.
- 28 of 30 mutants are in `apps/web`; cross-package breaks are rare here because most workspace packages are consumed through their `dist` builds, which a source edit does not change until a build.
- The selection follows only direct imports by name, so functions reached through barrels (`index.ts`) or `import *` are not sampled; those are exactly the paths where a related mode could miss.
- Only 10 breaks reached a caller test; the other 11 broke only the sibling test, the easy case for any related mode.
  Two of the 10 caller tests sit in a `tests/` folder next to the source and are close to sibling tests.
- Simple operator mutants; a real agent change can touch several files, a config or a test setup file, where the loop runs the whole suite or (setup files) does not see the change.
- The loop's flaky re-run is not simulated: a related run counts as caught on its first new failure.
- The full suite is the ground truth, so a break that no test detects is invisible to this study by design.
