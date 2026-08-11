import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadPaperViewOverride,
  loadReadingIntent,
  savePaperViewOverride,
  saveReadingIntent,
} from './storage';

function installStorage(initial: Record<string, unknown> = {}) {
  const values = { ...initial };
  vi.stubGlobal('browser', {
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: values[key] })),
        set: vi.fn(async (next: Record<string, unknown>) => Object.assign(values, next)),
      },
    },
  });
  return values;
}

afterEach(() => vi.unstubAllGlobals());

describe('reader presentation preferences', () => {
  it('persists a reader goal without depending on an analysis request', async () => {
    installStorage();
    await expect(loadReadingIntent()).resolves.toBe('UNDERSTAND');
    await saveReadingIntent('CRITIQUE');
    await expect(loadReadingIntent()).resolves.toBe('CRITIQUE');
  });

  it('stores view corrections per paper and removes an automatic selection', async () => {
    installStorage();
    await savePaperViewOverride('paper-a', 'THEORY');
    await savePaperViewOverride('paper-b', 'ML');
    await expect(loadPaperViewOverride('paper-a')).resolves.toBe('THEORY');
    await expect(loadPaperViewOverride('paper-b')).resolves.toBe('ML');

    await savePaperViewOverride('paper-a', 'AUTO');
    await expect(loadPaperViewOverride('paper-a')).resolves.toBe('AUTO');
    await expect(loadPaperViewOverride('paper-b')).resolves.toBe('ML');
  });

  it('ignores stale or unknown stored values', async () => {
    installStorage({
      'reading-intent-v1': 'UNKNOWN',
      'paper-view-overrides-v1': { paper: 'UNKNOWN' },
    });
    await expect(loadReadingIntent()).resolves.toBe('UNDERSTAND');
    await expect(loadPaperViewOverride('paper')).resolves.toBe('AUTO');
  });
});
