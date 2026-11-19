import test from 'node:test';
import assert from 'node:assert/strict';
import { cosineSimilarity, retrieveChunks } from '../src/retrieval.js';

test('cosine similarity measures vector direction', () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([2, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1);
  assert.equal(cosineSimilarity([0, 0], [1, 0]), 0);
});

test('retrieval ranks similarities and isolates one PDF', () => {
  const chunks = [
    { id: 'a', documentId: 'pdf1', page: 3, text: 'wrong', embedding: [0, 1] },
    { id: 'b', documentId: 'pdf1', page: 7, text: 'right', embedding: [1, 0] },
    { id: 'c', documentId: 'pdf2', page: 1, text: 'other user doc', embedding: [1, 0] },
  ];
  const matches = retrieveChunks(chunks, 'pdf1', [1, 0], 2);
  assert.deepEqual(matches.map((item) => item.id), ['b', 'a']);
  assert.equal(matches[0].page, 7);
});
