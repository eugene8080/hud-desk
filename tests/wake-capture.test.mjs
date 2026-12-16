// Hey Jarvis command capture: end of speech and false wakes (2026-12-16, task jarvis-capture).
// Evidence: every command of beta 1.0.389 on the G2 ran to the 2.5 s cap (no timing line had speechEnd), and 39 of 76
// follow-up captures transcribed to no words. Cause: the bridge's noise estimate never learned a room level of 90 RMS or
// more. These tests replay synthetic PCM (tests/fixtures/wake-pcm.mjs) at quiet to loud room levels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEndpoint, createNoiseFloor, createWakeWord } from '../bridge/wake-word.mjs';
import { appLoader } from './app-loader.mjs';
import { BYTES_PER_MS, clip, command, noise, packets, seeded } from './fixtures/wake-pcm.mjs';

const FLOORS = [20, 120, 250, 400];
// End of speech is 440 ms of quiet; the answer comes with the 80 ms frame that completes it.
const END_WITHIN_MS = 540;
const SHORT_COMMANDS = {
  next: [[330, 1]],
  coding: [[420, 2]],
  'go home': [[200, 1], [330, 1]],
  'previous module': [[480, 3], [420, 2]],
};

// The detector before 2026-12-16 (1.0.389), for the comparison below.
function legacyEndpoint() {
  let frames = 0, consecutive = 0, lastSpeech = 0, noiseLevel = 25;
  return pcm => {
    for (let offset = 0; offset < pcm.length && frames < 125; offset += 640) {
      frames++;
      let energy = 0;
      for (let i = offset; i < offset + 640; i += 2) energy += pcm.readInt16LE(i) ** 2;
      const rms = Math.sqrt(energy / 320);
      if (rms >= Math.max(90, 3 * noiseLevel)) {
        consecutive++;
        if (consecutive >= 3 || lastSpeech) lastSpeech = frames;
      } else {
        consecutive = 0;
        noiseLevel = 0.95 * noiseLevel + 0.05 * rms;
      }
    }
    return lastSpeech && frames - lastSpeech >= 22 ? { endBytes: (lastSpeech + 8) * 640 } : {};
  };
}

// A floor that has heard `ms` of the room, as the session's floor has before a wake.
function warmFloor(floorRms, ms = 2000, seed = 99) {
  const floor = createNoiseFloor();
  const endpoint = createEndpoint({ followUp: true, floor });
  endpoint.push(clip([noise(ms, 0, seeded(seed))], floorRms, seeded(seed + 1)));
  return floor;
}

// Feed a clip in 80 ms frames; the first answer with endBytes and the time (ms of audio sent) it came.
function replay(endpoint, pcm) {
  for (const packet of packets(pcm)) {
    const answer = typeof endpoint === 'function' ? endpoint(packet.pcm) : endpoint.push(packet.pcm);
    if (answer.endBytes !== undefined) return { ...answer, at: (packet.offset + packet.pcm.length) / BYTES_PER_MS };
  }
  return undefined;
}

test('the 1.0.389 detector never ends a command once the room is at 90 RMS or more (the G2 log)', () => {
  const { pcm } = command({ floor: 20, words: SHORT_COMMANDS.next });
  assert.ok(replay(legacyEndpoint(), pcm), 'a quiet room still ended');
  for (const floor of [120, 250, 400]) {
    const loud = command({ floor, words: SHORT_COMMANDS.next });
    assert.equal(replay(legacyEndpoint(), loud.pcm), undefined, `floor ${floor}: the old detector ran to the cap`);
  }
});

test('a short command ends within about 0.5 s of the end of speech at every room level', () => {
  for (const floor of FLOORS) {
    for (const [name, words] of Object.entries(SHORT_COMMANDS)) {
      for (const level of [1500, 3000]) {
        const fixture = command({ floor, level, words, seed: floor + level });
        const end = replay(createEndpoint({ floor: warmFloor(floor) }), fixture.pcm);
        const label = `${name} floor=${floor} level=${level}`;
        assert.ok(end, `${label}: no end`);
        assert.equal(end.noSpeech, undefined, label);
        assert.ok(end.at - fixture.speechEnd <= END_WITHIN_MS, `${label}: ended ${end.at - fixture.speechEnd} ms after speech`);
        // The end keeps the whole command: the speech end it reports is at most one 80 ms frame before the real one,
        // and the audio it keeps runs past it.
        assert.ok(end.speechBytes / BYTES_PER_MS >= fixture.speechEnd - 80, `${label}: speech cut at ${end.speechBytes / BYTES_PER_MS}`);
        assert.ok(end.endBytes / BYTES_PER_MS >= fixture.speechEnd, label);
      }
    }
  }
});

