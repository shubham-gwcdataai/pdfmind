import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp, BookOpen, Check, CircleAlert, CloudUpload, FilePlus2, FileText,
  LoaderCircle, MessageSquareText, PanelLeftClose, PanelLeftOpen, Plus,
  RefreshCw, Sparkles, Trash2, X,
} from 'lucide-react';

const prompts = [
  'Summarize this document in five bullet points.',
  'What are the most important findings?',
  'Explain the main ideas in simple language.',
];

async function api(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('Cannot reach the API. Start the backend on port 4000.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function dateLabel(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function SourceList({ sources, docId }) {
  if (!sources?.length) return null;
  return (
    <div className="evidence">
      <div className="evidence-heading"><BookOpen size={14} /> Retrieved PDF passages</div>
      <div className="source-grid">
        {sources.map((source, i) => (
          <a className="source-card" href={`/api/documents/${docId}/file#page=${source.page}`}
            key={`${source.page}-${i}`} target="_blank" rel="noreferrer"
            title="Open original PDF at this page">
            <div className="source-title"><FileText size={14} /> Page {source.page} <span>↗</span></div>
            <p>{source.snippet}{source.snippet.length === 240 ? '…' : ''}</p>
          </a>
        ))}
      </div>
      <p className="source-note">These are the closest retrieved passages. Check the original pages to verify any answer.</p>
    </div>
  );
}

function Message({ item, docId }) {
  const isUser = item.role === 'user';
  return (
    <div className={`message ${isUser ? 'user-message' : 'assistant-message'}`}>
      {!isUser && <div className="message-avatar"><Sparkles size={17} /></div>}
      <div className="message-content">
        <div className="message-author">{isUser ? 'You' : 'PDFMind'}</div>
        <div className={`message-bubble ${item.error ? 'message-error' : ''}`}>
          {item.loading ? (
            <span className="thinking"><LoaderCircle size={17} className="spin" /> Searching your PDF and drafting an answer…</span>
          ) : <p>{item.text}</p>}
        </div>
        {!isUser && <SourceList sources={item.sources} docId={docId} />}
      </div>
    </div>
  );
}

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [ollama, setOllama] = useState('checking');
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);
  const bottomRef = useRef(null);
  const selected = documents.find((item) => item.id === selectedId);

  useEffect(() => {
    api('/api/documents').then(({ documents: items }) => {
      setDocuments(items);
      if (items.length) setSelectedId((prev) => prev || items[0].id);
    }).catch((e) => setError(e.message));
    refreshHealth();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  async function refreshHealth() {
    try {
      const data = await api('/api/health');
      setOllama(data.ollama);
    } catch {
      setOllama('offline');
    }
  }

  function selectDocument(id) {
    if (id === selectedId) return;
    setSelectedId(id);
    setMessages([]);
    setQuestion('');
    setError('');
  }

  async function uploadFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) return setError('Please choose a PDF file.');
    if (file.size > 8 * 1024 * 1024) return setError('PDF must be 8 MB or smaller.');
    const body = new FormData();
    body.append('file', file);
    setError('');
    setUploading(true);
    try {
      const { document } = await api('/api/documents', { method: 'POST', body });
      setDocuments((previous) => [document, ...previous]);
      setSelectedId(document.id);
      setMessages([]);
      setQuestion('');
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
      refreshHealth();
    }
  }

  async function deleteDocument(event, id) {
    event.stopPropagation();
    if (!window.confirm('Delete this PDF and all its locally stored embeddings?')) return;
    setError('');
    try {
      await api(`/api/documents/${id}`, { method: 'DELETE' });
      const left = documents.filter((item) => item.id !== id);
      setDocuments(left);
      if (selectedId === id) {
        setSelectedId(left[0]?.id || null);
        setMessages([]);
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function ask(rawQuestion = question) {
    const trimmed = rawQuestion.trim();
    if (!trimmed || sending || !selectedId) return;
    if (trimmed.length > 1000) return setError('Keep questions shorter than 1,000 characters.');
    const docId = selectedId;
    const userMessage = { id: crypto.randomUUID(), role: 'user', text: trimmed };
    const assistantId = crypto.randomUUID();
    setMessages((items) => [...items, userMessage, { id: assistantId, role: 'assistant', loading: true }]);
    setQuestion('');
    setSending(true);
    setError('');
    try {
      const result = await api('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: docId, question: trimmed }),
      });
      setMessages((items) => items.map((item) => item.id === assistantId
        ? { ...item, loading: false, text: result.answer, sources: result.sources }
        : item));
    } catch (e) {
      setMessages((items) => items.map((item) => item.id === assistantId
        ? { ...item, loading: false, text: e.message, error: true }
        : item));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? '' : 'sidebar-collapsed'}`}>
        <div className="brand-row">
          <div className="logo-mark"><BookOpen size={21} strokeWidth={2.1} /></div>
          <div className="brand-name">PDF<span>Mind</span><small>RAG playground</small></div>
          <button className="icon-button collapse-button" title="Collapse sidebar" onClick={() => setSidebarOpen(false)}>
            <PanelLeftClose size={19} />
          </button>
        </div>

        <button className="upload-action" onClick={() => fileInput.current?.click()} disabled={uploading}>
          {uploading ? <LoaderCircle size={17} className="spin" /> : <Plus size={18} />}
          {uploading ? 'Embedding PDF…' : 'Upload a PDF'}
        </button>
        <input ref={fileInput} hidden type="file" accept="application/pdf,.pdf"
          onChange={(event) => uploadFile(event.target.files?.[0])} />

        <div className="sidebar-section-label">YOUR DOCUMENTS <span>{documents.length}</span></div>
        <div className="document-list">
          {documents.length === 0 && <p className="document-hint">Uploaded PDFs will appear here.</p>}
          {documents.map((doc) => (
            <div key={doc.id} className={`document-row ${selectedId === doc.id ? 'selected' : ''}`}>
              <button className="document-select" onClick={() => selectDocument(doc.id)} title={doc.name}>
                <FileText size={18} className="doc-icon" />
                <span className="doc-info"><strong>{doc.name}</strong>
                  <small>{doc.pageCount} pages · {dateLabel(doc.uploadedAt)}</small></span>
              </button>
              <button className="delete-btn" aria-label={`Delete ${doc.name}`} title="Delete document"
                onClick={(event) => deleteDocument(event, doc.id)}><Trash2 size={15}/></button>
            </div>
          ))}
        </div>
        <div className="sidebar-footer">
          <div className="footer-status"><span className={`status-dot ${ollama}`} />
            <span>Ollama {ollama === 'online' ? 'connected' : ollama === 'offline' ? 'offline' : 'checking'}</span>
            <button className="status-refresh" onClick={refreshHealth} aria-label="Check Ollama connection"><RefreshCw size={14}/></button>
          </div>
          <p>Runs locally. Your files stay on your computer.</p>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            {!sidebarOpen && <button className="icon-button" onClick={() => setSidebarOpen(true)}
              title="Open sidebar"><PanelLeftOpen size={20}/></button>}
            <div className="topbar-heading">
              <span>{selected ? selected.name : 'Your document workspace'}</span>
              <small>{selected ? `${selected.pageCount} pages · ${selected.chunkCount} indexed passages` : 'Upload a PDF to begin'}</small>
            </div>
          </div>
          {selected && <a className="view-pdf" href={`/api/documents/${selected.id}/file`} target="_blank"
            rel="noreferrer"><FileText size={16} /> View PDF ↗</a>}
        </header>

        {error && <div className="alert" role="alert"><CircleAlert size={17}/><span>{error}</span>
          <button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={17}/></button></div>}
        {ollama === 'offline' && <div className="offline-alert" role="status">
          <CircleAlert size={15}/> Ollama is offline. Launch Ollama and download the models before uploading or asking questions.
        </div>}

        <div className="conversation">
          {!selected ? (
            <div className="empty-state">
              <div className="empty-logo"><Sparkles size={30} /></div>
              <div className="eyebrow">YOUR PERSONAL DOCUMENT ASSISTANT</div>
              <h1>Ask your PDF <em>anything.</em></h1>
              <p>Turn long documents into conversations. Upload a PDF, ask a question, and trace answers back to the original pages.</p>
              <div className={`dropzone ${dragging ? 'is-dragging' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={(e) => { e.preventDefault(); setDragging(false); }}
                onDrop={(e) => { e.preventDefault(); setDragging(false); uploadFile(e.dataTransfer.files?.[0]); }}>
                {uploading ? <LoaderCircle className="spin" size={28}/> : <CloudUpload size={30}/>}
                <strong>{uploading ? 'Reading and indexing PDF…' : 'Drop your PDF here'}</strong>
                <span>or choose a file from your computer</span>
                <button onClick={() => fileInput.current?.click()} disabled={uploading} className="dropzone-button">
                  <FilePlus2 size={16}/> Choose PDF
                </button>
                <small>Text-based PDFs only · Up to 8 MB · Up to 80 pages</small>
              </div>
              <div className="features-line"><span><Check size={15}/> Local AI</span><span><Check size={15}/> Page citations</span><span><Check size={15}/> No API key</span></div>
            </div>
          ) : messages.length === 0 ? (
            <div className="ready-state">
              <div className="ready-icon"><MessageSquareText size={27} /></div>
              <div className="eyebrow">DOCUMENT READY</div>
              <h1>What would you like <em>to know?</em></h1>
              <p>Ask about <strong>{selected.name}</strong>. I'll retrieve relevant passages and answer with page references.</p>
              <div className="suggestions">
                {prompts.map((prompt) => <button key={prompt} onClick={() => ask(prompt)} disabled={sending}>
                  <Sparkles size={16}/><span>{prompt}</span><span className="suggestion-arrow">↗</span>
                </button>)}
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((item) => <Message key={item.id} item={item} docId={selectedId}/>)}
              <div ref={bottomRef}/>
            </div>
          )}
        </div>

        <div className="composer-area">
          <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <textarea rows={1} value={question} onChange={(e) => setQuestion(e.target.value)}
              placeholder={selected ? 'Ask something about this PDF…' : 'Upload a PDF to start chatting…'}
              disabled={!selected || sending || uploading} maxLength={1000}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }}/>
            <button className="send-button" type="submit" aria-label="Send question"
              disabled={!selected || !question.trim() || sending || uploading}>
              {sending ? <LoaderCircle size={18} className="spin"/> : <ArrowUp size={18}/>}
            </button>
          </form>
          <p>AI can make mistakes. Always verify important answers against the linked PDF pages.</p>
        </div>
      </main>
    </div>
  );
}
