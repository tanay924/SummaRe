import { describe, expect, it } from 'vitest';
import { ocrBlocksToTextItems, type OcrBlockLike } from './ocrText';

const blocks: OcrBlockLike[] = [
  {
    paragraphs: [
      {
        is_ltr: true,
        lines: [
          {
            words: [
              { text: 'Primary', confidence: 96, bbox: { x0: 100, y0: 200, x1: 240, y1: 240 } },
              { text: 'result', confidence: 94, bbox: { x0: 260, y0: 200, x1: 360, y1: 240 } },
            ],
          },
        ],
      },
    ],
  },
];

describe('OCR text conversion', () => {
  it('keeps reading order and produces normalized viewer coordinates', () => {
    const items = ocrBlocksToTextItems(blocks, 1_000, 2_000);

    expect(items.map((item) => item.str)).toEqual(['Primary', 'result']);
    expect(items[0]?.normalizedBounds?.left).toBeCloseTo(0.1);
    expect(items[0]?.normalizedBounds?.top).toBeCloseTo(0.1);
    expect(items[0]?.normalizedBounds?.width).toBeCloseTo(0.14);
    expect(items[0]?.normalizedBounds?.height).toBeCloseTo(0.02);
    expect(items[0]?.hasEOL).toBe(false);
    expect(items[1]?.hasEOL).toBe(true);
  });

  it('drops low-confidence noise without losing the line ending', () => {
    const noisy: OcrBlockLike[] = [
      {
        paragraphs: [
          {
            lines: [
              {
                words: [
                  { text: 'Result', confidence: 90, bbox: { x0: 0, y0: 0, x1: 50, y1: 20 } },
                  { text: '???', confidence: 12, bbox: { x0: 60, y0: 0, x1: 90, y1: 20 } },
                ],
              },
            ],
          },
        ],
      },
    ];

    const items = ocrBlocksToTextItems(noisy, 100, 100);
    expect(items).toHaveLength(1);
    expect(items[0]?.hasEOL).toBe(true);
  });

  it('returns no items for invalid image dimensions', () => {
    expect(ocrBlocksToTextItems(blocks, 0, 2_000)).toEqual([]);
  });
});
