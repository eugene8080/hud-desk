// Power level 200,000,000: overload, explosion, static (docs/power-explosion.md, 2026-12-16).
import test from 'node:test';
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
  createPowerExplosion, isPowerExplosionCancel, powerExplosionTimeline, renderBuildupFrame, renderExplosionFrame,
  renderStaticFrame, explosionScene, POWER_BUILDUP_MS, POWER_EXPLOSION_MS, POWER_STATIC_MS, TAKEOVER_TILES,
  POWER_EXTERNAL_BUILDUP_GRACE_MS, SODIUM_BAND_Y0, SODIUM_BAND_H,
} = load('power-level-explosion');
const { explosionSamples, staticSamples, seededRandom } = load('power-level-explosion-sound');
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

test('the sequence is a 10 s build-up, a 10 s explosion and 5 s of static', () => {
  const { phases, total } = powerExplosionTimeline();
  assert.equal(phases.map(p => p.phase).join(), 'buildup,explosion,static');
  assert.ok(Math.abs(phases[0].end - phases[0].start - 10_000) < 100);
  assert.equal(phases[1].end - phases[1].start, 10_000);
  assert.equal(phases[2].end - phases[2].start, 5_000);
  assert.equal(total, POWER_BUILDUP_MS + POWER_EXPLOSION_MS + POWER_STATIC_MS);
});

test('only exit, stop, back and cancel act, without the wake word and in short utterances', () => {
  for (const said of ['exit', 'Stop.', 'back', 'Cancel!', 'stop it', 'go back', 'Hey Jarvis, stop', 'Jarvis exit', 'cancel cancel', 'STOP']) {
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
test('frames use the 16 G2 levels: flash, then rings and debris, then black; static is new snow every frame', () => {
  const scene = explosionScene();
  const frames = [0, 900, 1500, 4000, 9990].map(ms => renderExplosionFrame(scene, ms));
  for (const tiles of frames) {
    assert.equal(tiles.length, 4);
    for (const tile of tiles) {
      assert.equal(tile.length, 288 * 144);
      assert.ok(tile.every(v => v % 17 === 0 && v >= 0 && v <= 255));
    }
  }
  const levels = frames.map(mean);
  assert.ok(levels[0] > 200 && mean(renderExplosionFrame(scene, 350)) > 200, `the white flash holds for 0.4 s (${levels[0].toFixed(1)})`);
  assert.ok(levels[1] < levels[0] && levels[2] > 0.5, `the flash fades, the fireball and rings stay (${levels.map(l => l.toFixed(1))})`);
  assert.ok(levels[4] < 0.5, `ends black (${levels[4]})`);
  assert.deepEqual(renderExplosionFrame(scene, 1500), frames[2], 'a frame is a pure function of time');
  const a = renderStaticFrame(1000), b = renderStaticFrame(1100);
  assert.equal(a.length, 2);
  assert.ok(a.every(tile => tile.length === 288 * 144 && tile.every(v => v % 17 === 0)));
  assert.notDeepEqual(a, b, 'the snow moves');
  assert.ok(mean(a) > 40 && mean(a) < 140, `grey snow (${mean(a).toFixed(1)})`);
  assert.ok(mean(renderStaticFrame(4999)) < 5, 'fades out at the end');
  const timeline = buildPowerLevelTimeline(POWER_LEVEL_MAX, { rand: () => 0.5 });
  const lit = renderBuildupFrame(timeline.at(-1)), early = renderBuildupFrame(timeline[3]);
  assert.equal(lit.length, 2);
  assert.ok(mean(lit) > mean(early), 'the lit OVERLOAD box is brighter than an early scan frame');
});

test('the explosion sound is 10 s, loudest at the start and silent at the end; the hiss is quiet', () => {
  const rate = 16_000;
  const boom = explosionSamples(rate);
  assert.equal(boom.length, 10 * rate);
  const rms = (from, to) => Math.sqrt(boom.slice(from * rate, to * rate).reduce((a, v) => a + v * v, 0) / ((to - from) * rate));
  assert.ok(boom.reduce((m, v) => Math.max(m, Math.abs(v)), 0) <= 0.9 + 1e-6);
  assert.ok(rms(0, 1) > rms(3, 4) && rms(3, 4) > rms(8, 9), `decays (${[rms(0, 1), rms(3, 4), rms(8, 9)].map(v => v.toFixed(3))})`);
  assert.ok(Math.abs(boom.at(-1)) < 1e-3, 'ends silent');
  assert.deepEqual(Array.from(explosionSamples(rate).slice(0, 100)), Array.from(boom.slice(0, 100)), 'same seed, same sound');
  const hiss = staticSamples(rate);
  assert.equal(hiss.length, 5 * rate);
  assert.ok(hiss.every(v => Math.abs(v) <= 1));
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

test('the own build-up runs build-up, explosion, static in order, then restores the page once', async () => {
  const h = harness();
  const done = h.explosion.begin(true);
  assert.equal(h.explosion.active(), true);
  assert.equal(h.explosion.begin(true), undefined, 'a second start while one runs is ignored');
  assert.equal(await h.run(done), 'done');
  assert.equal(h.explosion.active(), false);
  const phases = h.events.filter(e => e[0] === 'phase').map(e => e[1]);
  assert.deepEqual(phases, ['buildup', 'explosion', 'static', 'end']);
  assert.deepEqual(h.events.filter(e => e[0] === 'cover').map(e => e[1]), ['band', 'full', 'band']);
  const uncovers = h.events.filter(e => e[0] === 'uncover');
  assert.deepEqual(uncovers.map(e => e[1]), [true]);
  const at = Object.fromEntries(h.events.filter(e => e[0] === 'phase').map(e => [e[1], e[3]]));
  assert.ok(Math.abs(at.explosion - at.buildup - POWER_BUILDUP_MS) < 400, `build-up ${at.explosion - at.buildup} ms`);
  assert.ok(Math.abs(at.static - at.explosion - POWER_EXPLOSION_MS) < 700, `explosion ${at.static - at.explosion} ms`);
  assert.ok(Math.abs(at.end - at.static - POWER_STATIC_MS) < 400, `static ${at.end - at.static} ms`);
  const writes = h.events.filter(e => e[0] === 'write');
  assert.ok(writes.filter(w => w[4] === 'explosion').every(w => w[1] === 'full' && w[3] === 288 * 144));
  assert.ok(writes.filter(w => w[4] === 'static').every(w => w[1] === 'band'));
  assert.ok(new Set(writes.filter(w => w[4] === 'explosion').map(w => w[2])).size === 4, 'every explosion tile is written');
  const frames = h.events.filter(e => e[0] === 'frame').map(e => e[1]);
  assert.equal(frames[0], 0);
  assert.equal(frames.at(-1), POWER_LEVEL_TOTAL_FRAMES - 1, 'the build-up sound reaches the last frame');
});

for (const [cancelAt, own] of [['buildup', true], ['explosion', true], ['static', true], ['explosion', false]]) {
  test(`cancel during the ${cancelAt} (${own ? 'own' : 'HUD'} build-up) stops at once and restores the page`, async () => {
    const h = harness({ cancelAt, own });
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
