import { describe, expect, it } from 'vitest';
import type { AnalysisAdapter, Methodology, PaperDomain } from '@research-skimmer/schemas';
import { benchmarkManifestSchema, benchmarkRunSchema } from './schema.js';

const methodologies: Methodology[] = [
  'META_ANALYSIS',
  'SYSTEMATIC_REVIEW',
  'RANDOMIZED_EXPERIMENT',
  'OBSERVATIONAL_COHORT',
  'QUALITATIVE',
  'ML_BENCHMARK',
  'SYSTEMS_EVALUATION',
  'ECONOMETRIC_ANALYSIS',
  'LAB_EXPERIMENT',
  'SIMULATION_MODELING',
];
const domains: PaperDomain[] = [
  'MEDICINE_HEALTH',
  'COMPUTER_SCIENCE',
  'SOCIAL_SCIENCE',
  'NATURAL_SCIENCE',
  'ECONOMICS_BUSINESS',
];
const adapters: AnalysisAdapter[] = [
  'EVIDENCE_SYNTHESIS',
  'PARTICIPANTS_AND_DESIGN',
  'QUALITATIVE_ANALYSIS',
  'ML_EVALUATION',
  'SYSTEMS_EVALUATION',
  'ECONOMETRIC_ANALYSIS',
  'EXPERIMENTAL_SCIENCE',
  'SIMULATION_MODELING',
];

function paper(index: number) {
  return {
    id: `paper-${index}`,
    title: `Benchmark fixture paper number ${index}`,
    year: 2024,
    source: {
      repository: 'ARXIV' as const,
      identifier: `fixture-${index}`,
      landingUrl: `https://example.com/papers/${index}`,
      pdfUrl: `https://example.com/papers/${index}.pdf`,
      license: 'Test fixture',
    },
    layout: 'SINGLE_COLUMN' as const,
    expectedCompatibility: 'SUPPORTED' as const,
    expectedProfile: {
      contributionType: 'EMPIRICAL_STUDY' as const,
      methodologies: [methodologies[index % methodologies.length]!],
      domains: [domains[index % domains.length]!],
      adapters: [adapters[index % adapters.length]!],
    },
    references: [
      {
        id: `paper-${index}-question`,
        kind: 'QUESTION' as const,
        summary: 'The paper asks a sufficiently specific research question.',
        sourceQuote: 'The paper asks a sufficiently specific research question in its abstract.',
      },
      {
        id: `paper-${index}-finding`,
        kind: 'FINDING' as const,
        summary: 'The paper reports a sufficiently specific finding.',
        sourceQuote: 'The paper reports a sufficiently specific finding in its abstract.',
      },
    ],
    forbiddenClaims: [],
    annotation: {
      status: 'DRAFT' as const,
      method: 'ABSTRACT_AND_METADATA' as const,
      notes: 'Synthetic validation fixture.',
    },
  };
}

describe('benchmark manifest schema', () => {
  it('accepts a multidisciplinary 30-paper manifest with broad adapter coverage', () => {
    const parsed = benchmarkManifestSchema.parse({
      schemaVersion: '1.0.0',
      name: 'Synthetic benchmark',
      description: 'A synthetic manifest used to verify benchmark coverage constraints.',
      papers: Array.from({ length: 30 }, (_, index) => paper(index)),
    });

    expect(parsed.papers).toHaveLength(30);
  });

  it('rejects duplicate paper IDs', () => {
    const papers = Array.from({ length: 30 }, (_, index) => paper(index));
    papers[1] = { ...papers[1]!, id: papers[0]!.id };

    expect(() =>
      benchmarkManifestSchema.parse({
        schemaVersion: '1.0.0',
        name: 'Synthetic benchmark',
        description: 'A synthetic manifest used to verify benchmark coverage constraints.',
        papers,
      }),
    ).toThrow('Paper IDs must be unique');
  });

  it('rejects duplicate reference IDs within a paper', () => {
    const papers = Array.from({ length: 30 }, (_, index) => paper(index));
    papers[0] = {
      ...papers[0]!,
      references: [papers[0]!.references[0]!, papers[0]!.references[0]!],
    };

    expect(() =>
      benchmarkManifestSchema.parse({
        schemaVersion: '1.0.0',
        name: 'Synthetic benchmark',
        description: 'A synthetic manifest used to verify benchmark coverage constraints.',
        papers,
      }),
    ).toThrow('Reference IDs must be unique');
  });

  it('keeps AI review provenance distinct from human review', () => {
    const papers = Array.from({ length: 30 }, (_, index) => paper(index));
    papers[0] = {
      ...papers[0]!,
      annotation: {
        status: 'AI_REVIEWED' as const,
        method: 'FULL_TEXT_AI_REVIEW' as const,
        notes: 'Checked against the full PDF by an AI reviewer.',
        reviewedBy: 'Test AI reviewer',
        reviewedAt: '2026-08-09T20:00:00.000Z',
        reviewerType: 'AI' as const,
      },
    };

    const parsed = benchmarkManifestSchema.parse({
      schemaVersion: '1.0.0',
      name: 'Synthetic benchmark',
      description: 'A synthetic manifest used to verify benchmark coverage constraints.',
      papers,
    });
    expect(parsed.papers[0]?.annotation.status).toBe('AI_REVIEWED');
  });

  it('rejects an AI review that claims the human review method', () => {
    const papers = Array.from({ length: 30 }, (_, index) => paper(index));
    papers[0] = {
      ...papers[0]!,
      annotation: {
        status: 'AI_REVIEWED' as const,
        method: 'FULL_TEXT_REVIEW' as const,
        notes: 'Invalid review provenance fixture.',
        reviewedBy: 'Test AI reviewer',
        reviewedAt: '2026-08-09T20:00:00.000Z',
        reviewerType: 'AI' as const,
      },
    };

    expect(() =>
      benchmarkManifestSchema.parse({
        schemaVersion: '1.0.0',
        name: 'Synthetic benchmark',
        description: 'A synthetic manifest used to verify benchmark coverage constraints.',
        papers,
      }),
    ).toThrow('AI-reviewed annotations must use FULL_TEXT_AI_REVIEW');
  });

  it('rejects AI provenance that masquerades as a human review', () => {
    const papers = Array.from({ length: 30 }, (_, index) => paper(index));
    papers[0] = {
      ...papers[0]!,
      annotation: {
        status: 'HUMAN_REVIEWED' as const,
        method: 'FULL_TEXT_REVIEW' as const,
        notes: 'Invalid human review provenance fixture.',
        reviewedBy: 'Test AI reviewer',
        reviewedAt: '2026-08-09T20:00:00.000Z',
        reviewerType: 'AI' as const,
      },
    };

    expect(() =>
      benchmarkManifestSchema.parse({
        schemaVersion: '1.0.0',
        name: 'Synthetic benchmark',
        description: 'A synthetic manifest used to verify benchmark coverage constraints.',
        papers,
      }),
    ).toThrow('Human-reviewed annotations must identify the reviewer type as HUMAN');
  });
});

describe('benchmark run schema', () => {
  it('rejects duplicate submitted paper IDs', () => {
    expect(() =>
      benchmarkRunSchema.parse({
        schemaVersion: '1.0.0',
        runId: 'duplicate-run',
        createdAt: '2026-08-09T20:00:00.000Z',
        model: 'test',
        papers: [{ paperId: 'paper-1' }, { paperId: 'paper-1' }],
      }),
    ).toThrow('Run paper IDs must be unique');
  });
});
