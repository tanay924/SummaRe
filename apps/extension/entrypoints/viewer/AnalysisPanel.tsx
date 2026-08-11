import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  EvidenceClaim,
  EvidenceRef,
  InterpretationBoundary,
  Limitation,
  PaperAnalysis,
  PaperFact,
  PaperProfile,
  TailoredDetail,
  AnalysisTelemetry,
} from '@research-skimmer/schemas';
import type { ClaimCategory, EvidenceSource, EvidenceTarget } from './types';
import type { AnalysisScope } from '@research-skimmer/shared';
import {
  claimText,
  analysisTelemetryDetails,
  CONTRIBUTION_LABELS,
  evidenceIds,
  evidenceReviewItems,
  evidenceSourceGroups,
  evidenceSummary,
  DOMAIN_LABELS,
  PAPER_VIEW_PROFILE_LABELS,
  READING_INTENT_LABELS,
  isDemoAnalysis,
  MODULE_TITLES,
  METHODOLOGY_LABELS,
  OVERVIEW_LABELS,
  paperProfileLabel,
  TAILORED_DETAIL_LABELS,
  visibleDomains,
  visibleFacts,
  factLabel,
  reportingGaps,
  resolvedViewProfile,
  sectionPresentation,
  sectionTitle,
  type AnalysisSectionKey,
  type PaperViewProfile,
  type ReadingIntent,
  type ReadingMode,
  type EvidenceReviewItem,
} from './presentation';
import {
  loadPaperViewOverride,
  loadReadingIntent,
  savePaperViewOverride,
  saveReadingIntent,
} from './storage';

type Props = {
  analysis: PaperAnalysis;
  resultSource: 'cache' | 'live';
  analysisScope: AnalysisScope;
  telemetry?: AnalysisTelemetry;
  evidenceSources: ReadonlyMap<string, EvidenceSource>;
  onEvidence: (target: EvidenceTarget) => void;
  onAnalyse: (force?: boolean) => void;
};

const EvidenceSourcesContext = createContext<ReadonlyMap<string, EvidenceSource>>(new Map());

