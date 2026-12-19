// HUD Desk Reader (2026-11-30): a PDF's own text layer as Markdown, and page pictures for Codex.
// Engine choice for the text layer: Mozilla pdf.js (pdfjs-dist) in Node. It is a plain npm package
// with no native part for text, so it works the same on Windows and macOS with nothing else to
// install; Poppler's pdftotext would need a separate install on Windows. pdf.js also draws pages
// (through the optional @napi-rs/canvas package, which npm installs with prebuilt binaries for
// Windows x64/arm64 and macOS), which gives Codex page pictures without Poppler's pdftoppm.
// These functions run inside a worker thread (bridge/reader-worker.mjs), so a large PDF never
// blocks the bridge's answers to the glasses.
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { MAX_LINKS, pdfHeadingStructure } from './reader-structure.mjs';
import { linesToMarkdown, pageLines, pageLinks, pdfNavigation, pdfTextLayer, PdfError } from '../app/src/reader-pdf-core.mjs';
import { CONTENTS_PAGES, printedContents, printedContentsFromMarkdown } from './reader-pdf-contents.mjs';

const require = createRequire(import.meta.url);
// pdf.js reads its CMaps (needed for Chinese, Japanese and Korean text in CID fonts) and the 14
// standard fonts with fs.readFile in Node. The option must be a folder path ending in '/'.
const PDFJS_DIR = dirname(require.resolve('pdfjs-dist/package.json')).replaceAll('\\', '/');
const PDF_OPTIONS = {
  cMapUrl: `${PDFJS_DIR}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${PDFJS_DIR}/standard_fonts/`,
  wasmUrl: `${PDFJS_DIR}/wasm/`, iccUrl: `${PDFJS_DIR}/iccs/`,
  // No eval of PDF-supplied code paths, no system font lookups, no font loading into a page.
  isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0, stopAtErrors: false,
};

async function openPdf(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // pdf.js takes ownership of the array it is given: hand it a copy.
  const task = pdfjs.getDocument({ ...PDF_OPTIONS, data: new Uint8Array(bytes) });
  try {
    return { task, doc: await task.promise };
  } catch (error) {
    await task.destroy().catch(() => {});
    // Error messages from pdf.js are replaced by fixed reasons: logs and the library never carry
    // anything that came out of the document.
    if (error?.name === 'PasswordException') throw new PdfError('password-protected PDF');
    throw new PdfError('not a readable PDF');
  }
}

// The text-layer helpers moved to app/src/reader-pdf-core.mjs on 2026-12-19 (the phone app reads PDFs with them too).
export { linesToMarkdown, pageLines, PdfError };

// The text layer as Markdown. Throws PdfError('scanned PDF: no text layer') when the pages carry
// (almost) no text: a scan, or a PDF of pictures.
export async function pdfToMarkdown(bytes) {
  const { task, doc } = await openPdf(bytes);
  try {
    const { markdown, title, pages, starts, annotations, lines } = await pdfTextLayer(doc);
    return { markdown, title, pages,
      ...await pdfContents(doc, starts, annotations, markdown, 'text', index => lines[index]) };
  } finally {
    await task.destroy().catch(() => {});
  }
}

async function pdfContents(doc, starts, annotations, markdown, engine, sourceLines) {
  const raw = await pdfNavigation(doc, starts, annotations);
  if (raw.contents.length) return { structure: { ...raw, contentsSource: 'outline' } };
  const front = [];
  for (let i = 0; i < Math.min(CONTENTS_PAGES, doc.numPages); i++) front.push(await sourceLines(i));
  const printed = await printedContents(front, doc.numPages, sourceLines, markdown, starts);
  const ocr = engine === 'marker' && !printed.contents.length ? await printedContentsFromMarkdown(markdown, starts) : null;
  const contents = ocr?.contents ?? printed.contents;
  if (contents.length) return { structure: { ...raw, contents, contentsSource: 'printed' } };
  return { structure: pdfHeadingStructure(markdown, engine, raw), printedOffsetUnresolved: printed.unresolved || !!ocr?.unresolved };
}

export async function pdfStructure(bytes, starts, markdown, engine) {
  const { task, doc } = await openPdf(bytes);
  try {
    if (starts.length !== doc.numPages) return null;
    const annotations = [];
    for (let number = 1; number <= doc.numPages && annotations.length < MAX_LINKS; number++) {
      const page = await doc.getPage(number);
      await pageLinks(page, number, annotations);
      page.cleanup();
    }
    const sourceLines = async index => {
      const page = await doc.getPage(index + 1);
      try { return pageLines((await page.getTextContent()).items); }
      finally { page.cleanup(); }
    };
    return await pdfContents(doc, starts, annotations, markdown, engine, sourceLines);
  } finally { await task.destroy().catch(() => {}); }
}

export async function pdfPageCount(bytes) {
  const { task, doc } = await openPdf(bytes);
  try { return doc.numPages; } finally { await task.destroy().catch(() => {}); }
}

// PNG pictures of pages from..to (1-based, inclusive), at most 2000 pixels on the long side.
// Throws PdfError('no page renderer') when @napi-rs/canvas is not installed.
export async function renderPdfPages(bytes, { from = 1, to = Infinity, scale = 2, maxSide = 2000 } = {}) {
  let canvasModule;
  try { canvasModule = require('@napi-rs/canvas'); } catch { throw new PdfError('no page renderer'); }
  const { task, doc } = await openPdf(bytes);
  try {
    const pictures = [];
    const last = Math.min(doc.numPages, to);
    for (let number = Math.max(1, from); number <= last; number++) {
      const page = await doc.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(scale, maxSide / Math.max(base.width, base.height)) });
      const canvas = canvasModule.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const context = canvas.getContext('2d');
      // White paper under the page: a PDF page with no background would come out transparent.
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      pictures.push({ page: number, png: new Uint8Array(canvas.toBuffer('image/png')) });
      page.cleanup();
    }
    return { pictures, pages: doc.numPages };
  } finally {
    await task.destroy().catch(() => {});
  }
}
