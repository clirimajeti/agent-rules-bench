# Sourced by the arms with the lint loop: the loop of Plan 7, codemyrules 0.8.0 (commit db8352b), not the working copy.
# The installer copies the package that the `codemyrules` command on PATH belongs to, so the pinned one goes first on PATH.
# Create it once: bash studies/n8n-feedback/get-codemyrules.sh
export CODEMYRULES="${CODEMYRULES_PINNED:-$HOME/.cache/agent-rules-bench/codemyrules-0.8.0}"
[ -f "$CODEMYRULES/package.json" ] || { echo "missing $CODEMYRULES; run studies/n8n-feedback/get-codemyrules.sh" >&2; exit 1; }
V=$(node -p 'require(process.argv[1]).version' "$CODEMYRULES/package.json")
[ "$V" = 0.8.0 ] || { echo "$CODEMYRULES is codemyrules $V, expected 0.8.0" >&2; exit 1; }
export PATH="$CODEMYRULES/.bin:$PATH"
CONV="$(cd "$BENCH_STUDY_DIR/../n8n-conventions" && pwd)" # Plan 7's checkers, lint rules and arms, used unchanged
check_pin() {
  local p; p=$(node -p 'require(process.argv[1]).version' "$PWD/.claude/codemyrules/pin.json")
  [ "$p" = 0.8.0 ] || { echo "the loop was installed from codemyrules $p, expected 0.8.0" >&2; exit 1; }
}
