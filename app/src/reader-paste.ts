// Save articles on the phone with no PC (Eugene, 2026-12-19: "Build step 1", docs/reader-no-pc.md option a; docs/reader.md
// 'Save from Chrome without the PC'). Two steps, nothing leaves the phone:
//  1. Phone Chrome, on the article: the 'Save to HUD Desk' bookmark copies the page (cleaned like the Send bookmark: no
//     scripts, styles or media; JSON-LD kept) to the clipboard in the HUDDESK1 format below, and says so on the page.
//  2. HUD Desk > Reader > Paste article: the phone reads the clipboard (or a paste box where the WebView refuses that),
//     checks the format, cleans the page with the SAME code the bridge uses (reader-markdown-core.mjs: Readability, the
//     Markdown blocks, snapshots, sign-up boxes) and saves it in the phone copy (offline-store.ts) as a phone-only copy.
// When the bridge answers again, offline-sync.ts uploads the phone-only copies (POST /api/reader/phone-copy) and the copy
// takes the PC document's id.
//
// This module has no UI and no network: phone-paste.ts is the card, main.ts wires the store and the upload.
import { Readability } from '@mozilla/readability';
import { hostOf, pageArticle, titleFromText, useDom } from './reader-markdown-core.mjs';
import { markdownStructure } from './reader-structure-core.mjs';
import type { ReaderStructure } from './api';
import type { OfflineStore, SaveResult } from './offline-store';

// ---- The tier switch (Eugene, 2026-12-19: "Tier undecided (free vs HUD Desk+)") ----
// ONE named switch. 'free': every HUD Desk build offers Save from Chrome. 'plus': only the HUD Desk+ build does (vite
// --mode plus sets __PLUS_BUILD__, the supporters' beta, scripts/plus-release.mjs). To flip it, change this one line;
// docs/reader.md 'Save from Chrome without the PC' says the same. No payment UI is involved.
export type PhoneSaveTier = 'free' | 'plus';
export const READER_PHONE_SAVE_TIER: PhoneSaveTier = 'free';
export const phoneSaveOffered = (plusBuild: boolean, tier: PhoneSaveTier = READER_PHONE_SAVE_TIER) => tier === 'free' || plusBuild;

// ---- The clipboard format, version 1 ----
// Line 1: exactly 'HUDDESK1'. Line 2: one JSON object { "url": the page's https address, "title": the page's title,
// "len": the HTML's length in UTF-16 code units }. From line 3 to the end: the cleaned HTML, as it is (no escaping, so the
// clipboard holds about the page's own size). 'len' catches a copy the clipboard cut short. A later version changes the
// digit; this phone then says 'update HUD Desk' instead of guessing.
export const CLIP_MAGIC = 'HUDDESK';
export const CLIP_VERSION = 1;
// The HTML the bookmark puts on the clipboard. Android passes the clipboard through a Binder buffer of 1 MB shared by the
// process (TransactionTooLargeException), and a Java string is UTF-16 (2 bytes a character), so 300,000 characters keeps a
// copy well under it. Pages larger than that are cut to their <article> / <main> element first.
export const CLIP_MAX_HTML_CHARS = 300_000;
// Pasted plain text: the bridge's limit for pasted text (bridge/reader.mjs MAX_TEXT_BYTES, 2 MB) in characters.
export const PASTE_MAX_TEXT_CHARS = 1_000_000;
// Pasted plain text shorter than this is not saved: a clipboard holding a word, a code or a password is not an article.
export const PASTE_MIN_TEXT_CHARS = 80;
// A page whose article has less text than this is a menu or a notice (bridge/reader.mjs MIN_PAGE_TEXT).
export const PASTE_MIN_PAGE_CHARS = 100;
const MAX_URL_CHARS = 8192;
const MAX_TITLE_CHARS = 1000;

export type Clip =
  | { kind: 'page'; url: string; title: string; html: string }
  | { kind: 'text'; text: string }
  | { kind: 'error'; reason: PasteError };
export type PasteError = 'empty' | 'cut' | 'version' | 'format' | 'not-https' | 'too-large' | 'short' | 'link-only' | 'no-article';

// The page address the bookmark may send: https, no user name or password, at most 8,192 characters.
function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.length > MAX_URL_CHARS) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

