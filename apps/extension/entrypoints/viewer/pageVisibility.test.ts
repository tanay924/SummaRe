import { describe, expect, it } from 'vitest';
import {
  isPageNearViewport,
  PDF_RENDER_MARGIN_PX,
  shouldEagerlyRenderPage,
} from './pageVisibility';

describe('PDF page visibility fallback', () => {
  const viewport = { top: 100, bottom: 800 };

  it('renders visible and nearby pages when an observer callback is delayed', () => {
    expect(isPageNearViewport({ top: 200, bottom: 700 }, viewport)).toBe(true);
    expect(
      isPageNearViewport({ top: viewport.bottom + PDF_RENDER_MARGIN_PX, bottom: 2_500 }, viewport),
    ).toBe(true);
  });

  it('renders the opening pages immediately during automatic redirects', () => {
    expect(shouldEagerlyRenderPage(0)).toBe(true);
    expect(shouldEagerlyRenderPage(1)).toBe(true);
    expect(shouldEagerlyRenderPage(2)).toBe(false);
  });

  it('keeps distant pages lazy to preserve memory on long papers', () => {
    expect(
      isPageNearViewport(
        { top: viewport.bottom + PDF_RENDER_MARGIN_PX + 1, bottom: 2_600 },
        viewport,
      ),
    ).toBe(false);
    expect(
      isPageNearViewport(
        { top: -2_000, bottom: viewport.top - PDF_RENDER_MARGIN_PX - 1 },
        viewport,
      ),
    ).toBe(false);
  });
});
