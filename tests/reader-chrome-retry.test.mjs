// Previews completed when Chrome returns (2026-12-05; bridge/reader.mjs chromeReturned, markForChrome, refetch, linkIn).
// A fake clock (the Reader's `now`) decides Chrome's freshness and the 24 h window; Chrome is the test itself, polling,
// claiming and posting pages through the add-only key exactly as extension/lib/browser-jobs.js does. Local fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { once } from 'node:events';
import WebSocket from 'ws';
import { BROWSER_PENDING } from '../extension/lib/send-core.js';
import { BROWSER_WAKE_ROUTE, JOB_AVAILABLE } from '../extension/lib/browser-wake.js';
import { CHROME_RETRY_BATCH, CHROME_RETRY_WINDOW_MS, PAYWALLED } from '../bridge/reader.mjs';
import { ARTICLE_HTML, noEngines, PRIVATE_HOST, serve, tempDir, until } from './reader-helpers.mjs';

const ROUTE = '/api/reader/browser-jobs';
const SETTINGS = '/api/reader/settings';
const LINK = 'https://news.example.test/2026/12/05/harbour?gift=example';
const PROFILE = '1'.repeat(32);
const FRESH_MS = 180_000;
const TEASER_HTML = await readFile(new URL('./fixtures/reader/paywall-jsonld.html', import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 60));

// A bridge whose site answers `pages[url] ?? 'teaser'`: 'teaser' (the Bloomberg-shaped fixture), 'full', 'refused'
// (403) or 'gone' (404). The Wayback answers 404, so a teaser ends as a partial document. clock.now moves only when a
// test moves it.
// The Chrome job deadline (2026-12-05, task flaky-tests-2): a job ends at queuedAt + deadlineMs on the injected clock
// (bridge/reader-browser.mjs live()) or when the bridge's own timer for it fires, in real time after the same number
// of milliseconds. Short deadlines (1-2 s) made a claim and its page race that timer: under a loaded full run the
// claim, the post and the page's parse in a worker took longer, the job ended first, and the page was refused ('browser
// job unavailable') or the bridge's fetch decided the outcome ('readability' instead of 'browser'). So the default is
// 60 s: the timer never fires within a test, and a test ends a job by the clock with expire(). The deadline stays
// under the 180 s freshness, so expire()'s poll is not a return of Chrome. Two tests where no profile ever claims
// ('a retry nobody claims', 'at most 10 per pass') keep short real deadlines: the timer firing is the event they wait
// for, and nothing races it.
const DEADLINE_MS = 60_000;
async function fixture(t, { dir = tempDir(t), deadlineMs = DEADLINE_MS, clock = { now: 1_000_000 } } = {}) {
  const fetched = [];
  const logs = [];
  const pages = {};
  const h = await serve(t, { readerOptions: { dir, engines: noEngines, log: line => logs.push(line),
    checkPublic: async () => {}, archivePolls: [0], sleep: async () => {}, now: () => clock.now, browserDeadlineMs: deadlineMs,
    fetch: async url => {
      fetched.push(url);
      const page = url.startsWith('https://archive.org/') ? 'gone' : pages[url] ?? 'teaser';
      const status = { refused: 403, gone: 404 }[page];
      if (status) throw Object.assign(new Error('remote-failed'), { status });
      return { bytes: Buffer.from(page === 'full' ? ARTICLE_HTML : TEASER_HTML), contentType: 'text/html', url, status: 200 };
    } } });
  const setup = (await h.get(`/api/reader/bookmarklet?origin=https://${PRIVATE_HOST}:8443`)).data.setup;
  const token = new URLSearchParams(new URL(setup).hash.slice(1)).get('key');
  const send = (path, body) => h.call(path, { method: 'POST', body, token });
  const browser = (action, fields) => send(ROUTE, { action, ...fields });
  const poll = async (profileId = PROFILE) => (await browser('poll-profile', { profileId })).data.pending;
  const list = async () => (await h.get('/api/reader/list')).data.items;
  const item = async id => (await list()).find(entry => entry.id === id);
  // Waits for a job to show in a poll (a retry is queued after the poll that started its pass), then claims it.
  const claimNext = async (profileId = PROFILE) => {
    const [{ id: jobId }] = await until(async () => { const pending = await poll(profileId); return pending.length ? pending : null; });
    return (await browser('claim', { jobId, profileId })).data.job;
  };
  const submit = (job, html = ARTICLE_HTML) => send('/api/reader/page', { jobId: job.id, claim: job.claim, url: job.url, html });
  const share = async url => (await send('/api/reader/link', { url, wait: true })).data;
  const listSites = sites => h.post(SETTINGS, { browserSites: sites });
  const logged = pattern => logs.filter(line => pattern.test(line));
  // A job's deadline passes with no page: the clock moves to the deadline of a job queued at the current time, and a
  // poll (a profile that checks in without claiming, as one without the site's grant does) finds the job expired and
  // ends it, as the bridge's timer would (bridge/reader-browser.mjs live(), then finish with the longest teaser).
  // The poll answers after the job has ended, so the offered list it returns no longer holds that job.
  const expire = async (profileId = PROFILE) => {
    clock.now += deadlineMs;
    return poll(profileId);
  };
  return { ...h, dir, clock, token, fetched, logs, pages, send, browser, poll, list, item, claimNext, submit, share, listSites, logged, expire };
}

