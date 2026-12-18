import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { request as httpRequest } from 'node:http';
import test from 'node:test';
import { accountOwner, applyReadMark, createBeeper, createBeeperClient, READ_MARK_GRACE_MS, readBeeperConfig, selfChatName, selfFacts, unreadCount } from '../bridge/beeper.mjs';
import { createBridge } from '../bridge/server.mjs';
import { createBeeperFixture, fixtureChatId } from '../scripts/beeper-fixture.mjs';

const chatId = fixtureChatId(0);
const messagesPath = `/v1/chats/${encodeURIComponent(chatId)}/messages`;
const readToken = async () => 'fixture-token\r\n';

test('the HUD shares a Beeper subscription and refreshes the list once for a burst', async t => {
  let now = 0, lists = 0, latest = 0;
  const sent = [];
  const socket = Object.assign(new EventEmitter(), {
    send: data => sent.push(JSON.parse(data)),
    terminate: () => socket.emit('close'),
  });
  const emit = (type, rest = {}) => socket.emit('message', Buffer.from(JSON.stringify({ type, ...rest })));
  const beeper = createBeeper(readBeeperConfig({}), {
    speech: {}, hudNow: () => now,
    openHudSocket: ({ headers }) => { assert.equal(headers.authorization, 'Bearer fixture-token'); return socket; },
    clientOptions: { readToken, transport: async url => {
      if (url.pathname === '/v1/accounts') return Response.json([]);
      assert.equal(url.pathname, '/v1/chats');
      lists++;
      return Response.json({ hasMore: false, items: [{ id: chatId, unreadCount: 1, title: 'Sam',
        lastActivity: new Date(1700000000000 + latest * 1000).toISOString(), preview: { text: `note ${latest}` } }] });
    } },
  });
  t.after(beeper.close);
  await beeper.hudRevision();
  emit('ready');
  assert.deepEqual(sent, [{ type: 'subscriptions.set', requestID: 'hud', chatIDs: ['*'] }]);
  emit('subscriptions.updated', { requestID: 'hud' });
  const initial = await beeper.hudRevision();
  const warmReads = lists;
  now += 30_000;
  assert.deepEqual(await beeper.hudRevision(), initial);
  assert.equal(lists, warmReads);
  latest++;
  emit('message.upserted');
  now += 500;
  latest++;
  emit('chat.upserted');
  assert.deepEqual(await beeper.hudRevision(), initial);
  now += 500;
  assert.notDeepEqual(await beeper.hudRevision(), initial);
  assert.equal(lists, warmReads + 1);
});

