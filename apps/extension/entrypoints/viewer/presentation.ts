import type {
  EvidenceClaim,
  EvidenceRef,
  ContributionType,
  Methodology,
  OverviewClaim,
  PaperAnalysis,
  PaperDomain,
  PaperFact,
  PaperProfile,
  TailoredDetail,
  TailoredModuleKind,
  AnalysisTelemetry,
} from '@research-skimmer/schemas';
import type { ClaimCategory, EvidenceSource, EvidenceTarget } from './types';

export type ReadingMode = 'plain' | 'technical';
export type ReadingIntent = 'UNDERSTAND' | 'TRIAGE' | 'CRITIQUE' | 'REPRODUCE';
export type PaperViewProfile =
  | 'AUTO'
  | 'GENERAL'
  | 'EVIDENCE_SYNTHESIS'
  | 'PARTICIPANT_STUDY'
  | 'QUALITATIVE'
  | 'ML'
  | 'SYSTEMS'
  | 'ECONOMETRICS'
  | 'EXPERIMENTAL'
  | 'SIMULATION'
  | 'THEORY';

export type AnalysisSectionKey =
  | 'overview'
  | 'findings'
  | 'tailored'
  | 'visuals'
  | 'limitations'
  | 'boundaries'
  | 'reportingGaps'
  | 'facts'
  | 'methods';

export const READING_INTENT_LABELS: Record<ReadingIntent, string> = {
  UNDERSTAND: 'Understand',
  TRIAGE: 'Worth reading?',
  CRITIQUE: 'Critique',
  REPRODUCE: 'Apply or reproduce',
};

export const PAPER_VIEW_PROFILE_LABELS: Record<PaperViewProfile, string> = {
  AUTO: 'Use detected type',
  GENERAL: 'General paper',
  EVIDENCE_SYNTHESIS: 'Evidence review',
  PARTICIPANT_STUDY: 'Participant study',
  QUALITATIVE: 'Qualitative study',
  ML: 'ML evaluation',
  SYSTEMS: 'Systems evaluation',
  ECONOMETRICS: 'Econometric study',
  EXPERIMENTAL: 'Experimental science',
  SIMULATION: 'Simulation or model',
  THEORY: 'Theoretical paper',
};

function elapsedLabel(milliseconds: number): string {
  if (milliseconds < 1_000) return `${milliseconds} ms`;
  const seconds = milliseconds / 1_000;
  return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
}

export function analysisTelemetryDetails(
  telemetry: AnalysisTelemetry,
): Array<{ label: string; value: string }> {
  const details = [
    {
      label: 'AI calls',
      value: telemetry.providerCalls.toLocaleString(),
    },
    { label: 'Elapsed', value: elapsedLabel(telemetry.totalElapsedMs) },
    { label: 'Provider time', value: elapsedLabel(telemetry.providerElapsedMs) },
  ];
  if (telemetry.inputTokens !== undefined) {
    details.push({ label: 'Input tokens', value: telemetry.inputTokens.toLocaleString() });
  }
  if (telemetry.outputTokens !== undefined) {
    details.push({ label: 'Output tokens', value: telemetry.outputTokens.toLocaleString() });
  }
  if (telemetry.estimatedCostUsd !== undefined) {
    details.push({
      label: 'Estimated API cost',
      value:
        telemetry.estimatedCostUsd > 0 && telemetry.estimatedCostUsd < 0.01
          ? '< $0.01'
          : `$${telemetry.estimatedCostUsd.toFixed(2)}`,
    });
  }
  return details;
}

export const OVERVIEW_LABELS: Record<OverviewClaim['role'], string> = {
  QUESTION: 'Question',
  APPROACH: 'Approach',
  MAIN_FINDING: 'Main finding',
  BIGGEST_CAVEAT: 'Biggest caveat',
};

export const FACT_LABELS: Record<PaperFact['label'], string> = {
  SUBJECT_OR_DATA: 'People or data',
  SAMPLE_OR_SCALE: 'Sample or scale',
  SETTING: 'Setting',
  DURATION: 'Duration',
  COMPARISON: 'Comparison',
  PRIMARY_OUTCOME_OR_EVALUATION: 'Primary evaluation',
  FUNDING: 'Funding',
};

