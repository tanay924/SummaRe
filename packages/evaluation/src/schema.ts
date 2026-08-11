import { z } from 'zod';
import {
  analysisAdapterSchema,
  contributionTypeSchema,
  methodologySchema,
  paperAnalysisSchema,
  paperDomainSchema,
  type PaperAnalysis,
} from '@research-skimmer/schemas';

export const benchmarkRepositorySchema = z.enum(['EUROPE_PMC', 'ARXIV', 'PLOS', 'OTHER']);
export const layoutSchema = z.enum([
  'SINGLE_COLUMN',
  'TWO_COLUMN',
  'TABLE_HEAVY',
  'EQUATION_HEAVY',
  'MIXED',
  'UNKNOWN',
]);
export const expectedCompatibilitySchema = z.enum(['SUPPORTED', 'LIMIT_STRESS']);
export const referenceKindSchema = z.enum([
  'QUESTION',
  'FINDING',
  'LIMITATION',
  'INTERPRETATION_BOUNDARY',
]);

export const benchmarkReferenceSchema = z.object({
  id: z.string().min(1),
  kind: referenceKindSchema,
  summary: z.string().min(12),
  sourceQuote: z.string().min(20),
  sourcePage: z.number().int().positive().optional(),
  notes: z.string().min(1).optional(),
});

const annotationSchema = z
  .object({
    status: z.enum(['DRAFT', 'AI_REVIEWED', 'HUMAN_REVIEWED']),
    method: z.enum(['ABSTRACT_AND_METADATA', 'FULL_TEXT_AI_REVIEW', 'FULL_TEXT_REVIEW']),
    notes: z.string().min(1),
    reviewedBy: z.string().min(1).optional(),
    reviewedAt: z.iso.datetime().optional(),
    reviewerType: z.enum(['AI', 'HUMAN']).optional(),
  })
  .superRefine((annotation, context) => {
    if (annotation.status === 'DRAFT') {
      if (annotation.method !== 'ABSTRACT_AND_METADATA') {
        context.addIssue({
          code: 'custom',
          path: ['method'],
          message: 'Draft annotations must use ABSTRACT_AND_METADATA.',
        });
      }
      if (annotation.reviewedBy || annotation.reviewedAt || annotation.reviewerType) {
        context.addIssue({
          code: 'custom',
          message: 'Draft annotations cannot include review provenance.',
        });
      }
      return;
    }
    if (!annotation.reviewedBy || !annotation.reviewedAt || !annotation.reviewerType) {
      context.addIssue({
        code: 'custom',
        message: 'Reviewed annotations require reviewedBy, reviewedAt, and reviewerType.',
      });
    }
    if (annotation.status === 'AI_REVIEWED' && annotation.method !== 'FULL_TEXT_AI_REVIEW') {
      context.addIssue({
        code: 'custom',
        path: ['method'],
        message: 'AI-reviewed annotations must use FULL_TEXT_AI_REVIEW.',
      });
    }
    if (annotation.status === 'AI_REVIEWED' && annotation.reviewerType !== 'AI') {
      context.addIssue({
        code: 'custom',
        path: ['reviewerType'],
        message: 'AI-reviewed annotations must identify the reviewer type as AI.',
      });
    }
    if (annotation.status === 'HUMAN_REVIEWED' && annotation.method !== 'FULL_TEXT_REVIEW') {
      context.addIssue({
        code: 'custom',
        path: ['method'],
        message: 'Human-reviewed annotations must use FULL_TEXT_REVIEW.',
      });
    }
    if (annotation.status === 'HUMAN_REVIEWED' && annotation.reviewerType !== 'HUMAN') {
      context.addIssue({
        code: 'custom',
        path: ['reviewerType'],
        message: 'Human-reviewed annotations must identify the reviewer type as HUMAN.',
      });
    }
  });

