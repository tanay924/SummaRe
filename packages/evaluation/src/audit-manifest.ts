import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { normalizeText } from '@research-skimmer/shared';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { benchmarkManifestSchema, type BenchmarkReference } from './schema.js';
import { auditReferencePages } from './reference-audit.js';

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const cacheDirectory = resolve(process.argv[3] ?? '../../benchmark/cache');
const outputPath = resolve(process.argv[4] ?? '../../benchmark/reports/reference-audit.json');
const manifestSource = await readFile(manifestPath, 'utf8');
const manifest = benchmarkManifestSchema.parse(JSON.parse(manifestSource));
const manifestSha256 = createHash('sha256').update(manifestSource).digest('hex');

function roleWarning(reference: BenchmarkReference): string | null {
  const quote = reference.sourceQuote;
  if (/^\s*(?:funding|copyright|registration|keywords?|data availability)\b/i.test(quote)) {
    return 'Administrative text is not a useful scientific reference.';
  }
  if (
    reference.kind === 'QUESTION' &&
    !/\b(?:aim|objective|purpose|we (?:assess|compare|develop|evaluate|examine|investigate|propose|study|test)|this (?:paper|study|work))\b/i.test(
      quote,
    )
  ) {
    return 'Question quote does not use an obvious objective marker; inspect manually.';
  }
  if (
    reference.kind === 'FINDING' &&
    !/\b(?:result|find|found|show|demonstrat|report|observ|estimate|identif|emerg|associat|increase|decrease|reduce|improv|outperform|prevalence|effect|accuracy|throughput|latency|achiev|yield)\w*\b/i.test(
      quote,
    )
  ) {
    return 'Finding quote lacks an obvious result marker; inspect salience manually.';
  }
  if (
    reference.kind === 'LIMITATION' &&
    !/\b(?:limit|caution|however|uncertain|may not|struggle|constraint|bias|generaliz|future work)\w*\b/i.test(
      quote,
    )
  ) {
    return 'Limitation quote lacks an obvious limitation marker; inspect manually.';
  }
  return null;
}

const papers = [];
for (const [index, paper] of manifest.papers.entries()) {
  process.stdout.write(`[${index + 1}/${manifest.papers.length}] ${paper.id}\n`);
  const bytes = new Uint8Array(await readFile(resolve(cacheDirectory, `${paper.id}.pdf`)));
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(
        normalizeText(
          content.items
            .map((item) =>
              item && typeof item === 'object' && 'str' in item ? String(item.str) : '',
            )
            .join(' '),
        ),
      );
    }
    const references = paper.references.map((reference) => {
      return {
        referenceId: reference.id,
        kind: reference.kind,
        expectedSourcePage: reference.sourcePage ?? null,
        ...auditReferencePages(reference.sourceQuote, pages, reference.sourcePage),
        roleWarning: roleWarning(reference),
      };
    });
    papers.push({
      paperId: paper.id,
      pageCount: document.numPages,
      references,
      exactMatches: references.filter((reference) => reference.exactNormalizedMatch).length,
      warnings: references.filter(
        (reference) => !reference.exactNormalizedMatch || reference.roleWarning,
      ).length,
    });
  } finally {
    await task.destroy().catch(() => undefined);
  }
}

const references = papers.flatMap((paper) => paper.references);
const report = {
  schemaVersion: '1.0.0',
  createdAt: new Date().toISOString(),
  manifestSha256,
  summary: {
    papers: papers.length,
    references: references.length,
    exactNormalizedMatches: references.filter((reference) => reference.exactNormalizedMatch).length,
    missingExactMatches: references.filter((reference) => !reference.exactNormalizedMatch).length,
    canonicalMatches: references.filter((reference) => reference.canonicalMatch).length,
    missingCanonicalMatches: references.filter((reference) => !reference.canonicalMatch).length,
    fuzzyResolvedMatches: references.filter((reference) => reference.pageResolution === 'FUZZY')
      .length,
    unresolvedPageMatches: references.filter(
      (reference) => reference.expectedSourcePage !== null && reference.sourcePageMatches === null,
    ).length,
    sourcePageMismatches: references.filter((reference) => reference.sourcePageMatches === false)
      .length,
    roleWarnings: references.filter((reference) => reference.roleWarning).length,
  },
  papers,
};
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`${JSON.stringify(report.summary)}\nReport: ${outputPath}\n`);
