// Reading without the PC, part 2 (2026-12-07, worker reader-offline): the sync (app/src/offline-sync.ts), the DocReader's phone link
// (app/src/reader-module.ts), the words in nine languages and Settings > Reader > Offline reading (app/src/phone-offline.ts).
// The store itself is in tests/reader-offline.test.mjs. Synthetic documents; no network, no news site.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };
const plain = value => JSON.parse(JSON.stringify(value));
const { exports: i18n } = loadI18n();
const offline = load('offline-store.ts', { TextEncoder, URL, Intl });
const syncModule = load('offline-sync.ts', { setTimeout, require: () => offline });
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
const MB = 1024 * 1024;
const DAY = 86_400_000;

let clock = Date.UTC(2026, 11, 7, 12);
const now = () => clock;
const text = (n, ch = 'a') => ch.repeat(n);
const item = (id, over = {}) => ({ id, title: `Document ${id}`, kind: 'article', source: 'link', engine: 'readability', addedAt: clock, opened: false, position: 0, length: 100, status: 'ready', ...over });
const docOf = (body, over = {}) => ({ ok: true, text: body, position: 0, ...over });
function sdkStorage() {
  const map = new Map();
  return { map, get: async key => map.get(key) ?? '', set: async (key, value) => { map.set(key, value); return true; } };
}
async function openStore({ limitMb } = {}) {
  const store = await offline.OfflineStore.open(offline.createSdkBackend(sdkStorage(), 4096), { now });
  if (limitMb) await store.setLimitMb(limitMb);
  return { store };
}

// ---- The sync ----
function bridge(state) {
  const calls = { position: [], bookmarks: [], doc: [], item: [], inflight: 0, maxInflight: 0, lists: 0 };
  const away = () => { if (state.away) throw new TypeError('Failed to fetch'); };
  const track = async fn => {
    calls.inflight++;
    calls.maxInflight = Math.max(calls.maxInflight, calls.inflight);
    await new Promise(resolve => setImmediate(resolve));
    calls.inflight--;
    return fn();
  };
  return { calls, api: {
    news: async () => { away(); return { ok: true, preload: 10, presets: [], feeds: state.feeds ?? [] }; },
    newsList: async (feed, page) => {
      away(); calls.lists++;
      const all = state.lists?.[feed] ?? [];
      return { ok: true, feed: { id: feed, name: feed }, items: all.slice(page * 20, (page + 1) * 20), hasMore: (page + 1) * 20 < all.length, total: all.length, refreshedAt: 1 };
    },
    doc: id => track(() => { away(); calls.doc.push(id); if (!state.docs?.[id]) throw new Error('not found'); return state.docs[id]; }),
    item: id => track(() => { away(); calls.item.push(id); if (!state.items?.[id]) throw new Error('not found'); return { ok: true, item: state.items[id] }; }),
    position: async (id, position, length) => { away(); calls.position.push([id, position, length]); return { ok: true }; },
    bookmarks: async id => { away(); return { ok: true, items: state.bookmarks?.[id] ?? [] }; },
    changeBookmark: async (id, change) => { away(); calls.bookmarks.push([id, plain(change)]); const items = [{ id: 'srv1', offset: change.offset ?? 0, label: 'server' }]; (state.bookmarks ??= {})[id] = items; return { ok: true, items }; },
  } };
}
const headline = (n, state = 'ready') => ({ key: `k${n}`, title: `Story ${n}`, state, publishedAt: clock - n * 60_000, ...(state === 'ready' && { id: `n${n}` }) });
function newsState(ready = 5) {
  const lists = { f1: [...Array.from({ length: ready }, (_, i) => headline(i + 1)), headline(90, 'new'), headline(91, 'subscriber')], f2: [headline(50)] };
  const docs = {}, items = {};
  for (const h of lists.f1.concat(lists.f2)) if (h.id) { docs[h.id] = docOf(`Text of ${h.title}`); items[h.id] = item(h.id, { title: h.title, source: 'link', length: `Text of ${h.title}`.length }); }
  return { feeds: [{ id: 'f1', name: 'Wire', preloadMode: 'ahead', refreshedAt: 5 }, { id: 'f2', name: 'Metered', preloadMode: 'open', refreshedAt: 6 }], lists, docs, items };
}

