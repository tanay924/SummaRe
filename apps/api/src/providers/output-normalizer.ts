const ARRAY_LIMITS: Record<string, number> = {
  sourceSpanIds: 6,
  evidence: 3,
  methodologies: 3,
  domains: 3,
  adapters: 3,
  overview: 4,
  facts: 6,
  tailoredModules: 3,
  items: 9,
  methods: 3,
  findings: 4,
  visualReferences: 6,
  limitations: 4,
  interpretationBoundaries: 3,
  reportedDetails: 8,
};

/**
 * Gemini's supported JSON-schema subset omits maxItems. Keep its structured
 * response inside the stricter shared contract before Zod validation without
 * inventing, merging, or rewriting any model content.
 */
export function normalizeProviderOutput(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeProviderOutput);
  if (!value || typeof value !== 'object') return value;

  const normalized: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    const normalizedChild = normalizeProviderOutput(child);
    const limit = ARRAY_LIMITS[key];
    normalized[key] =
      limit !== undefined && Array.isArray(normalizedChild)
        ? normalizedChild.slice(0, limit)
        : normalizedChild;
  }
  return normalized;
}
