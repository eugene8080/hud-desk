import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLocalConfig, renameRetrying, savePublicOrigin } from '../scripts/self-host-config.mjs';

const address = 'https://pc.example.ts.net:8444';

test('Windows setup creates a minimal local config and merges only its publicOrigin', t => {
  const folder = mkdtempSync(join(tmpdir(), 'hud-desk-config-'));
  t.after(() => rmSync(folder, { force: true, recursive: true }));
  const config = join(folder, 'config.local.json');
  assert.equal(savePublicOrigin(address, config), 'created minimal config');
  assert.deepEqual(readLocalConfig(config), { publicOrigin: address });

  const existing = { mail: { enabled: true, account: 'fixture' }, beeper: { enabled: true }, extra: ['preserved', {}] };
  writeFileSync(config, JSON.stringify(existing));
  assert.equal(savePublicOrigin(address, config), 'merged publicOrigin');
  assert.deepEqual(readLocalConfig(config), { ...existing, publicOrigin: address });

  writeFileSync(config, JSON.stringify({ ...existing, publicOrigin: address }));
  const before = readFileSync(config, 'utf8');
  assert.equal(savePublicOrigin(address, config), 'already set');
  assert.equal(readFileSync(config, 'utf8'), before);
  writeFileSync(config, '{invalid JSON');
  assert.throws(() => savePublicOrigin(address, config), /Fix invalid JSON/);
  assert.equal(readFileSync(config, 'utf8'), '{invalid JSON');
});

// A rename the PC refuses for a moment (2026-12-05, task flaky-tests-2: the test above once failed with EPERM in a
// full run, another process still holding the file). A stand-in rename, a clock that moves only by the pauses: no real
// file is held, no time passes.
function flakyRename(failures, code = 'EPERM') {
  const calls = [];
  const rename = (from, to) => {
    calls.push([from, to]);
    if (calls.length <= failures) throw Object.assign(new Error(`${code}: operation not permitted, rename`), { code });
    renameSync(from, to);
  };
  let clock = 0;
  const pauses = [];
  return { calls, pauses, options: { rename, platform: 'win32', now: () => clock, pause: ms => { pauses.push(ms); clock += ms; } } };
}

test('Windows setup tries a refused rename again for up to 2 s; other errors and other systems fail at once', t => {
  const folder = mkdtempSync(join(tmpdir(), 'hud-desk-config-'));
  t.after(() => rmSync(folder, { force: true, recursive: true }));
  const config = join(folder, 'config.local.json');
  writeFileSync(config, JSON.stringify({ mail: { enabled: true } }));
  // Refused twice, then done: the merge goes through and the file holds it.
  const twice = flakyRename(2);
  assert.equal(savePublicOrigin(address, config, twice.options), 'merged publicOrigin');
  assert.equal(twice.calls.length, 3);
  assert.deepEqual(twice.pauses, [10, 20]);
  assert.deepEqual(readLocalConfig(config), { mail: { enabled: true }, publicOrigin: address });
  assert.deepEqual(readdirSync(folder), ['config.local.json'], 'no pending file left behind');

  // Refused for longer than 2 s: the error stays, after pauses that add up past the budget.
  const always = flakyRename(Infinity, 'EBUSY');
  assert.throws(() => renameRetrying('a', 'b', always.options), { code: 'EBUSY' });
  const waited = always.pauses.reduce((sum, ms) => sum + ms, 0);
  assert.ok(waited > 2000 && waited <= 2200, String(waited));
  assert.ok(always.pauses.every(ms => ms <= 200), 'each pause at most 200 ms');
  // Another error, or the same refusal on macOS or Linux: the first try is the only one.
  for (const [code, platform] of [['ENOENT', 'win32'], ['EXDEV', 'win32'], ['EPERM', 'darwin'], ['EPERM', 'linux']]) {
    const once = flakyRename(Infinity, code);
    assert.throws(() => renameRetrying('a', 'b', { ...once.options, platform }), { code }, `${code} on ${platform}`);
    assert.deepEqual([once.calls.length, once.pauses], [1, []], `${code} on ${platform}`);
  }
});

test('Windows PowerShell parses setup scripts and verifies port selection and login refusal',
  { skip: process.platform !== 'win32' }, () => {
    const script = fileURLToPath(new URL('./setup-windows.test.ps1', import.meta.url));
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
      { encoding: 'utf8', windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /PowerShell parser and setup checks passed/);
  });
