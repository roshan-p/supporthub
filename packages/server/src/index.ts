import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import {
  ingestDirectory, indexDocuments, askQuestion, detectRecurringIssues,
  InMemoryVectorStore, createEmbedder, type Embedder,
} from '@supporthub/core';
import {
  initDb, saveDocuments, loadDocuments, saveChunks, loadChunks,
  saveQuery, listQueries,
} from './db.js';
import { randomUUID } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.SUPPORTHUB_DATA_DIR ?? join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });
const db = initDb(join(dataDir, 'supporthub.db'));

let store = new InMemoryVectorStore();
let embedder: Embedder | null = null;

async function rebuildIndex() {
  const docs = loadDocuments(db);
  if (!docs.length) return;
  store = new InMemoryVectorStore();
  const corpus = docs.map((d) => d.content);
  embedder = createEmbedder(corpus);
  const { chunkCount } = await indexDocuments(docs, store, embedder);
  saveChunks(db, store.allChunks());
  return chunkCount;
}

// Bootstrap from existing DB on startup
const existing = loadChunks(db);
if (existing.length) {
  store.upsertChunks(existing);
  const docs = loadDocuments(db);
  embedder = createEmbedder(docs.map((d) => d.content));
}

const app = express();
const upload = multer({ storage: multer.memoryStorage() });
app.use(cors());
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));
app.use('/examples', express.static(join(__dirname, '..', '..', '..', 'examples')));

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'supporthub',
    documents: loadDocuments(db).length,
    chunks: store.allChunks().length,
    ai: process.env.OPENAI_API_KEY ? 'openai' : 'extractive',
  });
});

app.post('/api/ingest', async (req, res) => {
  const { dir } = req.body as { dir?: string };
  const baseDir = dir ?? join(__dirname, '..', '..', '..', 'examples');
  try {
    const docs = await ingestDirectory(baseDir);
    saveDocuments(db, docs);
    const chunkCount = await rebuildIndex();
    res.json({ documents: docs.length, chunks: chunkCount });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'Ingest failed' });
  }
});

app.post('/api/ask', async (req, res) => {
  const { question } = req.body as { question?: string };
  if (!question) return res.status(400).json({ error: 'question required' });
  if (!embedder || !store.allChunks().length) {
    return res.status(400).json({ error: 'No data indexed. POST /api/ingest first.' });
  }
  try {
    const answer = await askQuestion(question, store, embedder);
    const id = randomUUID();
    saveQuery(db, {
      id, question, answer: answer.answer,
      citations: JSON.stringify(answer.citations),
      confidence: answer.confidence, mode: answer.mode,
      createdAt: new Date().toISOString(),
    });
    res.json({ id, ...answer });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'Query failed' });
  }
});

app.get('/api/issues', (_req, res) => {
  const docs = loadDocuments(db);
  res.json(detectRecurringIssues(docs));
});

app.get('/api/queries', (_req, res) => res.json(listQueries(db)));

app.get('/api/stats', (_req, res) => {
  const docs = loadDocuments(db);
  const counts = { ticket: 0, doc: 0, slack: 0 };
  for (const d of docs) counts[d.type]++;
  res.json({ total: docs.length, ...counts, chunks: store.allChunks().length });
});

const port = Number(process.env.PORT ?? 3870);
export { app, db, port, rebuildIndex };

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => console.log(`SupportHub http://localhost:${port}`));
}
