// The PDF mark on Email and Chat list rows (Eugene, 2026-11-30: 'it's not obvious that the emails or
// WhatsApp have pdf attachments? maybe that a pdf indicator to next to a session name'): the bridge's
// hasPdf per list item. Gmail and Beeper are stubbed (no real mail or chat read, nothing marked read);
// the IMAP source is tested in tests/mail-imap.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { createBridge } from '../bridge/server.mjs';
import { TOKEN_URL } from '../bridge/gmail.mjs';
import { previewHasPdf } from '../bridge/beeper.mjs';
import { structureHasPdf } from '../bridge/mail-imap.mjs';
import { noEngines, tempDir } from './reader-helpers.mjs';

const HOST = 'device.example.test';
const ADDRESS = 'fixture@example.test';

async function bridge(t, { beeper, gmail }) {
  const calls = { beeper: [], gmail: [] };
  const server = createBridge({
    token: 'fixture-bearer', privateHosts: [HOST], localAgentsConfig: false,
    beeperConfig: beeper ? {} : null, beeperOptions: beeper && { coldWaitMs: 2000, clientOptions: { readToken: async () => 'fixture-token', sleep: async () => {},
      transport: async (url, options) => { calls.beeper.push(`${options.method} ${new URL(url).pathname}`); return beeper(new URL(url), options); } } },
    mailConfig: gmail ? { oauthClientFile: 'fixture.json', accounts: [{ id: 'work', short: 'W', address: ADDRESS, tokenFile: '.local/mail/fixture.json' }], windowDays: 30, refreshSeconds: 120 } : null,
    mailOptions: gmail && { coldWaitMs: 2000, gmailOptions: { credentials: async () => ({ client_id: 'f', client_secret: 'f', refresh_token: 'f' }),
      transport: async (url, options) => {
        if (String(url) === TOKEN_URL) return Response.json({ access_token: 'fixture', expires_in: 600 });
        const parsed = new URL(url);
        const route = parsed.pathname.replace('/gmail/v1/users/me', '');
        calls.gmail.push({ route, method: options.method, q: parsed.searchParams.get('q'), label: parsed.searchParams.get('labelIds') });
        return gmail(route, parsed.searchParams, options);
      } } },
    readerConfig: { folder: false }, readerOptions: { dir: tempDir(t), engines: noEngines, log: () => {} },
  }).listen(0, '127.0.0.1');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await server.reader?.close(); });
  await once(server, 'listening');
  const get = path => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path, method: 'GET',
      headers: { host: HOST, authorization: 'Bearer fixture-bearer' } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => { try { resolve({ status: res.statusCode, data: text ? JSON.parse(text) : null }); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.end();
  });
  return { get, calls };
}

test('Email (Gmail): hasPdf from one read-only threads.list with filename:pdf over the same window', async t => {
  const now = Date.now();
  const thread = (id, minutes) => ({ messages: [{ internalDate: String(now - minutes * 60_000), labelIds: ['INBOX'],
    payload: { headers: [{ name: 'From', value: `${id}@example.test` }, { name: 'Subject', value: `Subject ${id}` }] } }] });
  const h = await bridge(t, { gmail: (route, params, options) => {
    assert.equal(options.method, 'GET', 'read only');
    if (route === '/threads') {
      if (params.get('labelIds') === 'UNREAD') return Response.json({ threads: [] });
      if (params.get('q') === 'newer_than:30d filename:pdf') return Response.json({ threads: [{ id: 't2' }] });
      return Response.json({ threads: [{ id: 't1' }, { id: 't2' }, { id: 't3' }] });
    }
    const id = /^\/threads\/(t\d)$/.exec(route)?.[1];
    if (id) return Response.json(thread(id, Number(id.slice(1))));
    return Response.json({ error: { message: 'unexpected' } }, { status: 500 });
  } });
  let page;
  for (let i = 0; i < 10; i++) { page = (await h.get('/api/mail/threads?filter=work:INBOX&page=0')).data; if (!page.loading) break; }
  assert.deepEqual(page.items.map(item => [item.id, item.hasPdf]), [['t1', undefined], ['t2', true], ['t3', undefined]]);
  const searches = h.calls.gmail.filter(call => call.route === '/threads' && call.q?.includes('filename:pdf'));
  assert.equal(searches.length, 1, 'one PDF search, refreshed with the other lists');
  assert.deepEqual([...new Set(h.calls.gmail.map(call => call.method))], ['GET']);
  // A second list read in the same refresh period asks Gmail nothing new for the PDFs.
  await h.get('/api/mail/threads?filter=work:INBOX&page=0');
  assert.equal(h.calls.gmail.filter(call => call.q?.includes('filename:pdf')).length, 1);
});

