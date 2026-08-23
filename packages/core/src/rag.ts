import { randomUUID } from 'node:crypto';
import { chunkText, cosineSimilarity } from './chunker.js';
import { createEmbedder } from './embedder.js';
import { chunksToCitations } from './store.js';
import type { Chunk, Embedder, RAGAnswer, SourceDocument, VectorStore } from './types.js';

export function documentsToChunks(docs: SourceDocument[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const doc of docs) {
    const parts = chunkText(doc.content);
    parts.forEach((text, i) => {
      chunks.push({
        id: `${doc.id}-chunk-${i}`,
        documentId: doc.id,
        sourceType: doc.type,
        title: doc.title,
        text,
        metadata: { ...doc.metadata, chunkIndex: String(i) },
      });
    });
  }
  return chunks;
}

export async function indexDocuments(
  docs: SourceDocument[],
  store: VectorStore,
  embedder?: Embedder,
): Promise<{ chunkCount: number; embedder: Embedder }> {
  const chunks = documentsToChunks(docs);
  const corpus = chunks.map((c) => c.text);
  const emb = embedder ?? createEmbedder(corpus);
  const embeddings = await emb.embed(corpus);
  for (let i = 0; i < chunks.length; i++) {
    chunks[i]!.embedding = embeddings[i];
  }
  store.upsertChunks(chunks);
  return { chunkCount: chunks.length, embedder: emb };
}

function buildContext(citations: import('./types.js').Citation[]): string {
  return citations
    .map((c, i) => `[${i + 1}] (${c.sourceType}) ${c.title}\n${c.excerpt}`)
    .join('\n\n');
}

function extractiveAnswer(question: string, citations: import('./types.js').Citation[]): string {
  if (!citations.length) {
    return 'I could not find relevant information in the knowledge base. Try ingesting more tickets, docs, or Slack exports.';
  }
  const lines = [
    `Based on ${citations.length} source(s) in the knowledge base:\n`,
    ...citations.map((c, i) => {
      const prefix = c.sourceType === 'ticket' ? 'A similar ticket' : c.sourceType === 'slack' ? 'From Slack' : 'Per documentation';
      return `**[${i + 1}]** ${prefix} (*${c.title}*): ${c.excerpt}`;
    }),
    '\n*This is an extractive summary. Set OPENAI_API_KEY for AI-drafted answers.*',
  ];
  return lines.join('\n\n');
}

async function openAIAnswer(question: string, context: string): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY!;
  const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: `You are a customer support intelligence assistant for FDE teams. Answer ONLY using the provided sources. Cite sources as [1], [2], etc. If insufficient info, say so. Be concise and actionable.`,
        },
        { role: 'user', content: `Sources:\n${context}\n\nQuestion: ${question}` },
      ],
      temperature: 0.2,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI error: ${await res.text()}`);
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message?.content ?? 'No answer generated.';
}

export async function askQuestion(
  question: string,
  store: VectorStore,
  embedder: Embedder,
  topK = 5,
): Promise<RAGAnswer> {
  const [queryEmb] = await embedder.embed([question]);
  const chunks = store.search(queryEmb!, topK);
  const scores = chunks.map((c) => cosineSimilarity(queryEmb!, c.embedding!));
  const citations = chunksToCitations(chunks, scores);

  const avgScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const confidence: RAGAnswer['confidence'] =
    avgScore > 0.3 ? 'high' : avgScore > 0.1 ? 'medium' : 'low';

  const useOpenAI = embedder.name === 'openai' && process.env.OPENAI_API_KEY;
  const answer = useOpenAI
    ? await openAIAnswer(question, buildContext(citations))
    : extractiveAnswer(question, citations);

  return {
    question,
    answer,
    citations,
    confidence,
    mode: useOpenAI ? 'openai' : 'extractive',
  };
}

export { randomUUID };
