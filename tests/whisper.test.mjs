import test from 'node:test';
import assert from 'node:assert/strict';
import { whisperArgs, VAD_MODEL, transcribe, MODEL, startWhisper, voiceAvailable, voiceMissing, createSpeechSingleFlight } from '../bridge/whisper.mjs';
import { resolveWhisperModel, whisperBinaries, whisperModelIsMultilingual } from '../bridge/platform.mjs';

test('voice-activity detection is enabled whenever the Silero model is present', () => {
  const withVad = whisperArgs(4321, true);
  assert.deepEqual(withVad.slice(-3), ['--vad', '-vm', VAD_MODEL]);
  assert.ok(withVad.includes('127.0.0.1') && withVad.includes('4321'));
  // Without the model the server still starts, with the previous arguments.
  assert.ok(!whisperArgs(4321, false).includes('--vad'));
});

test('transcription rejects unknown languages and Japanese without a multilingual model', async () => {
  const pcm = Buffer.alloc(16000);
  pcm.writeInt16LE(4000, 0);
  await assert.rejects(() => transcribe(pcm, 'fr'), /Unsupported transcription language/);
  if (whisperModelIsMultilingual(MODEL)) return;
  await assert.rejects(() => transcribe(pcm, 'ja'), /multilingual|not configured/);
});

test('startup reports the checked Whisper paths when the server or model is missing', t => {
  const local = '/repo/.local/voice';
  const modelPath = local + '/ggml-base.en.bin';
  const files = new Set([modelPath]);
  const ctx = { platform: 'linux', env: { PATH: '/usr/bin' }, exists: file => files.has(file) };
  const { server } = whisperBinaries(local, ctx);
  const model = resolveWhisperModel(local, ctx);
  const paths = { server, model, exists: ctx.exists };
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(voiceAvailable(paths), false);
  assert.equal(startWhisper(voiceMissing(paths)), undefined);
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [[
    'Local speech engine off: missing server "/repo/.local/voice/bin/whisper-server"',
  ]]);
  files.clear();
  assert.equal(voiceMissing(paths), `missing server "${server}" and model "${model}"`);
  files.add(server);
  assert.equal(voiceMissing(paths), `missing model "${model}"`);
  files.add(model);
  assert.equal(voiceAvailable(paths), true);
});

test('Whisper single flight lets a waiting watch call run after a partial while glasses fail fast', async () => {
  const run = createSpeechSingleFlight();
  const partial = Promise.withResolvers();
  const first = run(() => partial.promise);
  await assert.rejects(run(() => assert.fail('Glasses must not enter while busy')), /engine is busy/);
  let watchStarted = false;
  const watch = run(() => { watchStarted = true; return 'watch'; }, 5000);
  assert.equal(watchStarted, false);
  partial.resolve('partial');
  assert.equal(await first, 'partial');
  assert.equal(await watch, 'watch');
});

test('Whisper single flight gives up at the bound without starting a second inference', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = createSpeechSingleFlight();
  const partial = Promise.withResolvers();
  const first = run(() => partial.promise);
  const watch = run(() => assert.fail('Timed-out watch call must never enter'), 5000);
  const refused = assert.rejects(watch, /engine is busy/);
  t.mock.timers.tick(5000);
  await refused;
  partial.resolve('partial');
  assert.equal(await first, 'partial');
  assert.equal(await run(() => 'ready again'), 'ready again');
});
