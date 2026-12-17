// Power level 200,000,000: the sound follows what the glasses SHOW (docs/power-explosion.md, "Sound timing").
// Eugene, 2026-12-16, beta 1.0.399 on the G2: "explosion is smooth now. But the audio always cuts out just before the
// 200m number refreshes onto the screen". The G2 acknowledges image writes late (145-900 ms each), so a sound on the
// nominal 145 ms frame clock ended before the frames it led up to were visible, and the boom waited for the explosion
// phase: a silent gap. These tests drive the real sound code through a fake AudioContext that records when each
// source is audible, against fake glasses that acknowledge every write 300-900 ms late.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { POWER_LEVEL_MAX, POWER_LEVEL_BUILD_FRAMES, POWER_LEVEL_TOTAL_FRAMES } = load('wake-word');
const { createPowerLevelSound, POWER_LEVEL_SOUND_FRAME_MS } = load('power-level-sound');
const { createPowerExplosion, POWER_BUILDUP_FRAME_MS, POWER_EXPLOSION_MS, POWER_FIRST_FRAME_GRACE_MS } = load('power-level-explosion');
const { createPowerExplosionSound, createPowerExplosionAudio, seededRandom } = load('power-level-explosion-sound');
const { createHudJarvisAnimator } = load('hud-home/hud-jarvis-anim');
const flush = () => new Promise(resolve => setImmediate(resolve));

// ---- A fake clock with timers (ms) ----------------------------------------------------------------------------------
function fakeClock() {
  const clock = { now: 0, timers: [] };
  clock.setTimer = (fn, ms) => { const t = { at: clock.now + Math.max(0, ms), fn }; clock.timers.push(t); return t; };
  clock.clearTimer = t => { const i = clock.timers.indexOf(t); if (i >= 0) clock.timers.splice(i, 1); };
  clock.sleep = ms => new Promise(resolve => clock.setTimer(resolve, ms));
  // Run until `done` settles: let promises settle, then jump to the next timer.
  clock.run = async done => {
    let settled = false;
    void done.then(() => { settled = true; });
    for (let i = 0; i < 200_000; i++) {
      await flush();
      if (settled) return done;
      if (!clock.timers.length) continue;
      clock.timers.sort((a, b) => a.at - b.at);
      const next = clock.timers.shift();
      clock.now = Math.max(clock.now, next.at);
      next.fn();
    }
    assert.fail('the run did not end');
  };
  return clock;
}

// ---- A fake AudioContext that records the graph and the start/stop times -------------------------------------------
function fakeAudio(clock) {
  const nodes = [];
  const param = value => {
    const p = { value, isParam: true, events: [] };
    for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) {
      p[name] = (...args) => { p.events.push([name, ...args]); };
    }
    return p;
  };
  const ctx = {
    state: 'running', sampleRate: 8000, destination: { kind: 'destination' },
    get currentTime() { return clock.now / 1000; },
    async resume() {},
  };
  const node = (kind, extra) => {
    const n = { kind, out: [], disconnectedAt: undefined, ...extra,
      connect(target) { n.out.push(target); },
      disconnect() { n.disconnectedAt ??= ctx.currentTime; } };
    nodes.push(n);
    return n;
  };
  const source = (kind, extra) => {
    const n = node(kind, extra);
    n.start = t => { n.startAt = t ?? ctx.currentTime; };
    // The last stop() call is the one applied (Web Audio).
    n.stop = t => { n.stopAt = t ?? ctx.currentTime; };
    return n;
  };
  ctx.createGain = () => node('gain', { gain: param(1) });
  ctx.createOscillator = () => source('osc', { type: 'sine', frequency: param(440) });
  ctx.createBufferSource = () => source('buffer', { buffer: null });
  ctx.createBuffer = (_channels, length, rate) => { const data = new Float32Array(length); return { duration: length / rate, getChannelData: () => data }; };

  // When each source is heard: from its start to the earliest of its stop and a disconnect on its way to the speaker.
  // Sources whose output never reaches the destination (vibrato LFOs drive a frequency) are not sounds.
  function audible() {
    const spans = [];
    for (const n of nodes) {
      if (n.startAt === undefined) continue;
      let end = n.kind === 'buffer' ? n.startAt + n.buffer.duration : Infinity;
      if (n.stopAt !== undefined) end = Math.min(end, n.stopAt);
      let reaches = false;
      const walk = (x, cut) => {
        if (x === ctx.destination) { reaches = true; end = Math.min(end, cut); return; }
        if (!x || x.isParam || !x.out) return;
        const c = Math.min(cut, x.disconnectedAt ?? Infinity);
        for (const o of x.out) walk(o, c);
      };
      walk(n, n.disconnectedAt ?? Infinity);
      if (reaches && end > n.startAt) spans.push({ kind: n.kind, from: n.startAt, to: end });
    }
    return spans;
  }
  // The longest stretch in [from, to] (seconds) that no source covers.
  function longestSilence(from, to) {
    const spans = audible().filter(s => s.to > from && s.from < to).sort((a, b) => a.from - b.from);
    let cursor = from, gap = 0, at = from;
    for (const s of spans) {
      if (s.from > cursor && s.from - cursor > gap) { gap = s.from - cursor; at = cursor; }
      cursor = Math.max(cursor, s.to);
    }
    if (to > cursor && to - cursor > gap) { gap = to - cursor; at = cursor; }
    return { gap, at };
  }
  return { ctx, nodes, audible, longestSilence };
}

