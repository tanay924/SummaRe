import { describe, expect, it } from 'vitest';
import { auditReferencePages } from './reference-audit.js';

describe('reference page auditing', () => {
  it('uses exact matches ahead of fuzzy candidates', () => {
    const result = auditReferencePages(
      'The treatment reduced mortality by 20 percent.',
      [
        'Background discussion about treatment and mortality.',
        'The treatment reduced mortality by 20 percent. Further results followed.',
      ],
      2,
    );

    expect(result.pageResolution).toBe('EXACT');
    expect(result.sourcePageMatches).toBe(true);
  });

  it('resolves a strong, unique fuzzy match', () => {
    const result = auditReferencePages(
      'Treatment reduced mortality by twenty percent in the adjusted analysis.',
      [
        'General background and study design.',
        'In the adjusted analysis, treatment reduced mortality by 20 percent.',
        'Limitations and future research.',
      ],
      2,
    );

    expect(result.pageResolution).toBe('FUZZY');
    expect(result.fuzzyResolvedPdfPage).toBe(2);
    expect(result.sourcePageMatches).toBe(true);
  });

  it('leaves weak or ambiguous fuzzy matches unresolved', () => {
    const result = auditReferencePages(
      'Treatment reduced mortality and improved recovery in the adjusted analysis.',
      [
        'Treatment reduced mortality in the analysis.',
        'Treatment reduced mortality in the analysis.',
      ],
      1,
    );

    expect(result.pageResolution).toBe('UNRESOLVED');
    expect(result.fuzzyResolvedPdfPage).toBeNull();
    expect(result.sourcePageMatches).toBeNull();
  });
});
