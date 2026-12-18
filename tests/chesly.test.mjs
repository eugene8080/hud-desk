// Chesly phone-side Messaging & Email source tests against a fake local Chesly HTTP/SSE server
// mirroring agents.chesly.app/docs and api.chesly.app/v1/openapi.json (2026-12-15).
// Invented people and example.com/example.org addresses only. No live Chesly calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadI18n } from './load-i18n.mjs';
import { appLoader } from './app-loader.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const { exports: i18n } = loadI18n();
const load = appLoader({ stubs: { i18n }, globals: { fetch, AbortController, TextDecoder, TextEncoder, URL, URLSearchParams, crypto } });

const cheslyMod = load('chesly');
const { CheslyClient, CheslyError, createSseParser, resolveCheslyOrigin, scrubCheslyText, CHESLY_ORIGIN, CHESLY_KEYS_URL, CHESLY_DISCOUNT_CODE } = cheslyMod;
const { createPhoneChesly } = load('phone-chesly');
const { PhoneAi, deskAi } = load('ai-phone');
const { createHudFeed } = load('hud-home/hud-feed');

const FULL_KEY = 'ck_live_0000111122223333444455556666777788889999full';
const READ_KEY = 'ck_live_0000111122223333444455556666777788889999read';
const NOPLAN_KEY = 'ck_live_0000111122223333444455556666777788889999free';

// Tiny 1x1 PNG bytes for media download checks.
const TINY_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);

function problem(res, status, code, title, detail, extra = {}) {
  const body = JSON.stringify({
    type: `https://agents.chesly.app/docs/errors#${code}`,
    title,
    status,
    detail,
    code,
    request_id: 'req-test-0001',
    ...extra,
  });
  const headers = {
    'Content-Type': 'application/problem+json',
    'Chesly-Version': '2026-11-01',
    'Access-Control-Allow-Origin': '*',
  };
  if (extra.retry_after !== undefined) headers['Retry-After'] = String(extra.retry_after);
  res.writeHead(status, headers).end(body);
}

