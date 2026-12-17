// Send to a chat, the bridge (Eugene, 2026-12-02: "I was hoping that from the g2's context menu, I would be
// able to share the article to the messaging module so you can share directly to friends"): the Beeper
// allowlist's two new shapes (upload, message with one attachment), what a Reader document's message
// carries (a web article's link, else its PDF or its Markdown), the routes POST /api/chat/share and
// /api/chat/share-image behind the token and the private-host gate, one send per sendId, and no title,
// text or chat name in the log. Beeper is a stub transport: nothing is sent anywhere, and no real Beeper
// API is called.
// A web article's TEXT (2026-12-02, task share-article-text): the Reader's Markdown as chat text
// (app/src/chat-article.mjs), each chat's cap (Beeper's figure, the network table, else 4,000; UTF-8
// bytes), a text over the cap refused, and the article as a .txt (text/plain) when the app asks for it.
// Invented example.org articles only.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBeeperClient, MAX_SHARE_BODY_BYTES, MAX_SHARE_TEXT_BYTES } from '../bridge/beeper.mjs';
import { articleChatText, articlePlainText, articleTextFile, DEFAULT_TEXT_CAP, shareLimits, utf8Length } from '../app/src/chat-article.mjs';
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
    { id: chatOf(3), title: 'Allotment', network: 'Telegram', accountID: 'acc-t', lastActivity: new Date(Date.now() - 180_000).toISOString(),
      capabilities: { maxTextLength: 700, attachments: { 'm.file': { maxCaptionLength: 260, mimeTypes: { '*/*': 2 } } }, formatting: { bold: 2 } } },
    { id: chatOf(4), title: 'Lighthouse', accountID: 'acc-p', lastActivity: new Date(Date.now() - 240_000).toISOString() },
  ];
  const transport = async (url, options) => {
    const { pathname } = new URL(url);
    calls.push({ method: options.method, path: pathname });
    if (options.headers.authorization !== 'Bearer beeper-fixture') return Response.json({}, { status: 401 });
    if (options.method === 'GET' && pathname === '/v1/accounts') return Response.json([{ network: 'WhatsApp', accountID: 'acc-w' }, { network: 'Signal', accountID: 'acc-s' },
      { network: 'Telegram', accountID: 'acc-t' }, { accountID: 'acc-p', bridge: { type: 'pigeongo' } }]);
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
  const stub = beeperStub();
  const server = createBridge({ token: TOKEN, mailConfig: null, localAgentsConfig: false, privateHosts: ['device.example.test'],
    beeperConfig: beeper ? {} : null,
    beeperOptions: { clientOptions: { transport: stub.transport, readToken: async () => 'beeper-fixture' } },
    readerConfig: { folder: false }, readerOptions: { dir, engines: noEngines, log: () => {} } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    try { await server.reader?.close(); }
    finally { await rm(dir, { recursive: true, force: true, maxRetries: 5 }); }
  });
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
  // addFile queues conversion. Wait for the Reader to settle the job and flush its writes.
  await h.reader.idle();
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
  // A web article's .txt (2026-12-02): text/plain uploads and goes with a message; at the largest cap.
  await client('POST', '/v1/assets/upload/base64', { body: { ...upload, fileName: 'Tidal gardens.txt', mimeType: 'text/plain' } });
  await client('POST', messages, { body: { text: 'x'.repeat(MAX_SHARE_TEXT_BYTES), attachment: { ...attachment, fileName: 'Tidal gardens.txt', mimeType: 'text/plain' } } });
  assert.deepEqual(seen.map(([path]) => path), ['/v1/assets/upload/base64', messages, messages, '/v1/assets/upload/base64', messages]);
  seen.splice(3);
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
    [messages, { text: 'x'.repeat(MAX_SHARE_TEXT_BYTES + 1), attachment }],
    // Bytes, not characters: 32,769 two-byte letters are 65,538 bytes.
    [messages, { text: '\u00e9'.repeat(MAX_SHARE_TEXT_BYTES / 2 + 1), attachment }],
    [messages, { text: 'x', attachment, replyToMessageID: 'm1' }],
    [messages, { attachment: [] }],
  ]) await assert.rejects(client('POST', path, { body }), { code: 'disallowed' }, JSON.stringify([path, Object.keys(body)]));
  assert.equal(seen.length, 3, 'nothing refused reached the transport');
});

