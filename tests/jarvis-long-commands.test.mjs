// Long Hey Jarvis commands (2026-12-16, docs/voice-commands.md "Long commands"). Eugene: "'stock chart for google on
// bloomberg' sometimes it takes 5-6 tries"; "when i enter the voice commands menu with jarvis, there doesn't seem to
// be a way to exit from there with a voice command?". The bridge log of that day had the commands cut at "Open the
// stock chart for..." and "Open the stock page for", and a follow-up "Facebook" heard as "Book.".
// Covered here: the unfinished-phrase test and the hold it drives, the 7 s capture and the longer end after long
// speech on the bridge, the 400 ms pre-roll of a reply, spoken sources and lead-ins, the exit words, the timing line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWakeWord } from '../bridge/wake-word.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { matchWakeCommand, wakeNeedsMore, wakeTimingLine, COMMAND_MS, WAKE_HOLD_MS } = load('wake-word');

// The transcripts in the bridge log of 2026-12-16 (Stock decision raw=[...]) and the forms the brief names.
test('the logged cut-off transcripts count as unfinished; complete commands and one word do not', () => {
  for (const text of ['Open the stock chart for...', 'Open the stock page for', 'Stock chart for Google on...',
    'Stock chart for Google on', 'price of', 'Can I see the stock chart for', 'Show me the']) {
    assert.equal(wakeNeedsMore(text), true, text);
  }
  for (const text of ['Stock chart on Google from Bloomberg.', 'Stock chart for Google on Bloomberg.', 'Price of bitcoin.',
    'Open the reader.', 'next', 'Next page.', 'open menu', 'go back', 'Exit.', 'Book.', 'for', 'four', '', 'Stop listening.']) {
    assert.equal(wakeNeedsMore(text), false, text);
  }
});

test('a spoken source is a provider choice, not part of the name', () => {
  const stock = text => matchWakeCommand(text)?.stock;
  const cases = {
    'Stock chart for Google on Bloomberg.': ['Google', 'bloomberg'],
    'Stock chart on Google from Bloomberg.': ['Google', 'bloomberg'],
    'stock chart for google with twelve data': ['google', 'twelve-data'],
    'Stock chart for Google using Bloomberg': ['Google', 'bloomberg'],
    'Stock chart for Google using the Bloomberg terminal.': ['Google', 'bloomberg'],
    'Stock chart for Google via FMP.': ['Google', 'fmp'],
    'Stock chart for Google on Blumberg.': ['Google', 'bloomberg'],
    'Stock chart for Google from 12 data.': ['Google', 'twelve-data'],
    'Price of bitcoin from F M P.': ['bitcoin', 'fmp'],
    // The source itself cut off: the preposition is dropped, the name stays clean.
    'Stock chart for Google on...': ['Google', undefined],
    // Lead-ins (they went to Understanding before).
    'I want the stock chart for Google on Bloomberg.': ['Google', 'bloomberg'],
    'Can I see the stock chart for Google?': ['Google', undefined],
    "I'd like the price of bitcoin.": ['bitcoin', undefined],
  };
  for (const [text, [query, source]] of Object.entries(cases)) {
    const lookup = stock(text);
    assert.ok(lookup, text);
    assert.equal(lookup.query, query, text);
    assert.equal(lookup.source, source, text);
  }
  // A ticker that is also a preposition stays a ticker after "for".
  assert.equal(stock('stock chart for ON')?.query, 'ON');
  // A market is still a market, not a source.
  assert.equal(stock('stock chart for HSBC in London')?.exchange, 'LN');
});