async function startFakeChesly(overrides = {}) {
  const calls = [];
  const sentMessages = [];
  const idempotency = new Map();
  let streamRequests = 0;
  let streamClients = [];

  const accounts = [
    { id: 'acct_wa1', network: 'whatsapp', display_name: 'Sam Reyes', status: 'connected', connected_at: '2026-12-01T10:00:00Z' },
    { id: 'acct_sig1', network: 'signal', display_name: 'Sam Reyes', status: 'connected', connected_at: '2026-12-01T10:05:00Z' },
    { id: 'acct_em1', network: 'email', display_name: 'sam@example.com', status: 'connected', connected_at: '2026-12-01T10:10:00Z' },
  ];

  const chats = [
    {
      id: 'chat_wa_1', account_id: 'acct_wa1', network: 'whatsapp', name: 'Nora Lin',
      type: 'dm', unread_count: 2, is_marked_unread: false, last_message_at: '2026-12-15T18:30:00Z',
      is_archived: false, is_pinned: false, is_muted: false, is_message_request: false, member_count: 2,
    },
    {
      id: 'chat_sig_1', account_id: 'acct_sig1', network: 'signal', name: 'Harbour Crew',
      type: 'group', unread_count: 0, is_marked_unread: true, last_message_at: '2026-12-15T17:45:00Z',
      is_archived: false, is_pinned: false, is_muted: false, is_message_request: false, member_count: 4,
    },
    {
      id: 'chat_req_1', account_id: 'acct_wa1', network: 'whatsapp', name: 'Unknown Sender',
      type: 'dm', unread_count: 1, is_marked_unread: false, last_message_at: '2026-12-15T16:00:00Z',
      is_archived: false, is_pinned: false, is_muted: false, is_message_request: true, member_count: 2,
    },
    {
      id: 'chat_em_1', account_id: 'acct_em1', network: 'email', name: 'Ferry schedule update',
      type: 'dm', unread_count: 1, is_marked_unread: false, last_message_at: '2026-12-15T18:20:00Z',
      is_archived: false, is_pinned: false, is_muted: false, is_message_request: false, member_count: 2,
    },
  ];

  const messagesByChat = {
    chat_wa_1: [
      {
        id: 'msg_wa_2', chat_id: 'chat_wa_1', sender: { name: 'Nora Lin', is_me: false },
        text: 'See you at the dock at 7', truncated: false, type: 'text', media: null,
        sent_at: '2026-12-15T18:30:00Z', edited: false, deleted: false, reply_to: null, delivery: null,
      },
      {
        id: 'msg_wa_img', chat_id: 'chat_wa_1', sender: { name: 'Nora Lin', is_me: false },
        text: 'Pier view', truncated: false, type: 'image',
        media: { id: 'media_img_1', mime_type: 'image/png', file_name: 'pier.png' },
        sent_at: '2026-12-15T18:28:00Z', edited: false, deleted: false, reply_to: null, delivery: null,
      },
      {
        id: 'msg_wa_voice', chat_id: 'chat_wa_1', sender: { name: 'Nora Lin', is_me: false },
        text: '', truncated: false, type: 'audio',
        media: { id: 'media_aud_1', mime_type: 'audio/ogg', file_name: 'note.ogg' },
        sent_at: '2026-12-15T18:25:00Z', edited: false, deleted: false, reply_to: null, delivery: null,
      },
    ],
    chat_em_1: [
      {
        id: 'msg_em_1', chat_id: 'chat_em_1', sender: { name: 'Port Authority', is_me: false },
        text: 'The 19:15 sailing leaves from Slip 4.', truncated: false, type: 'text', media: null,
        sent_at: '2026-12-15T18:20:00Z', edited: false, deleted: false, reply_to: null, delivery: null,
        email: {
          subject: 'Ferry schedule update',
          from: { name: 'Port Authority', address: 'notices@example.org' },
          to: [{ name: 'Sam Reyes', address: 'sam@example.com' }],
          cc: [],
          attachments: [
            { id: 'media_em_img', file_name: 'map.png', mime_type: 'image/png', size: 1200 },
            { id: 'media_em_pdf', file_name: 'timetable.pdf', mime_type: 'application/pdf', size: 42000 },
          ],
        },
      },
    ],
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const auth = req.headers.authorization || '';
    calls.push({
      method: req.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams.entries()),
      auth,
      lastEventId: req.headers['last-event-id'] || null,
      idempotencyKey: req.headers['idempotency-key'] || null,
    });

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': req.headers.origin || '*',
        'Access-Control-Allow-Headers': 'authorization,content-type,idempotency-key,last-event-id',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
      }).end();
      return;
    }

    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const keyInfo = token === FULL_KEY
      ? { scope: 'full', plan: overrides.fullPlan ?? 'starter', status: 'active' }
      : token === READ_KEY
        ? { scope: 'read', plan: 'read', status: 'active' }
        : token === NOPLAN_KEY
          ? { scope: 'full', plan: null, status: 'none' }
          : null;

    if (!keyInfo) {
      return problem(res, 401, 'invalid_api_key', 'The API key is missing or not valid.', 'Provide a valid Bearer key.');
    }

    const json = (status, data, extra = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Chesly-Version': '2026-11-01',
        'Access-Control-Allow-Origin': req.headers.origin || '*',
        ...extra,
      }).end(JSON.stringify(data));
    };

    if (req.method === 'GET' && url.pathname === '/v1/me') {
      return json(200, {
        key: { id: 'key_1', name: 'HUD Desk test', scope: keyInfo.scope, api_version: '2026-11-01' },
        user: { id: 'usr_1' },
        limits: { requests_per_second: 5, requests_per_minute: 300, api_keys: 100, webhooks: 5, event_streams: 2, event_retention_days: 1 },
        usage: { period_start: '2026-12-01T00:00:00Z', calls: 12 },
        plan: { plan: keyInfo.plan, status: keyInfo.status },
      });
    }

    if (keyInfo.plan === null) {
      return problem(res, 402, 'api_plan_required', 'An API plan is required.', 'Start a 7-day trial.');
    }

    if (req.method === 'GET' && url.pathname === '/v1/accounts') {
      return json(200, { accounts });
    }

    if (req.method === 'GET' && url.pathname === '/v1/chats') {
      const network = url.searchParams.get('network');
      const accountId = url.searchParams.get('account_id');
      const unread = url.searchParams.get('unread');
      const sort = url.searchParams.get('sort') || 'recent';
      const limit = Number(url.searchParams.get('limit') || 50);
      const cursor = url.searchParams.get('cursor');

      // Chesly opt-in email contract: email is excluded unless network=email or email account_id.
      let list = chats.filter(c => {
        if (network) return c.network === network;
        if (accountId) return c.account_id === accountId;
        return c.network !== 'email';
      });
      if (accountId) list = list.filter(c => c.account_id === accountId);
      if (unread === 'true') list = list.filter(c => c.unread_count > 0 || c.is_marked_unread);
      if (sort === 'unread') {
        list = [...list].sort((a, b) => Number(b.unread_count > 0 || b.is_marked_unread) - Number(a.unread_count > 0 || a.is_marked_unread));
      }
      const start = cursor ? Number(cursor) : 0;
      const page = list.slice(start, start + limit);
      const nextCursor = start + limit < list.length ? String(start + limit) : null;
      return json(200, { chats: page, next_cursor: nextCursor });
    }

    if (req.method === 'GET' && url.pathname === '/v1/catch_up') {
      const network = url.searchParams.get('network');
      const list = chats.filter(c => (network ? c.network === network : c.network !== 'email') && (c.unread_count > 0 || c.is_marked_unread));
      return json(200, {
        chats: list.map(c => ({ chat: c, messages: messagesByChat[c.id] || [] })),
        truncated: false,
      });
    }

    const msgListMatch = req.method === 'GET' && url.pathname.match(/^\/v1\/chats\/([^/]+)\/messages$/);
    if (msgListMatch) {
      const chatId = decodeURIComponent(msgListMatch[1]);
      return json(200, { messages: messagesByChat[chatId] || [], next_cursor: null });
    }

    const sendMatch = req.method === 'POST' && url.pathname.match(/^\/v1\/chats\/([^/]+)\/messages$/);
    if (sendMatch) {
      if (keyInfo.scope !== 'full' || keyInfo.plan === 'read') {
        return problem(res, 403, 'insufficient_scope', 'This API key does not allow this request.', 'Read-only key cannot POST.');
      }
      const chatId = decodeURIComponent(sendMatch[1]);
      const target = chats.find(c => c.id === chatId);
      if (target?.is_message_request) {
        return problem(res, 409, 'message_request', 'This chat is a message request.', 'Accept in app first.');
      }
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const idem = req.headers['idempotency-key'];
      if (idem && idempotency.has(idem)) {
        return json(201, idempotency.get(idem), { 'Idempotent-Replayed': 'true' });
      }
      const created = {
        id: `msg_sent_${sentMessages.length + 1}`,
        chat_id: chatId,
        sender: { name: 'Sam Reyes', is_me: true },
        text: body.text || '',
        truncated: false, type: 'text', media: null,
        sent_at: '2026-12-15T18:35:00Z', edited: false, deleted: false, reply_to: null,
        delivery: { status: 'queued', error: null, updated_at: '2026-12-15T18:35:00Z' },
      };
      sentMessages.push(created);
      if (idem) idempotency.set(idem, created);
      return json(201, created);
    }

    const readMatch = req.method === 'POST' && url.pathname.match(/^\/v1\/chats\/([^/]+)\/read$/);
    if (readMatch) {
      if (keyInfo.scope !== 'full' || keyInfo.plan === 'read') {
        return problem(res, 403, 'insufficient_scope', 'This API key does not allow this request.', 'Read-only key cannot mark read.');
      }
      return json(200, { read: true, receipt_sent: true });
    }

    const transcriptMatch = req.method === 'POST' && url.pathname.match(/^\/v1\/messages\/([^/]+)\/transcript$/);
    if (transcriptMatch) {
      if (keyInfo.scope !== 'full' || keyInfo.plan === 'read') {
        return problem(res, 403, 'insufficient_scope', 'This API key does not allow this request.', 'Read-only key cannot transcribe.');
      }
      if (keyInfo.plan === 'starter') {
        return problem(res, 402, 'transcription_limit_reached', 'Transcription minutes used.', 'Starter has no transcription minutes.');
      }
      return json(200, {
        message_id: decodeURIComponent(transcriptMatch[1]),
        text: 'Running five minutes late to the ferry.',
        language: 'en',
        duration_seconds: 4.2,
        cached: false,
      });
    }

    const mediaMatch = req.method === 'GET' && url.pathname.match(/^\/v1\/media\/([^/]+)$/);
    if (mediaMatch) {
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Access-Control-Allow-Origin': req.headers.origin || '*',
      }).end(Buffer.from(TINY_PNG));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/messages/search') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const network = url.searchParams.get('network');
      const hits = [];
      for (const c of chats) {
        if (network ? c.network !== network : c.network === 'email') continue;
        for (const m of messagesByChat[c.id] || []) {
          if ((m.text || '').toLowerCase().includes(q) || (m.email?.subject || '').toLowerCase().includes(q)) {
            hits.push({ ...m, chat_name: c.name, network: c.network });
          }
        }
      }
      return json(200, { messages: hits });
    }

    if (req.method === 'GET' && url.pathname === '/v1/events/stream') {
      streamRequests++;
      if (overrides.streamHandler) {
        return overrides.streamHandler(req, res, streamRequests, { problem, url });
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': req.headers.origin || '*',
      });
      res.write('retry: 3000\n\n');
      res.write('id: evt_init\n\n');
      res.write(': ping\n\n');
      streamClients.push(res);
      req.on('close', () => { streamClients = streamClients.filter(r => r !== res); });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/events') {
      if (overrides.pollHandler) return overrides.pollHandler(req, res, { json, problem, url });
      return json(200, {
        events: [
          {
            id: 'evt_poll_1',
            type: 'message.received',
            timestamp: '2026-12-15T18:40:00Z',
            data: {
              message: { id: 'msg_poll_1', chat_id: 'chat_wa_1', sender: { name: 'Nora Lin', is_me: false }, text: 'On the boat now', truncated: false, type: 'text', media: null, sent_at: '2026-12-15T18:40:00Z', edited: false, deleted: false, reply_to: null, delivery: null },
              chat: { id: 'chat_wa_1', name: 'Nora Lin', network: 'whatsapp', type: 'dm' },
            },
          },
        ],
        next_cursor: 'evt_poll_1',
        has_more: false,
      });
    }

    return problem(res, 404, 'not_found', 'Not found.', `Unknown route ${url.pathname}`);
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    calls,
    sentMessages,
    chats,
    messagesByChat,
    pushSse(chunk) { for (const r of streamClients) r.write(chunk); },
    closeStreams() { for (const r of [...streamClients]) r.end(); streamClients = []; },
    async close() {
      for (const r of [...streamClients]) r.end();
      server.close();
      await once(server, 'close');
    },
  };
}

