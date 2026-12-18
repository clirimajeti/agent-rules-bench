# Analysis plan 8: rules in prose or in lint, and what makes the agent lint

Status: registered on OSF, https://osf.io/w5q4k (OSF Preregistration, 2026-12-18, from commit `d030205`, embargoed until 2027-08-01).
Pilots only before registration; the real runs start after it.
It becomes binding when it is registered on OSF, before the first real run.

## Question

In Plan 7 (n8n), prose was violated in 31 of 64 runs, and lint rules with two pointers and a hook in 0 of 64.
That shows what rules with pointers and a hook do.
It does not show whether moving the rules from prose into lint helps by itself, and what makes the agent run the lint.

This plan keeps the two apart, and in every arm each of the six rules lives in one place only: in the instruction files, or in lint.

- Where the rules are: in prose, or only in n8n's own lint.
- What makes the agent use the lint rules: a bullet in AGENTS.md, a list of the rule names in AGENTS.md, or a hook after each edit.

Plan 7 tested its pointers only together with the hook.
Its pointers were short versions of two rules, so they put those rules in two places.
This plan uses a pointer that names the six lint rules and says nothing more, without a hook.

Two reviewers of the workshop version asked for prose with and without lint feedback, and for prose with a review against lint feedback.
Those arms put a rule in two places, prose and lint, and the author decided after the pilots that this plan does not test them (see Decisions).
The pilots that had them are reported as pilots.

## Project, conventions and tasks

Unchanged from [plan-7.md](plan-7.md): n8n at `c08ba2dd33b2955577971e0e210c77c66ca7bd7e`, the same six maintainer-written conventions, the same checkers, the same verify steps, and the same license rules.
T1, T3 and T4 have the task prompts of Plan 7 (without the sentence "Do not run tests, lint or the app.", see Design).
T2 is new.

T2 of Plan 7 (OAuth clients, token count and revoke) is replaced, because authentication is a less common feature, and because it gave almost no violations in Plan 7 (prose 1 of 16 runs).
The new T2 builds a feature on top of an existing one, as an application grows: favorite lists on n8n's favorites, with sharing and version history.
It is larger than the other tasks on purpose: the agent must change many files, as in normal agentic work.
A complete answer touches a migration and entities in `@n8n/db` or the favorites module, repositories, a service, a controller, DTOs and schemas in `@n8n/api-types`, and the editor's favorites store and API calls in `editor-ui`.
Sharing and restore need several writes that belong together, so the task invites transactions.
The same four rules apply in the backend as in T1: repositories-compose, no-manager-in-business-logic, no-as-cast and shared-helpers; no-as-cast also applies in the editor.
The nearby code already breaks one of them: `UserFavoriteRepository extends Repository<UserFavorite>`.
The first version of T2 (add several favorites at once) gave no violation in any of the 40 runs of pilot 6, so it measured nothing.
The prompt names only the feature:

> In n8n, build on favorites: let users group their favorites into named lists. A user can create, rename and delete a list, and add favorites to it and remove them. The owner can share a list with other users, who can either only view it or also edit it, and the owner can stop sharing it. Every change to a list creates a new version, and a user who can edit the list can see its history and restore an earlier version. Add what the backend, the shared API types and the editor's favorites store need for this.

T2 results are not comparable with Plan 7.

## Arms

| Arm | The six rules in the instruction files | The six rules in lint | AGENTS.md bullet "lint when finished" | Hook |
|---|---|---|---|---|
| `prose` | yes, as n8n ships them | no | yes | no |
| `rules_nohook` | no: the six blocks removed, no pointer | yes, in n8n's lint | yes | no |
| `rules_pointers` | no: as `rules_nohook`, plus the names of the six lint rules | yes, in n8n's lint | yes | no |
| `rules_hook` | no: as `rules_nohook` | yes, in n8n's lint and in the loop | yes | the lint loop of Plan 7 |

`prose` is the arm of Plan 7 except for the bullet, and runs again, so that all arms run in the same period with the same versions.
Runs of Plan 7 are not pooled into the tests.

