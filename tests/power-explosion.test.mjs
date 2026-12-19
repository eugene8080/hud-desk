// Power level 200,000,000: overload, then the explosion (docs/power-explosion.md, 2026-12-16).
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import * as sdk from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const {
  randomPowerLevel, buildPowerLevelTimeline, POWER_LEVEL_MAX, POWER_LEVEL_BUILD_FRAMES, POWER_LEVEL_TOTAL_FRAMES,
  POWER_LEVEL_EXPLOSION_SHARE,
} = load('wake-word');
const { buildPowerLevelSoundSchedule, POWER_LEVEL_SOUND_FRAME_MS } = load('power-level-sound');
const {
  createPowerExplosion, isPowerExplosionCancel, powerExplosionTimeline, renderBuildupFrame, renderExplosionFrame, renderExplosionGray,
  explosionScene, POWER_BUILDUP_MS, POWER_EXPLOSION_MS, TAKEOVER_TILES,
  POWER_EXTERNAL_BUILDUP_GRACE_MS, SODIUM_BAND_Y0, SODIUM_BAND_H, EXPLOSION_DISSIPATE_FROM, EXPLOSION_FADED_AT,
} = load('power-level-explosion');
const { explosionSamples, seededRandom, POWER_EXPLOSION_HISS_FROM, POWER_EXPLOSION_HISS_FULL } = load('power-level-explosion-sound');
const flush = () => new Promise(resolve => setImmediate(resolve));

test('readings run 1 .. 200,000,000, never 0, and about 1 in 10 is exactly 200,000,000', () => {
  const rand = seededRandom(42);
  let max = 0, min = Infinity;
  const n = 20_000;
  for (let i = 0; i < n; i++) {
    const v = randomPowerLevel(rand);
    assert.ok(Number.isInteger(v) && v >= 1 && v <= POWER_LEVEL_MAX, `in range: ${v}`);
    min = Math.min(min, v);
    if (v === POWER_LEVEL_MAX) max++;
  }
  assert.equal(POWER_LEVEL_EXPLOSION_SHARE, 0.1);
  const share = max / n;
  assert.ok(share > 0.09 && share < 0.11, `200M share ${(share * 100).toFixed(2)}%`);
  assert.ok(min >= 1 && min < 50, `lowest reading ${min}`);
});

test('at 200M the counter pegs before the end of the scan and OVERLOAD flashes faster and faster', () => {
  let seq = 0;
  const timeline = buildPowerLevelTimeline(POWER_LEVEL_MAX, { rand: () => ((seq++ * 0.271) % 1) });
  assert.equal(timeline.length, POWER_LEVEL_TOTAL_FRAMES);
  assert.ok(Math.abs(POWER_LEVEL_TOTAL_FRAMES * POWER_LEVEL_SOUND_FRAME_MS - 10_000) < 100, 'build-up about 10 s');
  const pegAt = timeline.findIndex(f => f.value === POWER_LEVEL_MAX);
  assert.ok(pegAt > POWER_LEVEL_BUILD_FRAMES * 0.85 && pegAt < POWER_LEVEL_BUILD_FRAMES, `pegs near the end of the scan (frame ${pegAt})`);
  assert.ok(timeline.slice(pegAt).every(f => f.value === POWER_LEVEL_MAX && f.phase === 'overload'), 'stays pegged on OVERLOAD');
  assert.ok(timeline.slice(0, pegAt).every(f => f.value < POWER_LEVEL_MAX && f.phase === 'scan'));
  // Lengths of the lit/dark runs in the lock frames shrink from about 4 frames to 1.
  const lock = timeline.slice(POWER_LEVEL_BUILD_FRAMES).map(f => f.flash);
  const runs = [];
  for (let i = 0, run = 1; i < lock.length; i++, run++) if (lock[i + 1] !== lock[i]) { runs.push(run); run = 0; }
  assert.ok(runs[0] >= 3, `first runs are long (${runs})`);
  assert.ok(runs.slice(-4, -1).every(r => r <= 2), `last runs are short (${runs})`);
  assert.equal(timeline.at(-1).flash, true);
  // Below 200M nothing changes: no peg before the lock.
  const lower = buildPowerLevelTimeline(POWER_LEVEL_MAX - 1, { rand: () => 0.5 });
  assert.ok(lower.slice(0, POWER_LEVEL_BUILD_FRAMES).every(f => f.phase === 'scan'));
});