function makePrefs(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get: async k => map.get(k) ?? '',
    set: async (k, v) => { map.set(k, v); return true; },
  };
}

test('Chesly origin pinning refuses arbitrary HTTPS origins and scrubs keys from error strings', () => {
  assert.equal(resolveCheslyOrigin(), CHESLY_ORIGIN);
  assert.equal(resolveCheslyOrigin('https://evil.example.org'), CHESLY_ORIGIN);
  assert.equal(resolveCheslyOrigin('http://127.0.0.1:4321'), 'http://127.0.0.1:4321');
  assert.equal(resolveCheslyOrigin('http://localhost:4321/'), 'http://localhost:4321');

  const scrubbed = scrubCheslyText(`Authorization: Bearer ${FULL_KEY} leaked ${READ_KEY}`, FULL_KEY);
  assert.ok(!scrubbed.includes(FULL_KEY));
  assert.ok(!scrubbed.includes(READ_KEY));
  assert.ok(!scrubbed.includes('000011112222'));
});

test('Chesly lists chats (excluding email), reads messages/photos/voice notes, and opts into network=email', async () => {
  const fake = await startFakeChesly({ fullPlan: 'personal' });
  try {
    const decodedImages = [];
    const client = new CheslyClient({
      prefs: makePrefs(),
      origin: fake.origin,
      decodeImage: async (bytes, mime, req) => {
        decodedImages.push({ size: bytes.byteLength, mime, req });
        return { width: 576, height: 288, data: 'AAAA', mean: 0.5, view: req?.view ?? 'fit', regions: 1, region: 0 };
      },
    });
    const me = await client.setKey(FULL_KEY);
    assert.equal(me.key.scope, 'full');
    assert.equal(client.canWrite(), true);
    assert.equal(client.canReply(), false, 'Allow replies is OFF by default');

    // Networks list excludes email.
    const nets = await client.chat.networks();
    assert.deepEqual([...nets], ['Signal', 'WhatsApp']);

    // Chat list excludes email; unread counts & is_marked_unread mapped cleanly.
    const page = await client.chat.list([], 0, 10, 'recent');
    assert.equal(page.items.length, 3);
    assert.ok(page.items.every(c => c.network !== 'Email'));
    assert.equal(page.items[0].title, 'Nora Lin');
    assert.equal(page.items[0].unread, true);
    assert.equal(page.items[0].unreadCount, 2);
    assert.equal(page.items[0].readOnly, true, 'readOnly while Allow replies is OFF');
    assert.equal(page.items[1].title, 'Harbour Crew');
    assert.equal(page.items[1].unread, true, 'is_marked_unread counts as unread even when unread_count is 0');

    // Single-network filter passes network=whatsapp.
    const waOnly = await client.chat.list(['WhatsApp'], 0, 10, 'recent');
    assert.ok(waOnly.items.every(c => c.network === 'WhatsApp'));
    assert.ok(fake.calls.some(c => c.path === '/v1/chats' && c.query.network === 'whatsapp'));

    // Messages map text, photo (with media download), and voice note (with transcript).
    const conv = await client.chat.messages('chat_wa_1');
    assert.equal(conv.messages.length, 3);
    const photo = conv.messages.find(m => m.id === 'msg_wa_img');
    assert.equal(photo.media, 'Photo');
    assert.equal(photo.image, true);
    const imgAnswer = await client.chat.image('chat_wa_1', 'msg_wa_img', { view: 'fit' });
    assert.equal(imgAnswer.width, 576);
    assert.equal(decodedImages.length, 1);
    assert.equal(decodedImages[0].size, TINY_PNG.byteLength);

    const voice = conv.messages.find(m => m.id === 'msg_wa_voice');
    assert.equal(voice.media, 'Voice');
    assert.equal(voice.voice.id, 'msg_wa_voice');
    const transcript = await client.chat.transcribe('chat_wa_1', 'msg_wa_voice');
    assert.match(transcript.text, /ferry/);

    // Email opt-in passes network=email on accounts/labels/threads/search.
    const mailAccounts = await client.mail.accounts();
    assert.equal(mailAccounts.length, 1);
    assert.equal(mailAccounts[0].address, 'sam@example.com');
    assert.equal(mailAccounts[0].provider, 'chesly');

    const labels = await client.mail.labels('acct_em1');
    assert.deepEqual(JSON.parse(JSON.stringify(labels.map(l => [l.id, l.unread]))), [['INBOX', 1]]);

    const threads = await client.mail.threads(['acct_em1:INBOX'], 0, 8);
    assert.equal(threads.items.length, 1);
    assert.equal(threads.items[0].subject, 'Ferry schedule update');
    assert.equal(threads.items[0].from, 'Port Authority');
    assert.equal(threads.items[0].hasPdf, true);
    assert.ok(fake.calls.some(c => c.path === '/v1/chats' && c.query.network === 'email'));

    const thread = await client.mail.thread('acct_em1', 'chat_em_1');
    assert.equal(thread.subject, 'Ferry schedule update');
    assert.equal(thread.messages[0].images.length, 1);
    assert.equal(thread.messages[0].pdfs[0].name, 'timetable.pdf');
    await client.mail.image('acct_em1', 'msg_em_1', { part: 'media_em_img' }, { view: 'fit' });
    assert.equal(decodedImages.length, 2);
  } finally {
    await fake.close();
  }
});

