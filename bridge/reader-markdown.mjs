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
// A declared wordCount (schema.org) is used only from this many words: a very short declared count says too little,
// and a 60-word brief that Readability trims to 25 words must not become a 'paywall'.
export const MIN_DECLARED_WORDS = 150;
// A page whose article holds fewer words than this share of its declared wordCount is a teaser. Why one half:
// a teaser is the first one to three paragraphs, typically 10-30 % of the article (Bloomberg, 2026-12-04: 897 of
// about 6,300 characters, 14 %), while Readability on a full page keeps 80-100 % of the body and a site's own
// count may include captions, the byline or a box Readability drops. 0.5 leaves that margin on both sides.
export const WORD_SHARE = 0.5;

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

function markdownBlocks(html) {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return blocks(document.body);
}

export function htmlToMarkdown(html) {
  return tidy(markdownBlocks(html).join('\n\n'));
}

function distinctArticleBlocks(articleBlocks) {
  const intro = new Set();
  let chars = 0;
  let previous;
  return articleBlocks.filter(block => {
    // Responsive variants can repeat adjacent blocks or interleave the same short intro blocks.
    const adjacent = block === previous;
    previous = block;
    const inIntro = chars + block.length <= 600 && block.length <= 280;
    if (adjacent || (inIntro && intro.has(block))) return false;
    if (inIntro) intro.add(block);
    chars += block.length + 2;
    return true;
  });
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

// ---- Paywall signals (2026-12-04) ----------------------------------------------------------------
// Eugene, 2026-12-04 (beta 1.0.181): "the Android version only saved the first two paragraphs of the article". The
// bridge's own fetch (no login) of a Bloomberg article got the 897-character teaser, which passed the 500-character
// rule. Publishers mark paywalled articles for search engines with schema.org structured data (Google Search's
// "Subscription and paywalled content" markup): isAccessibleForFree false on the article, and a hasPart
// WebPageElement, also isAccessibleForFree false, whose cssSelector names the paywalled part of the page.
// Bloomberg, checked 2026-12-04 on one article fetched through fetchPublic: JSON-LD NewsArticle with
// isAccessibleForFree false (a boolean) on the article and on hasPart { WebPageElement, cssSelector '.paywall' };
// no wordCount; no microdata; and no element of the HTML the bridge gets matches '.paywall'.
//
// pageAccess(document) reads, BEFORE Readability runs (Readability removes scripts and changes the document):
//   notFree    the article (or the page, or a part of either) says isAccessibleForFree false
//   wordCount  the smallest declared wordCount of the article or page (null when none): the conservative choice,
//              as a larger count would call more pages teasers
//   partChars  when the paywalled parts name CSS selectors: how many characters of text the page's elements
//              matching them hold (null when no selector, or none the DOM can read)
// Only nodes that describe this page count: top-level JSON-LD items (and @graph members) of an article or page
// type, their mainEntity, and their hasPart. A list of related articles (an ItemList whose items are paywalled
// NewsArticles) on a free article's page is not a signal about this page.
const CONTENT_TYPE = /(?:Article|Posting|Page|Report|Reference)$|^(?:CreativeWork|Blog|Book|Chapter|Review|Recipe|Episode)$/;
const typesOf = value => (Array.isArray(value) ? value : [value]).filter(v => typeof v === 'string')
  .map(v => v.trim().replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, ''));
const isContent = node => typesOf(node?.['@type']).some(type => CONTENT_TYPE.test(type));
// false, "False", "false", schema.org's Boolean enumeration (https://schema.org/False), in a list or alone.
const isFalse = value => Array.isArray(value) ? value.some(isFalse) : value === false ||
  (typeof value === 'string' && /^(?:false|(?:https?:\/\/)?schema\.org\/false|schema:false)$/i.test(value.trim()));
