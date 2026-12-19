import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { appLoader } from './app-loader.mjs';
import { createMishearingLog, cleanHeard, MAX_MISHEARING_BYTES } from '../bridge/voice-mishearings.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { funnelTranscript, soundKey, withFunnelHint, MISHEARING_ALIASES } = load('voice-funnel');
const { understandVoice } = load('voice-intent');
const { matchWakeCommand, wakeVocabulary, WAKE_COMMANDS } = load('wake-word');
const { createMishearingTracker, mishearingText } = load('voice-mishearings');

const all = new Set(['coding', 'email', 'chat', 'reader', 'ai', 'markets', 'hud', 'menu', 'recent', 'commands', 'back', 'stop', 'next', 'previous',
  'nextModule', 'previousModule', 'refresh', 'select']);

test('the alias table repairs a mishearing in a command slot', () => {
  for (const [heard, command] of [['Open AI chet', 'ai'], ['AI check', 'ai'], ['open a i chad', 'ai'], ['Okay Krakora, AI shat.', 'ai'],
    ['go to AI jet', 'ai'], ['open male', 'email'], ['open cody', 'coding'], ['back to heart', 'hud'], ['open many', 'menu']]) {
    const result = funnelTranscript(heard, all);
    assert.equal(result.match?.command, command, heard);
    assert.equal(result.match.via, 'alias', heard);
  }
});

test('every alias table row names a word that is not already a command word', () => {
  const commandWords = new Set(Object.values(WAKE_COMMANDS).flat().flatMap(phrase => phrase.split(' ')));
  for (const [heard, meant] of MISHEARING_ALIASES) {
    assert.notEqual(heard, meant);
    assert.ok(!commandWords.has(heard) || heard === 'message' || heard === 'mail', `${heard} is a command word`);
  }
  // star / stop: never aliases of each other (docs/voice-commands.md).
  assert.ok(!MISHEARING_ALIASES.some(([heard, meant]) => /^(?:star|stop|start)$/.test(heard) || /^(?:star|stop|start)$/.test(meant)));
});

test('a sentence that only mentions a command word is never rewritten', () => {
  for (const text of ['Check my mail', 'check the chat', 'What did Chad say', 'The male nurse is here', 'I need to check my email',
    'Cody is coding', 'Chat with Sam', 'Check', 'Chad', 'Mail it to Mira', 'check power level', 'open the market report']) {
    assert.equal(funnelTranscript(text, all).match, undefined, text);
  }
});

test('a command that is not valid on this screen is not offered', () => {
  assert.equal(funnelTranscript('Open AI chet', new Set(['email', 'hud'])).match, undefined);
  // The funnel never runs stop, back or page turns, whatever the screen allows.
  for (const text of ['star', 'bag', 'text', 'previews']) assert.equal(funnelTranscript(text, all).match, undefined, text);
});

test('the sound key matches by consonant skeleton and needs a clear winner', () => {
  assert.equal(soundKey('chat'), 'Xt');
  for (const word of ['chet', 'chad', 'shat', 'jet']) assert.equal(soundKey(word), soundKey('chat'), word);
  assert.notEqual(soundKey('check'), soundKey('chat'));
  const masseging = funnelTranscript('Open masseging', all);
  assert.deepEqual([masseging.match?.command, masseging.match?.via], ['chat', 'sound']);
  assert.equal(funnelTranscript('open kodding', all).match?.command, 'coding');
  // Too short for one edit: "ai check" is the alias table's job, not the sound key's, and nothing else is a winner.
  assert.equal(funnelTranscript('ai chuck', all).match, undefined);
  // Two commands equally close: no winner.
  assert.equal(funnelTranscript('open', all).match, undefined);
});

test('a hint reaches Understanding as context and the numbers stay in the transcript alone', async () => {
  const seen = [];
  const verdict = await understandVoice('open AI chet', { module: 'hud', page: 'HUD home', commands: new Set(['ai', 'chat']), targets: [] },
    async request => { seen.push(request.transcript); return { first: 'ai', second: 'chat', confidence: 97, alternative: 3 }; },
    false, 87, 'open ai chat');
  assert.equal(seen[0], 'open AI chet (likely: open ai chat)');
  assert.equal(verdict.kind, 'run');
  assert.equal(withFunnelHint('open AI chet', undefined), 'open AI chet');
  const follow = funnelTranscript('Open AI chet', all);
  assert.equal(follow.hint, 'open ai chat');
});