export const CONTRIBUTION_LABELS: Record<ContributionType, string> = {
  EMPIRICAL_STUDY: 'Empirical study',
  EVIDENCE_REVIEW: 'Evidence review',
  THEORETICAL_CONCEPTUAL: 'Theory or concept',
  METHODS_PAPER: 'Methods paper',
  PROTOCOL: 'Study protocol',
  CASE_REPORT: 'Case report',
  NARRATIVE_REVIEW: 'Narrative review',
  OTHER: 'Other contribution',
};

export const METHODOLOGY_LABELS: Record<Methodology, string> = {
  META_ANALYSIS: 'Meta-analysis',
  SYSTEMATIC_REVIEW: 'Systematic review',
  RANDOMIZED_EXPERIMENT: 'Randomized experiment',
  OBSERVATIONAL_COHORT: 'Cohort study',
  OBSERVATIONAL_CASE_CONTROL: 'Case-control study',
  OBSERVATIONAL_CROSS_SECTIONAL: 'Cross-sectional study',
  OBSERVATIONAL_OTHER: 'Observational study',
  QUALITATIVE: 'Qualitative',
  SURVEY: 'Survey',
  ML_BENCHMARK: 'ML benchmark',
  SYSTEMS_EVALUATION: 'Systems evaluation',
  ECONOMETRIC_ANALYSIS: 'Econometric analysis',
  LAB_EXPERIMENT: 'Laboratory experiment',
  FIELD_EXPERIMENT: 'Field experiment',
  SIMULATION_MODELING: 'Simulation or modelling',
  THEORETICAL_ANALYSIS: 'Theoretical analysis',
  MIXED_METHODS: 'Mixed methods',
  OTHER: 'Other methodology',
};

export const DOMAIN_LABELS: Record<PaperDomain, string> = {
  MEDICINE_HEALTH: 'Medicine & health',
  COMPUTER_SCIENCE: 'Computer science',
  SOCIAL_SCIENCE: 'Social science',
  NATURAL_SCIENCE: 'Natural science',
  ENGINEERING: 'Engineering',
  ECONOMICS_BUSINESS: 'Economics & business',
  HUMANITIES: 'Humanities',
  MULTIDISCIPLINARY: 'Multidisciplinary',
  OTHER: 'Other field',
};

export const MODULE_TITLES: Record<TailoredModuleKind, string> = {
  EVIDENCE_SYNTHESIS: 'Review and synthesis details',
  PARTICIPANTS_AND_DESIGN: 'Participants and study design',
  QUALITATIVE_ANALYSIS: 'Qualitative research details',
  ML_EVALUATION: 'Model evaluation',
  SYSTEMS_EVALUATION: 'Systems evaluation',
  ECONOMETRIC_ANALYSIS: 'Econometric design',
  EXPERIMENTAL_SCIENCE: 'Experimental details',
  SIMULATION_MODELING: 'Model and simulation details',
  THEORETICAL_ANALYSIS: 'Theory and formal argument',
};

