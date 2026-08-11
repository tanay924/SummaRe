import { analysisSpans, type PageSourceMap } from '@research-skimmer/shared';

export const MIN_NATIVE_PAGE_CHARACTERS = 40;
export const MIN_ANALYSABLE_PAPER_CHARACTERS = 200;
export const MIN_NATIVE_TEXT_PAGE_RATIO = 0.5;

export type ScanAssessment = {
  requiresOcr: boolean;
  candidatePageIndexes: number[];
  nativeTextPageCount: number;
  nativeTextPageRatio: number;
  nativeAnalysableCharacters: number;
};

export function assessScanCoverage(pages: PageSourceMap[]): ScanAssessment {
  const candidatePageIndexes = pages
    .filter((page) => page.text.length < MIN_NATIVE_PAGE_CHARACTERS)
    .map((page) => page.pageIndex);
  const nativeTextPageCount = pages.length - candidatePageIndexes.length;
  const nativeTextPageRatio = pages.length === 0 ? 0 : nativeTextPageCount / pages.length;
  const nativeAnalysableCharacters = analysisSpans(pages).reduce(
    (sum, span) => sum + span.text.length,
    0,
  );
  const requiresOcr =
    candidatePageIndexes.length > 0 &&
    (nativeAnalysableCharacters < MIN_ANALYSABLE_PAPER_CHARACTERS ||
      nativeTextPageRatio < MIN_NATIVE_TEXT_PAGE_RATIO);

  return {
    requiresOcr,
    candidatePageIndexes,
    nativeTextPageCount,
    nativeTextPageRatio,
    nativeAnalysableCharacters,
  };
}
