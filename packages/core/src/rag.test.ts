import { describe, expect, it } from 'vitest';
import { chunkText, tokenize } from '../src/chunker.js';
import { detectRecurringIssues } from '../src/issues.js';
import { documentsToChunks, indexDocuments, askQuestion } from '../src/rag.js';
import { InMemoryVectorStore } from '../src/store.js';
import { TfIdfEmbedder } from '../src/embedder.js';
import type { SourceDocument } from '../src/types.js';

const sampleDocs: SourceDocument[] = [
  { id: 't1', type: 'ticket', title: 'Webhook timeout errors', content: 'Customer reports webhook delivery timeout after 30 seconds', metadata: { ticketId: '1001' } },
  { id: 't2', type: 'ticket', title: 'Webhook keeps timing out', content: 'Same webhook timeout issue on production environment', metadata: { ticketId: '1002' } },
  { id: 'd1', type: 'doc', title: 'Webhook Setup', content: 'Configure webhook URL and set timeout to 60 seconds. Retry 3 times.', metadata: { filename: 'webhook.md' } },
];

describe('chunkText', () => {
  it('splits long text', () => {
    const chunks = chunkText('a'.repeat(1000), 400, 50);
    expect(chunks.length).toBeGreaterThan(1);
  });
});

describe('detectRecurringIssues', () => {
  it('finds webhook theme', () => {
    const issues = detectRecurringIssues(sampleDocs);
    expect(issues.some((i) => i.theme.includes('webhook'))).toBe(true);
    expect(issues[0]?.count).toBeGreaterThanOrEqual(2);
  });
});

describe('RAG', () => {
  it('returns answer with citations', async () => {
    const store = new InMemoryVectorStore();
    const chunks = documentsToChunks(sampleDocs);
    const embedder = new TfIdfEmbedder();
    embedder.fit(chunks.map((c) => c.text));
    await indexDocuments(sampleDocs, store, embedder);

    const answer = await askQuestion('How do I fix webhook timeouts?', store, embedder);
    expect(answer.citations.length).toBeGreaterThan(0);
    expect(answer.answer).toContain('webhook');
  });
});