export const TAILORED_DETAIL_LABELS: Record<TailoredDetail['label'], string> = {
  INCLUDED_STUDIES: 'Included studies',
  TOTAL_PARTICIPANTS: 'Total participants',
  SEARCH_SCOPE: 'Search scope',
  ELIGIBILITY_CRITERIA: 'Eligibility criteria',
  SYNTHESIS_MODEL: 'Synthesis model',
  POOLED_EFFECT: 'Pooled effect',
  HETEROGENEITY: 'Heterogeneity',
  RISK_OF_BIAS: 'Risk of bias',
  CERTAINTY: 'Evidence certainty',
  SAMPLE_SIZE: 'Sample size',
  POPULATION: 'Population',
  INTERVENTION: 'Intervention',
  COMPARATOR: 'Comparator',
  RANDOMIZATION: 'Randomization',
  BLINDING: 'Blinding',
  PRIMARY_OUTCOME: 'Primary outcome',
  DURATION: 'Duration',
  ATTRITION: 'Attrition',
  REGISTRATION: 'Registration',
  EXPOSURE: 'Exposure',
  ADJUSTMENTS: 'Adjustments',
  CONFOUNDING: 'Confounding',
  ADVERSE_EVENTS: 'Adverse events',
  TASK: 'Task',
  DATASETS: 'Datasets',
  DATA_SPLITS: 'Data splits',
  BASELINES: 'Baselines',
  METRICS: 'Metrics',
  ABLATIONS: 'Ablations',
  COMPUTE: 'Compute',
  REPRODUCIBILITY: 'Reproducibility',
  RECRUITMENT: 'Recruitment',
  DATA_COLLECTION: 'Data collection',
  ANALYTIC_APPROACH: 'Analytic approach',
  SATURATION: 'Saturation',
  REFLEXIVITY: 'Reflexivity',
  CODING_RELIABILITY: 'Coding reliability',
  SYSTEM_OR_TECHNIQUE: 'System or technique',
  WORKLOADS: 'Workloads',
  HARDWARE_SOFTWARE: 'Hardware and software',
  PERFORMANCE_METRICS: 'Performance metrics',
  RESOURCE_USAGE: 'Resource usage',
  SCALABILITY: 'Scalability',
  FAILURE_MODES: 'Failure modes',
  DATA_SOURCE: 'Data source',
  UNIT_OF_ANALYSIS: 'Unit of analysis',
  IDENTIFICATION_STRATEGY: 'Identification strategy',
  OUTCOME_VARIABLES: 'Outcome variables',
  KEY_COVARIATES: 'Key covariates',
  FIXED_EFFECTS: 'Fixed effects',
  STANDARD_ERRORS: 'Standard errors',
  ROBUSTNESS_CHECKS: 'Robustness checks',
  EXTERNAL_VALIDITY: 'External validity',
  EXPERIMENTAL_SYSTEM: 'Experimental system',
  CONDITIONS: 'Conditions',
  CONTROLS: 'Controls',
  REPLICATES: 'Replicates',
  MEASUREMENTS: 'Measurements',
  INSTRUMENTATION: 'Instrumentation',
  UNCERTAINTY: 'Uncertainty',
  MATERIALS: 'Materials',
  MODEL: 'Model',
  ASSUMPTIONS: 'Assumptions',
  PARAMETERS: 'Parameters',
  INITIAL_CONDITIONS: 'Initial conditions',
  VALIDATION: 'Validation',
  SENSITIVITY_ANALYSIS: 'Sensitivity analysis',
  COMPUTATIONAL_SCALE: 'Computational scale',
  CODE_AVAILABILITY: 'Code availability',
  CENTRAL_CLAIM: 'Central claim',
  FORMAL_SETTING: 'Formal setting',
  THEORETICAL_RESULT: 'Main theoretical result',
  PROOF_STRATEGY: 'Proof strategy',
  INTUITION: 'Intuition',
  DEPENDENCIES: 'Dependencies',
  LIMITING_CASES: 'Limiting cases',
  PRACTICAL_IMPLICATIONS: 'Practical implications',
};

const TAILORED_EQUIVALENTS: Partial<Record<PaperFact['label'], TailoredDetail['label'][]>> = {
  SUBJECT_OR_DATA: ['POPULATION', 'EXPOSURE', 'TASK', 'DATASETS'],
  SAMPLE_OR_SCALE: ['INCLUDED_STUDIES', 'TOTAL_PARTICIPANTS', 'SAMPLE_SIZE', 'DATASETS'],
  DURATION: ['DURATION', 'SEARCH_SCOPE'],
  COMPARISON: ['COMPARATOR', 'BASELINES'],
  PRIMARY_OUTCOME_OR_EVALUATION: ['POOLED_EFFECT', 'PRIMARY_OUTCOME', 'METRICS'],
  SETTING: ['DATA_SOURCE', 'EXPERIMENTAL_SYSTEM', 'HARDWARE_SOFTWARE'],
};

export function visibleFacts(analysis: PaperAnalysis): PaperFact[] {
  const tailoredLabels = new Set(
    analysis.tailoredModules.flatMap((module) => module.items.map((item) => item.label)),
  );
  return analysis.facts.filter((fact) => {
    const equivalents = TAILORED_EQUIVALENTS[fact.label] ?? [];
    return !equivalents.some((label) => tailoredLabels.has(label));
  });
}

