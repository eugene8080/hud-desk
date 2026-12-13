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
const { matchWakeCommand } = load('wake-word');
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
  const detector = createWakeWord({
    folder,
    // Test the subprocess contract without a model download or Python environment.
    launch: () => spawn(process.execPath, ['-e', "console.log('ready'); process.stdin.once('data', () => console.log('hit'));"],
      { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }),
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
    assert.deepEqual(await detector.request(id, 'score', Buffer.alloc(2560)), { detected: true });
    await detector.request(id, 'stop', empty);
    await assert.rejects(detector.request(id, 'score', Buffer.alloc(2560)), { status: 409 });
  } finally {
    detector.close();
    await rm(folder, { recursive: true, force: true });
  }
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