test('what a document carries: a web article its original link, a PDF its file, anything else its Markdown', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  const article = (await h.call(`/api/reader/share?id=${docs.article}`)).data;
  // Its text as a chat shows it (2026-12-02) and the .txt that goes instead over a chat's cap.
  assert.deepEqual({ ...article, body: undefined, textFile: undefined },
    { ok: true, id: docs.article, title: article.title, url: 'https://example.org/tidal-gardens?gift=SECRET', body: undefined, textFile: undefined });
  assert.match(article.body, /Along the synthetic north coast/);
  assert.doesNotMatch(article.body, /^#|\n#|!\[/, 'no Markdown heading marks and no pictures');
  assert.equal(article.textFile.name, `${article.title}.txt`);
  assert.equal(article.textFile.type, 'text/plain');
  assert.ok(article.textFile.size > article.body.length / 2);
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
    { chatId: chatOf(0), readerId: docs.article, text: 'x', sendId: 'og-share-0009', attach: false },
    { chatId: chatOf(0), readerId: docs.article, text: 'x', sendId: 'og-share-0010', attach: 'yes' },
    { chatId: chatOf(0), readerId: docs.article, text: '   ', sendId: 'og-share-0006' },
    { chatId: 'a/b', readerId: docs.article, text: 'x', sendId: 'og-share-0007' },
  ]) assert.equal((await h.call('/api/chat/share', { method: 'POST', body })).status, 400, JSON.stringify(Object.keys(body)));
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: docs.article, text: 'x'.repeat(MAX_SHARE_TEXT_BYTES + 1), sendId: 'og-share-0005' } }),
    { status: 413, data: { error: 'too long for this chat' } });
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
  // Announced over 8 MB: refused unread, and the answer reaches the client (bridge/server.mjs respond(); before
  // 2026-12-04 a reset here was counted as the 413).
  assert.deepEqual(await h.call(path('og-shot-0004'), { method: 'POST', raw: PNG, length: 8 * 1024 * 1024 + 1 }),
    { status: 413, data: { error: 'image over 8 MB' } });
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

// ---- A web article's text (2026-12-02, task share-article-text) ------------------------------------

test('chat text from the Reader Markdown: headings bold, links with their address, no pictures, tables and lists as lines', () => {
  const markdown = [
    '# Coastal cartography', '', 'By **Ines Okafor**, *2 December*', '', '![A chart](https://example.org/chart.png)', '',
    'Charts show **depth** and _bearing_; 5 * 3 * 2 stays. See [the survey](https://example.org/survey), [https://example.org/a](https://example.org/a) or <https://example.org/b>.',
    '', '## Tools', '', '- Compass, ~~brass~~ steel', '- Lead line', '  1. marked in fathoms', '',
    '| Tool | Use |', '| --- | --- |', '| Compass | Bearing |', '| Lead line |  |', '', '---', '', '> Measure twice.', '',
    '```', 'depth = *raw* [x](y)', '```', '', 'Run `plot --all` daily.', '',
  ].join('\n');
  const chat = articleChatText(markdown, { title: 'Coastal  cartography' });
  assert.equal(chat, [
    'By **Ines Okafor**, *2 December*', '',
    'Charts show **depth** and _bearing_; 5 * 3 * 2 stays. See the survey (https://example.org/survey), https://example.org/a or https://example.org/b.',
    '', '**Tools**', '', '- Compass, ~~brass~~ steel', '- Lead line', '  1. marked in fathoms', '',
    'Tool · Use', 'Compass · Bearing', 'Lead line', '', '> Measure twice.', '', '```', 'depth = *raw* [x](y)', '```', '', 'Run `plot --all` daily.',
  ].join('\n'), 'the title heading goes (the message starts with the title); a heading that is not the title stays, bold');
  const plain = articlePlainText(markdown, { title: 'Coastal cartography' });
  assert.equal(plain, [
    'By Ines Okafor, 2 December', '',
    'Charts show depth and bearing; 5 * 3 * 2 stays. See the survey (https://example.org/survey), https://example.org/a or https://example.org/b.',
    '', 'Tools', '', '- Compass, brass steel', '- Lead line', '  1. marked in fathoms', '',
    'Tool · Use', 'Compass · Bearing', 'Lead line', '', '> Measure twice.', '', 'depth = *raw* [x](y)', '', 'Run plot --all daily.',
  ].join('\n'));
  assert.equal(articleTextFile({ title: 'Coastal cartography', url: 'https://example.org/charts', markdown }),
    `Coastal cartography\nhttps://example.org/charts\n\n${plain}\n`);
  // A heading that is not first, or a first heading that is not the title, stays.
  assert.match(articleChatText('Intro line\n\n# Coastal cartography', { title: 'Coastal cartography' }), /\*\*Coastal cartography\*\*/);
  assert.equal(articleChatText('## **Bold** heading\nText', { title: 'Other' }), '**Bold heading**\n\nText', 'no nested bold marks');
  assert.equal(articleChatText('![only a picture](https://example.org/p.png)', { title: 'x' }), '');
  assert.equal(articleChatText('', { title: 'x' }), '');
  assert.equal(articleChatText('A [section](#part-2) link', {}), 'A section link', 'a link within the page keeps its words');
  assert.equal(articleChatText('Para one\r\n\r\n\r\n\r\nPara two', {}), 'Para one\n\nPara two', 'at most one blank line');
});