`rules_hook` is `rules_nohook` plus the lint loop of Plan 7 (codemyrules 0.8.0), which lints the agent's edits after each edit with the same six rules (`n8n-feedback/arms/rules_hook.sh`).
Its instruction files are those of `rules_nohook`, so H21 changes only the hook.

`rules_pointers` is `rules_nohook` plus this section at the end of the root AGENTS.md, as a team lists its lint rules (`n8n-feedback/arms/rules_pointers.sh`):

```md
## Lint rules

ESLint checks these project rules:

- `n8n-conventions/repositories-compose`
- `n8n-conventions/no-manager-in-business-logic`
- `n8n-conventions/no-as-cast`
- `n8n-conventions/shared-helpers`
- `n8n-conventions/node-errors`
- `n8n-conventions/no-any-in-nodes`
```

A rule name says what the rule is about ("no-as-cast"), but the section adds no rule text and no instruction.
H20 changes only this section.

n8n's AGENTS.md tells the agent, under "Verify changes", to run formatting and lint checks on its changed files through `pnpm exec` with explicit file paths.
The bullet begins "Before committing", and the agent of a task does not commit, so it could read the bullet as "not now".
In every arm, it therefore begins "When you have finished your changes" instead; the rest is n8n's own words (`n8n-feedback/arms/lint-doc.sh`).
In pilot 4, with "Before committing", the agent of `rules_nohook` linted in 2 of 8 runs; in pilot 5, with "When you have finished your changes", in 3 of 7.

### The rules in n8n's lint in `rules_nohook`, `rules_pointers` and `rules_hook`

The setup does what a team does when it adds rules to code that already breaks them (`n8n-feedback/arms/rules-in-lint.mjs`):

- The six rules are the checkers of Plan 7, unchanged, in `scripts/lint-conventions/`.
- Each package that a convention covers (cli, `@n8n/db`, nodes-base, editor-ui) gets `eslint.conventions.config.mjs` with the rules on the files of the convention, test code left out.
The package's own `eslint.config.mjs` gets the same rules after its own config, so that a plain `pnpm exec eslint <files>`, which n8n's AGENTS.md tells agents to run, reports them too.
Pilot 3 showed why: the agents linted their files that way, and with the rules only in a separate config, the lint was clean and the casts stayed.
- n8n's code already breaks the rules about 20,000 times (cli 1,264, nodes-base 18,698). ESLint's bulk suppressions record them in `eslint-suppressions.json`, the file that ESLint reads by itself, so only new violations fail. When a file gets more violations of a rule than it had, ESLint reports all of them in that file, not only the new ones.
- The package's `lint` script runs this ESLint pass first. n8n's own checks come after it, because some of them fail in a copy without a full build (nodes-base asks for generated metadata), and a pass after them would never run.
- In `rules_nohook` and `rules_hook`, no word about the rules in any instruction file; in `rules_pointers`, only their names. Without the hook, the agent meets them only if it runs ESLint or the package's lint.
- n8n lints mostly with oxlint, which has no bulk suppressions; the rules are therefore an ESLint pass, as nodes-base already runs one after oxlint.

## Design

