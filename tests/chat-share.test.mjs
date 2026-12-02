// Send to a chat, the bridge (Eugene, 2026-12-02: "I was hoping that from the g2's context menu, I would be
// able to share the article to the messaging module so you can share directly to friends"): the Beeper
// allowlist's two new shapes (upload, message with one attachment), what a Reader document's message
// carries (a web article's link, else its PDF or its Markdown), the routes POST /api/chat/share and
// /api/chat/share-image behind the token and the private-host gate, one send per sendId, and no title,
// text or chat name in the log. Beeper is a stub transport: nothing is sent anywhere, and no real Beeper
// API is called.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBeeperClient, MAX_SHARE_TEXT } from '../bridge/beeper.mjs';
import { createBridge } from '../bridge/server.mjs';
import { articlePdf } from './pdf-fixture.mjs';
import { ARTICLE_HTML, captureConsole, noEngines, until } from './reader-helpers.mjs';

const TOKEN = 'share-fixture-token';
const chatOf = i => `!share-${i}:example.test`;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(60, 7)]);
const SEND = 'og-share-0001';

// A Beeper Desktop double: two networks, three chats (the third read-only), the upload and the send. It
// records every request; `fail` makes the next message POST answer 500 ('refused') or throw ('network').
function beeperStub() {
  const calls = [], uploads = [], messages = [];
  const state = { fail: null };
  const rows = [
    { id: chatOf(0), title: 'Riverly', network: 'WhatsApp', accountID: 'acc-w', lastActivity: new Date().toISOString(), unreadCount: 0 },
    { id: chatOf(1), title: 'Harbour Office', network: 'Signal', accountID: 'acc-s', lastActivity: new Date(Date.now() - 60_000).toISOString(), unreadCount: 2 },
    { id: chatOf(2), title: 'Announcements', network: 'Signal', accountID: 'acc-s', lastActivity: new Date(Date.now() - 120_000).toISOString(), isReadOnly: true },
  ];
  const transport = async (url, options) => {
    const { pathname } = new URL(url);
    calls.push({ method: options.method, path: pathname });
    if (options.headers.authorization !== 'Bearer beeper-fixture') return Response.json({}, { status: 401 });
    if (options.method === 'GET' && pathname === '/v1/accounts') return Response.json([{ network: 'WhatsApp', accountID: 'acc-w' }, { network: 'Signal', accountID: 'acc-s' }]);
    if (options.method === 'GET' && pathname === '/v1/chats') return Response.json({ items: rows, hasMore: false });
    if (options.method === 'POST' && pathname === '/v1/assets/upload/base64') {
      const body = JSON.parse(options.body);
      uploads.push(body);
      return Response.json({ uploadID: `upload-${uploads.length}`, fileName: body.fileName, mimeType: body.mimeType, fileSize: Buffer.from(body.content, 'base64').length });
    }
    const match = /^\/v1\/chats\/([^/]+)\/messages$/.exec(pathname);
    if (options.method === 'POST' && match) {
      const fail = state.fail;
      state.fail = null;
      if (fail === 'network') throw new TypeError('fetch failed');
      if (fail === 'refused') return Response.json({ error: 'fixture refusal' }, { status: 500 });
      messages.push({ chatId: decodeURIComponent(match[1]), body: JSON.parse(options.body) });
      return Response.json({ chatID: decodeURIComponent(match[1]), pendingMessageID: `pending-${messages.length}` });
    }
    return Response.json({}, { status: 404 });
  };
  return { transport, calls, uploads, messages, state };
}