const ADAPTER_VIEW_PROFILE: Record<TailoredModuleKind, Exclude<PaperViewProfile, 'AUTO'>> = {
  EVIDENCE_SYNTHESIS: 'EVIDENCE_SYNTHESIS',
  PARTICIPANTS_AND_DESIGN: 'PARTICIPANT_STUDY',
  QUALITATIVE_ANALYSIS: 'QUALITATIVE',
  ML_EVALUATION: 'ML',
  SYSTEMS_EVALUATION: 'SYSTEMS',
  ECONOMETRIC_ANALYSIS: 'ECONOMETRICS',
  EXPERIMENTAL_SCIENCE: 'EXPERIMENTAL',
  SIMULATION_MODELING: 'SIMULATION',
  THEORETICAL_ANALYSIS: 'THEORY',
};

export function detectedViewProfile(profile: PaperProfile): Exclude<PaperViewProfile, 'AUTO'> {
  const primaryAdapter = profile.adapters[0];
  if (primaryAdapter) return ADAPTER_VIEW_PROFILE[primaryAdapter];
  if (
    profile.contributionType === 'THEORETICAL_CONCEPTUAL' ||
    profile.methodologies.includes('THEORETICAL_ANALYSIS')
  ) {
    return 'THEORY';
  }
  return 'GENERAL';
}

export function resolvedViewProfile(
  profile: PaperProfile,
  selected: PaperViewProfile,
): Exclude<PaperViewProfile, 'AUTO'> {
  return selected === 'AUTO' ? detectedViewProfile(profile) : selected;
}

const EXPECTED_DETAILS: Partial<
  Record<Exclude<PaperViewProfile, 'AUTO' | 'GENERAL'>, TailoredDetail['label'][]>
> = {
  EVIDENCE_SYNTHESIS: ['SEARCH_SCOPE', 'ELIGIBILITY_CRITERIA', 'RISK_OF_BIAS', 'HETEROGENEITY'],
  PARTICIPANT_STUDY: ['SAMPLE_SIZE', 'POPULATION', 'PRIMARY_OUTCOME', 'ATTRITION'],
  QUALITATIVE: ['RECRUITMENT', 'DATA_COLLECTION', 'ANALYTIC_APPROACH', 'REFLEXIVITY'],
  ML: ['DATASETS', 'DATA_SPLITS', 'BASELINES', 'METRICS', 'REPRODUCIBILITY'],
  SYSTEMS: ['WORKLOADS', 'HARDWARE_SOFTWARE', 'PERFORMANCE_METRICS', 'SCALABILITY'],
  ECONOMETRICS: [
    'IDENTIFICATION_STRATEGY',
    'STANDARD_ERRORS',
    'ROBUSTNESS_CHECKS',
    'EXTERNAL_VALIDITY',
  ],
  EXPERIMENTAL: ['CONTROLS', 'REPLICATES', 'MEASUREMENTS', 'UNCERTAINTY'],
  SIMULATION: ['ASSUMPTIONS', 'VALIDATION', 'SENSITIVITY_ANALYSIS', 'CODE_AVAILABILITY'],
  THEORY: ['CENTRAL_CLAIM', 'ASSUMPTIONS', 'PROOF_STRATEGY', 'LIMITING_CASES'],
};

export function reportingGaps(
  analysis: PaperAnalysis,
  viewProfile: Exclude<PaperViewProfile, 'AUTO'>,
): TailoredDetail['label'][] {
  if (analysis.profile.contributionType === 'PROTOCOL') return [];
  const expected = viewProfile === 'GENERAL' ? [] : (EXPECTED_DETAILS[viewProfile] ?? []);
  const reported = new Set(
    analysis.tailoredModules.flatMap((module) => module.items.map((item) => item.label)),
  );
  return expected.filter((label) => !reported.has(label));
}

const DEFAULT_SECTION_ORDER: AnalysisSectionKey[] = [
  'overview',
  'findings',
  'tailored',
  'visuals',
  'limitations',
  'boundaries',
  'reportingGaps',
  'facts',
  'methods',
];

