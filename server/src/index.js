import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { chunkPages } from './chunk.js';
import { extractPdfPages } from './pdf.js';
import { embedTexts, answerWithContext, ollamaStatus } from './ollama.js';
import { retrieveChunks } from './retrieval.js';
import { filesDir, listDocuments, getDocument, getDocumentChunks, addDocument, removeDocument } from './store.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_PAGES = 80;
const MAX_CHUNKS = 180;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
});

app.disable('x-powered-by');
app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'] }));
app.use(express.json({ limit: '32kb' }));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
const invalid = (message, status = 400) => Object.assign(new Error(message), { status });

app.get('/api/health', asyncRoute(async (_req, res) => {
  res.json({ status: 'ok', ollama: await ollamaStatus() });
}));

app.get('/api/documents', asyncRoute(async (_req, res) => {
  res.json({ documents: await listDocuments() });
}));

app.post('/api/documents', upload.single('file'), asyncRoute(async (req, res) => {
  const file = req.file;
  if (!file) throw invalid('Choose a PDF file first');
  if (!file.originalname.toLowerCase().endsWith('.pdf') || file.buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw invalid('Only valid PDF files are supported');
  }

  let extracted;
  try {
    extracted = await extractPdfPages(file.buffer);
  } catch {
    throw invalid('Could not read this PDF. It may be damaged, encrypted, or unsupported.');
  }
  if (extracted.pageCount > MAX_PAGES) throw invalid(`This beginner build supports up to ${MAX_PAGES} PDF pages`);

  const chunks = chunkPages(extracted.pages);
  if (!chunks.length) throw invalid('No selectable text found. Scanned/image-only PDFs need OCR, which is not in this MVP.');
  if (chunks.length > MAX_CHUNKS) throw invalid(`This PDF created ${chunks.length} chunks; the MVP limit is ${MAX_CHUNKS}. Try a shorter PDF.`);

  const embeddings = await embedTexts(chunks.map((chunk) => chunk.text));
  const id = randomUUID();
  const document = {
    id,
    name: path.basename(file.originalname).slice(0, 140),
    pageCount: extracted.pageCount,
    chunkCount: chunks.length,
    uploadedAt: new Date().toISOString(),
  };
  const indexed = chunks.map((chunk, i) => ({
    id: `${id}-${i}`,
    documentId: id,
    ...chunk,
    embedding: embeddings[i],
  }));
  await addDocument(document, indexed, file.buffer);
  res.status(201).json({ document });
}));

app.get('/api/documents/:id/file', asyncRoute(async (req, res) => {
  const document = await getDocument(req.params.id);
  if (!document) throw invalid('Document not found', 404);
  res.type('pdf').sendFile(path.join(filesDir, `${document.id}.pdf`));
}));

app.delete('/api/documents/:id', asyncRoute(async (req, res) => {
  const removed = await removeDocument(req.params.id);
  if (!removed) throw invalid('Document not found', 404);
  res.json({ success: true });
}));

app.post('/api/chat', asyncRoute(async (req, res) => {
  const { documentId, question } = req.body || {};
  if (typeof documentId !== 'string' || typeof question !== 'string' || !question.trim()) {
    throw invalid('documentId and a nonempty question are required');
  }
  if (question.length > 1000) throw invalid('Question must be shorter than 1,000 characters');
  const document = await getDocument(documentId);
  if (!document) throw invalid('Document not found', 404);
  const queryEmbedding = (await embedTexts([question.trim()]))[0];
  const matches = retrieveChunks(await getDocumentChunks(documentId), documentId, queryEmbedding, 4);
  if (!matches.length) return res.json({ answer: "I couldn't find that in this PDF.", sources: [] });

  const answer = await answerWithContext(question.trim(), matches);
  // Sources are retrieved supporting excerpts, not independent verification of LLM claims.
  const sources = answer.includes("I couldn't find that in this PDF") ? [] : matches.map((match) => ({
    page: match.page,
    snippet: match.text.slice(0, 240),
    similarity: Number(match.score.toFixed(3)),
  }));
  res.json({ answer, sources });
}));

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'PDF must be 8 MB or smaller' });
  }
  const status = error.status || 500;
  if (status >= 500) console.error('[PDFMind]', error);
  res.status(status).json({ error: error.message || 'Unexpected server error' });
});

app.listen(port, () => console.log(`PDFMind API: http://localhost:${port}`));
