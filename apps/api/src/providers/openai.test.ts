import { describe, expect, it } from 'vitest';
import { OpenAIPaperAnalysisProvider } from './openai.js';

describe('OpenAI provider configuration', () => {
  it('fails clearly when the server key is missing', () => {
    expect(() => new OpenAIPaperAnalysisProvider({ apiKey: '' })).toThrow(
      'OPENAI_API_KEY is not configured',
    );
  });
});
