import {
  analysisStreamEventSchema,
  type AnalysePaperResponse,
  type AnalysisProgressStage,
} from '@research-skimmer/schemas';

export class AnalysisStreamError extends Error {
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(message: string, code: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'AnalysisStreamError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function readAnalysisStream(
  response: Response,
  onProgress: (stage: AnalysisProgressStage) => void,
): Promise<AnalysePaperResponse> {
  if (!response.body) throw new Error('The analysis service returned no response stream.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = '';
  let result: AnalysePaperResponse | null = null;

  const readLine = (line: string) => {
    if (!line.trim()) return;
    const event = analysisStreamEventSchema.parse(JSON.parse(line));
    if (event.type === 'progress') {
      if (result) throw new Error('The analysis service sent progress after the final result.');
      onProgress(event.stage);
      return;
    }
    if (event.type === 'error') {
      throw new AnalysisStreamError(event.message, event.code, event.retryAfterSeconds);
    }
    if (result) throw new Error('The analysis service returned more than one final result.');
    result = event.response;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffered += decoder.decode(value, { stream: !done });
      const lines = buffered.split(/\r?\n/);
      buffered = lines.pop() ?? '';
      lines.forEach(readLine);
      if (done) break;
    }
    readLine(buffered);
  } finally {
    reader.releaseLock();
  }

  if (!result) throw new Error('The analysis service ended without a final result.');
  return result;
}
