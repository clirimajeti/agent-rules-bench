#!/usr/bin/env bash
# prose_nolintdoc: prose, without the AGENTS.md bullet that tells the agent to lint (lint-doc.sh remove).
set -euo pipefail
bash "$BENCH_STUDY_DIR/arms/prose.sh"
bash "$BENCH_STUDY_DIR/arms/lint-doc.sh" remove
