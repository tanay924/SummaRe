import type { PaperViewProfile, ReadingIntent } from './presentation';

const CONSENT_STORAGE_KEY = 'analysis-disclosure-accepted-v1';
const READING_INTENT_STORAGE_KEY = 'reading-intent-v1';
const PAPER_VIEW_OVERRIDES_STORAGE_KEY = 'paper-view-overrides-v1';

function extensionStorageAvailable(): boolean {
  return typeof browser !== 'undefined' && Boolean(browser.storage?.local);
}

export async function loadDisclosureAccepted(): Promise<boolean> {
  if (extensionStorageAvailable()) {
    try {
      const stored = await browser.storage.local.get(CONSENT_STORAGE_KEY);
      return stored[CONSENT_STORAGE_KEY] === true;
    } catch {
      // The normal web preview does not always expose extension storage reliably.
    }
  }
  return window.localStorage.getItem(CONSENT_STORAGE_KEY) === 'true';
}

export async function saveDisclosureAccepted(accepted: boolean): Promise<void> {
  if (extensionStorageAvailable()) {
    try {
      await browser.storage.local.set({ [CONSENT_STORAGE_KEY]: accepted });
      return;
    } catch {
      // Fall back to page-local storage so consent remains usable in previews.
    }
  }
  window.localStorage.setItem(CONSENT_STORAGE_KEY, String(accepted));
}

const READING_INTENTS = new Set<ReadingIntent>(['UNDERSTAND', 'TRIAGE', 'CRITIQUE', 'REPRODUCE']);
const PAPER_VIEW_PROFILES = new Set<PaperViewProfile>([
  'AUTO',
  'GENERAL',
  'EVIDENCE_SYNTHESIS',
  'PARTICIPANT_STUDY',
  'QUALITATIVE',
  'ML',
  'SYSTEMS',
  'ECONOMETRICS',
  'EXPERIMENTAL',
  'SIMULATION',
  'THEORY',
]);

async function loadValue(key: string): Promise<unknown> {
  if (extensionStorageAvailable()) {
    try {
      const stored = await browser.storage.local.get(key);
      return stored[key];
    } catch {
      // Fall back to local storage in the standalone web preview.
    }
  }
  const raw = window.localStorage.getItem(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

async function saveValue(key: string, value: unknown): Promise<void> {
  if (extensionStorageAvailable()) {
    try {
      await browser.storage.local.set({ [key]: value });
      return;
    } catch {
      // Fall back to local storage in the standalone web preview.
    }
  }
  window.localStorage.setItem(key, JSON.stringify(value));
}

export async function loadReadingIntent(): Promise<ReadingIntent> {
  const stored = await loadValue(READING_INTENT_STORAGE_KEY);
  return typeof stored === 'string' && READING_INTENTS.has(stored as ReadingIntent)
    ? (stored as ReadingIntent)
    : 'UNDERSTAND';
}

export async function saveReadingIntent(intent: ReadingIntent): Promise<void> {
  await saveValue(READING_INTENT_STORAGE_KEY, intent);
}

export async function loadPaperViewOverride(fingerprint: string): Promise<PaperViewProfile> {
  const stored = await loadValue(PAPER_VIEW_OVERRIDES_STORAGE_KEY);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return 'AUTO';
  const selected = (stored as Record<string, unknown>)[fingerprint];
  return typeof selected === 'string' && PAPER_VIEW_PROFILES.has(selected as PaperViewProfile)
    ? (selected as PaperViewProfile)
    : 'AUTO';
}

export async function savePaperViewOverride(
  fingerprint: string,
  selected: PaperViewProfile,
): Promise<void> {
  const stored = await loadValue(PAPER_VIEW_OVERRIDES_STORAGE_KEY);
  const overrides =
    stored && typeof stored === 'object' && !Array.isArray(stored)
      ? { ...(stored as Record<string, unknown>) }
      : {};
  if (selected === 'AUTO') delete overrides[fingerprint];
  else overrides[fingerprint] = selected;
  await saveValue(PAPER_VIEW_OVERRIDES_STORAGE_KEY, overrides);
}