async function sounds(clock) {
  const audio = fakeAudio(clock);
  const buildup = createPowerLevelSound(() => audio.ctx, () => {});
  buildup.setEnabled(true);
  await buildup.unlock();
  const boom = createPowerExplosionSound(() => buildup.context(), () => {});
  return { audio, buildup, boom };
}

// The takeover's own build-up and the explosion, on glasses that acknowledge each tile write after 300-900 ms and
// rebuild a page in 800 ms.
async function lateTakeoverRun({ seed = 5, failExplosionWrites = false, cancelAt } = {}) {
  const clock = fakeClock();
  const { audio, buildup, boom } = await sounds(clock);
  const events = [];
  const coordinator = createPowerExplosionAudio({
    start: () => buildup.start(POWER_LEVEL_MAX, POWER_BUILDUP_FRAME_MS),
    stopCommand: (fade, reason) => { events.push(['stop', reason, clock.now]); buildup.stopCommand(fade, reason); },
  }, boom);
  const rand = seededRandom(seed);
  let phase;
  let explosion;
  const controller = createPowerExplosion({
    now: () => clock.now,
    sleep: clock.sleep,
    async cover(layout) { await clock.sleep(800); events.push(['cover', layout, clock.now]); return true; },
    async write(layout, index) {
      await clock.sleep(300 + rand() * 600);
      const ok = !(failExplosionWrites && phase === 'explosion');
      if (ok) events.push(['ack', phase, index, clock.now]);
      if (cancelAt && phase === cancelAt.phase && clock.now >= cancelAt.after) void explosion.cancel();
      return ok;
    },
    async uncover() { events.push(['uncover', clock.now]); },
    phase(next, detail) { phase = next; events.push(['phase', next, clock.now]); coordinator.phase(next, detail); },
    buildupFrame(index) { events.push(['frame', index, clock.now]); coordinator.buildupShown(index); },
    shown(which) { events.push(['shown', which, clock.now]); coordinator.shown(which); },
  });
  explosion = controller;
  const done = controller.begin(true);
  const end = await clock.run(done);
  return { end, events, audio, clock };
}

