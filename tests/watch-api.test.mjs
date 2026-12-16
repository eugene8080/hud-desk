import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { setImmediate, setTimeout as delay } from 'node:timers/promises';
import fs from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { validateChoice } from '../bridge/choices.mjs';
import { WATCH_REACTION_KEYS } from '../bridge/beeper.mjs';
import { executable } from '../bridge/platform.mjs';
import { createBridge } from '../bridge/server.mjs';
import { createWatch, handleWatch } from '../bridge/watch.mjs';
import { BRIDGE_VERSION } from '../bridge/version.mjs';
import { WatchError } from '../bridge/watch-audio.mjs';
import { watchKey } from '../bridge/watch-key.mjs';
import { clampCrop, PHOTO_BYTES, PHOTO_LINKS, PHOTO_PATH, SOURCE_CACHE_MS, watchPng } from '../bridge/watch-photo.mjs';
import { PUBLIC_IMAGE_RATE, readPublicImagesConfig } from '../bridge/watch-public-img.mjs';
import { pcmWav, whisperStartupEngine } from '../bridge/whisper.mjs';

const AT = 1_765_200_000_000;
const PAIR = 'fixture-pairing-token';
const HOST = 'watch.example.test';
const TITLE = '海'.repeat(50);
const MENU = {
  id: 'fixture-menu-a', question: '**Proceed?** ' + '海'.repeat(250),
  options: Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: '海'.repeat(65) })),
};
const nowIso = delta => new Date(AT + delta).toISOString();
const error = code => ({ ok: false, error: code });

async function serve(t, options = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'watch-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const keyFile = join(folder, 'watch-key.sha256');
  const keys = watchKey(keyFile);
  const key = options.noKey ? PAIR : await keys.replace();
  if (options.voice) await writeFile(join(folder, 'settings.json'), JSON.stringify({ voice: options.voice }));
  const writes = [], logs = [], audio = [];
  let time = AT, menu = MENU;
  const rows = Array.from({ length: 15 }, (_, i) => ({
    handle: 'session-' + i, title: TITLE,
    agent: ['claude', 'codex', 'cursor', 'hermes'][i % 4],
    lastOutputAt: AT - 1000 * i, ...(i === 14 && { needsYouAt: AT - 1000 }), state: i === 0 ? 'busy' : 'idle',
  }));
  const chats = Array.from({ length: 23 }, (_, i) => ({
    id: 'chat-' + i, title: TITLE, accountID: i === 0 ? 'signal' : 'wa',
    lastActivity: nowIso(-1000 * i), unreadCount: i === 22 ? 5 : 0, isMarkedUnread: i === 0,
    preview: { text: '<b>A preview</b> ' + '海'.repeat(90) },
  }));
  const messages = Array.from({ length: 15 }, (_, i) => ({
    id: 'msg-' + i, senderName: 'Avery ' + '海'.repeat(30), isSender: i === 14,
    timestamp: nowIso(i * 1000), type: 'TEXT', text: 'short text',
  }));
  messages[11].text = '海'.repeat(450);
  Object.assign(messages[12], {
    type: 'VOICE', text: '', attachments: [{ type: 'audio', transcription: { transcription: 'voice note ' + 'a'.repeat(1100), language: 'en' } }],
  });
  Object.assign(messages[13], { type: 'VOICE', text: '', attachments: [] });
  if (options.voiceNote) messages[13].attachments = [{ type: 'audio', srcURL: 'mxc://example.org/msg-13' }];
  Object.assign(messages[14], { type: 'IMAGE', text: '' });
  // options.photos: { '<message id>': <image bytes> } gives those messages an image attachment (caption kept). It is
  // read at each download, so a test can change a picture later; an empty Buffer makes the download fail.
  const assets = [];
  for (const id of Object.keys(options.photos ?? {})) {
    Object.assign(messages.find(message => message.id === id), {
      type: 'IMAGE', attachments: [{ type: 'img', mimeType: 'image/jpeg', srcURL: 'mxc://example.org/' + id }],
    });
  }
  if (options.longMessages) {
    for (const message of messages) Object.assign(message, { type: 'TEXT', text: '🦜'.repeat(500), attachments: [] });
  }
  const orca = {
    listThreads: async () => rows,
    readThread: async () => ({
      text: Array.from({ length: 14 }, (_, i) => `\u001b[31m**Line ${i}**\u001b[0m` + (i === 13 ? ' ' + '海'.repeat(100) : '')).join('\n'),
      menu,
    }),
    choose: async (h, id, v) => {
      validateChoice(menu, id, v);
      writes.push(['choice', h, id, v]);
      return { sent: menu.options.find(row => row.value === v).label };
    },
    sendToThread: async (...args) => writes.push(['coding', ...args]),
    ...options.orca,
  };
  const speech = {
    available: () => true,
    transcribe: async () => assert.fail('Unexpected fixture voice-note transcription'),
    async transcribePcm(pcm, lang, timing) {
      audio.push({ pcm, lang });
      timing.workerStart = lang === 'auto' ? 29 : 0;
      timing.inference = 13;
      return { text: lang === 'yue' ? '廣東話' : 'Detected speech', language: lang === 'auto' ? 'yue' : lang };
    },
    ...options.speech,
  };
  const server = createBridge({
    token: PAIR, privateHosts: [HOST], localAgentsConfig: false,
    watchConfig: options.watchConfig,
    beeperConfig: options.beeperConfig ?? {}, mailConfig: null, readerConfig: { enabled: false }, orcaClient: orca,
    localCloudOptions: { dir: folder, ...options.localCloud },
    beeperOptions: { speech, coldWaitMs: options.chatColdWaitMs, clientOptions: { readToken: async () => 'fixture-beeper-token', async transport(url, init) {
      if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'wa', network: 'WhatsApp' }, { accountID: 'signal', network: 'Signal' }]);
      if (url.pathname === '/v1/chats') return Response.json(options.chatList ? await options.chatList(url, chats) : { items: chats });
      if (url.pathname === '/v1/chats/chat-2/messages' && init.method === 'GET') return Response.json({ items: [...messages].reverse() });
      if (url.pathname === '/v1/chats/chat-2/messages' && init.method === 'POST') {
        const body = JSON.parse(init.body);
        if (Object.hasOwn(body, 'replyToMessageID')) {
          writes.push(['reply', url.pathname, body]);
          return options.chatWrite ? options.chatWrite('reply') : Response.json({ pendingMessageID: 'fixture-pending' });
        }
        writes.push(['chat', body]);
        return Response.json({ pendingMessageID: 'fixture-pending' });
      }
      if (url.pathname === '/v1/chats/chat-2/messages/%24fixture%3Aexample.test/reactions' && init.method === 'POST') {
        writes.push(['react', url.pathname, JSON.parse(init.body)]);
        return options.chatWrite ? options.chatWrite('react') : Response.json({ success: true });
      }
      if (url.pathname === '/v1/assets/serve' && init.method === 'GET') {
        const id = url.searchParams.get('url').replace('mxc://example.org/', '');
        assets.push(id);
        if (options.voiceNote && id === 'msg-13') return new Response(options.voiceNote);
        assert(Object.hasOwn(options.photos ?? {}, id), 'Unexpected fixture asset');
        return new Response(options.photos[id]);
      }
      if (url.pathname === '/v1/chats/chat-2/read' && init.method === 'POST') {
        writes.push(['read', JSON.parse(init.body)]);
        return Response.json({});
      }
      assert.fail(`Unexpected fixture request ${init.method} ${url.pathname}`);
    } } },
    watchOptions: { keyFile, now: () => time, log: line => logs.push(line),
      englishAvailable: async () => true, englishTranscribe: async pcm => {
        audio.push({ pcm, lang: 'en' });
        return { text: '**Invented speech**' };
      }, ...options.watch },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  await server.watchPublicImagesReady;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = (path, { bearer = key, host = HOST, method = 'GET', data, headers = {}, chunked = false, port } = {}) => {
    const body = Buffer.isBuffer(data) ? data : data === undefined ? null : Buffer.from(JSON.stringify(data));
    return new Promise((resolve, reject) => {
      const req = httpRequest({ hostname: '127.0.0.1', port: port ?? server.address().port, path, method, headers: {
        host, ...(bearer && { authorization: 'Bearer ' + bearer }),
        ...(body && { 'content-type': Buffer.isBuffer(data) ? 'application/octet-stream' : 'application/json' }),
        ...(body && !chunked && { 'content-length': body.length }), ...headers,
      } }, async res => {
        try {
          const parts = [];
          for await (const chunk of res) parts.push(chunk);
          const bytes = Buffer.concat(parts);
          const image = res.headers['content-type'] === 'image/jpeg';
          const head = method === 'HEAD';
          const response = !head && !image && bytes.length ? JSON.parse(bytes) : null;
          const inline = method === 'POST' && path === '/api/watch/chat/photo' && typeof response?.png === 'string';
          if (!head) assert(bytes.length <= (path === '/api/watch/summary' ? 160 : image ? PHOTO_BYTES : inline ? 33_024 : 8192));
          resolve({ status: res.statusCode, data: response, body: bytes,
            bytes: bytes.length, headers: res.headers });
        } catch (error) { reject(error); }
      });
      req.on('error', reject);
      if (chunked) { req.write(body.subarray(0, 16)); req.write(body.subarray(16)); req.end(); }
      else req.end(body);
    });
  };
  const get = (route, opts) => request('/api/watch/' + route, opts);
  const post = (route, data, opts) => get(route, { method: 'POST', data, ...opts });
  return {
    get, post, request, keys, key, keyFile, logs, writes, audio, assets, server,
    closeMenu() { menu = null; }, advance(ms) { time += ms; },
  };
}

test('watch key stores only a hash and rotation and revocation take effect on a running bridge', async t => {
  const { get, request, key, keyFile, keys, logs } = await serve(t, { watch: { ffmpeg: () => 'fixture-decoder' } });
  assert.deepEqual((await get('hello')).data, {
    ok: true, v: 1, bridge: BRIDGE_VERSION, coding: true, chat: true, chatReply: true, chatReact: true,
    publicPhotos: false, inlinePhotos: true, voiceNotes: true, transcribe: true, langs: ['en', 'yue', 'auto'],
  });
  assert.equal((await get('hello', { bearer: PAIR })).status, 200);
  assert.equal((await get('hello', { bearer: '' })).status, 401);
  assert.deepEqual((await get('hello', { bearer: 'bad-token' })).data, error('unauthorized'));
  for (const path of ['/api/threads', '/api/mail/threads', '/api/chat/list', '/api/reader/list']) {
    const refused = await request(path);
    assert.equal(refused.status, 401);
    assert.deepEqual(refused.data, (await request(path, { bearer: 'bad-token' })).data);
  }
  assert.equal((await readFile(keyFile, 'utf8')).trim(), createHash('sha256').update(key).digest('hex'));
  assert.equal(await keys.status(), true);
  const replacement = await keys.replace();
  assert.equal((await get('hello')).status, 401);
  assert.equal((await get('hello', { bearer: replacement })).status, 200);
  await keys.revoke();
  assert.equal(await keys.status(), false);
  assert.equal((await get('hello', { bearer: replacement })).status, 401);
  assert(!logs.join('\n').includes(key));
  assert(!logs.join('\n').includes(replacement));
});

