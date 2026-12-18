#!/usr/bin/env bash
# rules_pointers: rules_nohook, plus a section at the end of the root AGENTS.md that names the six ESLint rules and
# nothing more, as a team lists its lint rules. The names say what a rule is about, but no rule text is added. No hook.
set -euo pipefail
bash "$BENCH_STUDY_DIR/arms/rules_nohook.sh"
CONV="$(cd "$BENCH_STUDY_DIR/../n8n-conventions" && pwd)"
node --input-type=module -e '
  import fs from "node:fs";
  const { conventions } = await import(process.argv[1]);
  const names = conventions.map((c) => `- \`n8n-conventions/${c.id}\``).join("\n");
  fs.appendFileSync("AGENTS.md", `\n## Lint rules\n\nESLint checks these project rules:\n\n${names}\n`);
' "$CONV/plugin/conventions.mjs"
