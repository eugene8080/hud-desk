import test from 'node:test';
import assert from 'node:assert/strict';
import { whisperArgs, VAD_MODEL, transcribe, MODEL, startWhisper, voiceAvailable, voiceMissing } from '../bridge/whisper.mjs';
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
