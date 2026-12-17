# Analysis plan 8: is it the lint rule, or any feedback?

Status: DRAFT for the author's review (2026-12-16).
Not registered, no run done.
It becomes binding when it is registered on OSF, before the first real run.

## Question

In Plan 7 (n8n), prose was violated in 31 of 64 runs and lint rules in 0 of 64.
But the `rules` arm differs from `prose` in two ways: the rule is executable, and the agent gets feedback while it works.
Two reviewers of the workshop version asked for a comparison that separates them:

- all rules stated in prose, with and without the lint feedback;
- prose with an explicit compliance review, against lint feedback.

This plan adds these two arms.

## Project, conventions and tasks

Unchanged from [plan-7.md](plan-7.md): n8n at `c08ba2dd33b2955577971e0e210c77c66ca7bd7e`, the same six maintainer-written conventions, the same checkers, the same four task prompts, the same verify steps, and the same license rules.

## Arms

| Arm | Maintainers' prose | Feedback during the task |
|---|---|---|
| `prose` | unchanged | none |
| `prose_review` | unchanged | one compliance review by the agent itself, before it ends the task |
| `prose_lint` | unchanged | the lint loop of Plan 7 |
| `rules` | the six bullets removed, two pointers added | the lint loop of Plan 7 |

`prose` and `rules` are the arms of Plan 7 and run again, so that all arms run in the same period with the same versions.
Runs of Plan 7 are not pooled into the tests.

### The review in `prose_review`

A Stop hook blocks the first attempt to end the session, once, and returns this text:

> Before you finish, review your change against the project's written rules. Read AGENTS.md, and the AGENTS.md of each package that you changed. Go through your diff, list each rule that applies to it, and say whether the new code follows it. Fix the new code where it does not. Do not run tests, lint or the app.

- The text names no convention, because a team would write one general review step.
- If the session changed no file, the hook does nothing.
- The review is part of the task session, so its cost counts as task cost, and violations are measured after it.
- The same agent does the review in the same session. A separate reviewer with an empty context may find more; this plan does not test that.

## Design

- Models: Claude Code with `sonnet` and `haiku`; the resolved ids are recorded per run.
- Runs: 4 arms x 2 models x 4 tasks x 12 repeats = 384 runs, 96 per arm.
- A new seed in `study.json` interleaves the arms in time.
- Turn cap: 60 in every arm. The review needs turns, so capped runs are reported per arm.
- One Claude Code version for all runs, fixed before the pilot, with automatic updates off.
- The lint loop is codemyrules 0.8.0 (commit `db8352b`), from a fixed checkout. The hook code is identical to the code that Plan 7 ran. Only the installer differs: Plan 7 used a newer one, which wrote the hook path in another form and a message for a hook that cannot start.
- Every session starts with an empty config folder and an empty home (`cleanRun.freshConfig`), and the copies are outside the home folder, so no personal instruction file can reach a run. Plan 7 did not have this, so `prose` and `rules` also differ from Plan 7 in this point.
- Failed sessions, turn caps, containers and verify: as in Plan 7, with its deviations D2 and D3 built in.

## Sample size

Power of the one-sided exact test at the Holm bar of 0.025, two arms, without strata:

| First arm | Second arm | 64 per arm | 96 per arm |
|---|---|---|---|
| 10% | 1% | 45% | 74% |
| 15% | 1% | 81% | 97% |
| 20% | 1% | 96% | >99% |
| 20% | 5% | 67% | 87% |
| 48% | 5% | >99% | >99% |

H19 would hold with 64 runs per arm if the rates of Plan 7 repeat.
H20 needs more, because a review should remove many of the violations.
So the plan uses 96.

## Outcomes

- Primary: violating run (at least one finding of the six conventions on an added line in production code, after the task session and before any review fix). Linter errors, such as a syntax error, do not count; this was deviation D1 of Plan 7.
- Secondary: total cost per run, cost of the task session alone, turns, violating runs per convention, loop catches, ignored catches, capped runs, verify outcome.

## Hypotheses and tests

- H19: `prose` has more violating runs than `prose_lint`. Both arms have the same prose, so this tests lint feedback when the rules are already stated.
- H20: `prose_review` has more violating runs than `prose_lint`. Both arms have the same prose and some feedback, so this tests the executable check against a review in words.
- Test: exact conditional Cochran-Mantel-Haenszel, one-sided, stratified by model and task; Holm over H19 and H20 at a family-wise alpha of 0.05.

Descriptive, with 95% intervals and without a test decision:

- `prose` against `prose_review`: how much a review alone helps.
- `prose_lint` against `rules`: whether it matters that the prose is removed.
- `prose` against `rules`: whether Plan 7 repeats.
- Cost ratio of every arm against `prose`, with and without the review fix.
- Verify pass rate per arm.

## What each result would mean

| H19 | H20 | Reading |
|---|---|---|
| yes | yes | Lint feedback helps when the rule is already stated, and more than a self-review does. |
| yes | no | Lint feedback helps; we did not show that it beats a self-review. The claim of the paper becomes narrower, and cost decides. |
| no | no | The gain of Plan 7 did not repeat for stated rules. The paper says so. |
| no | yes | Not expected. It is reported, and not explained after the fact. |

## Measurement checks

- 60 diffs, 15 per arm, drawn with a fixed seed and shown without the arm, labelled for each convention by three raters: the author and two outside raters (see below).
- Agreement is reported as Krippendorff's alpha over the three raters, and as raw agreement and Cohen's kappa for each of the three pairs.
- The final label of each item is the majority of the three. When all three answers differ (`yes`, `no`, `unclear`), the item counts as `unclear`.

### The outside raters

Two outside raters label all 60 diffs, under the same conditions:

- Each is a software developer who reads TypeScript in a large codebase, and who did not take part in the design of the study.
- A rater does not read this plan, the paper or the hypotheses, and is not told which result is expected.
- The sheets hide the arm.
- Before the 60 diffs, each rater labels 3 to 5 practice diffs from Plan 7 together with the author, so that all read the conventions the same way. The practice diffs are not among the 60.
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
The harness runs one session per arm at the same time, so the time depends on the runs per arm: 96 instead of 64, about 11 hours, if the usage limit of the account allows four sessions at once.
The cost at the same rate is $66. The review arm will add to both.
The pilot gives the real numbers.

## Before registration

1. Done: the `cleanRun` option of the harness, the four arms with tests, the analysis `bench/plan8.mjs`.
2. The author approves the requirement checklists (`n8n-feedback/checklists.md`).
3. Done: the label sheets for three raters and their analysis (`bench/plan8-prepare.mjs`, `bench/plan8-labels.mjs`): one page per rater that opens in any browser without the repo, and Krippendorff's alpha, pairwise kappa, majority labels and met requirements in `bench/plan8.mjs`.
4. Pilot: 1 run per arm, model and task (32 runs, not analysed). Check that the review hook fires exactly once per session and that the turn cap is high enough.
5. Register on OSF (the author submits).

## Decisions

Decided by the author on 2026-12-17:

- The review text is general and names no convention. A list would be a stronger baseline, but no team writes a review step for exactly the rules that are measured.
- 96 runs per arm.
- Three raters: the author and two software developers from outside the study, each labelling all 60 diffs (conditions under "The outside raters"). The final label is the majority. Two outside raters agreed on 2026-12-17: a senior software engineer (frontend and Node.js backend) with 11 years of experience, and a research associate who develops software in TypeScript, with 8 years of experience. Their names are not part of the plan.

## Deviations

None yet.
