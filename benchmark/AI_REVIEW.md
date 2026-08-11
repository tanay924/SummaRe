# AI review record

This benchmark has received two complete AI reviews against the 40 locally cached full-text PDFs. It is suitable as a stronger temporary development baseline, but it is **not human-reviewed scientific ground truth**. The initial-pass counts below are retained as review history; the current state is documented in [INDEPENDENT_AI_REVIEW.md](INDEPENDENT_AI_REVIEW.md).

## Initial-pass scope and outcome

The review covered every expected contribution type, methodology, domain, adapter, layout label, source-license description, and evidence reference in `manifest.json`.

- 40 of 40 papers reviewed;
- 92 initial draft references inspected;
- 57 references rewritten for role, salience, wording, encoding, or evidence quality;
- 7 false or unhelpful references removed;
- 2 author-stated limitations added;
- 87 references retained in the reviewed manifest;
- 6 paper profiles corrected;
- 8 ambiguous Europe PMC license labels replaced with conservative access/copyright wording;
- all 87 retained references assigned a PDF page.

The most common draft failure was sentence-role confusion: background text was selected as a research question, methods or prior-work criticism as a finding, and substantive results as limitations. Several correct findings were also too secondary to represent the paper. The review prioritized central quantitative results, full qualitative themes, primary systems measurements, and design evidence for interpretation boundaries.

## Initial-pass profile corrections

- `mental-disorder-onset-meta`: added `SYSTEMATIC_REVIEW` alongside `META_ANALYSIS`.
- `global-autism-prevalence-review`: added `SOCIAL_SCIENCE` because sociodemographic variation is an explicit review dimension.
- `cells-outer-space-lab`: changed the primary methodology to `FIELD_EXPERIMENT` because exposure occurred outside the ISS.
- `roots-compact-soil-lab`: added the observational field-chronosequence component and removed the unsupported engineering domain.
- `zero-memory-optimization`: retained systems evaluation only; model quality is not its central evaluated outcome.
- `neural-scaling-laws`: retained ML benchmarking only; its evidence is empirical scaling experiments rather than simulation.

## Current evidence audit

`pnpm benchmark:audit` independently reparses each cached PDF and checks each quote against extracted page text. After the independent second pass:

- 30 of 88 quotes match normalized extraction exactly and 60 match after conservative punctuation/Unicode canonicalization;
- 24 additional quotes have a strong, unique page-level token match;
- 4 high-recall matches remain deliberately unresolved by automation because similar text occurs on more than one page; their stored pages were manually checked in the second pass;
- 0 source-page disagreements remain;
- all 40 PDFs parse successfully.

The report's `roleWarning` field is only a lexical heuristic. It intentionally remains visible even after review and can flag valid numeric or objective sentences that lack words such as “result” or “aim.” It is not a failed-review count.

## Provenance and limitations

The reproducible correction layer is `ai-review-decisions.json`. Applying it sets `status` to `AI_REVIEWED`, `method` to `FULL_TEXT_AI_REVIEW`, and `reviewerType` to `AI`; the schema requires distinct human provenance before accepting `HUMAN_REVIEWED`. `reference-audit.json` records the separate mechanical evidence check.

An independent reviewer should not assume these decisions are correct. In particular, scientific salience, multi-method taxonomy boundaries, PDF layout labels, and publisher reuse terms still benefit from human or independent expert confirmation. Do not redistribute cached PDFs based solely on the manifest's source-license text.

The completed second pass is recorded in [INDEPENDENT_AI_REVIEW.md](INDEPENDENT_AI_REVIEW.md); its reusable instructions remain in [the standalone review prompt](../docs/INDEPENDENT_BENCHMARK_REVIEW_PROMPT.md). For eventual human cross-validation, use [HUMAN_REVIEW.md](HUMAN_REVIEW.md).
