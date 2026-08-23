import Database from 'better-sqlite3';
import type { Chunk, SourceDocument } from '@supporthub/core';

export function initDb(path: string) {
  const db = new Database(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata TEXT NOT NULL,
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      title TEXT NOT NULL,
      text TEXT NOT NULL,
      metadata TEXT NOT NULL,
      embedding TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS queries (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      citations TEXT NOT NULL,
      confidence TEXT NOT NULL,
      mode TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  return db;
}

export function saveDocuments(db: Database.Database, docs: SourceDocument[]) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO documents (id, type, title, content, metadata, created_at)
    VALUES (@id, @type, @title, @content, @metadata, @createdAt)
  `);
  const tx = db.transaction((items: SourceDocument[]) => {
    for (const d of items) {
      stmt.run({ ...d, metadata: JSON.stringify(d.metadata), createdAt: d.createdAt ?? null });
    }
  });
  tx(docs);
}

export function loadDocuments(db: Database.Database): SourceDocument[] {
  return (db.prepare('SELECT * FROM documents').all() as {
    id: string; type: string; title: string; content: string; metadata: string; created_at: string;
  }[]).map((r) => ({
    id: r.id,
    type: r.type as SourceDocument['type'],
    title: r.title,
    content: r.content,
    metadata: JSON.parse(r.metadata),
    createdAt: r.created_at ?? undefined,
  }));
}

export function saveChunks(db: Database.Database, chunks: Chunk[]) {
  db.prepare('DELETE FROM chunks').run();
  const stmt = db.prepare(`
    INSERT INTO chunks (id, document_id, source_type, title, text, metadata, embedding)
    VALUES (@id, @documentId, @sourceType, @title, @text, @metadata, @embedding)
  `);
  const tx = db.transaction((items: Chunk[]) => {
    for (const c of items) {
      stmt.run({
        id: c.id, documentId: c.documentId, sourceType: c.sourceType,
        title: c.title, text: c.text, metadata: JSON.stringify(c.metadata),
        embedding: JSON.stringify(c.embedding ?? []),
      });
    }
  });
  tx(chunks);
}

export function loadChunks(db: Database.Database): Chunk[] {
  return (db.prepare('SELECT * FROM chunks').all() as {
    id: string; document_id: string; source_type: string; title: string;
    text: string; metadata: string; embedding: string;
  }[]).map((r) => ({
    id: r.id,
    documentId: r.document_id,
    sourceType: r.source_type as Chunk['sourceType'],
    title: r.title,
    text: r.text,
    metadata: JSON.parse(r.metadata),
    embedding: JSON.parse(r.embedding),
  }));
}

export function saveQuery(db: Database.Database, data: {
  id: string; question: string; answer: string;
  citations: string; confidence: string; mode: string; createdAt: string;
}) {
  db.prepare(`
    INSERT INTO queries (id, question, answer, citations, confidence, mode, created_at)
    VALUES (@id, @question, @answer, @citations, @confidence, @mode, @createdAt)
  `).run(data);
}

export function listQueries(db: Database.Database) {
  return db.prepare('SELECT id, question, confidence, mode, created_at FROM queries ORDER BY created_at DESC LIMIT 30').all();
}
