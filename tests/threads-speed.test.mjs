// GET /api/threads after a pause (2026-12-04): Orca listing and the local-agents process scan start
// together; both answer from a kept value while one refresh runs (stale-while-revalidate). No live Claude/Codex.
// Reliable under load (2026-12-04, task flaky-tests): every check here is an ORDER of events, never an elapsed time.
// The two slow halves are fakes the test holds and lets go (`half()` below): "started together" means both halves
// started while both were held, and "answered from kept values" means the answer came while both refreshes were
// held. The earlier wall-clock bounds (skew < 200 ms, cold < 1.2 s, after a pause < 0.5 s) failed in loaded full
// runs (1.3-2.7 s) although the order was right. Waits that only let time pass (a snapshot ageing past its few
// milliseconds) can only run longer under load, which keeps them correct.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdir, mkdtemp, realpath, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createBridge } from '../bridge/server.mjs';
import { localAgentKey } from '../bridge/local-agents.mjs';

const TOKEN = 'threads-speed-fixture';
const SNAPSHOT_MS = 80;
const PROCESS_CACHE_MS = 80;
// How long a check waits for something that must happen. Only a failing check waits this long; a passing one
// goes on as soon as the event is seen, so the figure is not a speed bound.
const EVENT_WAIT_MS = 10_000;
const id = n => `12345678-0123-4567-8901-${String(n).padStart(12, '0')}`;

async function transcriptRoots(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'hud-threads-speed-')));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  const cwd = join(dir, 'Sample workspace');
  const claude = join(dir, 'claude-home', 'projects');
  await mkdir(cwd);
  const sessionId = id(1);
  const file = join(claude, 'project', `${sessionId}.jsonl`);
  await mkdir(dirname(file), { recursive: true });
  const at = new Date(Date.now() - 120_000);
  await writeFile(file, [
    { type: 'user', sessionId, cwd, entrypoint: 'cli', message: { role: 'user', content: 'Inspect the fixture' } },
    { type: 'assistant', sessionId, cwd, message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }], model: 'claude-sonnet-4-6', stop_reason: 'end_turn' } },
  ].map(row => JSON.stringify(row)).join('\n') + '\n');
  await utimes(file, at, at);
  return { claude, handle: localAgentKey('claude', sessionId), sessionId };
}

// One slow half (the Orca listing or the process scan) under the test's control. enter() counts the call and,
// while the half is held, waits until the test lets it go; with no hold it goes on at once. hold() returns the
// function that lets every call waiting on that hold go.
function half(name, events) {
  let gate = null, calls = 0;
  return {
    calls: () => calls,
    hold() {
      let open;
      const opened = new Promise(resolve => { open = resolve; });
      const current = { opened };
      gate = current;
      return () => { if (gate === current) gate = null; open(); };
    },
    async enter() {
      calls++;
      const held = gate;
      events.push({ half: name, call: calls, held: !!held });
      if (held) await held.opened;
    },
  };
}

// Polls `check` until it is true; fails with `what` after EVENT_WAIT_MS (only a broken order waits that long).
async function waitFor(check, what) {
  const deadline = Date.now() + EVENT_WAIT_MS;
  while (!check()) {
    if (Date.now() > deadline) assert.fail(`not seen within ${EVENT_WAIT_MS} ms: ${what}`);
    await sleep(5);
  }
}

// A promise that fails with `what` if `promise` is still pending after EVENT_WAIT_MS.
function within(promise, what) {
  let timer;
  const late = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new assert.AssertionError({ message: `not answered within ${EVENT_WAIT_MS} ms: ${what}` })), EVENT_WAIT_MS);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// A bridge whose Orca listing and process scan are the two halves. Orca bindings and listed rows come from
// `orcaRows()` at the end of each listing (after any hold), so a test can change them between listings.
// held: both halves are held before the bridge listens (its listen-time Orca listing waits too); `release`
// lets them go.
async function serve(t, { roots, orcaRows = () => [], processCacheMs = PROCESS_CACHE_MS, orcaSnapshotMs = SNAPSHOT_MS,
  held = false } = {}) {
  const events = [];
  const orca = half('orca', events);
  const scan = half('process', events);
  const releases = held ? [orca.hold(), scan.hold()] : [];
  const release = () => { for (const open of releases) open(); };
  // Never leave a held fake behind a failed check: the server could not close while a request waits on it.
  t.after(release);
  const server = createBridge({
    token: TOKEN, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false }, privateHosts: [],
    orcaClient: {
      listThreads: async ({ onBindings } = {}) => {
        await orca.enter();
        const rows = orcaRows();
        onBindings?.(rows.filter(row => row.binding).map(row => row.binding));
        return rows.map(({ binding, ...row }) => row);
      },
    },
    orcaSnapshotMs,
    localAgentsConfig: { claude: { root: roots.claude }, codex: { enabled: false }, cacheMs: 60_000 },
    localAgentsOptions: {
      processCacheMs, records: async () => null,
      running: async () => { await scan.enter(); return new Set(); },
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = path => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path,
      headers: { authorization: `Bearer ${TOKEN}` } }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(raw) }));
    });
    req.on('error', reject);
    req.end();
  });
  return { get, orca, scan, events, release };
}

