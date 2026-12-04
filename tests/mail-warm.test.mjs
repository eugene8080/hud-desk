// Email warm caches (2026-12-04, Eugene on beta 1.0.174: 'email module takes 8-10 seconds to load per account
// still'): thread summaries kept across order refreshes while Gmail's historyId is unchanged, idle label
// selections answered from their kept ids (stale-while-revalidate, bounded), warm at bridge start, and
// capabilities from the last Orca listing. Fake Gmail and a fake Orca client only: no mailbox, no Orca call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { createBridge } from '../bridge/server.mjs';
import { TOKEN_URL } from '../bridge/gmail.mjs';

const PRIVATE_HOST = 'device.example.test';
const ADDRESS = 'fixture@example.test';
const TOKEN = 'warm-fixture-bearer';
const CONFIG = {
  oauthClientFile: 'fixture.json', accounts: [{ id: 'work', short: 'W', address: ADDRESS, tokenFile: '.local/mail/fixture.json' }],
  windowDays: 30, refreshSeconds: 120,
};

// A synthetic Gmail mailbox. Each thread has a historyId that changes with every change to the thread (a new
// message, a label change), as Gmail's does. threads.list returns historyId only when the fields mask asks for it.
function mailbox() {
  const now = Date.now();
  let history = 1000;
  const threads = new Map();
  const add = (id, labels, subject, from, age, { unread = false } = {}) => threads.set(id, {
    history: String(++history), labels: new Set(labels),
    messages: [{ id: `${id}-1`, date: now - age, from, subject, labels: unread ? ['UNREAD'] : [] }],
  });
  add('t1', ['INBOX'], 'Alpha plan', 'one@example.test', 1_000);
  add('t2', ['INBOX', 'Label_A'], 'Beta notes', 'two@example.test', 2_000, { unread: true });
  add('t3', ['INBOX', 'Label_A'], 'Gamma list', 'three@example.test', 3_000);
  add('t4', ['INBOX'], 'Delta draft', 'four@example.test', 4_000);
  const calls = [];
  const held = new Map(); // label key ('' = no label, '*' = every threads.list) -> waiting resolvers
  const holds = new Set();
  const newest = thread => thread.messages.at(-1);
  const threadIdsFor = (labels, q) => [...threads.entries()]
    .filter(([, thread]) => labels.every(label => label === 'UNREAD'
      ? thread.messages.some(m => m.labels.includes('UNREAD')) : thread.labels.has(label)))
    .filter(([, thread]) => {
      const word = /\(([^)]+)\)/.exec(q ?? '')?.[1];
      return !word || thread.messages.some(m => m.subject.toLowerCase().includes(word.toLowerCase()));
    })
    .sort((a, b) => newest(b[1]).date - newest(a[1]).date);
  const transport = async (url, options) => {
    if (String(url) === TOKEN_URL) return Response.json({ access_token: 'fixture', expires_in: 600 });
    const { pathname, searchParams } = new URL(url);
    const route = pathname.replace('/gmail/v1/users/me', '');
    const labels = searchParams.getAll('labelIds');
    const call = { route, labels, q: searchParams.get('q'), fields: searchParams.get('fields'), method: options.method };
    calls.push(call);
    if (route === '/threads') {
      const key = labels.join(',');
      if (holds.has('*') || holds.has(key)) await new Promise(resolve => held.set(resolve, key));
      if (call.q?.includes('filename:pdf')) return Response.json({});
      const withHistory = call.fields?.includes('historyId');
      return Response.json({ threads: threadIdsFor(labels, call.q).map(([id, thread]) =>
        withHistory ? { id, historyId: thread.history } : { id }) });
    }
    if (holds.has('*')) await new Promise(resolve => held.set(resolve, '*'));
    if (route === '/profile') return Response.json({ emailAddress: ADDRESS });
    if (route === '/labels') return Response.json({ labels: [
      { id: 'INBOX', type: 'system', name: 'INBOX' }, { id: 'Label_A', type: 'user', name: 'A fixture' },
    ] });
    if (route.startsWith('/labels/')) return Response.json({ threadsUnread: 0, threadsTotal: 1 });
    const thread = threads.get(route.split('/')[2]);
    if (route.startsWith('/threads/') && thread) {
      return Response.json({ historyId: thread.history, messages: thread.messages.map(m => ({
        id: m.id, internalDate: String(m.date), labelIds: [...thread.labels, ...m.labels],
        payload: { headers: [{ name: 'From', value: m.from }, { name: 'Subject', value: m.subject }] },
      })) });
    }
    return Response.json({ error: { message: 'not found' } }, { status: 404 });
  };
  return {
    now, calls, transport,
    credentials: async () => ({ client_id: 'fixture', client_secret: 'fixture', refresh_token: 'fixture' }),
    // A new message in a thread: its newest message and its historyId change.
    reply(id, from, subject) {
      const thread = threads.get(id);
      thread.messages.push({ id: `${id}-${thread.messages.length + 1}`, date: Date.now(), from, subject, labels: ['UNREAD'] });
      thread.history = String(++history);
    },
    star(id) { threads.get(id).labels.add('STARRED'); threads.get(id).history = String(++history); },
    label(id, label) { threads.get(id).labels.add(label); threads.get(id).history = String(++history); },
    hold(key) { holds.add(key); },
    release() {
      holds.clear();
      for (const resolve of [...held.keys()]) resolve();
      held.clear();
    },
    get waiting() { return held.size; },
    count: filter => calls.filter(filter).length,
  };
}

