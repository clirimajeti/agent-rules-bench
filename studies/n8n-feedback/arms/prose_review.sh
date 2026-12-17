#!/usr/bin/env bash
# prose_review: n8n's instruction files unchanged, plus a Stop hook that asks the agent once to review its change
# against the project's written rules (review-hook.mjs).
set -euo pipefail
bash "$BENCH_STUDY_DIR/arms/prose.sh"
[ ! -e .claude/settings.local.json ] || { echo ".claude/settings.local.json exists already" >&2; exit 1; }
mkdir -p .claude/review
cp "$BENCH_STUDY_DIR/review-hook.mjs" .claude/review/hook.mjs
cat > .claude/settings.local.json <<'JSON'
{ "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/review/hook.mjs\"", "timeout": 30 } ] } ] } }
JSON
