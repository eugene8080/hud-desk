// Supervisor: starts the bridge (bridge/server.mjs) and keeps it running. Tailscale serve publishes it to
// the tailnet; the Cloudflare quick tunnel and its watcher were removed 2026-11-27 (Tailscale only).
//
// Restart after a crash (2026-12-02). After a Windows reboot the server exited 0xC0000409 seven seconds after
// it started listening and nothing started it again: this supervisor exited with it, and Task Scheduler's own
// restart rule never fired because the task's process (conhost) reported 0. Now:
// - An exit the supervisor did not ask for is a crash. One line goes to .local/bridge-crashes.log (time, exit
//   code and signal in decimal and hex, uptime, restart number, the server's last 20 output lines) and the
//   server starts again after a backoff: 2 s, 5 s, 15 s, 30 s, then 60 s. A run of 5 minutes or more resets
//   the backoff to 2 s.
// - Before each restart the port is checked. A port still held (a stuck old server) is a wait, not a start.
// - More than 10 crashes or port waits within 15 minutes: the supervisor gives up, says so in the crash log
//   and on stderr, and exits 1. A server that cannot start must not spin for ever.
// - A stop request is never followed by a restart: SIGINT, SIGTERM, SIGHUP (on Windows also the console
//   closing), SIGBREAK, or the startup script that launched us exiting (HUD_DESK_PARENT_PID, set by
//   scripts/start-windows.ps1, so Stop-ScheduledTask also stops the bridge). The server is asked to leave
//   over its IPC channel; it then stops whisper-server itself (bridge/lifecycle.mjs). After 5 s the whole
//   process tree is killed. If this supervisor is killed outright, the server sees the IPC channel close
//   and leaves on its own.
// - The server runs with Node's diagnostic report on fatal errors and uncaught exceptions, written to
//   .local/reports (the newest 10 are kept). A native fast fail (0xC0000409) may still leave no report.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { constants as osConstants } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

export const BACKOFF_MS = [2000, 5000, 15000, 30000, 60000];
export const RESET_AFTER_MS = 5 * 60 * 1000;
// "More than 10 in 15 minutes": the 11th failure inside the window gives up.
export const CAP = { failures: 10, windowMs: 15 * 60 * 1000 };
export const STOP_GRACE_MS = 5000;
export const TAIL_LINES = 20;
export const KEEP_REPORTS = 10;
const MAX_KEPT_LINE = 400; // characters per output line kept for the crash log
const MAX_CRASH_LOG_BYTES = 1024 * 1024; // larger: moved to bridge-crashes.log.1 when the supervisor starts
const PARENT_POLL_MS = 2000;
// After the child's 'exit', wait this long for its pipes to close so the last output lines are in the tail.
const CLOSE_WAIT_MS = 1000;
export const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'].filter((name) => name in osConstants.signals);

// The server prints the pairing URL with its token; nothing else it prints is private.
export const scrub = (line) => String(line).replace(/token=\S+/g, 'token=***');

// Windows status codes seen as process exit codes; named in the crash line so it reads without a lookup.
const KNOWN_CODES = new Map([
  [0xC0000409, 'fast fail: abort() or a failed check'],
  [0xC0000005, 'access violation'],
  [0xC00000FD, 'stack overflow'],
  [0xC0000374, 'heap corruption'],
  [0xC000013A, 'Ctrl+C'],
]);

/** "code=3221226505 (0xC0000409 fast fail ...) signal=-" or "code=- signal=SIGKILL (9, 0x9)". */
export function describeExit(code, signal) {
  let text;
  if (code === null || code === undefined) text = 'code=-';
  else {
    // >>> 0: the unsigned 32-bit view, so a negative code prints as Windows shows it (0xC0000409).
    const unsigned = code >>> 0;
    const name = KNOWN_CODES.get(unsigned);
    text = `code=${code} (0x${unsigned.toString(16).toUpperCase()}${name ? ` ${name}` : ''})`;
  }
  if (!signal) return `${text} signal=-`;
  const number = osConstants.signals[signal];
  return `${text} signal=${signal}${number === undefined ? '' : ` (${number}, 0x${number.toString(16).toUpperCase()})`}`;
}

/** Local time with its UTC offset, e.g. 2026-12-02T02:52:51.123-07:00 (the machine's own clock). */
export function localIso(date = new Date()) {
  const pad = (value, width = 2) => String(Math.abs(Math.trunc(value))).padStart(width, '0');
  const offset = -date.getTimezoneOffset();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:` +
    `${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}` +
    `${offset >= 0 ? '+' : '-'}${pad(offset / 60)}:${pad(offset % 60)}`;
}

/** 2000 -> "2s", 7050 -> "7.1s", 30 -> "30ms" (tests use millisecond backoffs). */
export function formatDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return Number.isInteger(ms / 1000) ? `${ms / 1000}s` : `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Node's diagnostic-report options for the server, each only if this Node knows it (an unknown option would
 * stop the server from starting at all). Excluding the environment and network interfaces keeps keys and
 * addresses out of the report; those two options are newer, so they are the ones most likely to be missing.
 */