test('sync: News ready in a "Ready in advance" feed is saved a few at a time; an "open" feed fetches nothing; a second run repeats nothing', async () => {
  const { store } = await openStore();
  const state = newsState(5);
  const b = bridge(state);
  const progress = [];
  const result = await syncModule.syncOffline(store, b.api, { news: true, batch: 3, progress: note => progress.push(plain(note)), now });
  assert.equal(result.saved, 5);
  assert.equal(result.unreachable, false);
  assert.ok(b.calls.maxInflight <= 3, 'three documents at once');
  assert.equal(b.calls.doc.length, 5, 'no document of the "open" feed was read');
  assert.ok(!b.calls.doc.includes('n50'));
  assert.deepEqual(progress, [{ saved: 3, total: 5 }, { saved: 5, total: 5 }]);
  const feeds = plain(store.feeds());
  assert.deepEqual(feeds.map(f => [f.id, f.headlines.length]), [['f1', 5], ['f2', 0]]);
  assert.ok(store.list().every(row => row.newsFeed === 'f1' && row.inFeed === true && row.sourceLabel === 'Wire'));
  assert.equal(store.status().lastSyncAt, clock);
  await syncModule.syncOffline(store, b.api, { news: true, now });
  assert.equal(b.calls.doc.length, 5, 'documents already on the phone are not read again');
  // News off (a bridge without the routes): nothing is asked of the feeds.
  const lists = b.calls.lists;
  await syncModule.syncOffline(store, b.api, { news: false, now });
  assert.equal(b.calls.lists, lists);
});

test('sync: an article that left its feed stays 7 days; an opened one stays 30', async () => {
  const { store } = await openStore();
  const state = newsState(3);
  const b = bridge(state);
  await syncModule.syncOffline(store, b.api, { news: true, now });
  state.lists.f1 = state.lists.f1.filter(h => h.id !== 'n3');
  await syncModule.syncOffline(store, b.api, { news: true, now });
  assert.ok(!store.info('n3').inFeed);
  assert.equal(store.info('n1').inFeed, true);
  clock += 1000;
  await store.touch('n2');
  state.lists.f1 = [];
  clock += 8 * DAY;
  await syncModule.syncOffline(store, b.api, { news: true, now });
  assert.deepEqual(plain(store.list().map(row => row.id)), ['n2'], 'n1 and n3 left their feed unopened more than 7 days ago; n2 was opened');
});

test('sync: a full phone copy skips the rest, evicts older unpinned documents first and never the batch\'s own articles', async () => {
  const { store } = await openStore({ limitMb: 1 });
  await store.saveDoc({ item: item('old'), doc: docOf(text(400_000)) });
  await store.saveDoc({ item: item('pin'), doc: docOf(text(100_000)), pinned: true });
  const state = newsState(5);
  for (const id of ['n1', 'n2', 'n3', 'n4', 'n5']) state.docs[id] = docOf(text(250_000));
  const b = bridge(state);
  const result = await syncModule.syncOffline(store, b.api, { news: true, batch: 2, now });
  assert.equal(result.saved, 3, 'old went, pin stayed; three articles fit with the pin');
  assert.equal(result.skipped, 2);
  assert.equal(store.has('old'), false);
  assert.equal(store.has('pin'), true);
  assert.equal(store.status().overLimit, false);
});