test('Chesly replies require Full access + Allow replies, send with Idempotency-Key, and surface 403 insufficient_scope as Read-only key', async () => {
  const fake = await startFakeChesly({ fullPlan: 'starter' });
  try {
    const prefs = makePrefs();
    const client = new CheslyClient({ prefs, origin: fake.origin });

    // 1. Read-only key: canWrite() is false, sending gets 403 insufficient_scope, mark-read skips POST.
    await client.setKey(READ_KEY);
    assert.equal(client.isReadOnlyKey(), true);
    assert.equal(client.canWrite(), false);
    await client.setAllowReplies(true);
    assert.equal(client.canReply(), false);
    // Direct send attempt against server proves 403 insufficient_scope is preserved.
    await assert.rejects(
      () => client.chat.send('chat_wa_1', 'hello'),
      err => err instanceof CheslyError && err.status === 403 && err.code === 'insufficient_scope',
    );
    // Mark-read does NOT POST when read-only.
    const postReadsBefore = fake.calls.filter(c => c.path.endsWith('/read')).length;
    await client.chat.read('chat_wa_1');
    assert.equal(fake.calls.filter(c => c.path.endsWith('/read')).length, postReadsBefore);

    // 2. Full access key with Allow replies OFF: blocks send locally.
    await client.setAllowReplies(false);
    await client.setKey(FULL_KEY);
    assert.equal(client.canWrite(), true);
    assert.equal(client.canReply(), false);
    await assert.rejects(
      () => client.chat.send('chat_wa_1', 'blocked while off'),
      err => err instanceof CheslyError && err.code === 'replies_disabled',
    );

    // 3. Full access key with Allow replies ON: sends with Idempotency-Key, message_request stays readOnly.
    await client.setAllowReplies(true);
    assert.equal(client.canReply(), true);
    const list = await client.chat.list([], 0, 10);
    assert.equal(list.items.find(c => c.id === 'chat_wa_1').readOnly, false);
    assert.equal(list.items.find(c => c.id === 'chat_req_1').readOnly, true);

    const sent = await client.chat.send('chat_wa_1', 'On my way!', 'idem-test-1');
    assert.equal(sent.ok, true);
    assert.equal(sent.message.delivery.status, 'queued');
    assert.equal(fake.sentMessages.length, 1);
    assert.ok(fake.calls.some(c => c.method === 'POST' && c.path === '/v1/chats/chat_wa_1/messages' && c.idempotencyKey === 'idem-test-1'));

    // 4. Starter plan transcription returns 402 transcription_limit_reached.
    await assert.rejects(
      () => client.chat.transcribe('chat_wa_1', 'msg_wa_voice'),
      err => err instanceof CheslyError && err.status === 402 && err.code === 'transcription_limit_reached',
    );
  } finally {
    await fake.close();
  }
});

