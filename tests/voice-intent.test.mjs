import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVoiceIntent } from '../bridge/voice-intent.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { understandVoice, intentChoices, intentMessages, intentSchema } = load('voice-intent');
const { matchWakeCommand, wakeNumberCorrection, wakeVocabulary } = load('wake-word');
const screen = {
  module: 'reader', page: 'document', commands: new Set(['reader', 'ai', 'archive', 'select', 'page', 'percent', 'next']),
  lastPage: 24, targets: ['', 'Open link'],
};

test('intent choices expand only permitted commands, visible targets, and numbers spoken in range', () => {
  const choices = (utterance, chat) => [...intentChoices(screen, utterance, chat)].map(choice => choice.id);
  assert.deepEqual(choices('Can you take me to page twenty one?', false),
    ['select_1', 'select_2', 'page_21', 'percent_21', 'next', 'reader', 'ai', 'archive', 'UNKNOWN']);
  assert.ok(!choices('Go to page nine hundred', true).includes('page_900'));
  assert.ok(choices('Scroll to zero percent please', true).includes('percent_0'));
  assert.ok(choices('Question about the sky?', true).includes('FALLBACK_CHAT'));
  assert.ok(!choices('Show my coding terminal', true).includes('coding'));
  assert.ok(!choices('Open number 12', true).includes('select_12'));
  assert.ok(!choices('Can you do this for me', true).includes('page_4'));
});

test('short-number confusions require visible targets and never override exact commands', () => {
  for (const [word, value] of Object.entries({ end: 10, and: 10, won: 1, to: 2, too: 2, tree: 3,
    free: 3, for: 4, fore: 4, fiver: 5, sex: 6, sicks: 6, ate: 8, nein: 9, "nine's": 9 })) {
    for (const text of [word, `Number ${word}.`]) {
      assert.equal(matchWakeCommand(text), undefined, text);
      assert.equal(wakeNumberCorrection(text, value), value);
      assert.equal(wakeNumberCorrection(text, value - 1), undefined);
    }
  }
  assert.equal(matchWakeCommand('Stop listening'), 'stop');
  assert.equal(matchWakeCommand('Number ten').select, 10);
  assert.equal(wakeNumberCorrection('stop listening', 12), undefined);
  assert.equal(wakeNumberCorrection('at the end', 12), undefined);
  const prompt = wakeVocabulary(new Set(['next', 'select', 'markets']), 12);
  assert.match(prompt, /next, markets, stock chart, stock page|markets, next, stock chart, stock page/);
  assert.match(prompt, /one, two, three, four, five, six, seven, eight, nine, ten, eleven, twelve/);
  assert.doesNotMatch(wakeVocabulary(new Set(['next']), 0), /Numbered choices|ten/);
  const list = { ...screen, targets: Array(12).fill('') };
  const options = intentChoices(list, 'end', false);
  assert.match(options.find(choice => choice.id === 'select_10').label, /recognition variant/);
});

test('intent policy handles confidence, invalid IDs, opt-in chat, and actions needing a confirmation', async () => {
  const provider = (first, second = 'UNKNOWN', confidence = 98, alternative = 2) => async () =>
    ({ first, second, confidence, alternative });
  const run = (answer, allow = false, follow = false) => understandVoice('Some spoken request', screen, answer, allow, follow);
  assert.equal((await run(provider('reader'))).kind, 'run');
  assert.equal((await run(provider('coding'))).kind, 'retry');
  assert.equal((await run(provider('reader', 'invented'))).kind, 'retry');
  assert.equal((await run(provider('reader', 'reader'))).kind, 'retry');
  assert.equal((await run(provider('reader', 'UNKNOWN', 99, 90))).kind, 'retry');
  assert.equal((await run(provider('reader', 'UNKNOWN', 78, 12))).kind, 'retry');
  assert.equal((await run(provider('archive'))).kind, 'confirm');
  assert.equal((await run(provider('select_2'))).kind, 'confirm');
  assert.equal((await run(provider('reader', 'ai', 54, 44))).kind, 'confirm');
  assert.equal((await run(provider('reader', 'UNKNOWN', 54, 44))).kind, 'retry');
  assert.equal((await run(provider('FALLBACK_CHAT'))).kind, 'retry');
  assert.equal((await run(provider('FALLBACK_CHAT'), true)).kind, 'run');
  assert.equal((await run(provider('FALLBACK_CHAT'), true, true)).kind, 'retry');
  assert.equal((await run(provider('reader'), true, true)).kind, 'confirm');
});

