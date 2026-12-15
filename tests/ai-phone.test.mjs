import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { exports: i18n } = loadI18n();
function load(name, require) {
  const exports = {};
  const source = readFileSync(new URL(`../app/src/${name}.ts`, import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require, TextEncoder, TextDecoder, ReadableStream, AbortSignal, Response, crypto, btoa });
  return exports;
}

const phoneKeyField = load('phone-key-field', () => ({}));
const { PhoneAi, deskAi, PHONE_AI, PHONE_AI_DEFAULT, PHONE_AI_TRANSCRIBERS, PHONE_AI_TRANSCRIBER_AUDIO, PHONE_AI_TRANSCRIBER_BRIDGE, PHONE_AI_TRANSCRIBER_OFF, PHONE_AI_REGION_TTL_MS, requestPhoneAi, phoneAiCatalog, parseTranscriberPricing, isStaticRegionBlocked, applyRegionMark, asksAboutCalendar } =
  load('ai-phone', name => (name === './phone-key-field' ? phoneKeyField : {}));
const { glassTextWidth } = load('text');
const { aiError, aiPhoneFailure, aiTurnFailure, aiTranscript, aiColumns, aiContextSources, aiContextLabel } = load('ai-chat', () => ({ ...i18n, readMarker: () => '-', calendarMark: () => `[${i18n.t('aiCalendarMark')}]` }));
const fakeKey = 'invented-test-credential';
const textModel = 'fixture/text-chat';
const models = { data: [
  { id: PHONE_AI_DEFAULT, name: 'Fixture Audio', architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
    reasoning: { supported_efforts: ['minimal', 'high'] } },
  { id: textModel, name: 'Fixture Text', architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
  { id: 'fixture/embedding', architecture: { input_modalities: ['text'], output_modalities: ['embedding'] } },
] };
const json = content => Response.json({ choices: [{ message: { content } }] });
const ask = [{ role: 'user', content: 'What time does the library open?' }];
const choice = { engine: PHONE_AI, model: PHONE_AI_DEFAULT };
const prefs = () => {
  const values = new Map();
  return { get: async key => values.get(key), set: async (key, value) => { values.set(key, value); return true; } };
};
const storage = () => {
  const values = new Map();
  return { get: async key => values.get(key), set: async (key, value) => { values.set(key, value); } };
};
const unavailable = new Proxy({}, { get: () => () => { throw new Error('Unexpected bridge call'); } });

async function settled(phone, id) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const detail = await phone.detail(id);
    if (!detail.working) return detail;
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.fail('The fake turn did not finish');
}

test('key save and removal survive reload, and a saved key offers the phone engine with no bridge', async () => {
  const preferences = prefs();
  const backend = storage();
  const fetcher = async (url, init) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/models');
    assert.equal(init.headers, undefined);
    return Response.json(models);
  };
  const phone = new PhoneAi(preferences, fetcher, async () => backend);
  const desk = deskAi(unavailable, phone, () => 'away');
  assert.equal((await desk.engines()).engines.length, 0);
  assert.equal((await desk.settings()).engines[0].available, false);
  await phone.setKey(fakeKey);
  const fresh = new PhoneAi(preferences, fetcher, async () => backend);
  await fresh.load();
  const reopened = deskAi(unavailable, fresh, () => 'away');
  const { engines } = await reopened.engines();
  assert.equal(engines[0].id, PHONE_AI);
  assert.equal(engines[0].model, PHONE_AI_DEFAULT);
  assert.ok(engines[0].available && engines[0].models.includes(textModel));
  assert.doesNotMatch(JSON.stringify(engines), /invented-test-credential/);
  await fresh.setKey(null);
  await phone.load();
  assert.equal(phone.keySaved, false);
  assert.equal((await reopened.engines()).engines.length, 0);
});

test('catalog filters to text chat and uses declared reasoning levels and audio support', () => {
  const catalog = phoneAiCatalog(models);
  assert.equal(catalog.models.length, 2);
  assert.equal(catalog.recommended.join(), PHONE_AI_DEFAULT);
  assert.equal(catalog.models[0].efforts.join(), 'minimal,high');
  assert.equal(catalog.models[0].audio, true);
});

test('completion sends key only in Authorization to the fixed origin with browser CORS and tools disabled', async () => {
  let called = 0;
  const fetcher = async (url, init) => {
    called++;
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(init.mode, 'cors');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.headers.Authorization, 'Bearer ' + fakeKey);
    assert.ok(!init.body.includes(fakeKey));
    assert.deepEqual(JSON.parse(init.body).plugins, [{ id: 'web', enabled: false }]);
    assert.deepEqual(JSON.parse(init.body).reasoning, { effort: 'high', exclude: true });
    assert.equal(JSON.parse(init.body).stream, false);
    return json('Ten in the morning.');
  };
  assert.equal(await requestPhoneAi(fetcher, fakeKey, PHONE_AI_DEFAULT, ask, 'high', undefined, false), 'Ten in the morning.');
  await assert.rejects(requestPhoneAi(fetcher, fakeKey, 'fixture/chat:ONLINE', ask), /model unavailable/);
  assert.equal(called, 1);
});

