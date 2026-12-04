// Content search routes (2026-12-02; bridge/search.mjs): Enter on a list's Ctrl+F query. One read-only GET route
// per module, each with a fake behind it: Gmail's API, Beeper Desktop's API, the Reader library, the AI Chat store.
// Checked: what is asked of the service, the caps (query length, page size, result count), an empty or bad query
// refused, nothing written, the capability flag, and that logs carry no query or text. Coding's route is in
// tests/local-agents.test.mjs (it needs the local transcripts fixture). Invented names and example.test addresses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOKEN_URL } from '../bridge/gmail.mjs';
import { BRIDGE_VERSION } from '../bridge/version.mjs';
import { gmailSnippet } from '../bridge/mail.mjs';
import { MAX_RESULTS, pageOf, readSearch, resultCache } from '../bridge/search.mjs';

// Before the bridge loads (it resolves the Orca CLI once): no test here reaches the PC's real Orca.
process.env.ORCA_BIN = join(tmpdir(), 'hud-desk-missing-orca.exe');
const { createBridge } = await import('../bridge/server.mjs');
const { captureConsole, noEngines, serve: serveReader, tempDir, until } = await import('./reader-helpers.mjs');

const PRIVATE_HOST = 'device.example.test';
const QUERY = 'lighthouse keeper';

async function serve(t, options) {
  const server = createBridge({ token: 'search-fixture', privateHosts: [PRIVATE_HOST], localAgentsConfig: false,
    readerConfig: { enabled: false }, mailConfig: null, beeperConfig: null, ...options }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return path => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path,
      headers: { host: PRIVATE_HOST, authorization: 'Bearer search-fixture' } }, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('search helpers: the query is trimmed and capped, pages are bounded, a kept result is reused unless fresh', async () => {
  const bad = () => new Error('bad');
  const read = q => readSearch(new URLSearchParams(q), bad);
  assert.deepEqual({ ...read({ q: '  Lighthouse   Keeper ' }), words: undefined }, { query: 'Lighthouse Keeper', words: undefined, page: 0, size: 8 });
  for (const q of [{}, { q: '' }, { q: '   ' }, { q: 'x'.repeat(101) }, { q: 'a\u0000b' }, { q: 'ok', page: '-1' }, { q: 'ok', size: '41' }, { q: 'ok', size: '0' }, { q: 'ok', page: 'x' }]) {
    assert.throws(() => read(q), /bad/, JSON.stringify(q));
  }
  assert.equal(read({ q: 'x'.repeat(100) }).query.length, 100);
  const all = Array.from({ length: MAX_RESULTS }, (_, i) => i);
  assert.deepEqual(pageOf(all, 1, 8), { items: all.slice(8, 16), hasMore: true, total: MAX_RESULTS, totalExact: false });
  assert.deepEqual(pageOf([1, 2], 0, 8), { items: [1, 2], hasMore: false, total: 2 });
  let loads = 0;
  const cache = resultCache({ ttl: 60_000 });
  await cache.get('k', async () => ++loads);
  assert.equal(await cache.get('k', async () => ++loads), 1, 'kept');
  assert.equal(await cache.get('k', async () => ++loads, true), 2, 'fresh: searched again');
  assert.equal(gmailSnippet('Notes from the keeper &amp; crew &#39;north&#39; &lt;b&gt;  done'), "Notes from the keeper & crew 'north' <b> done");
});

function gmailFixture() {
  const calls = [];
  const now = Date.now();
  const metadata = (id, from, subject, at, labels = []) => ({ messages: [{ id: `${id}-m`, internalDate: String(at), labelIds: labels,
    payload: { headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }] } }] });
  const threads = {
    old2019: metadata('old2019', '"Harbour Office" <office@example.test>', 'Rota for the season', Date.parse('2019-05-04T10:00:00Z')),
    recent: metadata('recent', 'keeper@example.test', 'Lighthouse keeper visit', now - 3_600_000, ['INBOX', 'UNREAD']),
  };
  const transport = (url, options) => {
    if (String(url) === TOKEN_URL) return Response.json({ access_token: 'fixture', expires_in: 600 });
    const { pathname, searchParams } = new URL(url);
    const route = pathname.replace('/gmail/v1/users/me', '');
    calls.push({ method: options.method, route, q: searchParams.get('q'), maxResults: searchParams.get('maxResults') });
    if (route === '/threads') {
      if (searchParams.get('q') !== QUERY) return Response.json({});
      return Response.json({ threads: [{ id: 'recent', snippet: 'No word of it here' }, { id: 'old2019', snippet: 'Notes for the lighthouse keeper &amp; crew' }] });
    }
    if (route.startsWith('/threads/') && threads[route.slice(9)]) return Response.json(threads[route.slice(9)]);
    return Response.json({ error: { message: 'unexpected' } }, { status: 500 });
  };
  return { calls, transport, credentials: async () => ({ client_id: 'fixture', client_secret: 'fixture', refresh_token: 'fixture' }) };
}

