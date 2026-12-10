import assert from 'node:assert/strict';
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readTranscript, transcriptFileRevision } from '../bridge/conversation.mjs';
import { createWatch } from '../bridge/watch.mjs';

const HANDLE = 'fixture-thread';
const TEXT = ['/ Check paging', '> Earlier line', '> Anchor line', '> Latest line'].join('\n');
const row = { handle: HANDLE, title: 'Fixture thread', state: 'idle' };

function fixture(options = {}) {
  let time = 0;
  let text = TEXT;
  let revision = 'first output';
  const calls = { list: 0, thread: 0, history: 0 };
  const coding = {
    'GET /api/threads': async () => { calls.list++; return [row]; },
    'GET /api/thread': async () => { calls.thread++; return { text, menu: null }; },
    'GET /api/history': async () => { calls.history++; return { text }; },
    'GET /api/replies': () => ['Continue'],
    ...options.coding,
  };
  const watch = createWatch({ coding, now: () => time, threadRevision: options.revision ?? (() => revision) });
  return {
    page(before, timing) {
      const query = new URLSearchParams({ h: HANDLE, n: '2' });
      if (before !== undefined) query.set('before', before);
      return watch['GET /api/watch/coding/thread'](query, undefined, timing);
    },
    change(next, nextRevision) { text = next; revision = nextRevision; },
    advance(ms) { time += ms; },
    calls,
  };
}

test('watch starts the listing, screen, and history before any has finished', async () => {
  const started = [];
  const held = Promise.withResolvers();
  const hold = (kind, value) => async () => {
    started.push(kind);
    await held.promise;
    return value;
  };
  const { page } = fixture({ coding: {
    'GET /api/threads': hold('list', [row]),
    'GET /api/thread': hold('screen', { text: TEXT }),
    'GET /api/history': hold('history', { text: TEXT }),
  } });
  const reading = page();
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(started.sort(), ['history', 'list', 'screen']);
  } finally { held.resolve(); }
  assert.deepEqual((await reading).lines, ['Anchor line', 'Latest line']);
});

test('older pages reuse the conversation and newest pages read the screen again', async () => {
  const f = fixture();
  const newest = await f.page();
  const timings = {};
  const older = await f.page(newest.older, timings);
  assert.deepEqual(older, { h: HANDLE, t: row.title, s: 'idle', lines: ['Check paging', 'Earlier line'],
    who: 'UA', join: '--', older: null, menu: null, replies: ['Continue'] });
  assert.equal(timings.cache, 1);
  assert.deepEqual(f.calls, { list: 1, thread: 1, history: 1 });

  // Even a producer whose revision has not changed must get a new screen read
  // when the watch opens or refreshes the newest page.
  f.change(TEXT + '\n> New output', 'first output');
  assert.deepEqual((await f.page()).lines, ['Latest line', 'New output']);
  assert.deepEqual(f.calls, { list: 2, thread: 2, history: 2 });
});

test('an older page refreshes the cache lifetime on the injected clock', async () => {
  const f = fixture();
  const { older } = await f.page();
  f.advance(59_999);
  await f.page(older);
  f.advance(59_999);
  await f.page(older);
  assert.equal(f.calls.thread, 1);
  f.advance(60_000);
  await f.page(older);
  assert.deepEqual(f.calls, { list: 2, thread: 2, history: 2 });
});

test('a clear or restart makes older pages try the fresh conversation', async () => {
  for (const change of ['clear', 'restart']) {
    const f = fixture();
    const { older } = await f.page();
    // A changed incarnation must trigger a read even when the anchor survives.
    f.change(change === 'restart' ? TEXT + '\n> New output' : '> Cleared', change);
    if (change === 'clear') {
      await assert.rejects(f.page(older), { code: 'cursor-expired', status: 409 });
    } else {
      assert.deepEqual((await f.page(older)).lines, ['Check paging', 'Earlier line']);
    }
    assert.deepEqual(f.calls, { list: 2, thread: 2, history: 2 });
  }
});

test('an absent cached anchor is checked against a fresh read before returning 409', async () => {
  const f = fixture();
  const { older } = await f.page();
  f.change('> Different snapshot', 'first output');
  await f.page(); // Replace the remembered entries without an observable revision change.
  f.change(TEXT, 'first output');
  assert.deepEqual((await f.page(older)).lines, ['Check paging', 'Earlier line']);
  assert.equal(f.calls.thread, 3);
});

test('a same-length saved history rewrite invalidates older pages and the transcript reader', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'watch-speed-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'history.jsonl');
  const binding = { id: 'fixture-id', provider: 'codex', cwd: directory };
  const write = (text, time) => {
    const records = [{ type: 'session_meta', payload: binding },
      ...text.split('\n').map(line => ({ type: 'response_item', payload: {
        type: 'message', role: 'assistant', phase: 'final_answer', content: [{ type: 'output_text', text: line }],
      } }))];
    return writeFile(file, records.map(record => JSON.stringify(record)).join('\n') + '\n')
      .then(() => utimes(file, time, time));
  };
  const original = 'Earlier line\nAnchor line\nLatest line';
  await write(original, 1_700_000_000);
  const f = fixture({
    revision: () => transcriptFileRevision(file),
    coding: {
      'GET /api/thread': async () => ({ text: '', menu: null }),
      'GET /api/history': () => readTranscript(file, binding),
    },
  });
  const { older } = await f.page();
  assert.deepEqual((await f.page(older)).lines, ['Earlier line']);

  await write(original.replace('Anchor', 'Edited'), 1_700_000_002);
  await assert.rejects(f.page(older), { code: 'cursor-expired', status: 409 });
  assert.deepEqual((await f.page()).lines, ['Edited line', 'Latest line']);
});
