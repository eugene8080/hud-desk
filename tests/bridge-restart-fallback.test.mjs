// Decision logic for scripts/restart-bridge.ps1's this-session fallback (no Task Scheduler).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  decideSessionFallback,
  multiSessionReason,
  parseQuserSessions,
  shouldFallbackToCurrentSession,
  startPathLabel,
} from '../scripts/bridge-restart-fallback.mjs';

const helper = fileURLToPath(new URL('../scripts/bridge-restart-fallback.mjs', import.meta.url));

const quserTwo = `
 USERNAME              SESSIONNAME        ID  STATE   IDLE TIME  LOGON TIME
>owner                 rdp-tcp#2           3  Active          .  12/5/2026 12:24 AM
 owner                                    1  Down         none  12/2/2026 8:00 AM
`;

test('parseQuserSessions keeps both sessions for the signed-in user', () => {
  const sessions = parseQuserSessions(quserTwo, 'owner');
  assert.deepEqual(sessions, [
    { user: 'owner', id: 3, state: 'Active' },
    { user: 'owner', id: 1, state: 'Down' },
  ]);
});

test('parseQuserSessions filters other accounts', () => {
  const text = `${quserTwo}\n otheruser              console             5  Active      none  12/1/2026 9:00 AM\n`;
  assert.equal(parseQuserSessions(text, 'owner').length, 2);
  assert.equal(parseQuserSessions(text, 'otheruser').length, 1);
});

test('multiSessionReason names Down and Active sessions', () => {
  const reason = multiSessionReason(parseQuserSessions(quserTwo, 'owner'));
  assert.match(reason, /more than one logon session/);
  assert.match(reason, /session 3 Active/);
  assert.match(reason, /session 1 Down/);
  assert.equal(multiSessionReason([{ id: 3, state: 'Active' }]), null);
  assert.equal(multiSessionReason([]), null);
});

test('shouldFallbackToCurrentSession only when health failed and the bridge is down', () => {
  assert.equal(shouldFallbackToCurrentSession({ healthy: false, bridgeDown: true }), true);
  assert.equal(shouldFallbackToCurrentSession({ healthy: true, bridgeDown: true }), false);
  assert.equal(shouldFallbackToCurrentSession({ healthy: false, bridgeDown: false }), false);
  assert.equal(shouldFallbackToCurrentSession({ healthy: false, bridgeDown: undefined }), false);
});

test('startPathLabel reports task or this-session reason', () => {
  assert.equal(startPathLabel({ usedFallback: false }), 'task');
  assert.equal(
    startPathLabel({ usedFallback: true, reason: 'more than one logon session (session 1 Down, session 3 Active)' }),
    'this session (the task did not start it: more than one logon session (session 1 Down, session 3 Active))',
  );
  assert.match(startPathLabel({ usedFallback: true }), /this session \(the task did not start it:/);
});

test('decideSessionFallback plans a this-session start with the multi-session reason', () => {
  const sessions = parseQuserSessions(quserTwo, 'owner');
  const plan = decideSessionFallback({ healthy: false, bridgeDown: true, sessions });
  assert.equal(plan.fallback, true);
  assert.match(plan.reason, /more than one logon session/);
  assert.match(plan.path, /^this session \(the task did not start it:/);

  const noFallback = decideSessionFallback({ healthy: false, bridgeDown: false, sessions });
  assert.equal(noFallback.fallback, false);
  assert.equal(noFallback.path, 'task');

  const single = decideSessionFallback({
    healthy: false,
    bridgeDown: true,
    sessions: [{ id: 3, state: 'Active' }],
  });
  assert.equal(single.fallback, true);
  assert.match(single.reason, /scheduled task reported start/);
});

test('CLI --decide prints the same plan as decideSessionFallback', () => {
  const input = {
    healthy: false,
    bridgeDown: true,
    sessions: parseQuserSessions(quserTwo, 'owner'),
  };
  const result = spawnSync(process.execPath, [helper, '--decide', JSON.stringify(input)], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()), decideSessionFallback(input));
});
