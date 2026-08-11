type Props = {
  needsReview: boolean;
  onDismiss: () => void;
  onSkim: () => void;
  sourceHost?: string;
  onBlockHost?: () => void;
};

export function PaperReminderToast({
  needsReview,
  onDismiss,
  onSkim,
  sourceHost,
  onBlockHost,
}: Props) {
  return (
    <section className="paper-reminder-toast" aria-labelledby="paper-reminder-title">
      <button
        type="button"
        className="paper-reminder-close"
        aria-label="Dismiss paper reminder"
        onClick={onDismiss}
      >
        &times;
      </button>
      <span className="paper-reminder-mark" aria-hidden="true">
        RS
      </span>
      <div>
        <p className="eyebrow">Research paper detected</p>
        <h2 id="paper-reminder-title">Want the evidence-linked skim?</h2>
        <p>See the main findings, limitations, and what the study does not demonstrate.</p>
        <div className="paper-reminder-actions">
          <button type="button" className="primary-button" onClick={onSkim}>
            {needsReview ? 'Review and skim' : 'Skim this paper'}
          </button>
          <button type="button" className="paper-reminder-not-now" onClick={onDismiss}>
            Not now
          </button>
        </div>
        <small>Nothing is sent for analysis until you choose to skim.</small>
        {sourceHost && onBlockHost ? (
          <button type="button" className="paper-reminder-block-site" onClick={onBlockHost}>
            Don't remind me on {sourceHost}
          </button>
        ) : null}
      </div>
    </section>
  );
}
