#!/usr/bin/env bash
# prose: n8n as its maintainers ship it, the arm of Plan 7, with the lint bullet of AGENTS.md beginning "When you have
# finished your changes" instead of "Before committing" (lint-doc.sh), as in every arm.
set -euo pipefail
bash "$BENCH_STUDY_DIR/../n8n-conventions/arms/prose.sh"
bash "$BENCH_STUDY_DIR/arms/lint-doc.sh" finish
bash "$BENCH_STUDY_DIR/arms/install.sh"