test('sync: places and bookmarks made offline are sent first; the newest wins; the bridge\'s list replaces the stored one', async () => {
  const { store } = await openStore();
  await store.saveDoc({ item: item('a'), doc: docOf('Alpha beta gamma delta') });
  await store.saveDoc({ item: item('b'), doc: docOf('Bravo charlie') });
  await store.recordPosition('a', 6, 22, false);
  clock += 1000;
  await store.recordPosition('b', 5, 13, false);
  await store.changeBookmark('a', { action: 'add', offset: 6 });
  const state = { items: { a: item('a', { opened: true, position: 0 }), b: item('b', { opened: true, position: 9, openedAt: clock + 5000 }) }, docs: {} };
  const b = bridge(state);
  const result = await syncModule.syncOffline(store, b.api, { news: false, now });
  assert.deepEqual(plain(b.calls.position), [['a', 6, 22]], 'b was read on another device later: its newer place stays');
  assert.equal(result.sent, 2, 'a place and a bookmark');
  assert.equal(result.dropped, 1);
  assert.equal(store.info('b').position, 9, 'the phone takes the newer place');
  assert.deepEqual(plain(b.calls.bookmarks), [['a', { action: 'add', offset: 6 }]]);
  assert.equal(store.queued(), 0);
  assert.deepEqual(plain(await store.bookmarks('a')).map(m => m.id), ['srv1'], 'the temporary id is replaced by the bridge\'s');
});

test('sync: the bridge away ends the run quietly and keeps the queue; a document the PC no longer has drops its queued place', async () => {
  const { store } = await openStore();
  await store.saveDoc({ item: item('a'), doc: docOf('Alpha') });
  await store.recordPosition('a', 2, 5, false);
  const state = { items: {}, docs: {}, away: true };
  const b = bridge(state);
  const before = store.status().lastSyncAt;
  const result = await syncModule.syncOffline(store, b.api, { news: true, now });
  assert.equal(result.unreachable, true);
  assert.equal(store.queued(), 1);
  assert.equal(store.status().lastSyncAt, before, 'a run that never reached the bridge is not a sync');
  state.away = false;
  const second = await syncModule.syncOffline(store, b.api, { news: false, now });
  assert.equal(second.dropped, 1, 'the PC answers "not found": the place is dropped, the run goes on');
  assert.equal(store.queued(), 0);
  assert.equal(store.status().lastSyncAt, clock);
});

test('sync: a text the bridge made better is fetched again; a place read elsewhere is taken; a cancelled run stops', async () => {
  const { store } = await openStore();
  await store.saveDoc({ item: item('o', { length: 5, engine: 'text', kind: 'pdf', source: 'library' }), doc: docOf('short'), used: true });
  await store.saveDoc({ item: item('p', { length: 4 }), doc: docOf('pins'), pinned: true });
  const state = { items: { o: item('o', { length: 20, engine: 'marker', kind: 'pdf', source: 'library' }), p: item('p', { length: 4, opened: true, position: 3 }) },
    docs: { o: docOf('a much longer text') }, bookmarks: { o: [{ id: 'm1', offset: 0, label: 'start' }] } };
  const b = bridge(state);
  const result = await syncModule.syncOffline(store, b.api, { news: false, now });
  assert.equal(result.refreshed, 1);
  assert.equal((await store.getDoc('o')).text, 'a much longer text');
  assert.equal(store.info('o').engine, 'marker');
  assert.equal(store.info('p').position, 3);
  assert.equal(store.info('p').pinned, true);
  assert.deepEqual(plain(await store.bookmarks('o')), [{ id: 'm1', offset: 0, label: 'start' }]);
  const stopped = await syncModule.syncOffline(store, bridge(state).api, { news: false, now, cancelled: () => true });
  assert.equal(stopped.saved + stopped.refreshed + stopped.sent, 0);
});

// ---- The DocReader's phone link ----
const timers = [];
const readerModule = api => load('reader-module.ts', { TextEncoder, setTimeout: fn => timers.push(fn), clearTimeout() {},
  require: name => ({ './api': { api }, './i18n': i18n, './chat': { chatTime: () => '12:00', phoneTimeZone: () => 'UTC' } })[name] });
