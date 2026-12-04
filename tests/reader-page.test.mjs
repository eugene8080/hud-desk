// HUD Desk Reader, 'Send to HUD Desk' (2026-11-30): a bookmark in the phone's Chrome sends the page
// shown to the Reader. The add-only key, the page routes (JSON and form), CORS and Private Network
// Access preflights, Readability on posted HTML, snapshot pages (archive.today, Wayback), the size
// limits, key replacement and the bookmark's own code, run in a linkedom page with stubbed fetch.
// Synthetic data only: no site, archive.today or Wayback request is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { request as httpRequest } from 'node:http';
import { join } from 'node:path';
import { createPageKey, bookmarkletCode, bookmarkletOrigin, asciiLiteral, resultPage, pageText, PAGE_LANGS } from '../bridge/reader-page.mjs';
import { pageArticle, snapshotOf } from '../bridge/reader-markdown.mjs';
import { ARTICLE_HTML, ARTICLE_INTRO, ARTICLE_VARIANTS_HTML, PRIVATE_HOST, TOKEN, captureConsole, noEngines, serve, tempDir } from './reader-helpers.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const ARCHIVE_TODAY = readFileSync(new URL('./fixtures/reader/archive-today.html', import.meta.url), 'utf8');
const WAYBACK = readFileSync(new URL('./fixtures/reader/wayback.html', import.meta.url), 'utf8');
const ORIGIN = `https://${PRIVATE_HOST}:8443`;
const PAGE = 'https://news.example.test/2026/11/29/tidal-gardens.html?unlocked_article_code=GIFT123&smid=url-share';
const SITE = 'https://www.example.test';

