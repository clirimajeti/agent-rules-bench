import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedFiles, quantile } from '../lint-time.mjs';

test('changedFiles reads the paths of a diff; quantile takes the nearest rank', () => {
  assert.deepEqual(changedFiles('diff --git a/x/a.ts b/x/a.ts\n+1\ndiff --git a/b c.ts b/b c.ts\n'), ['x/a.ts', 'b c.ts']);
  assert.equal(quantile([3, 1, 2], 0.5), 2);
  assert.equal(quantile([1, 2, 3, 4], 0.95), 4);
});
