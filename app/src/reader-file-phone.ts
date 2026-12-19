// Open a file on the phone with no PC (Eugene, 2026-12-19, added to worker reader-paste: "Open a PDF from the phone", no
// PC; docs/reader.md 'Open a file without the PC'). The Save from Chrome card's 'Open a file' button: a PDF with a text
// layer (a page printed to PDF from Chrome, a report), a text, Markdown or HTML file. The phone reads it itself:
//  - PDF: pdf.js, loaded only when a PDF is opened (a separate chunk: the app's start does not load it), and the SAME
//    text-layer code as the bridge (reader-pdf-core.mjs: lines, paragraphs, headings, page starts, the outline). A PDF
//    with no text layer (a scan) is refused: OCR needs the PC.
//  - Text and Markdown: as they are. HTML: Readability, as a pasted page.
// The document is saved as a phone-only copy (reader-paste.ts savePasted); a PDF keeps its original bytes on the phone so
// the upload sends the PDF itself to the PC (POST /api/reader/upload), where Marker or OCR can do better than the phone.
import { normalizePasted, phoneCopyId, savePasted, clipToDoc, type PastedDoc } from './reader-paste';
import { pdfNavigation, pdfTextLayer, PdfError } from './reader-pdf-core.mjs';
import { markdownStructure } from './reader-structure-core.mjs';
import { titleFromText } from './reader-markdown-core.mjs';
import type { OfflineStore } from './offline-store';
import type { ReaderStructure } from './api';

// The largest file the phone reads (bytes). A PDF's text is a small part of it, but pdf.js holds the whole file in memory,
// and the original is kept on the phone until the PC takes it (base64: a third more).
export const PHONE_FILE_MAX_BYTES = 20 * 1024 * 1024;
export const PHONE_FILE_ACCEPT = '.pdf,.txt,.md,.markdown,.html,.htm,application/pdf,text/plain,text/markdown,text/html';

export type FileError = 'file-kind' | 'file-too-large' | 'file-empty' | 'file-no-text' | 'file-password' | 'file-unreadable' | 'no-article' | 'no-space' | 'no-store';
export type FileResult = { ok: true; id: string; title: string; replaced: boolean; pages?: number } | { ok: false; reason: FileError };
export type PhoneFile = { name: string; size: number; type?: string; arrayBuffer(): Promise<ArrayBuffer> };

// The part of pdf.js the phone uses (pdfjs-dist getDocument); reader-pdf-load.ts gives the real one, a test its own.
export type PdfJs = { getDocument(options: Record<string, unknown>): { promise: Promise<unknown>; destroy(): Promise<void> } };
export type PdfLoader = () => Promise<PdfJs>;

const kindOf = (file: PhoneFile, bytes: Uint8Array): 'pdf' | 'markdown' | 'text' | 'html' | null => {
  const name = file.name.toLowerCase();
  if (bytes.length >= 5 && String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-') return 'pdf';
  if (/\.pdf$/.test(name) || file.type === 'application/pdf') return 'pdf';
  if (/\.(md|markdown)$/.test(name) || file.type === 'text/markdown') return 'markdown';
  if (/\.html?$/.test(name) || file.type === 'text/html') return 'html';
  if (/\.txt$/.test(name) || file.type === 'text/plain') return 'text';
  return null;
};
// UTF-8 (a byte-order mark dropped), else Windows-1252: every byte decodes (bridge/reader-markdown.mjs decodeText).
export function decodeFileText(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) bytes = bytes.subarray(3);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
const baseName = (name: string) => name.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
const titleOfName = (name: string) => baseName(name).replace(/\.(pdf|txt|md|markdown|html?)$/i, '').trim();

// Base64 of bytes, in pieces (String.fromCharCode of a whole PDF would overflow the call stack).
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}
export function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

type FileDoc = PastedDoc & { kind: 'article' | 'text' | 'markdown' | 'pdf'; engine: 'text' | 'plain' | 'readability'; pages?: number; original?: { name: string; base64: string } };