const away = h => { h.clock.now += FRESH_MS + 1; };
const noUrls = h => assert.ok(h.logs.every(line => !line.includes('news.example.test') && !line.includes('/2026/12/05')), h.logs.join('\n'));

test('Fetch again goes through Chrome when a profile is eligible, and through the bridge as before when none is', async t => {
  const h = await fixture(t);
  // Saved as a preview while the site was not on the list: no mark.
  const { id } = await h.share(LINK);
  assert.deepEqual([(await h.item(id)).partial, h.logged(/marked/).length], [true, 0]);
  await h.listSites(['example.test']);
  await h.poll();
  const fetches = h.fetched.length;
  assert.equal((await h.post('/api/reader/refetch', { id })).status, 200);
  const job = await h.claimNext();
  assert.equal(job.url, LINK);
  assert.equal((await h.post('/api/reader/refetch', { id })).status, 409, 'a second tap while Chrome works answers converting');
  assert.deepEqual((await h.submit(job)).data, { ok: true });
  await h.reader.idle();
  const ready = await h.item(id);
  assert.deepEqual([ready.status, ready.engine, ready.partial, ready.chromeRetry], ['ready', 'browser', undefined, undefined]);
  assert.equal(h.fetched.length, fetches, 'Chrome gave the article: no bridge fetch');
  assert.equal(h.logged(new RegExp(String.raw`^refetch id=${id} kind=article engine=browser ready \d+ms profile=111111 retry=refetch$`)).length, 1, h.logs.join('\n'));

  // No profile checked in for over three minutes: the bridge fetches it as before (a teaser now), keeping the article.
  away(h);
  assert.equal((await h.post('/api/reader/refetch', { id })).status, 200);
  await h.reader.idle();
  assert.equal(h.fetched.filter(url => url === LINK).length, 2);
  const kept = await h.item(id);
  assert.deepEqual([kept.status, kept.engine, kept.error], ['ready', 'browser', PAYWALLED], 'a failure keeps the old text');
  assert.equal(h.logged(/marked/).length, 0, 'a ready article is not marked');

  // A preview fetched again while Chrome is away is marked for its return.
  const other = (await h.share(`${LINK}&case=away`)).id;
  h.logs.length = 0;
  assert.equal((await h.post('/api/reader/refetch', { id: other })).status, 200);
  await h.reader.idle();
  assert.deepEqual(h.logged(/^chrome retry/), [`chrome retry id=${other} marked (${PAYWALLED})`]);
  noUrls(h);
});

test('sharing a preview again fetches it again through Chrome; a plain failure keeps the preview; a full copy stays', async t => {
  const h = await fixture(t);
  const { id } = await h.share(LINK);
  const preview = await h.item(id);
  await h.listSites(['example.test']);
  await h.poll();
  const again = await h.share(LINK);
  assert.deepEqual([again.id, again.existing, again.status, again.reason], [id, true, 'pending', BROWSER_PENDING]);
  assert.equal((await h.item(id)).length, preview.length, 'the preview stays while Chrome fetches');
  const job = await h.claimNext();
  assert.deepEqual((await h.submit(job)).data, { ok: true });
  await h.reader.idle();
  assert.deepEqual(await h.item(id).then(item => [item.status, item.engine, item.partial]), ['ready', 'browser', undefined]);
  assert.ok(h.logged(/engine=browser ready .* retry=shared-again$/).length === 1, h.logs.join('\n'));
  // A full copy is already there: nothing is fetched or queued.
  const fetches = h.fetched.length;
  const third = await h.share(LINK);
  assert.deepEqual([third.existing, third.status], [true, 'ready']);
  assert.deepEqual([await h.poll(), h.fetched.length], [[], fetches]);

  // The bridge path (no profile checked in for over three minutes): the site now refuses; the preview's text and
  // Paywall mark stay.
  away(h);
  const other = `${LINK}&case=refused`;
  const first = await h.share(other);
  const before = await h.item(first.id);
  h.pages[other] = 'refused';
  const reshared = await h.share(other);
  assert.equal(reshared.status, 'partial');
  const after = await h.item(first.id);
  assert.deepEqual([after.status, after.partial, after.length, after.error], ['failed', true, before.length, 'site refused the fetch, no archive copy']);
  assert.equal(after.chromeRetry, true, 'marked: listed, and Chrome was away');
});