test('watch gate applies to preflights and unknown routes and rejects forwarded public requests', async t => {
  const { get, logs } = await serve(t, { watch: { ffmpeg: () => null } });
  const hello = (await get('hello')).data;
  assert.deepEqual(hello.langs, []);
  assert.equal(hello.inlinePhotos, false);
  assert.equal(hello.voiceNotes, true);
  for (const method of ['GET', 'OPTIONS']) {
    for (const opts of [{ host: 'public.example.test' }, { headers: { 'cf-ray': '' } }]) {
      const response = await get('hello', { method, bearer: method === 'OPTIONS' ? '' : PAIR, ...opts });
      assert.equal(response.status, 403);
      assert.deepEqual(response.data, error('private-route'));
    }
  }
  assert.equal((await get('hello', { method: 'OPTIONS', bearer: '' })).status, 204);
  const unknown = await get('sensitive-path?secret=value');
  assert.deepEqual(unknown.data, error('not-found'));
  assert(!logs.join('\n').includes('sensitive-path'));
  assert(logs.every(line => /^\[watch\] \/api\/watch\/\S+ \d{3} count=\d+ \d+ms$/.test(line)));
});

test('hello separates Beeper voice-note transcription from watch dictation', async t => {
  const { get } = await serve(t, {
    speech: { available: () => false }, watch: { ffmpeg: () => 'fixture-ffmpeg' },
  });
  const hello = (await get('hello')).data;
  assert.deepEqual(hello.langs, ['en']);
  assert.equal(hello.transcribe, true);
  assert.equal(hello.voiceNotes, false);
  assert.equal(hello.inlinePhotos, true);
});

test('authorized watch use warms speech in the background, excluding public photo links', { timeout: 5000 }, async t => {
  const entered = Promise.withResolvers();
  const warming = Promise.withResolvers();
  let warmCalls = 0;
  t.after(() => warming.resolve());
  const { get } = await serve(t, {
    noKey: true, watch: { ffmpeg: () => null },
    speech: { warmForWatch() { warmCalls++; entered.resolve(); return warming.promise; } },
  });
  assert.equal((await get('hello', { bearer: '' })).status, 401);
  assert.equal((await get('hello', { host: 'public.example.test' })).status, 403);
  assert.equal((await get('hello', { method: 'OPTIONS' })).status, 204);
  assert.equal((await get('img/fixture-photo-token')).status, 404);
  await setImmediate();
  assert.equal(warmCalls, 0);
  // This response arrives while model loading is still held by the fixture.
  assert.equal((await get('hello')).status, 200);
  await entered.promise;
  assert.equal(warmCalls, 1);
});

test('bridge listen enables residency when a watch key is configured', { timeout: 5000 }, async t => {
  const resident = Promise.withResolvers();
  await serve(t, { speech: {
    warmForWatch() { assert.fail('Startup should use the resident policy'); },
    setWatchResident: resident.resolve,
  } });
  assert.equal(await resident.promise, true);
});

test('bridge enables default watch speech residency on key setup and disables it on revocation',
  { timeout: 5000 }, async t => {
    // Deliver the key-file notifications explicitly instead of waiting for a stat poll.
    const watchKeyFile = t.mock.method(fs, 'watchFile', () => {});
    syncBuiltinESMExports();
    t.after(() => {
      watchKeyFile.mock.restore();
      syncBuiltinESMExports();
    });
    const initial = Promise.withResolvers();
    const changes = [];
    const warmForWatch = t.mock.fn();
    const { keys, keyFile } = await serve(t, { noKey: true, speech: {
      warmForWatch,
      setWatchResident(enabled) {
        changes.push(enabled);
        initial.resolve();
      },
    } });
    await initial.promise;
    assert.deepEqual(changes, [false]);
    assert.equal(watchKeyFile.mock.callCount(), 1);
    const [watchedPath, , refresh] = watchKeyFile.mock.calls[0].arguments;
    assert.equal(watchedPath, keyFile);
    await keys.replace();
    await refresh();
    assert.deepEqual(changes, [false, true]);
    await keys.revoke();
    await refresh();
    assert.deepEqual(changes, [false, true, false]);
    assert.equal(warmForWatch.mock.callCount(), 0);
  });

test('bridge with watch.speechResident false still warms speech on listen with a key',
  { timeout: 5000 }, async t => {
    const warmed = Promise.withResolvers();
    await serve(t, { watchConfig: { speechResident: false }, speech: {
      warmForWatch: warmed.resolve,
      setWatchResident() { assert.fail('Resident mode is disabled'); },
    } });
    await warmed.promise;
  });

test('watch coding thread logs only numeric timing fields and records an older-page cache hit', async t => {
  const { get, logs } = await serve(t, { orca: {
    watchThreadRevision: async () => 'fixture-revision',
    readHistory: async () => ({ text: '' }),
  } });
  const latest = await get('coding/thread?h=session-0&n=2');
  assert.equal(latest.status, 200);
  assert.equal((await get('coding/thread?h=session-0&before=' + latest.data.older)).status, 200);
  assert.match(logs[0], /^\[watch\] \/api\/watch\/coding\/thread 200 count=2 \d+ms list=\d+ms thread=\d+ms history=\d+ms build=\d+ms revision=\d+ms cache=0$/);
  assert.match(logs[1], /^\[watch\] \/api\/watch\/coding\/thread 200 count=\d+ \d+ms list=0ms thread=0ms history=0ms build=\d+ms revision=\d+ms cache=1$/);
});

test('coding projects attention order, sanitized history and menu choices, and guards all writes', async t => {
  const { get, post, closeMenu, writes } = await serve(t);
  const { items } = (await get('coding')).data;
  assert.equal(items.length, 12);
  assert.deepEqual(items[0], { h: 'session-14', t: '海'.repeat(39) + '…', a: 'cursor', s: 'ask', age: 14 });
  assert.deepEqual(items[1], { h: 'session-0', t: '海'.repeat(39) + '…', a: 'claude', s: 'work', age: 0 });
  assert.equal(items[4].a, 'other');
  const h = 'session-0';
  const thread = (await get('coding/thread?h=' + h)).data;
  assert.deepEqual(Object.keys(thread), ['h', 't', 's', 'lines', 'who', 'join', 'older', 'menu', 'replies']);
  assert.equal(thread.who.length, thread.lines.length);
  assert.equal(thread.join.length, thread.lines.length);
  assert.equal(thread.s, 'ask');
  assert.equal(thread.lines.length, 12);
  // Default fixture: 14 source lines; the last wraps at the space then hard-splits the rest.
  assert.equal(thread.lines[0], 'Line 4');
  assert.equal(typeof thread.older, 'string');
  assert(thread.lines.every(line => Array.from(line).length <= 80));
  assert(!thread.lines.at(-1).endsWith('…'));
  assert(thread.lines.some(line => /^海+$/u.test(line)));
  assert.equal(thread.menu.q.length, 200);
  assert(thread.menu.q.startsWith('Proceed?'));
  assert.equal(thread.menu.opts.length, 9);
  assert.deepEqual(thread.menu.opts.map(option => option.v), ['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  assert.equal(thread.menu.opts[0].label, '海'.repeat(59) + '…');
  const changed = await post('coding/choice', { h, menuId: 'old-menu', v: '1' });
  assert.equal(changed.status, 409);
  assert.deepEqual(changed.data, error('menu-changed'));
  for (const [route, data] of [['coding/reply', { h, i: 0 }], ['coding/say', { h, text: 'Test only' }]]) {
    const refused = await post(route, data);
    assert.equal(refused.status, 409);
    assert.deepEqual(refused.data, error('menu-open'));
  }
  assert.deepEqual(writes, []);
  assert.deepEqual((await post('coding/choice', { h, menuId: MENU.id, v: '1' })).data, { ok: true, sent: thread.menu.opts[0].label });
  closeMenu();
  assert.equal((await get('coding/thread?h=' + h)).data.menu, null);
  assert.deepEqual((await post('coding/reply', { h, i: 0 })).data, { ok: true, sent: thread.replies[0] });
  assert.deepEqual((await post('coding/say', { h, text: 'Fixture' })).data, { ok: true });
  assert.deepEqual(writes, [['choice', h, MENU.id, '1'], ['coding', h, thread.replies[0], true], ['coding', h, 'Fixture', true]]);
  assert.equal((await post('coding/say', { h, text: 'a'.repeat(2001) })).status, 400);
  assert.equal((await post('coding/reply', { h, i: -1 })).status, 400);
  assert.equal((await post('coding/say', { h, text: 'a'.repeat(8192) }, { chunked: true })).status, 413);
});

test('watch preserves a choice conflict reported by the final Orca check', async t => {
  const { post } = await serve(t, { orca: { async choose(_h, id, v) { validateChoice(null, id, v); } } });
  const response = await post('coding/choice', { h: 'session-0', menuId: MENU.id, v: '1' });
  assert.equal(response.status, 409);
  assert.deepEqual(response.data, error('menu-changed'));
});

test('watch keeps a terminal menu actionable when screen text is suppressed', async t => {
  const { get } = await serve(t, { orca: {
    readThread: async () => ({ text: '', menu: MENU }),
    readHistory: async () => ({ text: 'Recent conversation' }),
  } });
  const { lines, menu } = (await get('coding/thread?h=session-0')).data;
  assert.deepEqual(lines, ['Recent conversation']);
  assert.equal(menu.id, MENU.id);
});

test('watch coding thread wraps long lines, honors n, and pages with a stable older cursor', async t => {
  const words = [];
  for (let i = 0; ; i++) {
    const word = 'w' + i;
    const trial = words.length ? words.join(' ') + ' ' + word : word;
    if (trial.length > 300) break;
    words.push(word);
  }
  const pad = 300 - words.join(' ').length - 1;
  if (pad > 0) words.push('z'.repeat(pad));
  const longLine = words.join(' ');
  assert.equal(longLine.length, 300);
  const many = Array.from({ length: 50 }, (_, i) => 'Row ' + String(i).padStart(2, '0'));
  let text = 'Lead-in\n' + longLine + '\nTrailer';
  const { get } = await serve(t, { orca: {
    readThread: async () => ({ text, menu: MENU }),
    readHistory: async () => ({ text }),
  } });

  const longPage = (await get('coding/thread?h=session-0&n=40')).data;
  const joined = longPage.lines.join(' ');
  for (const word of words) assert(joined.includes(word), 'missing ' + word);
  assert(longPage.lines.every(line => Array.from(line).length <= 80));
  assert(longPage.lines.length >= 4);
  assert.equal(longPage.menu.id, MENU.id);

  text = many.join('\n');
  assert.equal((await get('coding/thread?h=session-0&n=1')).data.lines.length, 1);
  assert.equal((await get('coding/thread?h=session-0&n=40')).data.lines.length, 40);
  for (const n of ['0', '41', 'abc', '1.5', '']) {
    const bad = await get('coding/thread?h=session-0&n=' + n);
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.data, error('bad-request'));
  }
  assert.equal((await get('coding/thread?h=session-0')).data.lines.length, 12);

  const seen = [];
  let page = (await get('coding/thread?h=session-0&n=12')).data;
  assert.deepEqual(page.lines, many.slice(38));
  seen.push(...page.lines);
  while (page.older) {
    const next = await get('coding/thread?h=session-0&n=12&before=' + encodeURIComponent(page.older));
    assert.equal(next.status, 200);
    page = next.data;
    assert.equal(page.menu.id, MENU.id);
    seen.unshift(...page.lines);
  }
  assert.deepEqual(seen, many);
  assert.equal(page.older, null);
  assert.equal(page.lines[0], 'Row 00');

  const newest = (await get('coding/thread?h=session-0&n=10')).data;
  const olderCursor = newest.older;
  const beforeAppend = (await get('coding/thread?h=session-0&n=5&before=' + encodeURIComponent(olderCursor))).data;
  text = many.join('\n') + '\nRow 50\nRow 51';
  const afterAppend = (await get('coding/thread?h=session-0&n=5&before=' + encodeURIComponent(olderCursor))).data;
  assert.deepEqual(afterAppend.lines, beforeAppend.lines);
  assert.equal(afterAppend.older, beforeAppend.older);

  text = 'Cleared session output';
  const expired = await get('coding/thread?h=session-0&n=5&before=' + encodeURIComponent(olderCursor));
  assert.equal(expired.status, 409);
  assert.deepEqual(expired.data, error('cursor-expired'));

  for (const cursor of ['not-a-cursor', 'eyJ2IjoxfQ', Buffer.from('{"v":2,"o":0,"s":0,"f":"deadbeef"}').toString('base64url')]) {
    const bad = await get('coding/thread?h=session-0&before=' + encodeURIComponent(cursor));
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.data, error('bad-request'));
  }

  text = Array.from({ length: 40 }, () => 'x'.repeat(80)).join('\n');
  const heavy = await get('coding/thread?h=session-0&n=40');
  assert.equal(heavy.status, 200);
  assert(heavy.bytes <= 8192);
  assert(heavy.data.lines.length <= 40);
  assert.equal(heavy.data.menu.id, MENU.id);
});

