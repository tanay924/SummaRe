import { access, cp, mkdir } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';

async function copyDirectory(sourceUrl, destinationUrl) {
  const source = fileURLToPath(sourceUrl);
  const destination = fileURLToPath(destinationUrl);
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true, force: true });
}

for (const directory of ['standard_fonts', 'wasm']) {
  await copyDirectory(
    new URL(`../node_modules/pdfjs-dist/${directory}/`, import.meta.url),
    new URL(`../public/${directory}/`, import.meta.url),
  );
}

const tesseractDestination = new URL('../public/tesseract/', import.meta.url);
await mkdir(fileURLToPath(tesseractDestination), { recursive: true });

const tesseractFiles = [
  ['../node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  [
    '../node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
    'tesseract-core-simd-lstm.wasm.js',
  ],
  [
    '../node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
    'eng.traineddata.gz',
  ],
  ['../node_modules/tesseract.js/LICENSE.md', 'LICENSE-tesseract-js.txt'],
  ['../node_modules/tesseract.js-core/LICENSE', 'LICENSE-tesseract-core.txt'],
];

for (const [source, destination] of tesseractFiles) {
  await cp(
    fileURLToPath(new URL(source, import.meta.url)),
    fileURLToPath(new URL(destination, tesseractDestination)),
    { force: true },
  );
}

for (const requiredFont of ['FoxitSerif.pfb', 'FoxitSerifBold.pfb', 'FoxitSerifItalic.pfb']) {
  await access(new URL(`../public/standard_fonts/${requiredFont}`, import.meta.url));
}

for (const requiredDecoder of ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm']) {
  await access(new URL(`../public/wasm/${requiredDecoder}`, import.meta.url));
}

for (const requiredOcrAsset of [
  'worker.min.js',
  'tesseract-core-simd-lstm.wasm.js',
  'eng.traineddata.gz',
]) {
  await access(new URL(`../public/tesseract/${requiredOcrAsset}`, import.meta.url));
}
