# Research Skimmer

Research Skimmer is a Chrome extension for quickly understanding academic PDFs while keeping important claims linked to their evidence. The PDF remains the main reading surface; a compact sidebar shows the study question, design, findings, limitations, and what the study does not establish.

The grounding rule is simple: the model selects stable source-span IDs created from PDF.js text items. It never invents PDF coordinates. Clicking **View evidence** scrolls to those items and briefly emphasizes the original passage.

## Current MVP

- Full-tab Chrome extension viewer built with WXT, React, TypeScript, and PDF.js.
- Opens the current public HTTP(S) PDF, a local file, or a dropped PDF.
- Optional Honey-style paper reminders: after one explicit permission grant, likely research PDFs open in the controlled viewer with a dismissible **Skim this paper** prompt, while recognised HTML paper pages can offer an **Open paper** prompt. Detection is local, site-level opt-outs are stored on-device, and no reminder starts AI analysis by itself.
- Extracts and renders born-digital or scanned PDFs up to 50 MB, 100 pages, and 600,000 text characters in the browser. Papers above the 150,000-character provider budget use a deterministic section-prioritized selection while preserving original evidence IDs.
- Detects image-only and mixed scanned papers, then offers a recommended bundled English Tesseract path that runs locally only after **Skim this paper** is clicked. A separately disclosed Gemini cloud fallback can read up to 20 scanned pages when local recognition is not good enough. Both paths retain page coordinates for the same source-linked evidence experience as native PDF text.
- Deterministic text-item ranges for accurate evidence highlights.
- Strict shared Zod contracts and separate extraction and evidence-verification passes.
- Plain-English and research-detail modes rendered from one grounded analysis.
- Persisted reader goals for understanding, triage, critique, or reproduction rearrange and expand the most relevant sections without another provider call.
- A per-paper **Adjust this view** control corrects presentation locally while preserving the evidence-backed detected classification.
- Progressive disclosure: the overview, findings, limitations, and interpretation boundaries lead; study facts, methods, reported numbers, reasoning, and the highlight legend expand on demand.
- At most 20 high-priority passages stay highlighted at once; any linked claim can still be opened and emphasized.
- An optional guided evidence trail and session-local viewed state for readers who want to verify claims sequentially.
- Hovering or focusing an evidence action previews the real source passage; **Back to reading** restores the reader's pre-jump position after opening evidence.
- A deterministic evidence-linked causality warning for observational designs when the model omits one.
- Evidence-backed paper-type and domain detection with a visible confidence level and a safe general fallback.
- Composable contribution, methodology, and domain facets rather than one brittle paper-type label.
- Up to three evidence-backed adapters selected independently for evidence synthesis, participant studies, qualitative research, ML, systems, econometrics, experimental science, simulation/modeling, and theoretical analysis; irrelevant modules are omitted.
- Profile-specific reporting cues list useful items not found in the analysed text while explicitly avoiding any claim that the full paper omitted them.
- Evidence-linked deterministic routing hints prompt the model to check applicable adapters without adding another provider call; methodology/domain verification remains authoritative.
- Mock, Gemini, and OpenAI backend providers; no provider key is ever shipped in the extension.
- A bounded 30-day on-device cache avoids repeat provider calls for an unchanged paper and analysis pipeline; cached evidence is reused only when it still maps to the current PDF extraction.
- The live sidebar reports actual server stages for extraction, structured repair, evidence verification, and final safeguards through a streamed NDJSON response.
- A collapsed analysis-details view reports numeric latency, provider-call, and provider-reported token usage without retaining paper text. Cost appears only when explicit per-token rates are configured.
- Conservatively detected numbered figure and table captions can appear as grounded key visuals with source navigation. The model is forbidden from inferring image trends or table cells that are absent from the caption.
- Optional Firebase anonymous authentication for a frictionless public beta.
- Per-minute, per-install daily, global daily, and concurrency limits.
- Transactional Firestore quotas for production and an in-memory store for local development.
- Explicit upload consent and a Gemini free-tier data-use warning.

Local OCR is deliberately separate from AI analysis: recognizing a scan with the recommended Tesseract option does not call an OCR API or upload page images. Once OCR has recovered the paper text, that extracted text follows the same explicit-consent Gemini or OpenAI analysis path as native PDF text. The optional cloud-reading button has its own checkbox because it sends bounded JPEG renders of scanned pages to Gemini before sending the recovered text through normal analysis.

## Repository layout

