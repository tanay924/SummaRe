import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analysisServiceHealthSchema, MAX_PAPER_PAGES } from '@research-skimmer/schemas';
import { selectAnalysisSpans } from '@research-skimmer/shared';
import PdfViewer from './PdfViewer';
import Sidebar from './Sidebar';
import { loadPdfBytes, loadPdfUrl, MAX_PDF_BYTES, type LoadedPaper } from './pdf';
import type { AnalysisServiceState, AnalysisState, EvidenceSource, EvidenceTarget } from './types';
import { allHighlights } from './evidence';
import { accessToken } from './auth';
import { loadDisclosureAccepted, saveDisclosureAccepted } from './storage';
import { loadCachedAnalysis, saveCachedAnalysis } from './analysisCache';
import { readAnalysisStream } from './analysisStream';
import { relativeReadingPosition, scrollTopForReadingPosition } from './readingPosition';
import { PaperReminderToast } from './PaperReminderToast';
import {
  blockPaperReminderHost,
  disablePaperReminders,
  dismissPaperReminder,
  enablePaperReminders,
  isPaperReminderDismissed,
  loadPaperReminderSetting,
  type PaperReminderSettingState,
} from './paperReminderSettings';
import { reminderHost } from './paperReminders';
import { preparePaperWithLocalOcr } from './localOcr';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4317';
const ANALYSIS_PROVIDER_LABEL =
  import.meta.env.VITE_ANALYSIS_PROVIDER_LABEL ?? 'the configured AI provider';
const HEALTH_TIMEOUT_MS = 5_000;
const ANALYSIS_TIMEOUT_MS = 240_000;

type PaperState =
  | { status: 'idle' }
  | { status: 'loading'; label: string }
  | { status: 'ready'; paper: LoadedPaper }
  | { status: 'error'; message: string };

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError && /fetch|network/i.test(error.message);
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'An unexpected error occurred.';
  if (error.name === 'ZodError') {
    return 'The analysis service returned an invalid response. Please try again.';
  }
  if (isNetworkError(error)) {
    return 'Could not reach the analysis service. Check the connection and try again.';
  }
  return error.message;
}

