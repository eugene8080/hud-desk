// Send to HUD Desk from Android's share sheet (2026-12-04): the installable share target the bridge serves under
// /share/ (bridge/share-app.mjs, bridge/share/). The files behind the private-host gate with a strict CSP and no
// third-party address, the manifest's share_target and icons, the service worker (run in a VM with fake caches),
// and the setup and share pages' scripts, run on linkedom pages from the bytes the bridge serves: the key from
// the fragment, the shared payload, the answers, and one share end to end against a test bridge.
// Synthetic data only: no Chrome, no DNS lookup, no site request.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { SHARE_FILES, SHARE_PAGE_CSP } from '../bridge/share-app.mjs';
import { textFor } from '../extension/lib/send-core.js';
import { PRIVATE_HOST, TOKEN, noEngines, serve, tempDir } from './reader-helpers.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const ORIGIN = `https://${PRIVATE_HOST}:8443`;
const KEY = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

function get(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(body);
    const req = httpRequest({ host: '127.0.0.1', port, path, method, headers: { host: PRIVATE_HOST, ...headers, ...(data ? { 'content-length': data.length } : {}) } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks), text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
}

async function bridge(t, readerOptions = {}) {
  const dir = tempDir(t);
  const served = await serve(t, { readerOptions: { dir, engines: noEngines, log: () => {}, archivePolls: [0], sleep: async () => {},
    checkPublic: async url => { if (!/^https:\/\/[a-z.]+\.example\.test\//.test(url)) throw new Error('remote-refused'); },
    fetch: async () => { throw Object.assign(new Error('remote-failed'), { status: 403 }); }, ...readerOptions } });
  return { ...served, port: served.server.address().port, dir };
}

// The share files as the bridge serves them, written to a folder (as /share/ lays them out) and imported.
async function servedModules(t, port) {
  const folder = join(tempDir(t, 'hud-share-modules-'), 'share');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
  for (const name of ['send-core.js', 'common.js', 'setup.js', 'receive.js']) {
    const answer = await get(port, `/share/${name}`);
    assert.equal(answer.status, 200, name);
    writeFileSync(join(folder, name), answer.bytes);
  }
  const load = name => import(pathToFileURL(join(folder, name)).href);
  return { setup: await load('setup.js'), receive: await load('receive.js'), common: await load('common.js') };
}

const memoryStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return { map, getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key) };
};
const fakeNavigator = (languages = ['en-US']) => {
  const registered = [];
  return { registered, languages, serviceWorker: { register: (url, options) => { registered.push([url, options]); return Promise.resolve(); } } };
};

test('the share files: served behind the private-host gate, with their types, a strict CSP on the pages, no third-party address', async t => {
  const h = await bridge(t);
  for (const [path, [, kind]] of SHARE_FILES) {
    const answer = await get(h.port, path);
    assert.equal(answer.status, 200, path);
    assert.match(answer.headers['content-type'], { html: /^text\/html/, js: /^text\/javascript/, css: /^text\/css/, webmanifest: /^application\/manifest\+json/, png: /^image\/png/ }[kind], path);
    assert.equal(answer.headers['x-content-type-options'], 'nosniff', path);
    assert.equal(answer.headers['referrer-policy'], 'no-referrer', path);
    assert.equal(answer.headers['access-control-allow-origin'], undefined, `${path}: for this origin's pages only`);
    if (kind === 'html') {
      assert.equal(answer.headers['content-security-policy'], SHARE_PAGE_CSP, path);
      assert.doesNotMatch(answer.text, /<script(?![^>]*\bsrc=)/i, `${path}: no inline script`);
      assert.doesNotMatch(answer.text, /\son\w+=/i, `${path}: no inline handler`);
    }
    if (kind !== 'png' && path !== '/share/send-core.js') {
      assert.doesNotMatch(answer.text, /https?:\/\/(?!\/)/i, `${path}: no absolute address (no third-party request)`);
    }
  }
  for (const directive of ["default-src 'none'", "script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(SHARE_PAGE_CSP.includes(directive), directive);
  }
  assert.doesNotMatch(SHARE_PAGE_CSP, /unsafe-inline|unsafe-eval|\*/, 'nothing loosened');
  // The shared module is the extension's own file, byte for byte.
  assert.deepEqual((await get(h.port, '/share/send-core.js')).bytes, readFileSync(new URL('../extension/lib/send-core.js', import.meta.url)));
  // HEAD: the headers only.
  const head = await get(h.port, '/share/', { method: 'HEAD' });
  assert.deepEqual([head.status, head.bytes.length], [200, 0]);
  // The gate: another Host or a Cloudflare header gets nothing.
  for (const headers of [{ host: 'hud.example.com' }, { 'cf-ray': '1' }]) {
    for (const path of ['/share/', '/share/receive', '/share/manifest.webmanifest', '/share/sw.js']) {
      assert.equal((await get(h.port, path, { headers })).status, 403, `${path} ${JSON.stringify(headers)}`);
    }
  }
  // Only the listed files; no path reaches the disk; GET and HEAD only.
  for (const path of ['/share/index.html', '/share/../server.mjs', '/share/%2e%2e/server.mjs', '/share/receive.html', '/share/x.js', '/share/share-app.mjs']) {
    assert.equal((await get(h.port, path)).status, 404, path);
  }
  assert.equal((await get(h.port, '/share/', { method: 'POST', body: 'x' })).status, 405);
  const bare = await get(h.port, '/share');
  assert.deepEqual([bare.status, bare.headers.location], [308, '/share/']);
  // No Reader (reader.enabled false): no share pages either.
  const off = await serve(t, { readerConfig: false });
  const offPort = off.server.address().port;
  assert.equal((await get(offPort, '/share/')).status, 404);
  // The bridge token opens nothing more here (static files need none) and the main app's files are not served from here.
  assert.equal((await get(h.port, '/share/', { headers: { authorization: `Bearer ${TOKEN}` } })).status, 200);
});

test('the manifest: installable in Chrome (name, start_url, standalone, 192 and 512 px icons) and a GET share target', async t => {
  const h = await bridge(t);
  const manifest = JSON.parse((await get(h.port, '/share/manifest.webmanifest')).text);
  assert.equal(manifest.id, '/share/');
  assert.equal(manifest.start_url, '/share/');
  assert.equal(manifest.scope, '/share/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.prefer_related_applications, undefined);
  // enctype: Chrome 158 warns when it is missing, even for GET (scripts/check-send-share.mjs, 2026-12-04).
  assert.deepEqual(manifest.share_target, { action: '/share/receive', method: 'GET', enctype: 'application/x-www-form-urlencoded',
    params: { title: 'title', text: 'text', url: 'url' } });
  const sizes = manifest.icons.map(icon => icon.sizes);
  assert.deepEqual(sizes, ['192x192', '512x512']);
  for (const icon of manifest.icons) {
    const answer = await get(h.port, icon.src);
    assert.equal(answer.status, 200, icon.src);
    const meta = await sharp(answer.bytes).metadata();
    assert.equal(`${meta.width}x${meta.height}`, icon.sizes, icon.src);
    assert.equal(meta.format, 'png');
  }
  // Every page links the manifest; the share action and the start page are served files.
  for (const page of ['/share/', '/share/receive']) {
    assert.match((await get(h.port, page)).text, /<link rel="manifest" href="\/share\/manifest\.webmanifest">/, page);
    assert.ok(SHARE_FILES.has(page), page);
  }
});

test('the service worker: scope /share/, the cache named by the files\' hash, the pages from the cache, the API untouched', async t => {
  const h = await bridge(t);
  const source = (await get(h.port, '/share/sw.js')).text;
  assert.doesNotMatch(source, /@SHARE_VERSION@/);
  const version = /const VERSION = '([0-9a-f]{16})'/.exec(source)?.[1];
  assert.ok(version, 'a 16-hex version');
  assert.equal(/const VERSION = '([0-9a-f]{16})'/.exec((await get(h.port, '/share/sw.js')).text)[1], version, 'stable while the files are');
  const listeners = {}, opened = [], deleted = [], fetched = [];
  const cache = { added: null, addAll: async list => { cache.added = list; }, match: async (request, options) => (new URL(request.url).pathname === '/share/receive' && options?.ignoreSearch ? 'cached receive' : undefined) };
  const self = { addEventListener: (type, fn) => { listeners[type] = fn; }, skipWaiting: async () => {}, clients: { claim: async () => {} }, location: { origin: ORIGIN } };
  vm.runInNewContext(source, { self, URL, Promise, caches: {
    open: async name => { opened.push(name); return cache; }, keys: async () => ['hud-desk-share-old', `hud-desk-share-${version}`, 'other-cache'],
    delete: async name => { deleted.push(name); return true; } }, fetch: async request => { fetched.push(request.url); return 'network'; } });
  const waits = [];
  listeners.install({ waitUntil: promise => waits.push(promise) });
  listeners.activate({ waitUntil: promise => waits.push(promise) });
  await Promise.all(waits);
  assert.deepEqual(opened, [`hud-desk-share-${version}`]);
  for (const path of ['/share/', '/share/receive', '/share/send-core.js', '/share/receive.js', '/share/common.js', '/share/manifest.webmanifest']) assert.ok(cache.added.includes(path), path);
  assert.ok(!cache.added.includes('/share/sw.js'));
  assert.deepEqual(deleted, ['hud-desk-share-old'], 'only its own old caches');
  const respond = async (url, method = 'GET') => {
    let answer = null;
    listeners.fetch({ request: { url, method }, respondWith: value => { answer = value; } });
    return answer === null ? null : await answer;
  };
  assert.equal(await respond(`${ORIGIN}/share/receive?title=x&text=https%3A%2F%2Fexample.org`), 'cached receive', 'the shared link in the query is ignored for the match');
  assert.equal(await respond(`${ORIGIN}/share/icon-192.png`), 'network', 'not cached: from the network');
  assert.equal(await respond(`${ORIGIN}/api/reader/link`, 'POST'), null, 'the link POST is not touched');
  assert.equal(await respond(`${ORIGIN}/api/capabilities`), null, 'outside /share/: not touched');
  assert.equal(await respond(`${ORIGIN}/share/sw.js`), null);
  assert.equal(await respond('https://elsewhere.example.test/share/'), null, 'another origin: not touched');
});

test('the setup page: the key from the fragment is kept and leaves the address bar; paste, another bridge, Remove', async t => {
  const h = await bridge(t);
  const { setup, common } = await servedModules(t, h.port);
  const page = () => parseHTML(readFileSync(new URL('../bridge/share/index.html', import.meta.url), 'utf8')).document;
  const env = (href, { languages, storage = memoryStorage() } = {}) => {
    const url = new URL(href);
    const replaced = [];
    return { document: page(), location: { href, hash: url.hash, origin: url.origin, search: url.search }, history: { replaceState: (_s, _t, to) => replaced.push(to) },
      localStorage: storage, navigator: fakeNavigator(languages), replaced, storage };
  };
  const ja = textFor('ja');
  const opened = env(`${ORIGIN}/share/#key=${KEY}`, { languages: ['ja-JP', 'en'] });
  setup.runSetup(opened);
  assert.equal(opened.storage.getItem(common.KEY_STORE), KEY);
  assert.deepEqual(opened.replaced, ['/share/'], 'the key leaves the address bar');
  assert.equal(opened.document.getElementById('state').textContent, `${ja.shareSaved} ${ja.shareReady}`);
  assert.equal(opened.document.documentElement.getAttribute('lang'), 'ja');
  assert.equal(opened.document.querySelector('[data-t="shareInstall"]').textContent, ja.shareInstall);
  assert.equal(opened.document.getElementById('forget').hidden, false);
  assert.deepEqual(opened.navigator.registered, [['/share/sw.js', { scope: '/share/' }]]);
  // Remove: the key is gone.
  opened.document.getElementById('forget').dispatchEvent(new opened.document.defaultView.Event('click'));
  assert.equal(opened.storage.getItem(common.KEY_STORE), null);
  assert.equal(opened.document.getElementById('state').textContent, ja.removed);
  // A setup address for another bridge is refused (links would go elsewhere); a bad one too.
  const other = env(`${ORIGIN}/share/#key=${KEY}`);
  other.location.origin = 'https://other.example.test';
  setup.runSetup(other);
  assert.equal(other.storage.getItem(common.KEY_STORE), null);
  assert.equal(other.document.getElementById('state').textContent, textFor('en').shareOther);
  const bad = env(`${ORIGIN}/share/#key=short`);
  setup.runSetup(bad);
  assert.equal(bad.document.getElementById('state').textContent, textFor('en').badCode);
  assert.deepEqual(bad.replaced, ['/share/'], 'a bad key leaves the address bar too');
  // Opened without a key, then pasted: the full address or the key alone.
  const plain = env(`${ORIGIN}/share/`);
  setup.runSetup(plain);
  assert.equal(plain.document.getElementById('state').textContent, textFor('en').none);
  assert.deepEqual(plain.replaced, [], 'nothing to remove');
  const submit = value => {
    plain.document.getElementById('code').value = value;
    const event = new plain.document.defaultView.Event('submit', { cancelable: true });
    plain.document.getElementById('paste').dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.equal(submit(`  ${ORIGIN}/share/#key=${KEY}  `), true, 'the form never posts');
  assert.equal(plain.storage.getItem(common.KEY_STORE), KEY);
  assert.equal(plain.document.getElementById('code').value, '', 'the field is emptied');
  plain.storage.removeItem(common.KEY_STORE);
  submit(KEY.replace('A', 'B'));
  assert.equal(plain.storage.getItem(common.KEY_STORE), KEY.replace('A', 'B'));
  submit('nonsense');
  assert.equal(plain.document.getElementById('state').textContent, textFor('en').badCode);
});

test('the share page: the link from the payload to POST /api/reader/link with the key; each answer said', async t => {
  const h = await bridge(t);
  const { receive, common } = await servedModules(t, h.port);
  const html = readFileSync(new URL('../bridge/share/receive.html', import.meta.url), 'utf8');
  const en = textFor('en');
  async function share(query, { key = KEY, answer, languages } = {}) {
    const { document } = parseHTML(html);
    const calls = [], replaced = [], timers = [];
    let closed = 0;
    const storage = memoryStorage(key ? { [common.KEY_STORE]: key } : {});
    const fetch = async (url, options) => { calls.push({ url, options }); return answer(); };
    const state = await receive.runReceive({ document, location: { search: query }, history: { replaceState: (_s, _t, to) => replaced.push(to) }, localStorage: storage,
      navigator: fakeNavigator(languages), fetch, close: () => { closed++; }, setTimeout: (fn, ms) => timers.push({ fn, ms }) });
    const text = id => document.getElementById(id).textContent;
    return { state, calls, replaced, document, text, timers, closed: () => closed, click: id => document.getElementById(id).dispatchEvent(new document.defaultView.Event('click')) };
  }
  const json = (status, body) => () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const query = '?' + new URLSearchParams({ title: '', text: 'The harbour reopens https://news.example.test/a.html?smid=share', url: '' });

  const added = await share(query, { answer: json(200, { ok: true, id: '0123456789abcdef', title: 'The harbour reopens' }) });
  assert.equal(added.state, 'added');
  assert.deepEqual(added.replaced, ['/share/receive'], 'the shared link leaves the address bar');
  assert.equal(added.calls.length, 1);
  const [{ url, options }] = added.calls;
  assert.equal(url, '/api/reader/link', 'same origin');
  assert.deepEqual([options.method, options.credentials, options.referrerPolicy, options.cache], ['POST', 'omit', 'no-referrer', 'no-store']);
  assert.equal(options.headers.authorization, `Bearer ${KEY}`);
  // wait: true (2026-12-04): the bridge answers when the link's fetch is done (or 'pending' after its bound).
  assert.deepEqual(JSON.parse(options.body), { url: 'https://news.example.test/a.html?smid=share', title: 'The harbour reopens', wait: true });
  assert.ok(options.signal, 'a time limit');
  assert.deepEqual([added.text('heading'), added.text('detail'), added.text('note')], [en.added, 'The harbour reopens', en.fetching]);
  assert.equal(added.document.getElementById('setup').hidden, true);
  // Done closes the window if it can, and says it can be closed.
  added.click('done');
  assert.equal(added.closed(), 1);
  added.timers[0].fn();
  assert.equal(added.text('note'), en.closeNote);

  const already = await share(query, { answer: json(200, { ok: true, id: '0123456789abcdef', title: 'Kept title', existing: true }) });
  assert.deepEqual([already.state, already.text('heading'), already.text('detail')], ['already', en.already, 'Kept title']);
  const noKey = await share(query, { key: null, answer: json(200, { ok: true }) });
  assert.deepEqual([noKey.state, noKey.calls.length, noKey.text('note')], ['no-key', 0, en.noKey]);
  assert.equal(noKey.document.getElementById('setup').hidden, false, 'a link to the setup page');
  const noLink = await share('?text=just%20words', { answer: json(200, { ok: true }) });
  assert.deepEqual([noLink.state, noLink.calls.length, noLink.text('detail'), noLink.text('note')], ['no-link', 0, en.noLink, en.noLinkHint]);
  // An app's own deep link only: no web link, never a request (the bridge would answer 400).
  const deep = await share('?' + new URLSearchParams({ title: 'Harbour', text: 'examplenews://story/123' }), { answer: json(200, { ok: true }) });
  assert.deepEqual([deep.state, deep.calls.length, deep.text('heading')], ['no-link', 0, en.notAdded]);
  // The waited answers (2026-12-04): ready, only the start (paywall), nothing, still fetching.
  const id = '0123456789abcdef';
  const ready = await share(query, { answer: json(200, { ok: true, id, title: 'The harbour reopens', status: 'ready' }) });
  assert.deepEqual([ready.state, ready.text('heading'), ready.text('detail'), ready.text('note')], ['added', en.added, 'The harbour reopens', '']);
  const readyAgain = await share(query, { answer: json(200, { ok: true, id, title: 'The harbour reopens', status: 'ready', existing: true }) });
  assert.deepEqual([readyAgain.state, readyAgain.text('heading')], ['already', en.already]);
  const partial = await share(query, { answer: json(200, { ok: true, id, title: 'The harbour reopens', status: 'partial', reason: 'paywalled, no archive copy' }) });
  assert.deepEqual([partial.state, partial.text('heading'), partial.text('note')], ['partial', en.added, `${en.partial} ${en.sendPage}`]);
  const nothing = await share(query, { answer: json(200, { ok: true, id, title: 'The harbour reopens', status: 'failed', reason: 'site refused the fetch, no archive copy' }) });
  assert.deepEqual([nothing.state, nothing.text('note')], ['fetch-failed', `${en.fetchFailed} site refused the fetch, no archive copy\n${en.sendPage}`]);
  const pending = await share(query, { answer: json(200, { ok: true, id, title: 'The harbour reopens', status: 'pending' }) });
  assert.deepEqual([pending.state, pending.text('heading'), pending.text('note')], ['pending', en.added, en.stillFetching]);
  const browser = await share(query, { answer: json(200, { ok: true, id, title: 'The harbour reopens', status: 'pending',
    reason: "fetching through your PC's Chrome" }) });
  assert.deepEqual([browser.state, browser.text('heading'), browser.text('note')], ['pending', en.added, en.browserPending]);
  const zh = await share(query, { languages: ['zh-TW'], answer: json(200, { ok: true, id, title: 'T', status: 'partial', reason: 'paywalled, no archive copy' }) });
  assert.equal(zh.text('note'), `${textFor('zh-Hant').partial} ${textFor('zh-Hant').sendPage}`);
  const offline = await share(query, { answer: () => { throw new TypeError('Failed to fetch'); } });
  assert.deepEqual([offline.state, offline.text('heading'), offline.text('note')], ['offline', en.notAdded, en.offline]);
  const replacedKey = await share(query, { answer: json(401, { ok: false, error: 'unauthorized' }) });
  assert.deepEqual([replacedKey.state, replacedKey.text('note')], ['key', en.shareKey]);
  assert.equal(replacedKey.document.getElementById('setup').hidden, false);
  const refused = await share(query, { answer: json(400, { ok: false, error: 'address refused: public https sites only' }) });
  assert.deepEqual([refused.state, refused.text('note')], ['refused', en.refused]);
  const httpLink = await share(query, { answer: json(400, { ok: false, error: 'https links only' }) });
  assert.equal(httpLink.state, 'refused');
  const failed = await share(query, { answer: json(500, { ok: false, error: 'internal' }) });
  assert.deepEqual([failed.state, failed.text('note')], ['failed', `${en.linkFailed} internal`]);
  const notJson = await share(query, { answer: () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('x'); } }) });
  assert.deepEqual([notJson.state, notJson.text('note')], ['failed', `${en.linkFailed} 502`]);
  // In the browser's language.
  const ko = await share(query, { languages: ['ko-KR'], answer: json(200, { ok: true, title: 'T' }) });
  assert.equal(ko.text('heading'), textFor('ko').added);
});

test('one share end to end: the share page\'s request against a test bridge adds the link', async t => {
  const h = await bridge(t);
  const { receive, common } = await servedModules(t, h.port);
  const key = /#key=([A-Za-z0-9_-]{32})$/.exec((await h.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}`)).data.setup)[1];
  // fetch, as the share page's same-origin request reaches the bridge (the Host is the tailnet name).
  const fetch = async (path, options) => {
    const answer = await get(h.port, path, { method: options.method, headers: options.headers, body: options.body });
    return { ok: answer.status < 300, status: answer.status, json: async () => JSON.parse(answer.text) };
  };
  const { document } = parseHTML(readFileSync(new URL('../bridge/share/receive.html', import.meta.url), 'utf8'));
  const state = await receive.runReceive({ document, location: { search: '?' + new URLSearchParams({ title: 'Tide notes', text: 'https://www.example.test/notes/tides?utm_source=app' }) },
    history: { replaceState: () => {} }, localStorage: memoryStorage({ [common.KEY_STORE]: key }), navigator: fakeNavigator(), fetch, close: () => {}, setTimeout: () => {} });
  // The test bridge's site refuses every fetch and has no archive copy: the waited answer says so.
  assert.equal(state, 'fetch-failed');
  assert.equal(document.getElementById('detail').textContent, 'Tide notes');
  assert.equal(document.getElementById('note').textContent, `${textFor('en').fetchFailed} site refused the fetch, no archive copy\n${textFor('en').sendPage}`);
  const [item] = (await h.call('/api/reader/list?page=0')).data.items;
  assert.deepEqual([item.source, item.title, item.status], ['link', 'Tide notes', 'failed']);
  await h.reader.idle();
  // With the bridge token instead of the key: refused, nothing more added.
  const { document: second } = parseHTML(readFileSync(new URL('../bridge/share/receive.html', import.meta.url), 'utf8'));
  const refused = await receive.runReceive({ document: second, location: { search: '?text=https%3A%2F%2Fwww.example.test%2Fother' }, history: { replaceState: () => {} },
    localStorage: memoryStorage({ [common.KEY_STORE]: TOKEN.padEnd(32, 'x').slice(0, 32) }), navigator: fakeNavigator(), fetch, close: () => {}, setTimeout: () => {} });
  assert.equal(refused, 'key');
  assert.equal((await h.call('/api/reader/list?page=0')).data.items.length, 1);
});
