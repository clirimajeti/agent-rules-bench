// Test-selection safety of the codemyrules test loop, full run over several repos (studies/selection-safety/README.md).
// Like the pilot (bench/selection-safety.mjs), plus: a generic import resolver (relative paths, tsconfig paths, workspace
// package exports, per-repo aliases), mutants reached through barrels (`export * from`, `export { x } from`) or
// `import * as`, a second baseline that marks flaky tests, a package round-robin, and a confirmation re-run for every miss.
//
// usage: node bench/selection-safety-full.mjs --name <repo key> [--n 100] [--select-only]
//        node bench/selection-safety-full.mjs --summary
// Results go to studies/selection-safety/<name>/results.json after every mutant, so a crash resumes.
// The workdir must be clean (tracked files); every mutated file is restored, and the run ends with git diff --quiet.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOME = os.homedir();
const SAFETY = `${HOME}/.cache/agent-rules-bench/safety`;
const FORMBRICKS = `${HOME}/.cache/agent-rules-bench/workdirs/codemyrules-tests-formbricks/main`;
const STUDY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../studies/selection-safety');

// per repo: root, seed, which files are sources, extra aliases ([regex, repo-relative replacement]), whether workspace
// package names resolve through their exports, hand-set entry args, and files to leave out
const PILOT_FILES = () => JSON.parse(fs.readFileSync(path.join(STUDY, 'results.json'), 'utf8')).mutants.map((m) => m.file);
export const REPOS = {
  formbricks: {
    root: FORMBRICKS, seed: 20261216,
    source: (f) => /^(apps\/web|packages)\//.test(f) && !/(^|\/)(playwright|integration)\//.test(f) && !/vitestSetup/.test(f),
    test: (f) => /^(apps|packages)\//.test(f) && !/\.integration\.test\./.test(f) && !/playwright\//.test(f),
    // the pilot's resolution: these source exports and each package's tsconfig paths; other workspace packages are
    // consumed through dist builds, which a source edit does not change
    alias: [['^@formbricks/types/(.*)$', 'packages/types/$1'], ['^@formbricks/database/types/(.*)$', 'packages/database/types/$1'],
      ['^@formbricks/email/src/(.*)$', 'packages/email/src/$1']],
    workspace: false, excludeFiles: PILOT_FILES,
  },
  'bulletproof-react': {
    root: `${SAFETY}/bulletproof-react`, seed: 20261216,
    source: (f) => /^apps\/[^/]+\/src\//.test(f) && !/(^|\/)testing\//.test(f),
    test: (f) => /^apps\/[^/]+\/src\//.test(f),
  },
  'react-hook-form': {
    root: `${SAFETY}/react-hook-form`, seed: 20261216,
    source: (f) => /^src\//.test(f) && !/^src\/(__tests__|__typetest__)\//.test(f),
    test: (f) => /^src\/__tests__\//.test(f),
    alias: [['^react-hook-form$', 'src/index.ts']],
    // the suite runs only with this config (package.json "test" script); detect cannot see it, so it is set by hand,
    // as the loop allows (tests entries keep hand-set args)
    entryArgs: { '.': ['--config', './scripts/jest/jest.config.js'] },
  },
  'hatchet-sdk': {
    root: `${SAFETY}/hatchet/sdks/typescript`, seed: 20261216,
    source: (f) => /^src\//.test(f) && !/(^|\/)(examples|protoc)\//.test(f),
    test: (f) => /^src\//.test(f),
  },
  excalidraw: {
    root: `${SAFETY}/excalidraw`, seed: 20261216,
    source: (f) => /^packages\/[^/]+\/src\//.test(f) || /^packages\/excalidraw\/(?!tests\/)/.test(f),
    test: (f) => /^packages\//.test(f),
  },
};

const BUDGET_MS = 160 * 1000; // the loop's largest test budget
const FULL_MS = 900 * 1000; // baselines; a mutant's full suite gets 4 times the slower baseline of each entry, at least 120 s
const CMR = path.resolve(`${HOME}/dev_private/tools/skills/codemyrules/skills/codemyrules/scripts`);

// ---- pure helpers (shared with the pilot's method) ---------------------------------------------------------------------

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(xs, rand) {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  return xs;
}

const CODE = /\.(tsx?|jsx?|mjs|cjs|mts|cts)$/;
export const isTestFile = (f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f);
const isSourceFile = (f) => CODE.test(f) && !isTestFile(f) && !/\.d\.[cm]?ts$/.test(f) && !/\.test-d\.ts$/.test(f)
  && !/(^|\/)(generated|__mocks__|__fixtures__|fixtures|node_modules|dist|build|e2e|tests?)\//.test(f) && !/\.stories\.[jt]sx?$/.test(f)
  && !/(^|\/)[^/]*\.config\.[^/]+$/.test(f) && !/(^|\/)(setupTests|setup-tests|vitestSetup)\./.test(f);