async function serve(t, { config = {}, mailConfig = null, transport = () => assert.fail('Unexpected Beeper request'), coldWaitMs, sleep, speech, ollamaTransport } = {}) {
  const server = createBridge({ token: 'bridge-fixture', mailConfig, beeperConfig: config,
    privateHosts: ['127.0.0.1'], beeperOptions: { coldWaitMs, speech, ollamaTransport, clientOptions: { transport, readToken, sleep } },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return (path, { method = 'GET', body, headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port: server.address().port, path, method,
      headers: { authorization: 'Bearer bridge-fixture', ...headers },
    }, async response => {
      try {
        let raw = '';
        for await (const chunk of response) raw += chunk;
        resolve({ status: response.statusCode, headers: response.headers, data: raw ? JSON.parse(raw) : null });
      } catch (error) { reject(error); }
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

test('Beeper token configuration defaults under the gitignored local directory', () => {
  assert.match(readBeeperConfig({}).tokenFile, /[\\/]\.local[\\/]beeper-token\.txt$/);
  assert.equal(readBeeperConfig({ tokenFile: 'bridge/token.txt' }), null);
  assert.equal(readBeeperConfig({ tokenFile: '.local/../token.txt' }), null);
  assert.equal(readBeeperConfig({ refreshSeconds: 0 }), null);
  assert.equal(readBeeperConfig(undefined), null);
  const defaults = readBeeperConfig({});
  assert.equal(defaults.translationModel, 'qwen3.8:27b');
  assert.deepEqual({ language: defaults.speech.language, script: defaults.speech.script }, { language: 'auto', script: 's2hk' });
  assert.equal(readBeeperConfig({ asrLanguage: 'yue' }).speech.language, 'yue');
  assert.equal(readBeeperConfig({ asrLanguage: 'invalid' }).speech.language, 'auto');
  const configured = readBeeperConfig({ asrLanguage: 'zh', asrScript: 'none', asrPython: '.local/fixture/python', ffmpegPath: '.local/fixture/ffmpeg' });
  assert.equal(configured.speech.language, 'zh');
  assert.equal(configured.speech.script, 'none');
  assert.match(configured.speech.python, /[\\/]fixture[\\/]python$/);
  assert.match(configured.speech.ffmpeg, /[\\/]fixture[\\/]ffmpeg$/);
});

test('Beeper allowlist refuses other operations and text mutations before credentials or transport', async () => {
  let calls = 0;
  const client = createBeeperClient('', { readToken: async () => { calls++; }, transport: () => { calls++; } });
  for (const [method, path, body] of [
    ['POST', '/v1/chats'],
    ['POST', `/v1/chats/${encodeURIComponent(chatId)}/read`],
    ['POST', `/v1/chats/${encodeURIComponent(chatId)}/read`, { messageID: 'fixture' }],
    ['GET', `/v1/chats/${encodeURIComponent(chatId)}/read`, {}],
    ['POST', `/v1/chats/${encodeURIComponent(chatId)}/unread`, {}],
    ['POST', '/v1/chats/%2e%2e/read', {}],
    ['GET', `/v1/chats/${encodeURIComponent(chatId)}`],
    ['GET', '/v1/messages/search'],
    ['PATCH', messagesPath],
    ['GET', messagesPath, { text: 'Fixture' }],
    ['POST', messagesPath, { text: 'Fixture', attachment: {} }],
    ['POST', messagesPath, { text: 'Fixture', replyToMessageID: 'bad/id' }],
    ['POST', messagesPath, { text: 'Fixture', replyToMessageID: 'fixture', attachment: {} }],
    ['POST', `${messagesPath}/fixture/reactions`, { reactionKey: '😭' }],
    ['POST', `${messagesPath}/fixture/reactions`, { reactionKey: '👍', transactionID: 'fixture' }],
    ['DELETE', `${messagesPath}/fixture/reactions`, { reactionKey: '👍' }],
    ['POST', `${messagesPath}/a%2Fb/reactions`, { reactionKey: '👍' }],
    ['POST', `${messagesPath}/%2e%2e/reactions`, { reactionKey: '👍' }],
    ['POST', messagesPath, { text: ' ' }],
    ['GET', '/v1/chats/../messages'],
    ['GET', '/v1/chats/%2e%2e/messages'],
    ['GET', '/v1/chats/%252e%252e/messages'],
    ['GET', '/v1/chats/one%2Ftwo/messages'],
    ['GET', '/v1/accounts?extra=1'],
    ['GET', '//example.test/v1/accounts'],
  ]) await assert.rejects(client(method, path, { body }), { code: 'disallowed' });
  for (const [method, path, url] of [
    ['GET', '/v1/assets/download', 'mxc://fixture.test/audio'],
    ['POST', '/v1/assets/serve', 'mxc://fixture.test/audio'],
    ['GET', '/v1/assets/serve', 'file:///fixture/private'],
    ['GET', '/v1/assets/serve', 'https://fixture.test/audio'],
    ['GET', '/v1/assets/serve?url=other', 'mxc://fixture.test/audio'],
    ['GET', '/v1/assets/serve', undefined],
  ]) await assert.rejects(client(method, path, { query: { url } }), { code: 'disallowed' });
  assert.equal(calls, 0);
});

test('Beeper retries transient GET errors with back-off and never retries a POST', async () => {
  const waits = [], methods = [];
  const client = createBeeperClient('', { readToken, sleep: async n => waits.push(n), transport: async (url, options) => {
    assert.equal(url.origin, 'http://127.0.0.1:23373');
    assert.equal(options.redirect, 'error');
    methods.push(options.method);
    if (methods.length === 1) return Response.json({}, { status: 429, headers: { 'retry-after': '1' } });
    if (methods.length === 3) return Response.json([]);
    return Response.json({}, { status: 503 });
  } });
  assert.deepEqual(await client('GET', '/v1/accounts'), []);
  assert.deepEqual(waits, [1000, 500]);
  await assert.rejects(client('POST', messagesPath, { body: { text: 'Fixture' } }), { code: 'beeper-request' });
  assert.deepEqual(methods, ['GET', 'GET', 'GET', 'POST']);
});

test('Chat routes require private host and bearer, including the send and CORS gate', async t => {
  const fixture = createBeeperFixture();
  const request = await serve(t, fixture);
  for (const headers of [{ 'cf-ray': '' }, { 'cf-connecting-ip': '' }, { host: 'public.example.test' }]) {
    const blocked = await request('/api/chat/send', { method: 'POST', body: { chatId, text: 'Fixture' }, headers });
    assert.equal(blocked.status, 403);
    assert.deepEqual(blocked.data, { error: 'private-route' });
  }
  assert.equal((await request('/api/chat/networks', { headers: { authorization: '' } })).status, 401);
  assert.equal((await request('/api/chat/list', { method: 'OPTIONS', headers: { authorization: '', 'cf-ray': '' } })).status, 403);
  assert.equal((await request('/api/chat/list', { method: 'OPTIONS', headers: { authorization: '' } })).status, 204);
  for (const path of ['transcribe', 'translate', 'read']) {
    const route = `/api/chat/${path}`;
    assert.equal((await request(route, { method: 'POST', headers: { 'cf-ray': '' }, body: {} })).status, 403);
    assert.equal((await request(route, { method: 'POST', headers: { authorization: '' }, body: {} })).status, 401);
  }
  assert.equal(fixture.calls.length, 0);
});

test('Capabilities report which Chat features this PC can serve', async t => {
  const missing = await serve(t, { speech: { available: () => false, transcribe: async () => assert.fail('no transcription') },
    ollamaTransport: async () => { throw new Error('Ollama is not running'); } });
  assert.deepEqual((await missing('/api/capabilities')).data.chatFeatures, { transcribe: false, translate: false });
  const ready = await serve(t, { speech: { available: () => true, transcribe: async () => ({}) },
    ollamaTransport: async () => Response.json({ model_info: { 'general.architecture': 'fixture' } }) });
  assert.deepEqual((await ready('/api/capabilities')).data.chatFeatures, { transcribe: true, translate: true });
  // A cloud alias is not a local model.
  const cloud = await serve(t, { speech: { available: () => true, transcribe: async () => ({}) },
    ollamaTransport: async () => Response.json({ model_info: { 'general.architecture': 'fixture' }, remote_host: 'https://fixture.test' }) });
  assert.equal((await cloud('/api/capabilities')).data.chatFeatures.translate, false);
});

test('Opening a chat marks the whole chat read: one POST with an empty body, list row updated', async t => {
  const calls = [];
  const request = await serve(t, { transport: async (url, options) => {
    calls.push({ method: options.method, path: url.pathname, body: options.body });
    if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'fixture', network: 'Signal' }]);
    if (url.pathname === '/v1/chats') return Response.json({ items: [{ id: chatId, title: 'Sample', accountID: 'fixture', unreadCount: 2, lastActivity: '2026-11-27T00:00:00Z' }], hasMore: false });
    if (url.pathname === `/v1/chats/${encodeURIComponent(chatId)}/read`) return Response.json({ id: chatId, unreadCount: 0 });
    return assert.fail(`Unexpected ${options.method} ${url.pathname}`);
  } });
  let list;
  for (let i = 0; i < 10 && !list?.items?.length; i++) list = (await request('/api/chat/list?networks=&page=0')).data;
  assert.equal(list.items[0].unread, true);
  const marked = await request('/api/chat/read', { method: 'POST', body: { chatId } });
  assert.deepEqual(marked.data, { ok: true });
  assert.deepEqual(calls.filter(call => call.method === 'POST'), [{ method: 'POST', path: `/v1/chats/${encodeURIComponent(chatId)}/read`, body: '{}' }]);
  assert.equal((await request('/api/chat/list?networks=&page=0')).data.items[0].unread, false);
  for (const body of [{}, { chatId, messageId: 'fixture' }, { chatId: '' }]) {
    assert.equal((await request('/api/chat/read', { method: 'POST', body })).status, 400);
  }
});

test('HTML line breaks in Beeper text become line breaks', async t => {
  const request = await serve(t, { transport: () => Response.json({ items: [{ id: 'one', type: 'TEXT', text: 'One<br>Two<br/>Three' }] }) });
  const { data } = await request(`/api/chat/messages?id=${encodeURIComponent(chatId)}`);
  assert.equal(data.messages[0].text, 'One\nTwo\nThree');
});

test('Chat keeps each supported media type and exposes only voice metadata', async t => {
  const kinds = ['TEXT', 'NOTICE', 'VOICE', 'AUDIO', 'IMAGE', 'VIDEO', 'STICKER', 'FILE', 'LOCATION', 'REACTION'];
  const items = kinds.map(type => ({ id: type.toLowerCase(), type, text: ['TEXT', 'NOTICE', 'IMAGE', 'REACTION'].includes(type) ? 'Synthetic caption.' : '' }));
  items[2].attachments = [{ type: 'audio', srcURL: 'mxc://fixture.test/first', duration: 12.9,
    transcription: { transcription: '巴士已經到站。', language: 'yue' }, fileName: 'synthetic.ogg' }];
  items.push({ id: 'hidden', type: 'VOICE', isHidden: true }, { id: 'deleted', type: 'TEXT', text: 'Deleted.', isDeleted: true },
    { id: 'voice-note', type: 'TEXT', attachments: [{ type: 'audio', isVoiceNote: true }] });
  const request = await serve(t, { transport: url => {
    assert.equal(url.pathname, messagesPath);
    return Response.json({ items });
  } });
  const { data } = await request(`/api/chat/messages?id=${encodeURIComponent(chatId)}`);
  assert.deepEqual(data.messages.map(({ media }) => media), [undefined, undefined, 'Voice', 'Audio', 'Photo', 'Video',
    'Sticker', 'File', 'Location', 'Voice']);
  assert.equal(data.messages[4].text, 'Synthetic caption.');
  assert.deepEqual(data.messages[2].voice, { id: 'voice', duration: 12.9, transcript: '巴士已經到站。', language: 'yue' });
  assert.deepEqual(data.messages[3].voice, { id: 'audio' });
  assert.doesNotMatch(JSON.stringify(data), /mxc|fileName|synthetic\.ogg/);
});

test('Chat transcribes only the selected attachment and caches the transcript', async t => {
  const calls = [];
  let inferences = 0;
  const audio = 'fake-audio-bytes';
  const asset = 'mxc://fixture.test/audio';
  const request = await serve(t, {
    transport: (url, options) => {
      calls.push([options.method, url.pathname]);
      if (url.pathname === messagesPath) return Response.json({ items: [
        { id: 'voice', type: 'VOICE', attachments: [{ type: 'audio', id: asset }] },
        { id: 'missing', type: 'VOICE' },
        { id: 'deleted', type: 'VOICE', isDeleted: true, attachments: [{ type: 'audio', id: asset }] },
      ] });
      assert.equal(url.pathname, '/v1/assets/serve');
      assert.equal(url.searchParams.get('url'), asset);
      return new Response(audio);
    },
    speech: { async transcribe(loadAudio) {
      assert.equal((await loadAudio()).toString(), audio);
      inferences++;
      return { text: '電車が着きました。', language: 'japanese' };
    } },
  });
  const post = (messageId, extra = {}) => request('/api/chat/transcribe', { method: 'POST', body: { chatId, messageId, ...extra } });
  assert.equal((await post('voice', { url: asset })).status, 400);
  assert.equal((await post('missing')).status, 404);
  assert.equal((await post('deleted')).status, 404);
  const [first, second] = await Promise.all([post('voice'), post('voice')]);
  assert.deepEqual(first.data, { text: '電車が着きました。', language: 'japanese' });
  assert.deepEqual(second.data, first.data);
  assert.equal(inferences, 1);
  const { data } = await request(`/api/chat/messages?id=${encodeURIComponent(chatId)}`);
  assert.equal(data.messages[0].voice.transcript, first.data.text);
  assert.deepEqual(calls.filter(([, path]) => path !== messagesPath), [['GET', '/v1/assets/serve']]);
});

test('Chat batches translation, keeps English and blocks remote Ollama models before sending text', async t => {
  const source = '巴士已經到站。';
  const items = [
    { id: 'english', type: 'TEXT', text: 'Synthetic English.' },
    { id: 'list', type: 'TEXT', text: 'House B<ul><li>1 x 2/F 主人房換鉸</li><li>1 x 1/F corridor window</li></ul>' },
    { id: 'voice', type: 'AUDIO', attachments: [{ type: 'audio', transcription: { transcription: source, language: 'yue' } }] },
    { id: 'english-voice', type: 'VOICE', attachments: [{ type: 'audio', transcription: { transcription: 'Already English.', language: 'en-US' } }] },
  ];
  const calls = [];
  let remote = false;
  const request = await serve(t, {
    config: { translationModel: 'fixture:local' },
    transport: () => Response.json({ items }),
    ollamaTransport: (url, options) => {
      const { pathname, origin } = new URL(url);
      assert.equal(origin, 'http://127.0.0.1:11434');
      calls.push(pathname);
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'fixture:local');
      if (pathname === '/api/show') return Response.json({
        model_info: { 'general.architecture': 'fixture' }, ...(remote && { remote_host: 'https://example.test' }),
      });
      assert.equal(pathname, '/api/chat');
      assert.equal(body.think, false);
      assert.equal(body.stream, false);
      // Only lines with non-ASCII letters, without their bullet; English lines are not sent.
      assert.deepEqual(JSON.parse(body.messages[1].content), ['1 x 2/F 主人房換鉸', source]);
      return Response.json({ message: { content: '["1 x 2/F master bedroom: replace hinge", "The bus has arrived."]' } });
    },
  });
  const post = () => request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['english', 'list', 'voice', 'english-voice', 'absent'] } });
  const expected = { items: [{ id: 'english', textLines: [null] },
    { id: 'list', textLines: [null, '1 x 2/F master bedroom: replace hinge', null] },
    { id: 'voice', voice: 'The bus has arrived.' }, { id: 'english-voice' }] };
  assert.deepEqual((await post()).data, expected);
  assert.deepEqual((await post()).data, expected);
  assert.deepEqual(calls, ['/api/show', '/api/chat']);
  remote = true;
  items[0].text = '新的文字';
  assert.equal((await post()).status, 502);
  assert.deepEqual(calls, ['/api/show', '/api/chat', '/api/show']);
});

