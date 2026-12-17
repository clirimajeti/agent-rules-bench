// How long one lint check of the feedback loop takes: the loop's own ESLint command, one process per file, as after an edit.
// Files: every existing file that a run of the rules arm changed, at the pinned commit. Read-only; writes studies/lint-time.json.
// Usage: node bench/lint-time.mjs   (needs the prepared work folders of both studies)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStudy } from './config.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPEATS = 3;

export const changedFiles = (patch) => [...patch.matchAll(/^diff --git a\/(.+?) b\//gm)].map((m) => m[1]);
export const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.ceil(q * xs.length) - 1];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = { measured: new Date().toISOString().slice(0, 10), machine: `${os.cpus()[0].model}, Node ${process.version}`, repeats: REPEATS, studies: {} };
  for (const name of ['formbricks-conventions', 'n8n-conventions']) {
    const study = loadStudy(path.join(root, 'studies', name, 'study.json'));
    const copy = path.join(study.workdir, 'rules');
    const { linters: [lint] } = JSON.parse(fs.readFileSync(path.join(copy, '.claude/codemyrules/loop.json'), 'utf8'));
    const files = [...new Set(fs.readdirSync(study.resultsDir).filter((d) => d.startsWith('rules-')).flatMap((d) => {
      const p = path.join(study.resultsDir, d, 'diff.patch');
      return fs.existsSync(p) ? changedFiles(fs.readFileSync(p, 'utf8')) : [];
    }))].filter((f) => lint.extensions.includes(path.extname(f)) && fs.existsSync(path.join(copy, f))).sort();
    const run = (f) => {
      const [cmd, ...args] = lint.command.flatMap((a) => (a === '{files}' ? [f] : [a]));
      const t = performance.now();
      const r = spawnSync(cmd, args, { cwd: copy, encoding: 'utf8', maxBuffer: 1 << 28 });
      const ms = performance.now() - t;
      if (r.status > 1 || r.status === null) throw new Error(`${name} ${f}: ${r.stderr}`);
      return ms;
    };
    run(files[0]); // warm the file cache, not counted
    const perFile = files.map((f) => quantile(Array.from({ length: REPEATS }, () => run(f)), 0.5));
    out.studies[name] = { files: files.length, medianMs: Math.round(quantile(perFile, 0.5)), p95Ms: Math.round(quantile(perFile, 0.95)), maxMs: Math.round(Math.max(...perFile)) };
  }
  fs.writeFileSync(path.join(root, 'studies', 'lint-time.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify(out, null, 2));
}
