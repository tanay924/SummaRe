import cors from '@fastify/cors';
import { createHash } from 'node:crypto';
import { PassThrough } from 'node:stream';
import Fastify from 'fastify';
import {
  analysisStreamEventSchema,
  analysePaperRequestSchema,
  analysePaperResponseSchema,
  MAX_PAPER_PAGES,
  type AnalysePaperRequest,
  type AnalysisStreamEvent,
} from '@research-skimmer/schemas';
import { analysePaper } from './analysis.js';
import {
  createAnalysisTelemetryTracker,
  pricingRatesFromEnvironment,
} from './analysisTelemetry.js';
import { createAuthVerifier, type AuthVerifier } from './auth.js';
import { ServiceError } from './errors.js';
import { createProvider, type PaperAnalysisProvider } from './providers/index.js';
import { createQuotaManager, type QuotaManager } from './quota.js';

export const ANALYSIS_PIPELINE_VERSION = '3.4.1';

function analysisRevision(provider: PaperAnalysisProvider): string {
  return createHash('sha256')
    .update(
      [ANALYSIS_PIPELINE_VERSION, provider.id ?? 'custom', provider.cacheKey ?? 'unversioned'].join(
        '|',
      ),
    )
    .digest('hex')
    .slice(0, 16);
}

function commaSeparated(value: string | undefined): string[] {
  return value
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function allowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const extensionIds = commaSeparated(process.env.ALLOWED_EXTENSION_IDS);
  if (origin.startsWith('chrome-extension://')) {
    const id = origin.slice('chrome-extension://'.length);
    return extensionIds.length === 0 || extensionIds.includes(id);
  }
  const webOrigins = commaSeparated(process.env.ALLOWED_WEB_ORIGINS);
  const localPreview =
    process.env.NODE_ENV !== 'production' &&
    (origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000');
  return (
    (extensionIds.length === 0 && origin.startsWith('moz-extension://')) ||
    localPreview ||
    webOrigins.includes(origin)
  );
}

function validateProductionConfiguration(): void {
  if (process.env.NODE_ENV !== 'production') return;
  const problems: string[] = [];
  if ((process.env.AUTH_MODE ?? '').toLowerCase() !== 'firebase') {
    problems.push('AUTH_MODE must be firebase');
  }
  if ((process.env.QUOTA_STORE ?? '').toLowerCase() !== 'firestore') {
    problems.push('QUOTA_STORE must be firestore');
  }
  if ((process.env.PAPER_ANALYSIS_PROVIDER ?? 'mock').toLowerCase() === 'mock') {
    problems.push('PAPER_ANALYSIS_PROVIDER cannot be mock');
  }
  if (commaSeparated(process.env.ALLOWED_EXTENSION_IDS).length === 0) {
    problems.push('ALLOWED_EXTENSION_IDS must contain the published extension ID');
  }
  if (problems.length > 0) {
    throw new Error(`Unsafe production configuration: ${problems.join('; ')}.`);
  }
}

function developmentDiagnostic(error: unknown): string | undefined {
  if (process.env.NODE_ENV === 'production' || process.env.EXPOSE_ANALYSIS_DIAGNOSTICS !== 'true') {
    return undefined;
  }
  const name = error instanceof Error ? error.name : 'UnknownError';
  const message = error instanceof Error ? error.message : 'Unknown analysis failure.';
  return `${name}: ${message}`.slice(0, 2_000);
}

function parseAnalysisInput(body: unknown): AnalysePaperRequest {
  const suppliedPageCount =
    body &&
    typeof body === 'object' &&
    'document' in body &&
    body.document &&
    typeof body.document === 'object' &&
    'pageCount' in body.document
      ? body.document.pageCount
      : undefined;
  if (typeof suppliedPageCount === 'number' && suppliedPageCount > MAX_PAPER_PAGES) {
    throw new ServiceError({
      message: `This version supports papers up to ${MAX_PAPER_PAGES} pages.`,
      statusCode: 413,
      code: 'DOCUMENT_LIMIT_EXCEEDED',
    });
  }
  const parsedInput = analysePaperRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    throw new ServiceError({
      message: 'The paper analysis request was invalid.',
      statusCode: 400,
      code: 'INVALID_REQUEST',
      cause: parsedInput.error,
    });
  }
  return parsedInput.data;
}

