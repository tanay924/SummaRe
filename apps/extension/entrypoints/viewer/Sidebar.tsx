import type { AnalysisServiceState, AnalysisState, EvidenceSource, EvidenceTarget } from './types';
import { AnalysisPanel } from './AnalysisPanel';
import type { PaperReminderSettingState } from './paperReminderSettings';

type Props = {
  analysisState: AnalysisState;
  serviceState: AnalysisServiceState;
  hasPaper: boolean;
  localOcrPageCount: number;
  disclosureAccepted: boolean;
  providerLabel: string;
  paperReminderSetting: PaperReminderSettingState;
  analysisPromptAttention: boolean;
  evidenceSources: ReadonlyMap<string, EvidenceSource>;
  onDisclosureChange: (accepted: boolean) => void;
  onAnalyse: (force?: boolean) => void;
  onRetryService: () => void;
  onTogglePaperReminders: () => void;
  onEvidence: (target: EvidenceTarget) => void;
};

const LOADING_LABELS: Record<Extract<AnalysisState, { status: 'loading' }>['stage'], string> = {
  LOCAL_OCR: 'Reading scanned pages on this device…',
  CHECKING_CACHE: 'Checking for a saved result…',
  CONNECTING: 'Starting secure analysis…',
  ANALYSING: 'Extracting the paper type, methods, and findings…',
  REPAIRING: 'Correcting the structured analysis…',
  VERIFYING: 'Checking every evidence link…',
  FINALISING: 'Applying evidence and relevance safeguards…',
};

function ocrDetail(state: Extract<AnalysisState, { status: 'loading' }>): string | null {
  if (state.stage !== 'LOCAL_OCR') return null;
  const progress = state.ocrProgress;
  if (progress.phase === 'CHECKING_CACHE') return 'Checking for saved local OCR';
  if (progress.phase === 'LOADING_ENGINE') return 'Starting the local OCR engine';
  if (progress.phase === 'FINALISING') return 'Building the local evidence map';
  const page = progress.pageNumber ? `PDF page ${progress.pageNumber}` : 'Scanned page';
  const completed = `${progress.completedPages} of ${progress.totalPages} complete`;
  if (progress.phase === 'RECOGNISING' && progress.pageProgress !== undefined) {
    return `${page} · ${Math.round(progress.pageProgress * 100)}% · ${completed}`;
  }
  return `${page} · ${completed}`;
}