test('the 200M sound speeds the beeps into a continuous tone and drops the lock chime', () => {
  const max = buildPowerLevelSoundSchedule(POWER_LEVEL_MAX);
  const beeps = max.scan.filter(cue => cue.kind === 'beep');
  const gaps = beeps.slice(1).map((b, i) => b.at - beeps[i].at);
  assert.ok(Math.min(...gaps) <= 0.05, `beeps reach 50 ms apart (${Math.min(...gaps).toFixed(3)})`);
  const scanTone = max.scan.find(cue => cue.kind === 'tone');
  assert.ok(scanTone && scanTone.at < beeps.at(-1).at, 'the tone starts while the beeps are still running');
  assert.ok(Math.abs(scanTone.at + scanTone.duration - max.scanEnd) < 1e-9, 'and lasts to the lock');
  const lockTone = max.lock.find(cue => cue.kind === 'tone');
  assert.ok(lockTone && lockTone.at === 0 && Math.abs(lockTone.duration - (max.end - max.scanEnd)) < 1e-9, 'tone through the lock');
  assert.ok(!max.lock.some(cue => cue.kind === 'lock'), 'no lock chime');
  const pulses = max.lock.filter(cue => cue.kind === 'overload');
  const pulseGaps = pulses.slice(1).map((p, i) => p.at - pulses[i].at);
  assert.ok(pulseGaps.every((g, i) => i === 0 || g <= pulseGaps[i - 1] + 1e-9), 'OVERLOAD pulses come closer and closer');
  assert.ok(pulseGaps.at(-1) < pulseGaps[0] / 3);
  // 199,999,999 keeps the earlier overload sound.
  const below = buildPowerLevelSoundSchedule(POWER_LEVEL_MAX - 1);
  assert.ok(below.lock.some(cue => cue.kind === 'lock') && !below.scan.some(cue => cue.kind === 'tone'));
});

test('the sequence is a 10 s build-up and a 10 s explosion, with no static phase', () => {
  const { phases, total } = powerExplosionTimeline();
  assert.equal(phases.map(p => p.phase).join(), 'buildup,explosion');
  assert.ok(Math.abs(phases[0].end - phases[0].start - 10_000) < 100);
  assert.equal(phases[1].end - phases[1].start, 10_000);
  assert.equal(total, POWER_BUILDUP_MS + POWER_EXPLOSION_MS);
  // The cloud dissipates while the hiss comes in, and has faded before the explosion's end.
  assert.equal(EXPLOSION_DISSIPATE_FROM, POWER_EXPLOSION_HISS_FROM);
  assert.ok(EXPLOSION_FADED_AT * 1000 <= POWER_EXPLOSION_MS);
});

test('only exit, stop, back and cancel act, without the wake word and in short utterances', () => {
  for (const said of ['exit', 'Stop.', 'back', 'Cancel!', 'stop it', 'go back', 'Okay Krakora, stop', 'Jarvis exit', 'cancel cancel', 'STOP']) {
    assert.equal(isPowerExplosionCancel(said), true, said);
  }
  for (const said of ['', '   ', 'next', 'go home', 'thanks', 'done', 'stop listening to the music now', 'boom', 'Thank you.',
    'back to the future part two', 'exits', 'stopped', 'close', undefined, null]) {
    assert.equal(isPowerExplosionCancel(said), false, String(said));
  }
});

