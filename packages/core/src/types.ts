import { z } from 'zod';

export const SourceTypeSchema = z.enum(['ticket', 'doc', 'slack']);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export interface SourceDocument {
  id: string;
  type: SourceType;
  title: string;
  content: string;
  metadata: Record<string, string>;
  createdAt?: string;
}

export interface Chunk {
  id: string;
  documentId: string;
  sourceType: SourceType;
  title: string;
  text: string;
  metadata: Record<string, string>;
  embedding?: number[];
}

export interface Citation {
  chunkId: string;
  documentId: string;
  sourceType: SourceType;
  title: string;
  excerpt: string;
  score: number;
  metadata: Record<string, string>;
}

export interface RAGAnswer {
  question: string;
  answer: string;
  citations: Citation[];
  confidence: 'high' | 'medium' | 'low';
  mode: 'openai' | 'extractive';
}

export interface RecurringIssue {
  theme: string;
  count: number;
  ticketIds: string[];
  sampleSubjects: string[];
  suggestedAction: string;
}

export interface Embedder {
  embed(texts: string[]): Promise<number[][]>;
  readonly name: string;
}

export interface VectorStore {
  upsertChunks(chunks: Chunk[]): void;
  search(queryEmbedding: number[], topK: number): Chunk[];
  allChunks(): Chunk[];
  clear(): void;
}
