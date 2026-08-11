import type { AnalysePaperRequest, PaperAnalysis } from '@research-skimmer/schemas';

export type RepairContext = {
  reason: string;
};

export type ProviderUsage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

export type ProviderCallMetric = {
  operation: 'ANALYSIS' | 'REPAIR' | 'VERIFICATION';
  elapsedMs: number;
  usage?: ProviderUsage;
};

export type ProviderUsageObserver = (usage: ProviderUsage) => void;

export interface PaperAnalysisProvider {
  readonly id?: 'mock' | 'gemini' | 'openai' | 'custom';
  readonly cacheKey?: string;
  analysePaper(
    input: AnalysePaperRequest,
    repair?: RepairContext,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown>;
  verifyAnalysis(
    input: AnalysePaperRequest,
    analysis: PaperAnalysis,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown>;
}
