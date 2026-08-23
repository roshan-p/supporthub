import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

describe('SupportHub server', () => {
  let app: typeof import('../src/index.js').app;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    ({ app } = await import('../src/index.js'));
  });

  it('health', async () => {
    const res = await request(app).get('/health');
    expect(res.body.service).toBe('supporthub');
  });

  it('ingest and ask', async () => {
    const ingest = await request(app).post('/api/ingest').send({});
    expect(ingest.status).toBe(200);
    expect(ingest.body.documents).toBeGreaterThan(0);

    const ask = await request(app).post('/api/ask').send({ question: 'How to fix webhook timeout?' });
    expect(ask.status).toBe(200);
    expect(ask.body.citations.length).toBeGreaterThan(0);
  });

  it('detects recurring issues', async () => {
    await request(app).post('/api/ingest').send({});
    const res = await request(app).get('/api/issues');
    expect(res.body.length).toBeGreaterThan(0);
  });
});
