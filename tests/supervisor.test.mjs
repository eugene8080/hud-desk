// The supervisor (scripts/start.mjs) restarts a crashed bridge, records each crash and stops cleanly
// (2026-12-02). Every test runs tests/fixtures/supervisor/fake-server.mjs, never the real bridge, and never
// touches port 8787: the port check is replaced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  describeExit, formatDuration, localIso, processAlive, pruneReports, reportFlags, scrub, superviseBridge,
} from '../scripts/start.mjs';
import { leaveOnStop } from '../bridge/lifecycle.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const fakeServer = fileURLToPath(new URL('./fixtures/supervisor/fake-server.mjs', import.meta.url));
const wrapper = fileURLToPath(new URL('./fixtures/supervisor/run-supervisor.mjs', import.meta.url));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, what, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await sleep(20);
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** A supervisor around the fake server with millisecond timings; output and events collected. */
function harness(t, plan, { onEvent, ...options } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hud-desk-supervisor-'));
  const events = [];
  const out = [];
  const err = [];
  const crashLog = join(dir, 'bridge-crashes.log');
  const reportDir = join(dir, 'reports');
  const supervisor = superviseBridge({
    root,
    script: fakeServer,
    env: { ...process.env, FAKE_SERVER_PLAN: JSON.stringify(plan), FAKE_SERVER_COUNTER: join(dir, 'runs') },
    port: 1, // never bound: the port check below is a stub and the fake server opens no port
    crashLog,
    reportDir,
    backoffMs: [20, 40, 60],
    resetAfterMs: 5000,
    cap: { failures: 100, windowMs: 60000 },
    stopGraceMs: 3000,
    settleMs: 0,
    portFree: async () => true,
    // A clock that stands still: every run's uptime is 0 and every failure falls in the cap's window, whatever
    // the PC's load (a child's start alone took > 600 ms in a loaded full run). A test that needs a long run
    // passes its own clock and moves it.
    now: () => 0,
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    // A test's own onEvent sees each event after it is recorded.
    onEvent: (event) => { events.push(event); onEvent?.(event); },
    ...options,
  });
  t.after(async () => {
    await supervisor.stop('test cleanup');
    rmSync(dir, { recursive: true, force: true });
  });
  const crashLines = () => (existsSync(crashLog) ? readFileSync(crashLog, 'utf8').trim().split('\n').filter(Boolean) : []);
  const grandchild = () => {
    const line = out.find((entry) => /grandchild=\d+/.test(entry));
    return line ? Number(line.match(/grandchild=(\d+)/)[1]) : 0;
  };
  return { supervisor, events, out, err, crashLog, reportDir, crashLines, grandchild, dir };
}

const ofType = (events, type) => events.filter((event) => event.type === type);

test('exit description gives decimal and hex, names fast fail and signals', () => {
  assert.equal(describeExit(3221226505, null), 'code=3221226505 (0xC0000409 fast fail: abort() or a failed check) signal=-');
  assert.equal(describeExit(-1073740791, null), 'code=-1073740791 (0xC0000409 fast fail: abort() or a failed check) signal=-');
  assert.equal(describeExit(1, null), 'code=1 (0x1) signal=-');
  assert.equal(describeExit(null, 'SIGKILL'), 'code=- signal=SIGKILL (9, 0x9)');
  assert.equal(formatDuration(2000), '2s');
  assert.equal(formatDuration(7060), '7.1s');
  assert.equal(formatDuration(30), '30ms');
  assert.match(localIso(new Date()), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}[+-]\d\d:\d\d$/);
  assert.equal(scrub('url ?token=abc123 again token=def&x'), 'url ?token=*** again token=***');
});

test('report options: only those this Node knows, the directory last', () => {
  const all = new Set(['--report-on-fatalerror', '--report-uncaught-exception', '--report-exclude-env',
    '--report-exclude-network', '--report-directory']);
  assert.deepEqual(reportFlags('/r', all), ['--report-on-fatalerror', '--report-uncaught-exception',
    '--report-exclude-env', '--report-exclude-network', '--report-directory=/r']);
  // An older Node without the two exclude options: they are left out instead of breaking the start.
  const older = new Set(['--report-on-fatalerror', '--report-uncaught-exception', '--report-directory']);
  assert.deepEqual(reportFlags('/r', older), ['--report-on-fatalerror', '--report-uncaught-exception', '--report-directory=/r']);
  // This Node (the one that runs the bridge) has the three the brief asks for.
  const here = reportFlags('/r');
  for (const flag of ['--report-on-fatalerror', '--report-uncaught-exception', '--report-directory=/r']) assert.ok(here.includes(flag), flag);
});

