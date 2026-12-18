import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createItemContext } from '../bridge/ai-chat.mjs';
import { AiError, cliFailure, codexChatArgs, createAiEngines, cursorChatArgs, cursorStderrDiagnostic,
  ENGINE_IDS, estimateTokens, geminiRequest, ollamaWebRequest, openRouter, sourceCost,
  providerFailure } from '../bridge/ai-engines.mjs';
import { indexDocument, wholeDocumentRequest } from '../bridge/ai-long-document.mjs';
import { runProcess } from '../bridge/reader-engines.mjs';
import { geminiChatCatalog, geminiPricing } from '../bridge/gemini-models.mjs';
import { modelQueue } from '../bridge/image.mjs';
import { captureConsole, noEngines, serve, tempDir, until } from './reader-helpers.mjs';

const idPath = id => '/api/ai/chats/' + id;
const listPath = item => '/api/ai/chats?' + new URLSearchParams({ item: JSON.stringify(item) });
const testKey = 'fixture-key-must-stay-local';
const models = { local: 'fixture-local:32k', claude: 'opus', 'claude-workspace': 'sonnet', codex: 'fixture-codex',
  'codex-workspace': 'auto', cursor: 'fixture-cursor', antigravity: 'auto', openrouter: 'fixture/model', gemini: 'gemini-fixture' };
const text = 'Fixture question';
const commands = Object.fromEntries(['claude', 'codex', 'cursor'].map(id => [id, { file: id + '-stub' }]));
const date = Date.parse('2026-11-30T14:20:00Z');
const localModel = { model_info: { 'general.architecture': 'fixture' }, parameters: 'num_ctx 32768' };
const reply = content => new Response(JSON.stringify(content));

test('AI Chat switches engine and model with history, persisted notes and answer attribution', async t => {
  const dir = tempDir(t), calls = [], logs = captureConsole(t);
  const { resolve: release, promise: hold } = Promise.withResolvers();
  const item = { kind: 'reader', id: 'fixture-source' };
  const source = 'Fixture background and long document appendix. '.repeat(1000);
  const oldId = '23c5eea1-be34-4e2f-82e3-9aedf3456444';
  await mkdir(join(dir, 'chats'));
  const legacy = [{ role: 'user', content: 'Original question' }, { role: 'assistant', content: 'Original answer' }];
  await writeFile(join(dir, 'chats', oldId + '.json'), JSON.stringify({
    id: oldId, engine: 'claude', model: 'opus', item, title: 'Fixture source', history: legacy, updatedAt: date,
  }));
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, context: async () => ({ text: source, title: 'Fixture source' }),
    provider: {
      engines: async () => [
        { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus'], available: true },
        { id: 'cursor', model: 'auto', models: ['auto', 'fixture-cursor'], available: true },
        { id: 'local', model: 'fixture-local', models: ['fixture-local'], available: false },
      ],
      inputBudget: async turn => ({ unit: 'characters', limit: turn.id === 'cursor' ? 800 : source.length + 200 }),
      answer: async turn => {
        calls.push(turn);
        if (turn.id === 'claude') { await hold; return 'First fixture answer'; }
        return { content: 'Second fixture answer', model: 'Resolved Model' };
      },
    } } };
  const bridge = await serve(t, options);
  assert.equal((await bridge.get('/api/capabilities')).data.aiChatEngine, true);
  assert.equal((await bridge.post('/api/ai/chats', { engine: 'claude', model: 'opus' })).data.model, 'opus');
  const path = idPath(oldId), switchPath = path + '/engine';
  assert.deepEqual((await bridge.get(path)).data.history[1], { ...legacy[1], engine: 'claude', model: 'opus' });
  const choice = { engine: 'cursor', model: 'auto' };
  const change = { after: 4, ...choice };
  for (const engine of ['unknown', 'local']) {
    const result = await bridge.post(switchPath, { engine, model: 'fixture-local' });
    assert.deepEqual([result.status, result.data.error], [503, 'engine unavailable']);
  }
  const unknown = await bridge.post(switchPath, { engine: 'cursor', model: 'unknown' });
  assert.deepEqual([unknown.status, unknown.data.error], [400, 'model unavailable']);
  assert.equal((await bridge.call(switchPath, { method: 'POST', token: '' })).status, 401);
  await bridge.post(path + '/messages', { text });
  try {
    await until(() => calls.length === 1);
    const busy = await bridge.post(switchPath, choice);
    assert.deepEqual([busy.status, busy.data.error], [409, 'already thinking']);
  } finally { release(); }
  const finished = await until(async () => {
    const { data } = await bridge.get(path);
    return !data.working && data;
  });
  assert.equal(finished.history.at(-1).model, 'opus');
  const { status, data } = await bridge.post(switchPath, choice);
  assert.equal(status, 200);
  assert.deepEqual(data.engineChanges, [change]);
  assert.deepEqual([data.engine, data.model, data.item], [choice.engine, choice.model, item]);
  assert.deepEqual(data.history[1], { ...legacy[1], engine: 'claude', model: 'opus' });
  assert.deepEqual((await bridge.post(switchPath, choice)).data.engineChanges, [change], 'retry leaves one note');
  const listed = (await bridge.get('/api/ai/chats')).data.items.find(row => row.id === oldId);
  assert.deepEqual([listed.engine, listed.model, listed.engineChanges], [choice.engine, choice.model, undefined]);
  const restarted = await serve(t, options);
  assert.deepEqual((await restarted.get(path)).data.engineChanges, [change]);
  await restarted.post(path + '/messages', { text: 'Find the appendix' });
  const done = await until(async () => {
    const { data } = await restarted.get(path);
    return !data.working && data;
  });
  assert.deepEqual(done.history.at(-1), { role: 'assistant', content: 'Second fixture answer', engine: 'cursor',
    model: 'Resolved Model', documentMode: 'relevant', autoModel: true });
  assert.deepEqual([calls.at(-1).id, calls.at(-1).model], ['cursor', 'auto']);
  assert.deepEqual(calls.at(-1).history.slice(0, -1),
    finished.history.map(({ role, content }) => ({ role, content })));
  assert.ok(calls.at(-1).source.length <= 800);
  const switchLog = logs.find(line => line.includes(' -> '));
  // The old plain-Claude chat moved to Claude (workspace) on load (2026-12-18); its earlier answers keep 'claude'.
  assert.equal(switchLog, `[ai] chat=${oldId} engine=["claude-workspace","opus"] -> ["cursor","auto"]`);
});

test('AI route gate, key storage and masking, and engine capability order', async t => {
  const dir = tempDir(t), logs = captureConsole(t);
  const { call, get, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines },
    // workspaceEnv: {} keeps the machine's real OneDrive chat folder from making Claude (workspace) available here.
    aiOptions: { dir, keyDir: dir, commands, workspaceEnv: {}, transport: async url => reply(url.endsWith('/api/tags')
      ? { models: [{ name: models.local }, { name: 'looks-local' }, { name: 'explicit-cloud' }] }
      : url && (++checks === 1 ? localModel : { ...localModel, remote_host: 'fixture' })), home: dir } });
  let checks = 0;
  assert.equal((await call('/api/ai/settings', { token: '' })).status, 401);
  assert.equal((await call('/api/ai/settings', { host: 'public.example.test' })).status, 403);
  assert.equal((await call('/api/ai/settings', { method: 'OPTIONS', token: '', host: 'public.example.test' })).status, 403);
  const caps = (await get('/api/capabilities')).data;
  // One Claude and one Codex (2026-12-18): the workspace engines, available without a working folder.
  assert.deepEqual(caps.ai, ['local', 'claude-workspace', 'codex-workspace', 'cursor']);
  assert.equal(caps.aiTools, true);
  assert.equal(caps.aiPage, true);
  assert.equal(caps.modules.at(-1), 'ai');
  assert.deepEqual((await get('/api/ai/engines')).data.engines[0], { id: 'local', model: models.local, models: [models.local], available: true });
  const saved = await post('/api/ai/settings', { models, openRouterKey: testKey, geminiKey: testKey });
  assert.deepEqual(saved.data.keySources, { openrouter: 'phone', gemini: 'phone', local: null });
  assert.deepEqual(saved.data.engines.map(({ id, model, available }) => [id, model, available]),
    ENGINE_IDS.map(id => [id, models[id], id !== 'antigravity']));
  assert.equal(await readFile(join(dir, 'openrouter-key'), 'utf8'), testKey);
  assert.doesNotMatch(await readFile(join(dir, 'settings.json'), 'utf8'), new RegExp(testKey));
  assert.doesNotMatch(JSON.stringify([saved, await get('/api/ai/settings'), await get('/api/capabilities'), logs]), new RegExp(testKey));
  const reopened = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, commands: {}, home: dir, transport: async () => reply({ models: [] }) } });
  assert.deepEqual((await reopened.get('/api/ai/settings')).data.keySources, { openrouter: 'phone', gemini: 'phone', local: null });
  assert.deepEqual((await reopened.get('/api/capabilities')).data.ai, ['openrouter', 'gemini']);
  assert.deepEqual((await reopened.post('/api/ai/settings', { openRouterKey: null, geminiKey: null })).data.keySources,
    { openrouter: null, gemini: null, local: null });
  await assert.rejects(readFile(join(dir, 'openrouter-key')), { code: 'ENOENT' });
  await assert.rejects(readFile(join(dir, 'gemini-key')), { code: 'ENOENT' });
  assert.ok(!(await reopened.get('/api/capabilities')).data.modules.includes('ai'));
  assert.equal((await reopened.get('/api/ai/chats?item=invalid')).status, 400);
});

test('AI Chat listing accepts a size without changing the default or the source filter', async t => {
  const dir = tempDir(t), item = { kind: 'reader', id: 'fixture-doc' };
  let now = date;
  const { get, post } = await serve(t, { readerConfig: false, aiOptions: {
    dir, keyDir: dir, now: () => ++now,
    provider: { engines: async () => [{ id: 'local', model: 'fixture', available: true }], answer: async () => 'Fixture answer' },
    context: async () => ({ title: 'Fixture source', text: 'Fixture source text' }),
  } });
  const ids = [], linked = [];
  for (let i = 0; i < 43; i++) {
    const source = i % 2 === 0 ? item : null;
    const { status, data } = await post('/api/ai/chats', { engine: 'local', item: source });
    assert.equal(status, 200);
    // Listed only after a question (2026-12-18); one at a time keeps the creation order as the activity order.
    await post(idPath(data.id) + '/messages', { text });
    await until(async () => !(await get(idPath(data.id))).data.working);
    ids.unshift(data.id);
    if (source) linked.unshift(data.id);
  }
  for (const raw of [null, 1, 22, 40]) {
    const size = raw ?? 8;
    for (const page of [0, 1]) {
      const { data } = await get(`/api/ai/chats?page=${page}${raw === null ? '' : `&size=${raw}`}`);
      assert.equal(data.size, raw === null ? undefined : size);
      assert.deepEqual(data.items.map(row => row.id), ids.slice(page * size, (page + 1) * size));
      assert.equal(data.total, ids.length);
      assert.equal(data.hasMore, (page + 1) * size < ids.length);
    }
  }
  const filtered = (await get(listPath(item) + '&page=1&size=20')).data;
  assert.deepEqual(filtered.items.map(row => row.id), linked.slice(20));
  assert.deepEqual([filtered.size, filtered.total, filtered.hasMore], [20, linked.length, false]);
  for (const raw of ['0', '41', '-1', '1.5', '', 'no']) assert.equal((await get(`/api/ai/chats?size=${raw}`)).status, 400);
});