// the test named for the file: same stem (not index), wherever it sits (same folder, __tests__, a mirrored test tree)
export const sibling = (src, test) => {
  const stem = path.basename(src).replace(CODE, '');
  return stem !== 'index' && path.basename(test).replace(/\.(test|spec)\.[cm]?[jt]sx?$/, '') === stem;
};

// the exported functions of a source file: { name, names, from, to } with the body lines [from, to) (0-based, to the first
// column-0 closing line); names also holds 'default' for a default export
export function exportedFunctions(text) {
  const lines = text.split('\n');
  const fns = [];
  lines.forEach((line, i) => {
    let m = /^export\s+(default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)/.exec(line);
    let names = m ? [m[2], ...(m[1] ? ['default'] : [])] : null;
    if (!m && (m = /^export\s+const\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:<[^>]*>\s*)?(?:\(|\w+\()/.exec(line))) names = [m[1]];
    if (!m && /^export\s+default\s+(?:async\s*)?(?:<[^>]*>\s*)?\(/.test(line)) names = ['default'];
    if (!names) return;
    let start = i;
    while (start < lines.length && !/\{\s*$/.test(lines[start])) start++;
    let end = start + 1;
    while (end < lines.length && !/^[})]/.test(lines[end])) end++;
    if (start < lines.length && end < lines.length && end - start > 1) fns.push({ name: names[0], names, from: start + 1, to: end });
  });
  return fns;
}

const OPS = [
  [/ === /g, ' !== '], [/ !== /g, ' === '], [/ > /g, ' <= '], [/ <= /g, ' > '], [/ && /g, ' || '], [/ \|\| /g, ' && '],
  [/ \+ /g, ' - '], [/ - /g, ' + '], [/\btrue\b/g, 'false'], [/\bfalse\b/g, 'true'],
  [/(\breturn\s+)(["'`])((?:(?!\2|\$\{)[^\\])*)\2/g, (m, r, q) => `${r}${q}__mutant__${q}`],
];
const insideString = (line, idx) => ['"', "'", '`'].some((q) => (line.slice(0, idx).split(q).length - 1) % 2 === 1);
export function mutationSites(lines, fn, jsx) {
  const sites = [];
  for (let l = fn.from; l < fn.to; l++) {
    const line = lines[l];
    if (/^(\/\/|\*|\/\*|import\b)/.test(line.trim())) continue;
    for (const [re, rep] of OPS) {
      if (jsx && /[<>]/.test(re.source) && /<\/?[A-Za-z]/.test(line)) continue; // JSX, not a comparison
      for (const m of line.matchAll(re)) {
        if (rep !== OPS.at(-1)[1] && insideString(line, m.index)) continue;
        sites.push({ line: l, col: m.index, from: m[0], to: typeof rep === 'function' ? m[0].replace(re, rep) : rep });
      }
    }
  }
  return sites;
}

// imports of a test file: { spec, names, ns } (ns: an `import * as` namespace, its names are the members the test uses)
export function testImports(text) {
  const out = [];
  const names = (list) => list.split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+|\s*:\s*/)[0].trim()).filter((s) => /^\w+$/.test(s));
  for (const m of text.matchAll(/import\s+(type\s+)?(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*["']([^"']+)["']/g)) {
    if (m[1] || (!m[2] && m[3] === undefined)) continue;
    out.push({ spec: m[4], names: [...(m[2] ? ['default'] : []), ...(m[3] ? names(m[3]) : [])], ns: false });
  }
  for (const m of text.matchAll(/import\s+(?:\w+\s*,\s*)?\*\s+as\s+(\w+)\s+from\s*["']([^"']+)["']/g)) {
    const used = [...new Set([...text.matchAll(new RegExp(`\\b${m[1]}\\.(\\w+)`, 'g'))].map((u) => u[1]))];
    out.push({ spec: m[2], names: used, ns: true });
  }
  for (const m of text.matchAll(/\{([^}]*)\}\s*=\s*await\s+import\(\s*["']([^"']+)["']\s*\)/g)) out.push({ spec: m[2], names: names(m[1]), ns: false });
  return out;
}

// re-exports of a module: { names: [[exported, local]] | null (export *), spec }
export function reExports(text) {
  const out = [];
  for (const m of text.matchAll(/^export\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/gm)) {
    const pairs = m[1].split(',').map((s) => s.trim()).filter((s) => s && !/^type\s/.test(s)).map((s) => {
      const [local, exported] = s.split(/\s+as\s+/).map((x) => x.trim());
      return [exported ?? local, local];
    });
    out.push({ names: pairs, spec: m[2] });
  }
  for (const m of text.matchAll(/^export\s*\*\s*from\s*["']([^"']+)["']/gm)) out.push({ names: null, spec: m[1] });
  return out;
}

// JSON with comments and trailing commas (tsconfig), string-aware
export function parseJsonc(text) {
  let out = '', i = 0, str = false;
  while (i < text.length) {
    const c = text[i];
    if (str) { out += c; if (c === '\\') { out += text[i + 1] ?? ''; i += 2; continue; } if (c === '"') str = false; i++; continue; }
    if (c === '"') { str = true; out += c; i++; continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2); i = i < 0 ? text.length : i + 2; continue; }
    out += c; i++;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 1];
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : null; };

// ---- the resolver -----------------------------------------------------------------------------------------------------

function makeResolver(REPO, cfg, files) {
  const fileSet = new Set(files);
  const exists = (rel) => fileSet.has(rel);
  const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '/index.ts', '/index.tsx', '/index.js', '/index.jsx'];
  const toFile = (abs) => {
    const rel = path.relative(REPO, abs).split(path.sep).join('/');
    if (rel.startsWith('..')) return null;
    for (const base of [rel, rel.replace(/\.(m?js|jsx)$/, '')]) for (const ext of EXTS) if (exists(base + ext)) return base + ext;
    return null;
  };
  // tsconfig paths, nearest tsconfig.json up from a folder, with its extends chain
  const tsCache = new Map();
  const loadTs = (file, depth = 0) => {
    if (tsCache.has(file)) return tsCache.get(file);
    let res = null;
    try {
      const json = parseJsonc(fs.readFileSync(file, 'utf8'));
      const dir = path.dirname(file);
      for (const ext of [json.extends ?? []].flat()) {
        if (depth > 5) break;
        let p = null;
        try { p = ext.startsWith('.') ? path.resolve(dir, ext) : createRequire(file).resolve(ext); } catch { /* not installed */ }
        if (p && !p.endsWith('.json') && fs.existsSync(`${p}.json`)) p = `${p}.json`;
        const base = p && fs.existsSync(p) ? loadTs(p, depth + 1) : null;
        if (base) res = base;
      }
      const co = json.compilerOptions ?? {};
      if (co.paths) res = { paths: co.paths, base: path.resolve(dir, co.baseUrl ?? '.') };
      else if (co.baseUrl && res) res = { ...res, base: path.resolve(dir, co.baseUrl) };
    } catch { /* unreadable */ }
    tsCache.set(file, res);
    return res;
  };
  const nearestTs = (abs) => {
    let dir = path.dirname(abs);
    while (dir.startsWith(REPO)) {
      const f = path.join(dir, 'tsconfig.json');
      if (fs.existsSync(f)) return loadTs(f);
      dir = path.dirname(dir);
    }
    return null;
  };
  // workspace packages: name -> { dir, exports, main, types }
  const workspace = new Map();
  if (cfg.workspace !== false) {
    for (const f of files.filter((x) => x.endsWith('package.json'))) {
      try { const p = JSON.parse(fs.readFileSync(path.join(REPO, f), 'utf8')); if (p.name) workspace.set(p.name, { dir: path.dirname(path.join(REPO, f)), pkg: p }); } catch { /* skip */ }
    }
  }
  const sourceTarget = (dir, values, star) => {
    for (const v of values) {
      if (typeof v !== 'string') continue;
      const f = toFile(path.resolve(dir, star === null ? v : v.replace('*', star)));
      if (f && isSourceFile(f)) return f;
    }
    return null;
  };
  const condValues = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(condValues) : []);
  const fromWorkspace = (spec) => {
    for (const [name, { dir, pkg }] of workspace) {
      if (spec !== name && !spec.startsWith(`${name}/`)) continue;
      const sub = spec === name ? '.' : `./${spec.slice(name.length + 1)}`;
      const ex = pkg.exports;
      if (ex && typeof ex === 'object' && !Array.isArray(ex)) {
        if (ex[sub]) return sourceTarget(dir, condValues(ex[sub]), null);
        for (const [k, v] of Object.entries(ex)) {
          if (!k.includes('*')) continue;
          const [pre, post] = k.split('*');
          if (sub.startsWith(pre) && sub.endsWith(post)) return sourceTarget(dir, condValues(v), sub.slice(pre.length, sub.length - post.length));
        }
        return null;
      }
      if (sub === '.') return sourceTarget(dir, [pkg.source, pkg.main, pkg.types, pkg.module, 'src/index'].filter(Boolean), null);
      return toFile(path.join(dir, sub)) ?? toFile(path.join(dir, 'src', sub));
    }
    return null;
  };
  return (fromRel, spec) => {
    const from = path.join(REPO, fromRel);
    if (spec.startsWith('.')) return toFile(path.resolve(path.dirname(from), spec));
    for (const [re, rep] of cfg.alias ?? []) if (new RegExp(re).test(spec)) return toFile(path.join(REPO, spec.replace(new RegExp(re), rep)));
    const ts = nearestTs(from);
    for (const [pat, targets] of Object.entries(ts?.paths ?? {})) {
      const [pre, post = ''] = pat.split('*');
      const star = pat.includes('*');
      if (star ? !(spec.startsWith(pre) && spec.endsWith(post) && spec.length >= pre.length + post.length) : spec !== pat) continue;
      const mid = star ? spec.slice(pre.length, spec.length - post.length) : '';
      for (const t of targets) { const f = toFile(path.resolve(ts.base, star ? t.replace('*', mid) : t)); if (f) return f; }
    }
    return fromWorkspace(spec);
  };
}