test('watch coding thread pages from screen text into longer saved history', async t => {
  const historyLines = Array.from({ length: 30 }, (_, i) => 'Hist ' + String(i).padStart(2, '0'));
  const screenLines = historyLines.slice(20);
  const { get } = await serve(t, { orca: {
    readThread: async () => ({ text: screenLines.join('\n'), menu: null }),
    readHistory: async () => ({ text: historyLines.join('\n') }),
  } });
  const newest = (await get('coding/thread?h=session-0&n=5')).data;
  assert.deepEqual(newest.lines, historyLines.slice(25));
  assert.equal(typeof newest.older, 'string');
  const seen = [...newest.lines];
  let page = newest;
  while (page.older) {
    page = (await get('coding/thread?h=session-0&n=5&before=' + encodeURIComponent(page.older))).data;
    seen.unshift(...page.lines);
  }
  assert.deepEqual(seen, historyLines);
  assert.equal(page.older, null);
});

test('watch chat list, message page, transcription and writes use bounded fixture data', async t => {
  const { get, post, writes, logs } = await serve(t);
  const all = (await get('chats')).data.items;
  assert.equal(all.length, 20);
  assert.equal(all[0].id, 'chat-0');
  assert.equal(all[0].unread, 1);
  assert.equal(all[1].id, 'chat-22');
  const { items } = (await get('chats?net=whatsapp')).data;
  assert.equal(items.length, 20);
  assert(items.every(row => row.net === 'whatsapp'));
  assert.deepEqual(items[0], {
    id: 'chat-22', name: '海'.repeat(31) + '…', net: 'whatsapp',
    unread: 5, last: 'A preview ' + '海'.repeat(69) + '…', at: AT / 1000 - 22,
  });
  const id = 'chat-2';
  const { msgs, name, chatReply, chatReact } = (await get('chat?id=' + id)).data;
  assert.equal(chatReply, true);
  assert.equal(chatReact, true);
  assert.equal(name, '海'.repeat(31) + '…');
  assert.equal(msgs.length, 12);
  assert.deepEqual(msgs.map(row => row.id), Array.from({ length: 12 }, (_, i) => 'msg-' + (i + 3)));
  assert.equal(msgs[8].text, '海'.repeat(399) + '…');
  assert.equal(msgs[9].voice, true);
  assert(msgs[9].text.startsWith('voice note'));
  assert.equal(msgs[10].voice, true);
  assert.equal(msgs[10].text, null);
  assert.deepEqual(msgs[11], { id: 'msg-14', me: true, from: 'Avery ' + '海'.repeat(17) + '…', text: '[photo]', voice: false, at: AT / 1000 + 14 });
  const cached = await post('chat/transcribe', { id, msg: 'msg-12' });
  assert.equal(cached.status, 200);
  assert.deepEqual(cached.data, { text: 'voice note ' + 'a'.repeat(988) + '…' });
  assert.deepEqual((await post('chat/send', { id, text: 'Fixture message' })).data, { ok: true });
  assert.deepEqual((await post('chat/read', { id })).data, { ok: true });
  assert.deepEqual(writes, [['chat', { text: 'Fixture message' }], ['read', {}]]);
  assert(!logs.join('\n').includes('Fixture message'));
  assert(!logs.join('\n').includes('voice note'));
  assert(!logs.join('\n').includes('海'));
});

test('watch quotes the selected message and sends only the offered reactions', async t => {
  const { post, writes, logs } = await serve(t);
  const target = { id: 'chat-2', msg: '$fixture:example.test' };
  const text = 'Private fixture reply 😀';
  const keys = ['👍', '🙏', '🙂', '😄', '😂', '😉', '😞', '😢', '👆', '❤️', '✅'];
  assert.deepEqual(WATCH_REACTION_KEYS, keys);
  const reply = { ...target, text: `  ${text}  ` };
  assert.equal((await post('chat/reply', reply, { bearer: '' })).status, 401);
  assert.equal((await post('chat/react', { ...target, key: keys[0] }, { host: 'public.example.test' })).status, 403);
  for (const [route, input] of [
    ['reply', { ...reply, id: 'chat/2' }],
    ['reply', { ...reply, msg: '' }],
    ['reply', { ...reply, msg: 'bad msg' }],
    ['reply', { ...reply, text: ' ' }],
    ['reply', { ...reply, text: '😀'.repeat(1001) }],
    ['reply', { ...reply, extra: true }],
    ['react', { ...target, msg: '..', key: keys[0] }],
    ['react', { ...target, key: '😭' }],
    ['react', { ...target, key: '👍🏽' }],
    ['react', { ...target, key: '👆️' }],
    ['react', { ...target, key: '❤' }],
    ['react', { ...target, key: ['👍'] }],
    ['react', { ...target, extra: true }],
  ]) {
    const result = await post(`chat/${route}`, input);
    assert.equal(result.status, 400);
    assert.deepEqual(result.data, error('bad-request'));
  }
  assert.deepEqual(writes, []);
  assert.deepEqual((await post('chat/reply', reply)).data, { ok: true });
  for (const key of keys) assert.deepEqual((await post('chat/react', { ...target, key })).data, { ok: true });
  assert.deepEqual(writes, [
    ['reply', '/v1/chats/chat-2/messages', { text, replyToMessageID: target.msg }],
    ...keys.map(reactionKey => ['react', '/v1/chats/chat-2/messages/%24fixture%3Aexample.test/reactions', { reactionKey }]),
  ]);
  for (const privateValue of [text, target.id, target.msg, ...keys]) assert(!logs.join('\n').includes(privateValue));
});

test('watch reply and react refuse read-only chats and report uncertain writes without replay', async t => {
  let readOnly = false;
  let answer = () => { throw new Error('fixture transport error with private data'); };
  const { get, post, writes, logs } = await serve(t, {
    chatList: (_url, chats) => ({ items: chats.map(row => ({ ...row, isReadOnly: readOnly })) }),
    chatWrite: () => answer(),
  });
  const target = { id: 'chat-2', msg: '$fixture:example.test' };
  const reply = () => post('chat/reply', { ...target, text: 'Private fixture reply' });
  const react = () => post('chat/react', { ...target, key: '👍' });
  for (const fixture of [answer, () => new Response('private payload'), () => Response.json({ success: false }),
    () => Response.json({ private: 'private response' }, { status: 502 })]) {
    answer = fixture;
    const count = writes.length;
    for (const send of [reply, react]) {
      const response = await send();
      assert.equal(response.status, 502);
      assert.deepEqual(response.data, error('send-uncertain'));
    }
    assert.equal(writes.length, count + 2);
  }
  assert(logs.includes('[watch] /api/watch/chat/reply 502 error=send-uncertain reason=send-uncertain'));
  assert(logs.includes('[watch] /api/watch/chat/react 502 error=send-uncertain reason=send-uncertain'));
  assert(!logs.join('\n').toLowerCase().includes('private'));
  readOnly = true;
  assert.equal((await get('chats')).status, 200);
  const count = writes.length;
  for (const send of [reply, react]) {
    const response = await send();
    assert.equal(response.status, 409);
    assert.deepEqual(response.data, error('chat-read-only'));
  }
  assert.equal(writes.length, count);
});

test('watch reply and react capabilities are false without a Beeper module', async t => {
  const { get, post, writes } = await serve(t, { beeperConfig: false });
  const hello = (await get('hello')).data;
  assert.equal(hello.chatReply, false);
  assert.equal(hello.chatReact, false);
  const target = { id: 'chat-2', msg: '$fixture:example.test' };
  for (const [route, input] of [['reply', { ...target, text: 'Fixture reply' }], ['react', { ...target, key: '👍' }]]) {
    const response = await post(`chat/${route}`, input);
    assert.equal(response.status, 503);
    assert.deepEqual(response.data, error('chat-unavailable'));
  }
  assert.deepEqual(writes, []);
});

test('watch chat detail omits each unsupported write capability', async () => {
  const reply = async () => ({ ok: true });
  const watch = createWatch({ chat: { watchReply: reply, routes: {
    'GET /api/chat/messages': async () => ({ messages: [], title: 'Fixture' }),
  } } });
  const detail = await watch['GET /api/watch/chat'](new URLSearchParams({ id: 'chat-2' }));
  assert.deepEqual(detail, { id: 'chat-2', name: 'Fixture', msgs: [], chatReply: true });
});

test('watch puts pinned chats from all Beeper pages first, after network filtering and before the cap', async t => {
  const cursors = [];
  const { get, request } = await serve(t, { chatList: async (url, chats) => {
    const cursor = url.searchParams.get('cursor');
    cursors.push(cursor);
    if (cursor === 'older') {
      assert.equal(url.searchParams.get('direction'), 'before');
      // The first page already contains more than 20 unread chats.
      await delay(40);
      return { items: [
        { id: 'older-pin', accountID: 'wa', lastActivity: nowIso(-24_000), unreadCount: 1, isPinned: true },
        { id: 'signal-pin', accountID: 'signal', lastActivity: nowIso(-25_000), isPinned: true },
      ], hasMore: false };
    }
    assert.equal(cursor, null);
    return { items: chats.map((row, i) => ({ ...row, accountID: 'wa', unreadCount: i === 0 ? 0 : 1,
      isMarkedUnread: false, isPinned: i === 0 ? true : i === 1 ? 'true' : false })), hasMore: true, oldestCursor: 'older' };
  } });
  const response = await get('chats');
  assert.equal(response.status, 200);
  const { items } = response.data;
  assert.deepEqual(cursors, [null, 'older']);
  assert.deepEqual(items.map(row => row.id), ['older-pin', 'chat-0', 'signal-pin',
    ...Array.from({ length: 17 }, (_, i) => 'chat-' + (i + 1))]);
  assert(items.slice(0, 3).every(row => row.pinned === true));
  assert(items.slice(3).every(row => !Object.hasOwn(row, 'pinned')));

  const filtered = (await get('chats?net=WhAtSaPp')).data.items;
  assert.deepEqual(filtered.map(row => row.id), ['older-pin', 'chat-0',
    ...Array.from({ length: 18 }, (_, i) => 'chat-' + (i + 1))]);
  assert(filtered.every(row => row.net === 'whatsapp'));

  const app = await request('/api/chat/list?sort=unread&size=20', { bearer: PAIR });
  assert.equal(app.status, 200);
  assert.deepEqual(app.data.items.map(row => row.id), Array.from({ length: 20 }, (_, i) => 'chat-' + (i + 1)));
  assert(app.data.items.every(row => !Object.hasOwn(row, 'pinned')));
});

