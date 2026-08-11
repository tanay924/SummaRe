# Live baseline iteration report

Date: 2026-08-10  
Provider: Gemini (`gemini-3.5-flash-lite`)  
Scope: 11 fixed papers covering all 8 adapters, theory and natural-science fallbacks, and one intentional 33-page limit case.

## Outcome

The final full pass (`stratified-baseline-v5.json`) returned valid analyses for all 10 supported papers. The remaining paper was rejected with the expected, specific 30-page limit response. No supported paper failed and no forbidden claim was emitted.

The benchmark is still AI-reviewed rather than human-reviewed. Lexical and citation-anchor metrics below are provisional regression signals, not release-grade accuracy estimates.

| Run | Scored | Failed | Expected limit rejections | Contribution | Methodology F1 | Domain F1 | Adapter F1 | Lexical coverage | Citation anchor rate | Mean latency |
| --- | -----: | -----: | ------------------------: | -----------: | -------------: | --------: | ---------: | ---------------: | -------------------: | -----------: |
| v1  |      5 |      6 |                         0 |        1.000 |          0.800 |     0.960 |      0.800 |            0.667 |                0.767 |       23.3 s |
| v2  |      9 |      1 |                         1 |        1.000 |          0.833 |     0.852 |      0.889 |            0.519 |                0.685 |       49.1 s |
| v3  |      9 |      1 |                         1 |        1.000 |          0.907 |     0.926 |      0.889 |            0.611 |                0.611 |       28.9 s |
| v4  |      8 |      2 |                         1 |        0.875 |          0.958 |     0.958 |      0.875 |            0.521 |                0.604 |       16.3 s |
| v5  |     10 |      0 |                         1 |        0.900 |          0.950 |     0.967 |      0.800 |            0.633 |                0.550 |       27.1 s |

v1 counted the deliberate page-limit case as a failure and scored only the five papers that happened to succeed, so its quality rates are not directly comparable with v5's broader set.

For v5's 10 supported papers:

- median latency was 21.6 seconds;
- p90 latency was 30.1 seconds;
- maximum latency was 79.7 seconds after a free-tier rate-limit wait;
- 234 evidence-bearing entries survived verification: 216 direct, 8 partial, 10 design-inferred, and 0 unresolved;
- 16 of 24 reference claims met the lexical threshold;
- 14 of 24 reference claims met the provisional source-anchor threshold (the reported 0.55 is the macro-average across papers).

## Issues found and resolved

1. **Transient contention poisoned an entire run.** The live runner treated `SERVICE_BUSY`, `RATE_LIMITED`, and `PROVIDER_CAPACITY` as final paper failures. It now honors retry metadata, caps waits, and retries only transient codes.

2. **The client abandoned work before the server's bounded worst case.** The old 180-second benchmark deadline was shorter than extraction, optional repair, and verification with provider retries. It is now 240 seconds, preventing abandoned server work from making the next request look busy.

3. **Invalid model output was mislabeled as invalid client input.** Request parsing now raises a stable `INVALID_REQUEST`; downstream schema failures remain server errors. Opt-in development diagnostics retain the exact failure without exposing it in production.

4. **One invented evidence ID discarded the whole paper.** Repair prompts now include an explicit opaque ID allow-list. If a repaired response still contains an unknown ID, only claims with no valid evidence are omitted. The paper profile still fails closed if it has no valid source evidence.

5. **Gemini's schema subset ignored array bounds.** A provider-output normalizer now caps only arrays bounded by the shared Zod contract before strict validation. It does not invent, merge, or rewrite claims.

6. **Malformed JSON backslashes caused repeat failures.** The parser now repairs only invalid JSON backslash or Unicode escapes, then applies normal JSON parsing. Other malformed JSON still fails.

7. **Paper routing over-labeled secondary methods.** Prompts and deterministic taxonomy normalization now prefer primary methods: cohort over survey-as-instrument, econometric over generic observation, and theory over incidental simulation or ML experiments when no corresponding module is verified.

8. **Participant and systems modules leaked into unrelated fields.** Participant modules now require a participant-oriented domain and compatible methodology, both before and after facet verification. Natural-science observations do not become computer-systems evaluations merely because detectors and signal processing are described.

9. **Verification ignored provenance.** The verifier now receives explicit wording when a limitation is claimed to be author-stated. Design inferences cannot retain the authors' limitation label, and verification-unresolved ordinary claims are omitted.

10. **The document limit was generic and scored as a defect.** Page and character limits are shared between the extension, schema, and API. Oversized papers return `DOCUMENT_LIMIT_EXCEEDED`, and intentional limit-stress fixtures are reported separately from failures.

11. **Failed runs lost the source context needed to debug them.** Run artifacts now retain extracted source spans, HTTP status, error code, and optional local diagnostic even when analysis fails.

12. **Equivalent causality warnings could be duplicated.** The deterministic boundary check now recognizes “rather than” and “without” causal wording and inspects the model's reasoning as well as its display text.

## Final focused check

The last live soil-paper check verified the post-verification adapter guard:

- result: success;
- contribution: `EMPIRICAL_STUDY`;
- methodologies: `LAB_EXPERIMENT`, `OBSERVATIONAL_OTHER`;
- domain: `NATURAL_SCIENCE`;
- participant module: absent.

The expected experimental-science module was also absent in that stochastic response. This is a safe recall miss: the product omits a tailored section rather than substitute an unsupported participant section.

## Remaining limitations and next work

1. **Evidence-anchor scoring needs human adjudication.** Manual temporary review found that 7 of the 10 v5 anchor misses used clearly supporting alternate passages (for example a methods or conclusion passage instead of the benchmark's abstract quote). The remaining misses expose central-takeaway selection gaps, especially the long-Covid service principles and NTK early-stopping result. The scorer cannot treat one reference quote as the only valid evidence anchor.

2. **Adapter recall is still stochastic.** v5 adapter F1 was 0.80. The final guard reliably prevents irrelevant sections, but Gemini can omit a useful experimental or qualitative module. Improving recall now requires a larger human-reviewed set and likely a separate low-cost classification/extraction evaluation, not more prompt tuning against these 11 papers.

3. **Latency is too high for an “in seconds” promise.** Typical successful analysis is roughly 15–30 seconds, with free-tier waits producing 60–80 second outliers. Extraction, optional repair, and verification are serial. Reducing this materially requires provider/model changes, caching, or a redesigned verification pipeline and must be measured against grounding quality.

4. **The MVP still rejects long and scanned PDFs.** Papers over 30 pages, over 150,000 extracted characters, or without a text layer require section-aware chunking and OCR. Those are architectural projects rather than small fixes.

5. **Cost is not measured.** Run artifacts have no token usage or provider charge data, so `meanEstimatedCostUsd` remains null. Provider usage telemetry is needed before a dependable per-paper cost figure is possible.

6. **Human review remains the release gate.** All 88 reference judgments are still pending human validation. Profile ambiguity such as NTK being theoretical work versus a methods paper cannot be resolved confidently by repeated self-review from the same model family.

At this point, deterministic reliability and routing defects found by the live suite have been addressed. Further iteration is limited mainly by model variability, free-tier latency/capacity, single-anchor benchmark design, and the absence of human reference judgments.
