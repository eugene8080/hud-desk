#!/usr/bin/env node
// The real-microphone test of the wake phrase (docs/wake-word.md, "Test on the glasses"). Eugene runs it; an agent
// never does (CLAUDE.md: no autonomous live voice input).
//
//   npm run wake:test                       20 takes, bridge log .local/custom-output.log
//   npm run wake:test -- --takes 30 --window 5000 --settle 1000 --quiet 120 --cue "<command>" --log <path>
//
// Before: the PC bridge runs from this checkout (its output goes to .local/custom-output.log), the glasses are on,
// HUD Desk is in front and the wake word is on (Settings -> Voice) and shows "Listening".
//
// Pacing (fixed 2026-12-19 after Eugene's first G2 run: 13/20, six of seven misses right after a hit). A wake opens a
// command capture of up to about 5 s, then the app stops and restarts the detector session; a phrase said in that gap
// is heard as a command, not as a wake. So each take starts only when the bridge log shows the detector listening
// again (`[wake-word] start session=N`, or still listening since the last start) and `--settle` ms have passed; then the
// script prints SAY IT NOW (and runs --cue, if given, with the text as its last argument, e.g. a phone notifier).
// A take is a HIT when a `[wake-word] wake` line appears within --window ms of the cue, else a MISS. A take that never
// finds the detector listening within --wait ms is SKIPPED, not a miss. Sessions that started cold (warm=false) are
// counted: a cold start loads the models again and may delay listening.
//
// It reads the log only: it sends nothing to the bridge, the phone or the glasses.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleepFor } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const START = /\[wake-word\] start session=(\d+) warm=(\w+)(?: model=([\w-]+))?/;
const STOP = /\[wake-word\] stop session=(\d+)/;
const WAKE = /\[wake-word\] wake session=(\d+)/;

// The detector's state from the bridge's lifecycle lines, in log order: 'listening' after a start, 'capturing' after a
// wake (the command capture), 'stopped' after a stop. 'unknown' until a line is seen.
export function createDetectorState() {
  const state = { phase: 'unknown', session: undefined, since: 0, model: undefined, starts: 0, coldStarts: 0, wakes: 0 };
  return {
    state,
    // lines: new log lines; at: the time they were read (ms).
    feed(lines, at) {
      const events = [];
      for (const line of lines) {
        let m;
        if ((m = START.exec(line))) {
          Object.assign(state, { phase: 'listening', session: Number(m[1]), since: at, model: m[3] ?? state.model });
          state.starts++;
          if (m[2] === 'false') state.coldStarts++;
          events.push({ type: 'start', session: Number(m[1]), warm: m[2] === 'true' });
        } else if ((m = WAKE.exec(line))) {
          Object.assign(state, { phase: 'capturing', session: Number(m[1]), since: at });
          state.wakes++;
          events.push({ type: 'wake', session: Number(m[1]) });
        } else if ((m = STOP.exec(line))) {
          Object.assign(state, { phase: 'stopped', session: Number(m[1]), since: at });
          events.push({ type: 'stop', session: Number(m[1]) });
        }
      }
      return events;
    },
  };
}

// Runs the takes against injected I/O, so tests can drive it with a synthetic log and clock.
//   readLines(): new log lines since the last call; now(): ms; sleep(ms); say(text): print; cue(text): optional.
export async function runTakes({ takes, windowMs, settleMs, waitMs, readLines, now, sleep, say, cue = () => {}, primed = [] }) {
  const detector = createDetectorState();
  detector.feed(primed, now());
  // The primed lines only set the starting state; the counts are for the test itself.
  Object.assign(detector.state, { starts: 0, coldStarts: 0, wakes: 0 });
  const poll = () => detector.feed(readLines(), now());
  const results = [];
  for (let take = 1; take <= takes; take++) {
    // 1. Wait until the detector listens and has done so for settleMs.
    const deadline = now() + waitMs;
    poll();
    while (!(detector.state.phase === 'listening' && now() - detector.state.since >= settleMs) && now() < deadline) {
      await sleep(100);
      poll();
    }
    if (detector.state.phase !== 'listening') {
      say(`Take ${String(take).padStart(2)}/${takes}: SKIPPED (detector not listening: ${detector.state.phase})`);
      results.push('skipped');
      continue;
    }
    // 2. Cue, then a HIT is a wake inside this take's window.
    const text = `SAY IT NOW (${take}/${takes})`;
    say(`Take ${String(take).padStart(2)}/${takes}: ${text}`);
    await cue(text);
    const until = now() + windowMs;
    let hit = false;
    while (now() < until && !hit) {
      await sleep(100);
      hit = poll().some(event => event.type === 'wake');
    }
    say(`         ${hit ? 'HIT' : 'miss'}`);
    results.push(hit ? 'hit' : 'miss');
  }
  return { results, detector: detector.state };
}

