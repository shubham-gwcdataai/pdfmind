# PDFMind — Chat with your PDF using RAG

A local-first beginner project using **React, Node.js, PDF text extraction, embeddings, cosine-similarity retrieval, and an Ollama LLM**. Upload a PDF, ask questions, and inspect the retrieved page citations.

> **Learning-focused MVP**, not a hosted multi-user service. No paid API key needed. Uses Ollama models running on your machine.

## What you are building

```text
                         INGESTION (when uploading)
React upload -> Express -> pdf-parse -> text per page -> overlapping chunks
                                                    -> Ollama /api/embed
                                                    -> local JSON vector index

                         RETRIEVAL (when asking)
React question -> Express -> Ollama /api/embed -> cosine similarity over
selected PDF's chunks -> top 4 excerpts -> Ollama /api/chat -> answer + sources
```

**Why JSON instead of Chroma?** The MVP stores vectors in a persisted JSON file and implements similarity search by hand so you can see every part of RAG, without requiring Docker. For large document libraries, replace `server/src/store.js` and `server/src/retrieval.js` with Chroma or another vector database.

## Folder structure

```text
pdfmind/
├── package.json               # npm workspaces and scripts
├── .gitignore
├── README.md
├── client/
│   ├── package.json
│   ├── vite.config.js          # proxies /api to Express
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx              # upload, select PDF, chat, sources
│       └── styles.css
└── server/
    ├── .env.example
    ├── package.json
    ├── src/
    │   ├── index.js            # REST API
    │   ├── pdf.js              # per-page text extraction
    │   ├── chunk.js            # overlapping chunks
    │   ├── ollama.js           # embeddings + grounded chat
    │   ├── retrieval.js        # cosine similarity + top-k
    │   └── store.js            # document and embedding persistence
    ├── test/
    │   ├── chunk.test.js
    │   └── retrieval.test.js
    └── data/                   # generated locally, gitignored
        ├── index.json          # documents, chunks, vectors
        └── files/<uuid>.pdf    # original PDFs for page citations
```

## Prerequisites

1. **Node.js >= 22.12** (`node -v`). This satisfies the Vite 7 requirements.
2. **Ollama**: https://ollama.com/download (Windows/macOS/Linux).
3. Enough RAM/disk for local models. Small CPU-only models work, but responses can be slow.

On Windows, the Ollama application normally runs in the background after installation. On other systems, start the Ollama service as needed with `ollama serve` (do not start it twice).

### Step 1: Pull the AI models

```bash
ollama pull embeddinggemma
ollama pull llama3.2:1b
ollama list
```

- `embeddinggemma`: turns text and questions into embedding vectors.
- `llama3.2:1b`: small chat model used to write grounded responses.

Ollama API should be available at http://localhost:11434. Test it by opening that URL or running `ollama list`.

### Step 2: Install the JavaScript dependencies

Open a terminal inside `pdfmind/`:

```bash
npm install
```

The root uses npm workspaces, so **one install handles both client and server**.

### Step 3: Configure the backend

Create `server/.env` from `server/.env.example`. On Windows PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

On Bash/macOS/Linux:

```bash
cp server/.env.example server/.env
```

Defaults:

```env
PORT=4000
OLLAMA_URL=http://localhost:11434
CHAT_MODEL=llama3.2:1b
EMBED_MODEL=embeddinggemma
```

### Step 4: Run two terminals

Terminal A, **Express API**:

```bash
npm run dev:server
```

Terminal B, **React/Vite UI**:

```bash
npm run dev:client
```

Open **http://localhost:5173** in your browser.

### Step 5: Try the complete RAG flow

1. Upload a **text-based** PDF smaller than 8 MB, at most 80 pages.
2. Watch as the server extracts pages, divides text into chunks, generates embeddings, and stores the vectors under `server/data/index.json`.
3. Click a PDF in the left sidebar.
4. Ask: **"Summarize the main ideas and cite the pages."**
5. Open the returned **Page N** links to check original PDF evidence.
6. Ask a question unrelated to the document. The model is instructed to admit when the answer cannot be found (small models may still sometimes hallucinate).
7. Delete a document and verify its vectors and original file are removed.

