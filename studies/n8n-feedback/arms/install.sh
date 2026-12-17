#!/usr/bin/env bash
# Every arm: n8n installed in the copy, so that the agent can lint the way it normally does (`pnpm lint`, `pnpm exec
# eslint`). Frozen lockfile, no install scripts; then only the packages that n8n's lint configs load are built.
# pnpm must be the version n8n pins (12.4.2), first on PATH: README, "Run it". BENCH_NO_INSTALL=1 skips it (arms.test.mjs).
set -euo pipefail
[ "${BENCH_NO_INSTALL:-}" = 1 ] && exit 0
V=$(pnpm -v)
[ "$V" = 12.4.2 ] || { echo "pnpm $V on PATH, n8n pins 12.4.2" >&2; exit 1; }
pnpm install --frozen-lockfile --ignore-scripts --reporter=silent
pnpm turbo run build --filter=@n8n/oxlint-config... --filter=@n8n/eslint-config... --filter=@n8n/eslint-plugin-community-nodes... --output-logs=errors-only > /dev/null