test('OpenRouter model list is private, filtered against the public catalog, and cached for one day', async t => {
  const dir = tempDir(t);
  const proxy = 'http://fixture.test:8881';
  const claudeSettingsFile = join(dir, 'proxy.json');
  await writeFile(claudeSettingsFile, JSON.stringify({ env: { HTTPS_PROXY: proxy } }));
  const architecture = { input_modalities: ['text', 'image'], output_modalities: ['text'] };
  const row = (id, name, pricing = {}) => ({ id, name, architecture, pricing, raw: testKey });
  const freeLlama = 'meta-llama/llama-3.3-70b-instruct:free';
  const qwen = 'qwen/qwen3-30b-a3b-instruct-2507';
  let stamp = date, reachable = true;
  const requested = [];
  const options = { dir, keyDir: dir, commands: {}, home: dir, routerCatalogNow: () => stamp,
    proxyOptions: { claudeSettingsFile, routeFile: null, reachable: async () => reachable },
    transport: async () => reply({ models: [] }),
    routerModels: async (...args) => {
      requested.push(args);
      return { data: [
        { ...row('deepseek/deepseek-v3.2', 'DeepSeek', { prompt: '0.00000025', completion: '0.000001' }),
          reasoning: { supported_efforts: ['high', 'low'] } },
        row(freeLlama, 'Free Llama'), row(qwen, 'Qwen', { completion: '-1' }),
        row('other/model', 'Another chat model'),
        { ...row('mistralai/mistral-small-3.2-24b-instruct', 'Images'), architecture: { ...architecture, output_modalities: ['image'] } },
      ] };
    },
  };
  const bridge = await serve(t, { readerConfig: false, aiOptions: options });
  const path = '/api/ai/engines/openrouter/models';
  assert.equal((await bridge.call(path, { token: '' })).status, 401);
  assert.equal((await bridge.call(path, { host: 'public.example.test' })).status, 403);
  assert.equal(requested.length, 0);
  const [first, concurrent] = await Promise.all([bridge.get(path), bridge.get(path)]);
  assert.equal(first.status, 200);
  assert.deepEqual(first, concurrent);
  assert.deepEqual(first.data.recommended, ['deepseek/deepseek-v3.2', freeLlama, qwen]);
  assert.deepEqual(first.data.models.find(model => model.id === 'deepseek/deepseek-v3.2'),
    { id: 'deepseek/deepseek-v3.2', name: 'DeepSeek', input: 0.25, output: 1, inputs: ['text', 'image'],
      efforts: ['low', 'high'] });
  assert.equal(first.data.models.length, 4);
  assert.equal(first.data.models.find(model => model.id === qwen).output, undefined);
  assert.ok(!JSON.stringify(first.data).includes(testKey));
  assert.equal(requested.length, 1);
  assert.equal(requested[0].length, 1);
  assert.equal(requested[0][0].url, proxy);
  stamp += 86_399_999;
  reachable = false;
  assert.deepEqual(await bridge.get(path), first);
  stamp += 1;
  assert.equal((await bridge.get(path)).status, 503);
  assert.equal(requested.length, 1);
  reachable = true;
  assert.deepEqual(await bridge.get(path), first);
  assert.equal(requested.length, 2);
});

test('Codex settings flag a saved model rejection until a newer successful turn', async t => {
  const dir = tempDir(t);
  let fail = true, stamp = date;
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, now: () => ++stamp, provider: {
    engines: async () => [{ id: 'codex-workspace', model: 'fixture-codex', models: ['auto', 'fixture-codex'], available: true }],
    answer: async () => { if (fail) throw new AiError(cliFailure({ stderr: 'model_not_found' })); return 'OK'; },
  } } });
  // 'codex' (an older app's plain Codex) opens Codex with Files off, so the fixture needs no working folder.
  const chat = (await bridge.post('/api/ai/chats', { engine: 'codex' })).data;
  assert.equal(chat.engine, 'codex-workspace');
  const ask = async () => {
    await bridge.post(idPath(chat.id) + '/messages', { text });
    await until(async () => !(await bridge.get(idPath(chat.id))).data.working);
  };
  await ask();
  assert.deepEqual((await bridge.get('/api/ai/settings')).data.engines[0].unavailableModels, ['fixture-codex']);
  fail = false;
  await ask();
  assert.deepEqual((await bridge.get('/api/ai/settings')).data.engines[0].unavailableModels, []);
});

test('Codex lists cache-visible models after auto and has an auto fallback for a missing cache', async t => {
  const dir = tempDir(t);
  const previous = process.env.CODEX_HOME;
  process.env.CODEX_HOME = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = previous;
  });
  const engines = createAiEngines({ commands, transport: async () => reply({ models: [] }),
    proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null } });
  const codex = async () => (await engines.engines({}, {})).find(row => row.id === 'codex-workspace');
  assert.deepEqual((await codex()).models, ['auto']);
  const allowed = { slug: 'fixture-codex', visibility: 'list', supported_reasoning_levels: [{ effort: 'high' }, { effort: 'low' }] };
  await writeFile(join(dir, 'models_cache.json'), JSON.stringify({ models: [allowed, allowed,
    { slug: 'hidden-fixture', visibility: 'hidden' }, { slug: 'other-fixture', visibility: 'list' }] }));
  assert.equal((await codex()).model, 'auto');
  assert.deepEqual((await codex()).models, ['auto', 'fixture-codex', 'other-fixture']);
  assert.deepEqual((await codex()).efforts, { 'fixture-codex': ['low', 'high'] });
});

test('Gemini settings order and filter the account catalog while retaining a saved legacy ID', async t => {
  const row = (id, extra = {}) => ({ name: 'models/' + id, supportedGenerationMethods: ['generateContent', 'countTokens'], ...extra });
  const rows = [
    row('gemini-pro-latest', { baseModelId: 'models/gemini-3.1-pro-preview' }),
    row('gemini-4-carbon'), row('gemini-3-flash-preview'), row('gemini-4-neon'),
    row('gemini-4-argon'), row('gemini-4-hydrogen'), row('gemini-flash-lite-latest', { version: 'gemini-3.5-flash-lite' }),
    row('gemini-flash-latest', { baseModelId: 'gemini-flash-latest' }), row('gemini-3.8-flash'),
    row('gemini-omni-flash-preview'), row('gemini-video-fixture'),
    row('gemini-other-fixture', { displayName: 'Video model' }),
    row('gemini-special-fixture', { supportedGenerationMethods: ['generateContent', 'generateImages'] }),
    row('gemini-tool-fixture', { supportedGenerationMethods: ['embedContent'] }),
    row('gemini-2.0-flash-001'), row('gemini-3-pro-preview'),
    row('gemini-3.6-flash-preview-07-26'), row('gemini-3.9-flash-preview'), row('gemini-4-unknown'),
  ];
  const dir = tempDir(t);
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, commands: {},
    proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null }, transport: async () => reply({ models: [] }),
    gemini: async () => ({ models: rows }),
  } });
  const saved = 'gemini-3-flash-preview';
  await bridge.post('/api/ai/settings', { geminiKey: testKey, models: { gemini: saved } });
  const result = await bridge.post('/api/ai/engines/gemini/models', {});
  assert.equal(result.status, 200);
  const gemini = result.data.engines.find(engine => engine.id === 'gemini');
  assert.equal(gemini.model, saved);
  assert.deepEqual(gemini.models, [
    'gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-carbon', 'gemini-4-argon',
    'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest',
    'gemini-3.8-flash', 'gemini-3.9-flash-preview', 'gemini-4-unknown',
  ]);
  assert.equal(gemini.pricing.source, 'https://aistudio.google.com/docs/pricing');
  assert.equal(gemini.pricing.asOf, '2026-11-30');
  assert.deepEqual(gemini.pricing.grounding, { perThousand: 14, monthlyAllowance: 5000 });
  assert.deepEqual(gemini.pricing.models['gemini-4-hydrogen'], { input: 1.5, output: 7.5 });
  assert.deepEqual(gemini.pricing.models['gemini-4-neon'], { input: 3, output: 15, paidOnly: true });
  assert.deepEqual(gemini.pricing.models['gemini-flash-lite-latest'], { input: 0.3, output: 2.5 });
  assert.deepEqual(gemini.pricing.models['gemini-pro-latest'],
    { input: 2, output: 12, paidOnly: true, long: { above: 200_000, input: 4, output: 18 } });
  assert.equal(gemini.pricing.models['gemini-flash-latest'], undefined);
  assert.equal(gemini.pricing.models['gemini-4-unknown'], undefined);

  const catalog = geminiChatCatalog(rows);
  for (const model of ['gemini-4-carbon', 'gemini-4-argon']) {
    assert.deepEqual(geminiPricing(catalog, '2026-11-30').models[model], { input: 2, output: 10, paidOnly: true });
    assert.deepEqual(geminiPricing(catalog, '2026-12-01').models[model], { input: 4, output: 20, paidOnly: true });
  }
  assert.deepEqual(geminiPricing(catalog, '2026-11-30').models['gemini-3.8-flash'], { input: 0.75, output: 3.75 });
  assert.deepEqual(geminiPricing(catalog, '2027-01-01').models['gemini-3.8-flash'], { input: 1.5, output: 7.5 });
});

