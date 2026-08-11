import {
  BLOCKED_REMINDER_HOSTS_KEY,
  DISMISSED_PAPER_FINGERPRINTS_KEY,
  PAPER_REMINDER_ORIGINS,
  PAPER_REMINDERS_ENABLED_KEY,
} from './paperReminders';

const MAX_DISMISSED_PAPERS = 100;
const MAX_BLOCKED_HOSTS = 100;

export type PaperReminderSettingState =
  | 'checking'
  | 'disabled'
  | 'requesting'
  | 'enabled'
  | 'denied'
  | 'unavailable';

function extensionControlsAvailable(): boolean {
  return (
    typeof browser !== 'undefined' &&
    Boolean(browser.storage?.local) &&
    Boolean(browser.permissions)
  );
}

export async function loadPaperReminderSetting(): Promise<PaperReminderSettingState> {
  if (!extensionControlsAvailable()) return 'unavailable';
  const [stored, permitted] = await Promise.all([
    browser.storage.local.get(PAPER_REMINDERS_ENABLED_KEY),
    browser.permissions.contains({ origins: [...PAPER_REMINDER_ORIGINS] }),
  ]);
  return stored[PAPER_REMINDERS_ENABLED_KEY] === true && permitted ? 'enabled' : 'disabled';
}

export async function enablePaperReminders(): Promise<boolean> {
  if (!extensionControlsAvailable()) return false;
  const granted = await browser.permissions.request({ origins: [...PAPER_REMINDER_ORIGINS] });
  if (!granted) return false;
  await browser.storage.local.set({ [PAPER_REMINDERS_ENABLED_KEY]: true });
  return true;
}

export async function disablePaperReminders(): Promise<void> {
  if (!extensionControlsAvailable()) return;
  await browser.storage.local.set({ [PAPER_REMINDERS_ENABLED_KEY]: false });
  await browser.permissions.remove({ origins: [...PAPER_REMINDER_ORIGINS] });
}

export async function isPaperReminderDismissed(fingerprint: string): Promise<boolean> {
  if (!extensionControlsAvailable()) return false;
  const stored = await browser.storage.local.get(DISMISSED_PAPER_FINGERPRINTS_KEY);
  const fingerprints = stored[DISMISSED_PAPER_FINGERPRINTS_KEY];
  return Array.isArray(fingerprints) && fingerprints.includes(fingerprint);
}

export async function dismissPaperReminder(fingerprint: string): Promise<void> {
  if (!extensionControlsAvailable()) return;
  const stored = await browser.storage.local.get(DISMISSED_PAPER_FINGERPRINTS_KEY);
  const current = Array.isArray(stored[DISMISSED_PAPER_FINGERPRINTS_KEY])
    ? stored[DISMISSED_PAPER_FINGERPRINTS_KEY].filter(
        (value): value is string => typeof value === 'string' && value !== fingerprint,
      )
    : [];
  await browser.storage.local.set({
    [DISMISSED_PAPER_FINGERPRINTS_KEY]: [...current, fingerprint].slice(-MAX_DISMISSED_PAPERS),
  });
}

export async function blockPaperReminderHost(hostname: string): Promise<void> {
  if (!extensionControlsAvailable()) return;
  const host = hostname.trim().toLowerCase();
  if (!host || !/^[a-z0-9.-]+$/.test(host)) return;
  const stored = await browser.storage.local.get(BLOCKED_REMINDER_HOSTS_KEY);
  const current = Array.isArray(stored[BLOCKED_REMINDER_HOSTS_KEY])
    ? stored[BLOCKED_REMINDER_HOSTS_KEY].filter(
        (value): value is string => typeof value === 'string' && value !== host,
      )
    : [];
  await browser.storage.local.set({
    [BLOCKED_REMINDER_HOSTS_KEY]: [...current, host].slice(-MAX_BLOCKED_HOSTS),
  });
}
