import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { once } from 'node:events';
import WebSocket from 'ws';
import { BROWSER_PENDING } from '../extension/lib/send-core.js';
import { allowedBrowserUrl, browserSites } from '../extension/lib/browser-sites.js';
import { createBrowserJobs } from '../bridge/reader-browser.mjs';
import { BROWSER_WAKE_ROUTE, JOB_AVAILABLE } from '../extension/lib/browser-wake.js';
import { ARTICLE_HTML, ARTICLE_INTRO, ARTICLE_VARIANTS_HTML, noEngines, PRIVATE_HOST, serve, tempDir, until } from './reader-helpers.mjs';

const ROUTE = '/api/reader/browser-jobs';
const LINK = 'https://news.example.test/article?gift=example';
const SETTINGS = '/api/reader/settings';
const PROFILE = '1'.repeat(32);
const OTHER_PROFILE = '2'.repeat(32);
const TEASER = new URL('./fixtures/reader/paywall-jsonld.html', import.meta.url);

async function fixture(t, options = {}) {
  const dir = tempDir(t);
  const fetched = [];
  const h = await serve(t, { readerOptions: { dir, engines: noEngines, log: () => {},
    checkPublic: async () => {}, archivePolls: [0], sleep: async () => {},
    fetch: async url => {
      fetched.push(url);
      if (url.startsWith('https://archive.org/')) throw Object.assign(new Error('remote-failed'), { status: 404 });
      return { bytes: Buffer.from(options.html ?? ARTICLE_HTML), contentType: 'text/html', url, status: 200 };
    }, ...options } });
  const setup = (await h.get(`/api/reader/bookmarklet?origin=https://${PRIVATE_HOST}:8443`)).data.setup;
  const token = new URLSearchParams(new URL(setup).hash.slice(1)).get('key');
  const send = (path, body) => h.call(path, { method: 'POST', body, token });
  const browser = (action, fields) => send(ROUTE, { action, ...fields });
  const poll = (profileId = PROFILE) => browser('poll-profile', { profileId });
  const enable = async () => {
    await h.post(SETTINGS, { browserSites: ['example.test'] });
    await poll();
  };
  const item = async id => (await h.get('/api/reader/list')).data.items.find(item => item.id === id);
  const claim = async (profileId = PROFILE) => {
    const [{ id: jobId }] = (await poll(profileId)).data.pending;
    return (await browser('claim', { jobId, profileId })).data.job;
  };
  return { ...h, dir, token, fetched, send, browser, poll, enable, item, claim };
}

function wakeSocket(t, h, path = BROWSER_WAKE_ROUTE, host = PRIVATE_HOST) {
  const socket = new WebSocket(`ws://127.0.0.1:${h.server.address().port}${path}`, { headers: { host } });
  socket.on('error', () => {});
  t.after(() => socket.terminate());
  return socket;
}

async function upgradeStatus(t, h, path, host) {
  const socket = wakeSocket(t, h, path, host);
  return (await once(socket, 'unexpected-response'))[1].statusCode;
}

test('browser wake rejects URL credentials, private-host gate failures and unauthenticated subscriptions', { timeout: 10_000 }, async t => {
  const h = await fixture(t);
  assert.equal(await upgradeStatus(t, h, `${BROWSER_WAKE_ROUTE}?key=${h.token}`), 404);
  assert.equal(await upgradeStatus(t, h, BROWSER_WAKE_ROUTE, 'other.example.test'), 403);
  const messages = [];
  const missing = wakeSocket(t, h);
  missing.on('message', data => messages.push(data.toString()));
  await once(missing, 'open');
  const timedOut = once(missing, 'close');
  await h.enable();
  const result = (await h.send('/api/reader/link', { url: LINK })).data;
  assert.equal(result.status, 'pending');
  const wrong = wakeSocket(t, h);
  wrong.on('message', data => messages.push(data.toString()));
  await once(wrong, 'open');
  const closed = once(wrong, 'close');
  wrong.send('x'.repeat(32));
  assert.equal((await closed)[0], 1008);
  await timedOut;
  assert.deepEqual(messages, []);
});

