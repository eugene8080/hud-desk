import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { validateChoice } from '../bridge/choices.mjs';
import { executable } from '../bridge/platform.mjs';
import { createBridge } from '../bridge/server.mjs';
import { BRIDGE_VERSION } from '../bridge/version.mjs';
import { watchKey } from '../bridge/watch-key.mjs';
import { pcmWav } from '../bridge/whisper.mjs';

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
  const key = await keys.replace();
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
  Object.assign(messages[14], { type: 'IMAGE', text: '' });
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
    async transcribePcm(pcm, lang) {
      audio.push({ pcm, lang });
      return { text: lang === 'yue' ? '廣東話' : 'Detected speech', language: lang === 'auto' ? 'yue' : lang };
    },
  };
  const server = createBridge({
    token: PAIR, privateHosts: [HOST], localAgentsConfig: false,
    beeperConfig: options.beeperConfig ?? {}, mailConfig: null, readerConfig: { enabled: false }, orcaClient: orca,
    beeperOptions: { speech, clientOptions: { readToken: async () => 'fixture-beeper-token', async transport(url, init) {
      if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'wa', network: 'WhatsApp' }, { accountID: 'signal', network: 'Signal' }]);
      if (url.pathname === '/v1/chats') return Response.json({ items: chats });
      if (url.pathname === '/v1/chats/chat-2/messages' && init.method === 'GET') return Response.json({ items: [...messages].reverse() });
      if (url.pathname === '/v1/chats/chat-2/messages' && init.method === 'POST') {
        writes.push(['chat', JSON.parse(init.body)]);
        return Response.json({ pendingMessageID: 'fixture-pending' });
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
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = (path, { bearer = key, host = HOST, method = 'GET', data, headers = {}, chunked = false } = {}) => {
    const body = Buffer.isBuffer(data) ? data : data === undefined ? null : Buffer.from(JSON.stringify(data));
    return new Promise((resolve, reject) => {
      const req = httpRequest({ hostname: '127.0.0.1', port: server.address().port, path, method, headers: {
        host, ...(bearer && { authorization: 'Bearer ' + bearer }),
        ...(body && { 'content-type': Buffer.isBuffer(data) ? 'application/octet-stream' : 'application/json' }),
        ...(body && !chunked && { 'content-length': body.length }), ...headers,
      } }, async res => {
        try {
          const parts = [];
          for await (const chunk of res) parts.push(chunk);
          const bytes = Buffer.concat(parts);
          assert(bytes.length <= (path === '/api/watch/summary' ? 160 : 8192));
          resolve({ status: res.statusCode, data: bytes.length ? JSON.parse(bytes) : null, bytes: bytes.length, headers: res.headers });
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
    get, post, request, keys, key, keyFile, logs, writes, audio,
    closeMenu() { menu = null; }, advance(ms) { time += ms; },
  };
}

test('watch key stores only a hash and rotation and revocation take effect on a running bridge', async t => {
  const { get, request, key, keyFile, keys, logs } = await serve(t, { watch: { ffmpeg: () => 'fixture-decoder' } });
  assert.deepEqual((await get('hello')).data, {
    ok: true, v: 1, bridge: BRIDGE_VERSION, coding: true, chat: true, transcribe: true, langs: ['en', 'yue', 'auto'],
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
  assert.deepEqual((await get('hello')).data.langs, []);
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

test('coding projects attention order, sanitized history and menu choices, and guards all writes', async t => {
  const { get, post, closeMenu, writes } = await serve(t);
  const { items } = (await get('coding')).data;
  assert.equal(items.length, 12);
  assert.deepEqual(items[0], { h: 'session-14', t: '海'.repeat(39) + '…', a: 'cursor', s: 'ask', age: 14 });
  assert.deepEqual(items[1], { h: 'session-0', t: '海'.repeat(39) + '…', a: 'claude', s: 'work', age: 0 });
  assert.equal(items[4].a, 'other');
  const h = 'session-0';
  const thread = (await get('coding/thread?h=' + h)).data;
  assert.deepEqual(Object.keys(thread), ['h', 't', 's', 'lines', 'older', 'menu', 'replies']);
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
  const { msgs, name } = (await get('chat?id=' + id)).data;
  assert.equal(name, '海'.repeat(31) + '…');
  assert.equal(msgs.length, 12);
  assert.deepEqual(msgs.map(row => row.id), Array.from({ length: 12 }, (_, i) => 'msg-' + (i + 3)));
  assert.equal(msgs[8].text, '海'.repeat(399) + '…');
  assert.equal(msgs[9].voice, true);
  assert(msgs[9].text.startsWith('voice note'));
  assert.equal(msgs[10].voice, true);
  assert.equal(msgs[10].text, null);
  assert.deepEqual(msgs[11], { id: 'msg-14', me: true, from: 'Avery ' + '海'.repeat(17) + '…', text: '[photo]', voice: false, at: AT / 1000 + 14 });
  const { text } = (await post('chat/transcribe', { id, msg: 'msg-12' })).data;
  assert.equal(text.length, 1000);
  assert(text.endsWith('…'));
  assert.deepEqual((await post('chat/send', { id, text: 'Fixture message' })).data, { ok: true });
  assert.deepEqual((await post('chat/read', { id })).data, { ok: true });
  assert.deepEqual(writes, [['chat', { text: 'Fixture message' }], ['read', {}]]);
  assert(!logs.join('\n').includes('Fixture message'));
  assert(!logs.join('\n').includes('voice note'));
  assert(!logs.join('\n').includes('海'));
});

test('watch refreshes summary after 30 seconds and bounds a hung refresh', async t => {
  let calls = 0, hang = false;
  const { get, advance } = await serve(t, { orca: { async listThreads() {
    calls++;
    if (hang) return new Promise(() => {});
    return [{ state: 'busy' }, { needsYouAt: AT }];
  } } });
  assert.deepEqual((await get('summary')).data, { v: 1, ask: 1, work: 1, unread: 2, at: AT / 1000 });
  const initialCalls = calls;
  hang = true;
  advance(29_999);
  assert.equal((await get('summary')).data.at, AT / 1000);
  assert.equal(calls, initialCalls);
  advance(1);
  const started = performance.now();
  const answers = await Promise.all([get('summary'), get('summary')]);
  assert(performance.now() - started < 3000, 'summary exceeded 3 seconds');
  assert.equal(calls, initialCalls + 1);
  for (const answer of answers) {
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data, { v: 1, ask: 0, work: 0, unread: 0, at: 0, stale: true });
  }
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
  assert.deepEqual(language.data, error('lang-unsupported'));
  assert.equal(language.status, 400);
  for (const fmt of ['ogg', 'wav', 'mp3']) {
    const response = await post('transcribe?lang=en&fmt=' + fmt, junk);
    assert.equal(response.status, 415);
    assert.deepEqual(response.data, error('bad-audio'));
  }
  for (const chunked of [false, true]) {
    const response = await post('transcribe?fmt=wav', Buffer.alloc(1024 * 1024 + 1), { chunked });
    assert.equal(response.status, 413);
    assert.deepEqual(response.data, error('too-large'));
  }
  assert.deepEqual(audio, []);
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
      assert.deepEqual(response.data, { text, lang: detected, ms: 0 });
      assert.equal(audio.at(-1).lang, lang);
      assert.equal(audio.at(-1).pcm.length, 16_000);
    }
    const tooLong = await post('transcribe?fmt=ogg', tone('ogg', 60.5));
    assert.equal(tooLong.status, 413);
    assert.deepEqual(tooLong.data, error('too-large'));
    const wrongCodec = await post('transcribe?fmt=ogg', tone('ogg', 0.5, 'libvorbis'));
    assert.equal(wrongCodec.status, 415);
    assert.equal((await post('transcribe?fmt=wav', ogg)).status, 415);
    assert.equal(audio.length, 4);
    assert(!logs.join('\n').includes('Invented speech'));
  });
