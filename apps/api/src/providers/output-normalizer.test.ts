import { describe, expect, it } from 'vitest';
import { normalizeProviderOutput } from './output-normalizer.js';

describe('provider output normalization', () => {
  it('caps only schema-bounded arrays while preserving content and the input object', () => {
    const input = {
      profile: {
        methodologies: ['a', 'b', 'c', 'd'],
        evidence: [{ sourceSpanIds: ['1', '2', '3', '4', '5', '6', '7'] }],
      },
      findings: Array.from({ length: 5 }, (_, index) => ({
        id: `finding-${index}`,
        reportedDetails: Array.from({ length: 10 }, (_, detail) => `${detail}`),
      })),
      visualReferences: Array.from({ length: 8 }, (_, index) => ({ id: `visual-${index}` })),
      unbounded: ['keep', 'all', 'four', 'values'],
    };

    const normalized = normalizeProviderOutput(input);

    expect(normalized).toMatchObject({
      profile: {
        methodologies: ['a', 'b', 'c'],
        evidence: [{ sourceSpanIds: ['1', '2', '3', '4', '5', '6'] }],
      },
      unbounded: ['keep', 'all', 'four', 'values'],
    });
    expect((normalized as typeof input).findings).toHaveLength(4);
    expect((normalized as typeof input).findings[0]?.reportedDetails).toHaveLength(8);
    expect((normalized as typeof input).visualReferences).toHaveLength(6);
    expect(input.profile.methodologies).toHaveLength(4);
    expect(input.findings).toHaveLength(5);
  });
});
