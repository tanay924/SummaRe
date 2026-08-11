import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { benchmarkManifestSchema } from './schema.js';

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const outputDirectory = resolve(process.argv[3] ?? '../../benchmark/review');
const manifest = benchmarkManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')));

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join(' | ') : String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function csv(rows: unknown[][]): string {
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
}

const profileRows: unknown[][] = [
  [
    'paper_id',
    'title',
    'landing_url',
    'source_license',
    'layout',
    'contribution_type',
    'methodologies',
    'domains',
    'adapters',
    'annotation_status',
    'review_method',
    'reviewer_type',
    'reviewed_by',
    'reviewed_at',
    'decision',
    'corrected_source_license',
    'corrected_layout',
    'corrected_contribution_type',
    'corrected_methodologies',
    'corrected_domains',
    'corrected_adapters',
    'reviewer_notes',
  ],
  ...manifest.papers.map((paper) => [
    paper.id,
    paper.title,
    paper.source.landingUrl,
    paper.source.license,
    paper.layout,
    paper.expectedProfile.contributionType,
    paper.expectedProfile.methodologies,
    paper.expectedProfile.domains,
    paper.expectedProfile.adapters,
    paper.annotation.status,
    paper.annotation.method,
    paper.annotation.reviewerType,
    paper.annotation.reviewedBy,
    paper.annotation.reviewedAt,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ]),
];

const referenceRows: unknown[][] = [
  [
    'paper_id',
    'title',
    'landing_url',
    'reference_id',
    'kind',
    'draft_summary',
    'source_quote',
    'source_page',
    'annotation_status',
    'decision',
    'corrected_kind',
    'corrected_summary',
    'corrected_source_quote',
    'corrected_source_page',
    'reviewer_notes',
  ],
  ...manifest.papers.flatMap((paper) =>
    paper.references.map((reference) => [
      paper.id,
      paper.title,
      paper.source.landingUrl,
      reference.id,
      reference.kind,
      reference.summary,
      reference.sourceQuote,
      reference.sourcePage,
      paper.annotation.status,
      '',
      '',
      '',
      '',
      '',
      '',
    ]),
  ),
];

await mkdir(outputDirectory, { recursive: true });
await Promise.all([
  writeFile(resolve(outputDirectory, 'profile-review.csv'), csv(profileRows), 'utf8'),
  writeFile(resolve(outputDirectory, 'reference-review.csv'), csv(referenceRows), 'utf8'),
]);
process.stdout.write(
  `Wrote ${manifest.papers.length} profile rows and ${manifest.papers.reduce((sum, paper) => sum + paper.references.length, 0)} reference rows to ${outputDirectory}.\n`,
);