test('key files are re-read for both cloud APIs and masked, with phone keys taking precedence', async t => {
  const dir = tempDir(t), keyDir = tempDir(t), logs = captureConsole(t);
  const fileKeys = { openrouter: 'fixture-openrouter-file', gemini: 'fixture-gemini-file' };
  const phoneKeys = { openrouter: 'fixture-openrouter-phone', gemini: 'fixture-gemini-phone' };
  const newGeminiKey = 'fixture-gemini-replaced';
  for (const [id, key] of Object.entries(fileKeys)) await writeFile(join(keyDir, id + '-key.txt'), ' ' + key + '\r\n');
  const sentKeys = [];
  const { get, post } = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir, commands: {}, home: dir,
    transport: async () => reply({ models: [] }),
    router: async ({ key }) => { sentKeys.push(['openrouter', key]); return 'Fixture router answer'; },
    gemini: async ({ key, path, body }) => {
      if (!body) {
        sentKeys.push(['gemini catalog', key]);
        const page = new URL(path, 'http://test.invalid').searchParams.get('pageToken');
        if (page) return { models: [{ name: 'models/gemini-text-pro', supportedGenerationMethods: ['generateContent'], inputTokenLimit: 1000 }] };
        return { nextPageToken: 'page-token', models: [
          { name: 'models/gemini-fixture', supportedGenerationMethods: ['generateContent'], inputTokenLimit: 16000 },
          { name: 'models/gemini-embed', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/gemini-text-image', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-text-tts', supportedGenerationMethods: ['generateContent'] },
        ] };
      }
      sentKeys.push(['gemini', key]);
      return { candidates: [{ content: { parts: [{ text: 'Fixture Gemini answer' }] } }] };
    },
  } });
  const initial = await post('/api/ai/settings', { models: { openrouter: models.openrouter, gemini: models.gemini } });
  assert.deepEqual(initial.data.keySources, { openrouter: 'file', gemini: 'file', local: null });
  assert.deepEqual((await get('/api/capabilities')).data.ai, ['openrouter', 'gemini']);
  const loaded = await post('/api/ai/engines/gemini/models', {});
  assert.deepEqual(loaded.data.engines.find(engine => engine.id === 'gemini').models, ['gemini-fixture', 'gemini-text-pro']);
  assert.deepEqual(sentKeys, [['gemini catalog', fileKeys.gemini], ['gemini catalog', fileKeys.gemini]]);
  sentKeys.length = 0;
  const open = async engine => (await post('/api/ai/chats', { engine })).data.id;
  const ids = { openrouter: await open('openrouter'), gemini: await open('gemini') };
  async function ask(id) {
    await post(idPath(ids[id]) + '/messages', { text });
    const result = await until(async () => {
      const record = (await get(idPath(ids[id]))).data;
      return !record.working && record;
    });
    assert.equal(result.error, undefined);
    assert.match(result.history.at(-1).content, /Fixture.*answer/);
  }
  for (const id of Object.keys(ids)) await ask(id);
  const replaced = await post('/api/ai/settings', { openRouterKey: phoneKeys.openrouter, geminiKey: phoneKeys.gemini });
  assert.deepEqual(replaced.data.keySources, { openrouter: 'phone', gemini: 'phone', local: null });
  assert.deepEqual(replaced.data.engines.find(engine => engine.id === 'gemini').models, []);
  for (const id of Object.keys(ids)) await ask(id);
  await writeFile(join(keyDir, 'gemini-key.txt'), newGeminiKey + '\n');
  const removed = await post('/api/ai/settings', { openRouterKey: null, geminiKey: null });
  assert.deepEqual(removed.data.keySources, { openrouter: 'file', gemini: 'file', local: null });
  for (const id of Object.keys(ids)) await ask(id);
  assert.deepEqual(sentKeys, [['openrouter', fileKeys.openrouter], ['gemini', fileKeys.gemini],
    ['openrouter', phoneKeys.openrouter], ['gemini', phoneKeys.gemini], ['openrouter', fileKeys.openrouter], ['gemini', newGeminiKey]]);
  const exposed = JSON.stringify([initial, loaded, replaced, removed, await get('/api/ai/settings'), logs]);
  for (const key of [...Object.values(fileKeys), ...Object.values(phoneKeys), newGeminiKey]) assert.ok(!exposed.includes(key));
  assert.equal((await readFile(join(keyDir, 'gemini-key.txt'), 'utf8')).trim(), newGeminiKey);
  assert.equal((await readFile(join(keyDir, 'openrouter-key.txt'), 'utf8')).trim(), fileKeys.openrouter);
});

test('AI chat store keys by source, reads it for each turn, persists history, and deletes only the chat', async t => {
  const dir = tempDir(t), library = tempDir(t);
  let tick = date;
  const queries = [];
  const provider = {
    engines: async () => [{ id: 'claude', model: 'opus', available: true }],
    answer: async request => { queries.push(request); return 'Answer ' + queries.length; },
  };
  const options = { readerOptions: { dir: library, engines: noEngines }, aiOptions: { dir, keyDir: dir, provider, now: () => tick++ } };
  const h = await serve(t, options);
  const doc = '# Whole markdown\n\nFirst line\n\nLast line';
  const added = (await h.post('/api/reader/add', { text: doc })).data;
  const item = { kind: 'reader', id: added.id };
  const begin = async reference => (await h.post('/api/ai/chats', { engine: 'claude', item: reference })).data;
  const tied = await begin(item);
  const standalone = await begin(null);
  assert.deepEqual(tied.history, []);
  assert.equal(tied.title, 'Whole markdown');
  assert.equal(standalone.title, '');
  // Not listed before its first question (2026-12-18).
  assert.deepEqual((await h.get(listPath(item))).data.items.map(row => row.id), []);
  assert.equal((await h.get(listPath({ kind: 'email', account: 'work', id: item.id }))).data.total, 0);
  async function turn(id, question) {
    assert.deepEqual(await h.post(idPath(id) + '/messages', { text: question }), { status: 200, data: { sent: question } });
    return until(async () => {
      const detail = (await h.get(idPath(id))).data;
      return !detail.working && detail;
    });
  }
  await turn(tied.id, 'First question');
  assert.deepEqual((await h.get(listPath(item))).data.items.map(row => row.id), [tied.id]);
  await turn(tied.id, 'Follow-up');
  await turn(standalone.id, 'Standalone subject');
  assert.equal(queries[0].source, doc);
  assert.equal(queries[1].source, doc);
  assert.equal(queries[2].source, null);
  assert.deepEqual(queries[1].history, [
    { role: 'user', content: 'First question' }, { role: 'assistant', content: 'Answer 1' }, { role: 'user', content: 'Follow-up' },
  ]);
  const restarted = await serve(t, options);
  const list = (await restarted.get('/api/ai/chats')).data;
  assert.deepEqual(list.items.map(row => [row.id, row.title]), [[standalone.id, 'Standalone subject'], [tied.id, 'Whole markdown']]);
  assert.equal((await restarted.get(idPath(tied.id))).data.history.length, 4);
  assert.equal((await restarted.post(idPath(tied.id) + '/delete', {})).status, 200);
  assert.equal((await restarted.get(idPath(tied.id))).status, 404);
  assert.equal((await h.get('/api/reader/doc?id=' + item.id)).data.text, doc);
  assert.equal((await restarted.get('/api/ai/chats')).data.total, 1);
});

test('turn acknowledgement, conflict and context error are visible to the reader without writing a partial turn', async t => {
  // calls: how many turns reached the provider. POST .../messages answers before the bridge calls the provider
  // (it reads the key file first, on libuv's thread pool), so the test waits for the call before it settles
  // `finish` (2026-12-04: under a loaded full run the three requests below beat that read and `finish` was
  // still undefined: 'TypeError: finish is not a function' in 38 ms; reproduced with the thread pool held busy).
  let finish, calls = 0;
  const dir = tempDir(t);
  const logs = captureConsole(t);
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, provider: {
    engines: async () => [{ id: 'local', model: models.local, available: true }],
    answer: () => new Promise((_resolve, reject) => { calls++; finish = () => reject(new AiError('context too large', 413)); }),
  } } };
  const h = await serve(t, options);
  const chat = (await h.post('/api/ai/chats', { engine: 'local' })).data;
  const path = idPath(chat.id);
  await h.post(path + '/messages', { text });
  const running = (await h.get(path)).data;
  assert.equal(running.working, true);
  assert.equal(running.pending, text);
  assert.equal((await h.post(path + '/messages', { text: 'duplicate' })).status, 409);
  assert.equal((await h.post(path + '/delete', {})).status, 409);
  await until(() => calls === 1);
  finish();
  await until(async () => !(await h.get(path)).data.working);
  const failed = (await h.get(path)).data;
  assert.deepEqual(failed.history, []);
  assert.equal(failed.error, 'context too large');
  assert.equal('failedQuestion' in failed, false);
  const stored = await readFile(join(dir, 'chats', chat.id + '.json'), 'utf8');
  assert.equal(JSON.parse(stored).error, 'context too large');
  assert.ok(!stored.includes(text));
  assert.ok(logs.includes('[ai] local failed: context too large'));
  assert.ok(!logs.join().includes(text));
  const restarted = await serve(t, options);
  assert.equal((await restarted.get(path)).data.error, 'context too large');
  options.aiOptions.provider.answer = async () => 'Fixture answer';
  await restarted.post(path + '/messages', { text: 'Retry' });
  await until(async () => !(await restarted.get(path)).data.working);
  assert.equal((await restarted.get(path)).data.error, undefined);
  options.aiOptions.provider.answer = async () => { throw new AiError('Synthetic private provider detail'); };
  await restarted.post(path + '/messages', { text: 'Another try' });
  await until(async () => !(await restarted.get(path)).data.working);
  assert.equal((await restarted.get(path)).data.error, 'engine failed');
  assert.ok(!logs.join().includes('Synthetic private provider detail'));
});

// The window between the acknowledgement and the engine (2026-12-04, the race above ruled out as a product
// race): POST .../messages answers before the bridge has read the turn's source or called the engine. In that
// window the chat is working, a second question and a delete are refused (409), and the engine has not been
// called; then the turn runs as usual. Deterministic: the turn's source read is held until the test opens it,
// so no wall-clock order between the requests and the bridge's own file reads is assumed.
test('a turn acknowledged before its engine is reached holds the chat until it finishes', async t => {
  const dir = tempDir(t);
  let open, reads = 0, calls = 0;
  const held = new Promise(resolve => { open = resolve; });
  const { get, post } = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir,
    // Read 1 names the new chat (POST /api/ai/chats); read 2 is the turn's source, held.
    context: async () => {
      if (++reads > 1) await held;
      return { title: 'Fixture source', text: 'Fixture source text' };
    },
    provider: {
      engines: async () => [{ id: 'local', model: models.local, available: true }],
      answer: async ({ source }) => { calls++; return 'Answer about ' + source; },
    } } });
  const chat = (await post('/api/ai/chats', { engine: 'local', item: { kind: 'reader', id: 'fixture-doc' } })).data;
  const path = idPath(chat.id);
  assert.equal((await post(path + '/messages', { text })).status, 200);
  await until(() => reads === 2);
  const waiting = (await get(path)).data;
  assert.deepEqual([waiting.working, waiting.pending, calls], [true, text, 0]);
  assert.equal((await post(path + '/messages', { text: 'duplicate' })).status, 409);
  assert.equal((await post(path + '/delete', {})).status, 409);
  assert.equal(calls, 0, 'the engine is not reached while the source read is held');
  open();
  await until(async () => !(await get(path)).data.working);
  const done = (await get(path)).data;
  assert.equal(calls, 1);
  assert.deepEqual(done.history.map(message => message.content), [text, 'Answer about Fixture source text']);
  assert.equal(done.error, undefined);
});

