// Test-selection safety of the codemyrules test loop: when a change to a source file breaks some test anywhere in the
// repo, does the loop's related run over that file catch at least one of the broken tests?
// Method (studies/selection-safety/README.md): seeded mutants of exported functions that a test other than the
// function's sibling test imports; per mutant the loop's related run (per entry, 160 s budget) against the full suite
// of every entry as ground truth. Results go to <out>/results.json after every mutant, so a crash resumes.
//
// usage: node bench/selection-safety.mjs --repo <workdir> [--cmr <codemyrules scripts dir>] [--n 30] [--seed 20261215]
//        [--out studies/selection-safety]
// The workdir must be clean (tracked files); every mutated file is restored, and the run ends with git diff --quiet.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const REPO = path.resolve(args.repo ?? `${os.homedir()}/.cache/agent-rules-bench/workdirs/codemyrules-tests-formbricks/main`);
const CMR = path.resolve(args.cmr ?? `${os.homedir()}/dev_private/tools/skills/codemyrules/skills/codemyrules/scripts`);
const N = Number(args.n ?? 30);
const SEED = Number(args.seed ?? 20261215);
const OUT = path.resolve(args.out ?? 'studies/selection-safety');
const BUDGET_MS = 160 * 1000; // the loop's largest test budget
const FULL_MS = 900 * 1000;
const RESULTS = path.join(OUT, 'results.json');
const LOG = path.join(OUT, 'run.log');

const { runEntry, parseReport, failureKey, runnerEntry } = await import(pathToFileURL(path.join(CMR, 'core/tests.mjs')));
const { detect } = await import(pathToFileURL(path.join(CMR, 'tests-cmd.mjs')));

fs.mkdirSync(OUT, { recursive: true });
const log = (msg) => { const line = `${new Date().toISOString()} ${msg}`; console.log(line); fs.appendFileSync(LOG, `${line}\n`); };
const git = (...a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const save = (state) => { fs.writeFileSync(`${RESULTS}.tmp`, `${JSON.stringify(state, null, 1)}\n`); fs.renameSync(`${RESULTS}.tmp`, RESULTS); };

// ---- mutant selection -------------------------------------------------------------------------------------------------

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const isTest = (f) => /\.(test|spec)\.tsx?$/.test(f);
const isSource = (f) => /^(apps\/web|packages)\//.test(f) && /\.tsx?$/.test(f) && !isTest(f) && !/\.d\.ts$/.test(f)
  && !/(^|\/)(generated|__mocks__|node_modules|playwright|integration|dist)\//.test(f) && !/\.stories\.tsx?$/.test(f)
  && !/(^|\/)(vite|vitest)[^/]*\.config\.|vitestSetup/.test(f);

const aliasCache = new Map();
function packageRoot(file) {
  let dir = path.dirname(path.join(REPO, file));
  while (dir.startsWith(REPO) && !fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir);
  return dir;
}
function atAlias(root) { // the "@/*" target of a package's tsconfig, or null
  if (!aliasCache.has(root)) {
    const m = /"@\/\*"\s*:\s*\[\s*"([^"*]*)\*"/.exec(fs.existsSync(path.join(root, 'tsconfig.json')) ? fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8') : '');
    aliasCache.set(root, m ? path.resolve(root, m[1]) : null);
  }
  return aliasCache.get(root);
}
// a test's import specifier to a repo-relative source file, or null (barrels and dist builds are not followed)
function resolveSpec(testFile, spec) {
  let base = null;
  if (spec.startsWith('.')) base = path.resolve(path.dirname(path.join(REPO, testFile)), spec);
  else if (spec.startsWith('@/')) { const a = atAlias(packageRoot(testFile)); if (a) base = path.join(a, spec.slice(2)); }
  else if (spec.startsWith('@formbricks/types/')) base = path.join(REPO, 'packages/types', spec.slice(18));
  else if (spec.startsWith('@formbricks/database/types/')) base = path.join(REPO, 'packages/database/types', spec.slice(27));
  else if (spec.startsWith('@formbricks/email/src/')) base = path.join(REPO, 'packages/email/src', spec.slice(22));
  if (!base) return null;
  base = base.replace(/\.js$/, '');
  for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    const f = base + ext;
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return path.relative(REPO, f);
  }
  return null;
}
// named imports of a test file: static `import { a, b as c } from "x"` and `const { a } = await import("x")`
function namedImports(text) {
  const out = [];
  const names = (list) => list.split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+|\s*:\s*/)[0].trim()).filter((s) => /^\w+$/.test(s));
  for (const m of text.matchAll(/import\s+(type\s+)?(?:\w+\s*,\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) if (!m[1]) out.push({ spec: m[3], names: names(m[2]) });
  for (const m of text.matchAll(/\{([^}]*)\}\s*=\s*await\s+import\(\s*["']([^"']+)["']\s*\)/g)) out.push({ spec: m[2], names: names(m[1]) });
  return out;
}
const sibling = (src, test) => {
  const stem = src.replace(/\.tsx?$/, '');
  const d = path.dirname(src), b = path.basename(stem);
  return [d, path.join(d, '__tests__')].some((dir) => new RegExp(`^${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/${b}\\.(test|spec)\\.tsx?$`).test(test));
};