function EvidenceButton({
  evidence,
  support,
  category,
  onEvidence,
  viewedEvidence,
}: {
  evidence: EvidenceRef[];
  support: EvidenceClaim['support'];
  category: ClaimCategory;
  onEvidence: Props['onEvidence'];
  viewedEvidence: Set<string>;
}) {
  const ids = evidenceIds(evidence);
  const sources = useContext(EvidenceSourcesContext);
  const previewId = useId();
  const groups = evidenceSourceGroups(ids, sources);
  if (support === 'UNRESOLVED' || ids.length === 0 || groups.length === 0) return null;

  if (groups.length > 1) {
    const viewedCount = groups.filter((group) =>
      group.ids.every((id) => viewedEvidence.has(id)),
    ).length;
    const allViewed = viewedCount === groups.length;

    return (
      <span className="evidence-action">
        <details className="evidence-source-picker">
          <summary className={`evidence-link${allViewed ? ' is-viewed' : ''}`}>
            {allViewed
              ? `${groups.length} sources viewed`
              : `View ${groups.length} sources${viewedCount ? ` · ${viewedCount} viewed` : ''}`}{' '}
            <span aria-hidden="true">{allViewed ? '✓' : '▾'}</span>
          </summary>
          <div className="evidence-source-list">
            <p>Choose a supporting passage</p>
            {groups.map((group, index) => {
              const groupViewed = group.ids.every((id) => viewedEvidence.has(id));
              return (
                <button
                  key={group.pageIndex}
                  className={groupViewed ? 'is-viewed' : undefined}
                  aria-label={`Open source ${index + 1} on page ${group.pageLabel}`}
                  onClick={() => onEvidence({ ids: group.ids, category })}
                >
                  <span className="evidence-source-heading">
                    <strong>
                      Source {index + 1} · Page {group.pageLabel}
                    </strong>
                    <span>{groupViewed ? 'Viewed ✓' : 'Open →'}</span>
                  </span>
                  {group.excerpt ? (
                    <span className="evidence-source-excerpt">{group.excerpt}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </details>
      </span>
    );
  }

  const group = groups[0]!;
  const viewed = group.ids.every((id) => viewedEvidence.has(id));

  return (
    <span className="evidence-action">
      <button
        className={`evidence-link${viewed ? ' is-viewed' : ''}`}
        aria-describedby={group.excerpt ? previewId : undefined}
        onClick={() => onEvidence({ ids: group.ids, category })}
      >
        {viewed ? `Viewed page ${group.pageLabel}` : `View on page ${group.pageLabel}`}{' '}
        <span aria-hidden="true">{viewed ? '✓' : '→'}</span>
      </button>
      {group.excerpt ? (
        <span id={previewId} className="evidence-preview" role="tooltip">
          <strong>Page {group.pageLabel}</strong>
          <span>{group.excerpt}</span>
        </span>
      ) : null}
    </span>
  );
}

function SupportBadge({ support }: { support: EvidenceClaim['support'] }) {
  const label = {
    DIRECT: 'Source linked',
    PARTIAL: 'Partly linked',
    INFERRED_FROM_DESIGN: 'Design inference',
    UNRESOLVED: 'No source link',
  }[support];

  return (
    <span
      className={`support support-${support.toLowerCase()}`}
      title="Support is checked in a separate evidence-verification pass."
    >
      {label}
    </span>
  );
}

function ClaimCard({
  claim,
  category,
  mode,
  onEvidence,
  viewedEvidence,
  label,
}: {
  claim: EvidenceClaim | Limitation | InterpretationBoundary;
  category: ClaimCategory;
  mode: ReadingMode;
  onEvidence: Props['onEvidence'];
  viewedEvidence: Set<string>;
  label?: string;
}) {
  return (
    <article className={`claim-card claim-${category.toLowerCase()}`}>
      {label ? <span className="eyebrow">{label}</span> : null}
      <p>{claimText(claim, mode)}</p>
      {'reasoning' in claim ? (
        <details className="reasoning-disclosure">
          <summary>Why this boundary?</summary>
          <p className="reasoning">{claim.reasoning}</p>
        </details>
      ) : null}
      <div className="claim-meta">
        <SupportBadge support={claim.support} />
        <EvidenceButton
          evidence={claim.evidence}
          support={claim.support}
          category={category}
          onEvidence={onEvidence}
          viewedEvidence={viewedEvidence}
        />
      </div>
    </article>
  );
}

function FactRow({
  fact,
  viewProfile,
  onEvidence,
  viewedEvidence,
}: {
  fact: PaperFact;
  viewProfile: Exclude<PaperViewProfile, 'AUTO'>;
  onEvidence: Props['onEvidence'];
  viewedEvidence: Set<string>;
}) {
  return (
    <div className="fact-row">
      <dt>{factLabel(fact.label, viewProfile)}</dt>
      <dd>
        <span>{fact.value}</span>
        <EvidenceButton
          evidence={fact.evidence}
          support={fact.support}
          category="CONTEXT"
          onEvidence={onEvidence}
          viewedEvidence={viewedEvidence}
        />
      </dd>
    </div>
  );
}

function PaperProfileSummary({
  profile,
  selectedViewProfile,
  onSelectedViewProfile,
  onEvidence,
  viewedEvidence,
}: {
  profile: PaperProfile;
  selectedViewProfile: PaperViewProfile;
  onSelectedViewProfile: (selected: PaperViewProfile) => void;
  onEvidence: Props['onEvidence'];
  viewedEvidence: Set<string>;
}) {
  const domains = visibleDomains(profile);
  return (
    <section className="paper-profile" aria-label="Detected paper type">
      <div className="paper-profile-heading">
        <div>
          <span className="eyebrow">Detected paper type</span>
          <strong>{paperProfileLabel(profile)}</strong>
        </div>
        <span className={`confidence confidence-${profile.confidence.toLowerCase()}`}>
          {profile.confidence.toLowerCase()} confidence
        </span>
      </div>
      <div className="methodology-tags" aria-label="Contribution and methodology">
        <span>{CONTRIBUTION_LABELS[profile.contributionType]}</span>
        {profile.methodologies
          .filter((methodology) => methodology !== 'OTHER')
          .map((methodology) => (
            <span key={methodology}>{METHODOLOGY_LABELS[methodology]}</span>
          ))}
      </div>
      {domains.length > 0 ? (
        <div className="domain-tags" aria-label="Research domains">
          {domains.map((domain) => (
            <span key={domain}>{DOMAIN_LABELS[domain]}</span>
          ))}
        </div>
      ) : null}
      <details className="profile-rationale">
        <summary>Why this view?</summary>
        <p>{profile.rationale}</p>
        <div className="claim-meta">
          <SupportBadge support={profile.support} />
          <EvidenceButton
            evidence={profile.evidence}
            support={profile.support}
            category="CONTEXT"
            onEvidence={onEvidence}
            viewedEvidence={viewedEvidence}
          />
        </div>
      </details>
      <div className="profile-view-control">
        <label htmlFor="paper-view-profile">Adjust this view</label>
        <select
          id="paper-view-profile"
          value={selectedViewProfile}
          onChange={(event) => onSelectedViewProfile(event.target.value as PaperViewProfile)}
        >
          {Object.entries(PAPER_VIEW_PROFILE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span>
          Changes section priorities on this device. It does not rewrite the detected type or use
          another AI request.
        </span>
      </div>
    </section>
  );
}

function TailoredDetailRow({
  detail,
  onEvidence,
  viewedEvidence,
}: {
  detail: TailoredDetail;
  onEvidence: Props['onEvidence'];
  viewedEvidence: Set<string>;
}) {
  return (
    <div className="fact-row tailored-detail-row">
      <dt>{TAILORED_DETAIL_LABELS[detail.label]}</dt>
      <dd>
        <span>{detail.value}</span>
        <div className="detail-evidence">
          <SupportBadge support={detail.support} />
          <EvidenceButton
            evidence={detail.evidence}
            support={detail.support}
            category="CONTEXT"
            onEvidence={onEvidence}
            viewedEvidence={viewedEvidence}
          />
        </div>
      </dd>
    </div>
  );
}

function EvidenceTrail({
  items,
  activeIndex,
  viewedEvidence,
  onSelect,
  onDone,
}: {
  items: EvidenceReviewItem[];
  activeIndex: number | null;
  viewedEvidence: Set<string>;
  onSelect: (index: number) => void;
  onDone: () => void;
}) {
  if (items.length === 0) return null;
  const viewedCount = items.filter((item) => item.ids.every((id) => viewedEvidence.has(id))).length;
  const activeItem = activeIndex === null ? null : items[activeIndex];

  return (
    <details className="evidence-trail">
      <summary>
        <span>Review linked evidence</span>
        <span>
          {viewedCount}/{items.length} viewed
        </span>
      </summary>
      <div className="evidence-trail-content">
        {activeItem && activeIndex !== null ? (
          <>
            <div className="evidence-trail-step" aria-live="polite">
              <span>{activeItem.label}</span>
              <strong>
                {activeIndex + 1} of {items.length}
              </strong>
            </div>
            <div className="evidence-trail-actions">
              <button disabled={activeIndex === 0} onClick={() => onSelect(activeIndex - 1)}>
                Previous
              </button>
              {activeIndex === items.length - 1 ? (
                <button onClick={onDone}>Done</button>
              ) : (
                <button onClick={() => onSelect(activeIndex + 1)}>Next evidence</button>
              )}
            </div>
          </>
        ) : (
          <>
            <p>Step through the most important findings, limitations, boundaries, and methods.</p>
            <button className="evidence-trail-start" onClick={() => onSelect(0)}>
              Start evidence review
            </button>
          </>
        )}
      </div>
    </details>
  );
}

function DisclosureSection({
  title,
  count,
  defaultOpen = false,
  order,
  children,
}: {
  title: string;
  count: number;
  defaultOpen?: boolean;
  order?: number;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [defaultOpen]);

  return (
    <details
      className="analysis-disclosure"
      open={isOpen}
      style={{ order }}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary>
        <span>{title}</span>
        <span className="section-count">{count}</span>
      </summary>
      <div className="disclosure-content">{children}</div>
    </details>
  );
}

export function AnalysisPanel({
  analysis,
  resultSource,
  analysisScope,
  evidenceSources,
  telemetry,
  onEvidence,
  onAnalyse,
}: Props) {
  const [mode, setMode] = useState<ReadingMode>('plain');
  const [intent, setIntent] = useState<ReadingIntent>('UNDERSTAND');
  const [selectedViewProfile, setSelectedViewProfile] = useState<PaperViewProfile>('AUTO');
  const [viewedEvidence, setViewedEvidence] = useState<Set<string>>(() => new Set());
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const linkedClaims = useMemo(() => evidenceSummary(analysis), [analysis]);
  const reviewItems = useMemo(() => evidenceReviewItems(analysis), [analysis]);
  const reviewSteps = useMemo(
    () =>
      reviewItems.flatMap((item) => {
        const groups = evidenceSourceGroups(item.ids, evidenceSources);
        if (groups.length === 0) return [item];
        return groups.map((group, index) => ({
          ...item,
          ids: group.ids,
          label:
            groups.length === 1
              ? item.label
              : `${item.label} · source ${index + 1} of ${groups.length}`,
        }));
      }),
    [evidenceSources, reviewItems],
  );
  const generalFacts = useMemo(() => visibleFacts(analysis), [analysis]);
  const viewProfile = useMemo(
    () => resolvedViewProfile(analysis.profile, selectedViewProfile),
    [analysis.profile, selectedViewProfile],
  );
  const missingDetails = useMemo(
    () => reportingGaps(analysis, viewProfile),
    [analysis, viewProfile],
  );
  const section = (key: AnalysisSectionKey) => sectionPresentation(intent, viewProfile, key);

  useEffect(() => {
    void loadReadingIntent().then(setIntent);
  }, []);

  useEffect(() => {
    void loadPaperViewOverride(analysis.metadata.documentFingerprint).then(setSelectedViewProfile);
  }, [analysis.metadata.documentFingerprint]);

  useEffect(() => {
    setViewedEvidence(new Set());
    setReviewIndex(null);
  }, [analysis]);

  const showEvidence = (target: EvidenceTarget) => {
    setViewedEvidence((current) => new Set([...current, ...target.ids]));
    onEvidence(target);
  };

  const selectReviewItem = (index: number) => {
    const item = reviewSteps[index];
    if (!item) return;
    setReviewIndex(index);
    showEvidence({ ids: item.ids, category: item.category });
  };

  const selectIntent = (selected: ReadingIntent) => {
    setIntent(selected);
    void saveReadingIntent(selected);
  };

  const selectViewProfile = (selected: PaperViewProfile) => {
    setSelectedViewProfile(selected);
    void savePaperViewOverride(analysis.metadata.documentFingerprint, selected);
  };

  return (
    <EvidenceSourcesContext.Provider value={evidenceSources}>
      {isDemoAnalysis(analysis) ? (
        <div className="demo-warning" role="status">
          <strong>Demo analysis</strong>
          <span>Live AI is not configured. This content only demonstrates source navigation.</span>
        </div>
      ) : null}

      <div className="analysis-controls">
        <div className="intent-control">
          <span>What are you here to do?</span>
          <div className="intent-switch" role="group" aria-label="Reading goal">
            {(Object.keys(READING_INTENT_LABELS) as ReadingIntent[]).map((value) => (
              <button
                key={value}
                aria-pressed={intent === value}
                onClick={() => selectIntent(value)}
              >
                {READING_INTENT_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
        <div className="mode-switch" role="group" aria-label="Reading mode">
          <button aria-pressed={mode === 'plain'} onClick={() => setMode('plain')}>
            Plain English
          </button>
          <button aria-pressed={mode === 'technical'} onClick={() => setMode('technical')}>
            Research detail
          </button>
        </div>
        <div className="analysis-status">
          <span>
            <span title="Source-link coverage, not a score of study quality.">
              Evidence {linkedClaims.linked}/{linkedClaims.total} linked
            </span>
            {resultSource === 'cache' ? (
              <span title="Loaded from this device without another analysis request.">
                Saved result
              </span>
            ) : null}
          </span>
          <button onClick={() => onAnalyse(true)}>Analyse again</button>
        </div>
        {resultSource === 'live' && telemetry ? (
          <details className="analysis-telemetry">
            <summary>Analysis details</summary>
            <dl>
              {analysisTelemetryDetails(telemetry).map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}
        <EvidenceTrail
          items={reviewSteps}
          activeIndex={reviewIndex}
          viewedEvidence={viewedEvidence}
          onSelect={selectReviewItem}
          onDone={() => setReviewIndex(null)}
        />
      </div>

      {analysisScope.strategy === 'SECTION_PRIORITIZED' ? (
        <div className="long-paper-note" role="note">
          <strong>Section-prioritized long-paper analysis</strong>
          <span>
            Analysed {analysisScope.selectedCharacters.toLocaleString()} of{' '}
            {analysisScope.totalCharacters.toLocaleString()} extracted characters, focusing on core
            methods, results, discussion, limitations, and conclusions. Every displayed claim still
            links to its source.
          </span>
        </div>
      ) : null}

      <PaperProfileSummary
        profile={analysis.profile}
        selectedViewProfile={selectedViewProfile}
        onSelectedViewProfile={selectViewProfile}
        onEvidence={showEvidence}
        viewedEvidence={viewedEvidence}
      />

      <div className="analysis-content">
        <section
          className="analysis-section overview-section"
          style={{ order: section('overview').order }}
        >
          <h2>30-second overview</h2>
          <div className="overview-list">
            {analysis.overview.length ? (
              analysis.overview.map((claim) => (
                <ClaimCard
                  key={claim.id}
                  claim={claim}
                  category="OVERVIEW"
                  mode={mode}
                  label={OVERVIEW_LABELS[claim.role]}
                  onEvidence={showEvidence}
                  viewedEvidence={viewedEvidence}
                />
              ))
            ) : (
              <p className="empty-analysis-copy">No concise overview could be grounded.</p>
            )}
          </div>
        </section>

        {analysis.findings.length > 0 ? (
          <DisclosureSection
            title={sectionTitle('findings', viewProfile)}
            count={analysis.findings.length}
            defaultOpen={section('findings').defaultOpen}
            order={section('findings').order}
          >
            {analysis.findings.map((finding) => (
              <article key={finding.id} className="claim-card claim-result">
                <span className="eyebrow">
                  {finding.importance === 'PRIMARY' ? 'Primary finding' : 'Secondary finding'}
                </span>
                <p>{claimText(finding, mode)}</p>
                {finding.reportedDetails.length ? (
                  <details className="reported-details-disclosure">
                    <summary>Reported numbers ({finding.reportedDetails.length})</summary>
                    <ul className="reported-details">
                      {finding.reportedDetails.map((detail) => (
                        <li key={detail}>{detail}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
                <div className="claim-meta">
                  <SupportBadge support={finding.support} />
                  <EvidenceButton
                    evidence={finding.evidence}
                    support={finding.support}
                    category="RESULT"
                    onEvidence={showEvidence}
                    viewedEvidence={viewedEvidence}
                  />
                </div>
              </article>
            ))}
          </DisclosureSection>
        ) : (
          <section className="analysis-section" style={{ order: section('findings').order }}>
            <h2>{sectionTitle('findings', viewProfile)}</h2>
            <p className="empty-analysis-copy">No clearly supported main finding was identified.</p>
          </section>
        )}

        {analysis.tailoredModules.map((module) => (
          <DisclosureSection
            key={module.kind}
            title={MODULE_TITLES[module.kind]}
            count={module.items.length}
            defaultOpen={section('tailored').defaultOpen}
            order={section('tailored').order}
          >
            <dl className="facts tailored-facts">
              {module.items.map((detail) => (
                <TailoredDetailRow
                  key={detail.id}
                  detail={detail}
                  onEvidence={showEvidence}
                  viewedEvidence={viewedEvidence}
                />
              ))}
            </dl>
          </DisclosureSection>
        ))}

        {analysis.visualReferences.length > 0 ? (
          <DisclosureSection
            title="Key figures and tables"
            count={analysis.visualReferences.length}
            defaultOpen={section('visuals').defaultOpen}
            order={section('visuals').order}
          >
            <p className="visual-reference-note">
              Identified from extractable captions. Open the source to inspect the full visual.
            </p>
            {analysis.visualReferences.map((visual) => (
              <ClaimCard
                key={visual.id}
                claim={visual}
                category="CONTEXT"
                mode={mode}
                label={visual.label}
                onEvidence={showEvidence}
                viewedEvidence={viewedEvidence}
              />
            ))}
          </DisclosureSection>
        ) : null}

        {analysis.limitations.length > 0 ? (
          <DisclosureSection
            title={sectionTitle('limitations', viewProfile)}
            count={analysis.limitations.length}
            defaultOpen={section('limitations').defaultOpen}
            order={section('limitations').order}
          >
            {analysis.limitations.map((limitation) => (
              <ClaimCard
                key={limitation.id}
                claim={limitation}
                category="LIMITATION"
                mode={mode}
                label={
                  limitation.provenance === 'AUTHOR_STATED'
                    ? "Authors' limitation"
                    : 'Interpretation note'
                }
                onEvidence={showEvidence}
                viewedEvidence={viewedEvidence}
              />
            ))}
          </DisclosureSection>
        ) : null}

        {analysis.interpretationBoundaries.length > 0 ? (
          <DisclosureSection
            title="What this does not prove"
            count={analysis.interpretationBoundaries.length}
            defaultOpen={section('boundaries').defaultOpen}
            order={section('boundaries').order}
          >
            {analysis.interpretationBoundaries.map((boundary) => (
              <ClaimCard
                key={boundary.id}
                claim={boundary}
                category="CONTEXT"
                mode={mode}
                onEvidence={showEvidence}
                viewedEvidence={viewedEvidence}
              />
            ))}
          </DisclosureSection>
        ) : null}

        {missingDetails.length > 0 ? (
          <DisclosureSection
            title="Not found in analysed text"
            count={missingDetails.length}
            defaultOpen={section('reportingGaps').defaultOpen}
            order={section('reportingGaps').order}
          >
            <p className="reporting-gap-note">
              These useful reporting items were not identified in the extracted sections. This is a
              navigation cue, not proof they were omitted from the full paper.
            </p>
            <ul className="reporting-gap-list">
              {missingDetails.map((label) => (
                <li key={label}>{TAILORED_DETAIL_LABELS[label]}</li>
              ))}
            </ul>
          </DisclosureSection>
        ) : null}

        {generalFacts.length > 0 ? (
          <DisclosureSection
            title={sectionTitle('facts', viewProfile)}
            count={generalFacts.length}
            defaultOpen={section('facts').defaultOpen}
            order={section('facts').order}
          >
            <dl className="facts">
              {generalFacts.map((fact) => (
                <FactRow
                  key={fact.id}
                  fact={fact}
                  viewProfile={viewProfile}
                  onEvidence={showEvidence}
                  viewedEvidence={viewedEvidence}
                />
              ))}
            </dl>
          </DisclosureSection>
        ) : null}

        {analysis.methods.length > 0 ? (
          <DisclosureSection
            title={sectionTitle('methods', viewProfile)}
            count={analysis.methods.length}
            defaultOpen={section('methods').defaultOpen}
            order={section('methods').order}
          >
            {analysis.methods.map((claim) => (
              <ClaimCard
                key={claim.id}
                claim={claim}
                category="METHOD"
                mode={mode}
                onEvidence={showEvidence}
                viewedEvidence={viewedEvidence}
              />
            ))}
          </DisclosureSection>
        ) : null}
      </div>

      <details className="highlight-legend">
        <summary>Highlight colours</summary>
        <div>
          <span className="legend-result">Result</span>
          <span className="legend-method">Method</span>
          <span className="legend-limitation">Limitation</span>
          <span className="legend-context">Context</span>
        </div>
      </details>
    </EvidenceSourcesContext.Provider>
  );
}
