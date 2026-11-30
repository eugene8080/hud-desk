// HUD Desk Reader, 'Fetch again' and 'Save to Wayback' (2026-11-30; Eugene's New York Times gift links
// failed with 'site refused the fetch, no archive copy'). Every request goes to a stubbed fetch: no
// site, Wayback or archive.ph request is made, and no Save Page Now request is ever sent for real (a
// real one would publish the link). Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { assertPublicUrl } from '../bridge/remote-image.mjs';
import { noEngines, serve, tempDir, TOKEN, until } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
const page = (html, url, type = 'text/html; charset=utf-8') => ({ bytes: Buffer.from(html), contentType: type, url, status: 200 });
const refused = status => Object.assign(new Error('remote-failed'), { status });

// A synthetic article long enough for Readability (> 500 characters of text).
function articleHtml(title, sentence, paragraphs = 6) {
  const body = Array.from({ length: paragraphs }, (_, i) => `<p>${sentence} Paragraph ${i + 1} goes on about the same harbour, the boats and the tide tables kept at the office.</p>`).join('');
  return `<html><head><title>${title}</title></head><body><article><h1>${title}</h1>${body}</article></body></html>`;
}
const STORY = 'https://paper.example.test/2026/11/29/harbour.html?unlocked_article_code=GIFT123&smid=url-share';
const SAVE = `https://web.archive.org/save/${STORY}`;
const AVAILABLE = `https://archive.org/wayback/available?url=${encodeURIComponent(STORY)}`;
const capture = stamp => `https://web.archive.org/web/${stamp}id_/${STORY}`;
const snapshots = stamp => JSON.stringify(stamp
  ? { archived_snapshots: { closest: { available: true, status: '200', timestamp: stamp, url: `http://web.archive.org/web/${stamp}/${STORY}` } } }
  : { archived_snapshots: {} });
// The stubbed public-address check: example.test names are public, intranet ones are not.
const publicOnly = url => assertPublicUrl(url, { lookup: async host => [{ address: /intranet/.test(host) ? '10.0.0.5' : '93.184.216.34', family: 4 }] });

// A library whose fetch answers from `site(url, options)`; every URL asked is in `calls`, every log
// line in `logs`. The Wayback waits are zero (archivePolls), so a test runs in milliseconds.
function library(t, site, extra = {}) {
  const calls = [];
  const logs = [];
  const fetch = async (url, options) => { calls.push(url); return site(url, options); };
  const reader = createReader({ folder: false }, { dir: tempDir(t), log: line => logs.push(line), engines: noEngines, fetch,
    checkPublic: publicOnly, archivePolls: [0, 0, 0], sleep: async () => {}, ...extra });
  t.after(() => reader.close());
  const call = (route, body) => reader.routes[route](null, body);
  return {
    reader, calls, logs,
    add: body => call('POST /api/reader/add', body),
    refetch: id => call('POST /api/reader/refetch', { id }),
    archive: id => call('POST /api/reader/archive', { id }),
    item: async id => (await reader.routes['GET /api/reader/list'](q('page=0'))).items.find(entry => entry.id === id),
    doc: id => reader.routes['GET /api/reader/doc'](q(`id=${id}`)),
    position: (id, position) => call('POST /api/reader/position', { id, position }),
  };
}

test('Fetch again: a new answer replaces the text (place kept in proportion); a failure keeps the old text and updates the reason', async t => {
  let answer = articleHtml('Harbour notes', 'The first version of the story.');
  const lib = library(t, async url => {
    if (url.startsWith('https://archive.org/')) return page(snapshots(null), url, 'application/json');
    if (typeof answer === 'number') throw refused(answer);
    return page(answer, url);
  });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  const first = await lib.item(id);
  assert.deepEqual([first.status, first.engine, first.title], ['ready', 'readability', 'Harbour notes']);
  await lib.position(id, Math.floor(first.length / 2));

  // The site has a longer version now: it replaces the text, the place moves with the length.
  answer = articleHtml('Harbour notes, updated', 'The second, longer version of the story with more detail.', 9);
  assert.deepEqual({ ...await lib.refetch(id) }, { ok: true, status: 'converting' });
  assert.equal((await lib.item(id)).status, 'converting');
  await lib.reader.idle();
  const second = await lib.item(id);
  assert.deepEqual([second.status, second.engine, second.title, second.error], ['ready', 'readability', 'Harbour notes, updated', undefined]);
  assert.ok(second.length > first.length);
  assert.equal(second.position, Math.round(Math.floor(first.length / 2) * second.length / first.length));
  assert.equal(second.opened, true, 'still opened');
  assert.match((await lib.doc(id)).text, /second, longer version/);

  // Now the site refuses and the Wayback has nothing: the text stays, the document stays ready, the
  // reason is the new one.
  answer = 403;
  await lib.refetch(id);
  await lib.reader.idle();
  const third = await lib.item(id);
  assert.deepEqual([third.status, third.error, third.length, third.position], ['ready', 'site refused the fetch, no archive copy', second.length, second.position]);
  assert.match((await lib.doc(id)).text, /second, longer version/);
  assert.equal(lib.calls.filter(url => url.startsWith('https://web.archive.org/save/')).length, 0, 'Fetch again never saves to the Wayback');
});