test('each chat\'s cap: Beeper\'s own figure first, then the network table, else 4,000; in UTF-8 bytes', () => {
  assert.deepEqual(shareLimits({ network: 'WhatsApp' }), { text: 65_536, caption: 65_536 });
  assert.deepEqual(shareLimits({ network: 'Signal' }), { text: 65_536, caption: 65_536 });
  assert.deepEqual(shareLimits({ network: 'Telegram' }), { text: 4_096, caption: 1_024 });
  assert.deepEqual(shareLimits({ network: 'Discord' }), { text: 2_000, caption: 2_000 });
  assert.deepEqual(shareLimits({ network: 'discordgo' }), { text: 2_000, caption: 2_000 }, 'a bridge type names it too');
  assert.deepEqual(shareLimits({ network: 'Slack' }), { text: 40_000, caption: 40_000 });
  assert.deepEqual(shareLimits({ network: 'Instagram' }), { text: 20_000, caption: 20_000 });
  assert.deepEqual(shareLimits({ network: 'Facebook Messenger' }), { text: 20_000, caption: 20_000 });
  assert.deepEqual(shareLimits({ network: 'Twitter/X' }), { text: 10_000, caption: 10_000 });
  assert.deepEqual(shareLimits({ network: 'LinkedIn' }), { text: 8_000, caption: 8_000 });
  assert.deepEqual(shareLimits({ network: 'Beeper' }), { text: 24_000, caption: 24_000 });
  for (const unknown of ['iMessage', 'Google Messages', 'Pigeon Post', '', undefined]) {
    assert.deepEqual(shareLimits({ network: unknown }), { text: DEFAULT_TEXT_CAP, caption: DEFAULT_TEXT_CAP }, String(unknown));
  }
  assert.equal(DEFAULT_TEXT_CAP, 4000);
  assert.deepEqual(shareLimits({ network: 'Telegram', capabilities: { maxTextLength: 700, attachments: { 'm.file': { maxCaptionLength: 260 } } } }), { text: 700, caption: 260 });
  assert.deepEqual(shareLimits({ network: 'Pigeon Post', capabilities: { maxTextLength: 900 } }), { text: 900, caption: 900 });
  assert.deepEqual(shareLimits({ network: 'WhatsApp', capabilities: { maxTextLength: 10 ** 7 } }), { text: MAX_SHARE_TEXT_BYTES, caption: MAX_SHARE_TEXT_BYTES }, 'never above the allowlist ceiling');
  assert.deepEqual(shareLimits({ network: 'Telegram', capabilities: { maxTextLength: -1, attachments: { 'm.file': { maxCaptionLength: 'x' } } } }), { text: 4_096, caption: 1_024 }, 'nonsense from Beeper is ignored');
  assert.equal(utf8Length('aé中🙂'), 1 + 2 + 3 + 4);
});

