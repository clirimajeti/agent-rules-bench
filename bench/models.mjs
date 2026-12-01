// Haiku with rules against Sonnet without: every Haiku and Sonnet run in the public studies, grouped by model and
// by whether the run had the lint rules + pointer + loop (arms `rules`, `rules_large`) or no rules (arm `none`, or
// the conventions as prose in a `prose*` arm). Other arms (generated, pointer_only, rule_only, rules_control) are
// left out. Exploratory: the grouping was chosen after seeing the data.
// Run from the repo root: node bench/models.mjs  (writes studies/models.md)
import fs from 'node:fs';
import { loadStudy } from './config.mjs';
import { loadResults } from './summarize.mjs';

export const STUDIES = ['jhipster-clock-authorities', 'jhipster-buried', 'fastapi-crud-status', 'bulletproof-notify-querykey',
  'bulletproof-large-context', 'bulletproof-40-rules', 'bulletproof-business-context'];

export const group = (arm) => (['rules', 'rules_large'].includes(arm) ? 'rules' : arm === 'none' || arm.startsWith('prose') ? 'without' : null);

const logFact = (n) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
const logChoose = (n, k) => logFact(n) - logFact(k) - logFact(n - k);

// Two-sided Fisher exact test: a of n1 against b of n2.
export function fisher(a, n1, b, n2) {
  const k = a + b, N = n1 + n2;
  const p = (x) => Math.exp(logChoose(n1, x) + logChoose(n2, k - x) - logChoose(N, k));
  const observed = p(a);
  let sum = 0;
  for (let x = Math.max(0, k - n2); x <= Math.min(k, n1); x++) if (p(x) <= observed * (1 + 1e-7)) sum += p(x);
  return Math.min(1, sum);
}

export function rows(results) {
  const out = [];
  for (const [model, g] of [['haiku', 'rules'], ['sonnet', 'without'], ['haiku', 'without'], ['sonnet', 'rules']]) {
    const rs = results.filter((r) => r.model === model && group(r.arm) === g);
    const verified = rs.filter((r) => r.verify);
    out.push({
      model, group: g, n: rs.length,
      broken: rs.filter((r) => r.breaksAfterTask > 0).length,
      brokenFinal: rs.filter((r) => r.breaksFinal > 0).length,
      cost: rs.reduce((s, r) => s + r.taskCost + r.fixCost, 0) / rs.length,
      seconds: rs.reduce((s, r) => s + r.seconds, 0) / rs.length,
      verifyOk: verified.filter((r) => r.verify.ok || r.verify.withoutOwnTests?.ok).length, verified: verified.length,
      strictOk: verified.filter((r) => r.verify.ok).length,
    });
  }
  return out;
}

function markdown(rs, perStudy) {
  const [hr, sw] = rs;
  const pct = (k, n) => `${Math.round((100 * k) / n)}%`;
  const p = (x) => (x < 0.001 ? x.toExponential(0) : x.toFixed(3));
  return [
    '# Haiku with rules against Sonnet without',
    '',
    `${rs.reduce((s, r) => s + r.n, 0)} of the 792 Claude Code runs in the public studies, from seven studies, grouped by model and by whether the run had the lint rules + pointer + feedback loop (arms \`rules\`, \`rules_large\`) or no rules (arm \`none\`, or the conventions as prose in a \`prose*\` arm).`,
    'Other arms (`generated`, `pointer_only`, `rule_only`, `rules_control`) are left out.',
    'Exploratory: the grouping was chosen after seeing the data, and the tasks were chosen to test conventions.',
    'In these studies the agent could not run the tests (no shell, and the prompts said not to).',
    '',
    '| model | setup | runs | convention broken after the task | broken at the end | cost per run, including a review fix | seconds per run | production code passes the original tests | also the agent\'s own new tests pass |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rs.map((r) => `| ${r.model} | ${r.group === 'rules' ? 'with rules' : 'without rules'} | ${r.n} | ${r.broken}/${r.n} (${pct(r.broken, r.n)}) | ${r.brokenFinal} | $${r.cost.toFixed(3)} | ${Math.round(r.seconds)} | ${r.verifyOk}/${r.verified} (${pct(r.verifyOk, r.verified)}) | ${r.strictOk}/${r.verified} (${pct(r.strictOk, r.verified)}) |`),
    '',
    `- Conventions, Haiku with rules against Sonnet without: ${hr.broken}/${hr.n} against ${sw.broken}/${sw.n}, Fisher p = ${p(fisher(hr.broken, hr.n, sw.broken, sw.n))}; cost per run $${hr.cost.toFixed(3)} against $${sw.cost.toFixed(3)}.`,
    `- Production code against the original tests, the same comparison: ${hr.verifyOk}/${hr.verified} against ${sw.verifyOk}/${sw.verified}, Fisher p = ${p(fisher(hr.verified - hr.verifyOk, hr.verified, sw.verified - sw.verifyOk, sw.verified))}.`,
    `- With the agent's own new tests: ${hr.strictOk}/${hr.verified} against ${sw.strictOk}/${sw.verified}, Fisher p = ${p(fisher(hr.verified - hr.strictOk, hr.verified, sw.verified - sw.strictOk, sw.verified))}; Haiku's extra failures are in the tests it wrote, which it could not run.`,
    `- Rules do not change Haiku's result: ${hr.strictOk}/${hr.verified} with rules against ${rs[2].strictOk}/${rs[2].verified} without, Fisher p = ${p(fisher(hr.verified - hr.strictOk, hr.verified, rs[2].verified - rs[2].strictOk, rs[2].verified))}.`,
    '',
    '## Runs per study',
    '',
    '| study | haiku with rules | sonnet without rules | haiku without rules | sonnet with rules |',
    '|---|---|---|---|---|',
    ...perStudy.map(([name, r]) => `| [${name}](${name}/README.md) | ${r.map((x) => x.n).join(' | ')} |`),
    '',
    'Generated by `node bench/models.mjs`.',
    '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const load = (n) => { const s = loadStudy(`studies/${n}/study.json`); return loadResults(s.resultsDir).filter((r) => r.ok); };
  const perStudy = STUDIES.map((n) => [n, rows(load(n))]);
  const all = rows(STUDIES.flatMap(load));
  fs.writeFileSync('studies/models.md', markdown(all, perStudy));
  console.log(fs.readFileSync('studies/models.md', 'utf8'));
}
