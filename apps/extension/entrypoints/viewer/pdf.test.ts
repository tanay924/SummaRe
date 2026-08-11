import { describe, expect, it } from 'vitest';
import { readResponseBytes } from './download';

describe('bounded PDF downloads', () => {
  it('reads a response that is within the byte limit', async () => {
    const bytes = await readResponseBytes(new Response(new Uint8Array([1, 2, 3])), 3);

    expect(Array.from(bytes)).toEqual([1, 2, 3]);
  });

  it('rejects a streamed response even when Content-Length is absent', async () => {
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array([1, 2]));
          controller.enqueue(new Uint8Array([3, 4]));
          controller.close();
        },
      }),
    );

    await expect(readResponseBytes(response, 3)).rejects.toThrow(
      'The PDF is larger than the 50 MB viewer limit.',
    );
  });
});
