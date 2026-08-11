import {
  BLOCKED_REMINDER_HOSTS_KEY,
  DISMISSED_RESEARCH_PAGES_KEY,
  PAPER_REMINDER_ORIGINS,
  PAPER_REMINDERS_ENABLED_KEY,
  isLikelyAcademicPageUrl,
  isLikelyResearchPdfUrl,
  normaliseReminderPageUrl,
  reminderHost,
} from './viewer/paperReminders';

const MAX_DISMISSED_RESEARCH_PAGES = 100;
const redirectedPdfByTab = new Map<number, string>();
let remindersActiveCache: boolean | null = null;

type ReminderMessage =
  | { type: 'OPEN_RESEARCH_PDF'; source: string }
  | { type: 'DISMISS_RESEARCH_PAGE_PROMPT'; pageUrl: string }
  | { type: 'BLOCK_RESEARCH_REMINDERS_FOR_HOST'; pageUrl: string };

function viewerUrl(source?: string, reminder?: 'auto' | 'academic-page'): string {
  const url = new URL(browser.runtime.getURL('/viewer.html'));
  if (source) url.searchParams.set('source', source);
  if (reminder) url.searchParams.set('reminder', reminder);
  return url.href;
}

async function remindersActive(): Promise<boolean> {
  if (remindersActiveCache !== null) return remindersActiveCache;
  const [stored, permitted] = await Promise.all([
    browser.storage.local.get(PAPER_REMINDERS_ENABLED_KEY),
    browser.permissions.contains({ origins: [...PAPER_REMINDER_ORIGINS] }),
  ]);
  remindersActiveCache = stored[PAPER_REMINDERS_ENABLED_KEY] === true && permitted;
  return remindersActiveCache;
}