test('browser wake sends only a notice to the active key and caps connections per key', { timeout: 10_000 }, async t => {
  const h = await fixture(t);
  await h.enable();
  await h.send('/api/reader/link', { url: LINK });
  const open = [];
  for (let i = 0; i < 4; i++) {
    const socket = wakeSocket(t, h);
    await once(socket, 'open');
    const notice = once(socket, 'message');
    socket.send(h.token);
    assert.equal((await notice)[0].toString(), JOB_AVAILABLE);
    open.push(socket);
  }
  const extra = wakeSocket(t, h);
  await once(extra, 'open');
  const denied = once(extra, 'close');
  extra.send(h.token);
  assert.equal((await denied)[0], 1008);
  const notices = open.map(socket => once(socket, 'message'));
  await h.send('/api/reader/link', { url: 'https://news.example.test/second' });
  for (const notice of notices) assert.equal((await notice)[0].toString(), JOB_AVAILABLE);

  const disconnected = open.map(socket => once(socket, 'close'));
  const rotated = await h.post('/api/reader/bookmarklet', { origin: `https://${PRIVATE_HOST}:8443` });
  assert.equal(rotated.status, 200);
  await Promise.all(disconnected);
  const retired = wakeSocket(t, h);
  await once(retired, 'open');
  const refused = once(retired, 'close');
  retired.send(h.token);
  assert.equal((await refused)[0], 1008);
});

test('browser wake rate-limits repeated upgrades', { timeout: 10_000 }, async t => {
  const h = await fixture(t);
  for (let i = 0; i < 32; i++) {
    const socket = wakeSocket(t, h);
    await once(socket, 'open');
    const closed = once(socket, 'close');
    socket.close();
    await closed;
  }
  assert.equal(await upgradeStatus(t, h, BROWSER_WAKE_ROUTE), 429);
});

test('bridge shutdown disconnects active wake sockets', { timeout: 10_000 }, async t => {
  const h = await fixture(t);
  const socket = wakeSocket(t, h);
  await once(socket, 'open');
  const closed = once(socket, 'close');
  await new Promise(resolve => h.server.close(resolve));
  await closed;
});

test('browser timing emits one URL-free line per job and accepts legacy claims', async t => {
  let now = 10_000;
  const logs = [];
  const h = await fixture(t, { now: () => now, log: line => logs.push(line) });
  await h.enable();
  const first = (await h.send('/api/reader/link', { url: LINK })).data;
  now += 123;
  const [{ id: jobId }] = (await h.poll()).data.pending;
  const { job } = (await h.browser('claim', { jobId, profileId: PROFILE, wake: 'push' })).data;
  now += 456;
  const capture = { jobId, claim: job.claim, url: LINK, html: ARTICLE_HTML };
  assert.equal((await h.send('/api/reader/page', capture)).status, 200);
  const second = (await h.send('/api/reader/link', { url: 'https://news.example.test/second' })).data;
  now += 50;
  const legacy = await h.claim();
  assert.equal((await h.browser('fail', { jobId: legacy.id, claim: legacy.claim, reason: 'capture failed' })).status, 200);
  assert.deepEqual(logs.filter(line => line.startsWith('browser timing')), [
    `browser timing id=${first.id} queued_to_claimed_ms=123 claimed_to_page_ms=456 wake=push`,
    `browser timing id=${second.id} queued_to_claimed_ms=50 claimed_to_page_ms=- wake=unknown`,
  ]);
});

test('domain settings are validated, normalized, private and persisted', async t => {
  const h = await fixture(t);
  assert.deepEqual((await h.get(SETTINGS)).data.browserSites, []);
  assert.equal((await h.send(SETTINGS, { browserSites: ['example.test'] })).status, 401);
  for (const entry of ['https://example.test', '*.example.test', 'user@example.test', '127.0.0.1', 'localhost', 'box.local']) {
    assert.equal((await h.post(SETTINGS, { browserSites: [entry] })).status, 400, entry);
  }
  const saved = await h.post(SETTINGS, { browserSites: [' Example.TEST. ', 'example.test', 'bücher.example'] });
  assert.deepEqual(saved.data.browserSites, ['example.test', 'xn--bcher-kva.example']);
  assert.deepEqual(JSON.parse(await readFile(join(h.dir, 'settings.json'), 'utf8')).browserSites, saved.data.browserSites);
  assert.deepEqual((await h.browser('sites')).data.sites, saved.data.browserSites);
  assert.deepEqual(browserSites([]), []);
  for (const url of ['http://example.test', 'https://example.test:444', 'https://a.example.test.evil.test', 'https://evil-example.test']) {
    assert.equal(allowedBrowserUrl(url, saved.data.browserSites), false, url);
  }
  assert.deepEqual((await h.post(SETTINGS, { browserSites: [] })).data.browserSites, []);
});

