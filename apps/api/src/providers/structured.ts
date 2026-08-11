import { z } from 'zod';
import type { PaperProfile } from '@research-skimmer/schemas';

export function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const generated = z.toJSONSchema(schema) as Record<string, unknown>;
  delete generated.$schema;
  return generated;
}

const GEMINI_UNSUPPORTED_SCHEMA_KEYS = new Set([
  '$schema',
  'additionalProperties',
  'default',
  'examples',
  'exclusiveMaximum',
  'exclusiveMinimum',
  'maximum',
  'maxItems',
  'maxLength',
  'minItems',
  'minLength',
  'multipleOf',
  'pattern',
]);

function sanitizeGeminiSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeGeminiSchema);
  if (!value || typeof value !== 'object') return value;

  const source = value as Record<string, unknown>;
  if (Array.isArray(source.anyOf)) {
    const nullableTypes = source.anyOf
      .map((option) =>
        option && typeof option === 'object' ? (option as Record<string, unknown>).type : undefined,
      )
      .filter((type): type is string => typeof type === 'string');
    if (nullableTypes.length === source.anyOf.length && nullableTypes.includes('null')) {
      return { type: nullableTypes };
    }
  }

  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(source)) {
    if (GEMINI_UNSUPPORTED_SCHEMA_KEYS.has(key)) continue;
    if (key === 'const') {
      output.enum = [child];
      continue;
    }
    output[key] = sanitizeGeminiSchema(child);
  }
  return output;
}

export function geminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  return sanitizeGeminiSchema(jsonSchema(schema)) as Record<string, unknown>;
}

export function parseJsonOutput(text: string | undefined): unknown {
  if (!text) throw new Error('The model returned no structured output.');
  try {
    return JSON.parse(text) as unknown;
  } catch (firstError) {
    const repaired = text
      .replace(/\\u(?![\dA-Fa-f]{4})/g, '\\\\u')
      .replace(/\\(?!["/\\bfnrtu])/g, '\\\\');
    if (repaired === text) throw firstError;
    return JSON.parse(repaired) as unknown;
  }
}

export function profileFacetVerificationIds(profile: PaperProfile) {
  return {
    contribution: `${profile.id}:contribution:${profile.contributionType}`,
    methodologies: profile.methodologies.map(
      (methodology) => `${profile.id}:methodology:${methodology}`,
    ),
    domains: profile.domains.map((domain) => `${profile.id}:domain:${domain}`),
    adapters: profile.adapters.map((adapter) => `${profile.id}:adapter:${adapter}`),
  };
}

export function verificationEntries(
  input: {
    spans: Array<{ id: string; pageIndex: number; section?: string; text: string }>;
  },
  analysis: {
    profile: unknown;
    overview: Array<unknown>;
    facts: Array<unknown>;
    tailoredModules: Array<{ items: Array<unknown> }>;
    methods: Array<unknown>;
    findings: Array<unknown>;
    visualReferences: Array<unknown>;
    limitations: Array<unknown>;
    interpretationBoundaries: Array<unknown>;
  },
) {
  const spanById = new Map(input.spans.map((span) => [span.id, span]));
  const profile = analysis.profile as PaperProfile;
  const entries = [
    profile,
    ...analysis.overview,
    ...analysis.facts,
    ...analysis.tailoredModules.flatMap((module) => module.items),
    ...analysis.methods,
    ...analysis.findings,
    ...analysis.visualReferences,
    ...analysis.limitations,
    ...analysis.interpretationBoundaries,
  ] as Array<{
    id: string;
    text?: string;
    plainText?: string;
    value?: string;
    rationale?: string;
    displayLabel?: string;
    contributionType?: string;
    methodologies?: string[];
    domains?: string[];
    adapters?: string[];
    provenance?: 'AUTHOR_STATED' | 'SYSTEM_INFERENCE';
    evidence: Array<{ sourceSpanIds: string[] }>;
  }>;

  const standardEntries = entries.map((entry) => {
    const claim = entry.text ?? entry.value ?? entry.rationale ?? '';
    return {
      id: entry.id,
      preciseClaim: entry.contributionType
        ? `Paper profile: ${entry.displayLabel}; contribution: ${entry.contributionType}; methodologies: ${(entry.methodologies ?? []).join(', ')}; domains: ${(entry.domains ?? []).join(', ')}; adapters: ${(entry.adapters ?? []).join(', ')}. ${entry.rationale ?? ''}`
        : entry.provenance === 'AUTHOR_STATED'
          ? `The authors explicitly state this as a limitation of their paper or study: ${claim}`
          : entry.provenance === 'SYSTEM_INFERENCE'
            ? `This is a design-based interpretation rather than an author-stated limitation: ${claim}`
            : claim,
      plainClaim: entry.contributionType
        ? `This is classified as ${entry.displayLabel}. ${entry.rationale ?? ''}`
        : (entry.plainText ?? entry.value ?? entry.rationale ?? entry.text ?? ''),
      evidence: entry.evidence.flatMap((reference) =>
        reference.sourceSpanIds.map((id) => spanById.get(id)).filter(Boolean),
      ),
    };
  });
  const profileEvidence = profile.evidence.flatMap((reference) =>
    reference.sourceSpanIds.map((id) => spanById.get(id)).filter(Boolean),
  );
  const facetIds = profileFacetVerificationIds(profile);
  const facetEntries = [
    {
      id: facetIds.contribution,
      preciseClaim: `The paper's contribution type is ${profile.contributionType}.`,
      plainClaim: `This paper contributes a ${profile.contributionType.toLowerCase().replaceAll('_', ' ')}.`,
      evidence: profileEvidence,
    },
    ...profile.methodologies.map((methodology, index) => ({
      id: facetIds.methodologies[index]!,
      preciseClaim: `The paper uses ${methodology} as a primary or substantial methodology, not merely as an instrument or incidental analysis.`,
      plainClaim: `${methodology.toLowerCase().replaceAll('_', ' ')} is central to how this paper answers its question.`,
      evidence: profileEvidence,
    })),
    ...profile.domains.map((domain, index) => ({
      id: facetIds.domains[index]!,
      preciseClaim: `The paper's primary research subject belongs to the ${domain} domain, rather than only overlapping that broad domain.`,
      plainClaim: `${domain.toLowerCase().replaceAll('_', ' ')} is a primary subject of this paper.`,
      evidence: profileEvidence,
    })),
    ...profile.adapters.map((adapter, index) => ({
      id: facetIds.adapters[index]!,
      preciseClaim: `The paper warrants a dedicated ${adapter} analysis module because that evaluation type is primary or substantial, not incidental.`,
      plainClaim: `${adapter.toLowerCase().replaceAll('_', ' ')} details are central enough for a dedicated section.`,
      evidence: profileEvidence,
    })),
  ];

  return [standardEntries[0]!, ...facetEntries, ...standardEntries.slice(1)];
}