test('the takeover tiles: four 288 x 144 full-screen tiles, and two Sodium band rectangles at y 72', () => {
  assert.equal(TAKEOVER_TILES.full.length, 4);
  assert.equal(TAKEOVER_TILES.band.length, 2);
  assert.equal(SODIUM_BAND_Y0, 72);
  assert.equal(SODIUM_BAND_H, 144);
  assert.equal(JSON.stringify(TAKEOVER_TILES.band.map(t => [t.xPosition, t.yPosition, t.width, t.height])), '[[0,72,288,144],[288,72,288,144]]');
  const covered = new Set();
  for (const t of TAKEOVER_TILES.full) for (let y = t.yPosition; y < t.yPosition + t.height; y += 8) for (let x = t.xPosition; x < t.xPosition + t.width; x += 8) covered.add(`${x},${y}`);
  assert.equal(covered.size, (576 / 8) * (288 / 8), 'the four tiles cover the screen once');
  // The capture text and the images must make a valid SDK page for both layouts.
  for (const layout of ['full', 'band']) {
    const page = new sdk.RebuildPageContainer({ containerTotalNum: 1 + TAKEOVER_TILES[layout].length,
      textObject: [new sdk.TextContainerProperty({ containerID: 1, containerName: 'boom-input', xPosition: 0, yPosition: 0, width: 576, height: 288, content: ' ', textColor: 0, isEventCapture: 1 })],
      imageObject: TAKEOVER_TILES[layout].map(t => new sdk.ImageContainerProperty({ ...t })) });
    assert.ok(sdk.validateEvenHubPageContainer(page.toJson()).valid, layout);
  }
});

const mean = tiles => tiles.flat().reduce((a, b) => a + b, 0) / tiles.flat().length;
// The four 'full' tiles back into one 576 x 288 screen.
function screen(tiles) {
  const px = new Uint8Array(576 * 288);
  tiles.forEach((tile, k) => {
    const X = (k % 2) * 288, Y = Math.floor(k / 2) * 144;
    for (let y = 0; y < 144; y++) for (let x = 0; x < 288; x++) px[(Y + y) * 576 + X + x] = tile[y * 288 + x];
  });
  return px;
}
// How bright a G2 level looks (0..255): the simulator's glasses captures show levels 1-8 as 96 .. 244 and 9-15 as 255
// (power-level-explosion.ts, PERCEIVED). Brightness checks average this, not the raw level.
const SEEN = [0, 96, 131, 157, 179, 197, 214, 230, 244, 255, 255, 255, 255, 255, 255, 255];
const at = (px, x, y, r = 6) => { let s = 0, n = 0; for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) { s += SEEN[px[yy * 576 + xx] / 17]; n++; } return s / n; };

test('explosion frames use the 16 G2 levels: a glow blooms from the centre, the cloud fades to black', () => {
  const scene = explosionScene();
  const frames = [0, 300, 1500, 4000, 7000, 9800].map(ms => renderExplosionFrame(scene, ms));
  for (const tiles of frames) {
    assert.equal(tiles.length, 4);
    for (const tile of tiles) {
      assert.equal(tile.length, 288 * 144);
      assert.ok(tile.every(v => v % 17 === 0 && v >= 0 && v <= 255));
    }
  }
  // The opening flash is a glow from the centre, not a flat screen: bright core, dark corners, then it spreads.
  const first = screen(frames[0]);
  assert.ok(at(first, 288, 160) > 200, `bright core (${at(first, 288, 160).toFixed(0)})`);
  assert.ok(at(first, 20, 20) < 5 && at(first, 555, 270) < 5, 'dark corners in the first frame');
  const bloom = screen(frames[1]);
  assert.ok(at(bloom, 288 - 200, 160) > at(first, 288 - 200, 160) + 30, 'the glow spreads outward');
  const levels = frames.map(mean);
  assert.ok(levels[2] > 4 && levels[3] > 3, `the cloud stays (${levels.map(l => l.toFixed(1))})`);
  assert.ok(levels[4] < levels[3], 'it thins while it dissipates');
  assert.ok(levels[5] < 0.3, `ends black (${levels[5]})`);
  assert.deepEqual(renderExplosionFrame(scene, 1500), frames[2], 'a frame is a pure function of time');
  assert.notDeepEqual(renderExplosionFrame(scene, 2100), renderExplosionFrame(scene, 2000), 'the cloud moves');
  const timeline = buildPowerLevelTimeline(POWER_LEVEL_MAX, { rand: () => 0.5 });
  const lit = renderBuildupFrame(timeline.at(-1)), early = renderBuildupFrame(timeline[3]);
  assert.equal(lit.length, 2);
  assert.ok(mean(lit) > mean(early), 'the lit OVERLOAD box is brighter than an early scan frame');
});