async function serve(t, { beeper = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hud-chat-share-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  const stub = beeperStub();
  const server = createBridge({ token: TOKEN, mailConfig: null, localAgentsConfig: false, privateHosts: ['device.example.test'],
    beeperConfig: beeper ? {} : null,
    beeperOptions: { clientOptions: { transport: stub.transport, readToken: async () => 'beeper-fixture' } },
    readerConfig: { folder: false }, readerOptions: { dir, engines: noEngines, log: () => {} } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await server.reader?.close(); });
  const { port } = server.address();
  const call = (path, { method = 'GET', body, raw, token = TOKEN, host = 'device.example.test', type, length } = {}) => new Promise((resolve, reject) => {
    const data = raw ?? (body === undefined ? null : Buffer.from(JSON.stringify(body)));
    // A fresh connection each time: a request announced larger than it is must not leave a socket for the next.
    const req = httpRequest({ host: '127.0.0.1', port, path, method, agent: false, headers: {
      host, ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(data ? { 'content-type': type ?? (raw ? 'application/octet-stream' : 'application/json'), 'content-length': length ?? data.length } : {}),
    } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => { let json = null; try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {} resolve({ status: res.statusCode, data: json }); });
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
  return { server, reader: server.reader, call, stub };
}

// Three documents: a web article sent from a browser (its link), pasted text (its Markdown), an uploaded PDF.
async function documents(h) {
  const article = await h.reader.addPage({ url: 'https://example.org/tidal-gardens?gift=SECRET', title: 'Tidal gardens', html: ARTICLE_HTML });
  const text = (await h.call('/api/reader/add', { method: 'POST', body: { text: 'Packing list\n\n- Notebook\n- Pencil', title: 'Packing list' } })).data;
  const pdfBytes = articlePdf();
  const pdf = await h.reader.addFile({ source: 'upload', name: 'Harbour survey.pdf', bytes: pdfBytes });
  await until(async () => (await h.call(`/api/reader/item?id=${pdf.id}`)).data?.item?.status !== 'converting');
  return { article: article.id, text: text.id, pdf: pdf.id, pdfBytes };
}

test('Beeper allowlist: an upload of one of three types and a message with one attachment; every other shape is refused before the transport', async () => {
  const seen = [];
  const client = createBeeperClient('', { readToken: async () => 'beeper-fixture', transport: async (url, options) => { seen.push([new URL(url).pathname, JSON.parse(options.body)]); return Response.json({ uploadID: 'u1', pendingMessageID: 'p1' }); } });
  const messages = `/v1/chats/${encodeURIComponent(chatOf(0))}/messages`;
  const upload = { content: Buffer.from('%PDF-1.4').toString('base64'), fileName: 'Harbour survey.pdf', mimeType: 'application/pdf' };
  const attachment = { uploadID: 'u1', fileName: 'Harbour survey.pdf', mimeType: 'application/pdf' };
  await client('POST', '/v1/assets/upload/base64', { body: upload });
  await client('POST', messages, { body: { text: 'Harbour survey', attachment } });
  await client('POST', messages, { body: { attachment: { ...attachment, mimeType: 'image/png', fileName: 'HUD Desk glasses.png' } } });
  assert.deepEqual(seen.map(([path]) => path), ['/v1/assets/upload/base64', messages, messages]);
  assert.deepEqual(seen[1][1], { text: 'Harbour survey', attachment });
  assert.deepEqual(seen[2][1], { attachment: { ...attachment, mimeType: 'image/png', fileName: 'HUD Desk glasses.png' } });
  for (const [path, body] of [
    ['/v1/assets/upload/base64', { ...upload, extra: 1 }],
    ['/v1/assets/upload/base64', { ...upload, mimeType: 'text/html' }],
    ['/v1/assets/upload/base64', { ...upload, mimeType: 'application/octet-stream' }],
    ['/v1/assets/upload/base64', { ...upload, content: 'not base64!' }],
    ['/v1/assets/upload/base64', { ...upload, content: '' }],
    ['/v1/assets/upload/base64', { ...upload, fileName: '../escape.pdf' }],
    ['/v1/assets/upload/base64', { ...upload, fileName: 'line\nbreak.pdf' }],
    ['/v1/assets/upload/base64', { content: upload.content, mimeType: upload.mimeType }],
    ['/v1/assets/upload', upload],
    ['/v1/assets/download', upload],
    [messages, { text: 'x', attachment: { ...attachment, extra: 1 } }],
    [messages, { text: 'x', attachment: { uploadID: 'u1', fileName: 'a.pdf' } }],
    [messages, { text: 'x', attachment: { ...attachment, uploadID: 'bad\u0000id' } }],
    [messages, { text: 'x', attachment: { ...attachment, mimeType: 'video/mp4' } }],
    [messages, { text: ' ', attachment }],
    [messages, { text: 'x'.repeat(MAX_SHARE_TEXT + 1), attachment }],
    [messages, { text: 'x', attachment, replyToMessageID: 'm1' }],
    [messages, { attachment: [] }],
  ]) await assert.rejects(client('POST', path, { body }), { code: 'disallowed' }, JSON.stringify([path, Object.keys(body)]));
  assert.equal(seen.length, 3, 'nothing refused reached the transport');
});

test('what a document carries: a web article its original link, a PDF its file, anything else its Markdown', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  const article = (await h.call(`/api/reader/share?id=${docs.article}`)).data;
  assert.deepEqual(article, { ok: true, id: docs.article, title: article.title, url: 'https://example.org/tidal-gardens?gift=SECRET' });
  assert.equal(article.file, undefined);
  const text = (await h.call(`/api/reader/share?id=${docs.text}`)).data;
  assert.equal(text.url, undefined);
  assert.equal(text.file.name, 'Packing list.md');
  assert.equal(text.file.type, 'text/markdown');
  assert.ok(text.file.size > 10);
  const pdf = (await h.call(`/api/reader/share?id=${docs.pdf}`)).data;
  assert.deepEqual(pdf.file, { name: 'Harbour survey.pdf', type: 'application/pdf', size: docs.pdfBytes.length });
  assert.equal((await h.call('/api/reader/share?id=0000000000000000')).status, 404);
  // A page sent from an archive snapshot keeps the original article as its link.
  const snapshot = await h.reader.addPage({ url: 'https://web.archive.org/web/20261201000000/https://example.org/news/coast', title: 'Coast',
    html: ARTICLE_HTML.replace('<head>', '<head><link rel="canonical" href="https://example.org/news/coast">') });
  const snap = (await h.call(`/api/reader/share?id=${snapshot.id}`)).data;
  assert.ok(/^https:\/\/(example\.org\/news\/coast|web\.archive\.org\/)/.test(snap.url), snap.url);
});

test('POST /api/chat/share: a link goes as text; a PDF and a Markdown document are uploaded and attached; one send per sendId', async t => {
  const h = await serve(t);
  const log = captureConsole(t);
  const docs = await documents(h);
  const linkText = 'Tidal gardens\nhttps://example.org/tidal-gardens?gift=SECRET\n\nConverted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/';
  const sent = await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: docs.article, text: linkText, sendId: SEND } });
  assert.deepEqual(sent, { status: 200, data: { ok: true } });
  assert.deepEqual(h.stub.uploads, [], 'a link uploads nothing');
  assert.deepEqual(h.stub.messages, [{ chatId: chatOf(0), body: { text: linkText } }]);
  // The same send id again: the first answer, nothing sent.
  assert.deepEqual((await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: docs.article, text: linkText, sendId: SEND } })).data, { ok: true });
  assert.equal(h.stub.messages.length, 1);
  // ...and for another chat: refused.
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(1), readerId: docs.article, text: linkText, sendId: SEND } })).status, 409);

  // A PDF: the original file, uploaded once, then the message with it.
  await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(1), readerId: docs.pdf, text: 'Harbour survey', sendId: 'og-share-0002' } });
  assert.equal(h.stub.uploads.length, 1);
  assert.deepEqual({ ...h.stub.uploads[0], content: undefined }, { content: undefined, fileName: 'Harbour survey.pdf', mimeType: 'application/pdf' });
  assert.ok(Buffer.from(h.stub.uploads[0].content, 'base64').equals(docs.pdfBytes), 'the PDF bytes as stored');
  assert.deepEqual(h.stub.messages.at(-1), { chatId: chatOf(1), body: { text: 'Harbour survey',
    attachment: { uploadID: 'upload-1', fileName: 'Harbour survey.pdf', mimeType: 'application/pdf' } } });
  // Pasted text: its Markdown as a .md file.
  await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: docs.text, text: 'Packing list', sendId: 'og-share-0003' } });
  assert.equal(h.stub.uploads[1].fileName, 'Packing list.md');
  assert.equal(h.stub.uploads[1].mimeType, 'text/markdown');
  assert.match(Buffer.from(h.stub.uploads[1].content, 'base64').toString('utf8'), /Notebook/);

  // Refused input: extra or missing keys, a bad send id, a text past the limit, an empty text for a link,
  // a document that is not there (nothing reaches Beeper).
  const before = h.stub.calls.length;
  for (const body of [
    { chatId: chatOf(0), readerId: docs.article, text: 'x', sendId: 'og-share-0004', extra: 1 },
    { chatId: chatOf(0), readerId: docs.article, text: 'x' },
    { chatId: chatOf(0), readerId: docs.article, text: 'x', sendId: 'short' },
    { chatId: chatOf(0), readerId: docs.article, text: 'x'.repeat(MAX_SHARE_TEXT + 1), sendId: 'og-share-0005' },
    { chatId: chatOf(0), readerId: docs.article, text: '   ', sendId: 'og-share-0006' },
    { chatId: 'a/b', readerId: docs.article, text: 'x', sendId: 'og-share-0007' },
  ]) assert.equal((await h.call('/api/chat/share', { method: 'POST', body })).status, 400, JSON.stringify(Object.keys(body)));
  assert.deepEqual((await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: '0000000000000000', text: 'x', sendId: 'og-share-0008' } })),
    { status: 404, data: { error: 'not found' } });
  assert.equal(h.stub.calls.filter(call => call.method === 'POST').length, h.stub.calls.slice(0, before).filter(call => call.method === 'POST').length);

  // The log names routes and statuses, never a title, a text, a file name, a chat or a link.
  const text = log.join('\n');
  assert.match(text, /\[chat\] \/api\/chat\/share 200/);
  for (const secret of ['Tidal', 'Harbour', 'Packing', 'Riverly', 'SECRET', 'example.org', chatOf(0)]) assert.equal(text.includes(secret), false, secret);
});

