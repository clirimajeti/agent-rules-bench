#!/usr/bin/env bash
# prose_lint: n8n's instruction files unchanged, plus the lint rules and the loop of the rules arm. No pointers: the prose is there.
# The install steps are those of n8n-conventions/arms/rules.sh; arms.test.mjs checks that both arms get the same loop.
set -euo pipefail
bash "$BENCH_STUDY_DIR/arms/prose.sh"
. "$BENCH_STUDY_DIR/arms/pin.sh"
D=.claude/codemyrules
mkdir -p $D/plugin
cp "$CONV/eslint.config.mjs" $D/eslint.config.mjs
cp "$CONV/plugin/index.js" "$CONV/plugin/conventions.mjs" $D/plugin/
ln -s "$CONV/node_modules" $D/node_modules
node "$CODEMYRULES/skills/codemyrules/scripts/install.mjs" "$BENCH_COPY" --config "$CONV/arms/loop.json" --harness claude --apply > /dev/null
check_pin
