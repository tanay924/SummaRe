import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { detectRoutingHints, selectAnalysisSpans } from '@research-skimmer/shared';
import { benchmarkManifestSchema } from './schema.js';
import { sourceMapsFromPdf } from './pdf-source-maps.js';

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const cacheDirectory = resolve(process.argv[3] ?? '../../benchmark/cache');
const reportPath = resolve(process.argv[4] ?? '../../benchmark/reports/routing-hint-audit.json');
const manifestSource = await readFile(manifestPath, 'utf8');
const manifest = benchmarkManifestSchema.parse(JSON.parse(manifestSource));

let truePositives = 0;
let falsePositives = 0;
let falseNegatives = 0;
const papers = [];
for (const [index, paper] of manifest.papers.entries()) {
  const bytes = new Uint8Array(await readFile(resolve(cacheDirectory, `${paper.id}.pdf`)));
  const { sourceMaps } = await sourceMapsFromPdf(bytes);
  const selection = selectAnalysisSpans(sourceMaps);
  const hints = detectRoutingHints(
    selection.spans.map(({ itemRanges: _itemRanges, ...span }) => span),
  );
  const expected = new Set(paper.expectedProfile.adapters);
  const detected = new Set(hints.map((hint) => hint.adapter));
  const missing = [...expected].filter((adapter) => !detected.has(adapter));
  const extra = [...detected].filter((adapter) => !expected.has(adapter));
  truePositives += [...expected].filter((adapter) => detected.has(adapter)).length;
  falseNegatives += missing.length;
  falsePositives += extra.length;
  papers.push({
    paperId: paper.id,
    expectedAdapters: [...expected],
    hints,
    missing,
    extra,
    selectionStrategy: selection.strategy,
  });
  process.stdout.write(`[${index + 1}/${manifest.papers.length}] ${paper.id}\n`);
}

const precision =
  truePositives + falsePositives === 0 ? 1 : truePositives / (truePositives + falsePositives);
const recall =
  truePositives + falseNegatives === 0 ? 1 : truePositives / (truePositives + falseNegatives);
const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
const report = {
  schemaVersion: '1.0.0',
  createdAt: new Date().toISOString(),
  manifestSha256: createHash('sha256').update(manifestSource).digest('hex'),
  reviewStatus: 'AI_REVIEWED',
  summary: {
    papers: papers.length,
    truePositives,
    falsePositives,
    falseNegatives,
    precision,
    recall,
    f1,
  },
  papers,
};
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`${JSON.stringify(report.summary)}\nReport: ${reportPath}\n`);
if (recall < 0.9) process.exitCode = 1;
