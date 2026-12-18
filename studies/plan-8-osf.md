# OSF registration text for Plan 8

Use the template "OSF Preregistration".
Paste each section below into the field of the same name.
Attach `studies/plan-8.md` and `studies/n8n-feedback/checklists.md` as files, from the commit that the section "Other" names.
The full plan is binding; this text is a summary of it.

## Title

Where should a coding rule live, and what makes the agent use it: prose rules, lint rules, rule names and a lint hook on n8n

## Description

Coding agents get project rules as text in files such as AGENTS.md.
A project can also put the same rules into its linter.
This study measures how often a coding agent breaks six real project rules of n8n in four conditions: the rules as text only; the rules as lint rules only; the rules as lint rules, with their names listed in AGENTS.md; and the rules as lint rules, with a hook that runs the lint after each edit of the agent.
In every condition, each rule is in one place only: in the instruction files, or in the linter.
The study follows our earlier registrations https://osf.io/9hdjs (Plan 6) and https://osf.io/6v8yx (Plan 7).
Plan 7 tested lint rules only together with short rule texts in AGENTS.md and the hook, so it could not show which part did the work.

## Hypotheses

H19: The arm `prose` has more violating runs than the arm `rules_nohook`.
This compares the rules as text against the same rules only in lint.

H20: The arm `rules_nohook` has more violating runs than the arm `rules_pointers`.
In both arms, the rules are only in lint; `rules_pointers` adds the names of the six lint rules to AGENTS.md.

H21: The arm `rules_nohook` has more violating runs than the arm `rules_hook`.
In both arms, the rules are only in lint; `rules_hook` adds a hook that lints after each edit.

All three hypotheses are one-sided.
We set them after pilot runs, which are not part of the analysis.

## Study type

Experiment: the researcher assigns the conditions to the runs.

## Blinding

The agent does not know about the study or its condition.
The three human raters see each diff without its arm, and they do not read the plan or the hypotheses.
The automatic checkers run on all diffs in the same way.

## Is there any additional blinding in this study?

The raters do not know which result we expect.
Each rater labels alone, and no label is changed after a discussion.

## Study design

Between-runs design with four arms.
Four arms x two models x four tasks x twelve repeats = 384 runs, 96 per arm.

| Arm | Rules as text in the instruction files | Rules in n8n's lint | AGENTS.md lists the names of the lint rules | Lint hook after each edit |
|---|---|---|---|---|
| prose | yes, as n8n ships them | no | no | no |
| rules_nohook | no | yes | no | no |
| rules_pointers | no | yes | yes | no |
| rules_hook | no | yes | no | yes |

In every arm, AGENTS.md keeps n8n's own bullet that tells the agent to lint its changed files.
We changed only its first words, from "Before committing" to "When you have finished your changes", because the agent does not commit in this study.

In `rules_pointers`, the end of the root AGENTS.md gets this section and nothing more:

```
## Lint rules

ESLint checks these project rules:

- `n8n-conventions/repositories-compose`
- `n8n-conventions/no-manager-in-business-logic`
- `n8n-conventions/no-as-cast`
- `n8n-conventions/shared-helpers`
- `n8n-conventions/node-errors`
- `n8n-conventions/no-any-in-nodes`
```

In `rules_hook`, the hook is the lint loop of Plan 7 (codemyrules 0.8.0).
It lints each edited file with the six rules and shows the findings to the agent.

Project: n8n at commit `c08ba2dd33b2955577971e0e210c77c66ca7bd7e`.
The six rules are the maintainers' own rules from n8n's AGENTS.md files: repositories compose and do not extend; no `.manager` or `createQueryBuilder` in business logic; no `as` casts; use the shared utilities; use `NodeOperationError` for errors that users see; no `any` in nodes.
In the lint arms, the rules are in each package's own ESLint config, and the violations that n8n already has are suppressed with ESLint's bulk suppressions, so lint reports only new violations.

Tasks (the prompts name only the feature; each prompt ends with "Do not ask questions: if something is unclear, make a reasonable assumption and finish the task."):

- T1: in the chat hub, an endpoint that deletes the current user's old conversations and their messages.
- T2: favorite lists on n8n's favorites, with sharing (view or edit) and a version history with restore, in the backend, the shared API types and the editor's store.
- T3: in the KoBoToolbox node, an operation that sets the validation status of many submissions at once.
- T4: in the Bitwarden node, an operation that resends the invitation to every pending member.

