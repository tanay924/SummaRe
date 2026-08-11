import {
  paperAnalysisSchema,
  verificationResponseSchema,
  MAX_ANALYSIS_CHARACTERS,
  type AnalysePaperRequest,
  type AnalysisProgressStage,
  type AnalysisAdapter,
  type Methodology,
  type PaperAnalysis,
  type SupportStatus,
  type TailoredDetailLabel,
  type TailoredModuleKind,
} from '@research-skimmer/schemas';
import { ServiceError } from './errors.js';
import type {
  PaperAnalysisProvider,
  ProviderCallMetric,
  ProviderUsage,
  RepairContext,
} from './providers/types.js';
import { profileFacetVerificationIds } from './providers/structured.js';
import { normalizeProviderOutput } from './providers/output-normalizer.js';

type EvidenceBearing = {
  id: string;
  evidence: Array<{ sourceSpanIds: string[] }>;
  support: SupportStatus;
};

function entries(analysis: PaperAnalysis): EvidenceBearing[] {
  return [
    analysis.profile,
    ...analysis.overview,
    ...analysis.facts,
    ...analysis.tailoredModules.flatMap((module) => module.items),
    ...analysis.methods,
    ...analysis.findings,
    ...analysis.visualReferences,
    ...analysis.limitations,
    ...analysis.interpretationBoundaries,
  ];
}

function retainKnownEvidence(entry: EvidenceBearing, sourceIds: Set<string>): boolean {
  entry.evidence = entry.evidence
    .map((reference) => ({
      sourceSpanIds: reference.sourceSpanIds.filter((sourceId) => sourceIds.has(sourceId)),
    }))
    .filter((reference) => reference.sourceSpanIds.length > 0);
  return entry.evidence.length > 0;
}

function omitEntriesWithUnknownEvidence(analysis: PaperAnalysis, sourceIds: Set<string>): void {
  if (!retainKnownEvidence(analysis.profile, sourceIds)) {
    throw new Error(`Paper profile ${analysis.profile.id} has no valid source span evidence.`);
  }

  analysis.overview = analysis.overview.filter((entry) => retainKnownEvidence(entry, sourceIds));
  analysis.facts = analysis.facts.filter((entry) => retainKnownEvidence(entry, sourceIds));
  analysis.methods = analysis.methods.filter((entry) => retainKnownEvidence(entry, sourceIds));
  analysis.findings = analysis.findings.filter((entry) => retainKnownEvidence(entry, sourceIds));
  analysis.visualReferences = analysis.visualReferences.filter((entry) =>
    retainKnownEvidence(entry, sourceIds),
  );
  analysis.limitations = analysis.limitations.filter((entry) =>
    retainKnownEvidence(entry, sourceIds),
  );
  analysis.interpretationBoundaries = analysis.interpretationBoundaries.filter((entry) =>
    retainKnownEvidence(entry, sourceIds),
  );
  analysis.tailoredModules = analysis.tailoredModules
    .map((module) => ({
      ...module,
      items: module.items.filter((entry) => retainKnownEvidence(entry, sourceIds)),
    }))
    .filter((module) => module.items.length > 0);
  const retainedModules = new Set(analysis.tailoredModules.map((module) => module.kind));
  analysis.profile.adapters = analysis.profile.adapters.filter((adapter) =>
    retainedModules.has(adapter),
  );
}