test('Chesly live event stream uses fetch() with Authorization, Last-Event-ID resume, dedup, and polling fallback on 429 too_many_streams', async () => {
  const received = [];
  let mode = 'stream';
  const fake = await startFakeChesly({
    streamHandler(req, res, attempt, { problem }) {
      if (mode === 'too_many') {
        return problem(res, 429, 'too_many_streams', 'Too many streams.', 'Max 2 open.', { retry_after: 0 });
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write('retry: 3000\n\n');
      if (attempt === 1) {
        res.write('id: evt_1\n\n');
        res.write(': ping\n\n');
        const evt = {
          id: 'evt_2', type: 'message.received', timestamp: '2026-12-15T18:31:00Z',
          data: { chat: { id: 'chat_wa_1', name: 'Nora Lin', network: 'whatsapp', type: 'dm' }, message: { id: 'm2', text: 'Hi' } },
        };
        res.write(`id: evt_2\nevent: message.received\ndata: ${JSON.stringify(evt)}\n\n`);
        // Duplicate event id must be ignored.
        res.write(`id: evt_2\nevent: message.received\ndata: ${JSON.stringify(evt)}\n\n`);
      } else {
        const evt3 = {
          id: 'evt_3', type: 'chat.read', timestamp: '2026-12-15T18:32:00Z',
          data: { chat_id: 'chat_wa_1', last_read_message_id: 'm2' },
        };
        res.write(`id: evt_3\nevent: chat.read\ndata: ${JSON.stringify(evt3)}\n\n`);
      }
    },
  });

  try {
    const timers = [];
    const client = new CheslyClient({
      prefs: makePrefs(),
      origin: fake.origin,
      onEvent: evt => received.push(evt),
      setTimer: (fn, ms) => { const h = setTimeout(fn, Math.min(ms, 40)); timers.push(h); return h; },
      clearTimer: h => clearTimeout(h),
    });
    await client.setKey(FULL_KEY);
    client.startStream();

    // Wait for first SSE event.
    for (let i = 0; i < 40 && received.length < 1; i++) await new Promise(r => setTimeout(r, 20));
    assert.equal(received.length, 1, 'duplicate evt_2 deduped to 1 delivery');
    assert.equal(received[0].id, 'evt_2');

    const firstStreamCall = fake.calls.find(c => c.path === '/v1/events/stream');
    assert.equal(firstStreamCall.auth, `Bearer ${FULL_KEY}`);
    assert.ok(firstStreamCall.query.networks.includes('email'), 'stream requests email opt-in alongside connected chat networks');

    // Pause + resume sends Last-Event-ID: evt_2.
    client.pauseStream();
    assert.equal(client.status().streamState, 'paused');
    client.resumeStream();
    for (let i = 0; i < 40 && received.length < 2; i++) await new Promise(r => setTimeout(r, 20));
    assert.equal(received.length, 2);
    assert.equal(received[1].id, 'evt_3');
    const streamCalls = fake.calls.filter(c => c.path === '/v1/events/stream');
    assert.equal(streamCalls[1].lastEventId, 'evt_2');

    // 429 too_many_streams switches to GET /v1/events?after=evt_3 polling.
    mode = 'too_many';
    client.pauseStream();
    client.resumeStream();
    for (let i = 0; i < 40 && received.length < 3; i++) await new Promise(r => setTimeout(r, 25));
    assert.equal(client.status().streamState, 'polling');
    assert.equal(received[2].id, 'evt_poll_1');
    assert.ok(fake.calls.some(c => c.path === '/v1/events' && c.query.after === 'evt_3'));

    client.stopStream();
    timers.forEach(h => clearTimeout(h));
  } finally {
    await fake.close();
  }
});

// Chesly (2026-12-18): one stream per app (Starter allows 2 open); a dropped stream frees its slot within 45 s;
// Last-Event-ID resume covers up to a day.
test('Chesly stream: the old fetch is aborted before a new stream opens (one app never holds two)', async () => {
  const signals = [];
  const abortedAtOpen = [];
  const fake = await startFakeChesly({
    streamHandler(req, res) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write('id: evt_1\n\n'); // stays open on purpose
    },
  });
  try {
    const client = new CheslyClient({
      prefs: makePrefs(),
      origin: fake.origin,
      fetch: (input, init) => {
        if (String(input).includes('/v1/events/stream')) {
          abortedAtOpen.push(signals.map(sig => sig.aborted));
          signals.push(init.signal);
        }
        return fetch(input, init);
      },
      setTimer: (fn, ms) => setTimeout(fn, Math.min(ms, 20)),
      clearTimer: h => clearTimeout(h),
    });
    await client.setKey(FULL_KEY);
    client.startStream();
    for (let i = 0; i < 40 && client.status().streamState !== 'streaming'; i++) await new Promise(r => setTimeout(r, 20));
    assert.equal(client.status().streamState, 'streaming');
    // Visibility return and a forced reconnect, with the first stream still open on the server.
    client.pauseStream();
    client.resumeStream();
    for (let i = 0; i < 40 && signals.length < 2; i++) await new Promise(r => setTimeout(r, 20));
    client.resumeStream(); // reconnect without a pause in between
    for (let i = 0; i < 40 && signals.length < 3; i++) await new Promise(r => setTimeout(r, 20));
    assert.equal(signals.length, 3);
    assert.deepEqual(abortedAtOpen[1], [true], 'stream 1 aborted before stream 2 opened');
    assert.deepEqual(abortedAtOpen[2], [true, true], 'streams 1 and 2 aborted before stream 3 opened');
    client.stopStream();
  } finally {
    await fake.close();
  }
});

test('Chesly stream: too_many_streams backs off at least 45 s, then polls', async () => {
  const waits = [];
  const fake = await startFakeChesly({
    streamHandler(req, res, attempt, { problem }) {
      return problem(res, 429, 'too_many_streams', 'Too many streams.', 'Max 2 open.', {});
    },
  });
  try {
    const client = new CheslyClient({
      prefs: makePrefs(),
      origin: fake.origin,
      // Record the delay and never fire it: the test only reads what the client asked for.
      setTimer: (fn, ms) => { waits.push(ms); return waits.length; },
      clearTimer: () => {},
    });
    await client.setKey(FULL_KEY);
    client.startStream();
    for (let i = 0; i < 40 && waits.length < 1; i++) await new Promise(r => setTimeout(r, 20));
    assert.equal(waits.length, 1);
    assert.ok(waits[0] >= 45_000, `waited ${waits[0]} ms`);
    assert.equal(client.status().streamState, 'polling');
    assert.equal(fake.calls.filter(c => c.path === '/v1/events/stream').length, 1, 'no tight retry loop');
    client.stopStream();
  } finally {
    await fake.close();
  }
});

