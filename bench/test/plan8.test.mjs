// Plan 8 analysis on fake runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, ARMS, MODELS, lintUse, problems, strata } from '../plan8.mjs';

const study = { repeats: 4, tasks: ['T1', 'T2', 'T3', 'T4'].map((id) => ({ id })) };
// violating runs per cell of 4
const BROKEN = { prose: 3, prose_review: 2, prose_lint: 0, rules: 0, rules_nohook: 1 };
const fake = (broken = BROKEN) => ARMS.flatMap((arm) => MODELS.flatMap((model) => study.tasks.flatMap(({ id: task }) => [1, 2, 3, 4].map((rep) => {
  const bad = rep <= broken[arm];
  return {
    id: `${arm}-${model}-${task}-${rep}`, arm, model, task, rep, ok: true, capped: false, taskCost: 1 + rep / 100, fixCost: bad ? 0.5 : 0, turns: 10, hookCatches: 0, ignoredCatches: 0,
    reviews: arm === 'prose_review' ? 1 : 0, breaksAfterTask: bad ? 1 : 0, breaksFinal: 0, breaksAfterTaskAt: bad ? [{ ruleId: 'local/no-as-cast', file: 'x.ts', line: 1 }] : [],
    modelIds: [model], versions: { harness: 'h', agent: { claude: 'c' } },
  };
}))));

test('H19, H20 and H21 test the right arms, in the right direction', () => {
  const md = analyse(fake(), study);
  assert.match(md, /\| H21 \| prose 24\/32 .*\| rules_nohook 8\/32 .*\| yes \|/);
  assert.match(md, /\| H19 \| prose 24\/32 .*\| prose_lint 0\/32 .*\| <0\.001 \| <0\.001 \| yes \|/);
  assert.match(md, /\| H20 \| prose_review 16\/32 .*\| prose_lint 0\/32 .*\| yes \|/);
  assert.ok(!md.includes('Check first'));
  assert.match(analyse(fake({ ...BROKEN, prose_review: 0, prose_lint: 2 }), study), /\| H20 \| prose_review 0\/32 .*\| prose_lint 16\/32 .*\| 1\.000 \| 1\.000 \| no \|/);
});

test('a linter error alone is not a violation', () => {
  const runs = fake();
  runs[0].breaksAfterTaskAt = [{ ruleId: 'eslint', file: 'x.ts', line: 1 }];
  assert.equal(strata(runs, 'prose', 'rules').reduce((a, s) => a + s.x1, 0), 23);
});

test('missing runs, failed runs, mixed versions and a missing or wrong review are named', () => {
  const runs = fake();
  runs[0].ok = false;
  runs[1].versions = { harness: 'h', agent: { claude: 'other' } };
  runs.find((r) => r.arm === 'prose_review').reviews = 0;
  runs.find((r) => r.arm === 'rules').reviews = 1;
  const p = problems(runs, study).join('\n');
  for (const re of [/session failed: prose-sonnet-T1-1/, /prose, sonnet, T1: 3 of 4/, /More than one version/, /prose_review-sonnet-T1-1 \(0\), rules-sonnet-T1-1 \(1\)/]) assert.match(p, re);
});

test('lint use: Bash calls that lint, and whether a result named one of the six rules', () => {
  const use = (id, command) => ({ message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
  const result = (id, text) => ({ message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text }] }] } });
  assert.deepEqual(lintUse([use('a', 'cd packages/cli && pnpm lint'), result('a', 'error  n8n-conventions/no-as-cast'), use('b', 'git status'), result('b', 'n8n-conventions/x')]), { lint: 1, sawRule: true });
  assert.deepEqual(lintUse([use('a', 'pnpm exec eslint src/x.ts'), result('a', 'no problems')]), { lint: 1, sawRule: false });
  assert.deepEqual(lintUse([]), { lint: 0, sawRule: false });
});
