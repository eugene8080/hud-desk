import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { createBridge } from '../bridge/server.mjs';
import { createImaging } from '../bridge/image.mjs';
import { fixtureChatId } from '../scripts/beeper-fixture.mjs';
import { appLoader } from './app-loader.mjs';

const chatId = fixtureChatId(0);
const messageId = 'picture-1';
const messagesPath = `/v1/chats/${encodeURIComponent(chatId)}/messages`;
const asset = 'mxc://fixture.test/photo';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
const codec = { decode: () => ({ width: 1, height: 1, pixels: Uint8Array.of(255) }), forModel: bytes => bytes };

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

async function chatPicture(t, imaging, picture = png) {
  let assets = 0;
  const bridge = createBridge({ token: 'bridge-fixture', mailConfig: null, readerConfig: { enabled: false },
    beeperConfig: {}, privateHosts: ['127.0.0.1'], beeperOptions: {
      imaging,
      clientOptions: {
        readToken: async () => 'fixture-token',
        transport: async url => {
          if (url.pathname === messagesPath) return Response.json({ items: [
            { id: messageId, type: 'IMAGE', text: 'Fixture picture', attachments: [{ type: 'img', id: asset }] },
          ] });
          assert.equal(url.pathname, '/v1/assets/serve');
          assert.equal(url.searchParams.get('url'), asset);
          assets++;
          return new Response(picture);
        },
      },
    } });
  const origin = await listen(t, bridge);
  return {
    origin,
    assets: () => assets,
    async image(request) {
      const response = await fetch(origin + '/api/chat/image', {
        method: 'POST', headers: { authorization: 'Bearer bridge-fixture', 'content-type': 'application/json' },
        body: JSON.stringify({ chatId, messageId, ...request }),
      });
      return { status: response.status, data: await response.json() };
    },
  };
}

test('Messaging AI Readout accepts the viewer’s engine/model handshake for every engine', async t => {
  let engine = 'local';
  const models = { local: 'fixture-vision', claude: 'fixture-claude', codex: null,
    openrouter: 'fixture/router', gemini: 'fixture-gemini' };
  const reads = [];
  const imaging = createImaging({ codec, prefetch: false, model: models.local,
    imageChoice: () => engine, imageModel: choice => models[choice],
    cloudRead: async (choice, bytes, model) => {
      assert.deepEqual(bytes, png);
      reads.push([choice, model]);
      return 'WIDGET 42';
    },
    transport: async (url, init) => {
      if (url.endsWith('/api/show')) return Response.json({ capabilities: ['vision'] });
      reads.push(['local', JSON.parse(init.body).model]);
      return Response.json({ message: { content: 'WIDGET 42' } });
    },
  });
  const { origin, image, assets } = await chatPicture(t, imaging);
  const { api, setConnection } = appLoader({ globals: { fetch, AbortController, AbortSignal },
    stubs: { demo: {}, 'relay-transport': {} } })('api');
  setConnection({ base: origin, token: 'bridge-fixture' });
  const fromViewer = request => api.chat.image(chatId, messageId, { region: 0, ...request });
  assert.equal((await fromViewer({ view: 'fit' })).view, 'fit');
  assert.equal((await fromViewer({ view: 'zoom' })).view, 'zoom');
  for (const [choice, model] of Object.entries(models)) {
    engine = choice;
    const before = reads.length;
    const handshake = await fromViewer({ view: 'read', expectedEngine: 'local', expectedModel: '*' });
    assert.deepEqual([handshake.engineChanged, handshake.engine, handshake.model], [true, choice, model]);
    assert.equal(reads.length, before);
    const answer = await fromViewer({ view: 'read', expectedEngine: choice, expectedModel: model ?? '' });
    assert.deepEqual([answer.text, answer.model], ['WIDGET 42', model]);
    assert.deepEqual(reads.at(-1), [choice, model]);
  }
  assert.equal(assets(), 1);
  for (const request of [{ extra: true }, { expectedEngine: 15 }, { expectedModel: {} }, { expectedModel: 'x'.repeat(513) }]) {
    assert.deepEqual(await image({ view: 'read', region: 0, ...request }), { status: 400, data: { error: 'bad request' } });
  }
});

// The production transport targets loopback :11434. Redirect just the test transport to a fresh
// local port so these tests cannot read from, load models on, or depend on the user's Ollama.
async function fakeOllama(t, { models = {}, generate } = {}) {
  const calls = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
    calls.push([req.url, body?.model]);
    const reply = (data, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    switch (req.url) {
      case '/api/tags': return reply({ models: Object.entries(models).map(([name, { size }]) => ({ name, size })) });
      case '/api/show': return models[body.model] ? reply(models[body.model]) : reply({}, 404);
      case '/api/chat': return generate(body, reply);
      default: return reply({}, 404);
    }
  });
  const origin = await listen(t, server);
  return { server, calls, transport: (url, options) => fetch(origin + new URL(url).pathname, options) };
}