test('late glasses: the build-up tone holds until the boom, which starts with the first explosion frame shown', async () => {
  const { end, events, audio } = await lateTakeoverRun();
  assert.equal(end, 'done');
  const firstAck = events.find(e => e[0] === 'ack' && e[1] === 'explosion')[3];
  const shown = events.find(e => e[0] === 'shown');
  assert.equal(shown[2], firstAck, 'shown is the first acknowledged explosion write');
  const booms = audio.audible().filter(s => s.kind === 'buffer');
  assert.equal(booms.length, 1, 'one boom');
  assert.ok(Math.abs(booms[0].from * 1000 - firstAck) <= 50, `boom ${(booms[0].from * 1000 - firstAck).toFixed(0)} ms after the first explosion ack`);
  // From the first build-up frame shown to well into the boom, never more than 100 ms of silence.
  const firstFrame = events.find(e => e[0] === 'frame')[2];
  const silence = audio.longestSilence(firstFrame / 1000 + 0.5, booms[0].from + 1);
  assert.ok(silence.gap <= 0.1, `longest silence ${(silence.gap * 1000).toFixed(0)} ms at ${silence.at.toFixed(2)} s`);
  // The gap the fix closes is real here: the explosion's first frame shows well after the nominal end of the build-up.
  const buildupAt = events.find(e => e[0] === 'phase' && e[1] === 'buildup')[2];
  assert.ok(firstAck - buildupAt > POWER_LEVEL_TOTAL_FRAMES * POWER_LEVEL_SOUND_FRAME_MS + 900,
    `explosion shown ${firstAck - buildupAt} ms after the build-up began`);
  // The build-up sound is stopped once before the end, by the handover at the boom (one AudioContext, no close).
  const stops = events.filter(e => e[0] === 'stop' && e[2] < booms[0].from * 1000 + 50);
  assert.deepEqual(stops.map(e => e[1]), ['handover to the boom (first explosion frame shown)']);
  assert.equal(audio.nodes.filter(n => n.kind === 'buffer').length, 1);
  // The lock sound started with an acknowledged lock frame, not on the nominal clock.
  const lockFrame = events.find(e => e[0] === 'frame' && e[1] >= POWER_LEVEL_BUILD_FRAMES);
  assert.ok(lockFrame, 'a lock frame was shown');
});

test('late glasses: the explosion runs 10 s from its first shown frame, so the boom and its hiss fade play out', async () => {
  const { events, audio } = await lateTakeoverRun({ seed: 9 });
  const shownAt = events.find(e => e[0] === 'shown')[2];
  const endAt = events.find(e => e[0] === 'phase' && e[1] === 'end')[2];
  assert.ok(endAt - shownAt >= POWER_EXPLOSION_MS, `explosion lasted ${endAt - shownAt} ms after it was shown`);
  assert.ok(endAt - shownAt < POWER_EXPLOSION_MS + 1000, 'and ends with the last pass');
  const boom = audio.audible().find(s => s.kind === 'buffer');
  assert.ok(boom.to - boom.from >= 9.9, `the boom buffer played ${(boom.to - boom.from).toFixed(2)} s (not cut before its fade)`);
  // After the end nothing sounds.
  assert.ok(audio.audible().every(s => s.to <= endAt / 1000 + 0.05), 'all sound stops at the end');
});

test('a cancel while the tone holds before the boom stops all sound and never starts the boom', async () => {
  // Cancel during the explosion phase's cover / before its first write is acknowledged.
  const { end, events, audio } = await lateTakeoverRun({ seed: 3, cancelAt: { phase: 'explosion', after: 0 } });
  assert.equal(end, 'cancelled');
  const endAt = events.find(e => e[0] === 'phase' && e[1] === 'end')[2];
  assert.ok(audio.audible().every(s => s.to <= endAt / 1000 + 0.05), 'silent after the cancel');
});

test('when no explosion write is acknowledged, the boom starts after the grace time anyway', async () => {
  const { events, audio } = await lateTakeoverRun({ seed: 4, failExplosionWrites: true });
  const explosionAt = events.find(e => e[0] === 'phase' && e[1] === 'explosion')[2];
  const shown = events.find(e => e[0] === 'shown');
  assert.equal(shown[2] - explosionAt, POWER_FIRST_FRAME_GRACE_MS);
  const boom = audio.audible().find(s => s.kind === 'buffer');
  assert.ok(Math.abs(boom.from * 1000 - shown[2]) <= 50);
});