test('a preview saved while Chrome was away is asked of Chrome once when a profile polls; the article keeps the place', async t => {
  const h = await fixture(t);
  await h.listSites(['example.test']);
  const shared = await h.share(LINK);
  assert.deepEqual([shared.status, shared.reason], ['partial', PAYWALLED]);
  const { id } = shared;
  assert.deepEqual(h.logged(/^chrome retry/), [`chrome retry id=${id} marked (${PAYWALLED})`]);
  const marked = await h.item(id);
  assert.deepEqual([marked.partial, marked.chromeRetry], [true, true], 'the phone can say it is fetched again later');
  // The user reads part of the preview meanwhile.
  assert.equal((await h.post('/api/reader/position', { id, position: 300 })).status, 200);

  const job = await h.claimNext();
  assert.equal(job.url, LINK);
  assert.deepEqual(h.logged(/^chrome returned/), ['chrome returned (poll): 1 retries queued, 0 left, 0 expired']);
  assert.equal((await h.item(id)).status, 'failed', 'the preview stays readable while Chrome works');
  assert.equal((await h.call(`/api/reader/doc?id=${id}`)).status, 200);
  assert.equal((await h.share(LINK)).status, 'pending', 'sharing it during the retry adds no second fetch');
  assert.deepEqual((await h.submit(job)).data, { ok: true });
  await h.reader.idle();
  const done = await h.item(id);
  assert.deepEqual([done.status, done.engine, done.partial, done.chromeRetry, done.opened, done.position],
    ['ready', 'browser', undefined, undefined, true, 300]);
  assert.ok(done.length > 300);
  assert.equal(h.logged(new RegExp(String.raw`^link id=${id} kind=article engine=browser ready \d+ms profile=111111 retry=returned$`)).length, 1, h.logs.join('\n'));
  assert.equal(h.logged(new RegExp(String.raw`^browser timing id=${id} .* retry=returned$`)).length, 1);

  // Polls go on (no new return); later Chrome leaves and returns: nothing more for this link.
  assert.deepEqual(await h.poll(), []);
  away(h);
  assert.deepEqual(await h.poll(), []);
  await tick();
  assert.deepEqual(await h.poll(), []);
  assert.equal(h.logged(/^chrome returned/).length, 1);
  noUrls(h);
});

test('a retry that gives a preview again leaves the document as it was and is not asked again', async t => {
  const h = await fixture(t);
  await h.listSites(['example.test']);
  const { id } = await h.share(LINK);
  const before = await h.item(id);
  const text = (await h.call(`/api/reader/doc?id=${id}`)).data.text;
  const job = await h.claimNext();
  assert.deepEqual((await h.submit(job, TEASER_HTML)).data, { ok: true, teaser: true });
  // The teaser released the job for another profile; none comes before the deadline, which ends it with that teaser.
  assert.deepEqual(await h.expire(), [], 'the ended job is offered no more');
  await h.reader.idle();
  const after = await h.item(id);
  const { chromeRetry: _mark, ...unmarked } = before;
  assert.deepEqual(after, unmarked, 'every field as before, without the phone note');
  assert.deepEqual([after.status, after.partial, after.engine, after.length, after.error], ['failed', true, 'readability', before.length, PAYWALLED]);
  assert.equal(after.chromeRetry, undefined, 'Chrome saw the preview too: the mark is dropped');
  assert.equal((await h.call(`/api/reader/doc?id=${id}`)).data.text, text);
  assert.ok(h.logged(new RegExp(String.raw`^browser job id=${id} teaser \(part missing, \d+ chars\) profile=111111 retry=returned$`)).length === 1, h.logs.join('\n'));
  assert.deepEqual(h.logged(/unchanged/), [`chrome retry id=${id} unchanged (teaser) retry=returned`]);
  assert.equal(h.fetched.filter(url => url === LINK).length, 1, 'the automatic retry makes no bridge fetch');
  away(h);
  assert.deepEqual(await h.poll(), []);
  await tick();
  assert.deepEqual(await h.poll(), [], 'no loop: Chrome returning again asks nothing');
});

