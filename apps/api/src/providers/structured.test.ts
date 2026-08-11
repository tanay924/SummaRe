import { describe, expect, it } from 'vitest';
import type { PaperProfile } from '@research-skimmer/schemas';
import { parseJsonOutput, profileFacetVerificationIds, verificationEntries } from './structured.js';

const profile: PaperProfile = {
  id: 'profile',
  displayLabel: 'Survey study',
  contributionType: 'EMPIRICAL_STUDY',
  methodologies: ['SURVEY'],
  domains: ['SOCIAL_SCIENCE'],
  adapters: ['PARTICIPANTS_AND_DESIGN'],
  confidence: 'MEDIUM',
  rationale: 'The paper reports a survey.',
  evidence: [{ sourceSpanIds: ['p1-s1'] }],
  support: 'DIRECT',
};

describe('verification entries', () => {
  it('makes centrality and author-stated provenance explicit to the verifier', () => {
    const ids = profileFacetVerificationIds(profile);
    const entries = verificationEntries(
      {
        spans: [
          {
            id: 'p1-s1',
            pageIndex: 0,
            section: 'METHODS',
            text: 'Participants completed a survey.',
          },
        ],
      },
      {
        profile,
        overview: [],
        facts: [],
        tailoredModules: [],
        methods: [],
        findings: [],
        visualReferences: [],
        limitations: [
          {
            id: 'limitation-1',
            text: 'The authors note that the sample is narrow.',
            plainText: 'The sample is narrow.',
            provenance: 'AUTHOR_STATED',
            evidence: [{ sourceSpanIds: ['p1-s1'] }],
          },
        ],
        interpretationBoundaries: [],
      },
    );

    expect(entries.find((entry) => entry.id === ids.methodologies[0])?.preciseClaim).toContain(
      'primary or substantial methodology',
    );
    expect(entries.find((entry) => entry.id === ids.adapters[0])?.preciseClaim).toContain(
      'not incidental',
    );
    expect(entries.find((entry) => entry.id === 'limitation-1')?.preciseClaim).toContain(
      'authors explicitly state',
    );
  });

  it('repairs only malformed JSON backslash escapes from structured model output', () => {
    expect(parseJsonOutput(String.raw`{"text":"LaTeX \usepackage and \u-net"}`)).toEqual({
      text: String.raw`LaTeX \usepackage and \u-net`,
    });
    expect(() => parseJsonOutput('{"text":"still missing a brace"')).toThrow(SyntaxError);
  });
});