test('watch does not serve an unfinished Beeper chat scan when its wait expires', async t => {
  const older = Promise.withResolvers();
  t.after(older.resolve);
  const { get } = await serve(t, { chatColdWaitMs: 100, chatList: async (url, chats) => {
    if (url.searchParams.get('cursor') === 'older') {
      await older.promise;
      return { items: [{ id: 'older-pin', accountID: 'wa', lastActivity: nowIso(-24_000), isPinned: true }], hasMore: false };
    }
    return { items: chats, hasMore: true, oldestCursor: 'older' };
  } });
  const first = await get('chats');
  assert.equal(first.status, 503);
  assert.deepEqual(first.data, error('beeper-stale'));
  older.resolve();
  const retry = await get('chats');
  assert.equal(retry.status, 200);
  assert.equal(retry.data.items[0].id, 'older-pin');
  assert.equal(retry.data.items[0].pinned, true);
});

for (const firstClient of ['watch', 'phone']) {
  test(`watch reports the voice-note FunASR engine when ${firstClient} populates the cache`, async t => {
    const voiceNote = Buffer.from('fixture voice-note bytes');
    const { post, request, assets } = await serve(t, { voiceNote, speech: {
      async transcribe(loadAudio) {
        assert.deepEqual(await loadAudio(), voiceNote);
        return { text: 'Fixture voice note', language: 'en' };
      },
    } });
    const id = 'chat-2', msg = 'msg-13';
    const fromWatch = async () => {
      const response = await post('chat/transcribe', { id, msg });
      assert.equal(response.status, 200);
      assert.deepEqual(response.data, { text: 'Fixture voice note', engine: 'FunASR' });
    };
    if (firstClient === 'watch') await fromWatch();
    const phone = await request('/api/chat/transcribe', { method: 'POST', bearer: PAIR, data: { chatId: id, messageId: msg } });
    assert.equal(phone.status, 200);
    assert.deepEqual(phone.data, { text: 'Fixture voice note', language: 'en' });
    await fromWatch();
    assert.deepEqual(assets, [msg]);
  });
}

test('watch refreshes summary after 30 seconds and bounds a hung refresh', async () => {
  // The live bridge passes no summaryWaitMs, so its race still waits SUMMARY_WAIT (2,700 ms).
  // This call injects a short wait. The hung refresh is never resolved until after the answers,
  // so a pass means the race returned on that wait and did not follow the hung promise.
  const summaryWaitMs = 20;
  let time = AT, calls = 0, hang = false, settled = false;
  let releaseHang = () => {};
  const hung = new Promise(resolve => { releaseHang = resolve; });
  hung.then(() => { settled = true; });
  const watch = createWatch({
    coding: {},
    async summaryThreads() {
      calls++;
      if (hang) return await hung;
      return [{ state: 'busy' }, { needsYouAt: AT }];
    },
    chat: { watchUnread: () => 2 },
    now: () => time,
    summaryWaitMs,
  });
  const summary = () => watch['GET /api/watch/summary']();
  assert.deepEqual(await summary(), { v: 1, ask: 1, work: 1, unread: 2, at: AT / 1000 });
  const initialCalls = calls;
  hang = true;
  time += 29_999;
  assert.equal((await summary()).at, AT / 1000);
  assert.equal(calls, initialCalls);
  time += 1;
  const answers = await Promise.all([summary(), summary()]);
  assert.equal(settled, false);
  assert.equal(calls, initialCalls + 1);
  assert.deepEqual(answers, [
    { v: 1, ask: 0, work: 0, unread: 0, at: 0, stale: true },
    { v: 1, ask: 0, work: 0, unread: 0, at: 0, stale: true },
  ]);
  releaseHang();
});

test('watch summary over HTTP returns the live counts and reuses them for 30 seconds', async t => {
  let calls = 0;
  const { get, advance } = await serve(t, { orca: { async listThreads() {
    calls++;
    return [{ state: 'busy' }, { needsYouAt: AT }];
  } } });
  const first = await get('summary');
  assert.equal(first.status, 200);
  assert.deepEqual(first.data, { v: 1, ask: 1, work: 1, unread: 2, at: AT / 1000 });
  assert.ok(first.bytes <= 160);
  const initialCalls = calls;
  advance(29_999);
  const second = await get('summary');
  assert.equal(second.status, 200);
  assert.deepEqual(second.data, first.data);
  assert.equal(calls, initialCalls);
});

test('watch clips multibyte data to the JSON byte budget without changing message IDs', async t => {
  const { get } = await serve(t, { longMessages: true });
  const response = await get('chat?id=chat-2');
  assert.equal(response.status, 200);
  assert(response.bytes <= 8192);
  assert.deepEqual(response.data.msgs.map(row => row.id), Array.from({ length: 12 }, (_, i) => 'msg-' + (i + 3)));
  assert(response.data.msgs.every(row => /^🦜+…$/u.test(row.text)));
});

const ffmpeg = process.env.WATCH_TEST_FFMPEG || executable('ffmpeg');
function tone(format, seconds, codec = format === 'ogg' ? 'libopus' : 'pcm_s16le') {
  const result = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=16000',
    '-t', String(seconds), '-c:a', codec, '-f', format === 'wav' ? 's16le' : format, 'pipe:1'], { windowsHide: true });
  assert.equal(result.status, 0, result.stderr?.toString());
  return format === 'wav' ? pcmWav(result.stdout) : result.stdout;
}

test('watch audio rejects unsupported languages, junk, and fixed or chunked oversize bodies', async t => {
  const { post, audio } = await serve(t, { watch: { ffmpeg: () => null } });
  const junk = Buffer.from('not audio');
  const language = await post('transcribe?lang=ja&fmt=wav', junk);
  assert.deepEqual(language.data, { ...error('lang-unsupported'), bytes: junk.length });
  assert.equal(language.status, 400);
  for (const fmt of ['ogg', 'wav', 'mp3']) {
    const response = await post('transcribe?lang=en&fmt=' + fmt, junk);
    assert.equal(response.status, 415);
    assert.deepEqual(response.data, { ...error('bad-audio'), bytes: junk.length });
  }
  for (const chunked of [false, true]) {
    const response = await post('transcribe?fmt=wav', Buffer.alloc(1024 * 1024 + 1), { chunked });
    assert.equal(response.status, 413);
    assert.deepEqual(response.data, { ...error('too-large'), ...(!chunked && { bytes: 1024 * 1024 + 1 }) });
  }
  assert.deepEqual(audio, []);
});

test('watch bridge routes audio parts through watch authentication and the private-host gate', async t => {
  const { post } = await serve(t);
  const route = 'transcribe/part?upload=fixture-upload&part=0';
  const body = Buffer.from('fixture-audio');
  assert.equal((await post(route, body, { bearer: null })).status, 401);
  assert.equal((await post(route, body, { host: 'public.example.test' })).status, 403);
  assert.deepEqual((await post(route, body)).data, { ok: true, bytes: body.length });
});

test('watch decodes Ogg Opus and PCM WAV and dispatches English, Cantonese and auto to their engines',
  { skip: !ffmpeg && 'ffmpeg unavailable' }, async t => {
    const { post, audio, logs } = await serve(t, { watch: { ffmpeg: () => ffmpeg } });
    const ogg = tone('ogg', 0.5), wav = tone('wav', 0.5);
    for (const [fmt, input, lang, detected, text] of [
      ['ogg', ogg, 'en', 'en', 'Invented speech'], ['wav', wav, 'en', 'en', 'Invented speech'],
      ['ogg', ogg, 'yue', 'yue', '廣東話'], ['wav', wav, 'auto', 'yue', 'Detected speech'],
    ]) {
      const response = await post(`transcribe?lang=${lang}&fmt=${fmt}`, input);
      assert.equal(response.status, 200, JSON.stringify(response.data));
      assert.deepEqual(response.data, { text, lang: detected, ms: 0, bytes: input.length,
        ...(lang !== 'en' && { engine: 'FunASR' }) });
      assert.equal(audio.at(-1).lang, lang);
      assert.equal(audio.at(-1).pcm.length, 16_000);
    }
    const longClip = tone('ogg', 60.5);
    const tooLong = await post('transcribe?fmt=ogg', longClip);
    assert.equal(tooLong.status, 413);
    assert.deepEqual(tooLong.data, { ...error('too-large'), bytes: longClip.length });
    const wrongCodec = await post('transcribe?fmt=ogg', tone('ogg', 0.5, 'libvorbis'));
    assert.equal(wrongCodec.status, 415);
    assert.equal((await post('transcribe?fmt=wav', ogg)).status, 415);
    assert.equal(audio.length, 4);
    assert.match(logs.filter(line => line.includes('/api/watch/transcribe 200')).at(-1),
      new RegExp(`^\\[watch\\] /api/watch/transcribe 200 count=1 \\d+ms decode=0ms workerStart=29ms inference=13ms bytes=${wav.length} seconds=0\\.5 engine=FunASR$`));
    assert(logs.some(line => line.endsWith(`decode=0ms workerStart=0ms inference=13ms bytes=${ogg.length} seconds=0.5 engine=FunASR`)));
    const refused = logs.filter(line => /\/api\/watch\/transcribe (413|415) /.test(line));
    assert.equal(refused.length, 3);
    assert(refused.every(line => / bytes=\d+/.test(line) && !line.includes('seconds=')));
    assert(!logs.join('\n').includes('Detected speech'));
    assert(!logs.join('\n').includes('Invented speech'));
  });

test('watch logs FunASR when a cold worker fails to start', { skip: !ffmpeg && 'ffmpeg unavailable' }, async t => {
  const { post, logs } = await serve(t, {
    watch: { ffmpeg: () => ffmpeg },
    speech: { async transcribePcm(_pcm, _lang, timing) {
      timing.workerStart = 29;
      throw new Error('Fixture model unavailable');
    } },
  });
  const clip = pcmWav(Buffer.alloc(16000));
  const response = await post('transcribe?lang=auto&fmt=wav', clip);
  assert.equal(response.status, 503);
  assert.deepEqual(response.data, { ...error('voice-unavailable'), bytes: clip.length });
  assert(logs.some(line => line.startsWith('[watch] /api/watch/transcribe 503 count=0 ') &&
    line.endsWith(`workerStart=29ms inference=0ms bytes=${clip.length} seconds=0.5 engine=FunASR`)));
});

