#!/usr/bin/env bash
# rules: the arm of Plan 7 (rule blocks removed, lint rules with the loop, two pointers), with the loop's version pinned.
set -euo pipefail
. "$BENCH_STUDY_DIR/arms/pin.sh"
BENCH_STUDY_DIR="$CONV" bash "$CONV/arms/rules.sh"
check_pin
bash "$BENCH_STUDY_DIR/arms/install.sh"