const DETAIL_LABELS: Record<TailoredModuleKind, Set<TailoredDetailLabel>> = {
  EVIDENCE_SYNTHESIS: new Set([
    'INCLUDED_STUDIES',
    'TOTAL_PARTICIPANTS',
    'SEARCH_SCOPE',
    'ELIGIBILITY_CRITERIA',
    'SYNTHESIS_MODEL',
    'POOLED_EFFECT',
    'HETEROGENEITY',
    'RISK_OF_BIAS',
    'CERTAINTY',
  ]),
  PARTICIPANTS_AND_DESIGN: new Set([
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
  ]),
  ML_EVALUATION: new Set([
    'TASK',
    'DATASETS',
    'DATA_SPLITS',
    'BASELINES',
    'METRICS',
    'ABLATIONS',
    'COMPUTE',
    'REPRODUCIBILITY',
  ]),
  QUALITATIVE_ANALYSIS: new Set([
    'RECRUITMENT',
    'DATA_COLLECTION',
    'ANALYTIC_APPROACH',
    'SATURATION',
    'REFLEXIVITY',
    'CODING_RELIABILITY',
  ]),
  SYSTEMS_EVALUATION: new Set([
    'SYSTEM_OR_TECHNIQUE',
    'WORKLOADS',
    'HARDWARE_SOFTWARE',
    'BASELINES',
    'PERFORMANCE_METRICS',
    'RESOURCE_USAGE',
    'SCALABILITY',
    'FAILURE_MODES',
    'REPRODUCIBILITY',
  ]),
  ECONOMETRIC_ANALYSIS: new Set([
    'DATA_SOURCE',
    'UNIT_OF_ANALYSIS',
    'IDENTIFICATION_STRATEGY',
    'OUTCOME_VARIABLES',
    'KEY_COVARIATES',
    'FIXED_EFFECTS',
    'STANDARD_ERRORS',
    'ROBUSTNESS_CHECKS',
    'EXTERNAL_VALIDITY',
  ]),
  EXPERIMENTAL_SCIENCE: new Set([
    'EXPERIMENTAL_SYSTEM',
    'CONDITIONS',
    'CONTROLS',
    'REPLICATES',
    'MEASUREMENTS',
    'INSTRUMENTATION',
    'UNCERTAINTY',
    'MATERIALS',
    'REPRODUCIBILITY',
  ]),
  SIMULATION_MODELING: new Set([
    'MODEL',
    'ASSUMPTIONS',
    'PARAMETERS',
    'INITIAL_CONDITIONS',
    'VALIDATION',
    'SENSITIVITY_ANALYSIS',
    'COMPUTATIONAL_SCALE',
    'UNCERTAINTY',
    'CODE_AVAILABILITY',
  ]),
  THEORETICAL_ANALYSIS: new Set([
    'CENTRAL_CLAIM',
    'FORMAL_SETTING',
    'ASSUMPTIONS',
    'THEORETICAL_RESULT',
    'PROOF_STRATEGY',
    'INTUITION',
    'DEPENDENCIES',
    'LIMITING_CASES',
    'PRACTICAL_IMPLICATIONS',
  ]),
};

const METHODOLOGIES_FOR_ADAPTER: Record<AnalysisAdapter, Set<Methodology>> = {
  EVIDENCE_SYNTHESIS: new Set(['META_ANALYSIS', 'SYSTEMATIC_REVIEW']),
  PARTICIPANTS_AND_DESIGN: new Set([
    'RANDOMIZED_EXPERIMENT',
    'OBSERVATIONAL_COHORT',
    'OBSERVATIONAL_CASE_CONTROL',
    'OBSERVATIONAL_CROSS_SECTIONAL',
    'OBSERVATIONAL_OTHER',
    'SURVEY',
    'MIXED_METHODS',
  ]),
  QUALITATIVE_ANALYSIS: new Set(['QUALITATIVE', 'MIXED_METHODS']),
  ML_EVALUATION: new Set(['ML_BENCHMARK']),
  SYSTEMS_EVALUATION: new Set(['SYSTEMS_EVALUATION']),
  ECONOMETRIC_ANALYSIS: new Set(['ECONOMETRIC_ANALYSIS']),
  EXPERIMENTAL_SCIENCE: new Set(['LAB_EXPERIMENT', 'FIELD_EXPERIMENT']),
  SIMULATION_MODELING: new Set(['SIMULATION_MODELING']),
  THEORETICAL_ANALYSIS: new Set(['THEORETICAL_ANALYSIS']),
};