// What the clipboard (or the paste box) holds: a HUDDESK1 page, plain article text, or the reason it is neither.
export function parseClip(raw: unknown): Clip {
  if (typeof raw !== 'string') return { kind: 'error', reason: 'empty' };
  const value = raw.replace(/^\uFEFF/, '');
  const trimmed = value.trim();
  if (!trimmed) return { kind: 'error', reason: 'empty' };
  const head = /^HUDDESK(\d+)\r?\n/.exec(value.trimStart());
  if (head) {
    if (Number(head[1]) !== CLIP_VERSION) return { kind: 'error', reason: 'version' };
    const body = value.trimStart().slice(head[0].length);
    const end = body.indexOf('\n');
    if (end < 0) return { kind: 'error', reason: 'cut' };
    let meta: { url?: unknown; title?: unknown; len?: unknown };
    try { meta = JSON.parse(body.slice(0, end).replace(/\r$/, '')); } catch { return { kind: 'error', reason: 'format' }; }
    if (!meta || typeof meta !== 'object') return { kind: 'error', reason: 'format' };
    const url = httpsUrl(meta.url);
    if (!url) return { kind: 'error', reason: 'not-https' };
    const html = body.slice(end + 1);
    if (!Number.isSafeInteger(meta.len) || (meta.len as number) < 0) return { kind: 'error', reason: 'format' };
    // Some keyboards and clipboards drop a trailing newline or turn \r\n into \n: a difference of a few characters is
    // not a cut; a missing tail is (the document would end mid-way).
    if (html.length + 64 < (meta.len as number)) return { kind: 'error', reason: 'cut' };
    if (html.length > CLIP_MAX_HTML_CHARS * 1.1) return { kind: 'error', reason: 'too-large' };
    if (!html.trim()) return { kind: 'error', reason: 'cut' };
    const title = typeof meta.title === 'string' ? meta.title.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_CHARS) : '';
    return { kind: 'page', url, title, html };
  }
  // A link alone needs a fetch, which the phone cannot do (docs/reader-no-pc.md 1.1): open it in Chrome and copy the page.
  if (/^https?:\/\/\S+$/i.test(trimmed)) return { kind: 'error', reason: 'link-only' };
  if (trimmed.length > PASTE_MAX_TEXT_CHARS) return { kind: 'error', reason: 'too-large' };
  if (trimmed.replace(/\s+/g, '').length < PASTE_MIN_TEXT_CHARS) return { kind: 'error', reason: 'short' };
  return { kind: 'text', text: value };
}

// ---- Cleaning on the phone ----
// The WebView's own DOMParser for the shared converter: a parsed document runs no script and loads nothing.
let domReady = false;
function ensureDom() {
  if (domReady) return;
  if (typeof DOMParser !== 'function') throw new Error('no DOMParser');
  useDom({ parse: html => new DOMParser().parseFromString(html, 'text/html'), Readability: Readability as never });
  domReady = true;
}
// Tests give linkedom's parser (a Node test has no DOMParser).
export function usePasteDom(dom: Parameters<typeof useDom>[0]) { useDom(dom); domReady = true; }

// Pasted text in the Reader's form: one kind of line break, no control characters but tab and line break, at most one
// blank line in a row, one final newline (bridge/reader-text.mjs normalizeText does the same on the PC).
export function normalizePasted(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export type PastedDoc = {
  id: string; title: string; text: string; structure: ReaderStructure; kind: 'article' | 'text' | 'markdown' | 'pdf';
  url?: string; host: string;
  // Who made the text: 'browser' (a page from Chrome), 'plain' (text as pasted), 'text' (a PDF's text layer, read on the
  // phone: reader-file-phone.ts), 'readability' (an HTML file). Default: browser for a page with an address, else plain.
  engine?: 'browser' | 'plain' | 'text' | 'readability';
};

// A stable id for a phone copy: 'phone-' and 16 hex digits of a 64-bit hash (two 32-bit FNV-1a lanes) of the page's
// address, or of the text for pasted text. The same page pasted again replaces its copy (and keeps its place). Never a
// bridge id: those are 16 hex digits with no prefix (bridge/reader.mjs ID).
export function phoneCopyId(key: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 13);
  }
  return `phone-${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}`;
}
export const isPhoneCopyId = (id: unknown): id is string => typeof id === 'string' && /^phone-[0-9a-f]{16}$/.test(id);

