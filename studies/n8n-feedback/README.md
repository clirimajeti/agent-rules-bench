# n8n-feedback

Plan 8, [plan-8.md](../plan-8.md) (registered on OSF: https://osf.io/w5q4k).
Rules in prose or only in lint, and what makes the agent run the lint. Each rule lives in one place only.

The project, tasks, conventions, checkers and verify steps are those of [n8n-conventions](../n8n-conventions/README.md), used from that folder and not copied.

- `prose`: n8n as its maintainers ship it (Plan 7).
- `rules_nohook`: the rule blocks removed, no pointers, no hook; the rules are in n8n's own lint, with the violations n8n already has suppressed ([arms/rules-in-lint.mjs](arms/rules-in-lint.mjs)). The agent lints when it chooses.
- `rules_pointers`: `rules_nohook` plus a section at the end of AGENTS.md that names the six ESLint rules, no rule text, no hook ([arms/rules_pointers.sh](arms/rules_pointers.sh)).
- `rules_hook`: `rules_nohook` plus the lint loop of Plan 7 ([arms/rules_hook.sh](arms/rules_hook.sh)).

In every arm, n8n's AGENTS.md bullet that tells the agent to lint begins "When you have finished your changes" instead of "Before committing" ([arms/lint-doc.sh](arms/lint-doc.sh)).

Every arm has n8n installed and built in its copy ([arms/install.sh](arms/install.sh), [arms/lint-build.sh](arms/lint-build.sh)), and no prompt tells the agent what not to run.
The agent may run n8n's lint, typecheck, build, test and format scripts and read-only commands (`allowedTools` in the study), all in Claude Code's sandbox (`sandbox`).

The requirement checklists for the hand check are in [checklists.md](checklists.md).

## Run it

```bash
(cd studies/n8n-conventions && npm ci --ignore-scripts)   # ESLint and parsers for the checkers
bash studies/n8n-feedback/get-codemyrules.sh              # codemyrules 0.8.0, the loop of Plan 7
npm i --prefix ~/.cache/agent-rules-bench/pnpm-12.4.2 pnpm@12.4.2   # the pnpm that n8n pins
export PATH=~/.cache/agent-rules-bench/pnpm-12.4.2/node_modules/.bin:$PATH   # for prepare and run: the install, the reset and the agent's `pnpm lint`
N8N_SRC=<n8n checkout at the pinned commit> node --test studies/n8n-feedback/arms.test.mjs

export CLAUDE_CODE_OAUTH_TOKEN=...                        # from `claude setup-token`; every session starts with an empty config folder
export DISABLE_AUTOUPDATER=1
export BENCH_CLAUDE=<path of one fixed Claude Code version>

node bench/bench.mjs prepare studies/n8n-feedback/study.pilot.json
node bench/bench.mjs run     studies/n8n-feedback/study.pilot.json   # 40 runs, into results-pilot/
node bench/plan8.mjs --study studies/n8n-feedback/study.pilot.json --out studies/n8n-feedback/results-pilot/analysis.md
```

After the registration, the same commands with `study.json` (384 runs, into `results/`).

- `prepare` installs n8n in each of the five copies (about 3 GB each, from one pnpm store) and, for `rules_nohook`, records the old violations; it takes a few minutes per copy.
- The reset before each run keeps `node_modules` and `.turbo`, and rebuilds n8n's lint configs from turbo's cache ([arms/lint-build.sh](arms/lint-build.sh)).

## Hand labels (three raters)

```bash
node bench/plan8-prepare.mjs     # after the real runs: studies/plan-8-labels/ and the key in ~/.cache/agent-rules-bench/
```

- Send `rater-2.html` and `rater-3.html` to the two outside raters; the author uses `rater-1.html`. Each page opens in a browser without the repo and keeps the answers in that browser.
- First, each outside rater fills `practice.html` (3 diffs of Plan 7, one of T1, T3 and T4) together with the author.
- Each rater sends back `labels-rater-<n>.csv`; put the three files into `studies/plan-8-labels/`.
- The findings: `node bench/label-server.mjs --dir studies/plan-8-labels` (author only).
- When all three sheets are back, move the key to `studies/plan-8-labels/key.json` and run `node bench/plan8.mjs`.

- The copies are in `/Users/Shared/clirimajeti-bench/n8n-feedback`, outside the home folder: Claude Code loads `.claude/CLAUDE.md` from every folder above a session, so copies in the home folder can get the experimenter's own file.
- Each run folder keeps the config folder and home of its sessions (`*.claude/`, `*.home/`). Git ignores them, since they can hold account data.
- Before results are published: `node studies/n8n-conventions/check-ee.mjs studies/n8n-feedback/results` must print nothing.

## License

n8n is under the Sustainable Use License, and so are the diffs in `results*/*/diff.patch`, which are modified n8n code.
A copy of the license is in [N8N-LICENSE.md](../n8n-conventions/N8N-LICENSE.md).
The study is non-commercial research, published free of charge.
