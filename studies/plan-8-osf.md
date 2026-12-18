# OSF registration text for Plan 8

Paste each section into the field of the same name in the OSF Preregistration form.
Attach `studies/plan-8.md` and `studies/n8n-feedback/checklists.md` as files.
The full plan is binding; this text is a summary of it.

## Title

Rules in prose or in lint, and what makes a coding agent lint: a controlled study on n8n

## Description

Coding agents get project rules as text in files such as AGENTS.md.
A project can also put the same rules into its linter.
This study measures how often a coding agent breaks six real project rules of n8n when the rules are only text, when they are only lint rules, when AGENTS.md also names the lint rules, and when a hook runs the lint for the agent.
In every condition, each rule is in one place only: in the instruction files, or in the linter.
The study follows an earlier study (Plan 7), which tested lint rules only together with pointers in the instruction files and a hook.

## Hypotheses

H19: The arm `prose` has more violating runs than `rules_nohook`.
In both arms, AGENTS.md tells the agent to lint its changed files when it has finished.

H20: The arm `rules_nohook` has more violating runs than `rules_pointers`.
In both arms, the rules are only in lint; `rules_pointers` adds the names of the six lint rules to AGENTS.md.

H21: The arm `rules_nohook` has more violating runs than `rules_hook`.
In both arms, the rules are only in lint; `rules_hook` adds a hook that lints after each edit.

All three hypotheses are one-sided.
They were set after the pilots, which are not part of the analysis.

## Study type

Experiment: the researcher assigns the conditions.

## Blinding

The agent does not know the study or its condition.
The three human raters see the diffs without the arm.
The automatic checkers run on all diffs in the same way.

## Study design

Four arms, two models, four tasks, twelve repeats: 384 runs, 96 per arm.

| Arm | Rules in instruction files | Rules in lint | AGENTS.md names the lint rules | Hook |
|---|---|---|---|---|
| prose | yes | no | no | no |
| rules_nohook | no | yes | no | no |
| rules_pointers | no | yes | yes | no |
| rules_hook | no | yes | no | yes |

In every arm, AGENTS.md tells the agent to lint its changed files when it has finished, in n8n's own words.

The project is n8n at commit `c08ba2dd33b2955577971e0e210c77c66ca7bd7e`.
The six rules are the maintainers' own rules from n8n's AGENTS.md files.
The agent is Claude Code (one fixed version) with the models `sonnet` and `haiku`.
Each run is a headless session on its own copy of n8n, with the copy reset before each run.
The agent may run only n8n's lint, typecheck, build, test and format scripts and read-only commands, in Claude Code's sandbox.
A fixed seed sets the order of the runs, so that the arms are mixed in time.

## Randomization

The order of all runs is shuffled with a fixed seed in `study.json`.

## Existing data

Registration before the creation of data.
Pilots 1 to 8 ran before registration and are not analysed.

## Data collection procedures

The harness `bench/bench.mjs` runs each session and saves the transcript, the diff and the checker results.
A run that fails, or that changes no file, is left out and named in the report.
Runs that hit the turn cap of 100 stay in and are reported.

## Sample size

96 runs per arm, 384 in all.

## Sample size rationale

With 96 runs per arm and a smallest Holm bar of 0.0167, a one-sided exact test finds 30% against 10% with 90% power, and 15% against 1% with 95% power.

## Stopping rule

The study stops when all 384 runs are done.
A run that stops at the usage limit of the account is run again.

## Manipulated variables

Where the six rules are (instruction files or lint), whether AGENTS.md names the lint rules, and whether a hook lints after each edit.

## Measured variables

Primary: violating run, that is, at least one finding of the six rules on an added line in production code, after the task session.
Linter errors such as syntax errors do not count.
Secondary: cost per run, turns, violating runs per rule, hook catches, capped runs, how often the agent runs lint, and the verify outcome.
Measurement checks: three raters label 60 diffs (15 per arm) for each rule and against a requirement checklist per task.

## Statistical models

Exact conditional Cochran-Mantel-Haenszel test, one-sided, stratified by model and task, for each of H19 to H21.

## Inference criteria

Holm correction over H19 to H21 at a family-wise alpha of 0.05.

## Data exclusion

Failed sessions and runs that change no file are left out and named.
No other run is left out.

## Missing data

A run that fails because of the usage limit or an error of the harness is run again.

## Exploratory analysis

Without a test decision, with 95% intervals: `prose` against `rules_hook` and against `rules_pointers`; `rules_pointers` against `rules_hook`; lint use per arm; cost of each arm against `prose`; verify pass rate; met requirements per arm from the raters.

## Other

The analysis script `bench/plan8.mjs` is committed before the first real run.
Two reviewers of the workshop version asked for prose with and without lint feedback, and for prose with a review.
Those conditions put a rule in two places, so this study does not test them; see Decisions in the plan.
