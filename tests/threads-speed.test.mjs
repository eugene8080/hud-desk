// GET /api/threads after a pause (2026-12-04): Orca listing and the local-agents process scan start
// together; both answer from a kept value while one refresh runs (stale-while-revalidate). Synthetic
// delays only (Orca 0.3-1.5 s, process scan 1.0 s); no live Claude/Codex.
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
const ORCA_MS = 400;
const PROCESS_MS = 1_000;
const SNAPSHOT_MS = 80;
const PROCESS_CACHE_MS = 80;
const AFTER_PAUSE_BOUND_MS = 500;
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

function fakeOrca({ delayMs = ORCA_MS, bindings = [], onStart } = {}) {
  let listings = 0;
  return {
    listings: () => listings,
    client: {
      listThreads: async ({ onBindings } = {}) => {
        listings++;
        onStart?.('orca', listings);
        await sleep(delayMs);
        onBindings?.(bindings);
        return bindings.map(({ provider, id: sid }) => ({
          handle: `term-${sid}`, title: `Orca ${provider}`, agent: provider, lastOutputAt: Date.now(), state: 'idle',
        }));
      },
    },
  };
}

async function serve(t, { orca, running, processCacheMs = PROCESS_CACHE_MS, orcaSnapshotMs = SNAPSHOT_MS, roots }) {
  const started = [];
  const orcaFake = orca ?? fakeOrca({ onStart: (half) => started.push({ half, at: Date.now() }) });
  let processCalls = 0;
  const server = createBridge({
    token: TOKEN, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false }, privateHosts: [],
    orcaClient: orcaFake.client, orcaSnapshotMs,
    localAgentsConfig: { claude: { root: roots.claude }, codex: { enabled: false }, cacheMs: 60_000 },
    localAgentsOptions: {
      processCacheMs,
      records: async () => null,
      running: async () => {
        processCalls++;
        started.push({ half: 'process', at: Date.now(), n: processCalls });
        if (running) return running();
        await sleep(PROCESS_MS);
        return new Set();
      },
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  // Let listen-time warm of Orca + process finish so "after a pause" measures SWR, not the cold start.
  await sleep(ORCA_MS + PROCESS_MS + 50);
  const get = path => new Promise((resolve, reject) => {
    const t0 = Date.now();
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path,
      headers: { authorization: `Bearer ${TOKEN}` } }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(raw), ms: Date.now() - t0 }));
    });
    req.on('error', reject);
    req.end();
  });
  return { get, started, processCalls: () => processCalls, orcaListings: () => orcaFake.listings() };
}

test('GET /api/threads starts the Orca listing and the process scan together (never two sequential slow steps)', async t => {
  const roots = await transcriptRoots(t);
  const started = [];
  const orca = fakeOrca({ delayMs: ORCA_MS, onStart: () => started.push({ half: 'orca', at: Date.now() }) });
  let processAt = 0;
  const server = createBridge({
    token: TOKEN, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false }, privateHosts: [],
    orcaClient: orca.client, orcaSnapshotMs: SNAPSHOT_MS,
    localAgentsConfig: { claude: { root: roots.claude }, codex: { enabled: false }, cacheMs: 60_000 },
    localAgentsOptions: {
      processCacheMs: PROCESS_CACHE_MS, records: async () => null,
      running: async () => {
        processAt = Date.now();
        started.push({ half: 'process', at: processAt });
        await sleep(PROCESS_MS);
        return new Set();
      },
    },
  });
  // Do not wait for warm: the first listThreads (from warmStartup's prepareProcesses + orcaAvailable)
  // already starts both; measure a cold GET that shares those or starts its own pair.
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const t0 = Date.now();
  const response = await new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path: '/api/threads',
      headers: { authorization: `Bearer ${TOKEN}` } }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve({ data: JSON.parse(raw), ms: Date.now() - t0 }));
    });
    req.on('error', reject);
    req.end();
  });
  // Wait until both halves have been observed (warm +/or the GET).
  for (let i = 0; i < 40 && started.length < 2; i++) await sleep(25);
  const orcaStart = started.find(s => s.half === 'orca');
  const processStart = started.find(s => s.half === 'process');
  assert.ok(orcaStart && processStart, `both halves started: ${JSON.stringify(started)}`);
  const skew = Math.abs(orcaStart.at - processStart.at);
  assert.ok(skew < 200, `halves must start together (skew ${skew} ms), not after each other`);
  // Sequential would be ORCA_MS + PROCESS_MS (~1.4 s); parallel is about max of the two.
  assert.ok(response.ms < ORCA_MS + PROCESS_MS - 200,
    `cold /api/threads took ${response.ms} ms (must not be two sequential slow steps)`);
  assert.ok(Array.isArray(response.data));
});