test('Fetch again: a failed link that now answers becomes ready; one that fails again stays failed; an existing snapshot is used', async t => {
  let mode = 'refuse';
  const lib = library(t, async url => {
    if (url.startsWith('https://archive.org/')) return page(snapshots(mode === 'snapshot' ? '20261130080000' : null), url, 'application/json');
    if (url === capture('20261130080000')) return page(articleHtml('Harbour notes (archived)', 'The archived copy.'), url);
    if (mode === 'open') return page(articleHtml('Harbour notes', 'The site answers now.'), url);
    throw refused(403);
  });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.error, i.length]), ['failed', 'site refused the fetch, no archive copy', 0]);
  await lib.refetch(id);
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.error]), ['failed', 'site refused the fetch, no archive copy'], 'failed again: still failed');
  mode = 'snapshot';
  await lib.refetch(id);
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.engine, i.error]), ['ready', 'archive', undefined], 'a snapshot made since is used');
  mode = 'open';
  await lib.refetch(id);
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.engine]), ['ready', 'readability']);
  assert.match((await lib.doc(id)).text, /The site answers now/);
});

test('Fetch again and Save to Wayback: link documents only, not while converting, unknown ids 404', async t => {
  let release;
  const lib = library(t, async url => {
    if (url.includes('/slow')) await new Promise(resolve => { release = resolve; });
    return page(articleHtml('Harbour notes', 'A story.'), url);
  });
  const text = await lib.add({ text: 'Packing list\n- Notebook', title: 'Packing list' });
  for (const route of ['refetch', 'archive']) {
    await assert.rejects(lib[route](text.id), { message: 'links only', status: 400 }, route);
    await assert.rejects(lib[route]('0123456789abcdef'), { message: 'not found', status: 404 }, route);
    await assert.rejects(lib[route]('../etc'), { message: 'not found', status: 404 }, route);
  }
  const slow = await lib.add({ url: 'https://paper.example.test/slow' });
  await until(() => release);
  for (const route of ['refetch', 'archive']) await assert.rejects(lib[route](slow.id), { message: 'converting', status: 409 }, route);
  release();
  await lib.reader.idle();
  assert.equal((await lib.item(slow.id)).status, 'ready');
});

test('Save to Wayback: the save request, then the availability API until the capture shows; the capture is read (engine archive)', async t => {
  let polls = 0;
  const sleeps = [];
  const lib = library(t, async (url, options) => {
    if (url === SAVE) {
      // The save request follows no redirect into a capture, and accepts the 'saving' page.
      assert.equal(options.follow('https://web.archive.org/web/20261130101500/' + STORY), false);
      assert.equal(options.follow('https://web.archive.org/save/' + STORY), true);
      return page('<html><body>Saving page now...</body></html>', url);
    }
    if (url.startsWith(AVAILABLE)) {
      if (url === AVAILABLE) return page(snapshots(null), url, 'application/json'); // the plain fetch's fallback
      assert.match(url, /&timestamp=\d{14}$/, 'closest to the save');
      polls++;
      return page(snapshots(polls >= 2 ? '20261130101500' : null), url, 'application/json');
    }
    if (url === capture('20261130101500')) return page(articleHtml('Harbour notes', 'The full story from the capture.'), url);
    throw refused(403);
  }, { sleep: async ms => { sleeps.push(ms); }, archivePolls: [5, 6, 7, 8] });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.error]), ['failed', 'site refused the fetch, no archive copy']);
  assert.equal(lib.calls.includes(SAVE), false, 'a failed link is never saved by itself');

  assert.deepEqual({ ...await lib.archive(id) }, { ok: true, status: 'converting' });
  await lib.reader.idle();
  const saved = await lib.item(id);
  assert.deepEqual([saved.status, saved.engine, saved.error, saved.title], ['ready', 'archive', undefined, 'Harbour notes']);
  assert.match((await lib.doc(id)).text, /full story from the capture/);
  assert.equal(lib.calls.filter(url => url === SAVE).length, 1, 'one save request, with the link as given (gift code included)');
  assert.equal(polls, 2);
  assert.deepEqual(sleeps, [5, 6], 'waits until the capture shows, no more');
  // Logs: ids and outcomes only, never the link, its host's path or its gift code.
  for (const line of lib.logs) assert.equal(/GIFT123|harbour|paper\.example|https?:/i.test(line), false, line);
  assert.ok(lib.logs.some(line => /^archive id=[0-9a-f]{16} save answered 200$/.test(line)), lib.logs.join('\n'));
});

