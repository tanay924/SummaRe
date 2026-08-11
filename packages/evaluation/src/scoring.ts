import type {
  EvidenceClaim,
  PaperAnalysis,
  PaperDomain,
  Methodology,
  AnalysisAdapter,
} from '@research-skimmer/schemas';
import type { BenchmarkManifest, BenchmarkReference, BenchmarkRun } from './schema.js';

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'in',
  'is',
  'it',
  'of',
  'on',
  'or',
  'that',
  'the',
  'this',
  'to',
  'was',
  'were',
  'with',
]);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9.%+-]+/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 1 && !STOP_WORDS.has(token)),
  );
}

function setMetrics<T>(expected: T[], actual: T[]) {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  const truePositive = [...actualSet].filter((value) => expectedSet.has(value)).length;
  const precision =
    actualSet.size === 0 ? (expectedSet.size === 0 ? 1 : 0) : truePositive / actualSet.size;
  const recall = expectedSet.size === 0 ? 1 : truePositive / expectedSet.size;
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { precision, recall, f1 };
}

function tokenF1(expectedText: string, actualText: string): number {
  return setMetrics([...tokens(expectedText)], [...tokens(actualText)]).f1;
}

function tokenRecall(expectedText: string, actualText: string): number {
  return setMetrics([...tokens(expectedText)], [...tokens(actualText)]).recall;
}

type ScorableClaim = EvidenceClaim & { referenceKind: BenchmarkReference['kind'] };

function scorableClaims(analysis: PaperAnalysis): ScorableClaim[] {
  return [
    ...analysis.overview.map((claim) => ({
      ...claim,
      referenceKind:
        claim.role === 'QUESTION'
          ? ('QUESTION' as const)
          : claim.role === 'MAIN_FINDING'
            ? ('FINDING' as const)
            : claim.role === 'BIGGEST_CAVEAT'
              ? ('LIMITATION' as const)
              : ('QUESTION' as const),
    })),
    ...analysis.findings.map((claim) => ({ ...claim, referenceKind: 'FINDING' as const })),
    ...analysis.limitations.map((claim) => ({ ...claim, referenceKind: 'LIMITATION' as const })),
    ...analysis.interpretationBoundaries.map((claim) => ({
      ...claim,
      referenceKind: 'INTERPRETATION_BOUNDARY' as const,
    })),
  ];
}

function bestClaim(reference: BenchmarkReference, claims: ScorableClaim[]) {
  const candidates = claims.filter((claim) => claim.referenceKind === reference.kind);
  return candidates.reduce<{ claim?: ScorableClaim; similarity: number }>(
    (best, claim) => {
      const similarity = Math.max(
        tokenF1(reference.summary, claim.text),
        tokenF1(reference.summary, claim.plainText),
      );
      return similarity > best.similarity ? { claim, similarity } : best;
    },
    { similarity: 0 },
  );
}

function duplicateRate(analysis: PaperAnalysis): number {
  const claims = scorableClaims(analysis);
  if (claims.length < 2) return 0;
  let duplicates = 0;
  let pairs = 0;
  for (let left = 0; left < claims.length; left += 1) {
    for (let right = left + 1; right < claims.length; right += 1) {
      pairs += 1;
      const leftTokens = [...tokens(claims[left]!.text)];
      const rightTokens = [...tokens(claims[right]!.text)];
      if (setMetrics(leftTokens, rightTokens).f1 >= 0.82) duplicates += 1;
    }
  }
  return pairs === 0 ? 0 : duplicates / pairs;
}

export type BenchmarkScore = ReturnType<typeof scoreBenchmark>;

