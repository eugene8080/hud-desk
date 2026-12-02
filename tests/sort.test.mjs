// The list orders (app/src/sort.ts, 2026-12-02): Messaging 'Unread first' and Coding 'Agent activity'. Pure
// functions on invented sessions; the bridge side of Agent activity is in tests/activity.test.mjs, the glasses
// and the phone in tests/ui.test.mjs and tests/reader-card.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { exports: i18n } = loadI18n();
const sort = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/sort.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: sort, require: () => i18n });

const NOW = Date.UTC(2026, 11, 2, 10);
// One session per class, in the bridge's Recent order (newest output first). unread: its glasses mark is '/'.
const row = (handle, extra) => ({ handle, state: 'idle', lastOutputAt: NOW, unread: false, ...extra });
const order = (rows, sortId = 'activity') => Array.from(sort.codingOrder(rows, sortId, t => t.unread), t => t.handle);

test('Agent activity: needs you, then finished and unread, then working, then the rest by last output', () => {
  const rows = [
    row('rest-new', { lastOutputAt: NOW - 1_000 }),
    row('working', { state: 'busy', lastOutputAt: NOW - 2_000 }),
    row('finished-read', { lastOutputAt: NOW - 3_000, finishedAt: NOW - 60_000 }),
    row('finished', { lastOutputAt: NOW - 4_000, unread: true, finishedAt: NOW - 120_000 }),
    // A permission prompt: Orca's 'blocked' (the row's state is 'unknown', its mark '?').
    row('asks', { state: 'unknown', lastOutputAt: NOW - 5_000, needsYouAt: NOW - 30_000 }),
    row('rest-old', { lastOutputAt: NOW - 6_000 }),
  ];
  assert.deepEqual(order(rows), ['asks', 'finished', 'working', 'rest-new', 'finished-read', 'rest-old']);
  // Recent is the bridge's order as it came, and neither order changes the input.
  const before = rows.map(t => t.handle);
  assert.deepEqual(order(rows, 'recent'), before);
  assert.deepEqual(rows.map(t => t.handle), before);
  assert.notEqual(sort.codingOrder(rows, 'recent', () => false), rows, 'a new array');
  assert.deepEqual(rows.map(t => sort.activityClass(t, t.unread)), [4, 3, 4, 2, 1, 4]);
});

test('Agent activity for each status mix: class times first, then last output, then the Recent order', () => {
  // Two sessions need you: the newer question first, whatever their output times.
  assert.deepEqual(order([
    row('asked-early', { lastOutputAt: NOW - 1_000, needsYouAt: NOW - 600_000 }),
    row('asked-late', { lastOutputAt: NOW - 9_000, needsYouAt: NOW - 60_000 }),
  ]), ['asked-late', 'asked-early']);
  // A session that needs you and finished a turn (a question after a turn) is in 'needs you'.
  assert.deepEqual(order([
    row('finished', { unread: true, finishedAt: NOW - 1_000 }),
    row('both', { unread: true, needsYouAt: NOW - 5_000, finishedAt: NOW - 6_000 }),
  ]), ['both', 'finished']);
  // Two unread finished sessions: the newer finish first.
  assert.deepEqual(order([
    row('done-early', { unread: true, lastOutputAt: NOW - 1_000, finishedAt: NOW - 900_000 }),
    row('done-late', { unread: true, lastOutputAt: NOW - 2_000, finishedAt: NOW - 100_000 }),
  ]), ['done-late', 'done-early']);
  // Working sessions: by last output.
  assert.deepEqual(order([
    row('busy-old', { state: 'busy', lastOutputAt: NOW - 5_000 }),
    row('busy-new', { state: 'busy', lastOutputAt: NOW - 1_000 }),
  ]), ['busy-new', 'busy-old']);
  // Nothing needs you, finished or works (plain CLI, Hermes, an older bridge): exactly the Recent order,
  // equal times included (the sort is stable).
  const quiet = ['a', 'b', 'c', 'd'].map((handle, i) => row(handle, { lastOutputAt: i < 2 ? NOW : NOW - i }));
  assert.deepEqual(order(quiet), ['a', 'b', 'c', 'd']);
  // No times at all, or values that are not numbers, count as none.
  assert.deepEqual(order([
    row('no-time', { lastOutputAt: undefined }),
    row('bad', { needsYouAt: 'soon', finishedAt: Number.NaN, unread: true, lastOutputAt: NOW - 1 }),
    row('later', { lastOutputAt: NOW }),
  ]), ['later', 'bad', 'no-time']);
  // An unread session without finishedAt (Orca's bell from an older turn, or no hook status) is the rest.
  assert.equal(sort.activityClass(row('x', { unread: true }), true), sort.ACTIVITY_REST);
});

test('saved values and capabilities: anything unknown is Recent; offered only with the bridge field', () => {
  assert.deepEqual(['activity', 'recent', 'unread', '', null, 'Activity'].map(sort.parseCodingSort),
    ['activity', 'recent', 'recent', 'recent', 'recent', 'recent']);
  assert.deepEqual(['unread', 'recent', 'activity', undefined].map(sort.parseChatSort), ['unread', 'recent', 'recent', 'recent']);
  assert.equal(sort.codingSortOffered(['recent', 'activity']), true);
  assert.equal(sort.codingSortOffered(undefined), false);
  assert.equal(sort.codingSortOffered('activity'), false);
  assert.equal(sort.chatSortOffered(['recent', 'unread']), true);
  assert.equal(sort.chatSortOffered(['recent']), false);
  assert.deepEqual([sort.nextSort(sort.CODING_SORTS, 'recent'), sort.nextSort(sort.CODING_SORTS, 'activity')], ['activity', 'recent']);
});
