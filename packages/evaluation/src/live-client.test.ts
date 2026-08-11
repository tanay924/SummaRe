import { describe, expect, it, vi } from 'vitest';
import { LiveClientError, postAnalysisWithRetry } from './live-client.js';

describe('live benchmark client', () => {
  it('retries a temporary service-busy response using its retry metadata', async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'SERVICE_BUSY',
            message: 'Busy for one active analysis.',
            retryAfterSeconds: 2,
          }),
          { status: 429, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ analysis: { id: 'ok' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    const wait = vi.fn(async () => undefined);

    const result = await postAnalysisWithRetry({
      url: new URL('http://127.0.0.1/api/analyse-paper'),
      body: { paper: true },
      fetchImplementation,
      wait,
    });

    expect(result).toEqual({ analysis: { id: 'ok' } });
    expect(wait).toHaveBeenCalledWith(2_000);
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-transient configuration errors', async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'PROVIDER_CONFIGURATION',
          message: 'Provider is misconfigured.',
          diagnostic: 'Error: invalid model name',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } },
      ),
    );

    await expect(
      postAnalysisWithRetry({
        url: new URL('http://127.0.0.1/api/analyse-paper'),
        body: {},
        fetchImplementation,
      }),
    ).rejects.toMatchObject<Partial<LiveClientError>>({
      code: 'PROVIDER_CONFIGURATION',
      status: 503,
      diagnostic: 'Error: invalid model name',
    });
    expect(fetchImplementation).toHaveBeenCalledOnce();
  });
});
