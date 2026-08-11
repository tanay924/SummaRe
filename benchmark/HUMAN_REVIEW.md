# Human cross-validation

The automated draft has received two complete full-text AI reviews, but a person must still verify scientific salience and citation correctness before the scores become a trustworthy release gate. Read [AI_REVIEW.md](AI_REVIEW.md) and [INDEPENDENT_AI_REVIEW.md](INDEPENDENT_AI_REVIEW.md) for their scope and limitations.

## What to review

Open the two CSV files in `benchmark/review` in Excel or Google Sheets. For every row, enter one of these values in `decision`:

- `ACCEPT`: the draft is correct and useful;
- `EDIT`: use the corrected columns to supply the replacement;
- `REMOVE`: the reference should not be part of the benchmark.

For profile rows, confirm the source license, paper layout, contribution type, methodologies, domains, and adapters. Multiple methodologies/adapters are separated with `|`. Only fill corrected fields when the decision is `EDIT`. Eight Europe PMC records use conservative wording that they are publicly accessible while publisher copyright/reuse terms apply; check the publisher or repository record before the benchmark metadata is published or any PDF is redistributed. The benchmark tooling itself only caches PDFs locally and does not commit them.

For reference rows:

1. Open the linked public paper.
2. Find the exact source quote in the full PDF, not only the repository abstract.
3. Confirm the quote supports the summary at the stated strength.
4. Confirm the claim is important enough that a useful skimmer should surface it.
5. Enter the printed PDF page in `source_page`.
6. Use corrected fields for wording, kind, or quote changes.

Pay special attention to:

- primary versus secondary findings;
- author-stated limitations versus limitations inferred from design;
- causal wording in observational studies;
- whether a meta-analysis and systematic review label both apply;
- whether systems/ML, econometrics/simulation, or other cross-cutting papers genuinely need both adapters;
- whether quantitative values and their denominators match exactly.

## Suggested review order

Start with one paper per methodology and resolve taxonomy disagreements first. Then review the remaining profiles. Finally check reference rows paper by paper so each PDF only needs to be opened once.

When the worksheets are complete, return them to Codex. The next step is to apply accepted corrections to `manifest.json`, mark reviewed papers as `HUMAN_REVIEWED` with reviewer/date metadata, and run a scored live-model baseline. AI review provenance must never be converted to human provenance without an actual person's completed review.
