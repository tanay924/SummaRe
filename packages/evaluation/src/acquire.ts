import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { MAX_EXTRACTED_PAPER_CHARACTERS, MAX_PAPER_PAGES } from '@research-skimmer/schemas';
import { benchmarkManifestSchema } from './schema.js';

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const cacheDirectory = resolve(process.argv[3] ?? '../../benchmark/cache');
const reportPath = resolve(process.argv[4] ?? '../../benchmark/reports/acquisition.json');
const manifestSource = await readFile(manifestPath, 'utf8');
const manifest = benchmarkManifestSchema.parse(JSON.parse(manifestSource));
const manifestSha256 = createHash('sha256').update(manifestSource).digest('hex');
await mkdir(cacheDirectory, { recursive: true });

async function download(url: string): Promise<Uint8Array> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        headers: { 'user-agent': 'ResearchSkimmerBenchmark/0.1' },
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        if (response.status === 429 && attempt < 3) {
          const retryAfter = Number(response.headers.get('retry-after'));
          await new Promise((resolveDelay) =>
            setTimeout(
              resolveDelay,
              Number.isFinite(retryAfter) ? retryAfter * 1_000 : attempt * 5_000,
            ),
          );
          continue;
        }
        throw new Error(`HTTP ${response.status}`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (new TextDecoder('ascii').decode(bytes.slice(0, 5)) !== '%PDF-') {
        throw new Error('Response is not a PDF.');
      }
      return bytes;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolveDelay) => setTimeout(resolveDelay, attempt * 750));
    }
  }
  throw lastError;
}

async function inspectPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const document = await task.promise;
    let extractedCharacters = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      extractedCharacters += content.items.reduce(
        (sum, item) => sum + ('str' in item ? item.str.length : 0),
        0,
      );
    }
    return { pageCount: document.numPages, extractedCharacters };
  } finally {
    await task.destroy();
  }
}

const results = [];
for (const [index, paper] of manifest.papers.entries()) {
  const startedAt = Date.now();
  try {
    const cachedPath = join(cacheDirectory, `${paper.id}.pdf`);
    let bytes: Uint8Array;
    let cached = true;
    try {
      bytes = new Uint8Array(await readFile(cachedPath));
    } catch {
      cached = false;
      bytes = await download(paper.source.pdfUrl);
    }
    const inspection = await inspectPdf(bytes);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (!cached) await writeFile(cachedPath, bytes);
    const withinProductLimits =
      bytes.byteLength <= 50 * 1024 * 1024 &&
      inspection.pageCount <= MAX_PAPER_PAGES &&
      inspection.extractedCharacters >= 200 &&
      inspection.extractedCharacters <= MAX_EXTRACTED_PAPER_CHARACTERS;
    results.push({
      paperId: paper.id,
      status: 'READY',
      bytes: bytes.byteLength,
      sha256,
      ...inspection,
      withinProductLimits,
      expectedCompatibility: paper.expectedCompatibility,
      expectationMatches:
        paper.expectedCompatibility === 'SUPPORTED' ? withinProductLimits : !withinProductLimits,
      durationMs: Date.now() - startedAt,
      cached,
    });
  } catch (error) {
    results.push({
      paperId: paper.id,
      status: 'ERROR',
      error: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - startedAt,
    });
  }
  process.stdout.write(`[${index + 1}/${manifest.papers.length}] ${paper.id}\n`);
  if (paper.source.repository === 'EUROPE_PMC') {
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 400));
  }
}

const report = {
  schemaVersion: '1.0.0',
  createdAt: new Date().toISOString(),
  manifestSha256,
  manifest: manifest.name,
  summary: {
    total: results.length,
    ready: results.filter((result) => result.status === 'READY').length,
    errors: results.filter((result) => result.status === 'ERROR').length,
    expectationMismatches: results.filter(
      (result) => 'expectationMatches' in result && !result.expectationMatches,
    ).length,
  },
  papers: results,
};
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`${JSON.stringify(report.summary)}\nReport: ${reportPath}\n`);
if (report.summary.errors > 0 || report.summary.expectationMismatches > 0) process.exitCode = 1;