// A clip to a Reader document. A page: Readability and the Markdown blocks (pageArticle; a snapshot gives the
// original's address). Plain text: as pasted, titled by its first line.
export function clipToDoc(clip: Extract<Clip, { kind: 'page' | 'text' }>): PastedDoc | { error: PasteError } {
  if (clip.kind === 'text') {
    const text = normalizePasted(clip.text);
    return { id: phoneCopyId(`text\n${text}`), title: titleFromText(text, 'Pasted text'), text, structure: markdownStructure(text), kind: 'text', host: '' };
  }
  ensureDom();
  let found: ReturnType<typeof pageArticle> = null;
  try { found = pageArticle(clip.html, clip.url); } catch { found = null; }
  if (!found?.markdown || !(found.length >= PASTE_MIN_PAGE_CHARS)) return { error: 'no-article' };
  const url = found.original && httpsUrl(found.original) || clip.url;
  const title = (found.title || clip.title || hostOf(url) || 'Link').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { id: phoneCopyId(`url\n${url}`), title, text: found.markdown, structure: markdownStructure(found.markdown), kind: 'article', url, host: hostOf(url) };
}

// Saves a pasted document as a phone-only copy: kept ('Keep on phone' on, never evicted: it is the only copy until the
// PC has it), source 'link' (a page, '[Web|On phone]') or 'text'. 'replaced': the same page or text was on the phone.
export async function savePasted(store: OfflineStore, doc: PastedDoc, now = Date.now()): Promise<SaveResult | 'replaced'> {
  const before = store.info(doc.id);
  const result = await store.saveDoc({
    item: { id: doc.id, title: doc.title, kind: doc.kind, source: doc.url ? 'link' : doc.kind === 'pdf' ? 'upload' : 'text',
      engine: doc.engine ?? (doc.url ? 'browser' : 'plain'),
      addedAt: before?.addedAt ?? now, opened: false, position: before?.position ?? 0, length: doc.text.length },
    doc: { text: doc.text, structure: doc.structure, position: before?.position ?? 0, ...(doc.url && { url: doc.url }) },
    sourceLabel: doc.host, pinned: true, phone: true,
  });
  return result === 'saved' && before ? 'replaced' : result;
}

// ---- The bookmark ----
// Its source as it runs in the page: sloppy-mode ES5, one statement or brace per line end (joined into one line), and no
// '%' or '#' anywhere: a bookmark URL is percent-decoded before it runs, and Chrome may read '#' as a fragment. Kept as a
// string, not a function's toString(): the app bundle is minified, and the bookmark must stay this exact code.
// What it does: refuses a page that is not https; copies the DOM without scripts (JSON-LD kept: Readability reads the
// title and byline from it), styles, frames and media, pictures included (the Reader keeps no pictures, and an inline
// data: picture can be larger than the article); a page over X characters is cut to its <article> / <main> element
// (with the title and the JSON-LD); copies 'HUDDESK1', the JSON line and the HTML. navigator.clipboard.writeText first;
// when the page did not count the bookmark as a tap (Chrome asks for one), a note at the top says 'Tap here', and that tap
// copies (writeText, else a selected textarea and execCommand('copy')). No alert(): a dialog would block the page.
export const COPY_BOOKMARK_SOURCE = [
  'function hudDeskCopy(M, X) {',
  'var w = window, d = document;',
  'var say = function (text, act) {',
  'var old = d.getElementById("hud-desk-note");',
  'if (old) { old.remove(); }',
  'var n = d.createElement("div");',
  'n.id = "hud-desk-note";',
  'n.textContent = text;',
  'n.setAttribute("role", "status");',
  'var s = n.style;',
  's.position = "fixed"; s.left = "8px"; s.right = "8px"; s.top = "8px"; s.zIndex = "2147483647";',
  's.background = "rgb(17,17,17)"; s.color = "white"; s.font = "16px/1.4 sans-serif"; s.padding = "12px 14px";',
  's.borderRadius = "8px"; s.whiteSpace = "pre-wrap"; s.textAlign = "left"; s.cursor = "pointer";',
  'n.onclick = function () { n.remove(); if (act) { act(); } };',
  '(d.body || d.documentElement).appendChild(n);',
  'if (!act) { setTimeout(function () { n.remove(); }, 9000); }',
  '};',
  'var url = String(location.href).split(String.fromCharCode(35))[0];',
  'if (!/^https:/i.test(url)) { say(M.https); return; }',
  'var drop = "script:not([type=\\"application/ld+json\\"]),style,noscript,iframe,frame,svg,template,link,object,embed,canvas,video,audio,img,picture,source";',
  'var clean = function (node) {',
  'var c = node.cloneNode(true);',
  'var x = c.querySelectorAll(drop);',
  'for (var i = 0; i < x.length; i++) { x[i].remove(); }',
  'var note = c.querySelector ? c.querySelector("[id=hud-desk-note]") : null;',
  'if (note) { note.remove(); }',
  'return c;',
  '};',
  'var title = String(d.title || "");',
  'var html = "<!DOCTYPE html>" + clean(d.documentElement).outerHTML;',
  'if (html.length > X) {',
  'var part = d.querySelector("article") || d.querySelector("main") || d.querySelector("[role=main]");',
  'if (part) {',
  'var t = d.createElement("title");',
  't.textContent = title;',
  'var ld = d.querySelectorAll("script[type=\\"application/ld+json\\"]");',
  'var head = t.outerHTML;',
  'for (var j = 0; j < ld.length; j++) { head += ld[j].outerHTML; }',
  'html = "<!DOCTYPE html><html><head>" + head + "</head><body>" + clean(part).outerHTML + "</body></html>";',
  '}',
  '}',
  'if (html.length > X) { say(M.big); return; }',
  'var text = "HUDDESK1\\n" + JSON.stringify({ url: url, title: title, len: html.length }) + "\\n" + html;',
  'var byHand = function () {',
  'var a = d.createElement("textarea");',
  'a.value = text;',
  'a.setAttribute("readonly", "");',
  'a.style.position = "fixed"; a.style.top = "0"; a.style.left = "0"; a.style.opacity = "0";',
  '(d.body || d.documentElement).appendChild(a);',
  'if (a.select) { a.select(); }',
  'var ok = false;',
  'try { ok = d.execCommand("copy"); } catch (e) { ok = false; }',
  'a.remove();',
  'return ok;',
  '};',
  'var copyNow = function () {',
  'var c = w.navigator && w.navigator.clipboard;',
  'if (c && c.writeText) {',
  'c.writeText(text).then(function () { say(M.done); }, function () { if (byHand()) { say(M.done); } else { say(M.failed); } });',
  'return;',
  '}',
  'if (byHand()) { say(M.done); } else { say(M.failed); }',
  '};',
  'var first = w.navigator && w.navigator.clipboard;',
  'if (first && first.writeText) {',
  'first.writeText(text).then(function () { say(M.done); }, function () { say(M.tap, copyNow); });',
  '} else if (byHand()) { say(M.done); } else { say(M.tap, copyNow); }',
  '}',
];

