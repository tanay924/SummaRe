import { describe, expect, it } from 'vitest';
import {
  OCR_CACHE_MAX_ENTRIES,
  OCR_CACHE_TTL_MS,
  addCachedOcrEntry,
  compactOcrPage,
  expandOcrPage,
  selectCachedOcrEntry,
} from './ocrCache';

const item = {
  str: 'evidence',
  dir: 'ltr',
  transform: [1, 0, 0, 1, 0, 0] as [number, number, number, number, number, number],
  width: 0.2,
  height: 0.03,
  fontName: 'local-ocr',
  hasEOL: true,
  normalizedBounds: { left: 0.1, top: 0.2, width: 0.2, height: 0.03 },
};

describe('local OCR cache', () => {
  it('round-trips compact OCR words and their evidence coordinates', () => {
    expect(expandOcrPage(compactOcrPage(2, [item]))).toEqual([item]);
  });

  it('selects a matching unexpired paper and updates its access time', () => {
    const entries = addCachedOcrEntry(
      [],
      {
        fingerprint: 'paper',
        pageCount: 15,
        pages: [compactOcrPage(0, [item])],
      },
      1_000,
    );
    const selected = selectCachedOcrEntry(entries, 'paper', 15, 2_000);

    expect(selected.entry?.lastAccessedAt).toBe(2_000);
    expect(selected.entry?.pages[0]?.pageIndex).toBe(0);
  });

  it('drops expired, malformed and excess cache entries', () => {
    let entries: unknown = [{ malformed: true }];
    for (let index = 0; index < OCR_CACHE_MAX_ENTRIES + 2; index += 1) {
      entries = addCachedOcrEntry(
        entries,
        { fingerprint: `paper-${index}`, pageCount: 1, pages: [] },
        index + 1,
      );
    }
    expect(Array.isArray(entries) ? entries : []).toHaveLength(OCR_CACHE_MAX_ENTRIES);

    expect(selectCachedOcrEntry(entries, 'paper-4', 1, OCR_CACHE_TTL_MS + 10).entry).toBeNull();
  });

  it('replaces an older local OCR result for the same paper', () => {
    const first = addCachedOcrEntry([], { fingerprint: 'paper', pageCount: 1, pages: [] }, 1);
    const replaced = addCachedOcrEntry(
      first,
      { fingerprint: 'paper', pageCount: 1, pages: [compactOcrPage(0, [item])] },
      2,
    );

    expect(replaced).toHaveLength(1);
    expect(selectCachedOcrEntry(replaced, 'paper', 1, 3).entry?.pages).toHaveLength(1);
  });
});
