import { cosineSimilarity } from './chunker.js';
import type { Chunk, VectorStore } from './types.js';

export class InMemoryVectorStore implements VectorStore {
  private chunks: Chunk[] = [];

  upsertChunks(chunks: Chunk[]): void {
    const ids = new Set(chunks.map((c) => c.id));
    this.chunks = this.chunks.filter((c) => !ids.has(c.id)).concat(chunks);
  }

  search(queryEmbedding: number[], topK: number): Chunk[] {
    return this.chunks
      .filter((c) => c.embedding?.length)
      .map((c) => ({ chunk: c, score: cosineSimilarity(queryEmbedding, c.embedding!) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((r) => r.chunk);
  }

  allChunks(): Chunk[] {
    return [...this.chunks];
  }

  clear(): void {
    this.chunks = [];
  }
}

export function chunksToCitations(chunks: Chunk[], scores: number[]): import('./types.js').Citation[] {
  return chunks.map((c, i) => ({
    chunkId: c.id,
    documentId: c.documentId,
    sourceType: c.sourceType,
    title: c.title,
    excerpt: c.text.slice(0, 200) + (c.text.length > 200 ? '...' : ''),
    score: scores[i] ?? 0,
    metadata: c.metadata,
  }));
}
