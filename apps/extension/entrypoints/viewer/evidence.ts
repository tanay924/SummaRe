import type { PaperAnalysis, SupportStatus } from '@research-skimmer/schemas';
import type { ClaimCategory } from './types';
import { evidenceIds, visibleFacts } from './presentation';

export { evidenceIds } from './presentation';

export const MAX_PERSISTENT_HIGHLIGHTS = 20;

type Candidate = {
  ids: string[];
  category: ClaimCategory;
  priority: number;
  support: SupportStatus;
};

export function allHighlights(
  analysis: PaperAnalysis,
  limit = MAX_PERSISTENT_HIGHLIGHTS,
): Map<string, ClaimCategory> {
  const candidates: Candidate[] = [
    ...analysis.findings.map((finding) => ({
      ids: evidenceIds(finding.evidence),
      category: 'RESULT' as const,
      priority: finding.importance === 'PRIMARY' ? 100 : 80,
      support: finding.support,
    })),
    ...analysis.limitations.map((limitation) => ({
      ids: evidenceIds(limitation.evidence),
      category: 'LIMITATION' as const,
      priority: 90,
      support: limitation.support,
    })),
    ...analysis.interpretationBoundaries.map((boundary) => ({
      ids: evidenceIds(boundary.evidence),
      category: 'CONTEXT' as const,
      priority: 70,
      support: boundary.support,
    })),
    ...analysis.methods.map((method) => ({
      ids: evidenceIds(method.evidence),
      category: 'METHOD' as const,
      priority: 60,
      support: method.support,
    })),
    ...analysis.visualReferences.map((visual) => ({
      ids: evidenceIds(visual.evidence),
      category: 'CONTEXT' as const,
      priority: 50,
      support: visual.support,
    })),
    ...analysis.overview.map((overview) => ({
      ids: evidenceIds(overview.evidence),
      category: 'OVERVIEW' as const,
      priority: 40,
      support: overview.support,
    })),
    ...visibleFacts(analysis).map((fact) => ({
      ids: evidenceIds(fact.evidence),
      category: 'CONTEXT' as const,
      priority: 20,
      support: fact.support,
    })),
    ...analysis.tailoredModules.flatMap((module) =>
      module.items.map((item) => ({
        ids: evidenceIds(item.evidence),
        category: 'CONTEXT' as const,
        priority: 35,
        support: item.support,
      })),
    ),
    {
      ids: evidenceIds(analysis.profile.evidence),
      category: 'CONTEXT' as const,
      priority: 10,
      support: analysis.profile.support,
    },
  ].sort((left, right) => right.priority - left.priority);

  const highlights = new Map<string, ClaimCategory>();
  for (const candidate of candidates) {
    if (candidate.support === 'UNRESOLVED') continue;
    for (const id of candidate.ids) {
      if (highlights.size >= limit) return highlights;
      if (!highlights.has(id)) highlights.set(id, candidate.category);
    }
  }
  return highlights;
}
