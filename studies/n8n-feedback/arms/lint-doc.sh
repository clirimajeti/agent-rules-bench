#!/usr/bin/env bash
# n8n's AGENTS.md bullet that tells the agent to lint its changed files ("Verify changes"). It begins "Before
# committing", and the agent of a task does not commit, so the agent could read it as "not now".
#   lint-doc.sh finish   every arm: the bullet begins "When you have finished your changes" instead; the rest of it,
#                        n8n's own words, is unchanged;
#   lint-doc.sh remove   the _nolintdoc arms: no bullet, so the agent lints only when it chooses to.
set -euo pipefail
node --input-type=module -e '
  import fs from "node:fs";
  const mode = process.argv[1];
  const rest = " run formatting and lint checks on changed files. Use\n  the package'"'"'s configured tools through `pnpm exec` with explicit file paths.\n  Do not append file paths to `pnpm lint`; package scripts can still check\n  the whole package.\n";
  const before = `- Before committing,${rest}`, finished = `- When you have finished your changes,${rest}`;
  const text = fs.readFileSync("AGENTS.md", "utf8");
  const from = mode === "finish" ? before : text.includes(finished) ? finished : before;
  if (!["finish", "remove"].includes(mode)) { console.error("lint-doc: mode must be finish or remove"); process.exit(1); }
  if (text.split(from).length !== 2) { console.error(`lint-doc ${mode}: expected the lint bullet once in AGENTS.md`); process.exit(1); }
  fs.writeFileSync("AGENTS.md", text.replace(from, mode === "finish" ? finished : ""));
' -- "${1:-}"
