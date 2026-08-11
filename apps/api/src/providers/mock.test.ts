import { describe, expect, it } from 'vitest';
import type { AnalysePaperRequest, PaperAnalysis } from '@research-skimmer/schemas';
import { MockPaperAnalysisProvider } from './mock.js';

function request(text: string): AnalysePaperRequest {
  return {
    document: { fingerprint: 'fixture', pageCount: 1, sourceName: 'fixture.pdf' },
    spans: [
      {
        id: 'p1-s1',
        pageIndex: 0,
        section: 'ABSTRACT',
        text,
      },
    ],
  };
}

async function analyse(text: string): Promise<PaperAnalysis> {
  return new MockPaperAnalysisProvider().analysePaper(request(text));
}

describe('composable paper profiling fixtures', () => {
  it('routes a meta-analysis to evidence-synthesis details', async () => {
    const result = await analyse(
      'We conducted a systematic review and meta-analysis of 18 included studies involving patients with hypertension.',
    );

    expect(result.profile).toMatchObject({
      contributionType: 'EVIDENCE_REVIEW',
      methodologies: ['META_ANALYSIS', 'SYSTEMATIC_REVIEW'],
      adapters: ['EVIDENCE_SYNTHESIS'],
      domains: ['MEDICINE_HEALTH'],
    });
    expect(result.tailoredModules[0]).toMatchObject({
      kind: 'EVIDENCE_SYNTHESIS',
      items: [expect.objectContaining({ label: 'INCLUDED_STUDIES' })],
    });
  });

  it('routes a randomized participant study without ML fields', async () => {
    const result = await analyse(
      'In this randomized controlled trial, 120 participants were assigned to treatment or control.',
    );

    expect(result.profile).toMatchObject({
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['RANDOMIZED_EXPERIMENT'],
      adapters: ['PARTICIPANTS_AND_DESIGN'],
    });
    expect(result.tailoredModules[0]).toMatchObject({
      kind: 'PARTICIPANTS_AND_DESIGN',
      items: [expect.objectContaining({ label: 'SAMPLE_SIZE' })],
    });
    expect(result.tailoredModules[0]?.items.some((item) => item.label === 'DATASETS')).toBe(false);
  });

  it('routes an ML benchmark to dataset details without a sample-size field', async () => {
    const result = await analyse(
      'We evaluate a new machine learning model on a benchmark dataset and compare it with standard baselines.',
    );

    expect(result.profile).toMatchObject({
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['ML_BENCHMARK'],
      adapters: ['ML_EVALUATION'],
      domains: ['COMPUTER_SCIENCE'],
    });
    expect(result.tailoredModules[0]).toMatchObject({
      kind: 'ML_EVALUATION',
      items: [expect.objectContaining({ label: 'DATASETS' })],
    });
    expect(result.tailoredModules[0]?.items.some((item) => item.label === 'SAMPLE_SIZE')).toBe(
      false,
    );
  });

  it('uses the general fallback when the paper type is not explicit', async () => {
    const result = await analyse(
      'This paper discusses several open questions and proposes directions for future research.',
    );

    expect(result.profile).toMatchObject({
      contributionType: 'OTHER',
      methodologies: ['OTHER'],
      adapters: [],
      confidence: 'LOW',
    });
    expect(result.tailoredModules).toEqual([]);
  });

  it('composes ML and systems adapters when both evaluation types are supported', async () => {
    const result = await analyse(
      'We evaluate a machine learning model on a benchmark dataset and measure system throughput and latency on production workloads.',
    );

    expect(result.profile.methodologies).toEqual(['ML_BENCHMARK', 'SYSTEMS_EVALUATION']);
    expect(result.profile.adapters).toEqual(['ML_EVALUATION', 'SYSTEMS_EVALUATION']);
    expect(result.tailoredModules.map((module) => module.kind)).toEqual([
      'ML_EVALUATION',
      'SYSTEMS_EVALUATION',
    ]);
  });

  it('uses qualitative rather than participant details for interview studies without a sample', async () => {
    const result = await analyse(
      'This qualitative study used semi-structured interviews and thematic analysis to understand clinician experiences.',
    );

    expect(result.profile).toMatchObject({
      contributionType: 'EMPIRICAL_STUDY',
      methodologies: ['QUALITATIVE'],
      adapters: ['QUALITATIVE_ANALYSIS'],
    });
    expect(result.tailoredModules[0]?.kind).toBe('QUALITATIVE_ANALYSIS');
  });

  it('gives theoretical papers a formal-argument module instead of participant fields', async () => {
    const result = await analyse(
      'We prove a theorem under explicit assumptions. The formal analysis establishes a lower bound for the algorithm.',
    );

    expect(result.profile).toMatchObject({
      contributionType: 'THEORETICAL_CONCEPTUAL',
      methodologies: ['THEORETICAL_ANALYSIS'],
      adapters: ['THEORETICAL_ANALYSIS'],
    });
    expect(result.tailoredModules[0]).toMatchObject({
      kind: 'THEORETICAL_ANALYSIS',
      items: [expect.objectContaining({ label: 'CENTRAL_CLAIM' })],
    });
  });
});
