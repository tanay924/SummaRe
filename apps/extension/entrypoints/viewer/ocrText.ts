import type { RawTextItem } from '@research-skimmer/shared';

export const MIN_OCR_WORD_CONFIDENCE = 35;

export type OcrBoundingBox = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

export type OcrBlockLike = {
  paragraphs: Array<{
    is_ltr?: boolean;
    lines: Array<{
      words: Array<{
        text: string;
        confidence: number;
        bbox: OcrBoundingBox;
      }>;
    }>;
  }>;
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

export function ocrBlocksToTextItems(
  blocks: OcrBlockLike[] | null,
  imageWidth: number,
  imageHeight: number,
  minimumConfidence = MIN_OCR_WORD_CONFIDENCE,
): RawTextItem[] {
  if (!blocks || imageWidth <= 0 || imageHeight <= 0) return [];
  const items: RawTextItem[] = [];

  for (const block of blocks) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const acceptedWords = line.words.filter(
          (word) => word.text.trim().length > 0 && word.confidence >= minimumConfidence,
        );
        acceptedWords.forEach((word, index) => {
          const left = clamp(word.bbox.x0 / imageWidth, 0, 1);
          const top = clamp(word.bbox.y0 / imageHeight, 0, 1);
          const right = clamp(word.bbox.x1 / imageWidth, left, 1);
          const bottom = clamp(word.bbox.y1 / imageHeight, top, 1);
          items.push({
            str: word.text.trim(),
            dir: paragraph.is_ltr === false ? 'rtl' : 'ltr',
            transform: [1, 0, 0, 1, 0, 0],
            width: right - left,
            height: bottom - top,
            fontName: 'local-ocr',
            hasEOL: index === acceptedWords.length - 1,
            normalizedBounds: {
              left,
              top,
              width: right - left,
              height: bottom - top,
            },
          });
        });
      }
    }
  }

  return items;
}
