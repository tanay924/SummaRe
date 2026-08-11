# Research Skimmer benchmark

This benchmark tests whether Research Skimmer identifies the right kind of paper, activates relevant analysis adapters, covers important claims, and links those claims to the source text.

## Contents

- `manifest.json`: 40 public papers with expected profile facets and 88 AI-reviewed reference claims.
- `ai-review-decisions.json`: reproducible full-text AI corrections, kept distinct from human review.
- `INDEPENDENT_AI_REVIEW.md`: evidence-backed disagreements and tooling findings from the independent second AI pass.
- `reports/acquisition.json`: reproducible download, hash, page-count, text-extraction, and product-limit checks.
- `reports/reference-audit.json`: quote/page matching audit against all cached PDFs.
- `review/profile-review.csv`: human review worksheet for classification and layout labels.
- `review/reference-review.csv`: human review worksheet for questions, findings, limitations, and interpretation boundaries.

The PDFs themselves are not checked into the repository. `pnpm benchmark:acquire` downloads them into the ignored `benchmark/cache` directory from the source URLs and verifies that each file is a parseable PDF.

## Coverage

The current set contains 40 papers from Europe PMC and arXiv, spanning 13 methodology labels, 5 subject domains, all 8 analysis adapters, and single-column, two-column, mixed, table-heavy, and equation-heavy layouts. Four 33–50 page papers exercise the section-aware long-document path; all 40 fit the current 100-page viewer boundary.

The manifest enforces 30–50 unique papers, at least 10 methodologies, 5 domains, and 7 adapters. Acquisition fails if a source cannot be parsed or if its observed compatibility disagrees with the manifest.

## Commands

```powershell
pnpm benchmark:draft
pnpm benchmark:validate
pnpm benchmark:acquire
pnpm benchmark:audit
pnpm benchmark:routing-audit
pnpm benchmark:apply-ai-review
pnpm benchmark:apply-audit-pages
pnpm benchmark:review-pack
pnpm benchmark:run -- benchmark/manifest.json benchmark/cache http://127.0.0.1:4317 benchmark/runs/sample.json paper-id another-paper-id
pnpm benchmark:score -- benchmark/manifest.json path/to/run.json benchmark/reports/run-name.json
```

The live runner requires explicit paper IDs so a typo cannot accidentally send all 40 papers to a paid API. It uses the same PDF.js source-map builder and section-aware selector as the extension. Start a locally configured live API before invoking it. The runner retries only controlled transient capacity/rate errors, waits longer than the API's bounded extraction/repair/verification path, and preserves source spans plus local diagnostics for failed papers. The current 40-paper manifest fits the 100-page viewer boundary; any future `LIMIT_STRESS` fixture rejected with `DOCUMENT_LIMIT_EXCEEDED` is reported separately from a failed analysis.

For local diagnosis, set `API_LOG_ERRORS=true` to enable Fastify error logging and `EXPOSE_ANALYSIS_DIAGNOSTICS=true` to include a bounded internal diagnostic in the benchmark response. Never enable diagnostic responses in production.

`benchmark:draft` refreshes public metadata and creates provisional abstract-derived labels. It deliberately does not mark them as reviewed. It overwrites the manifest; reapply `benchmark:apply-ai-review`, rerun the audit/page steps, and regenerate the review pack after intentionally refreshing the draft.

The current manifest is `AI_REVIEWED`, not `HUMAN_REVIEWED`. See [AI_REVIEW.md](AI_REVIEW.md) and [INDEPENDENT_AI_REVIEW.md](INDEPENDENT_AI_REVIEW.md) for the two AI passes, and [HUMAN_REVIEW.md](HUMAN_REVIEW.md) for the remaining release-gate process.

`benchmark:routing-audit` is a provider-free regression check for the lexical adapter candidates supplied to the analysis prompt. Against the current AI-reviewed profiles it detects all 42 expected adapters (1.00 recall) with 0.79 precision. These are deliberately permissive hints, not classifications; the model and independent facet verification must still reject extra candidates. The generated evidence is in `reports/routing-hint-audit.json`.

## Metrics

The scorer reports:

- contribution-type exact accuracy;
- methodology, domain, and adapter F1;
- token-overlap (lexical) coverage of reference claims;
- provisional citation-anchor recall against the selected source spans;
- forbidden-claim matches and duplicated-claim rate;
- mean latency and estimated cost when supplied by the run;
- the number of citation judgments still awaiting human validation.

Lexical overlap and citation-anchor recall are useful regression signals, not substitutes for human judgment. The benchmark should only be treated as a release gate after its labels are marked `HUMAN_REVIEWED` using the process in [HUMAN_REVIEW.md](HUMAN_REVIEW.md).
