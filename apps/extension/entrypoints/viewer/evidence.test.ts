import { describe, expect, it } from 'vitest';
import type { PaperAnalysis } from '@research-skimmer/schemas';
import { allHighlights, evidenceIds, MAX_PERSISTENT_HIGHLIGHTS } from './evidence';

const base: PaperAnalysis = {
  schemaVersion: '1.1.0',
  analysisVersion: 'test',
  metadata: {
    title: null,
    authors: null,
    paperKind: null,
    pageCount: 1,
    documentFingerprint: 'abc',
  },
  profile: {
    id: 'paper-profile',
    displayLabel: 'General research paper',
    contributionType: 'OTHER',
    methodologies: ['OTHER'],
    domains: ['OTHER'],
    adapters: [],
    confidence: 'LOW',
    rationale: 'No specific type was supported.',
    evidence: [{ sourceSpanIds: ['p1-profile'] }],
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

describe('evidence display mapping', () => {
  it('deduplicates ids while preserving first-seen order', () => {
    expect(evidenceIds([{ sourceSpanIds: ['a', 'b'] }, { sourceSpanIds: ['b', 'c'] }])).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('uses the more important visual category when claims share a span', () => {
    const evidence = [{ sourceSpanIds: ['p1-s1'] }];
    const analysis: PaperAnalysis = {
      ...base,
      overview: [
        {
          id: 'o1',
          text: 'Overview',
          plainText: 'Overview',
          category: 'OVERVIEW',
          role: 'QUESTION',
          evidence,
          support: 'DIRECT',
        },
      ],
      findings: [
        {
          id: 'f1',
          text: 'Finding',
          plainText: 'Finding',
          category: 'RESULT',
          evidence,
          support: 'DIRECT',
          importance: 'PRIMARY',
          reportedDetails: [],
        },
      ],
    };
    expect(allHighlights(analysis).get('p1-s1')).toBe('RESULT');
  });

  it('omits unresolved evidence and caps persistent highlights', () => {
    const sourceSpanIds = Array.from({ length: 25 }, (_, index) => `p1-s${index + 1}`);
    const analysis: PaperAnalysis = {
      ...base,
      overview: [
        {
          id: 'o1',
          text: 'Unresolved overview',
          plainText: 'Unresolved overview',
          category: 'OVERVIEW',
          role: 'QUESTION',
          evidence: [{ sourceSpanIds: ['unresolved'] }],
          support: 'UNRESOLVED',
        },
      ],
      findings: [
        {
          id: 'f1',
          text: 'Finding',
          plainText: 'Finding',
          category: 'RESULT',
          evidence: [{ sourceSpanIds }],
          support: 'DIRECT',
          reportedDetails: [],
          importance: 'PRIMARY',
        },
      ],
    };
    const highlights = allHighlights(analysis);
    expect(highlights.size).toBe(MAX_PERSISTENT_HIGHLIGHTS);
    expect(highlights.has('unresolved')).toBe(false);
  });
});