const PARTICIPANT_DOMAINS = new Set<PaperAnalysis['profile']['domains'][number]>([
  'MEDICINE_HEALTH',
  'SOCIAL_SCIENCE',
  'ECONOMICS_BUSINESS',
  'HUMANITIES',
  'MULTIDISCIPLINARY',
]);

function removeInapplicableAdapters(analysis: PaperAnalysis): void {
  const participantModuleIsApplicable = analysis.profile.domains.some((domain) =>
    PARTICIPANT_DOMAINS.has(domain),
  );
  const applicableAdapters = new Set(
    analysis.profile.adapters.filter((adapter) => {
      const hasSupportingMethodology = analysis.profile.methodologies.some((methodology) =>
        METHODOLOGIES_FOR_ADAPTER[adapter].has(methodology),
      );
      const hasApplicableDomain =
        adapter !== 'PARTICIPANTS_AND_DESIGN' || participantModuleIsApplicable;
      return hasSupportingMethodology && hasApplicableDomain;
    }),
  );

  analysis.profile.adapters = analysis.profile.adapters.filter((adapter) =>
    applicableAdapters.has(adapter),
  );
  analysis.tailoredModules = analysis.tailoredModules.filter((module) =>
    applicableAdapters.has(module.kind),
  );
}

function validateProfileAndModules(analysis: PaperAnalysis): void {
  if (new Set(analysis.profile.domains).size !== analysis.profile.domains.length) {
    throw new Error('Paper profile domains must be unique.');
  }
  if (new Set(analysis.profile.methodologies).size !== analysis.profile.methodologies.length) {
    throw new Error('Paper profile methodologies must be unique.');
  }
  if (new Set(analysis.profile.adapters).size !== analysis.profile.adapters.length) {
    throw new Error('Paper profile adapters must be unique.');
  }
  const moduleKinds = analysis.tailoredModules.map((module) => module.kind);
  if (new Set(moduleKinds).size !== moduleKinds.length) {
    throw new Error('Tailored module kinds must be unique.');
  }
  if (
    analysis.profile.adapters.length !== moduleKinds.length ||
    analysis.profile.adapters.some((adapter) => !moduleKinds.includes(adapter))
  ) {
    throw new Error('Profile adapters must exactly match the returned tailored modules.');
  }
  for (const adapter of analysis.profile.adapters) {
    if (
      !analysis.profile.methodologies.some((methodology) =>
        METHODOLOGIES_FOR_ADAPTER[adapter].has(methodology),
      )
    ) {
      throw new Error(`${adapter} is not supported by the classified methodologies.`);
    }
  }
  for (const module of analysis.tailoredModules) {
    const labels = new Set<TailoredDetailLabel>();
    for (const item of module.items) {
      if (!DETAIL_LABELS[module.kind].has(item.label)) {
        throw new Error(`${item.label} is not valid for the ${module.kind} module.`);
      }
      if (labels.has(item.label)) {
        throw new Error(`Duplicate tailored detail label: ${item.label}`);
      }
      labels.add(item.label);
    }
  }
}

function validateInputSpans(input: AnalysePaperRequest): void {
  const sourceIds = new Set(input.spans.map((span) => span.id));
  if (sourceIds.size !== input.spans.length) {
    throw new Error('Source span IDs must be unique.');
  }
  for (const span of input.spans) {
    if (span.pageIndex >= input.document.pageCount) {
      throw new Error(`Source span ${span.id} references a page outside the document.`);
    }
  }
}