// A PDF's text layer and structure, read with pdf.js on the phone.
export async function pdfToDoc(bytes: Uint8Array, name: string, load: PdfLoader, progress?: (done: number, total: number) => void): Promise<FileDoc | { error: FileError }> {
  let pdfjs: PdfJs;
  try { pdfjs = await load(); } catch { return { error: 'file-unreadable' }; }
  // No eval of PDF-supplied code, no system fonts, no font faces in the page; pdf.js takes ownership of its copy.
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0, stopAtErrors: false });
  try {
    let doc: unknown;
    try { doc = await task.promise; }
    catch (error) { return { error: (error as Error)?.name === 'PasswordException' ? 'file-password' : 'file-unreadable' }; }
    let layer: Awaited<ReturnType<typeof pdfTextLayer>>;
    try { layer = await pdfTextLayer(doc, progress); }
    catch (error) { return { error: error instanceof PdfError && /no text layer/.test(error.code) ? 'file-no-text' : 'file-unreadable' }; }
    const nav = await pdfNavigation(doc, layer.starts, layer.annotations).catch(() => null);
    const headings = markdownStructure(layer.markdown);
    // Contents: the PDF's outline where it has one, else the headings the text layer found.
    const structure: ReaderStructure = nav?.contents.length
      ? { pages: layer.starts, contents: nav.contents, contentsSource: 'outline', links: nav.links }
      : { pages: layer.starts, contents: headings.contents, links: nav?.links.length ? nav.links : headings.links };
    const title = layer.title || titleOfName(name) || 'PDF';
    return { id: '', title, text: layer.markdown, structure, kind: 'pdf', engine: 'text', host: '', pages: layer.pages,
      original: { name: baseName(name) || 'document.pdf', base64: toBase64(bytes) } };
  } finally {
    await task.destroy().catch(() => undefined);
  }
}

// A file to a phone copy: read, convert, save. No network.
export async function openFileIntoStore(file: PhoneFile, store: OfflineStore | null, load: PdfLoader,
  { now = Date.now(), progress }: { now?: number; progress?: (done: number, total: number) => void } = {}): Promise<FileResult> {
  if (!store) return { ok: false, reason: 'no-store' };
  if (!(file.size > 0)) return { ok: false, reason: 'file-empty' };
  if (file.size > PHONE_FILE_MAX_BYTES) return { ok: false, reason: 'file-too-large' };
  let bytes: Uint8Array;
  try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { return { ok: false, reason: 'file-unreadable' }; }
  if (!bytes.length) return { ok: false, reason: 'file-empty' };
  if (bytes.length > PHONE_FILE_MAX_BYTES) return { ok: false, reason: 'file-too-large' };
  const kind = kindOf(file, bytes);
  if (!kind) return { ok: false, reason: 'file-kind' };
  let doc: FileDoc;
  if (kind === 'pdf') {
    const read = await pdfToDoc(bytes, file.name, load, progress);
    if ('error' in read) return { ok: false, reason: read.error };
    // The same file again is the same copy: the id comes from its bytes (a digest of the base64 text).
    doc = { ...read, id: phoneCopyId(`pdf\n${read.original!.base64.length}\n${read.original!.base64}`) };
  } else if (kind === 'html') {
    const page = clipToDoc({ kind: 'page', url: 'https://file.invalid/', title: titleOfName(file.name), html: decodeFileText(bytes) });
    if ('error' in page) return { ok: false, reason: 'no-article' };
    // A saved page has no address of its own here: it is a text document titled by its page.
    doc = { ...page, id: phoneCopyId(`file\n${page.text}`), kind: 'text', engine: 'readability', url: undefined, host: '' };
  } else {
    const text = normalizePasted(decodeFileText(bytes));
    if (!text.trim()) return { ok: false, reason: 'file-empty' };
    doc = { id: phoneCopyId(`file\n${text}`), title: titleOfName(file.name) || titleFromText(text), text, structure: markdownStructure(text),
      kind: kind === 'markdown' ? 'markdown' : 'text', engine: 'plain', host: '' };
  }
  const saved = await savePasted(store, doc, now);
  if (saved === 'too-large') return { ok: false, reason: 'no-space' };
  if (saved === 'empty') return { ok: false, reason: 'file-empty' };
  if (doc.original) await store.setFile(doc.id, doc.original.name, doc.original.base64);
  return { ok: true, id: doc.id, title: doc.title, replaced: saved === 'replaced', ...(doc.pages && { pages: doc.pages }) };
}