// Eugene, 2026-12-16: "the first cloud which has edges that are too sharp". Along rays out of the cloud, the
// boundary must be a band of scattered specks (dither), not one step from a lit level to black.
test('the cloud has a soft, broken edge, not a hard rim', () => {
  const scene = explosionScene();
  for (const ms of [1200, 2500, 4000]) {
    const px = screen(renderExplosionFrame(scene, ms));
    let isolated = 0, lit = 0, hardSteps = 0;
    for (let y = 1; y < 287; y++) {
      for (let x = 1; x < 575; x++) {
        const v = px[y * 576 + x];
        if (!v) continue;
        lit++;
        const n = (px[y * 576 + x - 1] ? 1 : 0) + (px[y * 576 + x + 1] ? 1 : 0) + (px[(y - 1) * 576 + x] ? 1 : 0) + (px[(y + 1) * 576 + x] ? 1 : 0);
        if (n <= 1) isolated++;
        // A hard rim: a bright pixel (>= 136) right next to black.
        if (v >= 136 && (!px[y * 576 + x - 1] || !px[y * 576 + x + 1])) hardSteps++;
      }
    }
    assert.ok(lit > 2000, `${ms} ms: a cloud is drawn (${lit})`);
    assert.ok(isolated / lit > 0.04, `${ms} ms: the edge breaks into specks (${(isolated / lit * 100).toFixed(1)}%)`);
    assert.ok(hardSteps / lit < 0.01, `${ms} ms: no bright pixel sits against black (${(hardSteps / lit * 100).toFixed(2)}%)`);
  }
});

test('the explosion sound is 10 s: a boom that decays, then the hiss under the fade, silent at the end', () => {
  const rate = 16_000;
  const boom = explosionSamples(rate);
  assert.equal(boom.length, 10 * rate);
  const part = (from, to) => boom.slice(Math.round(from * rate), Math.round(to * rate));
  const rms = (from, to) => Math.sqrt(part(from, to).reduce((a, v) => a + v * v, 0) / ((to - from) * rate));
  // Zero crossings a second: the rumble is low (few crossings), the hiss is high-passed noise (thousands).
  const crossings = (from, to) => { const s = part(from, to); let n = 0; for (let i = 1; i < s.length; i++) if ((s[i] >= 0) !== (s[i - 1] >= 0)) n++; return n / (to - from); };
  assert.ok(boom.every(v => Math.abs(v) <= 1));
  assert.ok(rms(0, 1) > rms(3, 4), `decays (${[rms(0, 1), rms(3, 4)].map(v => v.toFixed(3))})`);
  assert.ok(crossings(2, 3) < 2000, `rumble before the fade (${crossings(2, 3).toFixed(0)} crossings/s)`);
  assert.ok(POWER_EXPLOSION_HISS_FULL < 8);
  assert.ok(crossings(8, 8.8) > 5000 && rms(8, 8.8) > 0.05, `hiss under the fading cloud (${crossings(8, 8.8).toFixed(0)}/s, rms ${rms(8, 8.8).toFixed(3)})`);
  assert.ok(rms(9.85, 10) < rms(8, 8.8) / 5 && Math.abs(boom.at(-1)) < 1e-3, 'fades to silence at the end');
  assert.deepEqual(Array.from(explosionSamples(rate).slice(0, 100)), Array.from(boom.slice(0, 100)), 'same seed, same sound');
  assert.throws(() => explosionSamples(100));
});

// A fake clock and glasses for the controller: each tile write takes 150 ms (G2-like), sleeps wait on the clock.
function harness({ cancelAt, cancelAfterWrites = 3, own = true } = {}) {
  let now = 0;
  const timers = [];
  const events = [];
  let explosion;
  let writesInPhase = 0, phase;
  const deps = {
    now: () => now,
    sleep: ms => new Promise(resolve => timers.push({ at: now + ms, resolve })),
    async cover(layout) { events.push(['cover', layout]); return true; },
    async write(layout, index, pixels) {
      now += 150;
      events.push(['write', layout, index, pixels.length, phase]);
      if (phase === cancelAt && ++writesInPhase === cancelAfterWrites) void explosion.cancel();
      return true;
    },
    async uncover(restore) { events.push(['uncover', restore, now]); },
    phase(next, detail) { phase = next; writesInPhase = 0; events.push(['phase', next, detail.end, now]); },
    buildupFrame(index) { events.push(['frame', index]); },
    cancelExternal() { events.push(['cancelExternal']); },
  };
  explosion = createPowerExplosion(deps);
  return {
    explosion, events,
    get now() { return now; },
    async run(done) {
      for (let i = 0; i < 100_000; i++) {
        await flush();
        if (await Promise.race([done.then(() => true), flush().then(() => false)])) return done;
        if (!timers.length) continue;
        timers.sort((a, b) => a.at - b.at);
        const next = timers.shift();
        now = Math.max(now, next.at);
        next.resolve();
      }
      assert.fail('the sequence did not end');
    },
    advance(ms) { now += ms; },
    timers,
  };
}

