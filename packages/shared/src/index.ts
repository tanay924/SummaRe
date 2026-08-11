import {
  MAX_ANALYSIS_CHARACTERS,
  type PaperSectionName,
  type SourceKind,
  type SourceSpan,
} from '@research-skimmer/schemas';

export * from './routing.js';

export type RawTextItem = {
  str: string;
  dir: string;
  transform: [number, number, number, number, number, number];
  width: number;
  height: number;
  fontName: string;
  hasEOL: boolean;
  normalizedBounds?: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
};

export type RawPageText = {
  pageIndex: number;
  pageLabel?: string;
  items: RawTextItem[];
};

export type PageSourceMap = RawPageText & {
  text: string;
  spans: SourceSpan[];
};

const LIGATURES: Record<string, string> = {
  '\ufb00': 'ff',
  '\ufb01': 'fi',
  '\ufb02': 'fl',
  '\ufb03': 'ffi',
  '\ufb04': 'ffl',
  '\ufb05': 'st',
  '\ufb06': 'st',
};

export function normalizeText(value: string): string {
  return value
    .replace(/[\ufb00-\ufb06]/g, (character) => LIGATURES[character] ?? character)
    .replace(/\u00ad/g, '')
    .replace(/([A-Za-z])-[ \t]*\r?\n[ \t]*([a-z])/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

const SECTION_HEADINGS: Array<[RegExp, PaperSectionName]> = [
  [/^(abstract|objectives?|aims?|purpose)$/i, 'ABSTRACT'],
  [/^(introduction|overview)$/i, 'INTRODUCTION'],
  [/^(background|related work)$/i, 'BACKGROUND'],
  [
    /^(materials? (?:and|&) methods?|patients? and methods?|methods?|methodology|study design|design|setting|participants?|interventions?|measurements?|outcomes?|experimental (?:setup|procedures?))$/i,
    'METHODS',
  ],
  [/^(results?|findings?|results? and discussion)$/i, 'RESULTS'],
  [/^(discussion|analysis)$/i, 'DISCUSSION'],
  [/^(limitations?|study limitations?)$/i, 'LIMITATIONS'],
  [/^(conclusions?|concluding remarks?|summary)$/i, 'CONCLUSION'],
  [/^(references|bibliography|works cited)$/i, 'REFERENCES'],
];

export function detectSectionHeading(value: string): PaperSectionName | null {
  const candidate = normalizeText(value).replace(/^\d+(?:\.\d+)*\.?\s*/, '');
  for (const [pattern, section] of SECTION_HEADINGS) {
    if (pattern.test(candidate)) return section;
  }
  return null;
}

const VISUAL_CAPTION =
  /^(fig(?:ure)?\.?|table)\s+(?:[a-z]?\d+(?:[.-][a-z0-9]+)*|[ivxlcdm]+)\s*[:.\-–—]/i;

export function detectSourceKind(value: string): SourceKind {
  const match = normalizeText(value).match(VISUAL_CAPTION);
  if (!match) return 'TEXT';
  return /^table$/i.test(match[1] ?? '') ? 'TABLE_CAPTION' : 'FIGURE_CAPTION';
}

type SpanAccumulator = {
  textParts: string[];
  itemRanges: SourceSpan['itemRanges'];
  lastItemHadEol: boolean;
};

function emptyAccumulator(): SpanAccumulator {
  return { textParts: [], itemRanges: [], lastItemHadEol: false };
}

function appendItem(accumulator: SpanAccumulator, item: RawTextItem, itemIndex: number): void {
  const text = normalizeText(item.str);
  if (!text) return;
  accumulator.textParts.push(text);
  accumulator.itemRanges.push({ itemIndex, startOffset: 0, endOffset: item.str.length });
  accumulator.lastItemHadEol = item.hasEOL;
}

function shouldCloseSpan(accumulator: SpanAccumulator): boolean {
  const text = accumulator.textParts.join(' ');
  if (text.length >= 320) return true;
  return text.length >= 60 && accumulator.lastItemHadEol && /[.!?](?:[\])}"']+)?$/.test(text);
}

export function buildPageSourceMaps(pages: RawPageText[]): PageSourceMap[] {
  let activeSection: PaperSectionName = 'OTHER';

  return pages.map((page) => {
    const spans: SourceSpan[] = [];
    let accumulator = emptyAccumulator();

    const flush = (): void => {
      const text = normalizeText(accumulator.textParts.join(' '));
      if (text) {
        spans.push({
          id: `p${page.pageIndex + 1}-s${spans.length + 1}`,
          pageIndex: page.pageIndex,
          ...(page.pageLabel ? { pageLabel: page.pageLabel } : {}),
          section: activeSection,
          sourceKind: detectSourceKind(text),
          text,
          itemRanges: accumulator.itemRanges,
        });
      }
      accumulator = emptyAccumulator();
    };

    page.items.forEach((item, itemIndex) => {
      const itemText = normalizeText(item.str);
      const heading = itemText.length <= 80 ? detectSectionHeading(itemText) : null;
      if (heading) {
        flush();
        activeSection = heading;
        appendItem(accumulator, item, itemIndex);
        flush();
        return;
      }

      if (detectSourceKind(itemText) !== 'TEXT' && accumulator.textParts.length > 0) flush();

      appendItem(accumulator, item, itemIndex);
      if (shouldCloseSpan(accumulator)) flush();
    });

    flush();
    return {
      ...page,
      text: normalizeText(spans.map((span) => span.text).join(' ')),
      spans,
    };
  });
}

export function analysisSpans(pages: PageSourceMap[]): SourceSpan[] {
  return pages
    .flatMap((page) => page.spans)
    .filter((span) => span.section !== 'REFERENCES')
    .filter((span) => detectSectionHeading(span.text) === null)
    .filter((span) => span.text.length >= 12);
}

export type AnalysisScope = {
  strategy: 'FULL_TEXT' | 'SECTION_PRIORITIZED';
  totalCharacters: number;
  selectedCharacters: number;
  totalSpans: number;
  selectedSpans: number;
};

export type AnalysisSelection = AnalysisScope & { spans: SourceSpan[] };

const SECTION_WEIGHTS: Record<PaperSectionName, number> = {
  ABSTRACT: 8,
  INTRODUCTION: 2,
  BACKGROUND: 2,
  METHODS: 6,
  RESULTS: 8,
  DISCUSSION: 5,
  LIMITATIONS: 8,
  CONCLUSION: 8,
  OTHER: 2,
  REFERENCES: 0,
};

const SECTION_ORDER: PaperSectionName[] = [
  'ABSTRACT',
  'RESULTS',
  'LIMITATIONS',
  'CONCLUSION',
  'METHODS',
  'DISCUSSION',
  'INTRODUCTION',
  'BACKGROUND',
  'OTHER',
];

function edgeFirst<T>(values: T[]): T[] {
  const ordered: T[] = [];
  let start = 0;
  let end = values.length - 1;
  while (start <= end) {
    ordered.push(values[start]!);
    if (start !== end) ordered.push(values[end]!);
    start += 1;
    end -= 1;
  }
  return ordered;
}

export function selectAnalysisSpans(
  pages: PageSourceMap[],
  characterBudget = MAX_ANALYSIS_CHARACTERS,
): AnalysisSelection {
  if (!Number.isSafeInteger(characterBudget) || characterBudget < 1) {
    throw new Error('Analysis character budget must be a positive integer.');
  }
  const candidates = analysisSpans(pages);
  const totalCharacters = candidates.reduce((sum, span) => sum + span.text.length, 0);
  if (totalCharacters <= characterBudget) {
    return {
      strategy: 'FULL_TEXT',
      spans: candidates,
      totalCharacters,
      selectedCharacters: totalCharacters,
      totalSpans: candidates.length,
      selectedSpans: candidates.length,
    };
  }

  const indexById = new Map(candidates.map((span, index) => [span.id, index]));
  const selected = new Map<string, SourceSpan>();
  let selectedCharacters = 0;
  const add = (span: SourceSpan): boolean => {
    if (selected.has(span.id) || selectedCharacters + span.text.length > characterBudget) {
      return false;
    }
    selected.set(span.id, span);
    selectedCharacters += span.text.length;
    return true;
  };
  const addWithin = (spans: SourceSpan[], maximumCharacters: number) => {
    let addedCharacters = 0;
    for (const span of spans) {
      if (addedCharacters + span.text.length > maximumCharacters) continue;
      if (add(span)) addedCharacters += span.text.length;
    }
  };

  addWithin(
    candidates.filter((span) => span.pageIndex === 0),
    Math.min(6_000, Math.floor(characterBudget * 0.08)),
  );
  addWithin(
    candidates.filter((span) => span.section === 'ABSTRACT'),
    Math.min(20_000, Math.floor(characterBudget * 0.16)),
  );
  addWithin(
    candidates.filter((span) => span.sourceKind && span.sourceKind !== 'TEXT'),
    Math.min(8_000, Math.floor(characterBudget * 0.06)),
  );

  const queues = new Map<PaperSectionName, SourceSpan[]>();
  for (const section of SECTION_ORDER) {
    queues.set(
      section,
      edgeFirst(
        candidates.filter(
          (span) => (span.section ?? 'OTHER') === section && !selected.has(span.id),
        ),
      ),
    );
  }
  const schedule = Array.from({ length: Math.max(...Object.values(SECTION_WEIGHTS)) }).flatMap(
    (_, pass) => SECTION_ORDER.filter((section) => SECTION_WEIGHTS[section] > pass),
  );

  while (selectedCharacters < characterBudget) {
    let addedThisRound = false;
    let queuedCandidates = 0;
    for (const section of schedule) {
      const queue = queues.get(section)!;
      queuedCandidates += queue.length;
      while (queue.length > 0) {
        const next = queue[0]!;
        queue.shift();
        if (selectedCharacters + next.text.length > characterBudget) continue;
        add(next);
        addedThisRound = true;
        break;
      }
    }
    if (queuedCandidates === 0) break;
    if (!addedThisRound) {
      const remaining = characterBudget - selectedCharacters;
      const smallest = [...queues.values()]
        .flat()
        .filter((span) => span.text.length <= remaining)
        .sort((left, right) => left.text.length - right.text.length)[0];
      if (!smallest) break;
      add(smallest);
      for (const queue of queues.values()) {
        const index = queue.indexOf(smallest);
        if (index >= 0) queue.splice(index, 1);
      }
    }
  }

  const spans = [...selected.values()].sort(
    (left, right) => indexById.get(left.id)! - indexById.get(right.id)!,
  );
  return {
    strategy: 'SECTION_PRIORITIZED',
    spans,
    totalCharacters,
    selectedCharacters,
    totalSpans: candidates.length,
    selectedSpans: spans.length,
  };
}

export function findSourceSpans(pages: PageSourceMap[], sourceSpanIds: string[]): SourceSpan[] {
  const wanted = new Set(sourceSpanIds);
  return pages.flatMap((page) => page.spans).filter((span) => wanted.has(span.id));
}