test('report folder keeps the newest ten reports and leaves other files', t => {
  const dir = mkdtempSync(join(tmpdir(), 'hud-desk-reports-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (let index = 0; index < 13; index += 1) {
    const file = join(dir, `report.2026120${index % 10}.0000${index}.json`);
    writeFileSync(file, '{}');
    const time = new Date(Date.UTC(2026, 11, 1, 0, index));
    utimesSync(file, time, time);
  }
  writeFileSync(join(dir, 'notes.txt'), 'kept');
  const removed = pruneReports(dir);
  assert.equal(removed.length, 3);
  const left = readdirSync(dir);
  assert.equal(left.filter((name) => name.startsWith('report.')).length, 10);
  assert.ok(left.includes('notes.txt'));
  for (const index of [0, 1, 2]) assert.ok(!left.includes(`report.2026120${index}.0000${index}.json`));
});

test('a crashing bridge restarts with 20, 40, 60, 60 ms and the supervisor gives up past the cap', { timeout: 20000 }, async t => {
  const h = harness(t, [{ exitAfterMs: 0, code: 3 }], { cap: { failures: 4, windowMs: 60000 } });
  assert.equal(await h.supervisor.done, 1);
  const crashes = ofType(h.events, 'crash');
  assert.deepEqual(crashes.map((event) => event.delayMs), [20, 40, 60, 60, null]);
  assert.deepEqual(crashes.map((event) => event.restart), [1, 2, 3, 4, null]);
  assert.equal(ofType(h.events, 'start').length, 5);
  assert.equal(ofType(h.events, 'give-up').length, 1);
  const lines = h.crashLines();
  assert.equal(lines.length, 6, lines.join('\n'));
  assert.match(lines[0], /bridge exited code=3 \(0x3\) signal=- uptime=\d+\.\ds restart=1 next=restart in 20ms tail=/);
  assert.match(lines[4], /restart=- next=give up \(more than 4 failures within 60s\)/);
  assert.match(lines[5], /supervisor gave up: the bridge failed 5 times within 60s\. The bridge stays down/);
  assert.ok(h.err.some((line) => line.includes('supervisor gave up')));
});

test('a run longer than the reset time starts the backoff again at the first step', { timeout: 20000 }, async t => {
  // Uptime on a clock the test moves (superviseBridge's `now`), not the wall clock (2026-12-04, task flaky-tests):
  // in a loaded full run Node took > 600 ms just to start a "quick" child, so its uptime passed the reset time and
  // the delays were [20, 20, 20, 40]. The clock stands still except while the third run is up: it moves 900 ms
  // between that run's start (stamped before the spawn, which emits 'start') and its exit (stamped at 'exit').
  let clock = 0;
  const plan = [
    { exitAfterMs: 0, code: 3 },
    { exitAfterMs: 0, code: 3 },
    { exitAfterMs: 0, code: 3 }, // up 900 ms on the test clock: longer than resetAfterMs
    { exitAfterMs: 0, code: 3 },
    {}, // runs until stopped
  ];
  const h = harness(t, plan, {
    resetAfterMs: 600,
    now: () => clock,
    onEvent: (event) => { if (event.type === 'start' && event.restart === 2) clock += 900; },
  });
  await waitFor(() => ofType(h.events, 'start').length === 5, 'the fifth start');
  assert.deepEqual(ofType(h.events, 'crash').map((event) => event.uptimeMs), [0, 0, 900, 0]);
  assert.deepEqual(ofType(h.events, 'crash').map((event) => event.delayMs), [20, 40, 20, 40]);
  assert.equal(await h.supervisor.stop('test'), 0);
  assert.equal(ofType(h.events, 'crash').length, 4, 'a stop is not a crash');
});

test('a port still in use is waited for inside the same cap, then the bridge starts', { timeout: 20000 }, async t => {
  const answers = [true, false, false, true];
  const h = harness(t, [{ exitAfterMs: 0, code: 3 }, {}], { portFree: async () => answers.shift() ?? true });
  await waitFor(() => ofType(h.events, 'start').length === 2, 'the restart after the port is free');
  assert.deepEqual(h.events.map((event) => event.type), ['start', 'crash', 'port-busy', 'port-busy', 'start']);
  assert.deepEqual(ofType(h.events, 'port-busy').map((event) => event.delayMs), [40, 60]);
  assert.equal(ofType(h.events, 'start')[1].restart, 1);
  const lines = h.crashLines();
  assert.match(lines[1], /port 127\.0\.0\.1:1 still in use before restart 1; waiting 40ms$/);
});

test('a port that stays in use ends in giving up, not a loop', { timeout: 20000 }, async t => {
  let calls = 0;
  const h = harness(t, [{ exitAfterMs: 0, code: 3 }], {
    cap: { failures: 2, windowMs: 60000 },
    portFree: async () => (calls++ === 0), // free for the first start only
  });
  assert.equal(await h.supervisor.done, 1);
  assert.equal(ofType(h.events, 'start').length, 1);
  assert.match(h.crashLines().at(-1), /supervisor gave up: port 127\.0\.0\.1:1 stayed in use/);
});

test('a busy port at the first start stops the supervisor at once', { timeout: 10000 }, async t => {
  const h = harness(t, [{}], { portFree: async () => false });
  assert.equal(await h.supervisor.done, 1);
  assert.equal(ofType(h.events, 'start').length, 0);
  assert.ok(h.err.some((line) => /already in use; not starting a second bridge/.test(line)));
});

test('the crash line keeps the last 20 output lines with tokens hidden; stderr stays stderr', { timeout: 20000 }, async t => {
  const lines = Array.from({ length: 25 }, (_, index) => `out ${index + 1}`);
  lines.push('pair with http://127.0.0.1:1/?token=SECRET-123 or token=OTHER-456');
  const plan = [{ lines, errors: ['err-line'], execArgv: true, exitAfterMs: 100, code: 7 }, {}];
  const h = harness(t, plan);
  await waitFor(() => ofType(h.events, 'start').length === 2, 'the restart');
  const [crash] = ofType(h.events, 'crash');
  assert.equal(crash.code, 7);
  assert.equal(crash.tail.length, 20);
  const [line] = h.crashLines();
  assert.match(line, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}[+-]\d\d:\d\d bridge exited code=7 \(0x7\) signal=- uptime=\d+\.\ds restart=1 next=restart in 20ms tail=\[/);
  const tail = JSON.parse(line.slice(line.indexOf(' tail=') + 6));
  assert.deepEqual(tail, crash.tail);
  assert.ok(tail.includes('pair with http://127.0.0.1:1/?token=*** or token=***'));
  const execLine = tail.find((entry) => entry.startsWith('execArgv='));
  assert.ok(execLine, 'execArgv line in the tail');
  const execArgv = JSON.parse(execLine.slice('execArgv='.length));
  for (const flag of ['--report-on-fatalerror', '--report-uncaught-exception', `--report-directory=${h.reportDir}`]) {
    assert.ok(execArgv.includes(flag), `${flag} in ${execArgv}`);
  }
  const everything = [readFileSync(h.crashLog, 'utf8'), ...h.out, ...h.err].join('\n');
  assert.ok(!everything.includes('SECRET-123') && !everything.includes('OTHER-456'), 'no token in any output');
  assert.ok(h.err.includes('[bridge] err-line'), 'stderr line on stderr');
  assert.ok(!h.out.includes('[bridge] err-line'), 'stderr line not on stdout');
  assert.ok(h.out.includes('[bridge] out 25'), 'stdout line on stdout');
});

test('a stop request ends the bridge without a restart and its child process goes too', { timeout: 20000 }, async t => {
  const h = harness(t, [{ grandchild: true }]);
  const grandchild = await waitFor(h.grandchild, 'the grandchild pid');
  const server = h.supervisor.child.pid;
  assert.equal(await h.supervisor.stop('SIGTERM'), 0);
  await waitFor(() => !processAlive(grandchild), 'the grandchild to end', 5000);
  await waitFor(() => !processAlive(server), 'the server to end', 5000);
  await sleep(200); // a wrongly scheduled restart would start within the first backoff step (20 ms)
  assert.equal(ofType(h.events, 'crash').length, 0);
  assert.equal(ofType(h.events, 'start').length, 1);
  assert.deepEqual(h.crashLines(), []);
});

test('a bridge that ignores the stop request is killed with its whole process tree', { timeout: 20000 }, async t => {
  const h = harness(t, [{ grandchild: true, ignoreStop: true }], { stopGraceMs: 300 });
  const grandchild = await waitFor(h.grandchild, 'the grandchild pid');
  const server = h.supervisor.child.pid;
  assert.equal(await h.supervisor.stop('SIGTERM'), 0);
  assert.ok(h.err.some((line) => /did not stop within 300ms; killing its process tree/.test(line)));
  await waitFor(() => !processAlive(server), 'the server to end', 5000);
  await waitFor(() => !processAlive(grandchild), 'the grandchild to end', 5000);
  assert.equal(ofType(h.events, 'crash').length, 0);
});

/** The supervisor in its own process (runSupervisor), around the fake server. */
function separateSupervisor(t, plan, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hud-desk-supervisor-'));
  mkdirSync(join(dir, 'reports'));
  const json = JSON.stringify({
    root, script: fakeServer, port: 1, crashLog: join(dir, 'bridge-crashes.log'), reportDir: join(dir, 'reports'),
    backoffMs: [20], settleMs: 0, stopGraceMs: 3000, ...options,
  });
  const proc = spawn(process.execPath, [wrapper, json], {
    env: { ...process.env, FAKE_SERVER_PLAN: JSON.stringify(plan), FAKE_SERVER_COUNTER: join(dir, 'runs') },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let output = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => { output += chunk; });
  proc.stderr.on('data', () => {});
  const exited = new Promise((resolve) => proc.once('exit', (code, signal) => resolve({ code, signal })));
  t.after(async () => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL');
    await exited;
    rmSync(dir, { recursive: true, force: true });
  });
  const events = () => output.split(/\r?\n/).filter((line) => line.startsWith('EVENT ')).map((line) => JSON.parse(line.slice(6)));
  const pid = (pattern) => { const match = output.match(pattern); return match ? Number(match[1]) : 0; };
  return { proc, exited, events, pid, crashLog: join(dir, 'bridge-crashes.log') };
}

test('a supervisor killed outright leaves no server or grandchild behind (taskkill /F, Stop-Process)', { timeout: 20000 }, async t => {
  const s = separateSupervisor(t, [{ grandchild: true }]);
  const grandchild = await waitFor(() => s.pid(/grandchild=(\d+)/), 'the grandchild pid');
  const server = s.events().find((event) => event.type === 'start').pid;
  assert.ok(processAlive(server) && processAlive(grandchild), 'both run before the kill');
  s.proc.kill('SIGKILL'); // TerminateProcess on Windows: no handler of the supervisor runs
  await s.exited;
  // The server sees its IPC channel close, leaves through process.exit, and its 'exit' handler stops the child.
  await waitFor(() => !processAlive(server), 'the server to leave', 8000);
  await waitFor(() => !processAlive(grandchild), 'the grandchild to end', 5000);
});

test('the supervisor stops, without a restart, when the startup script that launched it exits', { timeout: 20000 }, async t => {
  const parent = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
  t.after(() => { if (parent.exitCode === null) parent.kill('SIGKILL'); });
  const s = separateSupervisor(t, [{ grandchild: true }], { parentPid: parent.pid, parentPollMs: 100 });
  const grandchild = await waitFor(() => s.pid(/grandchild=(\d+)/), 'the grandchild pid');
  const server = s.events().find((event) => event.type === 'start').pid;
  parent.kill('SIGKILL');
  const { code } = await s.exited;
  assert.equal(code, 0);
  assert.ok(s.events().some((event) => event.type === 'stopped' && event.reason === 'startup script exited'));
  assert.equal(s.events().filter((event) => event.type === 'crash').length, 0);
  await waitFor(() => !processAlive(server), 'the server to end', 5000);
  await waitFor(() => !processAlive(grandchild), 'the grandchild to end', 5000);
  assert.ok(!existsSync(s.crashLog));
});

test('SIGTERM to the supervisor stops everything with exit 0 and no restart', { timeout: 20000, skip: process.platform === 'win32' && 'Windows has no SIGTERM delivery (kill() is TerminateProcess); the killed-outright and parent-exit tests cover it' }, async t => {
  const s = separateSupervisor(t, [{ grandchild: true }]);
  const grandchild = await waitFor(() => s.pid(/grandchild=(\d+)/), 'the grandchild pid');
  const server = s.events().find((event) => event.type === 'start').pid;
  s.proc.kill('SIGTERM');
  const { code } = await s.exited;
  assert.equal(code, 0);
  assert.equal(s.events().filter((event) => event.type === 'crash').length, 0);
  await waitFor(() => !processAlive(server), 'the server to end', 5000);
  await waitFor(() => !processAlive(grandchild), 'the grandchild to end', 5000);
});

test('the server leaves through process.exit on a shutdown message, a lost channel or a stop signal', () => {
  const stub = () => {
    const handlers = {};
    const exits = [];
    return {
      handlers, exits,
      send() {},
      on(name, handler) { (handlers[name] ??= []).push(handler); },
      exit(code) { exits.push(code); },
      emit(name, ...args) { for (const handler of handlers[name] ?? []) handler(...args); },
    };
  };
  for (const [name, arg] of [['message', { type: 'shutdown' }], ['disconnect'], ['SIGTERM'], ['SIGINT']]) {
    const proc = stub();
    const notes = [];
    leaveOnStop(proc, (note) => notes.push(note));
    proc.emit(name, arg);
    proc.emit(name, arg); // a second request does nothing more
    assert.deepEqual(proc.exits, [0], name);
    assert.equal(notes.length, name === 'disconnect' ? 0 : 1, name);
  }
  const unrelated = stub();
  leaveOnStop(unrelated, () => {});
  unrelated.emit('message', { type: 'other' });
  assert.deepEqual(unrelated.exits, []);
  // Without an IPC channel (node bridge/server.mjs by hand) only the signals are wired.
  const alone = stub();
  delete alone.send;
  leaveOnStop(alone, () => {});
  assert.equal(alone.handlers.disconnect, undefined);
  assert.ok(alone.handlers.SIGTERM);
});