const isList = (labels, q = 'newer_than:30d') => call => call.route === '/threads' && call.labels.join(',') === labels && call.q === q;
const isOrder = call => call.route === '/threads' && !call.labels.length && call.q === 'newer_than:30d';
const threadGets = (box, id) => box.count(call => call.route === `/threads/${id}`);

async function serve(t, box, mailOptions = {}, bridgeOptions = {}) {
  const server = createBridge({
    token: TOKEN, mailConfig: CONFIG, beeperConfig: null, readerConfig: { enabled: false }, localAgentsConfig: false,
    privateHosts: [PRIVATE_HOST], orcaClient: { listThreads: async () => [] },
    mailOptions: { gmailOptions: { transport: box.transport, credentials: box.credentials }, ...mailOptions },
    ...bridgeOptions,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { box.release(); return new Promise(resolve => server.close(resolve)); });
  const get = path => new Promise((resolve, reject) => {
    const started = Date.now();
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path,
      headers: { host: PRIVATE_HOST, authorization: `Bearer ${TOKEN}` } }, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null, ms: Date.now() - started }); }
        catch (error) { reject(error); }
      });
    });
    req.on('error', reject);
    req.end();
  });
  return { get, server };
}

// Waits for an event. The timeout only ends a wait for something that never happens; it is not a speed bound
// (2026-12-04, task flaky-tests: 15 s, up from 5 s, because a loaded full run delays the 50-60 ms refresh timers
// these waits count, and a correct bridge must not fail for that).
async function until(check, label, timeout = 15_000) {
  const started = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - started > timeout) throw new Error(`${label}: not met in ${timeout} ms`);
    await sleep(10);
  }
}
const complete = (get, path) => until(async () => {
  const page = (await get(path)).data;
  return !page.loading && !page.stale && page;
}, `complete page ${path}`);
const ids = page => page.items.map(item => item.id);

// "Answers at once" without a stopwatch (2026-12-04, task flaky-tests): the tests below give the bridge a cold-wait
// budget of COLD_WAIT_MS and hold every Gmail call that could answer the page, so a page that comes back at all came
// from what the bridge kept. A page that waited for the budget instead would take a minute; `within` fails it after
// ANSWER_WAIT_MS. The old checks (stale < 1,000 ms, kept < 300 ms, capabilities < 150 ms) compared elapsed time with
// budgets of 0.3-2 s and failed in loaded full runs (161 ms against 150) although the bridge did not wait.
const COLD_WAIT_MS = 60_000;
const ANSWER_WAIT_MS = 10_000;
function within(promise, what) {
  let timer;
  const late = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new assert.AssertionError({ message: `not answered within ${ANSWER_WAIT_MS} ms: ${what}` })), ANSWER_WAIT_MS);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

