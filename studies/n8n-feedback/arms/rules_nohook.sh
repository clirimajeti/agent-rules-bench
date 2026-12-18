#!/usr/bin/env bash
# rules_nohook: the rule blocks removed as in rules, but no pointers and no hook. The six rules go into n8n's normal
# lint instead (rules-in-lint.mjs), and the agent lints when it chooses to, as it normally does.
set -euo pipefail
CONV="$(cd "$BENCH_STUDY_DIR/../n8n-conventions" && pwd)"
node --input-type=module -e '
  import fs from "node:fs";
  const { conventions } = await import(process.argv[1]);
  for (const c of conventions) for (const s of c.sources) {
    const text = fs.readFileSync(s.file, "utf8");
    const parts = text.split(`\n${s.block}\n`);
    if (parts.length !== 2) { console.error(`${c.id}: expected its block once in ${s.file}, found ${parts.length - 1}`); process.exit(1); }
    fs.writeFileSync(s.file, parts.join("\n"));
  }
' "$CONV/plugin/conventions.mjs"
bash "$BENCH_STUDY_DIR/arms/lint-doc.sh" finish
bash "$BENCH_STUDY_DIR/arms/install.sh"
[ "${BENCH_NO_INSTALL:-}" = 1 ] && exit 0 # arms.test.mjs: no n8n install, so no lint to add the rules to
node "$BENCH_STUDY_DIR/arms/rules-in-lint.mjs" "$CONV"