export function reportFlags(directory, allowed = process.allowedNodeEnvironmentFlags) {
  return [
    '--report-on-fatalerror',
    '--report-uncaught-exception',
    '--report-exclude-env',
    '--report-exclude-network',
  ].filter((flag) => allowed.has(flag)).concat(allowed.has('--report-directory') ? [`--report-directory=${directory}`] : []);
}

/** Keep the newest `keep` diagnostic reports in `directory`; returns the names removed. */
export function pruneReports(directory, keep = KEEP_REPORTS) {
  let names;
  try { names = readdirSync(directory); } catch { return []; }
  const reports = names
    .filter((name) => /^report\..*\.json$/i.test(name))
    .map((name) => { try { return { name, time: statSync(join(directory, name)).mtimeMs }; } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => b.time - a.time || (a.name < b.name ? 1 : -1));
  const removed = [];
  for (const { name } of reports.slice(keep)) {
    try { unlinkSync(join(directory, name)); removed.push(name); } catch { /* in use or gone: next time */ }
  }
  return removed;
}

/** Names of reports written at or after `since` (ms), newest first. */
function reportsSince(directory, since) {
  try {
    return readdirSync(directory)
      .filter((name) => /^report\..*\.json$/i.test(name))
      .map((name) => ({ name, time: statSync(join(directory, name)).mtimeMs }))
      .filter((entry) => entry.time >= since - 1000)
      .sort((a, b) => b.time - a.time)
      .map((entry) => entry.name);
  } catch { return []; }
}

/** True when nothing listens on host:port: we can bind it ourselves for a moment. */
export function isPortFree(host, port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', (error) => resolve(error.code !== 'EADDRINUSE' && error.code !== 'EACCES'));
    probe.listen({ host, port, exclusive: true }, () => probe.close(() => resolve(true)));
  });
}

/** True while `pid` exists (EPERM: it exists but belongs to someone else). */
export function processAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

/** Kill `pid` and every process it started (whisper-server, the chat speech worker, their console hosts). */
export function killTree(pid) {
  if (process.platform === 'win32') {
    // Full path: a taskkill.exe earlier on PATH must not be the one that runs.
    const taskkill = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
    spawnSync(taskkill, ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 10000 });
  } else {
    // Children first: once the server is gone they would be re-parented and harder to find.
    spawnSync('pkill', ['-KILL', '-P', String(pid)], { stdio: 'ignore', timeout: 5000 });
    try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
  }
}

/** Splits a stream's chunks into whole lines; a chunk may end mid-line. */
function lineSplitter(onLine) {
  let rest = '';
  return {
    push(chunk) {
      rest += chunk;
      const parts = rest.split(/\r?\n/);
      rest = parts.pop();
      for (const line of parts) onLine(line);
    },
    flush() { if (rest) onLine(rest); rest = ''; },
  };
}

/**
 * Run the server and restart it after crashes. Every option has a production default; tests shorten the
 * timings, point `script` at a fake server and replace the port check.
 * `now` (2026-12-04, task flaky-tests): the clock for durations only (a run's uptime, which decides the backoff
 * reset, and the failure cap's window). Tests pass a clock they advance themselves: with the wall clock a test
 * "quick" crash lasted longer than the test's reset time in a loaded full run (Node starting the child took
 * > 600 ms), so the backoff reset when it must not. Report files are matched by the wall clock (their mtimes).
 * @returns {{ done: Promise<number>, stop: (reason?: string) => Promise<number>, readonly child: import('node:child_process').ChildProcess | undefined }}
 *   done resolves with the supervisor's exit code: 0 after a stop request, 1 when it gave up.
 */
