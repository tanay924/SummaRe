import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { analysePaperResponseSchema } from '@research-skimmer/schemas';
import { selectAnalysisSpans } from '@research-skimmer/shared';
import { LiveClientError, postAnalysisWithRetry } from './live-client.js';
import { benchmarkManifestSchema, benchmarkRunSchema } from './schema.js';
import { sourceMapsFromPdf } from './pdf-source-maps.js';

const arguments_ = process.argv.slice(2);
if (arguments_[0] === '--') arguments_.shift();
const invocationDirectory = process.env.INIT_CWD ?? process.cwd();
const fromInvocation = (value: string | undefined, fallback: string) =>
  value ? resolve(invocationDirectory, value) : resolve(fallback);
const manifestPath = fromInvocation(arguments_[0], '../../benchmark/manifest.json');
const cacheDirectory = fromInvocation(arguments_[1], '../../benchmark/cache');
const apiUrl = new URL(arguments_[2] ?? 'http://127.0.0.1:4317');
const outputPath = fromInvocation(arguments_[3], '../../benchmark/runs/latest.json');
const selectedIds = arguments_.slice(4);
if (selectedIds.length === 0) {
  throw new Error(
    'Specify one or more paper IDs after the output path. This safety guard prevents accidental full-benchmark API spend.',
  );
}

const manifest = benchmarkManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')));
const paperById = new Map(manifest.papers.map((paper) => [paper.id, paper]));
for (const id of selectedIds) {
  if (!paperById.has(id)) throw new Error(`Unknown benchmark paper id: ${id}.`);
}

async function requestFor(paperId: string) {
  const bytes = new Uint8Array(await readFile(resolve(cacheDirectory, `${paperId}.pdf`)));
  const { pageCount, sourceMaps } = await sourceMapsFromPdf(bytes);
  const spans = selectAnalysisSpans(sourceMaps).spans.map(
    ({ itemRanges: _itemRanges, ...span }) => span,
  );
  return {
    document: {
      fingerprint: createHash('sha256').update(bytes).digest('hex'),
      pageCount,
      sourceName: `${paperId}.pdf`,
    },
    spans,
  };
}

const healthResponse = await fetch(new URL('/health', apiUrl));
if (!healthResponse.ok) throw new Error(`API health check returned ${healthResponse.status}.`);
const health = (await healthResponse.json()) as { provider?: string; analysisMode?: string };
if (health.analysisMode !== 'live') {
  throw new Error('The benchmark runner requires a live API provider, not mock mode.');
}

const papers = [];
for (const [index, paperId] of selectedIds.entries()) {
  process.stdout.write(`[${index + 1}/${selectedIds.length}] ${paperId}\n`);
  const startedAt = performance.now();
  let sourceSpans: Array<{ id: string; text: string }> | undefined;
  try {
    const request = await requestFor(paperId);
    sourceSpans = request.spans.map((span) => ({ id: span.id, text: span.text }));
    const payload = await postAnalysisWithRetry({
      url: new URL('/api/analyse-paper', apiUrl),
      body: request,
      onRetry(error, attempt, waitMilliseconds) {
        process.stdout.write(
          `  temporary ${error.code ?? error.status}; retry ${attempt + 1} in ${Math.round(waitMilliseconds / 1_000)}s\n`,
        );
      },
    });
    const response = analysePaperResponseSchema.parse(payload);
    papers.push({
      paperId,
      analysis: response.analysis,
      sourceSpans,
      latencyMs: Math.round(performance.now() - startedAt),
      providerLatencyMs: response.telemetry.providerElapsedMs,
      providerCalls: response.telemetry.providerCalls,
      ...(response.telemetry.inputTokens !== undefined
        ? { inputTokens: response.telemetry.inputTokens }
        : {}),
      ...(response.telemetry.outputTokens !== undefined
        ? { outputTokens: response.telemetry.outputTokens }
        : {}),
      ...(response.telemetry.totalTokens !== undefined
        ? { totalTokens: response.telemetry.totalTokens }
        : {}),
      ...(response.telemetry.estimatedCostUsd !== undefined
        ? { estimatedCostUsd: response.telemetry.estimatedCostUsd }
        : {}),
    });
  } catch (error) {
    papers.push({
      paperId,
      error: error instanceof Error ? error.message : 'Unknown benchmark failure.',
      ...(error instanceof LiveClientError && error.code ? { errorCode: error.code } : {}),
      ...(error instanceof LiveClientError ? { httpStatus: error.status } : {}),
      ...(error instanceof LiveClientError && error.diagnostic
        ? { diagnostic: error.diagnostic }
        : {}),
      ...(sourceSpans ? { sourceSpans } : {}),
      latencyMs: Math.round(performance.now() - startedAt),
    });
  }
}

const run = benchmarkRunSchema.parse({
  schemaVersion: '1.0.0',
  runId: `live-${new Date().toISOString().replaceAll(/[:.]/g, '-')}`,
  createdAt: new Date().toISOString(),
  model: health.provider ?? 'live-provider',
  papers,
});
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(run, null, 2)}\n`, 'utf8');
process.stdout.write(`Wrote run to ${outputPath}.\n`);