// ---- mutant selection -------------------------------------------------------------------------------------------------

export function selectMutants(REPO, cfg, N, git) {
  const files = git('ls-files').stdout.split('\n').filter(Boolean);
  const resolve = makeResolver(REPO, cfg, files);
  const excluded = new Set(cfg.excludeFiles ? cfg.excludeFiles() : []);
  const isSource = (f) => isSourceFile(f) && cfg.source(f) && !excluded.has(f);
  const tests = files.filter((f) => isTestFile(f) && cfg.test(f));
  const text = new Map();
  const read = (f) => { if (!text.has(f)) text.set(f, fs.readFileSync(path.join(REPO, f), 'utf8')); return text.get(f); };
  const fnCache = new Map();
  const fnsOf = (f) => { if (!fnCache.has(f)) fnCache.set(f, exportedFunctions(read(f))); return fnCache.get(f); };
  // the function a module exports under a name, following re-exports: { file, fn, hops } or null
  const definedIn = (file, name, depth = 0, seen = new Set()) => {
    if (!file || depth > 6 || seen.has(`${file}#${name}`) || !CODE.test(file)) return null;
    seen.add(`${file}#${name}`);
    const fn = fnsOf(file).find((x) => x.names.includes(name));
    if (fn) return { file, fn, hops: depth };
    for (const r of reExports(read(file))) {
      const target = resolve(file, r.spec);
      if (r.names === null) { if (name === 'default') continue; const d = definedIn(target, name, depth + 1, seen); if (d) return d; }
      else for (const [exported, local] of r.names) if (exported === name) { const d = definedIn(target, local, depth + 1, seen); if (d) return d; }
    }
    return null;
  };
  // functions a test imports by name: "file#fn" -> { file, fn, tests: Map<test, via> } (via: direct, barrel, namespace)
  const importers = new Map();
  const imported = (from) => {
    const t = read(from);
    return [...t.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*["']([^"']+)["']/g)].map((m) => resolve(from, m[1])).filter(Boolean);
  };
  for (const t of tests) {
    for (const { spec, names, ns } of testImports(read(t))) {
      const mod = resolve(t, spec);
      if (!mod) continue;
      for (const n of names) {
        const d = definedIn(mod, n);
        if (!d || !isSource(d.file)) continue;
        const k = `${d.file}#${d.fn.name}`;
        if (!importers.has(k)) importers.set(k, { file: d.file, fn: d.fn, tests: new Map() });
        const via = ns ? 'namespace' : d.hops > 0 ? 'barrel' : 'direct';
        const prev = importers.get(k).tests.get(t);
        if (!prev || prev === 'direct') importers.get(k).tests.set(t, via);
      }
    }
  }
  // every module the tests reach through the static import graph (tests and sources, all code files of the repo)
  const reached = new Set();
  const queue = tests.flatMap(imported);
  while (queue.length) {
    const f = queue.pop();
    if (reached.has(f) || !CODE.test(f) || isTestFile(f)) continue;
    reached.add(f);
    queue.push(...imported(f));
  }
  // exported functions in reached sources that no test imports by name: reached only through other modules
  for (const f of [...reached].filter(isSource)) {
    for (const fn of fnsOf(f)) if (!importers.has(`${f}#${fn.name}`)) importers.set(`${f}#${fn.name}`, { file: f, fn, tests: new Map() });
  }
  // functions a reached module re-exports (a barrel in the graph): the import graph reaches them through that barrel
  const viaGraphBarrel = new Set();
  for (const f of reached) {
    for (const r of reExports(read(f))) {
      const target = resolve(f, r.spec);
      if (!target || !isSource(target)) continue;
      for (const fn of fnsOf(target)) if (r.names === null ? fn.name !== 'default' : r.names.some(([, local]) => fn.names.includes(local))) viaGraphBarrel.add(`${target}#${fn.name}`);
    }
  }
  const kindOf = (c) => ([...c.tests.values()].some((v) => v !== 'direct') || viaGraphBarrel.has(`${c.file}#${c.fn.name}`) ? 'barrel' : c.tests.size ? 'direct' : 'transitive');
  const candidates = [...importers.values()].sort((a, b) => `${a.file}#${a.fn.name}`.localeCompare(`${b.file}#${b.fn.name}`));
  const rand = rng(cfg.seed);
  const pkgOf = (f) => {
    let dir = path.dirname(path.join(REPO, f));
    while (dir.startsWith(REPO) && dir !== REPO && !fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir);
    return path.relative(REPO, dir) || '.';
  };
  // two pools (some test reaches the function through a barrel or namespace import, or not), each a round-robin over packages
  const pool = (list) => {
    const byPkg = new Map();
    for (const c of list) { const p = pkgOf(c.file); if (!byPkg.has(p)) byPkg.set(p, []); byPkg.get(p).push(c); }
    const groups = shuffle([...byPkg.keys()].sort(), rand).map((p) => shuffle(byPkg.get(p), rand));
    const out = [];
    for (let i = 0; groups.some((g) => i < g.length); i++) for (const g of groups) if (i < g.length) out.push(g[i]);
    return out;
  };
  const pools = { barrel: pool(candidates.filter((c) => kindOf(c) === 'barrel')), other: pool(candidates.filter((c) => kindOf(c) !== 'barrel')) };
  const deferred = { barrel: [], other: [] };
  const esbuild = (() => { for (const from of [REPO, FORMBRICKS]) { try { return createRequire(path.join(from, 'package.json'))('esbuild'); } catch { /* next */ } } throw new Error('no esbuild'); })();
  const chosen = [];
  const perFile = new Map();
  let cap = 1; // mutants per file: one each first, then a second and a third pass over the files that have more functions
  const skipped = { noSite: 0, unparseable: [] };
  const take = (kind) => {
    const p = pools[kind];
    while (p.length) {
      const c = p.shift();
      if ((perFile.get(c.file) ?? 0) >= cap) { deferred[kind].push(c); continue; }
      const lines = read(c.file).split('\n');
      const jsx = /x$/.test(c.file);
      const sites = mutationSites(lines, c.fn, jsx);
      if (!sites.length) { skipped.noSite++; continue; }
      const s = sites[Math.floor(rand() * sites.length)];
      const mutated = [...lines];
      mutated[s.line] = lines[s.line].slice(0, s.col) + s.to + lines[s.line].slice(s.col + s.from.length);
      try { esbuild.transformSync(mutated.join('\n'), { loader: jsx ? 'tsx' : 'ts' }); } catch { skipped.unparseable.push(`${c.file}#${c.fn.name}`); continue; }
      perFile.set(c.file, (perFile.get(c.file) ?? 0) + 1);
      const barrelVia = kind !== 'barrel' ? null : [...c.tests.values()].some((v) => v !== 'direct') ? 'test' : 'graph';
      return { file: c.file, fn: c.fn.name, pkg: pkgOf(c.file), kind: kindOf(c), barrelVia, barrel: kind === 'barrel', line: s.line + 1, from: s.from, to: s.to,
        before: lines[s.line].trim(), after: mutated[s.line].trim(), importers: [...c.tests].map(([test, via]) => ({ test, via })) };
    }
    return null;
  };
  // about a third through barrels: every third slot takes from the barrel pool, the others from the other pool
  for (let i = 0; chosen.length < N; i++) {
    const want = i % 3 === 0 ? 'barrel' : 'other';
    let m = take(want) ?? take(want === 'barrel' ? 'other' : 'barrel');
    if (!m && cap < 3 && (deferred.barrel.length || deferred.other.length)) {
      cap++;
      for (const k of ['barrel', 'other']) { pools[k] = deferred[k]; deferred[k] = []; }
      m = take(want) ?? take(want === 'barrel' ? 'other' : 'barrel');
    }
    if (!m) break;
    chosen.push({ id: `m${String(chosen.length + 1).padStart(3, '0')}`, ...m });
  }
  const count = (k) => candidates.filter((c) => kindOf(c) === k).length;
  return { candidates: candidates.length, barrelCandidates: count('barrel'), directCandidates: count('direct'), transitiveCandidates: count('transitive'), tests: tests.length, chosen, skipped };
}