test('after a pause, GET /api/threads answers from kept values well under 0.5 s while a refresh runs', async t => {
  const roots = await transcriptRoots(t);
  const { get, processCalls, orcaListings } = await serve(t, { roots });
  // An earlier read (the phone's previous poll) fills both kept halves; test bridges have no listen-time warm
  // of the process table (warmCaches is the bridge's own start only).
  await get('/api/threads');
  const beforeOrca = orcaListings();
  const beforeProc = processCalls();
  await sleep(SNAPSHOT_MS + PROCESS_CACHE_MS + 30);
  const res = await get('/api/threads');
  assert.ok(res.ms < AFTER_PAUSE_BOUND_MS, `after pause took ${res.ms} ms (bound ${AFTER_PAUSE_BOUND_MS} ms)`);
  assert.ok(res.data.some(row => row.handle === roots.handle), 'kept local row served');
  // A background refresh of each half starts from the stale read.
  for (let i = 0; i < 40 && (orcaListings() === beforeOrca || processCalls() === beforeProc); i++) await sleep(25);
  assert.ok(orcaListings() > beforeOrca, 'stale Orca listing refreshed in the background');
  assert.ok(processCalls() > beforeProc, 'kept process result used while one refresh runs');
});

test('excluded stays correct across Orca and process halves of different ages', async t => {
  const roots = await transcriptRoots(t);
  let bindings = [{ provider: 'claude', id: roots.sessionId }];
  const orcaClient = {
    listThreads: async ({ onBindings } = {}) => {
      await sleep(30);
      const current = bindings;
      onBindings?.(current);
      return current.map(({ provider, id: sid }) => ({
        handle: `term-${sid}`, title: 'Orca Claude', agent: provider, lastOutputAt: Date.now(), state: 'idle',
      }));
    },
  };
  const server = createBridge({
    token: TOKEN, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false }, privateHosts: [],
    orcaClient, orcaSnapshotMs: SNAPSHOT_MS,
    localAgentsConfig: { claude: { root: roots.claude }, codex: { enabled: false }, cacheMs: 60_000 },
    localAgentsOptions: {
      processCacheMs: 60_000, records: async () => null,
      running: async () => { await sleep(20); return new Set(); },
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await sleep(80);
  const get = () => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path: '/api/threads',
      headers: { authorization: `Bearer ${TOKEN}` } }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve(JSON.parse(raw)));
    });
    req.on('error', reject);
    req.end();
  });
  const withOrca = await get();
  assert.ok(withOrca.some(row => row.handle === `term-${roots.sessionId}`), 'Orca row present');
  assert.ok(!withOrca.some(row => row.handle === roots.handle), 'Orca-bound session must not also appear as local');
  // Drop the Orca binding; age the Orca snapshot so the next read starts a refresh. Process half stays kept.
  bindings = [];
  await sleep(SNAPSHOT_MS + 20);
  const stale = await get();
  // Freshness rule: may still serve the previous listing briefly (SWR)…
  if (stale.some(row => row.handle === `term-${roots.sessionId}`)) {
    assert.ok(!stale.some(row => row.handle === roots.handle), 'even a stale Orca listing keeps excluded');
    for (let i = 0; i < 40; i++) {
      await sleep(40);
      const next = await get();
      if (!next.some(row => row.handle === `term-${roots.sessionId}`)) {
        assert.ok(next.some(row => row.handle === roots.handle), 'after refresh, local row appears once');
        assert.equal(next.filter(row => row.handle === roots.handle || row.handle === `term-${roots.sessionId}`).length, 1);
        return;
      }
    }
    assert.fail('refreshed listing never dropped the Orca row');
  }
  assert.ok(stale.some(row => row.handle === roots.handle), 'without Orca binding the local row is listed');
  assert.ok(!stale.some(row => row.handle === `term-${roots.sessionId}`));
});

test('freshness: a kept Coding listing is at most a few seconds old and the next read gets the refresh', async t => {
  const roots = await transcriptRoots(t);
  let title = 'first';
  let listings = 0;
  const orcaClient = {
    listThreads: async ({ onBindings } = {}) => {
      listings++;
      const label = title;
      await sleep(ORCA_MS);
      onBindings?.([]);
      return [{ handle: 'term-1', title: label, agent: 'claude', lastOutputAt: Date.now(), state: 'idle' }];
    },
  };
  const { get, orcaListings } = await serve(t, {
    roots,
    orca: { listings: () => listings, client: orcaClient },
    running: async () => { await sleep(PROCESS_MS); return new Set(); },
  });
  const first = await get('/api/threads');
  assert.equal(first.data.find(r => r.handle === 'term-1')?.title, 'first');
  title = 'second';
  await sleep(SNAPSHOT_MS + 20);
  const stale = await get('/api/threads');
  assert.ok(stale.ms < AFTER_PAUSE_BOUND_MS, `stale answer took ${stale.ms} ms`);
  assert.equal(stale.data.find(r => r.handle === 'term-1')?.title, 'first', 'serves kept listing while refresh runs');
  for (let i = 0; i < 50; i++) {
    await sleep(50);
    const next = await get('/api/threads');
    if (next.data.find(r => r.handle === 'term-1')?.title === 'second') {
      assert.ok(orcaListings() >= 2);
      return;
    }
  }
  assert.fail('next read never received the refreshed listing');
});
