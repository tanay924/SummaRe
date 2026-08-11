import type { AnalysisAdapter, SourceSpanInput } from '@research-skimmer/schemas';

export type RoutingHint = {
  adapter: AnalysisAdapter;
  score: number;
  matchedSignals: string[];
  sourceSpanIds: string[];
};

type RoutingSignal = {
  label: string;
  pattern: RegExp;
  weight: number;
};

type RoutingRule = {
  adapter: AnalysisAdapter;
  threshold: number;
  signals: RoutingSignal[];
};

const RULES: RoutingRule[] = [
  {
    adapter: 'EVIDENCE_SYNTHESIS',
    threshold: 4,
    signals: [
      { label: 'meta-analysis', pattern: /\bmeta[- ]analys(?:is|es|ed|ing)\b/i, weight: 4 },
      {
        label: 'systematic-review process',
        pattern: /\bsystematic review\b|\bPRISMA\b|\bsearch strateg(?:y|ies)\b/i,
        weight: 3,
      },
      {
        label: 'pooled synthesis',
        pattern: /\bpooled (?:effect|estimate|analysis)\b|\brandom[- ]effects? model\b/i,
        weight: 3,
      },
      {
        label: 'study selection',
        pattern: /\bincluded studies\b|\beligibility criteria\b|\brisk of bias\b/i,
        weight: 2,
      },
    ],
  },
  {
    adapter: 'PARTICIPANTS_AND_DESIGN',
    threshold: 4,
    signals: [
      {
        label: 'human or animal participants',
        pattern:
          /\bparticipants?\b|\bpatients?\b|\brespondents?\b|\bcaregivers?\b|\b(?:men|women|adults|children|workers)\b/i,
        weight: 2,
      },
      {
        label: 'participant-study design',
        pattern:
          /\brandomi[sz](?:ed|ation)\b|\bcohort\b|\bcase[- ]control\b|\bcross[- ]sectional\b/i,
        weight: 2,
      },
      {
        label: 'participant-study reporting',
        pattern: /\bsample size\b|\bprimary (?:outcome|endpoint)\b|\bfollow[- ]up\b|\battrition\b/i,
        weight: 2,
      },
      {
        label: 'intervention or exposure',
        pattern: /\bintervention\b|\bplacebo\b|\bexposure\b|\badverse events?\b/i,
        weight: 1,
      },
    ],
  },
  {
    adapter: 'QUALITATIVE_ANALYSIS',
    threshold: 4,
    signals: [
      {
        label: 'qualitative data collection',
        pattern:
          /\bqualitative (?:study|research|interview)\b|\bsemi[- ]structured interviews?\b|\bfocus groups?\b/i,
        weight: 4,
      },
      {
        label: 'qualitative analysis',
        pattern:
          /\bthematic analysis\b|\bframework analysis\b|\bgrounded theory\b|\binterpretative phenomenological\b/i,
        weight: 3,
      },
      {
        label: 'qualitative rigor',
        pattern: /\bdata saturation\b|\breflexiv(?:e|ity)\b|\bcoding framework\b|\bNVivo\b/i,
        weight: 2,
      },
    ],
  },
  {
    adapter: 'ML_EVALUATION',
    threshold: 5,
    signals: [
      {
        label: 'machine-learning task',
        pattern:
          /\bmachine learning\b|\bdeep learning\b|\bneural network\b|\blanguage model\b|\bclassifier\b/i,
        weight: 2,
      },
      {
        label: 'dataset split or benchmark',
        pattern:
          /\bbenchmark(?:ing|s|ed)?\b|\bdatasets?\b|\btest set\b|\btraining set\b|\bvalidation set\b/i,
        weight: 2,
      },
      {
        label: 'model-quality metric',
        pattern:
          /\baccuracy\b|\bF1(?: score)?\b|\bAUROC\b|\bBLEU\b|\bROUGE\b|\bperplexity\b|\btop[- ]1\b/i,
        weight: 2,
      },
      {
        label: 'comparative model evaluation',
        pattern: /\bablation\b|\bbaseline models?\b|\bstate[- ]of[- ]the[- ]art\b/i,
        weight: 2,
      },
    ],
  },
  {
    adapter: 'SYSTEMS_EVALUATION',
    threshold: 4,
    signals: [
      {
        label: 'systems performance metric',
        pattern:
          /\bthroughput\b|\blatenc(?:y|ies)\b|\brequests? per second\b|\btokens? per second\b/i,
        weight: 3,
      },
      {
        label: 'systems evaluation',
        pattern:
          /\bdistributed system\b|\bserving system\b|\bsystem performance\b|\bscalab(?:le|ility)\b/i,
        weight: 2,
      },
      {
        label: 'workload or resource use',
        pattern: /\bworkloads?\b|\bGPU memory\b|\bresource utili[sz]ation\b|\bspeedup\b/i,
        weight: 2,
      },
    ],
  },
  {
    adapter: 'ECONOMETRIC_ANALYSIS',
    threshold: 4,
    signals: [
      {
        label: 'econometric identification',
        pattern:
          /\binstrumental variables?\b|\bdifference[- ]in[- ]differences\b|\bregression discontinuity\b|\bsynthetic control\b/i,
        weight: 5,
      },
      {
        label: 'econometric specification',
        pattern:
          /\bfixed effects?\b|\bclustered standard errors?\b|\bidentification strategy\b|\bendogene(?:ity|ous)\b/i,
        weight: 2,
      },
      {
        label: 'causal estimation',
        pattern: /\btreatment effects?\b|\bcounterfactual\b|\bpanel data\b/i,
        weight: 1,
      },
    ],
  },
  {
    adapter: 'EXPERIMENTAL_SCIENCE',
    threshold: 4,
    signals: [
      {
        label: 'controlled laboratory work',
        pattern:
          /\blaboratory experiment\b|\blab experiment\b|\bexperimental (?:setup|system|conditions?)\b|\bcontrolled laboratory experiment\b/i,
        weight: 4,
      },
      {
        label: 'experimental material or organism',
        pattern:
          /\breplicates?\b|\bassays?\b|\bincubat(?:e|ed|ion)\b|\bmicroscop(?:e|y|ic)\b|\bcell cultures?\b|\bsoil samples?\b|\bmosquito(?:es)?\b/i,
        weight: 2,
      },
      {
        label: 'experimental measurement',
        pattern: /\binstrumentation\b|\bmeasurement uncertainty\b|\bexperimental measurements?\b/i,
        weight: 2,
      },
      {
        label: 'experimental controls',
        pattern: /\bcontrol conditions?\b|\buntreated controls?\b|\bcontrol samples?\b/i,
        weight: 1,
      },
    ],
  },
  {
    adapter: 'SIMULATION_MODELING',
    threshold: 4,
    signals: [
      {
        label: 'simulation',
        pattern: /\bsimulations?\b|\bsimulated\b|\bMonte Carlo\b|\bnumerical model\b/i,
        weight: 3,
      },
      {
        label: 'model configuration',
        pattern:
          /\binitial conditions?\b|\bmodel parameters?\b|\bsensitivity analysis\b|\bcalibrat(?:e|ed|ion)\b/i,
        weight: 2,
      },
      {
        label: 'computational model',
        pattern: /\bcomputational model\b|\bagent[- ]based model\b|\bfinite[- ]element\b/i,
        weight: 2,
      },
      {
        label: 'simulation design',
        pattern:
          /\bdata[- ]generating process\b|\bDGPs?\b|\bfinite[- ]sample performance\b|\bsimulation (?:design|study|scenario|evidence)\b/i,
        weight: 2,
      },
    ],
  },
  {
    adapter: 'THEORETICAL_ANALYSIS',
    threshold: 4,
    signals: [
      {
        label: 'formal result',
        pattern: /\b(?:theorem|proposition|lemma|corollary)\b|\bwe (?:prove|show formally)\b/i,
        weight: 3,
      },
      {
        label: 'proof structure',
        pattern: /\bproof(?:s| sketch| technique| strategy)?\b|\bformal analysis\b/i,
        weight: 2,
      },
      {
        label: 'formal assumptions',
        pattern: /\bunder (?:the|these|our) assumptions?\b|\bassumption \d+\b/i,
        weight: 2,
      },
      {
        label: 'theoretical bounds',
        pattern:
          /\b(?:upper|lower|error|regret|sample complexity) bound\b|\bconvergence guarantee\b/i,
        weight: 2,
      },
    ],
  },
];

