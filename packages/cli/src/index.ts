#!/usr/bin/env node
import { resolve } from 'node:path';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import chalk from 'chalk';
import { Command } from 'commander';
import {
  ingestDirectory,
  indexDocuments,
  askQuestion,
  detectRecurringIssues,
  InMemoryVectorStore,
  type Embedder,
} from '@supporthub/core';

const STATE_FILE = resolve(process.cwd(), '.supporthub-state.json');

interface HubState {
  documents: Awaited<ReturnType<typeof ingestDirectory>>;
  embedderName: string;
}

function saveState(state: HubState) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function loadState(): HubState | null {
  if (!existsSync(STATE_FILE)) return null;
  return JSON.parse(readFileSync(STATE_FILE, 'utf-8')) as HubState;
}

const program = new Command();
program.name('supporthub').description('Customer Support Intelligence Hub').version('1.0.0');

let cachedStore: InMemoryVectorStore | null = null;
let cachedEmbedder: Embedder | null = null;

async function getHub() {
  const state = loadState();
  if (!state) throw new Error('No data ingested. Run: supporthub ingest --dir examples');
  const store = cachedStore ?? new InMemoryVectorStore();
  const { embedder } = await indexDocuments(state.documents, store, cachedEmbedder ?? undefined);
  cachedStore = store;
  cachedEmbedder = embedder;
  return { store, embedder, documents: state.documents };
}

program
  .command('ingest')
  .description('Ingest tickets, docs, and Slack exports from a directory')
  .requiredOption('--dir <path>', 'Base directory with tickets/, docs/, slack/')
  .action(async (opts) => {
    const docs = await ingestDirectory(resolve(opts.dir));
    console.log(chalk.green(`Ingested ${docs.length} documents:`));
    const counts = { ticket: 0, doc: 0, slack: 0 };
    for (const d of docs) counts[d.type]++;
    console.log(chalk.gray(`  Tickets: ${counts.ticket}, Docs: ${counts.doc}, Slack: ${counts.slack}`));
    saveState({ documents: docs, embedderName: process.env.OPENAI_API_KEY ? 'openai' : 'tfidf' });

    const store = new InMemoryVectorStore();
    const { chunkCount, embedder } = await indexDocuments(docs, store);
    cachedStore = store;
    cachedEmbedder = embedder;
    console.log(chalk.green(`Indexed ${chunkCount} chunks (${embedder.name} embeddings)`));
  });

program
  .command('ask')
  .description('Ask a question with RAG + citations')
  .argument('<question>', 'Your question')
  .action(async (question) => {
    const { store, embedder } = await getHub();
    const answer = await askQuestion(question, store, embedder);
    console.log(chalk.bold('\nAnswer:\n'));
    console.log(answer.answer);
    console.log(chalk.bold(`\nConfidence: ${answer.confidence} (${answer.mode} mode)\n`));
    console.log(chalk.bold('Sources:'));
    for (const c of answer.citations) {
      const icon = c.sourceType === 'ticket' ? '🎫' : c.sourceType === 'slack' ? '💬' : '📄';
      console.log(`  ${icon} [${c.score.toFixed(3)}] ${c.title}`);
      console.log(chalk.gray(`     ${c.excerpt}`));
    }
  });

program
  .command('issues')
  .description('Detect recurring support issues')
  .action(async () => {
    const state = loadState();
    if (!state) { console.error('Run ingest first'); process.exit(1); }
    const issues = detectRecurringIssues(state.documents);
    console.log(chalk.bold(`\nRecurring Issues (${issues.length}):\n`));
    for (const issue of issues) {
      console.log(chalk.yellow(`▸ ${issue.theme}`) + chalk.gray(` (${issue.count} tickets)`));
      for (const s of issue.sampleSubjects) console.log(chalk.gray(`    • ${s}`));
      console.log(chalk.cyan(`    → ${issue.suggestedAction}\n`));
    }
  });

program.parse();