// The HUD's own build-up: its animator draws the frames, the sound follows the acknowledged ones (onShown), and the
// explosion follows the animator's end.
test('HUD build-up on late glasses: sound steps with acknowledged frames and holds into the boom', async () => {
  const clock = fakeClock();
  const { audio, buildup, boom } = await sounds(clock);
  const coordinator = createPowerExplosionAudio({ start: () => undefined, stopCommand: fade => buildup.stopCommand(fade) }, boom);
  const rand = seededRandom(17);
  const rendered = [], shownFrames = [];
  let firstExplosionAck;
  const finished = new Promise(resolve => {
    const animator = createHudJarvisAnimator({
      frameMs: POWER_LEVEL_SOUND_FRAME_MS,
      now: () => clock.now,
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
      sendTile: () => new Promise(ack => clock.setTimer(() => ack(true), 300 + rand() * 600)),
    });
    coordinator.phase('buildup', { own: false });
    const soundFrame = buildup.start(POWER_LEVEL_MAX, POWER_LEVEL_SOUND_FRAME_MS);
    animator.animate({
      length: POWER_LEVEL_TOTAL_FRAMES,
      at: index => { rendered.push([index, clock.now]); return [index]; },
    }, {
      frameMs: POWER_LEVEL_SOUND_FRAME_MS,
      onShown: index => { shownFrames.push([index, clock.now]); soundFrame?.(index); },
      // The controller then covers the screen (a page rebuild, 800 ms) and writes the first explosion tile (600 ms).
      onComplete: () => {
        coordinator.phase('explosion', { own: false });
        clock.setTimer(() => { firstExplosionAck = clock.now; coordinator.shown('explosion'); resolve(); }, 1400);
      },
    });
  });
  await clock.run(finished);
  // Frames are shown later than they are drawn, and the sound's lock phase began at the first SHOWN lock frame.
  const firstLockShown = shownFrames.find(([index]) => index >= POWER_LEVEL_BUILD_FRAMES);
  const firstLockDrawn = rendered.find(([index]) => index >= POWER_LEVEL_BUILD_FRAMES);
  assert.ok(firstLockShown[1] > firstLockDrawn[1], 'shown after it was drawn');
  assert.equal(shownFrames.at(-1)[0], POWER_LEVEL_TOTAL_FRAMES - 1, 'the last frame (OVERLOAD at 200M) was shown');
  const lockOscillators = audio.audible().filter(s => s.kind === 'osc' && s.from * 1000 >= firstLockShown[1] - 1);
  assert.ok(lockOscillators.length > 0 && Math.min(...lockOscillators.map(s => s.from)) * 1000 - firstLockShown[1] <= 20,
    'the lock tone starts with the shown lock frame');
  const booms = audio.audible().filter(s => s.kind === 'buffer');
  assert.equal(booms.length, 1);
  assert.ok(Math.abs(booms[0].from * 1000 - firstExplosionAck) <= 50);
  const silence = audio.longestSilence(shownFrames[0][1] / 1000 + 0.5, booms[0].from + 1);
  assert.ok(silence.gap <= 0.1, `longest silence ${(silence.gap * 1000).toFixed(0)} ms at ${silence.at.toFixed(2)} s`);
  // The held tone fades out at the boom, not long after it.
  const tones = audio.audible().filter(s => s.kind === 'osc');
  assert.ok(tones.every(s => s.to <= booms[0].from + 0.1), 'the build-up sound has ended by 100 ms into the boom');
});

test('the Settings sound test still plays on the nominal clock and ends by itself', async () => {
  const clock = fakeClock();
  const { audio, buildup } = await sounds(clock);
  await buildup.preview();
  const spans = audio.audible();
  assert.ok(spans.length > 5, 'cues scheduled');
  const end = POWER_LEVEL_TOTAL_FRAMES * POWER_LEVEL_SOUND_FRAME_MS / 1000 + 0.05;
  assert.ok(spans.every(s => s.to <= end), `every cue ends by the nominal end (${Math.max(...spans.map(s => s.to)).toFixed(2)} s)`);
});
