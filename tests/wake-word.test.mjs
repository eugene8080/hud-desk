import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUILTIN_THRESHOLD, createWakeWord, customClassifier } from '../bridge/wake-word.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const {
  matchWakeCommand, parseWakeFollowUp, wakeCommandLabel, WAKE_COMMAND_PHRASES, WAKE_COMMANDS,
  WAKE_SECRET_COMMANDS, POWER_LEVEL_MAX, POWER_LEVEL_OVERLOAD, POWER_LEVEL_BUILD_FRAMES,
  POWER_LEVEL_LOCK_FRAMES, POWER_LEVEL_TOTAL_FRAMES, POWER_LEVEL_HOLD_MS,
  randomPowerLevel, buildPowerLevelTimeline, powerLevelJitterSamples,
} = load('wake-word');
const { batteryRate } = load('wake-word-battery');

test('the maximum power phrases are exact and leave navigation typo handling intact', () => {
  assert.deepEqual(Array.from(WAKE_SECRET_COMMANDS.maximumPowerLevel),
    ['maximum power level', 'max power level', 'full power level']);
  for (const phrase of WAKE_SECRET_COMMANDS.maximumPowerLevel) {
    assert.equal(matchWakeCommand(`Okay Krakora, ${phrase}.`), 'maximumPowerLevel', phrase);
  }
  for (const nearMiss of ['maximun power level', 'maximum powre level', 'max power levels', 'full power lever', 'full power', 'maximum power level now']) {
    assert.equal(matchWakeCommand(nearMiss), undefined, nearMiss);
  }
  for (const [command, aliases] of Object.entries(WAKE_COMMANDS)) {
    for (const phrase of aliases) assert.equal(matchWakeCommand(phrase), command, phrase);
  }
  assert.equal(matchWakeCommand('previos page'), 'previous');
  assert.equal(matchWakeCommand('open makrets'), 'markets');
  assert.equal(matchWakeCommand('detect powre level'), 'powerLevel');
});

