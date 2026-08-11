import { describe, expect, it, vi } from 'vitest';
import type { PaperAnalysis } from '@research-skimmer/schemas';
import { readAnalysisStream } from './analysisStream';

function fixtureAnalysis(): PaperAnalysis {
  return {
    schemaVersion: '2.0.0',
    analysisVersion: 'test',
    metadata: {
      title: null,
      authors: null,
      paperKind: null,
      pageCount: 1,
      documentFingerprint: 'paper-a',
    },
    profile: {
      id: 'paper-profile',
      displayLabel: 'Research paper',
      contributionType: 'OTHER',
      methodologies: ['OTHER'],
      domains: ['OTHER'],
      adapters: [],
      confidence: 'LOW',
      rationale: 'The paper type is not explicit.',
      evidence: [{ sourceSpanIds: ['p1-s1'] }],
      support: 'PARTIAL',
    },
    overview: [],
    facts: [],
    tailoredModules: [],
    methods: [],
    findings: [],
    visualReferences: [],
    limitations: [],
    interpretationBoundaries: [],
  };
}

function responseFromChunks(chunks: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    }),
  );
}

describe('analysis stream reader', () => {
  it('handles fragmented NDJSON and reports only real server stages', async () => {
    const progress = vi.fn();
    const resultEvent = JSON.stringify({
      type: 'result',
      response: {
        analysis: fixtureAnalysis(),
        analysisRevision: 'revision-a',
        telemetry: { totalElapsedMs: 1200, providerElapsedMs: 1100, providerCalls: 2 },
      },
    });
    const response = responseFromChunks([
      '{"type":"progress","stage":"ANAL',
      'YSING"}\n{"type":"progress","stage":"VERIFYING"}\n',
      `${resultEvent}\n`,
    ]);

    const result = await readAnalysisStream(response, progress);

    expect(progress.mock.calls.flat()).toEqual(['ANALYSING', 'VERIFYING']);
    expect(result.analysisRevision).toBe('revision-a');
    expect(result.telemetry.providerCalls).toBe(2);
  });

  it('surfaces controlled streamed errors', async () => {
    const response = responseFromChunks([
      '{"type":"progress","stage":"ANALYSING"}\n',
      '{"type":"error","code":"PROVIDER_CAPACITY","message":"Try later.","retryAfterSeconds":30}\n',
    ]);

    await expect(readAnalysisStream(response, vi.fn())).rejects.toMatchObject({
      name: 'AnalysisStreamError',
      message: 'Try later.',
      code: 'PROVIDER_CAPACITY',
      retryAfterSeconds: 30,
    });
  });

  it('rejects a stream that ends without a result', async () => {
    const response = responseFromChunks(['{"type":"progress","stage":"ANALYSING"}\n']);

    await expect(readAnalysisStream(response, vi.fn())).rejects.toThrow(
      'ended without a final result',
    );
  });
});
