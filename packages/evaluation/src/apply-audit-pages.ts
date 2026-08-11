import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { z } from 'zod';
import { benchmarkManifestSchema } from './schema.js';

const auditReferenceSchema = z.object({
  referenceId: z.string().min(1),
  canonicalMatchedPdfPage: z.number().int().positive().nullable(),
  matchedPdfPage: z.number().int().positive().nullable(),
  fuzzyResolvedPdfPage: z.number().int().positive().nullable(),
  pageResolution: z.enum(['EXACT', 'CANONICAL', 'FUZZY', 'UNRESOLVED']),
  bestPdfPage: z.number().int().positive(),
  bestPageTokenRecall: z.number().min(0).max(1),
});
const auditSchema = z.object({
  manifestSha256: z.string().regex(/^[a-f0-9]{64}$/),
  papers: z.array(
    z.object({
      paperId: z.string().min(1),
      references: z.array(auditReferenceSchema),
    }),
  ),
});

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const auditPath = resolve(process.argv[3] ?? '../../benchmark/reports/reference-audit.json');
const manifestSource = await readFile(manifestPath, 'utf8');
const manifest = benchmarkManifestSchema.parse(JSON.parse(manifestSource));
const audit = auditSchema.parse(JSON.parse(await readFile(auditPath, 'utf8')));
const manifestSha256 = createHash('sha256').update(manifestSource).digest('hex');
if (audit.manifestSha256 !== manifestSha256) {
  throw new Error('Reference audit is stale for the current manifest. Run benchmark:audit first.');
}
const auditByPaper = new Map(audit.papers.map((paper) => [paper.paperId, paper]));
let applied = 0;

const updated = benchmarkManifestSchema.parse({
  ...manifest,
  papers: manifest.papers.map((paper) => {
    const auditedPaper = auditByPaper.get(paper.id);
    if (!auditedPaper) throw new Error(`Audit is missing paper ${paper.id}.`);
    const auditByReference = new Map(
      auditedPaper.references.map((reference) => [reference.referenceId, reference]),
    );
    return {
      ...paper,
      references: paper.references.map((reference) => {
        if (reference.sourcePage !== undefined) return reference;
        const audited = auditByReference.get(reference.id);
        if (!audited) throw new Error(`Audit is missing reference ${reference.id}.`);
        const resolvedPage =
          audited.matchedPdfPage ?? audited.canonicalMatchedPdfPage ?? audited.fuzzyResolvedPdfPage;
        if (resolvedPage === null || audited.pageResolution === 'UNRESOLVED') {
          throw new Error(
            `${reference.id}: audit could not resolve a unique source page (best recall ${audited.bestPageTokenRecall.toFixed(3)}).`,
          );
        }
        applied += 1;
        return {
          ...reference,
          sourcePage: resolvedPage,
        };
      }),
    };
  }),
});

await writeFile(manifestPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
process.stdout.write(`Backfilled ${applied} source pages in ${manifestPath}.\n`);
