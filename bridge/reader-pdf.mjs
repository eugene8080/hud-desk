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
import { MAX_CONTENTS, MAX_LINKS, pdfHeadingStructure } from './reader-structure.mjs';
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

export class PdfError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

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

const CJK = /[⺀-鿿가-힯豈-﫿＀-￯]/;

// Text items of one page grouped into lines. pdf.js gives items in content order with their
// position (transform[4], transform[5]; y grows upwards), width, height (about the font size) and
// hasEOL where the PDF itself ends a line.
export function pageLines(items) {
  const lines = [];
  let line = null;
  const finish = () => { if (line) lines.push(line); line = null; };
  for (const item of items) {
    if (typeof item?.str !== 'string') continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const size = item.height || Math.hypot(item.transform?.[2] ?? 0, item.transform?.[3] ?? 0) || 10;
    if (!item.str) { if (item.hasEOL) finish(); continue; }
    if (line && Math.abs(line.y - y) > Math.max(line.size, size) * 0.5) finish();
    if (!line) line = { y, x, size, text: '', end: x, chars: 0 };
    else if (x - line.end > size * 0.15 && !/\s$/.test(line.text) && !/^\s/.test(item.str)) line.text += ' ';
    line.text += item.str;
    line.end = x + (item.width || 0);
    line.size = Math.max(line.size, size);
    if (item.hasEOL) finish();
  }
  finish();
  return lines.map(entry => ({ ...entry, text: entry.text.replace(/\s+/g, ' ').trim() })).filter(entry => entry.text);
}

const BULLET = /^(?:[•◦▪▫‣∙●○■□–—-]|\d{1,3}[.)]|[a-z][.)])\s+/;
const PAGE_NUMBER = /^(?:page\s+)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$/i;

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
}

function joinLines(previous, next) {
  if (previous.endsWith('­')) return previous.slice(0, -1) + next;
  // A line-end hyphen before a lower-case letter: keep the hyphen, drop the space ('well-known').
  if (/[A-Za-z]-$/.test(previous) && /^[a-z]/.test(next)) return previous + next;
  if (CJK.test(previous.at(-1)) && CJK.test(next[0])) return previous + next;
  return `${previous} ${next}`;
}

// Lines of every page to Markdown blocks: paragraphs from the vertical gaps, headings from a font
// clearly larger than the body text, list items from bullet or number markers.
export function linesToMarkdown(pages, pageStarts = []) {
  const all = pages.flat();
  // Body size: the font size that carries the most characters.
  const weight = new Map();
  for (const line of all) {
    const size = Math.round(line.size * 2) / 2;
    weight.set(size, (weight.get(size) ?? 0) + line.text.length);
  }
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  const gaps = [];
  for (const lines of pages) {
    for (let i = 1; i < lines.length; i++) {
      const gap = lines[i - 1].y - lines[i].y;
      if (gap > 0 && gap < body * 3 && Math.abs(lines[i].size - body) < body * 0.1) gaps.push(gap);
    }
  }
  // The usual line spacing: a low percentile, so that paragraph gaps do not pull it up.
  const leading = percentile(gaps, 0.3) || body * 1.2;
  const pageBlocks = [];
  for (const lines of pages) {
    const blocks = [];
    pageBlocks.push(blocks);
    let block = null;
    lines.forEach((line, index) => {
      // Page numbers and 'Page 3 of 9' at the top or bottom of a page are dropped.
      if ((index === 0 || index === lines.length - 1) && PAGE_NUMBER.test(line.text)) return;
      const heading = line.size >= body * 1.2 && line.text.length <= 150 ? (line.size >= body * 1.6 ? 1 : 2) : 0;
      const previous = index > 0 ? lines[index - 1] : null;
      const gap = previous ? previous.y - line.y : Infinity;
      const broken = !previous || gap < 0 || gap > Math.max(leading * 1.3, line.size * 1.3) ||
        Math.abs(previous.size - line.size) > body * 0.1;
      if (heading) {
        if (block?.heading === heading && !broken) block.text = joinLines(block.text, line.text);
        else blocks.push(block = { heading, text: line.text });
        return;
      }
      const bullet = BULLET.exec(line.text);
      if (bullet) {
        blocks.push(block = { item: true, text: `${/\d|^[a-z]/.test(bullet[0]) ? bullet[0].trim() : '-'} ${line.text.slice(bullet[0].length)}` });
        return;
      }
      if (block && !block.heading && !broken) block.text = joinLines(block.text, line.text);
      else blocks.push(block = { text: line.text });
    });
  }
  let markdown = '';
  for (const blocks of pageBlocks) {
    if (markdown && blocks.length) markdown += '\n\n';
    pageStarts.push(markdown.length);
    blocks.forEach((block, index) => {
      const text = block.heading ? `${'#'.repeat(block.heading)} ${block.text}` : block.text;
      const separator = index === 0 ? '' : block.item && blocks[index - 1].item ? '\n' : '\n\n';
      markdown += separator + text;
    });
  }
  return markdown ? `${markdown}\n` : '';
}