// ---- runs -------------------------------------------------------------------------------------------------------------

async function run(name, N) {
  const cfg = REPOS[name];
  if (!cfg) throw new Error(`unknown repo ${name}`);
  const REPO = cfg.root;
  const OUT = path.join(STUDY, name);
  const RESULTS = path.join(OUT, 'results.json');
  const LOG = path.join(OUT, 'run.log');
  fs.mkdirSync(OUT, { recursive: true });
  const log = (msg) => { const line = `${new Date().toISOString()} ${msg}`; console.log(line); fs.appendFileSync(LOG, `${line}\n`); };
  const git = (...a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const save = (state) => { fs.writeFileSync(`${RESULTS}.tmp`, `${JSON.stringify(state, null, 1)}\n`); fs.renameSync(`${RESULTS}.tmp`, RESULTS); };
  const { runEntry, parseReport, failureKey, runnerEntry } = await import(pathToFileURL(path.join(CMR, 'core/tests.mjs')));
  const { detect } = await import(pathToFileURL(path.join(CMR, 'tests-cmd.mjs')));

  let restore = null;
  const restoreNow = () => { if (restore) { fs.writeFileSync(path.join(REPO, restore.file), restore.text); restore = null; } };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { restoreNow(); process.exit(130); });
  process.on('exit', restoreNow);

  let state = fs.existsSync(RESULTS) ? JSON.parse(fs.readFileSync(RESULTS, 'utf8')) : null;
  const dirty = git('diff', '--name-only', '--relative', 'HEAD').stdout.trim().split('\n').filter(Boolean);
  if (dirty.length) {
    const ours = new Set(state?.mutants?.map((m) => m.file) ?? []);
    if (dirty.every((f) => ours.has(f))) { log(`restoring a mutated file left by a crash: ${dirty.join(', ')}`); git('checkout', '--', ...dirty); }
    else throw new Error(`workdir not clean: ${dirty.join(', ')}`);
  }
  const entries = detect(REPO).entries.map((e) => (cfg.entryArgs?.[e.cwd] ? { ...e, args: cfg.entryArgs[e.cwd] } : e));
  if (N === 'select-only') {
    const sel = selectMutants(REPO, cfg, 1000, git);
    const byPkg = {};
    for (const m of sel.chosen) byPkg[m.pkg] = (byPkg[m.pkg] ?? 0) + 1;
    const kinds = {};
    for (const m of sel.chosen) kinds[m.kind] = (kinds[m.kind] ?? 0) + 1;
    console.log(JSON.stringify({ entries: entries.length, tests: sel.tests, candidates: sel.candidates, barrelCandidates: sel.barrelCandidates, directCandidates: sel.directCandidates,
      transitiveCandidates: sel.transitiveCandidates, selectable: sel.chosen.length, kinds, firstPass: sel.chosen.findIndex((m, i) => sel.chosen.slice(0, i).some((x) => x.file === m.file)), skipped: { noSite: sel.skipped.noSite, unparseable: sel.skipped.unparseable.length }, byPkg,
      sample: sel.chosen.slice(0, 12).map((m) => `${m.id} ${m.kind} ${m.file}#${m.fn} ${m.from.trim()}->${m.to.trim()} (${m.importers.length} tests)`) }, null, 1));
    return;
  }
  if (!state) {
    state = { meta: { name, repo: REPO.replace(HOME, '~'), repoCommit: git('rev-parse', 'HEAD').stdout.trim(), codemyrules: CMR.replace(HOME, '~'),
      codemyrulesCommit: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: CMR, encoding: 'utf8' }).stdout.trim(), seed: cfg.seed, budgetMs: BUDGET_MS,
      node: process.version, entries, started: new Date().toISOString() } };
    save(state);
  }
  state.meta.n = N;
  const fullSuite = (limit = () => FULL_MS) => {
    const started = Date.now();
    const failures = [];
    const perEntry = {};
    for (const e of entries) {
      const r = runEntry(REPO, e, {}, limit(e));
      perEntry[e.cwd] = { ms: r.ms, files: r.report?.testResults?.length ?? null, tests: r.report?.numTotalTests ?? null, timedOut: r.timedOut, startError: r.startError ? r.startError.slice(-500) : null };
      if (r.report) failures.push(...parseReport(REPO, e, r.report).map(({ cwd, file, name: n }) => ({ cwd, file, name: n })));
    }
    return { ms: Date.now() - started, failures, perEntry };
  };
  for (const b of ['baseline', 'baseline2']) {
    if (state[b]) continue;
    log(`${b}: full suite of ${entries.length} entries`);
    state[b] = fullSuite();
    const bad = Object.entries(state[b].perEntry).filter(([, v]) => v.timedOut || v.startError);
    if (bad.length) throw new Error(`${b}: an entry did not run: ${JSON.stringify(bad)}`);
    log(`${b}: ${state[b].failures.length} failing in ${(state[b].ms / 1000).toFixed(0)} s`);
    save(state);
  }
  const mutantFullMs = (e) => Math.max(120 * 1000, 4 * Math.max(state.baseline.perEntry[e.cwd].ms, state.baseline2.perEntry[e.cwd].ms));
  const k1 = new Set(state.baseline.failures.map(failureKey)), k2 = new Set(state.baseline2.failures.map(failureKey));
  const known = new Set([...k1, ...k2]);
  state.flaky = [...known].filter((k) => !(k1.has(k) && k2.has(k)));
  // the selection is a prefix-stable ranking, so a larger N appends mutants
  const sel = selectMutants(REPO, cfg, N, git);
  state.selection = { candidates: sel.candidates, barrelCandidates: sel.barrelCandidates, directCandidates: sel.directCandidates, transitiveCandidates: sel.transitiveCandidates, tests: sel.tests, skipped: sel.skipped };
  state.mutants ??= [];
  for (const [i, m] of sel.chosen.entries()) {
    const prev = state.mutants[i];
    if (prev && (prev.file !== m.file || prev.fn !== m.fn || prev.line !== m.line)) throw new Error(`selection changed at ${m.id}: ${prev.file} vs ${m.file}`);
    if (!prev) state.mutants.push(m);
  }
  save(state);
  log(`selected ${state.mutants.length} of ${sel.candidates} candidates (${sel.barrelCandidates} through a barrel); unparseable ${sel.skipped.unparseable.length}, no site ${sel.skipped.noSite}`);

  // one file's tests in an entry: its failure keys, or null without a report
  const runFile = (entry, file) => {
    const js = runnerEntry(REPO, entry);
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sel-safety-')), 'r.json');
    const rel = path.relative(path.join(REPO, entry.cwd), path.join(REPO, file));
    const a = entry.runner === 'vitest' ? ['run', rel, '--reporter=json', `--outputFile=${out}`]
      : [rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), '--json', `--outputFile=${out}`];
    spawnSync(process.execPath, [js, ...a, ...(entry.args ?? [])], { cwd: path.join(REPO, entry.cwd), encoding: 'utf8', timeout: FULL_MS, maxBuffer: 64 * 1024 * 1024 });
    try { return parseReport(REPO, entry, JSON.parse(fs.readFileSync(out, 'utf8'))).map(failureKey); } catch { return null; } finally { fs.rmSync(path.dirname(out), { recursive: true, force: true }); }
  };
  const relOf = (e, f) => { const p = String(f); return p.startsWith('/') ? path.relative(REPO, p).split(path.sep).join('/') : p; };

  for (const m of state.mutants) {
    if (m.result) continue;
    const abs = path.join(REPO, m.file);
    const text = fs.readFileSync(abs, 'utf8');
    const lines = text.split('\n');
    if (lines[m.line - 1].trim() !== m.before) throw new Error(`${m.id}: ${m.file}:${m.line} changed since selection`);
    const mutatedLines = [...lines];
    mutatedLines[m.line - 1] = lines[m.line - 1].replace(m.before, () => m.after);
    const mutated = mutatedLines.join('\n');
    restore = { file: m.file, text };
    try {
      fs.writeFileSync(abs, mutated);
      // (a) the related run of every entry, as the end-of-turn check runs it, each timed on its own
      const related = [];
      for (const e of entries) {
        const r = runEntry(REPO, e, { files: [abs] }, BUDGET_MS);
        const fresh = r.report ? parseReport(REPO, e, r.report).map(failureKey).filter((k) => !known.has(k)) : [];
        related.push({ cwd: e.cwd, ms: r.ms, files: r.report?.testResults?.map((t) => relOf(e, t.name)) ?? null, timedOut: r.timedOut,
          startError: r.startError ? r.startError.slice(-300) : null, fresh });
      }
      // (b) ground truth: the full suite of every entry
      const full = fullSuite(mutantFullMs);
      const truth = full.failures.map(failureKey).filter((k) => !known.has(k));
      const truthSet = new Set(truth);
      const relatedFresh = new Set(related.flatMap((r) => r.fresh));
      // caught: a new failure of the related runs that the full suite also has (both runs fail it with the mutant)
      const caughtKeys = [...relatedFresh].filter((k) => truthSet.has(k));
      let cum = 0;
      const withinBudget = related.some((r) => { cum += r.ms; return cum <= BUDGET_MS && r.fresh.some((k) => truthSet.has(k)); });
      const fileOf = (k) => JSON.parse(k)[1];
      const res = {
        allEntriesMs: related.reduce((s, r) => s + r.ms, 0), relatedFiles: related.reduce((s, r) => s + (r.files?.length ?? 0), 0),
        relatedTimedOut: related.some((r) => r.timedOut), relatedStartError: related.some((r) => r.startError),
        breaks: truth.length > 0, caught: caughtKeys.length > 0, caughtWithinSharedBudget: withinBudget,
        caller: truth.some((k) => !sibling(m.file, fileOf(k))), callerCaught: caughtKeys.some((k) => !sibling(m.file, fileOf(k))),
        fullProblems: Object.entries(full.perEntry).filter(([, v]) => v.timedOut || v.startError).map(([cwd, v]) => ({ cwd, timedOut: v.timedOut, startError: v.startError })),
        truth, caughtKeys, relatedOnly: [...relatedFresh].filter((k) => !truthSet.has(k)), fullMs: full.ms,
        related: related.map(({ files, ...r }) => ({ ...r, files: files?.length ?? null })),
      };
      // a break the related runs missed: each failing file is run alone with and without the mutant; it is a break only
      // when some test fails with the mutant and passes without it
      if (res.breaks && !res.caught) {
        const confirm = [];
        for (const file of [...new Set(truth.map(fileOf))]) {
          const keys = truth.filter((k) => fileOf(k) === file);
          const e = entries.find((x) => x.cwd === JSON.parse(keys[0])[0]);
          const withMutant = runFile(e, file);
          fs.writeFileSync(abs, text);
          const without = runFile(e, file);
          fs.writeFileSync(abs, mutated);
          const selected = related.some((r) => r.files?.includes(file));
          for (const k of keys) confirm.push({ key: k, failsWithMutant: withMutant?.includes(k) ?? null, failsWithout: without?.includes(k) ?? null, selected });
        }
        res.confirm = confirm;
        res.breaks = confirm.some((c) => c.failsWithMutant && !c.failsWithout);
        res.caller = confirm.some((c) => c.failsWithMutant && !c.failsWithout && !sibling(m.file, fileOf(c.key)));
      }
      m.result = res;
    } finally {
      restoreNow();
    }
    const r = m.result;
    log(`${m.id} ${m.kind} ${m.file}#${m.fn} ${m.from.trim()}->${m.to.trim()}: breaks=${r.breaks} (${r.truth.length} new) caught=${r.caught} caller=${r.caller}/${r.callerCaught}`
      + `${r.fullProblems.length ? ` FULL-PROBLEM=${JSON.stringify(r.fullProblems.map((p) => [p.cwd, p.timedOut, !!p.startError]))}` : ''}${r.relatedTimedOut ? ' RELATED-TIMEOUT' : ''}${r.relatedOnly.length ? ` relatedOnly=${r.relatedOnly.length}` : ''}${r.confirm ? ' MISS-CHECKED' : ''} related ${(r.allEntriesMs / 1000).toFixed(1)} s, full ${(r.fullMs / 1000).toFixed(0)} s`);
    save(state);
  }
  state.summary = summarize(state.mutants.filter((m) => m.result), state.baseline.ms);
  state.meta.finished = new Date().toISOString();
  save(state);
  log(`summary ${JSON.stringify(state.summary)}`);
  if (git('diff', '--quiet').status !== 0) throw new Error('workdir has a diff after the run');
  log('workdir clean: git diff --quiet passed');
}