// the exported functions of a source file with the line range of their body (to the first column-0 closing line)
export function exportedFunctions(text) {
  const lines = text.split('\n');
  const fns = [];
  lines.forEach((line, i) => {
    const m = /^export\s+(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)/.exec(line) ?? /^export\s+const\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:<[^>]*>\s*)?(?:\(|\w+\()/.exec(line);
    if (!m) return;
    let start = i;
    while (start < lines.length && !/\{\s*$/.test(lines[start])) start++;
    let end = start + 1;
    while (end < lines.length && !/^[})]/.test(lines[end])) end++;
    if (start < lines.length && end < lines.length && end - start > 1) fns.push({ name: m[1], from: start + 1, to: end }); // body lines [from, to)
  });
  return fns;
}

const OPS = [
  [/ === /g, ' !== '], [/ !== /g, ' === '], [/ > /g, ' <= '], [/ <= /g, ' > '], [/ && /g, ' || '], [/ \|\| /g, ' && '],
  [/ \+ /g, ' - '], [/ - /g, ' + '], [/\btrue\b/g, 'false'], [/\bfalse\b/g, 'true'],
  [/(\breturn\s+)(["'`])((?:(?!\2|\$\{)[^\\])*)\2/g, (m, r, q) => `${r}${q}__mutant__${q}`],
];
const insideString = (line, idx) => ['"', "'", '`'].some((q) => (line.slice(0, idx).split(q).length - 1) % 2 === 1);
// every mutation site in a body: { line, col, len, op, from, to }
export function mutationSites(lines, fn, tsx) {
  const sites = [];
  for (let l = fn.from; l < fn.to; l++) {
    const line = lines[l];
    const t = line.trim();
    if (/^(\/\/|\*|\/\*|import\b)/.test(t)) continue;
    for (const [re, rep] of OPS) {
      if (tsx && /[<>]/.test(re.source) && /<\/?[A-Za-z]/.test(line)) continue; // JSX text, not a comparison
      for (const m of line.matchAll(re)) {
        if (rep !== OPS.at(-1)[1] && insideString(line, m.index)) continue;
        const to = typeof rep === 'function' ? m[0].replace(re, rep) : rep;
        sites.push({ line: l, col: m.index, from: m[0], to });
      }
    }
  }
  return sites;
}

function selectMutants() {
  const files = git('ls-files').stdout.split('\n').filter(Boolean);
  const tests = files.filter((f) => /^(apps|packages)\//.test(f) && isTest(f) && !/\.integration\.test\./.test(f) && !/playwright\//.test(f));
  const importers = new Map(); // "file#name" -> [test files]
  for (const t of tests) {
    for (const { spec, names } of namedImports(fs.readFileSync(path.join(REPO, t), 'utf8'))) {
      const src = resolveSpec(t, spec);
      if (!src || !isSource(src) || sibling(src, t)) continue;
      for (const n of names) { const k = `${src}#${n}`; importers.set(k, [...new Set([...(importers.get(k) ?? []), t])]); }
    }
  }
  const candidates = [];
  for (const src of files.filter(isSource)) {
    const text = fs.readFileSync(path.join(REPO, src), 'utf8');
    for (const fn of exportedFunctions(text)) {
      const by = importers.get(`${src}#${fn.name}`);
      if (by) candidates.push({ file: src, fn, importers: by });
    }
  }
  candidates.sort((a, b) => `${a.file}#${a.fn.name}`.localeCompare(`${b.file}#${b.fn.name}`));
  const rand = rng(SEED);
  for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
  const esbuild = createRequire(path.join(REPO, 'package.json'))('esbuild');
  const chosen = [];
  const used = new Set();
  const skipped = { noSite: 0, unparseable: [] };
  for (const c of candidates) {
    if (chosen.length >= N) break;
    if (used.has(c.file)) continue;
    const text = fs.readFileSync(path.join(REPO, c.file), 'utf8');
    const lines = text.split('\n');
    const sites = mutationSites(lines, c.fn, c.file.endsWith('.tsx'));
    if (!sites.length) { skipped.noSite++; continue; }
    const s = sites[Math.floor(rand() * sites.length)];
    const mutated = [...lines];
    mutated[s.line] = lines[s.line].slice(0, s.col) + s.to + lines[s.line].slice(s.col + s.from.length);
    try { esbuild.transformSync(mutated.join('\n'), { loader: c.file.endsWith('.tsx') ? 'tsx' : 'ts' }); } catch {
      skipped.unparseable.push(`${c.file}#${c.fn.name}`); continue;
    }
    used.add(c.file);
    chosen.push({ id: `m${String(chosen.length + 1).padStart(2, '0')}`, file: c.file, fn: c.fn.name, line: s.line + 1, from: s.from, to: s.to,
      before: lines[s.line].trim(), after: mutated[s.line].trim(), importers: c.importers });
  }
  return { candidates: candidates.length, chosen, skipped };
}

// ---- runs -------------------------------------------------------------------------------------------------------------

const entryOf = (entries, file) => entries.filter((e) => e.cwd === '.' || file.startsWith(`${e.cwd}/`)).sort((a, b) => b.cwd.length - a.cwd.length)[0];

function fullSuite(entries) {
  const started = Date.now();
  const failures = [];
  const perEntry = {};
  for (const e of entries) {
    const r = runEntry(REPO, e, {}, FULL_MS);
    perEntry[e.cwd] = { ms: r.ms, files: r.report?.testResults?.length ?? null, tests: r.report?.numTotalTests ?? null, timedOut: r.timedOut, startError: r.startError ? r.startError.slice(-500) : null };
    if (r.report) failures.push(...parseReport(REPO, e, r.report).map(({ cwd, file, name }) => ({ cwd, file, name })));
  }
  return { ms: Date.now() - started, failures, perEntry };
}

// one file's tests in an entry, for confirming a miss: the failure keys, or null without a report
function runFile(entry, file) {
  const js = runnerEntry(REPO, entry);
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sel-safety-')), 'r.json');
  const rel = path.relative(path.join(REPO, entry.cwd), path.join(REPO, file));
  spawnSync(process.execPath, [js, 'run', rel, '--reporter=json', `--outputFile=${out}`], { cwd: path.join(REPO, entry.cwd), encoding: 'utf8', timeout: FULL_MS, maxBuffer: 64 * 1024 * 1024 });
  try { return parseReport(REPO, entry, JSON.parse(fs.readFileSync(out, 'utf8'))).map(failureKey); } catch { return null; } finally { fs.rmSync(path.dirname(out), { recursive: true, force: true }); }
}

// ---- main -------------------------------------------------------------------------------------------------------------

let restore = null; // { file, text } while a mutant is applied
const restoreNow = () => { if (restore) { fs.writeFileSync(path.join(REPO, restore.file), restore.text); restore = null; } };
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { restoreNow(); process.exit(130); });
process.on('exit', restoreNow);

async function main() {
  let state = fs.existsSync(RESULTS) ? JSON.parse(fs.readFileSync(RESULTS, 'utf8')) : null;
  const dirty = git('status', '--porcelain', '--untracked-files=no').stdout.trim().split('\n').filter(Boolean).map((l) => l.slice(3));
  if (dirty.length) {
    const ours = new Set(state?.mutants?.map((m) => m.file) ?? []);
    if (dirty.every((f) => ours.has(f))) { log(`restoring a mutated file left by a crash: ${dirty.join(', ')}`); git('checkout', '--', ...dirty); }
    else throw new Error(`workdir not clean: ${dirty.join(', ')}`);
  }
  const entries = detect(REPO).entries;
  if ('select-only' in args) { const sel = selectMutants(); console.log(JSON.stringify({ ...sel, chosen: sel.chosen.map(({ importers, ...m }) => ({ ...m, importers: importers.length })) }, null, 1)); return; }
  if (!state) {
    state = { meta: { repo: REPO, repoCommit: git('rev-parse', 'HEAD').stdout.trim(), codemyrules: CMR,
      codemyrulesCommit: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: CMR, encoding: 'utf8' }).stdout.trim(), seed: SEED, n: N, budgetMs: BUDGET_MS,
      node: process.version, entries, started: new Date().toISOString() } };
    save(state);
  }
  if (!state.baseline) {
    log(`baseline: full suite of ${entries.length} entries`);
    state.baseline = fullSuite(entries);
    log(`baseline: ${state.baseline.failures.length} failing in ${(state.baseline.ms / 1000).toFixed(0)} s`);
    save(state);
  }
  if (!state.mutants) {
    const sel = selectMutants();
    state.selection = { candidates: sel.candidates, skipped: sel.skipped };
    state.mutants = sel.chosen;
    log(`selected ${sel.chosen.length} of ${sel.candidates} candidates; unparseable ${sel.skipped.unparseable.length}, no site ${sel.skipped.noSite}`);
    save(state);
  }
  const known = new Set(state.baseline.failures.map(failureKey));
  for (const m of state.mutants) {
    if (m.result) continue;
    const abs = path.join(REPO, m.file);
    const text = fs.readFileSync(abs, 'utf8');
    const lines = text.split('\n');
    if (lines[m.line - 1].trim() !== m.before) throw new Error(`${m.id}: ${m.file}:${m.line} changed since selection`);
    const mutated = [...lines];
    mutated[m.line - 1] = m.after ? lines[m.line - 1].replace(m.before, () => m.after) : lines[m.line - 1];
    restore = { file: m.file, text };
    try {
      fs.writeFileSync(abs, mutated.join('\n'));
      const own = entryOf(entries, m.file);
      // (a) the related run of every entry, as the end-of-turn check runs it, each timed on its own
      const related = [];
      for (const e of entries) {
        const r = runEntry(REPO, e, { files: [abs] }, BUDGET_MS);
        const fresh = r.report ? parseReport(REPO, e, r.report).map(failureKey).filter((k) => !known.has(k)) : [];
        related.push({ cwd: e.cwd, ms: r.ms, files: r.report?.testResults?.length ?? null, timedOut: r.timedOut, startError: r.startError ? r.startError.slice(-300) : null, fresh });
      }
      // (b) ground truth: the full suite of every entry
      const full = fullSuite(entries);
      const truth = full.failures.map(failureKey).filter((k) => !known.has(k));
      const caughtKeys = new Set(related.flatMap((r) => r.fresh));
      const ownRun = related.find((r) => r.cwd === own.cwd);
      let cum = 0;
      const withinBudget = related.some((r) => { cum += r.ms; return cum <= BUDGET_MS && r.fresh.length > 0; });
      const missed = truth.filter((k) => !caughtKeys.has(k));
      m.result = {
        ownEntry: own.cwd, ownMs: ownRun.ms, ownFiles: ownRun.files, ownTimedOut: ownRun.timedOut,
        allEntriesMs: related.reduce((s, r) => s + r.ms, 0), relatedFiles: related.reduce((s, r) => s + (r.files ?? 0), 0),
        breaks: truth.length > 0, caughtOwn: ownRun.fresh.length > 0, caughtAny: caughtKeys.size > 0, caughtWithinSharedBudget: withinBudget,
        truth, missed, fullMs: full.ms, related,
      };
      // a break the related runs missed entirely: confirm each failing file fails with the mutant and passes without it
      if (m.result.breaks && !m.result.caughtAny) {
        const confirm = [];
        for (const k of truth) {
          const [cwd, file] = JSON.parse(k);
          const e = entries.find((x) => x.cwd === cwd);
          const withMutant = runFile(e, file);
          fs.writeFileSync(abs, text);
          const without = runFile(e, file);
          fs.writeFileSync(abs, mutated.join('\n'));
          confirm.push({ key: k, failsWithMutant: withMutant?.includes(k) ?? null, failsWithout: without?.includes(k) ?? null });
        }
        m.result.confirm = confirm;
        m.result.breaks = confirm.some((c) => c.failsWithMutant && !c.failsWithout);
      }
    } finally {
      restoreNow();
    }
    const r = m.result;
    log(`${m.id} ${m.file}#${m.fn} ${m.from.trim()}->${m.to.trim()}: breaks=${r.breaks} (${r.truth.length} new) caughtOwn=${r.caughtOwn} caughtAny=${r.caughtAny} own ${(r.ownMs / 1000).toFixed(1)} s, all entries ${(r.allEntriesMs / 1000).toFixed(1)} s, full ${(r.fullMs / 1000).toFixed(0)} s`);
    save(state);
  }
  state.summary = summarize(state);
  save(state);
  log(`summary ${JSON.stringify(state.summary)}`);
  if (git('diff', '--quiet').status !== 0) throw new Error('workdir has a diff after the run');
  log('workdir clean: git diff --quiet passed');
}

export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 1];
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : null; };