test('Email search: Gmail\'s own search of the whole mailbox (no date window), its order, snippets, GET only', async t => {
  const logs = captureConsole(t);
  const gmail = gmailFixture();
  const get = await serve(t, {
    mailConfig: { oauthClientFile: 'fixture.json', accounts: [{ id: 'work', short: 'W', address: 'fixture@example.test', tokenFile: '.local/mail/fixture.json' }],
      windowDays: 30, refreshSeconds: 120 },
    mailOptions: { gmailOptions: { transport: gmail.transport, credentials: gmail.credentials }, coldWaitMs: 50 },
  });
  assert.ok((await get('/api/capabilities')).data.search.includes('email'));
  const { status, data } = await get(`/api/mail/search?${new URLSearchParams({ account: 'work', q: QUERY, page: '0', size: '8' })}`);
  assert.equal(status, 200);
  assert.deepEqual(data.items.map(item => [item.id, item.account, item.unread]), [['recent', 'work', true], ['old2019', 'work', false]]);
  assert.equal(data.items[0].snippet, 'Lighthouse keeper visit', 'no query word in Gmail\'s snippet: the subject');
  assert.equal(data.items[1].snippet, 'Notes for the lighthouse keeper & crew');
  assert.equal(data.items[1].from, 'Harbour Office');
  assert.equal(data.total, 2);
  assert.equal(data.hasMore, false);
  const search = gmail.calls.find(call => call.route === '/threads');
  assert.equal(search.q, QUERY, 'the typed words only: no newer_than window');
  assert.equal(search.maxResults, String(MAX_RESULTS));
  assert.ok(gmail.calls.every(call => call.method === 'GET'), 'nothing written to Gmail');
  // Page 1 of the same search reads no ids again.
  const searches = gmail.calls.filter(call => call.route === '/threads').length;
  assert.deepEqual((await get(`/api/mail/search?${new URLSearchParams({ account: 'work', q: QUERY, page: '1', size: '1' })}`)).data.items.map(item => item.id), ['old2019']);
  assert.equal(gmail.calls.filter(call => call.route === '/threads').length, searches);
  for (const query of [{ account: 'work', q: '' }, { account: 'work', q: 'x'.repeat(101) }, { account: 'nobody', q: QUERY }, { account: 'work', q: QUERY, size: '41' }]) {
    assert.equal((await get(`/api/mail/search?${new URLSearchParams(query)}`)).status, 400, JSON.stringify(query));
  }
  assert.ok(!logs.some(line => /lighthouse|keeper|Harbour/i.test(line)), 'no query or mail text in the log');
});

