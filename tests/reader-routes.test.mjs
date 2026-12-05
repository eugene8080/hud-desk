// HUD Desk Reader routes against the contract in docs/reader.md (2026-11-30). Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { ARTICLE_HTML, captureConsole, noEngines, serve, tempDir, until } from './reader-helpers.mjs';

const ITEM_KEYS = ['addedAt', 'engine', 'id', 'kind', 'length', 'opened', 'position', 'source', 'status', 'title'];

test('Reader: capabilities list the module and its engines; reader.enabled false removes both and the routes', async t => {
  const on = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines } });
  const caps = (await on.get('/api/capabilities')).data;
  assert.ok(caps.modules.includes('reader'));
  assert.deepEqual(caps.readerEngines, { text: true, marker: false, claude: false, codex: false });
  const off = await serve(t, { readerConfig: { enabled: false } });
  const none = (await off.get('/api/capabilities')).data;
  assert.equal(none.modules.includes('reader'), false);
  assert.equal('readerEngines' in none, false);
  assert.deepEqual(await off.get('/api/reader/list'), { status: 404, data: { ok: false, error: 'not found' } });
});

test('Reader: routes need the bridge token and a private host, like mail and chat', async t => {
  const { call } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines } });
  assert.deepEqual(await call('/api/reader/list', { token: 'wrong-token-value-here' }), { status: 401, data: { ok: false, error: 'unauthorized' } });
  assert.deepEqual(await call('/api/reader/list', { host: 'public.example.test' }), { status: 403, data: { ok: false, error: 'private-route' } });
  assert.equal((await call('/api/reader/list')).status, 200);
});

test('Reader: pasted text is stored as is; list, doc, position and remove follow the contract', async t => {
  const dir = tempDir(t);
  const { get, post, call } = await serve(t, { readerOptions: { dir, engines: noEngines } });
  const empty = await get('/api/reader/list');
  assert.deepEqual(empty, { status: 200, data: { ok: true, items: [], hasMore: false, total: 0, unread: 0 } });

  const text = '# Notes from the shed\r\n\r\nLine one *as typed*.\r\nLine two.';
  const added = await post('/api/reader/add', { text });
  assert.equal(added.status, 200);
  assert.equal(added.data.ok, true);
  assert.match(added.data.id, /^[0-9a-f]{16}$/);
  const list = (await get('/api/reader/list?page=0')).data;
  assert.equal(list.total, 1);
  assert.equal(list.unread, 1);
  const [item] = list.items;
  assert.deepEqual(Object.keys(item).sort(), ITEM_KEYS);
  assert.deepEqual({ ...item, addedAt: 0 }, { id: added.data.id, title: 'Notes from the shed', kind: 'text', source: 'text',
    addedAt: 0, status: 'ready', engine: 'plain', opened: false, position: 0, length: 53 });
  const doc = (await get(`/api/reader/doc?id=${added.data.id}`)).data;
  assert.deepEqual(doc, { ok: true, id: added.data.id, title: 'Notes from the shed', kind: 'text', engine: 'plain', position: 0,
    text: '# Notes from the shed\n\nLine one *as typed*.\nLine two.',
    structure: { pages: [], contents: [{ title: 'Notes from the shed', level: 1, offset: 0 }], links: [] } });

  // Position: saved, clamped to the length, and marks the document opened.
  assert.deepEqual((await post('/api/reader/position', { id: added.data.id, position: 20 })).data, { ok: true });
  assert.equal((await get(`/api/reader/doc?id=${added.data.id}`)).data.position, 20);
  await post('/api/reader/position', { id: added.data.id, position: 9999 });
  const after = (await get('/api/reader/list')).data;
  assert.equal(after.items[0].position, 53);
  assert.equal(after.items[0].opened, true);
  assert.equal(after.unread, 0);

  // A title given with the text wins.
  const titled = (await post('/api/reader/add', { text: 'Body only', title: '  Given   title ' })).data;
  assert.equal((await get(`/api/reader/doc?id=${titled.id}`)).data.title, 'Given title');

  // Refusals.
  const refused = async (path, body, status, error) => assert.deepEqual(await post(path, body), { status, data: { ok: false, error } }, JSON.stringify(body));
  await refused('/api/reader/add', { url: 'http://example.test/page' }, 400, 'https links only');
  await refused('/api/reader/add', { url: 'not a url' }, 400, 'not a URL');
  await refused('/api/reader/add', { url: 'https://user:pw@example.test/' }, 400, 'https links only');
  await refused('/api/reader/add', { text: '  \n ' }, 400, 'empty text');
  await refused('/api/reader/add', { text: 'x'.repeat(2 * 1024 * 1024 + 1) }, 400, 'text over 2 MB');
  await refused('/api/reader/add', { text: 'a', url: 'https://example.test/' }, 400, 'url or text');
  await refused('/api/reader/add', {}, 400, 'url or text');
  await refused('/api/reader/position', { id: added.data.id, position: -1 }, 400, 'bad position');
  await refused('/api/reader/position', { id: '0123456789abcdef', position: 1 }, 404, 'not found');
  await refused('/api/reader/convert', { id: added.data.id, engine: 'text' }, 400, 'PDFs only');
  await refused('/api/reader/convert', { id: added.data.id, engine: 'ocr' }, 400, 'unknown engine');
  assert.deepEqual(await call('/api/reader/add', { method: 'POST', raw: Buffer.from('{not json') }), { status: 400, data: { ok: false, error: 'bad request' } });
  assert.deepEqual(await get('/api/reader/doc?id=../../index'), { status: 404, data: { ok: false, error: 'not found' } });
  assert.deepEqual(await get('/api/reader/list?page=-1'), { status: 400, data: { ok: false, error: 'bad page' } });

  // Remove hides the document and deletes the library's copy of its text.
  assert.deepEqual((await post('/api/reader/remove', { id: added.data.id })).data, { ok: true });
  assert.equal((await get(`/api/reader/doc?id=${added.data.id}`)).status, 404);
  assert.deepEqual((await get('/api/reader/list')).data.items.map(entry => entry.id), [titled.id]);
});

