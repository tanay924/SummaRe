import { paperAnalysisSchema, type PaperAnalysis } from '@research-skimmer/schemas';
import { z } from 'zod';

const CACHE_STORAGE_KEY = 'paper-analysis-cache-v3';
const CACHE_FORMAT_VERSION = 3;
const SOURCE_MAP_VERSION = '4';
export const ANALYSIS_CACHE_MAX_ENTRIES = 12;
export const ANALYSIS_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1_000;

const cacheEntrySchema = z.object({
  cacheFormatVersion: z.literal(CACHE_FORMAT_VERSION),
  sourceMapVersion: z.literal(SOURCE_MAP_VERSION),
  fingerprint: z.string().min(1),
  pageCount: z.number().int().positive(),
  analysisRevision: z.string().min(1),
  extractionKind: z.enum(['NATIVE', 'TESSERACT']),
  storedAt: z.number().int().nonnegative(),
  lastAccessedAt: z.number().int().nonnegative(),
  analysis: paperAnalysisSchema,
});

export type AnalysisCacheEntry = z.infer<typeof cacheEntrySchema>;

export type AnalysisCacheQuery = {
  fingerprint: string;
  pageCount: number;
  analysisRevision: string;
  extractionKind: 'NATIVE' | 'TESSERACT';
  sourceSpanIds: ReadonlySet<string>;
};

type CacheSelection = {
  analysis: PaperAnalysis | null;
  entries: AnalysisCacheEntry[];
};

function extensionStorageAvailable(): boolean {
  return typeof browser !== 'undefined' && Boolean(browser.storage?.local);
}

function pageStorageAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage);
}

function parseEntries(raw: unknown, now: number): AnalysisCacheEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((value) => {
      const result = cacheEntrySchema.safeParse(value);
      return result.success ? [result.data] : [];
    })
    .filter((entry) => now - entry.storedAt <= ANALYSIS_CACHE_TTL_MS)
    .sort((left, right) => right.lastAccessedAt - left.lastAccessedAt)
    .slice(0, ANALYSIS_CACHE_MAX_ENTRIES);
}

function referencedSourceIds(analysis: PaperAnalysis): string[] {
  const entries = [
    analysis.profile,
    ...analysis.overview,
    ...analysis.facts,
    ...analysis.tailoredModules.flatMap((module) => module.items),
    ...analysis.methods,
    ...analysis.findings,
    ...analysis.visualReferences,
    ...analysis.limitations,
    ...analysis.interpretationBoundaries,
  ];
  return entries.flatMap((entry) => entry.evidence.flatMap((evidence) => evidence.sourceSpanIds));
}

function matchesQuery(entry: AnalysisCacheEntry, query: AnalysisCacheQuery): boolean {
  if (
    entry.fingerprint !== query.fingerprint ||
    entry.pageCount !== query.pageCount ||
    entry.analysisRevision !== query.analysisRevision ||
    entry.extractionKind !== query.extractionKind ||
    entry.analysis.metadata.documentFingerprint !== query.fingerprint ||
    entry.analysis.metadata.pageCount !== query.pageCount
  ) {
    return false;
  }
  return referencedSourceIds(entry.analysis).every((sourceId) => query.sourceSpanIds.has(sourceId));
}

export function selectCachedAnalysis(
  raw: unknown,
  query: AnalysisCacheQuery,
  now = Date.now(),
): CacheSelection {
  const entries = parseEntries(raw, now);
  const match = entries.find((entry) => matchesQuery(entry, query));
  if (!match) return { analysis: null, entries };

  const touched = { ...match, lastAccessedAt: now };
  return {
    analysis: match.analysis,
    entries: [touched, ...entries.filter((entry) => entry !== match)],
  };
}

export function addCachedAnalysis(
  raw: unknown,
  analysis: PaperAnalysis,
  analysisRevision: string,
  extractionKind: AnalysisCacheQuery['extractionKind'],
  now = Date.now(),
): AnalysisCacheEntry[] {
  const parsedAnalysis = paperAnalysisSchema.parse(analysis);
  const entry: AnalysisCacheEntry = {
    cacheFormatVersion: CACHE_FORMAT_VERSION,
    sourceMapVersion: SOURCE_MAP_VERSION,
    fingerprint: parsedAnalysis.metadata.documentFingerprint,
    pageCount: parsedAnalysis.metadata.pageCount,
    analysisRevision,
    extractionKind,
    storedAt: now,
    lastAccessedAt: now,
    analysis: parsedAnalysis,
  };
  return [
    entry,
    ...parseEntries(raw, now).filter(
      (existing) =>
        existing.fingerprint !== entry.fingerprint ||
        existing.analysisRevision !== entry.analysisRevision ||
        existing.extractionKind !== entry.extractionKind,
    ),
  ].slice(0, ANALYSIS_CACHE_MAX_ENTRIES);
}

async function readStoredEntries(): Promise<unknown> {
  if (extensionStorageAvailable()) {
    try {
      const stored = await browser.storage.local.get(CACHE_STORAGE_KEY);
      return stored[CACHE_STORAGE_KEY];
    } catch {
      // Development previews can expose the API without a usable extension storage area.
    }
  }
  if (!pageStorageAvailable()) return [];
  const serialized = window.localStorage.getItem(CACHE_STORAGE_KEY);
  if (!serialized) return [];
  try {
    return JSON.parse(serialized) as unknown;
  } catch {
    return [];
  }
}

async function writeStoredEntries(entries: AnalysisCacheEntry[]): Promise<void> {
  if (extensionStorageAvailable()) {
    try {
      await browser.storage.local.set({ [CACHE_STORAGE_KEY]: entries });
      return;
    } catch {
      // Fall back to page-local storage for development previews.
    }
  }
  if (pageStorageAvailable()) {
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(entries));
  }
}

export async function loadCachedAnalysis(query: AnalysisCacheQuery): Promise<PaperAnalysis | null> {
  const selected = selectCachedAnalysis(await readStoredEntries(), query);
  if (selected.analysis) await writeStoredEntries(selected.entries);
  return selected.analysis;
}

export async function saveCachedAnalysis(
  analysis: PaperAnalysis,
  analysisRevision: string,
  extractionKind: AnalysisCacheQuery['extractionKind'],
): Promise<void> {
  const entries = addCachedAnalysis(
    await readStoredEntries(),
    analysis,
    analysisRevision,
    extractionKind,
  );
  await writeStoredEntries(entries);
}
