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
const { PhoneAi, deskAi, PHONE_AI, PHONE_AI_DEFAULT, requestPhoneAi, phoneAiCatalog } = load('ai-phone', name => (name === './phone-key-field' ? phoneKeyField : {}));
const { glassTextWidth } = load('text');
const { aiError, aiPhoneFailure, aiTurnFailure, aiTranscript, aiColumns } = load('ai-chat', () => ({ ...i18n, readMarker: () => '-' }));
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

test('voice uses the selected audio model or configured transcription and otherwise offers the fallback', async () => {
  let audioCalls = 0;
  const phone = new PhoneAi(prefs(), async (url, init) => {
    if (url.endsWith('/models')) return Response.json(models);
    audioCalls++;
    const body = JSON.parse(init.body);
    const audio = body.input_audio ?? body.messages.at(-1).content[0].input_audio;
    assert.equal(audio.format, 'wav');
    assert.equal(Buffer.from(audio.data, 'base64').subarray(0, 4).toString(), 'RIFF');
    if (url.endsWith('/audio/transcriptions')) return Response.json({ text: 'Reviewed words' });
    return json('I heard your question.');
  }, async () => storage());
  await phone.setKey(fakeKey);
  await phone.catalog();
  assert.equal(phone.voice(textModel), undefined);
  assert.equal(audioCalls, 0);
  assert.equal(phone.voice(PHONE_AI_DEFAULT), 'audio');
  const chat = await phone.create(choice, null);
  const pcm = Uint8Array.of(1, 2, 3, 4);
  await phone.send(chat.id, 'Voice message', pcm);
  assert.equal((await settled(phone, chat.id)).history[0].content, 'Voice message');
  await phone.switchModel(chat.id, { engine: PHONE_AI, model: textModel });
  await assert.rejects(phone.send(chat.id, 'Voice message', pcm), /phone ai voice/);
  await phone.setPreset(textModel, null, 'openai/whisper-1');
  assert.equal(phone.voice(textModel), 'transcribe');
  assert.equal(await phone.transcribe(pcm), 'Reviewed words');
  assert.equal(audioCalls, 2);
});

test('nine languages fit the glasses engine, phone marker and voice fallback rows', () => {
  try {
    for (const lang of i18n.LANGS) {
      i18n.setLang(lang);
      const voice = i18n.t('aiPhoneVoice');
      assert.ok(glassTextWidth('  ' + voice) <= 540, `${lang}: ${voice}`);
      assert.ok(new TextEncoder().encode(i18n.t('aiPhoneEngine')).length <= 63, lang);
      const marker = aiColumns({ id: 'phone:fixture', title: 'Fixture', engine: PHONE_AI, updatedAt: 0 }).right;
      assert.ok(glassTextWidth(marker) <= 150, lang);
      for (const error of ['phone ai key', 'phone ai credits', 'phone ai limit', 'phone ai offline', 'phone ai source']) {
        const message = aiError(error);
        assert.notEqual(message, error, lang);
        assert.ok(glassTextWidth(message) <= 1080, `${lang}: ${message}`);
      }
      assert.match(aiPhoneFailure({ message: 'phone ai limit', quota: { retryAfter: 21 } }), /21/, lang);
    }
  } finally { i18n.setLang('en'); }
});