function validateGrounding(
  value: unknown,
  input: AnalysePaperRequest,
  options?: { omitUnknownEvidence?: boolean; omitInvalidVisualReferences?: boolean },
): PaperAnalysis {
  const analysis = paperAnalysisSchema.parse(normalizeProviderOutput(value));
  if (analysis.metadata.documentFingerprint !== input.document.fingerprint) {
    throw new Error('Analysis fingerprint does not match the submitted document.');
  }
  if (analysis.metadata.pageCount !== input.document.pageCount) {
    throw new Error('Analysis page count does not match the submitted document.');
  }
  const sourceIds = new Set(input.spans.map((span) => span.id));
  if (options?.omitUnknownEvidence) omitEntriesWithUnknownEvidence(analysis, sourceIds);
  removeInapplicableAdapters(analysis);
  validateProfileAndModules(analysis);
  if (analysis.profile.contributionType === 'PROTOCOL' && analysis.findings.length > 0) {
    throw new Error('Protocol papers cannot contain completed study findings.');
  }

  const claimIds = new Set<string>();
  const overviewRoles = new Set<string>();
  const factLabels = new Set<string>();
  for (const overview of analysis.overview) {
    if (overviewRoles.has(overview.role)) {
      throw new Error(`Duplicate overview role: ${overview.role}`);
    }
    overviewRoles.add(overview.role);
  }
  for (const fact of analysis.facts) {
    if (factLabels.has(fact.label)) {
      throw new Error(`Duplicate paper fact label: ${fact.label}`);
    }
    factLabels.add(fact.label);
  }
  const spanById = new Map(input.spans.map((span) => [span.id, span]));
  analysis.visualReferences = analysis.visualReferences.filter((visual) => {
    const expectedKind = visual.kind === 'FIGURE' ? 'FIGURE_CAPTION' : 'TABLE_CAPTION';
    const expectedLabel = visual.kind === 'FIGURE' ? /^(?:fig(?:ure)?\.?)\s/i : /^table\s/i;
    if (!expectedLabel.test(visual.label)) {
      if (options?.omitInvalidVisualReferences) return false;
      throw new Error(`${visual.id} must use the visible ${visual.kind.toLowerCase()} label.`);
    }
    const citedSpans = visual.evidence.flatMap((reference) =>
      reference.sourceSpanIds.map((sourceId) => spanById.get(sourceId)).filter(Boolean),
    );
    if (citedSpans.length === 0 || citedSpans.some((span) => span?.sourceKind !== expectedKind)) {
      if (options?.omitInvalidVisualReferences) return false;
      throw new Error(`${visual.id} must cite only a matching numbered visual caption.`);
    }
    return true;
  });
  for (const entry of entries(analysis)) {
    if (claimIds.has(entry.id)) throw new Error(`Duplicate analysis id: ${entry.id}`);
    claimIds.add(entry.id);
    for (const evidence of entry.evidence) {
      for (const sourceId of evidence.sourceSpanIds) {
        if (!sourceIds.has(sourceId)) {
          throw new Error(`Unknown source span id ${sourceId} in analysis entry ${entry.id}.`);
        }
      }
    }
  }
  return analysis;
}

function validationReason(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 1_500);
  return 'Unknown validation failure.';
}

const OBSERVATIONAL_DESIGN =
  /\b(cross[- ]sectional|observational|cohort|case[- ]control|retrospective|ecological)\b/i;
const RANDOMIZED_DESIGN = /\b(randomi[sz]ed|randomi[sz]ation|rct)\b/i;
const NON_RANDOMIZED_DESIGN =
  /\b(non[- ]randomi[sz]ed|without random(?:ized)? assignment|not randomi[sz]ed)\b/i;
const CAUSAL_BOUNDARY =
  /(?:cannot|can't|does not|doesn't|do not|don't|not enough to|unable to).{0,80}\bcaus|\bcaus(?:e|al|ation|ality)\b.{0,80}(?:cannot|can't|does not|doesn't|do not|don't|not proven)|\b(?:rather than|without)\b.{0,100}\bcaus/i;