const INTENT_SECTION_ORDER: Record<ReadingIntent, AnalysisSectionKey[]> = {
  UNDERSTAND: DEFAULT_SECTION_ORDER,
  TRIAGE: [
    'overview',
    'findings',
    'limitations',
    'boundaries',
    'tailored',
    'reportingGaps',
    'visuals',
    'facts',
    'methods',
  ],
  CRITIQUE: [
    'limitations',
    'boundaries',
    'reportingGaps',
    'findings',
    'tailored',
    'methods',
    'facts',
    'visuals',
    'overview',
  ],
  REPRODUCE: [
    'tailored',
    'methods',
    'facts',
    'visuals',
    'findings',
    'reportingGaps',
    'limitations',
    'boundaries',
    'overview',
  ],
};

export function sectionPresentation(
  intent: ReadingIntent,
  viewProfile: Exclude<PaperViewProfile, 'AUTO'>,
  section: AnalysisSectionKey,
): { order: number; defaultOpen: boolean } {
  let order = INTENT_SECTION_ORDER[intent].indexOf(section);
  if (intent === 'UNDERSTAND' && viewProfile === 'THEORY') {
    const theoryOrder: AnalysisSectionKey[] = [
      'overview',
      'tailored',
      'findings',
      'methods',
      'limitations',
      'boundaries',
      'reportingGaps',
      'visuals',
      'facts',
    ];
    order = theoryOrder.indexOf(section);
  }
  if (intent === 'UNDERSTAND' && viewProfile === 'EVIDENCE_SYNTHESIS') {
    const reviewOrder: AnalysisSectionKey[] = [
      'overview',
      'tailored',
      'findings',
      'limitations',
      'boundaries',
      'reportingGaps',
      'visuals',
      'facts',
      'methods',
    ];
    order = reviewOrder.indexOf(section);
  }

  const openByIntent: Record<ReadingIntent, AnalysisSectionKey[]> = {
    UNDERSTAND: ['findings', 'tailored', 'limitations', 'boundaries'],
    TRIAGE: ['findings', 'limitations', 'boundaries', 'tailored'],
    CRITIQUE: ['limitations', 'boundaries', 'reportingGaps', 'findings'],
    REPRODUCE: ['tailored', 'methods', 'facts', 'visuals'],
  };
  return { order, defaultOpen: openByIntent[intent].includes(section) };
}

export function factLabel(
  label: PaperFact['label'],
  viewProfile: Exclude<PaperViewProfile, 'AUTO'>,
): string {
  if (label === 'SUBJECT_OR_DATA') {
    if (viewProfile === 'ML') return 'Datasets or tasks';
    if (viewProfile === 'SYSTEMS') return 'Systems or workloads';
    if (viewProfile === 'THEORY') return 'Formal setting';
    if (viewProfile === 'EVIDENCE_SYNTHESIS') return 'Studies or populations';
    if (viewProfile === 'EXPERIMENTAL') return 'Experimental system';
  }
  if (label === 'SAMPLE_OR_SCALE') {
    if (viewProfile === 'ML') return 'Data scale';
    if (viewProfile === 'SYSTEMS') return 'Evaluation scale';
    if (viewProfile === 'THEORY') return 'Scope';
    if (viewProfile === 'EVIDENCE_SYNTHESIS') return 'Evidence base';
    if (viewProfile === 'EXPERIMENTAL') return 'Replicates or scale';
  }
  return FACT_LABELS[label];
}

export function sectionTitle(
  section: 'findings' | 'limitations' | 'facts' | 'methods',
  viewProfile: Exclude<PaperViewProfile, 'AUTO'>,
): string {
  if (section === 'findings')
    return viewProfile === 'THEORY' ? 'Theoretical results' : 'Main findings';
  if (section === 'limitations')
    return viewProfile === 'THEORY' ? 'Limitations and scope' : 'Limitations';
  if (section === 'methods')
    return viewProfile === 'THEORY' ? 'Argument and method' : 'How it was done';
  return 'Paper at a glance';
}

export function paperProfileLabel(profile: PaperProfile): string {
  return profile.displayLabel;
}

export function visibleDomains(profile: PaperProfile): PaperDomain[] {
  return profile.domains.filter((domain) => domain !== 'OTHER');
}

