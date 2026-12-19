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
  await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'okay_krakora.onnx']
    .map(name => writeFile(join(folder, name), Buffer.alloc(0))));
  const listening = clip([noise(2000, 0, seeded(11))], floor, seeded(12));
  const hitAfter = listening.length / 25600;
  const log = [];
  const detector = createWakeWord({
    folder, classifier: join(folder, 'okay_krakora.onnx'), traceLevels, log: line => log.push(line),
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
  // The default phrase "Okay Krakora", its Whisper mishearings (assistant-name.ts KRAKORA_MISHEARINGS) and, for
  // migration, the old wake word.
  for (const text of ['Okay Krakora.', 'okay krakora', 'Krakora?', 'OK, Krakora!', 'Hey Krakora.', 'Okay, cracora.',
    'Okay Krakow a.', 'Okay Cora.', "Krakora's", 'Okay Krakora, okay Krakora.', 'Krakora, Krakora', 'OK Krakora please',
    'Hey Jarvis.', 'Jarvis?']) {
    assert.equal(matchWakeCommand(text), 'ack', text);
    assert.equal(isWakeWordOnly(text), true, text);
  }
  for (const [text, expected] of [['Okay Krakora, coding.', 'coding'], ['Krakora, next.', 'next'], ['OK Krakora go home', 'hud'],
    ['okay krakora okay krakora previous module', 'previousModule'], ['Okay Krakora, number four', { select: 4 }],
    ['Okay cracora, next.', 'next'], ['Hey Jarvis, coding.', 'coding']]) {
    assert.deepEqual(JSON.parse(JSON.stringify(matchWakeCommand(text))), expected, text);
  }
  for (const text of ['', 'hey', 'okay', 'Krakora is great', 'hey there', 'Travis', 'jar', 'cracker']) {
    assert.notEqual(matchWakeCommand(text), 'ack', text);
    assert.equal(isWakeWordOnly(text), false, text);
  }
  assert.equal(wakeCommandLabel('ack'), 'ack');
  assert.match(wakeTimingLine('ack', { capture: 900 }, {}, 'Okay Krakora.', false), /^Wake ack total=900ms capture=900ms words=2$/);

  const phases = [], actions = [];
  const wake = controller({
    mic: async () => true,
    packet: async (_id, action) => {
      actions.push(action);
      return action === 'score' ? { detected: true, capture: true }
        : action === 'follow' ? { detected: false, capture: true }
          : action === 'capture' ? { detected: false, speechBytes: 2560, endBytes: 5120 } : { detected: false };
    },
    transcribe: async () => 'Okay Krakora.',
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

// "Wait for a command" (Eugene, 2026-12-16, beta 1.0.393). Log: 8 of 9 wakes ended no-speech at 1.52 s while he
// waited for the cue (painted 120-895 ms after the wake); one with onset at 1.4 s was cut at 2.4 s by the cap counted
// from the wake. A paced capture waits from the cue and caps 2.5 s from the onset.
const CUE_MS = 500;
// Feed a clip as the app does: `wait` is 0 until the cue shows, then the cue + the wait, in bytes.
function pacedReplay(endpoint, pcm, waitMs, cueMs = CUE_MS) {
  for (const packet of packets(pcm)) {
    const sent = (packet.offset + packet.pcm.length) / BYTES_PER_MS;
    const wait = sent <= cueMs ? 0 : (cueMs + waitMs) * BYTES_PER_MS;
    const answer = endpoint.push(packet.pcm, { wait });
    if (answer.endBytes !== undefined) return { ...answer, at: sent, reason: endpoint.reason() };
  }
  return undefined;
}

test('a paced wake waits for the chosen time after the cue: onset at 1.4, 4 and 9 s with 3, 5, 10 and 15 s', () => {
  const floor = 350; // The G2 room level in the 1.0.393 log (floor 320-438).
  for (const waitS of [3, 5, 10, 15]) {
    for (const onsetMs of [1400, 4000, 9000]) {
      const fixture = command({ floor, words: SHORT_COMMANDS.coding, lead: onsetMs, total: CUE_MS + waitS * 1000 + 3000, seed: onsetMs + waitS });
      const end = pacedReplay(createEndpoint({ floor: warmFloor(floor) }), fixture.pcm, waitS * 1000);
      const label = `wait ${waitS} s, onset ${onsetMs} ms`;
      assert.ok(end, `${label}: no end`);
      if (onsetMs < CUE_MS + waitS * 1000) {
        assert.equal(end.reason, 'silence', label);
        assert.ok(end.at - fixture.speechEnd <= END_WITHIN_MS && end.speechBytes / BYTES_PER_MS >= fixture.speechEnd - 80, `${label}: ${end.at}`);
      } else {
        assert.deepEqual([end.reason, end.endBytes, end.noSpeech], ['no-speech', 0, true], label);
        assert.ok(Math.abs(end.at - (CUE_MS + waitS * 1000)) <= 80, `${label}: gave up at ${end.at} ms`);
      }
    }
  }
});

test('a paced wake does not give up before the cue shows, however late', () => {
  const pcm = clip([noise(6000, 0, seeded(41))], 350, seeded(42));
  const end = pacedReplay(createEndpoint({ floor: warmFloor(350) }), pcm, 3000, 2500);
  assert.equal(end.reason, 'no-speech');
  assert.ok(Math.abs(end.at - 5500) <= 80, `${end.at}`);
});

test('a paced command is capped 2.5 s after its onset, not after the wake', () => {
  for (const onsetMs of [1400, 4000]) {
    const fixture = command({ floor: 350, words: [[4000, 1]], lead: onsetMs, total: onsetMs + 6000, seed: 51 });
    const endpoint = createEndpoint({ floor: warmFloor(350) });
    const end = pacedReplay(endpoint, fixture.pcm, 10_000);
    assert.equal(end.reason, 'cap', `onset ${onsetMs}`);
    // The onset the bridge found (the slow one-syllable envelope crosses 3 x floor a little after the word starts).
    const found = Number(endpoint.report().match(/onset=(\d+)ms/)[1]);
    assert.ok(found >= onsetMs && found < onsetMs + 800, `onset ${onsetMs}: found at ${found}`);
    const cutAt = end.endBytes / BYTES_PER_MS;
    assert.ok(cutAt >= found + 2500 && cutAt <= found + 2520, `onset ${found}: cut at ${cutAt}`);
    assert.equal(end.noSpeech, undefined);
  }
  // Without `wait` (an app of 1.0.394 or older) a wake capture keeps the 1.0.392 limits: 1.5 s, and 2.5 s from the wake.
  const old = replay(createEndpoint({ floor: warmFloor(350) }), clip([noise(2500, 0, seeded(52))], 350, seeded(53)));
  assert.equal(old.at <= 1600 && old.noSpeech, true);
});

test('the bridge rejects a malformed wait, and logs the wait of a paced capture', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'hud-wake-wait-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'okay_krakora.onnx']
    .map(name => writeFile(join(folder, name), Buffer.alloc(0))));
  const log = [];
  const detector = createWakeWord({
    folder, classifier: join(folder, 'okay_krakora.onnx'), log: line => log.push(line),
    launch: () => spawn(process.execPath, ['-e', `console.log('ready');
      process.stdin.on('data', bytes => console.log(bytes.readUInt32LE(0) ? 'hit' : 'ready'));`],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }),
  });
  t.after(() => detector.close());
  const id = 'd'.repeat(32);
  await detector.request(id, 'start', Buffer.alloc(0));
  for (const wait of [-1, 1.5, Number.NaN, 640001]) {
    await assert.rejects(detector.request(id, 'capture', Buffer.alloc(2560), { wait }), { status: 400 }, String(wait));
  }
  await assert.rejects(detector.request(id, 'score', Buffer.alloc(2560), { wait: 0 }), { status: 400 });
  assert.equal((await detector.request(id, 'score', Buffer.alloc(2560))).detected, true);
  let answer;
  for (let i = 0; i < 40 && answer?.endBytes === undefined; i++) {
    answer = await detector.request(id, 'capture', Buffer.alloc(2560), { wait: i < 5 ? 0 : 2000 * BYTES_PER_MS });
  }
  assert.deepEqual(answer, { detected: false, endBytes: 0, noSpeech: true });
  assert.match(log.find(line => line.includes(' capture ')), /end=no-speech .* heard=2000ms wait=2000ms$/);
});

// The app: the wait starts when the cue is painted, or at wake + the last measured cue delay when the paint is skipped.
async function pacedController({ paint }) {
  let now = 0, next = 0;
  const timers = new Map(), waits = [];
  const { createWakeWord: controller } = appLoader({ globals: { crypto: globalThis.crypto, Uint8Array,
    performance: { now: () => now },
    setTimeout(callback, delay) { timers.set(++next, { callback, at: now + delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  } })('wake-word');
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const tick = async ms => {
    now += ms;
    for (const [id, { callback, at }] of [...timers]) if (at <= now && timers.delete(id)) callback();
    await flush();
  };
  let cueResolve;
  const finished = [];
  const wake = controller({
    mic: async () => true,
    packet: async (_id, action, _pcm, options) => {
      if (action === 'capture') waits.push(options?.wait);
      return action === 'score' ? { detected: true, capture: true } : { detected: false };
    },
    transcribe: async () => '',
    command: async () => { finished.push(now); return false; },
    waitMs: () => 5000,
    phaseChanged: phase => phase === 'command' && paint ? new Promise(resolve => { cueResolve = resolve; }) : undefined,
    error: assert.fail,
  });
  wake.update(true);
  await flush();
  wake.audio(new Uint8Array(5120)); await flush();
  return { wake, waits, tick, flush, finished, cue: async () => { cueResolve?.(); await flush(); },
    feed: async () => { wake.audio(new Uint8Array(2560)); await flush(); } };
}

test('the app starts the wait when the cue is painted, and caps the command at cue + wait + 2.5 s', async () => {
  const app = await pacedController({ paint: true });
  await app.feed();
  assert.equal(app.waits.at(-1), 0, 'no deadline before the cue');
  await app.tick(700);
  await app.cue();
  await app.feed();
  assert.equal(app.waits.at(-1), (700 + 5000) * BYTES_PER_MS);
  await app.tick(700 + 5000 + 2500 - 700 - 1);
  assert.deepEqual(app.finished, [], 'still waiting just before the safety cap');
  await app.tick(1);
  assert.deepEqual(app.finished, [700 + 5000 + 2500]);
  app.wake.update(false);
});

test('a skipped cue paint starts the wait at wake + the measured cue delay', async () => {
  const app = await pacedController({ paint: false });
  await app.feed();
  // No paint has been measured yet in this controller: the default cue delay of 500 ms.
  assert.equal(app.waits.at(-1), (500 + 5000) * BYTES_PER_MS);
  app.wake.update(false);
});

test('"Wait for a command" is 3, 5, 10 or 15 s, 5 s by default', () => {
  const { parseWakeWait, WAKE_WAIT_SECONDS } = appLoader()('wake-word');
  assert.deepEqual([...WAKE_WAIT_SECONDS], [3, 5, 10, 15]);
  for (const [raw, seconds] of [[null, 5], [undefined, 5], ['3', 3], ['5', 5], ['10', 10], ['15', 15], ['7', 5], ['off', 5], ['', 5]]) {
    assert.equal(parseWakeWait(raw), seconds, String(raw));
  }
  const i18n = appLoader()('i18n');
  for (const lang of i18n.LANGS) assert.ok(i18n.dictionaryFor(lang).wakeWait, lang);
});
