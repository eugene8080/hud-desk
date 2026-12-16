import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVoiceIntent } from '../bridge/voice-intent.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { understandVoice, intentChoices, intentMessages, intentSchema, NOT_NAVIGATION } = load('voice-intent');
const { matchWakeCommand, wakeNumberCorrection, wakeVocabulary } = load('wake-word');
const screen = {
  module: 'reader', page: 'document', commands: new Set(['reader', 'ai', 'select', 'page', 'percent', 'next']),
  lastPage: 24, targets: ['', 'Open link'],
};

test('intent choices expand only permitted commands, visible targets, and numbers spoken in range', () => {
  const choices = utterance => [...intentChoices(screen, utterance)].map(choice => choice.id);
  assert.deepEqual(choices('Can you take me to page twenty one?'),
    ['select_1', 'select_2', 'page_21', 'percent_21', 'next', 'reader', 'ai', 'NOT_NAVIGATION']);
  assert.ok(!choices('Go to page nine hundred').includes('page_900'));
  assert.ok(choices('Scroll to zero percent please').includes('percent_0'));
  // Navigation only (docs/jarvis-navigation.md): no AI Chat, Markets lookup, mail or new-chat choice on any screen.
  const everything = { ...screen, commands: new Set(['markets', 'ai', 'email', 'reader', 'archive', 'star', 'newChat']) };
  for (const utterance of ['Question about the sky?', 'what is the price of bitcoin', 'archive mail']) {
    const ids = [...intentChoices(everything, utterance)].map(choice => choice.id);
    assert.deepEqual(ids, ['email', 'reader', 'ai', 'markets', NOT_NAVIGATION], utterance);
  }
  assert.ok(!choices('Show my coding terminal').includes('coding'));
  assert.ok(!choices('Open number 12').includes('select_12'));
  assert.ok(!choices('Can you do this for me').includes('page_4'));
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
  assert.match(prompt, /Glasses commands: (?:next, markets|markets, next)\./);
  assert.doesNotMatch(prompt, /stock|Stocks/);
  assert.match(prompt, /one, two, three, four, five, six, seven, eight, nine, ten, eleven, twelve/);
  assert.doesNotMatch(wakeVocabulary(new Set(['next']), 0), /Numbered choices|ten/);
  const list = { ...screen, targets: Array(12).fill('') };
  const options = intentChoices(list, 'end');
  assert.match(options.find(choice => choice.id === 'select_10').label, /recognition variant/);
});

test('intent policy handles confidence, invalid IDs, NOT_NAVIGATION, and actions needing a confirmation', async () => {
  const provider = (first, second = NOT_NAVIGATION, confidence = 98, alternative = 2) => async () =>
    ({ first, second, confidence, alternative });
  const run = (answer, follow = false) => understandVoice('Some spoken request', screen, answer, follow);
  assert.equal((await run(provider('reader'))).kind, 'run');
  assert.equal((await run(provider('coding'))).kind, 'retry');
  assert.equal((await run(provider('reader', 'invented'))).kind, 'retry');
  assert.equal((await run(provider('reader', 'reader'))).kind, 'retry');
  assert.equal((await run(provider('reader', NOT_NAVIGATION, 99, 90))).kind, 'retry');
  const low = await run(provider(NOT_NAVIGATION, 'reader', 40, 39));
  assert.equal(low.kind, 'retry');
  assert.deepEqual(low.ranking.map(({ id, score }) => `${id} ${score}%`).join(', '), 'NOT_NAVIGATION 40%, reader 39%');
  // A confident NOT_NAVIGATION has no action: it is a retry (Not a navigation command), never a run.
  assert.equal((await run(provider(NOT_NAVIGATION, 'reader', 99, 1))).kind, 'retry');
  assert.equal((await run(provider('select_2'))).kind, 'confirm');
  const close = await run(provider('reader', 'ai', 54, 44));
  assert.equal(close.kind, 'confirm');
  assert.equal(close.choices.map(({ score }) => score).join(','), '54,44');
  const rejected = await run(async () => ({ reason: 'http', status: 429, error: 'fixture secret' }));
  assert.equal(rejected.kind, 'retry');
  assert.equal(JSON.stringify(rejected.failure), '{"reason":"http","status":429}');
  assert.equal((await run(provider('reader', NOT_NAVIGATION, 54, 44))).kind, 'retry');
  // Removed actions are not choices, so an answer naming one is invalid.
  for (const removed of ['FALLBACK_CHAT', 'MARKETS_LOOKUP', 'UNKNOWN', 'archive', 'newChat']) {
    assert.equal((await run(provider(removed))).kind, 'retry', removed);
  }
  assert.equal((await run(provider('reader'), true)).kind, 'confirm');
});