test('a refused send may be tried again under its send id; an unanswered one is never sent again', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  const body = { chatId: chatOf(0), readerId: docs.article, text: 'Tidal gardens', sendId: 'og-share-0101' };
  h.stub.state.fail = 'refused';
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body }), { status: 502, data: { error: 'beeper-request' } });
  assert.deepEqual((await h.call('/api/chat/share', { method: 'POST', body })).data, { ok: true }, 'tried again and sent');
  assert.equal(h.stub.messages.length, 1);
  // No answer from Beeper: 'delivery uncertain', and the same id never reaches Beeper again.
  const again = { ...body, sendId: 'og-share-0102' };
  h.stub.state.fail = 'network';
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: again }), { status: 502, data: { error: 'delivery uncertain' } });
  const posts = h.stub.calls.filter(call => call.method === 'POST').length;
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: again }), { status: 502, data: { error: 'delivery uncertain' } });
  assert.equal(h.stub.calls.filter(call => call.method === 'POST').length, posts);
  assert.equal(h.stub.messages.length, 1);
});

test('a chat the list marks read-only is refused before anything is uploaded', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  await h.call('/api/chat/list?page=0');
  const refused = await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(2), readerId: docs.pdf, text: 'Harbour survey', sendId: 'og-share-0201' } });
  assert.deepEqual(refused, { status: 409, data: { error: 'chat-read-only' } });
  assert.deepEqual(h.stub.uploads, []);
});

