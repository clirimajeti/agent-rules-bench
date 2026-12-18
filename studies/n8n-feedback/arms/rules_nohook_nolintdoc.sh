#!/usr/bin/env bash
# rules_nohook_nolintdoc: rules_nohook, without the AGENTS.md bullet that tells the agent to lint (lint-doc.sh remove).
set -euo pipefail
bash "$BENCH_STUDY_DIR/arms/rules_nohook.sh"
bash "$BENCH_STUDY_DIR/arms/lint-doc.sh" remove
