import type {
  AnalysePaperRequest,
  EvidenceClaim,
  Finding,
  Limitation,
  PaperAnalysis,
  PaperDomain,
  PaperProfile,
  SourceSpanInput,
  TailoredModule,
  VerificationResponse,
  VisualReference,
} from '@research-skimmer/schemas';
import type { PaperAnalysisProvider } from './types.js';

function shorten(text: string, length = 260): string {
  if (text.length <= length) return text;
  return `${text.slice(0, length).replace(/\s+\S*$/, '')}…`;
}

function inSections(spans: SourceSpanInput[], sections: string[]): SourceSpanInput[] {
  return spans.filter((span) => span.section && sections.includes(span.section));
}

function first(spans: SourceSpanInput[], sections: string[]): SourceSpanInput | undefined {
  return inSections(spans, sections)[0];
}

function claim(
  id: string,
  text: string,
  category: EvidenceClaim['category'],
  span: SourceSpanInput,
): EvidenceClaim {
  return {
    id,
    text,
    plainText: text,
    category,
    evidence: [{ sourceSpanIds: [span.id] }],
    support: 'DIRECT',
  };
}

function detectProfile(spans: SourceSpanInput[], fallback: SourceSpanInput): PaperProfile {
  const searchable = spans.filter((span) => span.section !== 'REFERENCES');
  const combined = searchable.map((span) => span.text).join(' ');
  const detect = (pattern: RegExp) => searchable.find((span) => pattern.test(span.text));
  const meta = detect(/\bmeta[- ]analys(?:is|es)\b/i);
  const systematic = detect(/\bsystematic review\b/i);
  const randomized = detect(/\brandomi[sz](?:ed|ation)\b|\brandomized controlled trial\b/i);
  const cohort = detect(/\b(?:prospective |retrospective )?cohort\b/i);
  const caseControl = detect(/\bcase[- ]control\b/i);
  const crossSectional = detect(/\bcross[- ]sectional\b/i);
  const observational = detect(/\b(observational|retrospective|ecological)\b/i);
  const qualitative = detect(/\b(qualitative|thematic analysis|focus groups?)\b/i);
  const survey = detect(/\b(survey|questionnaire)\b/i);
  const ml = detect(
    /\b(machine learning|neural network|language model|benchmark dataset|deep learning|test set)\b/i,
  );
  const systems = detect(/\b(throughput|latency|distributed system|scalability|workloads?)\b/i);
  const econometric = detect(
    /\b(difference-in-differences|instrumental variables?|regression discontinuity|fixed effects|synthetic control)\b/i,
  );
  const simulation = detect(/\b(simulation|computational model|agent-based model)\b/i);
  const laboratory = detect(/\b(laboratory experiment|in vitro|experimental conditions)\b/i);
  const theoretical = detect(/\b(theorem|theoretical analysis|we prove|mathematical model)\b/i);
  const protocol = detect(/\b(study protocol|trial protocol|protocol paper)\b/i);

  const methodologies: PaperProfile['methodologies'] = [];
  let contributionType: PaperProfile['contributionType'] = 'OTHER';
  let displayLabel = 'General research paper';
  const evidenceSpan =
    meta ??
    systematic ??
    randomized ??
    qualitative ??
    cohort ??
    caseControl ??
    crossSectional ??
    ml ??
    systems ??
    econometric ??
    simulation ??
    laboratory ??
    theoretical ??
    protocol ??
    observational ??
    survey ??
    fallback;
  if (protocol) {
    contributionType = 'PROTOCOL';
    displayLabel = 'Study protocol';
  } else if (meta || systematic) {
    contributionType = 'EVIDENCE_REVIEW';
    displayLabel = meta ? 'Systematic review and meta-analysis' : 'Systematic review';
  } else if (theoretical && !ml && !systems) {
    contributionType = 'THEORETICAL_CONCEPTUAL';
    displayLabel = 'Theoretical paper';
  } else if (
    randomized ||
    qualitative ||
    cohort ||
    caseControl ||
    crossSectional ||
    observational ||
    survey ||
    ml ||
    systems ||
    econometric ||
    simulation ||
    laboratory
  ) {
    contributionType = 'EMPIRICAL_STUDY';
  }
  if (meta) {
    methodologies.push('META_ANALYSIS');
    if (systematic) methodologies.push('SYSTEMATIC_REVIEW');
  } else if (systematic) methodologies.push('SYSTEMATIC_REVIEW');
  if (randomized) methodologies.push('RANDOMIZED_EXPERIMENT');
  else if (cohort) methodologies.push('OBSERVATIONAL_COHORT');
  else if (caseControl) methodologies.push('OBSERVATIONAL_CASE_CONTROL');
  else if (crossSectional) methodologies.push('OBSERVATIONAL_CROSS_SECTIONAL');
  else if (observational) methodologies.push('OBSERVATIONAL_OTHER');
  if (qualitative) methodologies.push('QUALITATIVE');
  if (survey) methodologies.push('SURVEY');
  if (ml) methodologies.push('ML_BENCHMARK');
  if (systems) methodologies.push('SYSTEMS_EVALUATION');
  if (econometric) methodologies.push('ECONOMETRIC_ANALYSIS');
  if (laboratory) methodologies.push('LAB_EXPERIMENT');
  if (simulation) methodologies.push('SIMULATION_MODELING');
  if (theoretical) methodologies.push('THEORETICAL_ANALYSIS');
  if (methodologies.length === 0) methodologies.push('OTHER');

  if (contributionType === 'EMPIRICAL_STUDY') {
    if (randomized) displayLabel = 'Randomized experiment';
    else if (qualitative) displayLabel = 'Qualitative study';
    else if (cohort) displayLabel = 'Cohort study';
    else if (caseControl) displayLabel = 'Case-control study';
    else if (crossSectional) displayLabel = 'Cross-sectional study';
    else if (econometric) displayLabel = 'Econometric study';
    else if (systems) displayLabel = 'Systems evaluation';
    else if (ml) displayLabel = 'ML benchmark study';
    else if (simulation) displayLabel = 'Simulation study';
    else if (laboratory) displayLabel = 'Laboratory experiment';
    else displayLabel = 'Empirical research study';
  }

  const domains: PaperDomain[] = /\b(patients?|clinical|health|disease|treatment|medical)\b/i.test(
    combined,
  )
    ? ['MEDICINE_HEALTH']
    : /\b(software|algorithm|computer|machine learning|neural network|dataset)\b/i.test(combined)
      ? ['COMPUTER_SCIENCE']
      : ['OTHER'];

  return {
    id: 'paper-profile',
    displayLabel,
    contributionType,
    methodologies: methodologies.slice(0, 3),
    domains,
    adapters: [],
    confidence: contributionType === 'OTHER' ? 'LOW' : 'HIGH',
    rationale:
      contributionType === 'OTHER'
        ? 'The mock analyser did not find an explicit supported contribution or methodology.'
        : `The paper explicitly supports the ${displayLabel.toLowerCase()} classification.`,
    evidence: [{ sourceSpanIds: [evidenceSpan.id] }],
    support: contributionType === 'OTHER' ? 'PARTIAL' : 'DIRECT',
  };
}