export const benchmarkPaperSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string().min(8),
    year: z.number().int().min(1900).max(2100),
    source: z.object({
      repository: benchmarkRepositorySchema,
      identifier: z.string().min(1),
      landingUrl: z.url(),
      pdfUrl: z.url(),
      license: z.string().min(1),
    }),
    layout: layoutSchema,
    expectedCompatibility: expectedCompatibilitySchema,
    expectedProfile: z.object({
      contributionType: contributionTypeSchema,
      methodologies: z.array(methodologySchema).min(1).max(3),
      domains: z.array(paperDomainSchema).min(1).max(3),
      adapters: z.array(analysisAdapterSchema).max(3),
    }),
    references: z.array(benchmarkReferenceSchema).min(2).max(8),
    forbiddenClaims: z.array(z.string().min(3)).max(8).default([]),
    annotation: annotationSchema,
  })
  .superRefine((paper, context) => {
    const referenceIds = paper.references.map((reference) => reference.id);
    if (new Set(referenceIds).size !== referenceIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['references'],
        message: 'Reference IDs must be unique.',
      });
    }
  });

export const benchmarkManifestSchema = z
  .object({
    schemaVersion: z.literal('1.0.0'),
    name: z.string().min(1),
    description: z.string().min(20),
    papers: z.array(benchmarkPaperSchema).min(30).max(50),
  })
  .superRefine((manifest, context) => {
    const unique = (values: string[], label: string) => {
      if (new Set(values).size !== values.length) {
        context.addIssue({ code: 'custom', message: `${label} must be unique.` });
      }
    };
    unique(
      manifest.papers.map((paper) => paper.id),
      'Paper IDs',
    );
    unique(
      manifest.papers.map((paper) => paper.source.identifier),
      'Source identifiers',
    );
    unique(
      manifest.papers.map((paper) => paper.source.pdfUrl),
      'PDF URLs',
    );

    const methodologies = new Set(
      manifest.papers.flatMap((paper) => paper.expectedProfile.methodologies),
    );
    const domains = new Set(manifest.papers.flatMap((paper) => paper.expectedProfile.domains));
    const adapters = new Set(manifest.papers.flatMap((paper) => paper.expectedProfile.adapters));
    if (methodologies.size < 10)
      context.addIssue({ code: 'custom', message: 'Benchmark needs at least 10 methodologies.' });
    if (domains.size < 5)
      context.addIssue({ code: 'custom', message: 'Benchmark needs at least 5 domains.' });
    if (adapters.size < 7)
      context.addIssue({ code: 'custom', message: 'Benchmark needs at least 7 adapters.' });
  });

export const benchmarkRunPaperSchema = z.object({
  paperId: z.string().min(1),
  analysis: paperAnalysisSchema.optional(),
  sourceSpans: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) })).optional(),
  latencyMs: z.number().nonnegative().optional(),
  providerLatencyMs: z.number().nonnegative().optional(),
  providerCalls: z.number().int().nonnegative().optional(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  totalTokens: z.number().int().nonnegative().optional(),
  estimatedCostUsd: z.number().nonnegative().optional(),
  error: z.string().min(1).optional(),
  errorCode: z.string().min(1).optional(),
  httpStatus: z.number().int().min(100).max(599).optional(),
  diagnostic: z.string().min(1).optional(),
});

export const benchmarkRunSchema = z
  .object({
    schemaVersion: z.literal('1.0.0'),
    runId: z.string().min(1),
    createdAt: z.iso.datetime(),
    model: z.string().min(1),
    papers: z.array(benchmarkRunPaperSchema),
  })
  .superRefine((run, context) => {
    const paperIds = run.papers.map((paper) => paper.paperId);
    if (new Set(paperIds).size !== paperIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['papers'],
        message: 'Run paper IDs must be unique.',
      });
    }
  });

export type BenchmarkManifest = z.infer<typeof benchmarkManifestSchema>;
export type BenchmarkPaper = z.infer<typeof benchmarkPaperSchema>;
export type BenchmarkReference = z.infer<typeof benchmarkReferenceSchema>;
export type BenchmarkRun = z.infer<typeof benchmarkRunSchema>;
export type BenchmarkRunPaper = z.infer<typeof benchmarkRunPaperSchema>;
export type { PaperAnalysis };
