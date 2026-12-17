#!/usr/bin/env bash
# prose: n8n as its maintainers ship it, the arm of Plan 7.
set -euo pipefail
bash "$BENCH_STUDY_DIR/../n8n-conventions/arms/prose.sh"
bash "$BENCH_STUDY_DIR/arms/install.sh"