function AnalysisPrompt({
  analysisState,
  serviceState,
  hasPaper,
  localOcrPageCount,
  disclosureAccepted,
  providerLabel,
  onDisclosureChange,
  onAnalyse,
  onRetryService,
  paperReminderSetting,
  analysisPromptAttention,
  onTogglePaperReminders,
}: Omit<Props, 'onEvidence' | 'evidenceSources'>) {
  const consentProviderLabel =
    serviceState.status === 'ready'
      ? serviceState.analysisMode === 'demo'
        ? 'the local demo analyser'
        : serviceState.provider === 'gemini'
          ? 'Gemini'
          : serviceState.provider
      : providerLabel;
  const usesGemini =
    serviceState.status === 'ready' &&
    serviceState.analysisMode === 'live' &&
    serviceState.provider === 'gemini';
  const currentOcrDetail = analysisState.status === 'loading' ? ocrDetail(analysisState) : null;
  return (
    <section className={`skim-prompt${analysisPromptAttention ? ' is-attention-requested' : ''}`}>
      <h2>Understand the paper without losing the source</h2>
      <p>
        Get the question, approach, findings, limitations, and the boundaries of what the paper can
        show.
      </p>

      {serviceState.status === 'ready' && serviceState.analysisMode === 'demo' ? (
        <div className="demo-warning" role="status">
          <strong>Demo mode is active</strong>
          <span>Evidence navigation works, but the server is not generating a real summary.</span>
        </div>
      ) : null}
      {serviceState.status === 'ready' && serviceState.analysisMode === 'live' ? (
        <p className="service-status service-live" role="status">
          Live analysis · {serviceState.provider === 'gemini' ? 'Gemini' : serviceState.provider}
        </p>
      ) : null}
      {serviceState.status === 'checking' ? (
        <p className="service-status" role="status">
          Checking analysis service…
        </p>
      ) : null}
      {serviceState.status === 'unavailable' ? (
        <div className="service-status service-offline" role="status">
          <span>Analysis service is offline. The PDF reader still works.</span>
          <button onClick={onRetryService}>Retry connection</button>
        </div>
      ) : null}

      {localOcrPageCount > 0 ? (
        <div className="local-ocr-notice" role="status">
          <strong>Scanned paper detected</strong>
          <span>
            {localOcrPageCount} {localOcrPageCount === 1 ? 'page needs' : 'pages need'} text
            recognition. It will be read locally before analysis.
          </span>
        </div>
      ) : null}

      <label className="disclosure-control">
        <input
          id="analysis-disclosure"
          type="checkbox"
          checked={disclosureAccepted}
          disabled={analysisState.status === 'loading'}
          onChange={(event) => onDisclosureChange(event.target.checked)}
        />
        <span>
          I understand that extracted paper text will be sent to the Research Skimmer service and{' '}
          {consentProviderLabel} for analysis.
        </span>
      </label>
      {localOcrPageCount > 0 ? (
        <div className="ocr-method-actions">
          <button
            className="primary-button"
            disabled={
              !hasPaper ||
              !disclosureAccepted ||
              serviceState.status !== 'ready' ||
              analysisState.status === 'loading'
            }
            onClick={() => onAnalyse(false)}
          >
            {analysisState.status === 'loading' && analysisState.stage === 'LOCAL_OCR'
              ? 'Reading locally…'
              : 'Read locally and skim'}
          </button>
          <span className="ocr-method-note">No OCR API · page images stay on this device</span>
        </div>
      ) : (
        <button
          className="primary-button"
          disabled={
            !hasPaper ||
            !disclosureAccepted ||
            serviceState.status !== 'ready' ||
            analysisState.status === 'loading'
          }
          onClick={() => onAnalyse()}
        >
          {analysisState.status === 'loading' ? 'Reading paper…' : 'Skim this paper'}
        </button>
      )}

      {analysisState.status === 'loading' ? (
        <div className="loading-steps" role="status">
          <strong>{LOADING_LABELS[analysisState.stage]}</strong>
          <span>{currentOcrDetail ?? 'Live status from the analysis service'}</span>
        </div>
      ) : null}
      {analysisState.status === 'error' ? (
        <div className="inline-error" role="alert">
          <strong>Paper analysis failed.</strong>
          <span>{analysisState.message}</span>
          <button disabled={serviceState.status !== 'ready'} onClick={() => onAnalyse(false)}>
            Try again
          </button>
        </div>
      ) : null}

      <p className="privacy-note">
        Nothing is uploaded until you click Skim. API credentials remain on the server and are never
        included in this extension.{' '}
        {usesGemini
          ? "With Gemini's free tier, Google says submitted content may be used to improve its products. "
          : ''}
        Do not analyse confidential papers.
      </p>

      {paperReminderSetting !== 'unavailable' ? (
        <div className="paper-reminder-setting">
          <div>
            <strong>Show up when a research paper opens</strong>
            <span>
              Detect likely papers locally and show a reminder. Analysis still starts only when you
              click Skim.
            </span>
            {paperReminderSetting === 'denied' ? (
              <em>Chrome did not grant website access. You can try again.</em>
            ) : null}
          </div>
          <button
            type="button"
            disabled={paperReminderSetting === 'checking' || paperReminderSetting === 'requesting'}
            onClick={onTogglePaperReminders}
          >
            {paperReminderSetting === 'enabled'
              ? 'Turn off'
              : paperReminderSetting === 'checking'
                ? 'Checking...'
                : paperReminderSetting === 'requesting'
                  ? 'Enabling...'
                  : paperReminderSetting === 'denied'
                    ? 'Try again'
                    : 'Enable'}
          </button>
        </div>
      ) : null}
    </section>
  );
}

export default function Sidebar(props: Props) {
  return (
    <aside className="sidebar">
      <header className="sidebar-header">
        <div>
          <span className="product-mark" aria-hidden="true">
            RS
          </span>
          <h1>Research Skimmer</h1>
        </div>
        <p>Important claims stay linked to the paper.</p>
      </header>

      {props.analysisState.status === 'complete' ? (
        <AnalysisPanel
          analysis={props.analysisState.analysis}
          resultSource={props.analysisState.source}
          analysisScope={props.analysisState.scope}
          telemetry={props.analysisState.telemetry}
          evidenceSources={props.evidenceSources}
          onEvidence={props.onEvidence}
          onAnalyse={props.onAnalyse}
        />
      ) : (
        <AnalysisPrompt
          analysisState={props.analysisState}
          serviceState={props.serviceState}
          hasPaper={props.hasPaper}
          localOcrPageCount={props.localOcrPageCount}
          disclosureAccepted={props.disclosureAccepted}
          providerLabel={props.providerLabel}
          paperReminderSetting={props.paperReminderSetting}
          analysisPromptAttention={props.analysisPromptAttention}
          onDisclosureChange={props.onDisclosureChange}
          onAnalyse={props.onAnalyse}
          onRetryService={props.onRetryService}
          onTogglePaperReminders={props.onTogglePaperReminders}
        />
      )}
    </aside>
  );
}
