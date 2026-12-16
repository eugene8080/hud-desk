import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVoiceIntent } from '../bridge/voice-intent.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader({ globals: { AbortSignal } });
const { understandVoice, understandStock, intentChoices, intentMessages, intentSchema } = load('voice-intent');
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
  const low = await run(provider('UNKNOWN', 'reader', 40, 39));
  assert.equal(low.kind, 'retry');
  assert.deepEqual(low.ranking.map(({ id, score }) => `${id} ${score}%`).join(', '), 'UNKNOWN 40%, reader 39%');
  assert.equal((await run(provider('archive'))).kind, 'confirm');
  assert.equal((await run(provider('select_2'))).kind, 'confirm');
  const close = await run(provider('reader', 'ai', 54, 44));
  assert.equal(close.kind, 'confirm');
  assert.equal(close.choices.map(({ score }) => score).join(','), '54,44');
  const rejected = await run(async () => ({ reason: 'http', status: 429, error: 'fixture secret' }));
  assert.equal(rejected.kind, 'retry');
  assert.equal(JSON.stringify(rejected.failure), '{"reason":"http","status":429}');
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
    const ids = body.format.properties.first.enum;
    const markets = body.format.properties.market?.enum;
    const content = JSON.stringify({ first: ids[0], second: ids.at(-1), confidence: 99, alternative: 1,
      ...(markets && { market: 'US', names_company: 97 }) });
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
  const stock = { symbol: 'GOOG US Equity', name: 'Alphabet Class C' };
  const verdict = await understandStock('Alphabet class C', [stock, { symbol: 'GOOGL US Equity', name: 'Alphabet Class A' }],
    { watchlist: [stock.symbol] }, input => decide({ messages: intentMessages(input), ids: input.choices.map(item => item.id),
      markets: input.markets.map(row => row.id) }));
  assert.equal(verdict.match, stock);
  assert.equal(verdict.market, 'US');
  assert.equal(verdict.namesCompany, 97);
  assert.match(calls.at(-1)[1].messages[0].content, /NONE_OF_THE_ABOVE/);
  assert.match(calls.at(-1)[1].messages[0].content, /names_company/);
  // The three questions travel in one Ollama call: listing, market and names_company in the same JSON format.
  assert.deepEqual(calls.at(-1)[1].format.required, ['first', 'second', 'confidence', 'alternative', 'market', 'names_company']);
  assert.ok(calls.at(-1)[1].format.properties.market.enum.includes('UNSPECIFIED'));
  assert.equal(calls.at(-1)[1].options.num_ctx, 4096);
  assert.equal((await decide({ messages: intentMessages({ transcript: 'x', choices }), ids: choices.map(choice => choice.id),
    markets: ['US', 'UNSPECIFIED'] })).reason, 'invalid', 'markets only with a stock request');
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
        assert.deepEqual(ids, calls === 1 ? ['reader', 'UNKNOWN'] : ['STOCK_1', 'STOCK_2', 'NONE_OF_THE_ABOVE']);
        assert.deepEqual(body.provider, { require_parameters: true, data_collection: 'deny' });
        const markets = body.response_format.json_schema.schema.properties.market?.enum;
        assert.equal(!!markets, calls === 2);
        return Response.json({ choices: [{ finish_reason: 'stop', message: {
          content: JSON.stringify({ first: ids[0], second: ids.at(-1), confidence: 98, alternative: 2,
            ...(markets && { market: 'UNSPECIFIED', names_company: 99 }) }),
        } }] });
      });
    await phone.load();
    const answer = await phone.voiceIntent({ transcript: 'Saved articles please', page: 'HUD', module: 'hud',
      choices: [{ id: 'reader', label: 'Open Reader' }, { id: 'UNKNOWN', label: 'Unclear' }] }, mode);
    assert.equal(answer.first, 'reader');
    const stock = { symbol: 'GOOG US Equity', name: 'Alphabet Class C' };
    const verdict = await understandStock('Alphabet class C', [stock, { symbol: 'GOOGL US Equity', name: 'Alphabet Class A' }],
      {}, input => phone.voiceIntent(input, mode));
    assert.equal(verdict.match, stock);
    assert.equal(verdict.market, 'UNSPECIFIED');
    assert.equal(verdict.namesCompany, 99);
    assert.equal(calls, 2);
  });
}

test('stock understanding sends the full candidate list and preserves the picker for an uncertain, none or invalid verdict', async () => {
  const stocks = Array.from({ length: 40 }, (_, i) => ({ symbol: `TEST${i} US Equity`, name: `Fixture Company ${i}` }));
  const prefs = { watchlist: [stocks[0].symbol], recent: [stocks[1].symbol] };
  const resolve = answer => understandStock('the first fixture', stocks, prefs, async request => {
    assert.equal(request.transcript, 'the first fixture');
    // STOCK_CANDIDATE_LIMIT (30) candidates and the none option, with the two companion questions.
    assert.equal(request.choices.length, 31);
    assert.equal(request.markets.at(-1).id, 'UNSPECIFIED');
    assert.match(request.namesCompany, /company/);
    assert.match(request.choices[0].label, /TEST0 US Equity \| equity \| US \| watchlist yes \| recent no/);
    assert.match(request.choices[1].label, /watchlist no \| recent yes/);
    assert.equal(request.choices.at(-1).id, 'NONE_OF_THE_ABOVE');
    return answer;
  });
  assert.equal((await resolve({ first: 'STOCK_1', second: 'STOCK_2', confidence: 96, alternative: 4 })).match, stocks[0]);
  assert.equal((await resolve({ first: 'STOCK_25', second: 'STOCK_2', confidence: 96, alternative: 4 })).match, stocks[24]);
  const companions = await resolve({ first: 'NONE_OF_THE_ABOVE', second: 'STOCK_1', confidence: 90, alternative: 5,
    market: 'SW', names_company: 12 });
  assert.equal(companions.match, undefined);
  assert.equal(companions.market, 'SW');
  assert.equal(companions.namesCompany, 12);
  const malformed = await resolve({ first: 'STOCK_1', second: 'STOCK_2', confidence: 96, alternative: 4, market: 'XX', names_company: 1.5 });
  assert.equal(malformed.market, undefined);
  assert.equal(malformed.namesCompany, undefined);
  for (const [first, second, confidence, alternative] of [
    ['STOCK_1', 'STOCK_2', 52, 47], ['NONE_OF_THE_ABOVE', 'STOCK_2', 99, 1],
    ['STOCK_38', 'STOCK_1', 98, 2], ['STOCK_1', 'STOCK_1', 98, 2], ['STOCK_1', 'STOCK_2', 99, 49],
  ]) assert.equal((await resolve({ first, second, confidence, alternative }))?.match, undefined);
});

test('the benchmark fixture contains more than 60 distinct unmatched and invented transcripts', () => {
  const rows = JSON.parse(readFileSync(new URL('./fixtures/voice-intent.json', import.meta.url), 'utf8'));
  assert.ok(rows.length >= 60);
  assert.equal(new Set(rows.map(([, text]) => text)).size, rows.length);
  for (const [, text] of rows) assert.equal(matchWakeCommand(text), undefined, text);
});
