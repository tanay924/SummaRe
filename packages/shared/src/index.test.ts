import { describe, expect, it } from 'vitest';
import {
  analysisSpans,
  buildPageSourceMaps,
  detectSectionHeading,
  detectSourceKind,
  normalizeText,
  selectAnalysisSpans,
  type PageSourceMap,
} from './index.js';
import type { PaperSectionName } from '@research-skimmer/schemas';

const item = (str: string, hasEOL = true) => ({
  str,
  dir: 'ltr',
  transform: [1, 0, 0, 1, 0, 0] as [number, number, number, number, number, number],
  width: 10,
  height: 10,
  fontName: 'serif',
  hasEOL,
});

describe('text normalisation', () => {
  it('normalises ligatures, whitespace and line-end hyphenation', () => {
    expect(normalizeText('The e\ufb00ect is signi-\n ficant.')).toBe('The effect is significant.');
  });
});

describe('section detection', () => {
  it('recognises numbered common headings', () => {
    expect(detectSectionHeading('2. Materials and Methods')).toBe('METHODS');
    expect(detectSectionHeading('Patients and Methods')).toBe('METHODS');
    expect(detectSectionHeading('4 Results and Discussion')).toBe('RESULTS');
    expect(detectSectionHeading('References')).toBe('REFERENCES');
    expect(detectSectionHeading('Objective')).toBe('ABSTRACT');
    expect(detectSectionHeading('Participants')).toBe('METHODS');
  });
});

describe('figure and table caption detection', () => {
  it('recognises numbered captions but not ordinary prose', () => {
    expect(detectSourceKind('Figure 2. Model accuracy by epoch.')).toBe('FIGURE_CAPTION');
    expect(detectSourceKind('Fig. S3: Sensitivity analysis')).toBe('FIGURE_CAPTION');
    expect(detectSourceKind('Table IV. Baseline comparisons')).toBe('TABLE_CAPTION');
    expect(detectSourceKind('The table shows the main result.')).toBe('TEXT');
    expect(detectSourceKind('Table 2 summarizes our results.')).toBe('TEXT');
    expect(detectSourceKind('We figure out the solution.')).toBe('TEXT');
  });
});

describe('source map construction', () => {
  it('creates stable span ids and keeps PDF item ranges', () => {
    const maps = buildPageSourceMaps([
      {
        pageIndex: 0,
        items: [
          item('Abstract'),
          item('We studied 120 participants in a randomized trial.', false),
          item('The primary outcome improved by 12 percent compared with control.'),
          item('References'),
          item('Example, 2024.'),
        ],
      },
    ]);

    expect(maps[0]?.spans[0]?.id).toBe('p1-s1');
    expect(maps[0]?.spans[1]?.section).toBe('ABSTRACT');
    expect(maps[0]?.spans[1]?.itemRanges.length).toBe(2);
    expect(analysisSpans(maps).some((span) => span.section === 'REFERENCES')).toBe(false);
    expect(analysisSpans(maps).some((span) => span.text === 'Abstract')).toBe(false);
  });

  it('splits structured abstract headings even when PDF.js omits end-of-line flags', () => {
    const maps = buildPageSourceMaps([
      {
        pageIndex: 0,
        items: [
          item('author@example.org', false),
          item('Abstract', false),
          item('Objective', false),
          item('Does the intervention improve the primary outcome?'),
          item('Design', false),
          item('Randomized controlled trial.'),
        ],
      },
    ]);
    const analysable = analysisSpans(maps);
    const question = analysable.find((span) => span.text.startsWith('Does the intervention'));
    const design = analysable.find((span) => span.text === 'Randomized controlled trial.');

    expect(question?.section).toBe('ABSTRACT');
    expect(question?.itemRanges).toHaveLength(1);
    expect(design?.section).toBe('METHODS');
    expect(design?.itemRanges).toHaveLength(1);
  });

  it('starts a separate source span when a numbered visual caption begins', () => {
    const maps = buildPageSourceMaps([
      {
        pageIndex: 0,
        items: [
          item('The preceding result is described here.', false),
          item('Figure 1. Flow of participants through the trial.'),
        ],
      },
    ]);

    expect(maps[0]?.spans).toHaveLength(2);
    expect(maps[0]?.spans[0]?.sourceKind).toBe('TEXT');
    expect(maps[0]?.spans[1]).toMatchObject({
      sourceKind: 'FIGURE_CAPTION',
      text: 'Figure 1. Flow of participants through the trial.',
    });
  });
});

function sectionPage(
  pageIndex: number,
  section: PaperSectionName,
  spanCount: number,
): PageSourceMap {
  const spans = Array.from({ length: spanCount }, (_, index) => ({
    id: `p${pageIndex + 1}-s${index + 1}`,
    pageIndex,
    pageLabel: String(pageIndex + 1),
    section,
    text: `${section} passage ${index + 1}: ${'evidence '.repeat(12)}`,
    itemRanges: [],
  }));
  return {
    pageIndex,
    pageLabel: String(pageIndex + 1),
    items: [],
    text: spans.map((span) => span.text).join(' '),
    spans,
  };
}

describe('long-paper analysis selection', () => {
  it('returns every analysable span when the paper fits the provider budget', () => {
    const pages = [sectionPage(0, 'ABSTRACT', 2), sectionPage(1, 'RESULTS', 2)];
    const selection = selectAnalysisSpans(pages, 10_000);

    expect(selection).toMatchObject({
      strategy: 'FULL_TEXT',
      totalSpans: 4,
      selectedSpans: 4,
    });
    expect(selection.selectedCharacters).toBe(selection.totalCharacters);
  });

  it('uses a deterministic, bounded cross-section selection for a long paper', () => {
    const sections: PaperSectionName[] = [
      'ABSTRACT',
      'INTRODUCTION',
      'BACKGROUND',
      'METHODS',
      'RESULTS',
      'DISCUSSION',
      'LIMITATIONS',
      'CONCLUSION',
      'OTHER',
      'REFERENCES',
    ];
    const pages = sections.map((section, index) => sectionPage(index, section, 8));
    const first = selectAnalysisSpans(pages, 2_000);
    const second = selectAnalysisSpans(pages, 2_000);
    const selectedSections = new Set(first.spans.map((span) => span.section));

    expect(first.strategy).toBe('SECTION_PRIORITIZED');
    expect(first.selectedCharacters).toBeLessThanOrEqual(2_000);
    expect(first.selectedSpans).toBeLessThan(first.totalSpans);
    expect([...selectedSections]).toEqual(
      expect.arrayContaining(['ABSTRACT', 'METHODS', 'RESULTS', 'LIMITATIONS', 'CONCLUSION']),
    );
    expect(first.spans.some((span) => span.section === 'REFERENCES')).toBe(false);
    expect(first.spans.map((span) => span.id)).toEqual(second.spans.map((span) => span.id));
    const selectedResults = first.spans.filter((span) => span.section === 'RESULTS');
    expect(selectedResults.map((span) => span.id)).toContain('p5-s1');
    expect(selectedResults.map((span) => span.id)).toContain('p5-s8');
  });

  it('rejects invalid selection budgets', () => {
    expect(() => selectAnalysisSpans([], 0)).toThrow('positive integer');
  });
});