function summarize(state) {
  const done = state.mutants.filter((m) => m.result);
  const breaks = done.filter((m) => m.result.breaks);
  const caughtOwn = breaks.filter((m) => m.result.caughtOwn).length;
  const caughtAny = breaks.filter((m) => m.result.caughtAny).length;
  const caughtBudget = breaks.filter((m) => m.result.caughtWithinSharedBudget).length;
  const own = done.map((m) => m.result.ownMs);
  const all = done.map((m) => m.result.allEntriesMs);
  return {
    mutants: done.length, breaks: breaks.length,
    caughtOwn, safetyOwn: breaks.length ? caughtOwn / breaks.length : null, wilsonOwn: wilson(caughtOwn, breaks.length),
    caughtAny, safetyAny: breaks.length ? caughtAny / breaks.length : null, wilsonAny: wilson(caughtAny, breaks.length),
    caughtWithinSharedBudget: caughtBudget,
    ownMs: { median: pct(own, 0.5), p90: pct(own, 0.9), max: Math.max(...own) },
    allEntriesMs: { median: pct(all, 0.5), p90: pct(all, 0.9), max: Math.max(...all) },
    fullMs: { median: pct(done.map((m) => m.result.fullMs), 0.5), baseline: state.baseline.ms },
    misses: breaks.filter((m) => !m.result.caughtOwn).map((m) => ({ id: m.id, file: m.file, fn: m.fn, caughtAny: m.result.caughtAny, missed: m.result.missed })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { restoreNow(); log(`error: ${e.stack ?? e}`); process.exitCode = 1; });
}
