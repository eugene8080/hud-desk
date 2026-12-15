import assert from 'node:assert/strict';
import test from 'node:test';
import * as sdk from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { appLoader } from './app-loader.mjs';

const load = appLoader({
  stubs: { '@evenrealities/even_hub_sdk': sdk },
  globals: { performance, setInterval, clearInterval },
});
const { createImuProbe, createImuMotion, createImuControl, imuVector, IMU_STEP_MS } = load('imu');
const { restoreImuConfig, DEFAULT_G2_IMU, imuHudAvailability } = load('imu');
const { createHeadMotionTest } = load('head-motion-test');
const plain = value => JSON.parse(JSON.stringify(value));
const angle = Math.PI / 8;
const s = Math.sin(angle), c = Math.cos(angle);
const gravity = [[0, 0, 1], [0, s, c], [0, -s, c], [0, 0, 1], [0, 0, 1], [-s, 0, c], [s, 0, c]];
const angles = [[8, 0, -2], [8, 0, 22], [8, 0, -26], [8, 24, -2], [8, -24, -2], [-16, 0, -2], [32, 0, -2]];

function replay(stream) {
  const probe = createImuProbe(0);
  for (let step = 0; step < 7; step++) {
    for (let elapsed = 0; elapsed < IMU_STEP_MS; elapsed += 100) {
      probe.add(step * IMU_STEP_MS + elapsed, stream(step, elapsed));
    }
  }
  return probe.snapshot();
}

test('fresh G2 mapping uses P100 with up-positive X and right-positive Y around a tilted neutral', () => {
  const config = restoreImuConfig('');
  assert.deepEqual(plain(config), { pace: 100, calibration: {
    kind: 'gravity', magnitude: 1, pitch: [1, 0, 0], roll: [0, 1, 0],
  } });
  const move = createImuMotion(config.calibration);
  for (let now = 0; now <= 1000; now += 100) assert.equal(move(now, [-0.221, -0.040, 0.975]), undefined);
  let result;
  for (let now = 1100; now <= 2400; now += 100) result = move(now, [0.42, 0.45, 0.788]) ?? result;
  assert.deepEqual(plain(result), { x: 12, y: 8, roll: 25 });
});

test('saved gravity and angle calibrations round-trip with their signed axes and pace', () => {
  for (const [pace, samples] of [[300, gravity], [700, angles]]) {
    const config = { pace, calibration: replay(step => samples[step]).calibration };
    assert.deepEqual(plain(restoreImuConfig(JSON.stringify(config))), plain(config));
  }
  for (const saved of ['malformed', 'null', '{"pace":101}', '{"pace":100,"calibration":{"kind":"angles"}}']) {
    assert.equal(restoreImuConfig(saved), DEFAULT_G2_IMU);
  }
});

test('HUD stream reports style, paused, timeout, active and refused, and accepts reports after a void acknowledgement', async () => {
  assert.equal(imuHudAvailability(false, false, false), 'off');
  assert.equal(imuHudAvailability(true, false, true), 'style');
  assert.equal(imuHudAvailability(true, true, false), 'paused');
  assert.equal(imuHudAvailability(true, true, true), undefined);
  const statuses = [], offsets = [];
  let timeout;
  const { createImuHudStream } = appLoader({ globals: {
    setTimeout(fn, delay) { assert.equal(delay, 2000); timeout = fn; return 1; },
    clearTimeout() { timeout = undefined; },
  } })('imu');
  const stream = createImuHudStream(DEFAULT_G2_IMU.calibration, s => statuses.push(s), offset => offsets.push(offset));
  stream.result(undefined);
  timeout();
  assert.equal(statuses.at(-1), 'noReports');
  assert.deepEqual(plain(offsets.at(-1)), { x: 0, y: 0, roll: 0 });
  stream.sample(2100, [0, 0, 1]);
  assert.equal(statuses.at(-1), 'active');
  assert.deepEqual(plain(stream.debug()), { enabled: true, samples: 1 });
  timeout();
  assert.equal(statuses.at(-1), 'noReports');
  stream.stop();
  stream.result(true);
  stream.sample(4300, [0, 0, 1]);
  assert.equal(statuses.at(-1), 'noReports');
  assert.equal(timeout, undefined);

  // SDK 0.0.16 normalizes a void host response to false before main.ts sees it.
  const sdkAck = await sdk.EvenAppBridge.prototype.imuControl.call({ callEvenApp: async () => undefined }, true, 100);
  assert.equal(sdkAck, false);
  const retry = createImuHudStream(DEFAULT_G2_IMU.calibration, s => statuses.push(s), offset => offsets.push(offset));
  retry.result(sdkAck);
  assert.equal(statuses.at(-1), 'refused');
  assert.equal(retry.debug().enabled, false);
  retry.sample(100, [0, 0, 1]);
  assert.equal(statuses.at(-1), 'active');
  assert.equal(retry.debug().enabled, true);
  retry.result(false);
  assert.equal(statuses.at(-1), 'active');
  retry.stop();
});

test('guided IMU probe measures observed cadence, still jitter and held means', () => {
  const report = replay((step, ms) => angles[step].map(value => value + (ms % 200 ? -0.1 : 0.1)));
  assert.equal(report.count, 210);
  assert.equal(report.hz, 10);
  assert.ok(Math.abs(report.still.jitter[0] - 0.1) < 1e-9);
  assert.equal(report.still.min[0], 7.9);
  assert.equal(report.still.max[0], 8.1);
  assert.ok(Math.abs(report.held[1].mean[2] - 22) < 1e-9);
  assert.deepEqual(plain(report.calibration), {
    kind: 'angles', pitch: { axis: 2, span: 24 }, yaw: { axis: 1, span: -24 }, roll: { axis: 0, span: 24 },
  });
  assert.equal(imuVector({ x: 1, y: Infinity, z: 0 }), undefined);
  assert.equal(imuVector({ x: 1, y: 2 }), undefined);
});