```text
research-skimmer/
|-- apps/
|   |-- api/          # Fastify analysis service
|   `-- extension/    # WXT Chrome extension and PDF viewer
|-- packages/
|   |-- evaluation/   # benchmark schemas, acquisition, scoring, and review-pack tooling
|   |-- schemas/      # shared request/response contracts
|   `-- shared/       # text normalization and source-map construction
|-- benchmark/        # 40-paper manifest, AI audit, reports, and human-review worksheets
|-- deploy/           # Cloud Run build/deployment template
|-- docs/             # external setup handoff
`-- fixtures/         # links for manual PDF layout checks
```

The product-pattern research behind the evidence trail is documented in [Grammarly product lessons](docs/GRAMMARLY_PRODUCT_LESSONS.md).

## Paper-aware analysis

The extraction pass classifies three independent facets: what the paper contributes, which methodologies it uses, and its subject domains. Those facets compose up to three relevant adapters:

| Adapter                 | Tailored sidebar content                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| Evidence synthesis      | Included studies, search scope, synthesis model, pooled effects, heterogeneity, bias, and certainty            |
| Participants and design | Participants, sample, intervention/comparator or exposure, outcomes, randomization, attrition, and adjustments |
| Qualitative analysis    | Recruitment, data collection, analytic approach, saturation, reflexivity, and coding reliability               |
| ML evaluation           | Task, datasets/splits, baselines, metrics, ablations, compute, and reproducibility                             |
| Systems evaluation      | System, workloads, hardware/software, performance, resources, scalability, and failure modes                   |
| Econometric analysis    | Data/unit, identification, outcomes, covariates, fixed effects, standard errors, and robustness                |
| Experimental science    | Experimental system, conditions, controls, replicates, measurements, instrumentation, and uncertainty          |
| Simulation and modeling | Model, assumptions, parameters, initial conditions, validation, sensitivity, scale, and uncertainty            |
| Theoretical analysis    | Formal setting, central claim, assumptions, result, proof strategy, intuition, scope, and implications         |

A paper can therefore be both an ML benchmark and systems evaluation, or combine econometrics with simulation, without being forced into one route. Every profile facet and tailored detail cites source spans. The independent verification pass checks them like other claims; unsupported adapters and fields are removed. Protocols are prevented from reporting planned outcomes as completed findings. Reporting-guideline concepts remain extraction prompts, not a universal study-quality score.

## Evaluation benchmark

The repository includes a 40-paper public benchmark covering 13 methodologies, 5 domains, the eight original adapters, and varied PDF layouts. The new theoretical-analysis adapter still needs dedicated benchmark references before it can be treated as benchmark-covered. All 40 source PDFs currently download, parse, and fit the 100-page viewer boundary; four 33–50 page papers exercise section-aware long-document handling. Two full-text AI passes, including an independent second review, produced 88 references, but the labels remain pending human cross-validation before they can serve as a release gate.

```powershell
pnpm benchmark:validate
pnpm benchmark:acquire
pnpm benchmark:audit
pnpm benchmark:review-pack
```

See [benchmark methodology](benchmark/README.md), the [AI review record](benchmark/AI_REVIEW.md), the [independent second-pass report](benchmark/INDEPENDENT_AI_REVIEW.md), and the [human review checklist](benchmark/HUMAN_REVIEW.md).

## Run locally with no AI cost

Requirements: Node.js 24+, pnpm 11+, and Chrome. Tesseract is installed as project dependencies and bundled into the extension, so no system-wide OCR installation is needed.

```powershell
pnpm install
pnpm dev:api
```

The API starts at `http://127.0.0.1:4317` with mock analysis, authentication disabled, and in-memory quotas. In a second terminal:

```powershell
pnpm dev:extension
```

To install manually, run `pnpm --filter @research-skimmer/extension build`, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. Do not select `chrome-mv3-dev` unless `pnpm dev:extension` is actively running; that development build expects a temporary WebSocket server on port 3000.

Open a public PDF in Chrome and click the extension action. Research Skimmer requests access only to that PDF's origin. For a local paper, open the viewer and choose **Choose PDF**.

For a scanned paper, the sidebar labels the detected scanned-page count and offers **Read locally and skim**. This loads Tesseract in the extension, keeps page images on the device, shows recognition progress, caches the recovered text on-device for 30 days, and fails safely rather than analysing too little recovered text.

To test automatic paper reminders, open Research Skimmer once, click **Enable** beside **Show up when a research paper opens**, and approve the optional website-access prompt. The next recognised research PDF will open in the Skimmer viewer and show the corner reminder. **Not now** suppresses the reminder for that paper, the site-level action suppresses future prompts on that host, and **Turn off** removes the broad optional host permission. No paper text is sent to the API until **Skim this paper** is clicked.

## Use live Gemini analysis locally

Copy `apps/api/.env.example` to `apps/api/.env` and set:

```dotenv
PAPER_ANALYSIS_PROVIDER=gemini
GEMINI_API_KEY=your_server_key_here
```

Restart the API. Extraction and verification default to `gemini-3.5-flash-lite`, currently Google's cost-efficient general-availability model. Override the two model variables independently if later testing shows the extraction pass needs a stronger model.

Gemini requests use two bounded attempts and a 35-second timeout per request so free-tier capacity failures do not sit through the SDK's five-attempt default. `GEMINI_REQUEST_TIMEOUT_MS` can override that timeout.