test('Reader: the list pages 8 at a time, newest added first', async t => {
  let clock = 1_000;
  const { get, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, now: () => clock } });
  const ids = [];
  for (let i = 0; i < 11; i++) {
    clock += 10;
    ids.push((await post('/api/reader/add', { text: `Document ${i}` })).data.id);
  }
  const first = (await get('/api/reader/list?page=0')).data;
  assert.equal(first.items.length, 8);
  assert.equal(first.hasMore, true);
  assert.equal(first.total, 11);
  assert.deepEqual(first.items.map(item => item.title), [10, 9, 8, 7, 6, 5, 4, 3].map(i => `Document ${i}`));
  const second = (await get('/api/reader/list?page=1')).data;
  assert.deepEqual(second.items.map(item => item.id), ids.slice(0, 3).reverse());
  assert.equal(second.hasMore, false);
  assert.deepEqual((await get('/api/reader/list?page=2')).data.items, []);
});

test('Reader: a requested page size uses the same stride, total and unread on every page', async t => {
  let clock = 1_000;
  const { get, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, now: () => clock++ } });
  const ids = [];
  for (let n = 0; n < 43; n++) {
    const { data } = await post('/api/reader/add', { text: `Document ${n}` });
    ids.unshift(data.id);
    if (n % 2 === 0) await post('/api/reader/position', { id: data.id, position: 1 });
  }
  for (const size of [1, 23, 40]) {
    for (const page of [0, 1]) {
      const { data } = await get(`/api/reader/list?page=${page}&size=${size}`);
      const start = page * size, end = start + size;
      assert.deepEqual([data.size, data.total, data.unread, data.hasMore], [size, 43, 21, end < 43]);
      assert.deepEqual(data.items.map(item => item.id), ids.slice(start, end));
      assert.deepEqual(data.items.map(item => item.opened), data.items.map((_, i) => (start + i) % 2 === 0));
    }
  }
  for (const raw of ['0', '41', '-1', '2.5', '', 'x']) {
    assert.deepEqual(await get(`/api/reader/list?size=${raw}`), { status: 400, data: { ok: false, error: 'bad size' } });
  }
});