function usableTitle(value) {
  const title = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!title || title.length > 200 || /^(?:untitled|microsoft (?:word|powerpoint) - .*|.*\.(?:docx?|pptx?|pdf|indd|txt))$/i.test(title)) return '';
  return title;
}

async function pdfNavigation(doc, starts, annotations) {
  const contents = [], links = [], resolved = new Map();
  const resolve = async dest => {
    if (typeof dest === 'string') {
      if (!resolved.has(dest)) resolved.set(dest, doc.getDestination(dest).then(resolve, () => undefined));
      return resolved.get(dest);
    }
    if (!Array.isArray(dest)) return undefined;
    const ref = dest[0];
    const index = Number.isInteger(ref) ? ref : ref && await doc.getPageIndex(ref).catch(() => undefined);
    return starts[index];
  };
  const roots = await doc.getOutline().catch(() => null);
  const stack = (roots ?? []).slice(0, MAX_CONTENTS).reverse().map(node => ({ node, level: 1 }));
  for (let seen = 0; stack.length && seen < MAX_CONTENTS; seen++) {
    const { node, level } = stack.pop();
    const offset = await resolve(node.dest);
    const title = String(node.title ?? '').replace(/\s+/gu, ' ').trim().slice(0, 200);
    if (offset !== undefined && title) contents.push({ title, level, offset });
    for (const item of (node.items ?? []).slice(0, MAX_CONTENTS - stack.length).reverse()) stack.push({ node: item, level: level + 1 });
  }
  for (const { number, dest, title } of annotations) {
    const target = await resolve(dest);
    if (target !== undefined) links.push({ offset: starts[number - 1], target, ...(title && { title }) });
  }
  return { pages: starts, contents, links };
}

async function pageLinks(page, number, annotations) {
  if (annotations.length >= MAX_LINKS) return;
  const links = await page.getAnnotations().catch(() => []);
  for (const link of links) {
    if (link.subtype !== 'Link' || !link.dest) continue;
    annotations.push({ number, dest: link.dest, title: String(link.contentsObj?.str ?? '').trim().slice(0, 200) });
    if (annotations.length >= MAX_LINKS) break;
  }
}

// The text layer as Markdown. Throws PdfError('scanned PDF: no text layer') when the pages carry
// (almost) no text: a scan, or a PDF of pictures.
export async function pdfToMarkdown(bytes) {
  const { task, doc } = await openPdf(bytes);
  try {
    const meta = await doc.getMetadata().catch(() => null);
    const pages = [];
    const annotations = [];
    let characters = 0;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      const lines = pageLines(content.items);
      for (const line of lines) characters += line.text.replace(/\s/g, '').length;
      pages.push(lines);
      await pageLinks(page, number, annotations);
      page.cleanup();
    }
    // A scan has no text, or only a stamp or page numbers on some pages: under 8 characters a page
    // on average. A sparse real PDF (a title slide) still has more than that on most pages.
    if (characters < 10 || characters / doc.numPages < 8) throw new PdfError('scanned PDF: no text layer');
    const starts = [];
    const markdown = linesToMarkdown(pages, starts);
    const heading = /^#{1,2} (.+)$/m.exec(markdown)?.[1];
    return { markdown, title: usableTitle(meta?.info?.Title) || usableTitle(heading) || '', pages: doc.numPages,
      ...await pdfContents(doc, starts, annotations, markdown, 'text', index => pages[index]) };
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