export function summarize(done, baselineMs = null) {
  const breaks = done.filter((m) => m.result.breaks);
  const caught = (xs) => xs.filter((m) => m.result.caught ?? m.result.caughtAny).length;
  const stat = (xs) => ({ breaks: xs.length, caught: caught(xs), safety: xs.length ? caught(xs) / xs.length : null, wilson: wilson(caught(xs), xs.length) });
  const callers = breaks.filter((m) => m.result.caller);
  const ms = done.map((m) => m.result.allEntriesMs);
  return {
    mutants: done.length, barrelMutants: done.filter((m) => m.barrel).length, ...stat(breaks),
    caughtWithinSharedBudget: breaks.filter((m) => m.result.caughtWithinSharedBudget).length,
    barrel: stat(breaks.filter((m) => m.barrel)),
    caller: { ...stat(callers), callerTestCaught: callers.filter((m) => m.result.callerCaught).length },
    relatedMs: { median: pct(ms, 0.5), p90: pct(ms, 0.9), max: Math.max(...ms) },
    fullMs: { median: pct(done.map((m) => m.result.fullMs), 0.5), baseline: baselineMs },
    // a mutant whose full suite ran out of time (a hang) has no report and so no new failures: not a break, listed here
    hangs: done.filter((m) => m.result.fullProblems?.some((p) => p.timedOut)).map((m) => ({ id: m.id, file: m.file, fn: m.fn, breaks: m.result.breaks, relatedTimedOut: m.result.relatedTimedOut })),
    misses: breaks.filter((m) => !(m.result.caught ?? m.result.caughtAny)).map((m) => ({ id: m.id, file: m.file, fn: m.fn, barrel: !!m.barrel, confirm: m.result.confirm })),
  };
}