Live responses include elapsed time, provider-call count, and provider-reported input/output tokens under **Analysis details**. To show a dollar estimate, set `AI_INPUT_USD_PER_MILLION_TOKENS` and `AI_OUTPUT_USD_PER_MILLION_TOKENS` to the exact rates for the configured model and billing tier. Leaving them blank deliberately suppresses cost rather than guessing from stale pricing.

Do not put `GEMINI_API_KEY` in any `VITE_` variable. Vite variables are compiled into the extension and are recoverable by every user.

The local extension keeps authentication disabled by default. The production path uses Firebase ID tokens and Firestore quotas; follow [Google setup and deployment](docs/GOOGLE_SETUP.md).

## Optional OpenAI provider

Set `PAPER_ANALYSIS_PROVIDER=openai` and `OPENAI_API_KEY` in `apps/api/.env`. The default extraction and verification model is `gpt-5.6-terra`. OpenAI calls use strict JSON Schema output, `store: false`, and a 60-second request timeout configurable with `OPENAI_REQUEST_TIMEOUT_MS`.

## Verification

```powershell
pnpm check
```

This runs type checking, tests, linting, and production builds. The suite covers schema limits, normalization, structured-abstract and numbered-caption detection, source item ranges, scan detection, OCR word conversion and coordinate persistence, bounded local OCR rendering, OCR cache validation, bounded PDF downloads, evidence selection and display mapping, return-to-reading positions, numeric request telemetry, reading-mode presentation, composable profile and adapter fixtures, route-specific field filtering, protocol safeguards, safe classification fallback, benchmark validation/scoring, API health, grounded extraction, deterministic observational safeguards, Gemini request shape/error mapping, provider configuration, authentication errors, quota enforcement, and rejection of malformed or duplicate evidence data.

The API Docker image can be checked with:

```powershell
docker build --file Dockerfile.api --tag research-skimmer-api:local .
docker run --rm --publish 4317:8080 --env PORT=8080 research-skimmer-api:local
```

## API contract and safeguards

`POST /api/analyse-paper` accepts document metadata plus stable source spans. `POST /api/analyse-paper-stream` provides the same result with genuine progress events. Coordinates remain in the browser. The service enforces:

- 4 MB request bodies;
- validation of page bounds and unique source-span IDs before any paid provider call;
- 100 document pages and 150,000 selected analysis characters;
- Firebase bearer-token verification in production;
- three requests per user/IP per minute by default;
- five analyses per installation per UTC day by default;
- 100 analyses globally per UTC day by default;
- one concurrent analysis by default;
- one controlled repair attempt for invalid structured extraction.

Production startup also fails closed unless Firebase authentication, Firestore quotas, a live provider, and the published Chrome extension ID are configured.

The response distinguishes `DIRECT`, `PARTIAL`, `INFERRED_FROM_DESIGN`, and `UNRESOLVED` support. Unsupported claims lose their evidence action.

## Privacy and cost boundary

Paper text is uploaded only after the user accepts the analysis disclosure and clicks **Skim this paper**. With local OCR, page images stay in the browser and only Tesseract's extracted text enters the configured analysis path. The API does not persist or intentionally log paper text. Request telemetry contains numeric durations, call counts, and token counts only. Firestore stores only hashed identity usage counts and UTC dates. Up to 12 completed analyses and three local OCR extractions are cached for 30 days in the extension's on-device storage so reopening a paper does not repeat the corresponding work; clearing the extension's site data removes them.

Gemini's free tier has variable capacity and Google states that free-tier submitted content may be used to improve its products. The extension therefore tells users not to submit confidential papers. Production capacity failure returns a controlled message instead of silently switching to a paid provider.

Firebase anonymous identity is suitable for a small beta, not a complete anti-abuse system: users can reinstall to obtain a new identity. The hard global daily quota and Cloud Run's single-instance ceiling are the primary cost guards. Google sign-in, App Check where compatible, or a waitlist can be added for a wider launch.

## Known boundaries

- English research PDFs are the current target. Local OCR supports image-only and mixed scans, but recognition and approximate line coordinates still depend on scan clarity, page rotation, typography, equations, and column layout; unclear scans fail safely. Additional local OCR languages are not bundled yet.
- Native and OCR multi-column reading order remains heuristic. The included Tesseract assets increase the unpacked extension build size by roughly 7 MB and load only when a scan is analysed.
- Papers whose analysable text exceeds 150,000 characters use visible section-prioritized coverage; claims cannot be made from omitted passages.
- Numbered figure and table captions can be summarized, but the extension does not yet inspect graphics, axes, equations, or table-cell structure; users must open the linked visual for those details.
- Section headings use lightweight heuristics.
- Adapter selection supports qualitative, ML, systems, econometric, experimental-science, and simulation/modeling details. Live classifications have only been measured against AI-reviewed labels so far; human cross-validation is still required for a trusted release gate.
- Public PDF servers can block cross-origin downloads despite extension permission.
- A live Gemini run still requires the Google-owned key/project setup described in the deployment guide.