test('the pause between two words does not end the command', () => {
  for (const floor of FLOORS) {
    const fixture = command({ floor, words: SHORT_COMMANDS['go home'], gap: 200, seed: 7 });
    const end = replay(createEndpoint({ floor: warmFloor(floor) }), fixture.pcm);
    assert.ok(end && end.speechBytes / BYTES_PER_MS >= fixture.speechEnd - 80, `floor ${floor}: ended in the gap`);
  }
});

test('unbroken speech never raises the floor to its own level: it runs to the 2.5 s cap', () => {
  for (const floor of FLOORS) {
    const fixture = command({ floor, words: [[2300, 1]], lead: 100, seed: 31 });
    assert.equal(replay(createEndpoint({ floor: warmFloor(floor) }), fixture.pcm), undefined, `floor ${floor}`);
  }
});

test('a wake with no speech ends at 1.5 s with no audio, in silence and in room noise', () => {
  for (const floor of [0, ...FLOORS]) {
    const pcm = clip([noise(2500, 0, seeded(3))], floor, seeded(4));
    const end = replay(createEndpoint({ floor: warmFloor(floor) }), pcm);
    assert.deepEqual({ ...end, at: undefined }, { endBytes: 0, noSpeech: true, at: undefined }, `floor ${floor}`);
    assert.ok(end.at <= 1600, `floor ${floor}: ${end.at} ms`);
  }
});

test('room noise opens no follow-up command, and a spoken reply is found and ended', () => {
  for (const floor of FLOORS) {
    const endpoint = createEndpoint({ followUp: true, floor: warmFloor(floor) });
    const quiet = clip([noise(8000, 0, seeded(5))], floor, seeded(6));
    for (const packet of packets(quiet)) assert.deepEqual(endpoint.push(packet.pcm), {}, `floor ${floor}: false onset`);
    const reply = command({ floor, words: SHORT_COMMANDS.coding, lead: 600, seed: 8 });
    let start, end;
    for (const packet of packets(reply.pcm)) {
      const answer = endpoint.push(packet.pcm);
      start ??= answer.startBytes;
      if (answer.endBytes !== undefined) { end = (packet.offset + packet.pcm.length) / BYTES_PER_MS; break; }
    }
    assert.ok(start !== undefined && start / BYTES_PER_MS <= 8000 + reply.speechStart, `floor ${floor}: onset`);
    assert.ok(end !== undefined && end - reply.speechEnd <= END_WITHIN_MS, `floor ${floor}: end ${end}`);
  }
});

// The bridge as the app drives it: listening audio, a wake, then command frames. A fake detector answers 'quiet'
// until the last listening packet, then 'hit'.
async function bridgeSession(t, { floor, words, traceLevels = false }) {
  const folder = await mkdtemp(join(tmpdir(), 'hud-wake-capture-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'hey_jarvis_v0.1.onnx']
    .map(name => writeFile(join(folder, name), Buffer.alloc(0))));
  const listening = clip([noise(2000, 0, seeded(11))], floor, seeded(12));
  const hitAfter = listening.length / 25600;
  const log = [];
  const detector = createWakeWord({
    folder, traceLevels, log: line => log.push(line),
    launch: () => spawn(process.execPath, ['-e', `let n = 0; console.log('ready');
      process.stdin.on('data', bytes => console.log(!bytes.readUInt32LE(0) ? 'ready' : ++n >= ${hitAfter} ? 'hit' : 'quiet'));`],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }),
  });
  t.after(() => detector.close());
  const id = 'c'.repeat(32);
  await detector.request(id, 'start', Buffer.alloc(0));
  let wake;
  for (let offset = 0; offset < listening.length; offset += 25600) wake = await detector.request(id, 'score', listening.subarray(offset, offset + 25600));
  assert.equal(wake.detected, true);
  const fixture = command({ floor, words, seed: 21 });
  let end;
  for (const packet of packets(fixture.pcm)) {
    const answer = await detector.request(id, 'capture', packet.pcm);
    if (answer.endBytes !== undefined) { end = { ...answer, at: (packet.offset + packet.pcm.length) / BYTES_PER_MS }; break; }
  }
  return { end, fixture, log, wake };
}