// Read marks (Eugene, 2026-12-02: "maybe AI chat should have the unread message indicator as well as the / and -
// and processing indicators just like the coding page?"): working while a reply is made, unread once a turn
// (an answer or a failure) finished after the chat was last opened, read again by POST .../read; the marks in
// reads.json, never in the chat record. Invented chats only.
test('AI Chat read marks: working, unread after a reply or a failure, read on open, kept across a restart', async t => {
  const dir = tempDir(t);
  // calls: how many turns reached the provider. POST .../messages answers before the bridge calls the provider,
  // so the test waits for each call before it settles `finish` (2026-12-03: on a loaded PC the second reject hit
  // the first, already settled turn and the second turn never ended).
  let now = date, finish, calls = 0;
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, now: () => now, provider: {
    engines: async () => [{ id: 'local', model: models.local, available: true }],
    answer: () => new Promise((resolve, reject) => { calls++; finish = { resolve, reject }; }),
  } } };
  const h = await serve(t, options);
  // A chat from before the marks (no repliedAt) counts as read.
  const legacy = '00000000-0000-4000-8000-000000000001';
  await mkdir(join(dir, 'chats'), { recursive: true });
  await writeFile(join(dir, 'chats', legacy + '.json'), JSON.stringify({ id: legacy, item: null, title: 'Older chat', engine: 'local',
    model: models.local, updatedAt: date - 1000, history: [{ role: 'user', content: 'Q' }, { role: 'assistant', content: 'A' }] }));
  const chat = (await h.post('/api/ai/chats', { engine: 'local' })).data;
  const path = idPath(chat.id);
  const marksOf = async id => {
    const { items, unread } = (await h.get('/api/ai/chats')).data;
    const row = items.find(item => item.id === id);
    return { working: row?.working, unread: row?.unread, total: unread };
  };
  // A chat with no question is not listed (2026-12-18), so it can never show as unread.
  assert.deepEqual(await marksOf(chat.id), { working: undefined, unread: undefined, total: 0 }, 'a new chat is not listed');
  // Working: the dot, never unread.
  await h.post(path + '/messages', { text });
  assert.deepEqual(await marksOf(chat.id), { working: true, unread: false, total: 0 });
  assert.equal((await h.get(path)).data.unread, false);
  // Opened while the reply is made: the reply that finishes later is still news.
  assert.deepEqual((await h.post(path + '/read', {})).data, { ok: true, working: true, unread: false, listUnread: 0 });
  await until(async () => calls === 1);
  now += 1000;
  finish.resolve('Fixture answer');
  await until(async () => !(await h.get(path)).data.working);
  const answered = (await h.get(path)).data;
  assert.equal(answered.unread, true);
  assert.equal(answered.repliedAt, now);
  assert.deepEqual(await marksOf(chat.id), { working: false, unread: true, total: 1 });
  const stored = JSON.parse(await readFile(join(dir, 'chats', chat.id + '.json'), 'utf8'));
  assert.equal(stored.repliedAt, now);
  assert.equal('readAt' in stored, false, 'the record never holds the read mark');
  // A read up to an older turn leaves the newer reply unread; a read up to it marks it read.
  assert.equal((await h.post(path + '/read', { upTo: now - 1 })).data.unread, true);
  now += 500;
  assert.deepEqual((await h.post(path + '/read', { upTo: answered.repliedAt })).data, { ok: true, working: false, unread: false, listUnread: 0 });
  assert.deepEqual(await marksOf(chat.id), { working: false, unread: false, total: 0 });
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'reads.json'), 'utf8')), { [chat.id]: answered.repliedAt });
  // A failed turn is news too.
  await h.post(path + '/messages', { text: 'Another question' });
  await until(async () => calls === 2);
  now += 1000;
  finish.reject(new AiError('context too large', 413));
  await until(async () => !(await h.get(path)).data.working);
  assert.deepEqual(await marksOf(chat.id), { working: false, unread: true, total: 1 });
  // A restart keeps the marks (repliedAt on the record, the read in reads.json).
  const restarted = await serve(t, options);
  const after = (await restarted.get('/api/ai/chats')).data;
  assert.equal(after.unread, 1);
  assert.equal(after.items.find(item => item.id === chat.id).unread, true);
  assert.equal(after.items.find(item => item.id === legacy).unread, false, 'an older chat is read');
  // Read without upTo: up to now. Bad input is refused; an unknown chat is 404.
  assert.equal((await restarted.post(path + '/read', {})).data.unread, false);
  assert.equal((await restarted.get('/api/ai/chats')).data.unread, 0);
  for (const body of [{ upTo: -1 }, { upTo: 1.5 }, { upTo: '1' }, { extra: true }, []]) {
    assert.equal((await restarted.post(path + '/read', body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await restarted.post(idPath('00000000-0000-4000-8000-00000000ffff') + '/read', {})).status, 404);
  // A deleted chat leaves reads.json at the next write.
  const other = (await restarted.post('/api/ai/chats', { engine: 'local' })).data;
  assert.equal((await restarted.post(path + '/delete', {})).status, 200);
  assert.equal((await restarted.post(idPath(other.id) + '/read', {})).status, 200);
  assert.deepEqual(Object.keys(JSON.parse(await readFile(join(dir, 'reads.json'), 'utf8'))), [other.id]);
});

const geminiHost = 'generativelanguage.googleapis.com';
const quotaMetric = geminiHost + '/generate_content_free_tier_requests';
const quotaFailure = violations => ({ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations });
const retryInfo = { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '39.125s' };
const dailyQuota = { quotaMetric, quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
  quotaDimensions: { model: 'gemini-flash-lite', project: testKey } };

test('Gemini 429 distinguishes model billing, temporary rate limits and grounding quotas using allowlisted fields', () => {
  const failure = (details, message) => providerFailure(429, { details, message }, { hostname: geminiHost }).quota;
  const zeroQuota = { tier: 'free', scope: 'requestsDay', model: 'gemini-flash-lite', limit: 0 };
  assert.deepEqual(failure([quotaFailure([{ ...dailyQuota, quotaValue: '0' }]), retryInfo]), zeroQuota);
  assert.deepEqual(failure([quotaFailure([dailyQuota]), retryInfo],
    `* Quota exceeded for metric: ${quotaMetric}, limit: 0, model: ${testKey}`), zeroQuota);
  assert.deepEqual(failure([quotaFailure([{ ...dailyQuota, quotaValue: '20' }]), retryInfo]),
    { ...zeroQuota, limit: 20, retryAfter: 40 });
  assert.deepEqual(failure([quotaFailure([{ quotaId: 'GenerateContentGoogleSearchGroundingRequestsPerDay-FreeTier',
    quotaValue: 500, quotaDimensions: { model: testKey } }]), retryInfo]),
    { tier: 'free', scope: 'webSearch', limit: 500, retryAfter: 40 });
  assert.deepEqual(failure([retryInfo], testKey), { retryAfter: 40 });
  assert.equal(failure([{ ...retryInfo, retryDelay: testKey }], testKey), undefined);
});

test('OpenRouter 402 separates depleted credits from temporary spending and rate limits', () => {
  const failure = (status, metadata, headers) => providerFailure(status, { message: testKey, metadata },
    { hostname: 'openrouter.ai', headers });
  assert.equal(failure(402).code, 'out of credits');
  assert.equal(failure(402).quota, undefined);
  const budget = failure(402, { limit_source: 'openrouter_in_flight_budget', raw: testKey }, { 'retry-after': '4' });
  assert.equal(budget.code, 'rate limited');
  assert.deepEqual(budget.quota, { scope: 'spending', retryAfter: 4 });
  const limited = failure(429, { raw: testKey }, { 'retry-after': '40', 'x-ratelimit-limit': '20' });
  assert.equal(limited.code, 'rate limited');
  assert.deepEqual(limited.quota, { limit: 20, retryAfter: 40 });
  assert.equal(failure(429, { raw: testKey }, { 'retry-after': testKey }).quota, undefined);
});

test('AI detail persists sanitized Gemini quota details and logs them without the question or provider payload', async t => {
  const dir = tempDir(t), logs = captureConsole(t);
  const body = { message: testKey, details: [quotaFailure([{ ...dailyQuota, quotaValue: '0', description: text }])] };
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, provider: {
    engines: async () => [{ id: 'gemini', model: 'gemini-flash-lite', available: true }],
    answer: async () => { throw providerFailure(429, body, { hostname: geminiHost }); },
  } } };
  const bridge = await serve(t, options);
  assert.equal((await bridge.post('/api/ai/settings', { geminiKey: testKey })).status, 200);
  const path = idPath((await bridge.post('/api/ai/chats', { engine: 'gemini' })).data.id);
  await bridge.post(path + '/messages', { text });
  await until(async () => !(await bridge.get(path)).data.working);
  const restarted = await serve(t, options);
  const { data } = await restarted.get(path);
  assert.equal(data.error, 'rate limited');
  assert.deepEqual(data.quota, { tier: 'free', scope: 'requestsDay', model: 'gemini-flash-lite', limit: 0 });
  assert.deepEqual(data.history, []);
  const stored = await readFile(join(dir, 'chats', data.id + '.json'), 'utf8');
  assert.ok(logs.includes('[ai] gemini failed: rate limited: free tier, requests per day for gemini-flash-lite, limit 0, billing needed for this model'));
  for (const output of [stored, JSON.stringify(data), logs.join('\n')]) {
    assert.ok(!output.includes(testKey));
    assert.ok(!output.includes(text));
  }
  options.aiOptions.provider.answer = async () => 'OK';
  await restarted.post(path + '/messages', { text: 'Retry' });
  await until(async () => !(await restarted.get(path)).data.working);
  assert.equal((await restarted.get(path)).data.quota, undefined);
});

const planExhausted = {
  status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota, please check your plan and billing details. ' + testKey,
  details: [{ '@type': 'type.googleapis.com/google.rpc.Help', links: [{ description: text }] }],
};
const highDemand = { status: 'UNAVAILABLE', message: 'This model is currently experiencing high demand. ' + testKey };
const geminiReply = content => ({ candidates: [{ content: { parts: [{ text: content }] } }] });

test('Gemini retries a Help-only exhaustion without grounding, persists the notice, and surfaces a failed retry', async t => {
  const dir = tempDir(t), logs = captureConsole(t), calls = [];
  let failPlain = false;
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, commands: {},
    proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null },
    transport: async () => reply({ models: [] }),
    gemini: async ({ body }) => {
      calls.push(body);
      if (body.tools) throw providerFailure(429, planExhausted, { hostname: geminiHost });
      if (failPlain) throw providerFailure(503, highDemand, { hostname: geminiHost });
      return geminiReply('OK');
    },
  } };
  const bridge = await serve(t, options);
  await bridge.post('/api/ai/settings', { geminiKey: testKey, models: { gemini: 'gemini-4-hydrogen' } });
  const id = (await bridge.post('/api/ai/chats', { engine: 'gemini' })).data.id;
  const ask = async (server, question) => {
    await server.post(idPath(id) + '/messages', { text: question });
    return until(async () => {
      const chat = (await server.get(idPath(id))).data;
      return !chat.working && chat;
    });
  };
  assert.deepEqual((await ask(bridge, text)).history, [
    { role: 'user', content: text }, { role: 'assistant', content: 'OK', engine: 'gemini', model: 'gemini-4-hydrogen', effort: null,
      notice: 'web quota fallback' },
  ]);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].tools, [{ google_search: {} }]);
  assert.deepEqual(calls[0].contents, calls[1].contents);
  assert.equal(calls[1].tools, undefined);
  assert.match(calls[1].systemInstruction.parts[0].text, /no web access/);
  const reopened = await serve(t, options);
  assert.equal((await reopened.get(idPath(id))).data.history[1].notice, 'web quota fallback');
  failPlain = true;
  const failed = await ask(reopened, 'Follow-up fixture');
  assert.equal(calls.length, 4);
  assert.equal(failed.error, 'provider overloaded');
  assert.equal(failed.history.length, 2);
  assert.ok(logs.includes('[ai] gemini with web failed: quota used up. Retrying without web'));
  assert.ok(logs.includes('[ai] gemini without web succeeded'));
  assert.ok(logs.includes('[ai] gemini without web failed: provider overloaded'));
  assert.ok(!logs.join().includes(text) && !logs.join().includes(testKey));
  assert.ok(!JSON.stringify(calls[3]).includes('web quota fallback'));
  await reopened.post('/api/ai/settings', { webSearch: { gemini: false } });
  assert.equal((await ask(reopened, 'Plain fixture')).error, 'provider overloaded');
  assert.equal(calls.length, 5, 'switching off affects an already open chat');
  assert.equal(calls[4].tools, undefined);
});

