import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fisher, group } from '../models.mjs';

test('fisher: two-sided exact p for a 2x2 table', () => {
  assert.ok(Math.abs(fisher(1, 10, 11, 14) - 0.002759) < 1e-5); // 1/10 against 11/14, the textbook example
  assert.equal(fisher(2, 8, 2, 8), 1);
});

test('group: rules arms, no-rules arms, everything else left out', () => {
  assert.deepEqual(['rules', 'rules_large', 'none', 'prose_buried', 'generated', 'rules_control'].map(group),
    ['rules', 'rules', 'without', 'without', null, null]);
});
