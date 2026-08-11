import type { PaperAnalysisProvider } from './types.js';
import { GeminiPaperAnalysisProvider } from './gemini.js';
import { MockPaperAnalysisProvider } from './mock.js';
import { OpenAIPaperAnalysisProvider } from './openai.js';

export function createProvider(): PaperAnalysisProvider {
  const requested = process.env.PAPER_ANALYSIS_PROVIDER?.toLowerCase();
  if (requested === 'gemini') return new GeminiPaperAnalysisProvider();
  if (requested === 'openai') return new OpenAIPaperAnalysisProvider();
  if (requested && requested !== 'mock') {
    throw new Error(`Unknown PAPER_ANALYSIS_PROVIDER: ${requested}`);
  }
  return new MockPaperAnalysisProvider();
}

export type { PaperAnalysisProvider } from './types.js';
