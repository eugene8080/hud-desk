// An engine whose saved model left its catalog stays available (2026-12-07). No network, no real AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAiEngines } from '../bridge/ai-engines.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const reply = content => new Response(JSON.stringify(content));
const info = { model_info: { 'general.architecture': 'fixture' }, parameters: 'num_ctx 32768' };
const idPath = id => '/api/ai/chats/' + id;

// A fake Ollama that lists `names` and shows each as an installed local model.
const ollama = names => async url => url.endsWith('/api/tags')
  ? reply({ models: names.map(name => ({ name })) }) : reply(info);
const make = names => createAiEngines({ commands: {}, readerConfig: { cloudProxy: false }, log() {},
  proxyOptions: { routeFile: null }, transport: ollama(names) });
const local = async (names, settings) => (await make(names).engines(settings, {})).find(row => row.id === 'local');

test('a saved Ollama model that is not installed keeps local available on the default model', async () => {
  const row = await local(['fixture-new:128k', 'fixture-other'], { local: 'fixture-old:32k' });
  assert.equal(row.available, true);
  assert.equal(row.model, 'fixture-new:128k');
  assert.equal(row.missingModel, 'fixture-old:32k');
  assert.deepEqual(row.models, ['fixture-new:128k', 'fixture-other']);
});

test('a saved model that is installed, or no saved model, reports no missingModel', async () => {
  const kept = await local(['fixture-a', 'fixture-b'], { local: 'fixture-b' });
  assert.deepEqual([kept.model, kept.available, 'missingModel' in kept], ['fixture-b', true, false]);
  const none = await local(['fixture-a'], {});
  assert.deepEqual([none.model, none.available, 'missingModel' in none], ['fixture-a', true, false]);
});

test('an empty Ollama catalog still makes local unavailable and invents no missingModel', async () => {
  const row = await local([], { local: 'fixture-old:32k' });
  assert.equal(row.available, false);
  assert.equal('missingModel' in row, false);
});

test('Claude keeps any saved alias: its list is not a full catalog', async () => {
  const claude = (await createAiEngines({ commands: { claude: { file: 'claude-stub' } }, readerConfig: { cloudProxy: false },
    log() {}, proxyOptions: { routeFile: null }, transport: ollama([]) }).engines({ 'claude-workspace': 'claude-custom-9' }, {}))
    .find(row => row.id === 'claude-workspace');
  assert.deepEqual([claude.model, claude.available, 'missingModel' in claude], ['claude-custom-9', true, false]);
});

test('a chat whose model is gone answers on the engine\'s current model and says so', async t => {
  const dir = tempDir(t), calls = [];
  const id = '33c5eea1-be34-4e2f-82e3-9aedf3456444';
  await mkdir(join(dir, 'chats'));
  await writeFile(join(dir, 'chats', id + '.json'), JSON.stringify({
    id, engine: 'local', model: 'fixture-old:32k', title: 'Old chat', updatedAt: Date.parse('2026-12-01T00:00:00Z'),
    history: [{ role: 'user', content: 'Before' }, { role: 'assistant', content: 'Earlier', engine: 'local', model: 'fixture-old:32k' }],
  }));
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, provider: {
    engines: async () => [{ id: 'local', model: 'fixture-new:128k', models: ['fixture-new:128k'], available: true,
      missingModel: 'fixture-old:32k' }],
    answer: async turn => { calls.push(turn); return 'Answer'; },
  } } });
  await bridge.post(idPath(id) + '/messages', { text: 'Again' });
  const done = await until(async () => {
    const { data } = await bridge.get(idPath(id));
    return !data.working && data;
  });
  assert.equal(calls[0].model, 'fixture-new:128k');
  const last = done.history.at(-1);
  assert.deepEqual([last.model, last.replacedModel], ['fixture-new:128k', 'fixture-old:32k']);
  assert.equal(done.model, 'fixture-new:128k');
  assert.equal(done.history[1].model, 'fixture-old:32k', 'earlier answers keep their own label');
});

test('a chat on an installed model is left alone', async t => {
  const dir = tempDir(t), calls = [];
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, provider: {
    engines: async () => [{ id: 'local', model: 'fixture-new', models: ['fixture-new', 'fixture-b'], available: true }],
    answer: async turn => { calls.push(turn); return 'Answer'; },
  } } });
  const { data: chat } = await bridge.post('/api/ai/chats', { engine: 'local', model: 'fixture-b' });
  await bridge.post(idPath(chat.id) + '/messages', { text: 'Hi' });
  const done = await until(async () => {
    const { data } = await bridge.get(idPath(chat.id));
    return !data.working && data;
  });
  assert.equal(calls[0].model, 'fixture-b');
  assert.equal('replacedModel' in done.history.at(-1), false);
});