export function evidenceIds(evidence: EvidenceRef[]): string[] {
  return Array.from(new Set(evidence.flatMap((reference) => reference.sourceSpanIds)));
}

export type EvidenceSourceGroup = {
  pageIndex: number;
  pageLabel: string;
  ids: string[];
  excerpt: string;
};

function boundedExcerpt(texts: string[], maximumCharacters: number): string {
  const combined = Array.from(new Set(texts.map((text) => text.trim())))
    .filter(Boolean)
    .join(' … ');
  if (combined.length <= maximumCharacters) return combined;
  const shortened = combined.slice(0, Math.max(1, maximumCharacters - 1));
  const lastSpace = shortened.lastIndexOf(' ');
  const cutAt = lastSpace > maximumCharacters * 0.65 ? lastSpace : shortened.length;
  return `${shortened.slice(0, cutAt)}…`;
}

export function evidenceSourceGroups(
  ids: string[],
  sources: ReadonlyMap<string, EvidenceSource>,
  maximumCharacters = 180,
): EvidenceSourceGroup[] {
  const groups = new Map<number, Omit<EvidenceSourceGroup, 'excerpt'> & { texts: string[] }>();
  ids.forEach((id) => {
    const source = sources.get(id);
    if (!source) return;
    const existing = groups.get(source.pageIndex);
    if (existing) {
      if (!existing.ids.includes(id)) existing.ids.push(id);
      if (source.text.trim()) existing.texts.push(source.text);
      return;
    }
    groups.set(source.pageIndex, {
      pageIndex: source.pageIndex,
      pageLabel: source.pageLabel?.trim() || String(source.pageIndex + 1),
      ids: [id],
      texts: source.text.trim() ? [source.text] : [],
    });
  });

  return [...groups.values()].map(({ texts, ...group }) => ({
    ...group,
    excerpt: boundedExcerpt(texts, maximumCharacters),
  }));
}

export function claimText(claim: EvidenceClaim, mode: ReadingMode): string {
  return mode === 'plain' ? claim.plainText : claim.text;
}

export function evidenceSummary(analysis: PaperAnalysis): { linked: number; total: number } {
  const claims = [
    analysis.profile,
    ...analysis.overview,
    ...visibleFacts(analysis),
    ...analysis.tailoredModules.flatMap((module) => module.items),
    ...analysis.methods,
    ...analysis.findings,
    ...analysis.visualReferences,
    ...analysis.limitations,
    ...analysis.interpretationBoundaries,
  ];

  return {
    linked: claims.filter(
      (claim) => claim.support !== 'UNRESOLVED' && evidenceIds(claim.evidence).length > 0,
    ).length,
    total: claims.length,
  };
}

export function isDemoAnalysis(analysis: PaperAnalysis): boolean {
  return analysis.analysisVersion.startsWith('mock-');
}

export type EvidenceReviewItem = EvidenceTarget & {
  claimId: string;
  label: string;
};

export function evidenceReviewItems(analysis: PaperAnalysis): EvidenceReviewItem[] {
  const items: EvidenceReviewItem[] = [];
  const seenTargets = new Set<string>();
  const append = (claims: EvidenceClaim[], label: string, category: ClaimCategory): void => {
    let appended = 0;
    claims.forEach((claim) => {
      const ids = evidenceIds(claim.evidence);
      if (claim.support === 'UNRESOLVED' || ids.length === 0) return;
      const targetKey = [...ids].sort().join('|');
      if (seenTargets.has(targetKey)) return;
      seenTargets.add(targetKey);
      appended += 1;
      items.push({ claimId: claim.id, label: `${label} ${appended}`, ids, category });
    });
  };

  append(
    analysis.findings.filter((finding) => finding.importance === 'PRIMARY'),
    'Primary finding',
    'RESULT',
  );
  append(analysis.limitations, 'Limitation', 'LIMITATION');
  append(analysis.interpretationBoundaries, 'Interpretation boundary', 'CONTEXT');
  append(
    analysis.findings.filter((finding) => finding.importance === 'SECONDARY'),
    'Secondary finding',
    'RESULT',
  );
  append(analysis.methods, 'Method', 'METHOD');
  append(analysis.visualReferences, 'Key visual', 'CONTEXT');

  return items;
}