// A bridge with a Reader in a temporary library; every fetch refused (a site that blocks the bridge).
async function bridge(t, extra = {}) {
  const dir = tempDir(t);
  const served = await serve(t, { readerOptions: { dir, engines: noEngines, log: () => {}, archivePolls: [0], sleep: async () => {},
    fetch: async url => { throw Object.assign(new Error('remote-failed'), { status: url.startsWith('https://archive.org/') ? 404 : 403 }); }, ...extra } });
  const code = (await served.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}&lang=en`)).data.code;
  return { ...served, dir, code, key: keyOf(code) };
}
// The key is the bookmark's second string argument.
const keyOf = code => /\)\("[^"]*","([A-Za-z0-9_-]{32})"/.exec(code)?.[1];
const pagePost = (call, key, body, headers = {}) => call('/api/reader/page', { method: 'POST', body, token: key, ...headers });
const list = async call => (await call('/api/reader/list?page=0')).data.items;

// A raw request (preflights and form posts need headers serve().call does not set; node:http, because
// fetch may not set Host). headers.get(name) as on a fetch Response.
function request(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(body);
    const req = httpRequest({ host: '127.0.0.1', port, path, method, headers: { host: PRIVATE_HOST, ...headers,
      ...(data ? { 'content-length': data.length } : {}) } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8'),
        headers: { get: name => { const value = res.headers[name.toLowerCase()]; return value === undefined ? null : String(value); } } }));
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
}

test('the add-only key: made on first use, kept, checked in constant time, replaced on request', async t => {
  const file = join(tempDir(t), 'reader', 'page-key');
  const keys = createPageKey(file);
  assert.equal(await keys.check('A'.repeat(32)), false);
  assert.equal(existsSync(file), false, 'a check never makes a key');
  const key = await keys.get();
  assert.match(key, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(await keys.get(), key);
  assert.equal(await keys.check(key), true);
  for (const wrong of [key.slice(1), `${key}x`, TOKEN, '', null, undefined, 42]) assert.equal(await keys.check(wrong), false, String(wrong));
  // Another process (a bridge restart) reads the same key.
  assert.equal(await createPageKey(file).get(), key);
  const next = await keys.replace();
  assert.notEqual(next, key);
  assert.equal(await keys.check(key), false, 'the old key stops working');
  assert.equal(await keys.check(next), true);
  assert.equal(readFileSync(file, 'utf8'), next);
  // Two quick replacements: the file and the memory copy agree.
  const [a, b] = await Promise.all([keys.replace(), keys.replace()]);
  assert.notEqual(a, b);
  assert.equal(await createPageKey(file).get(), b);
  assert.equal(await keys.check(b), true);
});

test('the bookmark code: one ASCII line without % or #, the origin, the key and the messages in the language', () => {
  const key = 'k'.repeat(32);
  for (const lang of PAGE_LANGS) {
    const code = bookmarkletCode({ origin: ORIGIN, key, lang });
    assert.ok(code.startsWith('javascript:(function hudDeskSend('), lang);
    assert.doesNotMatch(code, /[%#\r\n]|[^\x20-\x7e]/, lang);
    new vm.Script(code.slice('javascript:'.length)); // parses
    assert.ok(code.includes(`"${ORIGIN}"`) && code.includes(`"${key}"`), lang);
    assert.equal(keyOf(code), key);
    // The messages: the language's own (non-ASCII escaped), English for an unknown language.
    assert.ok(code.includes(asciiLiteral(pageText(lang).blocked)), lang);
  }
  assert.ok(bookmarkletCode({ origin: ORIGIN, key, lang: 'xx' }).includes(asciiLiteral(pageText('en').done)));
  assert.equal(asciiLiteral('50% #1 "q" \\ 日'), '"50\\u0025 \\u00231 \\"q\\" \\\\ \\u65e5"');
  // Where a bookmark may point: https with no path, or http on this PC; a host the gate allows.
  assert.equal(bookmarkletOrigin(`${ORIGIN}/`), ORIGIN);
  assert.equal(bookmarkletOrigin('http://localhost:8787'), 'http://localhost:8787');
  for (const bad of ['http://device.example.test', `${ORIGIN}/api`, `${ORIGIN}?x=1`, 'https://u:p@device.example.test', 'javascript:alert(1)', '', null]) {
    assert.equal(bookmarkletOrigin(bad), null, String(bad));
  }
  assert.equal(bookmarkletOrigin(ORIGIN, host => host === 'other.example.test'), null, 'a host the private-host gate refuses');
});

test('GET /api/reader/bookmarklet needs the bridge token and an allowed origin; POST makes a new key and stops the old one', async t => {
  const h = await bridge(t);
  assert.ok(h.key, 'the code carries a key');
  assert.equal((await h.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}`, { token: '' })).status, 401);
  assert.deepEqual((await h.call(`/api/reader/bookmarklet?origin=${encodeURIComponent('https://elsewhere.example.test')}`)).data, { ok: false, error: 'bad origin' });
  // The same key until it is replaced.
  assert.equal(keyOf((await h.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}&lang=ja`)).data.code), h.key);
  const html = ARTICLE_HTML;
  assert.equal((await pagePost(h.call, h.key, { url: PAGE, title: 'Tidal gardens', html })).status, 200);
  const fresh = await h.post('/api/reader/bookmarklet', { origin: ORIGIN });
  assert.equal(fresh.status, 200);
  const next = keyOf(fresh.data.code);
  assert.ok(next && next !== h.key);
  assert.deepEqual((await pagePost(h.call, h.key, { url: PAGE, html })).data, { ok: false, error: 'unauthorized' }, 'the old bookmark stops');
  assert.equal((await pagePost(h.call, next, { url: PAGE, html })).status, 200);
  assert.deepEqual((await h.post('/api/reader/bookmarklet', { origin: 'https://elsewhere.example.test' })).data, { ok: false, error: 'bad origin' });
});

test('the add-only key opens no other route, and the bridge token does not open the page route', async t => {
  const h = await bridge(t);
  for (const [path, method, body] of [['/api/reader/list?page=0', 'GET'], ['/api/reader/add', 'POST', { text: 'x' }], ['/api/capabilities', 'GET'],
    ['/api/threads', 'GET'], [`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}`, 'GET'], ['/api/reader/bookmarklet', 'POST', { origin: ORIGIN }],
    ['/api/reader/refetch', 'POST', { id: '0123456789abcdef' }], ['/api/mail/accounts', 'GET'], ['/api/chat/networks', 'GET'], ['/api/usage', 'GET']]) {
    const answer = await h.call(path, { method, body, token: h.key });
    assert.ok([401, 404].includes(answer.status), `${method} ${path}: ${answer.status}`);
    assert.notEqual(answer.status, 200, `${method} ${path}`);
  }
  // Keys are separate: the bridge token is refused by the page routes.
  assert.deepEqual((await pagePost(h.call, TOKEN, { url: PAGE, html: ARTICLE_HTML })).data, { ok: false, error: 'unauthorized' });
  const { port } = h.server.address();
  const form = new URLSearchParams({ key: TOKEN, url: PAGE, html: ARTICLE_HTML }).toString();
  assert.equal((await request(port, '/api/reader/page-form', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form })).status, 401);
  assert.deepEqual(await list(h.call), [], 'nothing added');
});

test('CORS and Private Network Access preflights; the answer allows the page\'s origin; the private-host gate still applies', async t => {
  const h = await bridge(t);
  const { port } = h.server.address();
  const preflight = await request(port, '/api/reader/page', { method: 'OPTIONS', headers: { origin: SITE, 'access-control-request-method': 'POST',
    'access-control-request-headers': 'authorization,content-type', 'access-control-request-private-network': 'true' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), SITE);
  assert.match(preflight.headers.get('access-control-allow-methods'), /POST/);
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
  assert.match(preflight.headers.get('access-control-allow-headers'), /content-type/);
  assert.equal(preflight.headers.get('access-control-allow-private-network'), 'true');
  assert.match(preflight.headers.get('vary'), /Origin/);
  // Without the Private Network Access request header there is no grant.
  const plain = await request(port, '/api/reader/page', { method: 'OPTIONS', headers: { origin: SITE, 'access-control-request-method': 'POST' } });
  assert.equal(plain.headers.get('access-control-allow-private-network'), null);
  // The POST itself: the origin allowed, so the bookmark can read the answer (also an error).
  const sent = await request(port, '/api/reader/page', { method: 'POST', headers: { origin: SITE, authorization: `Bearer ${h.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ url: PAGE, title: 'Tidal gardens', html: ARTICLE_HTML }) });
  assert.equal(sent.status, 200);
  assert.equal(sent.headers.get('access-control-allow-origin'), SITE);
  const refused = await request(port, '/api/reader/page', { method: 'POST', headers: { origin: SITE, authorization: 'Bearer nope', 'content-type': 'application/json' }, body: '{}' });
  assert.equal(refused.status, 401);
  assert.equal(refused.headers.get('access-control-allow-origin'), SITE);
  // Another Host (not the tailnet name), or a Cloudflare header: refused before anything else.
  for (const headers of [{ host: 'hud.example.com' }, { 'cf-ray': '1' }]) {
    const gated = await request(port, '/api/reader/page', { method: 'POST', headers: { authorization: `Bearer ${h.key}`, 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ url: PAGE, html: ARTICLE_HTML }) });
    assert.equal(gated.status, 403, JSON.stringify(headers));
    assert.equal((await request(port, '/api/reader/page', { method: 'OPTIONS', headers: { origin: SITE, ...headers } })).status, 403);
  }
});

