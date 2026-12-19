// HUD Desk Reader (2026-11-30): web pages to Markdown, and text bytes to strings.
// The conversion itself lives in app/src/reader-markdown-core.mjs since 2026-12-19 (worker reader-paste): the phone app
// runs the same code on a page pasted with no PC. This file gives it the bridge's DOM (linkedom) and keeps the
// bridge's own API, plus the byte decoding that needs Node.
import { createRequire } from 'node:module';
import { useDom } from '../app/src/reader-markdown-core.mjs';

export * from '../app/src/reader-markdown-core.mjs';

const require = createRequire(import.meta.url);
// @mozilla/readability is CommonJS; linkedom is a small DOM for Node that Readability can walk.
const { Readability } = require('@mozilla/readability');
const { parseHTML } = require('linkedom');
// linkedom's document.toString() is the whole page (doctype included): the second reading of a page with a sign-up box.
useDom({ parse: html => parseHTML(html).document, serialize: document => document.toString(), Readability });

// ---- Text decoding -------------------------------------------------------------------------------

function decoder(label) {
  try { return new TextDecoder(label); } catch { return null; }
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// A text or Markdown file. A byte-order mark wins; else strict UTF-8; else Windows-1252, the usual
// encoding of old Windows text files (every byte decodes, so this never fails).
export function decodeText(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data.subarray(2));
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data.subarray(2));
  try { return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(data)); }
  catch { return new TextDecoder('windows-1252').decode(data); }
}

// A web page: the charset from the Content-Type header, else a byte-order mark, else a <meta> tag in
// the first 4 KB, else UTF-8 (the HTML standard's default for pages without a declaration).
export function decodeHtml(bytes, contentType = '') {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) return new TextDecoder('utf-8').decode(data.subarray(3));
  if ((data[0] === 0xff && data[1] === 0xfe) || (data[0] === 0xfe && data[1] === 0xff)) return decodeText(data);
  const head = Buffer.from(data.subarray(0, 4096)).toString('latin1');
  const label = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head)?.[1];
  return (label && decoder(label) || new TextDecoder('utf-8')).decode(data);
}

