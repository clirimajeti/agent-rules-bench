#!/usr/bin/env bash
# rules_hook: rules_nohook (the six rules only in n8n's lint, no word about them in any instruction file), plus the lint
# loop of Plan 7 (codemyrules 0.8.0), which lints after each edit with the same six rules. No pointers: Plan 7 tested them.
set -euo pipefail
bash "$BENCH_STUDY_DIR/arms/rules_nohook.sh"
. "$BENCH_STUDY_DIR/arms/pin.sh"
D=.claude/codemyrules
mkdir -p $D/plugin
cp "$CONV/eslint.config.mjs" $D/eslint.config.mjs
cp "$CONV/plugin/index.js" "$CONV/plugin/conventions.mjs" $D/plugin/
ln -s "$CONV/node_modules" $D/node_modules
node "$CODEMYRULES/skills/codemyrules/scripts/install.mjs" "$BENCH_COPY" --config "$CONV/arms/loop.json" --harness claude --apply > /dev/null
check_pin