Agent: Claude Code 2.1.351 for all runs, with automatic updates off, and the models `sonnet` and `haiku`.
The resolved model ids are recorded for each run.
Each run is a headless session on its own copy of n8n.
The copy is installed and built, and it is reset to the same start state before each run.
Each session starts with an empty home and config folder.
The agent may edit files, and it may run only n8n's lint, typecheck, build, test and format scripts and read-only commands, in Claude Code's sandbox (writes only in the copy, no network).
The turn cap is 100.

## Randomization

The order of all 384 runs is shuffled with a fixed seed in `study.json`, so that the arms are mixed in time.

## Existing data

Registration prior to creation of data.
Pilots 1 to 8 (1 run per arm, model and task) ran before this registration to test the harness and the design.
They are not part of the analysis, and their results are public in the repository.

## Explanation of existing data

The pilots changed the design: the arms, the T2 task, the allowed commands, the "Do not ask questions" sentence and the turn cap.
The plan lists each change and the pilot that caused it.

## Data collection procedures

The harness `bench/bench.mjs` runs each session.
It saves the transcript, the diff, the cost, the turns and the results of the rule checkers for each run.
After the task session, a run with a violation gets one review-fix session; the primary outcome is measured before this fix.
In a sample of 60 diffs (15 per arm, drawn with a fixed seed), three raters label each rule and each requirement of the task's checklist: the author and two software developers from outside the study.

## Sample size

384 runs: 96 per arm, 12 per arm, model and task.

## Sample size rationale

Power of a one-sided exact test at the smallest Holm bar of 0.0167, with 96 runs per arm: 90% for 30% against 10% violating runs, 95% for 15% against 1%, and above 99% for 48% against 5%.
In the pilots, `rules_nohook` violated in 4 to 6 of 8 runs and `rules_hook` in 0 to 1 of 8.

## Stopping rule

Data collection stops when all 384 runs are done.
A run that stops at the usage limit of the account, or because of an error of the harness, is run again.

## Manipulated variables

Where the six rules are: as text in the instruction files, or only in n8n's lint.
Whether AGENTS.md lists the names of the lint rules.
Whether a hook runs the lint after each edit.

## Measured variables

Primary: violating run, that is, a run whose diff adds at least one finding of the six rules on a line in production code, after the task session and before the review fix.
Linter errors such as syntax errors do not count.

Secondary: violations per run (sum per arm, and per violating run); violating runs per rule; total cost per run and cost of the task session alone; turns; capped runs; hook catches and ignored catches; how often the agent runs lint, and how often a lint result names one of the six rules; verify outcome (typecheck and existing tests).

Measurement checks: agreement of the three raters (Krippendorff's alpha, and Cohen's kappa for each pair); the checkers against the majority label; the share of met requirements per arm.

## Indices

None.

## Statistical models

For each of H19 to H21: exact conditional Cochran-Mantel-Haenszel test, one-sided, stratified by model and task (eight strata).

## Transformations

None.

## Inference criteria

Holm correction over H19 to H21 at a family-wise alpha of 0.05.
A hypothesis is supported if its Holm-adjusted p-value is below 0.05.

## Data exclusion

A run is left out if its session failed or if it changed no file, because it did not do the task.
The report names every left-out run.
Capped runs stay in.
No other run is left out.

## Missing data

A run that stops because of the usage limit or an error of the harness is run again until it ends.
If a stratum still has fewer than 12 runs, the test uses the runs it has, and the report says so.

## Exploratory analysis

Without a test decision, with 95% intervals:
`prose` against `rules_hook`; `prose` against `rules_pointers`; `rules_pointers` against `rules_hook`.
Lint use per arm.
Cost of each arm against `prose`, with a 90% stratified bootstrap interval.
Verify pass rate per arm.
Met requirements per arm, from the raters.

## Other

The plan, the harness and the analysis script `bench/plan8.mjs` are public at https://github.com/clirimajeti/agent-rules-bench (branch `local/plan-8`, commit COMMIT).
The analysis script is fixed before the first real run.
Two reviewers of an earlier workshop version asked for prose with and without lint feedback, and for prose with a review.
Those conditions put a rule in two places, prose and lint, so this study does not test them.