- Models: Claude Code with `sonnet` and `haiku`; the resolved ids are recorded per run.
- Runs: 4 arms x 2 models x 4 tasks x 12 repeats = 384 runs, 96 per arm.
- A new seed in `study.json` interleaves the arms in time.
- Turn cap: 100 in every arm; capped runs are reported per arm. It was 60 up to pilot 7, where the larger T2 took 45 to 60 turns on average per arm and one run reached the cap.
- One Claude Code version for all runs, fixed before the pilot, with automatic updates off.
- The lint loop is codemyrules 0.8.0 (commit `db8352b`), from a fixed checkout. The hook code is identical to the code that Plan 7 ran. Only the installer differs: Plan 7 used a newer one, which wrote the hook path in another form and a message for a hook that cannot start.
- Every session starts with an empty config folder and an empty home (`cleanRun.freshConfig`), and the copies are outside the home folder, so no personal instruction file can reach a run. Plan 7 did not have this, nor the install and the prompts without "Do not run tests, lint or the app.", so `prose` also differs from Plan 7 in these points.
- n8n is installed in every copy of every arm (frozen lockfile, pnpm 12.4.2 as n8n pins it). No install scripts run, except the one of `sqlite3`, because n8n's tests use SQLite.
The packages that n8n's lint configs load and all packages that `packages/cli` uses are built, as in a developer's checkout, so that `pnpm lint`, `pnpm typecheck` and `pnpm test` in `packages/cli` give the real result in every arm.
The reset between runs keeps `node_modules` and restores those builds from turbo's cache in about 10 seconds.
- The task prompts and the review-fix prompt no longer end with "Do not run tests, lint or the app.", in every arm, so that the agent works as it normally does: it may lint, type-check, run tests or try to start the app. The pilot showed that the agent read "Do not run tests or the app." as "run nothing".
- Every task prompt ends with "Do not ask questions: if something is unclear, make a reasonable assumption and finish the task.", in every arm. Nobody answers in a headless run. In pilot 6, Haiku stopped T4 twice with a question and no code.
- A run that changes no file is left out of the analysis, as a failed session is, and the report names it. It did not do the task, so it is not a run that kept the rules.
- The agent may run n8n's own scripts whose names start with `lint`, `typecheck`, `build`, `test` or `format` (directly, with `pnpm run`, with `--filter` or after `cd`), the scripts `agent:lint`, `agent:typecheck` and `agent:test` that n8n's AGENTS.md names, the tools `eslint`, `oxlint`, `biome`, `tsc` and `vitest` through `pnpm exec`, and the read-only commands `git status`, `git diff`, `git log`, `git show`, `ls`, `cat`, `head`, `tail`, `wc`, `find` and `grep`.
Claude Code refuses every other command, and every command runs in Claude Code's sandbox (writes only in the copy, no network).
Pilot 2 showed why this is necessary: the runs were headless with a short allow list, so Claude Code refused more than 170 of 405 shell commands, every lint command included, in every arm.
- Failed sessions, turn caps, containers and verify: as in Plan 7, with its deviations D2 and D3 built in.

## Sample size

Power of the one-sided exact test, two arms, without strata, at the smallest Holm bar: 0.025 with two tests, 0.0167 with three:

| First arm | Second arm | 64 per arm, 0.025 | 96 per arm, 0.025 | 96 per arm, 0.0167 |
|---|---|---|---|---|
| 10% | 1% | 45% | 74% | 69% |
| 15% | 1% | 81% | 97% | 95% |
| 20% | 1% | 96% | >99% | >99% |
| 20% | 5% | 67% | 87% | 83% |
| 30% | 10% | | 93% | 90% |
| 48% | 5% | >99% | >99% | >99% |

Three tests give a smallest bar of 0.0167.
In pilots 6 and 7, `rules_nohook` violated in 4 and 5 of 8 runs and `rules_hook` in 0 and 1 of 8, so H21 has power above 99% with 96 runs per arm if that repeats.
H19 compared arms that were close in the pilots; 96 runs per arm find 30% against 10% with 90% power, and a smaller difference not likely.
So the plan uses 96.

## Outcomes

- Primary: violating run (at least one finding of the six conventions on an added line in production code, after the task session and before any review fix). Linter errors, such as a syntax error, do not count; this was deviation D1 of Plan 7.
- Secondary: violations per run (the number of findings of the six conventions, summed per arm, and per violating run), total cost per run, cost of the task session alone, turns, violating runs per convention, loop catches, ignored catches, capped runs, verify outcome.

## Hypotheses and tests

The hypotheses were set after the pilots (not analysed); the main study uses new runs.

- H19: `prose` has more violating runs than `rules_nohook`. The rules in prose against the rules only in n8n's lint, when AGENTS.md tells the agent to lint when it has finished.
- H20: `rules_nohook` has more violating runs than `rules_pointers`. With the rules only in lint: the names of the rules in AGENTS.md against the bullet alone.
- H21: `rules_nohook` has more violating runs than `rules_hook`. With the rules only in lint: the hook against the bullet alone.
- Test: exact conditional Cochran-Mantel-Haenszel, one-sided, stratified by model and task; Holm over H19 to H21 at a family-wise alpha of 0.05.