function ensureObservationalCausalityBoundary(analysis: PaperAnalysis): void {
  const verifiedProfile = analysis.profile.support !== 'UNRESOLVED' ? analysis.profile : null;
  const approach = analysis.overview.find(
    (claim) => claim.role === 'APPROACH' && claim.support !== 'UNRESOLVED',
  );
  const designDescription = [
    verifiedProfile?.methodologies.join(' '),
    approach?.text,
    approach?.plainText,
  ]
    .filter(Boolean)
    .join(' ');
  const primaryDesign = verifiedProfile?.methodologies.join(' ') ?? approach?.text ?? '';
  const observationalMethodologies = new Set<Methodology>([
    'OBSERVATIONAL_COHORT',
    'OBSERVATIONAL_CASE_CONTROL',
    'OBSERVATIONAL_CROSS_SECTIONAL',
    'OBSERVATIONAL_OTHER',
  ]);
  const classifiedAsObservational =
    verifiedProfile?.methodologies.some((methodology) =>
      observationalMethodologies.has(methodology),
    ) ?? false;
  const classifiedAsRandomized =
    verifiedProfile?.methodologies.includes('RANDOMIZED_EXPERIMENT') ?? false;

  if (!classifiedAsObservational && !OBSERVATIONAL_DESIGN.test(designDescription)) return;
  if (
    classifiedAsRandomized ||
    (!NON_RANDOMIZED_DESIGN.test(primaryDesign) && RANDOMIZED_DESIGN.test(primaryDesign))
  )
    return;
  if (
    analysis.interpretationBoundaries.some((boundary) =>
      CAUSAL_BOUNDARY.test(`${boundary.text} ${boundary.plainText} ${boundary.reasoning}`),
    )
  )
    return;

  const evidence = verifiedProfile?.evidence.length ? verifiedProfile.evidence : approach?.evidence;
  if (!evidence?.length) return;

  const existingIds = new Set(entries(analysis).map((entry) => entry.id));
  let id = 'boundary-observational-causality';
  let suffix = 2;
  while (existingIds.has(id)) {
    id = `boundary-observational-causality-${suffix}`;
    suffix += 1;
  }

  const causalBoundary: PaperAnalysis['interpretationBoundaries'][number] = {
    id,
    text: 'Because this is an observational study, the reported associations cannot by themselves establish that one factor caused another.',
    plainText:
      'This paper can show links between factors, but it cannot prove that one caused another.',
    category: 'CONTEXT',
    evidence,
    support: 'INFERRED_FROM_DESIGN',
    reasoning:
      'Without randomized assignment, the direction of an association and the influence of unmeasured confounding cannot be ruled out from this design alone.',
    provenance: 'SYSTEM_INFERENCE',
  };
  analysis.interpretationBoundaries = [causalBoundary, ...analysis.interpretationBoundaries].slice(
    0,
    3,
  );
}

function degradeUnresolvedProfile(analysis: PaperAnalysis): void {
  if (analysis.profile.support !== 'UNRESOLVED') return;
  analysis.profile.displayLabel = 'General research paper';
  analysis.profile.contributionType = 'OTHER';
  analysis.profile.methodologies = ['OTHER'];
  analysis.profile.domains = ['OTHER'];
  analysis.profile.adapters = [];
  analysis.profile.confidence = 'LOW';
  analysis.profile.rationale =
    'The paper type could not be confirmed from the linked source passages, so the general analysis is shown.';
  analysis.tailoredModules = [];
}

