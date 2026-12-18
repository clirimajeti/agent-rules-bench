// The arms on n8n's real instruction files (N8N_SRC: a checkout at the pinned commit), and the review hook on its own.
//   N8N_SRC=<checkout> node --test studies/n8n-feedback/arms.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStudy } from '../../bench/config.mjs';
import { conventions } from '../n8n-conventions/plugin/conventions.mjs';
import { PACKAGES, config, local, withConventions } from './arms/rules-in-lint.mjs';

const studyDir = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.env.N8N_SRC;
const skip = !SRC && 'N8N_SRC not set';
const FILES = ['.gitignore', 'AGENTS.md', 'CLAUDE.md', 'packages/frontend/AGENTS.md', 'packages/frontend/CLAUDE.md', 'packages/nodes-base/AGENTS.md', 'packages/nodes-base/CLAUDE.md'];
const CODE = 'packages/cli/src/x.ts';
const run = (cmd, args, cwd, env = {}) => execFileSync(cmd, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8' });
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const commit = (dir) => { run('git', ['add', '-A'], dir); run('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x', '--allow-empty'], dir); };

function repo(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'n8n-arm-')));
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  run('git', ['init', '-q'], dir);
  commit(dir);
  return dir;
}
// as prepare does: run the setup script, then commit
function arm(id) {
  const dir = repo({ ...Object.fromEntries(FILES.map((f) => [f, read(SRC, f)])), [CODE]: 'export const a = (b: unknown) => b as string;\n' });
  run('bash', [path.join(studyDir, 'arms', `${id}.sh`)], dir, { BENCH_STUDY_DIR: studyDir, BENCH_COPY: dir, BENCH_ARM: id, BENCH_NO_INSTALL: '1' }); // the install and the lint part: the end-to-end check in the README
  commit(dir);
  return dir;
}
const docs = (dir) => FILES.map((f) => read(dir, f)).join('\0');

test('each rule lives in one place: prose keeps the instruction files as shipped but the lint bullet; rules_nohook and rules_hook remove the rule blocks and add no pointer', { skip }, () => {
  const shipped = docs(SRC).replace('- Before committing, run formatting', '- When you have finished your changes, run formatting');
  assert.notEqual(shipped, docs(SRC));
  assert.equal(docs(arm('prose')), shipped);
  const nohook = arm('rules_nohook'), hook = arm('rules_hook');
  for (const c of conventions) for (const s of c.sources) for (const dir of [nohook, hook]) assert.ok(!read(dir, s.file).includes(s.block), c.id);
  assert.doesNotMatch(read(nohook, 'AGENTS.md'), /Enforced conventions/);
  assert.equal(docs(hook), docs(nohook), 'rules_hook: the instruction files of rules_nohook');
  assert.match(read(nohook, 'AGENTS.md'), /- When you have finished your changes, run formatting/);
  assert.ok(!fs.existsSync(path.join(nohook, '.claude')), 'rules_nohook: no hook');
  const pointers = arm('rules_pointers');
  const names = conventions.map((c) => `- \`n8n-conventions/${c.id}\``).join('\n');
  assert.equal(docs(pointers), docs(nohook).replace(read(nohook, 'AGENTS.md'), `${read(nohook, 'AGENTS.md')}\n## Lint rules\n\nESLint checks these project rules:\n\n${names}\n`), 'rules_pointers: rules_nohook and the rule names, nothing more');
  for (const c of conventions) for (const s of c.sources) assert.ok(!read(pointers, s.file).includes(s.block), c.id);
  assert.ok(!fs.existsSync(path.join(pointers, '.claude')), 'rules_pointers: no hook');
});

test('rules_nohook: each convention lands in the lint of the packages its files are in, tests left out', () => {
  assert.equal(local('packages/cli/src/**/*.ts', 'packages/cli'), 'src/**/*.ts');
  assert.equal(local('packages/**/*.ts', 'packages/@n8n/db'), '**/*.ts');
  assert.equal(local('packages/cli/src/**/*.ts', 'packages/nodes-base'), null);
  const rules = (dir) => [...config(PACKAGES.find((p) => p.dir === dir)).matchAll(/'n8n-conventions\/([a-z-]+)': 'error'/g)].map((m) => m[1]).sort();
  assert.deepEqual(rules('packages/cli'), ['no-as-cast', 'no-manager-in-business-logic', 'repositories-compose', 'shared-helpers']);
  assert.deepEqual(rules('packages/@n8n/db'), ['repositories-compose']);
  assert.deepEqual(rules('packages/nodes-base'), ['no-any-in-nodes', 'no-as-cast', 'node-errors', 'repositories-compose', 'shared-helpers']);
  assert.match(config(PACKAGES[0]), /"\*\*\/\*\.test\.ts"/);
  assert.match(config(PACKAGES[0]), /projectService: false/);
});

