import { z } from 'zod';

export const MAX_PAPER_PAGES = 100;
export const MAX_EXTRACTED_PAPER_CHARACTERS = 600_000;
export const MAX_ANALYSIS_CHARACTERS = 150_000;

export const paperSectionNameSchema = z.enum([
  'ABSTRACT',
  'INTRODUCTION',
  'BACKGROUND',
  'METHODS',
  'RESULTS',
  'DISCUSSION',
  'LIMITATIONS',
  'CONCLUSION',
  'REFERENCES',
  'OTHER',
]);

export const sourceKindSchema = z.enum(['TEXT', 'FIGURE_CAPTION', 'TABLE_CAPTION']);

export const sourceSpanSchema = z.object({
  id: z.string().min(1),
  pageIndex: z.number().int().nonnegative(),
  pageLabel: z.string().min(1).optional(),
  section: paperSectionNameSchema.optional(),
  sourceKind: sourceKindSchema.optional(),
  text: z.string().min(1),
  itemRanges: z.array(
    z.object({
      itemIndex: z.number().int().nonnegative(),
      startOffset: z.number().int().nonnegative(),
      endOffset: z.number().int().nonnegative(),
    }),
  ),
});

export const sourceSpanInputSchema = sourceSpanSchema.omit({ itemRanges: true });

export const supportStatusSchema = z.enum([
  'DIRECT',
  'PARTIAL',
  'INFERRED_FROM_DESIGN',
  'UNRESOLVED',
]);

export const claimCategorySchema = z.enum([
  'OVERVIEW',
  'METHOD',
  'RESULT',
  'LIMITATION',
  'CONTEXT',
]);

export const overviewRoleSchema = z.enum([
  'QUESTION',
  'APPROACH',
  'MAIN_FINDING',
  'BIGGEST_CAVEAT',
]);

export const evidenceRefSchema = z.object({
  sourceSpanIds: z.array(z.string().min(1)).min(1).max(6),
});

export const evidenceClaimSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  plainText: z.string().min(1),
  category: claimCategorySchema,
  evidence: z.array(evidenceRefSchema).min(1).max(3),
  support: supportStatusSchema,
});

export const overviewClaimSchema = evidenceClaimSchema.extend({
  category: z.literal('OVERVIEW'),
  role: overviewRoleSchema,
});

export const paperFactLabelSchema = z.enum([
  'SUBJECT_OR_DATA',
  'SAMPLE_OR_SCALE',
  'SETTING',
  'DURATION',
  'COMPARISON',
  'PRIMARY_OUTCOME_OR_EVALUATION',
  'FUNDING',
]);

export const paperFactSchema = z.object({
  id: z.string().min(1),
  label: paperFactLabelSchema,
  value: z.string().min(1),
  evidence: z.array(evidenceRefSchema).min(1).max(3),
  support: supportStatusSchema,
});

export const findingSchema = evidenceClaimSchema.extend({
  category: z.literal('RESULT'),
  reportedDetails: z.array(z.string().min(1)).max(8),
  importance: z.enum(['PRIMARY', 'SECONDARY']),
});

export const limitationSchema = evidenceClaimSchema.extend({
  category: z.literal('LIMITATION'),
  provenance: z.enum(['AUTHOR_STATED', 'SYSTEM_INFERENCE']),
});

export const interpretationBoundarySchema = evidenceClaimSchema.extend({
  category: z.literal('CONTEXT'),
  reasoning: z.string().min(1),
  provenance: z.literal('SYSTEM_INFERENCE'),
});

export const visualReferenceSchema = evidenceClaimSchema.extend({
  category: z.literal('CONTEXT'),
  kind: z.enum(['FIGURE', 'TABLE']),
  label: z.string().min(1).max(80),
});

export const contributionTypeSchema = z.enum([
  'EMPIRICAL_STUDY',
  'EVIDENCE_REVIEW',
  'THEORETICAL_CONCEPTUAL',
  'METHODS_PAPER',
  'PROTOCOL',
  'CASE_REPORT',
  'NARRATIVE_REVIEW',
  'OTHER',
]);

export const methodologySchema = z.enum([
  'META_ANALYSIS',
  'SYSTEMATIC_REVIEW',
  'RANDOMIZED_EXPERIMENT',
  'OBSERVATIONAL_COHORT',
  'OBSERVATIONAL_CASE_CONTROL',
  'OBSERVATIONAL_CROSS_SECTIONAL',
  'OBSERVATIONAL_OTHER',
  'QUALITATIVE',
  'SURVEY',
  'ML_BENCHMARK',
  'SYSTEMS_EVALUATION',
  'ECONOMETRIC_ANALYSIS',
  'LAB_EXPERIMENT',
  'FIELD_EXPERIMENT',
  'SIMULATION_MODELING',
  'THEORETICAL_ANALYSIS',
  'MIXED_METHODS',
  'OTHER',
]);

export const paperDomainSchema = z.enum([
  'MEDICINE_HEALTH',
  'COMPUTER_SCIENCE',
  'SOCIAL_SCIENCE',
  'NATURAL_SCIENCE',
  'ENGINEERING',
  'ECONOMICS_BUSINESS',
  'HUMANITIES',
  'MULTIDISCIPLINARY',
  'OTHER',
]);

