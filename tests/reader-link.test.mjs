// HUD Desk Reader, POST /api/reader/link (2026-12-04): a link from the Android share target or the desktop
// extension, opened by the add-only key only. Auth (the key; never the bridge token), the public-address rule
// (the real assertPublicUrl with a fake DNS), the bounded body, CORS and Private Network Access, the private-host
// gate, the answer, the fetch afterwards, the setup address on the bookmark route, and the logs.
// Synthetic data only: no DNS lookup and no site request is made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { assertPublicUrl } from '../bridge/remote-image.mjs';
import { ARTICLE_HTML, ARTICLE_INTRO, ARTICLE_VARIANTS_HTML, PRIVATE_HOST, TOKEN, captureConsole, noEngines, serve, tempDir, until } from './reader-helpers.mjs';

const ORIGIN = `https://${PRIVATE_HOST}:8443`;
const SITE = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const PAGE = 'https://news.example.test/2026/11/29/tidal-gardens.html?unlocked_article_code=GIFT123&smid=url-share';

// Fake DNS: each name resolves to the addresses listed (as dns.promises.lookup with { all: true }).
const DNS = {
  'news.example.test': ['93.184.216.34'],
  'intranet.example.test': ['10.0.0.5'],
  'home.example.test': ['192.168.1.20'],
  'tailnet.example.test': ['100.101.102.103'],
  'tailnet6.example.test': ['fd7a:115c:a1e0::1'],
  'loop.example.test': ['127.0.0.1'],
  'linklocal.example.test': ['169.254.169.254'],
  'mixed.example.test': ['93.184.216.34', '10.0.0.9'],
};
const lookup = async name => {
  if (!DNS[name]) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
  return DNS[name].map(address => ({ address, family: address.includes(':') ? 6 : 4 }));
};

// A bridge whose Reader fetches links from `pages` (url -> html), else refuses as the site would.
async function bridge(t, { pages = {} } = {}) {
  const dir = tempDir(t);
  const fetched = [];
  const served = await serve(t, { readerOptions: { dir, engines: noEngines, log: () => {}, archivePolls: [0], sleep: async () => {},
    checkPublic: url => assertPublicUrl(url, { lookup }),
    fetch: async url => {
      fetched.push(url);
      if (pages[url]) return { bytes: Buffer.from(pages[url]), contentType: 'text/html; charset=utf-8', url, status: 200 };
      throw Object.assign(new Error('remote-failed'), { status: url.startsWith('https://archive.org/') ? 404 : 403 });
    } } });
  const answer = (await served.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}&lang=en`)).data;
  const key = /#key=([A-Za-z0-9_-]{32})$/.exec(answer.setup ?? '')?.[1];
  return { ...served, dir, key, setup: answer.setup, code: answer.code, fetched };
}
const linkPost = (call, key, body) => call('/api/reader/link', { method: 'POST', body, token: key });
const list = async call => (await call('/api/reader/list?page=0')).data.items;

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

test('the bookmark route answers the setup address with the same add-only key; New key replaces both', async t => {
  const h = await bridge(t);
  assert.equal(h.setup, `${ORIGIN}/share/#key=${h.key}`);
  assert.ok(h.code.includes(`"${h.key}"`), 'the bookmark carries the same key');
  const fresh = (await h.post('/api/reader/bookmarklet', { origin: ORIGIN })).data;
  const next = /#key=([A-Za-z0-9_-]{32})$/.exec(fresh.setup)[1];
  assert.notEqual(next, h.key);
  assert.ok(fresh.code.includes(`"${next}"`));
  assert.equal((await linkPost(h.call, h.key, { url: PAGE })).status, 401, 'the old key stops on the link route too');
  assert.equal((await linkPost(h.call, next, { url: PAGE })).status, 200);
  const capabilities = (await h.call('/api/capabilities')).data;
  assert.equal(capabilities.readerLink, true);
  assert.equal(capabilities.readerPage, true);
});

