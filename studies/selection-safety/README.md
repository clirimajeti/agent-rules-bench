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

Pending.
