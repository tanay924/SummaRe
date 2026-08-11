import { describe, expect, it } from 'vitest';
import { buildPageSourceMaps, type RawPageText, type RawTextItem } from '@research-skimmer/shared';
import { assessScanCoverage } from './scanDetection';

function item(text: string): RawTextItem {
  return {
    str: text,
    dir: 'ltr',
    transform: [1, 0, 0, 1, 0, 0],
    width: 10,
    height: 10,
    fontName: 'test',
    hasEOL: true,
  };
}

function pages(textByPage: string[]): RawPageText[] {
  return textByPage.map((text, pageIndex) => ({
    pageIndex,
    pageLabel: String(pageIndex + 1),
    items: text ? [item(text)] : [],
  }));
}

describe('scanned-page detection', () => {
  it('flags the Bloom failure pattern instead of trusting its one text appendix', () => {
    const maps = buildPageSourceMaps(
      pages([
        ...Array.from({ length: 14 }, () => ''),
        'You have printed the following article. Linked citations and references are listed here. '.repeat(
          8,
        ),
      ]),
    );

    expect(assessScanCoverage(maps)).toMatchObject({
      requiresOcr: true,
      candidatePageIndexes: Array.from({ length: 14 }, (_, index) => index),
      nativeTextPageCount: 1,
      nativeTextPageRatio: 1 / 15,
    });
  });

  it('does not OCR occasional image-only pages in an otherwise readable paper', () => {
    const maps = buildPageSourceMaps(
      pages([
        ...Array.from(
          { length: 8 },
          (_, index) => `Paper body page ${index + 1}. ${'Substantive research text. '.repeat(20)}`,
        ),
        '',
        '',
      ]),
    );

    expect(assessScanCoverage(maps)).toMatchObject({
      requiresOcr: false,
      candidatePageIndexes: [8, 9],
      nativeTextPageCount: 8,
      nativeTextPageRatio: 0.8,
    });
  });

  it('flags an entirely image-only document', () => {
    const assessment = assessScanCoverage(buildPageSourceMaps(pages(['', '', ''])));

    expect(assessment.requiresOcr).toBe(true);
    expect(assessment.nativeAnalysableCharacters).toBe(0);
  });
});