test('summaries survive order refreshes while historyIds are unchanged and are fetched again when one changes', async t => {
  const box = mailbox();
  const { get } = await serve(t, box, { refreshMs: 60 });
  const path = '/api/mail/threads?filter=work:INBOX&size=8';
  const first = await complete(get, path);
  assert.deepEqual(ids(first), ['t1', 't2', 't3', 't4']);
  // The order list asks for each thread's historyId.
  assert.ok(box.calls.some(call => isOrder(call) && call.fields === 'threads(id,historyId),nextPageToken'));
  const before = ['t1', 't2', 't3', 't4'].map(id => threadGets(box, id));
  assert.deepEqual(before, [1, 1, 1, 1]);

  // Three order refreshes with no change: the page is served without one summary request.
  const orders = box.count(isOrder);
  await until(() => box.count(isOrder) >= orders + 3, 'three order refreshes');
  const kept = await get(path);
  assert.deepEqual(kept.data.items, first.items);
  assert.deepEqual(['t1', 't2', 't3', 't4'].map(id => threadGets(box, id)), before);
  t.diagnostic(`page after 3 unchanged order refreshes: ${kept.ms} ms, 0 summary requests`);

  // A new message in t3 and a star on t4: both historyIds change. After the refresh that sees them, the next read
  // fetches those two summaries again (newest sender, unread mark, star) and keeps t1 and t2.
  box.reply('t3', 'replier@example.test', 'Re: Gamma list');
  box.star('t4');
  const seenOrders = box.count(isOrder), seenUnread = box.count(isList('UNREAD', null));
  await until(() => box.count(isOrder) >= seenOrders + 2 && box.count(isList('UNREAD', null)) >= seenUnread + 2,
    'a refresh after the change');
  const changed = (await get(path)).data;
  const t3 = changed.items.find(item => item.id === 't3');
  assert.equal(t3.from, 'replier@example.test');
  assert.equal(t3.count, 2);
  assert.equal(t3.unread, true);
  assert.equal(changed.items.find(item => item.id === 't4').starred, true);
  assert.deepEqual(ids(changed), ['t3', 't1', 't2', 't4'], 'the new message moves t3 to the top');
  assert.deepEqual(['t1', 't2', 't3', 't4'].map(id => threadGets(box, id)), [1, 1, 2, 2]);
});

test('without historyIds every order refresh still drops the summaries (the rule falls back to the old one)', async t => {
  const box = mailbox();
  const transport = box.transport;
  // A list answer with no historyId at all (an older fake, or a Gmail answer without the field).
  box.transport = async (url, options) => {
    const response = await transport(url, options);
    if (!new URL(String(url)).pathname.endsWith('/threads')) return response;
    const body = await response.json();
    return Response.json({ ...body, threads: body.threads?.map(({ id }) => ({ id })) });
  };
  const { get } = await serve(t, box, { refreshMs: 60 });
  const path = '/api/mail/threads?filter=work:INBOX&size=8';
  await complete(get, path);
  const orders = box.count(isOrder);
  await until(() => box.count(isOrder) >= orders + 2, 'two order refreshes');
  await complete(get, path);
  assert.equal(threadGets(box, 't1'), 2, 'an unknown historyId counts as changed');
});

test('an idle label selection answers at once from its kept ids, reloads once in the background, then reads fresh', async t => {
  const box = mailbox();
  const { get } = await serve(t, box, { refreshMs: 50, coldWaitMs: COLD_WAIT_MS });
  const path = '/api/mail/threads?filter=work:Label_A&size=8';
  assert.deepEqual(ids(await complete(get, path)), ['t2', 't3']);
  const labelLists = () => box.count(isList('Label_A'));

  // Unused for more than two refresh intervals, the selection stops refreshing but keeps its ids.
  await sleep(250);
  const idle = labelLists();
  await sleep(200);
  assert.equal(labelLists(), idle, 'an idle selection is not refreshed');

  // t4 joins the label; its reload is held. The page answers at once from the kept ids, marked stale, not loading.
  box.label('t4', 'Label_A');
  box.hold('Label_A');
  const stale = await within(get(path), 'the idle selection while its reload is held (a cold wait would take a minute)');
  assert.equal(stale.data.loading, false);
  assert.equal(stale.data.stale, true);
  assert.equal(stale.data.totalExact, true);
  assert.deepEqual(ids(stale.data), ['t2', 't3']);
  t.diagnostic(`idle selection answered in ${stale.ms} ms from kept ids (stale)`);
  // Reads while the reload runs share it: one Gmail list call.
  const during = await Promise.all([get(path), get(path)]);
  assert.ok(during.every(answer => answer.data.stale === true && !answer.data.loading));
  assert.equal(labelLists(), idle + 1, 'one background reload');

  box.release();
  const fresh = await complete(get, path);
  assert.deepEqual(ids(fresh), ['t2', 't3', 't4']);
  assert.equal(fresh.stale, undefined);
});