test('a posted page goes through Readability as a link: engine browser, the page\'s address, a failed gift link gets its article', async t => {
  const h = await bridge(t);
  const logs = captureConsole(t);
  // The gift link was added and failed (the site refuses the bridge).
  const added = await h.post('/api/reader/add', { url: PAGE });
  await h.reader.idle();
  assert.deepEqual((await list(h.call)).map(i => [i.id, i.status, i.error]), [[added.data.id, 'failed', 'site refused the fetch, no archive copy']]);
  // The browser's address lost the gift code: the same site and path still match the failed link.
  const shown = 'https://news.example.test/2026/11/29/tidal-gardens.html';
  const sent = await pagePost(h.call, h.key, { url: `${shown}#comments`, title: 'Tidal Gardens | Example', html: ARTICLE_HTML });
  assert.deepEqual(sent.data, { ok: true, id: added.data.id, title: 'Tidal Gardens of the North Coast' });
  const [item] = await list(h.call);
  assert.deepEqual([item.id, item.source, item.kind, item.status, item.engine, item.error], [added.data.id, 'link', 'article', 'ready', 'browser', undefined]);
  const doc = (await h.call(`/api/reader/doc?id=${item.id}`)).data;
  assert.match(doc.text, /^# Tidal Gardens of the North Coast\n/);
  assert.match(doc.text, /Sea kale/);
  assert.equal(/garden\.jpg|tracker|Subscribe/.test(doc.text), false, 'Readability dropped the page furniture');
  // A different page: a new document at the top.
  const other = await pagePost(h.call, h.key, { url: 'https://www.example.test/notes/tides', html: ARTICLE_HTML.replace('Tidal Gardens of the North Coast', 'Tide notes') });
  assert.equal(other.status, 200);
  assert.equal((await list(h.call))[0].id, other.data.id);
  // Logs: hosts, never the query (the gift code), the key or the text.
  const joined = logs.join('\n');
  assert.match(joined, /host=news\.example\.test/);
  for (const secret of ['GIFT123', 'unlocked_article_code', h.key, 'Sea kale', 'tidal-gardens']) assert.equal(joined.includes(secret), false, secret);
});

test('page limits: https only, 5 MB of HTML, a page with no article text, a bad body', async t => {
  const h = await bridge(t);
  const answer = async body => (await pagePost(h.call, h.key, body)).data;
  assert.deepEqual(await answer({ url: 'http://www.example.test/a', html: ARTICLE_HTML }), { ok: false, error: 'https pages only' });
  assert.deepEqual(await answer({ url: 'not a url', html: ARTICLE_HTML }), { ok: false, error: 'not a URL' });
  assert.deepEqual(await answer({ url: PAGE, html: '' }), { ok: false, error: 'empty page' });
  assert.deepEqual(await answer({ url: PAGE, html: '<html><body><nav>Menu</nav></body></html>' }), { ok: false, error: 'no article text on the page' });
  const big = `<html><body><article><p>${'a'.repeat(5 * 1024 * 1024)}</p></article></body></html>`;
  const tooBig = await pagePost(h.call, h.key, { url: PAGE, html: big });
  assert.deepEqual([tooBig.status, tooBig.data], [413, { ok: false, error: 'page over 5 MB' }]);
  const huge = await h.call('/api/reader/page', { method: 'POST', token: h.key, raw: Buffer.alloc(9 * 1024 * 1024, 32) });
  assert.deepEqual([huge.status, huge.data], [413, { ok: false, error: 'page over 5 MB' }]);
  const notJson = await h.call('/api/reader/page', { method: 'POST', token: h.key, raw: Buffer.from('{oops') });
  assert.deepEqual([notJson.status, notJson.data], [400, { ok: false, error: 'bad request' }]);
  assert.deepEqual(await list(h.call), [], 'nothing added');
});

test('the form fallback: a small page in the language, the same key, the same checks', async t => {
  const h = await bridge(t);
  const { port } = h.server.address();
  const post = (fields, type = 'application/x-www-form-urlencoded') => request(port, '/api/reader/page-form', { method: 'POST',
    headers: { 'content-type': type, origin: SITE }, body: new URLSearchParams(fields).toString() });
  const ok = await post({ key: h.key, url: PAGE, title: 'Tidal gardens', html: ARTICLE_HTML, lang: 'ja' });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /^text\/html/);
  assert.match(ok.headers.get('content-security-policy'), /default-src 'none'/);
  assert.match(ok.text, /HUD Desk に追加しました/);
  assert.match(ok.text, /Tidal Gardens of the North Coast/);
  assert.doesNotMatch(ok.text, /<script/i);
  assert.equal((await list(h.call))[0].engine, 'browser');
  const wrong = await post({ key: 'x'.repeat(32), url: PAGE, html: ARTICLE_HTML, lang: 'en' });
  assert.equal(wrong.status, 401);
  assert.match(wrong.text, /key was replaced/);
  const empty = await post({ key: h.key, url: PAGE, html: '<p></p>', lang: 'en' });
  assert.equal(empty.status, 422);
  assert.match(empty.text, /Not added to HUD Desk/);
  assert.match(empty.text, /no article text on the page/);
  assert.equal((await post({ key: h.key, url: PAGE, html: ARTICLE_HTML }, 'text/plain')).status, 415);
  // A title from the page is escaped on the result page.
  assert.match(resultPage({ ok: true, title: '<b>&"x"</b>', lang: 'en' }), /&lt;b&gt;&amp;&quot;x&quot;&lt;\/b&gt;/);
});

