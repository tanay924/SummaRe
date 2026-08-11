type VerticalBounds = {
  top: number;
  bottom: number;
};

export const PDF_RENDER_MARGIN_PX = 1_200;
export const EAGER_PDF_PAGE_COUNT = 2;

export function shouldEagerlyRenderPage(pageIndex: number): boolean {
  return pageIndex >= 0 && pageIndex < EAGER_PDF_PAGE_COUNT;
}

export function isPageNearViewport(
  page: VerticalBounds,
  viewport: VerticalBounds,
  margin = PDF_RENDER_MARGIN_PX,
): boolean {
  return page.bottom >= viewport.top - margin && page.top <= viewport.bottom + margin;
}
