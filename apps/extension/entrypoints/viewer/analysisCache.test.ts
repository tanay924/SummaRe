import { describe, expect, it } from 'vitest';
import type { PaperAnalysis } from '@research-skimmer/schemas';
import {
  addCachedAnalysis,
  ANALYSIS_CACHE_MAX_ENTRIES,
  ANALYSIS_CACHE_TTL_MS,
  selectCachedAnalysis,
} from './analysisCache';

function analysis(fingerprint = 'paper-a', sourceSpanId = 'p1-s1'): PaperAnalysis {
  return {
    schemaVersion: '2.0.0',
    analysisVersion: 'test',
    metadata: {
      title: 'Cached paper',
      authors: null,
      paperKind: 'Research paper',
      pageCount: 1,
      documentFingerprint: fingerprint,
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
      evidence: [{ sourceSpanIds: [sourceSpanId] }],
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

describe('analysis cache', () => {
  it('returns a version-matched analysis whose evidence still maps to the PDF', () => {
    const now = 1_000_000;
    const entries = addCachedAnalysis([], analysis(), 'revision-a', 'NATIVE', now - 1_000);
    const selected = selectCachedAnalysis(
      entries,
      {
        fingerprint: 'paper-a',
        pageCount: 1,
        analysisRevision: 'revision-a',
        extractionKind: 'NATIVE',
        sourceSpanIds: new Set(['p1-s1']),
      },
      now,
    );

    expect(selected.analysis?.metadata.title).toBe('Cached paper');
    expect(selected.entries[0]?.lastAccessedAt).toBe(now);
  });

  it('misses when the provider pipeline revision changes', () => {
    const entries = addCachedAnalysis([], analysis(), 'revision-a', 'NATIVE', 1_000);
    const selected = selectCachedAnalysis(
      entries,
      {
        fingerprint: 'paper-a',
        pageCount: 1,
        analysisRevision: 'revision-b',
        extractionKind: 'NATIVE',
        sourceSpanIds: new Set(['p1-s1']),
      },
      2_000,
    );

    expect(selected.analysis).toBeNull();
  });

  it('misses when cached evidence no longer maps to the current extraction', () => {
    const entries = addCachedAnalysis([], analysis(), 'revision-a', 'NATIVE', 1_000);
    const selected = selectCachedAnalysis(
      entries,
      {
        fingerprint: 'paper-a',
        pageCount: 1,
        analysisRevision: 'revision-a',
        extractionKind: 'NATIVE',
        sourceSpanIds: new Set(['different-span']),
      },
      2_000,
    );

    expect(selected.analysis).toBeNull();
  });

  it('expires old entries', () => {
    const entries = addCachedAnalysis([], analysis(), 'revision-a', 'NATIVE', 1_000);
    const selected = selectCachedAnalysis(
      entries,
      {
        fingerprint: 'paper-a',
        pageCount: 1,
        analysisRevision: 'revision-a',
        extractionKind: 'NATIVE',
        sourceSpanIds: new Set(['p1-s1']),
      },
      1_000 + ANALYSIS_CACHE_TTL_MS + 1,
    );

    expect(selected.analysis).toBeNull();
    expect(selected.entries).toEqual([]);
  });

  it('keeps only the most recent bounded set of papers', () => {
    let entries: unknown = [];
    for (let index = 0; index < ANALYSIS_CACHE_MAX_ENTRIES + 3; index += 1) {
      entries = addCachedAnalysis(
        entries,
        analysis(`paper-${index}`),
        'revision-a',
        'NATIVE',
        index + 1,
      );
    }

    expect(entries).toHaveLength(ANALYSIS_CACHE_MAX_ENTRIES);
    expect((entries as Array<{ fingerprint: string }>)[0]?.fingerprint).toBe(
      `paper-${ANALYSIS_CACHE_MAX_ENTRIES + 2}`,
    );
    expect(
      (entries as Array<{ fingerprint: string }>).some((entry) => entry.fingerprint === 'paper-0'),
    ).toBe(false);
  });

  it('keeps native and locally OCRed analyses separate even when source IDs overlap', () => {
    const entries = addCachedAnalysis([], analysis(), 'revision-a', 'NATIVE', 1_000);
    const selected = selectCachedAnalysis(
      entries,
      {
        fingerprint: 'paper-a',
        pageCount: 1,
        analysisRevision: 'revision-a',
        extractionKind: 'TESSERACT',
        sourceSpanIds: new Set(['p1-s1']),
      },
      2_000,
    );

    expect(selected.analysis).toBeNull();
  });
});
