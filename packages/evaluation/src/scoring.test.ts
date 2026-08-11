import { describe, expect, it } from 'vitest';
import type { PaperAnalysis } from '@research-skimmer/schemas';
import type { BenchmarkManifest, BenchmarkRun } from './schema.js';
import { scoreBenchmark } from './scoring.js';

const analysis: PaperAnalysis = {
  schemaVersion: '2.0.0',
  analysisVersion: 'test',
  metadata: {
    title: 'A randomized fixture',
    authors: null,
    paperKind: 'Randomized experiment',
    pageCount: 1,
    documentFingerprint: 'abc',
  },
  profile: {
    id: 'profile',
    displayLabel: 'Randomized experiment',
    contributionType: 'EMPIRICAL_STUDY',
    methodologies: ['RANDOMIZED_EXPERIMENT'],
    domains: ['MEDICINE_HEALTH'],
    adapters: ['PARTICIPANTS_AND_DESIGN'],
    confidence: 'HIGH',
    rationale: 'Participants were randomly assigned.',
    evidence: [{ sourceSpanIds: ['span-question'] }],
    support: 'DIRECT',
  },
  overview: [
    {
      id: 'question',
      role: 'QUESTION',
      text: 'The study tests whether treatment lowers blood pressure.',
      plainText: 'The researchers test whether treatment lowers blood pressure.',
      category: 'OVERVIEW',
      evidence: [{ sourceSpanIds: ['span-question'] }],
      support: 'DIRECT',
    },
  ],
  facts: [],
  tailoredModules: [],
  methods: [],
  findings: [
    {
      id: 'finding',
      text: 'Treatment lowered systolic blood pressure by 7 mmHg.',
      plainText: 'Treatment lowered blood pressure by 7 mmHg.',
      category: 'RESULT',
      evidence: [{ sourceSpanIds: ['span-finding'] }],
      support: 'DIRECT',
      reportedDetails: ['7 mmHg'],
      importance: 'PRIMARY',
    },
  ],
  visualReferences: [],
  limitations: [],
  interpretationBoundaries: [],
};

const manifest = {
  schemaVersion: '1.0.0',
  name: 'Scoring fixture',
  description: 'A small direct scoring fixture that does not exercise manifest coverage.',
  papers: [
    {
      id: 'paper-1',
      title: 'A randomized fixture',
      year: 2024,
      source: {
        repository: 'OTHER',
        identifier: 'paper-1',
        landingUrl: 'https://example.com/paper-1',
        pdfUrl: 'https://example.com/paper-1.pdf',
        license: 'Fixture',
      },
      layout: 'SINGLE_COLUMN',
      expectedCompatibility: 'SUPPORTED',
      expectedProfile: {
        contributionType: 'EMPIRICAL_STUDY',
        methodologies: ['RANDOMIZED_EXPERIMENT'],
        domains: ['MEDICINE_HEALTH'],
        adapters: ['PARTICIPANTS_AND_DESIGN'],
      },
      references: [
        {
          id: 'question-ref',
          kind: 'QUESTION',
          summary: 'The study tests whether treatment lowers blood pressure.',
          sourceQuote: 'We tested whether treatment lowers systolic blood pressure.',
        },
        {
          id: 'finding-ref',
          kind: 'FINDING',
          summary: 'Treatment lowered systolic blood pressure by 7 mmHg.',
          sourceQuote: 'Treatment lowered systolic blood pressure by 7 mmHg.',
        },
      ],
      forbiddenClaims: [],
      annotation: {
        status: 'DRAFT',
        method: 'ABSTRACT_AND_METADATA',
        notes: 'Fixture.',
      },
    },
  ],
} as BenchmarkManifest;

describe('benchmark scoring', () => {
  it('scores profile facets, lexical coverage, and provisional citation anchors', () => {
    const run: BenchmarkRun = {
      schemaVersion: '1.0.0',
      runId: 'run-1',
      createdAt: new Date().toISOString(),
      model: 'test',
      papers: [
        {
          paperId: 'paper-1',
          analysis,
          sourceSpans: [
            {
              id: 'span-question',
              text: 'We tested whether treatment lowers systolic blood pressure.',
            },
            {
              id: 'span-finding',
              text: 'Treatment lowered systolic blood pressure by 7 mmHg.',
            },
          ],
          latencyMs: 120,
          estimatedCostUsd: 0.001,
        },
      ],
    };

    const score = scoreBenchmark(manifest, run);

    expect(score.summary).toMatchObject({
      failedPapers: 0,
      notSubmittedPapers: 0,
      contributionAccuracy: 1,
      methodologyF1: 1,
      domainF1: 1,
      adapterF1: 1,
      lexicalCoverage: 1,
      provisionalCitationMatchRate: 1,
      humanCitationJudgmentsPending: 2,
    });
  });

  it('counts unique submitted papers defensively and excludes human-reviewed references from pending judgments', () => {
    const humanManifest: BenchmarkManifest = {
      ...manifest,
      papers: manifest.papers.map((paper) => ({
        ...paper,
        annotation: {
          status: 'HUMAN_REVIEWED',
          method: 'FULL_TEXT_REVIEW',
          notes: 'Checked against the full PDF by a human reviewer.',
          reviewedBy: 'Test human reviewer',
          reviewedAt: '2026-08-09T20:00:00.000Z',
          reviewerType: 'HUMAN',
        },
      })),
    };
    const duplicateRun: BenchmarkRun = {
      schemaVersion: '1.0.0',
      runId: 'duplicate-direct-call',
      createdAt: new Date().toISOString(),
      model: 'test',
      papers: [
        { paperId: 'paper-1', analysis },
        { paperId: 'paper-1', analysis },
      ],
    };

    const score = scoreBenchmark(humanManifest, duplicateRun);

    expect(score.summary.submittedPapers).toBe(1);
    expect(score.summary.humanCitationJudgmentsPending).toBe(0);
  });

  it('reports an intentional document-limit rejection separately from failures', () => {
    const limitManifest: BenchmarkManifest = {
      ...manifest,
      papers: manifest.papers.map((paper) => ({
        ...paper,
        expectedCompatibility: 'LIMIT_STRESS',
      })),
    };
    const run: BenchmarkRun = {
      schemaVersion: '1.0.0',
      runId: 'limit-run',
      createdAt: new Date().toISOString(),
      model: 'test',
      papers: [
        {
          paperId: 'paper-1',
          error: 'This version supports papers up to 100 pages.',
          errorCode: 'DOCUMENT_LIMIT_EXCEEDED',
          httpStatus: 413,
        },
      ],
    };

    const score = scoreBenchmark(limitManifest, run);

    expect(score.summary).toMatchObject({
      submittedPapers: 1,
      scoredPapers: 0,
      failedPapers: 0,
      expectedRejections: 1,
    });
    expect(score.papers[0]).toMatchObject({ status: 'EXPECTED_REJECTION' });
  });
});
