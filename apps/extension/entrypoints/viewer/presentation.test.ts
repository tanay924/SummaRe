import { describe, expect, it } from 'vitest';
import type { PaperAnalysis, PaperProfile } from '@research-skimmer/schemas';
import {
  analysisTelemetryDetails,
  claimText,
  evidenceIds,
  evidenceReviewItems,
  evidenceSourceGroups,
  evidenceSummary,
  detectedViewProfile,
  factLabel,
  isDemoAnalysis,
  paperProfileLabel,
  visibleDomains,
  visibleFacts,
  reportingGaps,
  resolvedViewProfile,
  sectionPresentation,
  sectionTitle,
} from './presentation';

describe('analysis telemetry details', () => {
  it('shows latency, token usage, and explicitly configured cost estimates', () => {
    expect(
      analysisTelemetryDetails({
        totalElapsedMs: 12_400,
        providerElapsedMs: 11_920,
        providerCalls: 2,
        inputTokens: 12_345,
        outputTokens: 678,
        totalTokens: 13_023,
        estimatedCostUsd: 0.003,
      }),
    ).toEqual([
      { label: 'AI calls', value: '2' },
      { label: 'Elapsed', value: '12 s' },
      { label: 'Provider time', value: '12 s' },
      { label: 'Input tokens', value: '12,345' },
      { label: 'Output tokens', value: '678' },
      { label: 'Estimated API cost', value: '< $0.01' },
    ]);
  });
});

const analysis = {
  schemaVersion: '1.1.0',
  analysisVersion: 'gemini-1',
  metadata: {
    title: 'Fixture paper',
    authors: ['A. Researcher'],
    paperKind: 'Trial',
    pageCount: 3,
    documentFingerprint: 'fixture',
  },
  profile: {
    id: 'paper-profile',
    displayLabel: 'Randomized trial',
    contributionType: 'EMPIRICAL_STUDY',
    methodologies: ['RANDOMIZED_EXPERIMENT'],
    domains: ['MEDICINE_HEALTH'],
    adapters: [],
    confidence: 'HIGH',
    rationale: 'The source describes random assignment.',
    evidence: [{ sourceSpanIds: ['p2-s1'] }],
    support: 'DIRECT',
  },
  overview: [
    {
      id: 'overview-1',
      category: 'OVERVIEW',
      role: 'QUESTION',
      text: 'Technical wording',
      plainText: 'Plain wording',
      support: 'DIRECT',
      evidence: [{ sourceSpanIds: ['p2-s1'] }],
    },
  ],
  facts: [],
  tailoredModules: [],
  methods: [],
  findings: [
    {
      id: 'finding-1',
      category: 'RESULT',
      text: 'A result',
      plainText: 'A result',
      importance: 'PRIMARY',
      reportedDetails: [],
      support: 'UNRESOLVED',
      evidence: [],
    },
  ],
  visualReferences: [],
  limitations: [],
  interpretationBoundaries: [],
} satisfies PaperAnalysis;

