import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLOCKED_REMINDER_HOSTS_KEY,
  DISMISSED_PAPER_FINGERPRINTS_KEY,
  PAPER_REMINDER_ORIGINS,
  PAPER_REMINDERS_ENABLED_KEY,
} from './paperReminders';
import {
  blockPaperReminderHost,
  disablePaperReminders,
  dismissPaperReminder,
  enablePaperReminders,
  isPaperReminderDismissed,
  loadPaperReminderSetting,
} from './paperReminderSettings';

type StoredValues = Record<string, unknown>;

function installBrowserMock(initial: StoredValues = {}, permissionGranted = true) {
  const values: StoredValues = { ...initial };
  const request = vi.fn(async () => permissionGranted);
  const contains = vi.fn(async () => permissionGranted);
  const remove = vi.fn(async () => true);
  const set = vi.fn(async (next: StoredValues) => Object.assign(values, next));
  const get = vi.fn(async (key: string) => ({ [key]: values[key] }));
  vi.stubGlobal('browser', {
    storage: { local: { get, set } },
    permissions: { contains, request, remove },
  });
  return { values, request, contains, remove, set };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('paper reminder settings', () => {
  it('requires both the stored preference and current host permission', async () => {
    installBrowserMock({ [PAPER_REMINDERS_ENABLED_KEY]: true });
    await expect(loadPaperReminderSetting()).resolves.toBe('enabled');

    vi.unstubAllGlobals();
    installBrowserMock({ [PAPER_REMINDERS_ENABLED_KEY]: true }, false);
    await expect(loadPaperReminderSetting()).resolves.toBe('disabled');
  });

  it('stores the preference only after Chrome grants optional access', async () => {
    const granted = installBrowserMock();
    await expect(enablePaperReminders()).resolves.toBe(true);
    expect(granted.request).toHaveBeenCalledWith({ origins: [...PAPER_REMINDER_ORIGINS] });
    expect(granted.values[PAPER_REMINDERS_ENABLED_KEY]).toBe(true);

    vi.unstubAllGlobals();
    const denied = installBrowserMock({}, false);
    await expect(enablePaperReminders()).resolves.toBe(false);
    expect(denied.set).not.toHaveBeenCalled();
  });

  it('revokes broad optional access when reminders are disabled', async () => {
    const mock = installBrowserMock({ [PAPER_REMINDERS_ENABLED_KEY]: true });
    await disablePaperReminders();
    expect(mock.values[PAPER_REMINDERS_ENABLED_KEY]).toBe(false);
    expect(mock.remove).toHaveBeenCalledWith({ origins: [...PAPER_REMINDER_ORIGINS] });
  });

  it('remembers a dismissed paper without duplicating its fingerprint', async () => {
    const mock = installBrowserMock({ [DISMISSED_PAPER_FINGERPRINTS_KEY]: ['paper-a'] });
    await dismissPaperReminder('paper-a');
    await dismissPaperReminder('paper-b');
    expect(mock.values[DISMISSED_PAPER_FINGERPRINTS_KEY]).toEqual(['paper-a', 'paper-b']);
    await expect(isPaperReminderDismissed('paper-b')).resolves.toBe(true);
  });

  it('stores a normalized site block without duplicates', async () => {
    const mock = installBrowserMock({ [BLOCKED_REMINDER_HOSTS_KEY]: ['example.org'] });
    await blockPaperReminderHost('EXAMPLE.ORG');
    await blockPaperReminderHost('papers.example.org');
    expect(mock.values[BLOCKED_REMINDER_HOSTS_KEY]).toEqual(['example.org', 'papers.example.org']);
  });
});