test('the chat list sends each chat\'s cap (shareLimit)', async t => {
  const h = await serve(t);
  const { items } = (await h.call('/api/chat/list?page=0&size=10')).data;
  const limit = id => items.find(item => item.id === id)?.shareLimit;
  assert.deepEqual(limit(chatOf(0)), { text: 65_536, caption: 65_536 }, 'WhatsApp');
  assert.deepEqual(limit(chatOf(1)), { text: 65_536, caption: 65_536 }, 'Signal');
  assert.deepEqual(limit(chatOf(3)), { text: 700, caption: 260 }, 'Beeper\'s figure for this Telegram chat');
  assert.deepEqual(limit(chatOf(4)), { text: 4000, caption: 4000 }, 'a network the table does not know');
});

// The message the app composes for a web article (app/src/chat-share.ts chatShareMessage): title, link,
// the text, the HUD Desk line.
const FOOTER = 'Converted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/';
const fullMessage = (source, footer = true) => [`${source.title}\n${source.url}`, source.body, footer ? FOOTER : ''].filter(Boolean).join('\n\n');

test('POST /api/chat/share: a web article\'s whole text in one message within the chat\'s cap; over it refused, nothing sent', async t => {
  const h = await serve(t);
  const log = captureConsole(t);
  const docs = await documents(h);
  await h.call('/api/chat/list?page=0&size=10');
  const source = (await h.call(`/api/reader/share?id=${docs.article}`)).data;
  const text = fullMessage(source);
  assert.ok(utf8Length(text) > 700 && utf8Length(text) < 4000, String(utf8Length(text)));
  // WhatsApp: the text as reviewed, nothing uploaded.
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: docs.article, text, sendId: 'og-text-0001' } }), { status: 200, data: { ok: true } });
  assert.deepEqual(h.stub.messages, [{ chatId: chatOf(0), body: { text } }]);
  assert.deepEqual(h.stub.uploads, []);
  // The footer off: still exactly what was sent for review.
  const bare = fullMessage(source, false);
  await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(1), readerId: docs.article, text: bare, sendId: 'og-text-0002' } });
  assert.deepEqual(h.stub.messages.at(-1), { chatId: chatOf(1), body: { text: bare } });
  // The Telegram chat takes 700 bytes: refused before anything reaches Beeper, and the same send id may
  // be used again (nothing was sent).
  const posts = () => h.stub.calls.filter(call => call.method === 'POST').length;
  const before = posts();
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(3), readerId: docs.article, text, sendId: 'og-text-0003' } }),
    { status: 413, data: { error: 'too long for this chat' } });
  assert.equal(posts(), before);
  // A chat the bridge has not read yet, or of an unknown network: 4,000 bytes.
  const long = `${source.title}\n${source.url}\n\n${'word '.repeat(900)}`;
  assert.ok(utf8Length(long) > 4000);
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(4), readerId: docs.article, text: long, sendId: 'og-text-0004' } })).status, 413);
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body: { chatId: '!unknown:example.test', readerId: docs.article, text: long, sendId: 'og-text-0005' } })).status, 413);
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId: docs.article, text: long, sendId: 'og-text-0006' } })).status, 200, 'WhatsApp takes it');
  assert.equal(posts(), before + 1);
  for (const secret of ['Tidal', 'synthetic', 'SECRET', 'example.org']) assert.equal(log.join('\n').includes(secret), false, secret);
});