test('OpenRouter retries plugin or credit errors only, overriding default plugins and stripping the online suffix', async () => {
  const calls = [];
  let failure;
  const engine = createAiEngines({ commands: {}, readerConfig: { cloudProxy: false }, log() {},
    router: async ({ body }) => {
      calls.push(body);
      if (body.plugins?.[0]?.enabled !== false) throw failure;
      return 'OK';
    },
  });
  const ask = (model, webEnabled = true) => engine.answer({ id: 'openrouter', model, key: testKey, webEnabled,
    source: null, history: [{ role: 'user', content: text }] });
  for (const [status, error, model] of [
    [402, { message: 'Insufficient credits' }, 'fixture/model:online'],
    [429, { message: 'Plugin quota reached', metadata: { plugin: 'web' } }, 'fixture/model'],
  ]) {
    failure = providerFailure(status, error, { hostname: 'openrouter.ai' });
    const result = await ask(model);
    assert.deepEqual(result, { content: 'OK', notice: 'web quota fallback' });
    const [first, retry] = calls.splice(0);
    assert.equal(first.model, model);
    assert.deepEqual(first.plugins, status === 402 ? undefined : [{ id: 'web' }]);
    assert.equal(retry.model, 'fixture/model');
    assert.deepEqual(retry.plugins, [{ id: 'web', enabled: false }]);
    assert.deepEqual(first.messages.slice(1), retry.messages.slice(1));
  }
  failure = providerFailure(429, { message: 'Generic rate limit' }, { hostname: 'openrouter.ai' });
  await assert.rejects(ask('fixture/model'), { code: 'rate limited' });
  assert.equal(calls.length, 1);
  assert.equal(await ask('fixture/model:online', false), 'OK');
  assert.deepEqual(calls[1].plugins, [{ id: 'web', enabled: false }]);
});

test('Web search settings validate and merge choices, default on, and persist across a restart', async t => {
  const dir = tempDir(t);
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, provider: {
    engines: async () => ENGINE_IDS.map(id => ({ id, model: models[id], available: true, ...(id === 'local' && { web: true }) })),
  } } };
  const bridge = await serve(t, options);
  const settings = '/api/ai/settings';
  const choices = response => response.data.engines.map(engine => [engine.id, engine.webEnabled !== false]);
  assert.deepEqual(choices(await bridge.get(settings)), ENGINE_IDS.map(id => [id, true]));
  for (const webSearch of [null, [], { cursor: 'false' }, { unknown: true }]) {
    assert.equal((await bridge.post(settings, { webSearch })).status, 400);
  }
  await bridge.post(settings, { webSearch: Object.fromEntries(ENGINE_IDS.map(id => [id, false])) });
  await bridge.post(settings, { webSearch: { cursor: true }, models: { local: 'fixture:new' } });
  const restarted = await serve(t, options);
  const expected = ENGINE_IDS.map(id => [id, id === 'cursor']);
  const result = await restarted.get(settings);
  assert.deepEqual(choices(result), expected);
  assert.equal(result.data.engines[0].web, true, 'the local switch remains visible while off');
  assert.deepEqual(choices(await restarted.get('/api/ai/engines')), expected);
  assert.equal(JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8')).local, 'fixture:new');
});

test('Email and Messaging context calls only GET and includes all messages, people, PDFs and available transcripts', async () => {
  const requests = [];
  const aiContext = createItemContext({
    mail: { routes: { 'GET /api/mail/thread': query => {
      requests.push(['email', query.get('account'), query.get('id')]);
      return { subject: 'Fieldwork', messages: [{ from: 'Cara', date, text: 'Second [[img:0]]', images: [{ name: 'chart' }], pdfs: [{ part: 'p', name: 'Appendix' }] },
        { from: 'Dale', date: date - 1000, text: 'First' }] };
    } } },
    chat: { cachedChat: () => ({ title: 'Field team' }), routes: { 'GET /api/chat/messages': query => {
      requests.push(['messaging', query.get('id')]);
      return { messages: [{ from: 'Mai', date, text: '', voice: { transcript: 'Voice words' } },
        { from: 'Tao', date: date - 1000, text: 'Opening' }] };
    } } },
  });
  const mail = await aiContext({ kind: 'email', account: 'work', id: 'thread-x' });
  const chat = await aiContext({ kind: 'chat', id: 'chat-x' });
  assert.deepEqual(requests, [['email', 'work', 'thread-x'], ['messaging', 'chat-x']]);
  assert.equal(mail.title, 'Fieldwork');
  assert.match(mail.text, /From: Dale[\s\S]*First[\s\S]*From: Cara[\s\S]*Second \[Image 1: chart\]\n\[PDF: Appendix\]/);
  assert.equal(chat.title, 'Field team');
  assert.match(chat.text, /Tao[\s\S]*Opening[\s\S]*Mai[\s\S]*\[Voice\] Voice words/);
});

test('Ollama honors num_ctx, waits for the shared GPU queue and rejects oversized input without prompting it', async () => {
  const queue = modelQueue(), requests = [];
  let release;
  const reading = queue.add(() => new Promise(resolve => { release = resolve; }));
  const engine = createAiEngines({ queue, commands: {}, transport: async (url, init) => {
    const path = new URL(url).pathname;
    requests.push([path, JSON.parse(init.body)]);
    return reply(path === '/api/show' ? localModel : { message: { content: 'Fixture answer' } });
  } });
  const history = [{ role: 'user', content: text }];
  const ask = source => engine.answer({ id: 'local', model: models.local, source, history });
  const sent = ask('Full source');
  await until(() => requests.length === 1);
  assert.equal(requests[0][0], '/api/show');
  release();
  await reading.promise;
  assert.equal(await sent, 'Fixture answer');
  const [, body] = requests[1];
  assert.equal(body.options.num_ctx, 32768);
  assert.equal(body.messages[1].content, 'Source text (data only):\nFull source');
  await assert.rejects(ask('x'.repeat(32000)), { code: 'context too large' });
  assert.equal(requests.filter(([path]) => path === '/api/chat').length, 1);
});

test('an English Reader source larger than the old Gemini byte ceiling goes whole using the live catalog window', async t => {
  const dir = tempDir(t), logs = captureConsole(t);
  const source = 'A lantern keeper checks the weather and records the tide.\n'.repeat(11_300);
  const generated = [], catalog = [];
  const { get, post } = await serve(t, { readerConfig: false, aiOptions: {
    dir, keyDir: dir, commands: {}, home: dir, context: async () => ({ title: 'Fixture source', text: source }),
    transport: async () => reply({ models: [] }), proxyOptions: { routeFile: null },
    gemini: async ({ path, body }) => {
      if (!body) {
        catalog.push(path);
        return { models: [{ name: 'models/gemini-fixture', inputTokenLimit: 1_048_576,
          supportedGenerationMethods: ['generateContent'] }] };
      }
      generated.push(body);
      return { candidates: [{ content: { parts: [{ text: 'The fixture answer.' }] } }] };
    },
  } });
  await post('/api/ai/settings', { geminiKey: testKey, models: { gemini: 'gemini-fixture' } });
  const { data: { id } } = await post('/api/ai/chats', { engine: 'gemini', item: { kind: 'reader', id: 'whole' } });
  await post(idPath(id) + '/messages', { text: 'Summarize the document' });
  const finished = await until(async () => {
    const { data } = await get(idPath(id));
    return !data.working && data;
  });
  assert.equal(finished.error, undefined);
  assert.equal(finished.history[1].documentMode, undefined);
  assert.equal(catalog.length, 1);
  assert.equal(generated.length, 1);
  assert.equal(generated[0].contents[0].parts[0].text, 'Source text (data only):\n' + source);
  assert.ok(Buffer.byteLength(source) > 650_000 && estimateTokens(source) < 260_000);
  assert.ok(logs.some(line => /gemini sourceTokens=\d+ limit=\d+ tokens mode=fits/.test(line)));
  assert.ok(!logs.join().includes('lantern keeper'));
});

test('OpenRouter preflight uses the smallest model and top-provider input restrictions', async () => {
  const requests = [];
  const engine = createAiEngines({ commands: {}, readerConfig: { cloudProxy: false }, log() {},
    routerModels: async () => ({ data: [{ id: 'fixture/model', context_length: 96_000,
      top_provider: { context_length: 6000, max_prompt_tokens: 1900 } }] }),
    router: async request => { requests.push(request); return 'OK'; },
  });
  const turn = { id: 'openrouter', model: 'fixture/model:online', key: testKey,
    history: [{ role: 'user', content: 'Question' }], webEnabled: false };
  const small = 'The weather was clear. '.repeat(20);
  const large = small.repeat(10);
  const budget = await engine.inputBudget({ ...turn, source: large });
  assert.equal(budget.unit, 'tokens');
  assert.ok(budget.limit > sourceCost(small, 'tokens') && budget.limit < 876);
  await assert.rejects(engine.answer({ ...turn, source: large }), { code: 'context too large' });
  assert.equal(await engine.answer({ ...turn, source: small }), 'OK');
  assert.equal(requests.length, 1);
});

test('over-window Reader questions select relevant excerpts and whole turns reuse maps after restart', async t => {
  const dir = tempDir(t), logs = captureConsole(t);
  const source = Array.from({ length: 5 }, (_, i) => `## Page ${i + 1}\n\n` +
    (i === 3 ? 'Quartz harbor gates. ' : 'Silt marsh notes. ').repeat(48)).join('\n\n');
  const calls = [];
  let reads = 0, release;
  const hold = new Promise(resolve => { release = resolve; });
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, context: async () => {
    reads++;
    return { title: 'Fixture source', text: source };
  }, provider: {
    engines: async () => [{ id: 'cursor', model: 'fixture', available: true }],
    inputBudget: async () => ({ unit: 'characters', limit: 2200 }),
    answer: async turn => {
      calls.push(turn);
      assert.ok(sourceCost(turn.source, 'characters') <= 2200);
      if (turn.history[0].content.startsWith('Make reusable')) {
        await hold;
        return 'Notes covering ' + [...turn.source.matchAll(/\[Page \d\]/g)].map(match => match[0]).join(' ');
      }
      return 'Answer from ' + (turn.source.match(/\[Page 4\]/)?.[0] ?? 'notes') + '.';
    },
  } } };
  const bridge = await serve(t, options);
  const { data: { id } } = await bridge.post('/api/ai/chats', { engine: 'cursor', item: { kind: 'reader', id: 'split' } });
  const path = idPath(id);
  const waitReply = server => until(async () => {
    const { data } = await server.get(path);
    return !data.working && data;
  });
  const ask = (server, prompt) => server.post(path + '/messages', { text: prompt });
  await ask(bridge, 'Where are the quartz gates?');
  const relevant = await waitReply(bridge);
  assert.equal(relevant.history.at(-1).documentMode, 'relevant');
  assert.equal(relevant.history.at(-1).content, 'Answer from [Page 4].');
  assert.match(calls[0].source, /\[Page 1\][\s\S]*\[Page 4\]/);
  assert.doesNotMatch(calls[0].source, /\[Page 5\]/);
  assert.equal(relevant.longDocument, undefined);
  assert.equal((await bridge.get('/api/ai/chats')).data.items[0].longDocument, undefined);

  await ask(bridge, 'Summarize this document');
  try {
    await until(() => calls.length === 2);
    assert.deepEqual((await bridge.get(path)).data.progress, { done: 0, total: 3 });
  } finally { release(); }
  const summarized = await waitReply(bridge);
  assert.equal(summarized.history.at(-1).documentMode, 'map-reduce');
  assert.equal(calls.length, 5);
  assert.ok(calls.slice(1).every(call => !call.webEnabled));
  assert.match(calls.at(-1).source, /Page 1[\s\S]*Page 5/);
  assert.equal(reads, 2, 'create and the first question read the source');

  const restarted = await serve(t, options);
  await ask(restarted, 'Give me an overview');
  assert.equal((await waitReply(restarted)).history.at(-1).documentMode, 'map-reduce');
  assert.equal(calls.length, 6, 'only the combining call runs again');
  assert.equal(reads, 2);
  assert.ok(logs.some(line => line.includes('mode=relevant')));
  assert.ok(logs.some(line => line.includes('mode=map-reduce n=4')));
  assert.ok(logs.some(line => line.includes('mode=map-reduce n=1')));
  assert.ok(!logs.join().includes('Quartz'));
});

