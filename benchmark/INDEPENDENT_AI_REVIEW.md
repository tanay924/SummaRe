# Independent second AI benchmark review

Reviewer: Codex (GPT-5; independent second AI pass)  
Review date: 2026-08-09  
Provenance: `AI_REVIEWED` / `FULL_TEXT_AI_REVIEW` / reviewer type `AI`; this is not human review.

## Scope and disposition

I checked all 40 cached PDFs and all 87 references retained before this pass. For every paper I checked the repository metadata and cached work identity, license wording, page count and compatibility boundary, layout, expected profile, and every reference against the full text. I inspected later pages for claims, limitations, tables, experiments, and formal results rather than relying on first pages or audit scores.

- Papers checked: 40/40.
- Pre-pass references checked: 87/87.
- Papers with at least one second-pass correction: 18; papers accepted unchanged: 22.
- Pre-pass references accepted unchanged: 74; replaced: 13; removed: 0; added: 1.
- Final references: 88.
- Profile corrections: 4; title corrections: 1; license corrections: 3; layout corrections: 0; compatibility corrections: 0.
- All 36 `SUPPORTED` papers are at or below 30 PDF pages. The four `LIMIT_STRESS` papers are `flashattention` (34), `judge-design-clustering` (33), `regularized-deepiv` (41), and `rd-external-validity` (50).

## High-severity tooling findings

| Area                             | Current behavior before correction                                                                                                                                                                           | Corrected behavior                                                                                                                                                                                                                   | Why it mattered                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Review provenance                | Status and method were coupled, but an arbitrary `reviewedBy` string could still accompany `HUMAN_REVIEWED`.                                                                                                 | Reviewed annotations require `reviewerType`; AI and human statuses require `AI` and `HUMAN` respectively, and drafts reject review provenance. The AI applicator writes `reviewerType: AI`.                                          | Prevents an AI-produced manifest from masquerading as human-reviewed through a misleading name.  |
| Quote-to-page audit              | When exact/canonical matching failed, `sourcePageMatches` trusted the highest token-recall page regardless of confidence or ambiguity. Tokenization also retained trailing periods and reduced valid recall. | Resolution is explicitly `EXACT`, `CANONICAL`, strong-and-unique `FUZZY`, or `UNRESOLVED`; fuzzy matching requires both recall and margin thresholds, token punctuation is normalized, and page backfill refuses unresolved matches. | The old report could claim zero disagreements while silently choosing a weak or non-unique page. |
| Run integrity and metrics        | Duplicate submitted paper IDs were schema-valid and could inflate `submittedPapers`; all references were counted as awaiting human judgment even after a real human review.                                  | Run IDs are unique by schema, submitted counts are defensively deduplicated, and only non-human-reviewed references remain pending.                                                                                                  | Prevents misleading coverage and review-completion totals.                                       |
| Report freshness                 | Acquisition reports did not identify the manifest they described.                                                                                                                                            | Acquisition reports include the manifest SHA-256, matching the audit report's freshness mechanism.                                                                                                                                   | Makes stale acquisition state detectable after benchmark edits.                                  |
| Reproducible metadata correction | AI decisions could correct licenses and labels but not a paper title.                                                                                                                                        | Decisions can carry a title correction; the applicator remains byte-idempotent.                                                                                                                                                      | Keeps the title fix in the reproducible layer instead of hand-editing generated output.          |

Focused schema, scoring, and page-audit tests cover these changes. The regenerated profile CSV also exposes `reviewer_type`; both CSV files were parsed with a single consistent column width.

## Paper disagreements: metadata and licenses