test('GET /api/threads starts the Orca listing and the process scan together (never two sequential slow steps)', async t => {
  const roots = await transcriptRoots(t);
  // Both halves held before the bridge listens: the listen-time Orca listing (warmStartup), which the cold GET
  // shares, and the GET's own process scan both wait. Sequential code would start the scan only after the
  // listing returned, so with the listing held it would never start.
  const { get, orca, scan, events, release } = await serve(t, { roots, held: true });
  let answered = false;
  const response = get('/api/threads').then(result => { answered = true; return result; });
  try {
    await waitFor(() => orca.calls() > 0 && scan.calls() > 0, `both halves started while held (seen: ${JSON.stringify(events)})`);
    assert.ok(events.every(event => event.held), `every start came while both halves were held: ${JSON.stringify(events)}`);
    assert.equal(answered, false, 'a cold read waits for both halves');
  } finally {
    release();
  }
  const { status, data } = await within(response, 'cold /api/threads after both halves were let go');
  assert.equal(status, 200);
  assert.ok(Array.isArray(data));
  assert.ok(data.some(row => row.handle === roots.handle), 'the local row is listed');
});

test('after a pause, GET /api/threads answers from kept values while each half refreshes', async t => {
  const roots = await transcriptRoots(t);
  const { get, orca, scan } = await serve(t, { roots });
  // An earlier read (the phone's previous poll) fills both kept halves; test bridges have no listen-time warm
  // of the process table (warmCaches is the bridge's own start only).
  assert.equal((await get('/api/threads')).status, 200);
  // Age both kept values past their freshness (only longer under load, which keeps this correct).
  await sleep(SNAPSHOT_MS + PROCESS_CACHE_MS + 30);
  const beforeOrca = orca.calls(), beforeScan = scan.calls();
  // Both refreshes are held: the answer can only come from the kept values.
  const releaseOrca = orca.hold(), releaseScan = scan.hold();
  try {
    const res = await within(get('/api/threads'), 'a read after a pause while both refreshes are held');
    assert.equal(res.status, 200);
    assert.ok(res.data.some(row => row.handle === roots.handle), 'kept local row served');
    // A background refresh of each half starts from the stale read (and is still held here).
    await waitFor(() => orca.calls() > beforeOrca, 'stale Orca listing refreshed in the background');
    await waitFor(() => scan.calls() > beforeScan, 'stale process table refreshed in the background');
  } finally {
    releaseOrca();
    releaseScan();
  }
});

test('excluded stays correct across Orca and process halves of different ages', async t => {
  const roots = await transcriptRoots(t);
  const orcaRow = { handle: `term-${roots.sessionId}`, title: 'Orca Claude', agent: 'claude', state: 'idle',
    binding: { provider: 'claude', id: roots.sessionId } };
  let rows = [orcaRow];
  const { get } = await serve(t, {
    roots, processCacheMs: 60_000,
    orcaRows: () => rows.map(row => ({ ...row, lastOutputAt: Date.now() })),
  });
  const list = async () => (await get('/api/threads')).data;
  const withOrca = await list();
  assert.ok(withOrca.some(row => row.handle === orcaRow.handle), 'Orca row present');
  assert.ok(!withOrca.some(row => row.handle === roots.handle), 'Orca-bound session must not also appear as local');
  // Drop the Orca binding; age the Orca snapshot so the next read starts a refresh. Process half stays kept.
  rows = [];
  await sleep(SNAPSHOT_MS + 20);
  const stale = await list();
  // Freshness rule: may still serve the previous listing briefly (SWR)…
  if (stale.some(row => row.handle === orcaRow.handle)) {
    assert.ok(!stale.some(row => row.handle === roots.handle), 'even a stale Orca listing keeps excluded');
    // Read again until the refresh shows (a read can land before the refreshed listing is stored).
    let next = stale;
    const deadline = Date.now() + EVENT_WAIT_MS;
    while (next.some(row => row.handle === orcaRow.handle)) {
      if (Date.now() > deadline) assert.fail('refreshed listing never dropped the Orca row');
      await sleep(20);
      next = await list();
    }
    assert.ok(next.some(row => row.handle === roots.handle), 'after refresh, local row appears once');
    assert.equal(next.filter(row => row.handle === roots.handle || row.handle === orcaRow.handle).length, 1);
    return;
  }
  assert.ok(stale.some(row => row.handle === roots.handle), 'without Orca binding the local row is listed');
  assert.ok(!stale.some(row => row.handle === orcaRow.handle));
});

test('freshness: a kept Coding listing is at most a few seconds old and the next read gets the refresh', async t => {
  const roots = await transcriptRoots(t);
  let title = 'first';
  const { get, orca } = await serve(t, {
    roots,
    orcaRows: () => [{ handle: 'term-1', title, agent: 'claude', lastOutputAt: Date.now(), state: 'idle' }],
  });
  const first = await get('/api/threads');
  assert.equal(first.data.find(r => r.handle === 'term-1')?.title, 'first');
  title = 'second';
  await sleep(SNAPSHOT_MS + 20);
  // The refresh is held, so the read after the pause can only answer the kept listing.
  const releaseOrca = orca.hold();
  let stale;
  try {
    stale = await within(get('/api/threads'), 'a read while the Orca refresh is held');
  } finally {
    releaseOrca();
  }
  assert.equal(stale.data.find(r => r.handle === 'term-1')?.title, 'first', 'serves kept listing while refresh runs');
  // Let go, the next read gets the refreshed listing (one read may still land before the refresh is stored).
  const deadline = Date.now() + EVENT_WAIT_MS;
  for (;;) {
    const next = await get('/api/threads');
    if (next.data.find(r => r.handle === 'term-1')?.title === 'second') break;
    if (Date.now() > deadline) assert.fail('next read never received the refreshed listing');
    await sleep(20);
  }
  assert.ok(orca.calls() >= 2);
});