test('Chat translation supports target languages, caches per target, skips same-language voice notes and advertises targets', async t => {
  const items = [
    { id: 'en-text', type: 'TEXT', text: 'Synthetic English line.' },
    { id: 'zh-voice', type: 'VOICE', attachments: [{ type: 'audio', transcription: { transcription: '明天早上九點集合。', language: 'zh' } }] },
    { id: 'ja-voice', type: 'VOICE', attachments: [{ type: 'audio', transcription: { transcription: '電車が着きました。', language: 'ja' } }] },
  ];
  const requests = [];
  const request = await serve(t, {
    config: { translationModel: 'fixture:local' },
    transport: () => Response.json({ items }),
    ollamaTransport: (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/show') return Response.json({ model_info: { 'general.architecture': 'fixture' } });
      const body = JSON.parse(options.body);
      const system = body.messages[0].content;
      const entries = JSON.parse(body.messages[1].content);
      requests.push({ system, entries });
      if (system.includes('natural Japanese')) {
        return Response.json({ message: { content: JSON.stringify(entries.map(text => text.includes('English') ? '合成の英語の行。' : '明日の朝9時に集合です。')) } });
      }
      if (system.includes('natural German')) {
        return Response.json({ message: { content: JSON.stringify(entries.map(text => `DE: ${text}`)) } });
      }
      return Response.json({ message: { content: JSON.stringify(entries.map(text => text.includes('電車') ? 'The train arrived.' : 'Meet at 9 tomorrow.')) } });
    },
  });
  const caps = await request('/api/capabilities');
  assert.deepEqual(caps.data.chatTranslateTargets, ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es']);

  // Invalid target is rejected with 400.
  assert.equal((await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['en-text'], target: 'xx' } })).status, 400);

  // Target Japanese: English ASCII line and Mandarin voice note are translated; Japanese voice note is skipped.
  const ja = await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['en-text', 'zh-voice', 'ja-voice'], target: 'ja' } });
  assert.equal(ja.status, 200);
  assert.deepEqual(ja.data, { items: [
    { id: 'en-text', textLines: ['合成の英語の行。'] },
    { id: 'zh-voice', voice: '明日の朝9時に集合です。' },
    { id: 'ja-voice' },
  ] });
  assert.equal(requests.length, 1);
  assert.match(requests[0].system, /natural Japanese/);
  assert.deepEqual(requests[0].entries, ['Synthetic English line.', '明天早上九點集合。']);

  // Omitted target (older app): defaults to English, uses its own cache key separate from Japanese.
  const en = await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['en-text', 'zh-voice', 'ja-voice'] } });
  assert.equal(en.status, 200);
  assert.deepEqual(en.data, { items: [
    { id: 'en-text', textLines: [null] },
    { id: 'zh-voice', voice: 'Meet at 9 tomorrow.' },
    { id: 'ja-voice', voice: 'The train arrived.' },
  ] });
  assert.equal(requests.length, 2);
  assert.match(requests[1].system, /natural English/);
  assert.deepEqual(requests[1].entries, ['明天早上九點集合。', '電車が着きました。']);

  // Repeating Japanese and English both hit their separate caches with no additional Ollama calls.
  assert.deepEqual((await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['en-text', 'zh-voice', 'ja-voice'], target: 'ja' } })).data, ja.data);
  assert.deepEqual((await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['en-text', 'zh-voice', 'ja-voice'], target: 'en' } })).data, en.data);
  assert.equal(requests.length, 2);

  // Another target (German) uses its own cache key and prompt.
  const de = await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['en-text'], target: 'de' } });
  assert.deepEqual(de.data, { items: [{ id: 'en-text', textLines: ['DE: Synthetic English line.'] }] });
  assert.equal(requests.length, 3);
  assert.match(requests[2].system, /natural German/);
});