test('kept idle selections are bounded, most recent first; the Inbox selection is never dropped and keeps refreshing', async t => {
  const box = mailbox();
  const { get } = await serve(t, box, { refreshMs: 50, coldWaitMs: COLD_WAIT_MS, keptSelections: 2 });
  await complete(get, '/api/mail/threads?filter=work:INBOX&size=8');
  // Four searches in the Inbox, oldest first.
  const search = word => `/api/mail/threads?filter=work:INBOX&size=8&q=${word}`;
  for (const word of ['alpha', 'beta', 'gamma', 'delta']) {
    await complete(get, search(word));
    await sleep(5);
  }
  // All four go idle; the bound keeps the two used last.
  await sleep(300);
  const inbox = () => box.count(isList('INBOX'));
  const inboxBefore = inbox();
  // Two more refreshes of the idle Inbox selection (counted, not timed: a loaded run delays the 50 ms timer).
  await until(() => inbox() >= inboxBefore + 2, 'the idle Inbox selection keeps refreshing');

  box.hold('*');
  // Kept: answers from its kept ids with every Gmail list held (so not from Gmail), and not after the cold budget
  // (within(): a minute's wait would fail it).
  const kept = await within(get(search('delta')), 'a kept selection while every Gmail list is held');
  assert.equal(kept.data.loading, false);
  assert.equal(kept.data.stale, true);
  assert.deepEqual(ids(kept.data), ['t4']);
  assert.deepEqual(ids((await within(get(search('gamma')), 'the other kept selection')).data), ['t3']);
  // The Inbox answers from its ids too.
  const home = (await within(get('/api/mail/threads?filter=work:INBOX&size=8'), 'the Inbox selection')).data;
  assert.equal(home.loading, false);
  assert.deepEqual(ids(home), ['t1', 't2', 't3', 't4']);
  // Dropped (checked last: this cold read makes 'alpha' the newest idle selection, which would push 'gamma' out):
  // no kept ids, so the page cannot answer from the bridge; it waits for a new Gmail search (up to its cold budget).
  // Seen as an order: a read of the Inbox sent after it (the Inbox selection is never dropped) answers while Gmail
  // is held, and the dropped one has still not answered; once Gmail answers, so does it, after a new search. (Not
  // "a held search call is seen": Gmail calls queue three at a time per account, and the held reloads of the kept
  // selections can fill the queue, so the dropped search may reach Gmail only after the release.)
  const searchesFor = word => box.count(call => call.route === '/threads' && call.q?.includes(`(${word})`));
  for (const [word, found] of [['alpha', ['t1']], ['beta', ['t2']]]) {
    box.hold('*');
    const before = searchesFor(word);
    let answered = false;
    const dropped = get(search(word)).then(answer => { answered = true; return answer; });
    const probe = await within(get('/api/mail/threads?filter=work:INBOX&size=8'), `the Inbox after the dropped '${word}'`);
    assert.equal(probe.data.loading, false);
    assert.equal(answered, false, `${word}: no kept ids to answer from while Gmail is held`);
    // Gmail answers: so does the page, with that search's threads, from a new search.
    box.release();
    const page = await within(dropped, `the dropped '${word}' after Gmail answered`);
    assert.deepEqual(ids(page.data), found, word);
    assert.ok(searchesFor(word) > before, `${word}: a new Gmail search`);
  }
});

