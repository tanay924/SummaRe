export type LiveClientErrorDetails = {
  code?: string;
  status: number;
  retryAfterSeconds?: number;
  diagnostic?: string;
};

export class LiveClientError extends Error {
  readonly code?: string;
  readonly status: number;
  readonly retryAfterSeconds?: number;
  readonly diagnostic?: string;

  constructor(message: string, details: LiveClientErrorDetails) {
    super(message);
    this.name = 'LiveClientError';
    this.code = details.code;
    this.status = details.status;
    this.retryAfterSeconds = details.retryAfterSeconds;
    this.diagnostic = details.diagnostic;
  }
}

type ErrorPayload = {
  code?: unknown;
  message?: unknown;
  retryAfterSeconds?: unknown;
  diagnostic?: unknown;
};

const RETRYABLE_CODES = new Set(['RATE_LIMITED', 'SERVICE_BUSY', 'PROVIDER_CAPACITY']);

function positiveNumber(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function errorDetails(response: Response, payload: unknown): LiveClientError {
  const error = payload && typeof payload === 'object' ? (payload as ErrorPayload) : {};
  const code = typeof error.code === 'string' ? error.code : undefined;
  const message =
    typeof error.message === 'string' ? error.message : `API returned ${response.status}.`;
  const retryAfterSeconds =
    positiveNumber(error.retryAfterSeconds) ?? positiveNumber(response.headers.get('retry-after'));
  const diagnostic = typeof error.diagnostic === 'string' ? error.diagnostic : undefined;
  return new LiveClientError(message, {
    status: response.status,
    ...(code ? { code } : {}),
    ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
    ...(diagnostic ? { diagnostic } : {}),
  });
}

export async function postAnalysisWithRetry(options: {
  url: URL;
  body: unknown;
  attempts?: number;
  timeoutMs?: number;
  fetchImplementation?: typeof fetch;
  wait?: (milliseconds: number) => Promise<void>;
  onRetry?: (error: LiveClientError, attempt: number, waitMilliseconds: number) => void;
}): Promise<unknown> {
  const attempts = options.attempts ?? 3;
  // A live API request can contain extraction, one schema-repair attempt, and
  // verification. Gemini currently allows two 35-second attempts for each
  // phase, so the benchmark client must outlive the server-side worst case;
  // aborting earlier leaves expensive work running and makes the next paper
  // appear spuriously busy.
  const timeoutMs = options.timeoutMs ?? 240_000;
  const fetchImplementation = options.fetchImplementation ?? fetch;
  const wait =
    options.wait ??
    ((milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
  let lastError: LiveClientError | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const response = await fetchImplementation(options.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(options.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (response.ok) return payload;

    const error = errorDetails(response, payload);
    lastError = error;
    const canRetry = attempt < attempts && Boolean(error.code && RETRYABLE_CODES.has(error.code));
    if (!canRetry) throw error;
    const waitMilliseconds = Math.min(error.retryAfterSeconds ?? 15, 60) * 1_000;
    options.onRetry?.(error, attempt, waitMilliseconds);
    await wait(waitMilliseconds);
  }

  throw lastError ?? new Error('Analysis request failed without a response.');
}
