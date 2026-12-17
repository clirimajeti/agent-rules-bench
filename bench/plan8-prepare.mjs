#!/usr/bin/env node
// Writes the blind label sheets of Plan 8 (studies/plan-8.md, "Measurement checks"), after the real runs:
//   1. for every run with a review fix, the code at the end of the task (before the fix), rebuilt from the session
//      logs (<run>/after-task.patch);
//   2. studies/plan-8-labels/:
//        rater-1.html, rater-2.html, rater-3.html   one page per rater: the same 60 diffs (12 per arm, drawn with the
//                                                   study seed, in a seeded order, arm hidden), each with the
//                                                   conventions in scope of its files and the checklist of its task
//        practice.html                              3 diffs of Plan 7, one per task that Plan 7 shares (T1, T3, T4), labelled together with the author
//        diffs/<code>.patch                         the 60 diffs, for the record
//        findings.csv, findings.md                  every checker finding, labelled correct or false by the author
//                                                   (node bench/label-server.mjs --dir studies/plan-8-labels)
//   3. the key from codes to runs: ~/.cache/agent-rules-bench/plan8-label-key.json, kept outside the repo until
//      all three sheets are back, then moved to studies/plan-8-labels/key.json.
// The raters send back labels-rater-<n>.csv; they go into studies/plan-8-labels/, and bench/plan8.mjs reads them.
//
//   node bench/plan8-prepare.mjs [--study file.json] [--force]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadStudy } from './config.mjs';
import { loadResults } from './summarize.mjs';
import { replayAll } from './plan6-after-task.mjs';
import { loadConventions, patchLines, prepare, shuffle } from './plan6-prepare.mjs';
import { ARMS, MODELS, STUDY } from './plan8.mjs';
import { RATERS, parseChecklists, sheetHtml } from './plan8-labels.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const LABELS = path.join(ROOT, 'studies', 'plan-8-labels');
export const KEY_PATHS = [path.join(LABELS, 'key.json'), path.join(os.homedir(), '.cache', 'agent-rules-bench', 'plan8-label-key.json')];
export const CHECKERS = path.join(ROOT, 'studies', 'n8n-conventions'); // Plan 8 uses the conventions and checkers of Plan 7
const CHECKLISTS = path.join(ROOT, 'studies', 'n8n-feedback', 'checklists.md');
const PLAN7_LABELS = path.join(ROOT, 'studies', 'plan-7-labels');
export const PER_ARM = 12; // 5 arms x 12 = 60 diffs, the number the raters agreed to
export const SEED = 20261217;

const taskOf = (runId) => runId.match(/-(T\d+)-\d+$/)?.[1];

// 12 runs per arm, drawn from the finished runs of the main models, then all 60 in one seeded order: D01..D60.
export function draw(runs, seed = SEED, perArm = PER_ARM) {
  const picked = ARMS.flatMap((arm) => {
    const pool = runs.filter((r) => r.ok && r.arm === arm && MODELS.includes(r.model)).sort((a, b) => a.id.localeCompare(b.id));
    if (pool.length < perArm) throw new Error(`${arm}: only ${pool.length} finished runs, ${perArm} needed`);
    return shuffle(pool, seed).slice(0, perArm);
  });
  return shuffle(picked, seed).map((r, i) => ({ code: `D${String(i + 1).padStart(2, '0')}`, run: r }));
}

// The practice diffs: one Plan 7 diff per task, drawn with the seed from the diffs of Plan 7's own labels.
// tasks: only these (the tasks whose prompt Plan 8 kept; T2 is a new task).
export function practiceCodes(plan7Key, tasks = null, seed = SEED) {
  const codes = Object.entries(plan7Key.diffs).map(([code, d]) => ({ code, task: taskOf(d.run) })).filter((c) => !tasks || tasks.includes(c.task));
  return [...new Set(codes.map((c) => c.task))].sort().map((t) => shuffle(codes.filter((c) => c.task === t).map((c) => c.code).sort(), seed)[0]);
}

