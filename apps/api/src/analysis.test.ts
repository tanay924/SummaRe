import { describe, expect, it, vi } from 'vitest';
import type { AnalysePaperRequest, PaperAnalysis } from '@research-skimmer/schemas';
import { analysePaper } from './analysis.js';
import { ServiceError } from './errors.js';
import type { PaperAnalysisProvider } from './providers/types.js';

const input: AnalysePaperRequest = {
  document: { fingerprint: 'abc', pageCount: 1 },
  spans: [{ id: 'p1-s1', pageIndex: 0, section: 'ABSTRACT', text: 'A supported source span.' }],
};

function analysisWithUnknownEvidence(): PaperAnalysis {
  return {
    schemaVersion: '1.0.0',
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
      evidence: [{ sourceSpanIds: ['p1-s1'] }],
      support: 'PARTIAL',
    },
    overview: [
      {
        id: 'overview-1',
        text: 'Unsupported reference.',
        plainText: 'Unsupported reference.',
        category: 'OVERVIEW',
        role: 'MAIN_FINDING',
        evidence: [{ sourceSpanIds: ['invented-id'] }],
        support: 'DIRECT',
      },
    ],
    facts: [],
    tailoredModules: [],
    methods: [],
    findings: [],
    visualReferences: [],
    limitations: [],
    interpretationBoundaries: [],
  };
}

function validAnalysis(paperLabel: string): PaperAnalysis {
  const isRandomized = /randomi[sz]ed/i.test(paperLabel);
  const isObservational = /cross[- ]sectional|observational|cohort|case[- ]control/i.test(
    paperLabel,
  );
  return {
    schemaVersion: '1.0.0',
    analysisVersion: 'test',
    metadata: {
      title: null,
      authors: null,
      paperKind: paperLabel,
      pageCount: 1,
      documentFingerprint: 'abc',
    },
    profile: {
      id: 'paper-profile',
      displayLabel: paperLabel,
      contributionType: isRandomized || isObservational ? 'EMPIRICAL_STUDY' : 'OTHER',
      methodologies: isRandomized
        ? ['RANDOMIZED_EXPERIMENT']
        : isObservational
          ? ['OBSERVATIONAL_CROSS_SECTIONAL']
          : ['OTHER'],
      domains: ['MEDICINE_HEALTH'],
      adapters: [],
      confidence: isRandomized || isObservational ? 'HIGH' : 'LOW',
      rationale: `The source describes a ${paperLabel}.`,
      evidence: [{ sourceSpanIds: ['p1-s1'] }],
      support: 'DIRECT',
    },
    overview: [],
    facts: [
      {
        id: 'fact-design',
        label: 'SUBJECT_OR_DATA',
        value: paperLabel,
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
      },
    ],
    tailoredModules: [],
    methods: [],
    findings: [],
    visualReferences: [],
    limitations: [],
    interpretationBoundaries: [],
  };
}

