// Decision logic for scripts/restart-bridge.ps1's this-session fallback (no Task Scheduler).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decideSessionFallback,
  multiSessionReason,
  parseQuserSessions,
  shouldFallbackToCurrentSession,
  startPathLabel,
} from '../scripts/bridge-restart-fallback.mjs';

const helper = fileURLToPath(new URL('../scripts/bridge-restart-fallback.mjs', import.meta.url));
const restartScript = fileURLToPath(new URL('../scripts/restart-bridge.ps1', import.meta.url));
const windows = process.platform === 'win32';
const powershell51 = windows && spawnSync('powershell.exe', ['-NoProfile', '-Command', 'exit 0'], { windowsHide: true }).status === 0;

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

test('CLI --decide-env and --decide-stdin accept JSON with quotes (no argv)', () => {
  const input = {
    healthy: false,
    bridgeDown: true,
    sessions: [
      { id: 1, state: 'Down' },
      { id: 3, state: 'Active' },
    ],
  };
  const json = JSON.stringify(input);
  const expected = decideSessionFallback(input);

  const viaEnv = spawnSync(process.execPath, [helper, '--decide-env'], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, HUD_DESK_BRIDGE_FALLBACK_JSON: json },
  });
  assert.equal(viaEnv.status, 0, viaEnv.stderr);
  assert.deepEqual(JSON.parse(viaEnv.stdout.trim()), expected);

  const viaStdin = spawnSync(process.execPath, [helper, '--decide-stdin'], {
    encoding: 'utf8',
    windowsHide: true,
    input: json,
  });
  assert.equal(viaStdin.status, 0, viaStdin.stderr);
  assert.deepEqual(JSON.parse(viaStdin.stdout.trim()), expected);
});

function runResolveUnder51(body) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    `. '${restartScript.replace(/'/g, "''")}'`,
    body,
  ].join('; ');
  return spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60000,
  });
}

test('Resolve-BridgeSessionFallback under powershell.exe 5.1: quoted JSON via env yields a this-session plan', {
  skip: !powershell51,
}, () => {
  const result = runResolveUnder51([
    "$sessions = @([pscustomobject]@{ id = 1; state = 'Down' }, [pscustomobject]@{ id = 3; state = 'Active' })",
    '$plan = Resolve-BridgeSessionFallback $false $true $sessions',
    "if (-not $plan.fallback) { throw 'expected fallback' }",
    "if ($plan.note) { throw \"unexpected note: $($plan.note)\" }",
    "if ($plan.path -notlike 'this session (the task did not start it:*') { throw \"bad path: $($plan.path)\" }",
    "if ($plan.reason -notlike '*more than one logon session*') { throw \"bad reason: $($plan.reason)\" }",
    "'ok ' + $plan.path",
  ].join('; '));
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /ok this session \(the task did not start it:/);
});

test('Resolve-BridgeSessionFallback under powershell.exe 5.1: helper exit non-zero still falls back', {
  skip: !powershell51,
}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'hud-desk-fallback-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const badHelper = join(dir, 'fail.mjs');
  writeFileSync(badHelper, "console.error('helper boom'); process.exit(3);\n");
  const result = runResolveUnder51([
    `$bad = '${badHelper.replace(/'/g, "''")}'`,
    "$sessions = @([pscustomobject]@{ id = 1; state = 'Down' }, [pscustomobject]@{ id = 3; state = 'Active' })",
    '$plan = Resolve-BridgeSessionFallback $false $true $sessions $bad',
    "if (-not $plan.fallback) { throw 'expected fallback when helper fails' }",
    "if (-not $plan.note) { throw 'expected note naming the helper failure' }",
    "if ($plan.note -notlike '*failed*' -and $plan.note -notlike '*boom*') { throw \"bad note: $($plan.note)\" }",
    "if ($plan.path -notlike 'this session (the task did not start it:*') { throw \"bad path: $($plan.path)\" }",
    "'ok-fallback-with-note'",
  ].join('; '));
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /ok-fallback-with-note/);
});
