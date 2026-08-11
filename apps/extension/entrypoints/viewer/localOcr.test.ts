import { describe, expect, it } from 'vitest';
import { MAX_OCR_IMAGE_PIXELS, OCR_TARGET_SCALE, ocrRenderScale } from './localOcr';

describe('local OCR rendering', () => {
  it('uses the target resolution for a normal paper page', () => {
    expect(ocrRenderScale(612, 792)).toBe(OCR_TARGET_SCALE);
  });

  it('bounds unusually large pages by total pixels', () => {
    const scale = ocrRenderScale(4_000, 5_000);
    expect(scale).toBeLessThan(OCR_TARGET_SCALE);
    expect(4_000 * 5_000 * scale * scale).toBeCloseTo(MAX_OCR_IMAGE_PIXELS);
  });
});
