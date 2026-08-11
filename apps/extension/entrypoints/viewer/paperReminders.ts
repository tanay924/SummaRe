export const PAPER_REMINDERS_ENABLED_KEY = 'paper-reminders-enabled-v1';
export const DISMISSED_PAPER_FINGERPRINTS_KEY = 'dismissed-paper-reminders-v1';
export const DISMISSED_RESEARCH_PAGES_KEY = 'dismissed-research-page-reminders-v1';
export const BLOCKED_REMINDER_HOSTS_KEY = 'blocked-paper-reminder-hosts-v1';
export const PAPER_REMINDER_ORIGINS = ['http://*/*', 'https://*/*'] as const;

const ACADEMIC_HOSTS = [
  'aclanthology.org',
  'arxiv.org',
  'biorxiv.org',
  'bmj.com',
  'cell.com',
  'dl.acm.org',
  'frontiersin.org',
  'ieeexplore.ieee.org',
  'jmlr.org',
  'journals.plos.org',
  'link.springer.com',
  'medrxiv.org',
  'nature.com',
  'ncbi.nlm.nih.gov',
  'nejm.org',
  'openaccess.thecvf.com',
  'openreview.net',
  'oup.com',
  'papers.nips.cc',
  'proceedings.mlr.press',
  'proceedings.neurips.cc',
  'pubmed.ncbi.nlm.nih.gov',
  'researchgate.net',
  'science.org',
  'sciencedirect.com',
  'semanticscholar.org',
  'springer.com',
  'tandfonline.com',
  'usenix.org',
  'wiley.com',
] as const;

function isAcademicHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host.endsWith('.edu') ||
    host.endsWith('.ac.uk') ||
    host.endsWith('.edu.au') ||
    host.endsWith('.ac.nz') ||
    ACADEMIC_HOSTS.some((candidate) => host === candidate || host.endsWith(`.${candidate}`))
  );
}

function isPdfRoute(url: URL): boolean {
  const path = decodeURIComponent(url.pathname).toLowerCase();
  return (
    path.endsWith('.pdf') ||
    /(?:^|\/)pdf(?:\/|$)/.test(path) ||
    /(?:^|[?&])(?:format|type)=pdf(?:&|$)/i.test(url.search) ||
    [...url.searchParams.values()].some((value) => value.toLowerCase().endsWith('.pdf'))
  );
}

export function isLikelyResearchPdfUrl(input: string): boolean {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (!isPdfRoute(url)) return false;
  if (isAcademicHost(url.hostname)) return true;

  const path = decodeURIComponent(url.pathname).toLowerCase();
  return /(?:paper|papers|article|articles|preprint|manuscript|proceedings|research|study)/.test(
    path,
  );
}

export function isLikelyAcademicPageUrl(input: string): boolean {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (isPdfRoute(url)) return false;
  if (isAcademicHost(url.hostname)) return true;

  const path = decodeURIComponent(url.pathname).toLowerCase();
  return /\/(?:doi|paper|papers|article|articles|preprint|publication|publications|research)\//.test(
    path,
  );
}

export function normaliseReminderPageUrl(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

export function reminderHost(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
}