test('watch dictation reports body bytes in the response and logs body bytes and decoded seconds', async () => {
  const transcript = 'Invented speech';
  const steady = line => line.replace(/ \d+ms decode=/, ' 0ms decode=');
  const call = async ({ body, fmt = 'wav', headers, raw, decode, transcribe }) => {
    const logs = [];
    const sent = [];
    const res = { statusCode: 0, setHeader() {} };
    let read = false;
    const routes = createWatch({
      coding: {}, now: () => 1_000,
      decode: decode ?? (async () => { throw new Error('decode not used'); }),
      transcribe: transcribe ?? (async () => { throw new Error('transcribe not used'); }),
    });
    const reqHeaders = { 'content-type': 'application/octet-stream', ...headers };
    if (!Object.hasOwn(headers ?? {}, 'content-length') && body) reqHeaders['content-length'] = String(body.length);
    await handleWatch(
      { method: 'POST', headers: reqHeaders }, res,
      new URL(`http://watch.example.test/api/watch/transcribe?lang=en&fmt=${fmt}`),
      routes['POST /api/watch/transcribe'],
      {
        authorized: async () => true, privateHostAllowed: () => true,
        raw: raw ?? (async () => { read = true; return body; }),
        send(response, status, data) { response.statusCode = status; sent.push(data); },
        log: line => logs.push(line),
      },
    );
    return { status: res.statusCode, data: sent.at(-1), line: logs[0], read };
  };

  const clip = Buffer.from('request-body-marker');
  const pcm = Buffer.alloc(48_000);
  const ok = await call({
    body: clip,
    decode: async (bytes, format) => {
      assert.equal(format, 'wav');
      assert.equal(bytes, clip);
      return pcm;
    },
    transcribe: async (got, lang, timing) => {
      assert.equal(got, pcm);
      assert.equal(lang, 'en');
      timing.inference = 7;
      return { text: transcript, language: 'en', engine: 'FunASR' };
    },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.read, true);
  assert.deepEqual(ok.data, { text: transcript, lang: 'en', ms: 0, engine: 'FunASR', bytes: clip.length });
  assert.equal(steady(ok.line),
    '[watch] /api/watch/transcribe 200 count=1 0ms decode=0ms workerStart=0ms inference=7ms bytes=19 seconds=1.5 engine=FunASR');

  const junk = Buffer.from('not-audio-marker');
  const failed = await call({
    body: junk,
    decode: async () => { throw new WatchError('bad-audio', 415); },
  });
  assert.equal(failed.status, 415);
  assert.equal(failed.read, true);
  assert.deepEqual(failed.data, { ...error('bad-audio'), bytes: junk.length });
  assert.equal(steady(failed.line),
    '[watch] /api/watch/transcribe 415 count=0 0ms decode=0ms workerStart=0ms inference=0ms bytes=16');
  assert(!failed.line.includes('seconds='));

  const badFmt = await call({ body: Buffer.from('xyz'), fmt: 'mp3' });
  assert.equal(badFmt.status, 415);
  assert.deepEqual(badFmt.data, { ...error('bad-audio'), bytes: 3 });
  assert.equal(steady(badFmt.line),
    '[watch] /api/watch/transcribe 415 count=0 0ms decode=0ms workerStart=0ms inference=0ms bytes=3');
  assert(!badFmt.line.includes('seconds='));

  let refusedRead = false;
  const tooBig = await call({
    headers: { 'content-length': String(1024 * 1024 + 1) },
    raw: async () => { refusedRead = true; throw new Error('body read'); },
  });
  assert.equal(tooBig.status, 413);
  assert.equal(refusedRead, false);
  assert.deepEqual(tooBig.data, { ...error('too-large'), bytes: 1024 * 1024 + 1 });
  assert.equal(steady(tooBig.line),
    '[watch] /api/watch/transcribe 413 count=0 0ms decode=0ms workerStart=0ms inference=0ms bytes=1048577');
  assert(!tooBig.line.includes('seconds='));

  const badType = await call({
    headers: { 'content-type': 'audio/wav', 'content-length': '24' },
    raw: async () => { throw new Error('body read'); },
  });
  assert.equal(badType.status, 415);
  assert.deepEqual(badType.data, { ...error('bad-audio'), bytes: 24 });
  assert.equal(steady(badType.line),
    '[watch] /api/watch/transcribe 415 count=0 0ms decode=0ms workerStart=0ms inference=0ms bytes=24');

  const unknown = await call({ raw: async () => { throw new Error('oversize'); } });
  assert.equal(unknown.status, 413);
  assert.deepEqual(unknown.data, error('too-large'));
  assert.equal(steady(unknown.line),
    '[watch] /api/watch/transcribe 413 count=0 0ms decode=0ms workerStart=0ms inference=0ms');
  assert(!unknown.line.includes('bytes='));
  assert(!unknown.line.includes('seconds='));

  const logged = [ok.line, failed.line, badFmt.line, tooBig.line, badType.line, unknown.line].join('\n');
  assert(!logged.includes(transcript));
  assert(!logged.includes('request-body-marker'));
  assert(!logged.includes('not-audio-marker'));
});

// ---- Chat photos (2026-12-08): POST /api/watch/chat/photo and the one-time link GET /api/watch/img/<token> ----
const LINK = new RegExp('^' + PHOTO_PATH.replaceAll('/', '\\/') + '[A-Za-z0-9_-]{22}$');
const LINK_LOG = /^\[watch\] \/api\/watch\/img\/\* \d{3} bytes=\d+ \d+ms$/;
const FAKE_JPEG = Buffer.from('fixture-jpeg-bytes');

test('watch chat photos: flag, keyed link request, and a header-free link limited to 3 fetches and 60 s', async t => {
  const converted = [];
  const { get, post, request, logs, advance, assets } = await serve(t, {
    photos: { 'msg-10': Buffer.from('photo ten'), 'msg-14': Buffer.from('photo fourteen') },
    watch: { ffmpeg: () => 'fixture-ffmpeg', async photoConvert(ffmpegPath, bytes) {
      converted.push([ffmpegPath, bytes.toString()]);
      return { jpeg: FAKE_JPEG, w: 300, h: 200, src: { w: 3000, h: 2000 } };
    } },
  });
  const { msgs } = (await get('chat?id=chat-2')).data;
  assert.deepEqual(msgs.filter(row => row.photo === true).map(row => row.id), ['msg-10', 'msg-14']);
  assert(msgs.filter(row => !['msg-10', 'msg-14'].includes(row.id)).every(row => !Object.hasOwn(row, 'photo')));
  // Text stays as before: the caption, or the media tag without one.
  assert.equal(msgs.find(row => row.id === 'msg-10').text, 'short text');
  assert.equal(msgs.find(row => row.id === 'msg-14').text, '[photo]');

  for (const bearer of ['', 'bad-token']) {
    const refused = await post('chat/photo', { id: 'chat-2', msg: 'msg-14' }, { bearer });
    assert.equal(refused.status, 401);
    assert.deepEqual(refused.data, error('unauthorized'));
  }
  assert.deepEqual(assets, []);
  const input = { id: 'chat-2', msg: 'msg-14' };
  const [first, reopen] = await Promise.all([post('chat/photo', input), post('chat/photo', input, { bearer: PAIR })]);
  assert.equal(first.status, 200);
  // Without crop: today's url, w and h, plus the source size (2026-12-10).
  assert.deepEqual(Object.keys(first.data), ['url', 'w', 'h', 'src']);
  assert.match(first.data.url, LINK);
  assert.deepEqual([first.data.w, first.data.h], [300, 200]);
  assert.deepEqual(first.data.src, { w: 3000, h: 2000 });
  assert.equal(first.body.toString(), `{"url":"${first.data.url}","w":300,"h":200,"src":{"w":3000,"h":2000}}`);
  assert.equal(reopen.status, 200);
  assert.match(reopen.data.url, LINK);
  assert.notEqual(reopen.data.url, first.data.url);
  assert.deepEqual(assets, ['msg-14']);
  assert.deepEqual(converted, [['fixture-ffmpeg', 'photo fourteen']]);

  // No Authorization on the link; the private-host gate still applies and does not spend a fetch.
  const fetchLink = (url, opts) => request(url, { bearer: '', ...opts });
  assert.deepEqual((await fetchLink(reopen.data.url)).body, FAKE_JPEG);
  // HEAD peeks without spending; three GETs still work afterward.
  const head = await fetchLink(first.data.url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-type'], 'image/jpeg');
  assert.equal(head.headers['cache-control'], 'no-store');
  assert.equal(head.headers['content-length'], String(FAKE_JPEG.length));
  assert.equal(head.bytes, 0);
  const image = await fetchLink(first.data.url);
  assert.equal(image.status, 200);
  assert.equal(image.headers['content-type'], 'image/jpeg');
  assert.equal(image.headers['cache-control'], 'no-store');
  assert.deepEqual(image.body, FAKE_JPEG);
  for (const opts of [
    { host: 'public.example.test' },
    { headers: { 'cf-ray': 'fixture' } },
    { headers: { 'tailscale-funnel-request': '?1' } },
  ]) {
    const refused = await fetchLink(first.data.url, opts);
    assert.equal(refused.status, 403);
    assert.deepEqual(refused.data, error('private-route'));
  }
  assert.equal((await fetchLink(first.data.url, { method: 'POST', data: {} })).status, 404);
  assert.equal((await fetchLink(first.data.url)).status, 200);
  assert.equal((await fetchLink(first.data.url)).status, 200);
  const fourth = await fetchLink(first.data.url);
  assert.equal(fourth.status, 404);
  assert.deepEqual(fourth.data, error('not-found'));
  assert.deepEqual((await fetchLink(reopen.data.url)).body, FAKE_JPEG);

  // Valid for 60 s on the watch's clock.
  const second = (await post('chat/photo', { id: 'chat-2', msg: 'msg-10' })).data;
  advance(59_999);
  assert.equal((await fetchLink(second.url)).status, 200);
  advance(1);
  const expired = await fetchLink(second.url);
  assert.equal(expired.status, 404);
  assert.deepEqual(expired.data, error('not-found'));
  for (const path of [PHOTO_PATH + 'A'.repeat(22), PHOTO_PATH + 'short', PHOTO_PATH]) {
    const unknown = await fetchLink(path);
    assert.equal(unknown.status, 404);
    assert.deepEqual(unknown.data, error('not-found'));
  }

  // A message without an image: nothing is downloaded.
  const downloads = assets.length;
  for (const msg of ['msg-3', 'msg-12', 'no-such-message']) {
    const missing = await post('chat/photo', { id: 'chat-2', msg });
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.data, error('photo-unavailable'));
  }
  assert.equal(assets.length, downloads);
  assert.equal((await post('chat/photo', { id: 'chat-2' })).status, 400);

  const log = logs.join('\n');
  for (const url of [first.data.url, reopen.data.url, second.url]) assert(!log.includes(url.slice(PHOTO_PATH.length)));
  const linkLines = logs.filter(line => line.includes('/api/watch/img/'));
  assert(linkLines.length >= 10);
  assert(linkLines.every(line => LINK_LOG.test(line)), linkLines.join('\n'));
  assert(linkLines.some(line => line.includes(' 200 bytes=' + FAKE_JPEG.length + ' ')));
  assert(logs.some(line => /^\[watch\] \/api\/watch\/chat\/photo 200 count=1 \d+ms cache=miss source=\d+ms queue=\d+ms convert=\d+ms$/.test(line)));
  assert(logs.some(line => /^\[watch\] \/api\/watch\/chat\/photo 200 count=1 \d+ms cache=hit source=\d+ms( queue=\d+ms)?$/.test(line)));
  assert(!log.includes('photo fourteen'));
});

test('inline watch photos reuse the prepared crop, mint no links and omit sensitive data from logs', async t => {
  const png = Buffer.alloc(24_576, 0xff);
  const src = { w: 4000, h: 3000 };
  const input = { id: 'chat-2', msg: 'msg-10' };
  const { post, request, logs, assets } = await serve(t, {
    photos: { 'msg-10': Buffer.from('photo ten') },
    watch: { ffmpeg: () => 'fixture-ffmpeg', async photoConvert(_ffmpegPath, _bytes, options) {
      if (!options.format) return { jpeg: FAKE_JPEG, w: 454, h: 341, src };
      assert.equal(options.format, 'png');
      assert.deepEqual(options.src, src);
      assert.equal(options.maxBytes, 24_576);
      if (!options.crop) {
        const failure = new WatchError('image-failed', 502);
        failure.message = `fixture decoder error for ${input.id}/${input.msg}`;
        throw failure;
      }
      const crop = clampCrop(options.crop, src);
      assert.equal(options.side, 320);
      return { png, w: crop.w, h: crop.h, src, crop, colours: 32 };
    } },
  });
  const invalidFields = [0, 321, '454', null, true, [], {}].map(png => ({ png }));
  invalidFields.push({ jpeg: 454 }, { png: 320, jpeg: 320 });
  for (const invalid of invalidFields) {
    const rejected = await post('chat/photo', { ...input, ...invalid });
    assert.equal(rejected.status, 400);
    assert.deepEqual(rejected.data, error('bad-request'));
  }
  assert.equal((await post('chat/photo', { ...input, png: 320 }, { bearer: '' })).status, 401);
  assert.deepEqual(assets, []);
  const legacy = await post('chat/photo', input);
  assert.equal(legacy.status, 200);
  const base64 = png.toString('base64');
  const crop = { x: 0, y: 2950, w: 80, h: 50 };
  // Enough inline calls to evict the first link if any of them issued one.
  for (let i = 0; i < PHOTO_LINKS; i++) {
    const answer = await post('chat/photo', { ...input, png: 320, crop: { x: -20, y: 2950, w: 100, h: 100 } });
    assert.equal(answer.status, 200);
    assert.equal(answer.headers['cache-control'], 'no-store');
    assert.deepEqual(answer.data, { png: base64, w: 80, h: 50, src, crop });
    assert.equal(answer.data.png.length, 32_768);
  }
  assert.deepEqual(assets, ['msg-10']);
  assert.deepEqual((await request(legacy.data.url, { bearer: '' })).body, FAKE_JPEG);
  const failed = await post('chat/photo', { ...input, png: 320 });
  assert.equal(failed.status, 502);
  assert.deepEqual(failed.data, error('image-failed'));
  assert.equal(logs.filter(line => /\/chat\/photo 200 count=1 \d+ms png=320 bytes=24576 colours=32 cache=miss source=\d+ms queue=\d+ms convert=\d+ms$/.test(line)).length, 1);
  assert.equal(logs.filter(line => /\/chat\/photo 200 count=1 \d+ms png=320 bytes=24576 colours=32 cache=hit source=\d+ms$/.test(line)).length, PHOTO_LINKS - 1);
  for (const secret of [input.id, input.msg, base64.slice(0, 32), legacy.data.url.slice(PHOTO_PATH.length)]) {
    assert(!logs.join('\n').includes(secret));
  }
});

test('non-photo watch JSON responses still enforce the 8,192-byte limit', async () => {
  for (const bytes of [8192, 8193]) {
    const response = { setHeader() {} };
    await handleWatch({ method: 'GET', headers: {} }, response,
      new URL('http://watch.example.test/api/watch/hello'),
      async () => ({ text: 'a'.repeat(bytes - Buffer.byteLength('{"text":""}')) }),
      {
        authorized: async () => true, privateHostAllowed: () => true, log: () => {},
        send(res, status, data) { Object.assign(res, { status, data }); },
      });
    assert.equal(response.status, bytes === 8192 ? 200 : 502);
    if (bytes === 8193) assert.deepEqual(response.data, error('response-too-large'));
  }
});

for (const [voice, engine, startupLines] of [
  ['local-cpu', 'Whisper', ['no GPU found']],
  ['local-gpu', 'Whisper GPU', ['using CUDA0 backend']],
  ['local-gpu', 'Whisper', ['no GPU found']],
  ['local-gpu', 'Whisper', ['using CUDA0 backend', 'failed to initialize CUDA0 backend']],
  ['gemini', 'Gemini (cloud)'],
  ['openrouter', 'OpenRouter (cloud)'],
]) {
  const backend = startupLines ? ` (${startupLines.at(-1)})` : '';
  test(`watch reports ${engine} for ${voice} dictation${backend}`, { skip: !ffmpeg && 'ffmpeg unavailable' }, async t => {
    const calls = [];
    const transcript = 'Fixture speech';
    const { post, request, logs } = await serve(t, {
      voice, watch: { ffmpeg: () => ffmpeg, englishTranscribe: undefined },
      localCloud: {
        async whisperTranscribe(_pcm, lang, { mode }) {
          calls.push(mode);
          assert.equal(lang, 'en');
          const stderr = new PassThrough();
          const readEngine = whisperStartupEngine(stderr);
          for (const line of startupLines) stderr.write('whisper_backend_init_gpu: ' + line + '\n');
          stderr.end();
          return { text: transcript, engine: readEngine() };
        },
        dispatch: {
          cloudProxy: false, proxyOptions: { routeFile: null },
          credentials: async () => ({ gemini: 'fixture', openrouter: 'fixture' }),
          cloudModel: async () => ({ model: 'fixture-audio', supports: true }),
          gemini: async () => {
            calls.push('gemini');
            return { candidates: [{ content: { parts: [{ text: transcript }] } }] };
          },
          router: async () => { calls.push('openrouter'); return transcript; },
        },
      },
    });
    const clip = pcmWav(Buffer.alloc(16000));
    const watch = await post('transcribe?fmt=wav', clip);
    assert.equal(watch.status, 200);
    assert.deepEqual(watch.data, { text: transcript, lang: 'en', ms: 0, engine, bytes: clip.length });
    assert(logs.some(line => line.startsWith('[watch] /api/watch/transcribe 200 ') && line.endsWith(` engine=${engine}`)));
    const phone = await request('/api/transcribe', { method: 'POST', bearer: PAIR, data: Buffer.alloc(16000) });
    assert.equal(phone.status, 200);
    assert.deepEqual(phone.data, { text: transcript });
    assert.deepEqual(calls, [voice, voice]);
  });
}

test('a photo the decoder refuses answers 502 and is no longer flagged; no ffmpeg answers 503 before any download', async t => {
  let ffmpegPath = 'fixture-ffmpeg';
  const { get, post, assets } = await serve(t, {
    photos: { 'msg-10': Buffer.from('still photo'), 'msg-14': Buffer.from('animated sticker') },
    watch: { ffmpeg: () => ffmpegPath, async photoConvert(_ffmpegPath, bytes) {
      if (bytes.toString() === 'animated sticker') throw new WatchError('image-failed', 502);
      return { jpeg: FAKE_JPEG, w: 1, h: 1, src: { w: 1, h: 1 } };
    } },
  });
  const flagged = async () => (await get('chat?id=chat-2')).data.msgs.filter(row => row.photo).map(row => row.id);
  assert.deepEqual(await flagged(), ['msg-10', 'msg-14']);
  const refused = await post('chat/photo', { id: 'chat-2', msg: 'msg-14' });
  assert.equal(refused.status, 502);
  assert.deepEqual(refused.data, error('image-failed'));
  assert.deepEqual(await flagged(), ['msg-10']);
  ffmpegPath = null;
  const downloads = assets.length;
  const unavailable = await post('chat/photo', { id: 'chat-2', msg: 'msg-10' });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(unavailable.data, error('images-unavailable'));
  assert.equal(assets.length, downloads);
});

// ---- Photo zoom (2026-12-10): the crop field, src in every answer, and the 5-minute source cache ----
// A fake conversion with the bridge's own clamping: it answers what watchJpeg would for a 4000 x 3000 picture.
function cropConvert(calls, { fail } = {}) {
  return async (_ffmpegPath, bytes, options) => {
    calls.push({ bytes: bytes.toString(), crop: options?.crop ?? null, src: options?.src ?? null });
    const src = options?.src ?? { w: 4000, h: 3000 };
    if (!options?.crop) return { jpeg: FAKE_JPEG, w: 454, h: 341, src };
    if (fail?.(options.crop)) throw new WatchError('image-failed', 502);
    const crop = clampCrop(options.crop, src);
    return { jpeg: FAKE_JPEG, w: Math.min(454, crop.w), h: Math.min(454, crop.h), src, crop };
  };
}

test('watch photo crop: malformed crops are 400 before any download; src and the clamped crop are answered',
  async t => {
    const calls = [];
    const { get, post, request, assets } = await serve(t, {
      photos: { 'msg-10': Buffer.from('photo ten') },
      watch: { ffmpeg: () => 'fixture-ffmpeg', photoConvert: cropConvert(calls) },
    });
    const photo = (crop, opts) => post('chat/photo', { id: 'chat-2', msg: 'msg-10', crop }, opts);
    for (const crop of [
      null, [], [0, 0, 10, 10], 'x=0', 5, true, {}, { x: 0, y: 0, w: 10 }, { x: 0.5, y: 0, w: 10, h: 10 },
      { x: '0', y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 0, h: 10 }, { x: 0, y: 0, w: 10, h: -1 },
    ]) {
      const refused = await photo(crop);
      assert.equal(refused.status, 400, JSON.stringify(crop));
      assert.deepEqual(refused.data, error('bad-request'));
    }
    // A number JSON reads as Infinity (1e400) is not a finite integer either.
    const infinite = await request('/api/watch/chat/photo', { method: 'POST',
      data: Buffer.from('{"id":"chat-2","msg":"msg-10","crop":{"x":1e400,"y":0,"w":10,"h":10}}') });
    assert.equal(infinite.status, 400);
    assert.deepEqual(assets, []);
    assert.deepEqual(calls, []);

    const plain = await post('chat/photo', { id: 'chat-2', msg: 'msg-10' });
    assert.equal(plain.status, 200);
    assert.deepEqual(Object.keys(plain.data), ['url', 'w', 'h', 'src']);
    assert.deepEqual(plain.data.src, { w: 4000, h: 3000 });
    const inside = await photo({ x: 1000, y: 500, w: 200, h: 200 });
    assert.equal(inside.status, 200);
    assert.deepEqual(Object.keys(inside.data), ['url', 'w', 'h', 'src', 'crop']);
    assert.match(inside.data.url, LINK);
    assert.deepEqual([inside.data.w, inside.data.h], [200, 200]);
    assert.deepEqual(inside.data.src, { w: 4000, h: 3000 });
    assert.deepEqual(inside.data.crop, { x: 1000, y: 500, w: 200, h: 200 });
    assert.deepEqual((await request(inside.data.url, { bearer: '' })).body, FAKE_JPEG);
    // Negative x and overshoot are clamped; the answer names the rectangle used.
    const clamped = await photo({ x: -100, y: 2900, w: 300, h: 300 });
    assert.equal(clamped.status, 200);
    assert.deepEqual(clamped.data.crop, { x: 0, y: 2900, w: 200, h: 100 });
    // Nothing left after clamping: 400, and the photo stays offered (not image-failed).
    for (const crop of [{ x: 4000, y: 0, w: 10, h: 10 }, { x: -20, y: 0, w: 20, h: 10 }, { x: 0, y: 3000, w: 5, h: 5 }]) {
      const empty = await photo(crop);
      assert.equal(empty.status, 400, JSON.stringify(crop));
      assert.deepEqual(empty.data, error('bad-request'));
    }
    assert.equal((await get('chat?id=chat-2')).data.msgs.find(row => row.id === 'msg-10').photo, true);
    // One download for all of it; the first answer's measured size went to every later conversion.
    assert.deepEqual(assets, ['msg-10']);
    assert.deepEqual(calls.map(call => call.src), [null, ...Array(calls.length - 1).fill({ w: 4000, h: 3000 })]);
    // The crop route keeps the key and the private-host gate.
    assert.equal((await photo({ x: 0, y: 0, w: 5, h: 5 }, { bearer: 'bad-token' })).status, 401);
    assert.equal((await photo({ x: 0, y: 0, w: 5, h: 5 }, { host: 'public.example.test' })).status, 403);
  });

test('watch photo sources: reused for 5 minutes after the last use, at most 4, a failed download not kept',
  async t => {
    const calls = [];
    const photos = {
      'msg-5': Buffer.from('photo five'), 'msg-6': Buffer.from('photo six'), 'msg-7': Buffer.from('photo seven'),
      'msg-8': Buffer.from('photo eight'), 'msg-9': Buffer.from('photo nine'), 'msg-10': Buffer.alloc(0),
    };
    const { get, post, assets, advance } = await serve(t, {
      photos, watch: { ffmpeg: () => 'fixture-ffmpeg', photoConvert: cropConvert(calls, { fail: crop => crop.w === 13 }) },
    });
    const open = async (msg, crop) => {
      const answer = await post('chat/photo', { id: 'chat-2', msg, ...(crop && { crop }) });
      return answer.status;
    };
    const downloads = () => assets.length;
    assert.equal(await open('msg-5'), 200);
    assert.deepEqual(assets, ['msg-5']);
    // Each use restarts the 5 minutes on the watch's clock; a crop request is a use.
    advance(SOURCE_CACHE_MS - 1);
    assert.equal(await open('msg-5', { x: 0, y: 0, w: 100, h: 100 }), 200);
    advance(SOURCE_CACHE_MS - 1);
    assert.equal(await open('msg-5'), 200);
    assert.equal(downloads(), 1);
    advance(SOURCE_CACHE_MS);
    assert.equal(await open('msg-5'), 200);
    assert.deepEqual(assets, ['msg-5', 'msg-5']);

    // At most 4 pictures, least recently used out first.
    for (const msg of ['msg-6', 'msg-7', 'msg-8']) assert.equal(await open(msg), 200);
    assert.equal(await open('msg-5', { x: 1, y: 1, w: 50, h: 50 }), 200); // msg-5 is now the most recent
    assert.equal(downloads(), 5);
    assert.equal(await open('msg-9'), 200); // drops msg-6
    assert.equal(downloads(), 6);
    for (const msg of ['msg-7', 'msg-8', 'msg-5', 'msg-9']) assert.equal(await open(msg), 200, msg);
    assert.equal(downloads(), 6);
    assert.equal(await open('msg-6'), 200);
    assert.equal(assets.at(-1), 'msg-6');
    assert.equal(downloads(), 7);

    // A failed download is not kept: the next request downloads again.
    const failed = await post('chat/photo', { id: 'chat-2', msg: 'msg-10' });
    assert.equal(failed.status, 502);
    assert.deepEqual(failed.data, error('beeper-response'));
    photos['msg-10'] = Buffer.from('photo ten');
    assert.equal(await open('msg-10'), 200);
    assert.deepEqual(assets.slice(-2), ['msg-10', 'msg-10']);
    assert.equal(await open('msg-10', { x: 0, y: 0, w: 10, h: 10 }), 200);
    assert.equal(downloads(), 9);

    // A crop the decoder refuses marks the message like any image-failed photo, and drops its picture.
    const refused = await post('chat/photo', { id: 'chat-2', msg: 'msg-10', crop: { x: 0, y: 0, w: 13, h: 13 } });
    assert.equal(refused.status, 502);
    assert.deepEqual(refused.data, error('image-failed'));
    assert.equal(Object.hasOwn((await get('chat?id=chat-2')).data.msgs.find(row => row.id === 'msg-10'), 'photo'), false);
    assert.equal(await open('msg-10'), 200);
    assert.equal(downloads(), 10);
    // A successful answer offers the photo again.
    assert.equal((await get('chat?id=chat-2')).data.msgs.find(row => row.id === 'msg-10').photo, true);
    assert(calls.every(call => call.bytes.startsWith('photo ')));
  });

// Fixture pictures made here with ffmpeg's lavfi sources (no files, no network).
function picture(source, args) {
  const result = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', source, ...args, 'pipe:1'],
    { windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stderr?.toString());
  return result.stdout;
}

// An EXIF APP1 (TIFF, one ImageDescription entry) and a COM segment right after SOI: metadata the output must lose.
function withMetadata(jpeg, secret) {
  const description = Buffer.from(secret + '\0', 'latin1');
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x010e, 10); // ImageDescription
  tiff.writeUInt16LE(2, 12); // ASCII
  tiff.writeUInt32LE(description.length, 14);
  tiff.writeUInt32LE(tiff.length, 18); // the string follows the IFD
  const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, description]);
  const comment = Buffer.from(secret + ' comment', 'latin1');
  const segment = (marker, body) => {
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(body.length + 2, 2);
    return Buffer.concat([head, body]);
  };
  return Buffer.concat([jpeg.subarray(0, 2), segment(0xe1, exif), segment(0xfe, comment), jpeg.subarray(2)]);
}

