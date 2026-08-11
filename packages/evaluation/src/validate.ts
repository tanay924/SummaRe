import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { benchmarkManifestSchema } from './schema.js';

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const manifest = benchmarkManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')));
const methodologies = new Set(
  manifest.papers.flatMap((paper) => paper.expectedProfile.methodologies),
);
const domains = new Set(manifest.papers.flatMap((paper) => paper.expectedProfile.domains));
const adapters = new Set(manifest.papers.flatMap((paper) => paper.expectedProfile.adapters));
const referenceCount = manifest.papers.reduce((sum, paper) => sum + paper.references.length, 0);
const annotationCounts = manifest.papers.reduce<Record<string, number>>((counts, paper) => {
  counts[paper.annotation.status] = (counts[paper.annotation.status] ?? 0) + 1;
  return counts;
}, {});
const annotationStatuses = Object.entries(annotationCounts)
  .map(([status, count]) => `${status}=${count}`)
  .join(', ');

process.stdout.write(
  `${manifest.name}: ${manifest.papers.length} papers, ${methodologies.size} methodologies, ${domains.size} domains, ${adapters.size} adapters, ${referenceCount} references; ${annotationStatuses}.\n`,
);
