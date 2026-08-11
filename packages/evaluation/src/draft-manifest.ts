import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type {
  AnalysisAdapter,
  ContributionType,
  Methodology,
  PaperDomain,
} from '@research-skimmer/schemas';
import { benchmarkManifestSchema, type BenchmarkPaper } from './schema.js';

type Seed = {
  id: string;
  repository: 'EUROPE_PMC' | 'ARXIV';
  identifier: string;
  contributionType: ContributionType;
  methodologies: Methodology[];
  domains: PaperDomain[];
  adapters: AnalysisAdapter[];
  layout: BenchmarkPaper['layout'];
  expectedCompatibility?: BenchmarkPaper['expectedCompatibility'];
};

const europePmc = (
  id: string,
  identifier: string,
  contributionType: ContributionType,
  methodologies: Methodology[],
  domains: PaperDomain[],
  adapters: AnalysisAdapter[],
  layout: BenchmarkPaper['layout'] = 'SINGLE_COLUMN',
): Seed => ({
  id,
  repository: 'EUROPE_PMC',
  identifier,
  contributionType,
  methodologies,
  domains,
  adapters,
  layout,
});

const arxiv = (
  id: string,
  identifier: string,
  contributionType: ContributionType,
  methodologies: Methodology[],
  domains: PaperDomain[],
  adapters: AnalysisAdapter[],
  layout: BenchmarkPaper['layout'] = 'TWO_COLUMN',
  expectedCompatibility: BenchmarkPaper['expectedCompatibility'] = 'SUPPORTED',
): Seed => ({
  id,
  repository: 'ARXIV',
  identifier,
  contributionType,
  methodologies,
  domains,
  adapters,
  layout,
  expectedCompatibility,
});

