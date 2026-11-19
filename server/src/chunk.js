/** Separate chunks by page so every answer can cite its PDF page. */
export function chunkPages(pages, size = 1100, overlap = 180) {
  if (!Number.isInteger(size) || size < 100 || overlap < 0 || overlap >= size) {
    throw new Error('Invalid chunk size or overlap');
  }

  const chunks = [];
  for (const { page, text } of pages) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;

    let start = 0;
    while (start < clean.length) {
      let end = Math.min(start + size, clean.length);
      if (end < clean.length) {
        // Prefer a word boundary near the end of the desired chunk.
        const boundary = clean.lastIndexOf(' ', end);
        if (boundary > start + size * 0.7) end = boundary;
      }

      const body = clean.slice(start, end).trim();
      if (body) chunks.push({ page, text: body });
      if (end === clean.length) break;
      start = Math.max(start + 1, end - overlap);
    }
  }
  return chunks;
}