function linkFixture({ away = false, local = null, bridgeDoc = docOf('From the bridge', { position: 4 }), positionFails = false } = {}) {
  const log = { keep: [], position: [], read: [], bridgePosition: [], doc: 0 };
  const state = { away, local };
  const api = { reader: {
    doc: async () => { log.doc++; if (bridgeDoc instanceof Error) throw bridgeDoc; return bridgeDoc; },
    position: async (id, position, length) => { log.bridgePosition.push([id, position, length]); if (positionFails) throw positionFails; return { ok: true }; },
  } };
  const link = {
    offline: () => state.away,
    unreachable: offline.isUnreachable,
    read: async id => { log.read.push(id); return state.local; },
    keep: (it, doc) => log.keep.push([it.id, doc.text]),
    position: async (id, position, length, synced) => { log.position.push([id, position, length, synced]); return true; },
  };
  const { DocReader } = readerModule(api);
  return { state, log, make: (over = {}) => new DocReader(item('d1', { opened: true, ...over }), link) };
}

test('DocReader: a document read from the bridge is kept on the phone; one read from the phone says so in its status row', async () => {
  i18n.setLang('en');
  const online = linkFixture();
  const doc = online.make();
  assert.deepEqual(plain(await doc.load()), { text: 'From the bridge' });
  assert.deepEqual(plain(online.log.keep), [['d1', 'From the bridge']]);
  assert.equal(doc.fromPhone, false);
  assert.equal(doc.statusText(), ' ');
  const away = linkFixture({ away: true, local: { id: 'd1', title: 'T', text: 'Saved on the phone', position: 6, kind: 'article', engine: 'readability' } });
  const phoneDoc = away.make();
  assert.deepEqual(plain(await phoneDoc.load()), { text: 'Saved on the phone' });
  assert.equal(away.log.doc, 0, 'no call to the bridge while it is known to be away');
  assert.equal(phoneDoc.fromPhone, true);
  assert.equal(phoneDoc.position, 6);
  assert.equal(phoneDoc.statusText(), 'Read from the phone');
  assert.equal(away.log.keep.length, 0);
  const missing = linkFixture({ away: true, local: null });
  const gone = missing.make();
  assert.deepEqual(plain(await gone.load()), { text: 'This document is not saved on the phone.' });
  assert.equal(gone.real, false);
});

test('DocReader: the bridge failing mid-read falls back to the phone copy; an answer from the bridge is never replaced by it', async () => {
  i18n.setLang('en');
  const local = { id: 'd1', title: 'T', text: 'Phone copy', position: 1, kind: 'article', engine: null };
  const f = linkFixture({ bridgeDoc: new TypeError('Failed to fetch'), local });
  const doc = f.make();
  assert.deepEqual(plain(await doc.load()), { text: 'Phone copy' });
  assert.equal(doc.fromPhone, true);
  const noCopy = linkFixture({ bridgeDoc: new TypeError('Failed to fetch'), local: null });
  await assert.rejects(noCopy.make().load(), /Failed to fetch/);
  const notFound = linkFixture({ bridgeDoc: new Error('not found'), local });
  assert.deepEqual(plain(await notFound.make().load()), { text: 'This document is no longer on the PC.' });
  assert.deepEqual(plain(notFound.log.read), [], 'the PC saying "no longer here" is its answer');
  const converting = linkFixture({ bridgeDoc: new Error('converting'), local });
  assert.match((await converting.make().load()).text, /onverting/);
});