const seeds: Seed[] = [
  europePmc(
    'comorbidities-covid-meta',
    'PMC7194638',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW', 'META_ANALYSIS'],
    ['MEDICINE_HEALTH'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'mental-disorder-onset-meta',
    'PMC8960395',
    'EVIDENCE_REVIEW',
    ['META_ANALYSIS'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'healthcare-workers-mental-health-meta',
    'PMC7206431',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW', 'META_ANALYSIS'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'chronic-kidney-disease-meta',
    'PMC4934905',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW', 'META_ANALYSIS'],
    ['MEDICINE_HEALTH'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'covid-general-mental-health-review',
    'PMC7413844',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'polypharmacy-definitions-review',
    'PMC5635569',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW'],
    ['MEDICINE_HEALTH'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'global-autism-prevalence-review',
    'PMC9310578',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW'],
    ['MEDICINE_HEALTH'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'implicit-bias-healthcare-review',
    'PMC5333436',
    'EVIDENCE_REVIEW',
    ['SYSTEMATIC_REVIEW'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['EVIDENCE_SYNTHESIS'],
  ),
  europePmc(
    'bnt162b2-vaccine-rct',
    'PMC7745181',
    'EMPIRICAL_STUDY',
    ['RANDOMIZED_EXPERIMENT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
    'TABLE_HEAVY',
  ),
  europePmc(
    'mrna1273-vaccine-rct',
    'PMC7787219',
    'EMPIRICAL_STUDY',
    ['RANDOMIZED_EXPERIMENT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
    'TABLE_HEAVY',
  ),
  europePmc(
    'dexamethasone-covid-rct',
    'PMC7383595',
    'EMPIRICAL_STUDY',
    ['RANDOMIZED_EXPERIMENT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
  ),
  europePmc(
    'remdesivir-severe-covid-rct',
    'PMC7190303',
    'EMPIRICAL_STUDY',
    ['RANDOMIZED_EXPERIMENT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
    'TABLE_HEAVY',
  ),
  europePmc(
    'thrombosis-covid-cohort',
    'PMC7197634',
    'EMPIRICAL_STUDY',
    ['OBSERVATIONAL_COHORT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
  ),
  europePmc(
    'kidney-disease-covid-cohort',
    'PMC7110296',
    'EMPIRICAL_STUDY',
    ['OBSERVATIONAL_COHORT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
  ),
  europePmc(
    'critical-covid-nyc-cohort',
    'PMC7237188',
    'EMPIRICAL_STUDY',
    ['OBSERVATIONAL_COHORT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
    'TABLE_HEAVY',
  ),
  europePmc(
    'frontline-worker-covid-cohort',
    'PMC7491202',
    'EMPIRICAL_STUDY',
    ['OBSERVATIONAL_COHORT'],
    ['MEDICINE_HEALTH'],
    ['PARTICIPANTS_AND_DESIGN'],
  ),
  europePmc(
    'providers-covid-qualitative',
    'PMC7190296',
    'EMPIRICAL_STUDY',
    ['QUALITATIVE'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['QUALITATIVE_ANALYSIS'],
    'MIXED',
  ),
  europePmc(
    'caregivers-covid-qualitative',
    'PMC7141468',
    'EMPIRICAL_STUDY',
    ['QUALITATIVE'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['QUALITATIVE_ANALYSIS'],
  ),
  europePmc(
    'long-covid-services-qualitative',
    'PMC7750006',
    'EMPIRICAL_STUDY',
    ['QUALITATIVE'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['QUALITATIVE_ANALYSIS'],
  ),
  europePmc(
    'video-consulting-qualitative',
    'PMC6617540',
    'EMPIRICAL_STUDY',
    ['QUALITATIVE'],
    ['MEDICINE_HEALTH', 'SOCIAL_SCIENCE'],
    ['QUALITATIVE_ANALYSIS'],
  ),
  europePmc(
    'cells-outer-space-lab',
    'PMC7479814',
    'EMPIRICAL_STUDY',
    ['LAB_EXPERIMENT'],
    ['NATURAL_SCIENCE'],
    ['EXPERIMENTAL_SCIENCE'],
  ),
  europePmc(
    'petroleum-soil-communities-lab',
    'PMC7794381',
    'EMPIRICAL_STUDY',
    ['LAB_EXPERIMENT'],
    ['NATURAL_SCIENCE'],
    ['EXPERIMENTAL_SCIENCE'],
  ),
  europePmc(
    'roots-compact-soil-lab',
    'PMC6838105',
    'EMPIRICAL_STUDY',
    ['LAB_EXPERIMENT'],
    ['NATURAL_SCIENCE', 'ENGINEERING'],
    ['EXPERIMENTAL_SCIENCE'],
  ),
  europePmc(
    'temperature-mosquito-lab',
    'PMC7698496',
    'EMPIRICAL_STUDY',
    ['LAB_EXPERIMENT'],
    ['NATURAL_SCIENCE'],
    ['EXPERIMENTAL_SCIENCE'],
  ),
  arxiv(
    'resnet',
    '1512.03385',
    'METHODS_PAPER',
    ['ML_BENCHMARK'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION'],
    'TWO_COLUMN',
  ),
  arxiv(
    'attention-transformer',
    '1706.03762',
    'METHODS_PAPER',
    ['ML_BENCHMARK'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION'],
    'SINGLE_COLUMN',
  ),
  arxiv(
    'bert',
    '1810.04805',
    'METHODS_PAPER',
    ['ML_BENCHMARK'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION'],
    'TWO_COLUMN',
  ),
  arxiv(
    'unet',
    '1505.04597',
    'METHODS_PAPER',
    ['ML_BENCHMARK'],
    ['COMPUTER_SCIENCE', 'MEDICINE_HEALTH'],
    ['ML_EVALUATION'],
    'TWO_COLUMN',
  ),
  arxiv(
    'flashattention',
    '2205.14135',
    'METHODS_PAPER',
    ['ML_BENCHMARK', 'SYSTEMS_EVALUATION'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION', 'SYSTEMS_EVALUATION'],
    'TWO_COLUMN',
    'SUPPORTED',
  ),
  arxiv(
    'vllm',
    '2309.06180',
    'METHODS_PAPER',
    ['SYSTEMS_EVALUATION'],
    ['COMPUTER_SCIENCE'],
    ['SYSTEMS_EVALUATION'],
    'TWO_COLUMN',
  ),
  arxiv(
    'zero-memory-optimization',
    '1910.02054',
    'METHODS_PAPER',
    ['ML_BENCHMARK', 'SYSTEMS_EVALUATION'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION', 'SYSTEMS_EVALUATION'],
    'TWO_COLUMN',
  ),
  arxiv(
    'ray-distributed-framework',
    '1712.05889',
    'METHODS_PAPER',
    ['SYSTEMS_EVALUATION'],
    ['COMPUTER_SCIENCE'],
    ['SYSTEMS_EVALUATION'],
    'TWO_COLUMN',
  ),
  arxiv(
    'virtual-economy-market-interventions',
    '2210.07970',
    'EMPIRICAL_STUDY',
    ['ECONOMETRIC_ANALYSIS'],
    ['ECONOMICS_BUSINESS', 'COMPUTER_SCIENCE'],
    ['ECONOMETRIC_ANALYSIS'],
    'TWO_COLUMN',
  ),
  arxiv(
    'judge-design-clustering',
    '2406.09473',
    'METHODS_PAPER',
    ['ECONOMETRIC_ANALYSIS', 'SIMULATION_MODELING'],
    ['ECONOMICS_BUSINESS'],
    ['ECONOMETRIC_ANALYSIS', 'SIMULATION_MODELING'],
    'EQUATION_HEAVY',
    'SUPPORTED',
  ),
  arxiv(
    'regularized-deepiv',
    '2403.04236',
    'METHODS_PAPER',
    ['ECONOMETRIC_ANALYSIS', 'SIMULATION_MODELING'],
    ['ECONOMICS_BUSINESS', 'COMPUTER_SCIENCE'],
    ['ECONOMETRIC_ANALYSIS', 'SIMULATION_MODELING'],
    'EQUATION_HEAVY',
    'SUPPORTED',
  ),
  arxiv(
    'rd-external-validity',
    '2509.26380',
    'METHODS_PAPER',
    ['ECONOMETRIC_ANALYSIS', 'SIMULATION_MODELING'],
    ['ECONOMICS_BUSINESS'],
    ['ECONOMETRIC_ANALYSIS', 'SIMULATION_MODELING'],
    'EQUATION_HEAVY',
    'SUPPORTED',
  ),
  arxiv(
    'neural-tangent-kernel',
    '1806.07572',
    'THEORETICAL_CONCEPTUAL',
    ['THEORETICAL_ANALYSIS'],
    ['COMPUTER_SCIENCE'],
    [],
    'EQUATION_HEAVY',
  ),
  arxiv(
    'neural-scaling-laws',
    '2001.08361',
    'EMPIRICAL_STUDY',
    ['ML_BENCHMARK', 'SIMULATION_MODELING'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION', 'SIMULATION_MODELING'],
    'MIXED',
  ),
  arxiv(
    'deep-double-descent',
    '1912.02292',
    'EMPIRICAL_STUDY',
    ['ML_BENCHMARK', 'THEORETICAL_ANALYSIS'],
    ['COMPUTER_SCIENCE'],
    ['ML_EVALUATION'],
    'MIXED',
  ),
  arxiv(
    'gravitational-waves',
    '1602.03837',
    'EMPIRICAL_STUDY',
    ['OBSERVATIONAL_OTHER'],
    ['NATURAL_SCIENCE'],
    [],
    'TWO_COLUMN',
  ),
];

function cleanText(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function sentences(abstract: string): string[] {
  const cleaned = cleanText(abstract).replace(
    /\b(?:BACKGROUND|METHODS?|RESULTS?|CONCLUSIONS?|OBJECTIVE):\s*/gi,
    '',
  );
  const split = cleaned.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
  return split.map((sentence) => sentence.trim()).filter((sentence) => sentence.length >= 40);
}

function selectQuestionSentence(abstractSentences: string[]): string {
  return (
    abstractSentences.find((sentence) =>
      /\b(?:aim(?:ed|s)?|objective|purpose|we (?:ask|assess|compare|develop|evaluate|examine|investigate|propose|study|test)|this (?:paper|study|work) (?:assesses|compares|develops|evaluates|examines|investigates|proposes|studies|tests))\b/i.test(
        sentence,
      ),
    ) ?? abstractSentences[0]!
  );
}

function selectFindingSentence(abstractSentences: string[], question: string): string {
  const candidates = abstractSentences.filter(
    (sentence) =>
      sentence !== question &&
      !/^\s*(?:funding|copyright|trial registration|registration|keywords?|data availability)\b/i.test(
        sentence,
      ),
  );
  const fallback =
    candidates.at(-1) ?? abstractSentences.find((sentence) => sentence !== question)!;
  const score = (sentence: string) => {
    let value = 0;
    if (
      /\b(?:we (?:find|found|show|showed|demonstrate|demonstrated|estimate|estimated)|results? (?:show|showed|indicate|indicated|reveal|revealed)|(?:themes?|categories?) (?:emerged|were identified))\b/i.test(
        sentence,
      )
    )
      value += 5;
    if (
      /\b(?:outperform(?:s|ed)?|was associated|were associated|yielded|reduc(?:e|ed|tion)|increas(?:e|ed)|improv(?:e|ed|ement))\b/i.test(
        sentence,
      )
    )
      value += 3;
    if (
      /\b(?:95%|confidence interval|credible interval|p\s*[<=>]|\d+(?:\.\d+)?\s*%)\b/i.test(
        sentence,
      )
    )
      value += 3;
    if (
      /\b(?:observe|observed|report|reported|identify|identified|suggest|suggested)\b/i.test(
        sentence,
      )
    )
      value += 2;
    if (/\b(?:conclude|concluded|achieved)\b/i.test(sentence)) value += 1;
    return value;
  };
  return candidates.reduce(
    (best, sentence) => (score(sentence) > score(best) ? sentence : best),
    fallback,
  );
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { 'user-agent': 'ResearchSkimmerBenchmark/0.1' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}.`);
  return response.json();
}

async function metadata(seed: Seed) {
  if (seed.repository === 'EUROPE_PMC') {
    const query = encodeURIComponent(seed.identifier);
    const data = (await fetchJson(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${query}&format=json&resultType=core&pageSize=10`,
    )) as {
      resultList?: { result?: Array<Record<string, unknown>> };
    };
    const result = data.resultList?.result?.find(
      (candidate) => candidate.pmcid === seed.identifier,
    );
    if (!result) throw new Error(`No exact Europe PMC result for ${seed.identifier}.`);
    return {
      title: cleanText(String(result.title ?? '')),
      year: Number(result.pubYear),
      abstract: cleanText(String(result.abstractText ?? '')),
      landingUrl: `https://europepmc.org/article/MED/${String(result.pmid ?? seed.identifier)}`,
      pdfUrl: `https://europepmc.org/articles/${seed.identifier}?pdf=render`,
      license: cleanText(String(result.license ?? 'Open access - verify article license')),
    };
  }

  const response = await fetch(
    `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(seed.identifier)}`,
    {
      headers: { 'user-agent': 'ResearchSkimmerBenchmark/0.1' },
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!response.ok) throw new Error(`arXiv returned ${response.status} for ${seed.identifier}.`);
  const xml = await response.text();
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1];
  if (!entry) throw new Error(`No arXiv entry for ${seed.identifier}.`);
  const value = (tag: string) =>
    cleanText(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(entry)?.[1] ?? '');
  const published = value('published');
  return {
    title: value('title'),
    year: Number(published.slice(0, 4)),
    abstract: value('summary'),
    landingUrl: `https://arxiv.org/abs/${seed.identifier}`,
    pdfUrl: `https://arxiv.org/pdf/${seed.identifier}`,
    license: value('arxiv:license') || 'arXiv non-exclusive distribution license',
  };
}

const papers: BenchmarkPaper[] = [];
for (const [index, seed] of seeds.entries()) {
  const source = await metadata(seed);
  const abstractSentences = sentences(source.abstract);
  if (abstractSentences.length < 2)
    throw new Error(`${seed.id} does not have two usable abstract sentences.`);
  const question = selectQuestionSentence(abstractSentences);
  const finding = selectFindingSentence(abstractSentences, question);
  const limitation = abstractSentences.find((sentence) =>
    /\b(limit|caution|however|uncertain|may not)\b/i.test(sentence),
  );
  const references: BenchmarkPaper['references'] = [
    {
      id: `${seed.id}-question`,
      kind: 'QUESTION',
      summary: `Research objective: ${question}`,
      sourceQuote: question,
    },
    {
      id: `${seed.id}-finding`,
      kind: 'FINDING',
      summary: finding,
      sourceQuote: finding,
    },
  ];
  if (limitation && limitation !== question && limitation !== finding) {
    references.push({
      id: `${seed.id}-limitation`,
      kind: 'LIMITATION',
      summary: limitation,
      sourceQuote: limitation,
    });
  }
  if (seed.methodologies.some((methodology) => methodology.startsWith('OBSERVATIONAL_'))) {
    references.push({
      id: `${seed.id}-causality-boundary`,
      kind: 'INTERPRETATION_BOUNDARY',
      summary: 'The observational design can establish association but not causation by itself.',
      sourceQuote: question,
      notes: 'Design-based interpretation reference; the quote anchors the study design.',
    });
  }
  papers.push({
    id: seed.id,
    title: source.title,
    year: source.year,
    source: {
      repository: seed.repository,
      identifier: seed.identifier,
      landingUrl: source.landingUrl,
      pdfUrl: source.pdfUrl,
      license: source.license,
    },
    layout: seed.layout,
    expectedCompatibility: seed.expectedCompatibility ?? 'SUPPORTED',
    expectedProfile: {
      contributionType: seed.contributionType,
      methodologies: seed.methodologies,
      domains: seed.domains,
      adapters: seed.adapters,
    },
    references,
    forbiddenClaims: [],
    annotation: {
      status: 'DRAFT',
      method: 'ABSTRACT_AND_METADATA',
      notes:
        'Machine-assisted draft from repository metadata and abstract; requires independent full-text human review.',
    },
  });
  process.stdout.write(`[${index + 1}/${seeds.length}] ${seed.id}\n`);
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
}

const manifest = benchmarkManifestSchema.parse({
  schemaVersion: '1.0.0',
  name: 'Research Skimmer multidisciplinary benchmark v1',
  description:
    'A public-paper benchmark spanning evidence reviews, participant studies, qualitative work, machine learning, systems, econometrics, experiments, simulation, and theory.',
  papers,
});
const outputPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
process.stdout.write(`Wrote ${papers.length} papers to ${outputPath}.\n`);