// A JavaScript string literal of plain ASCII with no '%' and no '#' (bridge/reader-page.mjs asciiLiteral, the same rule).
export function asciiLiteral(value: string): string {
  let out = '"';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    const code = value.charCodeAt(i);
    if (ch === '"' || ch === '\\') out += `\\${ch}`;
    else if (code < 0x20 || code > 0x7e || ch === '%' || ch === '#') out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return `${out}"`;
}

export type CopyMessages = { tap: string; done: string; https: string; big: string; failed: string };
// The bookmark: 'javascript:(function hudDeskCopy(M, X){...})({tap:...,...},300000);', one line of printable ASCII.
export function copyBookmarkCode(messages: CopyMessages, max = CLIP_MAX_HTML_CHARS): string {
  const names = ['tap', 'done', 'https', 'big', 'failed'] as const;
  const text = names.map(name => `${name}:${asciiLiteral(messages[name])}`).join(',');
  const code = `(${COPY_BOOKMARK_SOURCE.join('')})({${text}},${Math.floor(max)});`;
  if (/[%#\n\r]/.test(code) || /[^\x20-\x7e]/.test(code)) throw new Error('bookmark: unsafe character');
  return `javascript:${code}`;
}

// ---- Paste article, end to end on the phone ----
export type PasteResult =
  | { ok: true; id: string; title: string; replaced: boolean; uploaded?: boolean }
  | { ok: false; reason: PasteError | 'no-space' | 'no-store' };
// The clipboard text to a saved phone copy: parse, clean, save. No network.
export async function pasteIntoStore(raw: unknown, store: OfflineStore | null, now = Date.now()): Promise<PasteResult> {
  const clip = parseClip(raw);
  if (clip.kind === 'error') return { ok: false, reason: clip.reason };
  if (!store) return { ok: false, reason: 'no-store' };
  const doc = clipToDoc(clip);
  if ('error' in doc) return { ok: false, reason: doc.error };
  const saved = await savePasted(store, doc, now);
  if (saved === 'too-large') return { ok: false, reason: 'no-space' };
  if (saved === 'empty') return { ok: false, reason: 'short' };
  return { ok: true, id: doc.id, title: doc.title, replaced: saved === 'replaced' };
}
