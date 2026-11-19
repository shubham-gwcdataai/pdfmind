/** Cosine similarity: higher values mean more similar embedding directions. */
export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || a.length !== b.length) {
    return 0;
  }
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / Math.sqrt(normA * normB);
}

/** Selects evidence from the active PDF only (not all uploaded documents). */
export function retrieveChunks(chunks, documentId, queryEmbedding, k = 4) {
  return chunks
    .filter((chunk) => chunk.documentId === documentId)
    .map((chunk) => ({
      id: chunk.id,
      page: chunk.page,
      text: chunk.text,
      score: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