test('the Ollama adapter rejects remote model tags, validates requests and sends the choice enum to loopback', async () => {
  const calls = [];
  const transport = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push([url, body]);
    if (url.endsWith('/tags')) return Response.json({ models: [{ name: 'remote', size: 1 }, { name: 'local', size: 2 }] });
    if (url.endsWith('/show')) return Response.json({ model_info: { 'general.architecture': 'qwen' },
      ...(body.model === 'remote' ? { remote_model: 'remote' } : { capabilities: ['completion'] }) });
    const content = JSON.stringify({ first: 'reader', second: 'UNKNOWN', confidence: 99, alternative: 1 });
    return Response.json({ message: { content }, done_reason: 'stop' });
  };
  const decide = createVoiceIntent({ transport });
  assert.equal((await decide({ ids: ['reader'], messages: [] })).error, 'invalid intent request');
  assert.equal(calls.length, 0);
  const choices = [{ id: 'reader', label: 'Open Reader' }, { id: 'UNKNOWN', label: 'Unclear' }];
  const answer = await decide({ ids: choices.map(choice => choice.id), messages: intentMessages({ transcript: 'saved articles', choices }) });
  assert.equal(answer.first, 'reader');
  assert.ok(calls.every(([url]) => url.startsWith('http://127.0.0.1:11434/')));
  assert.equal(calls.at(-1)[1].model, 'local');
  assert.equal(calls.at(-1)[1].think, false);
  assert.equal(JSON.stringify(calls.at(-1)[1].format), JSON.stringify(intentSchema(choices)));
});

test('phone OpenRouter uses the saved key and strict schema, without streaming or bridge calls', async () => {
  const { PhoneAi } = load('ai-phone');
  let calls = 0;
  const phone = new PhoneAi({ get: async key => key.endsWith('-key') ? 'fixture-key' : '', set: async () => true },
    async (url, init) => {
      calls++;
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(init.headers.Authorization, 'Bearer fixture-key');
      const body = JSON.parse(init.body);
      assert.equal(body.response_format.json_schema.strict, true);
      assert.deepEqual(body.response_format.json_schema.schema.properties.first.enum, ['reader', 'UNKNOWN']);
      assert.deepEqual(body.provider, { require_parameters: true, data_collection: 'deny' });
      return Response.json({ choices: [{ finish_reason: 'stop', message: {
        content: '{"first":"reader","second":"UNKNOWN","confidence":98,"alternative":2}',
      } }] });
    });
  await phone.load();
  const answer = await phone.voiceIntent({ transcript: 'Saved articles please', page: 'HUD', module: 'hud',
    choices: [{ id: 'reader', label: 'Open Reader' }, { id: 'UNKNOWN', label: 'Unclear' }] });
  assert.equal(answer.first, 'reader');
  assert.equal(calls, 1);
});

test('the benchmark fixture contains more than 60 distinct unmatched and invented transcripts', () => {
  const rows = JSON.parse(readFileSync(new URL('./fixtures/voice-intent.json', import.meta.url), 'utf8'));
  assert.ok(rows.length >= 60);
  assert.equal(new Set(rows.map(([, text]) => text)).size, rows.length);
  for (const [, text] of rows) assert.equal(matchWakeCommand(text), undefined, text);
});