test('DocReader: a place goes to the bridge and the phone; with the bridge away it is queued on the phone and never shows "place not saved"', async () => {
  i18n.setLang('en');
  const f = linkFixture();
  const doc = f.make();
  await doc.load();
  doc.turned(9, true);
  await doc.flush();
  assert.deepEqual(plain(f.log.bridgePosition), [['d1', 9, 15]]);
  assert.deepEqual(plain(f.log.position), [['d1', 9, 15, true]], 'the phone\'s stored place follows');
  assert.equal(doc.saveFailed, false);
  // The bridge stops answering while the document is open.
  const f2 = linkFixture({ positionFails: new TypeError('Failed to fetch') });
  const d2 = f2.make();
  await d2.load();
  d2.turned(7, true);
  await d2.flush();
  assert.deepEqual(plain(f2.log.position), [['d1', 7, 15, false]], 'queued');
  assert.equal(d2.saveFailed, false);
  assert.equal(d2.item.position, 7);
  // Known away: no call at all; a document never opened is marked opened locally.
  const f3 = linkFixture({ away: true, local: { id: 'd1', title: 'T', text: 'Phone copy', position: 0, kind: 'article', engine: null } });
  const d3 = f3.make({ opened: false });
  await d3.load();
  await d3.afterDisplay();
  assert.deepEqual(plain(f3.log.bridgePosition), []);
  assert.deepEqual(plain(f3.log.position), [['d1', 0, 10, false]]);
  assert.equal(d3.item.opened, true);
  // An error that is not "away" (the bridge refused) is a failed save, as before.
  const f4 = linkFixture({ positionFails: new Error('boom') });
  const d4 = f4.make();
  await d4.load();
  d4.turned(3, true);
  await d4.flush();
  assert.equal(d4.saveFailed, true);
  assert.deepEqual(plain(f4.log.position), []);
});

// ---- Words: nine languages ----
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
  (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const textModule = load('text.ts', { TextEncoder });
const listModule = load('session-list.ts', { __APP_VERSION__: '1.0.214', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : textModule) });

test('every language: the "On phone" right column fits the native column (242 px), the menu rows fit the firmware menu (32 bytes), the short rows fit', () => {
  const { readerKindLabel } = readerModule({});
  for (const lang of LANGS) inLang(lang, () => {
    for (const kind of ['article', 'pdf', 'text', 'markdown', 'epub']) {
      const right = `[${readerKindLabel(kind)}|${i18n.t('offlineOnPhone')}]`;
      assert.ok(listModule.glassWidth(right) <= 242, `${lang}: '${right}' is ${listModule.glassWidth(right)} px`);
    }
    for (const key of ['offlineKeep', 'offlineUnkeep']) {
      assert.ok(new TextEncoder().encode(i18n.t(key)).length <= 32, `${lang}.${key} is ${new TextEncoder().encode(i18n.t(key)).length} bytes`);
      assert.ok(listModule.glassWidth(i18n.t(key)) <= 210, `${lang}.${key}: ${listModule.glassWidth(i18n.t(key))} px`);
    }
    for (const key of ['offlineEmpty', 'offlineStatusOnPhone']) assert.ok(listModule.glassWidth(i18n.t(key)) <= 300, `${lang}.${key}: ${listModule.glassWidth(i18n.t(key))} px`);
    for (const key of ['offlineKept']) assert.ok(listModule.glassWidth(i18n.t(key)) <= 242, `${lang}.${key} (the toast in row 0): ${listModule.glassWidth(i18n.t(key))} px`);
    assert.equal(new Set(['offlineKeep', 'offlineUnkeep', 'aiAsk', 'readerDelete', 'shareToChatMenu'].map(key => i18n.t(key))).size, 5, `${lang}: distinct menu rows`);
  });
});

// ---- Settings > Reader > Offline reading ----
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const STATUS = { backend: 'indexeddb', chunkChars: null, usedBytes: 12.5 * MB, limitBytes: 100 * MB, effectiveLimitBytes: 90 * MB, quotaBytes: 2048 * MB, usageBytes: 20 * MB,
  persisted: true, docs: 14, pinned: 2, news: 9, queued: 1, lastSyncAt: Date.UTC(2026, 11, 7, 9, 30), lastError: '', overLimit: false };

