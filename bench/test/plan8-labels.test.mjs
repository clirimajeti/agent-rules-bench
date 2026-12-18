// Plan 8 hand labels: statistics, sheets, draw and report, on fake data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cohenKappa, krippendorffAlpha, labelSection, majority, parseChecklists, questions, readSheet, sheetHtml } from '../plan8-labels.mjs';
import { draw, practiceCodes } from '../plan8-prepare.mjs';
import { ARMS, LABEL_ARMS } from '../plan8.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

test("Krippendorff's alpha matches the published nominal example (Krippendorff 2011: 0.743)", () => {
  const units = [[1, 1, 1], [2, 2, 3, 2], [3, 3, 3, 3], [3, 3, 3, 3], [2, 2, 2, 2], [1, 2, 3, 4], [4, 4, 4, 4], [1, 1, 2, 1], [2, 2, 2, 2], [5, 5, 5], [1, 1], [3]].map((u) => u.map(String));
  assert.equal(krippendorffAlpha(units).toFixed(3), '0.743');
  assert.equal(krippendorffAlpha([['yes', 'yes', 'yes'], ['yes', 'yes']]), null); // every answer the same
});

test("Cohen's kappa matches the textbook example (0.4)", () => {
  const pairs = [...Array(20).fill(['yes', 'yes']), ...Array(5).fill(['yes', 'no']), ...Array(10).fill(['no', 'yes']), ...Array(15).fill(['no', 'no'])];
  assert.equal(cohenKappa(pairs).toFixed(2), '0.40');
  assert.equal(cohenKappa([['no', 'no']]), null);
});

test('majority of three; all different or no majority is unclear', () => {
  assert.equal(majority(['yes', 'no', 'yes']), 'yes');
  assert.equal(majority(['yes', 'no', 'unclear']), 'unclear');
  assert.equal(majority(['yes', 'no']), 'unclear'); // one answer missing and the two differ
});

test('the checklists of Plan 8 parse, one list per task', () => {
  const c = parseChecklists(fs.readFileSync(path.join(ROOT, 'studies', 'n8n-feedback', 'checklists.md'), 'utf8'));
  assert.deepEqual(Object.fromEntries(Object.entries(c).map(([t, xs]) => [t, xs.length])), { T1: 6, T2: 12, T3: 7, T4: 6 });
  assert.equal(c.T3[2], 'An empty list is rejected.');
});

test('a sheet of another rater or with a wrong answer is refused', () => {
  const head = 'rater,code,kind,item,answer,note\n';
  assert.equal(readSheet(`${head}2,D01,convention,x,yes,\n2,D01,requirement,T1.1,,\n`, '2').size, 1);
  assert.throws(() => readSheet(`${head}3,D01,convention,x,yes,\n`, '2'), /rater 3/);
  assert.throws(() => readSheet(`${head}2,D01,convention,x,unclear,\n`, '2'), /not an answer/);
});

const runs = ARMS.flatMap((arm) => Array.from({ length: 20 }, (_, i) => ({ id: `${arm}-sonnet-T${(i % 4) + 1}-${i}`, arm, model: 'sonnet', task: `T${(i % 4) + 1}`, ok: true })));

test('the draw: 12 runs per arm, 60 codes, the same every time, and it refuses too few runs', () => {
  const d = draw(runs);
  assert.equal(d.length, 60);
  assert.deepEqual(d.map((x) => x.code), Array.from({ length: 60 }, (_, i) => `D${String(i + 1).padStart(2, '0')}`));
  for (const arm of LABEL_ARMS) assert.equal(d.filter((x) => x.run.arm === arm).length, 12);
  assert.equal(new Set(d.map((x) => x.run.id)).size, 60);
  assert.deepEqual(draw(runs).map((x) => x.run.id), d.map((x) => x.run.id));
  assert.throws(() => draw(runs.slice(9)), /prose: only 11 finished runs/);
});

test('practice: one Plan 7 diff per task, only for tasks whose prompt Plan 8 kept', () => {
  const key = { diffs: { N01: { run: 'rules-haiku-T1-7' }, N02: { run: 'prose-haiku-T2-2' }, N03: { run: 'prose-haiku-T2-4' }, N04: { run: 'prose-sonnet-T3-1' }, N05: { run: 'rules-sonnet-T4-3' } } };
  const p = practiceCodes(key);
  assert.equal(p.length, 4);
  assert.ok(['N02', 'N03'].includes(p[1]));
  assert.deepEqual(practiceCodes(key, ['T1', 'T3', 'T4']), ['N01', 'N04', 'N05']);
});

const checklists = { T1: ['a', 'b'], T2: ['c'] };
const diffs = [
  { code: 'D01', task: 'T1', prompt: 'Do T1.', patch: 'diff --git a/x.ts b/x.ts\n+++ b/x.ts\n+const s = "</script><script>alert(1)</script>";', conventions: ['no-as-cast'] },
  { code: 'D02', task: 'T2', prompt: 'Do T2.', patch: '+y', conventions: [] },
];

test('the page hides the arm and run, keeps a patch from ending its script, and its script parses', () => {
  const html = sheetHtml({ rater: '2', practice: false, diffs, conventions: { 'no-as-cast': 'Do not cast.' }, checklists });
  for (const s of ['prose', 'rules', 'sonnet', 'haiku']) assert.ok(!html.includes(s), s);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new Function(scripts[0][1]));
  assert.match(html, /"rater":"2"/);
});

test('the report: agreement, the checkers against the majority, met requirements per arm', () => {
  const key = { diffs: { D01: { run: 'r1', arm: 'prose', task: 'T1', conventions: ['no-as-cast'] }, D02: { run: 'r2', arm: 'rules', task: 'T2', conventions: [] } } };
  const qs = questions(Object.entries(key.diffs).map(([code, d]) => ({ code, ...d })), checklists);
  assert.equal(qs.length, 4);
  const sheet = (answers) => new Map(qs.map((q, i) => [`${q.code}|${q.kind}|${q.item}`, { answer: answers[i], note: '' }]));
  const sheets = { 1: sheet(['yes', 'yes', 'no', 'yes']), 2: sheet(['yes', 'yes', 'yes', 'yes']), 3: sheet(['no', 'yes', 'no', 'unclear']) };
  const md = labelSection({ key, sheets, checklists, runs: { r1: { breaksAfterTaskAt: [{ ruleId: 'local/no-as-cast' }] }, r2: {} }, arms: ['prose', 'rules'], seed: 1 });
  assert.match(md, /\| checker flagged \| 1 \| 0 \|/);
  assert.match(md, /\| prose \| 1 \| 1\/2 \(50%/); // T1: a yes (3 of 3), b no (2 of 3)
  assert.match(md, /\| rules \| 1 \| 1\/1 \(100%/);
  assert.match(md, /\| requirements \| 3 \|/);
  assert.ok(!md.includes('not answered'));
});
