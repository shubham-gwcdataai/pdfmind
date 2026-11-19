import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkPages } from '../src/chunk.js';

test('preserves page citations', () => {
  const chunks = chunkPages([{ page: 2, text: 'Hello world' }, { page: 8, text: 'Second page' }]);
  assert.deepEqual(chunks.map(({ page }) => page), [2, 8]);
});

test('long text is split into overlapping chunks', () => {
  const text = Array.from({ length: 250 }, (_, i) => `token${i}`).join(' ');
  const chunks = chunkPages([{ page: 1, text }], 200, 40);
  assert.ok(chunks.length > 3);
  assert.ok(chunks.every((chunk) => chunk.text.length <= 200));
  assert.equal(chunks[0].page, 1);
});

test('skips empty pages and rejects impossible overlap', () => {
  assert.equal(chunkPages([{ page: 1, text: '  ' }]).length, 0);
  assert.throws(() => chunkPages([{ page: 1, text: 'hi' }], 100, 100));
});