function streamError(error: unknown): AnalysisStreamEvent {
  if (error instanceof ServiceError) {
    return {
      type: 'error',
      code: error.code,
      message: error.message,
      ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
    };
  }
  return { type: 'error', code: 'INTERNAL_ERROR', message: 'Paper analysis failed.' };
}

export async function buildApp(options?: {
  provider?: PaperAnalysisProvider;
  authVerifier?: AuthVerifier;
  quotaManager?: QuotaManager;
}) {
  validateProductionConfiguration();
  const app = Fastify({
    logger: process.env.NODE_ENV === 'production' || process.env.API_LOG_ERRORS === 'true',
    trustProxy: process.env.TRUST_PROXY === 'true',
    bodyLimit: 4 * 1024 * 1024,
  });
  const provider = options?.provider ?? createProvider();
  const revision = analysisRevision(provider);
  const authVerifier = options?.authVerifier ?? createAuthVerifier();
  const quotaManager = options?.quotaManager ?? createQuotaManager();

  await app.register(cors, {
    origin(origin, callback) {
      const allowed = allowedOrigin(origin);
      callback(allowed ? null : new Error('Origin not allowed.'), allowed);
    },
    methods: ['GET', 'POST'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    provider: provider.id ?? 'custom',
    analysisMode: provider.id === 'mock' ? 'demo' : 'live',
    analysisRevision: revision,
  }));

  app.post('/api/analyse-paper', async (request) => {
    const input = parseAnalysisInput(request.body);
    const identity = await authVerifier.verify(request);
    const lease = await quotaManager.begin(identity.id, request.ip);
    try {
      const telemetry = createAnalysisTelemetryTracker({ pricing: pricingRatesFromEnvironment() });
      const analysis = await analysePaper(input, provider, {
        onProviderCall: (metric) => telemetry.record(metric),
      });
      return analysePaperResponseSchema.parse({
        analysis,
        analysisRevision: revision,
        telemetry: telemetry.finish(),
      });
    } finally {
      lease.release();
    }
  });

  app.post('/api/analyse-paper-stream', async (request, reply) => {
    const input = parseAnalysisInput(request.body);
    const identity = await authVerifier.verify(request);
    const lease = await quotaManager.begin(identity.id, request.ip);
    const stream = new PassThrough();
    const send = (event: AnalysisStreamEvent) => {
      if (!stream.destroyed) {
        stream.write(`${JSON.stringify(analysisStreamEventSchema.parse(event))}\n`);
      }
    };

    void (async () => {
      try {
        const telemetry = createAnalysisTelemetryTracker({
          pricing: pricingRatesFromEnvironment(),
        });
        const analysis = await analysePaper(input, provider, {
          onProgress: (stage) => send({ type: 'progress', stage }),
          onProviderCall: (metric) => telemetry.record(metric),
        });
        send({
          type: 'result',
          response: analysePaperResponseSchema.parse({
            analysis,
            analysisRevision: revision,
            telemetry: telemetry.finish(),
          }),
        });
      } catch (error) {
        if (!(error instanceof ServiceError)) {
          const errorName = error instanceof Error ? error.name : 'UnknownError';
          const errorMessage = error instanceof Error ? error.message : 'Unknown analysis failure.';
          request.log.error({ errorName, errorMessage }, 'Streamed paper analysis failed');
        }
        send(streamError(error));
      } finally {
        lease.release();
        stream.end();
      }
    })();

    return reply
      .header('cache-control', 'no-store')
      .type('application/x-ndjson; charset=utf-8')
      .send(stream);
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ServiceError) {
      if (error.retryAfterSeconds) reply.header('retry-after', error.retryAfterSeconds);
      void reply.code(error.statusCode).send({
        code: error.code,
        message: error.message,
        ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
      });
      return;
    }
    const validation =
      typeof error === 'object' && error !== null && 'validation' in error && error.validation;
    const status = validation ? 400 : 500;
    const code = status === 400 ? 'INVALID_REQUEST' : 'INTERNAL_ERROR';
    const message =
      status === 400 ? 'The paper analysis request was invalid.' : 'Paper analysis failed.';
    if (status === 500) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      const errorMessage = error instanceof Error ? error.message : 'Unknown analysis failure.';
      request.log.error({ errorName, errorMessage }, 'Paper analysis request failed');
    }
    const diagnostic = developmentDiagnostic(error);
    void reply.code(status).send({ code, message, ...(diagnostic ? { diagnostic } : {}) });
  });

  return app;
}
