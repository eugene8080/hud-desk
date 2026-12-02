import test from 'node:test';
import assert from 'node:assert/strict';
import { activityState, agentAttention, ATTENTION_WINDOW_MS, orcaReadState, reportedElapsed } from '../bridge/activity.mjs';

test('activity reports observed working/waiting and never guesses missing state', () => {
  assert.equal(activityState({ state: 'working' }), 'working');
  assert.equal(activityState({ state: 'done' }), 'waiting');
  assert.equal(activityState({ state: 'working', mainAgent: { state: 'done' } }), 'waiting');
  assert.equal(activityState({ state: 'blocked' }), 'attention');
  assert.equal(activityState(null), 'unknown');
});

test('elapsed duration comes only from the provider status line', () => {
  assert.equal(reportedElapsed(['• Working (13m 32s • esc to interrupt)'], 'codex'), 812);
  assert.equal(reportedElapsed(['• Working (1h 2m 3s • esc to interrupt)'], 'codex'), 3723);
  assert.equal(reportedElapsed(['› Please show 13m 32s', '• Waiting for input'], 'codex'), null);
  assert.equal(reportedElapsed(['• Working (13m 32s • esc to interrupt)'], 'opencode'), null);
  assert.equal(reportedElapsed([], 'codex'), null);
});

test('Orca read state passes through only the fields Orca reported', () => {
  assert.deepEqual(orcaReadState({ activity: { unread: true, sortAt: 1795780502362, title: 'x' } }), { unread: true, activityAt: 1795780502362 });
  assert.deepEqual(orcaReadState({ activity: { unread: false } }), { unread: false });
  // Older Orca versions and terminals without an agent row keep the old row shape.
  assert.deepEqual(orcaReadState({ state: 'waiting' }), {});
  assert.deepEqual(orcaReadState(undefined), {});
  assert.deepEqual(orcaReadState({ activity: { unread: 'yes', sortAt: Number.NaN } }), {});
});

// Agent activity (2026-12-02): Orca's classes 1 and 2 as times on a row, from `orca worktree ps` agent rows
// (fields as Orca 1.4 sends them: state, stateStartedAt, updatedAt, interrupted, mainAgent.outcome).
test('Agent activity: blocked or waiting = needs you, a recent finished turn = finished, on the PC clock', () => {
  const now = Date.UTC(2026, 11, 2, 10);
  const min = 60_000;
  const agent = extra => ({ stateStartedAt: now - 2 * min, updatedAt: now - 2 * min, ...extra });
  // A permission prompt and a question: needs you, since the state began.
  assert.deepEqual(agentAttention(agent({ state: 'blocked' }), now), { needsYouAt: now - 2 * min });
  assert.deepEqual(agentAttention(agent({ state: 'waiting' }), now), { needsYouAt: now - 2 * min });
  // A finished turn: success, failure, an interruption by the user, or no outcome reported.
  for (const mainAgent of [{ state: 'done', outcome: 'success' }, { state: 'done', outcome: 'failure' }, { state: 'done', outcome: 'interruption' }, undefined]) {
    assert.deepEqual(agentAttention(agent({ state: 'done', mainAgent }), now), { finishedAt: now - 2 * min }, JSON.stringify(mainAgent));
  }
  // Cancelled or superseded turns are not finished work (Orca leaves them out too).
  assert.deepEqual(agentAttention(agent({ state: 'done', mainAgent: { state: 'done', outcome: 'cancellation' } }), now), {});
  assert.deepEqual(agentAttention(agent({ state: 'done', mainAgent: { state: 'done', outcome: 'superseded' } }), now), {});
  assert.deepEqual(agentAttention(agent({ state: 'done', interrupted: true }), now), {});
  // Working: the row's state 'busy' says it; no time here.
  assert.deepEqual(agentAttention(agent({ state: 'working' }), now), {});
  // Orca's 30 minutes: a finish 30 min ago counts, 31 min ago not; a status not updated for 31 min says
  // nothing about now (a question asked an hour ago and never answered, on a terminal that went quiet).
  assert.deepEqual(agentAttention(agent({ state: 'done', stateStartedAt: now - 30 * min, updatedAt: now - 30 * min }), now), { finishedAt: now - 30 * min });
  assert.deepEqual(agentAttention(agent({ state: 'done', stateStartedAt: now - 31 * min, updatedAt: now - 20 * min }), now), {});
  assert.deepEqual(agentAttention(agent({ state: 'waiting', stateStartedAt: now - 60 * min, updatedAt: now - 31 * min }), now), {});
  assert.deepEqual(agentAttention(agent({ state: 'waiting', stateStartedAt: now - 60 * min, updatedAt: now - 1 * min }), now), { needsYouAt: now - 60 * min });
  assert.deepEqual(agentAttention(agent({ state: 'blocked', restoredUnconfirmed: true }), now), {});
  // Missing or malformed fields: nothing.
  for (const bad of [undefined, null, 'blocked', {}, { state: 'blocked' }, agent({ state: 'blocked', stateStartedAt: 'x' }), agent({ state: 'done', updatedAt: Number.NaN })]) {
    assert.deepEqual(agentAttention(bad, now), {}, JSON.stringify(bad));
  }
  assert.equal(ATTENTION_WINDOW_MS, 30 * min);
});