function applyVerification(
  analysis: PaperAnalysis,
  verification: ReturnType<typeof verificationResponseSchema.parse>,
): void {
  const expectedEntries = entries(analysis);
  const facetIds = profileFacetVerificationIds(analysis.profile);
  const allFacetIds = [
    facetIds.contribution,
    ...facetIds.methodologies,
    ...facetIds.domains,
    ...facetIds.adapters,
  ];
  const expectedIds = new Set([...expectedEntries.map((entry) => entry.id), ...allFacetIds]);
  const statuses = new Map<string, SupportStatus>();

  for (const item of verification.verifications) {
    if (!expectedIds.has(item.claimId)) {
      throw new Error(`Verification returned an unknown analysis id: ${item.claimId}`);
    }
    if (statuses.has(item.claimId)) {
      throw new Error(`Verification returned a duplicate analysis id: ${item.claimId}`);
    }
    statuses.set(item.claimId, item.support);
  }

  for (const entry of expectedEntries) {
    entry.support = statuses.get(entry.id) ?? 'UNRESOLVED';
  }

  const facetMode = allFacetIds.some((id) => statuses.has(id));
  if (!facetMode) return;

  const isResolved = (id: string) => (statuses.get(id) ?? 'UNRESOLVED') !== 'UNRESOLVED';
  const contributionSupport = statuses.get(facetIds.contribution) ?? 'UNRESOLVED';
  const originalMethodologies = analysis.profile.methodologies;
  const originalDomains = analysis.profile.domains;
  const originalAdapters = analysis.profile.adapters;
  analysis.profile.methodologies = originalMethodologies.filter((_, index) =>
    isResolved(facetIds.methodologies[index]!),
  );
  analysis.profile.domains = originalDomains.filter((_, index) =>
    isResolved(facetIds.domains[index]!),
  );
  analysis.profile.adapters = originalAdapters.filter((adapter, index) => {
    if (!isResolved(facetIds.adapters[index]!)) return false;
    return analysis.profile.methodologies.some((methodology) =>
      METHODOLOGIES_FOR_ADAPTER[adapter].has(methodology),
    );
  });
  if (analysis.profile.methodologies.length === 0) analysis.profile.methodologies = ['OTHER'];
  if (analysis.profile.domains.length === 0) analysis.profile.domains = ['OTHER'];
  analysis.tailoredModules = analysis.tailoredModules.filter((module) =>
    analysis.profile.adapters.includes(module.kind),
  );

  const facetSupports = allFacetIds.map((id) => statuses.get(id) ?? 'UNRESOLVED');
  analysis.profile.support =
    contributionSupport === 'UNRESOLVED'
      ? 'UNRESOLVED'
      : facetSupports.every((support) => support === 'DIRECT')
        ? 'DIRECT'
        : 'PARTIAL';
}

function normalizeVerifiedAnalysis(analysis: PaperAnalysis, input: AnalysePaperRequest): void {
  degradeUnresolvedProfile(analysis);
  if (analysis.profile.support !== 'DIRECT' && analysis.profile.confidence === 'HIGH') {
    analysis.profile.confidence = 'MEDIUM';
  }
  analysis.tailoredModules = analysis.tailoredModules
    .map((module) => ({
      ...module,
      items: module.items.filter((item) => item.support !== 'UNRESOLVED'),
    }))
    .filter((module) => module.items.length > 0);
  analysis.overview = analysis.overview.filter((claim) => claim.support !== 'UNRESOLVED');
  analysis.facts = analysis.facts.filter((fact) => fact.support !== 'UNRESOLVED');
  analysis.methods = analysis.methods.filter((claim) => claim.support !== 'UNRESOLVED');
  analysis.findings = analysis.findings.filter((claim) => claim.support !== 'UNRESOLVED');
  analysis.visualReferences = analysis.visualReferences.filter(
    (claim) => claim.support !== 'UNRESOLVED',
  );
  analysis.limitations = analysis.limitations
    .filter((claim) => claim.support !== 'UNRESOLVED')
    .map((claim) =>
      claim.provenance === 'AUTHOR_STATED' && claim.support === 'INFERRED_FROM_DESIGN'
        ? { ...claim, provenance: 'SYSTEM_INFERENCE' as const }
        : claim,
    );
  analysis.interpretationBoundaries = analysis.interpretationBoundaries.filter(
    (claim) => claim.support !== 'UNRESOLVED',
  );
  analysis.profile.adapters = analysis.tailoredModules.map((module) => module.kind);
  removeInapplicableAdapters(analysis);
  normalizeProfileTaxonomy(analysis, input);
}