function phoneCopy({ offered = true, status = STATUS, why = '' } = {}) {
  const { document } = parseHTML(INDEX);
  const calls = { open: 0, sync: 0, clear: 0, limit: [] };
  const state = { offered, status: status && { ...status }, syncing: false };
  const module = load('phone-offline.ts', { document, Intl, require: name => ({ './i18n': i18n, './offline-store': offline })[name] });
  const phone = module.createPhoneOffline({
    offered: () => state.offered, status: () => state.status, why: () => why, syncing: () => state.syncing,
    open: () => { calls.open++; },
    syncNow: async () => { calls.sync++; },
    clear: async () => { calls.clear++; state.status = { ...state.status, docs: 0, pinned: 0, usedBytes: 0 }; },
    setLimitMb: async mb => { calls.limit.push(mb); state.status = { ...state.status, limitBytes: mb * MB }; },
  }, document);
  const $ = id => document.getElementById(id);
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  const lines = () => [...document.querySelectorAll('#offline-lines .note')].map(node => node.textContent);
  return { document, phone, calls, state, $, click, lines, module };
}

test('Settings > Reader > Offline reading: the storage, space, quota, protection, last sync and counts; the limit; Sync now; Clear asks first', async () => {
  i18n.setLang('en');
  const p = phoneCopy();
  p.phone.render(false);
  assert.equal(p.$('offline-copy').hidden, false);
  assert.equal(p.calls.open, 0, 'not opened while Settings is not shown');
  p.phone.render(true);
  assert.equal(p.calls.open, 1);
  p.phone.render(true);
  assert.equal(p.calls.open, 1, 'opened once');
  const lines = p.lines();
  assert.equal(lines[0], 'Storage: IndexedDB');
  assert.equal(lines[1], 'Used: 12.5 MB of 100 MB');
  assert.equal(lines[2], 'Quota the phone gives this app: 2.0 GB');
  assert.equal(lines[3], 'Protected from automatic clearing: yes');
  assert.match(lines[4], /^Last sync: .*2026/);
  assert.equal(lines[5], '14 documents saved, 2 kept on the phone, 1 changes waiting to send');
  assert.equal(lines.length, 6);
  // The note says where the documents are.
  const note = p.document.querySelector('#part-offline-fold .note').textContent;
  assert.match(note, /Even app’s storage on this phone/);
  assert.match(note, /sent nowhere/);
  // The limit control: the choices, the current one selected; a change is saved.
  const options = [...p.$('offline-limit').querySelectorAll('option')].map(option => option.getAttribute('value'));
  assert.deepEqual(options, ['25', '50', '100', '250', '500', '1000']);
  assert.equal([...p.$('offline-limit').querySelectorAll('option')].find(option => option.selected || option.hasAttribute('selected')).getAttribute('value'), '100');
  assert.equal([...p.$('offline-limit').querySelectorAll('option')].at(-1).textContent, '1 GB');
  const choices = [...p.$('offline-limit').querySelectorAll('option')];
  for (const option of choices) { option.selected = false; option.removeAttribute('selected'); }
  const pick = choices.find(option => option.getAttribute('value') === '250');
  pick.selected = true; pick.setAttribute('selected', '');
  p.$('offline-limit').dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.limit, [250]);
  assert.equal(p.lines()[1], 'Used: 12.5 MB of 250 MB');
  // Sync now.
  p.click(p.$('offline-sync'));
  await settle();
  assert.equal(p.calls.sync, 1);
  p.state.syncing = true;
  p.phone.render(true);
  assert.equal(p.$('offline-sync').disabled, true);
  assert.equal(p.lines()[4], 'Syncing…');
  p.state.syncing = false;
  // Clear asks first; Cancel changes nothing.
  p.click(p.$('offline-clear'));
  assert.equal(p.$('offline-confirm').hidden, false);
  assert.match(p.$('offline-status').textContent, /Remove every saved document and feed from this phone\?/);
  p.click(p.$('offline-clear-no'));
  assert.equal(p.$('offline-confirm').hidden, true);
  assert.equal(p.calls.clear, 0);
  p.click(p.$('offline-clear'));
  p.click(p.$('offline-clear-yes'));
  await settle();
  assert.equal(p.calls.clear, 1);
  assert.equal(p.$('offline-status').textContent, 'Phone copy cleared.');
  assert.match(p.lines()[5], /^0 documents saved/);
});