test('Chat translation sends unaccented foreign Latin text to Ollama when target is English and skips English lines', async t => {
  const seen = [];
  const messages = [
    { id: 'fr-ascii', isSender: false, senderName: 'Fixture sender', timestamp: new Date(1000).toISOString(), text: 'Bonjour, nous sommes tous dans le train pour demain.' },
    { id: 'en-plain', isSender: false, senderName: 'Fixture sender', timestamp: new Date(2000).toISOString(), text: 'Thanks, we will be ready for the meeting tomorrow.' },
  ];
  const request = await serve(t, {
    config: { translationModel: 'fixture:local' },
    transport: () => Response.json({ items: messages }),
    ollamaTransport: (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/show') return Response.json({ model_info: { 'general.architecture': 'fixture' } });
      const body = JSON.parse(options.body);
      const entries = JSON.parse(body.messages[1].content);
      seen.push(entries);
      return Response.json({ message: { content: JSON.stringify(entries.map(() => 'Hello, we are all on the train for tomorrow.')) } });
    },
  });
  const res = await request('/api/chat/translate', { method: 'POST', body: { chatId, messageIds: ['fr-ascii', 'en-plain'], target: 'en' } });
  assert.equal(res.status, 200);
  assert.deepEqual(seen, [['Bonjour, nous sommes tous dans le train pour demain.']]);
  assert.deepEqual(res.data, { items: [
    { id: 'fr-ascii', textLines: ['Hello, we are all on the train for tomorrow.'] },
    { id: 'en-plain', textLines: [null] },
  ] });
});