export async function main({ studyFile = STUDY, force = false } = {}) {
  const keyFile = KEY_PATHS[KEY_PATHS.length - 1];
  if (!force && (fs.existsSync(path.join(LABELS, 'rater-1.html')) || KEY_PATHS.some((p) => fs.existsSync(p)))) throw new Error('label sheets or key exist already; --force overwrites them (and any answers sent back are not touched, but no longer match)');
  const study = loadStudy(studyFile);
  const runs = loadResults(study.resultsDir).map((r) => ({ ...r, study: study.name }));
  const all = [{ study, runs }];

  const fixed = new Set(runs.filter((r) => r.ok && r.fixed).map((r) => `${study.name}/${r.id}`));
  const replay = replayAll({ all, labels: LABELS, wanted: fixed });
  const counts = {}; for (const v of Object.values(replay)) counts[v] = (counts[v] ?? 0) + 1;
  console.log('after-task replay:', counts);

  // the findings, for the author alone; prepare() writes the key file, and the diffs are added to it below
  const findings = await prepare({ force: true, all, labels: LABELS, keyPaths: [keyFile], seed: SEED, main: MODELS, d3: false, sample: 0, checkers: CHECKERS });

  const conventions = await loadConventions(CHECKERS);
  const text = Object.fromEntries(conventions.map((c) => [c.id, c.prose]));
  const checklists = parseChecklists(fs.readFileSync(CHECKLISTS, 'utf8'));
  const prompts = Object.fromEntries(study.tasks.map((t) => [t.id, t.prompt]));
  for (const t of study.tasks) if (!checklists[t.id]?.length) throw new Error(`no checklist for ${t.id} in ${CHECKLISTS}`);
  const inScope = (patch) => { const files = [...patchLines(patch).keys()]; return conventions.filter((c) => files.some((f) => c.inScope(f))).map((c) => c.id); };

  const key = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  key.diffs = {};
  const diffs = draw(runs).map(({ code, run }) => {
    const after = path.join(study.resultsDir, run.id, 'after-task.patch');
    if (run.fixed && !fs.existsSync(after)) throw new Error(`${run.id}: the code before the review fix could not be rebuilt (${replay[`${study.name}/${run.id}`]})`);
    const patch = fs.readFileSync(fs.existsSync(after) ? after : path.join(study.resultsDir, run.id, 'diff.patch'), 'utf8');
    const d = { code, task: run.task, prompt: prompts[run.task], patch, conventions: inScope(patch) };
    key.diffs[code] = { run: run.id, arm: run.arm, model: run.model, task: run.task, conventions: d.conventions };
    return d;
  });

  fs.rmSync(path.join(LABELS, 'diffs'), { recursive: true, force: true });
  fs.mkdirSync(path.join(LABELS, 'diffs'), { recursive: true });
  for (const d of diffs) fs.writeFileSync(path.join(LABELS, 'diffs', `${d.code}.patch`), d.patch);
  for (const r of RATERS) fs.writeFileSync(path.join(LABELS, `rater-${r}.html`), sheetHtml({ rater: r, practice: false, diffs, conventions: text, checklists }));

  const plan7Key = JSON.parse(fs.readFileSync(path.join(PLAN7_LABELS, 'key.json'), 'utf8'));
  const lintOk = (p) => p.replace('Do not run tests, lint or the app.', 'Do not run tests or the app.');
  const kept = JSON.parse(fs.readFileSync(path.join(CHECKERS, 'study.json'), 'utf8')).tasks.filter((t) => lintOk(t.prompt) === prompts[t.id]).map((t) => t.id);
  const practice = practiceCodes(plan7Key, kept).map((c, i) => {
    const patch = fs.readFileSync(path.join(PLAN7_LABELS, 'diffs', `${c}.patch`), 'utf8'), task = taskOf(plan7Key.diffs[c].run);
    return { code: `P${i + 1}`, task, prompt: prompts[task], patch, conventions: inScope(patch) };
  });
  fs.writeFileSync(path.join(LABELS, 'practice.html'), sheetHtml({ rater: 'practice', practice: true, diffs: practice, conventions: text, checklists }));

  fs.writeFileSync(keyFile, JSON.stringify(key, null, 2) + '\n');
  return { diffs: diffs.length, practice: practiceCodes(plan7Key, kept).map((c, i) => `P${i + 1} = Plan 7 ${c}`), findings: findings.findings, keyFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--study');
  try { console.log(await main({ studyFile: i > 0 ? process.argv[i + 1] : STUDY, force: process.argv.includes('--force') })); } catch (e) { console.error(`plan8-prepare: ${e.message}`); process.exitCode = 1; }
}
