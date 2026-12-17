// The arms on n8n's real instruction files (N8N_SRC: a checkout at the pinned commit), and the review hook on its own.
//   N8N_SRC=<checkout> node --test studies/n8n-feedback/arms.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REVIEW } from './review-hook.mjs';
import { loadStudy } from '../../bench/config.mjs';
import { conventions } from '../n8n-conventions/plugin/conventions.mjs';
import { PACKAGES, config, local } from './arms/rules-in-lint.mjs';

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

test('prose, prose_review and prose_lint keep every instruction file as shipped; rules and rules_nohook remove the blocks, and only rules adds pointers', { skip }, () => {
  for (const id of ['prose', 'prose_review', 'prose_lint']) assert.equal(docs(arm(id)), docs(SRC), id);
  const rules = arm('rules'), nohook = arm('rules_nohook');
  for (const c of conventions) for (const s of c.sources) for (const dir of [rules, nohook]) assert.ok(!read(dir, s.file).includes(s.block), c.id);
  assert.match(read(rules, 'AGENTS.md'), /## Enforced conventions/);
  assert.equal(docs(nohook), docs(rules).replace(/\n## Enforced conventions\n\n[\s\S]*?\n(?=\0)/, ''), 'rules_nohook: the docs of rules without the pointer section');
  assert.ok(!fs.existsSync(path.join(nohook, '.claude')), 'rules_nohook: no hook');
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

test('prose_lint and rules get the same loop: same files, hooks and pinned version, and it reports a violation', { skip }, () => {
  const a = arm('prose_lint'), b = arm('rules');
  const D = '.claude/codemyrules';
  for (const f of [...['loop.json', 'pin.json', 'eslint.config.mjs', 'plugin/index.js', 'plugin/conventions.mjs'].map((x) => `${D}/${x}`), '.claude/settings.local.json']) assert.equal(read(a, f).replaceAll(a, ''), read(b, f).replaceAll(b, ''), f); // the hooks name the copy's path
  assert.equal(JSON.parse(read(a, `${D}/pin.json`)).version, '0.8.0');
  // the installed hook itself, as Claude Code calls it after an edit
  const cmd = JSON.parse(read(a, '.claude/settings.local.json')).hooks.PostToolUse.find((h) => /Edit/.test(h.matcher)).hooks[0].command;
  const file = path.join(a, CODE);
  fs.appendFileSync(file, 'export const c = (b: unknown) => b as number;\n');
  const input = JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 's', cwd: a, tool_name: 'Edit', tool_input: { file_path: file, old_string: '', new_string: 'b as number' } });
  const r = spawnSync('bash', ['-c', cmd], { cwd: a, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: a }, input });
  assert.match(`${r.stdout}${r.stderr}`, /type casting with `as`/);
});

test('the reset between runs keeps the hooks of every arm', { skip }, () => {
  const keep = loadStudy(path.join(studyDir, 'study.json')).cleanRun.keep.flatMap((k) => ['-e', k]);
  for (const id of ['prose_review', 'prose_lint', 'rules']) { // node_modules is kept as well: study.json
    const dir = arm(id);
    const before = read(dir, '.claude/settings.local.json');
    run('git', ['reset', '-q', '--hard'], dir);
    run('git', ['clean', '-qfdx', ...keep], dir);
    assert.equal(read(dir, '.claude/settings.local.json'), before, id);
    assert.ok(fs.existsSync(path.join(dir, id === 'prose_review' ? '.claude/review/hook.mjs' : '.claude/codemyrules/node_modules/eslint/bin/eslint.js')), id);
    assert.equal(run('git', ['status', '--porcelain'], dir), '', `${id} starts with no changes`);
  }
});

test('the review hook asks once, in the task session, when something changed', () => {
  const dir = repo({ 'a.ts': '1\n' });
  const out = path.join(dir, '.git', 'task');
  const hook = (session, active) => {
    const r = spawnSync('node', [path.join(studyDir, 'review-hook.mjs')], { encoding: 'utf8', input: JSON.stringify({ session_id: 's1', cwd: dir, stop_hook_active: active }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir, BENCH_SESSION: session, BENCH_SESSION_OUT: out } });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  assert.equal(hook('task', false), '', 'nothing changed');
  fs.writeFileSync(path.join(dir, 'a.ts'), '2\n');
  assert.deepEqual(JSON.parse(hook('task', false)), { decision: 'block', reason: REVIEW });
  assert.equal(hook('task', true), '', 'the second stop goes through');
  assert.equal(hook('fix', false), '', 'no review in the review-fix session');
  assert.equal(fs.readFileSync(`${out}.review.jsonl`, 'utf8').trim().split('\n').length, 1);
});

test('the review text names no convention, and the plan has the same text', () => {
  for (const w of ['cast', ' as ', 'any type', 'repositor', 'manager', 'transaction', 'helper', 'NodeOperationError', 'isRecord']) assert.ok(!REVIEW.toLowerCase().includes(w.toLowerCase()), w);
  assert.ok(read(studyDir, '../plan-8.md').includes(`> ${REVIEW}`));
});

test('tasks, models and commit are those of Plan 7, except that the prompts allow lint and T2 is new; the pilot differs only in size and results folder', () => {
  const [s, p7, pilot] = ['study.json', '../n8n-conventions/study.json', 'study.pilot.json'].map((f) => JSON.parse(read(studyDir, f)));
  const lintOk = (x) => JSON.parse(JSON.stringify(x).replaceAll('Do not run tests, lint or the app.', 'Do not run tests or the app.'));
  for (const k of ['repo', 'models', 'maxTurns', 'designRules']) assert.deepEqual(s[k], p7[k], k);
  const notT2 = (ts) => ts.filter((t) => t.id !== 'T2');
  assert.deepEqual(notT2(s.tasks), notT2(lintOk(p7.tasks)));
  assert.deepEqual(s.tasks.map((t) => t.id), ['T1', 'T2', 'T3', 'T4']);
  const t2 = s.tasks.find((t) => t.id === 'T2').prompt;
  assert.match(t2, /^In packages\/cli, in favorites, .* Do not run tests or the app\.$/);
  for (const w of ['repositor', 'transaction', 'error', 'any', 'cast', 'helper', 'manager']) assert.ok(!t2.toLowerCase().includes(w), w);
  assert.equal(s.fix.prompt, lintOk(p7.fix).prompt);
  assert.ok(!JSON.stringify(s).includes('lint or the app'));
  assert.ok(['node_modules', '.turbo'].every((k) => s.cleanRun.keep.includes(k)));
  const same = (x) => ({ ...x, description: 0, repeats: 0, results: 0 });
  assert.deepEqual(same(pilot), same(s));
  assert.equal(pilot.results, 'results-pilot');
});
