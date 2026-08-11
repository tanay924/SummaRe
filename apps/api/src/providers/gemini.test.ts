import { describe, expect, it, vi } from 'vitest';
import type { AnalysePaperRequest, PaperAnalysis } from '@research-skimmer/schemas';
import { ServiceError } from '../errors.js';
import { GeminiPaperAnalysisProvider } from './gemini.js';
import { MockPaperAnalysisProvider } from './mock.js';

const input: AnalysePaperRequest = {
  document: { fingerprint: 'abc', pageCount: 1, sourceName: 'fixture.pdf' },
  spans: [
    {
      id: 'p1-s1',
      pageIndex: 0,
      section: 'ABSTRACT',
      text: 'A supported source span.',
    },
  ],
};

async function mockAnalysis(): Promise<PaperAnalysis> {
  return (await new MockPaperAnalysisProvider().analysePaper(input)) as PaperAnalysis;
}

describe('Gemini provider', () => {
  it('uses server-side structured output for extraction and verification', async () => {
    const analysis = await mockAnalysis();
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify(analysis),
        usageMetadata: {
          promptTokenCount: 100,
          candidatesTokenCount: 25,
          totalTokenCount: 125,
        },
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          verifications: [{ claimId: 'overview-1', support: 'DIRECT', reason: 'Supported.' }],
        }),
      });
    const provider = new GeminiPaperAnalysisProvider({
      client: { models: { generateContent } },
      analysisModel: 'test-analysis',
      verificationModel: 'test-verification',
      requestTimeoutMs: 12_345,
    });

    const onUsage = vi.fn();
    await expect(provider.analysePaper(input, undefined, onUsage)).resolves.toEqual(analysis);
    await expect(provider.verifyAnalysis(input, analysis)).resolves.toMatchObject({
      verifications: [{ claimId: 'overview-1' }],
    });

    expect(generateContent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        model: 'test-analysis',
        config: expect.objectContaining({
          responseMimeType: 'application/json',
          responseJsonSchema: expect.any(Object),
          httpOptions: expect.objectContaining({
            timeout: 12_345,
            retryOptions: expect.objectContaining({ attempts: 2 }),
          }),
        }),
      }),
    );
    const schemaJson = JSON.stringify(
      generateContent.mock.calls[0]?.[0].config?.responseJsonSchema,
    );
    expect(schemaJson).not.toContain('"const"');
    expect(schemaJson).not.toContain('"additionalProperties"');
    expect(schemaJson).not.toContain('"anyOf"');
    expect(schemaJson).not.toContain('"maxItems"');
    expect(schemaJson).not.toContain('"minLength"');
    expect(schemaJson).not.toContain('"exclusiveMinimum"');
    expect(generateContent.mock.calls[0]?.[0].config).not.toHaveProperty('temperature');
    expect(String(generateContent.mock.calls[0]?.[0].contents)).toContain('<routing_hints>');
    expect(JSON.stringify(generateContent.mock.calls[1]?.[0])).not.toContain('invented-id');
    expect(onUsage).toHaveBeenCalledWith({
      inputTokens: 100,
      outputTokens: 25,
      totalTokens: 125,
    });
  });

  it('fails closed when the secret key is absent', () => {
    expect(() => new GeminiPaperAnalysisProvider({ apiKey: '' })).toThrow(ServiceError);
  });

  it('maps provider capacity errors to a controlled service error', async () => {
    const provider = new GeminiPaperAnalysisProvider({
      client: {
        models: {
          generateContent: vi.fn().mockRejectedValue({ status: 429 }),
        },
      },
    });
    await expect(provider.analysePaper(input)).rejects.toMatchObject({
      code: 'PROVIDER_CAPACITY',
      statusCode: 503,
    });
  });
});