test('fresh polls route matching shares and phone links, with a single claim and no library access', async t => {
  const h = await fixture(t);
  assert.equal((await h.post(ROUTE, { action: 'poll-profile', profileId: PROFILE })).status, 401);
  assert.equal((await h.post('/api/reader/page', { jobId: 'any' })).status, 401);
  assert.equal((await h.call('/api/reader/list', { token: h.token })).status, 401);
  assert.equal((await h.call('/api/reader/search?q=article', { token: h.token })).status, 401);
  await h.enable();
  const first = (await h.send('/api/reader/link', { url: LINK, title: 'Shared coastal story', wait: true })).data;
  assert.deepEqual([first.status, first.reason], ['pending', BROWSER_PENDING]);
  assert.deepEqual(h.fetched, []);
  const [{ id: jobId, ...pending }] = (await h.poll()).data.pending;
  assert.deepEqual(pending, { host: 'news.example.test' });
  assert.deepEqual((await h.browser('poll')).data.pending, [], 'pre-grant-check extensions get no jobs');
  assert.equal((await h.browser('claim', { jobId })).status, 409);
  const competing = await Promise.all([PROFILE, OTHER_PROFILE].map(profileId => h.browser('claim', { jobId, profileId })));
  assert.deepEqual(competing.map(reply => reply.status).sort(), [200, 409]);
  const { job } = competing.find(reply => reply.status === 200).data;
  assert.equal(job.url, LINK);
  assert.deepEqual((await h.poll()).data.pending, []);
  const capture = { jobId, claim: job.claim, url: 'https://www.example.test/landing', title: 'Search headline', html: ARTICLE_VARIANTS_HTML };
  assert.equal((await h.send('/api/reader/page', { ...capture, claim: 'other' })).status, 409);
  assert.equal((await h.send('/api/reader/page', capture)).status, 200);
  assert.equal((await h.send('/api/reader/page', capture)).status, 409, 'a second report cannot write another document');
  await h.reader.idle();
  const item = await h.item(first.id);
  assert.deepEqual([item.engine, item.title], ['browser', 'Tidal Gardens of the North Coast']);
  const { text } = (await h.call(`/api/reader/doc?id=${item.id}`)).data;
  assert.equal(text.split(ARTICLE_INTRO).length - 1, 2, 'one intro and the distant repetition');
  assert.deepEqual(h.fetched, []);
  const phone = (await h.post('/api/reader/add', { url: 'https://example.test/phone' })).data;
  const next = await h.claim();
  assert.match(next.url, /\/phone$/);
  const failure = { jobId: next.id, claim: next.claim, reason: 'capture failed' };
  assert.equal((await h.post(ROUTE, { action: 'fail', ...failure })).status, 401);
  assert.equal((await h.browser('fail', failure)).status, 200);
  await h.reader.idle();
  assert.equal((await h.item(phone.id)).engine, 'readability');
});

test('unlisted and offline links fetch directly while another link waits for Chrome', async t => {
  let now = 0;
  const h = await fixture(t, { now: () => now, browserFreshnessMs: 500 });
  await h.post(SETTINGS, { browserSites: ['example.test'] });
  await h.browser('sites');
  await h.send('/api/reader/link', { url: `${LINK}&case=offline` });
  await h.reader.idle();
  await h.poll();
  const pending = (await h.send('/api/reader/link', { url: LINK })).data;
  assert.equal(pending.reason, BROWSER_PENDING);
  now = 501;
  const stale = (await h.send('/api/reader/link', { url: `${LINK}&case=stale`, wait: true })).data;
  assert.equal(stale.status, 'ready');
  await h.poll();
  const other = (await h.send('/api/reader/link', { url: 'https://example.test.other.test/off-list', wait: true })).data;
  assert.equal(other.status, 'ready');
  assert.equal(h.fetched.includes(LINK), false, 'waiting tab did not hold the bridge fetch queue');
  await h.post(SETTINGS, { browserSites: [] });
  await h.reader.idle();
  assert.equal((await h.item(pending.id)).engine, 'readability', 'removing a site cancels its jobs');
});