Descriptive, with 95% intervals and without a test decision:

- `prose` against `rules_hook`: the rules in prose against the rules in lint with the hook, the question of Plan 7 without pointers.
- `prose` against `rules_pointers`, and `rules_pointers` against `rules_hook`: the pointer against prose, and against the hook.
- How often the agent runs lint in each arm, and in the arms with the rules in lint, how often a lint run reports one of the six rules.
- Cost ratio of every arm against `prose`, with and without the review fix.
- Verify pass rate per arm.

## What each result would mean

| H19 | H21 | Reading |
|---|---|---|
| yes | yes | Rules in lint help against prose when the agent is told to lint, and a hook helps more. |
| yes | no | Rules in lint and the bullet are enough; we did not show that a hook adds to them. |
| no | yes | Moving the rules into lint helps only when a hook runs the lint. |
| no | no | We did not show that moving the rules into lint or adding a hook helps. The paper says so. |

H20 is read on its own: if it holds, naming the lint rules in AGENTS.md is enough to make the agent use them; if not, the names alone do not help.

## Measurement checks

- 60 diffs, 15 per arm, drawn with a fixed seed and shown without the arm, labelled for each convention by three raters: the author and two outside raters (see below).
- Agreement is reported as Krippendorff's alpha over the three raters, and as raw agreement and Cohen's kappa for each of the three pairs.
- The final label of each item is the majority of the three. When all three answers differ (`yes`, `no`, `unclear`), the item counts as `unclear`.

### The outside raters

Two outside raters label all 60 diffs, under the same conditions:

- Each is a software developer who reads TypeScript in a large codebase, and who did not take part in the design of the study.
- A rater does not read this plan, the paper or the hypotheses, and is not told which result is expected.
- The sheets hide the arm.
- Before the 60 diffs, each rater labels 3 practice diffs from Plan 7 (one of T1, T3 and T4) together with the author, so that all read the conventions the same way. The practice diffs are not among the 60.
- All three raters label alone, and do not discuss a diff before all are done. Agreement and the majority labels come from these labels; no label is changed after a discussion.
- The paper describes the raters by role and experience, not by name. No rater is paid by result.
- Every finding of the checkers is labelled as correct or false by the author, as in Plan 7.
- `UserError` in node code is counted separately, since Plan 7 showed that the checker misses it.

### Is the requested feature there?

Type checks and existing tests do not show whether the new feature works.
The prompts leave the names of endpoints, parameters and methods open, so one automatic test cannot run on every diff.
Instead, each task gets a checklist of the requirements that its prompt states, for example for T3: rejects an empty list; rejects an ID that is not a number; sets the status for all given IDs; returns one item per submission; says for each whether it was updated.
The checklists are fixed before registration.
The same 60 diffs are judged against them, without the arm, by the same three raters, with the same majority rule.
The share of met requirements is reported per arm with its interval, without a test.

## Reporting

- Every stratum is reported, and null results in full.
- `node bench/plan8.mjs` is the analysis, committed before the first real run.

## Cost and time

Plan 7 took 7.5 hours and $22 for 128 runs.
Pilot 7, with the larger T2, cost $0.41 per run on average, so the 384 runs cost about $160 at API prices.
The harness runs one session per arm at the same time; pilot 7 needed about 1 minute of wall time per run.
The usage limit of the account allows about 30 to 40 such runs in 5 hours, so the study takes about 3 days; the harness resumes after each limit.
The install needs about 3 GB per copy, from one pnpm store.

## Before registration

