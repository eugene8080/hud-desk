// HUD Desk Reader (2026-11-30): web pages to Markdown, and text bytes to strings.
// The glasses show plain text with light Markdown, so the converter keeps what helps reading
// (headings, paragraphs, lists, quotes, code, simple tables) and drops what cannot be used on a
// display without a pointer: link targets (the link's words stay), pictures, forms and scripts.
// No escaping is added: a backslash before a '#' or '*' would show on the glasses as a backslash.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// @mozilla/readability is CommonJS; linkedom is a small DOM for Node that Readability can walk.
const { Readability } = require('@mozilla/readability');
const { parseHTML } = require('linkedom');

export const MAX_HTML_BYTES = 10 * 1024 * 1024;
// Below this many characters of article text a page is treated as a stub: a paywall teaser,
// a cookie wall or an error page. The caller then asks the Wayback Machine for a copy.
export const TINY_ARTICLE = 500;

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'iframe', 'svg', 'canvas', 'button', 'input', 'select',
  'textarea', 'form', 'nav', 'img', 'picture', 'video', 'audio', 'source', 'object', 'embed', 'head', 'link', 'meta']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'figure', 'figcaption',
  'address', 'details', 'summary', 'dl', 'dt', 'dd', 'center', 'body', 'html']);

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

// ---- HTML to Markdown ----------------------------------------------------------------------------

const tag = node => node.nodeType === 1 ? node.tagName.toLowerCase() : '';

// Inline content of an element: text with collapsed white space; **bold**, *italic*, `code`;
// a link keeps only its words; <br> becomes a line break.
function inline(node, pre = false) {
  let out = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      out += pre ? child.textContent : child.textContent.replace(/[ \t\r\n\f]+/g, ' ');
      continue;
    }
    if (child.nodeType !== 1) continue;
    const name = tag(child);
    if (SKIP.has(name)) continue;
    if (name === 'br') { out += '\n'; continue; }
    const inner = inline(child, pre);
    if (!inner.trim()) { out += inner.replace(/\S/g, ''); continue; }
    if (name === 'strong' || name === 'b') out += wrapInline(inner, '**');
    else if (name === 'em' || name === 'i' || name === 'cite') out += wrapInline(inner, '*');
    else if (name === 'code' || name === 'kbd' || name === 'samp') out += pre ? inner : wrapInline(inner, '`');
    else if (name === 'del' || name === 's' || name === 'strike') out += wrapInline(inner, '~~');
    else out += inner;
  }
  return out;
}

// Markers go inside the white space: ' **word** ' rather than '** word **', which Markdown ignores.
function wrapInline(text, mark) {
  const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  return core ? `${before}${mark}${core}${mark}${after}` : text;
}

const cleanLine = text => text.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();

// A table is "simple" when every cell spans one row and one column, no table sits inside it and
// each cell holds inline content only. Those become Markdown tables; others become one line per row.
function tableRows(table) {
  const rows = [];
  const walk = node => {
    for (const child of node.children) {
      const name = tag(child);
      if (name === 'tr') rows.push(child);
      else if (name === 'thead' || name === 'tbody' || name === 'tfoot') walk(child);
    }
  };
  walk(table);
  return rows.map(row => [...row.children].filter(cell => ['td', 'th'].includes(tag(cell))));
}

function simpleTable(table, rows) {
  if (!rows.length || table.querySelector('table')) return false;
  return rows.every(cells => cells.length && cells.every(cell =>
    (Number(cell.getAttribute('colspan') || 1) === 1) && (Number(cell.getAttribute('rowspan') || 1) === 1) &&
    !cell.querySelector('p, div, ul, ol, table, pre, blockquote, h1, h2, h3, h4, h5, h6')));
}

