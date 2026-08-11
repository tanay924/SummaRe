import { analysisSpans, buildPageSourceMaps, type RawTextItem } from '@research-skimmer/shared';
import { MAX_EXTRACTED_PAPER_CHARACTERS } from '@research-skimmer/schemas';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { LoadedPaper } from './pdf';
import { tesseractAssetUrls } from './pdfAssets';
import { compactOcrPage, expandOcrPage, loadCachedOcrEntry, saveCachedOcrEntry } from './ocrCache';
import { ocrBlocksToTextItems, type OcrBlockLike } from './ocrText';
import { MIN_ANALYSABLE_PAPER_CHARACTERS } from './scanDetection';

export const OCR_TARGET_SCALE = 2.25;
export const MAX_OCR_IMAGE_PIXELS = 6_000_000;
export const MIN_OCR_PAGE_CHARACTERS = 40;
export const MIN_OCR_PAGE_SUCCESS_RATIO = 0.6;

export type LocalOcrProgress = {
  phase: 'CHECKING_CACHE' | 'LOADING_ENGINE' | 'RENDERING' | 'RECOGNISING' | 'FINALISING';
  completedPages: number;
  totalPages: number;
  pageNumber?: number;
  pageProgress?: number;
};

type RunOptions = {
  signal: AbortSignal;
  onProgress?: (progress: LocalOcrProgress) => void;
};

function abortError(): DOMException {
  return new DOMException('Local OCR was cancelled.', 'AbortError');
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw abortError();
}

export function ocrRenderScale(width: number, height: number): number {
  if (width <= 0 || height <= 0) return OCR_TARGET_SCALE;
  return Math.min(OCR_TARGET_SCALE, Math.sqrt(MAX_OCR_IMAGE_PIXELS / (width * height)));
}

async function renderPageForOcr(page: PDFPageProxy): Promise<HTMLCanvasElement> {
  const baseViewport = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: ocrRenderScale(baseViewport.width, baseViewport.height),
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(Math.ceil(viewport.width), 1);
  canvas.height = Math.max(Math.ceil(viewport.height), 1);
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Local OCR could not create a page image.');
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return canvas;
}

function acceptedCharacterCount(items: RawTextItem[]): number {
  return items.reduce((sum, item) => sum + item.str.trim().length, 0);
}

