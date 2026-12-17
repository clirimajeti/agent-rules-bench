import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportedFunctions, parseJsonc, reExports, sibling, testImports, wilson } from '../selection-safety-full.mjs';

test('testImports reads named, default, namespace and dynamic imports, and skips type-only ones', () => {
  const text = `import def, { a, b as c } from './x';\nimport type { T } from './t';\nimport * as ns from '@/y';\nns.one(); ns.two;\nconst { d } = await import('./z');`;
  assert.deepEqual(testImports(text), [
    { spec: './x', names: ['default', 'a', 'b'], ns: false },
    { spec: '@/y', names: ['one', 'two'], ns: true },
    { spec: './z', names: ['d'], ns: false },
  ]);
});

test('reExports reads named re-exports with renames and export *', () => {
  assert.deepEqual(reExports(`export { a, b as c, type T } from './m';\nexport * from "./n";\nexport * as ns from './o';`), [
    { names: [['a', 'a'], ['c', 'b']], spec: './m' },
    { names: null, spec: './n' },
  ]);
});

test('exportedFunctions finds named, default and arrow exports with their body lines', () => {
  const text = 'export default function f(a) {\n  return a;\n}\nexport const g = (x) => {\n  return x;\n};\nexport default <T>(v: T) => {\n  return v;\n};';
  assert.deepEqual(exportedFunctions(text).map((f) => [f.name, f.names, f.from, f.to]), [
    ['f', ['f', 'default'], 1, 2], ['g', ['g'], 4, 5], ['default', ['default'], 7, 8],
  ]);
});

test('parseJsonc keeps "@/*" in strings and drops comments and trailing commas', () => {
  assert.deepEqual(parseJsonc('{ // c\n "paths": { "@/*": ["./*"], }, /* b */ }'), { paths: { '@/*': ['./*'] } });
});

test('sibling is the test named for the file, except index', () => {
  assert.equal(sibling('src/utils/get.ts', 'src/__tests__/utils/get.test.ts'), true);
  assert.equal(sibling('src/a/index.ts', 'src/b/index.test.ts'), false);
  assert.equal(sibling('src/utils/get.ts', 'src/__tests__/useForm.test.tsx'), false);
});

test('wilson matches the known bound for 20 of 20', () => {
  assert.ok(Math.abs(wilson(20, 20)[0] - 0.8389) < 1e-3);
});