const vision = size => ({ size, capabilities: ['completion', 'vision'] });
const reader = choice => ({ view: 'read', region: 0, ...(choice && { expectedEngine: 'local', expectedModel: choice }) });

test('Messaging chooses the smallest capable Ollama model and sends the PNG to readout and labels', async t => {
  const generated = [];
  const { calls, transport } = await fakeOllama(t, {
    models: { 'big-model': vision(6), 'vision-by-name': { size: 1, capabilities: ['completion'] }, 'tiny-package': vision(2) },
    generate(body, reply) {
      generated.push(body);
      reply({ message: { content: body.format ? '{"texts":[]}' : 'WIDGET 42' } });
    },
  });
  const { image } = await chatPicture(t, createImaging({ codec, transport, prefetch: false }));
  const answer = await image(reader());
  const labels = await image({ view: 'labels', region: 0 });
  assert.deepEqual([answer.status, answer.data.text, answer.data.model], [200, 'WIDGET 42', 'tiny-package']);
  assert.deepEqual([labels.status, labels.data.view, labels.data.labelCount], [200, 'labels', 0]);
  assert.deepEqual(calls, [
    ['/api/tags', undefined], ['/api/show', 'vision-by-name'], ['/api/show', 'tiny-package'],
    ['/api/chat', 'tiny-package'], ['/api/chat', 'tiny-package'],
  ]);
  for (const body of generated) assert.deepEqual(Buffer.from(body.messages[0].images[0], 'base64'), png);
});

test('A capable visionModel override wins, and a missing override falls back to installed vision', async t => {
  const { calls, transport } = await fakeOllama(t, {
    models: { small: vision(1), preferred: vision(2) },
    generate: (_body, reply) => reply({ message: { content: 'WIDGET 42' } }),
  });
  for (const [model, selected] of [['preferred', 'preferred'], ['missing', 'small']]) {
    const { image } = await chatPicture(t, createImaging({ codec, model, transport, prefetch: false }));
    assert.equal((await image(reader())).data.model, selected);
  }
  assert.deepEqual(calls, [
    ['/api/show', 'preferred'], ['/api/chat', 'preferred'],
    ['/api/show', 'missing'], ['/api/tags', undefined], ['/api/show', 'small'], ['/api/chat', 'small'],
  ]);
});

test('Messaging reports missing vision without downloading the attachment', async t => {
  const { transport } = await fakeOllama(t, { models: { 'text-only': { size: 1, capabilities: ['completion'] } } });
  const { image, assets } = await chatPicture(t, createImaging({ codec, transport, prefetch: false }));
  for (const view of ['read', 'labels']) {
    assert.deepEqual(await image({ view, region: 0 }), { status: 503, data: { error: 'ollama-no-vision' } });
  }
  assert.equal(assets(), 0);
});

test('Messaging reports Ollama stopped before discovery or after the model was selected', async t => {
  const offline = async () => { throw new TypeError('fetch failed'); };
  const stopped = await chatPicture(t, createImaging({ codec, transport: offline, prefetch: false }));
  assert.deepEqual(await stopped.image(reader()), { status: 503, data: { error: 'ollama-unavailable' } });
  const { server, transport } = await fakeOllama(t, { models: { chosen: vision(1) } });
  const cached = await chatPicture(t, createImaging({ codec, transport, prefetch: false }));
  assert.equal((await cached.image(reader('*'))).data.model, 'chosen');
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  assert.deepEqual(await cached.image(reader('chosen')), { status: 503, data: { error: 'ollama-unavailable' } });
});

test('Messaging returns a distinct cold-start timeout, logs a safe reason and retries the same picture', async t => {
  const log = t.mock.method(console, 'log', () => {});
  let loading = true;
  const { transport } = await fakeOllama(t, {
    models: { chosen: vision(1) },
    generate(_body, reply) { if (!loading) reply({ message: { content: 'WIDGET 42' } }); },
  });
  const { image, assets } = await chatPicture(t, createImaging({ codec, transport, prefetch: false, ollamaTimeoutMs: 100 }));
  assert.deepEqual(await image(reader()), { status: 504, data: { error: 'ollama-timeout' } });
  loading = false;
  assert.equal((await image(reader())).data.text, 'WIDGET 42');
  assert.equal(assets(), 1);
  const lines = log.mock.calls.map(call => call.arguments[0]).filter(line => line.startsWith('[chat]'));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^\[chat\] \/api\/chat\/image 504 view=read engine=ollama model=chosen \d+ms error reason="ollama-timeout"$/);
  assert.match(lines[1], /^\[chat\] \/api\/chat\/image 200 view=read engine=ollama model=chosen \d+ms ok$/);
});

test('Messaging reports an unsuccessful Ollama response as a read failure without provider text', async t => {
  const { transport } = await fakeOllama(t, {
    models: { chosen: vision(1) },
    generate: (_body, reply) => reply({ error: 'A synthetic provider detail' }, 500),
  });
  const { image } = await chatPicture(t, createImaging({ codec, transport, prefetch: false }));
  assert.deepEqual(await image(reader()), { status: 502, data: { error: 'read-failed' } });
});