describe('analysis grounding', () => {
  it('keeps a verified visual reference only when it cites the matching caption span', async () => {
    const captionInput: AnalysePaperRequest = {
      ...input,
      spans: [
        ...input.spans,
        {
          id: 'p1-figure-1',
          pageIndex: 0,
          section: 'RESULTS',
          sourceKind: 'FIGURE_CAPTION',
          text: 'Figure 1. Primary outcome values for treatment and control.',
        },
      ],
    };
    const analysis = validAnalysis('Randomized trial');
    analysis.visualReferences = [
      {
        id: 'visual-1',
        kind: 'FIGURE',
        label: 'Figure 1',
        text: 'Figure 1 presents primary outcome values for treatment and control.',
        plainText: 'This figure compares primary outcomes for the two groups.',
        category: 'CONTEXT',
        evidence: [{ sourceSpanIds: ['p1-figure-1'] }],
        support: 'DIRECT',
      },
    ];
    const result = await analysePaper(captionInput, {
      analysePaper: async () => analysis,
      verifyAnalysis: async () => ({
        verifications: [
          { claimId: 'visual-1', support: 'DIRECT', reason: 'The caption directly supports it.' },
        ],
      }),
    });

    expect(result.visualReferences).toHaveLength(1);
    expect(result.visualReferences[0]?.evidence[0]?.sourceSpanIds).toEqual(['p1-figure-1']);
  });

  it('omits a visual reference still grounded in ordinary body text after one repair', async () => {
    const invalid = validAnalysis('Randomized trial');
    invalid.visualReferences = [
      {
        id: 'visual-1',
        kind: 'FIGURE',
        label: 'Figure 1',
        text: 'A visual claim.',
        plainText: 'A visual claim.',
        category: 'CONTEXT',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
      },
    ];
    const analyse = vi.fn(async () => invalid);

    const result = await analysePaper(input, {
      analysePaper: analyse,
      verifyAnalysis: async () => ({ verifications: [] }),
    });

    expect(result.visualReferences).toEqual([]);
    expect(analyse).toHaveBeenCalledTimes(2);
  });

  it('repairs once and then omits claims whose evidence ids are still invented', async () => {
    const analyse = vi.fn(async () => analysisWithUnknownEvidence());
    const onProgress = vi.fn();
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(async () => ({ verifications: [] })),
    };
    const result = await analysePaper(input, provider, { onProgress });

    expect(result.overview).toEqual([]);
    expect(analyse).toHaveBeenCalledTimes(2);
    expect(analyse.mock.calls[1]?.[1]?.reason).toContain('invented-id');
    expect(onProgress.mock.calls.flat()).toEqual([
      'ANALYSING',
      'REPAIRING',
      'VERIFYING',
      'FINALISING',
    ]);
  });

  it('still fails closed when repaired profile evidence has no valid source id', async () => {
    const invalid = analysisWithUnknownEvidence();
    invalid.profile.evidence = [{ sourceSpanIds: ['invented-profile-id'] }];
    const analyse = vi.fn(async () => invalid);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(async () => ({ verifications: [] })),
    };

    await expect(analysePaper(input, provider)).rejects.toThrow(
      'Paper profile paper-profile has no valid source span evidence',
    );
    expect(analyse).toHaveBeenCalledTimes(2);
  });

  it('repairs once and then rejects duplicate overview roles', async () => {
    const duplicate = validAnalysis('Research article');
    duplicate.overview = [
      {
        id: 'overview-1',
        text: 'First question.',
        plainText: 'First question.',
        category: 'OVERVIEW',
        role: 'QUESTION',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
      },
      {
        id: 'overview-2',
        text: 'Duplicate question.',
        plainText: 'Duplicate question.',
        category: 'OVERVIEW',
        role: 'QUESTION',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
      },
    ];
    const analyse = vi.fn(async () => duplicate);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(async () => ({ verifications: [] })),
    };

    await expect(analysePaper(input, provider)).rejects.toThrow('Duplicate overview role');
    expect(analyse).toHaveBeenCalledTimes(2);
  });

  it('does not retry provider capacity failures', async () => {
    const capacityError = new ServiceError({
      message: 'No capacity.',
      statusCode: 503,
      code: 'PROVIDER_CAPACITY',
    });
    const analyse = vi.fn(async () => {
      throw capacityError;
    });
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(),
    };
    await expect(analysePaper(input, provider)).rejects.toBe(capacityError);
    expect(analyse).toHaveBeenCalledTimes(1);
  });

  it('adds an evidence-linked causality boundary for observational designs', async () => {
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => validAnalysis('Cross-sectional study')),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.interpretationBoundaries).toEqual([
      expect.objectContaining({
        id: 'boundary-observational-causality',
        support: 'INFERRED_FROM_DESIGN',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
      }),
    ]);
    expect(result.interpretationBoundaries[0]?.plainText).toContain('cannot prove');
  });

  it('does not add the observational boundary to randomized trials', async () => {
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => validAnalysis('Randomized controlled trial')),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.interpretationBoundaries).toEqual([]);
  });

  it('does not mistake a non-randomized design for a randomized trial', async () => {
    const analysis = validAnalysis('Observational study');
    analysis.facts[0]!.value = 'Non-randomized controlled study';
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.interpretationBoundaries).toEqual([
      expect.objectContaining({ id: 'boundary-observational-causality' }),
    ]);
  });

  it('does not duplicate an existing causality boundary', async () => {
    const existing = validAnalysis('Cross-sectional study');
    existing.interpretationBoundaries.push({
      id: 'existing-boundary',
      text: 'The design shows associations rather than establishing direct standalone causation.',
      plainText: 'These results show a link rather than proving what caused it.',
      category: 'CONTEXT',
      evidence: [{ sourceSpanIds: ['p1-s1'] }],
      support: 'INFERRED_FROM_DESIGN',
      reasoning: 'The design has no randomized assignment.',
      provenance: 'SYSTEM_INFERENCE',
    });
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => existing),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
          {
            claimId: 'existing-boundary',
            support: 'INFERRED_FROM_DESIGN',
            reason: 'Valid design inference.',
          },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.interpretationBoundaries).toHaveLength(1);
    expect(result.interpretationBoundaries[0]?.id).toBe('existing-boundary');
  });

  it('omits a tailored module that does not match the classified methodologies', async () => {
    const invalid = validAnalysis('Research article');
    invalid.profile.adapters = ['ML_EVALUATION'];
    invalid.tailoredModules = [
      {
        kind: 'ML_EVALUATION',
        items: [
          {
            id: 'dataset',
            label: 'DATASETS',
            value: 'Fixture dataset',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const analyse = vi.fn(async () => invalid);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit profile.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile.adapters).toEqual([]);
    expect(result.tailoredModules).toEqual([]);
    expect(analyse).toHaveBeenCalledOnce();
  });

  it('falls back to the general view when profile evidence is not verified', async () => {
    const analysis = validAnalysis('Randomized controlled trial');
    analysis.profile.adapters = ['PARTICIPANTS_AND_DESIGN'];
    analysis.tailoredModules = [
      {
        kind: 'PARTICIPANTS_AND_DESIGN',
        items: [
          {
            id: 'sample',
            label: 'SAMPLE_SIZE',
            value: '120 participants',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({ verifications: [] })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile).toMatchObject({
      contributionType: 'OTHER',
      methodologies: ['OTHER'],
      adapters: [],
      confidence: 'LOW',
      support: 'UNRESOLVED',
    });
    expect(result.tailoredModules).toEqual([]);
  });

  it('does not derive a causality warning from an unverified design label', async () => {
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => validAnalysis('Cross-sectional study')),
      verifyAnalysis: vi.fn(async () => ({ verifications: [] })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile.contributionType).toBe('OTHER');
    expect(result.interpretationBoundaries).toEqual([]);
  });

  it('lowers high classification confidence when verification is only partial', async () => {
    const analysis = validAnalysis('Randomized controlled trial');
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'PARTIAL', reason: 'The domain is inferred.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'The design is explicit.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile).toMatchObject({ support: 'PARTIAL', confidence: 'MEDIUM' });
  });

  it('removes unverified tailored details instead of displaying unsupported fields', async () => {
    const analysis = validAnalysis('Randomized controlled trial');
    analysis.profile.adapters = ['PARTICIPANTS_AND_DESIGN'];
    analysis.tailoredModules = [
      {
        kind: 'PARTICIPANTS_AND_DESIGN',
        items: [
          {
            id: 'sample',
            label: 'SAMPLE_SIZE',
            value: '120 participants',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'sample', support: 'UNRESOLVED', reason: 'No adequate support.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.tailoredModules).toEqual([]);
  });

  it('omits ordinary claims that independent verification cannot support', async () => {
    const analysis = validAnalysis('Randomized controlled trial');
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'UNRESOLVED', reason: 'No adequate support.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.facts).toEqual([]);
  });

  it('does not present a design inference as an author-stated limitation', async () => {
    const analysis = validAnalysis('Observational study');
    analysis.limitations = [
      {
        id: 'limitation-1',
        text: 'The sample may not generalize beyond the study setting.',
        plainText: 'The result may not apply elsewhere.',
        category: 'LIMITATION',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
        provenance: 'AUTHOR_STATED',
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
          {
            claimId: 'limitation-1',
            support: 'INFERRED_FROM_DESIGN',
            reason: 'The passage does not state this as an author limitation.',
          },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.limitations[0]?.provenance).toBe('SYSTEM_INFERENCE');
  });

  it('omits participant modules for non-participant natural-science observations', async () => {
    const analysis = validAnalysis('Observational study');
    analysis.profile.methodologies = ['OBSERVATIONAL_OTHER'];
    analysis.profile.domains = ['NATURAL_SCIENCE'];
    analysis.profile.adapters = ['PARTICIPANTS_AND_DESIGN'];
    analysis.tailoredModules = [
      {
        kind: 'PARTICIPANTS_AND_DESIGN',
        items: [
          {
            id: 'sample',
            label: 'SAMPLE_SIZE',
            value: 'Two detectors',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const analyse = vi.fn(async () => analysis);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile.adapters).toEqual([]);
    expect(result.tailoredModules).toEqual([]);
    expect(analyse).toHaveBeenCalledOnce();
  });

  it('keeps a non-clinical natural-science experiment out of medicine and generic observation', async () => {
    const analysis = validAnalysis('Laboratory experiment');
    analysis.profile = {
      ...analysis.profile,
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['LAB_EXPERIMENT', 'OBSERVATIONAL_OTHER'],
      domains: ['MEDICINE_HEALTH', 'NATURAL_SCIENCE'],
      adapters: ['EXPERIMENTAL_SCIENCE'],
      confidence: 'HIGH',
    };
    analysis.tailoredModules = [
      {
        kind: 'EXPERIMENTAL_SCIENCE',
        items: [
          {
            id: 'experimental-system',
            label: 'EXPERIMENTAL_SYSTEM',
            value: 'Soil samples under controlled laboratory conditions',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Explicit profile.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
          {
            claimId: 'experimental-system',
            support: 'DIRECT',
            reason: 'Explicit experimental system.',
          },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile.domains).toEqual(['NATURAL_SCIENCE']);
    expect(result.profile.methodologies).toEqual(['LAB_EXPERIMENT']);
    expect(result.profile.adapters).toEqual(['EXPERIMENTAL_SCIENCE']);
  });

  it('rechecks adapter applicability after profile-facet verification', async () => {
    const analysis = validAnalysis('Observational study');
    analysis.profile.methodologies = ['OBSERVATIONAL_OTHER'];
    analysis.profile.domains = ['MULTIDISCIPLINARY', 'NATURAL_SCIENCE'];
    analysis.profile.adapters = ['PARTICIPANTS_AND_DESIGN'];
    analysis.tailoredModules = [
      {
        kind: 'PARTICIPANTS_AND_DESIGN',
        items: [
          {
            id: 'sample',
            label: 'SAMPLE_SIZE',
            value: 'Two detectors',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          {
            claimId: 'paper-profile:contribution:EMPIRICAL_STUDY',
            support: 'DIRECT',
            reason: 'Empirical result.',
          },
          {
            claimId: 'paper-profile:methodology:OBSERVATIONAL_OTHER',
            support: 'DIRECT',
            reason: 'Observation is explicit.',
          },
          {
            claimId: 'paper-profile:domain:MULTIDISCIPLINARY',
            support: 'UNRESOLVED',
            reason: 'No multidisciplinary subject.',
          },
          {
            claimId: 'paper-profile:domain:NATURAL_SCIENCE',
            support: 'DIRECT',
            reason: 'Natural-science subject.',
          },
          {
            claimId: 'paper-profile:adapter:PARTICIPANTS_AND_DESIGN',
            support: 'DIRECT',
            reason: 'The sample size is explicit.',
          },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'Explicit design.' },
          { claimId: 'sample', support: 'DIRECT', reason: 'Explicit number.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile.domains).toEqual(['NATURAL_SCIENCE']);
    expect(result.profile.adapters).toEqual([]);
    expect(result.tailoredModules).toEqual([]);
  });

  it('normalizes secondary taxonomy labels without paper-specific exceptions', async () => {
    const verificationFor = (extraIds: string[] = []) => ({
      verifications: [
        { claimId: 'paper-profile', support: 'DIRECT' as const, reason: 'Explicit profile.' },
        { claimId: 'fact-design', support: 'DIRECT' as const, reason: 'Explicit design.' },
        ...extraIds.map((claimId) => ({
          claimId,
          support: 'DIRECT' as const,
          reason: 'Explicit detail.',
        })),
      ],
    });

    const cohort = validAnalysis('Observational cohort study');
    cohort.profile.methodologies = ['OBSERVATIONAL_COHORT', 'SURVEY'];
    const cohortResult = await analysePaper(input, {
      analysePaper: vi.fn(async () => cohort),
      verifyAnalysis: vi.fn(async () => verificationFor()),
    });
    expect(cohortResult.profile.methodologies).toEqual(['OBSERVATIONAL_COHORT']);

    const theory = validAnalysis('Theoretical analysis');
    theory.profile.contributionType = 'THEORETICAL_CONCEPTUAL';
    theory.profile.methodologies = ['THEORETICAL_ANALYSIS', 'SIMULATION_MODELING', 'ML_BENCHMARK'];
    theory.profile.domains = ['COMPUTER_SCIENCE'];
    const theoryResult = await analysePaper(input, {
      analysePaper: vi.fn(async () => theory),
      verifyAnalysis: vi.fn(async () => verificationFor()),
    });
    expect(theoryResult.profile.methodologies).toEqual(['THEORETICAL_ANALYSIS']);

    const naturalObservation = validAnalysis('Observational study');
    naturalObservation.profile.methodologies = ['OBSERVATIONAL_OTHER', 'SYSTEMS_EVALUATION'];
    naturalObservation.profile.domains = ['NATURAL_SCIENCE', 'COMPUTER_SCIENCE'];
    naturalObservation.profile.adapters = ['SYSTEMS_EVALUATION'];
    naturalObservation.tailoredModules = [
      {
        kind: 'SYSTEMS_EVALUATION',
        items: [
          {
            id: 'system-detail',
            label: 'SYSTEM_OR_TECHNIQUE',
            value: 'A scientific detector',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const naturalResult = await analysePaper(input, {
      analysePaper: vi.fn(async () => naturalObservation),
      verifyAnalysis: vi.fn(async () => verificationFor(['system-detail'])),
    });
    expect(naturalResult.profile).toMatchObject({
      methodologies: ['OBSERVATIONAL_OTHER'],
      domains: ['NATURAL_SCIENCE'],
      adapters: [],
    });
    expect(naturalResult.tailoredModules).toEqual([]);

    const naturalExperiment = validAnalysis('Laboratory observation');
    naturalExperiment.profile.methodologies = ['OBSERVATIONAL_COHORT', 'LAB_EXPERIMENT'];
    naturalExperiment.profile.domains = ['NATURAL_SCIENCE'];
    const naturalExperimentResult = await analysePaper(input, {
      analysePaper: vi.fn(async () => naturalExperiment),
      verifyAnalysis: vi.fn(async () => verificationFor()),
    });
    expect(naturalExperimentResult.profile.methodologies).toEqual(['LAB_EXPERIMENT']);

    const mlEvaluation = validAnalysis('Machine-learning benchmark');
    mlEvaluation.profile.methodologies = ['ML_BENCHMARK', 'SYSTEMS_EVALUATION'];
    mlEvaluation.profile.domains = ['COMPUTER_SCIENCE'];
    const mlResult = await analysePaper(input, {
      analysePaper: vi.fn(async () => mlEvaluation),
      verifyAnalysis: vi.fn(async () => verificationFor()),
    });
    expect(mlResult.profile.methodologies).toEqual(['ML_BENCHMARK']);
  });

  it('rejects duplicate tailored labels and requests one repair', async () => {
    const invalid = validAnalysis('Randomized controlled trial');
    invalid.profile.adapters = ['PARTICIPANTS_AND_DESIGN'];
    invalid.tailoredModules = [
      {
        kind: 'PARTICIPANTS_AND_DESIGN',
        items: [
          {
            id: 'sample-1',
            label: 'SAMPLE_SIZE',
            value: '120 participants',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
          {
            id: 'sample-2',
            label: 'SAMPLE_SIZE',
            value: 'A sample of 120',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const analyse = vi.fn(async () => invalid);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(),
    };

    await expect(analysePaper(input, provider)).rejects.toThrow(
      'Duplicate tailored detail label: SAMPLE_SIZE',
    );
    expect(analyse).toHaveBeenCalledTimes(2);
  });

  it('keeps multiple verified adapters for a cross-cutting paper', async () => {
    const analysis = validAnalysis('Machine-learning systems evaluation');
    analysis.profile = {
      ...analysis.profile,
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['ML_BENCHMARK', 'SYSTEMS_EVALUATION'],
      domains: ['COMPUTER_SCIENCE'],
      adapters: ['ML_EVALUATION', 'SYSTEMS_EVALUATION'],
      confidence: 'HIGH',
    };
    analysis.tailoredModules = [
      {
        kind: 'ML_EVALUATION',
        items: [
          {
            id: 'ml-metric',
            label: 'METRICS',
            value: 'Accuracy',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
      {
        kind: 'SYSTEMS_EVALUATION',
        items: [
          {
            id: 'systems-metric',
            label: 'PERFORMANCE_METRICS',
            value: 'Request throughput',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'paper-profile', support: 'DIRECT', reason: 'Both methods are explicit.' },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'The paper describes the design.' },
          { claimId: 'ml-metric', support: 'DIRECT', reason: 'The metric is explicit.' },
          { claimId: 'systems-metric', support: 'DIRECT', reason: 'The metric is explicit.' },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile.adapters).toEqual(['ML_EVALUATION', 'SYSTEMS_EVALUATION']);
    expect(result.tailoredModules.map((module) => module.kind)).toEqual([
      'ML_EVALUATION',
      'SYSTEMS_EVALUATION',
    ]);
  });

  it('removes an unsupported profile facet without discarding supported facets', async () => {
    const analysis = validAnalysis('Econometric evaluation');
    analysis.profile = {
      ...analysis.profile,
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['OBSERVATIONAL_COHORT', 'ECONOMETRIC_ANALYSIS'],
      domains: ['ECONOMICS_BUSINESS'],
      adapters: ['ECONOMETRIC_ANALYSIS'],
      confidence: 'HIGH',
    };
    analysis.tailoredModules = [
      {
        kind: 'ECONOMETRIC_ANALYSIS',
        items: [
          {
            id: 'identification',
            label: 'IDENTIFICATION_STRATEGY',
            value: 'Difference-in-differences',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
            support: 'DIRECT',
          },
        ],
      },
    ];
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => analysis),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          {
            claimId: 'paper-profile:contribution:EMPIRICAL_STUDY',
            support: 'DIRECT',
            reason: 'Completed empirical results are reported.',
          },
          {
            claimId: 'paper-profile:methodology:OBSERVATIONAL_COHORT',
            support: 'UNRESOLVED',
            reason: 'No defined cohort is followed.',
          },
          {
            claimId: 'paper-profile:methodology:ECONOMETRIC_ANALYSIS',
            support: 'DIRECT',
            reason: 'The identification strategy is explicit.',
          },
          {
            claimId: 'paper-profile:domain:ECONOMICS_BUSINESS',
            support: 'DIRECT',
            reason: 'The research subject is an economic market.',
          },
          {
            claimId: 'paper-profile:adapter:ECONOMETRIC_ANALYSIS',
            support: 'DIRECT',
            reason: 'Econometric details are central.',
          },
          { claimId: 'fact-design', support: 'DIRECT', reason: 'The paper describes the design.' },
          {
            claimId: 'identification',
            support: 'DIRECT',
            reason: 'The method is explicit.',
          },
        ],
      })),
    };

    const result = await analysePaper(input, provider);

    expect(result.profile).toMatchObject({
      methodologies: ['ECONOMETRIC_ANALYSIS'],
      adapters: ['ECONOMETRIC_ANALYSIS'],
      support: 'PARTIAL',
      confidence: 'MEDIUM',
    });
    expect(result.tailoredModules).toHaveLength(1);
  });

  it('rejects duplicate methodology facets and requests one repair', async () => {
    const invalid = validAnalysis('Machine-learning benchmark');
    invalid.profile = {
      ...invalid.profile,
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['ML_BENCHMARK', 'ML_BENCHMARK'],
      domains: ['COMPUTER_SCIENCE'],
    };
    const analyse = vi.fn(async () => invalid);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(),
    };

    await expect(analysePaper(input, provider)).rejects.toThrow(
      'Paper profile methodologies must be unique',
    );
    expect(analyse).toHaveBeenCalledTimes(2);
  });

  it('rejects completed findings in a protocol and requests one repair', async () => {
    const invalid = validAnalysis('Study protocol');
    invalid.profile = {
      ...invalid.profile,
      contributionType: 'PROTOCOL',
      methodologies: ['OTHER'],
      domains: ['MEDICINE_HEALTH'],
    };
    invalid.findings = [
      {
        id: 'future-result',
        text: 'The planned intervention improved the outcome.',
        plainText: 'The planned intervention improved the outcome.',
        category: 'RESULT',
        evidence: [{ sourceSpanIds: ['p1-s1'] }],
        support: 'DIRECT',
        reportedDetails: [],
        importance: 'PRIMARY',
      },
    ];
    const analyse = vi.fn(async () => invalid);
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(),
    };

    await expect(analysePaper(input, provider)).rejects.toThrow(
      'Protocol papers cannot contain completed study findings.',
    );
    expect(analyse).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed verification IDs', async () => {
    const provider: PaperAnalysisProvider = {
      analysePaper: vi.fn(async () => validAnalysis('Research article')),
      verifyAnalysis: vi.fn(async () => ({
        verifications: [
          { claimId: 'invented-verification-id', support: 'DIRECT', reason: 'Invalid ID.' },
        ],
      })),
    };

    await expect(analysePaper(input, provider)).rejects.toThrow(
      'Verification returned an unknown analysis id',
    );
  });

  it('rejects invalid source maps before invoking a paid provider', async () => {
    const analyse = vi.fn(async () => validAnalysis('Research article'));
    const provider: PaperAnalysisProvider = {
      analysePaper: analyse,
      verifyAnalysis: vi.fn(),
    };
    const duplicateInput: AnalysePaperRequest = {
      ...input,
      spans: [...input.spans, { ...input.spans[0]! }],
    };

    await expect(analysePaper(duplicateInput, provider)).rejects.toThrow(
      'Source span IDs must be unique',
    );
    expect(analyse).not.toHaveBeenCalled();

    const outsidePage: AnalysePaperRequest = {
      ...input,
      spans: [{ ...input.spans[0]!, pageIndex: 1 }],
    };
    await expect(analysePaper(outsidePage, provider)).rejects.toThrow(
      'references a page outside the document',
    );
    expect(analyse).not.toHaveBeenCalled();
  });
});