export async function preparePaperWithLocalOcr(
  paper: LoadedPaper,
  { signal, onProgress }: RunOptions,
): Promise<LoadedPaper> {
  const candidatePageIndexes = paper.extraction.ocrCandidatePageIndexes;
  if (paper.extraction.status !== 'OCR_REQUIRED' || candidatePageIndexes.length === 0) return paper;
  const totalPages = candidatePageIndexes.length;
  const pageItems = new Map<number, RawTextItem[]>();

  onProgress?.({ phase: 'CHECKING_CACHE', completedPages: 0, totalPages });
  const cached = await loadCachedOcrEntry(paper.fingerprint, paper.document.numPages).catch(
    () => null,
  );
  throwIfAborted(signal);
  for (const cachedPage of cached?.pages ?? []) {
    if (!candidatePageIndexes.includes(cachedPage.pageIndex)) continue;
    const items = expandOcrPage(cachedPage);
    if (acceptedCharacterCount(items) >= MIN_OCR_PAGE_CHARACTERS) {
      pageItems.set(cachedPage.pageIndex, items);
    }
  }

  const missingPageIndexes = candidatePageIndexes.filter((pageIndex) => !pageItems.has(pageIndex));
  let worker: Awaited<ReturnType<(typeof import('tesseract.js'))['createWorker']>> | null = null;
  let currentPageNumber: number | undefined;
  let currentCompletedPages = pageItems.size;

  try {
    if (missingPageIndexes.length > 0) {
      onProgress?.({
        phase: 'LOADING_ENGINE',
        completedPages: currentCompletedPages,
        totalPages,
      });
      const Tesseract = await import('tesseract.js');
      const assets = tesseractAssetUrls(window.location.href);
      worker = await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
        ...assets,
        cacheMethod: 'none',
        gzip: true,
        workerBlobURL: false,
        logger: (message) => {
          if (message.status !== 'recognizing text' || currentPageNumber === undefined) return;
          onProgress?.({
            phase: 'RECOGNISING',
            completedPages: currentCompletedPages,
            totalPages,
            pageNumber: currentPageNumber,
            pageProgress: message.progress,
          });
        },
      });
      throwIfAborted(signal);
      await worker.setParameters({
        tessedit_pageseg_mode: Tesseract.PSM.AUTO,
        preserve_interword_spaces: '1',
        user_defined_dpi: String(Math.round(72 * OCR_TARGET_SCALE)),
      });

      for (const pageIndex of missingPageIndexes) {
        throwIfAborted(signal);
        currentPageNumber = pageIndex + 1;
        onProgress?.({
          phase: 'RENDERING',
          completedPages: currentCompletedPages,
          totalPages,
          pageNumber: currentPageNumber,
        });
        const page = paper.pages[pageIndex];
        if (!page) continue;
        const canvas = await renderPageForOcr(page);
        try {
          throwIfAborted(signal);
          onProgress?.({
            phase: 'RECOGNISING',
            completedPages: currentCompletedPages,
            totalPages,
            pageNumber: currentPageNumber,
            pageProgress: 0,
          });
          const result = await worker.recognize(canvas, {}, { text: true, blocks: true });
          throwIfAborted(signal);
          const items = ocrBlocksToTextItems(
            result.data.blocks as unknown as OcrBlockLike[] | null,
            canvas.width,
            canvas.height,
          );
          if (acceptedCharacterCount(items) >= MIN_OCR_PAGE_CHARACTERS) {
            pageItems.set(pageIndex, items);
          }
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
        currentCompletedPages += 1;
      }
    }
  } finally {
    await worker?.terminate().catch(() => undefined);
  }

  throwIfAborted(signal);
  onProgress?.({ phase: 'FINALISING', completedPages: totalPages, totalPages });
  const successfulPageRatio = pageItems.size / totalPages;
  if (successfulPageRatio < MIN_OCR_PAGE_SUCCESS_RATIO) {
    throw new Error(
      `Local OCR could only read ${pageItems.size} of ${totalPages} scanned pages. This scan may be too unclear to analyse safely.`,
    );
  }

  const rawPages = paper.sourceMaps.map((page) => ({
    pageIndex: page.pageIndex,
    ...(page.pageLabel ? { pageLabel: page.pageLabel } : {}),
    items: pageItems.get(page.pageIndex) ?? page.items,
  }));
  const sourceMaps = buildPageSourceMaps(rawPages);
  const analysableCharacters = analysisSpans(sourceMaps).reduce(
    (sum, span) => sum + span.text.length,
    0,
  );
  if (analysableCharacters < MIN_ANALYSABLE_PAPER_CHARACTERS) {
    throw new Error('Local OCR did not recover enough research text to analyse this paper safely.');
  }
  if (analysableCharacters > MAX_EXTRACTED_PAPER_CHARACTERS) {
    throw new Error(
      `Local OCR recovered more than the ${MAX_EXTRACTED_PAPER_CHARACTERS.toLocaleString()}-character viewer limit.`,
    );
  }

  await saveCachedOcrEntry({
    fingerprint: paper.fingerprint,
    pageCount: paper.document.numPages,
    pages: [...pageItems.entries()]
      .sort(([left], [right]) => left - right)
      .map(([pageIndex, items]) => compactOcrPage(pageIndex, items)),
  }).catch(() => undefined);

  return {
    ...paper,
    sourceMaps,
    extraction: {
      ...paper.extraction,
      status: 'OCR_COMPLETE',
      localOcrPageCount: pageItems.size,
    },
  };
}
