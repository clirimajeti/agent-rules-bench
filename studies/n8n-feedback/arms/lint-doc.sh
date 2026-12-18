#!/usr/bin/env bash
# n8n's AGENTS.md bullet that tells the agent to lint its changed files ("Verify changes"). It begins "Before
# committing", and the agent of a task does not commit, so the agent could read it as "not now". In every arm the
# bullet begins "When you have finished your changes" instead; the rest of it, n8n's own words, is unchanged.
set -euo pipefail
node --input-type=module -e '
  import fs from "node:fs";
  const rest = " run formatting and lint checks on changed files. Use\n  the package'"'"'s configured tools through `pnpm exec` with explicit file paths.\n  Do not append file paths to `pnpm lint`; package scripts can still check\n  the whole package.\n";
  const before = `- Before committing,${rest}`, finished = `- When you have finished your changes,${rest}`;
  const text = fs.readFileSync("AGENTS.md", "utf8");
  if (text.split(before).length !== 2) { console.error("lint-doc: expected the lint bullet once in AGENTS.md"); process.exit(1); }
  fs.writeFileSync("AGENTS.md", text.replace(before, finished));
'