| Severity | Paper ID                  | Field   | Current value                                          | Corrected value                                                             | Source                                                    | Reasoning                                                                                                          |
| -------- | ------------------------- | ------- | ------------------------------------------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| High     | `dexamethasone-covid-rct` | title   | `Dexamethasone in Hospitalized Patients with Covid-19` | `Dexamethasone in Hospitalized Patients with Covid-19 — Preliminary Report` | PDF p. 1                                                  | The cached work is the preliminary report; the shorter title described a different/final presentation of the work. |
| Medium   | `vllm`                    | license | arXiv non-exclusive distribution license               | `CC BY 4.0`                                                                 | [official arXiv record](https://arxiv.org/abs/2309.06180) | The record's license link is Creative Commons Attribution 4.0, not arXiv's default distribution license.           |
| Medium   | `regularized-deepiv`      | license | arXiv non-exclusive distribution license               | `CC0 1.0`                                                                   | [official arXiv record](https://arxiv.org/abs/2403.04236) | The record links to the Creative Commons public-domain dedication.                                                 |
| Medium   | `gravitational-waves`     | license | arXiv non-exclusive distribution license               | `CC BY 4.0`                                                                 | [official arXiv record](https://arxiv.org/abs/1602.03837) | The record's license link is Creative Commons Attribution 4.0.                                                     |

The other title/year/identifier/landing/PDF combinations and conservative license descriptions were accepted. Public accessibility was not treated as proof of an open license.

## Paper disagreements: expected profiles

| Severity | Paper ID                  | Field         | Current value                                 | Corrected value            | Source page(s) | Reasoning                                                                                                           |
| -------- | ------------------------- | ------------- | --------------------------------------------- | -------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Medium   | `judge-design-clustering` | methodologies | `ECONOMETRIC_ANALYSIS`, `SIMULATION_MODELING` | add `THEORETICAL_ANALYSIS` | pp. 1, 7       | Formal estimator derivations and proofs are central, alongside Monte Carlo and empirical revisits.                  |
| Medium   | `regularized-deepiv`      | methodologies | `ECONOMETRIC_ANALYSIS`, `SIMULATION_MODELING` | add `THEORETICAL_ANALYSIS` | pp. 1, 7       | The paper makes formal convergence and finite-sample guarantees a central contribution.                             |
| Medium   | `rd-external-validity`    | methodologies | `ECONOMETRIC_ANALYSIS`, `SIMULATION_MODELING` | add `THEORETICAL_ANALYSIS` | pp. 1, 8       | Identification theory and uniform confidence bands are central, not incidental to the simulations and applications. |
| Medium   | `deep-double-descent`     | methodologies | `ML_BENCHMARK`, `THEORETICAL_ANALYSIS`        | `ML_BENCHMARK`             | pp. 2, 5       | The work explicitly presents empirical evidence and experiments; it does not develop theorem/proposition results.   |

All contribution types, domains, adapters, layouts, and compatibility labels not listed above were accepted.

## Paper disagreements: references

| Severity | Paper ID / reference                              | Current value                                                                 | Corrected value                                                                                                                                      | Source page | Reasoning                                                                                           |
| -------- | ------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| High     | `dexamethasone-covid-rct-finding`                 | Overall mortality effect only.                                                | Retain the overall rate ratio and the prespecified benefit in invasive ventilation/oxygen, plus the no-benefit boundary without respiratory support. | 1           | An RCT reference must preserve the central subgroup boundary emphasized in the abstract conclusion. |
| High     | `kidney-disease-covid-cohort-finding`             | Vague statement that kidney disease was common and associated with mortality. | Adjusted Cox estimates: creatinine HR 2.10, BUN 3.97, stage-2 AKI 3.51, and stage-3 AKI 4.38.                                                        | 2           | The central quantitative adjusted associations are available and materially more useful.            |
| High     | `frontline-worker-covid-cohort-finding`           | HR 11.61 before inverse-probability weighting only.                           | Preserve HR 11.61 and the testing/selection-weighted HR 3.40.                                                                                        | 2           | Omitting the bias-adjusted estimate overstated the headline association.                            |
| High     | `ray-distributed-framework-finding`               | More than 1.8 million tasks/s without workload or node-count conditions.      | Empty-task workload: over 1 million tasks/s at 60 nodes, over 1.8 million at 100 nodes, and 100 million tasks in 54 s.                               | 9           | Systems claims need workload and scale conditions.                                                  |
| Medium   | `remdesivir-severe-covid-rct-question`            | Generic randomized multicenter design sentence.                               | Explicit effectiveness-and-safety objective for intravenous remdesivir in hospitalized adults with severe Covid-19.                                  | 3           | The corrected quote is the actual trial objective.                                                  |
| Medium   | `thrombosis-covid-cohort-causality-boundary`      | Prospective cohort wording without the comparison method.                     | Include propensity-score matching to non-Covid-19 ARDS and retain a non-randomized association boundary.                                             | 1           | The cited design now entails the full boundary summary.                                             |
| Medium   | `critical-covid-nyc-cohort-question`              | Background statement that data were needed.                                   | Authors' stated aim to characterize epidemiology, course, and mortality risk factors in two New York hospitals.                                      | 2           | A knowledge gap is not the research objective.                                                      |
| Medium   | `video-consulting-qualitative-finding`            | Positive participant experiences only.                                        | Preserve the visual/communication benefits and common technical/reliability/integration problems.                                                    | 1           | The qualitative result needs the authors' balanced context, not only the favorable theme.           |
| Medium   | `resnet-finding`                                  | Generic claim that residual networks optimize more easily.                    | 152-layer ensemble, 3.57% ImageNet error, and ILSVRC 2015 classification win.                                                                        | 1           | The headline model-quality outcome is quantitative and central.                                     |
| Medium   | `zero-memory-optimization-finding`                | 8× model size and 10× performance without conditions.                         | More than 100B parameters on 400 GPUs at 15 petaflops, with the stated 8×/10× comparison.                                                            | 1           | Systems results require hardware and scale context.                                                 |
| Medium   | `judge-design-clustering-finding`                 | Described only the second estimator.                                          | Cover both bias-free estimators and the Monte Carlo/two-design empirical relevance.                                                                  | 1           | The previous reference omitted half of the central methodological contribution.                     |
| Medium   | `neural-tangent-kernel-question`                  | A proved result was used as the question.                                     | Authors' stated objective: infinite-width fully connected networks and training dynamics.                                                            | 2           | Separates the research objective from the theorem/result.                                           |
| Medium   | `deep-double-descent-question`                    | A double-descent result was used as the question.                             | Stated empirical purpose of reconciling and challenging conventional generalization views.                                                           | 2           | Separates purpose from result and aligns with the empirical profile.                                |
| Medium   | `virtual-economy-market-interventions-limitation` | No retained limitation.                                                       | Add authors' item-level, short/medium-horizon, no-player-data, illicit-trading, and incomplete-market-coverage limitations.                          | 8           | These directly scope the paper's quasi-experimental causal estimates.                               |

No pre-pass reference was removed in this review. The remaining 74 were accepted unchanged after full-text inspection.

## Regeneration and mechanical audit

The required sequence completed: apply AI review, audit, apply audited pages, audit again, regenerate review pack, and validate. A second application produced the same manifest SHA-256 (`fb73510c6037ac49e5a431014c53e15d8b6152903b06d75881b78e0e2315f8f9`), confirming byte-level idempotence.

- Validation: 40 papers, 13 methodologies, 5 domains, 8 adapters, 88 references; all 40 remain `AI_REVIEWED`.
- Acquisition: 40 ready, 0 errors, 0 expectation mismatches; acquisition and audit reports carry the current manifest hash.
- Audit: 30 exact normalized matches; 60 canonical matches; 24 additional safe fuzzy resolutions; 4 automated page resolutions deliberately left unresolved; 0 source-page mismatches; 36 lexical role warnings.
- Review pack: 40 profile rows and 88 reference rows; profile CSV width 22 and reference CSV width 15 for every row.

The four unresolved automated matches are `mrna1273-vaccine-rct-finding` (stored p. 1), `providers-covid-qualitative-finding` (p. 2), `resnet-finding` (p. 1), and `vllm-question` (p. 1). Each has high recall on the stored page but similar wording elsewhere reduces the uniqueness margin. I manually verified the stored pages; the audit intentionally records uncertainty rather than converting that manual judgment into a mechanical match.

## Files changed

- Review inputs and documentation: `README.md`, `benchmark/README.md`, `benchmark/AI_REVIEW.md`, `benchmark/HUMAN_REVIEW.md`, `benchmark/INDEPENDENT_AI_REVIEW.md`, and `benchmark/ai-review-decisions.json`.
- Regenerated outputs: `benchmark/manifest.json`, `benchmark/reports/acquisition.json`, `benchmark/reports/reference-audit.json`, `benchmark/review/profile-review.csv`, and `benchmark/review/reference-review.csv`.
- Evaluation tooling: `packages/evaluation/src/schema.ts`, `apply-ai-review.ts`, `acquire.ts`, `audit-manifest.ts`, `reference-audit.ts`, `apply-audit-pages.ts`, `scoring.ts`, and `review-pack.ts`.
- Focused tests: `packages/evaluation/src/schema.test.ts`, `scoring.test.ts`, and `reference-audit.test.ts`.

No cached source PDF was modified or added to version control. Temporary extracted text and rendered page images used for visual review were removed after verification.

## Remaining uncertainty and handoff

- Scientific salience and multi-method boundaries remain AI judgments until a human or relevant domain expert reviews the regenerated worksheets.
- Publisher/repository reuse terms can change and should be rechecked before redistributing any PDF. Cached PDFs remain local and ignored.
- The 36 role warnings are lexical prompts for inspection, not failed citations; all were inspected in this pass.
- The benchmark is not human-reviewed, publication-grade ground truth, or a trusted release gate yet. Complete [HUMAN_REVIEW.md](HUMAN_REVIEW.md) before using it that way.