function mockTailoredModule(profile: PaperProfile, spans: SourceSpanInput[]): TailoredModule[] {
  const find = (pattern: RegExp) => spans.find((span) => pattern.test(span.text));
  const item = (
    id: string,
    label: TailoredModule['items'][number]['label'],
    span: SourceSpanInput,
  ): TailoredModule['items'][number] => ({
    id,
    label,
    value: shorten(span.text, 180),
    evidence: [{ sourceSpanIds: [span.id] }],
    support: 'DIRECT',
  });

  const modules: TailoredModule[] = [];
  const hasMethodology = (methodology: PaperProfile['methodologies'][number]) =>
    profile.methodologies.includes(methodology);

  if (hasMethodology('META_ANALYSIS') || hasMethodology('SYSTEMATIC_REVIEW')) {
    const included = find(/\b\d+[\s-]+(?:included )?(?:studies|trials)\b/i);
    if (included)
      modules.push({
        kind: 'EVIDENCE_SYNTHESIS',
        items: [item('synthesis-included', 'INCLUDED_STUDIES', included)],
      });
  }
  if (
    profile.methodologies.some((methodology) =>
      [
        'RANDOMIZED_EXPERIMENT',
        'OBSERVATIONAL_COHORT',
        'OBSERVATIONAL_CASE_CONTROL',
        'OBSERVATIONAL_CROSS_SECTIONAL',
        'OBSERVATIONAL_OTHER',
        'SURVEY',
      ].includes(methodology),
    )
  ) {
    const sample = find(/\b(?:n\s*=\s*\d+|\d+[\s-]+participants?|sample (?:of|size))\b/i);
    if (sample)
      modules.push({
        kind: 'PARTICIPANTS_AND_DESIGN',
        items: [item('participants-sample', 'SAMPLE_SIZE', sample)],
      });
  }
  if (hasMethodology('QUALITATIVE')) {
    const collection = find(/\b(interviews?|focus groups?|thematic analysis|coding)\b/i);
    if (collection)
      modules.push({
        kind: 'QUALITATIVE_ANALYSIS',
        items: [item('qualitative-collection', 'DATA_COLLECTION', collection)],
      });
  }
  if (hasMethodology('ML_BENCHMARK')) {
    const dataset = find(/\b(dataset|benchmark|training set|test set)\b/i);
    if (dataset)
      modules.push({
        kind: 'ML_EVALUATION',
        items: [item('ml-datasets', 'DATASETS', dataset)],
      });
  }
  if (hasMethodology('SYSTEMS_EVALUATION')) {
    const workload = find(/\b(workloads?|throughput|latency|scalability)\b/i);
    if (workload)
      modules.push({
        kind: 'SYSTEMS_EVALUATION',
        items: [item('systems-workloads', 'WORKLOADS', workload)],
      });
  }
  if (hasMethodology('ECONOMETRIC_ANALYSIS')) {
    const identification = find(
      /\b(difference-in-differences|instrumental variables?|regression discontinuity|fixed effects|synthetic control)\b/i,
    );
    if (identification)
      modules.push({
        kind: 'ECONOMETRIC_ANALYSIS',
        items: [item('econometric-identification', 'IDENTIFICATION_STRATEGY', identification)],
      });
  }
  if (hasMethodology('LAB_EXPERIMENT') || hasMethodology('FIELD_EXPERIMENT')) {
    const conditions = find(
      /\b(laboratory experiment|experimental conditions|control condition)\b/i,
    );
    if (conditions)
      modules.push({
        kind: 'EXPERIMENTAL_SCIENCE',
        items: [item('experiment-conditions', 'CONDITIONS', conditions)],
      });
  }
  if (hasMethodology('SIMULATION_MODELING')) {
    const model = find(/\b(simulation|computational model|agent-based model)\b/i);
    if (model)
      modules.push({
        kind: 'SIMULATION_MODELING',
        items: [item('simulation-model', 'MODEL', model)],
      });
  }
  if (hasMethodology('THEORETICAL_ANALYSIS')) {
    const centralClaim = find(
      /\b(theorem|proposition|lemma|we prove|theoretical analysis|formal analysis)\b/i,
    );
    if (centralClaim)
      modules.push({
        kind: 'THEORETICAL_ANALYSIS',
        items: [item('theory-central-claim', 'CENTRAL_CLAIM', centralClaim)],
      });
  }
  return modules.slice(0, 3);
}