test('the bridge carries the room level from listening into the capture and logs one level line', async t => {
  const { end, fixture, log, wake } = await bridgeSession(t, { floor: 250, words: SHORT_COMMANDS.next });
  assert.ok(end && end.at - fixture.speechEnd <= END_WITHIN_MS, `ended at ${end?.at}`);
  assert.ok(wake.wakeSilenceMs > 0, 'the wake delay sees the quiet before the wake at a 250 RMS room level');
  const line = log.find(entry => entry.includes(' capture '));
  assert.match(line, /^\[wake-word\] capture session=1 kind=wake end=silence floor=\d+>\d+ peak=\d+ onset=\d+ms speech=\d+ms heard=\d+ms$/);
  const [, before] = line.match(/floor=(\d+)>/);
  assert.ok(Number(before) > 150 && Number(before) < 300, `floor from the listening audio: ${before}`);
});

test('HUD_DESK_WAKE_LEVELS adds the 80 ms level trace to the line, and a no-speech wake is logged as such', async t => {
  const traced = await bridgeSession(t, { floor: 120, words: SHORT_COMMANDS.coding, traceLevels: true });
  const line = traced.log.find(entry => entry.includes(' capture '));
  const [, heard] = line.match(/heard=(\d+)ms/);
  const levels = line.match(/levels=([\d,]+)$/)[1].split(',').map(Number);
  assert.equal(levels.length, Math.ceil(Number(heard) / 80));
  assert.ok(Math.max(...levels) > 1000 && Math.min(...levels) < 400, levels.join(','));
  const silent = await bridgeSession(t, { floor: 120, words: [] });
  assert.equal(silent.end.noSpeech, true);
  assert.match(silent.log.find(entry => entry.includes(' capture ')), /end=no-speech .*onset=none/);
});