test('unclaimed and claimed jobs time out, and the fallback still marks a teaser Paywall', async t => {
  const html = await readFile(TEASER, 'utf8');
  const h = await fixture(t, { browserDeadlineMs: 1500, html });
  await h.enable();
  const first = (await h.send('/api/reader/link', { url: LINK })).data;
  const claim = await h.claim();
  const second = (await h.send('/api/reader/link', { url: `${LINK}&case=unclaimed` })).data;
  assert.equal(second.reason, BROWSER_PENDING);
  await until(async () => h.fetched.includes(LINK) && h.fetched.includes(`${LINK}&case=unclaimed`));
  assert.equal((await h.send('/api/reader/page', { jobId: claim.id, claim: claim.claim, url: LINK, html: ARTICLE_HTML })).status, 409);
  assert.deepEqual((await h.poll()).data.pending, []);
  await h.reader.idle();
  for (const id of [first.id, second.id]) assert.equal((await h.item(id)).partial, true);
});

test('an unlisted landing page falls back without saving the reported page', async t => {
  const logs = [];
  const h = await fixture(t, { log: line => logs.push(line) });
  await h.enable();
  const result = await h.send('/api/reader/link', { url: LINK });
  const job = await h.claim();
  assert.equal((await h.send('/api/reader/page', {
    jobId: job.id, claim: job.claim, url: 'https://other.test/landing', html: ARTICLE_HTML,
  })).status, 400);
  await h.reader.idle();
  assert.equal((await h.item(result.data.id)).engine, 'readability');
  assert.ok(logs.includes(`browser job id=${result.data.id} (post-failed (HTTP 400)) profile=111111`));
  assert.ok(logs.every(line => !line.includes('https://other.test/landing')));
});

test('Chrome diagnostic reports accept only known codes and numeric post statuses', async t => {
  const logs = [];
  const h = await fixture(t, { log: line => logs.push(line) });
  await h.enable();
  const codes = ['no-host-access', 'login-or-challenge', 'navigation-blocked', 'navigation-failed',
    'navigation-failed:error-page', 'navigation-failed:open-tab', 'navigation-failed:no-window',
    'navigation-failed:tabs-busy', 'navigation-failed:start-navigation',
    'navigation-failed:read-tab', 'navigation-failed:url-unavailable', 'load-timeout',
    'load-timeout:status-loading', 'load-timeout:status-complete', 'rule-failed', 'script-failed', 'page-too-large', 'post-failed'];
  for (const [i, reason] of codes.entries()) {
    const result = await h.send('/api/reader/link', { url: `https://example.test/diagnostics/${i}` });
    const job = await h.claim();
    const failure = { jobId: job.id, claim: job.claim };
    assert.equal((await h.browser('fail', { ...failure, reason: LINK })).status, 400);
    assert.equal((await h.browser('fail', { ...failure, reason: `navigation-failed:${LINK}` })).status, 400);
    assert.equal((await h.browser('fail', { ...failure, reason, status: '503' })).status, 400);
    assert.equal((await h.browser('fail', { ...failure, reason, status: 999 })).status, 400);
    const status = reason === 'post-failed' ? 503 : undefined;
    assert.equal((await h.browser('fail', { ...failure, reason, status })).status, 200);
    const label = status ? `${reason} (HTTP ${status})` : reason;
    assert.ok(logs.includes(`browser job id=${result.data.id} (${label}) profile=111111`));
    if (reason === 'no-host-access' || reason === 'login-or-challenge') {
      const retry = await h.claim(OTHER_PROFILE);
      assert.equal(retry.id, job.id);
      assert.equal((await h.browser('fail', { jobId: retry.id, claim: retry.claim, reason: 'script-failed' })).status, 200);
    }
  }
  await h.reader.idle();
  assert.ok(logs.every(line => !line.includes(LINK)));
});