export class MockPaperAnalysisProvider implements PaperAnalysisProvider {
  readonly id = 'mock' as const;
  readonly cacheKey = 'mock-5';

  async analysePaper(input: AnalysePaperRequest): Promise<PaperAnalysis> {
    const abstract =
      first(input.spans, ['ABSTRACT', 'INTRODUCTION']) ??
      input.spans.find((span) => span.text.trim().split(/\s+/).length >= 8) ??
      input.spans[0]!;
    const methodSpans = inSections(input.spans, ['METHODS']).slice(0, 3);
    const resultSpans = inSections(input.spans, ['RESULTS', 'ABSTRACT']).slice(0, 4);
    const limitationSpans = inSections(input.spans, ['LIMITATIONS', 'DISCUSSION']).slice(0, 2);
    const methods = methodSpans;
    const results = resultSpans;
    const profile = detectProfile(input.spans, abstract);
    const visualReferences: VisualReference[] = input.spans
      .filter((span) => span.sourceKind === 'FIGURE_CAPTION' || span.sourceKind === 'TABLE_CAPTION')
      .slice(0, 6)
      .map((span, index) => {
        const kind = span.sourceKind === 'TABLE_CAPTION' ? 'TABLE' : 'FIGURE';
        const label =
          span.text.match(
            /^(?:fig(?:ure)?\.?|table)\s+(?:[a-z]?\d+(?:[.-][a-z0-9]+)*|[ivxlcdm]+)/i,
          )?.[0] ?? `${kind === 'FIGURE' ? 'Figure' : 'Table'} ${index + 1}`;
        return {
          ...claim(`visual-${index + 1}`, shorten(span.text), 'CONTEXT', span),
          category: 'CONTEXT',
          kind,
          label,
        };
      });

    let findings: Finding[] = results.map((span, index) => ({
      ...claim(`finding-${index + 1}`, shorten(span.text), 'RESULT', span),
      category: 'RESULT',
      reportedDetails: [],
      importance: index === 0 ? 'PRIMARY' : 'SECONDARY',
    }));
    const limitations: Limitation[] = limitationSpans.map((span, index) => ({
      ...claim(`limitation-${index + 1}`, shorten(span.text), 'LIMITATION', span),
      category: 'LIMITATION',
      provenance: span.section === 'LIMITATIONS' ? 'AUTHOR_STATED' : 'SYSTEM_INFERENCE',
    }));
    const tailoredModules = mockTailoredModule(profile, input.spans);
    profile.adapters = tailoredModules.map((module) => module.kind);
    if (profile.contributionType === 'PROTOCOL') findings = [];

    return {
      schemaVersion: '2.0.0',
      analysisVersion: 'mock-4',
      metadata: {
        title: input.document.sourceName ?? null,
        authors: null,
        paperKind: 'Research paper',
        pageCount: input.document.pageCount,
        documentFingerprint: input.document.fingerprint,
      },
      profile,
      overview: [
        {
          ...claim(
            'overview-1',
            `Demo extraction: ${shorten(abstract.text, 220)}`,
            'OVERVIEW',
            abstract,
          ),
          category: 'OVERVIEW',
          role: 'MAIN_FINDING',
        },
      ],
      facts: [],
      tailoredModules,
      methods: methods.map((span, index) =>
        claim(`method-${index + 1}`, shorten(span.text), 'METHOD', span),
      ),
      findings,
      visualReferences,
      limitations,
      interpretationBoundaries: methods[0]
        ? [
            {
              ...claim(
                'boundary-1',
                'The conclusions should not be extended beyond the design, population, and outcomes described in the paper.',
                'CONTEXT',
                methods[0],
              ),
              category: 'CONTEXT',
              support: 'INFERRED_FROM_DESIGN',
              reasoning:
                'This boundary follows from the study design and scope shown in the linked passage.',
              provenance: 'SYSTEM_INFERENCE' as const,
            },
          ]
        : [],
    };
  }

  async verifyAnalysis(
    _input: AnalysePaperRequest,
    analysis: PaperAnalysis,
  ): Promise<VerificationResponse> {
    const claims = [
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
    return {
      verifications: claims.map((entry) => ({
        claimId: entry.id,
        support: entry.support,
        reason: 'Mock verifier retained the extraction status.',
      })),
    };
  }
}
