import { describe, expect, it } from 'vitest';
import { analysePaperRequestSchema, paperAnalysisSchema } from './index.js';

describe('schemas', () => {
  it('accepts long papers and rejects documents above the viewer limit', () => {
    expect(() =>
      analysePaperRequestSchema.parse({
        document: { fingerprint: 'abc', pageCount: 50 },
        spans: [{ id: 'p0-s0', pageIndex: 0, text: 'A source sentence.' }],
      }),
    ).not.toThrow();
    expect(() =>
      analysePaperRequestSchema.parse({
        document: { fingerprint: 'abc', pageCount: 101 },
        spans: [{ id: 'p0-s0', pageIndex: 0, text: 'A source sentence.' }],
      }),
    ).toThrow();
  });

  it('requires evidence for every overview claim', () => {
    expect(() =>
      paperAnalysisSchema.parse({
        schemaVersion: '1.0.0',
        analysisVersion: 'mock',
        metadata: {
          title: null,
          authors: null,
          paperKind: null,
          pageCount: 1,
          documentFingerprint: 'abc',
        },
        profile: {
          id: 'profile',
          displayLabel: 'General research paper',
          contributionType: 'OTHER',
          methodologies: ['OTHER'],
          domains: ['OTHER'],
          adapters: [],
          confidence: 'LOW',
          rationale: 'No specific type was supported.',
          evidence: [{ sourceSpanIds: ['p1-s1'] }],
          support: 'PARTIAL',
        },
        overview: [
          {
            id: 'overview-1',
            text: 'A claim without evidence.',
            plainText: 'A claim without evidence.',
            category: 'OVERVIEW',
            role: 'QUESTION',
            evidence: [],
            support: 'UNRESOLVED',
          },
        ],
        facts: [],
        tailoredModules: [],
        methods: [],
        findings: [],
        visualReferences: [],
        limitations: [],
        interpretationBoundaries: [],
      }),
    ).toThrow();
  });

  it('represents an evidence-backed meta-analysis profile and tailored module', () => {
    const result = paperAnalysisSchema.parse({
      schemaVersion: '1.2.0',
      analysisVersion: 'test',
      metadata: {
        title: 'Fixture meta-analysis',
        authors: null,
        paperKind: 'Systematic review and meta-analysis',
        pageCount: 1,
        documentFingerprint: 'abc',
      },
      profile: {
        id: 'profile',
        displayLabel: 'Systematic review and meta-analysis',
        contributionType: 'EVIDENCE_REVIEW',
        methodologies: ['SYSTEMATIC_REVIEW', 'META_ANALYSIS'],
        domains: ['MEDICINE_HEALTH'],
        adapters: ['EVIDENCE_SYNTHESIS'],
        confidence: 'HIGH',
        rationale: 'The paper explicitly reports a meta-analysis.',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
      },
      overview: [],
      facts: [],
      tailoredModules: [
        {
          kind: 'EVIDENCE_SYNTHESIS',
          items: [
            {
              id: 'included-studies',
              label: 'INCLUDED_STUDIES',
              value: '18 studies',
              evidence: [{ sourceSpanIds: ['p1-s1'] }],
              support: 'DIRECT',
            },
          ],
        },
      ],
      methods: [],
      findings: [],
      visualReferences: [],
      limitations: [],
      interpretationBoundaries: [],
    });

    expect(result.profile.methodologies).toContain('META_ANALYSIS');
    expect(result.tailoredModules[0]?.items[0]?.label).toBe('INCLUDED_STUDIES');
  });

  it('represents a paper with multiple independent methodologies and adapters', () => {
    const result = paperAnalysisSchema.parse({
      schemaVersion: '2.0.0',
      analysisVersion: 'test',
      metadata: {
        title: 'A distributed machine-learning system',
        authors: null,
        paperKind: 'Machine-learning systems evaluation',
        pageCount: 1,
        documentFingerprint: 'abc',
      },
      profile: {
        id: 'profile',
        displayLabel: 'Machine-learning systems evaluation',
        contributionType: 'EMPIRICAL_STUDY',
        methodologies: ['ML_BENCHMARK', 'SYSTEMS_EVALUATION'],
        domains: ['COMPUTER_SCIENCE'],
        adapters: ['ML_EVALUATION', 'SYSTEMS_EVALUATION'],
        confidence: 'HIGH',
        rationale: 'The paper evaluates model quality and serving performance.',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
      },
      overview: [],
      facts: [],
      tailoredModules: [
        {
          kind: 'ML_EVALUATION',
          items: [
            {
              id: 'metric',
              label: 'METRICS',
              value: 'Accuracy',
              evidence: [{ sourceSpanIds: ['p1-s1'] }],
              support: 'DIRECT',
            },
          ],
        },
        {
          kind: 'SYSTEMS_EVALUATION',
          items: [
            {
              id: 'throughput',
              label: 'PERFORMANCE_METRICS',
              value: 'Request throughput',
              evidence: [{ sourceSpanIds: ['p1-s1'] }],
              support: 'DIRECT',
            },
          ],
        },
      ],
      methods: [],
      findings: [],
      visualReferences: [],
      limitations: [],
      interpretationBoundaries: [],
    });

    expect(result.profile.adapters).toEqual(['ML_EVALUATION', 'SYSTEMS_EVALUATION']);
    expect(result.tailoredModules).toHaveLength(2);
  });
});
