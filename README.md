# agent-rules-bench

A benchmark for one question: **where should a coding rule live so an AI coding agent follows it, and what does that cost?**

agent-rules-bench runs the same coding tasks as headless agent sessions against identical copies of a repository, one copy per setup ("arm"), and measures for each run:
- whether the code the agent added breaks the rules,
- the cost, tokens, turns and time,
- the cost of a review-fix round when the agent broke a rule,
- how often a feedback loop had to step in,
- whether the result builds and passes the project's tests.

The harness is generic: an arm is just a setup script, so it compares any two or more agent setups on any repo.
It was built to test the claims behind [codemyrules](https://github.com/clirimajeti/codemyrules), which turns a project's conventions into lint rules and slims its agent docs.

## Contents

- [The setups](#the-setups)
- [The data at a glance](#the-data-at-a-glance)
- [Results in one table](#results-in-one-table)
- [Results per study](#results-per-study)
- [How it works](#how-it-works)
- [A study](#a-study)
- [Requirements and cost](#requirements-and-cost)
- [Related work](#related-work)
- [Limits](#limits)
- [License](#license)

## The setups

A team can state a rule like "inject a `Clock`, never call `now()` directly" in several places.
Each place is one arm:

| Arm | Where the rule lives | Does the agent see it? |
|---|---|---|
| `prose_linked` | a short doc of its own, linked from `CLAUDE.md` | only if it follows the link |
| `prose_buried` | one bullet among thousands of tokens of other conventions, in docs linked from `CLAUDE.md` | only if it follows the link and finds the bullet |
| `prose_loaded`, `prose` | text in `CLAUDE.md` or `AGENTS.md` itself | always, in every session |
| `rule_only` | a lint rule (ESLint for TypeScript, ast-grep for Java and Python) that a feedback loop runs on every edit | when it breaks the rule |
| `pointer_only` | the one-line pointer below, without the feedback loop | always, but nothing checks it |
| `rules_control` | the same as `rules`, run in the same batch as the Plan 1 ablations | as `rules` |
| `rules` | the lint rule and the loop, plus a one-line pointer in a folder `CLAUDE.md` that names it (the setup [codemyrules](https://github.com/clirimajeti/codemyrules) builds) | always, and the loop tells it when it breaks the rule |

`none` is the baseline without the rules.
`generated` is what codemyrules built on its own from the `prose_buried` state: its rules, slimmed docs, pointers and feedback loop.

## The data at a glance

Two words have a fixed meaning in this README:
- A **run** is one task, given to one setup and one model in a fresh copy of the repository.
- A **session** is one headless agent process.
  Each run has one task session, and one more review-fix session when the arm has `"fix": true` and the agent broke a rule.

All data is public: every setup, prompt, session log, diff and result is in `studies/`.
In all, **1,408 runs (1,691 sessions)** are analysed, on five open-source projects in Java, Python and TypeScript.
`studies/` holds 1,526 run folders; the other 118 are pilots and stopped batches, listed [below](#runs-that-are-not-analysed).

### Analysed runs

Confirmatory studies have an analysis plan that was committed (Plans 1 to 5) or registered on OSF (Plans 6 and 7) before their runs.

| Plan | Kind | Study | Project (language) | Models | Runs | Review-fix sessions | Sessions |
|---|---|---|---|---|---:|---:|---:|
| - | exploratory | [jhipster-clock-authorities](studies/jhipster-clock-authorities/README.md) | jhipster-sample-app&nbsp;(Java) | Sonnet | 24 | 0 | 24 |
| - | exploratory | [jhipster-buried](studies/jhipster-buried/README.md) ¹ | jhipster-sample-app&nbsp;(Java) | Sonnet,&nbsp;Haiku | 48 | 11 | 59 |
| - | exploratory | [fastapi-crud-status](studies/fastapi-crud-status/README.md) ¹ | full-stack-fastapi-template&nbsp;(Python) | Sonnet,&nbsp;Haiku | 64 | 2 | 66 |
| - | exploratory | [bulletproof-notify-querykey](studies/bulletproof-notify-querykey/README.md) ¹ | bulletproof-react&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 64 | 6 | 70 |
| 1 | confirmatory | [jhipster-buried](studies/jhipster-buried/README.md) ² | jhipster-sample-app&nbsp;(Java) | Sonnet,&nbsp;Haiku | 48 | 6 | 54 |
| 1 | confirmatory | [fastapi-crud-status](studies/fastapi-crud-status/README.md) ² | full-stack-fastapi-template&nbsp;(Python) | Sonnet,&nbsp;Haiku | 48 | 8 | 56 |
| 1 | confirmatory | [bulletproof-notify-querykey](studies/bulletproof-notify-querykey/README.md) ² | bulletproof-react&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 48 | 0 | 48 |
| 3 | confirmatory | [bulletproof-large-context](studies/bulletproof-large-context/README.md) | bulletproof-react&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 64 | 3 | 67 |
| 4 | confirmatory | [bulletproof-40-rules](studies/bulletproof-40-rules/README.md) | bulletproof-react&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 96 | 35 | 131 |
| 5 | confirmatory | [bulletproof-business-context](studies/bulletproof-business-context/README.md) | bulletproof-react&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 288 | 36 | 324 |
| | | **Plans 1 to 5, Claude Code** | | | **792** | **107** | **899** |
| - | exploratory | [local agents](studies/local-agents.md) (bulletproof-notify-querykey) | bulletproof-react&nbsp;(TypeScript) | qwen3.6&nbsp;in&nbsp;pi&nbsp;and&nbsp;Codex | 48 | 28 | 76 |
| 6 | confirmatory | [bulletproof-conventions](studies/bulletproof-conventions/README.md) | bulletproof-react&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 128 | 31 | 159 |
| 6 | confirmatory | [formbricks-conventions](studies/formbricks-conventions/README.md) | Formbricks&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 128 | 14 | 142 |
| 6 | secondary | [both Plan 6 studies](studies/plan-6-results.md) | bulletproof-react,&nbsp;Formbricks | qwen3.6&nbsp;in&nbsp;Codex | 128 | 66 | 194 |
| 6 | exploratory ([D1](studies/plan-6-deviations.md)) | [both Plan 6 studies](studies/plan-6-results.md) | bulletproof-react,&nbsp;Formbricks | Opus&nbsp;5.5,&nbsp;Fable&nbsp;5.2 | 56 | 6 | 62 |
| 7 | confirmatory | [n8n-conventions](studies/n8n-conventions/README.md) | n8n&nbsp;(TypeScript) | Sonnet,&nbsp;Haiku | 128 | 31 | 159 |
| | | **All analysed runs** | | | **1,408** | **283** | **1,691** |

¹ Arms `prose_buried`, `rules` and `generated`, and in fastapi-crud-status and bulletproof-notify-querykey also `prose_loaded`.
² The Plan 1 ablation arms `rules_control`, `rule_only` and `pointer_only` ([studies/ablation.md](studies/ablation.md)).

In Plans 1 to 5, 200 runs are exploratory and 592 confirmatory.

### Runs that are not analysed

These folders stay in `studies/` for transparency and are in no summary:

| Folder | Runs | Sessions | Why |
|---|---:|---:|---|
| `results-pilot/` in bulletproof-conventions, formbricks-conventions and n8n-conventions | 64 | 82 | pilots, run before the plan was final |
| `bulletproof-notify-querykey/results-maxturns30/` | 5 | 8 | qwen3.6 batch stopped at a 30-turn cap ([README](studies/bulletproof-notify-querykey/results-maxturns30/README.md)) |
| `bulletproof-sequence/results/` | 48 | 48 | Plan 2: 32 sessions ended at the account's usage limit, so H4 could not be tested ([analysis-plan.md](studies/analysis-plan.md#plan-2-missed-rules-across-sessions-f6-and-a-stronger-model-f3)) |
| one Fable 5.2 run in formbricks-conventions | 1 | 1 | the session failed |

## Results in one table

"Broken" counts runs whose added production code broke a study rule after the task, before any review fix.
Cost is the named arm against the other one, total cost per run including review fixes.

| Study | Kind | Runs | Broken: prose | Broken: rules | Cost | What it shows |
|---|---|---:|---|---|---|---|
| [Pooled](studies/pooled.md): prose the agent can miss | exploratory | 152 in all | 17/56 | 0/56 | rules -14% (-22% to -5%) | buried or linked prose fails, rules hold |
| [Pooled](studies/pooled.md): prose in `CLAUDE.md` | exploratory | | 0/32 | 0/32 | rules 0% (-11% to +12%) | short always-loaded prose holds too |
| [Plan 1](studies/ablation.md): without the loop (`pointer_only`) | confirmatory | 144 in all | 8/48 | 0/48 | `pointer_only` +12% (+0% to +24%) | the loop catches mechanical rules (p = 0.001, supported) |
| [Plan 1](studies/ablation.md): without the pointer (`rule_only`) | confirmatory | | | | `rule_only` +13% (+3% to +24%) | the pointer saves rework (supported) |
| Plan 2: missed rules across sessions | confirmatory | 48 | | | | not tested, see [above](#runs-that-are-not-analysed) |
| [Plan 3](studies/bulletproof-large-context/README.md): 15.7k-token `CLAUDE.md` | confirmatory | 64 | 3/16 | 0/16 | prose +20% (+1% to +42%) | a large always-loaded file costs more (p = 0.016, supported) |
| [Plan 4](studies/bulletproof-40-rules/README.md): 40 conventions | confirmatory | 96 | 3/32 | 0/32 | prose +1% (-9% to +13%) | even (p = 0.121, not supported) |
| [Plan 5](studies/bulletproof-business-context/README.md): 40 conventions and business context | confirmatory | 288 | 4/32 | 0/32 | prose -3% (-12% to +8%) | even (p = 0.056, not supported) |
| [Plan 6](studies/plan-6-results.md): two projects, Claude | confirmatory | 256 | 28/128 | 17/128 | rules +6% (90%: -5% to +18%) | not supported after Holm (p = 0.095) |
| [Plan 6](studies/plan-6-results.md): two projects, qwen3.6 in Codex | confirmatory (secondary) | 128 | 47/64 | 19/64 | tokens only | rules help a weaker model (p < 0.001) |
| [Plan 7](studies/plan-7-results.md): n8n, maintainers' rules | confirmatory | 128 | 31/64 | 0/64 | rules -24% (90%: -30% to -18%) | rules hold where loaded prose fails (p < 0.001, supported) |
| [Models](studies/models.md): Haiku with rules against Sonnet without | exploratory | 600 of the 792 | Sonnet without rules: 40/200 | Haiku with rules: 0/104 | Haiku $0.015 against Sonnet $0.144 per run | a smaller model with rules holds the conventions |
| [Local agents](studies/local-agents.md): qwen3.6 in pi and Codex | exploratory | 48 | 16/16 buried, 11/16 loaded | 1/16 | tokens only | buried prose fails in both harnesses |

Costs are a 95% interval unless the row says 90% (the equivalence tests of Plans 6 and 7).
Each linked file has the exact tests and the strata.

## Results per study

### Exploratory: pooled over 152 runs ([studies/pooled.md](studies/pooled.md))

These compare text with the lint rule + pointer + loop.
- **When the convention is written somewhere the agent can miss** (a doc linked from `CLAUDE.md`, or one bullet in long docs), the agent broke it in 17 of 56 runs.
  As a lint rule checked on every edit, it was broken in none, and the work cost **14% less (95% interval 5% to 22% less)**, because no run needed a review round to fix a break.
- **When the convention is written in `CLAUDE.md` itself**, the agent followed it in all 32 runs, just as it did with the lint rule, and both cost the same (0%, interval 11% less to 12% more).
  The lint rule's advantage there comes from outside these tasks: `CLAUDE.md` is loaded into every session, so every line in it costs tokens on every task, relevant or not.
  Plans 3 to 7 test what happens when the always-loaded file grows.
- Rule as a short doc with one clear link from `CLAUDE.md`: followed in every run, at equal cost ([jhipster-clock-authorities](studies/jhipster-clock-authorities/README.md)).
  So text fails when it is buried among other text, not because it is text.

### Plan 1: ablation of pointer and loop, 144 runs ([studies/ablation.md](studies/ablation.md))

- Without the feedback loop, 8/48 runs broke a rule against 0/48 (exact CMH p = 0.001); all 8 were a mechanical rule that no prose stated.
  Design-shaping rules with their one-line pointer alone were broken in 0 of 48 runs.
- Without the pointer, runs cost 13% more (+3% to +24%): the loop caught the design-shaping rule 115 times against 45, so the agent got there through rework.

### Plan 2: missed rules across sessions, not tested

Three tasks in a row on the same copy, to see whether a missed rule is copied into later sessions.
The batch hit the account's usage limit, so the hypothesis could not be tested; the 48 runs are kept in [bulletproof-sequence](studies/bulletproof-sequence/).

### Plan 3: all docs always loaded, 64 runs ([studies/bulletproof-large-context](studies/bulletproof-large-context/README.md))

- With the project's `AGENTS.md` and all its guides in `CLAUDE.md` (15.7k tokens in every session), a run cost **20% more than with lint rules (95% interval 1% to 42% more, p = 0.016)**.
- Rule breaks: 3/16 with the large file, all Haiku, against 0/16 with lint rules (p = 0.100, not significant at 16 runs per arm).
  The same rule sentence held in a short `CLAUDE.md` (0/16), which points to the file's size, though this difference too is not significant.

### Plan 4: the same weight on both sides, 96 runs ([studies/bulletproof-40-rules](studies/bulletproof-40-rules/README.md))

- 40 conventions, each once as a prose line in a short always-loaded `CLAUDE.md` (757 words, 1.9k tokens in every session) and once as a lint rule with the loop and pointers.
- Prose and lint rules came out even: 3/32 runs broken against 0/32 (p = 0.121), cost +1% (-9% to +13%); neither hypothesis is supported.
- Without the conventions every run broke one and cost 35% more (+21% to +50%), so stating them matters, as prose or as rules.
  Only 4 of the 40 were ever broken; the agent followed the other 36 by copying the code.

### Plan 5: the same 40 conventions in a realistic `CLAUDE.md`, 288 runs ([studies/bulletproof-business-context](studies/bulletproof-business-context/README.md))

- Every arm's `CLAUDE.md` also holds 1,328 words of business context; the prose arm adds the 40 lines.
- On the feature tasks prose broke a convention in 4/32 runs, lint rules in 0/32 (p = 0.056), at the same cost (-3%, -12% to +8%); not significant.
- On tasks no convention applies to, the 1.9k tokens of prose cost a few percent of a session with a warm prompt cache, too little to measure (+3%, -19% to +29%).
- Exploratory, pooled with the 40-rules study after seeing both: prose broke a convention in 7 of 64 runs, lint rules in none (p = 0.007), at equal cost.

### Plan 6: two projects, two model families, 512 runs ([studies/plan-6-results.md](studies/plan-6-results.md))

Registered on OSF before the runs; changes are in [plan-6-deviations.md](studies/plan-6-deviations.md).
The lint rules replace the prose in the `rules` arm; they are not added on top of it.
- bulletproof-react with the 40 conventions of Plan 4, and Formbricks with four conventions in its maintainers' own words, two of them in a file that Claude Code does not load.
- Sonnet and Haiku: prose broke a convention in 28/128 runs, rules in 17/128 (p = 0.048, 0.095 after Holm), so H12 is not supported.
  On bulletproof-react the arms were even (15/64 against 16/64); on Formbricks prose broke a convention in 13/64 runs, rules in 1/64.
- Cost: rules +6% (90% interval -5% to +18%), so the equivalence within 10% (H13) is not shown either.
- qwen3.6 in Codex: prose broke a convention in 47/64 runs, rules in 19/64 (p < 0.001).
- Opus 5.5 and Fable 5.2, exploratory, 56 runs: few breaks in either arm (4 with prose, 2 with rules).

### Plan 7: n8n's own rules in the files the agent loads, 128 runs ([studies/plan-7-results.md](studies/plan-7-results.md))

Registered on OSF before the runs; changes are in [plan-7-deviations.md](studies/plan-7-deviations.md).
- Six rules that n8n's maintainers wrote in their `AGENTS.md` files, which Claude Code loads, against the same six as lint rules with the loop and pointers.
- Prose broke a rule in 31/64 runs, rules in 0/64 (p < 0.001), so H16 is supported.
  Most breaks were `as` casts (21 runs) and transactions in business logic (7 runs).
- Total cost with rules was 24% lower (90% interval 18% to 30% lower), all from the review fixes; the task session alone cost the same (-1%).
- Verify passed in 58/64 prose runs and 54/64 rules runs.

### Functional correctness, Plans 1 to 5, 792 runs

`bench.mjs verify` builds and tests each final diff on the plain upstream commit.
- Production code passes the project's original test suite in 773 of 792 runs; the setups do not differ, and the 19 failures are type and compile errors (15 of them Haiku) unrelated to the rules.
- Plans 6 and 7 report verify per arm in their results files; there too the arms do not differ much.

### Exploratory: a smaller model with rules, 600 runs ([studies/models.md](studies/models.md))

600 of the 792 runs of Plans 1 to 5, grouped by model and setup after seeing the data.
- Haiku with lint rules and the feedback loop broke a convention in 0 of 104 runs, Sonnet without rules in 40 of 200 (20%), at about a tenth of the cost per run ($0.015 against $0.144).
- Production code passed the original tests about equally often (96% against 98%, p = 0.452); Haiku's own new tests failed more often (91% against 98%, p = 0.013), in studies where the agent could not run tests.

### Local model in other harnesses, exploratory, 48 runs ([studies/local-agents.md](studies/local-agents.md))

qwen3.6 in pi and Codex on the bulletproof study.
- With the rule only in the docs, every run broke it in both harnesses (16/16); with lint rules and the loop, 1 of 16 did.
- The same text always loaded in `AGENTS.md` did not help in pi (8/8 broken) and helped partly in Codex (3/8).

## How it works

```bash
node bench/bench.mjs prepare   studies/<study>/study.json [--arms a,b]   # one fresh copy per arm, at the pinned commit
node bench/bench.mjs run       studies/<study>/study.json [--arms a,b] [--models m,n]   # all sessions, resumable; prints the summary
node bench/bench.mjs verify    studies/<study>/study.json   # build and test each run's final code; resumable
node bench/bench.mjs summarize studies/<study>/study.json   # summary.md and runs.csv from the results
```

1. **prepare** clones the repo once per arm into the study's workdir, at the pinned commit, removes the remote, runs the arm's setup script, commits the result and tags it `bench-base`.
   It never touches the source repo and refuses a workdir inside it.
   The workdir defaults to `~/.cache/agent-rules-bench/workdirs/<study>` (or `$BENCH_WORKDIRS`), outside any project: Claude Code loads every `CLAUDE.md` in the folders above a session, so `prepare` and `run` refuse a workdir below one.
2. **run** resets each copy to `bench-base` before every session and runs `claude -p` with project settings only (no personal hooks or plugins), the study's model, turn cap and allowed tools, and no terminal input.
   Arms run in parallel, sessions within an arm one after another; with a `seed` in the study the runs are shuffled, so the arms interleave in time.
   Each `result.json` records when the run started, the model ids the agent reported, and the versions of the harness (commit), Node and the agent CLI.
   After each session it counts rule breaks on the lines the agent added, using the study's checkers.
   For arms with `"fix": true`, a run that broke a rule gets one more session with the study's review feedback.
   An optional build command runs at the end.
   Each run writes `results/<arm>-<model>-<task>-<rep>/result.json`; finished runs are skipped when you run again, and failed ones (for example on a usage limit) are run again.
3. **verify** checks that the code works, independently of the rule checkers: it applies each run's `diff.patch` to a clean checkout of the pinned commit, without any arm's setup or docs, and runs the study's `verify` steps (for example build and tests).
   A test step can be retried; a pass on a retry is recorded as flaky.
   Each run gets a `verify.json` and one log per step.
4. **summarize** reports mean and spread per arm and model: total cost split into draft and fix, turns, tokens, time, runs broken after the task and at the end, feedback-loop catches, builds, verify pass rates, and each arm against the baseline arm.

Use `run --dry-run` to see the planned sessions before spending anything, and `run --arms a,b` to run only some arms.

`pool` combines several studies: for each prose arm against the `rules` arm it reports the cost ratio with a 95% bootstrap interval, and a pooled geometric mean per kind of prose (arms named `prose_*loaded*` are always-loaded, other `prose_*` arms are prose the agent can miss).

## A study

A study is a folder under `studies/` with a `study.json`, one setup script per arm, and the rule files its checkers use.
See [studies/README.md](studies/README.md) and the [template](studies/_template/).

## Requirements and cost

- Node 22+ and git; no dependencies.
- Claude Code (`claude`) logged in; each session is billed like any other Claude Code use.
  Headless sessions use the subscription's usage window faster than interactive ones, so budget for that.
- Optional, for local models: [pi](https://github.com/earendil-works/pi-coding-agent) or the [Codex CLI](https://github.com/openai/codex), and a model server such as Ollama; a study names them in `models` (see [studies/README.md](studies/README.md)).
  The feedback loop runs in pi through an extension and in Codex through its hooks, both calling the same codemyrules scripts as the Claude Code hooks.
- `npm test` runs the harness against a fake `claude` and costs nothing.

## Related work

Research on agent context files, without rules or hooks:
- [Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?](https://arxiv.org/abs/2602.11988): context files barely change success and cost 20% and more.
- [Do Context Files Help Coding Agents? A Two-Agent Ablation Study on Real Repositories](https://arxiv.org/abs/2607.27250) ([code](https://github.com/codeprakhar25/context-files-coding-agents)): mainly efficiency effects.
- [Instruction Adherence in Coding Agent Configuration Files: A Factorial Study of Four File-Structure Variables](https://arxiv.org/abs/2605.10039).
- [Agent READMEs: An Empirical Study of Context Files for Agentic Coding](https://arxiv.org/abs/2511.12884).

Related benchmarks and tools:
- [mdarena](https://github.com/HudsonGri/mdarena): benchmarks `CLAUDE.md` variants against a repository's own merged pull requests.
- [claude-code-token-efficiency-benchmark](https://github.com/m-peker/claude-code-token-efficiency-benchmark): 460 headless runs over 16 Claude Code configurations.
- [twaldin/harness](https://github.com/twaldin/harness): a headless execution wrapper for CLI agents.

None of these compares where a rule lives, with rule compliance and fix-round cost as the measures.

## Limits

- Five public projects, 2 to 40 conventions and 2 to 4 tasks per project, with 8 runs per setup, model and task in most studies and a wide spread.
- The tasks are designed so that copying nearby code breaks a rule, so break rates are an upper bound for everyday work.
- The review-fix round is idealised: one precise prompt, no human time, no CI round trip.
- Rule breaks are counted with the study's own checkers on added lines, so a checker's blind spots are the study's blind spots.
  Plans 6 and 7 measure the checkers' precision and recall against hand labels in their results files.

## License

- Code is under the [MIT license](LICENSE): the harness in `bench/`, the study setups (`study.json`, `arms/`, `rules/`, checkers), `skill-eval/` and the scripts in `paper/`.
- Results and text are under [CC BY 4.0](LICENSE-CC-BY-4.0): everything in `studies/*/results/`, the result and plan documents in `studies/*.md`, and the paper source in `paper/`.
  If you reuse them, cite the paper.
- The studied projects keep their own licenses.
  `prepare` clones them from their public repositories, and the diffs in the results contain parts of their code.
- The n8n diffs in `studies/n8n-conventions/results/` and `studies/n8n-feedback/results*/` are not under CC BY 4.0: they are modified n8n code under n8n's Sustainable Use License ([studies/n8n-conventions/N8N-LICENSE.md](studies/n8n-conventions/N8N-LICENSE.md)).