// The markers up to SOS and the frame size of a JPEG.
function jpegInfo(jpeg) {
  assert.equal(jpeg.readUInt16BE(0), 0xffd8);
  assert.equal(jpeg.readUInt16BE(jpeg.length - 2), 0xffd9);
  const markers = [];
  let i = 2, width, height;
  while (i + 4 <= jpeg.length) {
    assert.equal(jpeg[i], 0xff);
    const marker = jpeg[i + 1];
    if (marker === 0xff) { i++; continue; }
    markers.push(marker);
    if (marker >= 0xc0 && marker <= 0xc2) {
      height = jpeg.readUInt16BE(i + 5);
      width = jpeg.readUInt16BE(i + 7);
    }
    if (marker === 0xda) break;
    i += 2 + jpeg.readUInt16BE(i + 2);
  }
  return { markers, width, height };
}

function pngSize(base64) {
  const png = Buffer.from(base64, 'base64');
  assert.equal(png.toString('base64'), base64);
  assert(png.length <= 24_576);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  assert.equal(png[25], 3, 'palette-indexed PNG');
  return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) };
}

test('watchPng refuses an image if 32 colours at the minimum side still cannot fit',
  { skip: !ffmpeg && 'ffmpeg unavailable' }, async () => {
    const source = picture('testsrc2=s=180x160', ['-frames:v', '1', '-f', 'mjpeg']);
    await assert.rejects(watchPng(ffmpeg, source, { maxBytes: 200 }),
      { code: 'image-failed', status: 502 });
  });