test('a retry nobody claims keeps the mark: once per Chrome return, again at the next return', async t => {
  const h = await fixture(t, { deadlineMs: 150 });
  await h.listSites(['example.test']);
  const { id } = await h.share(LINK);
  await h.poll();
  await until(() => h.logged(/unchanged/).length === 1);
  assert.deepEqual(h.logged(/unchanged/), [`chrome retry id=${id} unchanged (not claimed) retry=returned`]);
  assert.equal((await h.item(id)).chromeRetry, true);
  // The same return: polls go on, nothing new is queued.
  await tick();
  assert.deepEqual(await h.poll(), []);
  await tick();
  assert.equal(h.logged(/unchanged/).length, 1);
  // The next return asks once more.
  away(h);
  await h.poll();
  await until(() => h.logged(/unchanged/).length === 2);
  assert.equal(h.logged(/^chrome returned \(poll\): 1 retries queued/).length, 2);
});

test('a Chrome job nobody claimed counts as Chrome away: the fallback preview is marked and asked at the return', async t => {
  const h = await fixture(t);
  await h.listSites(['example.test']);
  await h.poll();
  // No profile claims the job before its deadline (Chrome closed after its last poll, or no profile has the site's
  // grant): the job ends unclaimed, the bridge saves a preview.
  const shared = await h.share(LINK);
  assert.deepEqual([shared.status, shared.reason], ['pending', BROWSER_PENDING]);
  const { id } = shared;
  assert.deepEqual(await h.expire(), [], 'the ended job is offered no more');
  await h.reader.idle();
  assert.deepEqual([(await h.item(id)).partial, (await h.item(id)).chromeRetry], [true, true]);
  assert.deepEqual(h.logged(/^chrome retry/), [`chrome retry id=${id} marked (${PAYWALLED})`]);
  assert.deepEqual(await h.poll(), [], 'no return yet: nothing queued');
  // A job a profile claimed, then gave back with a teaser: Chrome was there, no mark.
  const seen = `${LINK}&case=seen`;
  const second = await h.share(seen);
  const job = await h.claimNext();
  assert.equal(job.url, seen);
  assert.deepEqual((await h.submit(job, TEASER_HTML)).data, { ok: true, teaser: true });
  assert.deepEqual(await h.expire(), [], 'released, then ended at the deadline with the teaser');
  await h.reader.idle();
  assert.deepEqual([(await h.item(second.id)).partial, (await h.item(second.id)).chromeRetry], [true, undefined]);
  // Chrome returns: the marked preview is asked of it, and its full page replaces the preview.
  away(h);
  const retry = await h.claimNext();
  assert.equal(retry.url, LINK);
  assert.deepEqual((await h.submit(retry)).data, { ok: true });
  await h.reader.idle();
  assert.equal((await h.item(id)).engine, 'browser');
});

test('the 24 h window: an older mark is dropped at the return, a younger one is asked', async t => {
  const h = await fixture(t);
  await h.listSites(['example.test']);
  const old = (await h.share(LINK)).id;
  h.clock.now += 60 * 60_000;
  const young = (await h.share(`${LINK}&case=young`)).id;
  h.clock.now += CHROME_RETRY_WINDOW_MS - 60 * 60_000;
  assert.equal(CHROME_RETRY_WINDOW_MS, 24 * 60 * 60_000);
  assert.equal((await h.item(old)).chromeRetry, undefined, 'the phone note ends with the window');
  assert.equal((await h.item(young)).chromeRetry, true);
  const job = await h.claimNext();
  assert.equal(job.url, `${LINK}&case=young`);
  assert.deepEqual(h.logged(/^chrome returned/), ['chrome returned (poll): 1 retries queued, 0 left, 1 expired']);
  assert.deepEqual((await h.submit(job)).data, { ok: true });
  await h.reader.idle();
  assert.deepEqual(await h.item(old).then(item => [item.status, item.partial]), ['failed', true], 'the expired one keeps its preview');
  const index = JSON.parse(await readFile(join(h.dir, 'index.json'), 'utf8'));
  assert.equal(index.items.find(record => record.id === old).chromeRetry, undefined);
});

