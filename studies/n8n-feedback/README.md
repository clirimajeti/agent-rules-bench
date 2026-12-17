# n8n-feedback

Plan 8, [plan-8.md](../plan-8.md) (draft, not registered, no run done).
Is the gain of Plan 7 the lint rule, or any feedback?

The project, tasks, conventions, checkers and verify steps are those of [n8n-conventions](../n8n-conventions/README.md), used from that folder and not copied.

- `prose`: n8n as its maintainers ship it (Plan 7).
- `prose_review`: the same, plus a Stop hook that asks the agent once to review its change against the written rules ([review-hook.mjs](review-hook.mjs)).
- `prose_lint`: the same, plus the lint rules and the feedback loop of Plan 7.
- `rules`: the rule blocks removed, the lint rules with the loop, two pointers (Plan 7).

The requirement checklists for the hand check are in [checklists.md](checklists.md).

## Run it

```bash
(cd studies/n8n-conventions && npm ci --ignore-scripts)   # ESLint and parsers for the checkers
bash studies/n8n-feedback/get-codemyrules.sh              # codemyrules 0.8.0, the loop of Plan 7
N8N_SRC=<n8n checkout at the pinned commit> node --test studies/n8n-feedback/arms.test.mjs

export CLAUDE_CODE_OAUTH_TOKEN=...                        # from `claude setup-token`; every session starts with an empty config folder
export DISABLE_AUTOUPDATER=1
export BENCH_CLAUDE=<path of one fixed Claude Code version>

node bench/bench.mjs prepare studies/n8n-feedback/study.pilot.json
node bench/bench.mjs run     studies/n8n-feedback/study.pilot.json   # 32 runs, into results-pilot/
node bench/plan8.mjs --study studies/n8n-feedback/study.pilot.json --out studies/n8n-feedback/results-pilot/analysis.md
```

After the registration, the same commands with `study.json` (384 runs, into `results/`).

## Hand labels (three raters)

```bash
node bench/plan8-prepare.mjs     # after the real runs: studies/plan-8-labels/ and the key in ~/.cache/agent-rules-bench/
```

- Send `rater-2.html` and `rater-3.html` to the two outside raters; the author uses `rater-1.html`. Each page opens in a browser without the repo and keeps the answers in that browser.
- First, each outside rater fills `practice.html` (4 diffs of Plan 7) together with the author.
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