function normalizeProfileTaxonomy(analysis: PaperAnalysis, input: AnalysePaperRequest): void {
  const methodologies = new Set(analysis.profile.methodologies);
  const primaryText = input.spans
    .filter((span) =>
      ['ABSTRACT', 'INTRODUCTION', 'RESULTS', 'DISCUSSION', 'CONCLUSION'].includes(
        span.section ?? 'OTHER',
      ),
    )
    .map((span) => span.text)
    .join(' ');
  const healthSubject =
    /\b(?:patients?|clinical|disease|health(?:care)?|medical|hospital|diagnos(?:is|tic)|therap(?:y|eutic)|treatment|vaccine|drug|cancer|mortality|morbidity)\b/i.test(
      primaryText,
    );
  if (
    analysis.profile.domains.includes('NATURAL_SCIENCE') &&
    analysis.profile.domains.includes('MEDICINE_HEALTH') &&
    !analysis.profile.adapters.includes('PARTICIPANTS_AND_DESIGN') &&
    !healthSubject
  ) {
    analysis.profile.domains = analysis.profile.domains.filter(
      (domain) => domain !== 'MEDICINE_HEALTH',
    );
  }
  const participantOriented = analysis.profile.domains.some((domain) =>
    PARTICIPANT_DOMAINS.has(domain),
  );

  if (!participantOriented) {
    const participantDesignLabels: Methodology[] = [
      'OBSERVATIONAL_COHORT',
      'OBSERVATIONAL_CASE_CONTROL',
      'OBSERVATIONAL_CROSS_SECTIONAL',
    ];
    if (participantDesignLabels.some((methodology) => methodologies.delete(methodology))) {
      methodologies.add('OBSERVATIONAL_OTHER');
    }
  }

  // A questionnaire is a collection instrument inside a cohort unless the
  // survey is independently central; the participant module already preserves
  // the useful design details.
  if (methodologies.has('OBSERVATIONAL_COHORT')) methodologies.delete('SURVEY');

  // Econometric identification is the specific methodology. A generic
  // observational label adds no routing information for the same analysis.
  if (methodologies.has('ECONOMETRIC_ANALYSIS')) methodologies.delete('OBSERVATIONAL_OTHER');

  if (
    analysis.profile.domains.includes('NATURAL_SCIENCE') &&
    (methodologies.has('LAB_EXPERIMENT') || methodologies.has('FIELD_EXPERIMENT')) &&
    !analysis.profile.adapters.includes('PARTICIPANTS_AND_DESIGN')
  ) {
    methodologies.delete('OBSERVATIONAL_OTHER');
  }

  // Numerical illustrations and ML datasets often support a theoretical
  // paper without becoming primary methodologies. A verified dedicated module
  // is the signal that they are substantial enough to retain.
  if (analysis.profile.contributionType === 'THEORETICAL_CONCEPTUAL') {
    if (!analysis.profile.adapters.includes('SIMULATION_MODELING')) {
      methodologies.delete('SIMULATION_MODELING');
    }
    if (!analysis.profile.adapters.includes('ML_EVALUATION')) {
      methodologies.delete('ML_BENCHMARK');
    }
  }

  if (
    methodologies.has('ML_BENCHMARK') &&
    !analysis.profile.adapters.includes('SYSTEMS_EVALUATION')
  ) {
    methodologies.delete('SYSTEMS_EVALUATION');
  }

  // Observing a natural phenomenon with scientific instruments is not a
  // computer-systems evaluation merely because detector performance and signal
  // processing are described.
  const naturalObservation =
    analysis.profile.contributionType === 'EMPIRICAL_STUDY' &&
    analysis.profile.domains.includes('NATURAL_SCIENCE') &&
    [...methodologies].some((methodology) => methodology.startsWith('OBSERVATIONAL_'));
  if (naturalObservation) {
    methodologies.delete('SYSTEMS_EVALUATION');
    analysis.tailoredModules = analysis.tailoredModules.filter(
      (module) => module.kind !== 'SYSTEMS_EVALUATION',
    );
    analysis.profile.adapters = analysis.profile.adapters.filter(
      (adapter) => adapter !== 'SYSTEMS_EVALUATION',
    );
    if (![...methodologies].some((methodology) => methodology === 'ML_BENCHMARK')) {
      analysis.profile.domains = analysis.profile.domains.filter(
        (domain) => domain !== 'COMPUTER_SCIENCE',
      );
    }
  }

  analysis.profile.methodologies =
    methodologies.size > 0 ? [...methodologies] : (['OTHER'] as Methodology[]);
  if (analysis.profile.domains.length === 0) analysis.profile.domains = ['OTHER'];
}