function table(node) {
  const rows = tableRows(node);
  const cellText = cell => cleanLine(inline(cell)).replace(/\n+/g, ' ').replace(/\|/g, '/');
  if (simpleTable(node, rows)) {
    const width = Math.max(...rows.map(cells => cells.length));
    const line = cells => `| ${Array.from({ length: width }, (_, i) => cells[i] ? cellText(cells[i]) : '').join(' | ')} |`;
    return [line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n');
  }
  return rows.map(cells => cells.map(cell => cleanLine(blocks(cell).join(' '))).filter(Boolean).join(' · '))
    .filter(Boolean).join('\n');
}

function list(node, depth) {
  const ordered = tag(node) === 'ol';
  let index = Number(node.getAttribute('start')) || 1;
  const lines = [];
  for (const item of node.children) {
    if (tag(item) !== 'li') continue;
    const marker = ordered ? `${index++}. ` : '- ';
    const indent = '  '.repeat(depth);
    // An item's own text, then nested lists one level deeper.
    const own = [];
    const nested = [];
    for (const child of item.childNodes) {
      if (child.nodeType === 1 && ['ul', 'ol'].includes(tag(child))) nested.push(list(child, depth + 1));
      else if (child.nodeType === 1 && BLOCK.has(tag(child))) own.push(blocks(child).join(' '));
      else if (child.nodeType === 1) own.push(inline({ childNodes: [child] }));
      else if (child.nodeType === 3) own.push(child.textContent.replace(/[ \t\r\n\f]+/g, ' '));
    }
    const text = cleanLine(own.join('')).replace(/\n/g, `\n${indent}${' '.repeat(marker.length)}`);
    if (text) lines.push(`${indent}${marker}${text}`);
    lines.push(...nested.filter(Boolean));
  }
  return lines.join('\n');
}

// Block-level content of an element as a list of Markdown blocks (joined with blank lines later).
function blocks(node, depth = 0) {
  const out = [];
  let run = '';
  const flush = () => {
    const text = cleanLine(run);
    if (text) out.push(text);
    run = '';
  };
  for (const child of node.childNodes) {
    if (child.nodeType === 3) { run += child.textContent.replace(/[ \t\r\n\f]+/g, ' '); continue; }
    if (child.nodeType !== 1) continue;
    const name = tag(child);
    if (SKIP.has(name)) continue;
    if (/^h[1-6]$/.test(name)) {
      flush();
      const text = cleanLine(inline(child)).replace(/\n+/g, ' ');
      if (text) out.push(`${'#'.repeat(Number(name[1]))} ${text}`);
    } else if (name === 'ul' || name === 'ol') {
      flush();
      const text = list(child, 0);
      if (text) out.push(text);
    } else if (name === 'pre') {
      flush();
      const code = inline(child, true).replace(/^\n+|\s+$/g, '');
      if (code) out.push('```\n' + code + '\n```');
    } else if (name === 'blockquote') {
      flush();
      const inner = blocks(child, depth + 1).join('\n\n');
      if (inner) out.push(inner.split('\n').map(line => line ? `> ${line}` : '>').join('\n'));
    } else if (name === 'table') {
      flush();
      const text = table(child);
      if (text) out.push(text);
    } else if (name === 'hr') {
      flush();
      out.push('---');
    } else if (name === 'br') {
      run += '\n';
    } else if (BLOCK.has(name) || name === 'li') {
      flush();
      out.push(...blocks(child, depth));
    } else {
      run += inline({ childNodes: [child] });
    }
  }
  flush();
  return out;
}

export function htmlToMarkdown(html) {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return tidy(blocks(document.body).join('\n\n'));
}

// At most one blank line in a row; no trailing spaces; one final newline.
export function tidy(markdown) {
  return markdown.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ---- Articles ------------------------------------------------------------------------------------

const single = text => String(text ?? '').replace(/\s+/g, ' ').trim();

// The main text of a page with Mozilla Readability, as Markdown with the title as its first heading.
// Returns { title, markdown, length } where length counts the article's own characters (not the
// added title), or null when Readability finds nothing.
export function articleFromHtml(html, url) {
  if (typeof html !== 'string' || !html) return null;
  return articleFromDocument(parseHTML(html).document, url);
}

// ---- Pages sent from a browser (2026-11-30, 'Send to HUD Desk') ----------------------------------
// Eugene sends the page he is looking at, including snapshots he opened himself: archive.today
// (after passing its check in his own Chrome) and the Wayback Machine. A snapshot's text is the
// archived article; its address is the original article's, from the snapshot's own path or, for an
// archive.today short link (archive.ph/92MeY), from the 'Saved from' field of its header. The header
// and the Wayback toolbar are removed before Readability, so neither becomes the article.
const ARCHIVE_TODAY = /^(?:www\.)?archive\.(?:ph|today|is|li|vn|md|fo)$/i;
const WAYBACK_HOST = /^(?:web|wayback)\.archive\.org$/i;
const isArchiveHost = host => ARCHIVE_TODAY.test(host) || WAYBACK_HOST.test(host);
// A snapshot path's embedded address may have lost a slash ('https:/example.com/a').
function embedded(rest) {
  const fixed = rest.replace(/^(https?):\/+/i, '$1://');
  try {
    const url = new URL(fixed);
    return /^https?:$/.test(url.protocol) && !isArchiveHost(url.hostname) ? url.href : null;
  } catch { return null; }
}

// Which snapshot service a page address belongs to, and the original address its path carries:
// web.archive.org/web/<timestamp>[flags_]/<original>, archive.today/<YYYY.MM.DD-hhmmss>/<original>,
// archive.today/newest|oldest/<original>. A short link (archive.ph/92MeY) has no original in it.
export function snapshotOf(pageUrl) {
  let url;
  try { url = new URL(pageUrl); } catch { return null; }
  const rest = url.pathname + url.search;
  if (WAYBACK_HOST.test(url.hostname)) {
    const match = /^\/web\/\d{1,14}(?:[a-z]{2}_)?\/(.+)$/i.exec(rest);
    return { service: 'wayback', original: match ? embedded(match[1]) : null };
  }
  if (ARCHIVE_TODAY.test(url.hostname)) {
    const match = /^\/(?:\d{4}\.\d{2}\.\d{2}-\d{6}|\d{14}|newest|oldest)\/(.+)$/i.exec(rest);
    return { service: 'archive.today', original: match ? embedded(match[1]) : null };
  }
  return null;
}

// archive.today's header: the block holding the 'Saved from' address (an input whose value is the
// original URL, or a link next to the words 'Saved from'). Returns the original address and the
// header element to remove: #HEADER when the page has one, else the largest element around the
// address with at most 2,000 characters of text (a header, never the page).
function archiveTodayHeader(document) {
  const header = document.getElementById('HEADER');
  const scope = header ?? document;
  let original = null, holder = null;
  for (const input of scope.querySelectorAll('input')) {
    original = embedded(String(input.getAttribute('value') ?? '').trim());
    if (original) { holder = input; break; }
  }
  if (!original) {
    for (const link of scope.querySelectorAll('a[href]')) {
      const near = single(link.parentNode?.textContent ?? '');
      if (!/saved from/i.test(near)) continue;
      original = embedded(String(link.getAttribute('href')).trim());
      if (original) { holder = link; break; }
    }
  }
  let block = header;
  if (!block && holder) {
    // Climb while the element is still a header: at most 2,000 characters and under 30 % of the page's
    // text, with no article, main or h1 inside (a short article must never go with it).
    const pageText = single(document.body?.textContent ?? '').length;
    for (let node = holder; node && node !== document.body && node !== document.documentElement; node = node.parentNode) {
      const text = single(node.textContent).length;
      if (text > 2000 || text > pageText * 0.3 || node.querySelector?.('article, main, h1')) break;
      block = node;
    }
  }
  return { original, header: block };
}

// A page sent from a browser: { title, markdown, length, original, archive } or null. `original` is
// the article's own address when the page is a snapshot (null if it cannot be found), `archive` the
// snapshot's address; both null for an ordinary page.
export function pageArticle(html, pageUrl) {
  if (typeof html !== 'string' || !html) return null;
  const { document } = parseHTML(html);
  const snapshot = snapshotOf(pageUrl);
  let original = snapshot?.original ?? null;
  if (snapshot?.service === 'archive.today') {
    const found = archiveTodayHeader(document);
    original ??= found.original;
    found.header?.remove();
  } else if (snapshot?.service === 'wayback') {
    // The Wayback Machine's replay toolbar and its donation banner.
    for (const element of document.querySelectorAll('[id^="wm-"],[id^="donato"]')) element.remove();
  }
  const article = articleFromDocument(document, original ?? pageUrl);
  if (!article) return null;
  return { ...article, original: snapshot ? original : null, archive: snapshot ? pageUrl : null };
}

function articleFromDocument(document, url) {
  const pageTitle = single(document.querySelector('title')?.textContent);
  let article = null;
  try {
    // maxElemsToParse bounds the work on pathological pages; charThreshold lowers the 500-character
    // default so that a short real article is still found (the caller decides what is too short).
    article = new Readability(document, { charThreshold: 200, maxElemsToParse: 200000, keepClasses: false }).parse();
  } catch {
    article = null;
  }
  if (!article?.content) return null;
  const body = htmlToMarkdown(article.content);
  const title = single(article.title) || pageTitle || hostOf(url) || 'Untitled';
  const byline = single(article.byline);
  const head = `# ${title}\n\n${byline ? `*${byline}*\n\n` : ''}`;
  const length = single(article.textContent).length;
  return { title, markdown: tidy(head + body), length };
}

export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// A short list title from free text: the first non-empty line, at most 80 characters.
export function titleFromText(text, fallback = 'Pasted text') {
  const line = String(text).split('\n').map(part => part.replace(/^#+\s*/, '').trim()).find(Boolean) ?? '';
  const clean = single(line);
  if (!clean) return fallback;
  return clean.length > 80 ? `${clean.slice(0, 79).trimEnd()}…` : clean;
}