test('a link: added at once with its title, fetched afterwards; the same link again is the same document', async t => {
  const h = await bridge(t, { pages: { [PAGE]: ARTICLE_VARIANTS_HTML } });
  const logs = captureConsole(t);
  const sent = await linkPost(h.call, h.key, { url: `${PAGE}#comments`, title: '  Shared coastal\nstory  ' });
  assert.equal(sent.status, 200);
  // status (2026-12-04): without wait the answer comes before the fetch: 'pending'.
  assert.deepEqual(Object.keys(sent.data).sort(), ['id', 'ok', 'status', 'title']);
  assert.deepEqual([sent.data.ok, sent.data.title, sent.data.status], [true, 'Shared coastal story', 'pending']);
  const [item] = await list(h.call);
  assert.deepEqual([item.id, item.source, item.kind], [sent.data.id, 'link', 'article']);
  await h.reader.idle();
  const ready = (await list(h.call))[0];
  assert.deepEqual([ready.status, ready.engine, ready.title], ['ready', 'readability', 'Tidal Gardens of the North Coast'], 'the fetch names it');
  const { text } = (await h.call(`/api/reader/doc?id=${ready.id}`)).data;
  assert.equal(text.split(ARTICLE_INTRO).length - 1, 2, 'one intro and the distant repetition');
  assert.deepEqual(h.fetched, [PAGE], 'fetched once, without the fragment');
  // Again (from the share sheet or the bookmark's add): the same document, existing: true, no second fetch.
  const again = await linkPost(h.call, h.key, { url: PAGE });
  assert.deepEqual(again.data, { ok: true, id: sent.data.id, title: 'Tidal Gardens of the North Coast', existing: true, status: 'ready' });
  assert.equal((await h.post('/api/reader/add', { url: PAGE })).data.id, sent.data.id, 'the phone page\'s add finds it too');
  assert.deepEqual((await h.post('/api/reader/add', { url: 'https://www.example.test/other' })).data.ok, true);
  assert.deepEqual(Object.keys((await h.post('/api/reader/add', { url: 'https://www.example.test/third' })).data).sort(), ['id', 'ok'],
    'the phone page\'s answer keeps its shape');
  await h.reader.idle();
  // Logs: the route, its status and the host; never the query, the key or the title.
  const joined = logs.join('\n');
  assert.match(joined, /\/api\/reader\/link 200 host=news\.example\.test/);
  for (const secret of ['GIFT123', 'unlocked_article_code', h.key, 'Tidal gardens', 'tidal-gardens']) assert.equal(joined.includes(secret), false, secret);
});

test('a link the site refuses keeps the shared title (not the host) and fails with the reason', async t => {
  const h = await bridge(t);
  const sent = await linkPost(h.call, h.key, { url: 'https://news.example.test/paywalled', title: 'A paywalled headline' });
  assert.equal(sent.status, 200);
  await h.reader.idle();
  const [item] = await list(h.call);
  assert.deepEqual([item.status, item.title], ['failed', 'A paywalled headline']);
  // Shared again after a failure: back at the top and fetched again.
  const again = await linkPost(h.call, h.key, { url: 'https://news.example.test/paywalled' });
  assert.equal(again.data.existing, true);
  await h.reader.idle();
  assert.equal(h.fetched.filter(url => url === 'https://news.example.test/paywalled').length, 2);
});

test('the public-address rule: https on a public host only; private, loopback, link-local and tailnet addresses refused', async t => {
  const h = await bridge(t);
  const refused = { ok: false, error: 'address refused: public https sites only' };
  for (const url of ['https://intranet.example.test/a', 'https://home.example.test/', 'https://tailnet.example.test/x', 'https://tailnet6.example.test/x',
    'https://loop.example.test/', 'https://linklocal.example.test/latest/meta-data', 'https://mixed.example.test/', 'https://unknown.example.test/',
    'https://10.0.0.1/', 'https://100.100.100.100/', 'https://[::1]/', 'https://news.example.test:8443/a']) {
    const answer = await linkPost(h.call, h.key, { url });
    assert.deepEqual([answer.status, answer.data], [400, refused], url);
  }
  for (const [url, error] of [['http://news.example.test/a', 'https links only'], ['ftp://news.example.test/a', 'https links only'],
    ['https://user:pw@news.example.test/a', 'https links only'], [`https://news.example.test/${'a'.repeat(4100)}`, 'https links only'],
    ['not a url', 'not a URL'], ['', 'not a URL']]) {
    const answer = await linkPost(h.call, h.key, { url });
    assert.deepEqual([answer.status, answer.data], [400, { ok: false, error }], url.slice(0, 60));
  }
  for (const [body, error] of [[{}, 'url'], [{ url: 42 }, 'url'], [[PAGE], 'bad request'], [{ url: PAGE, title: 7 }, 'bad title'], [null, 'bad request']]) {
    const answer = await linkPost(h.call, h.key, body);
    assert.deepEqual([answer.status, answer.data], [400, { ok: false, error }], JSON.stringify(body));
  }
  assert.deepEqual(await list(h.call), [], 'nothing added');
  assert.deepEqual(h.fetched, [], 'nothing fetched');
});

