import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  analysisSpans,
  buildPageSourceMaps,
  type PageSourceMap,
  type RawTextItem,
} from '@research-skimmer/shared';
import { MAX_EXTRACTED_PAPER_CHARACTERS, MAX_PAPER_PAGES } from '@research-skimmer/schemas';
import { MAX_PDF_BYTES, readResponseBytes } from './download';
import { standardFontDataUrl, wasmUrl } from './pdfAssets';
import { assessScanCoverage, MIN_ANALYSABLE_PAPER_CHARACTERS } from './scanDetection';

export { MAX_PDF_BYTES, readResponseBytes } from './download';

GlobalWorkerOptions.workerSrc = workerUrl;

export const MAX_PAGES = MAX_PAPER_PAGES;
export const MAX_EXTRACTED_CHARACTERS = MAX_EXTRACTED_PAPER_CHARACTERS;
const PDF_DOWNLOAD_TIMEOUT_MS = 60_000;

export type LoadedPaper = {
  document: PDFDocumentProxy;
  destroy: () => Promise<void>;
  pages: PDFPageProxy[];
  sourceMaps: PageSourceMap[];
  fingerprint: string;
  sourceName: string;
  extraction: {
    status: 'NATIVE' | 'OCR_REQUIRED' | 'OCR_COMPLETE';
    nativeTextPageCount: number;
    ocrCandidatePageIndexes: number[];
    localOcrPageCount: number;
  };
};

function isTextItem(value: unknown): value is RawTextItem {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.str === 'string' &&
    Array.isArray(candidate.transform) &&
    candidate.transform.length === 6
  );
}

async function fingerprint(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes).buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function loadPdfBytes(bytes: Uint8Array, sourceName: string): Promise<LoadedPaper> {
  if (bytes.byteLength > MAX_PDF_BYTES)
    throw new Error('The PDF is larger than the 50 MB viewer limit.');
  const signature = new TextDecoder('ascii').decode(bytes.slice(0, 5));
  if (signature !== '%PDF-') throw new Error('This file does not appear to be a PDF.');

  const loadingTask = getDocument({
    data: bytes.slice(),
    standardFontDataUrl: standardFontDataUrl(window.location.href),
    wasmUrl: wasmUrl(window.location.href),
  });
  try {
    const document = await loadingTask.promise;
    if (document.numPages > MAX_PAGES) {
      throw new Error(`Research Skimmer supports papers up to ${MAX_PAGES} pages.`);
    }

    const pages: PDFPageProxy[] = [];
    const rawPages = [];
    let characterCount = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const items = content.items.filter(isTextItem).map((item) => ({
        str: item.str,
        dir: item.dir,
        transform: item.transform as RawTextItem['transform'],
        width: item.width,
        height: item.height,
        fontName: item.fontName,
        hasEOL: item.hasEOL,
      }));
      characterCount += items.reduce((sum, item) => sum + item.str.length, 0);
      if (characterCount > MAX_EXTRACTED_CHARACTERS) {
        throw new Error(
          `Research Skimmer supports up to ${MAX_EXTRACTED_CHARACTERS.toLocaleString()} extracted characters.`,
        );
      }
      pages.push(page);
      rawPages.push({ pageIndex: pageNumber - 1, pageLabel: String(pageNumber), items });
    }

    const sourceMaps = buildPageSourceMaps(rawPages);
    const scanAssessment = assessScanCoverage(sourceMaps);
    const analysableCharacters = analysisSpans(sourceMaps).reduce(
      (sum, span) => sum + span.text.length,
      0,
    );
    if (!scanAssessment.requiresOcr && analysableCharacters < MIN_ANALYSABLE_PAPER_CHARACTERS) {
      throw new Error(
        'This PDF does not contain enough extractable paper text. It may be scanned or image-only.',
      );
    }

    return {
      document,
      destroy: () => loadingTask.destroy(),
      pages,
      sourceMaps,
      fingerprint: await fingerprint(bytes),
      sourceName,
      extraction: {
        status: scanAssessment.requiresOcr ? 'OCR_REQUIRED' : 'NATIVE',
        nativeTextPageCount: scanAssessment.nativeTextPageCount,
        ocrCandidatePageIndexes: scanAssessment.requiresOcr
          ? scanAssessment.candidatePageIndexes
          : [],
        localOcrPageCount: 0,
      },
    };
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    throw error;
  }
}

export async function loadPdfUrl(url: string): Promise<LoadedPaper> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only public HTTP(S) PDF links are supported.');
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), PDF_DOWNLOAD_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(parsed.href, {
      credentials: 'omit',
      redirect: 'follow',
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('The PDF download took too long. Try the local file picker instead.', {
        cause: error,
      });
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
  if (!response.ok) throw new Error(`The PDF server responded with ${response.status}.`);
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_PDF_BYTES) {
    throw new Error('The PDF is larger than the 50 MB viewer limit.');
  }
  const bytes = await readResponseBytes(response);
  const fallbackName = parsed.pathname.split('/').filter(Boolean).at(-1) ?? 'paper.pdf';
  return loadPdfBytes(bytes, fallbackName);
}
