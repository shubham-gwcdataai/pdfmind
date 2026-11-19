import { readFile, writeFile, rename, mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
export const filesDir = path.join(dataDir, 'files');
const indexFile = path.join(dataDir, 'index.json');
let writeQueue = Promise.resolve();

async function readIndex() {
  await mkdir(filesDir, { recursive: true });
  try {
    const data = JSON.parse(await readFile(indexFile, 'utf8'));
    return { documents: data.documents || [], chunks: data.chunks || [] };
  } catch (error) {
    if (error.code === 'ENOENT') return { documents: [], chunks: [] };
    throw error;
  }
}

async function changeIndex(edit) {
  const operation = writeQueue.then(async () => {
    const state = await readIndex();
    const result = await edit(state);
    const temp = `${indexFile}.tmp`;
    await writeFile(temp, JSON.stringify(state), 'utf8');
    await rename(temp, indexFile);
    return result;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

export async function listDocuments() {
  const state = await readIndex();
  return state.documents.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getDocument(id) {
  const state = await readIndex();
  return state.documents.find((item) => item.id === id) || null;
}

export async function getDocumentChunks(id) {
  const state = await readIndex();
  return state.chunks.filter((item) => item.documentId === id);
}

export async function addDocument(document, chunks, fileBuffer) {
  await mkdir(filesDir, { recursive: true });
  const filePath = path.join(filesDir, `${document.id}.pdf`);
  await writeFile(filePath, fileBuffer);
  try {
    await changeIndex((state) => {
      state.documents.push(document);
      state.chunks.push(...chunks);
    });
  } catch (error) {
    await unlink(filePath).catch(() => {});
    throw error;
  }
}

export async function removeDocument(id) {
  const removed = await changeIndex((state) => {
    const document = state.documents.find((item) => item.id === id);
    if (!document) return null;
    state.documents = state.documents.filter((item) => item.id !== id);
    state.chunks = state.chunks.filter((item) => item.documentId !== id);
    return document;
  });
  if (removed) await unlink(path.join(filesDir, `${id}.pdf`)).catch(() => {});
  return removed;
}