// ---- Snapshot pages (coordinator, 2026-11-30: 'he will also use the bookmark on archive.today
// snapshot pages ... after passing their check himself in Chrome') ----
test('an archive.today snapshot: the original address from Saved from, the archived title and article, no header', () => {
  for (const [label, html] of [['with #HEADER', ARCHIVE_TODAY], ['without the id', ARCHIVE_TODAY.replace('id="HEADER"', 'class="top"')]]) {
    const page = pageArticle(html, 'https://archive.ph/Fx7Qa');
    assert.equal(page.original, 'https://news.example.test/2026/11/29/harbour-reopens.html?unlocked_article_code=GIFT123&smid=url-share', label);
    assert.equal(page.archive, 'https://archive.ph/Fx7Qa', label);
    assert.equal(page.title, 'The harbour reopens after the winter storms', label);
    assert.match(page.markdown, /^# The harbour reopens after the winter storms\n/, label);
    assert.match(page.markdown, /forty metres of stone/, label);
    assert.match(page.markdown, /- The fuel berth reopens on Friday\./, label);
    for (const furniture of ['Saved from', 'webpage capture', 'report bug', 'download .zip', 'Buy me a coffee', 'archived', '29 Nov 2026']) {
      assert.equal(page.markdown.includes(furniture), false, `${label}: ${furniture}`);
    }
  }
  // The service's other names, and the long address form with the original in the path.
  for (const host of ['archive.today', 'archive.is', 'archive.li', 'archive.vn', 'archive.md']) {
    assert.equal(pageArticle(ARCHIVE_TODAY, `https://${host}/Fx7Qa`).original?.startsWith('https://news.example.test/'), true, host);
  }
  assert.deepEqual(snapshotOf('https://archive.ph/2026.11.29-123456/https://news.example.test/a.html?x=1'), { service: 'archive.today', original: 'https://news.example.test/a.html?x=1' });
  assert.deepEqual(snapshotOf('https://archive.ph/newest/https://news.example.test/a.html'), { service: 'archive.today', original: 'https://news.example.test/a.html' });
  assert.deepEqual(snapshotOf('https://archive.ph/Fx7Qa'), { service: 'archive.today', original: null });
  assert.equal(snapshotOf('https://news.example.test/a'), null);
});

test('a Wayback replay page: the original address from the path, the toolbar and banner removed', () => {
  const at = 'https://web.archive.org/web/20261001093000/https://almanac.example.test/tides/bay.html?view=print';
  const page = pageArticle(WAYBACK, at);
  assert.equal(page.original, 'https://almanac.example.test/tides/bay.html?view=print');
  assert.equal(page.archive, at);
  assert.match(page.markdown, /^# Tide tables for the synthetic bay\n/);
  assert.match(page.markdown, /Spring tides fall two days after/);
  for (const furniture of ['Wayback Machine', 'captures', 'Archive Team', 'Donate']) assert.equal(page.markdown.includes(furniture), false, furniture);
  assert.deepEqual(snapshotOf('https://web.archive.org/web/20261001093000id_/https:/almanac.example.test/x'), { service: 'wayback', original: 'https://almanac.example.test/x' });
  assert.deepEqual(snapshotOf('https://web.archive.org/web/2026/'), { service: 'wayback', original: null });
});

test('a snapshot sent from the browser becomes the ORIGINAL link (archive kept) and fills the failed gift link', async t => {
  const h = await bridge(t);
  const gift = 'https://news.example.test/2026/11/29/harbour-reopens.html?unlocked_article_code=GIFT123&smid=url-share';
  const added = await h.post('/api/reader/add', { url: gift });
  await h.reader.idle();
  assert.equal((await list(h.call))[0].status, 'failed');
  const sent = await pagePost(h.call, h.key, { url: 'https://archive.ph/Fx7Qa', title: 'archive.ph', html: ARCHIVE_TODAY });
  assert.deepEqual(sent.data, { ok: true, id: added.data.id, title: 'The harbour reopens after the winter storms' });
  const [item] = await list(h.call);
  assert.deepEqual([item.status, item.engine, item.title], ['ready', 'browser', 'The harbour reopens after the winter storms']);
  await h.reader.flush();
  const stored = JSON.parse(readFileSync(join(h.dir, 'index.json'), 'utf8')).items.find(r => r.id === added.data.id);
  assert.deepEqual([stored.url, stored.archiveUrl], [gift, 'https://archive.ph/Fx7Qa']);
  // A Wayback page of an article not in the Reader: a new link with the original address.
  const wayback = await pagePost(h.call, h.key, { url: 'https://web.archive.org/web/20261001093000/https://almanac.example.test/tides/bay.html', html: WAYBACK });
  await h.reader.flush();
  const record = JSON.parse(readFileSync(join(h.dir, 'index.json'), 'utf8')).items.find(r => r.id === wayback.data.id);
  assert.deepEqual([record.source, record.url, record.archiveUrl, record.engine], ['link', 'https://almanac.example.test/tides/bay.html',
    'https://web.archive.org/web/20261001093000/https://almanac.example.test/tides/bay.html', 'browser']);
  // Sent again: the same document (by its snapshot address too).
  assert.equal((await pagePost(h.call, h.key, { url: 'https://archive.ph/Fx7Qa', html: ARCHIVE_TODAY })).data.id, added.data.id);
});

// ---- The bookmark's code, run in a linkedom page (the same code the phone's Chrome runs) ----
function page(t, { href = PAGE, html = ARTICLE_HTML, fetch, open } = {}) {
  const { document, Event } = parseHTML(html);
  const notes = [], forms = [], timers = [], calls = [];
  const create = document.createElement.bind(document);
  // linkedom's form has no submit(): a spy stands in for the browser's form submission.
  document.createElement = name => {
    const element = create(name);
    if (String(name).toLowerCase() === 'form') { element.submitted = 0; element.submit = () => { element.submitted++; forms.push(element); }; }
    return element;
  };
  const context = vm.createContext({
    window: open ? { open } : {}, document, location: { href }, Blob, JSON, String,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    fetch: (url, options) => { calls.push({ url, options }); return fetch(url, options); },
  });
  const note = () => document.getElementById('hud-desk-note')?.textContent ?? null;
  return { document, Event, context, notes, forms, timers, calls, note };
}
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve)); };
const run = (code, p) => vm.runInContext(code.slice('javascript:'.length), p.context);
const CODE = bookmarkletCode({ origin: ORIGIN, key: 'k'.repeat(32), lang: 'en' });
const M = pageText('en');