test('at most 10 per pass, newest first; the rest go first at the next return', async t => {
  const h = await fixture(t, { deadlineMs: 40 });
  await h.listSites(['example.test']);
  const ids = [];
  for (let i = 0; i < 12; i++) {
    h.clock.now += 1000;
    ids.push((await h.share(`${LINK}&case=${i}`)).id);
  }
  assert.equal(CHROME_RETRY_BATCH, 10);
  const asked = () => h.logged(/unchanged \(not claimed\)/).map(line => /id=(\w+)/.exec(line)[1]);
  await h.poll();
  await until(() => asked().length === 10);
  await tick();
  assert.equal(asked().length, 10);
  assert.deepEqual(asked(), ids.slice(2).reverse(), 'the newest ten, newest first');
  assert.deepEqual(h.logged(/^chrome returned/), ['chrome returned (poll): 10 retries queued, 2 left, 0 expired']);
  away(h);
  await h.poll();
  await until(() => asked().length === 20);
  assert.deepEqual(asked().slice(10, 12), [ids[1], ids[0]], 'the two not asked before go first');
  assert.deepEqual(asked().slice(12), ids.slice(4).reverse());
});

test('the mark survives a bridge restart: the new process asks Chrome when a profile checks in', async t => {
  const dir = tempDir(t);
  const clock = { now: 5_000_000 };
  const first = await fixture(t, { dir, clock });
  await first.listSites(['example.test']);
  const { id } = await first.share(LINK);
  await first.reader.idle();
  const saved = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')).items.find(record => record.id === id);
  assert.equal(saved.chromeRetry, 5_000_000);
  await first.reader.close();
  clock.now += 60_000;
  const second = await fixture(t, { dir, clock });
  assert.equal((await second.item(id)).chromeRetry, true);
  const job = await second.claimNext();
  assert.equal(job.url, LINK);
  assert.deepEqual((await second.submit(job)).data, { ok: true });
  await second.reader.idle();
  assert.deepEqual(await second.item(id).then(item => [item.status, item.engine]), ['ready', 'browser']);
  assert.equal(JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')).items.find(record => record.id === id).chromeRetry, undefined);
});

test('an authenticated wake socket counts as Chrome returning', { timeout: 10_000 }, async t => {
  const h = await fixture(t);
  await h.listSites(['example.test']);
  await h.share(LINK);
  const socket = new WebSocket(`ws://127.0.0.1:${h.server.address().port}${BROWSER_WAKE_ROUTE}`, { headers: { host: PRIVATE_HOST } });
  socket.on('error', () => {});
  t.after(() => socket.terminate());
  await once(socket, 'open');
  const notice = once(socket, 'message');
  socket.send(h.token);
  assert.equal((await notice)[0].toString(), JOB_AVAILABLE);
  assert.deepEqual(h.logged(/^chrome returned/), ['chrome returned (wake): 1 retries queued, 0 left, 0 expired']);
  const job = await h.claimNext();
  assert.deepEqual((await h.submit(job)).data, { ok: true });
  await h.reader.idle();
  assert.equal(h.logged(/^chrome returned/).length, 1, 'the poll after the socket is not a second return');
});

test('nothing is marked or queued for a site off the Chrome list, nor for a 404', async t => {
  const h = await fixture(t);
  await h.listSites(['example.test']);
  const unlisted = await h.share('https://paper.example.org/2026/12/05/ferries');
  const gone = `${LINK}&case=gone`;
  h.pages[gone] = 'gone';
  const missing = await h.share(gone);
  const blocked = `${LINK}&case=refused`;
  h.pages[blocked] = 'refused';
  const refused = await h.share(blocked);
  assert.equal((await h.item(refused.id)).chromeRetry, true, 'a site that refuses the bridge is marked');
  assert.deepEqual([(await h.item(unlisted.id)).partial, (await h.item(unlisted.id)).chromeRetry], [true, undefined]);
  assert.deepEqual([(await h.item(missing.id)).error, (await h.item(missing.id)).chromeRetry], ['page not found, no archive copy', undefined]);
  h.logs.length = 0;
  await h.listSites([]);
  await h.poll();
  await tick();
  assert.deepEqual(await h.poll(), [], 'a mark on a site taken off the list is not asked');
  assert.equal(h.logged(/^chrome retry id=/).length, 0);
});
