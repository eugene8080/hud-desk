#!/usr/bin/env node
// The real-microphone test of the wake phrase (docs/wake-word.md, "Test on the glasses"). Eugene runs it; an agent
// never does (CLAUDE.md: no autonomous live voice input).
//
//   npm run wake:test                       20 takes, bridge log .local/custom-output.log
//   npm run wake:test -- --takes 30 --log <path> --quiet 120
//
// Before: the PC bridge runs from this checkout (its output goes to .local/custom-output.log), the glasses are on,
// HUD Desk is in front and the wake word is on (Settings, Voice) and shows "Listening". The script then prompts for
// each take: say the phrase once, wait. A take is a HIT when the bridge logs a new `[wake-word] wake` line within
// the window, else a MISS. It reads the log only: it sends nothing to the bridge, the phone or the glasses.
// --quiet N adds a final N-second stretch in which you talk normally WITHOUT the phrase; every wake there is a
// false wake. The summary prints hits, misses, recall, the false wakes and which model the bridge said it loaded.
import { existsSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && at + 1 < args.length ? args[at + 1] : fallback;
};
const takes = Number(option('takes', 20));
const windowMs = Number(option('window', 5000));
const restMs = Number(option('rest', 5000));
const quietSeconds = Number(option('quiet', 0));
const phrase = option('phrase', 'Okay Krakora');
const logPath = resolve(option('log', '.local/custom-output.log'));

if (!Number.isInteger(takes) || takes < 1 || takes > 200) throw new Error('--takes must be 1 to 200');
if (!(windowMs >= 1000 && windowMs <= 30000)) throw new Error('--window must be 1000 to 30000 ms');
if (!(restMs >= 0 && restMs <= 60000)) throw new Error('--rest must be 0 to 60000 ms');
if (!(quietSeconds >= 0 && quietSeconds <= 3600)) throw new Error('--quiet must be 0 to 3600 s');
if (!existsSync(logPath)) {
  throw new Error(`No bridge log at ${logPath}. Run from the checkout that runs the bridge, or pass --log <path>.`);
}

// Reads what the bridge appended since the last call (the log only grows; a restart that truncates it resets).
let offset = statSync(logPath).size;
function newLines() {
  const size = statSync(logPath).size;
  if (size < offset) offset = 0;
  if (size === offset) return [];
  const fd = openSync(logPath, 'r');
  try {
    const buffer = Buffer.alloc(size - offset);
    readSync(fd, buffer, 0, buffer.length, offset);
    offset = size;
    return buffer.toString('utf8').split(/\r?\n/).filter(Boolean);
  } finally {
    closeSync(fd);
  }
}
const isWake = line => /\[wake-word\] wake session=\d+/.test(line);
let model = 'unknown (no lease started during the test)';
const watch = lines => {
  for (const line of lines) {
    const started = /\[wake-word\] start session=\d+ warm=\w+ model=([\w-]+)/.exec(line);
    if (started) model = started[1];
  }
  return lines.filter(isWake).length;
};

async function waitForWake(ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (watch(newLines()) > 0) return true;
    await sleep(100);
  }
  return false;
}

console.log(`Wake-word test: ${takes} takes of "${phrase}". Log: ${logPath}`);
console.log('Keep HUD Desk in front with the wake word listening. Press Ctrl+C to stop.\n');
await sleep(2000);
watch(newLines());

const results = [];
for (let take = 1; take <= takes; take++) {
  process.stdout.write(`Take ${String(take).padStart(2)}/${takes}: say "${phrase}" now ... `);
  const hit = await waitForWake(windowMs);
  results.push(hit);
  console.log(hit ? 'HIT' : 'miss');
  // Let the command window close (say nothing) so the next take starts from standby.
  await sleep(restMs);
  watch(newLines());
}

let falseWakes = 0;
if (quietSeconds > 0) {
  console.log(`\nNow talk normally for ${quietSeconds} s WITHOUT saying "${phrase}".`);
  const until = Date.now() + quietSeconds * 1000;
  while (Date.now() < until) {
    falseWakes += watch(newLines());
    await sleep(250);
  }
}

const hits = results.filter(Boolean).length;
console.log('\nResult');
console.log('------------------------------------------');
console.log(`Takes                ${String(takes).padStart(6)}`);
console.log(`Hits                 ${String(hits).padStart(6)}`);
console.log(`Misses               ${String(takes - hits).padStart(6)}`);
console.log(`Recall               ${(100 * hits / takes).toFixed(0).padStart(5)}%`);
if (quietSeconds > 0) {
  console.log(`False wakes          ${String(falseWakes).padStart(6)}   in ${quietSeconds} s`);
  console.log(`False wakes per hour ${(falseWakes * 3600 / quietSeconds).toFixed(1).padStart(6)}`);
}
console.log(`Model                ${model}`);
console.log(`Missed takes         ${results.map((hit, i) => hit ? null : i + 1).filter(Boolean).join(', ') || 'none'}`);