test('Capabilities add Chat only with a Beeper config and put it after Email', async t => {
  const transport = () => { assert.fail('Capabilities should not reach Beeper'); };
  const absent = await serve(t, { config: null, transport });
  // The Reader is on by default (2026-11-30) and comes last.
  assert.deepEqual((await absent('/api/capabilities')).data.modules, ['coding', 'reader']);
  assert.equal((await absent('/api/chat/networks')).status, 404);
  const chatOnly = await serve(t, { transport });
  assert.deepEqual((await chatOnly('/api/capabilities')).data.modules, ['coding', 'chat', 'reader']);
  const mailConfig = { oauthClientFile: 'fixture.json', windowDays: 30, refreshSeconds: 120,
    accounts: [{ id: 'fixture', short: 'F', address: 'mail@example.test', tokenFile: '.local/fixture.json' }] };
  const all = await serve(t, { mailConfig, transport });
  assert.deepEqual((await all('/api/capabilities')).data.modules, ['coding', 'email', 'chat', 'reader']);
});

test('Chat routes page a cached network filter, read without mutating, and submit one text reply', async t => {
  const fixture = createBeeperFixture();
  const request = await serve(t, fixture);
  const networks = await request('/api/chat/networks');
  assert.deepEqual(networks.data, ['Signal', 'Telegram', 'WhatsApp']);
  assert.equal(networks.headers['cache-control'], 'no-store');
  const first = (await request('/api/chat/list?page=0')).data;
  assert.equal(first.items.length, 8);
  assert.equal(first.items[0].id, chatId);
  assert.equal(first.items[0].unread, true);
  assert.equal(first.items[1].unread, false);
  assert.equal(first.unread, 4);
  assert.equal(first.hasMore, true);
  const second = (await request('/api/chat/list?page=1')).data;
  assert.equal(second.items.length, 2);
  assert.equal(second.items[1].readOnly, true);
  assert.equal(second.hasMore, false);
  const filtered = (await request('/api/chat/list?networks=Telegram,WhatsApp')).data;
  assert.equal(filtered.items.length, 6);
  assert.equal(filtered.unread, 0);
  assert.deepEqual(fixture.calls.map(call => call.cursor), [null, null, 'older']);
  assert.equal((await request('/api/chat/list?page=-1')).status, 400);
  assert.equal((await request('/api/chat/messages?id=%2e%2e')).status, 400);

  const reader = `/api/chat/messages?id=${encodeURIComponent(chatId)}`;
  const { messages } = (await request(reader)).data;
  assert.deepEqual(messages.map(item => item.own), [true, false]);
  assert.equal(messages[1].from, 'Fixture sender');
  assert.ok(messages[1].date > messages[0].date);
  assert.equal((await request('/api/chat/list')).data.items[0].unread, true);
  assert.equal(fixture.calls.filter(call => call.method === 'POST').length, 0);
  assert.equal((await request('/api/chat/send', { method: 'POST', body: { chatId, text: 'Synthetic reply.', extra: true } })).status, 400);
  const sent = await request('/api/chat/send', { method: 'POST', body: { chatId, text: 'Synthetic reply.' } });
  assert.deepEqual(sent.data, { ok: true });
  assert.deepEqual(fixture.sends, [{ id: chatId, text: 'Synthetic reply.' }]);
  assert.equal((await request(reader)).data.messages.at(-1).own, true);
});

test("Chat list rows carry Beeper's unread count as a number and no time zone (2026-11-29)", async t => {
  const counts = [3, 0, '3', -1, 2.5, true, null, 1e20, { n: 1 }, undefined];
  const calls = [];
  const request = await serve(t, { transport: async (url, options) => {
    calls.push({ method: options.method, path: url.pathname });
    if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'fixture', network: 'WhatsApp' }]);
    if (url.pathname === '/v1/chats') return Response.json({ hasMore: false, items: counts.map((count, i) => ({
      id: fixtureChatId(i), title: `Sample ${i}`, accountID: 'fixture', lastActivity: new Date(Date.UTC(2026, 10, 30, 10) - i * 60_000).toISOString(),
      ...(count === undefined ? {} : { unreadCount: count }), ...(i === 1 ? { isMarkedUnread: true } : {}) })) });
    if (url.pathname === `/v1/chats/${encodeURIComponent(fixtureChatId(0))}/read`) return Response.json({ id: fixtureChatId(0), unreadCount: 0 });
    return assert.fail(`Unexpected ${options.method} ${url.pathname}`);
  } });
  let list;
  for (let i = 0; i < 10 && !list?.items?.length; i++) list = (await request('/api/chat/list?page=0')).data;
  const pages = [...list.items, ...(await request('/api/chat/list?page=1')).data.items];
  assert.deepEqual(pages.map(item => item.unreadCount), [3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  // `unread` is unchanged: any count Number() reads as > 0, or marked unread.
  assert.deepEqual(pages.map(item => item.unread), [true, true, true, false, true, true, false, true, false, false]);
  // The labels use the phone's zone (Eugene, 2026-11-29), so the bridge sends none. Row 0's range
  // (2026-11-30) adds total and totalExact: all ten chats, the whole list read.
  assert.deepEqual(Object.keys(list).sort(), ['hasMore', 'items', 'total', 'totalExact', 'unread']);
  assert.deepEqual([list.total, list.totalExact], [10, true]);
  // Opening the chat marks it read: the count goes to 0 with it.
  assert.deepEqual((await request('/api/chat/read', { method: 'POST', body: { chatId: fixtureChatId(0) } })).data, { ok: true });
  const after = (await request('/api/chat/list?page=0')).data.items[0];
  assert.deepEqual([after.unread, after.unreadCount], [false, 0]);
  assert.deepEqual(calls.filter(call => call.method === 'POST').map(call => call.path), [`/v1/chats/${encodeURIComponent(fixtureChatId(0))}/read`]);
});

