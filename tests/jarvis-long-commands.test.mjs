// wake-word capture and the navigation-only path. History: beta 1.0.388 (2026-12-16) made capture long for stock
// lookups (7 s cap, 640 ms end after 1.2 s of speech, a hold for unfinished phrases). The same day Eugene stripped
// Jarvis to navigation only (docs/jarvis-navigation.md): "strip it down to the bare bones and use JARVIS only for
// navigation. not even to open stock pages". Commands are one to three words, so capture is short again: 2.5 s cap,
// 440 ms end of speech, no hold. Covered here: the exit words, the short bridge endpoint, the app's single end, the
// timing line, and the sentences that are not navigation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWakeWord } from '../bridge/wake-word.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const wake = load('wake-word');
const { matchWakeCommand, wakeTimingLine, COMMAND_MS } = wake;

test('exit, close and cancel go back; "open the X" opens X; sentences still match nothing', () => {
  for (const text of ['Exit.', 'Close.', 'Cancel.', 'Go back.', 'back', 'close this', 'Okay Krakora, exit.']) {
    assert.equal(matchWakeCommand(text), 'back', text);
  }
  assert.equal(matchWakeCommand('Open the reader.'), 'reader');
  assert.equal(matchWakeCommand('Go to markets.'), 'markets');
  assert.equal(matchWakeCommand('Open the menu'), 'menu');
  for (const text of ['close the door', 'exit the building now', 'cancel my order']) {
    assert.equal(typeof matchWakeCommand(text) === 'string', false, text);
  }
});

// The bridge endpoint, driven as the app drives it: 2560-byte capture packets of 16 kHz PCM16 (four 20 ms frames).
async function detectorSession(run) {
  const folder = await mkdtemp(join(tmpdir(), 'hud-wake-long-'));
  const detector = createWakeWord({
    folder, classifier: join(folder, 'okay_krakora.onnx'), log: () => {},
    launch: () => spawn(process.execPath, ['-e', `console.log('ready');
      process.stdin.on('data', bytes => console.log(bytes.readUInt32LE(0) ? 'hit' : 'ready'));`],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }),
  });
  const id = 'c'.repeat(32), empty = Buffer.alloc(0);
  try {
    await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'okay_krakora.onnx']
      .map(name => writeFile(join(folder, name), empty)));
    await detector.request(id, 'start', empty);
    assert.equal((await detector.request(id, 'score', Buffer.alloc(2560))).detected, true);
    const speech = Buffer.alloc(2560);
    for (let i = 0; i < speech.length; i += 2) speech.writeInt16LE(1500, i);
    const send = async (loud, packets) => {
      let last;
      for (let i = 0; i < packets; i++) last = await detector.request(id, 'capture', loud ? speech : Buffer.alloc(2560));
      return last;
    };
    await run({ send, detector, id });
  } finally {
    detector.close();
    await rm(folder, { recursive: true, force: true });
  }
}

test('the bridge ends a command after 440 ms of silence, short or long, with no resumable end', () => detectorSession(async ({ send }) => {
  await send(true, 18); // 72 frames, 1.44 s: no longer a reason to wait longer.
  assert.equal((await send(false, 5)).endBytes, undefined, '400 ms is not yet the end');
  const end = await send(false, 1);
  assert.equal(end.endBytes, (72 + 8) * 640);
  assert.equal(end.speechBytes, 72 * 640);
  assert.equal(end.resume, undefined, 'the unfinished-phrase hold is gone');
}));

test('a short command ends after 440 ms of silence', () => detectorSession(async ({ send }) => {
  await send(true, 4); // 16 frames, 320 ms.
  assert.equal((await send(false, 5)).endBytes, undefined);
  const end = await send(false, 1);
  assert.equal(end.endBytes, (16 + 8) * 640);
}));

test('capture stops at 2.5 s in the app and on the bridge', () => detectorSession(async ({ send }) => {
  assert.equal(COMMAND_MS, 2500);
  assert.equal(wake.WAKE_HOLD_MS, undefined);
  assert.equal(wake.wakeNeedsMore, undefined);
  // 125 VAD frames (2.5 s) of speech: the bridge counts no more, so silence after it adds nothing either.
  await send(true, 40); // 160 frames.
  const after = await send(false, 10);
  assert.equal(after.endBytes, undefined, 'no end is computed past the 2.5 s cap: the app cap ends it');
}));

