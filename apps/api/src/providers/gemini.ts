import { GoogleGenAI, type GenerateContentParameters } from '@google/genai';
import {
  paperAnalysisSchema,
  verificationResponseSchema,
  type AnalysePaperRequest,
  type PaperAnalysis,
} from '@research-skimmer/schemas';
import { ServiceError, providerError } from '../errors.js';
import {
  ANALYSIS_INSTRUCTIONS,
  VERIFICATION_INSTRUCTIONS,
  analysisPrompt,
  verificationPrompt,
} from './prompts.js';
import { geminiJsonSchema, parseJsonOutput, verificationEntries } from './structured.js';
import type {
  PaperAnalysisProvider,
  ProviderUsage,
  ProviderUsageObserver,
  RepairContext,
} from './types.js';
import { detectRoutingHints } from '@research-skimmer/shared';

type GeminiClient = {
  models: {
    generateContent(parameters: GenerateContentParameters): Promise<{
      text?: string;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    }>;
  };
};

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

function geminiUsage(
  metadata: Awaited<ReturnType<GeminiClient['models']['generateContent']>>['usageMetadata'],
): ProviderUsage | undefined {
  if (!metadata) return undefined;
  const inputTokens = tokenCount(metadata.promptTokenCount);
  const outputTokens = tokenCount(metadata.candidatesTokenCount);
  const totalTokens = tokenCount(metadata.totalTokenCount);
  if (inputTokens === undefined && outputTokens === undefined && totalTokens === undefined) {
    return undefined;
  }
  return {
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
  };
}

export class GeminiPaperAnalysisProvider implements PaperAnalysisProvider {
  readonly id = 'gemini' as const;
  readonly cacheKey: string;
  readonly #client: GeminiClient;
  readonly #analysisModel: string;
  readonly #verificationModel: string;
  readonly #requestTimeoutMs: number;

  constructor(options?: {
    apiKey?: string;
    analysisModel?: string;
    verificationModel?: string;
    requestTimeoutMs?: number;
    client?: GeminiClient;
  }) {
    const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
    if (!options?.client && !apiKey) {
      throw new ServiceError({
        message: 'Gemini is selected but GEMINI_API_KEY is not configured on the server.',
        statusCode: 503,
        code: 'PROVIDER_CONFIGURATION',
      });
    }
    this.#client = options?.client ?? new GoogleGenAI({ apiKey });
    this.#analysisModel =
      options?.analysisModel ?? process.env.GEMINI_ANALYSIS_MODEL ?? 'gemini-3.5-flash-lite';
    this.#verificationModel =
      options?.verificationModel ?? process.env.GEMINI_VERIFICATION_MODEL ?? this.#analysisModel;
    this.cacheKey = `${this.#analysisModel}|${this.#verificationModel}`;
    const configuredTimeout = Number(process.env.GEMINI_REQUEST_TIMEOUT_MS);
    this.#requestTimeoutMs =
      options?.requestTimeoutMs ??
      (Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : 35_000);
  }

  #httpOptions() {
    return {
      timeout: this.#requestTimeoutMs,
      retryOptions: {
        attempts: 2,
        initialDelay: 0.75,
        maxDelay: 1.5,
        jitter: 0.2,
      },
    };
  }

  async #generate(
    parameters: GenerateContentParameters,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown> {
    let response: Awaited<ReturnType<GeminiClient['models']['generateContent']>>;
    try {
      response = await this.#client.models.generateContent(parameters);
    } catch (error) {
      throw providerError(error, 'Gemini');
    }
    const usage = geminiUsage(response.usageMetadata);
    if (usage) onUsage?.(usage);
    return parseJsonOutput(response.text);
  }

  async analysePaper(
    input: AnalysePaperRequest,
    repair?: RepairContext,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown> {
    return this.#generate(
      {
        model: this.#analysisModel,
        contents: analysisPrompt(
          JSON.stringify(input),
          input.spans.map((span) => span.id),
          repair?.reason,
          detectRoutingHints(input.spans),
        ),
        config: {
          systemInstruction: ANALYSIS_INSTRUCTIONS,
          maxOutputTokens: 12_000,
          responseMimeType: 'application/json',
          responseJsonSchema: geminiJsonSchema(paperAnalysisSchema),
          httpOptions: this.#httpOptions(),
        },
      },
      onUsage,
    );
  }

  async verifyAnalysis(
    input: AnalysePaperRequest,
    analysis: PaperAnalysis,
    onUsage?: ProviderUsageObserver,
  ): Promise<unknown> {
    const entries = verificationEntries(input, analysis);
    return this.#generate(
      {
        model: this.#verificationModel,
        contents: verificationPrompt(JSON.stringify(entries)),
        config: {
          systemInstruction: VERIFICATION_INSTRUCTIONS,
          maxOutputTokens: 6_000,
          responseMimeType: 'application/json',
          responseJsonSchema: geminiJsonSchema(verificationResponseSchema),
          httpOptions: this.#httpOptions(),
        },
      },
      onUsage,
    );
  }
}
