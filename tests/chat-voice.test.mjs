import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatSpeech } from '../bridge/chat-voice.mjs';

function fixture(t, { holdStart = false, failStarts = 0 } = {}) {
  const clock = t.mock.timers;
  clock.enable({ apis: ['Date', 'setTimeout'] });
  const workers = [];
  const spawned = Promise.withResolvers();
  const speech = createChatSpeech({ python: process.execPath, ffmpeg: process.execPath }, {
    now: Date.now,
    convertAudio: async () => {},
    start() {
      const startup = Promise.withResolvers();
      const worker = {
        alive: true,
        ready: startup.promise,
        stop() { this.alive = false; },
        async transcribe(_wav, language) {
          clock.tick(13);
          return { text: 'Fixture speech', language };
        },
      };
      workers.push(worker);
      spawned.resolve(startup);
      if (workers.length <= failStarts) startup.reject(new Error('Fixture model unavailable'));
      else if (!holdStart) startup.resolve();
      return worker;
    },
  });
  t.after(() => speech.close());
  return { speech, clock, workers, spawned };
}

test('Messaging alone releases FunASR after two minutes idle', async t => {
  const { speech, clock, workers } = fixture(t);
  await speech.transcribe(() => Buffer.from('fixture voice note'));
  assert.equal(workers.length, 1);
  clock.tick(119_999);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('watch activity warms and renews a ten-minute idle window without restarting FunASR', async t => {
  const { speech, clock, workers } = fixture(t);
  await speech.warmForWatch();
  clock.tick(119_999);
  assert.equal(workers[0].alive, true);
  await speech.warmForWatch();
  clock.tick(120_000);
  await speech.transcribe(() => Buffer.from('fixture voice note'));
  clock.tick(600_000 - 120_000 - 13 - 1);
  assert.equal(workers.length, 1);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('FunASR measures a cold watch start separately from inference and reports zero startup when warm', async t => {
  const { speech, clock, workers, spawned } = fixture(t, { holdStart: true });
  const timing = { workerStart: 0, inference: 0 };
  const pcm = Buffer.alloc(16_000);
  const pending = speech.transcribePcm(pcm, 'auto', timing);
  const startup = await spawned.promise;
  assert.equal(workers.length, 1);
  await speech.warmForWatch();
  clock.tick(35);
  startup.resolve();
  assert.deepEqual(await pending, { text: 'Fixture speech', language: 'auto' });
  assert.deepEqual(timing, { workerStart: 35, inference: 13 });
  const warm = { workerStart: 0, inference: 0 };
  await speech.transcribePcm(pcm, 'yue', warm);
  assert.deepEqual(warm, { workerStart: 0, inference: 13 });
  assert.equal(workers.length, 1);
  clock.tick(599_999);
  assert.equal(workers[0].alive, true);
  clock.tick(1);
  assert.equal(workers[0].alive, false);
});

test('a failed FunASR warm-up suppresses subsequent background starts and failure reports for ten minutes', async t => {
  const { speech, clock, workers } = fixture(t, { failStarts: 2 });
  const failures = [];
  const warm = () => speech.warmForWatch().catch(error => failures.push(error.message));
  await Promise.all([warm(), warm(), warm()]);
  clock.tick(599_999);
  await warm();
  assert.equal(workers.length, 1);
  assert.deepEqual(failures, ['Fixture model unavailable']);
  clock.tick(1);
  await Promise.all([warm(), warm()]);
  assert.equal(workers.length, 2);
  assert.deepEqual(failures, ['Fixture model unavailable', 'Fixture model unavailable']);
});

test('failed transcription startup extends warm-up backoff but real transcriptions can retry', async t => {
  const { speech, clock, workers } = fixture(t, { failStarts: 2 });
  const pcm = Buffer.alloc(16_000);
  await assert.rejects(speech.transcribe(() => Buffer.from('fixture voice note')), /Fixture model unavailable/);
  await speech.warmForWatch();
  assert.equal(workers.length, 1);
  clock.tick(300_000);
  await assert.rejects(speech.transcribePcm(pcm, 'auto'), /Fixture model unavailable/);
  assert.equal(workers.length, 2);
  clock.tick(300_000);
  await speech.warmForWatch();
  assert.equal(workers.length, 2);
  assert.deepEqual(await speech.transcribePcm(pcm, 'yue'), { text: 'Fixture speech', language: 'yue' });
  assert.equal(workers.length, 3);
});
