import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { analysePaperResponseSchema, analysisStreamEventSchema } from '@research-skimmer/schemas';
import { buildApp } from './app.js';
import { ServiceError } from './errors.js';
import { MockPaperAnalysisProvider } from './providers/mock.js';
import { InMemoryDailyQuotaStore, QuotaManager } from './quota.js';

const request = {
  document: { fingerprint: 'fixture-fingerprint', pageCount: 3, sourceName: 'fixture.pdf' },
  spans: [
    {
      id: 'p1-s1',
      pageIndex: 0,
      section: 'ABSTRACT',
      text: 'We evaluated a treatment in 120 adults.',
    },
    {
      id: 'p2-s1',
      pageIndex: 1,
      section: 'METHODS',
      text: 'Participants were randomly assigned to treatment or control.',
    },
    {
      id: 'p2-s2',
      pageIndex: 1,
      section: 'METHODS',
      text: 'The primary endpoint was measured after eight weeks.',
    },
    {
      id: 'p3-s1',
      pageIndex: 2,
      section: 'RESULTS',
      text: 'The treatment group improved by 7.2 units relative to control.',
    },
    {
      id: 'p3-s2',
      pageIndex: 2,
      section: 'LIMITATIONS',
      text: 'Follow-up was limited to eight weeks.',
    },
    { id: 'p3-s3', pageIndex: 2, section: 'REFERENCES', text: 'Example reference.' },
  ],
} as const;

describe('analysis API', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) await app.close();
    app = undefined;
    vi.unstubAllEnvs();
  });

  it('reports health without exposing configuration', async () => {
    app = await buildApp({ provider: new MockPaperAnalysisProvider() });
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      provider: 'mock',
      analysisMode: 'demo',
      analysisRevision: expect.stringMatching(/^[a-f0-9]{16}$/),
    });
  }, 15_000);

  it('runs extraction, verification and returns only known evidence ids', async () => {
    app = await buildApp({ provider: new MockPaperAnalysisProvider() });
    const response = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: request,
    });
    expect(response.statusCode).toBe(200);
    const parsedResponse = analysePaperResponseSchema.parse(response.json());
    const analysis = parsedResponse.analysis;
    expect(parsedResponse.telemetry).toMatchObject({
      providerCalls: 2,
      totalElapsedMs: expect.any(Number),
      providerElapsedMs: expect.any(Number),
    });
    const knownIds = new Set(request.spans.map((span) => span.id));
    const evidenceIds = [
      analysis.profile,
      ...analysis.overview,
      ...analysis.facts,
      ...analysis.tailoredModules.flatMap((module) => module.items),
      ...analysis.methods,
      ...analysis.findings,
      ...analysis.limitations,
      ...analysis.interpretationBoundaries,
    ].flatMap((entry) => entry.evidence.flatMap((evidence) => evidence.sourceSpanIds));
    expect(evidenceIds.length).toBeGreaterThan(0);
    expect(evidenceIds.every((id) => knownIds.has(id))).toBe(true);
    expect(evidenceIds).not.toContain('p3-s3');
  });

  it('streams genuine analysis and verification stages before the result', async () => {
    app = await buildApp({ provider: new MockPaperAnalysisProvider() });
    const response = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper-stream',
      payload: request,
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/x-ndjson');
    const events = response.body
      .trim()
      .split('\n')
      .map((line) => analysisStreamEventSchema.parse(JSON.parse(line)));
    expect(events.filter((event) => event.type === 'progress')).toEqual([
      { type: 'progress', stage: 'ANALYSING' },
      { type: 'progress', stage: 'VERIFYING' },
      { type: 'progress', stage: 'FINALISING' },
    ]);
    expect(events.at(-1)).toMatchObject({
      type: 'result',
      response: {
        analysisRevision: expect.stringMatching(/^[a-f0-9]{16}$/),
        telemetry: { providerCalls: 2 },
      },
    });
  });

  it('returns a controlled event when streamed provider work fails', async () => {
    app = await buildApp({
      provider: {
        id: 'custom',
        analysePaper: async () => {
          throw new ServiceError({
            message: 'Temporary provider capacity problem.',
            statusCode: 503,
            code: 'PROVIDER_CAPACITY',
            retryAfterSeconds: 30,
          });
        },
        verifyAnalysis: async () => ({ verifications: [] }),
      },
    });
    const response = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper-stream',
      payload: request,
    });
    const events = response.body
      .trim()
      .split('\n')
      .map((line) => analysisStreamEventSchema.parse(JSON.parse(line)));

    expect(response.statusCode).toBe(200);
    expect(events).toEqual([
      { type: 'progress', stage: 'ANALYSING' },
      {
        type: 'error',
        code: 'PROVIDER_CAPACITY',
        message: 'Temporary provider capacity problem.',
        retryAfterSeconds: 30,
      },
    ]);
  });

  it('returns a stable authentication error', async () => {
    app = await buildApp({
      provider: new MockPaperAnalysisProvider(),
      authVerifier: {
        verify: async () => {
          throw new ServiceError({
            message: 'Secure access could not be verified.',
            statusCode: 401,
            code: 'AUTH_REQUIRED',
          });
        },
      },
    });
    const response = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: request,
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      code: 'AUTH_REQUIRED',
      message: 'Secure access could not be verified.',
    });
  });

  it('enforces the per-user daily allowance', async () => {
    const quotaManager = new QuotaManager(new InMemoryDailyQuotaStore(), {
      requestsPerMinute: 3,
      analysesPerUserPerDay: 1,
      analysesGlobalPerDay: 10,
      maxConcurrentAnalyses: 1,
    });
    app = await buildApp({
      provider: new MockPaperAnalysisProvider(),
      authVerifier: { verify: async () => ({ id: 'same-user', isAnonymous: true }) },
      quotaManager,
    });
    const first = await app.inject({ method: 'POST', url: '/api/analyse-paper', payload: request });
    const second = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: request,
    });
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(429);
    expect(second.json()).toMatchObject({ code: 'DAILY_LIMIT_REACHED' });
  });

  it('distinguishes malformed input from invalid provider output', async () => {
    vi.stubEnv('EXPOSE_ANALYSIS_DIAGNOSTICS', 'true');
    app = await buildApp({
      provider: {
        id: 'custom',
        analysePaper: async () => ({ invalid: true }),
        verifyAnalysis: async () => ({ verifications: [] }),
      },
    });

    const malformed = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: { document: { pageCount: 0 }, spans: [] },
    });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json()).toEqual({
      code: 'INVALID_REQUEST',
      message: 'The paper analysis request was invalid.',
    });

    const invalidOutput = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: request,
    });
    expect(invalidOutput.statusCode).toBe(500);
    expect(invalidOutput.json()).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'Paper analysis failed.',
      diagnostic: expect.stringContaining('ZodError'),
    });
  });

  it('returns a specific error when a paper exceeds the page limit', async () => {
    app = await buildApp({ provider: new MockPaperAnalysisProvider() });
    const response = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: {
        ...request,
        document: { ...request.document, pageCount: 101 },
      },
    });

    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual({
      code: 'DOCUMENT_LIMIT_EXCEEDED',
      message: 'This version supports papers up to 100 pages.',
    });
  });

  it('accepts a section-selected request from a 50-page paper', async () => {
    app = await buildApp({ provider: new MockPaperAnalysisProvider() });
    const response = await app.inject({
      method: 'POST',
      url: '/api/analyse-paper',
      payload: {
        ...request,
        document: { ...request.document, pageCount: 50 },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(analysePaperResponseSchema.parse(response.json()).analysis.metadata.pageCount).toBe(50);
  });
});