test('rules_hook gets the loop of Plan 7, pinned, and it reports a violation', { skip }, () => {
  const a = arm('rules_hook');
  const D = '.claude/codemyrules';
  for (const f of ['loop.json', 'eslint.config.mjs', 'plugin/index.js', 'plugin/conventions.mjs']) assert.ok(fs.existsSync(path.join(a, D, f)), f);
  assert.equal(JSON.parse(read(a, `${D}/pin.json`)).version, '0.8.0');
  // the installed hook itself, as Claude Code calls it after an edit
  const cmd = JSON.parse(read(a, '.claude/settings.local.json')).hooks.PostToolUse.find((h) => /Edit/.test(h.matcher)).hooks[0].command;
  const file = path.join(a, CODE);
  fs.appendFileSync(file, 'export const c = (b: unknown) => b as number;\n');
  const input = JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 's', cwd: a, tool_name: 'Edit', tool_input: { file_path: file, old_string: '', new_string: 'b as number' } });
  const r = spawnSync('bash', ['-c', cmd], { cwd: a, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: a }, input });
  assert.match(`${r.stdout}${r.stderr}`, /type casting with `as`/);
});

test('the reset between runs keeps the hook of rules_hook', { skip }, () => {
  const keep = loadStudy(path.join(studyDir, 'study.json')).cleanRun.keep.flatMap((k) => ['-e', k]);
  const dir = arm('rules_hook'); // node_modules is kept as well: study.json
  const before = read(dir, '.claude/settings.local.json');
  run('git', ['reset', '-q', '--hard'], dir);
  run('git', ['clean', '-qfdx', ...keep], dir);
  assert.equal(read(dir, '.claude/settings.local.json'), before);
  assert.ok(fs.existsSync(path.join(dir, '.claude/codemyrules/node_modules/eslint/bin/eslint.js')));
  assert.equal(run('git', ['status', '--porcelain'], dir), '', 'starts with no changes');
});

test('tasks, models and commit are those of Plan 7, except that the prompts no longer forbid running anything, forbid questions, T2 is new and the turn cap is 100; the pilot differs only in size and results folder', () => {
  const [s, p7, pilot] = ['study.json', '../n8n-conventions/study.json', 'study.pilot.json'].map((f) => JSON.parse(read(studyDir, f)));
  const lintOk = (x) => JSON.parse(JSON.stringify(x).replaceAll(' Do not run tests, lint or the app.', ''));
  for (const k of ['repo', 'models', 'designRules']) assert.deepEqual(s[k], p7[k], k);
  assert.equal(s.maxTurns, 100);
  const notT2 = (ts) => ts.filter((t) => t.id !== 'T2');
  const noAsk = (ts) => ts.map((t) => { assert.ok(t.prompt.endsWith(' Do not ask questions: if something is unclear, make a reasonable assumption and finish the task.'), t.id); return { ...t, prompt: t.prompt.replace(' Do not ask questions: if something is unclear, make a reasonable assumption and finish the task.', '') }; });
  assert.deepEqual(noAsk(notT2(s.tasks)), notT2(lintOk(p7.tasks)));
  assert.deepEqual(s.tasks.map((t) => t.id), ['T1', 'T2', 'T3', 'T4']);
  const t2 = s.tasks.find((t) => t.id === 'T2').prompt;
  assert.match(t2, /^In n8n, build on favorites: .*history and restore an earlier version\. .*favorites store need for this\. Do not ask questions/);
  for (const w of ['repositor', 'transaction', 'error', 'any', 'cast', 'helper', 'manager']) assert.ok(!t2.toLowerCase().includes(w), w);
  assert.equal(s.fix.prompt, lintOk(p7.fix).prompt);
  assert.ok(!JSON.stringify(s).includes('Do not run'));
  assert.ok(['node_modules', '.turbo'].every((k) => s.cleanRun.keep.includes(k)));
  const same = (x) => ({ ...x, description: 0, repeats: 0, results: 0 });
  assert.deepEqual(same(pilot), same(s));
  assert.equal(pilot.results, 'results-pilot');
});

test('rules_nohook: a package\'s own eslint.config.mjs gets the six rules after its own config', () => {
  const out = withConventions("import { defineConfig } from 'eslint/config';\nexport default defineConfig(\n\tbase,\n);\n");
  assert.match(out, /const n8nConfig = defineConfig\(/);
  assert.match(out, /import \{ conventionRules \} from '\.\/eslint\.conventions\.config\.mjs';/);
  assert.match(out, /export default \[\.\.\.n8nConfig, \.\.\.conventionRules\];/);
  assert.throws(() => withConventions('export default [];'), /once/);
});