test('POST /api/chat/share attach: the article as a .txt with a short message; the caption cap; once per send id; never for a PDF', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  await h.call('/api/chat/list?page=0&size=10');
  const source = (await h.call(`/api/reader/share?id=${docs.article}`)).data;
  const short = `${source.title}\n${source.url}\n\nThe full text is attached as a file.\n\n${FOOTER}`;
  const body = { chatId: chatOf(3), readerId: docs.article, text: short, sendId: 'og-file-0001', attach: true };
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body }), { status: 200, data: { ok: true } });
  assert.equal(h.stub.uploads.length, 1);
  assert.deepEqual({ ...h.stub.uploads[0], content: undefined }, { content: undefined, fileName: source.textFile.name, mimeType: 'text/plain' });
  const file = Buffer.from(h.stub.uploads[0].content, 'base64').toString('utf8');
  const stored = (await h.call(`/api/reader/doc?id=${docs.article}`)).data.text;
  assert.equal(file, articleTextFile({ title: source.title, url: source.url, markdown: stored }));
  assert.equal(Buffer.byteLength(file), source.textFile.size, 'the size the review named');
  assert.ok(file.startsWith(`${source.title}\n${source.url}\n\n`));
  assert.doesNotMatch(file, /\*\*|^#/m, 'plain text: no marks');
  assert.deepEqual(h.stub.messages, [{ chatId: chatOf(3), body: { text: short,
    attachment: { uploadID: 'upload-1', fileName: source.textFile.name, mimeType: 'text/plain' } } }]);
  // The same send id again: the first answer; nothing uploaded or sent.
  assert.deepEqual((await h.call('/api/chat/share', { method: 'POST', body })).data, { ok: true });
  assert.equal(h.stub.uploads.length, 1);
  assert.equal(h.stub.messages.length, 1);
  // Text with a file is a caption: this chat takes 260 bytes of it.
  const wordy = `${source.title}\n${source.url}\n\n${'note '.repeat(60)}`;
  assert.ok(utf8Length(wordy) > 260 && utf8Length(wordy) < 700);
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: { ...body, text: wordy, sendId: 'og-file-0002' } }),
    { status: 413, data: { error: 'too long for this chat' } });
  // A PDF has no article text to attach; a pasted text neither (it attaches its Markdown without attach).
  for (const readerId of [docs.pdf, docs.text]) {
    assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: { ...body, readerId, text: 'Harbour survey', sendId: `og-file-${readerId.slice(0, 4)}` } }),
      { status: 409, data: { error: 'nothing to share' } });
  }
  assert.equal(h.stub.uploads.length, 1, 'only the first .txt was uploaded');
});

test('non-link documents keep 1.0.154: a PDF and pasted text attach their file with the title as text', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  for (const [readerId, name, type] of [[docs.pdf, 'Harbour survey.pdf', 'application/pdf'], [docs.text, 'Packing list.md', 'text/markdown']]) {
    const source = (await h.call(`/api/reader/share?id=${readerId}`)).data;
    assert.equal(source.body, undefined);
    assert.equal(source.textFile, undefined);
    assert.equal(source.file.name, name);
    await h.call('/api/chat/share', { method: 'POST', body: { chatId: chatOf(0), readerId, text: source.title, sendId: `og-keep-${readerId.slice(0, 6)}` } });
    assert.equal(h.stub.uploads.at(-1).mimeType, type);
    assert.deepEqual(h.stub.messages.at(-1).body.text, source.title);
  }
});

// ---- The share body (2026-12-02, review of 72a9e47) ----------------------------------------------------
// POST /api/chat/share reads up to MAX_SHARE_BODY_BYTES: a text of 65,536 UTF-8 bytes (WhatsApp, Signal) is
// longer than that as JSON (a newline or a quote is 2 bytes there), and every other chat route keeps its
// 64 KB read. Through the real server routing with the stub Beeper.

// A body sent without Content-Length (chunked), so only the bridge's own read limit can stop it.
function chunked(server, path, data) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port: server.address().port, path, method: 'POST', agent: false, headers: {
      host: 'device.example.test', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', 'transfer-encoding': 'chunked',
    } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => { let json = null; try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {} resolve({ status: res.statusCode, data: json }); });
    });
    // The bridge may answer and close before it has read everything: the answer is what counts.
    req.on('error', error => (error.code === 'ECONNRESET' || error.code === 'EPIPE' ? resolve({ status: 'reset' }) : reject(error)));
    for (let at = 0; at < data.length; at += 64 * 1024) req.write(data.subarray(at, at + 64 * 1024));
    req.end();
  });
}

