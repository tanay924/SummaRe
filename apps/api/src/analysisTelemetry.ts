import type { AnalysisTelemetry } from '@research-skimmer/schemas';
import type { ProviderCallMetric } from './providers/types.js';

type PricingRates = {
  inputUsdPerMillionTokens?: number;
  outputUsdPerMillionTokens?: number;
};

function optionalRate(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export function pricingRatesFromEnvironment(): PricingRates {
  return {
    inputUsdPerMillionTokens: optionalRate(process.env.AI_INPUT_USD_PER_MILLION_TOKENS),
    outputUsdPerMillionTokens: optionalRate(process.env.AI_OUTPUT_USD_PER_MILLION_TOKENS),
  };
}

export function createAnalysisTelemetryTracker(options?: {
  now?: () => number;
  pricing?: PricingRates;
}) {
  const now = options?.now ?? performance.now.bind(performance);
  const startedAt = now();
  let providerCalls = 0;
  let providerElapsedMs = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let hasInputTokens = false;
  let hasOutputTokens = false;
  let hasTotalTokens = false;

  return {
    record(metric: ProviderCallMetric) {
      providerCalls += 1;
      providerElapsedMs += metric.elapsedMs;
      if (metric.usage?.inputTokens !== undefined) {
        hasInputTokens = true;
        inputTokens += metric.usage.inputTokens;
      }
      if (metric.usage?.outputTokens !== undefined) {
        hasOutputTokens = true;
        outputTokens += metric.usage.outputTokens;
      }
      if (metric.usage?.totalTokens !== undefined) {
        hasTotalTokens = true;
        totalTokens += metric.usage.totalTokens;
      }
    },
    finish(): AnalysisTelemetry {
      const pricing = options?.pricing;
      const estimatedCostUsd =
        hasInputTokens &&
        hasOutputTokens &&
        pricing?.inputUsdPerMillionTokens !== undefined &&
        pricing.outputUsdPerMillionTokens !== undefined
          ? (inputTokens * pricing.inputUsdPerMillionTokens +
              outputTokens * pricing.outputUsdPerMillionTokens) /
            1_000_000
          : undefined;
      return {
        totalElapsedMs: Math.max(0, Math.round(now() - startedAt)),
        providerElapsedMs: Math.max(0, Math.round(providerElapsedMs)),
        providerCalls,
        ...(hasInputTokens ? { inputTokens } : {}),
        ...(hasOutputTokens ? { outputTokens } : {}),
        ...(hasTotalTokens
          ? { totalTokens }
          : hasInputTokens && hasOutputTokens
            ? { totalTokens: inputTokens + outputTokens }
            : {}),
        ...(estimatedCostUsd !== undefined ? { estimatedCostUsd } : {}),
      };
    },
  };
}
