// Plan 8 analysis on fake runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, ARMS, MODELS, lintUse, problems, strata } from '../plan8.mjs';

const study = { repeats: 4, tasks: ['T1', 'T2', 'T3', 'T4'].map((id) => ({ id })) };
// violating runs per cell of 4
const BROKEN = { prose: 3, rules_nohook: 1, rules_hook: 0, prose_nolintdoc: 3, rules_nohook_nolintdoc: 2 };
const fake = (broken = BROKEN) => ARMS.flatMap((arm) => MODELS.flatMap((model) => study.tasks.flatMap(({ id: task }) => [1, 2, 3, 4].map((rep) => {
  const bad = rep <= broken[arm];
  return {
    id: `${arm}-${model}-${task}-${rep}`, arm, model, task, rep, ok: true, capped: false, taskCost: 1 + rep / 100, fixCost: bad ? 0.5 : 0, turns: 10, changedFiles: 2, hookCatches: 0, ignoredCatches: 0,
    reviews: 0, breaksAfterTask: bad ? 1 : 0, breaksFinal: 0, breaksAfterTaskAt: bad ? [{ ruleId: 'local/no-as-cast', file: 'x.ts', line: 1 }] : [],
    modelIds: [model], versions: { harness: 'h', agent: { claude: 'c' } },
  };
}))));

test('H19, H20 and H21 test the right arms, in the right direction', () => {
  const md = analyse(fake(), study);
  assert.match(md, /\| H19 \| prose 24\/32 .*\| rules_nohook 8\/32 .*\| yes \|/);
  assert.match(md, /\| H20 \| prose_nolintdoc 24\/32 .*\| rules_nohook_nolintdoc 16\/32 .*\|/);
  assert.match(md, /\| H21 \| rules_nohook 8\/32 .*\| rules_hook 0\/32 .*\| yes \|/);
  assert.ok(!md.includes('Check first'));
  assert.match(analyse(fake({ ...BROKEN, prose_nolintdoc: 0, rules_nohook_nolintdoc: 2 }), study), /\| H20 \| prose_nolintdoc 0\/32 .*\| rules_nohook_nolintdoc 16\/32 .*\| 1\.000 \| 1\.000 \| no \|/);
});

test('a linter error alone is not a violation', () => {
  const runs = fake();
  runs[0].breaksAfterTaskAt = [{ ruleId: 'eslint', file: 'x.ts', line: 1 }];
  assert.equal(strata(runs, 'prose', 'rules_hook').reduce((a, s) => a + s.x1, 0), 23);
});

test('missing runs, failed runs, runs without code and mixed versions are named', () => {
  const runs = fake();
  runs[0].ok = false;
  runs[4].changedFiles = 0;
  runs[1].versions = { harness: 'h', agent: { claude: 'other' } };
  const p = problems(runs, study).join('\n');
  for (const re of [/session failed: prose-sonnet-T1-1/, /changed no file: prose-sonnet-T2-1/, /prose, sonnet, T1: 3 of 4/, /prose, sonnet, T2: 3 of 4/, /More than one version/]) assert.match(p, re);
});

test('lint use: Bash calls that lint, and whether a result named one of the six rules', () => {
  const use = (id, command) => ({ message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
  const result = (id, text) => ({ message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text }] }] } });
  assert.deepEqual(lintUse([use('a', 'cd packages/cli && pnpm lint'), result('a', 'error  n8n-conventions/no-as-cast'), use('b', 'git status'), result('b', 'n8n-conventions/x')]), { lint: 1, sawRule: true });
  assert.deepEqual(lintUse([use('a', 'pnpm exec eslint src/x.ts'), result('a', 'no problems')]), { lint: 1, sawRule: false });
  assert.deepEqual(lintUse([]), { lint: 0, sawRule: false });
  const refused = (id, t) => ({ message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: true, content: t }] } });
  assert.deepEqual(lintUse([use('a', 'cd packages/cli && pnpm lint'), refused('a', 'This command requires approval')]), { lint: 0, sawRule: false });
  assert.deepEqual(lintUse([use('a', 'pnpm lint'), refused('a', 'Exit code 1\nn8n-conventions/no-as-cast')]), { lint: 1, sawRule: true });
  assert.deepEqual(lintUse([use('a', 'grep -c x eslint-conventions-suppressions.json'), result('a', '3')]), { lint: 0, sawRule: false });
});

test('a run that changed no file is not a clean run', () => {
  const runs = fake();
  const clean = runs.find((r) => r.arm === 'rules_hook');
  clean.changedFiles = 0;
  const s = strata(runs, 'rules_nohook', 'rules_hook').find((x) => x.model === clean.model && x.task === clean.task);
  assert.equal(s.n2, 3);
});