const SECTION_RANK: Record<string, number> = {
  ABSTRACT: 0,
  METHODS: 1,
  RESULTS: 2,
  LIMITATIONS: 3,
  DISCUSSION: 4,
  CONCLUSION: 5,
  INTRODUCTION: 6,
  BACKGROUND: 7,
  OTHER: 8,
};

export function detectRoutingHints(spans: SourceSpanInput[]): RoutingHint[] {
  const hints = RULES.flatMap((rule) => {
    let score = 0;
    const matchedSignals: string[] = [];
    const evidence = new Map<string, SourceSpanInput>();
    for (const signal of rule.signals) {
      const matches = spans.filter((span) => signal.pattern.test(span.text));
      if (matches.length === 0) continue;
      score += signal.weight;
      matchedSignals.push(signal.label);
      matches.forEach((span) => evidence.set(span.id, span));
    }
    if (score < rule.threshold) return [];
    const sourceSpanIds = [...evidence.values()]
      .sort(
        (left, right) =>
          (SECTION_RANK[left.section ?? 'OTHER'] ?? 9) -
            (SECTION_RANK[right.section ?? 'OTHER'] ?? 9) || left.pageIndex - right.pageIndex,
      )
      .slice(0, 4)
      .map((span) => span.id);
    return [{ adapter: rule.adapter, score, matchedSignals, sourceSpanIds }];
  });

  const adapters = new Set(hints.map((hint) => hint.adapter));
  const filtered = hints.filter((hint) => {
    if (hint.adapter !== 'PARTICIPANTS_AND_DESIGN') return true;
    if (adapters.has('EVIDENCE_SYNTHESIS')) return false;
    if (
      adapters.has('QUALITATIVE_ANALYSIS') &&
      !hint.matchedSignals.includes('participant-study design')
    ) {
      return false;
    }
    return true;
  });

  return filtered.sort((left, right) => right.score - left.score).slice(0, 5);
}