test('the Ollama adapter rejects remote model tags, validates requests and sends the choice enum to loopback', async () => {
  const calls = [];
  const transport = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push([url, body]);
    if (url.endsWith('/tags')) return Response.json({ models: [{ name: 'remote', size: 1 }, { name: 'local', size: 2 }] });
    if (url.endsWith('/show')) return Response.json({ model_info: { 'general.architecture': 'qwen' },
      ...(body.model === 'remote' ? { remote_model: 'remote' } : { capabilities: ['completion'] }) });
    const ids = body.format.properties.first.enum;
    const content = JSON.stringify({ first: ids[0], second: ids.at(-1), confidence: 99, alternative: 1 });
    return Response.json({ message: { content }, done_reason: 'stop' });
  };
  const decide = createVoiceIntent({ transport });
  assert.equal((await decide({ ids: ['reader'], messages: [] })).error, 'invalid intent request');
  assert.equal(calls.length, 0);
  const choices = [{ id: 'reader', label: 'Open Reader' }, { id: NOT_NAVIGATION, label: 'Not navigation' }];
  const answer = await decide({ ids: choices.map(choice => choice.id), messages: intentMessages({ transcript: 'saved articles', choices }) });
  assert.equal(answer.first, 'reader');
  assert.ok(calls.every(([url]) => url.startsWith('http://127.0.0.1:11434/')));
  assert.equal(calls.at(-1)[1].model, 'local');
  assert.equal(calls.at(-1)[1].think, false);
  assert.equal(JSON.stringify(calls.at(-1)[1].format), JSON.stringify(intentSchema(choices)));
  assert.equal(calls.at(-1)[1].options.num_ctx, 2048);
  assert.match(calls.at(-1)[1].messages[0].content, /NOT_NAVIGATION/);
  assert.doesNotMatch(calls.at(-1)[1].messages[0].content, /FALLBACK_CHAT|UNKNOWN/);
  // An app older than 2026-12-16 sends UNKNOWN as its catch-all: still accepted. A stock listing request is not.
  const legacy = [{ id: 'reader', label: 'Open Reader' }, { id: 'UNKNOWN', label: 'Unclear' }];
  assert.equal((await decide({ ids: legacy.map(choice => choice.id), messages: intentMessages({ transcript: 'x', choices: legacy }) })).first, 'reader');
  assert.equal((await decide({ ids: ['STOCK_1', 'STOCK_2', 'NONE_OF_THE_ABOVE'],
    messages: intentMessages({ transcript: 'x', choices: legacy }) })).reason, 'invalid');
});

for (const [mode, model] of [[undefined, 'openai/gpt-4.1-nano'], ['jev-openrouter', 'typesafe/jev-router']]) {
  test(`phone Understanding uses ${model}, the saved AI Chat key and strict schema`, async () => {
    const { PhoneAi } = load('ai-phone');
    let calls = 0;
    const phone = new PhoneAi({ get: async key => key === 'ai-openrouter-phone-key' ? 'fixture-key' : '', set: async () => true },
      async (url, init) => {
        calls++;
        assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
        assert.equal(init.headers.Authorization, 'Bearer fixture-key');
        assert.equal(init.redirect, 'error');
        const body = JSON.parse(init.body);
        assert.equal(body.model, model);
        assert.equal(Object.hasOwn(body, 'stream'), false);
        assert.doesNotMatch(init.body, /fixture-key/);
        assert.equal(body.response_format.json_schema.strict, true);
        const ids = body.response_format.json_schema.schema.properties.first.enum;
        assert.deepEqual(ids, ['reader', NOT_NAVIGATION]);
        assert.deepEqual(body.provider, { require_parameters: true, data_collection: 'deny' });
        assert.deepEqual(body.response_format.json_schema.schema.required, ['first', 'second', 'confidence', 'alternative']);
        return Response.json({ choices: [{ finish_reason: 'stop', message: {
          content: JSON.stringify({ first: ids[0], second: ids.at(-1), confidence: 98, alternative: 2 }),
        } }] });
      });
    await phone.load();
    const answer = await phone.voiceIntent({ transcript: 'Saved articles please', page: 'HUD', module: 'hud',
      choices: [{ id: 'reader', label: 'Open Reader' }, { id: NOT_NAVIGATION, label: 'Not navigation' }] }, mode);
    assert.equal(answer.first, 'reader');
    assert.equal(calls, 1);
  });
}

test('the benchmark fixture contains more than 60 distinct unmatched and invented transcripts', () => {
  const rows = JSON.parse(readFileSync(new URL('./fixtures/voice-intent.json', import.meta.url), 'utf8'));
  assert.ok(rows.length >= 60);
  assert.equal(new Set(rows.map(([, text]) => text)).size, rows.length);
  for (const [, text] of rows) assert.equal(matchWakeCommand(text), undefined, text);
});