test('streams SSE with split UTF-8 and accepts JSON without sending a second request', async () => {
  const bytes = new TextEncoder().encode(': comment\r\ndata: {"choices":[{"delta":{"content":"你好"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"!"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  const parts = [];
  const fetcher = async (_url, init) => {
    assert.equal(JSON.parse(init.body).stream, true);
    return new Response(new ReadableStream({ start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    } }), { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
  };
  assert.equal(await requestPhoneAi(fetcher, fakeKey, PHONE_AI_DEFAULT, ask, null, text => parts.push(text)), '你好!');
  assert.deepEqual(parts, ['你好', '你好!']);
  assert.equal(await requestPhoneAi(async () => json('JSON reply'), fakeKey, PHONE_AI_DEFAULT, ask), 'JSON reply');
});

test('maps HTTP, offline, and provider streaming errors to safe words and keeps Retry-After', async () => {
  for (const [code, message] of [[401, 'phone ai key'], [403, 'phone ai key'], [402, 'phone ai credits'], [429, 'phone ai limit']]) {
    await assert.rejects(requestPhoneAi(async () => new Response(fakeKey, { status: code, headers: { 'Retry-After': '21' } }),
      fakeKey, PHONE_AI_DEFAULT, ask), error => error.message === message && (code !== 429 || error.quota.retryAfter === 21));
  }
  await assert.rejects(requestPhoneAi(async () => { throw new Error(fakeKey); }, fakeKey, PHONE_AI_DEFAULT, ask), /phone ai offline/);
  const error = new Response('data: {"error":{"code":402,"message":"raw provider error"}}\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
  await assert.rejects(requestPhoneAi(async () => error, fakeKey, PHONE_AI_DEFAULT, ask), /phone ai credits/);
  const cut = new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
  await assert.rejects(requestPhoneAi(async () => cut, fakeKey, PHONE_AI_DEFAULT, ask), /phone ai offline/);
});

test('OpenRouter errors include HTTP code and scrubbed provider reason on glasses and phone chats', async () => {
  const errJson = (status, body, headers = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

  // 401 with message
  let err401;
  await assert.rejects(
    requestPhoneAi(async () => errJson(401, { error: { code: 401, message: 'User not found.' } }), fakeKey, PHONE_AI_DEFAULT, ask),
    e => { err401 = e; return e.message === 'phone ai key'; },
  );
  assert.equal(aiPhoneFailure(err401), 'Check your OpenRouter key (401: User not found.)');

  // 403 "Key limit exceeded" via full PhoneAi chat turn -> both glasses transcript and phone status see it
  const backend = storage();
  const phone = new PhoneAi(prefs(), async () => errJson(403, { error: { code: 403, message: 'Key limit exceeded' } }), async () => backend);
  await phone.setKey('sk-or-v1-0000111122223333abcd');
  const chat = await phone.create(choice, null, 'Check key');
  await phone.send(chat.id, 'Hello');
  const failedChat = await settled(phone, chat.id);
  assert.equal(failedChat.error, 'phone ai key');
  assert.equal(failedChat.errorDetail, '403: Key limit exceeded');
  assert.equal(aiTurnFailure(failedChat), 'Check your OpenRouter key (403: Key limit exceeded)');
  assert.match(aiTranscript(failedChat).text, /Check your OpenRouter key \(403: Key limit exceeded\)/);

  // 402 credits and 429 rate limit keep headline and retry-after while adding code + reason
  let err402;
  await assert.rejects(
    requestPhoneAi(async () => errJson(402, { error: { code: 402, message: 'Insufficient credits' } }), fakeKey, PHONE_AI_DEFAULT, ask),
    e => { err402 = e; return e.message === 'phone ai credits'; },
  );
  assert.equal(aiPhoneFailure(err402), 'Add OpenRouter credits (402: Insufficient credits)');

  let err429;
  await assert.rejects(
    requestPhoneAi(async () => errJson(429, { error: { code: 429, message: 'Rate limit exceeded' } }, { 'Retry-After': '21' }), fakeKey, PHONE_AI_DEFAULT, ask),
    e => { err429 = e; return e.message === 'phone ai limit' && e.quota?.retryAfter === 21; },
  );
  assert.equal(aiPhoneFailure(err429), 'OpenRouter rate limit reached (429: Rate limit exceeded) retry after 21 s');

  // In-stream SSE payload.error
  let errStream;
  const sse = new Response('data: {"error":{"code":403,"message":"Key limit exceeded"}}\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
  await assert.rejects(
    requestPhoneAi(async () => sse, fakeKey, PHONE_AI_DEFAULT, ask),
    e => { errStream = e; return e.message === 'phone ai key'; },
  );
  assert.equal(aiPhoneFailure(errStream), 'Check your OpenRouter key (403: Key limit exceeded)');

  // Non-JSON / oversized body: bounded read, never throws on bad JSON, keeps HTTP status code only
  let errHtml;
  const hugeHtml = '<html>502 Bad Gateway ' + 'x'.repeat(20_000) + '</html>';
  await assert.rejects(
    requestPhoneAi(async () => new Response(hugeHtml, { status: 502, headers: { 'Content-Type': 'text/html' } }), fakeKey, PHONE_AI_DEFAULT, ask),
    e => { errHtml = e; return e.message === 'request rejected'; },
  );
  assert.equal(aiPhoneFailure(errHtml), 'Request rejected (502)');

  // Key-like text and Authorization headers are scrubbed; long messages are trimmed to fit glasses limits
  const secretKey = 'sk-or-v1-0000111122223333abcd';
  let errScrub;
  await assert.rejects(
    requestPhoneAi(async () => errJson(403, {
      error: {
        code: 403,
        message: `Invalid key ${secretKey} in Authorization: Bearer ${secretKey} (also sk-or-v1-9999888877776666wxyz) ` + 'z'.repeat(300),
      },
    }), secretKey, PHONE_AI_DEFAULT, ask),
    e => { errScrub = e; return e.message === 'phone ai key'; },
  );
  const shown = aiPhoneFailure(errScrub);
  assert.doesNotMatch(shown, /sk-or-|00001111|99998888|abcd|wxyz/);
  assert.match(shown, /\[redacted\]/);
  assert.ok(new TextEncoder().encode(shown).length < 300, 'trimmed well within glasses page limits');
});

test('stores chats and local source snapshots, handles a failed turn, merges sorted rows, and deletes', async () => {
  const preferences = prefs();
  const backend = storage();
  const item = { id: 'doc-library', kind: 'reader' };
  const remote = { id: 'bridge-chat', title: 'From the PC', engine: 'local', updatedAt: 0 };
  let shouldFail = false;
  const fetcher = async (_url, init) => {
    assert.match(init.body, /Library hours/);
    return shouldFail ? new Response('private details', { status: 402 }) : json('The library opens at ten.');
  };
  const phone = new PhoneAi(preferences, fetcher, async () => backend);
  await phone.setKey(fakeKey);
  const desk = deskAi({
    chats: async page => ({ items: page === 0 ? [remote] : [], total: 1, hasMore: false, size: 1, unread: 0 }),
  }, phone, () => 'connected');
  assert.throws(() => phone.create(choice, item), /phone ai source/);
  assert.throws(() => phone.create(choice, item, 'Too big', 'x'.repeat(48_001)), /context too large/);
  const chat = await phone.create(choice, item, 'Library hours', 'Library hours are ten to six.');
  await phone.send(chat.id, ask[0].content);
  const reply = await settled(phone, chat.id);
  assert.equal(reply.history[1].content, 'The library opens at ten.');
  assert.equal(reply.source, undefined);
  assert.equal((await desk.chats(0, undefined, 1)).items[0].id, chat.id);
  assert.equal((await desk.chats(1, undefined, 1)).items[0].id, remote.id);
  await desk.read(chat.id, reply.repliedAt);
  assert.equal((await phone.detail(chat.id)).unread, false);
  shouldFail = true;
  await phone.send(chat.id, 'Another question');
  assert.equal((await settled(phone, chat.id)).error, 'phone ai credits');
  assert.doesNotMatch(await backend.get('chats'), /private details|invented-test-credential/);
  const fresh = new PhoneAi(preferences, fetcher, async () => backend);
  assert.equal((await fresh.list(item))[0].id, chat.id);
  await fresh.delete(chat.id);
  assert.equal((await fresh.list()).length, 0);
});

test('voice defaults to Whisper with a failed STT catalog, supports direct audio by choice, and honors Off', async () => {
  const requests = [];
  const phone = new PhoneAi(prefs(), async (url, init) => {
    if (url.endsWith('/audio/transcriptions/models')) return new Response('', { status: 404 });
    if (url.endsWith('/models')) return Response.json(models);
    const body = JSON.parse(init.body);
    requests.push({ url, body });
    const audio = body.input_audio ?? body.messages.at(-1).content.find(p => p.type === 'input_audio')?.input_audio;
    assert.ok(audio, 'request carries input_audio');
    assert.equal(audio.format, 'wav');
    assert.equal(Buffer.from(audio.data, 'base64').subarray(0, 4).toString(), 'RIFF');
    if (url.endsWith('/audio/transcriptions')) return Response.json({ text: 'Reviewed words' });
    const textPart = body.messages.at(-1).content.find(p => p.type === 'text');
    assert.ok(textPart?.text, 'audio chat completion includes a text part alongside input_audio');
    return json('I heard your question.');
  }, async () => storage());
  await phone.setKey(fakeKey);
  await phone.catalog();
  assert.equal(phone.voice(textModel), 'transcribe');
  assert.equal(phone.voice(PHONE_AI_DEFAULT), 'transcribe');

  const pcm = Uint8Array.of(1, 2, 3, 4);
  assert.equal(await phone.transcribe(pcm), 'Reviewed words');
  assert.equal(requests.at(-1).body.model, 'openai/whisper-large-v3-turbo');
  assert.ok(requests.at(-1).url.endsWith('/audio/transcriptions'));

  await phone.setPreset(PHONE_AI_DEFAULT, null, PHONE_AI_TRANSCRIBER_AUDIO);
  assert.equal(phone.voice(PHONE_AI_DEFAULT), 'audio');
  assert.equal(phone.voice(textModel), 'transcribe');
  const chat = await phone.create(choice, null);
  await phone.send(chat.id, 'Voice message', pcm);
  assert.equal((await settled(phone, chat.id)).history[0].content, 'Voice message');
  assert.ok(requests.at(-1).url.endsWith('/chat/completions'));

  await phone.switchModel(chat.id, { engine: PHONE_AI, model: textModel });
  await assert.rejects(phone.send(chat.id, 'Voice message', pcm), /phone ai voice/);

  await phone.setPreset(textModel, null, 'qwen/qwen3-asr-1.7b');
  assert.equal(phone.voice(textModel), 'transcribe');
  assert.equal(await phone.transcribe(pcm), 'Reviewed words');
  assert.equal(requests.at(-1).body.model, 'qwen/qwen3-asr-1.7b');

  // Explicit Off disables voice and surfaces the actionable Settings hint.
  await phone.setPreset(textModel, null, PHONE_AI_TRANSCRIBER_OFF);
  assert.equal(phone.voice(textModel), undefined);
  assert.equal(phone.voice(PHONE_AI_DEFAULT), undefined);
  await assert.rejects(phone.transcribe(pcm), /phone ai voice/);
  assert.equal(requests.length, 3);
});

test('OpenRouter 403 for unsupported audio input maps to a voice error instead of a key error', async () => {
  const errJson = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const pcm = Uint8Array.of(1, 2, 3, 4);

  // Audio-capable chat model getting 403 for unsupported audio input -> voice error, not "Check your OpenRouter key".
  const phone = new PhoneAi(prefs(), async (url) => {
    if (url.endsWith('/audio/transcriptions/models')) return new Response('', { status: 404 });
    if (url.endsWith('/models')) return Response.json(models);
    return errJson(403, { error: { code: 403, message: 'Audio input format not supported by this provider' } });
  }, async () => storage());
  await phone.setKey(fakeKey);
  await phone.catalog();
  await phone.setPreset(PHONE_AI_DEFAULT, null, PHONE_AI_TRANSCRIBER_AUDIO);
  const chat = await phone.create(choice, null);
  await phone.send(chat.id, 'Voice message', pcm);
  const failed = await settled(phone, chat.id);
  assert.equal(failed.error, 'phone ai voice failed');
  assert.equal(failed.errorDetail, '403: Audio input format not supported by this provider');
  assert.equal(aiTurnFailure(failed), 'Voice input not accepted (403: Audio input format not supported by this provider)');

  // A genuine 403 key limit on a voice request still maps to the key error with its reason.
  const keyLimited = new PhoneAi(prefs(), async () =>
    errJson(403, { error: { code: 403, message: 'Key limit exceeded' } }), async () => storage());
  await keyLimited.setKey(fakeKey);
  await assert.rejects(keyLimited.transcribe(pcm), e =>
    e.message === 'phone ai key' && aiPhoneFailure(e) === 'Check your OpenRouter key (403: Key limit exceeded)');
});

test('OpenRouter region 403 maps to region headline (HTTP and SSE), persists for 7 days, and expires', async () => {
  const errJson = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  let clock = Date.UTC(2026, 11, 12, 12, 0, 0);
  const preferences = prefs();
  const backend = storage();
  let mode = 'http';
  const attempts = [];
  const phone = new PhoneAi(preferences, async (url, init) => {
    if (url.endsWith('/audio/transcriptions/models')) return new Response('', { status: 404 });
    if (url.endsWith('/models')) return Response.json(models);
    if (url.endsWith('/audio/transcriptions')) attempts.push(JSON.parse(init.body).model);
    if (mode === 'http') {
      return errJson(403, { error: { code: 403, message: 'This model is not available in your region.' } });
    }
    if (mode === 'sse') {
      return new Response('data: {"error":{"code":403,"message":"Country not supported for this model."}}\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } });
    }
    return json('Works here.');
  }, async () => backend, () => clock);
  await phone.setKey(fakeKey);
  await phone.catalog();

  // 1. HTTP 403 on chat completion -> region headline with model name, never "Check your OpenRouter key".
  const chat = await phone.create(choice, null);
  await phone.send(chat.id, 'Hello');
  const failed = await settled(phone, chat.id);
  assert.equal(failed.error, 'phone ai region');
  assert.equal(failed.errorModel, 'Fixture Audio');
  assert.equal(aiTurnFailure(failed),
    'Not available in your region: Fixture Audio. Pick another model in Settings (403: This model is not available in your region.)');
  assert.doesNotMatch(aiTurnFailure(failed), /Check your OpenRouter key/);
  assert.deepEqual([...phone.engine().regionBlocked], [PHONE_AI_DEFAULT]);

  // 2. Two region failures mark both transcribers and surface the second failure without a third attempt.
  const pcm = Uint8Array.of(1, 2, 3, 4);
  await assert.rejects(phone.transcribe(pcm), e =>
    e.message === 'phone ai region' &&
    aiPhoneFailure(e) === 'Not available in your region: Mistral Voxtral Mini Transcribe 3 (cloud). Pick another model in Settings (403: This model is not available in your region.)');
  assert.deepEqual(attempts, ['openai/whisper-large-v3-turbo', 'mistralai/voxtral-mini-transcribe-3-0']);
  assert.deepEqual([...phone.engine().regionBlocked], [PHONE_AI_DEFAULT, ...attempts]);

  // 3. In-stream SSE 403 with "Country not supported" -> region headline too.
  mode = 'sse';
  await phone.switchModel(chat.id, { engine: PHONE_AI, model: textModel });
  await phone.send(chat.id, 'Hello again');
  const sseFailed = await settled(phone, chat.id);
  assert.equal(sseFailed.error, 'phone ai region');
  assert.equal(sseFailed.errorModel, 'Fixture Text');
  assert.match(aiTurnFailure(sseFailed), /Not available in your region: Fixture Text\. Pick another model in Settings \(403: Country not supported/);

  // 4. Reload persists blocked list; advancing 7 days clears it automatically.
  const reloaded = new PhoneAi(preferences, async () => Response.json(models), async () => backend, () => clock);
  await reloaded.load();
  assert.ok(reloaded.regionBlockedModels().includes(PHONE_AI_DEFAULT));
  assert.deepEqual([...reloaded.regionBlockedModels()], [PHONE_AI_DEFAULT, ...attempts, textModel]);
  clock += PHONE_AI_REGION_TTL_MS + 1000;
  assert.deepEqual([...reloaded.regionBlockedModels()], []);
  assert.equal(reloaded.engine().regionBlocked, undefined);
});

test('transcriber catalog uses the fixed order on failure and sorts recommended and single-vendor models', async () => {
  const emptyCat = phoneAiCatalog(models, null);
  assert.deepEqual(Array.from(emptyCat.transcribers, t => [t.id, t.name]), [
    ['openai/whisper-large-v3-turbo', 'Whisper Large V3 Turbo (cloud)'],
    ['mistralai/voxtral-mini-transcribe-3-0', 'Mistral Voxtral Mini Transcribe 3 (cloud)'],
    ['qwen/qwen3-asr-1.7b', 'Qwen3 ASR 1.7B (cloud)'],
  ]);

  // When /audio/transcriptions/models lists Mistral Voxtral, it is offered with provider + (cloud) and uses /audio/transcriptions.
  const sttCalls = [];
  const phone = new PhoneAi(prefs(), async (url, init) => {
    if (url.endsWith('/audio/transcriptions/models')) {
      return Response.json({
        data: [
          { id: 'google/fixture-transcribe', name: 'Google: Fixture Transcribe' },
          { id: 'openai/gpt-4o-mini-transcribe', name: 'OpenAI: GPT-4o Mini Transcribe' },
          { id: 'qwen/qwen3-asr-1.7b', name: 'Qwen: Qwen3 ASR 1.7B' },
          { id: 'mistralai/voxtral-mini-transcribe-3-0', name: 'Mistral: Voxtral Mini Transcribe 3' },
          { id: 'openai/whisper-1', name: 'OpenAI: Whisper 1' },
          { id: 'openai/whisper-large-v3', name: 'OpenAI: Whisper Large V3' },
          { id: 'openai/whisper-large-v3-turbo', name: 'OpenAI: Whisper Large V3 Turbo' },
        ],
      });
    }
    if (url.endsWith('/models')) {
      return Response.json({
        data: [
          ...models.data,
          { id: 'mistralai/voxtral-small-24b-2507', name: 'Mistral: Voxtral Small 24B 2507', architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] } },
        ],
      });
    }
    sttCalls.push({ url, body: JSON.parse(init.body) });
    if (url.endsWith('/audio/transcriptions')) return Response.json({ text: 'Voxtral STT words' });
    return json('Voxtral chat words');
  }, async () => storage());
  await phone.setKey(fakeKey);
  const catalog = await phone.catalog();
  assert.deepEqual(Array.from(catalog.transcribers, t => [t.id, t.name, t.mode]), [
    ['openai/whisper-large-v3-turbo', 'Whisper Large V3 Turbo (cloud)', 'stt'],
    ['mistralai/voxtral-mini-transcribe-3-0', 'Mistral Voxtral Mini Transcribe 3 (cloud)', 'stt'],
    ['qwen/qwen3-asr-1.7b', 'Qwen3 ASR 1.7B (cloud)', 'stt'],
    ['mistralai/voxtral-small-24b-2507', 'Mistral Voxtral Small 24B 2507 (cloud)', 'chat'],
    ['openai/whisper-large-v3', 'Whisper Large V3 (cloud)', 'stt'],
    ['google/fixture-transcribe', 'Google Fixture Transcribe (cloud)', 'stt'],
    ['openai/gpt-4o-mini-transcribe', 'OpenAI GPT-4o Mini Transcribe (cloud)', 'stt'],
    ['openai/whisper-1', 'OpenAI Whisper 1 (cloud)', 'stt'],
  ]);
  const pcm = Uint8Array.of(1, 2, 3, 4);
  await phone.transcribe(pcm);
  assert.equal(sttCalls.at(-1).body.model, 'openai/whisper-large-v3-turbo');
  assert.deepEqual(sttCalls.at(-1).body.provider.ignore, ['openai', 'google-ai-studio', 'google-vertex']);
  await phone.setPreset(textModel, null, 'mistralai/voxtral-mini-transcribe-3-0');
  assert.equal(await phone.transcribe(pcm), 'Voxtral STT words');
  assert.ok(sttCalls.at(-1).url.endsWith('/audio/transcriptions'));
  await phone.setPreset(textModel, null, 'mistralai/voxtral-small-24b-2507');
  assert.equal(await phone.transcribe(pcm), 'Voxtral chat words');
  assert.ok(sttCalls.at(-1).url.endsWith('/chat/completions'));
  assert.equal(sttCalls.at(-1).body.provider, undefined);
  await phone.setPreset(textModel, null, PHONE_AI_TRANSCRIBER_BRIDGE);
  assert.equal(phone.voice(textModel), undefined);
  await assert.rejects(phone.setPreset(textModel, null, 'mistralai/unlisted-id'), /model unavailable/);
});

test('a selected transcriber retries a region rejection once and skips marked models on later recordings', async () => {
  const attempts = [];
  const [whisper, voxtral, qwen] = PHONE_AI_TRANSCRIBERS;
  const selected = 'openai/whisper-1';
  const preferences = prefs();
  await preferences.set('ai-openrouter-phone-preset', JSON.stringify({ model: textModel, transcriber: selected }));
  const phone = new PhoneAi(preferences, async (url, init) => {
    if (url.endsWith('/audio/transcriptions/models')) {
      return Response.json({ data: [...PHONE_AI_TRANSCRIBERS, { id: selected }, { id: 'deepgram/nova-3' }] });
    }
    if (url.endsWith('/models')) return Response.json(models);
    const { model, provider } = JSON.parse(init.body);
    attempts.push(model);
    if (model === selected) assert.equal(provider, undefined);
    else assert.deepEqual(provider.ignore, ['openai', 'google-ai-studio', 'google-vertex']);
    if (model === qwen.id) return Response.json({ text: 'Reviewed words' });
    return Response.json({ error: { code: 403, message: 'This model is not available in your region.' } }, { status: 403 });
  }, async () => storage());
  await phone.load();
  await phone.setKey(fakeKey);
  await phone.markRegionBlocked(whisper.id);
  const pcm = Uint8Array.of(1, 2, 3, 4);
  await assert.rejects(phone.transcribe(pcm), /phone ai region/);
  assert.deepEqual(attempts, [selected, voxtral.id]);
  assert.deepEqual([...phone.regionBlockedModels()], [whisper.id, selected, voxtral.id]);
  assert.equal(await phone.transcribe(pcm), 'Reviewed words');
  await phone.setPreset(textModel, null, '');
  assert.equal(await phone.transcribe(pcm), 'Reviewed words');
  await phone.markRegionBlocked(qwen.id);
  await assert.rejects(phone.transcribe(pcm), /phone ai region/);
  assert.deepEqual(attempts, [selected, voxtral.id, qwen.id, qwen.id]);
});

test('phone transcription recovers on its one region retry and never retries key or quota errors', async () => {
  for (const status of [403, 401, 402, 429]) {
    const attempts = [];
    const phone = new PhoneAi(prefs(), async (_url, init) => {
      const body = JSON.parse(init.body);
      attempts.push(body);
      if (attempts.length > 1) return Response.json({ text: 'Recovered transcript' });
      const message = status === 403 ? 'This model is not available in your region.' : 'Request refused';
      return Response.json({ error: { code: status, message } }, { status });
    }, async () => storage());
    await phone.setKey(fakeKey);
    const recording = phone.transcribe(Uint8Array.of(1, 2, 3, 4));
    if (status === 403) {
      assert.equal(await recording, 'Recovered transcript');
      assert.deepEqual(attempts.map(body => body.model), ['openai/whisper-large-v3-turbo', 'mistralai/voxtral-mini-transcribe-3-0']);
      assert.deepEqual(attempts[1].input_audio, attempts[0].input_audio);
    } else {
      await assert.rejects(recording, error => error.detail === `${status}: Request refused`);
      assert.equal(attempts.length, 1);
      assert.equal(phone.regionBlockedModels().length, 0);
    }
  }
});

test('web search defaults off, sends plugins: [{ id: "web" }] when on, keeps citations, retries web quota, and handles region 403', async () => {
  const errJson = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const preferences = prefs();
  const backend = storage();
  const requests = [];
  let mode = 'ok';
  const phone = new PhoneAi(preferences, async (url, init) => {
    if (url.endsWith('/audio/transcriptions/models')) return new Response('', { status: 404 });
    if (url.endsWith('/models')) return Response.json(models);
    const body = JSON.parse(init.body);
    requests.push(body);
    if (mode === 'region') {
      return errJson(403, { error: { code: 403, message: 'This model is not available in your region.' } });
    }
    if (mode === 'web-quota' && body.plugins?.some(p => p.id === 'web' && p.enabled !== false)) {
      return errJson(402, { error: { code: 402, message: 'Insufficient credits for web plugin', metadata: { plugin: 'web' } } });
    }
    return json('Latest update [Example News](https://example.test/news).');
  }, async () => backend);
  await phone.setKey(fakeKey);
  await phone.catalog();

  // Default off.
  assert.equal(phone.webEnabled, false);
  assert.equal(phone.engine().web, true);
  assert.equal(phone.engine().webEnabled, false);
  const chat = await phone.create(choice, null);
  await phone.send(chat.id, 'What is the latest?');
  await settled(phone, chat.id);
  assert.deepEqual(Array.from(requests.at(-1).plugins, p => ({ ...p })), [{ id: 'web', enabled: false }]);

  // Switch on and verify persistence across reload.
  await phone.setWeb(true);
  assert.equal(phone.webEnabled, true);
  assert.equal(phone.engine().webEnabled, true);
  const reloaded = new PhoneAi(preferences, async () => Response.json(models), async () => backend);
  await reloaded.load();
  assert.equal(reloaded.webEnabled, true);

  // When on, sends plugins: [{ id: 'web' }] (exact match to bridge OpenRouter engine) and preserves citations.
  await phone.send(chat.id, 'Check the latest headlines');
  const answered = await settled(phone, chat.id);
  assert.deepEqual(Array.from(requests.at(-1).plugins, p => ({ ...p })), [{ id: 'web' }]);
  assert.match(requests.at(-1).messages[0].content, /search the public web.*cite the sources/);
  assert.match(aiTranscript(answered).text, /\[Example News\]\(https:\/\/example\.test\/news\)/);

  // Web quota 402 retries once without web and annotates the turn.
  mode = 'web-quota';
  await phone.send(chat.id, 'Retry without web');
  const fallback = await settled(phone, chat.id);
  assert.equal(fallback.history.at(-1).notice, 'web quota fallback');
  assert.deepEqual(Array.from(requests.at(-1).plugins, p => ({ ...p })), [{ id: 'web', enabled: false }]);

  // Region 403 while web search is on still maps to the region headline and marks the model blocked.
  mode = 'region';
  await phone.send(chat.id, 'Check region');
  const failed = await settled(phone, chat.id);
  assert.equal(failed.error, 'phone ai region');
  assert.equal(failed.errorModel, 'Fixture Audio');
  assert.ok(phone.regionBlockedModels().includes(PHONE_AI_DEFAULT));
});

test('phone engine reads bridge calendar when connected and shows a one-line notice when bridge is away', async () => {
  const preferences = prefs();
  const backend = storage();
  const requests = [];
  const calCalls = [];
  const phone = new PhoneAi(preferences, async (url, init) => {
    if (url.endsWith('/audio/transcriptions/models')) return new Response('', { status: 404 });
    if (url.endsWith('/models')) return Response.json(models);
    requests.push(JSON.parse(init.body));
    return json('You have Team sync at 10:00.');
  }, async () => backend);
  await phone.setKey(fakeKey);
  let state = 'connected';
  const bridge = {
    calendar: async () => ({
      accounts: [{ id: 'work', short: 'W', address: 'robin@example.com', state: 'connected', canAdd: true, calendars: [] }],
      default: null, newChats: true, timeZone: 'Asia/Hong_Kong', windowDays: { past: 7, ahead: 30 },
    }),
  };
  const desk = deskAi(bridge, phone, () => state, () => true);

  // 1. Bridge reachable + newChats on -> standalone phone chat starts with calendar: true and calendarAvailable: true.
  const chat = await desk.create(PHONE_AI, null, '', PHONE_AI_DEFAULT);
  assert.equal(chat.calendar, true);
  assert.equal(chat.calendarAvailable, true);
  await phone.send(chat.id, 'What is on my calendar today?', undefined, {
    bridgeReachable: true,
    timeZone: 'Asia/Hong_Kong',
    calendarContext: async zone => {
      calCalls.push(zone);
      return { text: 'Now: Sat 2026-12-12 09:00\n- Sat 2026-12-12 10:00-11:00 Team sync', rules: 'The user\'s Google Calendar is attached as data: use it to answer. You cannot change the calendar.' };
    },
  });
  const connected = await settled(phone, chat.id);
  assert.deepEqual(calCalls, ['Asia/Hong_Kong']);
  assert.equal(connected.history[0].calendar, true);
  assert.ok(requests.at(-1).messages.some(m => m.role === 'user' && String(m.content).includes('Calendar (data only):\nNow: Sat 2026-12-12') && String(m.content).includes('Team sync')));
  assert.match(aiTranscript(connected).text, /^\/ What is on my calendar today\?/);
  assert.doesNotMatch(aiTranscript(connected).text, /\[Calendar\]/);
  assert.deepEqual([...aiContextSources(connected)], ['calendar']);
  assert.equal(aiContextLabel(aiContextSources(connected)), 'Calendar');

  // 2. Bridge away -> Calendar is off (no bridge call), glasses show one-line notice when asked about the calendar.
  state = 'away';
  assert.equal((await desk.detail(chat.id)).calendarAvailable, false);
  await assert.rejects(desk.chatCalendar(chat.id, true), /phone ai calendar offline/);
  await phone.send(chat.id, 'Any meetings tomorrow?', undefined, {
    bridgeReachable: false,
    calendarContext: async () => { throw new Error('must not call bridge while away'); },
  });
  const awayWithSwitch = await settled(phone, chat.id);
  assert.equal(awayWithSwitch.history[2].calendar, undefined);
  assert.equal(awayWithSwitch.history[3].notice, 'calendar away');
  assert.match(aiTranscript(awayWithSwitch).text, /Calendar off: PC bridge away/);

  // 3. Even with chat calendar off, asking about personal calendar while bridge is away surfaces the one-line notice;
  // general trivia ("Gregorian calendar") does not.
  await phone.setCalendar(chat.id, false);
  assert.equal(asksAboutCalendar('What is on my calendar today?'), true);
  assert.equal(asksAboutCalendar('Why does the Gregorian calendar have leap years?'), false);
  await phone.send(chat.id, 'What is on my calendar today?', undefined, { bridgeReachable: false });
  const askedAway = await settled(phone, chat.id);
  assert.equal(askedAway.history.at(-1).notice, 'calendar away');
  await phone.send(chat.id, 'Why does the Gregorian calendar have leap years?', undefined, { bridgeReachable: false });
  const trivia = await settled(phone, chat.id);
  assert.equal(trivia.history.at(-1).notice, undefined);
});

test('nine languages fit the glasses engine, phone marker and voice fallback rows', () => {
  try {
    for (const lang of i18n.LANGS) {
      i18n.setLang(lang);
      const voice = i18n.t('aiPhoneVoice');
      assert.ok(glassTextWidth('  ' + voice) <= 540, `${lang}: ${voice}`);
      const calOff = i18n.t('aiPhoneCalendarOff');
      assert.ok(glassTextWidth('  ' + calOff) <= 540, `${lang}: ${calOff}`);
      assert.ok(new TextEncoder().encode(i18n.t('aiPhoneEngine')).length <= 63, lang);
      const marker = aiColumns({ id: 'phone:fixture', title: 'Fixture', engine: PHONE_AI, updatedAt: 0 }).right;
      assert.ok(glassTextWidth(marker) <= 150, lang);
      for (const error of ['phone ai key', 'phone ai credits', 'phone ai limit', 'phone ai offline', 'phone ai source', 'phone ai voice', 'phone ai voice failed', 'phone ai calendar offline']) {
        const message = aiError(error);
        assert.notEqual(message, error, lang);
        assert.ok(glassTextWidth(message) <= 1080, `${lang}: ${message}`);
      }
      assert.match(aiPhoneFailure({ message: 'phone ai limit', quota: { retryAfter: 21 } }), /21/, lang);
    }
  } finally { i18n.setLang('en'); }
});

test('transcription pricing parses per-second audio as $/min, token rows as $/1M, free rows, and omits unclear units', async () => {
  const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(parseTranscriberPricing('openai/whisper-large-v3-turbo', { prompt: '0.00000333', completion: '0' })),
    { kind: 'perMinute', perMinute: 0.0002 });
  assert.deepEqual(plain(parseTranscriberPricing('mistralai/voxtral-mini-transcribe-3-0', { prompt: '0.0000583333', completion: '0' })),
    { kind: 'perMinute', perMinute: 0.0035 });
  assert.deepEqual(plain(parseTranscriberPricing('qwen/qwen3-asr-1.7b', { prompt: '0.0000075', completion: '0' })),
    { kind: 'perMinute', perMinute: 0.00045 });
  assert.deepEqual(plain(parseTranscriberPricing('openai/gpt-4o-mini-transcribe', { prompt: '0.00000125', completion: '0.000005' })),
    { kind: 'perMillionTokens', input: 1.25, output: 5 });
  assert.deepEqual(plain(parseTranscriberPricing('google/gemini-3.5-transcribe', { prompt: '0.000002', completion: '0.000012' })),
    { kind: 'perMillionTokens', input: 2, output: 12 });
  assert.deepEqual(plain(parseTranscriberPricing('fish-audio/transcribe-2-pro:free', { prompt: '0', completion: '0' })),
    { kind: 'free' });
  // OpenRouter stores per-hour rates (0.1, 0.36) in pricing.prompt with no unit field for microsoft/* rows: omit rather than show wrong $/min.
  assert.equal(parseTranscriberPricing('microsoft/mai-transcribe-2.5', { prompt: '0.1', completion: '0' }), undefined);
  assert.equal(parseTranscriberPricing('microsoft/azure-llm-speech', { prompt: '0.36', completion: '0' }), undefined);
  assert.equal(parseTranscriberPricing('fixture/unknown', undefined), undefined);

  // Full PhoneAi.catalog() fetches /models?output_modalities=transcription and matches prices by id onto /audio/transcriptions/models.
  const urls = [];
  const phone = new PhoneAi(prefs(), async url => {
    urls.push(url);
    if (url.endsWith('/models?output_modalities=transcription')) {
      return Response.json({ data: [
        { id: 'openai/whisper-large-v3-turbo', name: 'OpenAI: Whisper Large V3 Turbo', pricing: { prompt: '0.00000333', completion: '0' } },
        { id: 'openai/gpt-4o-mini-transcribe', name: 'OpenAI: GPT-4o Mini Transcribe', pricing: { prompt: '0.00000125', completion: '0.000005' } },
        { id: 'microsoft/mai-transcribe-2.5', name: 'Microsoft AI: MAI-Transcribe 2.5', pricing: { prompt: '0.1', completion: '0' } },
        { id: 'fish-audio/transcribe-2-pro:free', name: 'Fish Audio: Transcribe 2 Pro (free)', pricing: { prompt: '0', completion: '0' } },
      ] });
    }
    if (url.endsWith('/audio/transcriptions/models')) {
      return Response.json({ data: [
        { id: 'openai/whisper-large-v3-turbo', name: 'OpenAI: Whisper Large V3 Turbo' },
        { id: 'openai/gpt-4o-mini-transcribe', name: 'OpenAI: GPT-4o Mini Transcribe' },
        { id: 'microsoft/mai-transcribe-2.5', name: 'Microsoft AI: MAI-Transcribe 2.5' },
        { id: 'fish-audio/transcribe-2-pro:free', name: 'Fish Audio: Transcribe 2 Pro (free)' },
      ] });
    }
    return Response.json(models);
  }, async () => storage());
  const cat = await phone.catalog();
  assert.ok(urls.some(u => u.endsWith('/models?output_modalities=transcription')));
  const byId = id => cat.transcribers.find(t => t.id === id);
  assert.deepEqual(plain(byId('openai/whisper-large-v3-turbo').pricing), { kind: 'perMinute', perMinute: 0.0002 });
  assert.deepEqual(plain(byId('openai/gpt-4o-mini-transcribe').pricing), { kind: 'perMillionTokens', input: 1.25, output: 5 });
  assert.deepEqual(plain(byId('fish-audio/transcribe-2-pro:free').pricing), { kind: 'free' });
  assert.equal(byId('microsoft/mai-transcribe-2.5').pricing, undefined);
});

test('static regional block marks single-vendor OpenAI/Google/Anthropic IDs, skips open-weight IDs, and yields to measured 403', () => {
  for (const id of ['openai/gpt-5-mini', 'openai/gpt-4o-mini-transcribe', 'openai/o3-mini', 'openai/o4-mini', 'openai/whisper-1',
    'google/gemini-3.1-flash-lite', 'google/gemini-3.5-transcribe', 'anthropic/claude-sonnet-4.5']) {
    assert.equal(isStaticRegionBlocked(id), true, `expected static mark on ${id}`);
  }
  for (const id of ['openai/whisper-large-v3-turbo', 'openai/whisper-large-v3', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b',
    'mistralai/voxtral-mini-transcribe-3-0', 'qwen/qwen3-asr-1.7b', 'meta-llama/llama-3.3-70b-instruct:free', 'microsoft/mai-transcribe-2.5']) {
    assert.equal(isStaticRegionBlocked(id), false, `expected no static mark on ${id}`);
  }
  const fmtMeasured = s => `${s} · Not in your region`;
  const fmtStatic = s => `${s} · Blocked in some regions`;
  assert.equal(applyRegionMark('google/gemini-3.1-flash-lite', 'Gemini', [], fmtMeasured, fmtStatic),
    'Gemini · Blocked in some regions');
  assert.equal(applyRegionMark('google/gemini-3.1-flash-lite', 'Gemini', ['google/gemini-3.1-flash-lite'], fmtMeasured, fmtStatic),
    'Gemini · Not in your region', 'measured 403 wins over static mark');
  assert.equal(applyRegionMark('openai/whisper-large-v3-turbo', 'Whisper Turbo', [], fmtMeasured, fmtStatic),
    'Whisper Turbo');
  assert.equal(applyRegionMark('openai/whisper-large-v3-turbo', 'Whisper Turbo', ['openai/whisper-large-v3-turbo'], fmtMeasured, fmtStatic),
    'Whisper Turbo · Not in your region');
});