test('News front-page refresh exposes the Chrome tab failure without falling back to a direct fetch', async t => {
  const logs = [];
  const h = await fixture(t, { log: line => logs.push(line) });
  await h.enable();
  await h.post('/api/reader/news/settings', { add: { url: 'https://example.test/', kind: 'page' } });
  await until(async () => (await h.poll()).data.pending.length > 0);
  const job = await h.claim();
  assert.equal(job.links, true);
  assert.equal((await h.browser('fail', {
    jobId: job.id, claim: job.claim, reason: 'navigation-failed:no-window',
  })).status, 200);
  await until(() => logs.some(line => line.endsWith('failed (Chrome did not read the page (navigation-failed:no-window))')));
  assert.deepEqual(h.fetched, []);
});

test('at the original deadline the longest browser teaser competes with the bridge fetch', async t => {
  let now = 0;
  const html = await readFile(TEASER, 'utf8');
  const h = await fixture(t, { now: () => now, html });
  await h.enable();
  const { id } = (await h.send('/api/reader/link', { url: LINK })).data;
  const submit = (job, markup) => h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: LINK, html: markup });
  const extra = '<p>Passengers said the new timetable is easier to use when the port is busiest.</p>'.repeat(7);
  const longer = html.replace('</article>', extra + '</article>');
  const first = await h.claim();
  assert.deepEqual((await submit(first, longer)).data, { ok: true, teaser: true });
  assert.deepEqual((await h.poll()).data.pending, []);
  assert.equal((await h.browser('claim', { jobId: first.id, profileId: PROFILE })).status, 409);
  now = 30_000;
  const second = await h.claim(OTHER_PROFILE);
  assert.equal(second.remainingMs, 60_000);
  assert.equal((await submit(first, ARTICLE_HTML)).status, 409, 'the released claim cannot overwrite the next attempt');
  assert.deepEqual((await submit(second, html)).data, { ok: true, teaser: true });
  assert.deepEqual(h.fetched, []);
  now = 90_000;
  await h.poll();
  await h.reader.idle();
  const saved = await h.item(id);
  assert.equal(saved.partial, true);
  assert.equal(saved.engine, 'browser');
  assert.ok(h.fetched.includes(LINK));
});

test('a full bridge fetch wins over a retained browser teaser at expiry', async t => {
  let now = 0;
  const h = await fixture(t, { now: () => now });
  await h.enable();
  const { id } = (await h.send('/api/reader/link', { url: LINK })).data;
  const job = await h.claim();
  const html = await readFile(TEASER, 'utf8');
  assert.equal((await h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url: LINK, html })).data.teaser, true);
  now = 90_000;
  await h.poll();
  await h.reader.idle();
  assert.equal((await h.item(id)).engine, 'readability');
  assert.equal((await h.item(id)).status, 'ready');
});

test('rotating the setup key invalidates its claim and falls back to the bridge', async t => {
  const h = await fixture(t);
  await h.enable();
  const { id } = (await h.send('/api/reader/link', { url: LINK })).data;
  const job = await h.claim();
  const rotated = (await h.post('/api/reader/bookmarklet', { origin: `https://${PRIVATE_HOST}:8443` })).data;
  const token = new URLSearchParams(new URL(rotated.setup).hash.slice(1)).get('key');
  assert.equal((await h.poll()).status, 401);
  assert.equal((await h.call(ROUTE, { method: 'POST', token,
    body: { action: 'fail', jobId: job.id, claim: job.claim, reason: 'timeout' } })).status, 409);
  await h.reader.idle();
  assert.equal((await h.item(id)).engine, 'readability');
});

