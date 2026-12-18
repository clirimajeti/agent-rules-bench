#!/usr/bin/env node
// The analysis of Plan 8 (studies/plan-8.md): n8n's rules only in prose or only in its lint, with and without the
// AGENTS.md bullet that tells the agent to lint, and the lint rules with the hook of Plan 7. Writes studies/plan-8-results.md. Seeded. It reuses the statistics of Plans 6 and 7.
// The hand labels of the three raters (bench/plan8-labels.mjs) are added once all three sheets and the key are there.
//
//   node bench/plan8.mjs [--study file.json] [--out file.md]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadStudy } from './config.mjs';
import { loadResults } from './summarize.mjs';
import { clopperPearson, exactUpper } from './compare.mjs';
import { mean } from './pool.mjs';
import { costRatio, holm, verifyOk } from './plan6.mjs';
import { labelSection, loadSheets, parseChecklists } from './plan8-labels.mjs';
import { readJsonl, transcriptIndex } from './plan6-prepare.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const STUDY = path.join(ROOT, 'studies', 'n8n-feedback', 'study.json');
export const ARMS = ['prose', 'rules_nohook', 'rules_pointers', 'rules_hook'];
// The raters label 12 diffs of every arm, 60 in all.
export const LABEL_ARMS = ARMS;
export const MODELS = ['sonnet', 'haiku'];
// [id, arm expected to violate more, the other arm]
export const HYPOTHESES = [['H19', 'prose', 'rules_nohook'], ['H20', 'rules_nohook', 'rules_pointers'], ['H21', 'rules_nohook', 'rules_hook']];
const DESCRIPTIVE = [['prose', 'rules_hook'], ['prose', 'rules_pointers'], ['rules_pointers', 'rules_hook']];
const ALPHA = 0.05, SEED = 20261217;

// Primary outcome: a finding of a study rule; a linter error (a syntax error) is not a rule break.
const ruleBreaks = (r) => (r.breaksAfterTaskAt ?? []).filter((f) => f.ruleId.startsWith('local/'));
export const violating = (r) => ruleBreaks(r).length > 0;
// A run counts only if its session ended well and it changed at least one file. A session that stops without code
// (for example, it asks the user a question that nobody answers) did not follow the rules: it did not do the task.
export const done = (r) => r.ok && r.changedFiles > 0;

export function strata(runs, a, b) {
  const out = [];
  for (const model of MODELS) for (const task of [...new Set(runs.map((r) => r.task))].sort()) {
    const side = (arm) => runs.filter((r) => done(r) && r.model === model && r.task === task && r.arm === arm);
    const x = side(a), y = side(b);
    if (x.length && y.length) out.push({ model, task, x, y, n1: x.length, n2: y.length, x1: x.filter(violating).length, x2: y.filter(violating).length });
  }
  return out;
}

// What must hold before the numbers mean anything; each problem is one line at the top of the report.
export function problems(runs, study) {
  const out = [];
  const failed = runs.filter((r) => !r.ok);
  if (failed.length) out.push(`Left out because their session failed: ${failed.map((r) => r.id).join(', ')}.`);
  const empty = runs.filter((r) => r.ok && !(r.changedFiles > 0));
  if (empty.length) out.push(`Left out because they changed no file: ${empty.map((r) => r.id).join(', ')}.`);
  const ok = runs.filter(done);
  for (const arm of ARMS) for (const model of MODELS) for (const { id } of study.tasks) {
    const n = ok.filter((r) => r.arm === arm && r.model === model && r.task === id).length;
    if (n !== study.repeats) out.push(`${arm}, ${model}, ${id}: ${n} of ${study.repeats} runs.`);
  }
  const versions = [...new Set(ok.map((r) => JSON.stringify([r.versions?.agent?.claude, r.versions?.harness])))];
  if (versions.length > 1) out.push(`More than one version of Claude Code or the harness: ${versions.join('; ')}.`);
  for (const m of MODELS) {
    const ids = new Set(ok.filter((r) => r.model === m).map((r) => [...(r.modelIds ?? [])].sort().join('+')));
    if (ids.size > 1) out.push(`${m} resolved to more than one set of model ids: ${[...ids].join(', ')}.`);
  }
  return out;
}

