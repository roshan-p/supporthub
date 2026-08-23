import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import type { SourceDocument } from './types.js';

interface TicketRecord {
  id: string;
  subject: string;
  description?: string;
  status?: string;
  tags?: string[];
  created_at?: string;
}

export async function ingestTickets(path: string): Promise<SourceDocument[]> {
  const raw = await readFile(path, 'utf-8');
  const tickets: TicketRecord[] = JSON.parse(raw);
  return tickets.map((t) => ({
    id: `ticket-${t.id}`,
    type: 'ticket' as const,
    title: t.subject,
    content: [t.subject, t.description ?? '', `Tags: ${(t.tags ?? []).join(', ')}`].join('\n'),
    metadata: {
      ticketId: t.id,
      status: t.status ?? 'unknown',
      tags: (t.tags ?? []).join(','),
    },
    createdAt: t.created_at,
  }));
}

export async function ingestDocs(dir: string): Promise<SourceDocument[]> {
  const files = (await readdir(dir)).filter((f) => ['.md', '.txt'].includes(extname(f)));
  const docs: SourceDocument[] = [];
  for (const file of files) {
    const content = await readFile(join(dir, file), 'utf-8');
    docs.push({
      id: `doc-${basename(file, extname(file))}`,
      type: 'doc',
      title: basename(file, extname(file)).replace(/-/g, ' '),
      content,
      metadata: { filename: file },
    });
  }
  return docs;
}

interface SlackMessage {
  user?: string;
  text?: string;
  ts?: string;
  thread_ts?: string;
}

interface SlackChannel {
  name?: string;
  messages?: SlackMessage[];
}

export async function ingestSlack(path: string): Promise<SourceDocument[]> {
  const raw = await readFile(path, 'utf-8');
  const data = JSON.parse(raw) as SlackChannel | SlackChannel[];
  const channels = Array.isArray(data) ? data : [data];
  const docs: SourceDocument[] = [];

  for (const channel of channels) {
    const channelName = channel.name ?? 'general';
    for (const msg of channel.messages ?? []) {
      if (!msg.text || msg.text.length < 20) continue;
      docs.push({
        id: `slack-${channelName}-${msg.ts ?? randomUUID()}`,
        type: 'slack',
        title: `#${channelName} — ${msg.user ?? 'user'}`,
        content: msg.text,
        metadata: { channel: channelName, user: msg.user ?? 'unknown', ts: msg.ts ?? '' },
        createdAt: msg.ts ? new Date(Number(msg.ts) * 1000).toISOString() : undefined,
      });
    }
  }
  return docs;
}

export async function ingestDirectory(baseDir: string): Promise<SourceDocument[]> {
  const docs: SourceDocument[] = [];
  const ticketsPath = join(baseDir, 'tickets', 'tickets.json');
  const slackPath = join(baseDir, 'slack', 'export.json');
  const docsDir = join(baseDir, 'docs');

  try { docs.push(...await ingestTickets(ticketsPath)); } catch { /* optional */ }
  try { docs.push(...await ingestDocs(docsDir)); } catch { /* optional */ }
  try { docs.push(...await ingestSlack(slackPath)); } catch { /* optional */ }

  return docs;
}
