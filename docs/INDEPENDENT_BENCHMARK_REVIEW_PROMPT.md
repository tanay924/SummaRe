# Standalone prompt for an independent AI reviewer

Copy everything below into a new AI coding-agent task. The agent needs access to the repository and a shell, but no prior conversation context.

---

You are an independent reviewer for a Chrome-extension project called Research Skimmer. The repository is at:

`C:\Users\tanay\Documents\Playground\research-skimmer`

If that path does not exist, locate the repository containing `apps/extension`, `apps/api`, `packages/evaluation`, and `benchmark/manifest.json` before continuing.

Product purpose: Research Skimmer opens academic PDFs, classifies the paper, produces a field-appropriate structured skim, and links important claims to source passages. Its governing rule is “Nothing important without evidence.” The benchmark is meant to test paper-type/domain/adapter classification, important-claim coverage, and evidence grounding across fields.

Your task is to independently review the benchmark and its review tooling. Do not trust or rubber-stamp the existing AI review. Treat `benchmark/ai-review-decisions.json` and `benchmark/AI_REVIEW.md` as claims to verify, not authority. Do not call any reviewed item “human-reviewed,” and do not change `AI_REVIEWED` to `HUMAN_REVIEWED`.

Work autonomously. Inspect and fix clear problems without asking the user for routine decisions. Preserve unrelated work and do not commit cached PDFs.

First read, in full:

- `README.md`
- `benchmark/README.md`
- `benchmark/AI_REVIEW.md`
- `benchmark/HUMAN_REVIEW.md`
- `benchmark/manifest.json`
- `benchmark/ai-review-decisions.json`
- `benchmark/reports/acquisition.json`
- `benchmark/reports/reference-audit.json`
- `packages/evaluation/src/schema.ts`
- `packages/evaluation/src/apply-ai-review.ts`
- `packages/evaluation/src/audit-manifest.ts`
- `packages/evaluation/src/scoring.ts`

Then verify the local state:

```powershell
pnpm benchmark:validate
pnpm benchmark:acquire
pnpm benchmark:audit
```

The PDFs should be in the ignored `benchmark/cache` directory. If they are already present, use those exact files. Do not redistribute or commit them. If a PDF is missing, use `pnpm benchmark:acquire`; do not substitute a different paper/version silently.

Review every one of the 40 papers—no sampling—and every retained reference. For each paper, inspect enough of the full PDF to determine:

1. whether title, year, identifier, landing URL, and PDF correspond to the same work;
2. whether source-license wording is accurate and conservative (public accessibility is not automatically an open license);
3. whether layout and `SUPPORTED`/`LIMIT_STRESS` labels match the actual PDF and the 100-page viewer boundary;
4. whether `contributionType`, every methodology, every domain, and every adapter are genuinely central enough to be expected model outputs;
5. whether multi-method labels are justified rather than added merely because a paper mentions another method;
6. whether each `QUESTION` is the actual research objective rather than background;
7. whether each `FINDING` is central, correctly scoped, quantitatively exact where relevant, and not a method, motivation, or prior-work statement;
8. whether each `LIMITATION` is a limitation of the study, preferably author-stated, rather than a result, knowledge gap, or weakness of prior work;
9. whether each `INTERPRETATION_BOUNDARY` follows from the cited design and is appropriate to that scientific context rather than a generic observational warning;
10. whether each summary is entailed by its source quote at the same strength, and whether `sourcePage` points to the printed PDF page containing that quote.

Apply discipline by paper type:

- systematic reviews/meta-analyses: distinguish search/synthesis from pooled results and check both labels when applicable;
- randomized trials: prioritize intervention, comparator, primary outcome, effect size/interval, population, and important subgroup boundaries;
- observational cohorts/econometrics: do not turn adjusted association into causation; ensure design evidence supports any boundary;
- qualitative papers: preserve the authors' substantive themes and sample/context, not generic prevalence language;
- laboratory/field experiments: distinguish controlled intervention from observational field data;
- ML papers: include dataset/task metrics only when model quality is a central outcome;
- systems papers: prioritize throughput, latency, memory, scale, baselines, and workload/hardware conditions;
- theoretical/methods papers: do not invent empirical conclusions; surface the theorem, estimator, assumptions, guarantees, or demonstrated method behavior;
- protocols: never report planned outcomes as completed findings.

Use `pnpm benchmark:inspect -- <paper-id>` for quick first-page inspection, but inspect later pages when the claim or limitation requires it. Treat normalized/fuzzy audit matches as navigation evidence only; personally verify that the local passage is the intended quote. PDF extraction can split ligatures, hyphenated lines, columns, equations, and tables, so a failed exact-string match is not automatically a bad citation.

Record concrete disagreements in a new file `benchmark/INDEPENDENT_AI_REVIEW.md`, organized by severity and paper ID. For every disagreement include current value, corrected value, source page, and reasoning. Also record the number of papers and references you actually checked, including items accepted unchanged.

Implement confirmed corrections in the reproducible layer `benchmark/ai-review-decisions.json`, then regenerate the manifest in this order:

```powershell
pnpm benchmark:apply-ai-review
pnpm benchmark:audit
pnpm benchmark:apply-audit-pages
pnpm benchmark:audit
pnpm benchmark:review-pack
pnpm benchmark:validate
```

Keep provenance honest. Leave the manifest at `AI_REVIEWED` / `FULL_TEXT_AI_REVIEW`. Update the reviewer field to name your model and state that this was an independent second AI pass; never imply a human reviewed it. If no corrections are needed, still write the independent review report with the checks performed and evidence for that conclusion.

Review the tooling itself for bugs that could invalidate results, especially non-idempotent corrections, duplicate IDs, stale audit reports, weak quote-to-page resolution, misleading metrics, schema paths that permit AI review to masquerade as human review, or CSV column misalignment. Add or update focused tests for bugs you fix.

Finish by running:

```powershell
pnpm check
```

Report:

- the most serious findings first;
- exact files changed;
- correction counts (profiles, replaced/removed/added references, licenses, layouts);
- benchmark validation and audit totals;
- test/typecheck/lint/build results;
- any remaining uncertainty requiring a human/domain expert.

Do not claim the benchmark is human-reviewed or publication-grade. The goal is an independent, evidence-backed second AI pass and a clean handoff for later human cross-validation.

---