test('exit, close and cancel go back; "open the X" opens X; sentences still match nothing', () => {
  for (const text of ['Exit.', 'Close.', 'Cancel.', 'Go back.', 'back', 'close this', 'Hey Jarvis, exit.']) {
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
    folder, log: () => {},
    launch: () => spawn(process.execPath, ['-e', `console.log('ready');
      process.stdin.on('data', bytes => console.log(bytes.readUInt32LE(0) ? 'hit' : 'ready'));`],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }),
  });
  const id = 'c'.repeat(32), empty = Buffer.alloc(0);
  try {
    await Promise.all(['melspectrogram.onnx', 'embedding_model.onnx', 'hey_jarvis_v0.1.onnx']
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

test('after 1.2 s of speech the bridge waits 640 ms of silence, not 480 ms', () => detectorSession(async ({ send }) => {
  await send(true, 18); // 72 frames, 1.44 s.
  assert.equal((await send(false, 6)).endBytes, undefined, '480 ms is a pause inside a long command');
  const end = await send(false, 2);
  assert.equal(end.endBytes, (72 + 8) * 640);
  assert.equal(end.resume, true);
}));

test('a short command still ends after 480 ms of silence', () => detectorSession(async ({ send }) => {
  await send(true, 4); // 16 frames, 320 ms.
  const end = await send(false, 6);
  assert.equal(end.endBytes, (16 + 8) * 640);
}));

test('speech that goes on past 4 s still ends by silence (7 s capture)', () => detectorSession(async ({ send }) => {
  assert.equal(COMMAND_MS, 7000);
  await send(true, 75); // 300 frames, 6 s.
  const end = await send(false, 8);
  assert.equal(end.endBytes, (300 + 8) * 640);
}));

test('a held end moves when speech starts again', () => detectorSession(async ({ send }) => {
  await send(true, 6); // 24 frames.
  const first = await send(false, 6);
  assert.equal(first.endBytes, (24 + 8) * 640);
  assert.equal((await send(false, 1)).endBytes, first.endBytes, 'silence repeats the same end');
  await send(true, 5); // The company name after the pause: 20 more frames at frames 53 to 72.
  // First speech to last now spans 72 frames (over 1.2 s), so the end needs 640 ms of silence.
  assert.equal((await send(false, 6)).endBytes, undefined);
  const second = await send(false, 2);
  assert.equal(second.endBytes, (72 + 8) * 640);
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

test('an unfinished transcript holds the end and the rest of the command is heard', async () => {
  const end = bytes => ({ detected: false, endBytes: bytes, speechBytes: bytes - 5120, resume: true });
  // Packets: 1-4 speech, 5 the first end (after "for"), 6-7 the company name, 8 the second end.
  const app = controller({
    replies: n => n === 5 ? end(20480) : n === 8 ? end(35840) : undefined,
    transcripts: size => size === 20480 ? 'Open the stock chart for' : 'Open the stock chart for Facebook.',
  });
  app.wake.update(true);
  await app.flush();
  await app.feed(); // The wake packet.
  for (let i = 0; i < 8; i++) await app.feed();
  assert.deepEqual(app.heard, ['Open the stock chart for Facebook.']);
  assert.deepEqual(app.transcribed, [20480, 35840], 'one transcription per end, the second reused as the final');
  assert.ok(app.captions.includes('Open the stock chart for'), 'the glasses show what was heard while it waits');
  app.wake.update(false);
});

test('a held end gives up after WAKE_HOLD_MS of silence and runs what was heard', async () => {
  const end = { detected: false, endBytes: 20480, speechBytes: 15360, resume: true };
  const app = controller({ replies: n => n >= 5 ? end : undefined, transcripts: () => 'Open the stock chart for' });
  app.wake.update(true);
  await app.flush();
  await app.feed();
  for (let i = 0; i < 5; i++) await app.feed();
  assert.deepEqual(app.heard, [], 'held');
  await app.tick(WAKE_HOLD_MS - 200);
  await app.feed();
  assert.deepEqual(app.heard, [], 'still held');
  await app.tick(400);
  await app.feed();
  assert.deepEqual(app.heard, ['Open the stock chart for'], 'the "Which company?" path takes over');
  assert.deepEqual(app.transcribed, [20480], 'no second transcription of the same audio');
  assert.ok(app.timings[0].hold >= WAKE_HOLD_MS, 'the hold is in the timing line');
  app.wake.update(false);
});

test('a complete command ends at the first end, with no hold', async () => {
  const app = controller({
    replies: n => n === 5 ? { detected: false, endBytes: 20480, speechBytes: 15360, resume: true } : undefined,
    transcripts: () => 'Stock chart for Google on Bloomberg.',
  });
  app.wake.update(true);
  await app.flush();
  await app.feed();
  for (let i = 0; i < 5; i++) await app.feed();
  assert.deepEqual(app.heard, ['Stock chart for Google on Bloomberg.']);
  assert.deepEqual(app.transcribed, [20480]);
  assert.equal(app.timings[0].hold, undefined);
  app.wake.update(false);
});

test('an end without resume (an older bridge) is never held', async () => {
  const app = controller({
    replies: n => n === 5 ? { detected: false, endBytes: 20480, speechBytes: 15360 } : undefined,
    transcripts: () => 'Open the stock chart for',
  });
  app.wake.update(true);
  await app.flush();
  await app.feed();
  for (let i = 0; i < 5; i++) await app.feed();
  assert.deepEqual(app.heard, ['Open the stock chart for']);
  app.wake.update(false);
});

test('the timing line has the total, each stage, the work after the transcript and the transcript', () => {
  const line = wakeTimingLine({ stock: { query: 'Google', ticker: false, view: 'chart', source: 'bloomberg' } },
    { cue: 310.4, capture: 3400.2, speechEnd: 2700, endpoint: 700.2, hold: 1250, audio: 3300, transcribe: 401.6, match: 0.4, page: 5200 },
    { lookup: 2100.3, stockUnderstand: 900, open: 2000 }, 'Stock chart for Google\u0007 on Bloomberg.');
  assert.equal(line, 'Hey Jarvis stock-lookup total=9002ms cue=310ms capture=3400ms speechEnd=2700ms endpoint=700ms hold=1250ms '
    + 'audio=3300ms transcribe=402ms match=0ms page=5200ms lookup=2100ms stockUnderstand=900ms open=2000ms '
    + 'heard=[Stock chart for Google on Bloomberg.]');
  assert.match(wakeTimingLine(undefined, {}, {}, ''), /^Hey Jarvis unmatched total=0ms heard=\[\]$/);
  // The bridge log's copy carries the word count, not the words (the bridge does not log transcripts).
  assert.equal(wakeTimingLine('back', { capture: 100 }, {}, 'Go back.', false), 'Hey Jarvis back total=100ms capture=100ms words=2');
});

// 2026-12-16: "what is the price of Bitcoin" started a Claude session (no grammar form; Understanding had no Markets
// choice; FALLBACK_CHAT ran unconfirmed). Price questions are Markets; only a named AI is an explicit AI request.
test('price questions route to Markets, not AI; only "ask Claude / the AI" is an explicit AI request', () => {
  const { marketLookupFromSentence } = load('markets-lookup');
  const { explicitAiRequest, intentChoices } = appLoader({ globals: { AbortSignal } })('voice-intent');
  const markets = {
    'What is the price of Bitcoin?': 'bitcoin', "What's the price of ether?": 'ether', 'Price of ether.': 'ether',
    'How is gold doing?': 'gold', "How's Tesla trading today?": 'tesla', 'How much is bitcoin worth?': 'bitcoin',
    'What is the current price of gold?': 'gold', 'Tell me the price of bitcoin.': 'bitcoin',
  };
  for (const [text, query] of Object.entries(markets)) {
    assert.equal(matchWakeCommand(text)?.stock?.query.toLowerCase(), query, text);
    assert.equal(explicitAiRequest(text), false, text);
  }
  for (const text of ['What is the weather?', 'How are you doing?', 'How is the market doing?', 'How is my watchlist doing?',
    'What time is it?', 'Ask Claude what the price of bitcoin is.']) {
    assert.equal(matchWakeCommand(text), undefined, text);
  }
  for (const text of ['Ask Claude what the price of bitcoin is.', 'ask the AI why the sky is blue', 'Hey Jarvis, ask ChatGPT about it',
    'Tell Codex to run the tests']) assert.equal(explicitAiRequest(text), true, text);
  for (const text of ['What is the weather?', 'Can you ask him later', 'Claude, what is up', 'ask about the price']) {
    assert.equal(explicitAiRequest(text), false, text);
  }
  // Understanding picked Markets for a sentence the grammar missed: the name is what is left after question words.
  assert.equal(marketLookupFromSentence("How's bitcoin looking today?").query.toLowerCase(), 'bitcoin');
  assert.equal(marketLookupFromSentence('What about the price?').query, '', 'no name: "Which company?"');
  // The Markets choice is offered whenever Markets is a module on this screen.
  const screen = { module: 'coding', page: 'module list', commands: new Set(['markets', 'coding']), targets: [] };
  assert.ok(intentChoices(screen, 'what is bitcoin at', true).some(choice => choice.id === 'MARKETS_LOOKUP'));
  assert.ok(!intentChoices({ ...screen, commands: new Set(['coding']) }, 'x', true).some(choice => choice.id === 'MARKETS_LOOKUP'));
});