test('the own build-up runs build-up then explosion, then restores the page once with no static phase', async () => {
  const h = harness();
  const done = h.explosion.begin(true);
  assert.equal(h.explosion.active(), true);
  assert.equal(h.explosion.begin(true), undefined, 'a second start while one runs is ignored');
  assert.equal(await h.run(done), 'done');
  assert.equal(h.explosion.active(), false);
  const phases = h.events.filter(e => e[0] === 'phase').map(e => e[1]);
  assert.deepEqual(phases, ['buildup', 'explosion', 'end']);
  assert.deepEqual(h.events.filter(e => e[0] === 'cover').map(e => e[1]), ['band', 'full']);
  const uncovers = h.events.filter(e => e[0] === 'uncover');
  assert.deepEqual(uncovers.map(e => e[1]), [true]);
  const at = Object.fromEntries(h.events.filter(e => e[0] === 'phase').map(e => [e[1], e[3]]));
  assert.ok(Math.abs(at.explosion - at.buildup - POWER_BUILDUP_MS) < 400, `build-up ${at.explosion - at.buildup} ms`);
  assert.ok(Math.abs(at.end - at.explosion - POWER_EXPLOSION_MS) < 700, `explosion ${at.end - at.explosion} ms`);
  // The page comes back right after the explosion: the last event is the restore, at the end of the explosion.
  assert.equal(h.events.at(-1)[0], 'uncover');
  assert.ok(h.events.at(-1)[2] - at.explosion < POWER_EXPLOSION_MS + 700);
  const writes = h.events.filter(e => e[0] === 'write');
  assert.ok(writes.filter(w => w[4] === 'explosion').every(w => w[1] === 'full' && w[3] === 288 * 144));
  assert.deepEqual([...new Set(writes.map(w => w[4]))], ['buildup', 'explosion']);
  assert.ok(new Set(writes.filter(w => w[4] === 'explosion').map(w => w[2])).size === 4, 'every explosion tile is written');
  const frames = h.events.filter(e => e[0] === 'frame').map(e => e[1]);
  assert.equal(frames[0], 0);
  assert.equal(frames.at(-1), POWER_LEVEL_TOTAL_FRAMES - 1, 'the build-up sound reaches the last frame');
});

// Every phase there is, and the explosion early (the bloom) and late (the cloud dissipating, under the hiss).
for (const [cancelAt, own, cancelAfterWrites] of [['buildup', true, 3], ['explosion', true, 3], ['explosion', true, 60],
  ['explosion', false, 3], ['explosion', false, 60]]) {
  test(`cancel during the ${cancelAt} (${own ? 'own' : 'HUD'} build-up, write ${cancelAfterWrites}) stops at once and restores the page`, async () => {
    const h = harness({ cancelAt, own, cancelAfterWrites });
    const done = h.explosion.begin(own);
    if (!own) setImmediate(() => h.explosion.explode());
    assert.equal(await h.run(done), 'cancelled');
    const cancelIndex = h.events.findIndex(e => e[0] === 'phase' && e[1] === 'end');
    assert.equal(h.events[cancelIndex][2], 'cancelled');
    assert.ok(!h.events.slice(cancelIndex).some(e => e[0] === 'write' || e[0] === 'cover'), 'no writes after the cancel');
    assert.deepEqual(h.events.filter(e => e[0] === 'uncover').map(e => e[1]), [true]);
    assert.ok(!h.events.some(e => e[0] === 'cancelExternal'), 'the HUD build-up had already ended');
    const phases = h.events.filter(e => e[0] === 'phase').map(e => e[1]);
    assert.equal(phases.at(-2), cancelAt);
    if (cancelAfterWrites === 60) {
      const explosionAt = h.events.find(e => e[0] === 'phase' && e[1] === 'explosion')[3];
      assert.ok(h.events[cancelIndex][3] - explosionAt > EXPLOSION_DISSIPATE_FROM * 1000, 'cancelled while the cloud dissipates');
    }
  });
}