export const analysisAdapterSchema = z.enum([
  'EVIDENCE_SYNTHESIS',
  'PARTICIPANTS_AND_DESIGN',
  'QUALITATIVE_ANALYSIS',
  'ML_EVALUATION',
  'SYSTEMS_EVALUATION',
  'ECONOMETRIC_ANALYSIS',
  'EXPERIMENTAL_SCIENCE',
  'SIMULATION_MODELING',
  'THEORETICAL_ANALYSIS',
]);

export const classificationConfidenceSchema = z.enum(['HIGH', 'MEDIUM', 'LOW']);

export const paperProfileSchema = z.object({
  id: z.string().min(1),
  displayLabel: z.string().min(1).max(80),
  contributionType: contributionTypeSchema,
  methodologies: z.array(methodologySchema).min(1).max(3),
  domains: z.array(paperDomainSchema).min(1).max(3),
  adapters: z.array(analysisAdapterSchema).max(3),
  confidence: classificationConfidenceSchema,
  rationale: z.string().min(1),
  evidence: z.array(evidenceRefSchema).min(1).max(3),
  support: supportStatusSchema,
});

export const tailoredModuleKindSchema = z.enum([
  'EVIDENCE_SYNTHESIS',
  'PARTICIPANTS_AND_DESIGN',
  'QUALITATIVE_ANALYSIS',
  'ML_EVALUATION',
  'SYSTEMS_EVALUATION',
  'ECONOMETRIC_ANALYSIS',
  'EXPERIMENTAL_SCIENCE',
  'SIMULATION_MODELING',
  'THEORETICAL_ANALYSIS',
]);

export const tailoredDetailLabelSchema = z.enum([
  'INCLUDED_STUDIES',
  'TOTAL_PARTICIPANTS',
  'SEARCH_SCOPE',
  'ELIGIBILITY_CRITERIA',
  'SYNTHESIS_MODEL',
  'POOLED_EFFECT',
  'HETEROGENEITY',
  'RISK_OF_BIAS',
  'CERTAINTY',
  'SAMPLE_SIZE',
  'POPULATION',
  'INTERVENTION',
  'COMPARATOR',
  'RANDOMIZATION',
  'BLINDING',
  'PRIMARY_OUTCOME',
  'DURATION',
  'ATTRITION',
  'REGISTRATION',
  'EXPOSURE',
  'ADJUSTMENTS',
  'CONFOUNDING',
  'ADVERSE_EVENTS',
  'TASK',
  'DATASETS',
  'DATA_SPLITS',
  'BASELINES',
  'METRICS',
  'ABLATIONS',
  'COMPUTE',
  'REPRODUCIBILITY',
  'RECRUITMENT',
  'DATA_COLLECTION',
  'ANALYTIC_APPROACH',
  'SATURATION',
  'REFLEXIVITY',
  'CODING_RELIABILITY',
  'SYSTEM_OR_TECHNIQUE',
  'WORKLOADS',
  'HARDWARE_SOFTWARE',
  'PERFORMANCE_METRICS',
  'RESOURCE_USAGE',
  'SCALABILITY',
  'FAILURE_MODES',
  'DATA_SOURCE',
  'UNIT_OF_ANALYSIS',
  'IDENTIFICATION_STRATEGY',
  'OUTCOME_VARIABLES',
  'KEY_COVARIATES',
  'FIXED_EFFECTS',
  'STANDARD_ERRORS',
  'ROBUSTNESS_CHECKS',
  'EXTERNAL_VALIDITY',
  'EXPERIMENTAL_SYSTEM',
  'CONDITIONS',
  'CONTROLS',
  'REPLICATES',
  'MEASUREMENTS',
  'INSTRUMENTATION',
  'UNCERTAINTY',
  'MATERIALS',
  'MODEL',
  'ASSUMPTIONS',
  'PARAMETERS',
  'INITIAL_CONDITIONS',
  'VALIDATION',
  'SENSITIVITY_ANALYSIS',
  'COMPUTATIONAL_SCALE',
  'CODE_AVAILABILITY',
  'CENTRAL_CLAIM',
  'FORMAL_SETTING',
  'THEORETICAL_RESULT',
  'PROOF_STRATEGY',
  'INTUITION',
  'DEPENDENCIES',
  'LIMITING_CASES',
  'PRACTICAL_IMPLICATIONS',
]);

export const tailoredDetailSchema = z.object({
  id: z.string().min(1),
  label: tailoredDetailLabelSchema,
  value: z.string().min(1),
  evidence: z.array(evidenceRefSchema).min(1).max(3),
  support: supportStatusSchema,
});

export const tailoredModuleSchema = z.object({
  kind: tailoredModuleKindSchema,
  items: z.array(tailoredDetailSchema).min(1).max(9),
});

