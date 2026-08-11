import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  analysisAdapterSchema,
  contributionTypeSchema,
  methodologySchema,
  paperDomainSchema,
} from '@research-skimmer/schemas';
import { z } from 'zod';
import {
  benchmarkManifestSchema,
  benchmarkReferenceSchema,
  layoutSchema,
  type BenchmarkPaper,
} from './schema.js';

const profileCorrectionSchema = z.object({
  contributionType: contributionTypeSchema.optional(),
  methodologies: z.array(methodologySchema).min(1).max(3).optional(),
  domains: z.array(paperDomainSchema).min(1).max(3).optional(),
  adapters: z.array(analysisAdapterSchema).max(3).optional(),
});

const reviewDecisionSchema = z.object({
  paperId: z.string().min(1),
  notes: z.string().min(12),
  title: z.string().min(8).optional(),
  sourceLicense: z.string().min(1).optional(),
  layout: layoutSchema.optional(),
  profile: profileCorrectionSchema.optional(),
  removeReferenceIds: z.array(z.string().min(1)).optional(),
  replaceReferences: z.array(benchmarkReferenceSchema).optional(),
  addReferences: z.array(benchmarkReferenceSchema).optional(),
});

const decisionFileSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  reviewer: z.string().min(1),
  reviewedAt: z.iso.datetime(),
  reviewMethod: z.literal('FULL_TEXT_AI_REVIEW'),
  scope: z.string().min(20),
  decisions: z.array(reviewDecisionSchema).min(1),
});

function applyReferenceDecisions(
  paper: BenchmarkPaper,
  decision: z.infer<typeof reviewDecisionSchema>,
): BenchmarkPaper['references'] {
  const removed = new Set(decision.removeReferenceIds ?? []);
  const replacements = new Map(
    (decision.replaceReferences ?? []).map((reference) => [reference.id, reference]),
  );
  const originalIds = new Set(paper.references.map((reference) => reference.id));

  for (const id of removed) {
    if (!originalIds.has(id) && paper.annotation.status === 'DRAFT')
      throw new Error(`${paper.id}: cannot remove unknown draft reference ${id}.`);
    if (replacements.has(id))
      throw new Error(`${paper.id}: reference ${id} cannot be removed and replaced.`);
  }
  for (const id of replacements.keys()) {
    if (!originalIds.has(id))
      throw new Error(`${paper.id}: cannot replace unknown reference ${id}.`);
  }

  const added = new Map(
    (decision.addReferences ?? []).map((reference) => [reference.id, reference]),
  );
  const references = paper.references
    .filter((reference) => !removed.has(reference.id))
    .map((reference) => replacements.get(reference.id) ?? added.get(reference.id) ?? reference)
    .concat((decision.addReferences ?? []).filter((reference) => !originalIds.has(reference.id)));
  const ids = references.map((reference) => reference.id);
  if (new Set(ids).size !== ids.length) throw new Error(`${paper.id}: duplicate reference IDs.`);
  return references;
}

const manifestPath = resolve(process.argv[2] ?? '../../benchmark/manifest.json');
const decisionsPath = resolve(process.argv[3] ?? '../../benchmark/ai-review-decisions.json');
const manifestInput = JSON.parse(await readFile(manifestPath, 'utf8')) as {
  papers?: Array<{ annotation?: Record<string, unknown> }>;
};
for (const paper of manifestInput.papers ?? []) {
  if (
    paper.annotation?.status === 'AI_REVIEWED' &&
    paper.annotation.method === 'FULL_TEXT_AI_REVIEW' &&
    paper.annotation.reviewerType === undefined
  ) {
    paper.annotation.reviewerType = 'AI';
  }
}
const manifest = benchmarkManifestSchema.parse(manifestInput);
const review = decisionFileSchema.parse(JSON.parse(await readFile(decisionsPath, 'utf8')));
const decisionByPaper = new Map(review.decisions.map((decision) => [decision.paperId, decision]));

if (decisionByPaper.size !== review.decisions.length)
  throw new Error('Review decision IDs must be unique.');
const manifestIds = new Set(manifest.papers.map((paper) => paper.id));
const missing = manifest.papers
  .filter((paper) => !decisionByPaper.has(paper.id))
  .map((paper) => paper.id);
const unknown = review.decisions
  .filter((decision) => !manifestIds.has(decision.paperId))
  .map((decision) => decision.paperId);
if (missing.length > 0) throw new Error(`Review is missing papers: ${missing.join(', ')}`);
if (unknown.length > 0) throw new Error(`Review contains unknown papers: ${unknown.join(', ')}`);

const reviewed = benchmarkManifestSchema.parse({
  ...manifest,
  papers: manifest.papers.map((paper) => {
    const decision = decisionByPaper.get(paper.id)!;
    return {
      ...paper,
      title: decision.title ?? paper.title,
      source: {
        ...paper.source,
        license: decision.sourceLicense ?? paper.source.license,
      },
      layout: decision.layout ?? paper.layout,
      expectedProfile: {
        ...paper.expectedProfile,
        ...decision.profile,
      },
      references: applyReferenceDecisions(paper, decision),
      annotation: {
        status: 'AI_REVIEWED',
        method: review.reviewMethod,
        notes: decision.notes,
        reviewedBy: review.reviewer,
        reviewedAt: review.reviewedAt,
        reviewerType: 'AI',
      },
    };
  }),
});

await writeFile(manifestPath, `${JSON.stringify(reviewed, null, 2)}\n`, 'utf8');
const referenceCount = reviewed.papers.reduce((sum, paper) => sum + paper.references.length, 0);
process.stdout.write(
  `Applied ${reviewed.papers.length} AI review decisions (${referenceCount} references) to ${manifestPath}.\n`,
);