// Extension 1.0.6 (2026-12-05, worker paywall-wait): the page result may say how the wait for a declared paywalled part
// ended. The bridge logs it with the claiming profile's 6-character tag, accepts a 1.0.5 page that sends neither, and
// logs nothing of a malformed value (the page is still taken).
test('the log names the claiming profile and the paywall wait; pages without the fields, or with bad ones, are accepted', async t => {
  let now = 0;
  const logs = [];
  const html = await readFile(TEASER, 'utf8');
  const h = await fixture(t, { now: () => now, log: line => logs.push(line), html });
  await h.enable();
  const capture = async (url, fields, markup = ARTICLE_HTML) => {
    const { id } = (await h.send('/api/reader/link', { url })).data;
    const job = await h.claim();
    const reply = await h.send('/api/reader/page', { jobId: job.id, claim: job.claim, url, html: markup, ...fields });
    return { id, reply };
  };
  const ready = id => new RegExp(String.raw`^link id=${id} kind=article engine=browser ready \d+ms (.*)$`);
  const tail = id => logs.map(line => ready(id).exec(line)?.[1]).find(Boolean);

  const waited = await capture(`${LINK}&case=appeared`, { paywall: 'appeared', paywallWaitMs: 2100 });
  const placeholder = await capture(`${LINK}&case=placeholder`, { placeholder: 'filled', placeholderWaitMs: 1500 });
  const both = await capture(`${LINK}&case=both`, { paywall: 'present', paywallWaitMs: 0, placeholder: 'quiet', placeholderWaitMs: 2500 });
  const older = await capture(`${LINK}&case=older`, {});
  const malformed = await capture(`${LINK}&case=malformed`, { paywall: LINK, paywallWaitMs: 2100 });
  const badWait = await capture(`${LINK}&case=bad-wait`, { paywall: 'quiet', paywallWaitMs: '4000' });
  for (const { reply } of [waited, placeholder, both, older, malformed, badWait]) assert.deepEqual(reply.data, { ok: true });
  await h.reader.idle();
  assert.equal(tail(waited.id), 'profile=111111 paywall=appeared wait=2100ms', logs.join('\n'));
  assert.equal(tail(placeholder.id), 'profile=111111 placeholder=filled wait=1500ms', logs.join('\n'));
  assert.equal(tail(both.id), 'profile=111111 paywall=present wait=0ms placeholder=quiet wait=2500ms', logs.join('\n'));
  assert.equal(tail(older.id), 'profile=111111', 'a 1.0.5 page: the profile only');
  assert.equal(tail(malformed.id), 'profile=111111', 'an unknown outcome is not logged');
  assert.equal(tail(badWait.id), 'profile=111111 paywall=quiet', 'a wait that is not a whole number of ms is not logged');

  // A teaser after the quiet period: the teaser line carries the same fields; another profile's failure names that one.
  const teaser = await capture(LINK, { paywall: 'quiet', paywallWaitMs: 4000 }, html);
  assert.deepEqual(teaser.reply.data, { ok: true, teaser: true });
  assert.ok(logs.some(line => new RegExp(String.raw`^browser job id=${teaser.id} teaser \(part missing, \d+ chars\) profile=111111 paywall=quiet wait=4000ms$`).test(line)),
    logs.join('\n'));
  const second = await h.claim(OTHER_PROFILE);
  assert.equal((await h.browser('fail', { jobId: second.id, claim: second.claim, reason: 'load-timeout:status-complete' })).status, 200);
  assert.ok(logs.includes(`browser job id=${teaser.id} (load-timeout:status-complete) profile=222222`));
  now = 90_000;
  await h.poll();
  await h.reader.idle();
  assert.equal((await h.item(teaser.id)).partial, true);
  assert.ok(logs.every(line => !line.includes(LINK) && !line.includes('example.test/article')));
});

test('a front-page claim carries links:true; an article claim does not (extension 1.0.10)', () => {
  let now = 1000;
  const jobs = createBrowserJobs({ sites: () => ['example.test'], now: () => now });
  jobs.enqueue({ id: 'page', url: 'https://news.example.test/' }, { links: true });
  jobs.enqueue({ id: 'article', url: 'https://news.example.test/story' });
  const profile = 'a'.repeat(32);
  const pending = jobs.poll(profile);
  assert.equal(pending.length, 2);
  const front = jobs.claim(pending[0].id, profile, 'push');
  assert.equal(front.links, true);
  assert.equal(front.url, 'https://news.example.test/');
  const other = 'b'.repeat(32);
  const article = jobs.claim(pending[1].id, other, 'alarm');
  assert.equal(article.links, undefined);
  assert.equal(article.url, 'https://news.example.test/story');
});
