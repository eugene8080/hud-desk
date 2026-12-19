// Save from Chrome without the PC (2026-12-19, worker reader-paste; docs/reader.md 'Save from Chrome without the PC'):
// the 'Save to HUD Desk' bookmark (app/src/reader-paste.ts) run in a page, the HUDDESK1 clipboard format, Paste article's
// parsing (the format, plain text, junk), the phone-side cleaning and save (offline-store.ts), the glasses reading the copy
// (reader-module.ts DocReader), no network without the bridge, the upload when the bridge is back (offline-sync.ts and
// bridge/reader.mjs addPhoneCopy: dedupe, retry, place and bookmarks), the phone card (phone-paste.ts) and the tier switch.
// Invented pages and example.com / example.org addresses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { createReader } from '../bridge/reader.mjs';
import { noEngines, tempDir } from './reader-helpers.mjs';

const require = createRequire(import.meta.url);
const { parseHTML } = require('linkedom');
const { Readability } = require('@mozilla/readability');
const core = await import('../app/src/reader-markdown-core.mjs');
const structureCore = await import('../app/src/reader-structure-core.mjs');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { exports: i18n } = loadI18n();
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const plain = value => JSON.parse(JSON.stringify(value));

// Every network door the app could use, trapped: a paste must use none of them.
const network = { calls: [] };
const trap = name => (...args) => { network.calls.push([name, String(args[0])]); throw new Error(`network call: ${name}`); };
const sandboxNet = { fetch: trap('fetch'), XMLHttpRequest: function () { trap('XMLHttpRequest')(); }, WebSocket: function () { trap('WebSocket')(); } };

const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...sandboxNet, ...context }); return exports; };
const offline = load('offline-store.ts', { TextEncoder, URL, Intl });
const syncModule = load('offline-sync.ts', { setTimeout, atob, require: () => offline });
const paste = load('reader-paste.ts', { URL, require: name => ({
  '@mozilla/readability': { Readability },
  './reader-markdown-core.mjs': core,
  './reader-structure-core.mjs': structureCore,
})[name] });
// The phone parses with the WebView's DOMParser; here linkedom stands in for it (the bridge's DOM).
paste.usePasteDom({ parse: html => parseHTML(html).document, serialize: document => document.toString(), Readability });

let clock = Date.UTC(2026, 11, 19, 9);
const now = () => clock;
function sdkStorage() {
  const map = new Map();
  return { map, get: async key => map.get(key) ?? '', set: async (key, value) => { map.set(key, value); return true; } };
}
const openStore = async () => offline.OfflineStore.open(offline.createSdkBackend(sdkStorage(), 4096), { now });

// ---- An invented article page ----
const PARAGRAPH = 'The harbour lantern festival returns this winter with floating lights, a choir on the pier and late ferries for visitors.';
function articlePage({ title = 'Lanterns on the Harbour', extra = '', bodyRepeat = 6 } = {}) {
  return `<!DOCTYPE html><html><head><title>${title} - Example Gazette</title>
<script>window.tracker = 'secret-tracker-code';</script>
<style>body { color: red }</style>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"${title}"}</script>
</head><body><nav><a href="/">Home</a> <a href="/world">World</a></nav>
<article><h1>${title}</h1><p class="byline">By Ada Example</p>
${`<p>${PARAGRAPH}</p>`.repeat(bodyRepeat)}
<h2>Getting there</h2><p>Take the number 9 ferry from the old quay; the last boat leaves at midnight.</p>
<img src="https://example.com/lantern.jpg" alt="A lantern"><video src="https://example.com/v.mp4"></video>
</article>${extra}<footer>Copyright Example Gazette</footer></body></html>`;
}

// ---- The bookmark, run in a page ----
function runBookmark(code, { html = articlePage(), href = 'https://news.example.com/2026/lanterns?ref=home#comments', write = 'ok', execCommand = true } = {}) {
  const { document } = parseHTML(html);
  const copied = [];
  let writes = 0;
  const clipboard = write === 'none' ? undefined : {
    writeText: value => {
      writes++;
      // 'tap-first': the first call (the bookmark from the address bar) is refused, the tap on the note is allowed.
      if (write === 'deny' || (write === 'tap-first' && writes === 1)) return Promise.reject(new Error('NotAllowedError'));
      copied.push(value);
      return Promise.resolve();
    },
  };
  const byHand = [];
  document.execCommand = name => {
    const area = document.querySelector('textarea');
    if (name === 'copy' && execCommand && area) { byHand.push(area.value); return true; }
    return false;
  };
  const window = { navigator: { clipboard } };
  const timers = [];
  assert.ok(code.startsWith('javascript:'));
  vm.runInNewContext(code.slice('javascript:'.length), { window, document, location: { href }, setTimeout: (fn, ms) => timers.push([fn, ms]) });
  const note = () => document.getElementById('hud-desk-note');
  return { document, copied, byHand, note, timers };
}
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve)); };
const MESSAGES = { tap: 'Tap here to copy.', done: 'Copied: open HUD Desk.', https: 'Only https.', big: 'Too big.', failed: 'Could not copy.' };