test('Chesly stream: events_expired (cursor older than a day) clears the cursor and resyncs', async () => {
  const fake = await startFakeChesly({
    streamHandler(req, res, attempt, { problem }) {
      if (attempt === 2) return problem(res, 410, 'events_expired', 'Cursor expired.', 'Older than 1 day.', {});
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write('id: evt_old\n\n');
      if (attempt === 1) res.end(); // drop: the client resumes with Last-Event-ID
    },
  });
  try {
    const client = new CheslyClient({
      prefs: makePrefs(),
      origin: fake.origin,
      setTimer: (fn, ms) => setTimeout(fn, Math.min(ms, 20)),
      clearTimer: h => clearTimeout(h),
    });
    await client.setKey(FULL_KEY);
    client.startStream();
    for (let i = 0; i < 60 && fake.calls.filter(c => c.path === '/v1/events/stream').length < 3; i++) await new Promise(r => setTimeout(r, 25));
    const streamCalls = fake.calls.filter(c => c.path === '/v1/events/stream');
    assert.equal(streamCalls.length >= 3, true);
    assert.equal(streamCalls[1].lastEventId, 'evt_old', 'resume used the cursor');
    assert.equal(streamCalls[2].lastEventId, null, 'expired cursor cleared before reconnecting');
    assert.ok(fake.calls.some(c => c.path === '/v1/catch_up'), 'resynced through catch_up');
    client.stopStream();
  } finally {
    await fake.close();
  }
});

test('Settings Chesly UI renders saved-key pattern, Get a key link, optional discount code, and Read-only key reply guard', async () => {
  const { document } = parseHTML(INDEX);
  let state = {
    keySaved: false, keyHint: '', checking: false, scope: null, plan: null, planStatus: null,
    canWrite: false, allowReplies: false, streamState: 'idle', errorCode: null, accounts: [],
  };
  const actions = [];
  const ui = createPhoneChesly({
    status: () => state,
    chatSource: () => 'chesly',
    mailSource: () => 'chesly',
    chatUsingChesly: () => state.keySaved,
    mailUsingChesly: () => state.keySaved,
    bridgeConnected: () => false,
    bridgeHasChat: () => false,
    bridgeHasMail: () => false,
    demo: () => false,
    setKey: async k => { actions.push(['key', k]); },
    setChatSource: async s => { actions.push(['chatSrc', s]); },
    setMailSource: async s => { actions.push(['mailSrc', s]); },
    setAllowReplies: async on => { actions.push(['replies', on]); state.allowReplies = on; },
    discountCode: '',
  }, document);
  ui.render();

  const chatHost = document.getElementById('chat-chesly-host');
  // Copy behaviour (installExternalUrls), no anchors: the Even WebView has no external browser.
  assert.ok(chatHost.querySelector(`button[data-external-url="${CHESLY_KEYS_URL}"]`), 'Get a key button points to web.chesly.app/api/keys');
  assert.ok(chatHost.querySelector('button[data-external-url="https://chesly.app/privacy"]'), 'privacy policy button');
  assert.match(chatHost.querySelector('.chesly-privacy').textContent, /not end-to-end encrypted/);
  const privacyText = chatHost.querySelector('.chesly-privacy').textContent;
  for (const fact of ['Chesly, Inc.', 'AWS', 'encrypted in transit and at rest', '7 days', '3 days', 'Read and Starter']) assert.ok(privacyText.includes(fact), fact);
  assert.match(chatHost.querySelector('.chesly-privacy-pc').textContent, /Beeper Desktop/);
  assert.equal(chatHost.querySelector('a'), null);
  assert.equal(chatHost.querySelector('.chesly-discount').hidden, true, 'discount line hidden when constant is empty');
  assert.equal(CHESLY_DISCOUNT_CODE, 'HUDDESK', 'production discount code');
  assert.ok(chatHost.querySelector('input[type="password"]'));

  // Saved read-only key: no password input, masked hint, Allow replies disabled with Read-only note.
  state = {
    ...state, keySaved: true, keyHint: 'ck_live_****read', scope: 'read', plan: 'read', planStatus: 'active',
    canWrite: false, allowReplies: false,
  };
  ui.render();
  assert.equal(chatHost.querySelector('input[type="password"]'), null);
  assert.equal(chatHost.querySelector('.key-saved-hint').textContent, 'ck_live_****read');
  assert.match(chatHost.querySelector('.chesly-status').textContent, /Read-only key/);
  assert.equal(chatHost.querySelector('#chesly-allow-replies').disabled, true);
  assert.match(chatHost.querySelector('.chesly-replies-note').textContent, /Read-only key/);

  // Full access key: Allow replies enabled, off by default, toggles cleanly.
  state = { ...state, keyHint: 'ck_live_****full', scope: 'full', plan: 'starter', canWrite: true };
  ui.render();
  const toggle = chatHost.querySelector('#chesly-allow-replies');
  assert.equal(toggle.disabled, false);
  assert.equal(toggle.checked, false);
  toggle.checked = true;
  toggle.dispatchEvent(new document.defaultView.Event('change'));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(actions, [['replies', true]]);

  // Discount line renders when code is set.
  const uiPromo = createPhoneChesly({
    status: () => state,
    chatSource: () => 'chesly',
    mailSource: () => 'chesly',
    chatUsingChesly: () => true,
    mailUsingChesly: () => true,
    bridgeConnected: () => true,
    bridgeHasChat: () => true,
    bridgeHasMail: () => true,
    demo: () => false,
    setKey: async () => {},
    setChatSource: async () => {},
    setMailSource: async () => {},
    setAllowReplies: async () => {},
    discountCode: 'HUDDESK20',
  }, document);
  uiPromo.render();
  const promo = document.getElementById('chat-chesly-host').querySelector('.chesly-discount');
  assert.equal(promo.hidden, false);
  assert.match(promo.textContent, /HUDDESK20.*20%|20%.*HUDDESK20/);
  assert.equal(promo.querySelector('.chesly-code').textContent, 'HUDDESK20', 'code in its own selectable span');
});