function showAcademicPageReminder() {
  const HOST_ID = 'research-skimmer-page-reminder';
  if (document.getElementById(HOST_ID)) return;

  const sendExtensionMessage = (message: unknown) => {
    const runtime = (
      globalThis as typeof globalThis & {
        chrome?: { runtime?: { sendMessage: (payload: unknown) => Promise<unknown> } };
      }
    ).chrome?.runtime;
    if (runtime) void runtime.sendMessage(message);
  };

  const metaValue = (...names: string[]) => {
    for (const name of names) {
      const element = document.querySelector<HTMLMetaElement>(
        `meta[name="${name}" i], meta[property="${name}" i]`,
      );
      const value = element?.content?.trim();
      if (value) return value;
    }
    return '';
  };

  const pdfCandidate = metaValue('citation_pdf_url', 'eprints.document_url', 'wkhealth_pdf_url');
  const title = metaValue('citation_title', 'dc.title', 'og:title') || document.title.trim();
  const abstract = metaValue('citation_abstract', 'dc.description', 'description');
  const academicMarker = Boolean(
    metaValue(
      'citation_author',
      'citation_journal_title',
      'citation_conference_title',
      'dc.creator',
    ),
  );
  if (!pdfCandidate || !title || (!academicMarker && !abstract)) return;

  let pdfUrl: URL;
  try {
    pdfUrl = new URL(pdfCandidate, window.location.href);
  } catch {
    return;
  }
  if (pdfUrl.protocol !== 'http:' && pdfUrl.protocol !== 'https:') return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.right = '20px';
  host.style.bottom = '20px';
  host.style.zIndex = '2147483647';
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .card { position: relative; box-sizing: border-box; width: min(350px, calc(100vw - 32px)); padding: 17px 18px 15px;
      border: 1px solid #cbd4cc; border-radius: 8px; background: #fbfdfb; color: #202521;
      box-shadow: 0 14px 40px rgba(28, 38, 31, .2); font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
    .top { display: flex; align-items: center; gap: 9px; padding-right: 25px; }
    .mark { display: grid; place-items: center; width: 28px; height: 28px; border: 1px solid #789083;
      color: #315f4b; font: 700 11px Georgia, serif; }
    .eyebrow { color: #687069; font-size: 10px; font-weight: 750; letter-spacing: .07em; text-transform: uppercase; }
    h2 { margin: 11px 0 6px; font: 500 21px/1.15 Georgia, serif; }
    p { margin: 0; color: #59625b; font-size: 12px; line-height: 1.5; }
    .paper-title { margin-top: 7px; overflow: hidden; color: #303831; font-weight: 650; text-overflow: ellipsis;
      white-space: nowrap; }
    .actions { display: flex; align-items: center; gap: 12px; margin-top: 14px; }
    button { border: 0; font: 650 12px Inter, ui-sans-serif, system-ui, sans-serif; cursor: pointer; }
    .open { padding: 9px 12px; border-radius: 5px; background: #315f4b; color: white; }
    .later { padding: 5px 0; background: transparent; color: #687069; }
    .site { display: block; max-width: 100%; margin-top: 9px; overflow: hidden; padding: 0;
      background: transparent; color: #747c76; font-size: 10px; text-decoration: underline;
      text-overflow: ellipsis; white-space: nowrap; }
    .close { position: absolute; top: 10px; right: 11px; padding: 5px; background: transparent; color: #687069;
      font-size: 18px; line-height: 1; }
    button:focus-visible { outline: 2px solid #315f4b; outline-offset: 2px; }
  `;

  const card = document.createElement('section');
  card.className = 'card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Research Skimmer paper reminder');

  const top = document.createElement('div');
  top.className = 'top';
  const mark = document.createElement('span');
  mark.className = 'mark';
  mark.textContent = 'RS';
  const eyebrow = document.createElement('span');
  eyebrow.className = 'eyebrow';
  eyebrow.textContent = 'Research paper detected';
  top.append(mark, eyebrow);

  const heading = document.createElement('h2');
  heading.textContent = 'Want an evidence-linked skim?';
  const copy = document.createElement('p');
  copy.textContent = 'Open the paper with findings and limitations kept beside the source.';
  const paperTitle = document.createElement('p');
  paperTitle.className = 'paper-title';
  paperTitle.textContent = title;

  const dismiss = () => {
    host.remove();
    sendExtensionMessage({
      type: 'DISMISS_RESEARCH_PAGE_PROMPT',
      pageUrl: window.location.href,
    });
  };

  const actions = document.createElement('div');
  actions.className = 'actions';
  const open = document.createElement('button');
  open.className = 'open';
  open.type = 'button';
  open.textContent = 'Open paper';
  open.addEventListener('click', () => {
    host.remove();
    sendExtensionMessage({ type: 'OPEN_RESEARCH_PDF', source: pdfUrl.href });
  });
  const later = document.createElement('button');
  later.className = 'later';
  later.type = 'button';
  later.textContent = 'Not now';
  later.addEventListener('click', dismiss);
  actions.append(open, later);

  const blockSite = document.createElement('button');
  blockSite.className = 'site';
  blockSite.type = 'button';
  blockSite.textContent = `Don't remind me on ${window.location.hostname}`;
  blockSite.addEventListener('click', () => {
    host.remove();
    sendExtensionMessage({
      type: 'BLOCK_RESEARCH_REMINDERS_FOR_HOST',
      pageUrl: window.location.href,
    });
  });

  const close = document.createElement('button');
  close.className = 'close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss Research Skimmer reminder');
  close.textContent = '\u00d7';
  close.addEventListener('click', dismiss);

  card.append(top, heading, copy, paperTitle, actions, blockSite, close);
  shadow.append(style, card);
  document.documentElement.append(host);
}

async function isResearchPageDismissed(url: string): Promise<boolean> {
  const normalised = normaliseReminderPageUrl(url);
  if (!normalised) return true;
  const stored = await browser.storage.local.get(DISMISSED_RESEARCH_PAGES_KEY);
  const dismissed = stored[DISMISSED_RESEARCH_PAGES_KEY];
  return Array.isArray(dismissed) && dismissed.includes(normalised);
}

async function dismissResearchPage(url: string): Promise<void> {
  const normalised = normaliseReminderPageUrl(url);
  if (!normalised) return;
  const stored = await browser.storage.local.get(DISMISSED_RESEARCH_PAGES_KEY);
  const current = Array.isArray(stored[DISMISSED_RESEARCH_PAGES_KEY])
    ? stored[DISMISSED_RESEARCH_PAGES_KEY].filter(
        (value): value is string => typeof value === 'string' && value !== normalised,
      )
    : [];
  await browser.storage.local.set({
    [DISMISSED_RESEARCH_PAGES_KEY]: [...current, normalised].slice(-MAX_DISMISSED_RESEARCH_PAGES),
  });
}

async function isReminderHostBlocked(url: string): Promise<boolean> {
  const host = reminderHost(url);
  if (!host) return true;
  const stored = await browser.storage.local.get(BLOCKED_REMINDER_HOSTS_KEY);
  const blocked = stored[BLOCKED_REMINDER_HOSTS_KEY];
  return Array.isArray(blocked) && blocked.includes(host);
}

async function blockReminderHost(url: string): Promise<void> {
  const host = reminderHost(url);
  if (!host) return;
  const stored = await browser.storage.local.get(BLOCKED_REMINDER_HOSTS_KEY);
  const current = Array.isArray(stored[BLOCKED_REMINDER_HOSTS_KEY])
    ? stored[BLOCKED_REMINDER_HOSTS_KEY].filter(
        (value): value is string => typeof value === 'string' && value !== host,
      )
    : [];
  await browser.storage.local.set({
    [BLOCKED_REMINDER_HOSTS_KEY]: [...current, host].slice(-MAX_DISMISSED_RESEARCH_PAGES),
  });
}

async function handleTabUpdate(
  tabId: number,
  changeInfo: { status?: string; url?: string },
  tab: { url?: string },
): Promise<void> {
  if (!(await remindersActive())) return;

  const currentUrl = changeInfo.url ?? tab.url;
  if (currentUrl && (await isReminderHostBlocked(currentUrl))) return;

  const navigatedUrl = changeInfo.url;
  if (navigatedUrl && isLikelyResearchPdfUrl(navigatedUrl)) {
    if (redirectedPdfByTab.get(tabId) === navigatedUrl) return;
    redirectedPdfByTab.set(tabId, navigatedUrl);
    try {
      await browser.tabs.update(tabId, { url: viewerUrl(navigatedUrl, 'auto') });
    } catch (error) {
      redirectedPdfByTab.delete(tabId);
      throw error;
    }
    return;
  }

  if (navigatedUrl) {
    const normalised = normaliseReminderPageUrl(navigatedUrl);
    if (normalised) redirectedPdfByTab.delete(tabId);
  }

  if (changeInfo.status !== 'complete' || !tab.url || !isLikelyAcademicPageUrl(tab.url)) return;
  if (await isResearchPageDismissed(tab.url)) return;
  await browser.scripting.executeScript({
    target: { tabId },
    func: showAcademicPageReminder,
  });
}

export default defineBackground(() => {
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && PAPER_REMINDERS_ENABLED_KEY in changes) {
      remindersActiveCache = null;
    }
  });
  browser.permissions.onAdded.addListener(() => {
    remindersActiveCache = null;
  });
  browser.permissions.onRemoved.addListener(() => {
    remindersActiveCache = null;
  });
  browser.tabs.onRemoved.addListener((tabId) => redirectedPdfByTab.delete(tabId));

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    void handleTabUpdate(tabId, changeInfo, tab).catch((error) => {
      console.warn('Research paper reminder could not be shown.', error);
    });
  });

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (!message || typeof message !== 'object' || !('type' in message)) return undefined;
    const candidate = message as Partial<ReminderMessage>;

    if (
      candidate.type === 'DISMISS_RESEARCH_PAGE_PROMPT' &&
      typeof candidate.pageUrl === 'string'
    ) {
      const senderUrl = normaliseReminderPageUrl(sender.tab?.url ?? '');
      const requestedUrl = normaliseReminderPageUrl(candidate.pageUrl);
      if (senderUrl && requestedUrl && senderUrl === requestedUrl) {
        return dismissResearchPage(requestedUrl);
      }
      return undefined;
    }

    if (
      candidate.type === 'BLOCK_RESEARCH_REMINDERS_FOR_HOST' &&
      typeof candidate.pageUrl === 'string'
    ) {
      const senderHost = reminderHost(sender.tab?.url ?? '');
      const requestedHost = reminderHost(candidate.pageUrl);
      if (senderHost && requestedHost && senderHost === requestedHost) {
        return blockReminderHost(candidate.pageUrl);
      }
      return undefined;
    }

    if (candidate.type === 'OPEN_RESEARCH_PDF' && typeof candidate.source === 'string') {
      let source: URL;
      try {
        source = new URL(candidate.source);
      } catch {
        return undefined;
      }
      if (source.protocol !== 'http:' && source.protocol !== 'https:') return undefined;
      return browser.tabs.create({
        url: viewerUrl(source.href, 'academic-page'),
        ...(sender.tab?.index === undefined ? {} : { index: sender.tab.index + 1 }),
      });
    }

    return undefined;
  });

  browser.action.onClicked.addListener(async (tab) => {
    const source = tab.url;
    let target = viewerUrl();

    if (source) {
      try {
        const parsed = new URL(source);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          const origin = `${parsed.protocol}//${parsed.host}/*`;
          const granted = await browser.permissions.request({ origins: [origin] });
          if (granted) target = viewerUrl(parsed.href);
        }
      } catch {
        // Unsupported pages still open the viewer so the user can choose a local PDF.
      }
    }

    await browser.tabs.create({ url: target, index: tab.index + 1 });
  });
});
