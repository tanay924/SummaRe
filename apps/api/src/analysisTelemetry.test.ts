import { describe, expect, it } from 'vitest';
import { createAnalysisTelemetryTracker } from './analysisTelemetry.js';

describe('analysis telemetry', () => {
  it('aggregates numeric provider usage without retaining paper content', () => {
    let now = 1_000;
    const tracker = createAnalysisTelemetryTracker({
      now: () => now,
      pricing: { inputUsdPerMillionTokens: 0.1, outputUsdPerMillionTokens: 0.4 },
    });
    tracker.record({
      operation: 'ANALYSIS',
      elapsedMs: 800,
      usage: { inputTokens: 10_000, outputTokens: 1_000, totalTokens: 11_000 },
    });
    tracker.record({
      operation: 'VERIFICATION',
      elapsedMs: 300,
      usage: { inputTokens: 2_000, outputTokens: 200, totalTokens: 2_200 },
    });
    now = 2_500;

    const telemetry = tracker.finish();
    expect(telemetry).toEqual({
      totalElapsedMs: 1_500,
      providerElapsedMs: 1_100,
      providerCalls: 2,
      inputTokens: 12_000,
      outputTokens: 1_200,
      totalTokens: 13_200,
      estimatedCostUsd: 0.00168,
    });
    expect(JSON.stringify(telemetry)).not.toContain('paper');
  });

  it('omits unknown token and cost fields instead of reporting misleading zeroes', () => {
    let now = 10;
    const tracker = createAnalysisTelemetryTracker({ now: () => now });
    tracker.record({ operation: 'ANALYSIS', elapsedMs: 4 });
    now = 16;

    expect(tracker.finish()).toEqual({
      totalElapsedMs: 6,
      providerElapsedMs: 4,
      providerCalls: 1,
    });
  });
});
