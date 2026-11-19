import test from 'node:test';
import assert from 'node:assert/strict';
import { embedTexts, answerWithContext } from '../src/ollama.js';

test('embedTexts uses Ollama /api/embed and batches eight texts', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ embeddings: calls.at(-1).body.input.map((_, i) => [i, 1]) }) };
  };
  try {
    const vectors = await embedTexts(Array.from({ length: 10 }, (_, i) => `segment ${i}`));
    assert.equal(vectors.length, 10);
    assert.deepEqual(calls.map((call) => call.body.input.length), [8, 2]);
    assert.ok(calls.every((call) => call.url.endsWith('/api/embed')));
    assert.ok(calls.every((call) => call.body.model === 'embeddinggemma'));
  } finally {
    globalThis.fetch = original;
  }
});

test('answerWithContext instructs source-grounded answering with page numbers', async () => {
  const original = globalThis.fetch;
  let request;
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body);
    return { ok: true, json: async () => ({ message: { content: 'The answer is 42 [p. 3].' } }) };
  };
  try {
    const answer = await answerWithContext('What is the answer?', [
      { page: 3, text: 'The answer is 42.' },
    ]);
    assert.equal(answer, 'The answer is 42 [p. 3].');
    assert.ok(request.messages[0].content.includes('ONLY'));
    assert.ok(request.messages[1].content.includes('PDF PAGE 3'));
    assert.equal(request.stream, false);
  } finally {
    globalThis.fetch = original;
  }
});
