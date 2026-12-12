// Reading without the PC (2026-12-07, worker reader-offline): the phone copy's store (app/src/offline-store.ts), its sync
// (app/src/offline-sync.ts), the DocReader's phone link (app/src/reader-module.ts) and Settings > Reader > Offline reading
// (app/src/phone-offline.ts). A fake IndexedDB and a fake SDK storage; synthetic documents; no network, no news site.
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

// ---- Fakes ----
// The SDK's storage: a string map; maxChars refuses a longer value (a size limit); failSet(key, value) refuses a write.
function sdkStorage({ maxChars = Infinity, failSet = () => false } = {}) {
  const map = new Map();
  const writes = [];
  return { map, writes,
    get: async key => map.get(key) ?? '',
    set: async (key, value) => { if (value.length > maxChars || failSet(key, value)) return false; map.set(key, value); writes.push(key); return true; } };
}
// IndexedDB: open, one object store, get / put / delete / getAllKeys, transactions that complete on the next turn.
// failPut: a put aborts its transaction (the quota). dropWrites: a put completes but stores nothing (a check must catch it).
function fakeIndexedDB({ failPut = false, dropWrites = false, failOpen = false } = {}) {
  const data = new Map();
  let created = false;
  const factory = { open() {
    const request = {};
    setImmediate(() => {
      if (failOpen) { request.error = new Error('denied'); request.onerror?.(); return; }
      const db = {
        objectStoreNames: { contains: () => created },
        createObjectStore() { created = true; },
        transaction() {
          const tx = {};
          const complete = () => setImmediate(() => tx.oncomplete?.());
          const store = {
            get(key) { const r = {}; setImmediate(() => { r.result = data.get(key); r.onsuccess?.(); }); return r; },
            put(value, key) {
              if (failPut) setImmediate(() => { tx.error = new Error('quota exceeded'); tx.onabort?.(); });
              else { if (!dropWrites) data.set(key, value); complete(); }
              return {};
            },
            delete(key) { data.delete(key); complete(); return {}; },
            getAllKeys() { const r = {}; setImmediate(() => { r.result = [...data.keys()]; r.onsuccess?.(); }); return r; },
          };
          tx.objectStore = () => store;
          return tx;
        },
      };
      request.result = db;
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  } };
  return { factory, data };
}

let clock = Date.UTC(2026, 11, 7, 12);
const now = () => clock;
const DAY = 86_400_000;
const text = (n, ch = 'a') => `${ch.repeat(n)}`;
const item = (id, over = {}) => ({ id, title: `Document ${id}`, kind: 'article', source: 'link', engine: 'readability', addedAt: clock, opened: false, position: 0, length: 100, status: 'ready', ...over });
const docOf = (body, over = {}) => ({ ok: true, text: body, position: 0, ...over });
async function openStore({ limitMb, manager } = {}) {
  const sdk = sdkStorage();
  const backend = offline.createSdkBackend(sdk, 4096);
  const store = await offline.OfflineStore.open(backend, { now, manager });
  if (limitMb) await store.setLimitMb(limitMb);
  return { store, sdk, backend };
}

test('dismissing a cached headline removes just that feed association after reopening the store', async () => {
  const { store, backend } = await openStore();
  await store.saveDoc({ item: item('copy'), doc: docOf('A cached story.'), newsFeed: 'wire', inFeed: true });
  const copy = { key: 'story', id: 'copy', title: 'Cached story' };
  await store.setFeeds([
    { id: 'wire', name: 'Wire', refreshedAt: 1, headlines: [copy] },
    { id: 'other', name: 'Other', refreshedAt: 1, headlines: [copy] },
  ], new Set(['copy']));
  await store.dismissHeadline('wire', copy.key);
  const reopened = await offline.OfflineStore.open(backend, { now });
  assert.deepEqual(plain(reopened.feeds().map(feed => feed.headlines.length)), [0, 1]);
  assert.equal(reopened.info('copy').inFeed, true);
  await reopened.dismissHeadline('other', copy.key);
  assert.equal(reopened.info('copy').inFeed, false);
  assert.equal((await reopened.getDoc('copy')).text, 'A cached story.');
});

// ---- Backends ----
test('IndexedDB backend: set, get, remove, keys; selectBackend uses it after its write/read check', async () => {
  const idb = fakeIndexedDB();
  const picked = await offline.selectBackend({ indexedDB: idb.factory, sdk: sdkStorage() });
  assert.equal(picked.backend.name, 'indexeddb');
  assert.equal(picked.why, '');
  const b = picked.backend;
  await b.set('doc:1', 'hello é');
  assert.equal(await b.get('doc:1'), 'hello é');
  assert.deepEqual(plain(await b.keys()), ['doc:1']);
  await b.remove('doc:1');
  assert.equal(await b.get('doc:1'), null);
  assert.equal(idb.data.size, 0, 'the check key is gone too');
});

test('fallback: IndexedDB missing, refusing, aborting or dropping writes uses the SDK storage; with neither there is no backend', async () => {
  for (const [label, env, why] of [
    ['missing', { indexedDB: null }, /not available/],
    ['open fails', { indexedDB: fakeIndexedDB({ failOpen: true }).factory }, /IndexedDB failed/],
    ['write aborts', { indexedDB: fakeIndexedDB({ failPut: true }).factory }, /failed its write/],
    ['writes dropped', { indexedDB: fakeIndexedDB({ dropWrites: true }).factory }, /failed its write/],
  ]) {
    const sdk = sdkStorage();
    const picked = await offline.selectBackend({ ...env, sdk });
    assert.equal(picked.backend?.name, 'sdk', label);
    assert.match(picked.why, why, label);
    assert.ok(picked.backend.chunkChars >= 4096, `${label}: a probed chunk size`);
  }
  const none = await offline.selectBackend({ indexedDB: null, sdk: sdkStorage({ failSet: () => true }) });
  assert.equal(none.backend, null);
  assert.match(none.why, /SDK storage failed its check/);
  assert.equal((await offline.selectBackend({})).backend, null);
});

test('SDK backend: a value is cut into chunks and comes back exact (non-ASCII too); a failed write keeps the old value; remove frees the keys', async () => {
  let armed = false;
  const sdk = sdkStorage({ failSet: key => armed && key.includes('.h.') });
  const b = offline.createSdkBackend(sdk, 1024);
  const big = Array.from({ length: 5000 }, (_, i) => (i % 9 === 0 ? '语' : 'é') + (i % 10)).join('');
  await b.set('k', big);
  assert.equal(await b.get('k'), big);
  assert.ok([...sdk.map.keys()].filter(key => key.startsWith('offline.c.k.')).length >= Math.ceil(big.length / 1024));
  assert.ok([...sdk.map.values()].every(value => value.length <= 1024 || value === '' || value.startsWith('{') || value.startsWith('[')), 'no value above the chunk size');
  armed = true;
  await assert.rejects(b.set('k', 'new value'), /refused/);
  armed = false;
  assert.equal(await b.get('k'), big, 'the header is written last: the old value is still whole');
  await b.set('k', 'second');
  assert.equal(await b.get('k'), 'second');
  assert.deepEqual(plain(await b.keys()), ['k']);
  await b.remove('k');
  assert.equal(await b.get('k'), null);
  assert.deepEqual(plain(await b.keys()), []);
  await assert.rejects(b.set('empty', ''), /empty/);
  assert.throws(() => offline.createSdkBackend(sdk, 10), /at least 256/);
});

test('probeChunkChars finds the largest size the storage keeps; the answer is kept; a refusing storage gets the safe default', async () => {
  const limited = sdkStorage({ maxChars: 70_000 });
  assert.equal(await offline.probeChunkChars(limited), 65_536);
  assert.equal(await offline.resolveChunkChars(limited), 65_536);
  assert.equal(limited.map.get('offline.chunk'), '65536');
  const writes = limited.writes.length;
  assert.equal(await offline.resolveChunkChars(limited), 65_536);
  assert.equal(limited.writes.length, writes, 'a kept answer is not probed again');
  assert.equal(await offline.probeChunkChars(sdkStorage({ maxChars: 100 })), null);
  assert.equal(await offline.resolveChunkChars(sdkStorage({ maxChars: 100 })), offline.SDK_CHUNK_CHARS_DEFAULT);
  // A storage that cuts a value (a byte limit seen as characters) fails the read-back and the next size is tried.
  const cutting = sdkStorage();
  const set = cutting.set;
  cutting.set = async (key, value) => set(key, value.length > 20_000 ? value.slice(0, 20_000) : value);
  assert.equal(await offline.probeChunkChars(cutting), 16_384);
});

// ---- The store ----
test('save, list, read back; the index keeps the rows apart from the text; status counts', async () => {
  const { store } = await openStore({ manager: { persist: async () => true, estimate: async () => ({ quota: 50 * MB, usage: 1 * MB }) } });
  assert.equal(await store.saveDoc({ item: item('a', { addedAt: clock - 10 }), doc: docOf('Alpha text', { structure: { pages: [0], contents: [{ title: 'One', level: 1, offset: 0 }], links: [] }, url: 'https://www.example.org/a' }) }), 'saved');
  assert.equal(await store.saveDoc({ item: item('b', { addedAt: clock }), doc: docOf('Beta text') }), 'saved');
  assert.equal(await store.saveDoc({ item: item('c'), doc: docOf('   ') }), 'empty');
  assert.deepEqual(plain(store.list().map(row => row.id)), ['b', 'a'], 'newest added first');
  const a = await store.getDoc('a');
  assert.equal(a.text, 'Alpha text');
  assert.equal(a.structure.contents[0].title, 'One');
  assert.equal(a.sourceLabel, 'example.org', 'a link\'s host is its label');
  assert.equal(await store.getDoc('zzz'), null);
  const status = store.status();
  assert.equal(status.backend, 'sdk');
  assert.equal(status.docs, 2);
  assert.equal(status.persisted, true);
  assert.equal(status.quotaBytes, 50 * MB);
  assert.equal(status.limitBytes, 100 * MB, 'the default limit is 100 MB');
  assert.equal(status.effectiveLimitBytes, 45 * MB, 'the platform quota (50 MB) caps it at 90 %');
  assert.ok(status.usedBytes > 0 && status.usedBytes === store.usedBytes);
  assert.equal(status.overLimit, false);
});

test('the store survives a restart; a record the index does not know is removed at open', async () => {
  const { store, backend } = await openStore();
  await store.saveDoc({ item: item('a'), doc: docOf('Alpha') });
  await store.setPinned('a', true);
  await backend.set('doc:orphan', JSON.stringify({ text: 'half written' }));
  const again = await offline.OfflineStore.open(backend, { now });
  assert.deepEqual(plain(again.list().map(row => [row.id, row.pinned])), [['a', true]]);
  assert.equal((await again.getDoc('a')).text, 'Alpha');
  assert.equal(await backend.get('doc:orphan'), null);
});

test('space limit: the oldest unpinned document is evicted first; a pinned one never; too large is refused; a lower limit evicts', async () => {
  const { store } = await openStore({ limitMb: 1 });
  const big = text(300_000);
  for (const id of ['a', 'b', 'c']) { clock += 1000; assert.equal(await store.saveDoc({ item: item(id), doc: docOf(big) }), 'saved'); }
  await store.setPinned('a', true);
  clock += 1000;
  assert.equal(await store.saveDoc({ item: item('d'), doc: docOf(big) }), 'saved');
  assert.deepEqual(plain(store.list().map(row => row.id)).sort(), ['a', 'c', 'd'], 'b was the oldest unpinned: it went; the pinned a stayed');
  assert.equal(await store.getDoc('b'), null);
  assert.equal(await store.saveDoc({ item: item('huge'), doc: docOf(text(1_200_000)) }), 'too-large', 'does not fit even with everything unpinned gone');
  assert.deepEqual(plain(store.list().map(row => row.id)).sort(), ['a', 'c', 'd'].sort(), 'a refused document evicts nothing');
  // A pinned document is saved even over the limit; the status says so.
  assert.equal(await store.saveDoc({ item: item('p'), doc: docOf(text(1_200_000)), pinned: true }), 'saved');
  assert.deepEqual(plain(store.list().map(row => row.id)).sort(), ['a', 'p']);
  assert.equal(store.status().overLimit, true);
  // A lower limit evicts the unpinned ones.
  const second = await openStore({ limitMb: 5 });
  for (const id of ['x', 'y', 'z']) { clock += 1000; await second.store.saveDoc({ item: item(id), doc: docOf(text(400_000)) }); }
  await second.store.setPinned('x', true);
  await second.store.setLimitMb(1);
  assert.deepEqual(plain(second.store.list().map(row => row.id)).sort(), ['x', 'z'].sort(), 'x pinned; y, the oldest unpinned, went');
  await assert.rejects(second.store.setLimitMb(0), /at least 1 MB/);
});

test('keeping: a document opened stays 30 days after its last open; a News article not opened leaves a feed after 7 days; one still in a feed stays; pins stay', async () => {
  const { store } = await openStore();
  await store.saveDoc({ item: item('opened'), doc: docOf('Opened text'), used: true });
  await store.saveDoc({ item: item('pinned'), doc: docOf('Pinned text'), pinned: true });
  await store.saveDoc({ item: item('news-old'), doc: docOf('Old news'), newsFeed: 'f1', inFeed: false });
  await store.saveDoc({ item: item('news-live'), doc: docOf('Live news'), newsFeed: 'f1', inFeed: true });
  clock += 8 * DAY;
  assert.deepEqual(plain(await store.expire()), ['news-old']);
  clock += 20 * DAY; // 28 days after the open
  assert.deepEqual(plain(await store.expire()), []);
  await store.touch('opened');
  clock += 29 * DAY;
  assert.deepEqual(plain(await store.expire()), []);
  clock += 2 * DAY;
  assert.deepEqual(plain(await store.expire()), ['opened']);
  assert.deepEqual(plain(store.list().map(row => row.id)).sort(), ['news-live', 'pinned']);
});

test('places and bookmarks made with no bridge are queued (the newest replaces the older) and survive a restart; Clear keeps the queue', async () => {
  const { store, backend } = await openStore();
  await store.saveDoc({ item: item('a'), doc: docOf('Alpha beta gamma delta epsilon') });
  assert.equal(await store.recordPosition('a', 6, 30, false), true);
  clock += 5;
  assert.equal(await store.recordPosition('a', 11, 30, false), true);
  assert.equal(await store.recordPosition('a', -1, 30, false), false);
  assert.deepEqual(plain(store.pendingQueue().positions.a), { position: 11, length: 30, at: clock });
  assert.equal(store.info('a').position, 11);
  assert.equal(store.info('a').opened, true);
  // A place the bridge has: only the stored one moves.
  await store.recordPosition('a', 3, 30, true);
  assert.equal(store.pendingQueue().positions.a.position, 11);
  // Bookmarks: an add is listed at once and queued; deleting it before a sync just removes the queued add.
  let marks = await store.changeBookmark('a', { action: 'add', offset: 6 });
  assert.equal(marks.length, 1);
  assert.equal(marks[0].label, 'beta gamma delta epsilon');
  assert.match(marks[0].id, /^local-/);
  assert.equal(store.queued(), 2);
  marks = await store.changeBookmark('a', { action: 'delete', bookmark: marks[0].id });
  assert.equal(marks.length, 0);
  assert.equal(store.queued(), 1);
  // A bookmark the bridge gave is deleted by a queued delete.
  await store.setBookmarks('a', [{ id: 'b1', offset: 0, label: 'start' }]);
  await store.changeBookmark('a', { action: 'delete', bookmark: 'b1' });
  assert.deepEqual(plain(store.pendingQueue().bookmarks.map(q => q.change)), [{ action: 'delete', bookmark: 'b1' }]);
  const again = await offline.OfflineStore.open(backend, { now });
  assert.equal(again.queued(), 2, 'the queue is on the phone, not in memory');
  await again.clear();
  assert.equal(again.list().length, 0);
  assert.equal(again.queued(), 2, 'Clear phone copy does not drop what the bridge has not received');
});