test('wake matching accepts all commands, handles punctuation and small errors, and rejects sentences', () => {
  const commands = {
    'OPEN CODING!': 'coding', 'open e-mail': 'email', 'open mesaging': 'chat', 'open reeder': 'reader',
    'Open A.I. Chat': 'ai', 'open makrets': 'markets', 'Back to H.U.D.': 'hud', 'Next page.': 'next',
    'previous page please': 'previous', 'please refresh': 'refresh',
  };
  for (const [phrase, command] of Object.entries(commands)) assert.equal(matchWakeCommand(phrase), command, phrase);
  // Navigation only (docs/jarvis-navigation.md): new chat, archive and star are no longer commands.
  for (const phrase of ['I said open reader', 'do not open reader', 'open ai', '', 'next song', 'open the market today',
    'Okay Krakora, new chat', 'archive mail', 'Star this mail.', 'archive', 'star']) {
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
  for (const [phrase, select] of [['select two', 2], ['two', 2], ['number four', 4], ['Select 12!', 12], ['twenty', 20], ['twenty-one', 21]]) {
    assert.equal(matchWakeCommand(phrase)?.select, select);
  }
  for (const phrase of ['select 100', '0', 'send to Alice', 'last 2', 'select 4 and then refresh']) {
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
});

test('Jarvis lists short aliases and distinguishes page, percentage and row numbers', () => {
  // The shown (first) forms; multi-word where the 2026-12-15 Whisper measurement favoured them (docs/voice-commands.md).
  assert.deepEqual(Array.from(WAKE_COMMAND_PHRASES), ['coding', 'email', 'messaging', 'open reader', 'ai chat', 'markets',
    'go home', 'next', 'previous', 'refresh page', 'stop listening',
    'back', 'next module', 'previous module', 'open menu', 'recent', 'voice commands']);
  assert.deepEqual(Array.from(WAKE_COMMAND_PHRASES, matchWakeCommand),
    ['coding', 'email', 'chat', 'reader', 'ai', 'markets', 'hud', 'next', 'previous', 'refresh', 'stop',
      'back', 'nextModule', 'previousModule', 'menu', 'recent', 'commands']);
  assert.equal(matchWakeCommand('HUD'), 'hud');
  assert.equal(matchWakeCommand('chat'), undefined);
  for (const [phrase, page] of [['Page 165.', 165], ['Page one hundred and sixty-five', 165], ['page 9,999', 9999],
    ['page nine thousand nine hundred ninety-nine', 9999], ['page two thousand and one', 2001]]) {
    assert.equal(matchWakeCommand(phrase)?.page, page);
    assert.equal(wakeCommandLabel(matchWakeCommand(phrase)), `page ${page}`);
  }
  for (const [phrase, percent] of [['85%', 85], ['Eighty-five percent.', 85], ['one hundred percent', 100], ['0 percent', 0]]) {
    assert.equal(matchWakeCommand(phrase)?.percent, percent);
    assert.equal(wakeCommandLabel(matchWakeCommand(phrase)), `${percent}%`);
  }
  assert.equal(matchWakeCommand('eighty-five')?.select, 85);
  for (const phrase of ['page zero', 'page 10000', 'page one thousand hundred', 'page 33%', 'one hundred one percent', '5 % remaining']) {
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
});

// Keyboard-to-voice additions (2026-12-15, docs/voice-commands.md): short fixed phrases, every alias, and no near
// miss of an older command or a longer sentence that mentions one.
test('Jarvis voice additions match their aliases and reject near misses and sentences', () => {
  const expected = {
    'Back.': 'back', 'go back': 'back', 'Okay Krakora, next module': 'nextModule', 'previous module please': 'previousModule',
    'Menu': 'menu', 'open menu': 'menu', 'recent': 'recent', 'Recent places.': 'recent', 'commands': 'commands',
    'Voice commands': 'commands', 'help': 'commands',
    // Multi-word aliases of 2026-12-15 (docs/voice-commands.md, short or longer phrases).
    'refresh page': 'refresh', 'stop listening': 'stop', 'Go home.': 'hud', 'home screen': 'hud', 'Number four': { select: 4 },
  };
  for (const [phrase, command] of Object.entries(expected)) assert.deepEqual(JSON.parse(JSON.stringify(matchWakeCommand(phrase) ?? null)), command, phrase);
  // Older commands keep their meaning: 'last page' is still the previous page, 'back to hud' the HUD.
  assert.equal(matchWakeCommand('last page'), 'previous');
  assert.equal(matchWakeCommand('back to hud'), 'hud');
  for (const phrase of ['start', 'stars', 'many', 'go back to sleep', 'archive this email', 'star the message', 'next modules please now',
    'the menu', 'help me', 'recently', 'Archive!', 'Star.', 'Start this mail.']) {
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
});

test('Jarvis follow-up duration has an eight-second default and four supported settings', () => {
  for (const [raw, seconds] of [[null, 8], ['off', 0], ['5', 5], ['8', 8], ['15', 15], ['2', 8]]) {
    assert.equal(parseWakeFollowUp(raw), seconds);
  }
  for (const text of ['Stop.', 'Done.', 'Thanks!']) assert.equal(matchWakeCommand(text), 'stop');
  assert.equal(matchWakeCommand('thanks for the help'), undefined);
});

test('battery rates use real sample times and preserve unreadable devices', () => {
  const samples = [
    { time: 0, glasses: 100, phone: null },
    { time: 300000, glasses: 98, phone: null },
    { time: 900000, glasses: 94, phone: 80 },
  ];
  assert.equal(batteryRate(samples, 'glasses'), 24);
  assert.equal(batteryRate(samples, 'phone'), null);
  assert.equal(batteryRate(samples.slice(0, 1), 'glasses'), null);
});

test('the bridge detector checks packet sizes and ownership and closes a lease', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'hud-wake-test-'));
  let launches = 0;
  const log = [];
  const detector = createWakeWord({
    folder, classifier: join(folder, 'okay_krakora.onnx'), log: line => log.push(line),
    // Test the subprocess contract without a model download or Python environment.
    launch: () => {
      launches++;
      return spawn(process.execPath, ['-e', `console.log('ready');
        process.stdin.on('data', bytes => console.log(bytes.readUInt32LE(0) ? 'hit' : 'ready'));`],
      { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    },
  });
  const id = 'a'.repeat(32), other = 'b'.repeat(32), empty = Buffer.alloc(0);
  try {
    assert.equal(detector.available(), false);
    await assert.rejects(detector.request(id, 'start', empty), { status: 503 });
    await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'okay_krakora.onnx']
      .map(name => writeFile(join(folder, name), empty)));
    await detector.request(id, 'start', empty);
    await assert.rejects(detector.request(other, 'start', empty), { status: 409 });
    await assert.rejects(detector.request(id, 'score', Buffer.alloc(2561)), { status: 400 });
    await assert.rejects(detector.request(other, 'score', Buffer.alloc(2560)), { status: 409 });
    await detector.request(other, 'stop', empty);
    assert.deepEqual(await detector.request(id, 'score', Buffer.alloc(2560)), { detected: true, capture: true, wakeSilenceMs: 80 });
    await assert.rejects(detector.request(other, 'capture', Buffer.alloc(2560)), { status: 409 });
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(2560)), { detected: false }, 'silence cannot finish a command');
    const speech = Buffer.alloc(2560);
    for (let i = 0; i < speech.length; i += 2) speech.writeInt16LE(1500, i);
    await detector.request(id, 'capture', speech);
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(3 * 2560)), { detected: false, previewBytes: 10240 });
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(2 * 2560)), { detected: false });
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(2560)), {
      detected: false, speechBytes: 5120, endBytes: 10240,
    });
    // After an end the endpoint keeps counting, so offsets stay those of the app's buffer: silence repeats the same end.
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(2 * 2560)), {
      detected: false, speechBytes: 5120, endBytes: 10240,
    });
    await assert.rejects(detector.request(other, 'follow', empty), { status: 409 });
    assert.deepEqual(await detector.request(id, 'follow', empty), { detected: false, capture: true });
    for (let i = 0; i < 7; i++) {
      assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(25600)), { detected: false }, 'waiting silence is not a speech segment');
    }
    // The reply keeps 400 ms before its onset (PREROLL_FRAMES): onset frame 280, minus 20 frames of 640 bytes.
    assert.deepEqual(await detector.request(id, 'capture', speech), { detected: false, startBytes: 166400 });
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(3 * 2560)),
      { detected: false, startBytes: 166400, previewBytes: 186880 });
    assert.deepEqual(await detector.request(id, 'capture', Buffer.alloc(3 * 2560)),
      { detected: false, startBytes: 166400, speechBytes: 181760, endBytes: 186880 });
    await detector.request(id, 'stop', empty);
    await assert.rejects(detector.request(id, 'score', Buffer.alloc(2560)), { status: 409 });
    assert.deepEqual(await detector.request(other, 'start', empty), { detected: false });
    assert.equal(launches, 1, 'new lease resets the existing worker');
    await assert.rejects(detector.request(other, 'capture', speech), { status: 409 });
    detector.close();
    assert.deepEqual(log, [
      '[wake-word] start session=1 warm=false model=built-in', '[wake-word] wake session=1',
      // One level line per capture (2026-12-16): levels only, never audio or words.
      '[wake-word] capture session=1 kind=wake end=silence floor=0>0 peak=1500 onset=80ms speech=80ms heard=640ms',
      '[wake-word] capture session=1 kind=follow end=silence floor=0>0 peak=1500 onset=5600ms speech=80ms heard=6160ms',
      '[wake-word] stop session=1 reason=requested',
      '[wake-word] start session=2 warm=true model=built-in', '[wake-word] stop session=2 reason=shutdown',
    ]);
  } finally {
    detector.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('Jarvis follows ten commands on one mic lease, discards silence, and stops on expiry or request', async () => {
  let now = 0, next = 0, wakeHit = true, captureBytes = 0, utterance = '', follow = false;
  let duration = 8000;
  const timers = new Map(), calls = [], captions = [], mic = [], audio = [], commands = [];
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
  const wake = controller({
    mic: async on => { mic.push(on); return true; },
    packet: async (_id, action, pcm) => {
      calls.push(action);
      if (action === 'score' && wakeHit) { wakeHit = false; follow = false; captureBytes = 0; return { detected: true, capture: true }; }
      if (action === 'follow') { follow = true; captureBytes = 0; utterance = ''; return { detected: false, capture: true }; }
      if (action === 'capture') {
        const start = captureBytes;
        captureBytes += pcm.length;
        if (utterance) return { detected: false, ...(follow && { startBytes: start }), endBytes: captureBytes };
      }
      return { detected: false };
    },
    transcribe: async pcm => { audio.push(pcm.length); return utterance; },
    command: async command => { commands.push(command); return Boolean(command); },
    phaseChanged() {}, followUpMs: () => duration, followTick: seconds => captions.push(seconds), error: assert.fail,
  });
  const feed = async (text = '') => { utterance = text; wake.audio(new Uint8Array(5120)); await flush(); };
  wake.update(true);
  await flush();
  await feed(); // One wake packet.
  await feed('next');
  assert.equal(wake.phase(), 'followup');
  assert.equal(captions.at(-1), 8);
  for (let i = 0; i < 10; i++) {
    await feed(); await tick(475);
    await feed(); await tick(475);
    await feed(i % 2 ? 'next' : 'previous');
    assert.equal(captions.at(-1), 8, 'every completed command renews the window');
  }
  assert.deepEqual(mic, [true]);
  assert.equal(calls.filter(action => action === 'score').length, 1);
  assert.deepEqual(audio, Array(11).fill(5120), 'ten follow-up flips make ten transcription requests, with idle audio removed');
  for (let i = 0; i < 14; i++) { await feed(); await tick(500); }
  await feed('unrecognised sentence');
  assert.equal(commands.at(-1), undefined);
  assert.equal(captions.at(-1), 1, 'unmatched speech keeps the original deadline');
  await tick(1000);
  await tick(0);
  assert.equal(wake.phase(), 'listening');
  assert.equal(audio.length, 12, 'expiry did not transcribe silence');
  wakeHit = true;
  await feed();
  await feed('next');
  await feed('thanks');
  assert.equal(commands.at(-1), 'stop');
  await tick(0);
  assert.equal(wake.phase(), 'listening');
  duration = 0;
  wakeHit = true;
  await feed();
  await feed('next');
  await tick(0);
  assert.equal(wake.phase(), 'listening', 'Off returns to ordinary wake detection');
  wake.update(false);
});

test('three seconds without PCM recycles the listening mic and cancels the watchdog on disable', async () => {
  let now = 0, sequence = 0;
  const timers = new Map();
  const { createWakeWord: controller, WAKE_AUDIO_TIMEOUT_MS } = appLoader({ globals: {
    crypto: globalThis.crypto, Uint8Array, performance: { now: () => now },
    setTimeout(callback, delay) { timers.set(++sequence, { callback, deadline: now + delay }); return sequence; },
    clearTimeout(id) { timers.delete(id); },
  } })('wake-word');
  const flush = () => new Promise(resolve => setImmediate(resolve));
  async function tick(ms) {
    now += ms;
    for (const [id, { callback, deadline }] of [...timers]) {
      if (now >= deadline && timers.delete(id)) callback();
    }
    await flush();
  }
  let reopened = 0;
  const mic = [];
  const wake = controller({
    mic: async on => { mic.push(on); return true; }, packet: async () => ({ detected: false }),
    transcribe: async () => '', phaseChanged() {}, command: async () => {}, error: assert.fail,
    watchdog: () => reopened++,
  });
  wake.update(true);
  await flush();
  assert.equal(wake.phase(), 'listening');
  await tick(WAKE_AUDIO_TIMEOUT_MS - 100);
  wake.audio(new Uint8Array(5120));
  await tick(100);
  assert.deepEqual(mic, [true], 'recent PCM extends the lease without cycling the mic');
  await tick(WAKE_AUDIO_TIMEOUT_MS);
  await tick(0);
  assert.deepEqual(mic, [true, false, true]);
  assert.equal(reopened, 1);
  assert.equal(wake.phase(), 'listening');
  wake.update(false);
  await tick(WAKE_AUDIO_TIMEOUT_MS);
  assert.deepEqual(mic, [true, false, true, false]);
  assert.equal(reopened, 1);
});

test('automatic model discovery rejects incorrect hashes and respects an explicit folder', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hud-wake-default-'));
  const modulePath = join(root, 'bridge', 'wake-word.mjs');
  const models = join(root, '.local', 'wake-word');
  try {
    await mkdir(join(root, 'bridge'));
    await copyFile(new URL('../bridge/wake-word.mjs', import.meta.url), modulePath);
    const { createWakeWord: createLocal } = await import(pathToFileURL(modulePath).href);
    const automatic = createLocal({ folder: '', launch: () => assert.fail('Invalid default models opened a detector') });
    assert.equal(automatic.available(), false, 'no default folder yet');
    await mkdir(models, { recursive: true });
    for (const [name, bytes] of [
      ['melspectrogram.onnx', 1087958], ['embedding_model.onnx', 1326578], ['okay_krakora.onnx', 1271370],
    ]) await writeFile(join(models, name), Buffer.alloc(bytes));
    assert.equal(automatic.available(), false, 'the expected names and sizes are insufficient');
    await assert.rejects(automatic.request('a'.repeat(32), 'start', Buffer.alloc(0)), { status: 503 });
    assert.equal(createLocal({ folder: models }).available(), true, 'an explicit folder keeps its existing behavior');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('secret power-level easter egg matches phrases, stays hidden from shown commands, and generates valid readings', () => {
  // 'detect power' and 'detect level' (Eugene, 2026-12-16) are short forms of 'detect power level'.
  for (const phrase of ['Okay Krakora, detect power level', 'Detect power level.', 'check power level', 'scan power level', 'power level',
    'detect powr level', 'detect power', 'Detect power.', 'detect level', 'Okay Krakora, detect level.', 'detect levle']) {
    assert.equal(matchWakeCommand(phrase), 'powerLevel', phrase);
  }
  for (const near of ['detect', 'Detect.', 'detect powers now', 'detect the level', 'protect power', 'detect lever now']) {
    assert.equal(matchWakeCommand(near), undefined, near);
  }
  // No clash with a navigation command under the one-edit tolerance: each navigation alias still means itself.
  for (const [command, aliases] of Object.entries(WAKE_COMMANDS)) {
    for (const alias of aliases) assert.equal(matchWakeCommand(alias), command, alias);
  }
  assert.equal(wakeCommandLabel('powerLevel'), 'detect power level');
  assert.ok(!WAKE_COMMAND_PHRASES.includes('detect power level'), 'secret phrase stays out of shown command list');
  assert.equal(WAKE_SECRET_COMMANDS.powerLevel[0], 'detect power level');
  for (const reject of ['what is his power level today', 'power level up now']) {
    assert.equal(matchWakeCommand(reject), undefined, reject);
  }
  // Multi-tier generator covers 1 .. 200,000,000 (never 0); about 1 in 10 lands exactly on 200,000,000 (the explosion),
  // and the rest keep the earlier skew, so high readings (>= 9M) stay rare (~15% of the rest).
  let seenLow = false, seenMid = false, highCount = 0, maxCount = 0;
  const totalSamples = 400;
  let seq = 0;
  const deterministic = () => ((seq++ * 0.0371) % 1);
  for (let i = 0; i < totalSamples; i++) {
    const v = randomPowerLevel(deterministic);
    assert.ok(Number.isInteger(v) && v >= 1 && v <= POWER_LEVEL_MAX, `in-range integer: ${v}`);
    if (v === POWER_LEVEL_MAX) maxCount++;
    else if (v <= 5_000) seenLow = true;
    else if (v < POWER_LEVEL_OVERLOAD) seenMid = true;
    else highCount++;
  }
  assert.ok(seenLow && seenMid && highCount > 0 && maxCount > 0, 'covers low, mid, overload and 200M');
  const highRate = highCount / (totalSamples - maxCount);
  assert.ok(highRate >= 0.10 && highRate <= 0.22, `skewed high rate near ~15% (got ${(highRate * 100).toFixed(1)}%)`);
  assert.equal(POWER_LEVEL_OVERLOAD, 9_000_000);
  assert.equal(POWER_LEVEL_HOLD_MS, 3000);
  const lowest = [0];
  assert.equal(randomPowerLevel(() => lowest.length > 1 ? 0 : (lowest.push(0), 0.1)), 1, 'the lowest reading is 1, never 0');
  assert.equal(randomPowerLevel(() => 0), POWER_LEVEL_MAX, 'a first draw under 0.1 reads exactly 200,000,000');
  assert.equal(randomPowerLevel(() => 1 - 1e-12), POWER_LEVEL_MAX - 1, 'the overload tier stops one below 200,000,000');
  const jitter = powerLevelJitterSamples(8, deterministic);
  assert.equal(jitter.length, 8);
  assert.ok(jitter.every(v => Number.isInteger(v) && v >= 10 && v <= POWER_LEVEL_MAX));
});

test('power-level ~10 s build-up timeline climbs from low to target, accelerates spin, locks brightly, and flashes 3 triangles only at >= 9M', () => {
  assert.ok(POWER_LEVEL_TOTAL_FRAMES >= 60 && POWER_LEVEL_TOTAL_FRAMES <= 72, `~60-70 frames for 10 s (got ${POWER_LEVEL_TOTAL_FRAMES})`);

  // 1. Low reading (< 9,000,000): climbs from low seed -> 23,500, NO triangles on any frame
  let s1 = 0;
  const lowTl = buildPowerLevelTimeline(23_500, { rand: () => ((s1++ * 0.193) % 1) });
  assert.equal(lowTl.length, POWER_LEVEL_TOTAL_FRAMES);
  assert.ok(lowTl[0].value < 1_000, `low timeline starts low (got ${lowTl[0].value})`);
  assert.ok(lowTl[25].value > lowTl[0].value, 'mid build-up climbs above start');
  assert.ok(lowTl[POWER_LEVEL_BUILD_FRAMES - 1].value >= 20_000, 'closing-in approaches final 23,500');
  // Globe spin accelerates during build-up
  const earlyOmega = lowTl[3].spin - lowTl[2].spin;
  const lateOmega = lowTl[POWER_LEVEL_BUILD_FRAMES - 2].spin - lowTl[POWER_LEVEL_BUILD_FRAMES - 3].spin;
  assert.ok(lateOmega > earlyOmega * 2.5, `spin accelerates through build-up (${earlyOmega.toFixed(3)} -> ${lateOmega.toFixed(3)})`);
  const lowLock = lowTl.slice(POWER_LEVEL_BUILD_FRAMES);
  assert.equal(lowLock.length, POWER_LEVEL_LOCK_FRAMES);
  assert.ok(lowLock.every(f => f.phase === 'lock' && f.value === 23_500 && !f.triangles), 'low lock has exact target and 0 triangles');

  // 2. High reading (>= 9,000,000): climbs from low seed -> 148,750,000, flashes triangles ~3x/s for ~2.7 s
  let s2 = 0;
  const highTl = buildPowerLevelTimeline(148_750_000, { rand: () => ((s2++ * 0.271) % 1) });
  assert.equal(highTl.length, POWER_LEVEL_TOTAL_FRAMES);
  assert.ok(highTl[0].value < 1_000, `high timeline starts low (got ${highTl[0].value})`);
  assert.ok(highTl[POWER_LEVEL_BUILD_FRAMES - 1].value > 130_000_000, 'high close-in converges near 148,750,000');
  assert.ok(highTl.slice(0, POWER_LEVEL_BUILD_FRAMES).every(f => f.phase === 'scan' && !f.triangles), 'no triangles during build-up');
  const highLock = highTl.slice(POWER_LEVEL_BUILD_FRAMES);
  assert.ok(highLock.every(f => f.phase === 'overload' && f.value === 148_750_000 && f.triangles), 'high lock enables 3 inward triangles');
  const onCount = highLock.filter(f => f.flash).length;
  const offCount = highLock.filter(f => !f.flash).length;
  assert.ok(onCount >= 8 && offCount >= 8, `flashes on/off ~3x/s over ~2.7 s (on=${onCount}, off=${offCount})`);
  assert.equal(highLock.at(-1).flash, true, 'ends on a visible lit flash frame for hold');

  // 3. Threshold boundary & edge zero
  const atThreshold = buildPowerLevelTimeline(POWER_LEVEL_OVERLOAD, { rand: () => 0.5 });
  assert.equal(atThreshold.at(-1).phase, 'overload');
  assert.equal(atThreshold.at(-1).triangles, true);
  const belowThreshold = buildPowerLevelTimeline(POWER_LEVEL_OVERLOAD - 1, { rand: () => 0.5 });
  assert.equal(belowThreshold.at(-1).phase, 'lock');
  assert.equal(belowThreshold.at(-1).triangles, false);
  const zeroTl = buildPowerLevelTimeline(0, { rand: () => 0.5 });
  assert.ok(zeroTl.every(f => f.value >= 0 && !f.triangles) && zeroTl.at(-1).value === 0);
});

// Settings → Voice → Advanced: a custom wake-word model on the PC (assistant-name.ts WakeModelChoice). The start packet
// names it; the bridge checks the path and threshold, launches the detector with it, and retires a warm detector that
// runs another model. Without one the built-in Okay Krakora classifier is used; hey_jarvis is never loaded.
test('the bridge loads a custom wake-word model named by the start packet, and the built-in one otherwise', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'hud-wake-model-'));
  const launches = [];
  const detector = createWakeWord({
    folder, classifier: join(folder, 'okay_krakora.onnx'), log: () => {},
    launch: (_python, args) => {
      launches.push(args);
      return spawn(process.execPath, ['-e', `console.log('ready'); process.stdin.on('data', () => console.log('ready'));`],
        { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    },
  });
  const empty = Buffer.alloc(0), id = 'c'.repeat(32), next = 'd'.repeat(32);
  try {
    await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'okay_krakora.onnx', 'friday.onnx']
      .map(name => writeFile(join(folder, name), Buffer.from('onnx'))));
    // Path and threshold checks.
    assert.throws(() => customClassifier('friday.onnx', '0.5'), { status: 400 }, 'a relative path');
    assert.throws(() => customClassifier(join(folder, 'friday.tflite'), '0.5'), { status: 400 }, 'not .onnx');
    assert.throws(() => customClassifier(join(folder, 'missing.onnx'), '0.5'), { status: 404 });
    assert.throws(() => customClassifier(join(folder, 'friday.onnx'), '1.5'), { status: 400 });
    assert.throws(() => customClassifier(join(folder, 'friday.onnx'), 'x'), { status: 400 });
    const custom = customClassifier(join(folder, 'friday.onnx'), '0.6');
    assert.deepEqual(custom, { classifier: join(folder, 'friday.onnx'), threshold: 0.6 });
    await assert.rejects(detector.request(id, 'score', Buffer.alloc(2560), { model: custom }), { status: 400 }, 'model only with start');
    // Built-in first.
    await detector.request(id, 'start', empty);
    assert.deepEqual(launches[0].slice(-4), ['--classifier', join(folder, 'okay_krakora.onnx'), '--threshold', String(BUILTIN_THRESHOLD)]);
    assert.equal(BUILTIN_THRESHOLD, 0.995, 'the measured threshold (docs/wake-word.md)');
    assert.ok(!launches[0].join(' ').includes('jarvis'));
    await detector.request(id, 'stop', empty);
    // Then the custom model: the warm built-in detector is retired and a new one launched with the user's file.
    await detector.request(next, 'start', empty, { model: custom });
    assert.equal(launches.length, 2);
    assert.deepEqual(launches[1].slice(-4), ['--classifier', join(folder, 'friday.onnx'), '--threshold', '0.6']);
    await detector.request(next, 'stop', empty);
    // The same model again reuses the warm detector.
    await detector.request(id, 'start', empty, { model: custom });
    assert.equal(launches.length, 2);
  } finally {
    detector.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('the repo ships the built-in Okay Krakora classifier and no Hey Jarvis model', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const { createHash } = await import('node:crypto');
  const models = new URL('../bridge/models/', import.meta.url);
  const bytes = await readFile(new URL('okay_krakora.onnx', models));
  assert.equal(bytes.length, 205409);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '5bb88592c4afcacca227678cb195c7d76abdc3d7e6747e4dcad8c880fd314525');
  assert.deepEqual((await readdir(models)).filter(name => /jarvis/i.test(name)), []);
});
