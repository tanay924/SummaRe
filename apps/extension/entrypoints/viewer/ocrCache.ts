import type { RawTextItem } from '@research-skimmer/shared';

const OCR_CACHE_STORAGE_KEY = 'ocr-page-cache-v3';
const OCR_CACHE_FORMAT_VERSION = 3;
export const OCR_CACHE_MAX_ENTRIES = 3;
export const OCR_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

type CompactOcrWord = [
  text: string,
  left: number,
  top: number,
  width: number,
  height: number,
  hasEOL: boolean,
];

export type CachedOcrPage = {
  pageIndex: number;
  words: CompactOcrWord[];
};

export type OcrCacheEntry = {
  cacheFormatVersion: 3;
  fingerprint: string;
  pageCount: number;
  storedAt: number;
  lastAccessedAt: number;
  pages: CachedOcrPage[];
};

function finiteUnit(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function parseWord(value: unknown): CompactOcrWord | null {
  if (!Array.isArray(value) || value.length !== 6) return null;
  const [text, left, top, width, height, hasEOL] = value;
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    !finiteUnit(left) ||
    !finiteUnit(top) ||
    !finiteUnit(width) ||
    !finiteUnit(height) ||
    width <= 0 ||
    height <= 0 ||
    typeof hasEOL !== 'boolean'
  ) {
    return null;
  }
  return [text, left, top, width, height, hasEOL];
}

function parsePage(value: unknown): CachedOcrPage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (!Number.isSafeInteger(candidate.pageIndex) || Number(candidate.pageIndex) < 0) return null;
  if (!Array.isArray(candidate.words)) return null;
  const words = candidate.words.flatMap((word) => {
    const parsed = parseWord(word);
    return parsed ? [parsed] : [];
  });
  if (words.length !== candidate.words.length) return null;
  return { pageIndex: Number(candidate.pageIndex), words };
}

function parseEntry(value: unknown): OcrCacheEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (
    candidate.cacheFormatVersion !== OCR_CACHE_FORMAT_VERSION ||
    typeof candidate.fingerprint !== 'string' ||
    !candidate.fingerprint ||
    !Number.isSafeInteger(candidate.pageCount) ||
    Number(candidate.pageCount) < 1 ||
    !Number.isSafeInteger(candidate.storedAt) ||
    Number(candidate.storedAt) < 0 ||
    !Number.isSafeInteger(candidate.lastAccessedAt) ||
    Number(candidate.lastAccessedAt) < 0 ||
    !Array.isArray(candidate.pages)
  ) {
    return null;
  }
  const pages = candidate.pages.flatMap((page) => {
    const parsed = parsePage(page);
    return parsed ? [parsed] : [];
  });
  if (pages.length !== candidate.pages.length) return null;
  return {
    cacheFormatVersion: OCR_CACHE_FORMAT_VERSION,
    fingerprint: candidate.fingerprint,
    pageCount: Number(candidate.pageCount),
    storedAt: Number(candidate.storedAt),
    lastAccessedAt: Number(candidate.lastAccessedAt),
    pages,
  };
}

function parseEntries(raw: unknown, now: number): OcrCacheEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((entry) => {
      const parsed = parseEntry(entry);
      return parsed ? [parsed] : [];
    })
    .filter((entry) => now - entry.storedAt <= OCR_CACHE_TTL_MS)
    .sort((left, right) => right.lastAccessedAt - left.lastAccessedAt)
    .slice(0, OCR_CACHE_MAX_ENTRIES);
}

export function compactOcrPage(pageIndex: number, items: RawTextItem[]): CachedOcrPage {
  return {
    pageIndex,
    words: items.flatMap((item) => {
      const bounds = item.normalizedBounds;
      if (!bounds) return [];
      return [
        [
          item.str,
          bounds.left,
          bounds.top,
          bounds.width,
          bounds.height,
          item.hasEOL,
        ] as CompactOcrWord,
      ];
    }),
  };
}

export function expandOcrPage(page: CachedOcrPage): RawTextItem[] {
  return page.words.map(([text, left, top, width, height, hasEOL]) => ({
    str: text,
    dir: 'ltr',
    transform: [1, 0, 0, 1, 0, 0],
    width,
    height,
    fontName: 'local-ocr',
    hasEOL,
    normalizedBounds: { left, top, width, height },
  }));
}

export function selectCachedOcrEntry(
  raw: unknown,
  fingerprint: string,
  pageCount: number,
  now = Date.now(),
): { entry: OcrCacheEntry | null; entries: OcrCacheEntry[] } {
  const entries = parseEntries(raw, now);
  const match = entries.find(
    (entry) => entry.fingerprint === fingerprint && entry.pageCount === pageCount,
  );
  if (!match) return { entry: null, entries };
  const touched = { ...match, lastAccessedAt: now };
  return { entry: touched, entries: [touched, ...entries.filter((entry) => entry !== match)] };
}

export function addCachedOcrEntry(
  raw: unknown,
  input: Pick<OcrCacheEntry, 'fingerprint' | 'pageCount' | 'pages'>,
  now = Date.now(),
): OcrCacheEntry[] {
  const entry: OcrCacheEntry = {
    cacheFormatVersion: OCR_CACHE_FORMAT_VERSION,
    ...input,
    storedAt: now,
    lastAccessedAt: now,
  };
  return [
    entry,
    ...parseEntries(raw, now).filter((existing) => existing.fingerprint !== entry.fingerprint),
  ].slice(0, OCR_CACHE_MAX_ENTRIES);
}

function extensionStorageAvailable(): boolean {
  return typeof browser !== 'undefined' && Boolean(browser.storage?.local);
}

async function readCache(): Promise<unknown> {
  if (extensionStorageAvailable()) {
    try {
      const stored = await browser.storage.local.get(OCR_CACHE_STORAGE_KEY);
      return stored[OCR_CACHE_STORAGE_KEY];
    } catch {
      // Fall through to localStorage in the standalone preview.
    }
  }
  if (typeof window === 'undefined') return [];
  const serialized = window.localStorage.getItem(OCR_CACHE_STORAGE_KEY);
  if (!serialized) return [];
  try {
    return JSON.parse(serialized) as unknown;
  } catch {
    return [];
  }
}

async function writeCache(entries: OcrCacheEntry[]): Promise<void> {
  if (extensionStorageAvailable()) {
    try {
      await browser.storage.local.set({ [OCR_CACHE_STORAGE_KEY]: entries });
      return;
    } catch {
      // Storage quotas should not make OCR analysis fail.
    }
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OCR_CACHE_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // OCR remains usable without persistence when preview storage is full.
  }
}

export async function loadCachedOcrEntry(
  fingerprint: string,
  pageCount: number,
): Promise<OcrCacheEntry | null> {
  const selected = selectCachedOcrEntry(await readCache(), fingerprint, pageCount);
  if (selected.entry) await writeCache(selected.entries);
  return selected.entry;
}

export async function saveCachedOcrEntry(
  input: Pick<OcrCacheEntry, 'fingerprint' | 'pageCount' | 'pages'>,
): Promise<void> {
  await writeCache(addCachedOcrEntry(await readCache(), input));
}