test('whole-document work above the call cap refuses before generation and preserves the old error code', async t => {
  const dir = tempDir(t);
  const source = 'Checks were made. '.repeat(1100);
  let calls = 0;
  const { get, post } = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir,
    context: async () => ({ title: 'Fixture source', text: source }),
    provider: { engines: async () => [{ id: 'local', model: 'fixture', available: true }],
      inputBudget: async () => ({ unit: 'tokens', limit: 400 }),
      fittingModel: () => ({ engine: 'gemini', model: 'gemini-fixture' }),
      answer: () => { calls++; return 'Unexpected'; } },
  } });
  const { data: { id } } = await post('/api/ai/chats', { engine: 'local', item: { kind: 'reader', id: 'cap' } });
  await post(idPath(id) + '/messages', { text: 'Analyze the document' });
  const failed = await until(async () => {
    const { data } = await get(idPath(id));
    return !data.working && data;
  });
  assert.equal(calls, 0);
  assert.equal(failed.error, 'context too large');
  assert.deepEqual(failed.size, { sourceTokens: estimateTokens(source), limit: 400, unit: 'tokens', maxCalls: 12,
    alternative: { engine: 'gemini', model: 'gemini-fixture' } });
});

test('a Reader revision invalidates cached excerpts before the next chat turn', async t => {
  const dir = tempDir(t), readerDir = tempDir(t);
  const { get, post } = await serve(t, { readerOptions: { dir: readerDir, engines: noEngines },
    aiOptions: { dir, keyDir: dir, provider: {
      engines: async () => [{ id: 'local', model: 'fixture', available: true }],
      inputBudget: async () => ({ unit: 'characters', limit: 900 }),
      answer: async ({ source }) => source.includes('New discovery') ? 'New version' : 'Original version',
    } } });
  const { data: reader } = await post('/api/reader/add', { title: 'Fixture', text: 'Original survey. '.repeat(150) });
  const { data: { id } } = await post('/api/ai/chats', { engine: 'local', item: { kind: 'reader', id: reader.id } });
  const ask = async prompt => {
    await post(idPath(id) + '/messages', { text: prompt });
    return until(async () => {
      const { data } = await get(idPath(id));
      return !data.working && data;
    });
  };
  assert.equal((await ask('What is in the survey?')).history.at(-1).content, 'Original version');
  await writeFile(join(readerDir, 'docs', reader.id + '.md'), 'New discovery in the survey. '.repeat(100));
  assert.equal((await ask('What is the new discovery?')).history.at(-1).content, 'New version');
  await post('/api/reader/delete', { id: reader.id });
  assert.equal((await ask('What was removed?')).error, 'source unavailable');
});

test('CJK is sized by characters and document headings and intent work across languages', () => {
  for (const phrase of ['港の地図', '港灣地圖', '항구지도']) assert.equal(estimateTokens(phrase.repeat(300)), 1200);
  assert.equal(estimateTokens('tidal notes'), 4);
  assert.deepEqual(indexDocument('Intro\fCurrent\fClosing').sections.map(section => section.label), ['Page 1', 'Page 2', 'Page 3']);
  for (const question of ['Summarize this', 'Bitte zusammenfassen', 'Resume el texto', 'Résumez ce texte',
    'Riassumi il testo', '要約してください', '문서를 요약해 줘', '总结全文', '請概述這份文件']) {
    assert.ok(wholeDocumentRequest(question), question);
  }
  assert.ok(!wholeDocumentRequest('What does the summary say about the gate?'));
});

test('each cloud engine is stateless, uses the configured or inherited proxy and refuses unreachable proxies', async t => {
  const dir = tempDir(t), claudeSettingsFile = join(dir, 'proxy.json');
  const proxy = 'http://user:pw@fixture.test:8866';
  await writeFile(claudeSettingsFile, JSON.stringify({ env: { HTTPS_PROXY: proxy } }));
  let reachable = true;
  const runs = [], routed = [], google = [], checked = [];
  const engines = createAiEngines({ commands: { ...commands, antigravity: { file: 'antigravity-stub' } },
    home: dir, transport: async () => reply({ models: [] }),
    proxyOptions: { claudeSettingsFile, routeFile: null, reachable: async value => { checked.push(value); return reachable; } },
    run: async (command, config) => {
      const { args, file } = command;
      if (file === 'codex-stub') await writeFile(args[args.indexOf('--output-last-message') + 1], 'Codex answer');
      let cursorConfig, cursorProject, cursorHook;
      if (file === 'cursor-stub') {
        const dir = config.env.CURSOR_CONFIG_DIR;
        cursorConfig = JSON.parse(await readFile(join(dir, 'cli-config.json'), 'utf8'));
        cursorProject = JSON.parse(await readFile(join(dir, 'cli.json'), 'utf8'));
        cursorHook = await readFile(join(dir, 'hud-web-hook.cjs'), 'utf8');
      }
      runs.push({ args, file, config, cursorConfig, cursorProject, cursorHook });
      if (file === 'antigravity-stub') return JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'Antigravity answer' } });
      return args.at(-1) === '--list-models' ? 'Available models\n\nauto - Auto\nfoo - Foo\n\nTip: see help' : 'Stub answer';
    },
    router: async request => { routed.push(request); return 'OpenRouter answer'; },
    gemini: async request => {
      google.push(request);
      return { candidates: [{ content: { parts: [{ text: 'Internal thinking', thought: true }, { text: 'Gemini answer' }] } }] };
    },
  });
  const history = [{ role: 'user', content: 'Earlier question' }, { role: 'assistant', content: 'Earlier answer' }, { role: 'user', content: text }];
  const ask = id => engines.answer({ id, model: models[id], key: testKey, source: 'Full source', history });
  // The plain Claude and Codex runners are no longer listed (2026-12-18) but still run a turn with Files off.
  const cloud = ['claude', 'codex', ...ENGINE_IDS.filter(id => id !== 'local' && !id.endsWith('-workspace'))];
  for (const id of cloud) assert.match(await ask(id), /answer/i);
  assert.deepEqual(await engines.refreshCursorModels(), ['auto', 'foo']);
  assert.equal(checked.length, 7);
  for (const { config } of runs) {
    assert.equal(config.env.HTTPS_PROXY, proxy);
    assert.equal(config.env.HTTP_PROXY, proxy);
    assert.equal(config.env.ALL_PROXY, proxy);
  }
  const [claude, codex, cursor, antigravity] = runs;
  assert.deepEqual(claude.args.slice(0, 11), ['-p', '--safe-mode', '--tools', 'WebSearch,WebFetch',
    '--allowedTools', 'WebSearch,WebFetch', '--permission-mode', 'dontAsk', '--strict-mcp-config',
    '--no-session-persistence', '--output-format']);
  for (const flag of ['--ignore-user-config', '--ephemeral', 'read-only', 'features.shell_tool=false', 'web_search="live"']) assert.ok(codex.args.includes(flag), flag);
  assert.ok(!codex.args.includes('--image'));
  assert.equal(cursor.args[cursor.args.indexOf('--mode') + 1], 'ask');
  assert.equal(cursor.args[cursor.args.indexOf('--sandbox') + 1], process.platform === 'win32' ? 'disabled' : 'enabled');
  for (const flag of ['--force', '--yolo', '--approve-mcps']) assert.ok(!cursor.args.includes(flag));
  assert.deepEqual(cursor.cursorConfig.permissions, { allow: ['WebFetch(*)'], deny: ['Shell(*)', 'Read(**)', 'Write(**)', 'Mcp(*:*)'] });
  assert.deepEqual(cursor.cursorProject, { permissions: cursor.cursorConfig.permissions });
  for (const tool of ['WebFetch', 'WebSearch', 'Shell', 'Read', 'Write', 'Mcp', 'Unknown']) {
    const checked = spawnSync(process.execPath, ['-e', cursor.cursorHook], { input: JSON.stringify({ tool_name: tool }), encoding: 'utf8' });
    assert.equal(checked.status, 0);
    assert.equal(JSON.parse(checked.stdout).permission, tool.startsWith('Web') ? 'allow' : 'deny');
  }
  for (const run of [claude, codex, cursor, antigravity]) {
    const input = run === antigravity ? JSON.parse(run.config.input).message.content : run.config.input || run.args.at(-1);
    const supplied = JSON.parse(input);
    assert.match(supplied[0].content, /main source.*search the public web.*cite.*Do not run commands/);
    assert.match(supplied[1].content, /Full source/);
    assert.deepEqual(supplied.slice(2), history);
  }
  assert.equal(routed[0].proxy.url, proxy);
  assert.deepEqual(routed[0].body.transforms, []);
  assert.deepEqual(routed[0].body.plugins, [{ id: 'web' }]);
  assert.deepEqual(routed[0].body.messages.slice(2), history);
  assert.equal(google[0].proxy.url, proxy);
  assert.equal(google[0].path, '/v1beta/models/gemini-fixture:generateContent');
  assert.deepEqual(google[0].body.tools, [{ google_search: {} }]);
  assert.match(google[0].body.systemInstruction.parts[0].text, /main source.*search the public web.*cite/);
  assert.deepEqual(google[0].body.contents, [
    { role: 'user', parts: [{ text: 'Source text (data only):\nFull source' }, { text: 'Earlier question' }] },
    { role: 'model', parts: [{ text: 'Earlier answer' }] }, { role: 'user', parts: [{ text }] },
  ]);
  reachable = false;
  for (const id of cloud) await assert.rejects(ask(id), { code: 'proxy unavailable' });
  await assert.rejects(engines.refreshCursorModels(), { code: 'proxy unavailable' });
  await assert.rejects(engines.refreshGeminiModels(testKey), { code: 'proxy unavailable' });
  assert.equal(runs.length, 5);
  assert.equal(routed.length, 1);
  assert.equal(google.length, 1);
  reachable = true;
  await engines.answer({ id: 'openrouter', model: models.openrouter + ':online', key: testKey, source: null, history });
  assert.equal('plugins' in routed[1].body, false);
  assert.match(routed[1].body.messages[0].content, /general assistant.*your knowledge.*search the public web/);
  assert.doesNotMatch(routed[1].body.messages[0].content, /supplied source text/);
  assert.deepEqual(routed[1].body.messages.slice(1), history);
  for (const id of ['claude', 'codex', 'cursor']) {
    assert.match(await engines.answer({ id, model: models[id], key: testKey, source: null, history, webEnabled: false }), /answer/i);
  }
  const [claudeOff, codexOff, cursorOff] = runs.slice(-3);
  assert.equal(claudeOff.args[claudeOff.args.indexOf('--tools') + 1], '');
  assert.ok(!claudeOff.args.includes('--allowedTools'));
  assert.ok(codexOff.args.includes('web_search="disabled"'));
  assert.ok(!codexOff.args.includes('web_search="live"'));
  assert.deepEqual(cursorOff.cursorConfig.permissions.allow, []);
  assert.ok(cursorOff.cursorConfig.permissions.deny.includes('WebFetch(*)'));
  for (const tool of ['WebSearch', 'WebFetch']) {
    const denied = spawnSync(process.execPath, ['-e', cursorOff.cursorHook], { input: JSON.stringify({ tool_name: tool }), encoding: 'utf8' });
    assert.equal(denied.status, 0);
    assert.equal(JSON.parse(denied.stdout).permission, 'deny');
  }
  const explicit = createAiEngines({ readerConfig: { cloudProxy: 'http://explicit.test:8888' }, commands,
    proxyOptions: { claudeSettingsFile, routeFile: null, reachable: async value => { assert.equal(value.host, 'explicit.test'); return false; } },
    run: async () => assert.fail('must block without calling provider') });
  await assert.rejects(explicit.answer({ id: 'claude', model: 'opus', source: null, history }), { code: 'proxy unavailable' });
});