test('gravity calibration works in g and m/s², and yaw alone leaves the HUD centered', () => {
  for (const scale of [1, 9.81]) {
    const sample = step => gravity[step].map(v => v * scale);
    const result = replay(sample);
    assert.equal(result.reading, 'gravity');
    assert.equal(result.calibration.magnitude, scale);
    const move = createImuMotion(result.calibration);
    for (let t = 0; t <= 1200; t += 50) assert.equal(move(t, sample(3)), undefined);
    const changes = [];
    for (let t = 1250; t <= 2450; t += 50) {
      const offset = move(t, sample(6));
      if (offset) changes.push(plain(offset));
    }
    assert.deepEqual(changes, [{ x: 12, y: 0, roll: 22 }]);
  }
});

test('physical G2 10 Hz accelerometer poses calibrate gravity, clamp roll to +-25 deg, and return to neutral', () => {
  // Exact means from docs/head-motion.md (Eugene's G2, beta 1.0.352, P100 10 Hz)
  const g2 = [
    [-0.221, -0.040, 0.975], // still (~13 deg neutral pitch)
    [0.551, -0.236, 0.809],  // up
    [-0.699, 0.145, 0.691],  // down
    [-0.116, -0.019, 0.994], // turn left
    [-0.171, -0.057, 0.985], // turn right
    [-0.271, -0.548, 0.788], // tilt left
    [-0.083, 0.439, 0.895],  // tilt right
  ];
  const probe = replay(step => g2[step]);
  assert.equal(probe.reading, 'gravity');
  assert.ok(probe.calibration && probe.calibration.kind === 'gravity');

  const runPose = (pose) => {
    const move = createImuMotion(probe.calibration);
    for (let t = 0; t <= 1000; t += 100) move(t, g2[0]);
    let settled;
    for (let t = 1100; t <= 2600; t += 100) {
      const next = move(t, pose);
      if (next) settled = next;
    }
    let returned;
    for (let t = 2700; t <= 4200; t += 100) {
      const next = move(t, g2[0]);
      if (next) returned = next;
    }
    return { settled: settled && plain(settled), returned: returned && plain(returned) };
  };

  const up = runPose(g2[1]);
  assert.equal(up.settled.y, 8, 'look up reaches max pitch +8');
  assert.deepEqual(up.returned, { x: 0, y: 0, roll: 0 });

  const down = runPose(g2[2]);
  assert.equal(down.settled.y, -8, 'look down reaches min pitch -8');
  assert.deepEqual(down.returned, { x: 0, y: 0, roll: 0 });

  const tiltLeft = runPose(g2[5]);
  assert.equal(tiltLeft.settled.roll, -25, 'tilt left clamps to -25 deg');
  assert.deepEqual(tiltLeft.returned, { x: 0, y: 0, roll: 0 });

  const tiltRight = runPose(g2[6]);
  assert.equal(tiltRight.settled.roll, 25, 'tilt right clamps to +25 deg');
  assert.deepEqual(tiltRight.returned, { x: 0, y: 0, roll: 0 });

  const turnRight = runPose(g2[4]);
  assert.equal(turnRight.settled, undefined, 'yaw turn alone produces no settled drift');
});

test('transient-rate candidates, missing runs and constant data yield no pose calibration', () => {
  const rates = replay((step, elapsed) => step && elapsed < 400 ? [0, 2, 0] : [0, 0, 0]);
  assert.equal(rates.reading, 'rates');
  assert.equal(rates.calibration, undefined);
  assert.equal(replay(() => [0, 0, 1]).reading, 'unknown');
  assert.equal(createImuProbe(0).snapshot().calibration, undefined);
});

test('motion filters spikes, waits for a held pose, clamps, limits writes and returns to center', () => {
  const { calibration } = replay(step => angles[step]);
  const move = createImuMotion(calibration);
  const seen = [];
  for (let t = 0; t <= 3200; t += 50) {
    const value = t === 650 || (t >= 1000 && t < 1850) ? [8, -100, 100] : angles[0];
    const offset = move(t, value);
    if (offset) seen.push([t, plain(offset)]);
  }
  assert.equal(seen.length, 2);
  assert.ok(seen[0][0] >= 1400);
  assert.ok(seen[1][0] - seen[0][0] >= 600);
  assert.deepEqual(seen.map(([, p]) => p), [{ x: 12, y: 8, roll: 0 }, { x: 0, y: 0, roll: 0 }]);
});

test('stopping during a pending enable sends off after enable resolves', async () => {
  const calls = [];
  const enableSent = Promise.withResolvers();
  const enableAck = Promise.withResolvers();
  const offSent = Promise.withResolvers();
  const control = createImuControl((on, pace) => {
    calls.push([on, pace]);
    if (on) {
      enableSent.resolve();
      return enableAck.promise;
    }
    offSent.resolve();
    return Promise.resolve(true);
  });
  const uiEvents = [];
  const gui = { start: () => uiEvents.push('start'), end: () => uiEvents.push('end') };
  const bridge = { rebuildPageContainer: async () => true };
  const probe = createHeadMotionTest(gui, bridge, control, sdk.ImuReportPace.P100, () => assert.fail('cancel should not finish'));
  const started = probe.start();
  await enableSent.promise;
  probe.stop();
  probe.stop();
  enableAck.resolve(true);
  await started;
  await offSent.promise;
  assert.deepEqual(calls, [[true, 100], [false, undefined]]);
  assert.deepEqual(uiEvents, ['start', 'end']);
});