// The app controller (app/src/wake-word.ts) with a scripted bridge and transcriber.
function controller({ transcripts, replies }) {
  let now = 0, next = 0, packets = 0;
  const timers = new Map(), heard = [], transcribed = [], captions = [], timings = [];
  const { createWakeWord: create } = appLoader({ globals: { crypto: globalThis.crypto, Uint8Array,
    performance: { now: () => now },
    setTimeout(callback, delay) { timers.set(++next, { callback, at: now + delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  } })('wake-word');
  const flush = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
  const wake = create({
    mic: async () => true,
    packet: async (_id, action) => {
      if (action === 'score') return { detected: true, capture: true };
      if (action === 'capture') return replies(++packets) ?? { detected: false };
      return { detected: false };
    },
    transcribe: async pcm => { transcribed.push(pcm.length); return transcripts(pcm.length); },
    command: async (_command, _active, _failed, text) => { heard.push(text); return false; },
    followUpMs: () => 0, caption: text => captions.push(text), phaseChanged() {}, error: assert.fail,
    timing: (_command, stages) => timings.push({ ...stages }),
  });
  return {
    wake, heard, transcribed, captions, timings, flush,
    tick: async ms => { now += ms; for (const [id, { callback, at }] of [...timers]) if (at <= now && timers.delete(id)) callback(); await flush(); },
    feed: async () => { wake.audio(new Uint8Array(5120)); await flush(); },
  };
}

test('the first end runs the command: one transcription, no hold, even for an end marked resume by an old bridge', async () => {
  for (const resume of [undefined, true]) {
    const app = controller({
      replies: n => n === 5 ? { detected: false, endBytes: 20480, speechBytes: 15360, ...(resume && { resume }) } : undefined,
      transcripts: () => 'Open the stock chart for',
    });
    app.wake.update(true);
    await app.flush();
    await app.feed();
    for (let i = 0; i < 5; i++) await app.feed();
    assert.deepEqual(app.heard, ['Open the stock chart for']);
    assert.deepEqual(app.transcribed, [20480]);
    assert.equal(app.timings[0].hold, undefined);
    app.wake.update(false);
  }
});

test('the timing line has the total, each stage, the work after the transcript and the transcript', () => {
  const line = wakeTimingLine('nextModule',
    { cue: 310.4, capture: 1400.2, speechEnd: 900, endpoint: 500.2, hold: 1250, audio: 1300, transcribe: 401.6, match: 0.4, page: 300 },
    { understand: 420.3 }, 'Next\u0007 module.');
  // 'hold' is no longer a stage: a stray value is not printed.
  assert.equal(line, 'Wake next-module total=2102ms cue=310ms capture=1400ms speechEnd=900ms endpoint=500ms '
    + 'audio=1300ms transcribe=402ms match=0ms page=300ms understand=420ms heard=[Next module.]');
  assert.match(wakeTimingLine(undefined, {}, {}, ''), /^Wake unmatched total=0ms heard=\[\]$/);
  // The bridge log's copy carries the word count, not the words (the bridge does not log transcripts).
  assert.equal(wakeTimingLine('back', { capture: 100 }, {}, 'Go back.', false), 'Wake back total=100ms capture=100ms words=2');
});

// Navigation only (docs/jarvis-navigation.md): lookups, price questions, mail actions, AI requests and new chat match no
// command. With Understanding, a classifier answering NOT_NAVIGATION ends there too; nothing else is offered.
const NOT_NAVIGATION_SENTENCES = ["what's happening with NVIDIA", 'why is nvidia share price dropping', 'look up nvidia',
  'what is the price of bitcoin', 'ask Claude what time it is', 'archive mail', 'new chat'];

test('lookups, price questions, mail actions, AI requests and new chat are not navigation commands', async () => {
  const { understandVoice, intentChoices } = appLoader({ globals: { AbortSignal } })('voice-intent');
  const screen = { module: 'email', page: 'open mail', commands: new Set(['coding', 'email', 'ai', 'markets', 'back', 'hud']),
    targets: [] };
  for (const text of NOT_NAVIGATION_SENTENCES) {
    assert.equal(matchWakeCommand(text), undefined, text);
    assert.equal(matchWakeCommand(`Okay Krakora, ${text}.`), undefined, text);
    const offered = [...intentChoices(screen, text)].map(choice => choice.id);
    assert.deepEqual(offered, ['back', 'hud', 'coding', 'email', 'ai', 'markets', 'NOT_NAVIGATION'], text);
    const verdict = await understandVoice(text, screen,
      async () => ({ first: 'NOT_NAVIGATION', second: 'markets', confidence: 97, alternative: 3 }));
    assert.equal(verdict.kind, 'retry', text);
  }
  // The grammar has no lookup, mail or chat command left; 'power level' stays hidden but works.
  for (const removed of ['newChat', 'archive', 'star']) assert.equal(wake.WAKE_COMMANDS[removed], undefined, removed);
  assert.equal(wake.WAKE_STOCK_PHRASES, undefined);
});