The first upload and first chat may take longer while Ollama loads models. All PDFs and vectors remain local.

## API reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | API status plus Ollama online/offline |
| GET | `/api/documents` | List PDFs |
| POST | `/api/documents` | Multipart PDF upload (`file`) |
| GET | `/api/documents/:id/file` | Open original PDF |
| DELETE | `/api/documents/:id` | Remove PDF and embeddings |
| POST | `/api/chat` | Retrieve chunks and generate answer |

Example `/api/chat` request:

```json
{
  "documentId": "UUID_FROM_UPLOAD_RESPONSE",
  "question": "What are the main conclusions?"
}
```

Example response (illustrative, not a live model result):

```json
{
  "answer": "The report identifies three priorities [p. 2].",
  "sources": [
    { "page": 2, "snippet": "The three priorities are ...", "similarity": 0.73 }
  ]
}
```

The `sources` array contains **retrieved relevant passages**; those are useful evidence to inspect, not proof that every claim in the model answer is correct. Similarity is not a confidence percentage.

## Tests

```bash
npm test
```

This runs Node's built-in unit tests for page-aware text chunks and document-filtered similarity search.

To build the frontend for production tooling:

```bash
npm run build
```

This creates `client/dist/`. Production deployment, auth, and hosting are intentionally out of scope.

## What to learn from each source file

- **`pdf.js`** — PDF loader: extract selectable text and real PDF page numbers.
- **`chunk.js`** — Chunker: overlap helps prevent facts at chunk boundaries from being lost.
- **`ollama.js`** — Embeddings: similar semantic meaning can be represented as nearby vectors. It also constructs the grounded answer prompt.
- **`store.js`** — Index: persist document metadata, passages and embeddings locally.
- **`retrieval.js`** — Vector search: calculate cosine similarity and select the top matches for one document.
- **`index.js`** — RAG pipeline: combine retrieval results and LLM output into one API.
- **`App.jsx`** — User experience: document upload, active document selection, prompts, answers and source links.

## Limitations and next upgrades

1. **Text-only PDFs:** Scanned/image PDFs need OCR (e.g., Tesseract or a document extraction service).
2. **Not authenticated:** The local Express API has no users, permissions, or rate limiting. Do **not** expose it to the public internet without hardening it.
3. **Single process JSON store:** Fine for a small personal MVP, not for concurrent multi-user usage or very large datasets.
4. **Simple retrieval:** No reranker, hybrid keyword search, relevance evaluation, or citation-to-claim verification yet.
5. **No conversational memory:** Each question is answered independently. The UI shows a history, but follow-up questions don't automatically receive previous turns.
6. **No enforced factuality:** The prompt requests document-only answers, but smaller LLMs can hallucinate. Verify cited pages.
7. **Persistent local data:** Uploaded PDF bytes and embeddings are stored on disk. Don't upload sensitive material to a shared or untrusted machine.
8. **PDF data is untrusted:** An uploaded document can contain adversarial instructions; the prompt directs the model to treat them as data, but that is not a complete prompt-injection defense.
9. **No model-configuration migration:** If you change the embedding model, delete and re-upload indexed PDFs; embeddings from different models must not be mixed.

**Recommended v2:** Add Chroma for efficient vector search, OCR, streaming responses, document preview, and retrieval evaluation datasets.

## Troubleshooting

- **Ollama offline**: Start the app/service; check `http://localhost:11434/api/tags`.
- **Ollama 404 model not found**: Run `ollama pull embeddinggemma` and `ollama pull llama3.2:1b`.
- **Network error uploading**: Verify `npm run dev:server` is running on port 4000.
- **Scanned PDF gives 'No selectable text'**: Use a text-based PDF or add OCR.
- **PDF too large**: Use a shorter document for this first learning project.
- **Vite Node version error**: Upgrade Node to a version supported by Vite (22.12+ recommended for this project).
- **Changed backend port**: Also update the target in `client/vite.config.js`.

## Source documentation

- Ollama API: https://docs.ollama.com/api
- `pdf-parse` project: https://github.com/mehmet-kozan/pdf-parse
- Vite: https://vite.dev/guide/
