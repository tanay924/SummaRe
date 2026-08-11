import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { RawPageText, RawTextItem } from '@research-skimmer/shared';
import { buildPageSourceMaps } from '@research-skimmer/shared';

function isTextItem(value: unknown): value is RawTextItem {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.str === 'string' &&
    typeof candidate.dir === 'string' &&
    Array.isArray(candidate.transform) &&
    candidate.transform.length === 6 &&
    typeof candidate.width === 'number' &&
    typeof candidate.height === 'number' &&
    typeof candidate.fontName === 'string' &&
    typeof candidate.hasEOL === 'boolean'
  );
}

export async function sourceMapsFromPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const document = await task.promise;
    const rawPages: RawPageText[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      rawPages.push({
        pageIndex: pageNumber - 1,
        pageLabel: String(pageNumber),
        items: content.items.filter(isTextItem).map((item) => ({
          str: item.str,
          dir: item.dir,
          transform: item.transform as RawTextItem['transform'],
          width: item.width,
          height: item.height,
          fontName: item.fontName,
          hasEOL: item.hasEOL,
        })),
      });
    }
    return { pageCount: document.numPages, sourceMaps: buildPageSourceMaps(rawPages) };
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