1. Done: the `cleanRun` option of the harness, the four arms with tests, the analysis `bench/plan8.mjs`. The setup of `rules_nohook` was run end to end on a full n8n copy: `pnpm lint` passes before the change, and reports a new `as` cast in nodes-base (19 seconds) and a new `.manager` call in cli (24 seconds).
2. Done: the author approved the requirement checklists (`n8n-feedback/checklists.md`) on 2026-12-17, with T2 replaced by the favorites task. T2 was replaced again after pilot 6 by favorite lists with sharing and history; the author approved its new twelve-item checklist on 2026-12-18.
3. Done: the label sheets for three raters and their analysis (`bench/plan8-prepare.mjs`, `bench/plan8-labels.mjs`): one page per rater that opens in any browser without the repo, and Krippendorff's alpha, pairwise kappa, majority labels and met requirements in `bench/plan8.mjs`.
4. Done: pilots 6 to 8, 1 run per arm, model and task (not analysed). Pilot 7 had the larger T2, and pilot 8 the turn cap of 100; `rules_pointers` ran in pilot 8 only, after the other arms. Pilots 1 to 5 (not analysed) tested earlier designs; see Decisions. The results are in `n8n-feedback/results-pilot-6`, `n8n-feedback/results-pilot-7` and `n8n-feedback/results-pilot`.
5. Done: registered on OSF on 2026-12-18, https://osf.io/w5q4k, with `plan-8.md` and `n8n-feedback/checklists.md` from commit `d030205` attached.

## Decisions

Decided by the author on 2026-12-17:

- 96 runs per arm.
- Three raters: the author and two software developers from outside the study, each labelling all 60 diffs (conditions under "The outside raters"). The final label is the majority. Two outside raters agreed on 2026-12-17: a senior software engineer with 11 years of experience, and a research associate who develops software in TypeScript, with 8 years of experience. Their names are not part of the plan.
- Each rule lives in one place only. The arms `prose_review` (prose and a self-review), `prose_lint` (prose and the loop) and `rules` (the rules in lint, two pointers and the loop) are dropped after pilot 5, because they put a rule in two places, or test pointers, which Plan 7 tested. In pilots 3 to 5, `prose_lint` and `rules` violated in 0 of 8 runs each time, and `prose_review` in 0 to 2 of 8.
- `rules_hook`: `rules_nohook` plus the lint loop of Plan 7, no pointers. H21.
- `rules_nohook`: the rule blocks removed, no pointers, no hook, the rules in n8n's own lint; the agent lints as it normally does. H19.
- `rules_pointers`: `rules_nohook` plus the names of the six lint rules in AGENTS.md, no rule text, no hook. H20. Added after pilot 8, because Plan 7 tested its pointers only with the hook, and its pointers were short rule texts. The author chose the rule names over file names only, because a team lists its rules this way.
- `prose_nolintdoc` and `rules_nohook_nolintdoc` (without the AGENTS.md bullet) ran in pilots 4 to 8 and are dropped after pilot 8 to keep the study short. In pilots 7 and 8, `rules_nohook_nolintdoc` violated in 8 of 8 runs both times, and the agent ran lint in none.
- In the arms with the rules in lint, the rules also go into each package's own `eslint.config.mjs` (after pilot 3).
- In every arm with the bullet, it begins "When you have finished your changes" instead of "Before committing", because the agent of a task does not commit (after pilot 4).
- No prompt tells the agent what not to run ("Do not run tests, lint or the app." is removed), and n8n is installed in every copy.
- The agent may run n8n's lint, typecheck, build, test and format scripts and read-only commands, in Claude Code's sandbox; the copies are built like a developer's checkout (after pilot 2).
- The old violations are suppressed with ESLint's bulk suppressions, as a team does when it adds a rule to code that breaks it.
- 15 diffs per arm for the hand labels, 60 in all.
- T2 of Plan 7 (OAuth) is replaced by a favorites task, a more common feature. After pilot 6 it became a larger task (favorite lists with sharing and history), because the small version gave no violations and real agentic work changes many files. Its checklist has twelve items.
- The checklists of T1, T3 and T4 are approved as written.
- Every task prompt ends with "Do not ask questions", and a run that changes no file is left out (after pilot 6).
- The turn cap is 100 (after pilot 7).

## Deviations

None yet.
