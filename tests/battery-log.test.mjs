import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const { summarizeBatteryLog, batteryPercent, BATTERY_SAMPLE_MS } = appLoader()('battery-log');
const MINUTE = 60_000;
const START = Date.UTC(2026, 0, 1);
const base = { foreground: true, jarvis: true, listening: true, visible: true, worn: true, charging: false, inCase: false };
const sample = (minute, glasses, state) => ({ ...base, time: START + minute * MINUTE, glasses, phone: null, ...state });
function segment(start, levels, state) {
  return levels.map((level, i) => sample(start + 5 * i, level, state));
}

test('battery drain is weighted by hours and separated by listening and glasses foreground', () => {
  const result = summarizeBatteryLog([
    ...segment(0, [80, 79, 79, 78, 77]),
    ...segment(25, [77, 76, 76, 76, 75, 74, 73], { listening: false }),
    ...segment(60, [73, 73, 73, 72, 72], { foreground: false, listening: false }),
    ...segment(85, [72, 71, 71, 70, 70, 68, 68, 68, 67]),
  ]);
  assert.equal(result.listening.hours, 1);
  assert.equal(result.listening.rate, 8);
  assert.equal(result.open.hours, 0.5);
  assert.equal(result.open.rate, 8);
  assert.equal(result.away.hours, 1 / 3);
  assert.equal(result.away.rate, 3);
  assert.ok(result.listening.lowConfidence);
});

test('charging and case segments are excluded, plus a rise when status is unavailable', () => {
  for (const state of [{ charging: true }, { inCase: true }, { charging: null, inCase: null }]) {
    const result = summarizeBatteryLog([
      ...segment(0, [30, 35, 40, 45, 50], state),
      ...segment(25, [50, 50, 49, 49, 48]),
    ]);
    assert.equal(result.listening.hours, 1 / 3);
    assert.equal(result.listening.rate, 6);
  }
});

test('short segments, suspension gaps, and recording restarts do not contribute time', () => {
  for (const [state, next] of [
    [{ visible: false }, 20],
    [{ jarvis: false, listening: false }, 20],
    [{ worn: false }, 20],
    [{ charging: null }, 20],
    [{ inCase: null }, 20],
    [{ start: true }, 20],
    [{}, 30],
  ]) {
    const second = segment(next, [72, 71, 70, 70], state);
    for (const item of second.slice(1)) delete item.start;
    const result = summarizeBatteryLog([...segment(0, [75, 74, 74, 73]), ...second]);
    assert.equal(result.listening.hours, 0);
    assert.equal(result.listening.rate, null);
  }
});

test('missing and whole-number readings preserve uncertainty without reporting zero for missing data', () => {
  const steady = Array(25).fill(80);
  const result = summarizeBatteryLog([
    ...segment(0, steady),
    ...segment(125, Array(10).fill(null), { listening: false }),
  ]);
  assert.equal(result.listening.hours, 2);
  assert.equal(result.listening.rate, 0);
  assert.equal(result.listening.lowConfidence, false);
  assert.equal(result.open.rate, null);
  assert.equal(batteryPercent(undefined), null);
  assert.equal(batteryPercent(-1), null);
  assert.equal(batteryPercent(0), 0);
  assert.equal(batteryPercent(99.5), 100);
});

test('recorder starts only with opt-in and reuses reader ticks', async () => {
  let now = START;
  let armed;
  const { createBatteryRecorder } = appLoader({ globals: {
    Date: { now: () => now },
    setTimeout: (fn, ms) => { armed = { fn, ms }; return 1; },
    clearTimeout: () => { armed = undefined; },
  } })('battery-log');
  let reading = { ...base, glasses: 91, phone: 70 };
  let refreshes = 0;
  const saved = [];
  const recorder = createBatteryRecorder({
    snapshot: () => reading,
    refresh: async () => { refreshes++; },
    save: (scope, record) => saved.push({ scope, record }),
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));

  recorder.observe();
  recorder.tick();
  assert.equal(saved.length, 0);
  assert.equal(refreshes, 0);
  assert.equal(armed, undefined);

  recorder.configure(true, 'samples');
  await settle();
  assert.equal(saved[0].record.start, true);
  assert.equal(armed.ms, BATTERY_SAMPLE_MS);
  recorder.piggyback(true);
  assert.equal(armed, undefined);

  now += MINUTE;
  reading = { ...reading, visible: false, listening: false };
  recorder.observe();
  recorder.observe();
  assert.equal(saved.filter(({ record }) => !record.visible).length, 1);
  assert.equal(refreshes, 1);

  now += 4 * MINUTE;
  recorder.tick();
  await settle();
  assert.equal(refreshes, 2);
  assert.equal(saved.at(-1).record.time, START + BATTERY_SAMPLE_MS);
  assert.equal(armed, undefined);

  recorder.tick();
  recorder.configure(false, 'samples');
  recorder.configure(true, 'demo');
  await settle();
  assert.equal(saved.filter(({ scope, record }) => scope === 'demo' && record.start).length, 1);
  recorder.configure(false, 'demo');
  recorder.observe();
  assert.equal(refreshes, 3);
});