test('the bookmark stores the article headline (or Open Graph) and removes repeated intro blocks', async t => {
  const h = await bridge(t);
  for (const [slug, html, title] of [
    ['heading', ARTICLE_VARIANTS_HTML, 'Tidal Gardens of the North Coast'],
    ['social', ARTICLE_VARIANTS_HTML.replace('<h1>', '<h1 hidden>'), 'Social headline'],
  ]) {
    let posted;
    const p = page(t, { href: `https://news.example.test/${slug}`, html, fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      posted = h.call(new URL(url).pathname, { method: options.method, body, token: options.headers.authorization.slice(7) });
      const { status, data } = await posted;
      return { ok: status === 200, status, json: async () => data };
    } });
    run(h.code, p);
    assert.equal(JSON.parse(p.calls[0].options.body).title, 'Search headline');
    const { data } = await posted;
    assert.equal(data.title, title);
    const { text } = (await h.call(`/api/reader/doc?id=${data.id}`)).data;
    assert.equal(text.split('\n')[0], `# ${title}`);
    assert.equal(text.split(ARTICLE_INTRO).length - 1, 2, 'one intro and the distant repetition');
  }
});

test('the bookmark: fetch with the key, scripts dropped but JSON-LD kept, a note that it was sent', async t => {
  const html = ARTICLE_HTML.replace('</head>', '<script>window.secretState = {"user":"fixture"}</script><script type="application/ld+json">{"@type":"NewsArticle","headline":"Tidal Gardens"}</script><style>p{color:red}</style></head>');
  const p = page(t, { html, fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, title: 'Tidal Gardens of the North Coast' }) }) });
  run(CODE, p);
  assert.equal(p.note(), M.sending);
  await settle();
  assert.equal(p.calls.length, 1);
  const [{ url, options }] = p.calls;
  assert.equal(url, `${ORIGIN}/api/reader/page`);
  assert.deepEqual([options.method, options.mode, options.credentials, options.referrerPolicy], ['POST', 'cors', 'omit', 'no-referrer']);
  assert.equal(options.headers.authorization, `Bearer ${'k'.repeat(32)}`);
  const body = JSON.parse(options.body);
  assert.equal(body.url, PAGE);
  assert.match(body.html, /^<!DOCTYPE html><html/);
  assert.match(body.html, /Sea kale/);
  assert.equal(body.html.includes('secretState'), false, 'page scripts are not sent');
  assert.equal(body.html.includes('p{color:red}'), false, 'styles are not sent');
  assert.match(body.html, /application\/ld\+json/, 'JSON-LD metadata is kept for Readability');
  assert.equal(p.note(), `${M.done}\nTidal Gardens of the North Coast`);
  assert.equal(p.forms.length, 0);
  assert.equal(p.context.window.hudDeskSending, 0, 'ready for the next send');
});