export async function analysePaper(
  rawInput: AnalysePaperRequest,
  provider: PaperAnalysisProvider,
  options?: {
    onProgress?: (stage: AnalysisProgressStage) => void;
    onProviderCall?: (metric: ProviderCallMetric) => void;
  },
): Promise<PaperAnalysis> {
  const input: AnalysePaperRequest = {
    ...rawInput,
    spans: rawInput.spans.filter((span) => span.section !== 'REFERENCES'),
  };
  validateInputSpans(input);
  const characterCount = input.spans.reduce((sum, span) => sum + span.text.length, 0);
  if (characterCount > MAX_ANALYSIS_CHARACTERS) {
    throw new Error(
      `Extracted paper text exceeds the ${MAX_ANALYSIS_CHARACTERS.toLocaleString()} character limit.`,
    );
  }
  if (input.spans.length === 0) throw new Error('No analysable paper text was supplied.');

  options?.onProgress?.('ANALYSING');
  let analysis: PaperAnalysis;
  try {
    analysis = validateGrounding(
      await measuredProviderCall('ANALYSIS', options?.onProviderCall, (onUsage) =>
        provider.analysePaper(input, undefined, onUsage),
      ),
      input,
    );
  } catch (firstError) {
    if (firstError instanceof ServiceError) throw firstError;
    options?.onProgress?.('REPAIRING');
    const repair: RepairContext = { reason: validationReason(firstError) };
    const repairedValue = await measuredProviderCall('REPAIR', options?.onProviderCall, (onUsage) =>
      provider.analysePaper(input, repair, onUsage),
    );
    try {
      analysis = validateGrounding(repairedValue, input);
    } catch (repairError) {
      if (repairError instanceof ServiceError) throw repairError;
      analysis = validateGrounding(repairedValue, input, {
        omitUnknownEvidence: true,
        omitInvalidVisualReferences: true,
      });
    }
  }

  options?.onProgress?.('VERIFYING');
  const verification = verificationResponseSchema.parse(
    await measuredProviderCall('VERIFICATION', options?.onProviderCall, (onUsage) =>
      provider.verifyAnalysis(input, analysis, onUsage),
    ),
  );
  options?.onProgress?.('FINALISING');
  applyVerification(analysis, verification);
  normalizeVerifiedAnalysis(analysis, input);
  ensureObservationalCausalityBoundary(analysis);
  return analysis;
}

async function measuredProviderCall(
  operation: ProviderCallMetric['operation'],
  onProviderCall: ((metric: ProviderCallMetric) => void) | undefined,
  call: (onUsage: (reported: ProviderUsage) => void) => Promise<unknown>,
): Promise<unknown> {
  const startedAt = performance.now();
  let usage: ProviderUsage | undefined;
  try {
    return await call((reported) => {
      usage = reported;
    });
  } finally {
    onProviderCall?.({
      operation,
      elapsedMs: Math.max(0, Math.round(performance.now() - startedAt)),
      ...(usage ? { usage } : {}),
    });
  }
}