test('Reader: a link answers at once, the doc is 409 while converting, then the article is ready', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const fetched = [];
  const fetch = async (url, options) => {
    fetched.push(url);
    await gate;
    assert.ok(options.accept('text/html; charset=utf-8'));
    return { bytes: Buffer.from(ARTICLE_HTML), contentType: 'text/html; charset=utf-8', url, status: 200 };
  };
  const { get, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, fetch } });
  const { data } = await post('/api/reader/add', { url: 'https://news.example.test/gardens#top' });
  assert.equal(data.ok, true);
  const converting = (await get('/api/reader/list')).data.items[0];
  assert.equal(converting.status, 'converting');
  assert.equal(converting.source, 'link');
  assert.equal(converting.engine, null);
  assert.deepEqual(await get(`/api/reader/doc?id=${data.id}`), { status: 409, data: { ok: false, error: 'converting' } });
  // The same link again (the #fragment does not count) is the same document.
  assert.equal((await post('/api/reader/add', { url: 'https://news.example.test/gardens' })).data.id, data.id);
  release();
  const ready = await until(async () => {
    const item = (await get('/api/reader/list')).data.items[0];
    return item.status === 'ready' && item;
  });
  assert.equal(ready.kind, 'article');
  assert.equal(ready.engine, 'readability');
  assert.equal(ready.title, 'Tidal Gardens of the North Coast');
  assert.deepEqual(fetched, ['https://news.example.test/gardens']);
  const doc = (await get(`/api/reader/doc?id=${data.id}`)).data;
  assert.match(doc.text, /^# Tidal Gardens of the North Coast\n/);
  assert.equal(doc.text.length, ready.length);
});

test('Reader: the library survives a restart with positions; an interrupted conversion keeps its old text', async t => {
  const dir = tempDir(t);
  const first = createReader({ folder: false }, { dir, engines: noEngines });
  const { id } = await first.routes['POST /api/reader/add'](null, { text: 'Persistent words for a restart.' });
  await first.routes['POST /api/reader/position'](null, { id, position: 11 });
  await first.close();
  // As if the bridge stopped during a later conversion of this document.
  const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  index.items[0].status = 'converting';
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index));
  const second = createReader({ folder: false }, { dir, engines: noEngines });
  const list = await second.routes['GET /api/reader/list'](new URLSearchParams('page=0'));
  assert.equal(list.items[0].id, id);
  assert.equal(list.items[0].position, 11);
  assert.equal(list.items[0].opened, true);
  assert.equal(list.items[0].status, 'ready');
  assert.equal(list.items[0].error, 'conversion interrupted');
  assert.equal((await second.routes['GET /api/reader/doc'](new URLSearchParams(`id=${id}`))).text, 'Persistent words for a restart.');
  await second.close();
  // A broken index is set aside, not overwritten, and the Reader starts empty.
  writeFileSync(join(dir, 'index.json'), '{broken');
  const third = createReader({ folder: false }, { dir, engines: noEngines });
  assert.equal((await third.routes['GET /api/reader/list'](new URLSearchParams())).total, 0);
  assert.ok(readdirSync(dir).some(name => name.startsWith('index.json.bad-')));
  await third.close();
});

test('Reader: logs carry ids and reasons, never document text, titles or links', async t => {
  const lines = captureConsole(t);
  const secret = 'ZEBRA-SECRET-4242';
  const fetch = async url => ({ bytes: Buffer.from(ARTICLE_HTML.replace('Visitors are welcome', `${secret} Visitors are welcome`)),
    contentType: 'text/html', url, status: 200 });
  const { get, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, fetch } });
  const text = await post('/api/reader/add', { text: `${secret} pasted`, title: `${secret} title` });
  const link = await post('/api/reader/add', { url: `https://example.test/${secret}` });
  await until(async () => (await get('/api/reader/list')).data.items.every(item => item.status !== 'converting'));
  await get(`/api/reader/doc?id=${text.data.id}`);
  await get(`/api/reader/doc?id=${link.data.id}`);
  await post('/api/reader/remove', { id: text.data.id });
  assert.ok(lines.some(line => line.startsWith('[reader]')), 'the reader logs');
  assert.deepEqual(lines.filter(line => line.includes(secret)), []);
});