test('Settings > Reader > Offline reading: other states (SDK storage, over the limit, a sync problem, no storage, never synced, hidden)', () => {
  i18n.setLang('en');
  const { module } = phoneCopy();
  const sdk = module.offlineLines({ ...STATUS, backend: 'sdk', chunkChars: 65_536, quotaBytes: null, persisted: null, lastSyncAt: null, lastError: 'HTTP 500', overLimit: true }, '', false);
  assert.equal(sdk[0], 'Storage: Even app storage, in pieces of 65536 characters');
  assert.equal(sdk[2], 'Quota the phone gives this app: not known');
  assert.equal(sdk[3], 'Protected from automatic clearing: not known');
  assert.equal(sdk[4], 'Not synced yet');
  assert.ok(sdk.includes('Last sync problem: HTTP 500'));
  assert.ok(sdk.at(-1).startsWith('Over the limit.'));
  assert.deepEqual(plain(module.offlineLines(null, 'the SDK storage failed its check too', false)), ["No phone copy: this phone's storage did not work (the SDK storage failed its check too)."]);
  assert.equal(module.formatBytes(900), '1 KB');
  assert.equal(module.formatBytes(3 * MB), '3.0 MB');
  assert.equal(module.formatBytes(1536 * MB), '1.5 GB');
  const hidden = phoneCopy({ offered: false });
  hidden.phone.render(true);
  assert.equal(hidden.$('offline-copy').hidden, true, 'Demo mode: no phone copy');
  assert.equal(hidden.calls.open, 0);
  const none = phoneCopy({ status: null, why: 'IndexedDB is not available' });
  none.phone.render(true);
  assert.equal(none.$('offline-sync').disabled, true);
  assert.equal(none.$('offline-clear').disabled, true);
  assert.equal(none.$('offline-limit').disabled, true);
});

test('every language: the Offline reading part reads whole, with its numbers and no placeholder left', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const { module } = phoneCopy();
    for (const status of [STATUS, { ...STATUS, backend: 'sdk', chunkChars: 8192, persisted: false, lastError: 'x', overLimit: true }, { ...STATUS, quotaBytes: null, persisted: null, lastSyncAt: null }]) {
      for (const line of module.offlineLines(status, 'why', false)) {
        assert.ok(!/\{\d\}/.test(line) && line.trim(), `${lang}: ${line}`);
      }
    }
    assert.match(module.offlineLines(STATUS, '', false)[5], /14.*2.*1/, `${lang}: the three counts`);
    assert.match(module.offlineLines(null, 'because', false)[0], /because/, `${lang}: the reason`);
    assert.ok(module.offlineLines(STATUS, '', true)[4], `${lang}: syncing`);
    for (const key of ['phoneCopyTitle', 'phoneCopyNote', 'phoneCopyLimit', 'phoneCopySyncNow', 'phoneCopyClear', 'phoneCopyClearAsk', 'phoneCopyCleared', 'phoneCopyKeep', 'phoneCopyKept']) {
      assert.ok(i18n.t(key).trim(), `${lang}.${key}`);
    }
  });
  // The page markup carries the same keys.
  const { document } = parseHTML(INDEX);
  for (const id of ['offline-copy', 'part-offline-toggle', 'part-offline-fold', 'offline-lines', 'offline-limit', 'offline-sync', 'offline-clear', 'offline-confirm', 'offline-clear-yes', 'offline-clear-no', 'offline-status']) {
    assert.ok(document.getElementById(id), id);
  }
  assert.equal(document.getElementById('part-offline-toggle').getAttribute('aria-controls'), 'part-offline-fold');
  assert.ok(document.getElementById('reader-settings-card').contains(document.getElementById('offline-copy')), 'a part of Settings > Reader');
  assert.equal(document.getElementById('offline-copy').hidden, true, 'hidden until the app says it is offered');
});