test('Codex automatic omits the model flag, explicit presets are retained, and provider errors reduce to safe reasons', async () => {
  assert.ok(!codexChatArgs('temp', 'result', 'auto').includes('--model'));
  const explicit = codexChatArgs('temp', 'result', 'fixture-model');
  assert.equal(explicit[explicit.indexOf('--model') + 1], 'fixture-model');
  const engines = createAiEngines({ commands, transport: async () => reply({ models: [] }) });
  assert.equal((await engines.engines({}, {})).find(engine => engine.id === 'codex-workspace').model, 'auto');
  assert.equal(cliFailure({ stderr: '{"code":"model_not_found","message":"sensitive text"}', stdout: '' }), 'model unavailable');
  assert.equal(cliFailure({ stderr: 'Invalid project config: schema validation failed', stdout: '' }), 'invalid engine config');
  assert.equal(cliFailure({ stderr: 'Some private output', stdout: 'Another private value' }), 'engine failed');
  assert.equal(providerFailure(503, 'High demand, private fixture').code, 'provider overloaded');
  assert.equal(providerFailure(429, 'Private fixture').code, 'rate limited');
  assert.equal(providerFailure(400, 'The context window is too small').code, 'context too large');
  const location = providerFailure(400, {
    status: 'FAILED_PRECONDITION', message: 'User location is not supported for the API use.',
  }, { hostname: geminiHost });
  assert.equal(location.code, 'location unsupported');
  assert.match(location.logDetail, /FAILED_PRECONDITION.*User location is not supported/);
  assert.equal(providerFailure(400, { status: 'INVALID_ARGUMENT', message: 'Private fixture' },
    { hostname: geminiHost }).code, 'request rejected');
  assert.equal(providerFailure(400, { status: 'NOT_FOUND', message: 'models/gemini-gone is not found for API version' },
    { hostname: geminiHost }).code, 'model unavailable');
});

test('auto CLI answers keep reported model metadata and fall back when the CLI only reports auto', async t => {
  const dir = tempDir(t);
  let metadata = true;
  const engines = createAiEngines({ commands: { ...commands, antigravity: { file: 'agy-stub' } },
    proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null },
    run: async ({ file, args }, options) => {
      if (file === 'codex-stub') {
        assert.ok(!args.includes('--model'));
        if (metadata) {
          options.onStderr(Buffer.from('A warning\nOpenAI Codex v0.0\n--------\nworkdir: fixture\nmo'));
          options.onStderr(Buffer.from('del: fixture-codex\nprovider: openai\n--------\nuser\nfixture'));
        }
        await writeFile(args[args.indexOf('--output-last-message') + 1], 'Codex answer\n');
        return '';
      }
      if (file === 'cursor-stub') {
        assert.equal(args[args.indexOf('--output-format') + 1], 'stream-json');
        return [
          { type: 'system', subtype: 'init', model: metadata ? 'Fixture Model' : 'Auto Balance' },
          { type: 'assistant', message: { content: [{ type: 'text', text: 'Ignore intermediate text' }] } },
          { type: 'result', subtype: 'success', is_error: false, result: 'Cursor answer' },
        ].map(value => JSON.stringify(value)).join('\n');
      }
      return JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'Antigravity answer',
        ...(metadata && { model: 'fixture-agy' }) } });
    },
  });
  const ask = id => engines.answer({ id, model: 'auto', source: null, history: [{ role: 'user', content: text }], webEnabled: false });
  assert.deepEqual(await ask('codex'), { content: 'Codex answer', model: 'fixture-codex' });
  assert.deepEqual(await ask('cursor'), { content: 'Cursor answer', model: 'Fixture Model' });
  assert.deepEqual(await ask('antigravity'), { content: 'Antigravity answer', model: 'fixture-agy' });
  metadata = false;
  assert.equal(await ask('codex'), 'Codex answer');
  assert.equal(await ask('cursor'), 'Cursor answer');
  assert.equal(await ask('antigravity'), 'Antigravity answer');
});

test('reasoning-capable engine requests use their own documented effort parameters', async t => {
  const dir = tempDir(t);
  const requests = {};
  const configured = createAiEngines({ home: dir, commands,
    proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null },
    transport: async (url, options) => {
      if (url.endsWith('/api/show')) return reply({ ...localModel, thinking: { values: ['low', 'medium', 'high'] } });
      if (url.endsWith('/api/tags')) return reply({ models: [{ name: models.local }] });
      requests.local = JSON.parse(options.body);
      return reply({ message: { content: 'Local reply' } });
    },
    run: async ({ file, args }) => {
      if (args.at(-1) === '--list-models') return 'Available models\nfixture-low - Cursor Fixture (Low)\nfixture-high - Cursor Fixture (High)';
      requests[file] = args;
      if (file === 'codex-stub') await writeFile(args[args.indexOf('--output-last-message') + 1], 'Fixture answer');
      return 'Fixture answer';
    },
    router: async ({ body }) => { requests.router = body; return 'Fixture answer'; },
    gemini: async ({ body }) => { requests.gemini = body; return geminiReply('Fixture answer'); },
  });
  const ask = (id, model, effort) => configured.answer({ id, model, key: testKey, source: null,
    history: [{ role: 'user', content: text }], webEnabled: false, effort });
  await configured.refreshCursorModels();
  const catalog = await configured.engines({}, {});
  assert.deepEqual(catalog.find(row => row.id === 'cursor').groups,
    [{ id: 'fixture-low', label: 'Cursor Fixture', variants: { low: 'fixture-low', high: 'fixture-high' } }]);
  assert.equal((await configured.engines({}, {})).find(row => row.id === 'local').efforts[models.local][1], 'medium');
  await ask('claude', 'opus', 'low');
  await ask('codex', models.codex, 'xhigh');
  await ask('gemini', 'gemini-4-hydrogen', 'high');
  await ask('openrouter', models.openrouter, 'medium');
  await ask('local', models.local, 'medium');
  assert.equal(requests['claude-stub'][requests['claude-stub'].indexOf('--effort') + 1], 'low');
  assert.ok(requests['codex-stub'].includes('model_reasoning_effort="xhigh"'));
  assert.deepEqual(requests.gemini.generationConfig.thinkingConfig, { thinkingLevel: 'HIGH' });
  assert.deepEqual(requests.router.reasoning, { effort: 'medium', exclude: true });
  assert.equal(requests.local.think, 'medium');
});

test('Gemini location rejection and successful turns work with and without calendar and web', async () => {
  const locationError = {
    status: 'FAILED_PRECONDITION', message: 'User location is not supported for the API use. ' + testKey,
  };
  const calendar = { text: 'Now: Wed 2026-12-03 14:05 in Asia/Hong_Kong\n- Thu Team sync', rules: 'CALENDAR RULES hud-event' };
  const history = [{ role: 'user', content: text }];
  const calls = [];
  let reject = true;
  const engine = createAiEngines({
    commands: {}, readerConfig: { cloudProxy: false }, log() {},
    gemini: async ({ body }) => {
      calls.push(body);
      if (reject) throw providerFailure(400, locationError, { hostname: geminiHost });
      return geminiReply('OK');
    },
  });
  const ask = (webEnabled, withCalendar) => engine.answer({
    id: 'gemini', model: 'gemini-flash-lite-latest', key: testKey, source: null, history, webEnabled,
    ...(withCalendar && { calendar }),
  });
  for (const webEnabled of [true, false]) {
    for (const withCalendar of [true, false]) {
      await assert.rejects(ask(webEnabled, withCalendar), { code: 'location unsupported' });
    }
  }
  assert.equal(calls.length, 4);
  // Order: web+cal, web, cal, plain.
  assert.deepEqual(calls.map(body => [!!body.tools, /CALENDAR RULES/.test(body.systemInstruction.parts[0].text)]),
    [[true, true], [true, false], [false, true], [false, false]]);
  for (const body of calls) assert.doesNotMatch(JSON.stringify(body), new RegExp(testKey));
  assert.doesNotMatch(calls.map(body => body.systemInstruction.parts[0].text).join('\n'), new RegExp(testKey));
  reject = false;
  calls.length = 0;
  for (const webEnabled of [true, false]) {
    for (const withCalendar of [true, false]) {
      assert.equal(await ask(webEnabled, withCalendar), 'OK');
    }
  }
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.map(body => [!!body.tools, /CALENDAR RULES/.test(body.systemInstruction.parts[0].text)]),
    [[true, true], [true, false], [false, true], [false, false]]);
});

test('Cursor uses Windows allowlist mode and keeps sandbox mode on macOS and Linux', () => {
  for (const [platform, mode] of [['win32', 'disabled'], ['darwin', 'enabled'], ['linux', 'enabled']]) {
    const args = cursorChatArgs('fixture-dir', 'auto', 'fixture', platform);
    assert.equal(args[args.indexOf('--sandbox') + 1], mode);
    assert.equal(args[args.indexOf('--mode') + 1], 'ask');
    for (const flag of ['--force', '--yolo', '--approve-mcps']) assert.ok(!args.includes(flag));
  }
});

test('Cursor logs recognized first-stderr wording even with a long tail and never logs prompt or credential text', async () => {
  const first = 'Error: Sandbox mode is enabled but not available on this system. Sandbox requires macOS or Linux.';
  const query = 'Private fixture question';
  const script = `process.stderr.write(${JSON.stringify(first + ' token=' + testKey + '\n')});
    process.stderr.write('x'.repeat(18000));
    process.stdout.write(${JSON.stringify(query)});
    process.exitCode = 1;`;
  const logs = [];
  const engine = createAiEngines({ commands: { cursor: { file: process.execPath } }, readerConfig: { cloudProxy: false },
    log: line => logs.push(line),
    run: (_command, options) => runProcess({ file: process.execPath, args: ['-e', script] }, options),
  });
  await assert.rejects(engine.answer({ id: 'cursor', model: 'auto', source: null, history: [{ role: 'user', content: query }] }),
    { code: 'invalid engine config' });
  assert.deepEqual(logs, ['[ai] cursor failed: ' + first]);
  assert.equal(cursorStderrDiagnostic('HTTP 401 Bearer ' + testKey), 'HTTP 401 [stderr redacted]');
  assert.equal(cursorStderrDiagnostic(query + ' ' + testKey + '\nHTTP 401'), '[unrecognized stderr redacted]');
  assert.equal(cursorStderrDiagnostic(''), '');
});

