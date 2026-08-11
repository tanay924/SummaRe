import { describe, expect, it } from 'vitest';
import {
  isLikelyAcademicPageUrl,
  isLikelyResearchPdfUrl,
  normaliseReminderPageUrl,
  reminderHost,
} from './paperReminders';

describe('research paper URL detection', () => {
  it('detects the NeurIPS PDF used by the viewer workflow', () => {
    expect(
      isLikelyResearchPdfUrl(
        'https://proceedings.neurips.cc/paper_files/paper/2012/file/example-Paper.pdf',
      ),
    ).toBe(true);
  });

  it('detects academic PDF routes that do not end in .pdf', () => {
    expect(isLikelyResearchPdfUrl('https://arxiv.org/pdf/1706.03762')).toBe(true);
    expect(isLikelyResearchPdfUrl('https://openreview.net/pdf?id=example')).toBe(true);
  });

  it('does not take over unrelated PDFs', () => {
    expect(isLikelyResearchPdfUrl('https://shop.example.com/invoices/order-123.pdf')).toBe(false);
    expect(isLikelyResearchPdfUrl('https://example.com/manual.pdf')).toBe(false);
  });

  it('recognises likely academic landing pages without treating PDFs as HTML pages', () => {
    expect(isLikelyAcademicPageUrl('https://arxiv.org/abs/1706.03762')).toBe(true);
    expect(isLikelyAcademicPageUrl('https://example.com/articles/reliable-study')).toBe(true);
    expect(isLikelyAcademicPageUrl('https://arxiv.org/paper.pdf')).toBe(false);
    expect(isLikelyAcademicPageUrl('https://example.com/products/laptop')).toBe(false);
  });

  it('normalises page URLs before recording dismissals', () => {
    expect(normaliseReminderPageUrl('https://example.com/paper?id=1#results')).toBe(
      'https://example.com/paper?id=1',
    );
    expect(normaliseReminderPageUrl('chrome://extensions')).toBeNull();
  });

  it('extracts only safe web hosts for site-level reminder controls', () => {
    expect(reminderHost('https://Proceedings.NeurIPS.cc/paper.pdf')).toBe('proceedings.neurips.cc');
    expect(reminderHost('chrome://extensions')).toBeNull();
  });
});
