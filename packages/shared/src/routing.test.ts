import { describe, expect, it } from 'vitest';
import type { SourceSpanInput } from '@research-skimmer/schemas';
import { detectRoutingHints } from './routing.js';

const spans = (...texts: string[]): SourceSpanInput[] =>
  texts.map((text, index) => ({
    id: `p${index + 1}-s1`,
    pageIndex: index,
    section: index === 0 ? 'ABSTRACT' : 'METHODS',
    text,
  }));

describe('deterministic routing hints', () => {
  it('detects evidence synthesis without routing review populations as participant studies', () => {
    const hints = detectRoutingHints(
      spans(
        'We conducted a systematic review and meta-analysis following PRISMA.',
        'Random-effects models produced a pooled effect across the included studies.',
        'The studies enrolled adult participants and reported sample size and follow-up.',
      ),
    );

    expect(hints.map((hint) => hint.adapter)).toContain('EVIDENCE_SYNTHESIS');
    expect(hints.map((hint) => hint.adapter)).not.toContain('PARTICIPANTS_AND_DESIGN');
    expect(hints[0]?.sourceSpanIds.length).toBeGreaterThan(0);
  });

  it('detects participant designs in primary studies', () => {
    const hints = detectRoutingHints(
      spans(
        'Adult participants were randomized to the intervention or placebo.',
        'The primary outcome and adverse events were measured after eight weeks of follow-up.',
      ),
    );

    expect(hints.map((hint) => hint.adapter)).toContain('PARTICIPANTS_AND_DESIGN');
  });

  it('detects cross-cutting model-quality and systems evaluations', () => {
    const hints = detectRoutingHints(
      spans(
        'We benchmark a language model on multiple datasets and report accuracy against baseline models.',
        'The distributed serving system is evaluated for throughput, latency, GPU memory, and scalability.',
      ),
    );

    expect(hints.map((hint) => hint.adapter)).toEqual(
      expect.arrayContaining(['ML_EVALUATION', 'SYSTEMS_EVALUATION']),
    );
  });

  it('detects qualitative methods from collection and analysis signals', () => {
    const hints = detectRoutingHints(
      spans(
        'This qualitative study used semi-structured interviews with caregivers.',
        'Researchers used thematic analysis, a coding framework, and assessed data saturation.',
      ),
    );

    expect(hints.map((hint) => hint.adapter)).toContain('QUALITATIVE_ANALYSIS');
  });

  it('does not turn physical samples into a participant-study hint', () => {
    const hints = detectRoutingHints(
      spans(
        'A controlled laboratory experiment incubated soil samples under control conditions.',
        'Experimental measurements were collected from three replicates.',
      ),
    );

    expect(hints.map((hint) => hint.adapter)).toContain('EXPERIMENTAL_SCIENCE');
    expect(hints.map((hint) => hint.adapter)).not.toContain('PARTICIPANTS_AND_DESIGN');
  });

  it('keeps incidental generic language below the routing threshold', () => {
    const hints = detectRoutingHints(
      spans('We discuss a conceptual framework and give several examples of future research.'),
    );

    expect(hints).toEqual([]);
  });

  it('detects formal theoretical arguments without requiring an empirical sample', () => {
    const hints = detectRoutingHints(
      spans(
        'We prove the main theorem under the stated assumptions and give a formal analysis.',
        'The proof strategy establishes a lower bound and convergence guarantee.',
      ),
    );

    expect(hints.map((hint) => hint.adapter)).toContain('THEORETICAL_ANALYSIS');
    expect(hints.map((hint) => hint.adapter)).not.toContain('PARTICIPANTS_AND_DESIGN');
  });
});
