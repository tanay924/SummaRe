export function standardFontDataUrl(documentUrl: string): string {
  return new URL('standard_fonts/', documentUrl).href;
}

export function wasmUrl(documentUrl: string): string {
  return new URL('wasm/', documentUrl).href;
}

export type TesseractAssetUrls = {
  workerPath: string;
  corePath: string;
  langPath: string;
};

export function tesseractAssetUrls(documentUrl: string): TesseractAssetUrls {
  const root = new URL('tesseract/', documentUrl);
  return {
    workerPath: new URL('worker.min.js', root).href,
    corePath: new URL('tesseract-core-simd-lstm.wasm.js', root).href,
    langPath: root.href,
  };
}