test('Save to Wayback: a redirect to the capture is read at once, without the availability API', async t => {
  const lib = library(t, async url => {
    if (url === SAVE) return { bytes: Buffer.alloc(0), contentType: '', url, status: 302, location: `https://web.archive.org/web/20261130101500/${STORY}` };
    if (url === capture('20261130101500')) return page(articleHtml('Harbour notes', 'Read from the redirect.'), url);
    if (url.startsWith('https://archive.org/')) return page(snapshots(null), url, 'application/json');
    throw refused(403);
  });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  const before = lib.calls.length;
  await lib.archive(id);
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.engine]), ['ready', 'archive']);
  assert.deepEqual(lib.calls.slice(before), [SAVE, capture('20261130101500')]);
});

test('Save to Wayback: HTTP 520 from the save ends at once with the code; the old text stays', async t => {
  const lib = library(t, async url => {
    if (url === SAVE) throw refused(520);
    if (url.startsWith('https://archive.org/')) return page(snapshots(null), url, 'application/json');
    // A paywall teaser: the failed document keeps what the page showed.
    return page('<html><head><title>Teaser</title></head><body><article><h1>Teaser</h1><p>The first lines, then a paywall.</p></article></body></html>', url);
  });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.error]), ['failed', 'paywalled, no archive copy']);
  const before = lib.calls.length;
  await lib.archive(id);
  await lib.reader.idle();
  const item = await lib.item(id);
  assert.deepEqual([item.status, item.error], ['failed', 'Wayback could not save it (HTTP 520)']);
  assert.match((await lib.doc(id)).text, /The first lines, then a paywall/);
  assert.deepEqual(lib.calls.slice(before), [SAVE], 'no availability check after a refused save');
  assert.ok(lib.logs.some(line => /save refused HTTP 520/.test(line)));
});

test('Save to Wayback: no capture within the waits gives a clear reason; a ready document keeps its text and stays ready', async t => {
  let site = 'open';
  const lib = library(t, async url => {
    // No answer in time from the save (no HTTP status): the availability API is asked anyway.
    if (url === SAVE) throw new Error('remote-failed');
    if (url.startsWith('https://archive.org/')) return page(snapshots(null), url, 'application/json');
    if (site === 'open') return page(articleHtml('Harbour notes', 'The site answered once.'), url);
    throw refused(403);
  }, { archivePolls: [0, 0, 0, 0] });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  site = 'closed';
  const before = lib.calls.length;
  await lib.archive(id);
  await lib.reader.idle();
  const item = await lib.item(id);
  assert.deepEqual([item.status, item.engine, item.error], ['ready', 'readability', 'no Wayback copy yet, try Fetch again later']);
  assert.match((await lib.doc(id)).text, /The site answered once/);
  assert.equal(lib.calls.slice(before).filter(url => url.startsWith(AVAILABLE)).length, 4, 'one check per wait');
});

test('Save to Wayback: a capture with no article (a block page) says so', async t => {
  const lib = library(t, async url => {
    if (url === SAVE) return page('<html><body>Saving page now...</body></html>', url);
    if (url.startsWith('https://archive.org/')) return page(snapshots(url === AVAILABLE ? null : '20261130101500'), url, 'application/json');
    if (url === capture('20261130101500')) return page('<html><head><title>Are you a robot?</title></head><body><article><h1>Are you a robot?</h1><p>Please verify that you are a person to continue.</p></article></body></html>', url);
    throw refused(403);
  });
  const { id } = await lib.add({ url: STORY });
  await lib.reader.idle();
  const before = lib.calls.length;
  await lib.archive(id);
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.error]), ['failed', 'Wayback saved a page with no article text']);
  assert.equal(lib.calls.slice(before).filter(url => url === capture('20261130101500')).length, 1, 'the same capture is read once');
});