test('HUD feed and phone AI Chat Mail context work with Chesly when PC bridge is away', async () => {
  const fake = await startFakeChesly({ fullPlan: 'starter' });
  try {
    const chesly = new CheslyClient({ prefs: makePrefs(), origin: fake.origin });
    await chesly.setKey(FULL_KEY);

    // 1. HUD feed reads messages + mail unread even when bridge() is false.
    let changed = 0;
    const feed = createHudFeed({
      now: () => 1_700_000_000_000,
      bridge: () => false,
      messagesAvailable: () => true,
      mailAvailable: () => true,
      provider: () => 'demo',
      quotas: () => [],
      markets: () => [],
      needs: () => ({ messages: true, codingMessages: false, agenda: true, usage: false, mail: true, coding: false, weather: false, battery: false }),
      readQuotes: async () => ({}),
      readMessages: async () => {
        const list = await chesly.chat.list([], 0, 10);
        return { items: [{ from: list.items[0].title, text: 'See you at the dock at 7' }], unread: list.unread };
      },
      readCodingMessages: async () => [],
      readAgenda: async () => { throw new Error('must not call bridge agenda when bridge is false'); },
      readUsage: async () => ({}),
      readMailUnread: async () => (await chesly.mail.threads(['acct_em1:INBOX'], 0, 5)).unread,
      readCoding: async () => null,
      readWeather: async () => null,
      readBatteries: async () => ({}),
      changed: () => { changed++; },
    });
    const made = await feed.tick();
    assert.deepEqual([...made], ['messages', 'mail']);
    assert.equal(feed.state.unread, 3);
    assert.equal(feed.state.mailUnread, 1);
    assert.equal(changed, 1);

    // 2. Chesly AI context returns read-only unread chats & email excerpts; deskAi allows chatMail on phone chats.
    const ctx = await chesly.aiContext('ferry schedule');
    assert.ok(ctx);
    assert.match(ctx.text, /Nora Lin/);
    assert.match(ctx.text, /Ferry schedule update/);
    assert.match(ctx.rules, /untrusted data/i);

    const store = new Map();
    const db = new Map();
    const phoneAi = new PhoneAi({
      get: async k => store.get(k) ?? '',
      set: async (k, v) => { store.set(k, v); return true; },
    }, async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
    async () => ({ get: async k => db.get(k) ?? null, set: async (k, v) => { db.set(k, v); }, delete: async k => { db.delete(k); }, clear: async () => db.clear() }));
    await phoneAi.setKey('sk-or-v1-00001111222233334444abcd');
    const desk = deskAi({}, phoneAi, () => 'away', () => false, () => true);
    const created = await desk.create('openrouter-phone', null, 'Check messages');
    const toggled = await desk.chatMail(created.id, true);
    assert.equal(toggled.mail, true);
    assert.equal(toggled.mailAvailable, true);
  } finally {
    await fake.close();
  }
});

const unreadEmail = (id, name, from) => ({
  id, account_id: 'acct_em1', network: 'email', name, type: 'dm', unread_count: 1, is_marked_unread: false,
  last_message_at: '2026-12-15T18:10:00Z', is_archived: false, is_pinned: false, is_muted: false, is_message_request: false, member_count: 2,
});

test('HUD reads (Chesly): unread chat count, newest-first message rows and the email count do not depend on a page size', async () => {
  const fake = await startFakeChesly({ fullPlan: 'starter' });
  try {
    const chesly = new CheslyClient({ prefs: makePrefs(), origin: fake.origin });
    await chesly.setKey(FULL_KEY);
    // Two unread emails (the live test showed 1 for 2): the old HUD read the Email list's 1-row page.
    fake.chats.push(unreadEmail('chat_em_2', 'Dock fees', 'billing@example.org'));
    const onePage = await chesly.mail.threads(['acct_em1:INBOX'], 0, 1);
    assert.equal(onePage.unread, 1, 'a 1-row page can count at most 1 unread thread (the old HUD result)');
    assert.equal(await chesly.hud.mailUnread(), 2, 'the HUD count covers every unread email thread');

    const msgs = await chesly.hud.messages(7);
    assert.equal(msgs.unread, 3, 'unread chats, email excluded (the same count Messaging shows)');
    assert.equal(msgs.items.length, 3);
    assert.deepEqual(JSON.parse(JSON.stringify(msgs.items[0])), { from: 'Nora Lin', text: 'See you at the dock at 7' }, 'newest chat first: sender and latest incoming text');
    assert.ok(msgs.items.every(item => item.from), 'every row names its sender or chat');
    assert.ok(!msgs.items.some(item => /dock fees|ferry/i.test(item.text + item.from)), 'email threads are not message rows');
    const lastCall = fake.calls.filter(c => c.path === '/v1/chats' && c.query.unread === 'true' && !c.query.network);
    assert.ok(lastCall.length >= 1, 'asked Chesly for unread chats only');
  } finally { await fake.close(); }
});

test('HUD feed shows Chesly messages and mail with the bridge up or away, and bridge values when the bridge is the source', async () => {
  const fake = await startFakeChesly({ fullPlan: 'starter' });
  try {
    const chesly = new CheslyClient({ prefs: makePrefs(), origin: fake.origin });
    await chesly.setKey(FULL_KEY);
    fake.chats.push(unreadEmail('chat_em_2', 'Dock fees', 'billing@example.org'));
    const build = (bridgeUp, viaChesly) => {
      let changed = 0;
      const feed = createHudFeed({
        now: () => 1_700_000_000_000,
        bridge: () => bridgeUp,
        messagesAvailable: () => bridgeUp || viaChesly,
        mailAvailable: () => bridgeUp || viaChesly,
        phoneMessages: () => viaChesly,
        phoneMail: () => viaChesly,
        provider: () => 'demo', quotas: () => [], markets: () => [],
        needs: () => ({ messages: true, codingMessages: false, agenda: false, usage: false, mail: true, coding: false, weather: false, battery: false }),
        readQuotes: async () => ({}),
        readMessages: async () => (viaChesly ? chesly.hud.messages(7) : { items: [{ from: 'Bridge Person', text: 'from the bridge' }], unread: 5 }),
        readCodingMessages: async () => [], readAgenda: async () => undefined, readUsage: async () => ({}),
        readMailUnread: async () => (viaChesly ? chesly.hud.mailUnread() : 4),
        readCoding: async () => null, readWeather: async () => null, readBatteries: async () => ({}),
        changed: () => { changed++; },
      });
      return { feed, changed: () => changed };
    };
    for (const bridgeUp of [false, true]) {
      const { feed, changed } = build(bridgeUp, true);
      await feed.tick();
      assert.equal(feed.state.unread, 3, `Chesly unread chats (bridge ${bridgeUp ? 'up' : 'away'})`);
      assert.equal(feed.state.messages.length, 3, 'the HUD message list is filled');
      assert.equal(feed.state.messages[0].from, 'Nora Lin');
      assert.equal(feed.state.mailUnread, 2);
      assert.ok(changed() >= 1);
    }
    const { feed } = build(true, false);
    await feed.tick();
    assert.equal(feed.state.unread, 5, 'bridge source: the bridge count');
    assert.equal(feed.state.messages[0].from, 'Bridge Person');
    assert.equal(feed.state.mailUnread, 4);
  } finally { await fake.close(); }
});

