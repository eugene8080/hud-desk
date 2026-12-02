// scripts/restart-bridge.ps1 in dry-run mode only (2026-12-02). Every run passes an unregistered task name,
// a port the test owns and a temporary folder as the checkout: the real task and port 8787 are never touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/restart-bridge.ps1', import.meta.url));
const windows = process.platform === 'win32';
// npm run bridge:restart uses Windows PowerShell 5.1 (always present); a shortcut may use PowerShell 7.
// The no-bridge dry run runs in both when PowerShell 7 is installed; the rest in 5.1.
const shell = 'powershell.exe';
const shells = windows && spawnSync('pwsh.exe', ['-NoProfile', '-Command', 'exit 0'], { windowsHide: true }).status === 0
  ? ['powershell.exe', 'pwsh.exe'] : ['powershell.exe'];
const taskName = `HUD Desk Test ${process.pid}-${Date.now()}`;
const taskkill = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');

function dryRun(repoRoot, port, using = shell) {
  const result = spawnSync(using, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script,
    '-DryRun', '-TaskName', taskName, '-Port', String(port), '-RepoRoot', repoRoot], { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.ifError(result.error);
  return { status: result.status, text: `${result.stdout}\n${result.stderr}` };
}

async function freePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function tempCheckout(t) {
  const root = mkdtempSync(join(tmpdir(), 'hud-desk-restart-'));
  // Retries: Windows can hold a folder briefly after the last process that used it ended.
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  return root;
}

test('restart-bridge.ps1 parses in PowerShell', { skip: !windows }, () => {
  const command = `$t=$null;$e=$null;$null=[System.Management.Automation.Language.Parser]::ParseFile('${script.replace(/'/g, "''")}',[ref]$t,[ref]$e);if($e){$e;exit 1}`;
  const result = spawnSync(shell, ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

for (const using of shells) {
  test(`dry run with no bridge (${using}): not running, would start; an unregistered task stops the real run`, { skip: !windows, timeout: 90000 }, async t => {
    const { status, text } = dryRun(tempCheckout(t), await freePort(), using);
    assert.match(text, /dry run, nothing is stopped or started/);
    assert.match(text, /Bridge: not running, would start it through the task 'HUD Desk Test /);
    assert.match(text, /not registered/);
    assert.equal(status, 1);
  });
}

test('dry run refuses a port held by a process that is not this checkout\'s bridge', { skip: !windows, timeout: 90000 }, async t => {
  const foreign = createServer();
  await new Promise((resolve) => foreign.listen(0, '127.0.0.1', resolve));
  t.after(() => foreign.close());
  const { status, text } = dryRun(tempCheckout(t), foreign.address().port);
  assert.match(text, new RegExp(`held by node\\.exe ${process.pid}, which is not this checkout's bridge`));
  assert.match(text, /Refusing to stop it/);
  assert.equal(status, 1);
});

test('dry run recognises this checkout\'s supervisor and server from the pid file, and only then', { skip: !windows, timeout: 90000 }, async t => {
  const root = tempCheckout(t);
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'bridge'));
  mkdirSync(join(root, '.local'));
  // A stand-in tree with the real command-line shapes: node scripts/start.mjs -> node bridge/server.mjs.
  writeFileSync(join(root, 'scripts', 'start.mjs'), [
    "import { spawn } from 'node:child_process';",
    "const server = spawn(process.execPath, ['bridge/server.mjs'], { stdio: ['ignore', 'inherit', 'inherit'] });",
    "process.on('exit', () => server.kill());",
    'setInterval(() => {}, 1000);',
  ].join('\n'));
  writeFileSync(join(root, 'bridge', 'server.mjs'), [
    "import { createServer } from 'node:net';",
    "const server = createServer().listen(0, '127.0.0.1', () => console.log(`listening=${server.address().port} pid=${process.pid}`));",
  ].join('\n'));
  const supervisor = spawn(process.execPath, ['scripts/start.mjs'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let output = '';
  supervisor.stdout.setEncoding('utf8');
  supervisor.stdout.on('data', (chunk) => { output += chunk; });
  try {
    const deadline = Date.now() + 15000;
    while (!/listening=\d+/.test(output) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
    const listening = output.match(/listening=(\d+) pid=(\d+)/);
    assert.ok(listening, `the stand-in server did not start: ${output}`);
    const [port, serverPid] = listening.slice(1).map(Number);

    writeFileSync(join(root, '.local', 'custom.pid'), String(supervisor.pid));
    const ours = dryRun(root, port);
    assert.match(ours.text, new RegExp(`Bridge: running \\(supervisor ${supervisor.pid}, server ${serverPid}\\)`));
    assert.match(ours.text, /not registered/); // the fake task: a real run would stop before stopping anything

    // A pid file naming another process: the same listener is no longer provably ours.
    writeFileSync(join(root, '.local', 'custom.pid'), String(process.pid));
    const stale = dryRun(root, port);
    assert.match(stale.text, new RegExp(`held by node\\.exe ${serverPid}, which is not this checkout's bridge`));
    assert.equal(stale.status, 1);
  } finally {
    // Here, not in t.after: after-hooks run first-registered-first, so the folder's removal would come before
    // the kill and fail on folders the stand-in processes still use (and the run would wait on them).
    spawnSync(taskkill, ['/PID', String(supervisor.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    supervisor.stdout.destroy();
  }
});
