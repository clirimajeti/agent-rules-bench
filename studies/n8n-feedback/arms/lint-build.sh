#!/usr/bin/env bash
# cleanRun.beforeRun: the reset removes ignored files except node_modules, so the built lint configs go with it.
# turbo restores them from its cache in node_modules (kept), in a few seconds and exactly as built.
set -euo pipefail
[ "${BENCH_NO_INSTALL:-}" = 1 ] && exit 0
pnpm turbo run build --filter=@n8n/oxlint-config... --filter=@n8n/eslint-config... --filter=@n8n/eslint-plugin-community-nodes... --output-logs=errors-only > /dev/null