test('Chat (Beeper): hasPdf from the last message preview and from the batch last read for an opened chat; a list poll reads no history', async t => {
  const pdf = { type: 'unknown', mimeType: 'application/pdf', fileName: 'Report.pdf', srcURL: 'mxc://beeper.local/pdf' };
  const chats = [
    { id: '!a:beeper.local', title: 'William Au', accountID: 'wa', lastActivity: '2026-11-30T02:00:00Z', unreadCount: 3,
      preview: { id: 'p1', type: 'FILE', attachments: [pdf] } },
    { id: '!b:beeper.local', title: 'Plain chat', accountID: 'wa', lastActivity: '2026-11-30T01:00:00Z',
      preview: { id: 'p2', type: 'TEXT', text: 'hello' } },
    { id: '!c:beeper.local', title: 'Older PDF', accountID: 'wa', lastActivity: '2026-11-30T00:00:00Z',
      preview: { id: 'p3', type: 'TEXT', text: 'see above' } },
  ];
  const h = await bridge(t, { beeper: url => {
    if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'wa', network: 'WhatsApp' }]);
    if (url.pathname === '/v1/chats') return Response.json({ items: chats, hasMore: false });
    if (url.pathname === `/v1/chats/${encodeURIComponent('!c:beeper.local')}/messages`) {
      return Response.json({ items: [{ id: 'm1', type: 'FILE', senderName: 'Fixture', timestamp: '2026-11-29T23:00:00Z', attachments: [pdf] },
        { id: 'm2', type: 'TEXT', senderName: 'Fixture', timestamp: '2026-11-30T00:00:00Z', text: 'see above' }] });
    }
    return Response.json({}, { status: 404 });
  } });
  const list = async () => {
    let page;
    for (let i = 0; i < 10; i++) { page = (await h.get('/api/chat/list?page=0')).data; if (page.items.length === 3) break; }
    return Object.fromEntries(page.items.map(item => [item.title, item.hasPdf]));
  };
  assert.deepEqual(await list(), { 'William Au': true, 'Plain chat': undefined, 'Older PDF': undefined });
  // Opening the chat reads its messages once; its PDF then marks the row.
  await h.get(`/api/chat/messages?id=${encodeURIComponent('!c:beeper.local')}`);
  assert.deepEqual(await list(), { 'William Au': true, 'Plain chat': undefined, 'Older PDF': true });
  // Cost: list polls read no chat's messages (only the one open above).
  for (let i = 0; i < 3; i++) await list();
  assert.equal(h.calls.beeper.filter(call => call.endsWith('/messages')).length, 1);
  assert.deepEqual([...new Set(h.calls.beeper.map(call => call.split(' ')[0]))], ['GET'], 'nothing written to Beeper (no mark read)');
});

test('the PDF tests on one attachment or body structure', () => {
  assert.equal(previewHasPdf({ attachments: [{ mimeType: 'application/pdf' }] }), true);
  assert.equal(previewHasPdf({ attachments: [{ fileName: 'Scan.PDF' }] }), true);
  assert.equal(previewHasPdf({ attachments: [{ mimeType: 'image/png', fileName: 'photo.pdf.png' }] }), false);
  assert.equal(previewHasPdf({ attachments: [{ type: 'audio', fileName: 'voice.pdf', isVoiceNote: true }] }), false);
  for (const value of [undefined, null, {}, { attachments: 'x' }, { text: 'a PDF in words' }]) assert.equal(previewHasPdf(value), false);
  assert.equal(structureHasPdf({ type: 'multipart/mixed', childNodes: [{ type: 'text/plain' },
    { type: 'multipart/alternative', childNodes: [{ type: 'application/octet-stream', dispositionParameters: { filename: 'Map.PDF' } }] }] }), true);
  assert.equal(structureHasPdf({ type: 'application/pdf' }), true);
  assert.equal(structureHasPdf({ type: 'application/octet-stream', parameters: { name: 'report.pdf' } }), true);
  assert.equal(structureHasPdf({ type: 'multipart/mixed', childNodes: [{ type: 'text/plain' }, { type: 'image/png', parameters: { name: 'p.png' } }] }), false);
  assert.equal(structureHasPdf(undefined), false);
});

