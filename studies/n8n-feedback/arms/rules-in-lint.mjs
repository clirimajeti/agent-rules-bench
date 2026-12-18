// rules_nohook: the six conventions as rules of n8n's own lint, the way a team adds rules to code that already breaks
// them. In each package that a convention covers:
//   - eslint.conventions.config.mjs: the package's own layer of @n8n/eslint-config with its rules off (for its
//     parsers, as n8n's nodes-base does in eslint.oxlint-residual.config.mjs), plus the six rules on their files;
//   - eslint-suppressions.json: every violation the package has now (ESLint bulk suppressions, in the file that
//     ESLint reads by itself), so only new ones fail;
//   - its eslint.config.mjs gets the six rules too, so a plain `pnpm exec eslint <files>` (what n8n's AGENTS.md tells
//     agents to run) reports them, not only `pnpm lint`;
//   - its `lint` script runs that ESLint pass first: some of n8n's own checks fail in a copy without a full build
//     (nodes-base: generated metadata), and a pass after them would never run.
// The rules themselves: scripts/lint-conventions/ (the checkers of Plan 7, unchanged). Run in the copy, after install.
//   node rules-in-lint.mjs [<n8n-conventions folder>]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CONV = process.argv[2] ?? path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'n8n-conventions');
const { conventions, TESTS } = await import(path.join(CONV, 'plugin', 'conventions.mjs'));
const PLUGIN = 'scripts/lint-conventions';
// ponytail: these four packages are where the conventions' globs land; repositories-compose ('packages/**') is not
// added to other packages (the agents of Plan 7 changed only cli, nodes-base, @n8n/db and @n8n/api-types).
export const PACKAGES = [
  { dir: 'packages/cli', src: ['src'], layer: 'backend' },
  { dir: 'packages/@n8n/db', src: ['src'], layer: 'backend' },
  { dir: 'packages/nodes-base', src: ['nodes', 'credentials', 'utils'], layer: 'nodes' },
  { dir: 'packages/frontend/editor-ui', src: ['src'], layer: 'frontend' },
];
const CONFIG = 'eslint.conventions.config.mjs', SUPPRESSIONS = 'eslint-suppressions.json';
const ESLINT = (src) => `eslint ${src.join(' ')} --config ${CONFIG} --suppressions-location ${SUPPRESSIONS} --quiet`;

// a glob of the copy root, as seen from the package; null when it is not in the package
export function local(glob, dir) {
  if (glob.startsWith(`${dir}/`)) return glob.slice(dir.length + 1);
  if (glob.startsWith('packages/**/')) return glob.slice('packages/'.length);
  return null;
}

export function config(pkg) {
  const blocks = conventions.flatMap((c) => {
    const files = c.files.map((g) => local(g, pkg.dir)).filter(Boolean);
    if (!files.length) return [];
    const ignores = [...(c.ignores ?? []).map((g) => local(g, pkg.dir)).filter(Boolean), ...TESTS];
    return [`\t{ files: ${JSON.stringify(files)}, ignores: ${JSON.stringify(ignores)}, rules: { 'n8n-conventions/${c.id}': 'error' } },`];
  });
  const up = path.relative(pkg.dir, PLUGIN);
  return blocks.length ? `// The project's conventions as lint rules (${PLUGIN}). The violations that the code had when they came in are
// suppressed in ${SUPPRESSIONS}; only new ones fail.
import { ${pkg.layer}Config } from '@n8n/eslint-config/${pkg.layer}';
import conventions from '${up}/index.mjs';

// the layer's parsers, without its rules and without type information, which these rules do not use
const parsersOnly = ${pkg.layer}Config.map((c) => ({
	...c,
	rules: Object.fromEntries(Object.keys(c.rules ?? {}).map((r) => [r, 'off'])),
	...(c.languageOptions?.parserOptions && { languageOptions: { ...c.languageOptions, parserOptions: { ...c.languageOptions.parserOptions, projectService: false } } }),
}));

export const conventionRules = [
\t{ plugins: { 'n8n-conventions': conventions } },
${blocks.join('\n')}
];

export default [...parsersOnly, ...conventionRules];
` : null;
}

// The package's own eslint.config.mjs with the six rules after its own config.
export function withConventions(text) {
  const head = 'export default defineConfig(';
  if (text.split(head).length !== 2) throw new Error(`expected "${head}" once in eslint.config.mjs`);
  return `${text.replace(head, 'const n8nConfig = defineConfig(')}
// The project's conventions as lint rules (${CONFIG}). The violations that the code had when they came in are
// suppressed in ${SUPPRESSIONS}; only new ones fail.
import { conventionRules } from './${CONFIG}';

export default [...n8nConfig, ...conventionRules];
`;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  fs.mkdirSync(PLUGIN, { recursive: true });
  fs.copyFileSync(path.join(CONV, 'plugin', 'index.js'), path.join(PLUGIN, 'index.mjs'));
  fs.copyFileSync(path.join(CONV, 'plugin', 'conventions.mjs'), path.join(PLUGIN, 'conventions.mjs'));
  for (const pkg of PACKAGES) {
    const text = config(pkg);
    if (!text) continue;
    fs.writeFileSync(path.join(pkg.dir, CONFIG), text);
    fs.writeFileSync(path.join(pkg.dir, 'eslint.config.mjs'), withConventions(fs.readFileSync(path.join(pkg.dir, 'eslint.config.mjs'), 'utf8')));
    const pj = path.join(pkg.dir, 'package.json'), json = JSON.parse(fs.readFileSync(pj, 'utf8'));
    json.scripts.lint = `${ESLINT(pkg.src)} && ${json.scripts.lint}`;
    fs.writeFileSync(pj, `${JSON.stringify(json, null, 2)}\n`);
    execFileSync('pnpm', ['exec', 'eslint', ...pkg.src, '--config', CONFIG, '--suppress-all', '--suppressions-location', SUPPRESSIONS, '--quiet'], { cwd: pkg.dir, stdio: ['ignore', 'ignore', 'inherit'] });
    execFileSync('pnpm', ['exec', ...ESLINT(pkg.src).split(' ')], { cwd: pkg.dir, stdio: 'inherit' }); // must pass now
  }
}