test('watch photo serves a bounded JPEG link or inline PNG at either requested size',
  { skip: !ffmpeg && 'ffmpeg unavailable' }, async t => {
    const secret = 'fixture-private-place';
    // 3000 x 2000 blocky colour noise: about 2.4 MB, and over 60 KB at the best quality once scaled to 454 x 303.
    const large = withMetadata(picture("nullsrc=s=600x400,geq=r='random(1)*255':g='random(2)*255':b='random(3)*255'," +
      'scale=3000x2000:flags=neighbor', ['-frames:v', '1', '-q:v', '4', '-f', 'mjpeg']), secret);
    assert(large.length > 1024 * 1024);
    assert(large.includes(Buffer.from(secret)));
    // A translucent sticker-like PNG smaller than the watch screen, and an animated GIF (its first frame).
    const sticker = picture('color=c=0x3366cc@0.667:s=200x100,format=rgba', ['-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe']);
    const gif = picture('testsrc2=s=320x240:r=5:d=0.4', ['-f', 'gif']);
    const { get, post, request, logs } = await serve(t, {
      photos: { 'msg-9': sticker, 'msg-10': large, 'msg-14': gif }, watch: { ffmpeg: () => ffmpeg },
    });
    assert.deepEqual((await get('chat?id=chat-2')).data.msgs.filter(row => row.photo).map(row => row.id), ['msg-9', 'msg-10', 'msg-14']);
    const open = async msg => {
      const answer = await post('chat/photo', { id: 'chat-2', msg });
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      const image = await request(answer.data.url, { bearer: '' });
      assert.equal(image.status, 200);
      assert.equal(image.headers['content-type'], 'image/jpeg');
      const info = jpegInfo(image.body);
      assert.deepEqual([info.width, info.height], [answer.data.w, answer.data.h]);
      assert(image.body.length <= PHOTO_BYTES);
      assert(info.width <= 454 && info.height <= 454);
      // One plain JFIF APP0 first; no other APPn (EXIF is APP1) and no comment; a baseline frame.
      assert.equal(info.markers[0], 0xe0);
      assert.equal(image.body.subarray(6, 11).toString('latin1'), 'JFIF\0');
      assert(!info.markers.slice(1).some(marker => (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe), info.markers.join(','));
      assert(info.markers.includes(0xc0));
      for (const text of ['Exif', secret, 'Lavc']) assert(!image.body.includes(Buffer.from(text)), text);
      return { ...answer.data, body: image.body };
    };
    const photo = await open('msg-10');
    assert.deepEqual([photo.w, photo.h], [454, 303]);
    assert(Math.abs(photo.w / photo.h - 3000 / 2000) < 0.01);
    for (const side of [454, 320]) {
      const answer = await post('chat/photo', { id: 'chat-2', msg: 'msg-10', png: side });
      assert.equal(answer.status, 200);
      const { png, w, h, src } = answer.data;
      assert.deepEqual(Object.keys(answer.data), ['png', 'w', 'h', 'src']);
      assert.deepEqual(pngSize(png), { w, h });
      assert(w < side, 'detailed fixture needs a smaller frame to fit the cap');
      assert(Math.abs(w / h - 3000 / 2000) < 0.01);
      assert.deepEqual(src, { w: 3000, h: 2000 });
    }
    const small = await open('msg-9');
    assert.deepEqual([small.w, small.h], [200, 100]); // never enlarged
    // The translucent blue (#3366cc at 2/3) drawn over black: about (34, 68, 136) in the middle of the JPEG.
    const decoded = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
      { input: small.body, windowsHide: true });
    assert.equal(decoded.status, 0);
    const middle = (50 * 200 + 100) * 3;
    for (const [channel, expected] of [[0, 34], [1, 68], [2, 136]]) {
      assert(Math.abs(decoded.stdout[middle + channel] - expected) <= 8, `channel ${channel}: ${decoded.stdout[middle + channel]}`);
    }
    assert.deepEqual((({ w, h }) => [w, h])(await open('msg-14')), [320, 240]);
    assert(!logs.join('\n').includes(secret));
  });

test('watch photo crop with ffmpeg: the link serves the region asked for, from the kept picture',
  { skip: !ffmpeg && 'ffmpeg unavailable' }, async t => {
    // 400 x 300: top-left red, top-right green, bottom-left blue, bottom-right white.
    const quad = picture('color=c=red:s=200x150[a];color=c=lime:s=200x150[b];color=c=blue:s=200x150[c];' +
      'color=c=white:s=200x150[d];[a][b]hstack[top];[c][d]hstack[bottom];[top][bottom]vstack',
    ['-frames:v', '1', '-q:v', '2', '-f', 'mjpeg']);
    const { post, request, assets } = await serve(t, { photos: { 'msg-10': quad }, watch: { ffmpeg: () => ffmpeg } });
    const plain = await post('chat/photo', { id: 'chat-2', msg: 'msg-10' });
    assert.equal(plain.status, 200, JSON.stringify(plain.data));
    assert.deepEqual([plain.data.w, plain.data.h, plain.data.src], [400, 300, { w: 400, h: 300 }]);
    const answer = await post('chat/photo', { id: 'chat-2', msg: 'msg-10', crop: { x: 150, y: 100, w: 400, h: 400 } });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.deepEqual(answer.data.crop, { x: 150, y: 100, w: 250, h: 200 });
    assert.deepEqual([answer.data.w, answer.data.h, answer.data.src], [250, 200, { w: 400, h: 300 }]);
    const inline = await post('chat/photo', { id: 'chat-2', msg: 'msg-10', png: 320, crop: { x: 150, y: 100, w: 400, h: 400 } });
    assert.equal(inline.status, 200);
    assert.deepEqual(inline.data.src, plain.data.src);
    assert.deepEqual(inline.data.crop, answer.data.crop);
    assert.deepEqual([inline.data.w, inline.data.h], [250, 200]);
    assert.deepEqual(pngSize(inline.data.png), { w: 250, h: 200 });
    assert.deepEqual(assets, ['msg-10']);
    const image = await request(answer.data.url, { bearer: '' });
    assert.equal(image.status, 200);
    assert.deepEqual([jpegInfo(image.body).width, jpegInfo(image.body).height], [250, 200]);
    const decoded = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
      { input: image.body, windowsHide: true });
    assert.equal(decoded.status, 0);
    // The crop starts at (150, 100): red until x 50 / y 50 of the crop, green right of it, blue and white below.
    const pixel = (x, y) => [...decoded.stdout.subarray((y * 250 + x) * 3, (y * 250 + x) * 3 + 3)];
    for (const [x, y, colour] of [[25, 25, [255, 0, 0]], [150, 25, [0, 255, 0]], [25, 125, [0, 0, 255]], [150, 125, [255, 255, 255]]]) {
      assert(pixel(x, y).every((value, i) => Math.abs(value - colour[i]) <= 24), `${x},${y}: ${pixel(x, y)}`);
    }
  });