// A declared word count: a whole number from 1 to 1,000,000 (a number, or a string such as "1,240").
function declaredWords(value) {
  const number = typeof value === 'number' ? value : typeof value === 'string' && /^\s*\d[\d,. ]*\s*$/.test(value) ? Number(value.replace(/[,. ]/g, '')) : NaN;
  return Number.isInteger(number) && number >= 1 && number <= 1_000_000 ? number : null;
}
const asList = value => Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
// A JSON-LD block as data, or null. Some sites wrap it in an HTML comment or CDATA, or put raw line breaks
// inside strings (invalid JSON): control characters become spaces, which is harmless between tokens.
function ldData(text) {
  const clean = String(text).replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[)/, '').replace(/(?:-->|\/\/\s*\]\]>)\s*$/, '')
    .replace(/[\u0000-\u001f]+/g, ' ');
  try { return JSON.parse(clean); } catch { return null; }
}

export function pageAccess(document) {
  let notFree = false;
  const counts = [];
  const selectors = [];
  // A hasPart that is not free (Google's markup: a WebPageElement with the paywalled part's cssSelector).
  const part = piece => {
    if (!piece || typeof piece !== 'object' || !isFalse(piece.isAccessibleForFree)) return;
    notFree = true;
    for (const selector of [piece.cssSelector].flat()) if (typeof selector === 'string') selectors.push(selector);
  };
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 2 || !isContent(node)) return;
    if (isFalse(node.isAccessibleForFree)) notFree = true;
    const words = declaredWords(node.wordCount);
    if (words !== null) counts.push(words);
    for (const piece of asList(node.hasPart)) part(piece);
    for (const entity of asList(node.mainEntity)) visit(entity, depth + 1);
  };
  // JSON-LD: at most 20 blocks of at most 1 MB each (a page has one to five).
  let blocks = 0;
  for (const script of document.querySelectorAll('script')) {
    if (!/^\s*application\/ld\+json\b/i.test(script.getAttribute('type') ?? '')) continue;
    if (++blocks > 20) break;
    const text = script.textContent ?? '';
    if (text.length > 1024 * 1024) continue;
    for (const root of asList(ldData(text))) {
      visit(root, 0);
      for (const member of asList(root?.['@graph'])) visit(member, 0);
    }
  }
  // Microdata: the property's item is the nearest itemscope element around it; an item that is itself a page's
  // hasPart counts when its own item is an article or page. A property outside every item is about the page.
  const itemType = item => item?.getAttribute('itemtype')?.split(/\s+/).map(type => type.replace(/^.*\//, '')) ?? [];
  const contentItem = item => itemType(item).some(type => CONTENT_TYPE.test(type));
  // The item a property belongs to: the nearest itemscope element around it (an element that is itself an item
  // and a property belongs to the item around it).
  const ownerOf = element => (element.hasAttribute('itemscope') ? element.parentElement?.closest('[itemscope]') : element.closest('[itemscope]')) ?? null;
  const aboutPage = owner => !owner || contentItem(owner) ||
    (/(?:^|\s)hasPart(?:\s|$)/.test(owner.getAttribute('itemprop') ?? '') && contentItem(ownerOf(owner)));
  const value = element => element.getAttribute('content') ?? element.textContent ?? '';
  for (const element of document.querySelectorAll('[itemprop~="isAccessibleForFree"]')) {
    const owner = ownerOf(element);
    if (!isFalse(value(element)) || !aboutPage(owner)) continue;
    notFree = true;
    if (owner) for (const selector of owner.querySelectorAll('[itemprop~="cssSelector"]')) selectors.push(value(selector));
  }
  for (const element of document.querySelectorAll('[itemprop~="wordCount"]')) {
    const words = declaredWords(value(element));
    if (words !== null && aboutPage(ownerOf(element))) counts.push(words);
  }
  return { notFree, wordCount: counts.length ? Math.min(...counts) : null, partChars: notFree ? partText(document, selectors) : null };
}

// The characters of text in the elements that the paywalled parts' selectors match (an element inside another
// match counted once). Null when there is no selector, or none that the DOM can read (an invalid selector).
function partText(document, selectors) {
  const usable = [...new Set(selectors.map(s => String(s).trim()).filter(s => s && s.length <= 300))].slice(0, 5);
  let read = false;
  const matched = new Set();
  for (const selector of usable) {
    try {
      for (const element of document.querySelectorAll(selector)) matched.add(element);
      read = true;
    } catch { /* a selector this DOM cannot parse: no measure from it */ }
  }
  if (!read) return null;
  let chars = 0;
  for (const element of matched) {
    let inner = false;
    for (let up = element.parentElement; up && !inner; up = up.parentElement) inner = matched.has(up);
    if (!inner) chars += single(element.textContent).length;
  }
  return chars;
}

// Words in an article's text. Chinese, Japanese and Korean characters count one each: those languages do not
// separate words with spaces, and a count per character is never below the site's own count, so a CJK article is
// never called a teaser for its spacing.
const CJK = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/g;
export function countWords(text) {
  const value = String(text ?? '');
  const cjk = value.match(CJK)?.length ?? 0;
  return cjk + value.replace(CJK, ' ').split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length;
}

// Is a page the bridge fetched only a teaser? -> null (an article), or the reason:
//   'short'         under 500 characters of article text (the rule since 2026-11-30)
//   'word count'    it declares a wordCount of 150 or more and the article holds under half of it
//   'part missing'  it declares isAccessibleForFree false for a part named by a cssSelector, and the page's
//                   elements matching it hold under 500 characters: the paywalled text is not in this HTML, so
//                   Readability cannot have it (Bloomberg, 2026-12-04)
//   'not free'      it declares isAccessibleForFree false and gives no measure at all
// The declared word count is a measure and decides alone when there is one (a soft paywall that sends the whole
// article and declares it not free passes). Without one, a not-free page passes only when the paywalled part its
// cssSelector names is in the page with at least 500 characters (the text is there; a script hides it in a
// browser). A short article with none of these signals is never a teaser beyond the 500-character rule.
export function teaserOf(found) {
  if (!found) return null;
  if (!(found.length >= TINY_ARTICLE)) return 'short';
  const access = found.access ?? {};
  if (access.wordCount >= MIN_DECLARED_WORDS && Number.isFinite(found.words)) return found.words < access.wordCount * WORD_SHARE ? 'word count' : null;
  if (!access.notFree) return null;
  if (Number.isFinite(access.partChars)) return access.partChars >= TINY_ARTICLE ? null : 'part missing';
  return 'not free';
}

function articleFromDocument(document, url) {
  // The article's heading and its sharing metadata can differ from the SEO headline Readability picks.
  const headline = selector => Array.from(document.querySelectorAll(selector))
    .filter(node => !node.closest('aside, nav, [hidden], [aria-hidden="true"]'))
    .map(node => single(node.textContent)).find(Boolean);
  const title = headline('main article h1, main [role="article"] h1') || headline('article h1, [role="article"] h1') ||
    single(document.querySelector('meta[property="og:title"]')?.getAttribute('content')) ||
    headline('main h1, [role="main"] h1') || headline('h1') || hostOf(url) || 'Untitled';
  // Before Readability: it removes the scripts that carry the JSON-LD.
  let access = null;
  try { access = pageAccess(document); } catch { access = null; }
  let article = null;
  try {
    // maxElemsToParse bounds the work on pathological pages; charThreshold lowers the 500-character
    // default so that a short real article is still found (the caller decides what is too short).
    article = new Readability(document, { charThreshold: 200, maxElemsToParse: 200000, keepClasses: false }).parse();
  } catch {
    article = null;
  }
  if (!article?.content) return null;
  const articleBlocks = markdownBlocks(article.content);
  if (articleBlocks[0] === `# ${title}`) articleBlocks.shift();
  const body = distinctArticleBlocks(articleBlocks).join('\n\n');
  const heading = `# ${title}\n`;
  const byline = single(article.byline);
  const head = `${heading}\n${byline ? `*${byline}*\n\n` : ''}`;
  const text = single(article.textContent);
  // words and access (2026-12-04): for teaserOf; a page sent from a browser ignores them.
  return { title, markdown: tidy(head + body),
    length: text.length, words: countWords(text), ...(access && { access }) };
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