test('the funnel runs no command on a benchmark row and finds the mishearing rows', () => {
  const rows = JSON.parse(readFileSync(new URL('./fixtures/voice-intent.json', import.meta.url), 'utf8'));
  let runs = 0;
  for (const [, text, expected] of rows) {
    assert.equal(matchWakeCommand(text), undefined, text);
    const { match } = funnelTranscript(text, all);
    if (!match) continue;
    runs++;
    assert.equal(match.command, expected, `${text} -> ${match.command}`);
  }
  assert.ok(runs >= 14, `funnel ran ${runs} rows`);
});

test('the transcriber prompt carries the module names for the first utterance too', () => {
  const prompt = wakeVocabulary(new Set(['coding', 'email', 'chat', 'reader', 'ai', 'markets', 'hud', 'menu', 'recent', 'commands']), 0);
  for (const name of ['ai chat', 'messaging', 'email', 'coding', 'reader', 'markets']) assert.match(prompt, new RegExp(name));
  assert.ok(prompt.length < 200, prompt);
});

test('the tracker pairs a miss with the next success inside ten seconds, and only then', () => {
  let time = 1000;
  const sent = [];
  const tracker = createMishearingTracker(pair => sent.push(pair), () => time);
  tracker.miss('Open AI chet');
  time += 4000;
  tracker.resolved('ai', 'voice', 'open ai chat');
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ heard: 'open ai chet', meant: 'ai', via: 'voice' }]);
  tracker.resolved('ai', 'tap');
  assert.equal(sent.length, 1, 'a pair is reported once');
  tracker.miss('Open AI chet');
  time += 11_000;
  tracker.resolved('ai', 'tap');
  assert.equal(sent.length, 1, 'after the window');
  tracker.miss('open ai chet');
  tracker.resolved('ai', 'voice', 'Open AI chet.');
  assert.equal(sent.length, 1, 'the same words again');
  tracker.resolved('ai', 'tap');
  assert.equal(sent.length, 2);
  assert.equal(sent[1].via, 'tap');
  tracker.miss('This is a long sentence about my afternoon plans with Sam');
  tracker.resolved('chat', 'tap');
  assert.equal(sent.length, 2, 'a long miss is conversation and is not kept');
  assert.equal(mishearingText('Open AI, chet!'), 'open ai chet');
});

test('the bridge log keeps transcript text only, capped, and rejects anything else', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mishearings-'));
  try {
    const file = join(dir, 'log.jsonl');
    const log = createMishearingLog({ file, now: () => Date.parse('2026-12-18T10:00:00Z') });
    assert.deepEqual(await log.record({ heard: 'Open AI chet', meant: 'ai', via: 'voice', audio: 'AAAA' }), { recorded: true });
    assert.deepEqual(await log.record({ heard: 'x'.repeat(300), meant: 'ai', via: 'voice' }), { recorded: false });
    assert.deepEqual(await log.record({ heard: 'open ai chet', meant: 'ai; rm', via: 'voice' }), { recorded: false });
    assert.deepEqual(await log.record({ heard: 'open ai chet', meant: 'ai', via: 'mouse' }), { recorded: false });
    assert.deepEqual(await log.record(null), { recorded: false });
    const lines = (await readFile(file, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(lines, [{ at: '2026-12-18T10:00:00.000Z', heard: 'open ai chet', meant: 'ai', via: 'voice' }]);
    assert.equal(cleanHeard('mail sam@example.com'), undefined);
    assert.equal(cleanHeard('call 5551234567'), undefined);
    assert.equal(cleanHeard('Open AI, chet!'), 'open ai chet');
    await writeFile(file, ('{"at":"2026-12-18T10:00:00.000Z","heard":"open ai chet","meant":"ai","via":"voice"}\n').repeat(MAX_MISHEARING_BYTES / 60));
    await log.record({ heard: 'open ai jet', meant: 'ai', via: 'tap' });
    const size = (await readFile(file, 'utf8')).length;
    assert.ok(size < MAX_MISHEARING_BYTES, `trimmed to ${size}`);
    assert.match(await readFile(file, 'utf8'), /open ai jet/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