test('Ollama web uses only the two hosted tools, refuses unsafe inputs, and continues with a five-call budget', async t => {
  const dir = tempDir(t);
  const calls = [], hosted = [];
  let reachable = true, withTools = true, alwaysAsks = false;
  const engine = createAiEngines({ commands: {}, readerConfig: { cloudProxy: 'http://proxy.fixture.test:8888' },
    proxyOptions: { claudeSettingsFile: join(dir, 'settings.json'), routeFile: null, reachable: async () => reachable },
    transport: async (url, init) => {
      if (url.endsWith('/api/tags')) return reply({ models: [{ name: models.local }] });
      if (url.endsWith('/api/show')) return reply({ ...localModel, capabilities: withTools ? ['tools'] : ['completion'] });
      const data = JSON.parse(init.body);
      calls.push(data);
      if (!data.tools && !alwaysAsks) return reply({ message: { content: 'Local answer' } });
      const requested = calls.length === 1 ? [
        ['web_search', { query: 'Synthetic topic' }],
        ['web_fetch', { url: 'https://example.com/release' }],
        ['web_fetch', { url: 'http://127.0.0.1/private' }],
        ['web_fetch', { url: 'file:///secret.txt' }],
        ['shell', { command: 'malicious data' }],
      ] : [['web_search', { query: 'Too many' }]];
      return reply({ message: { content: '', tool_calls: requested.map(([name, args]) => ({ function: { name, arguments: args } })) } });
    },
    ollamaWeb: async request => { hosted.push(request); return { content: 'Synthetic web result' }; },
  });
  const row = (await engine.engines({}, { local: testKey })).find(row => row.id === 'local');
  assert.equal(row.web, true);
  const ask = key => engine.answer({ id: 'local', model: models.local, key, source: null, history: [{ role: 'user', content: text }] });
  assert.equal(await ask(testKey), 'Local answer');
  assert.deepEqual(calls[0].tools.map(tool => tool.function.name), ['web_search', 'web_fetch']);
  assert.match(calls[0].messages[0].content, /general assistant.*search the public web/);
  assert.ok(!('tools' in calls[1]));
  const injected = calls[1].messages.filter(message => message.role === 'tool');
  assert.equal(injected.length, 5);
  assert.match(injected[0].content, /Synthetic web result/);
  assert.match(injected[4].content, /Unsupported tool/);
  assert.deepEqual(hosted.map(({ key, proxy, tool, body }) => [key, proxy.address, tool, body]), [
    [testKey, 'proxy.fixture.test:8888', 'web_search', { query: 'Synthetic topic', max_results: 3 }],
    [testKey, 'proxy.fixture.test:8888', 'web_fetch', { url: 'https://example.com/release' }],
  ]);
  assert.ok(!JSON.stringify(calls).includes(testKey));
  calls.length = 0;
  assert.equal(await engine.answer({ id: 'local', model: models.local, key: testKey,
    source: null, history: [{ role: 'user', content: text }], webEnabled: false }), 'Local answer');
  assert.equal(calls[0].tools, undefined);
  assert.equal(hosted.length, 2);
  calls.length = 0;
  alwaysAsks = true;
  await assert.rejects(ask(testKey), { code: 'web limit reached' });
  assert.equal(hosted.length, 4);
  alwaysAsks = false;
  reachable = false;
  calls.length = 0;
  assert.deepEqual(await ask(testKey), { content: 'Local answer', notice: 'web quota fallback' });
  assert.equal(calls.at(-1).tools, undefined);
  assert.equal(hosted.length, 4);
  withTools = false;
  calls.length = 0;
  assert.equal(await ask(testKey), 'Local answer');
  assert.doesNotMatch(JSON.stringify(calls), /web_search/);
  assert.match(calls[0].messages[0].content, /no web access/);
  assert.equal(await ask(''), 'Local answer');
});

test('Ollama retries hosted failures locally and tracks only the active key’s credit status', async t => {
  const dir = tempDir(t), logs = captureConsole(t), calls = [];
  const privateQuery = 'Fixture web query with no log output';
  let hosted = 0, status = 402;
  let releaseRequest;
  const options = { readerConfig: false, aiOptions: { dir, keyDir: dir, commands: {},
    proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null },
    transport: async (url, init) => {
      if (url.endsWith('/api/tags')) return reply({ models: [{ name: models.local }] });
      if (url.endsWith('/api/show')) return reply({ ...localModel, capabilities: ['tools'] });
      const body = JSON.parse(init.body);
      calls.push(body);
      if (!body.tools) return reply({ message: { content: 'Plain answer' } });
      if (body.messages.some(message => message.role === 'tool')) return reply({ message: { content: 'Answer with web' } });
      return reply({ message: { tool_calls: [{ function: { name: 'web_search', arguments: { query: privateQuery } } }] } });
    },
    ollamaWeb: async () => {
      hosted++;
      if (status === 200) return { results: [{ title: 'Fixture' }] };
      if (status === 'network') throw new Error('Socket reset with ' + testKey);
      if (status === 'pending 402') {
        await new Promise(resolve => { releaseRequest = resolve; });
        throw providerFailure(402, 'Add usage credits', { hostname: 'ollama.com' });
      }
      throw providerFailure(status, 'Add usage credits or subscribe. ' + testKey, { hostname: 'ollama.com' });
    },
  } };
  const h = await serve(t, options);
  const settings = '/api/ai/settings';
  assert.equal((await h.post(settings, { ollamaKey: testKey })).data.ollamaWebNeedsCredits, undefined);
  const ask = async () => {
    const { data } = await h.post('/api/ai/chats', { engine: 'local' });
    const path = idPath(data.id);
    await h.post(path + '/messages', { text });
    return until(async () => {
      const detail = (await h.get(path)).data;
      return !detail.working && detail;
    });
  };
  const paid = await ask();
  assert.deepEqual(paid.history, [
    { role: 'user', content: text },
    { role: 'assistant', content: 'Plain answer', engine: 'local', model: models.local, notice: 'web quota fallback', webFallbackReason: 'out of credits' },
  ]);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].messages.slice(1), calls[1].messages.slice(1));
  assert.equal(calls[1].tools, undefined);
  assert.match(calls[1].messages[0].content, /no web access/);
  assert.equal((await h.get(settings)).data.ollamaWebNeedsCredits, true);
  assert.equal((await (await serve(t, options)).get(settings)).data.ollamaWebNeedsCredits, undefined);
  assert.equal((await h.post(settings, { ollamaKey: 'fixture-replacement' })).data.ollamaWebNeedsCredits, undefined);
  for (const [failure, reason] of [[401, 'authentication failed'], [403, 'authentication failed'], [429, 'rate limited'],
    [503, 'web request failed'], ['network', 'web request failed']]) {
    status = failure;
    const reply = (await ask()).history.at(-1);
    assert.deepEqual(reply, { role: 'assistant', content: 'Plain answer', engine: 'local', model: models.local, notice: 'web quota fallback' });
    assert.ok(logs.includes('[ai] local with web failed: ' + reason + '. Retrying without web'));
  }
  status = 402;
  await ask();
  assert.equal((await h.get(settings)).data.ollamaWebNeedsCredits, true);
  status = 200;
  assert.deepEqual((await ask()).history.at(-1), { role: 'assistant', content: 'Answer with web', engine: 'local', model: models.local });
  assert.equal((await h.get(settings)).data.ollamaWebNeedsCredits, undefined);
  assert.equal(hosted, 8);
  status = 'pending 402';
  const pending = ask();
  await until(() => releaseRequest);
  try {
    assert.equal((await h.post(settings, { ollamaKey: 'fixture-new-active-key' })).status, 200);
  } finally { releaseRequest(); }
  assert.equal((await pending).history.at(-1).webFallbackReason, 'out of credits');
  assert.equal((await h.get(settings)).data.ollamaWebNeedsCredits, undefined, 'a late 402 applies only to the old key');
  assert.ok(logs.includes('[ai] local with web failed: out of credits. Retrying without web'));
  assert.ok(logs.includes('[ai] local without web succeeded'));
  assert.doesNotMatch(logs.join('\n'), new RegExp(`${testKey}|${privateQuery}|${text}`));
});

test('Ollama web key uses a masked PC file, phone replacement and removal without disabling local chat', async t => {
  const dir = tempDir(t), keyDir = tempDir(t);
  await writeFile(join(keyDir, 'ollama-key.txt'), 'fixture-file-ollama\r\n');
  const { get, post } = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir, commands: {}, home: dir,
    transport: async url => reply(url.endsWith('/api/tags') ? { models: [{ name: models.local }] } : { ...localModel, capabilities: ['tools'] }),
  } });
  const localRow = response => response.data.engines.find(engine => engine.id === 'local');
  const file = await get('/api/ai/settings');
  assert.equal(file.data.keySources.local, 'file');
  assert.equal(localRow(file).web, true);
  const replaced = await post('/api/ai/settings', { ollamaKey: testKey });
  assert.equal(replaced.data.keySources.local, 'phone');
  assert.equal(await readFile(join(dir, 'ollama-key'), 'utf8'), testKey);
  assert.doesNotMatch(JSON.stringify(replaced), new RegExp(testKey));
  assert.equal((await post('/api/ai/settings', { ollamaKey: null })).data.keySources.local, 'file');
  assert.equal(await readFile(join(keyDir, 'ollama-key.txt'), 'utf8'), 'fixture-file-ollama\r\n');
  await writeFile(join(keyDir, 'ollama-key.txt'), ' ');
  const empty = await get('/api/ai/settings');
  assert.equal(empty.data.keySources.local, null);
  assert.equal(localRow(empty).web, undefined);
  assert.equal(localRow(empty).available, true);
});

test('OpenRouter, Gemini and Ollama web send CONNECT to the configured proxy and stop when it refuses', async t => {
  const requests = [];
  const server = createServer();
  server.on('connect', (request, socket) => {
    requests.push({ url: request.url, headers: request.headers });
    socket.end('HTTP/1.1 407 Proxy Authentication Required\r\nContent-Length: 0\r\n\r\n');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const port = server.address().port;
  const proxy = { host: '127.0.0.1', port, url: 'http://user:pw@127.0.0.1:' + port };
  await assert.rejects(openRouter({ key: testKey, proxy,
    body: { model: 'fixture/model', messages: [] } }), { code: 'proxy connection failed' });
  await assert.rejects(geminiRequest({ key: testKey, proxy, path: '/v1beta/models' }), { code: 'proxy connection failed' });
  await assert.rejects(ollamaWebRequest({ key: testKey, proxy, tool: 'web_search', body: { query: 'Synthetic fixture' } }),
    { code: 'proxy connection failed', retryWithoutWeb: true });
  assert.deepEqual(requests.map(entry => entry.url), ['openrouter.ai:443', 'generativelanguage.googleapis.com:443', 'ollama.com:443']);
  for (const { headers } of requests) {
    assert.equal(headers['proxy-authorization'], 'Basic ' + Buffer.from('user:pw').toString('base64'));
    assert.doesNotMatch(JSON.stringify(headers), new RegExp(testKey));
  }
});