function beeperFixture() {
  const requests = [];
  const chat = (id, title, accountID, network) => ({ id, title, accountID, network, type: 'group', lastActivity: '2026-12-01T10:00:00Z', unreadCount: 0 });
  const chats = [chat('!north:example.test', 'North shore crew', 'acc-wa', 'WhatsApp'), chat('!south:example.test', 'South pier', 'acc-sig', 'Signal'),
    chat('!east:example.test', 'East light', 'acc-wa', 'WhatsApp')];
  const message = (chatID, accountID, text, senderName = 'Rowan Example', isSender = false) =>
    ({ id: `m-${requests.length}-${chatID}`, chatID, accountID, text, senderName, isSender, timestamp: '2026-12-01T09:00:00Z', type: 'TEXT' });
  const details = Object.fromEntries(chats.map(row => [row.id, row]));
  const transport = async url => {
    const { pathname, searchParams } = new URL(url);
    requests.push({ pathname, params: Object.fromEntries(searchParams) });
    if (pathname === '/v1/accounts') return Response.json([{ accountID: 'acc-wa', network: 'WhatsApp' }, { accountID: 'acc-sig', network: 'Signal' }]);
    if (pathname === '/v1/chats') return Response.json({ items: chats, hasMore: false });
    if (pathname === '/v1/messages/search') {
      if (!searchParams.get('cursor')) return Response.json({ items: [
        message('!north:example.test', 'acc-wa', 'The <b>lighthouse keeper</b> needs the rota'),
        message('!north:example.test', 'acc-wa', 'Older lighthouse keeper note'),
        message('!south:example.test', 'acc-sig', 'keeper of the lighthouse log', '', true),
      ], hasMore: true, oldestCursor: 'cursor-1', newestCursor: 'cursor-0', chats: details });
      return Response.json({ items: [message('!east:example.test', 'acc-wa', 'East lighthouse keeper shift')], hasMore: false, oldestCursor: null, newestCursor: null, chats: details });
    }
    return new Response('{}', { status: 404 });
  };
  return { requests, transport };
}

test('Messaging search: Beeper\'s message search, 20 a request, paged by cursor; the chats holding a match, the network filter', async t => {
  const logs = captureConsole(t);
  const beeper = beeperFixture();
  const get = await serve(t, { beeperConfig: {}, beeperOptions: { coldWaitMs: 200, clientOptions: { transport: beeper.transport, readToken: async () => 'fixture-token' } } });
  assert.ok((await get('/api/capabilities')).data.search.includes('chat'));
  const all = (await get(`/api/chat/search?${new URLSearchParams({ q: QUERY })}`)).data;
  assert.deepEqual(all.items.map(item => [item.id, item.title, item.network]), [
    ['!north:example.test', 'North shore crew', 'WhatsApp'], ['!south:example.test', 'South pier', 'Signal'], ['!east:example.test', 'East light', 'WhatsApp']]);
  assert.equal(all.items[0].snippet, 'Rowan Example: The lighthouse keeper needs the rota', 'the newest match, its sender, HTML as text');
  assert.equal(all.items[1].snippet, 'keeper of the lighthouse log', 'an own message has no sender');
  const searches = beeper.requests.filter(r => r.pathname === '/v1/messages/search');
  assert.deepEqual(searches.map(r => r.params), [{ query: QUERY, limit: '20' }, { query: QUERY, limit: '20', cursor: 'cursor-1', direction: 'before' }]);
  const whatsapp = (await get(`/api/chat/search?${new URLSearchParams({ q: QUERY, networks: 'WhatsApp', size: '1' })}`)).data;
  assert.deepEqual(whatsapp.items.map(item => item.id), ['!north:example.test']);
  assert.equal(whatsapp.total, 2);
  assert.equal(whatsapp.hasMore, true);
  assert.ok(beeper.requests.every(r => !/\/read$|\/messages$/.test(r.pathname)), 'nothing read-marked or sent');
  assert.equal((await get('/api/chat/search?q=')).status, 400);
  assert.ok(!logs.some(line => /lighthouse|keeper|Rowan/i.test(line)), 'no query or message text in the log');
});