// How the agent used lint in its task session, from the transcript: Bash calls that ran a linter, and whether one of
// their results named one of the six rules (n8n-conventions/<id>, the rule names of rules_nohook). A call that Claude
// Code refused (an error result that is not the command's own "Exit code N") did not run, and a file name such as
// eslint-conventions-suppressions.json is not a linter.
const LINT = /\b(pnpm|npm|npx|yarn)\b[^;&|]*\blint(:\S+)?\b(?!-)|(^|[\s;&|(/])(eslint|oxlint)(\s|$)/;
const text = (c) => (typeof c === 'string' ? c : (c ?? []).map((x) => x.text ?? '').join(' '));
export function lintUse(entries) {
  const calls = new Set(), ran = new Set();
  let sawRule = false;
  for (const e of entries) for (const b of Array.isArray(e.message?.content) ? e.message.content : []) {
    if (b.type === 'tool_use' && b.name === 'Bash' && LINT.test(String(b.input?.command ?? ''))) calls.add(b.id);
    if (b.type === 'tool_result' && calls.has(b.tool_use_id) && !(b.is_error && !/^Exit code/.test(text(b.content)))) {
      ran.add(b.tool_use_id);
      if (text(b.content).includes('n8n-conventions/')) sawRule = true;
    }
  }
  return { lint: ran.size, sawRule };
}

// r.lintUse for every run whose task transcript is found (a clean session keeps it in its run folder)
export function addLintUse(runs, study) {
  const idx = transcriptIndex([{ study, runs }]);
  for (const r of runs) {
    try {
      const f = idx.get(JSON.parse(fs.readFileSync(path.join(study.resultsDir, r.id, 'task.json'), 'utf8')).session_id);
      if (f) r.lintUse = lintUse(readJsonl(f));
    } catch { /* no task.json: a failed session */ }
  }
  return runs;
}

const p3 = (p) => (p < 0.001 ? '<0.001' : p.toFixed(3));
const pct = (r) => { const v = Math.round((r - 1) * 100); return v === 0 ? '0%' : `${v > 0 ? '+' : ''}${v}%`; };
const withCi = (k, n) => { if (!n) return '-'; const [lo, hi] = clopperPearson(k, n); return `${k}/${n} (${(lo * 100).toFixed(0)}-${(hi * 100).toFixed(0)}%)`; };
const sum = (ss, k) => ss.reduce((a, s) => a + s[k], 0);
const ratio = (ss, cost) => { const c = costRatio(ss, cost, { seed: SEED }); return `${pct(c.point)} (${pct(c.ci[0])} to ${pct(c.ci[1])})`; };
const head = (first) => [`| ${[...first, ...ARMS].join(' | ')} |`, `|${'---|'.repeat(first.length + ARMS.length)}`];

export function analyse(runs, study, labels = null) {
  const ok = runs.filter(done);
  const of = (arm) => ok.filter((r) => r.arm === arm);
  const out = ['# Plan 8: results', '', 'Generated by `node bench/plan8.mjs`. Plan: `studies/plan-8.md`.', ''];
  const bad = problems(runs, study);
  if (bad.length) out.push('## Check first', '', ...bad.map((b) => `- ${b}`), '');

  const tests = HYPOTHESES.map(([id, a, b]) => { const ss = strata(ok, a, b); return { id, a, b, ss, p: exactUpper(ss) }; });
  const adj = holm(Object.fromEntries(tests.map((t) => [t.id, t.p])));
  out.push('## Confirmatory: violating runs (exact conditional CMH, one-sided; Holm over H19 to H21, family-wise alpha 0.05)', '', '| hypothesis | more violating | less violating | p | Holm-adjusted p | supported |', '|---|---|---|---|---|---|');
  for (const t of tests) out.push(`| ${t.id} | ${t.a} ${withCi(sum(t.ss, 'x1'), sum(t.ss, 'n1'))} | ${t.b} ${withCi(sum(t.ss, 'x2'), sum(t.ss, 'n2'))} | ${p3(t.p)} | ${p3(adj[t.id])} | ${adj[t.id] <= ALPHA ? 'yes' : 'no'} |`);

  out.push('', '## Every stratum: violating runs', '', ...head(['model', 'task']));
  for (const m of MODELS) for (const { id } of study.tasks) out.push(`| ${m} | ${id} | ${ARMS.map((a) => { const rs = of(a).filter((r) => r.model === m && r.task === id); return `${rs.filter(violating).length}/${rs.length}`; }).join(' | ')} |`);

  out.push('', '## Descriptive comparisons (95% intervals, no test decision)', '', '| first arm | second arm | risk difference |', '|---|---|---|');
  for (const [a, b] of DESCRIPTIVE) {
    const x = of(a), y = of(b), kx = x.filter(violating).length, ky = y.filter(violating).length;
    out.push(`| ${a} ${withCi(kx, x.length)} | ${b} ${withCi(ky, y.length)} | ${x.length && y.length ? `${(100 * (kx / x.length - ky / y.length)).toFixed(1)} points` : '-'} |`);
  }

  out.push('', '## Cost against prose (90% stratified bootstrap interval)', '', '| arm | total cost | task session only |', '|---|---|---|');
  for (const a of ARMS.slice(1)) {
    const ss = strata(ok, 'prose', a);
    if (ss.length) out.push(`| ${a} | ${ratio(ss, (r) => r.taskCost + r.fixCost)} | ${ratio(ss, (r) => r.taskCost)} |`);
  }

  out.push('', '## Per arm', '', '| arm | runs | capped | violating | violations (sum) | violations per violating run | linter error only | left violating at the end | loop catches (runs) | ignored catches (runs) | mean turns | mean total cost | verify passes |', `|${'---|'.repeat(13)}`);
  for (const a of ARMS) {
    const rs = of(a);
    if (!rs.length) continue;
    const n = (f) => rs.filter(f).length, v = rs.map(verifyOk).filter((x) => x !== null);
    const sum = rs.reduce((t, r) => t + ruleBreaks(r).length, 0);
    out.push(`| ${[a, rs.length, n((r) => r.capped), n(violating), sum, n(violating) ? (sum / n(violating)).toFixed(1) : '-', n((r) => r.breaksAfterTask > 0 && !violating(r)), n((r) => r.breaksFinal > 0), n((r) => r.hookCatches > 0), n((r) => r.ignoredCatches > 0), mean(rs.map((r) => r.turns)).toFixed(1), `$${mean(rs.map((r) => r.taskCost + r.fixCost)).toFixed(3)}`, v.length ? withCi(v.filter(Boolean).length, v.length) : 'not verified'].join(' | ')} |`);
  }

  out.push('', '## Lint in the task session (from the transcripts)', '', '| arm | transcripts | ran lint (runs) | lint calls (mean) | a lint result named one of the six rules (runs) |', '|---|---|---|---|---|');
  for (const a of ARMS) {
    const rs = of(a).filter((r) => r.lintUse);
    if (rs.length) out.push(`| ${a} | ${rs.length} | ${rs.filter((r) => r.lintUse.lint > 0).length} | ${mean(rs.map((r) => r.lintUse.lint)).toFixed(1)} | ${rs.filter((r) => r.lintUse.sawRule).length} |`);
  }

  out.push('', '## Violating runs per convention', '', ...head(['convention']));
  for (const id of [...new Set(ok.flatMap((r) => ruleBreaks(r).map((f) => f.ruleId)))].sort()) out.push(`| ${id.replace('local/', '')} | ${ARMS.map((a) => of(a).filter((r) => ruleBreaks(r).some((f) => f.ruleId === id)).length).join(' | ')} |`);
  out.push('');
  if (labels) out.push(labelSection({ ...labels, runs: Object.fromEntries(runs.map((r) => [r.id, r])), arms: LABEL_ARMS, seed: SEED }));
  else out.push('## Measurement checks: three raters', '', 'Not yet: the key or a sheet `labels-rater-<n>.csv` is missing in `studies/plan-8-labels/`.', '');
  return `${out.join('\n')}\n`;
}

// The key and the three sheets, or null while any is missing.
export function loadLabels(dir = path.join(ROOT, 'studies', 'plan-8-labels'), keyPaths = [path.join(dir, 'key.json'), path.join(os.homedir(), '.cache', 'agent-rules-bench', 'plan8-label-key.json')]) {
  const keyFile = keyPaths.find((p) => fs.existsSync(p)), sheets = loadSheets(dir);
  if (!keyFile || !sheets) return null;
  return { key: JSON.parse(fs.readFileSync(keyFile, 'utf8')), sheets, checklists: parseChecklists(fs.readFileSync(path.join(ROOT, 'studies', 'n8n-feedback', 'checklists.md'), 'utf8')) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opt = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
  const study = loadStudy(opt('--study', STUDY));
  const file = opt('--out', path.join(ROOT, 'studies', 'plan-8-results.md'));
  const runs = addLintUse(loadResults(study.resultsDir), study);
  if (!runs.length) { console.error(`no results in ${study.resultsDir}`); process.exit(1); }
  fs.writeFileSync(file, analyse(runs, study, loadLabels()));
  console.log(`wrote ${file}`);
}