test('the key: only the add-only key opens the link route; the bridge token does not; the key opens nothing new', async t => {
  const h = await bridge(t);
  for (const token of [TOKEN, '', 'x'.repeat(32), `${h.key}x`]) {
    const answer = await linkPost(h.call, token, { url: PAGE });
    assert.deepEqual([answer.status, answer.data], [401, { ok: false, error: 'unauthorized' }], token.slice(0, 8));
  }
  // The add-only key on the routes next to it: still refused.
  for (const [path, method] of [['/api/reader/add', 'POST'], ['/api/reader/list?page=0', 'GET'], ['/api/reader/bookmarklet', 'POST'], ['/api/capabilities', 'GET']]) {
    const answer = await h.call(path, { method, body: method === 'POST' ? { url: PAGE, origin: ORIGIN } : undefined, token: h.key });
    assert.equal(answer.status, 401, `${method} ${path}`);
  }
  assert.deepEqual(await list(h.call), [], 'nothing added');
});

test('the body is bounded and JSON; GET is refused; CORS and Private Network Access as on the page route; the private-host gate', async t => {
  const h = await bridge(t);
  const { port } = h.server.address();
  const big = await request(port, '/api/reader/link', { method: 'POST', headers: { authorization: `Bearer ${h.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ url: PAGE, title: 'x'.repeat(70 * 1024) }) });
  assert.deepEqual([big.status, JSON.parse(big.text)], [413, { ok: false, error: 'request too large' }]);
  const unauthorisedBig = await request(port, '/api/reader/link', { method: 'POST', headers: { authorization: 'Bearer nope', 'content-type': 'application/json' },
    body: JSON.stringify({ url: PAGE, title: 'x'.repeat(70 * 1024) }) });
  assert.equal(unauthorisedBig.status, 413, 'a body announced too large is refused unread');
  const notJson = await request(port, '/api/reader/link', { method: 'POST', headers: { authorization: `Bearer ${h.key}`, 'content-type': 'application/json' }, body: '{oops' });
  assert.deepEqual([notJson.status, JSON.parse(notJson.text)], [400, { ok: false, error: 'bad request' }]);
  assert.equal((await request(port, '/api/reader/link', { headers: { authorization: `Bearer ${h.key}` } })).status, 405);
  // The extension's service worker: its origin allowed (as '*', a chrome-extension: origin is not http(s)).
  const preflight = await request(port, '/api/reader/link', { method: 'OPTIONS', headers: { origin: 'https://www.example.test', 'access-control-request-method': 'POST',
    'access-control-request-headers': 'authorization,content-type', 'access-control-request-private-network': 'true' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://www.example.test');
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
  assert.equal(preflight.headers.get('access-control-allow-private-network'), 'true');
  const fromExtension = await request(port, '/api/reader/link', { method: 'POST', headers: { origin: SITE, authorization: `Bearer ${h.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ url: PAGE }) });
  assert.equal(fromExtension.status, 200);
  assert.equal(fromExtension.headers.get('access-control-allow-origin'), '*');
  assert.equal(fromExtension.headers.get('cache-control'), 'no-store');
  // Another Host, or a Cloudflare header: refused before the key is read.
  for (const headers of [{ host: 'hud.example.com' }, { 'cf-connecting-ip': '1.2.3.4' }]) {
    const gated = await request(port, '/api/reader/link', { method: 'POST', headers: { authorization: `Bearer ${h.key}`, 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ url: 'https://news.example.test/gated' }) });
    assert.deepEqual([gated.status, JSON.parse(gated.text)], [403, { ok: false, error: 'private-route' }], JSON.stringify(headers));
  }
  // The options page's check: an empty body with the right key is a 400 (the key works), nothing added.
  const check = await request(port, '/api/reader/link', { method: 'POST', headers: { authorization: `Bearer ${h.key}`, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(check.status, 400);
  await until(async () => (await list(h.call)).length === 1);
  assert.deepEqual((await list(h.call)).map(item => item.title), ['news.example.test'], 'only the extension\'s link');
});