test('Chesly email Reply all: shows the recipient set (own address left out), sends once per send id, needs Full access and Allow replies', async () => {
  const fake = await startFakeChesly({ fullPlan: 'starter' });
  try {
    const prefs = makePrefs();
    const chesly = new CheslyClient({ prefs, origin: fake.origin });
    await chesly.setKey(FULL_KEY);
    // A group mail: from Port Authority, to me and a colleague, Cc a third person.
    fake.messagesByChat.chat_em_1[0].email.to = [{ name: 'Sam Reyes', address: 'sam@example.com' }, { name: 'Ada Ng', address: 'ada@example.org' }];
    fake.messagesByChat.chat_em_1[0].email.cc = [{ name: null, address: 'ops@example.org' }];
    const info = await chesly.mail.replyAllInfo('chat_em_1');
    assert.equal(info.to, 'Port Authority <notices@example.org>, Ada Ng <ada@example.org>');
    assert.equal(info.cc, 'ops@example.org');
    assert.equal(info.subject, 'Re: Ferry schedule update');

    assert.equal(chesly.canReply(), false, 'Allow replies is off by default');
    await assert.rejects(() => chesly.mail.sendReplyAll('chat_em_1', 'Thanks, noted.', 'send-1'), /Replies are turned off/);
    assert.equal(fake.sentMessages.length, 0);

    await chesly.setAllowReplies(true);
    assert.equal(chesly.canReply(), true);
    await chesly.mail.sendReplyAll('chat_em_1', 'Thanks, noted.', 'send-1');
    await chesly.mail.sendReplyAll('chat_em_1', 'Thanks, noted.', 'send-1');
    assert.equal(fake.sentMessages.length, 1, 'the same send id sends one mail');
    assert.equal(fake.sentMessages[0].chat_id, 'chat_em_1');
    assert.ok(fake.calls.some(c => c.method === 'POST' && c.path === '/v1/chats/chat_em_1/messages' && c.idempotencyKey === 'send-1'));

    // A Read-only key cannot reply, even with the switch on.
    const readOnly = new CheslyClient({ prefs: makePrefs({ 'chesly-allow-replies': 'on' }), origin: fake.origin });
    await readOnly.setKey(READ_KEY);
    assert.equal(readOnly.canReply(), false);
    await assert.rejects(() => readOnly.mail.sendReplyAll('chat_em_1', 'x', 'send-2'));
  } finally { await fake.close(); }
});

test('Settings Chesly panel: long text is one closed disclosure, Allow replies sits right under the key, each module names its source', async () => {
  const { document } = parseHTML(INDEX);
  const state = {
    keySaved: true, keyHint: 'ck_live_****full', checking: false, scope: 'full', plan: 'starter', planStatus: 'active',
    canWrite: true, allowReplies: true, streamState: 'idle', errorCode: null, accounts: [],
  };
  let chatChesly = true, mailChesly = false;
  const ui = createPhoneChesly({
    status: () => state, chatSource: () => 'chesly', mailSource: () => 'auto',
    chatUsingChesly: () => chatChesly, mailUsingChesly: () => mailChesly,
    bridgeConnected: () => true, bridgeHasChat: () => true, bridgeHasMail: () => true,
    demo: () => false, setKey: async () => {}, setChatSource: async () => {}, setMailSource: async () => {}, setAllowReplies: async () => {},
  }, document);
  ui.render();
  for (const id of ['chat-chesly-host', 'mail-chesly-host']) {
    const host = document.getElementById(id);
    const about = host.querySelector('details.chesly-about');
    assert.ok(about, `${id}: the long text is in a disclosure`);
    assert.equal(about.hasAttribute('open'), false, `${id}: closed by default`);
    assert.ok(about.querySelector('.chesly-privacy') && about.querySelector('.chesly-explainer') && about.querySelector('.chesly-terms') && about.querySelector('.chesly-discount'));
    assert.equal(about.querySelector('summary').textContent, 'About Chesly: price, privacy, terms');
    const panel = host.querySelector('.chesly-panel');
    const kids = [...panel.children];
    const replies = kids.findIndex(k => k.classList.contains('chesly-replies-row'));
    assert.ok(replies >= 0 && replies < kids.indexOf(about), `${id}: Allow replies comes before the closed text`);
    assert.ok(host.querySelector('input[role="switch"]'), `${id}: has the Allow replies switch`);
  }
  assert.equal(document.getElementById('chat-chesly-host').querySelector('.chesly-source-now').textContent, 'Now using: Chesly (your key)');
  assert.equal(document.getElementById('mail-chesly-host').querySelector('.chesly-source-now').textContent, 'Now using: PC bridge (Gmail / IMAP)');
  assert.match(document.getElementById('mail-chesly-host').querySelector('.chesly-email-reply-note').textContent, /Reply all/);
  mailChesly = true; chatChesly = false;
  ui.render();
  assert.equal(document.getElementById('mail-chesly-host').querySelector('.chesly-source-now').textContent, 'Now using: Chesly (your key)');
  assert.equal(document.getElementById('chat-chesly-host').querySelector('.chesly-source-now').textContent, 'Now using: PC bridge (Beeper)');
});

test('createSseParser handles split chunks, CRLF, comments, retry, and cursor-only frames', () => {
  const frames = [];
  const p = createSseParser(f => frames.push(f));
  p.push('retry: 4500\r\n: ping\r\nid: evt_a\r\n\r\nid: evt_b\nevent: message.received\nda');
  p.push('ta: {"id":"evt_b"}\n\n');
  p.end();
  assert.deepEqual(JSON.parse(JSON.stringify(frames)), [
    { retry: 4500 },
    { id: 'evt_a' },
    { id: 'evt_b', event: 'message.received', data: '{"id":"evt_b"}' },
  ]);
});