// The owner's own chat (Eugene, 2026-12-02: the WhatsApp 'Message yourself' chat showed his phone number, not his
// name). Fixture shapes as Beeper Desktop's local API returned them (read-only; field names and booleans only were
// printed): the account's user { id, fullName, phoneNumber, displayText, isSelf }; the WhatsApp self-chat a 'single'
// chat titled with displayText (the number), its participants one isSelf with an id only and one whose phoneNumber
// is the owner's; Beeper's 'Note to self' a single chat with one isSelf participant. Invented names and numbers.
const OWNER = { id: '@owner:wa.example', fullName: 'Sam Example', phoneNumber: '+1 555 0100', displayText: '+1 555 0100', isSelf: true };
const selfChats = [
  // 0: WhatsApp 'Message yourself': renamed.
  { id: fixtureChatId(0), accountID: 'wa', type: 'single', title: '+1 555 0100', participants: { hasMore: false, total: 2,
    items: [{ id: 'self-1', isSelf: true }, { id: '15550100@s.wa.example', phoneNumber: '+15550100', fullName: '+1 555 0100', isSelf: false }] } },
  // 1: a contact saved under a bare number: unchanged.
  { id: fixtureChatId(1), accountID: 'wa', type: 'single', title: '+1 555 0199', participants: { hasMore: false, total: 2,
    items: [{ id: 'self-1', isSelf: true }, { id: '15550199@s.wa.example', phoneNumber: '+15550199', isSelf: false }] } },
  // 2: Beeper's own 'Note to self': a name of its own, unchanged.
  { id: fixtureChatId(2), accountID: 'bp', type: 'single', title: 'Note to self', participants: { hasMore: false, total: 1,
    items: [{ id: '@sam:beeper.example', username: 'sam', fullName: 'Sam Example', isSelf: true }] } },
  // 3: a group with only the owner in it: not a self-chat.
  { id: fixtureChatId(3), accountID: 'wa', type: 'group', title: '+1 555 0100', participants: { hasMore: false, total: 1, items: [{ id: 'self-1', isSelf: true }] } },
  // 4: an incomplete participant list: not judged.
  { id: fixtureChatId(4), accountID: 'wa', type: 'single', title: '+1 555 0100', participants: { hasMore: true, total: 9, items: [{ id: 'self-1', isSelf: true }] } },
  // 5: a self-chat on another network, titled with the owner's handle: renamed.
  { id: fixtureChatId(5), accountID: 'sg', type: 'single', title: 'sam.01', participants: { hasMore: false, total: 1, items: [{ id: 'self-sg', isSelf: true }] } },
];
const selfAccounts = [{ accountID: 'wa', network: 'WhatsApp', user: OWNER },
  { accountID: 'bp', network: 'Beeper', user: { id: '@sam:beeper.example', fullName: 'Sam Example', username: 'sam', displayText: 'Sam Example', isSelf: true } },
  { accountID: 'sg', network: 'Signal', user: { id: 'sg-owner', username: 'sam.01', displayText: 'sam.01', isSelf: true } }];

test("The owner's own chat carries the owner's name (selfName); other chats, Note to self and groups do not (2026-12-02)", async t => {
  const request = await serve(t, { transport: async (url, options) => {
    if (options.method !== 'GET') return assert.fail(`Unexpected ${options.method} ${url.pathname}`);
    if (url.pathname === '/v1/accounts') return Response.json(selfAccounts);
    if (url.pathname === '/v1/chats') return Response.json({ hasMore: false, items: selfChats.map((chat, i) =>
      ({ ...chat, lastActivity: new Date(Date.UTC(2026, 11, 2, 10) - i * 60_000).toISOString() })) });
    return assert.fail(`Unexpected ${options.method} ${url.pathname}`);
  } });
  let list;
  for (let i = 0; i < 10 && !list?.items?.length; i++) list = (await request('/api/chat/list?page=0&size=10')).data;
  const byId = new Map(list.items.map(item => [item.id, item]));
  // The title as Beeper sent it stays; the name rides beside it. No participant data leaves the bridge.
  assert.deepEqual(selfChats.map(chat => byId.get(chat.id).selfName), ['Sam Example', undefined, undefined, undefined, undefined, 'sam.01']);
  assert.equal(byId.get(fixtureChatId(0)).title, '+1 555 0100');
  for (const item of list.items) assert.equal('people' in item || 'participants' in item, false);
});

test('selfChatName: the rule on Beeper shapes, and accountOwner keeps only identifiers', () => {
  const owner = accountOwner(OWNER);
  assert.deepEqual(owner, { id: '@owner:wa.example', fullName: 'Sam Example', displayText: '+1 555 0100', username: '', phone: '15550100' });
  const name = chat => selfChatName({ title: chat.title, people: selfFacts(chat) }, owner);
  assert.equal(name(selfChats[0]), 'Sam Example');
  assert.equal(name(selfChats[1]), undefined);
  assert.equal(name({ ...selfChats[0], title: '' }), 'Sam Example', 'an untitled self-chat');
  assert.equal(name({ ...selfChats[0], title: 'Sam Example' }), 'Sam Example', 'titled with the name already');
  assert.equal(name({ ...selfChats[0], title: 'Ideas' }), undefined, 'a self-chat the owner named keeps its name');
  // Matched by the owner's user id as well as by phone; a stranger in the list is never the owner.
  const byId = { type: 'single', title: '+1 555 0100', participants: { items: [{ id: 'x', isSelf: true }, { id: '@owner:wa.example', isSelf: false }] } };
  assert.equal(name(byId), 'Sam Example');
  const stranger = { ...selfChats[0], participants: { ...selfChats[0].participants, items: [...selfChats[0].participants.items, { id: 'z', phoneNumber: '+15550111' }] } };
  assert.equal(name(stranger), undefined);
  // No owner participant marked isSelf: not judged (Beeper always marks one in these chats).
  assert.equal(name({ ...selfChats[0], participants: { items: [{ id: 'y', phoneNumber: '+15550100' }] } }), undefined);
  // No name on the account: its display text.
  assert.equal(selfChatName({ title: '+1 555 0100', people: selfFacts(selfChats[0]) }, accountOwner({ ...OWNER, fullName: '' })), '+1 555 0100');
  assert.equal(selfChatName({ title: '+1 555 0100', people: selfFacts(selfChats[0]) }, null), undefined);
  assert.equal(accountOwner(null), null);
  assert.equal(accountOwner({ isSelf: true }), null);
  assert.equal(selfFacts(selfChats[3]), undefined);
  assert.equal(selfFacts(selfChats[4]), undefined);
});

