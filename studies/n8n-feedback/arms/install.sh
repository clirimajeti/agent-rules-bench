#!/usr/bin/env bash
# Every arm: n8n installed in the copy, so that the agent can lint the way it normally does (`pnpm lint`, `pnpm exec
# eslint`, `pnpm typecheck`, `pnpm test`). Frozen lockfile, no install scripts, except sqlite3: n8n's tests use SQLite, and
# its native part is built only by its own install script. Then lint-build.sh builds what lint and packages/cli need.
# pnpm must be the version n8n pins (12.4.2), first on PATH: README, "Run it". BENCH_NO_INSTALL=1 skips it (arms.test.mjs).
set -euo pipefail
[ "${BENCH_NO_INSTALL:-}" = 1 ] && exit 0
V=$(pnpm -v)
[ "$V" = 12.4.2 ] || { echo "pnpm $V on PATH, n8n pins 12.4.2" >&2; exit 1; }
pnpm install --frozen-lockfile --ignore-scripts --reporter=silent
pnpm rebuild sqlite3 > /dev/null
bash "$(dirname "$0")/lint-build.sh"
