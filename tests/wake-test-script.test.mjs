// npm run wake:test pacing (scripts/wake-word-test.mjs, fixed 2026-12-19 after Eugene's G2 run: six of seven misses
// right after a hit, because a take fell inside the command capture or the detector restart). Driven by a synthetic
// bridge log and a fake clock: no bridge, phone or glasses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetectorState, defaultPhrase, runTakes, summary } from '../scripts/wake-word-test.mjs';
import { readFileSync } from 'node:fs';

// A fake bridge: lines appended at given times; the runner reads them as the clock passes.
function fakeLog(script) {
  let clock = 0;
  const pending = [...script].sort((a, b) => a.at - b.at);
  const said = [];
  return {
    said,
    now: () => clock,
    sleep: async ms => { clock += ms; },
    readLines: () => {
      const out = [];
      while (pending.length && pending[0].at <= clock) out.push(pending.shift().line);
      return out;
    },
    say: text => said.push({ at: clock, text }),
  };
}
const start = (session, warm = true) => `[bridge] [wake-word] start session=${session} warm=${warm} model=built-in`;
const wake = session => `[bridge] [wake-word] wake session=${session}`;
const stop = session => `[bridge] [wake-word] stop session=${session} reason=requested`;

test('the detector state follows start, wake and stop lines and counts cold starts', () => {
  const detector = createDetectorState();
  detector.feed([start(1, false), wake(1), stop(1), start(2)], 0);
  assert.equal(detector.state.phase, 'listening');
  assert.equal(detector.state.session, 2);
  assert.equal(detector.state.starts, 2);
  assert.equal(detector.state.coldStarts, 1);
  assert.equal(detector.state.model, 'built-in');
  detector.feed([wake(2)], 10);
  assert.equal(detector.state.phase, 'capturing');
});

test('a take starts only after the detector listens again and settles; the next take never falls in the capture', async () => {
  // Take 1 is said at 1000 ms (listening since 0, settle 1000) and wakes at 1500; the capture and restart take until
  // 7500 (start session 2). Take 2 must not be cued before 8500.
  const log = fakeLog([
    { at: 1500, line: wake(1) }, { at: 6500, line: stop(1) }, { at: 7500, line: start(2) },
    { at: 9000, line: wake(2) }, { at: 14000, line: stop(2) }, { at: 15000, line: start(3, false) },
  ]);
  const run = await runTakes({ takes: 3, windowMs: 3000, settleMs: 1000, waitMs: 30000, ...log, primed: [start(1)] });
  const cues = log.said.filter(entry => entry.text.includes('SAY IT NOW'));
  assert.equal(cues.length, 3);
  assert.equal(cues[0].at, 1000);
  assert.ok(cues[1].at >= 8500, `take 2 cued at ${cues[1].at}, inside the restart`);
  assert.ok(cues[2].at >= 16000, `take 3 cued at ${cues[2].at}`);
  assert.deepEqual(run.results, ['hit', 'hit', 'miss']);
  assert.equal(run.detector.coldStarts, 1);
  const text = summary(run);
  assert.match(text, /Hits\s+2/);
  assert.match(text, /Misses\s+1/);
  assert.match(text, /Recall\s+67%/);
  assert.match(text, /Detector starts\s+2 +\(1 cold, warm=false\)/);
  assert.match(text, /Missed takes\s+3/);
});

test('a wake from before the cue is not a hit, and a detector that never listens skips the take', async () => {
  // The detector is capturing (an earlier wake) and never restarts: the take is skipped, not a miss.
  const stuck = fakeLog([]);
  const skipped = await runTakes({ takes: 1, windowMs: 2000, settleMs: 500, waitMs: 3000, ...stuck, primed: [start(4), wake(4)] });
  assert.deepEqual(skipped.results, ['skipped']);
  assert.match(summary(skipped), /Skipped\s+1/);
  // A wake line logged during the settle (before SAY IT NOW) does not count for the take.
  const early = fakeLog([{ at: 200, line: wake(5) }, { at: 300, line: stop(5) }, { at: 400, line: start(6) }]);
  const run = await runTakes({ takes: 1, windowMs: 2000, settleMs: 1000, waitMs: 10000, ...early, primed: [start(5)] });
  assert.deepEqual(run.results, ['miss']);
});

test('the cue runs at each take with the cue text', async () => {
  const log = fakeLog([]);
  const cues = [];
  await runTakes({ takes: 2, windowMs: 1000, settleMs: 0, waitMs: 2000, ...log, primed: [start(7)], cue: async text => { cues.push(text); } });
  assert.deepEqual(cues, ['SAY IT NOW (1/2)', 'SAY IT NOW (2/2)']);
});

test('the default phrase is the app default (DEFAULT_WAKE_PHRASE in app/src/assistant-name.ts)', () => {
  const source = readFileSync(new URL('../app/src/assistant-name.ts', import.meta.url), 'utf8');
  assert.equal(defaultPhrase(), /DEFAULT_WAKE_PHRASE = '([^']+)'/.exec(source)[1]);
  assert.equal(defaultPhrase("export const DEFAULT_WAKE_PHRASE = 'Yo Krakora';"), 'Yo Krakora');
});