test('The bridge reads only whole unread counts >= 0', () => {
  assert.deepEqual([3, 0, 12, '3', -2, 0.5, true, null, Number.MAX_SAFE_INTEGER + 1].map(unreadCount), [3, 0, 12, 0, 0, 0, 0, 0, 0]);
});

test('A cold list returns before the remaining Beeper snapshot and later serves cached rows', async t => {
  const fixture = createBeeperFixture();
  let release, reached;
  const blocked = new Promise(resolve => { release = resolve; });
  const secondPage = new Promise(resolve => { reached = resolve; });
  const transport = async (url, options) => {
    if (url.searchParams.get('cursor') === 'older') { reached(); await blocked; }
    return fixture.transport(url, options);
  };
  const request = await serve(t, { transport, coldWaitMs: 25 });
  const list = request('/api/chat/list');
  await secondPage;
  try {
    const partial = await list;
    assert.equal(partial.status, 200);
    assert.ok(partial.data.items.length <= 6);
    // Row 0 (2026-11-30): while Beeper's chat list is still paging, the total is the chats read so
    // far and not exact (the app shows '1-6 of many', never 6 as the whole list).
    assert.equal(partial.data.totalExact, false);
    const during = (await request('/api/chat/list')).data;
    assert.equal(during.items.length, 6);
    assert.deepEqual([during.total, during.totalExact], [6, false]);
  } finally { release(); }
  await new Promise(resolve => setImmediate(resolve));
  const done = (await request('/api/chat/list')).data;
  assert.equal(done.items.length, 8);
  assert.deepEqual([done.total, done.totalExact], [10, true]);
  // A network filter counts only its chats.
  const one = (await request('/api/chat/list?networks=NoSuchNetwork')).data;
  assert.deepEqual([one.items.length, one.total, one.totalExact], [0, 0, true]);
});

test('A sized Chat request waits for enough matching previews and returns before the full Beeper scan', async t => {
  let release, reachedTail;
  const tail = new Promise(resolve => { release = resolve; });
  const scanningTail = new Promise(resolve => { reachedTail = resolve; });
  const request = await serve(t, {
    coldWaitMs: 1000,
    transport: async url => {
      if (url.pathname === '/v1/accounts') return Response.json([
        { accountID: 'a', network: 'Signal' }, { accountID: 'b', network: 'WhatsApp' },
      ]);
      assert.equal(url.pathname, '/v1/chats');
      const start = Number(url.searchParams.get('cursor') ?? 0);
      if (start === 36) { reachedTail(); await tail; }
      return Response.json({ items: Array.from({ length: 12 }, (_, i) => {
        const index = start + i;
        const accountID = start === 0 ? 'b' : 'a';
        return { id: fixtureChatId(index), title: `Chat ${index}`, accountID,
          preview: { timestamp: new Date(100_000 - index * 1000).toISOString() } };
      }), hasMore: start < 36, oldestCursor: String(start + 12) });
    },
  });
  const route = '/api/chat/list?networks=Signal&size=22';
  let timer;
  try {
    const list = request(route);
    await scanningTail;
    const first = await Promise.race([list, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('the list still waits for the blocked Beeper page')), 500);
    })]);
    assert.deepEqual([first.data.items.length, first.data.total, first.data.totalExact, first.data.hasMore], [22, 24, false, true]);
  } finally {
    clearTimeout(timer);
    release();
  }
  const last = (await request(`${route}&page=1`)).data;
  assert.deepEqual([last.items.length, last.total, last.totalExact, last.hasMore], [14, 36, true, false]);
});

// Unread first (Eugene, 2026-12-02: "an option in the filter menu to sort by unread"): GET /api/chat/list
// ?sort=unread sorts before paging, so the pages, row 0's count and Filter by Network agree with the
// newest-first order; capabilities name the orders (an app hides the option on a bridge without them).
// Invented chats: 20 on two networks, every third one unread, a minute apart.
function sortFixture({ blockTail } = {}) {
  const chats = Array.from({ length: 20 }, (_, i) => ({ id: fixtureChatId(i), title: `Invented ${i}`,
    accountID: i % 2 ? 'b' : 'a', unreadCount: i % 3 === 2 ? 1 : 0,
    lastActivity: new Date(Date.UTC(2026, 11, 2, 10) - i * 60_000).toISOString() }));
  return async url => {
    if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'a', network: 'Signal' }, { accountID: 'b', network: 'WhatsApp' }]);
    assert.equal(url.pathname, '/v1/chats');
    if (url.searchParams.get('cursor') === 'older') {
      await blockTail?.();
      return Response.json({ items: chats.slice(10), hasMore: false });
    }
    return Response.json({ items: chats.slice(0, 10), hasMore: true, oldestCursor: 'older' });
  };
}
const ids = items => items.map(item => Number(item.id.match(/fixture-(\d+)/)[1]));