export const paperAnalysisSchema = z.object({
  schemaVersion: z.string().min(1),
  analysisVersion: z.string().min(1),
  metadata: z.object({
    title: z.string().min(1).nullable(),
    authors: z.array(z.string().min(1)).nullable(),
    paperKind: z.string().min(1).nullable(),
    pageCount: z.number().int().positive(),
    documentFingerprint: z.string().min(1),
  }),
  profile: paperProfileSchema,
  overview: z.array(overviewClaimSchema).max(4),
  facts: z.array(paperFactSchema).max(6),
  tailoredModules: z.array(tailoredModuleSchema).max(3),
  methods: z.array(evidenceClaimSchema).max(3),
  findings: z.array(findingSchema).max(4),
  visualReferences: z.array(visualReferenceSchema).max(6),
  limitations: z.array(limitationSchema).max(4),
  interpretationBoundaries: z.array(interpretationBoundarySchema).max(3),
});

export const analysePaperRequestSchema = z.object({
  document: z.object({
    fingerprint: z.string().min(1),
    pageCount: z.number().int().positive().max(MAX_PAPER_PAGES),
    sourceName: z.string().min(1).optional(),
  }),
  spans: z.array(sourceSpanInputSchema).min(1),
});

export const analysisTelemetrySchema = z.object({
  totalElapsedMs: z.number().int().nonnegative(),
  providerElapsedMs: z.number().int().nonnegative(),
  providerCalls: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  totalTokens: z.number().int().nonnegative().optional(),
  estimatedCostUsd: z.number().nonnegative().optional(),
});

export const analysePaperResponseSchema = z.object({
  analysis: paperAnalysisSchema,
  analysisRevision: z.string().min(1),
  telemetry: analysisTelemetrySchema,
});

export const analysisServiceHealthSchema = z.object({
  status: z.literal('ok'),
  provider: z.string().min(1),
  analysisMode: z.enum(['live', 'demo']),
  analysisRevision: z.string().min(1),
});

export const analysisProgressStageSchema = z.enum([
  'ANALYSING',
  'REPAIRING',
  'VERIFYING',
  'FINALISING',
]);

export const analysisStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('progress'),
    stage: analysisProgressStageSchema,
  }),
  z.object({
    type: z.literal('result'),
    response: analysePaperResponseSchema,
  }),
  z.object({
    type: z.literal('error'),
    code: z.string().min(1),
    message: z.string().min(1),
    retryAfterSeconds: z.number().int().positive().optional(),
  }),
]);

export const claimVerificationSchema = z.object({
  claimId: z.string().min(1),
  support: supportStatusSchema,
  reason: z.string().min(1),
});

export const verificationResponseSchema = z.object({
  verifications: z.array(claimVerificationSchema),
});

export type PaperSectionName = z.infer<typeof paperSectionNameSchema>;
export type SourceKind = z.infer<typeof sourceKindSchema>;
export type SourceSpan = z.infer<typeof sourceSpanSchema>;
export type SourceSpanInput = z.infer<typeof sourceSpanInputSchema>;
export type SupportStatus = z.infer<typeof supportStatusSchema>;
export type EvidenceRef = z.infer<typeof evidenceRefSchema>;
export type EvidenceClaim = z.infer<typeof evidenceClaimSchema>;
export type OverviewClaim = z.infer<typeof overviewClaimSchema>;
export type PaperFact = z.infer<typeof paperFactSchema>;
export type Finding = z.infer<typeof findingSchema>;
export type Limitation = z.infer<typeof limitationSchema>;
export type InterpretationBoundary = z.infer<typeof interpretationBoundarySchema>;
export type VisualReference = z.infer<typeof visualReferenceSchema>;
export type ContributionType = z.infer<typeof contributionTypeSchema>;
export type Methodology = z.infer<typeof methodologySchema>;
export type PaperDomain = z.infer<typeof paperDomainSchema>;
export type AnalysisAdapter = z.infer<typeof analysisAdapterSchema>;
export type ClassificationConfidence = z.infer<typeof classificationConfidenceSchema>;
export type PaperProfile = z.infer<typeof paperProfileSchema>;
export type TailoredModuleKind = z.infer<typeof tailoredModuleKindSchema>;
export type TailoredDetailLabel = z.infer<typeof tailoredDetailLabelSchema>;
export type TailoredDetail = z.infer<typeof tailoredDetailSchema>;
export type TailoredModule = z.infer<typeof tailoredModuleSchema>;
export type PaperAnalysis = z.infer<typeof paperAnalysisSchema>;
export type AnalysePaperRequest = z.infer<typeof analysePaperRequestSchema>;
export type AnalysePaperResponse = z.infer<typeof analysePaperResponseSchema>;
export type AnalysisTelemetry = z.infer<typeof analysisTelemetrySchema>;
export type AnalysisServiceHealth = z.infer<typeof analysisServiceHealthSchema>;
export type AnalysisProgressStage = z.infer<typeof analysisProgressStageSchema>;
export type AnalysisStreamEvent = z.infer<typeof analysisStreamEventSchema>;
export type ClaimVerification = z.infer<typeof claimVerificationSchema>;
export type VerificationResponse = z.infer<typeof verificationResponseSchema>;
