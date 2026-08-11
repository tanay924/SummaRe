export type ServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'INVALID_REQUEST'
  | 'DOCUMENT_LIMIT_EXCEEDED'
  | 'RATE_LIMITED'
  | 'DAILY_LIMIT_REACHED'
  | 'SERVICE_BUSY'
  | 'PROVIDER_CAPACITY'
  | 'PROVIDER_CONFIGURATION';

export class ServiceError extends Error {
  readonly statusCode: number;
  readonly code: ServiceErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(options: {
    message: string;
    statusCode: number;
    code: ServiceErrorCode;
    retryAfterSeconds?: number;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = 'ServiceError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export function providerError(error: unknown, providerName: string): ServiceError {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status: unknown }).status)
      : undefined;

  if (status === 429 || status === 503) {
    return new ServiceError({
      message: `${providerName} has no analysis capacity available right now. Please try again later.`,
      statusCode: 503,
      code: 'PROVIDER_CAPACITY',
      retryAfterSeconds: 60,
      cause: error,
    });
  }

  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return new ServiceError({
      message: 'The paper analysis provider is not configured correctly.',
      statusCode: 503,
      code: 'PROVIDER_CONFIGURATION',
      cause: error,
    });
  }

  return new ServiceError({
    message: `${providerName} paper analysis failed. Please try again.`,
    statusCode: 503,
    code: 'PROVIDER_CAPACITY',
    retryAfterSeconds: 30,
    cause: error,
  });
}
