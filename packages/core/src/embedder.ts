import { tokenize } from './chunker.js';
import type { Embedder } from './types.js';

export class TfIdfEmbedder implements Embedder {
  readonly name = 'tfidf';
  private vocabulary: string[] = [];
  private idf: Map<string, number> = new Map();

  fit(corpus: string[]): void {
    const df = new Map<string, number>();
    const n = corpus.length;
    for (const doc of corpus) {
      const tokens = new Set(tokenize(doc));
      for (const t of tokens) df.set(t, (df.get(t) ?? 0) + 1);
    }
    this.vocabulary = [...df.keys()].sort();
    for (const [term, count] of df) {
      this.idf.set(term, Math.log((n + 1) / (count + 1)) + 1);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.embedOne(text));
  }

  private embedOne(text: string): number[] {
    const tokens = tokenize(text);
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    const maxTf = Math.max(...tf.values(), 1);

    return this.vocabulary.map((term) => {
      const termTf = (tf.get(term) ?? 0) / maxTf;
      return termTf * (this.idf.get(term) ?? 1);
    });
  }
}

export class OpenAIEmbedder implements Embedder {
  readonly name = 'openai';

  constructor(
    private readonly apiKey: string,
    private readonly model = 'text-embedding-3-small',
  ) {}

  async embed(texts: string[]): Promise<number[][]> {
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: this.model, input: texts }),
    });
    if (!res.ok) throw new Error(`OpenAI embeddings error: ${await res.text()}`);
    const data = (await res.json()) as { data: { embedding: number[] }[] };
    return data.data.map((d) => d.embedding);
  }
}

export function createEmbedder(corpus: string[]): Embedder {
  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) return new OpenAIEmbedder(apiKey, process.env.OPENAI_EMBEDDING_MODEL);
  const embedder = new TfIdfEmbedder();
  embedder.fit(corpus);
  return embedder;
}