test('Reader search: titles and stored text, the list\'s order, a snippet; a document is not marked opened', async t => {
  const logs = captureConsole(t);
  const { get, post } = await serveReader(t, { readerOptions: { dir: tempDir(t), engines: noEngines } });
  const first = (await post('/api/reader/add', { title: 'Coast walk notes', text: 'Day one.\nWe met the lighthouse keeper at the gate and walked on.' })).data.id;
  await post('/api/reader/add', { title: 'Garden list', text: 'Seeds, compost, a keeper of the shed key.' });
  const third = (await post('/api/reader/add', { title: 'Lighthouse keeper diary', text: 'Nothing here about the coast.' })).data.id;
  await until(async () => (await get('/api/reader/list')).data.items.length === 3);
  assert.ok((await get('/api/capabilities')).data.search.includes('reader'));
  const { status, data } = await get(`/api/reader/search?${new URLSearchParams({ q: 'Lighthouse KEEPER' })}`);
  assert.equal(status, 200);
  assert.deepEqual(data.items.map(item => item.id), [third, first], 'newest added first, as the list');
  assert.match(data.items[1].snippet, /met the lighthouse keeper at the gate/);
  assert.equal(data.items[0].snippet, 'Lighthouse keeper diary', 'title only: the title is the snippet');
  assert.deepEqual([data.searched, data.of, data.partial], [3, 3, undefined]);
  assert.equal((await get(`/api/reader/search?${new URLSearchParams({ q: 'keeper', size: '1', page: '1' })}`)).data.items.length, 1);
  assert.ok((await get('/api/reader/list')).data.items.every(item => !item.opened), 'search opens nothing');
  for (const q of ['', ' ', 'x'.repeat(101)]) assert.equal((await get(`/api/reader/search?${new URLSearchParams({ q })}`)).status, 400);
  assert.ok(!logs.some(line => /lighthouse|keeper/i.test(line)), 'no query or text in the log');
});

test('AI Chat search: stored chats by title, question and answer, newest first; the snippet is the first matching message', async t => {
  const dir = tempDir(t), logs = captureConsole(t);
  let stamp = Date.parse('2026-12-01T10:00:00Z');
  const answers = ['The lighthouse keeper lives on the north shore.', 'Bake the bread at 200 degrees.'];
  const bridge = await serveReader(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, now: () => ++stamp, provider: {
    engines: async () => [{ id: 'local', model: 'fixture-local', models: ['fixture-local'], available: true }],
    answer: async () => answers.shift(),
  } } });
  const ask = async text => {
    const chat = (await bridge.post('/api/ai/chats', { engine: 'local' })).data;
    await bridge.post(`/api/ai/chats/${chat.id}/messages`, { text });
    await until(async () => !(await bridge.get(`/api/ai/chats/${chat.id}`)).data.working);
    return chat.id;
  };
  const coast = await ask('Who keeps the light?');
  await ask('How hot for bread?');
  assert.ok((await bridge.get('/api/capabilities')).data.search.includes('ai'));
  const { data } = await bridge.get(`/api/ai/search?${new URLSearchParams({ q: 'keeper lighthouse' })}`);
  assert.deepEqual(data.items.map(item => item.id), [coast]);
  assert.equal(data.items[0].snippet, 'The lighthouse keeper lives on the north shore.');
  assert.equal(data.items[0].history, undefined, 'a list row, not the chat');
  assert.equal((await bridge.get(`/api/ai/search?${new URLSearchParams({ q: 'bread' })}`)).data.items.length, 1);
  assert.equal((await bridge.get('/api/ai/search?q=%20')).status, 400);
  assert.ok(!logs.some(line => /lighthouse|keeper|bread/i.test(line)), 'no query or chat text in the log');
});

test('capabilities reports the bridge version and the searchable modules', async () => {
  // An older bridge sends no field at all; the app's side of that is in tests/ui.test.mjs.
  const server = createBridge({ token: 'search-fixture', privateHosts: [], localAgentsConfig: false, readerConfig: { enabled: false }, mailConfig: null, beeperConfig: null });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/capabilities`, { headers: { authorization: 'Bearer search-fixture' } });
    assert.equal(response.status, 200);
    const caps = await response.json();
    assert.equal(caps.bridgeVersion, BRIDGE_VERSION);
    assert.deepEqual(caps.search, ['coding']);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
