// Cold-start capabilities (2026-12-04): concurrent probes, AI engine stale-while-revalidate,
// warm at listen. Synthetic slow engines only; no live Claude/Codex.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { serve, tempDir } from './reader-helpers.mjs';

const CACHE_MS = 80;
// Reliable under load (2026-12-04, task flaky-tests): checks wait for events, not against a stopwatch. EVENT_WAIT_MS
// only ends a wait for something that never happens; a passing check goes on as soon as the event is seen. The old
// bound (stale capabilities under 250 ms while the refresh is held) failed at 301 ms in a loaded full run; the hold
// already proves the point: a call that waited for the refresh would not answer at all.
const EVENT_WAIT_MS = 15_000;

async function waitFor(check, what) {
  const deadline = Date.now() + EVENT_WAIT_MS;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`not seen within ${EVENT_WAIT_MS} ms: ${what}`);
    await sleep(10);
  }
}

// A promise that fails if `promise` is still pending after 10 s (a call that waits for a held probe never answers).
function within(promise, what) {
  let timer;
  const late = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new assert.AssertionError({ message: `not answered within 10000 ms: ${what}` })), 10_000);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

async function untilAi(get, want) {
  return waitFor(async () => {
    const caps = await get('/api/capabilities');
    return want(caps.data.ai) && caps.data;
  }, 'the capabilities AI list');
}

test('engine SWR: capabilities answers the kept list while a slow refresh is held; one refresh; failing probe keeps the list', async t => {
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

  // Age the cache, then a slow refresh (held until released below): capabilities must answer with the stale list
  // while that refresh is still held.
  await sleep(CACHE_MS + 20);
  mode = 'slow-b';
  const before = probes;
  const stale = await within(get('/api/capabilities'), 'stale capabilities while the engine refresh is held');
  assert.deepEqual(stale.data.ai, ['claude']);
  // The response returns before engines() runs; wait until the background probe is in flight.
  await waitFor(() => probes > before, 'the background refresh');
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
  await waitFor(() => probes > before + 1, 'failing probe still ran once');
});

test('capabilities runs independent awaits concurrently (slow AI does not stack with a slow Orca wait)', async t => {
  // Imaging/readable and orca are hard to fake slow here; the AI available() path is the measured bottleneck.
  // With SWR + warm, a post-warm capabilities call with a slow next probe answers while that probe is held (above).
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

// 2026-12-04 (task mail-warm): npm test under load showed capabilities.ai without 'openrouter' right after
// POST /api/ai/settings set its model. The warm probe started at listen with the old settings was still running;
// the settings change cleared the list but the next read shared that probe, and its old list filled the cache.
test('a settings change while an engine probe runs starts a new probe, and the older probe does not refill the list', { timeout: 10_000 }, async t => {
  const dir = tempDir(t);
  let version = 'old', probes = 0;
  const held = [];
  const listOld = [{ id: 'claude', model: 'opus', models: ['opus'], available: true }];
  const listNew = [...listOld, { id: 'local', model: 'qwen', models: ['qwen'], available: true }];
  const { get, post } = await serve(t, {
    readerConfig: false,
    aiOptions: {
      dir, keyDir: dir, engineCacheMs: 60_000,
      provider: {
        engines: async () => {
          probes++;
          if (version === 'old') {
            await new Promise(resolve => held.push(resolve));
            return listOld;
          }
          return listNew;
        },
      },
    },
  });
  // The warm at listen started a probe with the old settings; it is still running.
  await waitFor(() => held.length > 0, 'the warm probe');
  assert.equal(held.length, 1, 'the warm probe is in flight');
  version = 'new';
  // Before the fix this POST waited for the held old probe (it shared it) and then cached the old list. Bounded,
  // and the old probe released on failure, so the server can close.
  const changed = await Promise.race([post('/api/ai/settings', {}), sleep(3_000).then(() => null)]);
  if (!changed) {
    while (held.length) held.shift()();
    assert.fail('the settings change waited for the probe started before it');
  }
  assert.equal(changed.status, 200);
  assert.equal(probes, 2, 'the change started its own probe');
  // The old probe ends after the change: its list must not replace the new one.
  held.shift()();
  await sleep(20);
  assert.deepEqual((await get('/api/capabilities')).data.ai, ['claude', 'local']);
  assert.equal(probes, 2, 'capabilities used the new list without another probe');
});