// The app's side: a no-speech end skips transcription and returns to listening at once.
test('the app ends a no-speech wake without transcribing and with no command text', async () => {
  let now = 0, next = 0;
  const timers = new Map(), transcribed = [], commands = [], timings = [];
  const { createWakeWord: controller } = appLoader({ globals: { crypto: globalThis.crypto, Uint8Array,
    performance: { now: () => now },
    setTimeout(callback, delay) { timers.set(++next, { callback, at: now + delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  } })('wake-word');
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const wake = controller({
    mic: async () => true,
    packet: async (_id, action) => action === 'score' ? { detected: true, capture: true }
      : action === 'capture' ? { detected: false, endBytes: 0, noSpeech: true } : { detected: false },
    transcribe: async pcm => { transcribed.push(pcm.length); return 'never'; },
    command: async (...args) => { commands.push(args.slice(2, 4)); return false; },
    timing: (command, stages) => timings.push({ command, stages: { ...stages } }),
    phaseChanged() {}, error: assert.fail,
  });
  wake.update(true);
  await flush();
  wake.audio(new Uint8Array(5120)); await flush();
  wake.audio(new Uint8Array(5120)); await flush();
  assert.deepEqual(transcribed, []);
  assert.deepEqual(commands, [[false, '']]);
  assert.equal(timings[0].stages.audio, 0);
  for (const [id, { callback, at }] of [...timers]) if (at <= now && timers.delete(id)) callback();
  await flush();
  assert.equal(wake.phase(), 'listening');
  wake.update(false);
});

test('a repeated wake word is an acknowledgement that opens a fresh command window, also with follow-up Off', async () => {
  const { matchWakeCommand, wakeCommandLabel, wakeTimingLine, isWakeWordOnly, createWakeWord: controller } = appLoader({
    globals: { crypto: globalThis.crypto, Uint8Array, performance: { now: () => 0 },
      setTimeout: () => 0, clearTimeout() {} } })('wake-word');
  for (const text of ['Hey Jarvis.', 'hey jarvis', 'Jarvis?', 'Hey, Jarvis!', 'OK Jarvis.', 'Okay, Jarvis.', 'Hi Jarvis',
    'A Jarvis.', "Jarvis's", 'Hey Jarvis, hey Jarvis.', 'Jarvis, Jarvis', 'Hey Jervis.', 'Hey Jarvis please']) {
    assert.equal(matchWakeCommand(text), 'ack', text);
    assert.equal(isWakeWordOnly(text), true, text);
  }
  for (const [text, expected] of [['Hey Jarvis, coding.', 'coding'], ['Jarvis, next.', 'next'], ['OK Jarvis go home', 'hud'],
    ['hey jarvis hey jarvis previous module', 'previousModule'], ['Hey Jarvis, number four', { select: 4 }]]) {
    assert.deepEqual(JSON.parse(JSON.stringify(matchWakeCommand(text))), expected, text);
  }
  for (const text of ['', 'hey', 'Jarvis is great', 'hey there', 'Travis', 'jar']) {
    assert.notEqual(matchWakeCommand(text), 'ack', text);
    assert.equal(isWakeWordOnly(text), false, text);
  }
  assert.equal(wakeCommandLabel('ack'), 'ack');
  assert.match(wakeTimingLine('ack', { capture: 900 }, {}, 'Hey Jarvis.', false), /^Hey Jarvis ack total=900ms capture=900ms words=2$/);

  const phases = [], actions = [];
  const wake = controller({
    mic: async () => true,
    packet: async (_id, action) => {
      actions.push(action);
      return action === 'score' ? { detected: true, capture: true }
        : action === 'follow' ? { detected: false, capture: true }
          : action === 'capture' ? { detected: false, speechBytes: 2560, endBytes: 5120 } : { detected: false };
    },
    transcribe: async () => 'Hey Jarvis.',
    command: async command => command === 'ack',
    followUpMs: () => 0,
    phaseChanged: phase => { phases.push(phase); },
    error: assert.fail,
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  wake.update(true);
  await flush();
  wake.audio(new Uint8Array(5120)); await flush();
  wake.audio(new Uint8Array(5120)); await flush();
  assert.equal(wake.phase(), 'followup', phases.join(' > '));
  assert.ok(actions.includes('follow'));
  wake.update(false);
});

test('acknowledgements are random and never the same twice in a row', () => {
  const { pickWakeAck } = appLoader()('wake-word');
  const list = ['Yes?', "I'm here", 'Ready and waiting', 'At your service', 'More work, master?'];
  const random = seeded(42);
  let previous;
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const ack = pickWakeAck(list, previous, random);
    assert.notEqual(ack, previous, `pick ${i}`);
    assert.ok(list.includes(ack));
    seen.add(ack);
    previous = ack;
  }
  assert.equal(seen.size, list.length, 'every acknowledgement comes up');
  assert.equal(pickWakeAck(['Yes?'], 'Yes?', () => 0.99), 'Yes?', 'a one-item list still answers');
  assert.equal(pickWakeAck(list, 'Yes?', () => 0), "I'm here", 'the last one is skipped');
  assert.equal(pickWakeAck(list, undefined, () => 0.999999), 'More work, master?');
});

test('every language has at least five distinct acknowledgements that fit the list home after "Jarvis: "', () => {
  const load = appLoader();
  const i18n = load('i18n');
  const { glassTextWidth } = load('text');
  const { WAKE_HOME_LIST_NATIVE } = load('wake-targets');
  for (const lang of i18n.LANGS) {
    const acks = i18n.dictionaryFor(lang).wakeAcks.split('|').map(ack => ack.trim());
    assert.ok(acks.length >= 5 && new Set(acks).size === acks.length && acks.every(Boolean), `${lang}: ${acks}`);
    for (const ack of acks) {
      assert.ok(glassTextWidth(`Jarvis: ${ack}`, () => 21) <= WAKE_HOME_LIST_NATIVE.width, `${lang}: ${ack}`);
    }
  }
});