test('POST /api/chat/share: a 65,536-byte WhatsApp text full of newlines and quotes is read and sent once; 65,537 bytes is 413 and reaches no Beeper', async t => {
  const h = await serve(t);
  const docs = await documents(h);
  await h.call('/api/chat/list?page=0&size=10');
  const posts = () => h.stub.calls.filter(call => call.method === 'POST').length;
  // Exactly 65,536 UTF-8 bytes: the title and link, then quoted lines, each newline and quote 2 bytes as JSON.
  const line = '"Plant at low tide," the volunteer said. "Mark each bed with a stone." Café notes.\n';
  let text = 'Tidal gardens\nhttps://example.org/tidal-gardens\n\n';
  while (utf8Length(text) + utf8Length(line) <= MAX_SHARE_TEXT_BYTES) text += line;
  text += '"'.repeat(MAX_SHARE_TEXT_BYTES - utf8Length(text));
  assert.equal(utf8Length(text), MAX_SHARE_TEXT_BYTES);
  const body = { chatId: chatOf(0), readerId: docs.article, text, sendId: 'og-wide-0001' };
  const json = Buffer.byteLength(JSON.stringify(body));
  assert.ok(json > 64 * 1024 && json < MAX_SHARE_BODY_BYTES, String(json));
  const before = posts();
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body }), { status: 200, data: { ok: true } });
  assert.deepEqual(h.stub.messages.at(-1), { chatId: chatOf(0), body: { text } }, 'the text as reviewed, byte for byte');
  // Once: the same send id again answers the first result and sends nothing.
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body }), { status: 200, data: { ok: true } });
  assert.equal(posts(), before + 1);
  assert.equal(h.stub.messages.length, 1);

  // One byte more: refused by share() as too long, before Beeper; the send id stays free.
  const over = { ...body, text: `${text}x`, sendId: 'og-wide-0002' };
  assert.equal(utf8Length(over.text), MAX_SHARE_TEXT_BYTES + 1);
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', body: over }), { status: 413, data: { error: 'too long for this chat' } });
  assert.equal(posts(), before + 1, 'nothing reached Beeper');

  // The worst escaping: 65,536 C0 controls (6 bytes each as JSON) still fit the read limit, and share()
  // decides (here the WhatsApp text is all controls, which Beeper is sent as it is).
  const controls = { ...body, text: `T\n${'\u0001'.repeat(MAX_SHARE_TEXT_BYTES - 2)}`, sendId: 'og-wide-0003' };
  assert.ok(Buffer.byteLength(JSON.stringify(controls)) <= MAX_SHARE_BODY_BYTES);
  assert.equal((await h.call('/api/chat/share', { method: 'POST', body: controls })).status, 200);
  assert.equal(posts(), before + 2);

  // A body past the read limit: announced (refused unread) or chunked (refused at the limit), both 413, and the
  // 413 itself reaches the client (2026-12-04, task flaky-tests): the bridge writes the answer, discards the rest of
  // the body, then closes (bridge/server.mjs respond()). Before, the client sometimes saw a connection reset
  // instead, under load (announced) or always (chunked: the read loop destroyed the socket), and the test took a
  // reset as a pass for the chunked case.
  const huge = Buffer.from(JSON.stringify({ ...body, text: 'x'.repeat(MAX_SHARE_BODY_BYTES), sendId: 'og-wide-0004' }));
  assert.deepEqual(await h.call('/api/chat/share', { method: 'POST', raw: huge, type: 'application/json' }),
    { status: 413, data: { error: 'too long for this chat' } });
  assert.deepEqual(await chunked(h.server, '/api/chat/share', huge), { status: 413, data: { error: 'too long for this chat' } });
  assert.equal(posts(), before + 2, 'nothing reached Beeper');
});

