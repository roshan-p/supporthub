# SupportHub

**Customer Support Intelligence Hub** for forward deployment engineers — ingest support tickets, knowledge base docs, and Slack exports; use **RAG** to draft grounded answers with **source citations**; detect **recurring issues** automatically.

## Real FDE use cases

| Scenario | SupportHub helps |
|----------|------------------|
| **New customer escalation** | Ask "Has anyone seen this webhook timeout before?" → get cited answers from past tickets |
| **Onboarding support** | Ingest customer's Slack channel + docs → FDE gets instant context |
| **Pattern detection** | Surface recurring themes (webhook timeouts, auth issues) before they become crises |
| **Knowledge gaps** | See which issues lack documentation → create KB articles |
| **Handoff to engineering** | Export cited evidence for bug reports |

## Architecture

```text
┌─────────────┐   ┌─────────────┐   ┌─────────────┐
│  Tickets    │   │  KB Docs    │   │   Slack     │
│  (JSON)     │   │  (.md)      │   │  (export)   │
└──────┬──────┘   └──────┬──────┘   └──────┬──────┘
       └─────────────────┼─────────────────┘
                         ▼
              ┌─────────────────────┐
              │  Ingest + Chunk     │
              │  Embed (TF-IDF/AI)  │
              └──────────┬──────────┘
                         ▼
              ┌─────────────────────┐
              │  Vector Search      │
              │  RAG Answer + Cites │
              │  Recurring Issues   │
              └─────────────────────┘
```

## Quick start (no API key needed)

```bash
npm install && npm run build

# CLI
npx supporthub ingest --dir examples
npx supporthub ask "How do I fix webhook timeouts?"
npx supporthub issues

# Web UI
npm run dev   # http://localhost:3870 → click "Ingest Example Data" → Ask
```

## With OpenAI (better answers)

```bash
export OPENAI_API_KEY=sk-...
export OPENAI_MODEL=gpt-4o-mini
npx supporthub ingest --dir examples
npx supporthub ask "What should I tell Acme about their sync delay?"
```

Uses `text-embedding-3-small` for vectors and `gpt-4o-mini` for grounded answer drafting.

## Data formats

### Tickets (`examples/tickets/tickets.json`)
```json
[{ "id": "1001", "subject": "...", "description": "...", "tags": ["webhook"], "status": "open" }]
```
Compatible with Zendesk/Intercom export style.

### Docs (`examples/docs/*.md`)
Markdown knowledge base articles.

### Slack (`examples/slack/export.json`)
```json
{ "name": "channel", "messages": [{ "user": "jane", "text": "...", "ts": "1723824000" }] }
```

## CLI commands

```bash
supporthub ingest --dir ./customer-data   # Index all sources
supporthub ask "How to configure SSO?"     # RAG query with citations
supporthub issues                          # Recurring issue report
```

## API

```bash
curl -X POST http://localhost:3870/api/ingest -H "Content-Type: application/json" -d '{}'
curl -X POST http://localhost:3870/api/ask -H "Content-Type: application/json" \
  -d '{"question":"How do I fix 401 auth errors?"}'
curl http://localhost:3870/api/issues
```

## Sample output

**Ask:** "How do I fix webhook timeouts?"

**Answer** (with citations):
> Based on 3 sources: Configure timeout to 60s [1]. Retry policy covers transient failures [1]. Similar tickets report 45s handler latency [2].

**Sources:**
- 🎫 [0.42] Webhook delivery timeout — "Customer reports webhook delivery timeout..."
- 📄 [0.38] Webhook Integration Guide — "Increase your endpoint timeout to 60 seconds..."
- 💬 [0.21] #customer-support — "timeout happens on order.created events..."

**Recurring issues:**
- `webhook timeout` (3 tickets) → Review webhook delivery docs and retry config
- `auth token` (2 tickets) → Check token expiry and refresh flow

## FDE toolkit suite

| Tool | Purpose |
|------|---------|
| [FieldKit](https://github.com/roshan-p/FieldKit) | Pre-flight API validation |
| [RunbookKit](https://github.com/roshan-p/RunbookKit) | Go-live runbooks |
| [HandoffKit](https://github.com/roshan-p/HandoffKit) | Customer handoff docs |
| **SupportHub** | Support intelligence + RAG |

## Docker

```bash
docker compose up --build
```

## Development

```bash
npm install && npm run build && npm test
```

MIT