export default function App() {
  const [paperState, setPaperState] = useState<PaperState>({ status: 'idle' });
  const [analysisState, setAnalysisState] = useState<AnalysisState>({ status: 'idle' });
  const [serviceState, setServiceState] = useState<AnalysisServiceState>({ status: 'checking' });
  const [scale, setScale] = useState(1.15);
  const [activeEvidence, setActiveEvidence] = useState<EvidenceTarget | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [disclosureAccepted, setDisclosureAccepted] = useState(false);
  const [paperReminderSetting, setPaperReminderSetting] =
    useState<PaperReminderSettingState>('checking');
  const [paperReminderVisible, setPaperReminderVisible] = useState(false);
  const [analysisPromptAttention, setAnalysisPromptAttention] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const paperRef = useRef<LoadedPaper | null>(null);
  const paperLoadTokenRef = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const healthAbortRef = useRef<AbortController | null>(null);
  const highlightTimeoutRef = useRef<number | null>(null);
  const readingPositionRef = useRef<number | null>(null);
  const analysisAttentionTimeoutRef = useRef<number | null>(null);
  const [canReturnToReading, setCanReturnToReading] = useState(false);
  const sourceHost = useMemo(
    () => reminderHost(new URLSearchParams(window.location.search).get('source') ?? ''),
    [],
  );

  const installPaper = useCallback((paper: LoadedPaper, loadToken: number) => {
    if (loadToken !== paperLoadTokenRef.current) {
      void paper.destroy();
      return;
    }
    const previous = paperRef.current;
    paperRef.current = paper;
    setPaperState({ status: 'ready', paper });
    setAnalysisState({ status: 'idle' });
    setActiveEvidence(null);
    setPaperReminderVisible(false);
    readingPositionRef.current = null;
    setCanReturnToReading(false);
    if (previous && previous !== paper) void previous.destroy();
  }, []);

  const beginPaperLoad = useCallback((label: string) => {
    const loadToken = ++paperLoadTokenRef.current;
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    const previous = paperRef.current;
    paperRef.current = null;
    setPaperState({ status: 'loading', label });
    setAnalysisState({ status: 'idle' });
    setActiveEvidence(null);
    readingPositionRef.current = null;
    setCanReturnToReading(false);
    if (previous) void previous.destroy();
    return loadToken;
  }, []);

  const openUrl = useCallback(
    async (url: string) => {
      const loadToken = beginPaperLoad('Fetching PDF…');
      try {
        installPaper(await loadPdfUrl(url), loadToken);
      } catch (error) {
        if (loadToken === paperLoadTokenRef.current) {
          setPaperState({ status: 'error', message: errorMessage(error) });
        }
      }
    },
    [beginPaperLoad, installPaper],
  );

  const openFile = useCallback(
    async (file: File) => {
      const loadToken = beginPaperLoad('Reading PDF…');
      try {
        if (file.size > MAX_PDF_BYTES) {
          throw new Error('The PDF is larger than the 50 MB viewer limit.');
        }
        installPaper(
          await loadPdfBytes(new Uint8Array(await file.arrayBuffer()), file.name),
          loadToken,
        );
      } catch (error) {
        if (loadToken === paperLoadTokenRef.current) {
          setPaperState({ status: 'error', message: errorMessage(error) });
        }
      }
    },
    [beginPaperLoad, installPaper],
  );

  useEffect(() => {
    void loadDisclosureAccepted()
      .then(setDisclosureAccepted)
      .catch(() => setDisclosureAccepted(false));
  }, []);

  useEffect(() => {
    void loadPaperReminderSetting()
      .then(setPaperReminderSetting)
      .catch(() => setPaperReminderSetting('disabled'));
  }, []);

  const checkService = useCallback(async () => {
    healthAbortRef.current?.abort();
    const controller = new AbortController();
    healthAbortRef.current = controller;
    setServiceState({ status: 'checking' });
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, HEALTH_TIMEOUT_MS);
    try {
      const response = await fetch(`${API_BASE_URL}/health`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Health check failed with ${response.status}.`);
      const payload = analysisServiceHealthSchema.parse(await response.json());
      setServiceState({
        status: 'ready',
        provider: payload.provider,
        analysisMode: payload.analysisMode,
        analysisRevision: payload.analysisRevision,
      });
    } catch {
      if (timedOut || !controller.signal.aborted) setServiceState({ status: 'unavailable' });
    } finally {
      window.clearTimeout(timeout);
      if (healthAbortRef.current === controller) healthAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    void checkService();
    const onOnline = () => void checkService();
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      healthAbortRef.current?.abort();
    };
  }, [checkService]);

  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get('source');
    if (source) void openUrl(source);
    return () => {
      paperLoadTokenRef.current += 1;
      analysisAbortRef.current?.abort();
      if (highlightTimeoutRef.current !== null) window.clearTimeout(highlightTimeoutRef.current);
      if (analysisAttentionTimeoutRef.current !== null) {
        window.clearTimeout(analysisAttentionTimeoutRef.current);
      }
      if (paperRef.current) void paperRef.current.destroy();
    };
  }, [openUrl]);

  useEffect(() => {
    const reminder = new URLSearchParams(window.location.search).get('reminder');
    const paper = paperRef.current;
    if (!paper || (reminder !== 'auto' && reminder !== 'academic-page')) {
      setPaperReminderVisible(false);
      return;
    }

    let cancelled = false;
    void isPaperReminderDismissed(paper.fingerprint)
      .then((dismissed) => {
        if (!cancelled && paperRef.current === paper) setPaperReminderVisible(!dismissed);
      })
      .catch(() => {
        if (!cancelled && paperRef.current === paper) setPaperReminderVisible(true);
      });
    return () => {
      cancelled = true;
    };
  }, [paperState]);

  const analyse = useCallback(
    async (force = false) => {
      const initialPaper = paperRef.current;
      if (!initialPaper || serviceState.status !== 'ready') return;
      analysisAbortRef.current?.abort();
      const controller = new AbortController();
      analysisAbortRef.current = controller;
      let paper = initialPaper;
      let token: string | null | undefined;
      if (paper.extraction.status === 'OCR_REQUIRED') {
        try {
          paper = await preparePaperWithLocalOcr(paper, {
            signal: controller.signal,
            onProgress: (ocrProgress) => {
              if (!controller.signal.aborted && paperRef.current === initialPaper) {
                setAnalysisState({ status: 'loading', stage: 'LOCAL_OCR', ocrProgress });
              }
            },
          });
          if (controller.signal.aborted || paperRef.current !== initialPaper) return;
          paperRef.current = paper;
          setPaperState({ status: 'ready', paper });
        } catch (error) {
          if (!controller.signal.aborted && paperRef.current === initialPaper) {
            setAnalysisState({ status: 'error', message: errorMessage(error) });
          }
          if (analysisAbortRef.current === controller) analysisAbortRef.current = null;
          return;
        }
      }
      setAnalysisState({ status: 'loading', stage: 'CHECKING_CACHE' });
      const selection = selectAnalysisSpans(paper.sourceMaps);
      const { spans: selectedSpans, ...scope } = selection;
      const spans = selectedSpans.map(({ itemRanges: _itemRanges, ...span }) => span);
      if (!force) {
        const cached = await loadCachedAnalysis({
          fingerprint: paper.fingerprint,
          pageCount: paper.document.numPages,
          analysisRevision: serviceState.analysisRevision,
          extractionKind: paper.extraction.status === 'OCR_COMPLETE' ? 'TESSERACT' : 'NATIVE',
          sourceSpanIds: new Set(spans.map((span) => span.id)),
        }).catch(() => null);
        if (cached && !controller.signal.aborted && paperRef.current === paper) {
          setAnalysisState({
            status: 'complete',
            analysis: cached,
            source: 'cache',
            scope,
          });
          if (analysisAbortRef.current === controller) analysisAbortRef.current = null;
          return;
        }
      }
      setAnalysisState({ status: 'loading', stage: 'CONNECTING' });
      let timedOut = false;
      const timeout = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, ANALYSIS_TIMEOUT_MS);
      try {
        token ??= await accessToken();
        const headers: Record<string, string> = { 'content-type': 'application/json' };
        if (token) headers.authorization = `Bearer ${token}`;
        const response = await fetch(`${API_BASE_URL}/api/analyse-paper-stream`, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            document: {
              fingerprint: paper.fingerprint,
              pageCount: paper.document.numPages,
              sourceName: paper.sourceName,
            },
            spans,
          }),
        });
        if (!response.ok) {
          const payload: unknown = await response.json().catch(() => null);
          const serverMessage =
            payload && typeof payload === 'object' && 'message' in payload
              ? String((payload as { message: unknown }).message)
              : `The analysis service responded with ${response.status}.`;
          throw new Error(serverMessage);
        }
        if (controller.signal.aborted || paperRef.current !== paper) return;
        const parsed = await readAnalysisStream(response, (stage) => {
          if (!controller.signal.aborted && paperRef.current === paper) {
            setAnalysisState({ status: 'loading', stage });
          }
        });
        if (controller.signal.aborted || paperRef.current !== paper) return;
        await saveCachedAnalysis(
          parsed.analysis,
          parsed.analysisRevision,
          paper.extraction.status === 'OCR_COMPLETE' ? 'TESSERACT' : 'NATIVE',
        ).catch(() => undefined);
        setAnalysisState({
          status: 'complete',
          analysis: parsed.analysis,
          source: 'live',
          scope,
          telemetry: parsed.telemetry,
        });
      } catch (error) {
        if (controller.signal.aborted) {
          if (timedOut && paperRef.current === paper) {
            setAnalysisState({
              status: 'error',
              message: 'Paper analysis took too long. Please try again.',
            });
          }
          return;
        }
        if (isNetworkError(error)) setServiceState({ status: 'unavailable' });
        setAnalysisState({ status: 'error', message: errorMessage(error) });
      } finally {
        window.clearTimeout(timeout);
        if (analysisAbortRef.current === controller) analysisAbortRef.current = null;
      }
    },
    [serviceState],
  );

  const onEvidence = useCallback((target: EvidenceTarget) => {
    const scroller = document.querySelector<HTMLElement>('.pdf-scroll');
    if (scroller && readingPositionRef.current === null) {
      readingPositionRef.current = relativeReadingPosition(
        scroller.scrollTop,
        scroller.scrollHeight,
        scroller.clientHeight,
      );
      setCanReturnToReading(true);
    }
    if (highlightTimeoutRef.current !== null) window.clearTimeout(highlightTimeoutRef.current);
    setActiveEvidence(target);
    setFocusToken((value) => value + 1);
    highlightTimeoutRef.current = window.setTimeout(() => {
      setActiveEvidence(null);
      highlightTimeoutRef.current = null;
    }, 2200);
  }, []);

  const returnToReading = useCallback(() => {
    const scroller = document.querySelector<HTMLElement>('.pdf-scroll');
    const position = readingPositionRef.current;
    if (scroller && position !== null) {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      scroller.scrollTo({
        top: scrollTopForReadingPosition(position, scroller.scrollHeight, scroller.clientHeight),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
    readingPositionRef.current = null;
    setCanReturnToReading(false);
    setActiveEvidence(null);
    if (highlightTimeoutRef.current !== null) {
      window.clearTimeout(highlightTimeoutRef.current);
      highlightTimeoutRef.current = null;
    }
  }, []);

  const togglePaperReminders = useCallback(async () => {
    if (paperReminderSetting === 'checking' || paperReminderSetting === 'requesting') return;
    if (paperReminderSetting === 'enabled') {
      setPaperReminderSetting('requesting');
      try {
        await disablePaperReminders();
        setPaperReminderSetting('disabled');
      } catch {
        setPaperReminderSetting('enabled');
      }
      return;
    }

    setPaperReminderSetting('requesting');
    try {
      setPaperReminderSetting((await enablePaperReminders()) ? 'enabled' : 'denied');
    } catch {
      setPaperReminderSetting('denied');
    }
  }, [paperReminderSetting]);

  const dismissActivePaperReminder = useCallback(() => {
    const paper = paperRef.current;
    setPaperReminderVisible(false);
    if (paper) void dismissPaperReminder(paper.fingerprint).catch(() => undefined);
  }, []);

  const skimFromPaperReminder = useCallback(() => {
    dismissActivePaperReminder();
    if (disclosureAccepted && serviceState.status === 'ready') {
      void analyse();
      return;
    }

    const sidebar = document.querySelector<HTMLElement>('.sidebar');
    sidebar?.scrollTo({ top: 0, behavior: 'smooth' });
    setAnalysisPromptAttention(true);
    if (analysisAttentionTimeoutRef.current !== null) {
      window.clearTimeout(analysisAttentionTimeoutRef.current);
    }
    analysisAttentionTimeoutRef.current = window.setTimeout(() => {
      setAnalysisPromptAttention(false);
      analysisAttentionTimeoutRef.current = null;
    }, 1_800);
    window.setTimeout(() => {
      const target =
        serviceState.status === 'unavailable'
          ? document.querySelector<HTMLButtonElement>('.service-offline button')
          : document.querySelector<HTMLInputElement>('#analysis-disclosure');
      target?.focus();
    }, 250);
  }, [analyse, disclosureAccepted, dismissActivePaperReminder, serviceState.status]);

  const blockActiveReminderHost = useCallback(() => {
    if (sourceHost) void blockPaperReminderHost(sourceHost).catch(() => undefined);
    setPaperReminderVisible(false);
  }, [sourceHost]);

  const activeSpanIds = useMemo(() => new Set(activeEvidence?.ids ?? []), [activeEvidence]);

  const highlightedSpans = useMemo(() => {
    const highlights =
      analysisState.status === 'complete' ? allHighlights(analysisState.analysis) : new Map();
    activeEvidence?.ids.forEach((id) => highlights.set(id, activeEvidence.category));
    return highlights;
  }, [activeEvidence, analysisState]);

  const paper = paperState.status === 'ready' ? paperState.paper : null;
  const evidenceSources = useMemo(() => {
    if (!paper) return new Map<string, EvidenceSource>();
    return new Map<string, EvidenceSource>(
      paper.sourceMaps.flatMap((page) =>
        page.spans.map(
          (span) =>
            [
              span.id,
              {
                id: span.id,
                text: span.text,
                pageIndex: span.pageIndex,
                ...(span.pageLabel ? { pageLabel: span.pageLabel } : {}),
              },
            ] as const,
        ),
      ),
    );
  }, [paper]);

  return (
    <div
      className="app-shell"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file) void openFile(file);
      }}
    >
      <header className="viewer-toolbar">
        <div className="document-title">
          <strong>{paper?.sourceName ?? 'No paper open'}</strong>
          {paper ? (
            <span>
              {paper.document.numPages} {paper.document.numPages === 1 ? 'page' : 'pages'}
              {paper.extraction.status === 'OCR_REQUIRED'
                ? ` · ${paper.extraction.ocrCandidatePageIndexes.length} scanned`
                : paper.extraction.status === 'OCR_COMPLETE'
                  ? ` · ${paper.extraction.localOcrPageCount} read locally`
                  : ''}
            </span>
          ) : (
            <span>PDF papers up to {MAX_PAPER_PAGES} pages</span>
          )}
        </div>
        <div className="toolbar-actions">
          {canReturnToReading ? (
            <button
              className="secondary-button return-reading-button"
              title="Return to your position before opening evidence"
              onClick={returnToReading}
            >
              Back to reading
            </button>
          ) : null}
          {paper ? (
            <div className="zoom-control" aria-label="Zoom controls">
              <button
                aria-label="Zoom out"
                onClick={() => setScale((value) => Math.max(0.7, value - 0.1))}
              >
                −
              </button>
              <span>{Math.round(scale * 100)}%</span>
              <button
                aria-label="Zoom in"
                onClick={() => setScale((value) => Math.min(2, value + 0.1))}
              >
                +
              </button>
            </div>
          ) : null}
          <button className="secondary-button" onClick={() => inputRef.current?.click()}>
            {paper ? 'Open another PDF' : 'Choose PDF'}
          </button>
          <input
            ref={inputRef}
            hidden
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void openFile(file);
              event.target.value = '';
            }}
          />
        </div>
      </header>

      <div className="workspace">
        <div className="paper-stage">
          {paper ? (
            <PdfViewer
              pages={paper.pages}
              sourceMaps={paper.sourceMaps}
              scale={scale}
              highlightedSpans={highlightedSpans}
              activeSpanIds={activeSpanIds}
              focusToken={focusToken}
            />
          ) : (
            <main className="empty-viewer">
              {paperState.status === 'loading' ? (
                <div className="empty-card" role="status">
                  <span className="spinner" />
                  <h2>{paperState.label}</h2>
                  <p>Extracting text and building a local evidence map.</p>
                </div>
              ) : paperState.status === 'error' ? (
                <div className="empty-card error-card" role="alert">
                  <span className="empty-icon">!</span>
                  <h2>We couldn’t read this paper</h2>
                  <p>{paperState.message}</p>
                  <button className="secondary-button" onClick={() => inputRef.current?.click()}>
                    Choose another PDF
                  </button>
                </div>
              ) : (
                <div className="empty-card">
                  <span className="empty-icon">PDF</span>
                  <h2>Open a research paper</h2>
                  <p>Choose a text-based or scanned PDF, or drop one anywhere in this window.</p>
                  <button className="primary-button" onClick={() => inputRef.current?.click()}>
                    Choose PDF
                  </button>
                </div>
              )}
            </main>
          )}
          {paper && paperReminderVisible && analysisState.status === 'idle' ? (
            <PaperReminderToast
              needsReview={!disclosureAccepted || serviceState.status !== 'ready'}
              onDismiss={dismissActivePaperReminder}
              onSkim={skimFromPaperReminder}
              sourceHost={sourceHost ?? undefined}
              onBlockHost={sourceHost ? blockActiveReminderHost : undefined}
            />
          ) : null}
        </div>
        <Sidebar
          analysisState={analysisState}
          serviceState={serviceState}
          hasPaper={Boolean(paper)}
          localOcrPageCount={
            paper?.extraction.status === 'OCR_REQUIRED'
              ? paper.extraction.ocrCandidatePageIndexes.length
              : 0
          }
          disclosureAccepted={disclosureAccepted}
          providerLabel={ANALYSIS_PROVIDER_LABEL}
          paperReminderSetting={paperReminderSetting}
          analysisPromptAttention={analysisPromptAttention}
          evidenceSources={evidenceSources}
          onDisclosureChange={(accepted) => {
            setDisclosureAccepted(accepted);
            void saveDisclosureAccepted(accepted).catch(() => undefined);
          }}
          onRetryService={() => void checkService()}
          onTogglePaperReminders={() => void togglePaperReminders()}
          onAnalyse={(force) => void analyse(force)}
          onEvidence={onEvidence}
        />
      </div>
    </div>
  );
}