test('Save to Wayback: a private address is never sent to the Wayback Machine', async t => {
  const lib = library(t, async url => {
    if (url.startsWith('https://archive.org/')) return page(snapshots(null), url, 'application/json');
    throw refused(403);
  });
  const { id } = await lib.add({ url: 'https://intranet.example.test/wiki?token=SECRET' });
  await lib.reader.idle();
  const before = lib.calls.length;
  await lib.archive(id);
  await lib.reader.idle();
  assert.deepEqual(await lib.item(id).then(i => [i.status, i.error]), ['failed', 'address refused: public https sites only']);
  assert.deepEqual(lib.calls.slice(before), [], 'nothing asked of web.archive.org');
});

test('assertPublicUrl: public names pass; private, local, tailnet, unresolvable, IP literals, other ports and credentials are refused', async () => {
  const resolving = address => async () => [{ address, family: address.includes(':') ? 6 : 4 }];
  await assertPublicUrl('https://news.example.test/a?b=1', { lookup: resolving('93.184.216.34') });
  for (const address of ['10.1.2.3', '192.168.1.10', '127.0.0.1', '100.101.102.103', '169.254.1.1', '::1', 'fd00::1', '::ffff:10.0.0.1']) {
    await assert.rejects(assertPublicUrl('https://name.example.test/', { lookup: resolving(address) }), { message: 'remote-refused' }, address);
  }
  // One private address among public ones is enough to refuse.
  await assert.rejects(assertPublicUrl('https://mixed.example.test/', { lookup: async () => [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.1', family: 4 }] }), { message: 'remote-refused' });
  await assert.rejects(assertPublicUrl('https://nowhere.example.test/', { lookup: async () => { throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }); } }), { message: 'remote-refused' });
  const never = async () => { throw new Error('no lookup expected'); };
  for (const url of ['http://news.example.test/', 'https://news.example.test:8443/', 'https://user:pass@news.example.test/', 'https://93.184.216.34/', 'https://[::1]/', 'not a url']) {
    await assert.rejects(assertPublicUrl(url, { lookup: never }), { message: 'remote-refused' }, url);
  }
});

test('After a restart: an interrupted save is not sent again; a failed teaser stays failed', async t => {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'docs'), { recursive: true });
  writeFileSync(join(dir, 'docs', 'aaaaaaaaaaaaaaaa.md'), 'The first lines, then a paywall.');
  const base = { kind: 'article', source: 'link', engine: null, opened: false, position: 0, addedAt: 1, status: 'converting' };
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items: [
    { ...base, id: 'aaaaaaaaaaaaaaaa', title: 'Teaser', url: STORY, length: 32, prior: 'failed', error: 'paywalled, no archive copy' },
    { ...base, id: 'bbbbbbbbbbbbbbbb', title: 'Harbour', url: 'https://paper.example.test/other', length: 0 },
  ] }));
  const calls = [];
  const reader = createReader({ folder: false }, { dir, log: () => {}, engines: noEngines, checkPublic: publicOnly, archivePolls: [0], sleep: async () => {},
    fetch: async url => { calls.push(url); if (url.startsWith('https://archive.org/')) return page(snapshots(null), url, 'application/json'); throw refused(403); } });
  t.after(() => reader.close());
  await reader.load();
  await reader.idle();
  const items = (await reader.routes['GET /api/reader/list'](q('page=0'))).items;
  const teaser = items.find(i => i.id === 'aaaaaaaaaaaaaaaa');
  assert.deepEqual([teaser.status, teaser.error], ['failed', 'conversion interrupted']);
  // The other one is fetched again from the site (and an existing snapshot), never saved.
  assert.deepEqual(items.find(i => i.id === 'bbbbbbbbbbbbbbbb').status, 'failed');
  assert.equal(calls.some(url => url.includes('/save/')), false);
  assert.ok(calls.includes('https://paper.example.test/other'));
});

test('The bridge offers readerArchive and serves both routes behind the token and the private-host gate', async t => {
  const { call, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, log: () => {},
    fetch: async url => { throw refused(url.startsWith('https://archive.org/') ? 404 : 403); } } });
  const capabilities = await call('/api/capabilities');
  assert.equal(capabilities.data.readerArchive, true);
  const added = await post('/api/reader/add', { url: STORY });
  assert.equal(added.status, 200);
  assert.equal((await call('/api/reader/refetch', { method: 'POST', body: { id: added.data.id }, token: '' })).status, 401);
  assert.equal((await call('/api/reader/archive', { method: 'POST', body: { id: added.data.id }, host: 'hud.example.com' })).status, 403);
  const bad = await post('/api/reader/refetch', { id: 'nope' });
  assert.deepEqual([bad.status, bad.data], [404, { ok: false, error: 'not found' }]);
  assert.ok(TOKEN);
});
