import { tokenize } from './chunker.js';
import type { RecurringIssue, SourceDocument } from './types.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'have', 'has', 'been',
  'are', 'was', 'were', 'not', 'but', 'can', 'our', 'your', 'how', 'why',
  'when', 'what', 'issue', 'error', 'please', 'help', 'thanks',
]);

function extractThemes(text: string): string[] {
  const tokens = tokenize(text).filter((t) => !STOP_WORDS.has(t));
  const bigrams: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return [...tokens, ...bigrams];
}

const ACTION_MAP: Record<string, string> = {
  webhook: 'Review webhook delivery docs and retry configuration with customer',
  timeout: 'Increase timeout thresholds or optimize slow API endpoints',
  auth: 'Verify API key rotation and auth header configuration',
  token: 'Check token expiry and refresh flow documentation',
  integration: 'Schedule integration health check with FieldKit probes',
  sync: 'Investigate data sync lag and batch job schedules',
  login: 'Review SSO/SAML configuration and session settings',
  payment: 'Escalate to billing integration team with transaction logs',
  api: 'Run API validation suite and check rate limits',
  ssl: 'Verify certificate chain and TLS version compatibility',
};

function suggestAction(theme: string): string {
  for (const [keyword, action] of Object.entries(ACTION_MAP)) {
    if (theme.includes(keyword)) return action;
  }
  return 'Create knowledge base article and add FieldKit probe for early detection';
}

export function detectRecurringIssues(
  docs: SourceDocument[],
  minCount = 2,
): RecurringIssue[] {
  const tickets = docs.filter((d) => d.type === 'ticket');
  const themeMap = new Map<string, { count: number; ticketIds: string[]; subjects: string[] }>();

  for (const ticket of tickets) {
    const themes = extractThemes(ticket.title + ' ' + ticket.content);
    const seen = new Set<string>();
    for (const theme of themes) {
      if (seen.has(theme)) continue;
      seen.add(theme);
      const entry = themeMap.get(theme) ?? { count: 0, ticketIds: [], subjects: [] };
      entry.count++;
      if (!entry.ticketIds.includes(ticket.metadata.ticketId ?? ticket.id)) {
        entry.ticketIds.push(ticket.metadata.ticketId ?? ticket.id);
        entry.subjects.push(ticket.title);
      }
      themeMap.set(theme, entry);
    }
  }

  return [...themeMap.entries()]
    .filter(([, v]) => v.count >= minCount && v.ticketIds.length >= minCount)
    .sort((a, b) => b[1].ticketIds.length - a[1].ticketIds.length)
    .slice(0, 15)
    .map(([theme, v]) => ({
      theme,
      count: v.ticketIds.length,
      ticketIds: v.ticketIds,
      sampleSubjects: v.subjects.slice(0, 3),
      suggestedAction: suggestAction(theme),
    }));
}