// The 413 and the connection (2026-12-04, task flaky-tests; RFC 9112 section 9.6). On a raw socket, so the test
// decides when each part of the body is sent: the whole 413 must arrive while the rest of the body is still unsent,
// the connection must stay open while the client sends that rest (the bridge reads and discards it), and only then
// may the bridge close it, cleanly (an 'end', no reset). Before, the bridge closed as soon as the answer was
// written (announced), or destroyed the socket without an answer (chunked), and the bytes still on the way met a
// closed socket. Deterministic: every step waits for the event before it, none for a time.
async function refusedOnSocket(server, { chunked: useChunks }) {
  const total = MAX_SHARE_BODY_BYTES + 4096;
  const socket = connect(server.address().port, '127.0.0.1');
  await once(socket, 'connect');
  const events = [];
  let text = '';
  socket.setEncoding('latin1');
  socket.on('data', chunk => { text += chunk; });
  const closed = new Promise((resolve, reject) => {
    socket.on('end', () => { events.push('bridge closed'); resolve(); });
    socket.on('error', error => { events.push(`error ${error.code}`); reject(error); });
  });
  closed.catch(() => {});
  const head = `POST /api/chat/share HTTP/1.1\r\nHost: device.example.test\r\nAuthorization: Bearer ${TOKEN}\r\n` +
    `Content-Type: application/json\r\nConnection: close\r\n` +
    (useChunks ? 'Transfer-Encoding: chunked\r\n\r\n' : `Content-Length: ${total}\r\n\r\n`);
  socket.write(head);
  const piece = size => {
    const data = Buffer.alloc(size, 0x20);
    return useChunks ? Buffer.concat([Buffer.from(size.toString(16) + '\r\n'), data, Buffer.from('\r\n')]) : data;
  };
  // Announced: a first 4 KB, refused unread. Chunked: just past the read limit, refused at the limit.
  let sent = useChunks ? MAX_SHARE_BODY_BYTES + 1 : 4096;
  for (let at = 0; at < sent; at += 64 * 1024) socket.write(piece(Math.min(64 * 1024, sent - at)));
  const answered = () => {
    const split = text.indexOf('\r\n\r\n');
    const length = Number(/\r\ncontent-length: (\d+)/i.exec(text)?.[1]);
    return split > 0 && Number.isFinite(length) && Buffer.byteLength(text.slice(split + 4), 'latin1') >= length;
  };
  await until(() => answered() || events.length > 0);
  events.push('answer read');
  // The rest of the body, after the answer.
  if (useChunks) socket.write(piece(4096));
  else for (; sent < total; sent += 64 * 1024) socket.write(piece(Math.min(64 * 1024, total - sent)));
  if (useChunks) socket.write('0\r\n\r\n');
  events.push('body sent');
  await closed;
  const [status, ...lines] = text.slice(0, text.indexOf('\r\n\r\n')).split('\r\n');
  const rawBody = text.slice(text.indexOf('\r\n\r\n') + 4);
  let body = rawBody;
  try { body = JSON.parse(rawBody); } catch { /* kept as text: the comparison below shows what came */ }
  return { events, status: status?.split(' ')[1], connection: lines.find(line => /^connection:/i.test(line))?.toLowerCase(), body };
}

test('POST /api/chat/share over the limit: the 413 first, then the rest of the body is read, then a clean close', async t => {
  const h = await serve(t);
  for (const useChunks of [false, true]) {
    const result = await refusedOnSocket(h.server, { chunked: useChunks });
    assert.deepEqual(result, { events: ['answer read', 'body sent', 'bridge closed'], status: '413',
      connection: 'connection: close', body: { error: 'too long for this chat' } }, useChunks ? 'chunked' : 'announced');
  }
  assert.equal(h.stub.calls.filter(call => call.method === 'POST').length, 0, 'nothing reached Beeper');
});

test('every other chat route keeps its 64 KB body: a 65 KB reply is refused and reaches no Beeper', async t => {
  const h = await serve(t);
  await h.call('/api/chat/list?page=0&size=10');
  const posts = () => h.stub.calls.filter(call => call.method === 'POST').length;
  const before = posts();
  const reply = { chatId: chatOf(0), text: 'x'.repeat(65 * 1024) };
  assert.deepEqual(await h.call('/api/chat/send', { method: 'POST', body: reply }), { status: 400, data: { error: 'bad request' } });
  assert.deepEqual(await chunked(h.server, '/api/chat/send', Buffer.from(JSON.stringify(reply))), { status: 400, data: { error: 'bad request' } });
  // A reply within 64 KB still goes.
  assert.deepEqual(await h.call('/api/chat/send', { method: 'POST', body: { chatId: chatOf(0), text: 'Low tide at six.' } }), { status: 200, data: { ok: true } });
  assert.equal(posts(), before + 1);
});
