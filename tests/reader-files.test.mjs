// HUD Desk Reader, PDFs from Chat and Email and files from the phone (Eugene, 2026-11-30: 'if I have
// a pdf from WhatsApp, can that be shared to the even hud desk some how?'). Beeper and Gmail are
// stubbed: no real chat or mail is read, no real attachment is downloaded, nothing is sent or marked
// read. Synthetic PDFs only (tests/pdf-fixture.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBridge } from '../bridge/server.mjs';
import { createReader } from '../bridge/reader.mjs';
import { TOKEN_URL } from '../bridge/gmail.mjs';
import { messageWithPictures, pdfParts } from '../bridge/mail.mjs';
import { articlePdf } from './pdf-fixture.mjs';
import { captureConsole, noEngines, tempDir } from './reader-helpers.mjs';

const HOST = 'device.example.test';
const ADDRESS = 'fixture@example.test';
const CHAT = '!fixture-chat:beeper.local';
const PDF_URL = 'mxc://beeper.local/fixture-pdf';

// A bridge with Chat (Beeper stub), Email (Gmail stub) and the Reader in a temporary library.
async function bridge(t, { beeper = () => assert.fail('unexpected Beeper request'), gmail = () => assert.fail('unexpected Gmail request') } = {}) {
  const dir = tempDir(t);
  const calls = { beeper: [], gmail: [] };
  const server = createBridge({
    token: 'fixture-bearer', privateHosts: [HOST], localAgentsConfig: false,
    beeperConfig: {}, beeperOptions: { clientOptions: { readToken: async () => 'fixture-token', sleep: async () => {},
      transport: async (url, options) => { calls.beeper.push({ path: new URL(url).pathname, method: options.method }); return beeper(new URL(url), options); } } },
    mailConfig: { oauthClientFile: 'fixture.json', accounts: [{ id: 'work', short: 'W', address: ADDRESS, tokenFile: '.local/mail/fixture.json' }], windowDays: 30, refreshSeconds: 120 },
    mailOptions: { gmailOptions: { credentials: async () => ({ client_id: 'f', client_secret: 'f', refresh_token: 'f' }),
      transport: async (url, options) => {
        if (String(url) === TOKEN_URL) return Response.json({ access_token: 'fixture', expires_in: 600 });
        const route = new URL(url).pathname.replace('/gmail/v1/users/me', '');
        calls.gmail.push({ route, method: options.method });
        return gmail(route, options);
      } } },
    readerConfig: { folder: false }, readerOptions: { dir, engines: noEngines, log: line => console.log(`[reader] ${line}`) },
  }).listen(0, '127.0.0.1');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await server.reader?.close(); });
  await once(server, 'listening');
  const call = (path, { method = 'GET', body, raw, type, auth = true } = {}) => new Promise((resolve, reject) => {
    const data = raw ?? (body === undefined ? null : Buffer.from(JSON.stringify(body)));
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path, method,
      headers: { host: HOST, ...(auth ? { authorization: 'Bearer fixture-bearer' } : {}),
        ...(data ? { 'content-type': type ?? 'application/json', 'content-length': data.length } : {}) } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => { try { resolve({ status: res.statusCode, data: text ? JSON.parse(text) : null }); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
  const item = async id => (await call(`/api/reader/item?id=${id}`)).data.item;
  return { server, dir, calls, call, item, reader: server.reader };
}

// A Beeper conversation: a message with a PDF and a picture, a voice note, a FILE message that is not a PDF.
function beeperChat({ pdfBytes = articlePdf() } = {}) {
  const messages = [
    { id: 'm1', type: 'FILE', senderName: 'Fixture Friend', timestamp: '2026-11-30T01:00:00Z', text: 'The harbour report',
      attachments: [{ type: 'unknown', mimeType: 'application/pdf', fileName: 'Harbour report.pdf', srcURL: PDF_URL }] },
    { id: 'm2', type: 'FILE', senderName: 'Fixture Friend', timestamp: '2026-11-30T01:01:00Z', text: '',
      attachments: [{ type: 'unknown', mimeType: 'application/zip', fileName: 'photos.zip', srcURL: 'mxc://beeper.local/zip' }] },
    { id: 'm3', type: 'TEXT', senderName: 'Fixture Friend', timestamp: '2026-11-30T01:02:00Z', text: 'and the timetable',
      attachments: [{ type: 'unknown', mimeType: '', fileName: 'C:\\Users\\friend\\Timetable.PDF', srcURL: 'mxc://beeper.local/timetable' }] },
  ];
  const assets = [];
  const handler = (url, options) => {
    if (url.pathname === `/v1/chats/${encodeURIComponent(CHAT)}/messages` && options.method === 'GET') return Response.json({ items: messages });
    if (url.pathname === '/v1/assets/serve') { assets.push(url.searchParams.get('url')); return new Response(pdfBytes); }
    return assert.fail(`unexpected Beeper ${options.method} ${url.pathname}`);
  };
  return { handler, assets, messages };
}

test('Chat: a PDF attachment shows as pdfs (not the generic File tag); POST /api/chat/pdf adds it to the Reader once', async t => {
  const chat = beeperChat();
  const h = await bridge(t, { beeper: chat.handler });
  const logs = captureConsole(t);
  const conversation = (await h.call(`/api/chat/messages?id=${encodeURIComponent(CHAT)}`)).data.messages;
  assert.deepEqual(conversation[0].pdfs, [{ name: 'Harbour report.pdf' }]);
  assert.equal(conversation[0].media, undefined, 'no [File] tag beside the PDF');
  assert.equal(conversation[1].pdfs, undefined, 'a zip is not a PDF');
  assert.equal(conversation[1].media, 'File');
  assert.deepEqual(conversation[2].pdfs, [{ name: 'Timetable.PDF' }], 'a .pdf name without a type; the path dropped');
  const added = await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm1', file: 0 } });
  assert.equal(added.status, 200);
  assert.equal(added.data.ok, true);
  assert.equal(added.data.title, 'Harbour report');
  assert.deepEqual(chat.assets, [PDF_URL]);
  await h.reader.idle();
  const doc = await h.item(added.data.id);
  assert.deepEqual([doc.source, doc.kind, doc.status, doc.engine], ['chat', 'pdf', 'ready', 'text']);
  assert.equal(existsSync(join(h.dir, 'files', `${added.data.id}.pdf`)), true, 'stored like a link PDF');
  // The same attachment again: the existing document, no second download.
  const again = await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm1', file: 0 } });
  assert.deepEqual([again.data.id, again.data.existing], [added.data.id, true]);
  assert.equal(chat.assets.length, 1);
  // Nothing written to Beeper: only GETs (messages and the asset).
  assert.deepEqual([...new Set(h.calls.beeper.map(c => c.method))], ['GET']);
  // Bad requests and a missing PDF.
  assert.equal((await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm1', file: 1 } })).status, 404);
  assert.equal((await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm2', file: 0 } })).status, 404);
  assert.equal((await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm1', file: 'x' } })).status, 400);
  assert.equal((await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm1', file: 0 }, auth: false })).status, 401);
  // Delete removes the library's copy only.
  await h.call('/api/reader/delete', { method: 'POST', body: { id: added.data.id } });
  assert.equal(existsSync(join(h.dir, 'files', `${added.data.id}.pdf`)), false);
  assert.deepEqual([...new Set(h.calls.beeper.map(c => c.method))], ['GET'], 'Beeper untouched by the delete');
  // Logs: no file name, no text.
  for (const line of logs) assert.equal(/Harbour|harbour report|Timetable/i.test(line), false, line);
  assert.ok(logs.some(line => /add chat file id=[0-9a-f]{16} ext=pdf/.test(line)), logs.join('\n'));
});

test('Chat: an attachment named .pdf that is not a PDF is refused', async t => {
  const chat = beeperChat({ pdfBytes: Buffer.from('not a pdf at all') });
  const h = await bridge(t, { beeper: chat.handler });
  const answer = await h.call('/api/chat/pdf', { method: 'POST', body: { chatId: CHAT, messageId: 'm1', file: 0 } });
  assert.deepEqual([answer.status, answer.data], [400, { error: 'not a PDF' }]);
});

// A Gmail thread: a message with a PDF attached (attachments.get) and an inline one (data).
function gmailThread() {
  const pdf = articlePdf().toString('base64url');
  const message = {
    id: 'msg-1', internalDate: String(Date.parse('2026-11-30T01:00:00Z')), labelIds: ['INBOX'],
    payload: { mimeType: 'multipart/mixed', partId: '', headers: [{ name: 'From', value: 'sender@example.test' }, { name: 'Subject', value: 'Report' }],
      parts: [
        { partId: '0', mimeType: 'text/plain', body: { data: Buffer.from('See the report attached.').toString('base64url'), size: 24 } },
        { partId: '1', mimeType: 'application/pdf', filename: 'Annual report.pdf', body: { attachmentId: 'att-1', size: 5000 } },
        { partId: '2', mimeType: 'application/octet-stream', filename: 'Map.pdf', body: { data: pdf, size: 4000 } },
        { partId: '3', mimeType: 'application/zip', filename: 'data.zip', body: { attachmentId: 'att-3', size: 9000 } },
      ] },
  };
  const handler = (route, options) => {
    assert.equal(options.method, 'GET', 'read only');
    if (route === '/threads/thread-1') return Response.json({ messages: [message] });
    if (route === '/messages/msg-1') return Response.json({ id: 'msg-1', payload: message.payload });
    if (route === '/messages/msg-1/attachments/att-1') return Response.json({ data: pdf });
    return Response.json({ error: { message: 'unexpected' } }, { status: 500 });
  };
  return { handler, message };
}

test('Email: PDF attachments are listed (attached and inline); POST /api/mail/pdf adds one to the Reader once', async t => {
  const mail = gmailThread();
  const h = await bridge(t, { gmail: mail.handler });
  assert.deepEqual(pdfParts(mail.message.payload), [{ part: '1', name: 'Annual report.pdf' }, { part: '2', name: 'Map.pdf' }]);
  assert.deepEqual(messageWithPictures(mail.message.payload, 'Report').pdfs.map(p => p.part), ['1', '2']);
  const thread = (await h.call('/api/mail/thread?account=work&id=thread-1')).data;
  assert.deepEqual(thread.messages[0].pdfs, [{ part: '1', name: 'Annual report.pdf' }, { part: '2', name: 'Map.pdf' }]);
  const first = await h.call('/api/mail/pdf', { method: 'POST', body: { account: 'work', messageId: 'msg-1', partId: '1' } });
  assert.equal(first.status, 200);
  assert.equal(first.data.title, 'Annual report');
  const inline = await h.call('/api/mail/pdf', { method: 'POST', body: { account: 'work', messageId: 'msg-1', partId: '2' } });
  assert.notEqual(inline.data.id, first.data.id);
  await h.reader.idle();
  const doc = await h.item(first.data.id);
  assert.deepEqual([doc.source, doc.kind, doc.status], ['mail', 'pdf', 'ready']);
  const again = await h.call('/api/mail/pdf', { method: 'POST', body: { account: 'work', messageId: 'msg-1', partId: '1' } });
  assert.deepEqual([again.data.id, again.data.existing], [first.data.id, true]);
  assert.equal((await h.call('/api/mail/pdf', { method: 'POST', body: { account: 'work', messageId: 'msg-1', partId: '3' } })).status, 404, 'a zip');
  assert.equal((await h.call('/api/mail/pdf', { method: 'POST', body: { account: 'work', messageId: 'msg-1', partId: '../1' } })).status, 400);
  assert.equal((await h.call('/api/mail/pdf', { method: 'POST', body: { account: 'other', messageId: 'msg-1', partId: '1' } })).status, 400, 'an unknown account, as every mail route');  assert.equal(h.calls.gmail.filter(c => c.route === '/messages/msg-1/attachments/att-1').length, 1, 'the repeat downloaded nothing');
  assert.deepEqual([...new Set(h.calls.gmail.map(c => c.method))], ['GET'], 'nothing changed in the mailbox (no mark read)');
});

test('Upload: PDF, text or Markdown up to 50 MB, behind the token; the same bytes again are the same document', async t => {
  const h = await bridge(t);
  const upload = (name, bytes, extra = {}) => h.call(`/api/reader/upload?name=${encodeURIComponent(name)}`,
    { method: 'POST', raw: Buffer.from(bytes), type: 'application/octet-stream', ...extra });
  const pdf = await upload('Ferry timetable.pdf', articlePdf());
  assert.equal(pdf.status, 200);
  assert.equal(pdf.data.title, 'Ferry timetable');
  const notes = await upload('notes.md', '# Notes\n\nBring the map.');
  assert.deepEqual([notes.status, notes.data.status], [200, 'ready']);
  await h.reader.idle();
  assert.deepEqual(await h.item(pdf.data.id).then(i => [i.source, i.kind, i.status]), ['upload', 'pdf', 'ready']);
  assert.deepEqual(await h.item(notes.data.id).then(i => [i.source, i.kind, i.engine]), ['upload', 'markdown', 'plain']);
  assert.match((await h.call(`/api/reader/doc?id=${notes.data.id}`)).data.text, /Bring the map/);
  const twice = await upload('copy of timetable.pdf', articlePdf());
  assert.deepEqual([twice.data.id, twice.data.existing], [pdf.data.id, true]);
  assert.deepEqual((await upload('virus.exe', 'MZ')).data, { ok: false, error: 'PDF, text, Markdown or EPUB files only' });
  assert.deepEqual((await upload('fake.pdf', 'not a pdf')).data, { ok: false, error: 'not a PDF' });
  assert.deepEqual((await upload('empty.txt', '')).status, 400);
  assert.equal((await upload('notes.md', 'x', { auth: false })).status, 401);
  assert.equal((await upload('notes.md', 'x', { type: 'application/json' })).status, 415);
  const big = await h.call('/api/reader/upload?name=big.pdf', { method: 'POST', raw: Buffer.alloc(50 * 1024 * 1024 + 1, 32), type: 'application/octet-stream' });
  assert.deepEqual([big.status, big.data], [413, { ok: false, error: 'file over 50 MB' }]);
  // The capability, and an unknown item.
  assert.equal((await h.call('/api/capabilities')).data.readerFiles, true);
  assert.equal((await h.call('/api/reader/item?id=0123456789abcdef')).status, 404);
});

test('a stored chat, mail or upload PDF cut off by a bridge stop is converted again at the next start', async t => {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'files'), { recursive: true });
  writeFileSync(join(dir, 'files', 'aaaaaaaaaaaaaaaa.pdf'), articlePdf());
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items: [{ id: 'aaaaaaaaaaaaaaaa', title: 'Harbour report', kind: 'pdf',
    source: 'chat', addedAt: 1, status: 'converting', engine: null, opened: false, position: 0, length: 0, stored: true, attachment: 'a'.repeat(32) }] }));
  const reader = createReader({ folder: false }, { dir, engines: noEngines, log: () => {} });
  t.after(() => reader.close());
  await reader.load();
  await reader.idle();
  const [item] = (await reader.routes['GET /api/reader/list'](new URLSearchParams('page=0'))).items;
  assert.deepEqual([item.source, item.status, item.engine], ['chat', 'ready', 'text']);
});