// The summary as printed; also used by the tests.
export function summary({ results, detector }, { quietSeconds = 0, falseWakes = 0 } = {}) {
  const hits = results.filter(r => r === 'hit').length;
  const misses = results.filter(r => r === 'miss').length;
  const skipped = results.filter(r => r === 'skipped').length;
  const counted = hits + misses;
  const lines = ['Result', '------------------------------------------',
    `Takes                ${String(results.length).padStart(6)}`,
    `Hits                 ${String(hits).padStart(6)}`,
    `Misses               ${String(misses).padStart(6)}`,
    `Skipped              ${String(skipped).padStart(6)}   (detector not listening)`,
    `Recall               ${(counted ? 100 * hits / counted : 0).toFixed(0).padStart(5)}%   (of hits + misses)`,
    `Detector starts      ${String(detector.starts).padStart(6)}   (${detector.coldStarts} cold, warm=false)`];
  if (quietSeconds > 0) {
    lines.push(`False wakes          ${String(falseWakes).padStart(6)}   in ${quietSeconds} s`,
      `False wakes per hour ${(falseWakes * 3600 / quietSeconds).toFixed(1).padStart(6)}`);
  }
  lines.push(`Model                ${detector.model ?? 'unknown (no start line seen)'}`,
    `Missed takes         ${results.map((r, i) => r === 'miss' ? i + 1 : null).filter(Boolean).join(', ') || 'none'}`);
  return lines.join('\n');
}

// The built-in wake phrase, read from app/src/assistant-name.ts (DEFAULT_WAKE_PHRASE), so the prompt follows the one
// place the phrase is set. --phrase overrides it (a custom model).
export function defaultPhrase(source = readFileSync(new URL('../app/src/assistant-name.ts', import.meta.url), 'utf8')) {
  return /export const DEFAULT_WAKE_PHRASE = '([^']+)'/.exec(source)?.[1] ?? 'the wake phrase';
}

// A reader of the lines a growing file gains (a restart that truncates it starts over).
function tail(path, offset) {
  return () => {
    const size = statSync(path).size;
    if (size < offset) offset = 0;
    if (size === offset) return [];
    const fd = openSync(path, 'r');
    try {
      const buffer = Buffer.alloc(size - offset);
      readSync(fd, buffer, 0, buffer.length, offset);
      offset = size;
      return buffer.toString('utf8').split(/\r?\n/).filter(Boolean);
    } finally {
      closeSync(fd);
    }
  };
}

// The last lifecycle lines already in the log, so a detector that is listening when the script starts is known.
function recentLines(path, bytes = 256 * 1024) {
  const size = statSync(path).size;
  const from = Math.max(0, size - bytes);
  const fd = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(size - from);
    readSync(fd, buffer, 0, buffer.length, from);
    return buffer.toString('utf8').split(/\r?\n/).filter(line => /\[wake-word\] (start|stop|wake) /.test(line));
  } finally {
    closeSync(fd);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 && at + 1 < args.length ? args[at + 1] : fallback;
  };
  const takes = Number(option('takes', 20));
  const windowMs = Number(option('window', 5000));
  const settleMs = Number(option('settle', 1000));
  const waitMs = Number(option('wait', 30000));
  const quietSeconds = Number(option('quiet', 0));
  const cueCommand = option('cue', '');
  const phrase = option('phrase', defaultPhrase());
  const logPath = resolve(option('log', '.local/custom-output.log'));
  if (!Number.isInteger(takes) || takes < 1 || takes > 200) throw new Error('--takes must be 1 to 200');
  if (!(windowMs >= 1000 && windowMs <= 30000)) throw new Error('--window must be 1000 to 30000 ms');
  if (!(settleMs >= 0 && settleMs <= 10000)) throw new Error('--settle must be 0 to 10000 ms');
  if (!(waitMs >= 1000 && waitMs <= 120000)) throw new Error('--wait must be 1000 to 120000 ms');
  if (!(quietSeconds >= 0 && quietSeconds <= 3600)) throw new Error('--quiet must be 0 to 3600 s');
  if (!existsSync(logPath)) {
    throw new Error(`No bridge log at ${logPath}. Run from the checkout that runs the bridge, or pass --log <path>.`);
  }
  // --cue: a command run at each cue with the cue text as its last argument (no shell: the text is one argument).
  const cue = cueCommand ? text => new Promise(done => {
    const [command, ...rest] = cueCommand.split(' ').filter(Boolean);
    const child = spawn(command, [...rest, text], { stdio: 'ignore', windowsHide: true });
    child.once('error', () => done());
    child.once('exit', () => done());
  }) : undefined;
  console.log(`Wake-word test: ${takes} takes of "${phrase}". Log: ${logPath}`);
  console.log('Keep HUD Desk in front with the wake word listening. Say the phrase once at each SAY IT NOW. Ctrl+C stops.\n');
  const readLines = tail(logPath, statSync(logPath).size);
  const run = await runTakes({
    takes, windowMs, settleMs, waitMs, readLines, now: () => Date.now(), sleep: sleepFor, say: text => console.log(text),
    cue, primed: recentLines(logPath),
  });
  let falseWakes = 0;
  if (quietSeconds > 0) {
    console.log(`\nNow talk normally for ${quietSeconds} s WITHOUT saying "${phrase}".`);
    const until = Date.now() + quietSeconds * 1000;
    while (Date.now() < until) {
      falseWakes += readLines().filter(line => WAKE.test(line)).length;
      await sleepFor(250);
    }
  }
  console.log('\n' + summary(run, { quietSeconds, falseWakes }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
