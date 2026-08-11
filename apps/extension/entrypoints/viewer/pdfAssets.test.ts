import { describe, expect, it } from 'vitest';
import { standardFontDataUrl, tesseractAssetUrls, wasmUrl } from './pdfAssets';

describe('PDF.js asset locations', () => {
  it('resolves standard fonts from the installed extension root', () => {
    expect(
      standardFontDataUrl(
        'chrome-extension://extension-id/viewer.html?source=https%3A%2F%2Fexample.com%2Fpaper.pdf',
      ),
    ).toBe('chrome-extension://extension-id/standard_fonts/');
  });

  it('also works in the local production preview', () => {
    expect(standardFontDataUrl('http://127.0.0.1:3000/viewer.html')).toBe(
      'http://127.0.0.1:3000/standard_fonts/',
    );
  });

  it('resolves PDF decoder WASM from the installed extension root', () => {
    expect(
      wasmUrl(
        'chrome-extension://extension-id/viewer.html?source=https%3A%2F%2Fexample.com%2Fpaper.pdf',
      ),
    ).toBe('chrome-extension://extension-id/wasm/');
  });

  it('resolves PDF decoder WASM in the local production preview', () => {
    expect(wasmUrl('http://127.0.0.1:3000/viewer.html')).toBe('http://127.0.0.1:3000/wasm/');
  });

  it('resolves every local OCR asset from the extension root', () => {
    expect(tesseractAssetUrls('chrome-extension://extension-id/viewer.html')).toEqual({
      workerPath: 'chrome-extension://extension-id/tesseract/worker.min.js',
      corePath: 'chrome-extension://extension-id/tesseract/tesseract-core-simd-lstm.wasm.js',
      langPath: 'chrome-extension://extension-id/tesseract/',
    });
  });

  it('resolves local OCR assets in the web preview', () => {
    expect(tesseractAssetUrls('http://127.0.0.1:3000/viewer.html').langPath).toBe(
      'http://127.0.0.1:3000/tesseract/',
    );
  });
});
