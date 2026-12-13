import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createWakeWord } from '../bridge/wake-word.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { matchWakeCommand, wakeCommandLabel, WAKE_COMMAND_PHRASES } = load('wake-word');
const { batteryRate } = load('wake-word-battery');

test('wake matching accepts all commands, handles punctuation and small errors, and rejects sentences', () => {
  const commands = {
    'OPEN CODING!': 'coding', 'open e-mail': 'email', 'open mesaging': 'chat', 'open reeder': 'reader',
    'Open A.I. Chat': 'ai', 'open makrets': 'markets', 'Back to H.U.D.': 'hud', 'Next page.': 'next',
    'previous page please': 'previous', 'Hey Jarvis, new chat': 'newChat', 'please refresh': 'refresh',
  };
  for (const [phrase, command] of Object.entries(commands)) assert.equal(matchWakeCommand(phrase), command, phrase);
  for (const phrase of ['I said open reader', 'do not open reader', 'open ai', '', 'next song', 'open the market today']) {
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
  for (const [phrase, select] of [['select to', 2], ['too', 2], ['number for', 4], ['Select 12!', 12], ['twenty', 20], ['twenty-one', 21]]) {
    assert.equal(matchWakeCommand(phrase)?.select, select);
  }
  for (const phrase of ['select 100', '0', 'send to Alice', 'last 2', 'select 4 and then refresh']) {
    assert.equal(matchWakeCommand(phrase), undefined, phrase);
  }
});

test('Jarvis lists short aliases and distinguishes page, percentage and row numbers', () => {
  assert.deepEqual(Array.from(WAKE_COMMAND_PHRASES), ['coding', 'email', 'messaging', 'reader', 'ai chat', 'markets',
    'back to hud', 'next', 'previous', 'new chat', 'refresh']);
  assert.deepEqual(Array.from(WAKE_COMMAND_PHRASES, matchWakeCommand),
    ['coding', 'email', 'chat', 'reader', 'ai', 'markets', 'hud', 'next', 'previous', 'newChat', 'refresh']);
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
    folder, log: line => log.push(line),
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
    await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'hey_jarvis_v0.1.onnx']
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
    await detector.request(id, 'stop', empty);
    await assert.rejects(detector.request(id, 'score', Buffer.alloc(2560)), { status: 409 });
    assert.deepEqual(await detector.request(other, 'start', empty), { detected: false });
    assert.equal(launches, 1, 'new lease resets the existing worker');
    await assert.rejects(detector.request(other, 'capture', speech), { status: 409 });
    detector.close();
    assert.deepEqual(log, [
      '[wake-word] start session=1 warm=false', '[wake-word] wake session=1', '[wake-word] stop session=1 reason=requested',
      '[wake-word] start session=2 warm=true', '[wake-word] stop session=2 reason=shutdown',
    ]);
  } finally {
    detector.close();
    await rm(folder, { recursive: true, force: true });
  }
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
      ['melspectrogram.onnx', 1087958], ['embedding_model.onnx', 1326578], ['hey_jarvis_v0.1.onnx', 1271370],
    ]) await writeFile(join(models, name), Buffer.alloc(bytes));
    assert.equal(automatic.available(), false, 'the expected names and sizes are insufficient');
    await assert.rejects(automatic.request('a'.repeat(32), 'start', Buffer.alloc(0)), { status: 503 });
    assert.equal(createLocal({ folder: models }).available(), true, 'an explicit folder keeps its existing behavior');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