export function superviseBridge(options = {}) {
  const {
    root = ROOT,
    script = 'bridge/server.mjs',
    env = process.env,
    host = '127.0.0.1',
    port = Number(env.PORT || 8787),
    crashLog = join(root, '.local', 'bridge-crashes.log'),
    reportDir = join(root, '.local', 'reports'),
    nodeArgs = reportFlags(reportDir),
    backoffMs = BACKOFF_MS,
    resetAfterMs = RESET_AFTER_MS,
    cap = CAP,
    stopGraceMs = STOP_GRACE_MS,
    settleMs = 250,
    parentPid = Number(env.HUD_DESK_PARENT_PID) || 0,
    parentPollMs = PARENT_POLL_MS,
    portFree = isPortFree,
    now = Date.now,
    out = (line) => console.log(line),
    err = (line) => console.error(line),
    onEvent = () => {},
  } = options;

  let child;
  let stopping = false;
  let stopReason = '';
  let finished = false;
  let restarts = 0; // restarts started so far
  let step = 0; // index into backoffMs for the next wait
  let timer;
  let parentWatch;
  const failures = []; // times of crashes and port waits, for the cap
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });

  const end = (code) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    clearInterval(parentWatch);
    finish(code);
  };

  const record = (line) => {
    // Synchronous: the line must be on disk even if the supervisor exits right after.
    try {
      mkdirSync(dirname(crashLog), { recursive: true });
      appendFileSync(crashLog, `${line}\n`);
    } catch (error) {
      err(`[supervisor] could not write ${crashLog}: ${error.message}`);
    }
  };

  // Counts one failure; true when the cap is passed and the supervisor must give up.
  const overCap = (at) => {
    failures.push(at);
    while (failures.length && failures[0] <= at - cap.windowMs) failures.shift();
    return failures.length > cap.failures;
  };

  const giveUp = (why) => {
    const line = `${localIso()} supervisor gave up: ${why}. The bridge stays down until it is started again ` +
      '(npm run bridge:restart, or sign out and in).';
    record(line);
    err(`[supervisor] ${line}`);
    onEvent({ type: 'give-up', why });
    end(1);
  };

  const nextDelay = () => backoffMs[Math.min(step++, backoffMs.length - 1)];

  // Wait `waitMs`, then start again if the port is free; a busy port is another wait inside the same cap.
  const scheduleRestart = (waitMs) => {
    timer = setTimeout(async () => {
      if (stopping || finished) return;
      if (!(await portFree(host, port))) {
        if (stopping || finished) return;
        if (overCap(now())) {
          giveUp(`port ${host}:${port} stayed in use and the bridge failed ${failures.length} times within ` +
            `${formatDuration(cap.windowMs)}`);
          return;
        }
        const wait = nextDelay();
        const line = `${localIso()} port ${host}:${port} still in use before restart ${restarts + 1}; ` +
          `waiting ${formatDuration(wait)}`;
        record(line);
        err(`[supervisor] ${line}`);
        onEvent({ type: 'port-busy', delayMs: wait, restart: restarts + 1 });
        scheduleRestart(wait);
        return;
      }
      if (stopping || finished) return;
      restarts += 1;
      start();
    }, waitMs);
  };

  const start = () => {
    const startedAt = now();
    // Reports are files: their mtimes are wall-clock times, whatever clock measures the uptime.
    const startedWall = Date.now();
    const tail = [];
    const keep = (line) => {
      tail.push(line.length > MAX_KEPT_LINE ? `${line.slice(0, MAX_KEPT_LINE)}...` : line);
      if (tail.length > TAIL_LINES) tail.shift();
    };
    const childEnv = { ...env, HOST: host, PORT: String(port) };
    delete childEnv.HUD_DESK_PARENT_PID; // the server watches nothing; only the supervisor does
    // 'ipc' as the fourth stdio entry: the shutdown request and, when we die, the closed channel.
    const proc = spawn(process.execPath, [...nodeArgs, script], {
      cwd: root, env: childEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child = proc;
    onEvent({ type: 'start', pid: proc.pid, restart: restarts });
    let exitInfo;
    let handled = false;
    proc.on('error', (error) => {
      err(`[supervisor] bridge process error: ${error.message}`);
      // No pid: the process never started, and 'exit' may not follow. Treat it as a crash at once.
      // With a pid (a failed IPC send, for example) the process runs on and 'exit' reports its end.
      if (proc.pid === undefined && !exitInfo) {
        exitInfo = { code: null, signal: null, at: now() };
        handleExit();
      }
    });
    // Kept as the server wrote them: stdout to our stdout, stderr to our stderr (custom-error.log on Windows).
    const outLines = lineSplitter((line) => { const clean = scrub(line); keep(clean); out(`[bridge] ${clean}`); });
    const errLines = lineSplitter((line) => { const clean = scrub(line); keep(clean); err(`[bridge] ${clean}`); });
    proc.stdout.setEncoding('utf8');
    proc.stderr.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => outLines.push(chunk));
    proc.stderr.on('data', (chunk) => errLines.push(chunk));

    // A function declaration (hoisted): the 'error' handler above may call it.
    function handleExit() {
      if (handled) return;
      handled = true;
      outLines.flush();
      errLines.flush();
      if (child === proc) child = undefined;
      // Give our own signal handler a moment: Ctrl+C reaches the server and this supervisor together, and
      // the server's exit can be seen first.
      setTimeout(() => decide(exitInfo, startedAt, startedWall, tail), settleMs);
    }
    proc.on('exit', (code, signal) => {
      exitInfo = { code, signal, at: now() };
      out(`[bridge] exited (${code ?? signal})`);
      // Wait for the pipes to close (all output read), but not for ever: a grandchild may hold them.
      setTimeout(handleExit, CLOSE_WAIT_MS);
    });
    proc.on('close', () => { if (exitInfo) handleExit(); });
  };

  const decide = (info, startedAt, startedWall, tail) => {
    if (stopping || finished) return;
    const at = now();
    const uptime = (info?.at ?? at) - startedAt;
    if (uptime >= resetAfterMs) step = 0;
    const reports = reportsSince(reportDir, startedWall);
    pruneReports(reportDir);
    const capped = overCap(at);
    const waitMs = capped ? 0 : nextDelay();
    const next = capped ? `give up (more than ${cap.failures} failures within ${formatDuration(cap.windowMs)})`
      : `restart in ${formatDuration(waitMs)}`;
    const line = `${localIso()} bridge exited ${describeExit(info?.code, info?.signal)} ` +
      `uptime=${(uptime / 1000).toFixed(1)}s restart=${capped ? '-' : restarts + 1} next=${next}` +
      `${reports.length ? ` report=${reports[0]}` : ''} tail=${JSON.stringify(tail)}`;
    record(line);
    err(`[supervisor] ${line}`);
    onEvent({ type: 'crash', code: info?.code ?? null, signal: info?.signal ?? null, uptimeMs: uptime,
      restart: capped ? null : restarts + 1, delayMs: capped ? null : waitMs, tail: [...tail], line });
    if (capped) giveUp(`the bridge failed ${failures.length} times within ${formatDuration(cap.windowMs)}`);
    else scheduleRestart(waitMs);
  };

  /** Stop the server (no restart) and resolve with 0. Safe to call more than once. */
  const stop = async (reason = 'stop requested') => {
    if (stopping || finished) return done;
    stopping = true;
    stopReason = reason;
    clearTimeout(timer);
    clearInterval(parentWatch);
    out(`[supervisor] stopping (${stopReason})`);
    const proc = child;
    if (proc && proc.pid !== undefined && proc.exitCode === null && proc.signalCode === null) {
      const exited = new Promise((resolve) => proc.once('exit', resolve));
      try { proc.send({ type: 'shutdown' }); } catch { /* channel already closed: the server is leaving */ }
      const timedOut = await Promise.race([exited.then(() => false), delay(stopGraceMs).then(() => true)]);
      if (timedOut) {
        err(`[supervisor] bridge did not stop within ${formatDuration(stopGraceMs)}; killing its process tree`);
        killTree(proc.pid);
        await Promise.race([exited, delay(5000)]);
      }
    }
    onEvent({ type: 'stopped', reason });
    end(0);
    return done;
  };

  (async () => {
    // Housekeeping first: an old crash log moves aside when it is large, old reports go.
    try { if (statSync(crashLog).size > MAX_CRASH_LOG_BYTES) renameSync(crashLog, `${crashLog}.1`); } catch { /* none yet */ }
    try { mkdirSync(reportDir, { recursive: true }); } catch { /* the server reports nothing then */ }
    pruneReports(reportDir);
    if (parentPid > 0) {
      // The startup script (scripts/start-windows.ps1) waits on us. If it is gone (Stop-ScheduledTask), the
      // task was stopped, and the bridge stops with it instead of running on unsupervised.
      parentWatch = setInterval(() => { if (!processAlive(parentPid)) stop('startup script exited'); }, parentPollMs);
    }
    // At the first start a busy port means another bridge already runs: say so and stop (no restart loop).
    if (!(await portFree(host, port))) {
      const line = `${localIso()} port ${host}:${port} is already in use; not starting a second bridge`;
      err(`[supervisor] ${line}`);
      onEvent({ type: 'port-in-use' });
      end(1);
      return;
    }
    if (!stopping) start();
  })().catch((error) => { err(`[supervisor] ${error.stack || error.message}`); end(1); });

  return { done, stop, get child() { return child; } };
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The command-line entry: supervise with the defaults, stop on the usual signals, exit with done's code. */
export function runSupervisor(options = {}) {
  const supervisor = superviseBridge(options);
  for (const signal of STOP_SIGNALS) process.on(signal, () => { supervisor.stop(signal); });
  supervisor.done.then((code) => process.exit(code));
  return supervisor;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) runSupervisor();
