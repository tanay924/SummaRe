import OpenAI from 'openai';
import {
  paperAnalysisSchema,
  verificationResponseSchema,
  type AnalysePaperRequest,
  type PaperAnalysis,
} from '@research-skimmer/schemas';
import { providerError, ServiceError } from '../errors.js';
import {
  ANALYSIS_INSTRUCTIONS,
  VERIFICATION_INSTRUCTIONS,
  analysisPrompt,
  verificationPrompt,
} from './prompts.js';
import { jsonSchema, parseJsonOutput, verificationEntries } from './structured.js';
import type {
  PaperAnalysisProvider,
  ProviderUsage,
  ProviderUsageObserver,
  RepairContext,
} from './types.js';
import { detectRoutingHints } from '@research-skimmer/shared';

type OpenAIResponse = {
  output_text: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
};

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

function openAIUsage(response: OpenAIResponse): ProviderUsage | undefined {
  const inputTokens = tokenCount(response.usage?.input_tokens);
  const outputTokens = tokenCount(response.usage?.output_tokens);
  const totalTokens = tokenCount(response.usage?.total_tokens);
  if (inputTokens === undefined && outputTokens === undefined && totalTokens === undefined) {
    return undefined;
  }
  return {
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
  };
}

export class OpenAIPaperAnalysisProvider implements PaperAnalysisProvider {
  readonly id = 'openai' as const;
  readonly cacheKey: string;
  readonly #client: OpenAI;
  readonly #analysisModel: string;
  readonly #verificationModel: string;

  constructor(options?: { apiKey?: string; analysisModel?: string; verificationModel?: string }) {
    const apiKey = options?.apiKey ?? process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new ServiceError({
        message: 'OpenAI is selected but OPENAI_API_KEY is not configured on the server.',
        statusCode: 503,
        code: 'PROVIDER_CONFIGURATION',
      });
    }
    const configuredTimeout = Number(process.env.OPENAI_REQUEST_TIMEOUT_MS);
    const timeout =
      Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : 60_000;
    this.#client = new OpenAI({ apiKey, timeout });
    this.#analysisModel =
      options?.analysisModel ?? process.env.OPENAI_ANALYSIS_MODEL ?? 'gpt-5.6-terra';
    this.#verificationModel =
      options?.verificationModel ?? process.env.OPENAI_VERIFICATION_MODEL ?? this.#analysisModel;
    this.cacheKey = `${this.#analysisModel}|${this.#verificationModel}`;
  }

  async analysePaper(
    input: AnalysePaperRequest,
    repair?: RepairContext,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown> {
    let response: OpenAIResponse;
    try {
      response = await this.#client.responses.create({
        model: this.#analysisModel,
        store: false,
        reasoning: { effort: 'medium' },
        input: [
          { role: 'developer', content: ANALYSIS_INSTRUCTIONS },
          {
            role: 'user',
            content: analysisPrompt(
              JSON.stringify(input),
              input.spans.map((span) => span.id),
              repair?.reason,
              detectRoutingHints(input.spans),
            ),
          },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'paper_analysis',
            strict: true,
            schema: jsonSchema(paperAnalysisSchema),
          },
        },
      });
    } catch (error) {
      throw providerError(error, 'OpenAI');
    }
    const usage = openAIUsage(response);
    if (usage) onUsage?.(usage);
    return parseJsonOutput(response.output_text);
  }

  async verifyAnalysis(
    input: AnalysePaperRequest,
    analysis: PaperAnalysis,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown> {
    let response: OpenAIResponse;
    try {
      const entries = verificationEntries(input, analysis);
      response = await this.#client.responses.create({
        model: this.#verificationModel,
        store: false,
        reasoning: { effort: 'low' },
        input: [
          { role: 'developer', content: VERIFICATION_INSTRUCTIONS },
          {
            role: 'user',
            content: verificationPrompt(JSON.stringify(entries)),
          },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'claim_verification',
            strict: true,
            schema: jsonSchema(verificationResponseSchema),
          },
        },
      });
    } catch (error) {
      throw providerError(error, 'OpenAI');
    }
    const usage = openAIUsage(response);
    if (usage) onUsage?.(usage);
    return parseJsonOutput(response.output_text);
  }
}
