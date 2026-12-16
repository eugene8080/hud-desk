import assert from 'node:assert/strict';
import test from 'node:test';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { buildPowerLevelSoundSchedule, createPowerLevelSound, POWER_LEVEL_SOUND_FRAME_MS } = load('power-level-sound');
const { POWER_LEVEL_OVERLOAD, POWER_LEVEL_BUILD_FRAMES, POWER_LEVEL_TOTAL_FRAMES } = load('wake-word');

test('scan beeps accelerate and rise over a vibrato sweep up to the first lock frame', () => {
  const schedule = buildPowerLevelSoundSchedule(35_000);
  assert.equal(schedule.scanEnd, POWER_LEVEL_BUILD_FRAMES * POWER_LEVEL_SOUND_FRAME_MS / 1000);
  assert.equal(schedule.end, POWER_LEVEL_TOTAL_FRAMES * POWER_LEVEL_SOUND_FRAME_MS / 1000);
  const spin = schedule.scan.find(cue => cue.kind === 'spin');
  assert.equal(spin.duration, schedule.scanEnd);
  assert.ok(spin.endFrequency > spin.frequency && spin.vibrato.depth > 0);
  const beeps = schedule.scan.filter(cue => cue.kind === 'beep');
  assert.ok(beeps.length > 10);
  let interval = Infinity;
  for (let i = 1; i < beeps.length; i++) {
    const gap = beeps[i].at - beeps[i - 1].at;
    assert.ok(gap < interval);
    assert.ok(beeps[i].frequency > beeps[i - 1].frequency);
    assert.ok(beeps[i].at + beeps[i].duration <= schedule.scanEnd);
    interval = gap;
  }
});

test('normal lock chimes once and overload adds stuttering pulses at the HUD threshold', () => {
  const normal = buildPowerLevelSoundSchedule(POWER_LEVEL_OVERLOAD - 1);
  const overload = buildPowerLevelSoundSchedule(POWER_LEVEL_OVERLOAD);
  assert.equal(normal.lock[0].at, 0);
  assert.ok(normal.lock.every(cue => cue.kind === 'lock'));
  assert.deepEqual(overload.lock.slice(0, normal.lock.length), normal.lock);
  const alarm = overload.lock.filter(cue => cue.kind === 'overload');
  assert.ok(alarm.length >= 3 && alarm.every(cue => cue.at > 0));
  assert.ok(alarm[2].at - alarm[1].at < alarm[3].at - alarm[2].at);
  assert.ok(alarm.at(-1).at + alarm.at(-1).duration < overload.end - overload.scanEnd);
});

function fakeAudio() {
  const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {} });
  const nodes = [];
  const gains = [];
  return {
    nodes, gains, currentTime: 0, destination: {},
    state: 'suspended',
    async resume() { this.state = 'running'; },
    createGain() {
      const node = { gain: param(), connect() {}, disconnect() { this.disconnected = true; } };
      gains.push(node);
      return node;
    },
    createOscillator() {
      const node = { frequency: param(), connect() {}, disconnect() {},
        start(at) { this.startAt = at; }, stop(at) { this.stopAt = at ?? 'now'; } };
      nodes.push(node);
      return node;
    },
  };
}

test('a voice start skips locked audio once, then a tap unlocks frame-driven sound', async () => {
  const audio = fakeAudio();
  const diagnostics = [];
  let contexts = 0;
  const sound = createPowerLevelSound(() => { contexts++; return audio; }, line => diagnostics.push(line));
  sound.setEnabled(true);
  assert.equal(sound.start(40_000, 145), undefined);
  assert.equal(contexts, 0);
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0], /unavailable or suspended/);

  await sound.unlock();
  const frame = sound.start(40_000, 145);
  assert.equal(audio.nodes.length, 0);
  frame(0);
  const scanCount = audio.nodes.length;
  frame(1);
  assert.equal(audio.nodes.length, scanCount);
  // A delayed HUD frame should move the lock audio to the current audio clock.
  audio.currentTime = 8;
  frame(POWER_LEVEL_BUILD_FRAMES);
  assert.equal(audio.nodes.length, scanCount + 3);
  assert.ok(audio.nodes[scanCount].startAt >= 8);
  sound.stopCommand();
  assert.ok(audio.gains[0].disconnected);
  assert.ok(audio.nodes.every(node => node.stopAt === 'now'));
  frame(POWER_LEVEL_BUILD_FRAMES + 1);
  assert.equal(audio.nodes.length, scanCount + 3);
});

test('preview unlocks and schedules the full effect, and disabling sound stops it', async () => {
  const audio = fakeAudio();
  let contexts = 0;
  const lines = [];
  const sound = createPowerLevelSound(() => { contexts++; return audio; }, line => lines.push(line));
  await sound.preview();
  assert.equal(contexts, 0);
  sound.setEnabled(true);
  await sound.preview();
  assert.equal(contexts, 1);
  assert.ok(audio.nodes.some(node => node.startAt > 9));
  assert.deepEqual(lines, []);
  sound.setEnabled(false);
  assert.ok(audio.gains[0].disconnected);
  // Every stop of a playing sound names its reason in the diagnostics (2026-12-16, the G2 sound cut-out).
  assert.deepEqual(lines, ['Power level sound stopped (preview): power level sound turned off.']);
  assert.equal(sound.start(40_000, 145), undefined);
});

test('leaving the page during preview unlock cancels the pending playback', async () => {
  const audio = fakeAudio();
  let resume;
  audio.resume = () => new Promise(resolve => { resume = resolve; });
  const sound = createPowerLevelSound(() => audio, assert.fail);
  sound.setEnabled(true);
  const preview = sound.preview();
  sound.stop();
  audio.state = 'running';
  resume();
  await preview;
  assert.equal(audio.nodes.length, 0);
});