test('bookmark: one line of printable ASCII with no % or #, in all nine languages', () => {
  for (const lang of LANGS) {
    i18n.setLang(lang);
    const code = paste.copyBookmarkCode({ tap: i18n.t('pasteBmTap'), done: i18n.t('pasteBmDone'), https: i18n.t('pasteBmHttps'), big: i18n.t('pasteBmBig'), failed: i18n.t('pasteBmFailed') });
    assert.match(code, /^javascript:\(function hudDeskCopy\(M, X\) \{/, lang);
    assert.doesNotMatch(code, /[%#\r\n]/, lang);
    assert.doesNotMatch(code, /[^\x20-\x7e]/, lang);
    assert.ok(code.length < 6000, `${lang}: ${code.length} characters`);
  }
  i18n.setLang('en');
  const escaped = paste.asciiLiteral('line' + String.fromCharCode(10) + 'break 100' + String.fromCharCode(37));
  assert.ok(!escaped.includes('%') && !escaped.includes(String.fromCharCode(10)), escaped);
  assert.ok(paste.copyBookmarkCode({ ...MESSAGES, done: 'line' + String.fromCharCode(10) + 'break 100' + String.fromCharCode(37) }).includes(`done:${escaped}`), 'escaped, never raw');
  assert.equal(paste.asciiLiteral('100% #1 "é"'), '"100\\u0025 \\u00231 \\"\\u00e9\\""');
});

test('bookmark: copies HUDDESK1, the address without its fragment, the title and the cleaned page; says so on the page', async () => {
  const page = runBookmark(paste.copyBookmarkCode(MESSAGES));
  await settle();
  assert.equal(page.copied.length, 1);
  const [magic, meta, ...rest] = page.copied[0].split('\n');
  const html = rest.join('\n');
  assert.equal(magic, 'HUDDESK1');
  const data = JSON.parse(meta);
  assert.equal(data.url, 'https://news.example.com/2026/lanterns?ref=home');
  assert.equal(data.title, 'Lanterns on the Harbour - Example Gazette');
  assert.equal(data.len, html.length);
  assert.match(html, /^<!DOCTYPE html>/);
  assert.doesNotMatch(html, /secret-tracker-code|<style|<video|<img/i, 'scripts, styles and media are dropped');
  assert.match(html, /application\/ld\+json/, 'JSON-LD stays (Readability reads it)');
  assert.match(html, /harbour lantern festival/);
  assert.equal(page.note().textContent, MESSAGES.done);
  assert.ok(page.document.querySelector('script'), 'the page itself is not changed');
});

test('bookmark: an http page is refused; a page over the cap is cut to its article; an article over the cap is refused', async () => {
  const insecure = runBookmark(paste.copyBookmarkCode(MESSAGES), { href: 'http://news.example.com/a' });
  await settle();
  assert.deepEqual(insecure.copied, []);
  assert.equal(insecure.note().textContent, MESSAGES.https);

  const filler = `<aside>${'<p>Related stories and adverts that are not the article.</p>'.repeat(200)}</aside>`;
  const cut = runBookmark(paste.copyBookmarkCode(MESSAGES, 9000), { html: articlePage({ extra: filler }) });
  await settle();
  assert.equal(cut.copied.length, 1, 'cut to <article>');
  const html = cut.copied[0].split('\n').slice(2).join('\n');
  assert.ok(html.length <= 9000);
  assert.doesNotMatch(html, /Related stories/);
  assert.match(html, /<title>Lanterns on the Harbour - Example Gazette<\/title>/);
  assert.match(html, /application\/ld\+json/);

  const huge = runBookmark(paste.copyBookmarkCode(MESSAGES, 2000), { html: articlePage({ bodyRepeat: 60 }) });
  await settle();
  assert.deepEqual(huge.copied, []);
  assert.equal(huge.note().textContent, MESSAGES.big);
});

test('bookmark: when Chrome wants a tap, the note asks for one and that tap copies (clipboard API, else a selected textarea)', async () => {
  const tap = runBookmark(paste.copyBookmarkCode(MESSAGES), { write: 'tap-first' });
  await settle();
  assert.deepEqual(tap.copied, []);
  assert.equal(tap.note().textContent, MESSAGES.tap);
  tap.note().onclick();
  await settle();
  assert.equal(tap.copied.length, 1);
  assert.equal(tap.note().textContent, MESSAGES.done);

  const denied = runBookmark(paste.copyBookmarkCode(MESSAGES), { write: 'deny' });
  await settle();
  denied.note().onclick();
  await settle();
  assert.equal(denied.byHand.length, 1, 'execCommand copy of a selected textarea');
  assert.match(denied.byHand[0], /^HUDDESK1\n/);
  assert.equal(denied.note().textContent, MESSAGES.done);
  assert.equal(denied.document.querySelector('textarea'), null, 'the helper textarea is removed');

  const nothing = runBookmark(paste.copyBookmarkCode(MESSAGES), { write: 'none', execCommand: false });
  await settle();
  assert.equal(nothing.note().textContent, MESSAGES.tap);
  nothing.note().onclick();
  await settle();
  assert.equal(nothing.note().textContent, MESSAGES.failed);
});

// ---- Paste article: the clipboard's text ----
const clipOf = (url, title, html, len = html.length) => `HUDDESK1\n${JSON.stringify({ url, title, len })}\n${html}`;

test('parseClip: the HUDDESK1 format, plain text, and junk', () => {
  const html = articlePage();
  const page = paste.parseClip(clipOf('https://news.example.com/a#top', 'A page', html));
  assert.equal(page.kind, 'page');
  assert.equal(page.url, 'https://news.example.com/a', 'no fragment');
  assert.equal(page.title, 'A page');
  assert.equal(page.html, html);
  // A clipboard that turned \n into \r\n, or kept a BOM, still reads.
  assert.equal(paste.parseClip('﻿' + clipOf('https://news.example.com/a', 'A', html).replace('\n', '\r\n')).kind, 'page');
  const reason = value => paste.parseClip(value).reason;
  assert.equal(reason(clipOf('https://news.example.com/a', 'A', html, html.length + 5000)), 'cut');
  assert.equal(reason('HUDDESK1\n{"url":"https://news.example.com/a","title":"A","len":10}'), 'cut');
  assert.equal(reason('HUDDESK2\n{}\n<p>x</p>'), 'version');
  assert.equal(reason('HUDDESK1\n{not json\n<p>x</p>'), 'format');
  assert.equal(reason('HUDDESK1\n{"url":"https://news.example.com/a","title":"A"}\n<p>x</p>'), 'format');
  assert.equal(reason(clipOf('http://news.example.com/a', 'A', html)), 'not-https');
  assert.equal(reason(clipOf('https://user:pw@news.example.com/a', 'A', html)), 'not-https');
  assert.equal(reason(clipOf('javascript:alert(1)', 'A', html)), 'not-https');
  assert.equal(reason(clipOf('https://news.example.com/a', 'A', 'x'.repeat(paste.CLIP_MAX_HTML_CHARS * 2))), 'too-large');
  assert.equal(reason(''), 'empty');
  assert.equal(reason('   \n '), 'empty');
  assert.equal(reason(undefined), 'empty');
  assert.equal(reason('https://news.example.com/a'), 'link-only');
  assert.equal(reason('hunter2'), 'short', 'a password on the clipboard is not saved');
  assert.equal(reason('x'.repeat(paste.PASTE_MAX_TEXT_CHARS + 1)), 'too-large');
  const text = `Notes from the harbour\n\n${PARAGRAPH}`;
  assert.deepEqual(plain(paste.parseClip(text)), { kind: 'text', text });
});

test('paste: a copied page is cleaned on the phone with the bridge\'s converter and saved as a kept phone-only copy', async () => {
  const store = await openStore();
  network.calls.length = 0;
  const result = await paste.pasteIntoStore(clipOf('https://news.example.com/2026/lanterns', 'Lanterns on the Harbour - Example Gazette', articlePage()), store, clock);
  assert.equal(result.ok, true);
  assert.match(result.id, /^phone-[0-9a-f]{16}$/);
  assert.equal(result.title, 'Lanterns on the Harbour');
  assert.equal(result.replaced, false);
  const info = store.info(result.id);
  assert.equal(info.phone, true);
  assert.equal(info.pinned, true, 'the only copy: never evicted');
  assert.equal(info.source, 'link');
  assert.equal(info.kind, 'article');
  assert.equal(info.engine, 'browser');
  assert.equal(info.sourceLabel, 'news.example.com');
  const doc = await store.getDoc(result.id);
  assert.equal(doc.url, 'https://news.example.com/2026/lanterns');
  assert.match(doc.text, /^# Lanterns on the Harbour\n/);
  assert.match(doc.text, /## Getting there/);
  assert.doesNotMatch(doc.text, /secret-tracker-code|Home World|Copyright Example Gazette/);
  // The same text the bridge makes from the same page (one converter for both).
  const bridgeSide = (await import('../bridge/reader-markdown.mjs')).pageArticle(articlePage(), 'https://news.example.com/2026/lanterns');
  assert.equal(doc.text, bridgeSide.markdown);
  assert.deepEqual(plain(doc.structure.contents.map(c => c.title)), ['Lanterns on the Harbour', 'Getting there']);
  assert.equal(store.status().phoneOnly, 1);
  // The same page again: the same copy, replaced, its place kept.
  await store.recordPosition(result.id, 40, doc.text.length, false);
  const again = await paste.pasteIntoStore(clipOf('https://news.example.com/2026/lanterns', 'x', articlePage()), store, clock);
  assert.equal(again.id, result.id);
  assert.equal(again.replaced, true);
  assert.equal(store.list().length, 1);
  assert.equal((await store.getDoc(result.id)).position, 40);
  assert.deepEqual(network.calls, [], 'no network call: nothing leaves the phone');
});

test('paste: plain article text is saved as text; junk and pages with no article are refused with a reason', async () => {
  const store = await openStore();
  const text = `Notes from the harbour\r\n\r\n\r\n${PARAGRAPH}\u0007\n`;
  const result = await paste.pasteIntoStore(text, store, clock);
  assert.equal(result.ok, true);
  assert.equal(result.title, 'Notes from the harbour');
  const info = store.info(result.id);
  assert.equal(info.kind, 'text');
  assert.equal(info.source, 'text');
  assert.equal(info.engine, 'plain');
  assert.equal((await store.getDoc(result.id)).text, `Notes from the harbour\n\n${PARAGRAPH}\n`);
  assert.deepEqual(plain(await paste.pasteIntoStore('ok', store)), { ok: false, reason: 'short' });
  assert.deepEqual(plain(await paste.pasteIntoStore(clipOf('https://news.example.com/menu', 'Menu', '<html><body><nav>Home</nav></body></html>'), store)), { ok: false, reason: 'no-article' });
  assert.deepEqual(plain(await paste.pasteIntoStore(text, null)), { ok: false, reason: 'no-store' });
  assert.equal(store.list().length, 1);
});

test('paste: the glasses read a phone-only copy from the phone, with its contents, even while the bridge is there', async () => {
  const store = await openStore();
  const { id } = await paste.pasteIntoStore(clipOf('https://news.example.com/2026/lanterns', 'L', articlePage()), store, clock);
  const bridgeCalls = [];
  const api = { reader: { doc: async () => { bridgeCalls.push('doc'); throw new Error('not found'); }, position: async () => { bridgeCalls.push('position'); return { ok: true }; } } };
  const { DocReader } = load('reader-module.ts', { TextEncoder, setTimeout: () => 0, clearTimeout() {},
    require: name => ({ './api': { api }, './i18n': i18n, './chat': { chatTime: () => '12:00', phoneTimeZone: () => 'UTC' } })[name] });
  const link = {
    offline: docId => docId.startsWith('phone-'),
    unreachable: offline.isUnreachable,
    read: async docId => { const doc = await store.getDoc(docId); return doc && { id: doc.id, title: doc.title, text: doc.text, engine: doc.engine, position: doc.position, kind: doc.kind, structure: doc.structure }; },
    keep() {},
    position: (docId, position, length, synced) => store.recordPosition(docId, position, length, synced),
  };
  const reader = new DocReader(offline.infoToItem(store.info(id)), link);
  const content = await reader.load();
  assert.match(content.text, /^# Lanterns on the Harbour/);
  assert.equal(reader.fromPhone, true);
  assert.equal(reader.statusText(), 'Read from the phone');
  assert.deepEqual(plain(reader.structure.contents.map(c => c.title)), ['Lanterns on the Harbour', 'Getting there']);
  reader.turned(120, true);
  await reader.flush();
  assert.deepEqual(bridgeCalls, [], 'no bridge call for a phone-only copy');
  assert.equal(store.info(id).position, 120);
  assert.equal(store.pendingQueue().positions[id].position, 120, 'the place goes up with the copy later');
});

// ---- The upload when the bridge is back ----
async function storeWithCopy() {
  const store = await openStore();
  const pasted = await paste.pasteIntoStore(clipOf('https://news.example.com/2026/lanterns', 'L', articlePage()), store, clock);
  await store.recordPosition(pasted.id, 200, undefined, false);
  await store.changeBookmark(pasted.id, { action: 'add', offset: 150 });
  return { store, id: pasted.id };
}

test('upload: unreachable keeps the copy and ends the run; a refusal is retried next run; success moves the copy to the PC id', async () => {
  const { store, id } = await storeWithCopy();
  const sent = [];
  let mode = 'away';
  const api = { phoneCopy: async input => {
    sent.push(plain(input));
    if (mode === 'away') throw new TypeError('Failed to fetch');
    if (mode === 'refuse') throw new Error('text over 2 MB');
    if (mode === 'old') throw new Error('not found');
    return { ok: true, id: 'abcdef0123456789', title: 'Lanterns on the Harbour', existing: false, position: 200,
      bookmarks: [{ id: 'b1', offset: 150, label: 'pc label' }] };
  } };
  let result = await syncModule.uploadPhoneCopies(store, api);
  assert.equal(result.unreachable, true);
  assert.ok(store.has(id));
  mode = 'refuse';
  result = await syncModule.uploadPhoneCopies(store, api);
  assert.equal(result.failed, 1);
  assert.equal(result.error, 'text over 2 MB');
  assert.ok(store.has(id), 'still on the phone, tried again next run');
  mode = 'old';
  result = await syncModule.uploadPhoneCopies(store, api);
  assert.equal(result.unsupported, true);
  assert.ok(store.has(id));
  assert.equal(sent[0].phoneId, id);
  assert.equal(sent[0].kind, 'article');
  assert.equal(sent[0].url, 'https://news.example.com/2026/lanterns');
  assert.equal(sent[0].position, 200);
  assert.equal(sent[0].opened, true);
  assert.deepEqual(sent[0].bookmarks, [{ offset: 150 }]);
  mode = 'ok';
  result = await syncModule.uploadPhoneCopies(store, api);
  assert.equal(result.uploaded, 1);
  assert.equal(store.has(id), false);
  const moved = store.info('abcdef0123456789');
  assert.equal(moved.phone, undefined);
  assert.equal(moved.pinned, true, 'the phone copy stays');
  assert.equal(moved.position, 200);
  const doc = await store.getDoc('abcdef0123456789');
  assert.match(doc.text, /^# Lanterns on the Harbour/);
  assert.deepEqual(plain(doc.bookmarks), [{ id: 'b1', offset: 150, label: 'pc label' }]);
  assert.deepEqual(plain(store.pendingQueue()), { positions: {}, bookmarks: [] }, 'the queue of the phone id went up with it');
  assert.equal(store.status().phoneOnly, 0);
  assert.equal((await syncModule.uploadPhoneCopies(store, api)).uploaded, 0, 'nothing left to send');
});

test('upload: a PC document already on the phone keeps its copy; the phone-only one goes (no double copies)', async () => {
  const { store, id } = await storeWithCopy();
  await store.saveDoc({ item: { id: 'feedface00000001', title: 'From the PC', kind: 'article', source: 'link', engine: 'readability', addedAt: clock, opened: false, position: 0, length: 4 },
    doc: { text: 'Body', position: 0 } });
  await syncModule.uploadPhoneCopies(store, { phoneCopy: async () => ({ ok: true, id: 'feedface00000001', existing: true, position: 0, bookmarks: [] }) });
  assert.deepEqual(plain(store.list().map(i => i.id)), ['feedface00000001']);
  assert.equal(store.info('feedface00000001').pinned, true);
  assert.equal(store.has(id), false);
});

test('sync: phone-only copies go up before the queue, whose phone ids are never sent as places', async () => {
  const { store } = await storeWithCopy();
  const calls = [];
  const api = {
    phoneCopy: async () => { calls.push('phoneCopy'); return { ok: true, id: 'abcdef0123456789', position: 200, bookmarks: [] }; },
    item: async docId => { calls.push(`item ${docId}`); return { ok: true, item: { id: docId, status: 'ready', length: 1, opened: true, position: 200, title: 'L', engine: 'browser' } }; },
    position: async docId => { calls.push(`position ${docId}`); return { ok: true }; },
    changeBookmark: async docId => { calls.push(`bookmark ${docId}`); return { ok: true, items: [] }; },
    bookmarks: async () => ({ ok: true, items: [] }), doc: async () => ({ ok: true, text: 'x', position: 0 }),
    news: async () => ({ feeds: [] }), newsList: async () => ({ items: [] }),
  };
  const result = await syncModule.syncOffline(store, api, { yieldNow: async () => {}, now });
  assert.equal(result.uploaded, 1);
  assert.equal(calls[0], 'phoneCopy');
  assert.ok(!calls.some(call => /phone-/.test(call)), calls.join(', '));
  // A bridge without the route (before 2026-12-19): the app leaves phoneCopy out and nothing is uploaded.
  const { store: other, id } = await storeWithCopy();
  const quiet = await syncModule.syncOffline(other, { ...api, phoneCopy: undefined }, { yieldNow: async () => {}, now });
  assert.equal(quiet.uploaded, 0);
  assert.ok(other.has(id));
  assert.equal(quiet.error, '');
});

// ---- The bridge's side: POST /api/reader/phone-copy ----
function bridgeLibrary(t) {
  const reader = createReader({ folder: false }, { dir: tempDir(t), log: () => {}, engines: noEngines });
  t.after(() => reader.close());
  const q = text => new URLSearchParams(text);
  return {
    reader,
    copy: body => reader.routes['POST /api/reader/phone-copy'](null, body),
    list: async () => (await reader.routes['GET /api/reader/list'](q('page=0'))).items,
    doc: id => reader.routes['GET /api/reader/doc'](q(`id=${id}`)),
  };
}
const ARTICLE_TEXT = `# Lanterns on the Harbour\n\n${PARAGRAPH}\n\n${PARAGRAPH}\n`;
const upload = over => ({ phoneId: 'phone-0123456789abcdef', kind: 'article', title: 'Lanterns on the Harbour', text: ARTICLE_TEXT,
  url: 'https://news.example.com/2026/lanterns', addedAt: Date.UTC(2026, 11, 18), position: 30, opened: true, bookmarks: [{ offset: 50 }], ...over });

test('bridge: a phone copy becomes a ready document with its place and bookmarks; a retry answers with the same one', async t => {
  const lib = bridgeLibrary(t);
  const first = await lib.copy(upload());
  assert.equal(first.ok, true);
  assert.equal(first.existing, false);
  assert.equal(first.position, 30);
  assert.equal(first.length, ARTICLE_TEXT.length);
  assert.deepEqual(first.bookmarks.map(b => b.offset), [50]);
  const items = await lib.list();
  assert.equal(items.length, 1);
  assert.equal(items[0].status, 'ready');
  assert.equal(items[0].engine, 'browser', "'[Web|Chrome]': the phone's Chrome sent it");
  assert.equal(items[0].opened, true);
  assert.equal(items[0].addedAt, Date.UTC(2026, 11, 18));
  const doc = await lib.doc(first.id);
  assert.equal(doc.text, ARTICLE_TEXT);
  assert.equal(doc.url, 'https://news.example.com/2026/lanterns');
  const retry = await lib.copy(upload());
  assert.equal(retry.id, first.id);
  assert.equal(retry.existing, true);
  assert.deepEqual(retry.bookmarks.map(b => b.offset), [50], 'no double bookmark');
  assert.equal((await lib.list()).length, 1);
});

test('bridge: dedupe by address and by text; a failed link is filled by the phone copy; the PC place wins once opened', async t => {
  const lib = bridgeLibrary(t);
  const a = await lib.copy(upload());
  // Another phone copy of the same address (another phone, or the id of an older app): the same document.
  const sameUrl = await lib.copy(upload({ phoneId: 'phone-1111111111111111', position: 99, bookmarks: [{ offset: 10 }] }));
  assert.equal(sameUrl.id, a.id);
  assert.equal(sameUrl.position, 30, 'the PC copy was opened: its place stays');
  assert.deepEqual(sameUrl.bookmarks.map(b => b.offset), [10, 50], 'bookmarks merged');
  // Pasted text: the same text twice is one document.
  const text = `Notes from the harbour\n\n${PARAGRAPH}\n`;
  const t1 = await lib.copy(upload({ phoneId: 'phone-2222222222222222', kind: 'text', url: undefined, title: 'Notes', text, bookmarks: [] }));
  const t2 = await lib.copy(upload({ phoneId: 'phone-3333333333333333', kind: 'text', url: undefined, title: 'Notes', text, bookmarks: [] }));
  assert.equal(t2.id, t1.id);
  assert.equal(t2.existing, true);
  assert.equal((await lib.list()).length, 2);
});

test('bridge: a failed link record takes the phone\'s text', async t => {
  const fetch = async () => { throw new Error('blocked'); };
  const reader = createReader({ folder: false }, { dir: tempDir(t), log: () => {}, engines: noEngines, fetch, checkPublic: async () => {} });
  t.after(() => reader.close());
  const q = text => new URLSearchParams(text);
  const { id } = await reader.routes['POST /api/reader/add'](null, { url: 'https://news.example.com/2026/lanterns' });
  for (let i = 0; i < 200; i++) {
    const item = (await reader.routes['GET /api/reader/list'](q('page=0'))).items.find(entry => entry.id === id);
    if (item?.status === 'failed') break;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  const answer = await reader.routes['POST /api/reader/phone-copy'](null, upload());
  assert.equal(answer.id, id);
  assert.equal(answer.existing, true);
  const item = (await reader.routes['GET /api/reader/list'](q('page=0'))).items.find(entry => entry.id === id);
  assert.equal(item.status, 'ready');
  assert.equal(item.engine, 'browser');
  assert.equal((await reader.routes['GET /api/reader/doc'](q(`id=${id}`))).text, ARTICLE_TEXT);
});

test('bridge: bad phone copies are refused', async t => {
  const lib = bridgeLibrary(t);
  const refused = async (body, message) => assert.rejects(() => lib.copy(body), error => error.code === message, message);
  await refused(upload({ phoneId: 'abcdef0123456789' }), 'bad phone copy');
  await refused(upload({ kind: 'pdf' }), 'bad kind');
  await refused(upload({ text: 42 }), 'bad text');
  await refused(upload({ text: '   ' }), 'empty text');
  await refused(upload({ url: 'http://news.example.com/a' }), 'https pages only');
  await refused(upload({ url: 'not a url' }), 'not a URL');
  await refused(upload({ kind: 'text' }), 'bad request');
  await refused(upload({ text: 'x'.repeat(3 * 1024 * 1024) }), 'text over 2 MB');
  await refused(upload({ bookmarks: 'x' }), 'bad bookmark');
  assert.equal((await lib.list()).length, 0);
});

// ---- The phone card ----
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
function card({ offered = true, clipboard = {}, save } = {}) {
  const { document } = parseHTML(INDEX);
  const saved = [];
  document.execCommand = () => false;
  const phonePaste = load('phone-paste.ts', { require: name => ({ './i18n': i18n, './reader-paste': paste, './reader-file-phone': fileModule })[name] });
  const deps = { offered: () => offered, save: save ?? (async raw => { saved.push(raw); return { ok: true, id: 'phone-0', title: 'Lanterns', replaced: false }; }), saved: () => saved.push('refresh') };
  const ui = phonePaste.createPhonePaste(deps, document, () => clipboard);
  const el = id => document.getElementById(id);
  const click = async id => { el(id).dispatchEvent(new document.defaultView.Event('click')); await settle(); };
  return { ui, el, click, saved, document, phonePaste };
}

test('phone card: Paste article reads the clipboard; a refusing WebView gets the paste box; the setup code follows the language', async () => {
  i18n.setLang('en');
  const ok = card({ clipboard: { readText: async () => 'HUDDESK1 copy' } });
  ok.ui.render(true);
  assert.equal(ok.el('paste-card').hidden, false);
  assert.match(ok.el('paste-code').value, /^javascript:\(function hudDeskCopy/);
  await ok.click('paste-read');
  assert.deepEqual(ok.saved, ['HUDDESK1 copy', 'refresh']);
  assert.equal(ok.el('paste-status').textContent, 'Saved on this phone: Lanterns');
  assert.equal(ok.el('paste-box').hidden, true);

  const refused = card({ clipboard: { readText: async () => { throw new Error('NotAllowedError'); } } });
  refused.ui.render(true);
  await refused.click('paste-read');
  assert.equal(refused.el('paste-box').hidden, false);
  assert.equal(refused.el('paste-status').textContent, i18n.t('pasteNoRead'));
  refused.el('paste-input').value = 'pasted by hand';
  await refused.click('paste-save');
  assert.deepEqual(refused.saved, ['pasted by hand', 'refresh']);
  assert.equal(refused.el('paste-box').hidden, true);
  assert.equal(refused.el('paste-input').value, '');

  const empty = card({ clipboard: { readText: async () => '' } });
  await empty.click('paste-read');
  assert.equal(empty.el('paste-box').hidden, false);
  assert.equal(empty.el('paste-status').textContent, i18n.t('pasteEmpty'));
  const none = card({ clipboard: undefined });
  await none.click('paste-read');
  assert.equal(none.el('paste-box').hidden, false);

  const failing = card({ clipboard: { readText: async () => 'x' }, save: async () => ({ ok: false, reason: 'link-only' }) });
  await failing.click('paste-read');
  assert.equal(failing.el('paste-status').textContent, i18n.t('pasteLinkOnly'));

  const off = card({ offered: false });
  off.ui.render(true);
  assert.equal(off.el('paste-card').hidden, true);
  const away = card();
  away.ui.render(false);
  assert.equal(away.el('paste-card').hidden, true, 'only on the Reader page');

  i18n.setLang('de');
  const german = card();
  german.ui.render(true);
  assert.ok(german.el('paste-code').value.includes(paste.asciiLiteral(i18n.t('pasteBmDone'))));
  i18n.setLang('en');
});

test('phone card: every result has a message in all nine languages', () => {
  const { phonePaste } = card();
  const reasons = ['empty', 'cut', 'version', 'format', 'not-https', 'too-large', 'short', 'link-only', 'no-article', 'no-space', 'no-store'];
  for (const lang of LANGS) {
    i18n.setLang(lang);
    for (const reason of reasons) {
      const text = phonePaste.pasteMessage({ ok: false, reason });
      assert.ok(text && !/^paste/.test(text), `${lang} ${reason}`);
    }
    assert.match(phonePaste.pasteMessage({ ok: true, title: 'T', replaced: false, uploaded: true }), /T/);
  }
  i18n.setLang('en');
});

// ---- The tier switch ----
test('tier switch: one constant, free by default; plus limits Save from Chrome to the HUD Desk+ build', () => {
  assert.equal(paste.READER_PHONE_SAVE_TIER, 'free');
  assert.equal(paste.phoneSaveOffered(false), true);
  assert.equal(paste.phoneSaveOffered(true), true);
  assert.equal(paste.phoneSaveOffered(false, 'plus'), false);
  assert.equal(paste.phoneSaveOffered(true, 'plus'), true);
  const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /const phoneSaveOn = \(\) => !demoConnection && phoneSaveOffered\(PLUS_BUILD\);/, 'main.ts reads the switch with the Plus build flag');
});

test('ids: a phone copy id is stable, never a bridge id', () => {
  assert.equal(paste.phoneCopyId('url\nhttps://news.example.com/a'), paste.phoneCopyId('url\nhttps://news.example.com/a'));
  assert.notEqual(paste.phoneCopyId('url\nhttps://news.example.com/a'), paste.phoneCopyId('url\nhttps://news.example.com/b'));
  assert.equal(paste.isPhoneCopyId(paste.phoneCopyId('x')), true);
  assert.equal(paste.isPhoneCopyId('abcdef0123456789'), false);
});

// ---- Open a file without the PC (2026-12-19, added scope: app/src/reader-file-phone.ts) ----
const { articlePdf, makePdf, scannedPdf } = await import('./pdf-fixture.mjs');
const pdfCore = await import('../app/src/reader-pdf-core.mjs');
const fileModule = load('reader-file-phone.ts', { URL, TextDecoder, btoa, atob, require: name => ({
  './reader-paste': paste, './reader-pdf-core.mjs': pdfCore, './reader-structure-core.mjs': structureCore, './reader-markdown-core.mjs': core,
})[name] });
// pdf.js as Node runs it (the bridge's copy); the phone loads the same library lazily (reader-pdf-load.ts).
let pdfLoads = 0;
const loadPdf = async () => { pdfLoads++; return import('pdfjs-dist/legacy/build/pdf.mjs'); };
const fileOf = (name, bytes, type = '') => ({ name, size: bytes.length, type, arrayBuffer: async () => Uint8Array.from(bytes).buffer });

test('open a file: a PDF with a text layer is read on the phone (pages, title, original kept) and saved as a phone-only copy', async () => {
  const store = await openStore();
  const progress = [];
  network.calls.length = 0;
  const result = await fileModule.openFileIntoStore(fileOf('field-notes.pdf', articlePdf()), store, loadPdf, { now: clock, progress: (done, total) => progress.push(`${done}/${total}`) });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.title, 'Synthetic Field Notes');
  assert.equal(result.pages, 2);
  assert.deepEqual(progress, ['1/2', '2/2']);
  const info = store.info(result.id);
  assert.equal(info.kind, 'pdf');
  assert.equal(info.engine, 'text', "the status row says 'Text layer (local)'");
  assert.equal(info.source, 'upload');
  assert.equal(info.phone, true);
  assert.equal(info.pinned, true);
  assert.equal(info.file.name, 'field-notes.pdf');
  const doc = await store.getDoc(result.id);
  // The same text the bridge makes from the same PDF (one text-layer reader for both).
  const bridgePdf = await (await import('../bridge/reader-pdf.mjs')).pdfToMarkdown(articlePdf());
  assert.equal(doc.text, bridgePdf.markdown);
  assert.equal(doc.structure.pages.length, 2, 'page starts: Go to page and find show the page');
  assert.deepEqual(plain(doc.structure.contents.map(c => c.title)), ['Quarterly Field Notes', 'Second Page Heading']);
  assert.deepEqual(Buffer.from(fileModule.fromBase64(await store.getFile(result.id))), articlePdf(), 'the original stays for the PC');
  assert.ok(info.bytes > (await store.getFile(result.id)).length, 'the original counts toward the space used');
  assert.deepEqual(network.calls, []);
  // The outline gives the contents where the PDF has one.
  const outlined = await fileModule.openFileIntoStore(fileOf('o.pdf', makePdf([[{ text: 'Intro text on page one for the outline test.', y: 700 }], [{ text: 'Appendix text on page two of the outline test.', y: 700 }]], { outline: true })), store, loadPdf);
  assert.deepEqual(plain((await store.getDoc(outlined.id)).structure.contents.map(c => c.title)), ['Introduction from outline', 'Appendix from outline']);
  // The same file again: the same copy.
  const again = await fileModule.openFileIntoStore(fileOf('renamed.pdf', articlePdf()), store, loadPdf);
  assert.equal(again.id, result.id);
  assert.equal(again.replaced, true);
  assert.equal((await store.getFile(result.id)) !== null, true);
});

test('open a file: a scan, a password, too large, the wrong kind and an empty file are refused; pdf.js loads only for a PDF', async () => {
  const store = await openStore();
  pdfLoads = 0;
  const text = await fileModule.openFileIntoStore(fileOf('notes.txt', Buffer.from(`Harbour notes\n\n${PARAGRAPH}\n`)), store, loadPdf);
  assert.equal(text.ok, true);
  assert.equal(store.info(text.id).kind, 'text');
  const md = await fileModule.openFileIntoStore(fileOf('plan.md', Buffer.from(`# Plan\n\n## Step one\n\n${PARAGRAPH}\n`)), store, loadPdf);
  assert.equal(store.info(md.id).kind, 'markdown');
  assert.deepEqual(plain((await store.getDoc(md.id)).structure.contents.map(c => c.title)), ['Plan', 'Step one']);
  const html = await fileModule.openFileIntoStore(fileOf('saved.html', Buffer.from(articlePage())), store, loadPdf);
  assert.equal(html.ok, true);
  assert.match((await store.getDoc(html.id)).text, /^# Lanterns on the Harbour/);
  assert.equal(pdfLoads, 0, 'no pdf.js for text, Markdown or HTML');
  const reason = async file => (await fileModule.openFileIntoStore(file, store, loadPdf)).reason;
  assert.equal(await reason(fileOf('scan.pdf', scannedPdf())), 'file-no-text');
  assert.equal(pdfLoads, 1);
  assert.equal(await reason(fileOf('broken.pdf', Buffer.from('%PDF-1.4 not really'))), 'file-unreadable');
  let read = false;
  assert.equal(await reason({ name: 'big.pdf', size: fileModule.PHONE_FILE_MAX_BYTES + 1, arrayBuffer: async () => { read = true; return new ArrayBuffer(0); } }), 'file-too-large');
  assert.equal(read, false, 'a file over the cap is not read');
  assert.equal(await reason(fileOf('letter.docx', Buffer.from('PK...'))), 'file-kind');
  assert.equal(await reason(fileOf('empty.txt', Buffer.alloc(0))), 'file-empty');
  assert.equal(await reason({ ...fileOf('x.pdf', articlePdf()) }), undefined);
  assert.equal((await fileModule.openFileIntoStore(fileOf('a.pdf', articlePdf()), null, loadPdf)).reason, 'no-store');
  assert.deepEqual(plain(store.list().map(i => i.kind).sort()), ['markdown', 'pdf', 'text', 'text']);
});

test('open a file: pdf.js is a lazy chunk, never a static import of the app', () => {
  const loader = readFileSync(new URL('../app/src/reader-pdf-load.ts', import.meta.url), 'utf8');
  assert.match(loader, /import\('pdfjs-dist\/legacy\/build\/pdf\.mjs'\)/);
  const { readdirSync } = require('node:fs');
  for (const name of readdirSync(new URL('../app/src/', import.meta.url)).filter(file => /\.(ts|mjs)$/.test(file))) {
    const source = readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /^import [^;]*from 'pdfjs-dist/m, `${name}: static pdf.js import`);
  }
});

test('open a file: a phone PDF goes up as the PDF itself; its place and bookmarks follow through the queue', async () => {
  const store = await openStore();
  const { id } = await fileModule.openFileIntoStore(fileOf('field-notes.pdf', articlePdf()), store, loadPdf);
  const text = (await store.getDoc(id)).text;
  await store.recordPosition(id, 40, text.length, false);
  await store.changeBookmark(id, { action: 'add', offset: 20 });
  const uploads = [];
  const api = {
    phoneCopy: async () => { throw new Error('a PDF must not go as text'); },
    upload: async (name, bytes) => { uploads.push([name, Buffer.from(bytes)]); return { ok: true, id: '0123456789abcdef', existing: false }; },
  };
  const result = await syncModule.uploadPhoneCopies(store, api);
  assert.equal(result.uploaded, 1, JSON.stringify(result));
  assert.equal(uploads[0][0], 'field-notes.pdf');
  assert.deepEqual(uploads[0][1], articlePdf());
  assert.equal(store.has(id), false);
  assert.equal(store.info('0123456789abcdef').file, undefined);
  assert.equal(await store.getFile(id), null, 'the original leaves the phone once the PC has it');
  const queue = plain(store.pendingQueue());
  assert.deepEqual(queue.positions['0123456789abcdef'].position, 40);
  assert.equal(queue.positions['0123456789abcdef'].length, text.length, 'the PC scales the place to its own text');
  assert.deepEqual(queue.bookmarks.map(b => [b.id, b.change.action, b.change.offset]), [['0123456789abcdef', 'add', 20]]);
  // Without the upload route (a bridge with no readerFiles), the text goes up instead.
  const other = await openStore();
  const second = await fileModule.openFileIntoStore(fileOf('field-notes.pdf', articlePdf()), other, loadPdf);
  const sent = [];
  await syncModule.uploadPhoneCopies(other, { phoneCopy: async input => { sent.push(input); return { ok: true, id: 'aaaaaaaaaaaaaaaa', position: 0, bookmarks: [] }; } });
  assert.equal(sent[0].kind, 'text');
  assert.equal(sent[0].phoneId, second.id);
});

test('phone card: Open a file uses the file picker and reports the result', async () => {
  i18n.setLang('en');
  const { document } = parseHTML(INDEX);
  const phonePaste = load('phone-paste.ts', { require: name => ({ './i18n': i18n, './reader-paste': paste, './reader-file-phone': fileModule })[name] });
  const opened = [];
  const ui = phonePaste.createPhonePaste({ offered: () => true, save: async () => ({ ok: false, reason: 'empty' }),
    openFile: async (file, progress) => { progress(1, 2); opened.push(file.name); return { ok: false, reason: 'file-no-text' }; } }, document, () => undefined);
  ui.render(true);
  const input = document.getElementById('paste-file-input');
  assert.equal(document.getElementById('paste-pdf').hidden, false);
  assert.match(input.getAttribute('accept'), /\.pdf/);
  let picked = 0;
  input.click = () => { picked++; };
  document.getElementById('paste-file').dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(picked, 1);
  Object.defineProperty(input, 'files', { value: [fileOf('scan.pdf', scannedPdf())], configurable: true });
  input.dispatchEvent(new document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(opened, ['scan.pdf']);
  assert.equal(document.getElementById('paste-file-status').textContent, 'This PDF has no text layer; open it with the PC for OCR.');
  assert.equal(document.getElementById('paste-status').textContent, '', 'the web-article block keeps its own line');
  assert.notEqual(document.getElementById('paste-file').closest('.paste-part'), document.getElementById('paste-read').closest('.paste-part'), 'two separate blocks');
  for (const lang of LANGS) {
    i18n.setLang(lang);
    for (const reason of ['file-kind', 'file-too-large', 'file-empty', 'file-no-text', 'file-password', 'file-unreadable']) {
      assert.ok(!/^file/.test(phonePaste.fileMessage({ ok: false, reason })), `${lang} ${reason}`);
    }
  }
  i18n.setLang('en');
  const without = phonePaste.createPhonePaste({ offered: () => true, save: async () => ({ ok: true }) }, parseHTML(INDEX).document, () => undefined);
  assert.ok(without);
});