test('the HUD build-up: explode() starts the explosion; a cancel before it stops the HUD animation', async () => {
  const h = harness();
  const done = h.explosion.begin(false);
  await flush();
  assert.deepEqual(h.events.map(e => e[0]), ['phase'], 'nothing covers the HUD during its own build-up');
  assert.equal(h.explosion.phase(), 'buildup');
  await h.explosion.cancel();
  assert.equal(await done, 'cancelled');
  assert.deepEqual(h.events.map(e => e[0]), ['phase', 'cancelExternal', 'phase', 'uncover']);

  // Without explode() (a dropped animator) the explosion starts after the build-up and a grace period.
  const late = harness();
  const lateDone = late.explosion.begin(false);
  await flush();
  const run = late.run(lateDone);
  assert.equal(await run, 'done');
  const explosionAt = late.events.find(e => e[0] === 'phase' && e[1] === 'explosion')[3];
  assert.equal(explosionAt, POWER_BUILDUP_MS + POWER_EXTERNAL_BUILDUP_GRACE_MS);
});

test('a refused cover ends the sequence and restores', async () => {
  const h = harness();
  const explosion = createPowerExplosion({ ...{
    now: () => 0, sleep: async () => {}, cover: async () => false, write: async () => true,
    uncover: async restore => { h.events.push(['uncover', restore]); }, phase: (p, d) => h.events.push(['phase', p, d.end]),
  } });
  assert.equal(await explosion.begin(true), 'failed');
  assert.deepEqual(h.events, [['phase', 'end', 'failed'], ['uncover', true]]);
});