test('warm at start loads each account in the background without delaying listen, then the Inbox page summaries', async t => {
  const box = mailbox();
  box.hold('*');
  const { get } = await serve(t, box, {}, { warmCaches: true });
  // Listening and answering while the warm loads are held (Gmail runs three calls at a time per account; the
  // rest wait their turn).
  await until(() => box.waiting >= 3, 'the warm loads');
  const health = await get('/healthz');
  assert.equal(health.status, 200);
  assert.ok(box.waiting >= 3, 'still held while the bridge answers');
  box.release();
  const routes = () => box.calls.map(call => call.route === '/threads'
    ? `/threads[${call.labels.join(',')}]${call.q?.includes('pdf') ? ' pdf' : ''}` : call.route);
  const expected = ['/profile', '/labels', '/threads[]', '/threads[] pdf', '/threads[UNREAD]', '/threads[INBOX]'];
  await until(() => expected.every(route => routes().includes(route)), `warm loads ${expected.join(' ')}`);
  assert.ok(box.calls.every(call => call.method === 'GET'), 'warm reads only');
  // Then the summaries of the Inbox's first page, before any Email request.
  await until(() => ['t1', 't2', 't3', 't4'].every(id => threadGets(box, id) === 1), 'warm summaries');
  const callsBefore = box.calls.length;
  const page = await get('/api/mail/threads?filter=work:INBOX&size=8');
  assert.equal(page.data.loading, false);
  assert.deepEqual(ids(page.data), ['t1', 't2', 't3', 't4']);
  assert.equal(box.calls.length, callsBefore, 'the first open needs no Gmail call');
  t.diagnostic(`first Email page after warm start: ${page.ms} ms, 0 Gmail calls`);
  // The labels too come from the warm load: no Gmail call (counted, not timed; 2026-12-04, task flaky-tests).
  const labelCalls = box.count(call => call.route === '/labels');
  const labels = await get('/api/mail/labels?account=work');
  assert.equal(labels.data.length, 2);
  assert.equal(box.count(call => call.route === '/labels'), labelCalls, 'labels after warm: no Gmail call');
  t.diagnostic(`labels after warm start: ${labels.ms} ms, 0 Gmail calls`);
});

test('capabilities answers from the last Orca listing after a pause, and the flag follows the next listing', async t => {
  let available = true, listings = 0;
  // A slow Orca listing (the real `orca` call took about 1 s on Eugene's PC): 400 ms, or held by the test until it
  // lets it go (`hold`), so "answers from the last listing" is checked as an order, not a time (2026-12-04, task
  // flaky-tests; the old check, under 150 ms against a 400 ms listing, failed at 161 ms in a loaded full run).
  let gate = null;
  const hold = () => {
    let open;
    const opened = new Promise(resolve => { open = resolve; });
    gate = opened;
    return () => { gate = null; open(); };
  };
  const orcaClient = { listThreads: async () => {
    listings++;
    const up = available;
    if (gate) await gate;
    else await sleep(400);
    if (!up) throw new Error('synthetic: Orca not running');
    return [];
  } };
  const server = createBridge({ token: TOKEN, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false },
    localAgentsConfig: false, privateHosts: [], orcaClient, orcaSnapshotMs: 50 });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const caps = () => new Promise((resolve, reject) => {
    const started = Date.now();
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path: '/api/capabilities',
      headers: { authorization: `Bearer ${TOKEN}` } }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve({ data: JSON.parse(raw), ms: Date.now() - started }));
    });
    req.on('error', reject);
    req.end();
  });
  // The first call shares the listing started at listen.
  assert.equal((await caps()).data.orca, true);
  assert.equal(listings, 1);

  // A pause longer than the snapshot; Orca stops. The next call answers at once from the last listing and starts one
  // listing in the background; parallel calls share it. The background listing is held: an answer can only come
  // from the last listing, and a call that waited for the listing would not answer at all (within() fails it).
  await sleep(150);
  available = false;
  let release = hold();
  try {
    const paused = await within(caps(), 'capabilities after a pause while the Orca listing is held');
    assert.equal(paused.data.orca, true, 'the last listing, until the next one answers');
    t.diagnostic(`capabilities after a pause: ${paused.ms} ms with the Orca listing held`);
    await within(Promise.all([caps(), caps()]), 'parallel capabilities while the Orca listing is held');
    assert.equal(listings, 2, 'one background listing');
  } finally { release(); }

  // Within one listing the flag is right.
  await until(async () => (await caps()).data.orca === false, 'orca false after the listing');
  // And later calls still answer from the kept listing while the next one is held.
  await sleep(150);
  release = hold();
  try {
    const after = await within(caps(), 'capabilities while the next Orca listing is held');
    assert.equal(after.data.orca, false);
  } finally { release(); }
});
