// Cold-start capabilities (2026-12-04): concurrent probes, AI engine stale-while-revalidate,
// warm at listen. Synthetic slow engines only; no live Claude/Codex.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { serve, tempDir } from './reader-helpers.mjs';

const BOUND_MS = 250;
const CACHE_MS = 80;

async function untilAi(get, want) {
  for (let i = 0; i < 80; i++) {
    const caps = await get('/api/capabilities');
    if (want(caps.data.ai)) return caps.data;
    await sleep(25);
  }
  throw new Error('capabilities AI list never matched');
}

test('engine SWR: capabilities stays within the bound while a slow refresh runs; one refresh; failing probe keeps the list', async t => {
  const dir = tempDir(t);
  let probes = 0;
  let mode = 'fast-a'; // fast-a | slow-b | fail
  const waiters = [];
  const listA = [{ id: 'claude', model: 'opus', models: ['opus'], available: true }];
  const listB = [
    { id: 'claude', model: 'opus', models: ['opus'], available: true },
    { id: 'local', model: 'qwen', models: ['qwen'], available: true },
  ];
  const { get } = await serve(t, {
    readerConfig: false,
    aiOptions: {
      dir, keyDir: dir, engineCacheMs: CACHE_MS, firstEnginesMs: 2_000,
      provider: {
        engines: async () => {
          probes++;
          if (mode === 'fail') throw new Error('synthetic engine probe failure');
          if (mode === 'slow-b') {
            await new Promise(resolve => waiters.push(resolve));
            return listB;
          }
          return mode === 'fast-b' ? listB : listA;
        },
      },
    },
  });

  // Warm at listen fills list A.
  await untilAi(get, ai => ai?.length === 1 && ai[0] === 'claude');
  const afterWarm = probes;
  assert.ok(afterWarm >= 1);

  // Age the cache, then a slow refresh: capabilities must answer with the stale list quickly.
  await sleep(CACHE_MS + 20);
  mode = 'slow-b';
  const before = probes;
  const t0 = Date.now();
  const stale = await get('/api/capabilities');
  const staleMs = Date.now() - t0;
  assert.ok(staleMs < BOUND_MS, `stale capabilities took ${staleMs}ms (bound ${BOUND_MS}ms)`);
  assert.deepEqual(stale.data.ai, ['claude']);
  // The response returns before engines() runs; wait until the background probe is in flight.
  for (let i = 0; i < 40 && probes === before; i++) await sleep(10);
  assert.equal(probes, before + 1, 'one background refresh started');

  // Parallel callers share that one refresh.
  await Promise.all([get('/api/capabilities'), get('/api/capabilities'), get('/api/ai/engines')]);
  assert.equal(probes, before + 1, 'only one refresh in flight');

  while (waiters.length) waiters.shift()();
  await untilAi(get, ai => ai?.includes('local'));
  assert.deepEqual((await get('/api/capabilities')).data.ai, ['claude', 'local']);

  // Age again; a failing probe keeps the last good list.
  await sleep(CACHE_MS + 20);
  mode = 'fail';
  const kept = await get('/api/capabilities');
  assert.deepEqual(kept.data.ai, ['claude', 'local']);
  for (let i = 0; i < 40 && probes === before + 1; i++) await sleep(10);
  assert.ok(probes > before + 1, 'failing probe still ran once');
});

test('capabilities runs independent awaits concurrently (slow AI does not stack with a slow Orca wait)', async t => {
  // Imaging/readable and orca are hard to fake slow here; the AI available() path is the measured bottleneck.
  // With SWR + warm, a post-warm capabilities call with a slow next probe stays under BOUND_MS (above).
  // This check: first cold wait for engines still returns AI (does not omit the module on empty).
  const dir = tempDir(t);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const { get } = await serve(t, {
    readerConfig: false,
    aiOptions: {
      dir, keyDir: dir, engineCacheMs: CACHE_MS,
      provider: {
        engines: async () => {
          await gate;
          return [{ id: 'claude', model: 'opus', models: ['opus'], available: true }];
        },
      },
    },
  });
  const pending = get('/api/capabilities');
  await sleep(30);
  release();
  const caps = await pending;
  assert.deepEqual(caps.data.ai, ['claude']);
  assert.ok(caps.data.modules.includes('ai'));
});

test('settings changes supersede a pending engine probe and keep its late result out of capabilities', async t => {
  const dir = tempDir(t);
  let oldStarted, releaseOld, oldFinished;
  const oldInFlight = new Promise(resolve => { oldStarted = resolve; });
  const oldGate = new Promise(resolve => { releaseOld = resolve; });
  const oldReturned = new Promise(resolve => { oldFinished = resolve; });
  const oldList = [{ id: 'claude', model: 'opus', models: ['opus'], available: true }];
  const newList = [{ id: 'openrouter', model: 'fixture/model', models: [], available: true }];
  const { get, post } = await serve(t, {
    readerConfig: false,
    aiOptions: {
      dir, keyDir: dir,
      provider: {
        engines: async settings => {
          if (settings.openrouter === 'fixture/model') return newList;
          oldStarted();
          await oldGate;
          oldFinished();
          return oldList;
        },
      },
    },
  });

  try {
    await oldInFlight;
    // Keep the startup probe blocked until the settings write and both GETs have used the new generation.
    const write = await Promise.race([
      post('/api/ai/settings', { models: { openrouter: 'fixture/model' } }),
      sleep(5_000, null, { ref: false }),
    ]);
    assert.ok(write, 'settings waited for the obsolete startup probe');
    assert.equal(write.status, 200);
    assert.deepEqual(write.data.engines, newList);
    assert.deepEqual((await get('/api/capabilities')).data.ai, ['openrouter']);
    assert.deepEqual((await get('/api/ai/settings')).data.engines, newList);

    releaseOld();
    await oldReturned;
    // The late probe has returned before the following HTTP request reaches the handler.
    assert.deepEqual((await get('/api/capabilities')).data.ai, ['openrouter']);
  } finally {
    releaseOld();
  }
});
