import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { normalizeText } from '@research-skimmer/shared';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const arguments_ = process.argv.slice(2);
if (arguments_[0] === '--') arguments_.shift();
if (arguments_.length === 0) throw new Error('Usage: benchmark:inspect -- <paper-id> [...]');
const cacheDirectory = resolve('../../benchmark/cache');
const pageLimit = 2;

for (const paperId of arguments_) {
  const bytes = new Uint8Array(await readFile(resolve(cacheDirectory, `${paperId}.pdf`)));
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  try {
    const document = await task.promise;
    process.stdout.write(`\n===== ${paperId} (${document.numPages} pages) =====\n`);
    for (
      let pageNumber = 1;
      pageNumber <= Math.min(pageLimit, document.numPages);
      pageNumber += 1
    ) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = normalizeText(
        content.items
          .map((item) =>
            item && typeof item === 'object' && 'str' in item ? String(item.str) : '',
          )
          .join(' '),
      );
      process.stdout.write(`\n--- PDF page ${pageNumber} ---\n${text}\n`);
    }
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