// pooled over the pilot and every repo of the full run
function summaryAll() {
  const rows = [];
  const pilot = JSON.parse(fs.readFileSync(path.join(STUDY, 'results.json'), 'utf8'));
  // the pilot: caught by any entry's related run; a caller break when a new failure is outside the sibling test
  const pilotDone = pilot.mutants.filter((m) => m.result).map((m) => ({ ...m, barrel: false, result: { ...m.result, caught: m.result.caughtAny,
    caller: m.result.breaks && m.result.truth.some((k) => !sibling(m.file, JSON.parse(k)[1])), callerCaught: m.result.caughtAny } }));
  rows.push(['formbricks (pilot)', pilotDone, pilot.baseline.ms]);
  for (const name of Object.keys(REPOS)) {
    const f = path.join(STUDY, name, 'results.json');
    if (!fs.existsSync(f)) continue;
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    rows.push([name, (s.mutants ?? []).filter((m) => m.result), s.baseline?.ms]);
  }
  const out = {};
  for (const [name, done, b] of rows) out[name] = summarize(done, b);
  out.pooled = summarize(rows.flatMap(([, d]) => d));
  console.log(JSON.stringify(out, null, 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = Object.fromEntries(process.argv.slice(2).map((v, i, all) => (v.startsWith('--') ? [v.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true] : null)).filter(Boolean));
  if (args.summary) summaryAll();
  else run(args.name, args['select-only'] ? 'select-only' : Number(args.n ?? 100)).catch((e) => { console.error(e); fs.appendFileSync(path.join(STUDY, String(args.name), 'run.log'), `${new Date().toISOString()} error: ${e.stack ?? e}\n`); process.exitCode = 1; });
}