test('POST /api/chat/share-image: a PNG up to 8 MB, uploaded and sent as an image with no text; anything else refused', async t => {
  const h = await serve(t);
  const path = (sendId = 'og-shot-0001', chatId = chatOf(0)) => `/api/chat/share-image?${new URLSearchParams({ chatId, sendId, name: 'HUD Desk glasses 2026-12-02 09-15' })}`;
  assert.deepEqual(await h.call(path(), { method: 'POST', raw: PNG }), { status: 200, data: { ok: true } });
  assert.deepEqual({ ...h.stub.uploads[0], content: undefined }, { content: undefined, fileName: 'HUD Desk glasses 2026-12-02 09-15.png', mimeType: 'image/png' });
  assert.ok(Buffer.from(h.stub.uploads[0].content, 'base64').equals(PNG));
  assert.deepEqual(h.stub.messages, [{ chatId: chatOf(0), body: { attachment: { uploadID: 'upload-1', fileName: 'HUD Desk glasses 2026-12-02 09-15.png', mimeType: 'image/png' } } }]);
  assert.deepEqual((await h.call(path(), { method: 'POST', raw: PNG })).data, { ok: true }, 'the same send id: nothing more sent');
  assert.equal(h.stub.uploads.length, 1);
  assert.equal((await h.call(path('og-shot-0002'), { method: 'POST', raw: Buffer.from('GIF89a, not a PNG at all, padded out to be long enough') })).status, 415);
  assert.equal((await h.call(path('og-shot-0003'), { method: 'POST', raw: PNG, type: 'application/json' })).status, 415);
  assert.equal((await h.call(path('og-shot-0004'), { method: 'POST', raw: PNG, length: 8 * 1024 * 1024 + 1 }).catch(() => ({ status: 413 }))).status, 413);
  assert.equal((await h.call(path('x'), { method: 'POST', raw: PNG })).status, 400);
  assert.equal(h.stub.uploads.length, 1);
});

test('the share routes sit behind the token and the private-host gate; capabilities say chatShare only with Beeper', async t => {
  const h = await serve(t);
  const body = { chatId: chatOf(0), readerId: '0000000000000000', text: 'x', sendId: 'og-share-0301' };
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body, token: '' })).status, 401);
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body, host: 'public.example.net' })).status, 403);
  assert.equal((await h.call('/api/chat/share-image?chatId=x&sendId=og-shot-0301', { method: 'POST', raw: PNG, host: 'public.example.net' })).status, 403);
  assert.equal((await h.call('/api/reader/share?id=0000000000000000', { host: 'public.example.net' })).status, 403);
  assert.equal(h.stub.calls.filter(call => call.method === 'POST').length, 0);
  assert.equal((await h.call('/api/capabilities')).data.chatShare, true);
  const without = await serve(t, { beeper: false });
  assert.equal((await without.call('/api/capabilities')).data.chatShare, undefined);
  assert.equal((await without.call('/api/chat/share', { method: 'POST', body })).status, 404);
});