export function scoreBenchmark(manifest: BenchmarkManifest, run: BenchmarkRun) {
  const paperById = new Map(manifest.papers.map((paper) => [paper.id, paper]));
  const runById = new Map(run.papers.map((paper) => [paper.paperId, paper]));
  const results = manifest.papers.map((paper) => {
    const output = runById.get(paper.id);
    if (!output) {
      return {
        paperId: paper.id,
        status: 'NOT_SUBMITTED' as const,
      };
    }
    if (!output.analysis) {
      if (
        paper.expectedCompatibility === 'LIMIT_STRESS' &&
        output.errorCode === 'DOCUMENT_LIMIT_EXCEEDED'
      ) {
        return {
          paperId: paper.id,
          status: 'EXPECTED_REJECTION' as const,
          error: output.error ?? 'Document limit was enforced.',
        };
      }
      return {
        paperId: paper.id,
        status: 'ERROR' as const,
        error: output?.error ?? 'Missing analysis output.',
      };
    }
    const { analysis } = output;
    const claims = scorableClaims(analysis);
    const spanById = new Map((output.sourceSpans ?? []).map((span) => [span.id, span.text]));
    const referenceResults = paper.references.map((reference) => {
      const matched = bestClaim(reference, claims);
      const evidenceText = matched.claim
        ? matched.claim.evidence
            .flatMap((evidence) => evidence.sourceSpanIds)
            .map((id) => spanById.get(id))
            .filter((text): text is string => Boolean(text))
            .join(' ')
        : '';
      const anchorRecall = evidenceText ? tokenRecall(reference.sourceQuote, evidenceText) : null;
      return {
        referenceId: reference.id,
        kind: reference.kind,
        matchedClaimId: matched.claim?.id ?? null,
        lexicalSimilarity: matched.similarity,
        lexicalMatch: matched.similarity >= 0.35,
        citationAnchorRecall: anchorRecall,
        provisionalCitationMatch: anchorRecall === null ? null : anchorRecall >= 0.6,
      };
    });
    const allOutputText = claims.map((claim) => `${claim.text} ${claim.plainText}`).join(' ');
    const forbiddenMatches = paper.forbiddenClaims.filter((claim) =>
      allOutputText.toLowerCase().includes(claim.toLowerCase()),
    );
    return {
      paperId: paper.id,
      status: 'SCORED' as const,
      contributionExact:
        analysis.profile.contributionType === paper.expectedProfile.contributionType,
      methodology: setMetrics<Methodology>(
        paper.expectedProfile.methodologies,
        analysis.profile.methodologies,
      ),
      domains: setMetrics<PaperDomain>(paper.expectedProfile.domains, analysis.profile.domains),
      adapters: setMetrics<AnalysisAdapter>(
        paper.expectedProfile.adapters,
        analysis.profile.adapters,
      ),
      references: referenceResults,
      lexicalCoverage:
        referenceResults.filter((reference) => reference.lexicalMatch).length /
        referenceResults.length,
      provisionalCitationMatchRate:
        referenceResults.filter((reference) => reference.provisionalCitationMatch !== null)
          .length === 0
          ? null
          : referenceResults.filter((reference) => reference.provisionalCitationMatch).length /
            referenceResults.filter((reference) => reference.provisionalCitationMatch !== null)
              .length,
      forbiddenMatches,
      duplicateClaimRate: duplicateRate(analysis),
      latencyMs: output.latencyMs ?? null,
      estimatedCostUsd: output.estimatedCostUsd ?? null,
    };
  });

  const scored = results.filter(
    (result): result is Extract<(typeof results)[number], { status: 'SCORED' }> =>
      result.status === 'SCORED',
  );
  const average = (values: number[]) =>
    values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
  const manifestIds = new Set(paperById.keys());
  const submittedPaperIds = new Set(
    run.papers.filter((paper) => manifestIds.has(paper.paperId)).map((paper) => paper.paperId),
  );

  return {
    schemaVersion: '1.0.0',
    benchmark: manifest.name,
    runId: run.runId,
    createdAt: new Date().toISOString(),
    summary: {
      expectedPapers: manifest.papers.length,
      submittedPapers: submittedPaperIds.size,
      scoredPapers: scored.length,
      failedPapers: results.filter((result) => result.status === 'ERROR').length,
      expectedRejections: results.filter((result) => result.status === 'EXPECTED_REJECTION').length,
      notSubmittedPapers: results.filter((result) => result.status === 'NOT_SUBMITTED').length,
      contributionAccuracy: average(scored.map((result) => (result.contributionExact ? 1 : 0))),
      methodologyF1: average(scored.map((result) => result.methodology.f1)),
      domainF1: average(scored.map((result) => result.domains.f1)),
      adapterF1: average(scored.map((result) => result.adapters.f1)),
      lexicalCoverage: average(scored.map((result) => result.lexicalCoverage)),
      provisionalCitationMatchRate: average(
        scored
          .map((result) => result.provisionalCitationMatchRate)
          .filter((value): value is number => value !== null),
      ),
      duplicateClaimRate: average(scored.map((result) => result.duplicateClaimRate)),
      meanLatencyMs: average(
        scored.map((result) => result.latencyMs).filter((value): value is number => value !== null),
      ),
      meanEstimatedCostUsd: average(
        scored
          .map((result) => result.estimatedCostUsd)
          .filter((value): value is number => value !== null),
      ),
      forbiddenClaimMatches: scored.reduce(
        (sum, result) => sum + result.forbiddenMatches.length,
        0,
      ),
      humanCitationJudgmentsPending: manifest.papers.reduce(
        (sum, paper) =>
          sum + (paper.annotation.status === 'HUMAN_REVIEWED' ? 0 : paper.references.length),
        0,
      ),
    },
    papers: results,
  };
}