// The screen-timeout cover keeps the page underneath and puts it back exactly.
function coverSetup() {
  let now = 0;
  const timers = new Map();
  const loadSdk = appLoader({ stubs: { '@evenrealities/even_hub_sdk': sdk }, globals: {
    Uint8Array, ArrayBuffer, setTimeout(fn, delay) { timers.set(fn, now + delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  } });
  const { createScreenTimeout } = loadSdk('screen-timeout');
  const { emptyMirror } = loadSdk('glasses-mirror');
  const mirror = emptyMirror();
  const calls = [];
  const timeout = createScreenTimeout(mirror, () => {}, assert.fail);
  const bridge = timeout.attach({
    async rebuildPageContainer(page) { calls.push(['page', page]); return true; },
    async textContainerUpgrade(text) { calls.push(['text', text]); return true; },
    async updateImageRawData(image) { calls.push(['image', image]); return 'success'; },
    async audioControl() { return true; },
    async shutDownPageContainer() { assert.fail('the cover must keep the app open'); },
  });
  const page = new sdk.RebuildPageContainer({ containerTotalNum: 2,
    textObject: [new sdk.TextContainerProperty({ containerID: 1, containerName: 'reader', width: 576, height: 288,
      xPosition: 0, yPosition: 0, content: 'Reader page 3', isEventCapture: 1, textColor: 4 })],
    imageObject: [new sdk.ImageContainerProperty({ containerID: 2, containerName: 'tile', xPosition: 0, yPosition: 0, width: 20, height: 20 })],
  });
  return { timeout, bridge, page, calls, mirror, async advance(ms) {
    now += ms;
    for (const [fn, due] of timers) if (due <= now) { timers.delete(fn); fn(); }
    await flush();
  } };
}

test('the cover sends app writes to the logical page only, pauses the timeout, and restores the latest page', async () => {
  const { timeout, bridge, page, calls, mirror, advance } = coverSetup();
  timeout.use('30s');
  await bridge.rebuildPageContainer(page);
  await bridge.updateImageRawData(new sdk.ImageRawDataUpdate({ containerID: 2, containerName: 'tile', imageData: Array(400).fill(17) }));
  const cover = new sdk.RebuildPageContainer({ containerTotalNum: 2,
    textObject: [new sdk.TextContainerProperty({ containerID: 1, containerName: 'boom-input', xPosition: 0, yPosition: 0, width: 576, height: 288, content: ' ', textColor: 0, isEventCapture: 1 })],
    imageObject: [new sdk.ImageContainerProperty({ containerID: 2, containerName: 'boom-0', xPosition: 0, yPosition: 0, width: 288, height: 144 })] });
  calls.length = 0;
  assert.equal(await timeout.cover(cover), true);
  assert.equal(timeout.covered(), true);
  assert.equal(await timeout.coverImage(new sdk.ImageRawDataUpdate({ containerID: 2, containerName: 'boom-0', imageData: Array(288 * 144).fill(255) })), 'success');
  // App writes during the cover: only the mirror changes.
  await bridge.textContainerUpgrade(new sdk.TextContainerUpgrade({ containerID: 1, containerName: 'reader', content: 'Reader page 4' }));
  await bridge.updateImageRawData(new sdk.ImageRawDataUpdate({ containerID: 2, containerName: 'tile', imageData: Array(400).fill(34) }));
  assert.deepEqual(calls.map(c => c[0]), ['page', 'image'], 'only the cover page and its tile reached the glasses');
  assert.equal(mirror.items.find(i => i.name === 'reader').content, 'Reader page 4');
  assert.equal(timeout.consumeInput(), false, 'input does not wake or restore during the cover');
  await advance(120_000);
  assert.deepEqual(calls.map(c => c[0]), ['page', 'image'], 'the timeout does not blank a covered screen');
  calls.length = 0;
  await timeout.uncover();
  assert.equal(timeout.covered(), false);
  assert.equal(calls[0][0], 'page');
  assert.equal(calls[0][1].textObject[0].content, 'Reader page 4', 'the restored page has the change made under the cover');
  assert.deepEqual(Array.from(calls.at(-1)[1].imageData), Array(400).fill(34));
  assert.equal(await timeout.coverImage(new sdk.ImageRawDataUpdate({ containerID: 2, containerName: 'boom-0', imageData: [] })), undefined, 'cover writes stop after uncover');
  // The timeout runs again after the cover.
  calls.length = 0;
  await advance(30_000);
  assert.equal(calls.at(-1)?.[1].textObject?.[0].containerName, 'sleep-input');
});

test('uncover without restore leaves the glasses for the next rebuild', async () => {
  const { timeout, bridge, page, calls } = coverSetup();
  await bridge.rebuildPageContainer(page);
  await timeout.cover(page);
  calls.length = 0;
  await timeout.uncover(false);
  assert.equal(calls.length, 0);
  assert.equal(timeout.covered(), false);
  await bridge.textContainerUpgrade(new sdk.TextContainerUpgrade({ containerID: 1, containerName: 'reader', content: 'live' }));
  assert.equal(calls.length, 1, 'app writes reach the glasses again');
});

test('a held wake window takes utterances without the wake word until closed', async () => {
  let now = 0, next = 0, captureBytes = 0, utterance = '', follow = false;
  const timers = new Map(), heard = [], phases = [];
  const { createWakeWord } = appLoader({ globals: { crypto: globalThis.crypto, Uint8Array,
    performance: { now: () => now },
    setTimeout(callback, delay) { timers.set(++next, { callback, at: now + delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  } })('wake-word');
  const tick = async ms => {
    now += ms;
    for (const [id, { callback, at }] of [...timers]) if (at <= now && timers.delete(id)) callback();
    await flush();
  };
  const wake = createWakeWord({
    mic: async () => true,
    packet: async (_id, action, pcm) => {
      if (action === 'follow') { follow = true; captureBytes = 0; utterance = ''; return { detected: false, capture: true }; }
      if (action === 'capture') {
        const start = captureBytes;
        captureBytes += pcm.length;
        if (utterance) return { detected: false, ...(follow && { startBytes: start }), endBytes: captureBytes };
      }
      return { detected: false };
    },
    transcribe: async () => utterance,
    command: async (command, _active, _failed, text) => { heard.push(text); return Boolean(command); },
    phaseChanged: phase => { phases.push(phase); }, followUpMs: () => 0, error: assert.fail,
  });
  const feed = async (text = '') => { utterance = text; wake.audio(new Uint8Array(5120)); await flush(); };
  wake.update(true);
  await flush();
  assert.equal(wake.phase(), 'listening');
  wake.openWindow(now + 25_000);
  assert.equal(wake.phase(), 'followup', 'the window opens with no wake word');
  assert.equal(wake.holdingWindow(), true);
  for (const said of ['boom', 'next', 'thanks']) {
    await feed(said);
    await tick(0);
    assert.equal(wake.phase(), 'followup', `still holding after "${said}" (follow-up setting Off)`);
  }
  assert.deepEqual(heard, ['boom', 'next', 'thanks']);
  wake.closeWindow();
  assert.equal(wake.holdingWindow(), false);
  await tick(400);
  assert.equal(wake.phase(), 'listening', 'back to the wake word');
  // A window asked for while the detector restarts opens once it listens.
  wake.interrupt();
  wake.openWindow(now + 5_000);
  await tick(400);
  assert.equal(wake.phase(), 'followup');
  await tick(5_000);
  await tick(0);
  assert.equal(wake.phase(), 'listening', 'the window ends at its deadline');
  wake.update(false);
});

test('the explosion as one grey picture (the phone draws it): 576 x 288, 0..255, the same frame the glasses tiles are cut from', () => {
  const scene = explosionScene();
  const gray = renderExplosionGray(scene, 1500);
  assert.equal(gray.w, 576);
  assert.equal(gray.h, 288);
  assert.equal(gray.px.length, 576 * 288);
  assert.ok(gray.px.some(v => v > 100), 'a fireball at 1.5 s');
  assert.deepEqual(renderExplosionGray(scene, 1500).px, gray.px, 'a pure function of time');
  assert.ok(renderExplosionGray(scene, 9900).px.every(v => v === 0), 'black by the end');
});

test('one run plan for the glasses and the phone: the timeline, the pace and the explosion length (Eugene, 2026-12-18)', () => {
  const { powerLevelRunPlan, POWER_BUILDUP_FRAME_MS } = load('power-level-explosion');
  const normal = powerLevelRunPlan(35_000, 145);
  assert.equal(normal.timeline.length, POWER_LEVEL_TOTAL_FRAMES);
  assert.equal(normal.frameMs, 145);
  assert.equal(normal.buildMs, POWER_LEVEL_TOTAL_FRAMES * 145);
  assert.ok(normal.buildMs > 9_900 && normal.buildMs < 10_100, 'about 10 s');
  assert.deepEqual([normal.explodes, normal.explosionMs, normal.totalMs], [false, 0, normal.buildMs]);
  // The two-band style paces its run at 125 ms: the same frames, a shorter clock.
  assert.equal(powerLevelRunPlan(35_000, 125).buildMs, POWER_LEVEL_TOTAL_FRAMES * 125);
  // The maximum adds the 10 s explosion; a bad pace falls back to the default.
  const max = powerLevelRunPlan(POWER_LEVEL_MAX);
  assert.deepEqual([max.explodes, max.explosionMs, max.frameMs], [true, POWER_EXPLOSION_MS, POWER_BUILDUP_FRAME_MS]);
  assert.equal(max.totalMs, max.buildMs + POWER_EXPLOSION_MS);
  assert.equal(powerLevelRunPlan(5, Number.NaN).frameMs, POWER_BUILDUP_FRAME_MS);
  // Both runs take the plan from this function (a second copy of the numbers would drift).
  const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  assert.ok(main.includes('const plan = powerLevelRunPlan(value, isTwoBandHud(owner) ? hudBands().frameMs : hudJarvisFrameMs(styleId));'));
  assert.ok(main.includes('const frameMs = plan.frameMs;'));
  assert.ok(main.includes('powerRun: { plan: value => powerLevelRunPlan(value, powerRunFrameMs()) },'));
  assert.ok(!main.includes('const timeline = buildPowerLevelTimeline(value);'), 'the glasses no longer build their own timeline');
});