test('the bookmark: a blocked fetch (CSP connect-src) falls back to a form in a new tab; a blocked form says to paste the text', async t => {
  const p = page(t, { fetch: async () => { throw new TypeError('Failed to fetch'); } });
  run(CODE, p);
  await settle();
  assert.equal(p.forms.length, 1);
  const [form] = p.forms;
  assert.deepEqual([form.method, form.action, form.target, form.enctype], ['post', `${ORIGIN}/api/reader/page-form`, '_blank', 'application/x-www-form-urlencoded']);
  const fields = Object.fromEntries([...form.querySelectorAll('input')].map(input => [input.name, input.value]));
  assert.deepEqual(Object.keys(fields), ['key', 'url', 'title', 'html', 'lang']);
  assert.deepEqual([fields.key, fields.url, fields.lang], ['k'.repeat(32), PAGE, 'en']);
  assert.match(fields.html, /Sea kale/);
  assert.equal(p.note(), M.form);
  // The page's CSP form-action stops the submission: the browser reports a violation.
  const violation = new p.Event('securitypolicyviolation');
  violation.effectiveDirective = 'form-action';
  p.document.dispatchEvent(violation);
  assert.equal(p.note(), M.blocked);
  // A connect-src violation reported later does not change the note.
  const other = new p.Event('securitypolicyviolation');
  other.effectiveDirective = 'connect-src';
  p.document.dispatchEvent(other);
  assert.equal(p.note(), M.blocked);
  // With window.open (Chrome): the bookmark opens the tab itself and closes it when the form is
  // blocked (a form with target _blank alone left an empty tab behind in Chrome's local check).
  const opened = [];
  const tab = { closed: 0, close() { this.closed++; } };
  const q = page(t, { fetch: async () => { throw new TypeError('Failed to fetch'); }, open: (url, name) => { opened.push([url, name]); return tab; } });
  run(CODE, q);
  await settle();
  assert.deepEqual(opened, [['', 'hud-desk-send']]);
  assert.equal(q.forms[0].target, 'hud-desk-send');
  const blocked = new q.Event('securitypolicyviolation');
  blocked.effectiveDirective = 'form-action';
  q.document.dispatchEvent(blocked);
  assert.equal(tab.closed, 1, 'the empty tab is closed');
  assert.equal(q.note(), M.blocked);
});

