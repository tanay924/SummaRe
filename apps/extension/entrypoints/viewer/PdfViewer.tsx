import { useEffect, useMemo, useRef, useState } from 'react';
import { Util, type PDFPageProxy } from 'pdfjs-dist';
import type { ClaimCategory } from './types';
import type { PageSourceMap, RawTextItem } from '@research-skimmer/shared';
import {
  isPageNearViewport,
  PDF_RENDER_MARGIN_PX,
  shouldEagerlyRenderPage,
} from './pageVisibility';

type Props = {
  pages: PDFPageProxy[];
  sourceMaps: PageSourceMap[];
  scale: number;
  highlightedSpans: Map<string, ClaimCategory>;
  activeSpanIds: Set<string>;
  focusToken: number;
};

type PageProps = Omit<Props, 'pages' | 'sourceMaps' | 'focusToken'> & {
  page: PDFPageProxy;
  sourceMap: PageSourceMap;
  eager: boolean;
};

const HIGHLIGHT_TITLES: Record<ClaimCategory, string> = {
  OVERVIEW: 'Overview — supports the quick summary',
  METHOD: 'Method — describes how the research was conducted',
  RESULT: 'Main result — reports an important outcome',
  LIMITATION: 'Limitation — restricts how the result should be interpreted',
  CONTEXT: 'Important context — helps define the paper’s scope',
};

function itemRectangle(item: RawTextItem, viewport: ReturnType<PDFPageProxy['getViewport']>) {
  if (item.normalizedBounds) {
    return {
      left: item.normalizedBounds.left * viewport.width,
      top: item.normalizedBounds.top * viewport.height,
      width: Math.max(item.normalizedBounds.width * viewport.width, 2),
      height: Math.max(item.normalizedBounds.height * viewport.height, 2),
    };
  }
  const transformed = Util.transform(viewport.transform, item.transform);
  const fontHeight = Math.max(
    Math.hypot(transformed[2], transformed[3]),
    item.height * viewport.scale,
  );
  return {
    left: transformed[4],
    top: transformed[5] - fontHeight,
    width: Math.max(item.width * viewport.scale, 2),
    height: Math.max(fontHeight, 2),
  };
}

function PdfPage({ page, sourceMap, scale, highlightedSpans, activeSpanIds, eager }: PageProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shouldRender, setShouldRender] = useState(eager);
  const [renderFailed, setRenderFailed] = useState(false);
  const viewport = useMemo(() => page.getViewport({ scale }), [page, scale]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || eager) {
      setShouldRender(true);
      return;
    }
    const root = section.closest('.pdf-scroll');
    if (!root) {
      setShouldRender(true);
      return;
    }

    // Chrome can delay or omit the first IntersectionObserver callback while
    // an automatic PDF-to-extension redirect is settling. Check the actual
    // geometry immediately so a visible page never remains a 1x1 white canvas.
    if (isPageNearViewport(section.getBoundingClientRect(), root.getBoundingClientRect())) {
      setShouldRender(true);
    }
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => setShouldRender(Boolean(entry?.isIntersecting)),
      { root, rootMargin: `${PDF_RENDER_MARGIN_PX}px 0px` },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [eager]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;
    if (!shouldRender) {
      canvas.width = 1;
      canvas.height = 1;
      return;
    }
    const outputScale = window.devicePixelRatio || 1;
    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    const context = canvas.getContext('2d');
    if (!context) {
      setRenderFailed(true);
      return;
    }
    setRenderFailed(false);
    let active = true;
    const renderTask = page.render({
      canvas,
      canvasContext: context,
      viewport,
      transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
    });
    void renderTask.promise.catch((error: unknown) => {
      if (active && (!(error instanceof Error) || error.name !== 'RenderingCancelledException')) {
        setRenderFailed(true);
      }
    });
    return () => {
      active = false;
      renderTask.cancel();
    };
  }, [page, shouldRender, viewport]);

  return (
    <section
      ref={sectionRef}
      className="pdf-page"
      aria-label={`Page ${sourceMap.pageIndex + 1}`}
      style={{ width: viewport.width, height: viewport.height }}
    >
      <canvas ref={canvasRef} aria-hidden="true" />
      <p className="screen-reader-only">{sourceMap.text}</p>
      {renderFailed ? (
        <div className="page-render-error" role="alert">
          This page could not be rendered. Its extracted text remains available for analysis.
        </div>
      ) : null}
      <div className="highlight-layer" aria-hidden="true">
        {sourceMap.spans.flatMap((span) => {
          const category = highlightedSpans.get(span.id);
          if (!category) return [];
          return span.itemRanges.flatMap((range, rangeIndex) => {
            const item = sourceMap.items[range.itemIndex];
            if (!item) return [];
            const rectangle = itemRectangle(item, viewport);
            const totalLength = Math.max(item.str.length, 1);
            const leftRatio = Math.min(range.startOffset / totalLength, 1);
            const widthRatio = Math.max((range.endOffset - range.startOffset) / totalLength, 0.02);
            return (
              <span
                key={`${span.id}-${rangeIndex}`}
                {...(rangeIndex === 0 ? { 'data-span-id': span.id } : {})}
                title={rangeIndex === 0 ? HIGHLIGHT_TITLES[category] : undefined}
                className={`evidence-highlight category-${category.toLowerCase()} ${
                  activeSpanIds.has(span.id) ? 'is-active' : ''
                }`}
                style={{
                  left: rectangle.left + rectangle.width * leftRatio,
                  top: rectangle.top,
                  width: rectangle.width * widthRatio,
                  height: rectangle.height,
                }}
              />
            );
          });
        })}
      </div>
      <span className="page-number" aria-hidden="true">
        {sourceMap.pageIndex + 1}
      </span>
    </section>
  );
}

export default function PdfViewer(props: Props) {
  useEffect(() => {
    const first = Array.from(props.activeSpanIds)[0];
    if (!first) return;
    const target = document.querySelector<HTMLElement>(`[data-span-id="${CSS.escape(first)}"]`);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  }, [props.focusToken, props.activeSpanIds]);

  return (
    <main className="pdf-scroll" aria-label="Paper">
      <div className="pdf-pages">
        {props.pages.map((page, index) => {
          const sourceMap = props.sourceMaps[index];
          if (!sourceMap) return null;
          return (
            <PdfPage
              key={index}
              page={page}
              sourceMap={sourceMap}
              scale={props.scale}
              highlightedSpans={props.highlightedSpans}
              activeSpanIds={props.activeSpanIds}
              eager={shouldEagerlyRenderPage(index)}
            />
          );
        })}
      </div>
    </main>
  );
}