test('wide Chat and Gmail pages keep the total, unread and each row’s PDF mark', async t => {
  const now = Date.now();
  const ids = Array.from({ length: 45 }, (_, i) => `t${i + 1}`);
  const unread = i => i % 3 === 0;
  const pdf = i => i % 2 === 0;
  const threadIds = selection => ({ threads: selection.map(id => ({ id })) });
  const h = await bridge(t, {
    beeper: url => {
      if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'wa', network: 'WhatsApp' }]);
      assert.equal(url.pathname, '/v1/chats', 'the list does not fetch individual chats');
      const start = Number(url.searchParams.get('cursor') ?? 0), next = start + 12;
      return Response.json({ items: ids.slice(start, next).map((id, k) => {
        const i = start + k;
        return { id, accountID: 'wa', title: id, preview: { timestamp: new Date(now - i * 1000).toISOString(),
          attachments: pdf(i) ? [{ fileName: 'report.PDF' }] : [] }, unreadCount: unread(i) ? i + 1 : 0 };
      }), hasMore: next < ids.length, oldestCursor: String(next) });
    },
    gmail: (route, params, options) => {
      assert.equal(options.method, 'GET');
      if (route === '/threads') {
        if (params.get('labelIds') === 'UNREAD') return Response.json(threadIds(ids.filter((_, i) => unread(i))));
        if (params.get('q')?.includes('filename:pdf')) return Response.json(threadIds(ids.filter((_, i) => pdf(i))));
        return Response.json(threadIds(ids));
      }
      const i = ids.indexOf(route.split('/').at(-1));
      assert.ok(i >= 0, route);
      assert.equal(params.get('format'), 'metadata');
      return Response.json({ messages: [{ internalDate: String(now - i * 1000), labelIds: ['INBOX'],
        payload: { headers: [{ name: 'Subject', value: ids[i] }] } }] });
    },
  });
  for (const [module, path] of [['chat', '/api/chat/list?networks=WhatsApp'], ['gmail', '/api/mail/threads?filter=work:INBOX']]) {
    for (const raw of ['0', '-1', '1.5', '', 'garbage']) assert.equal((await h.get(`${path}&size=${raw}`)).status, 400);
    if (module === 'chat') assert.equal((await h.get(`${path}&size=41`)).status, 400);
    for (const [raw, size] of [[null, 8], [22, 22], [1, 1], [40, 40], ...(module === 'gmail' ? [[90, 40]] : [])]) {
      // Let the initial background Beeper scan finish before checking exact totals.
      let first;
      for (let attempt = 0; attempt < 10; attempt++) {
        first = (await h.get(`${path}${raw === null ? '' : `&size=${raw}`}`)).data;
        if (first.totalExact && !first.loading) break;
      }
      const second = (await h.get(`${path}&page=1${raw === null ? '' : `&size=${raw}`}`)).data;
      for (const [page, result] of [first, second].entries()) {
        const end = Math.min(ids.length, (page + 1) * size), start = page * size;
        assert.equal(result.size, raw === null ? undefined : size, module);
        assert.deepEqual([result.total, result.totalExact, result.unread, result.hasMore], [45, true, 15, end < 45], module);
        assert.deepEqual(result.items.map(item => item.id), ids.slice(start, end), module);
        for (const [j, row] of result.items.entries()) {
          const i = start + j;
          assert.equal(row.unread, unread(i), row.id);
          assert.equal(Boolean(row.hasPdf), pdf(i), row.id);
          if (module === 'chat') assert.equal(row.unreadCount, unread(i) ? i + 1 : 0, row.id);
        }
      }
    }
  }
  assert.equal(h.calls.beeper.filter(call => call === 'GET /v1/chats').length, 4, 'a single shared Beeper scan');
  assert.equal(h.calls.gmail.filter(({ q }) => q?.includes('filename:pdf')).length, 1, 'a single Gmail PDF index');
  assert.equal(h.calls.gmail.filter(({ route }) => route.startsWith('/threads/')).length, 45, 'one cached summary per visible thread');
});