describe('sidebar presentation helpers', () => {
  it('switches between plain and technical wording', () => {
    expect(claimText(analysis.overview[0]!, 'plain')).toBe('Plain wording');
    expect(claimText(analysis.overview[0]!, 'technical')).toBe('Technical wording');
  });

  it('deduplicates evidence IDs', () => {
    expect(evidenceIds([{ sourceSpanIds: ['p2-s1', 'p2-s1', 'p3-s4'] }])).toEqual([
      'p2-s1',
      'p3-s4',
    ]);
  });

  it('groups sources by their real PDF page and bounds each excerpt', () => {
    const sources = new Map([
      [
        'p2-s1',
        {
          id: 'p2-s1',
          pageIndex: 1,
          pageLabel: 'S3',
          text: 'The primary result was reported with its confidence interval.',
        },
      ],
      [
        'p2-s2',
        {
          id: 'p2-s2',
          pageIndex: 1,
          pageLabel: 'S3',
          text: 'A second span on the same page supports the same claim.',
        },
      ],
      [
        'p3-s1',
        {
          id: 'p3-s1',
          pageIndex: 2,
          text: 'A second supporting passage provides important context for the result.',
        },
      ],
    ]);

    expect(evidenceSourceGroups(['p2-s1', 'p2-s2', 'p3-s1'], sources, 80)).toEqual([
      {
        pageIndex: 1,
        pageLabel: 'S3',
        ids: ['p2-s1', 'p2-s2'],
        excerpt: expect.stringMatching(/…$/),
      },
      {
        pageIndex: 2,
        pageLabel: '3',
        ids: ['p3-s1'],
        excerpt: 'A second supporting passage provides important context for the result.',
      },
    ]);
    expect(evidenceSourceGroups(['missing'], sources)).toEqual([]);
  });

  it('counts only claims with resolved, linked evidence', () => {
    expect(evidenceSummary(analysis)).toEqual({ linked: 2, total: 3 });
  });

  it('identifies demo output from its analysis version', () => {
    expect(isDemoAnalysis(analysis)).toBe(false);
    expect(isDemoAnalysis({ ...analysis, analysisVersion: 'mock-2' })).toBe(true);
  });

  it('builds a high-priority evidence trail without unresolved or duplicate targets', () => {
    const reviewAnalysis: PaperAnalysis = {
      ...analysis,
      findings: [
        {
          id: 'primary',
          category: 'RESULT',
          text: 'Primary result.',
          plainText: 'Primary result.',
          importance: 'PRIMARY',
          reportedDetails: [],
          support: 'DIRECT',
          evidence: [{ sourceSpanIds: ['p3-s1'] }],
        },
        {
          id: 'secondary',
          category: 'RESULT',
          text: 'Secondary result.',
          plainText: 'Secondary result.',
          importance: 'SECONDARY',
          reportedDetails: [],
          support: 'DIRECT',
          evidence: [{ sourceSpanIds: ['p5-s1'] }],
        },
      ],
      limitations: [
        {
          id: 'limitation',
          category: 'LIMITATION',
          text: 'A limitation.',
          plainText: 'A limitation.',
          provenance: 'AUTHOR_STATED',
          support: 'DIRECT',
          evidence: [{ sourceSpanIds: ['p4-s1'] }],
        },
      ],
      methods: [
        {
          id: 'duplicate-method',
          category: 'METHOD',
          text: 'Method using the same passage.',
          plainText: 'Method using the same passage.',
          support: 'DIRECT',
          evidence: [{ sourceSpanIds: ['p3-s1'] }],
        },
        {
          id: 'unresolved-method',
          category: 'METHOD',
          text: 'Unresolved method.',
          plainText: 'Unresolved method.',
          support: 'UNRESOLVED',
          evidence: [{ sourceSpanIds: ['p6-s1'] }],
        },
        {
          id: 'resolved-method',
          category: 'METHOD',
          text: 'A separately supported method.',
          plainText: 'A separately supported method.',
          support: 'DIRECT',
          evidence: [{ sourceSpanIds: ['p7-s1'] }],
        },
      ],
    };

    expect(evidenceReviewItems(reviewAnalysis)).toEqual([
      expect.objectContaining({ claimId: 'primary', label: 'Primary finding 1' }),
      expect.objectContaining({ claimId: 'limitation', label: 'Limitation 1' }),
      expect.objectContaining({ claimId: 'secondary', label: 'Secondary finding 1' }),
      expect.objectContaining({ claimId: 'resolved-method', label: 'Method 1' }),
    ]);
  });

  it('labels the detected design and hides generic facts replaced by adapter details', () => {
    const routed: PaperAnalysis = {
      ...analysis,
      profile: { ...analysis.profile, adapters: ['PARTICIPANTS_AND_DESIGN'] },
      facts: [
        {
          id: 'sample',
          label: 'SAMPLE_OR_SCALE',
          value: '120 participants',
          evidence: [{ sourceSpanIds: ['p2-s1'] }],
          support: 'DIRECT',
        },
      ],
      tailoredModules: [
        {
          kind: 'PARTICIPANTS_AND_DESIGN',
          items: [
            {
              id: 'tailored-sample',
              label: 'SAMPLE_SIZE',
              value: '120 participants',
              evidence: [{ sourceSpanIds: ['p2-s1'] }],
              support: 'DIRECT',
            },
          ],
        },
      ],
    };

    expect(paperProfileLabel(routed.profile)).toBe('Randomized trial');
    expect(visibleFacts(routed).map((fact) => fact.label)).toEqual([]);
    expect(
      visibleFacts({
        ...routed,
        profile: {
          ...routed.profile,
          displayLabel: 'General research paper',
          contributionType: 'OTHER',
          methodologies: ['OTHER'],
          adapters: [],
        },
        tailoredModules: [],
      }).map((fact) => fact.label),
    ).toEqual(['SAMPLE_OR_SCALE']);
  });

  it('does not show an unhelpful catch-all domain label', () => {
    expect(visibleDomains({ ...analysis.profile, domains: ['OTHER'] })).toEqual([]);
    expect(visibleDomains({ ...analysis.profile, domains: ['COMPUTER_SCIENCE', 'OTHER'] })).toEqual(
      ['COMPUTER_SCIENCE'],
    );
  });

  it('derives a paper-specific view without changing the evidence-backed profile', () => {
    const theoretical: PaperProfile = {
      ...analysis.profile,
      contributionType: 'THEORETICAL_CONCEPTUAL' as const,
      methodologies: ['THEORETICAL_ANALYSIS'],
    };

    expect(detectedViewProfile(theoretical)).toBe('THEORY');
    expect(resolvedViewProfile(theoretical, 'ML')).toBe('ML');
    expect(theoretical.contributionType).toBe('THEORETICAL_CONCEPTUAL');
  });

  it('prioritizes critique and reproduction sections without another analysis', () => {
    expect(sectionPresentation('CRITIQUE', 'ML', 'limitations')).toEqual({
      order: 0,
      defaultOpen: true,
    });
    expect(sectionPresentation('REPRODUCE', 'ML', 'tailored')).toEqual({
      order: 0,
      defaultOpen: true,
    });
    expect(sectionPresentation('UNDERSTAND', 'THEORY', 'tailored').order).toBe(1);
  });

  it('uses profile-specific labels and conservatively identifies navigation gaps', () => {
    expect(factLabel('SUBJECT_OR_DATA', 'ML')).toBe('Datasets or tasks');
    expect(sectionTitle('findings', 'THEORY')).toBe('Theoretical results');
    expect(reportingGaps(analysis, 'GENERAL')).toEqual([]);
    expect(reportingGaps(analysis, 'ML')).toEqual([
      'DATASETS',
      'DATA_SPLITS',
      'BASELINES',
      'METRICS',
      'REPRODUCIBILITY',
    ]);
  });
});