// ---- Public image listener (2026-12-09): Funnel-facing GET/HEAD of /api/watch/img/<token> only ----
const PUBLIC_ORIGIN = 'https://pc.example.ts.net:10000';
const PUBLIC_LOG = /^\[watch\] public \/api\/watch\/img\/\* \d{3} (GET|HEAD|\S+) bytes=\d+ \d+ms ua=.+$/;

test('readPublicImagesConfig accepts a port and https origin and refuses anything else', () => {
  assert.deepEqual(readPublicImagesConfig({ port: 8789, origin: PUBLIC_ORIGIN }),
    { port: 8789, origin: PUBLIC_ORIGIN });
  assert.equal(readPublicImagesConfig(undefined), null);
  assert.equal(readPublicImagesConfig({ port: 8789 }), null);
  assert.deepEqual(readPublicImagesConfig({ port: 0, origin: PUBLIC_ORIGIN }),
    { port: 0, origin: PUBLIC_ORIGIN });
  assert.equal(readPublicImagesConfig({ port: -1, origin: PUBLIC_ORIGIN }), null);
  assert.equal(readPublicImagesConfig({ port: 8789, origin: 'http://pc.example.ts.net:10000' }), null);
  assert.equal(readPublicImagesConfig({ port: 8789, origin: PUBLIC_ORIGIN + '/img' }), null);
});

test('public image listener is off by default and binds 127.0.0.1 only when configured', async t => {
  const off = await serve(t, {
    photos: { 'msg-14': Buffer.from('photo fourteen') },
    watch: { ffmpeg: () => 'fixture-ffmpeg', async photoConvert() { return { jpeg: FAKE_JPEG, w: 2, h: 2, src: { w: 2, h: 2 } }; } },
  });
  assert.equal(off.server.watchPublicImages, null);
  assert.equal((await off.get('hello')).data.publicPhotos, false);
  const pathAnswer = await off.post('chat/photo', { id: 'chat-2', msg: 'msg-14' });
  assert.equal(pathAnswer.status, 200);
  assert.match(pathAnswer.data.url, LINK);

  const on = await serve(t, {
    photos: { 'msg-14': Buffer.from('photo fourteen') },
    watch: {
      ffmpeg: () => 'fixture-ffmpeg',
      async photoConvert() { return { jpeg: FAKE_JPEG, w: 2, h: 2, src: { w: 2, h: 2 } }; },
      publicImages: { port: 0, origin: PUBLIC_ORIGIN },
    },
  });
  const listener = on.server.watchPublicImages;
  assert(listener);
  assert.equal(listener.server.address().address, '127.0.0.1');
  assert.equal(listener.origin, PUBLIC_ORIGIN);
  assert.equal((await on.get('hello')).data.publicPhotos, true);
  const absolute = await on.post('chat/photo', { id: 'chat-2', msg: 'msg-14' });
  assert.equal(absolute.status, 200);
  assert.equal(absolute.data.url.startsWith(PUBLIC_ORIGIN + PHOTO_PATH), true);
  assert.match(absolute.data.url.slice(PUBLIC_ORIGIN.length), LINK);

  const blocked = await serve(t, { watch: {
    ffmpeg: () => 'fixture-ffmpeg',
    publicImages: { port: listener.server.address().port, origin: PUBLIC_ORIGIN },
  } });
  assert.equal(blocked.server.watchPublicImages, null);
  const blockedHello = (await blocked.get('hello')).data;
  assert.equal(blockedHello.publicPhotos, false);
  assert.equal(blockedHello.inlinePhotos, true);
});

test('hello does not advertise photo delivery with a public listener but no FFmpeg', async t => {
  const { get, server } = await serve(t, {
    watch: { ffmpeg: () => null, publicImages: { port: 0, origin: PUBLIC_ORIGIN } },
  });
  assert(server.watchPublicImages);
  const hello = (await get('hello')).data;
  assert.equal(hello.publicPhotos, false);
  assert.equal(hello.inlinePhotos, false);
});

test('public image listener serves GET and HEAD, rate-limits, and 404s every other path', async t => {
  let time = AT;
  const { post, request, logs, server } = await serve(t, {
    photos: { 'msg-14': Buffer.from('photo fourteen'), 'msg-10': Buffer.from('photo ten') },
    watch: {
      ffmpeg: () => 'fixture-ffmpeg',
      now: () => time,
      async photoConvert() { return { jpeg: FAKE_JPEG, w: 3, h: 3, src: { w: 3, h: 3 } }; },
      publicImages: { port: 0, origin: PUBLIC_ORIGIN },
    },
  });
  const publicPort = server.watchPublicImages.server.address().port;
  const pub = (path, opts = {}) => request(path, { bearer: '', host: 'pc.example.ts.net:10000', port: publicPort, ...opts });

  const issued = await post('chat/photo', { id: 'chat-2', msg: 'msg-14' });
  assert.equal(issued.status, 200);
  const url = new URL(issued.data.url);
  assert.equal(url.origin, PUBLIC_ORIGIN);
  const path = url.pathname;
  const token = path.slice(PHOTO_PATH.length);

  const head = await pub(path, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.bytes, 0);
  assert.equal(head.headers['content-type'], 'image/jpeg');
  assert.equal(head.headers['content-length'], String(FAKE_JPEG.length));
  assert.equal(head.headers['cache-control'], 'no-store');
  assert.equal(head.headers['x-content-type-options'], 'nosniff');

  for (let i = 0; i < 3; i++) {
    const image = await pub(path);
    assert.equal(image.status, 200);
    assert.deepEqual(image.body, FAKE_JPEG);
  }
  assert.equal((await pub(path)).status, 404);

  const second = await post('chat/photo', { id: 'chat-2', msg: 'msg-10' });
  const secondPath = new URL(second.data.url).pathname;
  time += 59_999;
  assert.equal((await pub(secondPath)).status, 200);
  time += 1;
  assert.equal((await pub(secondPath)).status, 404);

  for (const bad of [
    { path: PHOTO_PATH + 'A'.repeat(22), method: 'GET' },
    { path, method: 'POST', data: {} },
    { path: '/api/watch/chats', method: 'GET' },
    { path: '/api/chat/list', method: 'GET' },
    { path: '/healthz', method: 'GET' },
    { path: '/api/watch/img/../chats', method: 'GET' },
    { path: '/api/watch/img/%2e%2e/chats', method: 'GET' },
  ]) {
    assert.equal((await pub(bad.path, { method: bad.method, data: bad.data })).status, 404, bad.path);
  }

  // Age prior hits out of the rate window; 60 counted requests then the 61st is 429 without growing hits.
  time += 60_001;
  for (let i = 0; i < PUBLIC_IMAGE_RATE; i++) {
    assert.equal((await pub('/api/watch/chats')).status, 404);
  }
  assert.equal(server.watchPublicImages.hitCount, PUBLIC_IMAGE_RATE);
  assert.equal((await pub('/api/watch/chats')).status, 429);
  assert.equal(server.watchPublicImages.hitCount, PUBLIC_IMAGE_RATE);

  const log = logs.join('\n');
  assert(!log.includes(token));
  assert(logs.some(line => PUBLIC_LOG.test(line) && line.includes(' 200 HEAD ')));
  assert(logs.some(line => PUBLIC_LOG.test(line) && line.includes(' 200 GET ')));
});

test('public image rate cap keeps at most 60 counted hits under a flood', async t => {
  let time = AT;
  const { post, request, server } = await serve(t, {
    photos: { 'msg-14': Buffer.from('photo fourteen') },
    watch: {
      ffmpeg: () => 'fixture-ffmpeg',
      now: () => time,
      async photoConvert() { return { jpeg: FAKE_JPEG, w: 1, h: 1, src: { w: 1, h: 1 } }; },
      publicImages: { port: 0, origin: PUBLIC_ORIGIN },
    },
  });
  const listener = server.watchPublicImages;
  const publicPort = listener.server.address().port;
  const pub = (path, opts = {}) => request(path, { bearer: '', host: 'pc.example.ts.net:10000', port: publicPort, ...opts });

  for (let i = 0; i < 1000; i++) {
    const status = (await pub('/api/watch/chats')).status;
    if (i < PUBLIC_IMAGE_RATE) assert.equal(status, 404, `request ${i + 1}`);
    else assert.equal(status, 429, `request ${i + 1}`);
    assert(listener.hitCount <= PUBLIC_IMAGE_RATE, `hitCount ${listener.hitCount} after ${i + 1}`);
  }
  assert.equal(listener.hitCount, PUBLIC_IMAGE_RATE);

  time += 60_001;
  assert.equal(listener.hitCount, 0);
  const path = new URL((await post('chat/photo', { id: 'chat-2', msg: 'msg-14' })).data.url).pathname;
  assert.equal((await pub(path)).status, 200);
  assert.equal(listener.hitCount, 1);
});

test('public image suppressed refusals log the real count when the window drains', async t => {
  let time = AT;
  const { request, logs, server } = await serve(t, {
    photos: { 'msg-14': Buffer.from('photo fourteen') },
    watch: {
      ffmpeg: () => 'fixture-ffmpeg',
      now: () => time,
      async photoConvert() { return { jpeg: FAKE_JPEG, w: 1, h: 1, src: { w: 1, h: 1 } }; },
      publicImages: { port: 0, origin: PUBLIC_ORIGIN },
    },
  });
  const publicPort = server.watchPublicImages.server.address().port;
  const pub = () => request('/api/watch/chats', { bearer: '', host: 'pc.example.ts.net:10000', port: publicPort });

  for (let i = 0; i < 25; i++) assert.equal((await pub()).status, 404);
  const during = logs.filter(line => line.includes('public /api/watch/img/*'));
  assert.equal(during.filter(line => /\s404\s/.test(line)).length, 10);
  assert.equal(during.filter(line => line.includes('refused-suppressed')).length, 0);

  time += 60_001;
  assert.equal((await pub()).status, 404);
  const summary = logs.filter(line => line.includes('refused-suppressed'));
  assert.equal(summary.length, 1);
  assert.equal(summary[0], '[watch] public /api/watch/img/* refused-suppressed count=15');
  // The refusal that drained the window is logged normally after the summary.
  assert(logs.at(-1).includes(' 404 '));
});

test('tailscale-funnel-request is outside the private-host gate on watch, chat and img routes', async t => {
  const { get, request, post } = await serve(t, {
    photos: { 'msg-14': Buffer.from('photo fourteen') },
    watch: { ffmpeg: () => 'fixture-ffmpeg', async photoConvert() { return { jpeg: FAKE_JPEG, w: 1, h: 1, src: { w: 1, h: 1 } }; } },
  });
  const link = (await post('chat/photo', { id: 'chat-2', msg: 'msg-14' })).data.url;
  for (const [path, bearer, body] of [
    ['/api/watch/hello', undefined, error('private-route')],
    ['/api/chat/list', PAIR, { error: 'private-route' }],
    [link, '', error('private-route')],
  ]) {
    const refused = await request(path, { headers: { 'tailscale-funnel-request': '?1' }, bearer });
    assert.equal(refused.status, 403, path);
    assert.deepEqual(refused.data, body);
  }
  assert.equal((await get('hello')).status, 200);
  assert.equal((await request('/api/chat/list', { bearer: PAIR })).status, 200);
  assert.equal((await request(link, { bearer: '' })).status, 200);
});