test('Unread first: the bridge sorts before paging; pages, counts and the network filter agree (2026-12-02)', async t => {
  const request = await serve(t, { transport: sortFixture() });
  const capabilities = (await request('/api/capabilities')).data;
  assert.deepEqual(capabilities.chatSort, ['recent', 'unread']);
  // Agent activity (2026-12-02): GET /api/threads rows carry Orca's times (bridge/activity.mjs).
  assert.deepEqual(capabilities.codingSort, ['recent', 'activity']);
  const recent = (await request('/api/chat/list?size=40')).data;
  assert.deepEqual(ids(recent.items), Array.from({ length: 20 }, (_, i) => i));
  // Unread (2, 5, 8, 11, 14, 17) newest first, then the read chats newest first; one order across pages.
  const expected = [2, 5, 8, 11, 14, 17, 0, 1, 3, 4, 6, 7, 9, 10, 12, 13, 15, 16, 18, 19];
  const pages = [];
  for (let page = 0; page < 4; page++) {
    const data = (await request(`/api/chat/list?sort=unread&size=5&page=${page}`)).data;
    pages.push(data);
    assert.equal(data.hasMore, page < 3, `page ${page}`);
  }
  assert.deepEqual(pages.flatMap(data => ids(data.items)), expected);
  // Row 0's count and the unread count do not depend on the order.
  for (const data of pages) assert.deepEqual([data.total, data.totalExact, data.unread, data.size], [20, true, 6, 5]);
  assert.deepEqual([recent.total, recent.unread], [20, 6]);
  // 'recent' is the order without the parameter.
  assert.deepEqual(ids((await request('/api/chat/list?sort=recent&size=40')).data.items), ids(recent.items));
  // Filter by Network first, then the order: WhatsApp = the odd chats; unread among them 5, 11, 17.
  const whatsapp = (await request('/api/chat/list?networks=WhatsApp&sort=unread&size=4')).data;
  assert.deepEqual(ids(whatsapp.items), [5, 11, 17, 1]);
  assert.deepEqual([whatsapp.total, whatsapp.unread, whatsapp.hasMore], [10, 3, true]);
  const next = (await request('/api/chat/list?networks=WhatsApp&sort=unread&size=4&page=1')).data;
  assert.deepEqual(ids(next.items), [3, 7, 9, 13]);
  // An unknown order is refused, not shown as some other order.
  for (const bad of ['Unread', 'oldest', '']) assert.equal((await request(`/api/chat/list?sort=${bad}`)).status, 400, bad);
});

test('Unread first during a cold scan: a page is returned only once it is final, else marked not exact', async t => {
  let release, reached;
  const tail = new Promise(resolve => { release = resolve; });
  const scanning = new Promise(resolve => { reached = resolve; });
  const request = await serve(t, { coldWaitMs: 150, transport: sortFixture({ blockTail: () => { reached(); return tail; } }) });
  try {
    // Newest first: the first 4 of the 10 chats read so far are final, so the page comes at once.
    const first = request('/api/chat/list?size=4');
    await scanning;
    const recent = (await first).data;
    assert.deepEqual([ids(recent.items), recent.totalExact, recent.hasMore], [[0, 1, 2, 3], false, true]);
    // Unread first: Beeper's first page holds 3 unread chats (2, 5, 8). A 2-row page needs 3 unread to be
    // known (its 2 rows and the next-page cue): answered at once and final.
    const two = (await request('/api/chat/list?sort=unread&size=2')).data;
    assert.deepEqual(ids(two.items), [2, 5]);
    // A 4-row page could still gain an older unread chat (11) from the tail: the bridge waits for the cold
    // wait, then answers with what it has, marked not exact, so the app reads the page again.
    const started = Date.now();
    const four = (await request('/api/chat/list?sort=unread&size=4')).data;
    assert.ok(Date.now() - started >= 100, 'waited for the tail');
    assert.deepEqual([ids(four.items), four.totalExact], [[2, 5, 8, 0], false]);
  } finally { release(); }
  await new Promise(resolve => setImmediate(resolve));
  const done = (await request('/api/chat/list?sort=unread&size=4')).data;
  assert.deepEqual([ids(done.items), done.total, done.totalExact], [[2, 5, 8, 11], 20, true]);
});

test('A Beeper disconnect after accepting a POST maps to a fixed error without replay', async t => {
  const fixture = createBeeperFixture();
  const request = await serve(t, { transport: async (...args) => {
    await fixture.transport(...args);
    throw new Error('Fixture transport disconnected');
  } });
  const result = await request('/api/chat/send', { method: 'POST', body: { chatId, text: 'Synthetic reply.' } });
  assert.deepEqual(result.data, { error: 'beeper-network' });
  assert.equal(result.status, 502);
  assert.equal(fixture.sends.length, 1);
});

// Read-state (2026-12-18): a chat marked read stays read in the next snapshot, even when Beeper still answers unread.
test('applyReadMark keeps a marked chat read for a load that began before the mark and inside the grace, not for a newer message', () => {
  const row = () => ({ id: 'c', date: 1000, unread: true, unreadCount: 2 });
  assert.deepEqual(applyReadMark(row(), undefined, 0), row());
  assert.equal(applyReadMark(row(), 5000, 4000, 5000 + READ_MARK_GRACE_MS * 10).unread, false, 'a load that began before the mark');
  assert.equal(applyReadMark(row(), 5000, 6000, 5000 + READ_MARK_GRACE_MS - 1).unread, false, 'inside the grace');
  assert.equal(applyReadMark(row(), 5000, 6000, 5000 + READ_MARK_GRACE_MS).unread, true, 'after the grace Beeper is believed');
  const newer = { ...row(), date: 5001 };
  assert.equal(applyReadMark(newer, 5000, 4000).unread, true, 'a message newer than the mark');
  assert.equal(applyReadMark(row(), 5000, 4000).unreadCount, 0);
});

test('A refresh after mark-read that still reports the chat unread does not bring it back; a new message does', async t => {
  let unread = 2, last = '2026-11-27T00:00:00Z';
  const request = await serve(t, { config: { refreshSeconds: 1 }, transport: async (url, options) => {
    if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'fixture', network: 'Signal' }]);
    if (url.pathname === '/v1/chats') return Response.json({ items: [{ id: chatId, title: 'Sample', accountID: 'fixture', unreadCount: unread, lastActivity: last }], hasMore: false });
    if (url.pathname === `/v1/chats/${encodeURIComponent(chatId)}/read`) return Response.json({ id: chatId });
    return assert.fail(`Unexpected ${options.method} ${url.pathname}`);
  } });
  const row = async () => (await request('/api/chat/list?networks=&page=0')).data.items[0];
  for (let i = 0; i < 10 && !(await row())?.unread; i++);
  assert.equal((await row()).unread, true);
  assert.deepEqual((await request('/api/chat/read', { method: 'POST', body: { chatId } })).data, { ok: true });
  await new Promise(resolve => setTimeout(resolve, 1200)); // the snapshot is due again; Beeper has not applied the receipt
  assert.equal((await row()).unread, false);
  assert.equal((await row()).unreadCount, 0);
  last = new Date(Date.now() + 60_000).toISOString(); // a message after the mark
  await new Promise(resolve => setTimeout(resolve, 1200));
  assert.equal((await row()).unread, true);
});