test('the bookmark: a refused key, another error, an http page and a page over 5 MB', async t => {
  const answer = (status, data) => async () => ({ ok: status === 200, status, json: async () => data });
  const keyed = page(t, { fetch: answer(401, { ok: false, error: 'unauthorized' }) });
  run(CODE, keyed);
  await settle();
  assert.equal(keyed.note(), M.key);
  assert.equal(keyed.forms.length, 0, 'an HTTP answer is not a blocked fetch: no form');
  const empty = page(t, { fetch: answer(422, { ok: false, error: 'no article text on the page' }) });
  run(CODE, empty);
  await settle();
  assert.equal(empty.note(), `${M.failed} no article text on the page`);
  const plain = page(t, { href: 'http://www.example.test/a', fetch: answer(200, { ok: true }) });
  run(CODE, plain);
  assert.equal(plain.note(), M.https);
  assert.equal(plain.calls.length, 0);
  const big = page(t, { html: `<html><body><p>${'b'.repeat(5 * 1024 * 1024 + 10)}</p></body></html>`, fetch: answer(200, { ok: true }) });
  run(CODE, big);
  assert.equal(big.note(), M.big);
  assert.equal(big.calls.length, 0);
  // One send at a time: a second tap while the first is in flight does nothing.
  let release;
  const slow = page(t, { fetch: () => new Promise(resolve => { release = resolve; }) });
  run(CODE, slow);
  run(CODE, slow);
  assert.equal(slow.calls.length, 1);
  release({ ok: true, status: 200, json: async () => ({ ok: true }) });
  await settle();
  assert.equal(slow.note(), M.done);
});
