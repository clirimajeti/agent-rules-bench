#!/usr/bin/env bash
# Puts codemyrules 0.8.0, the version of Plan 7, into the cache folder. CODEMYRULES_REPO: a clone of the codemyrules repository.
set -euo pipefail
REPO="${CODEMYRULES_REPO:-$HOME/dev_private/tools/skills/codemyrules}"
DEST="${CODEMYRULES_PINNED:-$HOME/.cache/agent-rules-bench/codemyrules-0.8.0}"
[ ! -e "$DEST" ] || { echo "$DEST exists, kept as it is"; exit 0; }
mkdir -p "$DEST/.bin"
git -C "$REPO" archive db8352b | tar x -C "$DEST"
chmod +x "$DEST/skills/codemyrules/scripts/cli.mjs"
ln -s ../skills/codemyrules/scripts/cli.mjs "$DEST/.bin/codemyrules"
echo "codemyrules 0.8.0 at $DEST"
