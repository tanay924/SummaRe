import { normalizeText } from '@research-skimmer/shared';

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

export const MIN_FUZZY_PAGE_RECALL = 0.75;
export const MIN_FUZZY_PAGE_MARGIN = 0.1;

function tokens(value: string): Set<string> {
  const matched =
    normalizeText(value)
      .toLowerCase()
      .match(/[a-z]+|[0-9]+(?:\.[0-9]+)?%?/g) ?? [];
  return new Set(matched.filter((token) => token.length > 1 && !STOP_WORDS.has(token)));
}

function recall(expected: string, actual: string): number {
  const expectedTokens = tokens(expected);
  if (expectedTokens.size === 0) return 0;
  const actualTokens = tokens(actual);
  return (
    [...expectedTokens].filter((token) => actualTokens.has(token)).length / expectedTokens.size
  );
}

function canonicalText(value: string): string {
  return normalizeText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function auditReferencePages(
  sourceQuote: string,
  pages: string[],
  expectedSourcePage?: number,
) {
  const quote = normalizeText(sourceQuote);
  const exactPages = pages.flatMap((page, index) => (page.includes(quote) ? [index + 1] : []));
  const canonicalQuote = canonicalText(quote);
  const canonicalPages = pages.flatMap((page, index) =>
    canonicalText(page).includes(canonicalQuote) ? [index + 1] : [],
  );
  const rankedPages = pages
    .map((page, index) => ({ page: index + 1, score: recall(quote, page) }))
    .sort((left, right) => right.score - left.score || left.page - right.page);
  const bestPage = rankedPages[0] ?? { page: 1, score: 0 };
  const secondBestScore = rankedPages[1]?.score ?? 0;
  const bestPageTokenMargin = bestPage.score - secondBestScore;
  const fuzzyResolvedPdfPage =
    exactPages.length === 0 &&
    canonicalPages.length === 0 &&
    bestPage.score >= MIN_FUZZY_PAGE_RECALL &&
    bestPageTokenMargin >= MIN_FUZZY_PAGE_MARGIN
      ? bestPage.page
      : null;
  const pageResolution =
    exactPages.length > 0
      ? ('EXACT' as const)
      : canonicalPages.length > 0
        ? ('CANONICAL' as const)
        : fuzzyResolvedPdfPage !== null
          ? ('FUZZY' as const)
          : ('UNRESOLVED' as const);
  const resolvedPages =
    pageResolution === 'EXACT'
      ? exactPages
      : pageResolution === 'CANONICAL'
        ? canonicalPages
        : pageResolution === 'FUZZY'
          ? [fuzzyResolvedPdfPage!]
          : [];

  return {
    exactNormalizedMatch: exactPages.length > 0,
    matchedPdfPage: exactPages[0] ?? null,
    canonicalMatch: canonicalPages.length > 0,
    canonicalMatchedPdfPage: canonicalPages[0] ?? null,
    fuzzyResolvedPdfPage,
    pageResolution,
    sourcePageMatches:
      expectedSourcePage === undefined
        ? null
        : resolvedPages.length === 0
          ? null
          : resolvedPages.includes(expectedSourcePage),
    bestPdfPage: bestPage.page,
    bestPageTokenRecall: bestPage.score,
    bestPageTokenMargin,
  };
}
