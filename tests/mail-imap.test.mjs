import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { simpleParser } from 'mailparser';
import { createBridge } from '../bridge/server.mjs';
import { readMailConfig } from '../bridge/mail.mjs';

const secret = 'synthetic-app-password-for-test';
const address = 'inbox@example.test';
const privateHost = 'private.example.test';
const gmailThread = '18446744073709551600';
const project = 'Projects/会議';
const all = '[Google Mail]/All Mail';
const trash = 'Deleted Items';
const config = {
  windowDays: 30, refreshSeconds: 120, accounts: [{
    id: 'fixture', short: 'F', provider: 'imap', address, secretFile: '.local/test-fixture.pass',
    imap: { host: 'imap.example.test', port: 993, tls: 'implicit' },
    smtp: { host: 'smtp.example.test', port: 587, tls: 'starttls' },
  }],
};
const mailbox = (path, specialUse) => ({ path, specialUse, flags: new Set() });
const picture = Buffer.alloc(3000, 0x61);

function message(uid, id, { subject = 'Planning', age = uid, references = [], replyTo, labels = [],
  html = false, seen = false, threadId = gmailThread } = {}) {
  const date = new Date(Date.now() - age * 86_400_000);
  const from = 'Sender <sender@example.test>';
  const source = [
    `Message-ID: <${id}@example.test>`, `Date: ${date.toUTCString()}`, `From: ${from}`,
    `To: ${address}, Other <other@example.test>`, 'Cc: Copy <copy@example.test>',
    `Subject: ${subject}`, ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    ...(references.length ? [`References: ${references.join(' ')}`, `In-Reply-To: ${references.at(-1)}`] : []),
    'MIME-Version: 1.0', ...(html ? [
      'Content-Type: multipart/related; boundary=synthetic', '',
      '--synthetic', 'Content-Type: text/html; charset=utf-8', '',
      '<p>Picture before this text.</p><img src="cid:photo"><p>Newsletter</p>',
      '<img src="https://news.example.test/photo.png"><img width="1" src="https://news.example.test/pixel.png">',
      '--synthetic', 'Content-Type: image/png; name=photo.png', 'Content-ID: <photo>',
      'Content-Transfer-Encoding: base64', '', picture.toString('base64'), '--synthetic--',
    ] : ['Content-Type: text/plain; charset=utf-8', '', 'Original plain body.']),
  ].join('\r\n');
  return { uid, source: Buffer.from(source), internalDate: date, threadId, emailId: String(100 + uid),
    envelope: { subject, from: [{ name: 'Sender', address: 'sender@example.test' }],
      messageId: `<${id}@example.test>`, inReplyTo: references.at(-1) },
    headers: Buffer.from(`References: ${references.join('\r\n ')}\r\n\r\n`),
    flags: new Set(seen ? ['\\Seen'] : []), labels: new Set(labels) };
}

function fakeMailbox(gmail, yahoo = false) {
  const inbox = yahoo ? 'Inbox' : 'INBOX';
  const folders = [
    mailbox(inbox), mailbox(project), mailbox('Sent', yahoo ? undefined : '\\Sent'), mailbox(trash, '\\Trash'),
    mailbox(gmail ? all : 'Archive', gmail ? '\\All' : '\\Archive'),
    ...(yahoo ? ['Bulk', 'Bulk Mail', 'Draft', 'All Mail'].map(path => mailbox(path)) : []),
    { ...mailbox('Parent'), flags: new Set(['\\Noselect']) },
  ];
  const first = message(1, 'first', { age: 40, labels: ['\\Inbox', project], seen: gmail });
  const latest = message(2, 'latest', { age: 1, references: ['<first@example.test>', '<missing@example.test>'],
    labels: [project], replyTo: 'Replies <reply@example.test>', html: true });
  const separate = message(3, 'separate', { age: 2, labels: ['\\Inbox'], seen: true, threadId: '99' });
  const data = gmail ? new Map([[all, [first, latest, separate]], [trash, []]]) : new Map([
    [inbox, [first, separate]],
    [project, [{ ...first, uid: 51, flags: new Set() }]],
    ['Sent', [latest]], ['Archive', []], [trash, []],
  ]);
  const calls = [], sent = [], appended = [];
  const failure = {};
  let nextUid = 1000;
  const copy = item => ({ ...item, flags: new Set(item.flags), labels: new Set(item.labels) });
  class FakeImap extends EventEmitter {
    capabilities = new Map([['MOVE', true], ...(gmail ? [['X-GM-EXT-1', true]] : [])]);
    async connect() {
      if (failure.imap) throw Object.assign(new Error(secret), { authenticationFailed: true });
    }
    async logout() { assert.equal(this.mailbox, undefined); }
    close() {}
    async list() { return folders; }
    async getMailboxLock(path, { readOnly }) {
      assert.equal(this.mailbox, undefined);
      this.mailbox = { path, readOnly, exists: data.get(path)?.length ?? 0,
        uidValidity: BigInt(folders.findIndex(folder => folder.path === path) + 1) };
      return { release: () => { this.mailbox = undefined; } };
    }
    async search(criteria, options) {
      assert.equal(options.uid, true);
      calls.push(['search', this.mailbox.path, criteria]);
      let rows = data.get(this.mailbox.path) ?? [];
      if (criteria.seq) {
        const [start, end] = criteria.seq.split(':').map(Number);
        rows = rows.slice(start - 1, end);
      } else if (yahoo) rows = rows.slice(-500); // Simulate a successful but truncated SEARCH.
      if (criteria.threadId) rows = rows.filter(row => row.threadId === criteria.threadId);
      if (criteria.uid) rows = rows.filter(row => String(row.uid) === criteria.uid);
      if (criteria.emailId) rows = rows.filter(row => row.emailId === criteria.emailId);
      if (criteria.gmraw?.startsWith('{')) rows = rows.filter(row => !row.flags.has('\\Seen') ||
        row.internalDate >= Date.now() - 30 * 86_400_000);
      if (criteria.gmraw?.includes('(Newsletter)') || criteria.text) {
        rows = rows.filter(row => row.source.includes(criteria.text ?? 'Newsletter'));
      }
      if (criteria.header) rows = rows.filter(row => row.envelope.messageId === criteria.header['Message-ID']);
      return rows.map(row => row.uid);
    }
    async fetchAll(uids, fields, options) {
      assert.equal(options.uid, true);
      calls.push(['fetch', this.mailbox.path, fields]);
      return (data.get(this.mailbox.path) ?? []).filter(item => uids.includes(item.uid)).map(copy);
    }
    async fetchOne(uid, fields, options) {
      assert.equal(this.mailbox.readOnly, true);
      assert.equal(options.uid, true);
      assert.equal(typeof fields.source.maxLength, 'number');
      return (data.get(this.mailbox.path) ?? []).find(row => row.uid === uid);
    }
    async messageFlagsAdd(uids, labels, options) { return this.change(uids, labels, options, 'add'); }
    async messageFlagsRemove(uids, labels, options) { return this.change(uids, labels, options, 'delete'); }
    change(uids, labels, options, method) {
      assert.equal(this.mailbox.readOnly, false);
      assert.equal(options.uid, true);
      calls.push([method, this.mailbox.path, uids, labels, options]);
      for (const row of data.get(this.mailbox.path) ?? []) {
        if (!uids.includes(row.uid)) continue;
        for (const label of labels) (options.useLabels ? row.labels : row.flags)[method](label);
      }
      return true;
    }
    async messageMove(uids, dest, options) {
      assert.equal(this.mailbox.readOnly, false);
      assert.equal(options.uid, true);
      const from = this.mailbox.path;
      calls.push(['move', from, dest, uids]);
      const target = gmail && dest === 'INBOX' ? all : dest;
      const rows = data.get(from);
      const uidMap = new Map();
      for (const row of rows.filter(item => uids.includes(item.uid))) {
        uidMap.set(row.uid, nextUid);
        if (gmail) row.labels = new Set(dest === 'INBOX' ? ['\\Inbox'] : ['\\Trash']);
        data.get(target).push({ ...row, uid: nextUid++ });
      }
      data.set(from, rows.filter(item => !uids.includes(item.uid)));
      // Also cover UID MOVE success without a COPYUID response.
      return from === project ? {} : { uidMap, uidValidity: BigInt(folders.findIndex(folder => folder.path === target) + 1) };
    }
    async append(path, raw, flags) {
      appended.push({ path, raw, flags });
    }
  }
  const options = {
    credentials: async () => secret,
    createClient: opts => {
      assert.equal(opts.auth.pass, secret);
      assert.equal(opts.logger, false);
      assert.equal(opts.secure, true);
      assert.equal(opts.tls.rejectUnauthorized, true);
      return new FakeImap();
    },
    createTransport: opts => {
      assert.equal(opts.auth.pass, secret);
      assert.equal(opts.logger, false);
      assert.equal(opts.debug, false);
      assert.equal(opts.secure, false);
      assert.equal(opts.requireTLS, true);
      return { sendMail: async mail => {
        sent.push(mail);
        if (failure.smtp) throw new Error(secret);
        return { accepted: mail.envelope.to };
      } };
    },
  };
  return { options, calls, sent, appended, data, failure, inbox };
}

function harness(t, gmail, yahoo = false) {
  const fake = fakeMailbox(gmail, yahoo);
  const images = [];
  const logs = [];
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
  const mailConfig = yahoo ? { ...config, accounts: config.accounts.map(account => ({
    ...account, imap: { ...account.imap, host: 'imap.mail.yahoo.com' },
  })) } : config;
  const server = createBridge({ token: 'fake-bridge', privateHosts: [privateHost], mailConfig,
    beeperConfig: null, mailOptions: {
      imapOptions: fake.options, coldWaitMs: 1000,
      imaging: { available: () => true, readable: async () => false, render: async (_key, load) => ({ bytes: (await load()).length }) },
      fetchRemote: async url => { images.push(url); return Buffer.alloc(987); },
    } });
  t.after(() => server.emit('close'));
  function request(path, body, { token = 'fake-bridge', host = privateHost } = {}) {
    return new Promise(resolve => {
      const binary = Buffer.isBuffer(body);
      const req = Readable.from(body ? [binary ? body : Buffer.from(JSON.stringify(body))] : []);
      Object.assign(req, { url: path, method: body ? 'POST' : 'GET', headers: {
        host, authorization: `Bearer ${token}`, ...(body && { 'content-type': binary ? 'application/octet-stream' : 'application/json' }),
      } });
      const res = {
        setHeader() {},
        writeHead(statusCode) { this.statusCode = statusCode; },
        end(body) { resolve({ status: this.statusCode, answer: JSON.parse(body) }); },
      };
      server.emit('request', req, res);
    });
  }
  async function get(path) {
    const response = await request(`/api/mail/${path}`);
    assert.equal(response.status, 200, JSON.stringify(response.answer));
    return response.answer;
  }
  const labels = () => get('labels?account=fixture');
  const threads = (label = 'INBOX', params = '') => get(`threads?filter=fixture:${label}${params}`);
  const action = async (id, action) => {
    const { status, answer } = await request(action === 'read' ? '/api/mail/read' : '/api/mail/modify',
      { account: 'fixture', threadId: id, ...(action !== 'read' && { action }) });
    assert.equal(status, 200, JSON.stringify(answer));
    assert.deepEqual(answer, { ok: true });
  };
  return { ...fake, request, get, labels, threads, action, images, logs };
}

test('a company analysis sent through SMTP goes only to the authenticated mailbox', async t => {
  const h = harness(t, false);
  const path = '/api/markets/share';
  const report = { name: 'Fixture analysis', title: 'Fixture analysis', subtitle: '1 Jan 2026',
    source: 'Source Demo data', content: '<div class="cv"><p class="cv-facts">Fixture data</p></div>',
    omitted: 'Charts omitted.', attached: 'Text attached.' };
  const input = { target: 'email', account: 'fixture', format: 'text', report, sendId: 'fixture-self' };
  assert.deepEqual((await h.request(path)).answer.accounts, [{ id: 'fixture', address }]);
  assert.equal((await h.request(path, { ...input, to: 'other@example.test' })).status, 400);
  assert.equal((await h.request(path, input)).status, 200);
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.sent[0].envelope, { from: address, to: [address] });
  const mime = await simpleParser(h.sent[0].raw);
  assert.equal(mime.to.value[0].address, address);
  assert.equal(mime.cc, undefined);
  assert.equal(mime.bcc, undefined);
  assert.equal(mime.attachments[0].contentType, 'text/markdown');
  assert.match(mime.attachments[0].content.toString(), /Fixture data/);
});

test('Yahoo handles mixed-case Inbox, special-use fallbacks, paged SEARCH and explicit Seen changes', async t => {
  const h = harness(t, false, true);
  const inbox = Array.from({ length: 505 }, (_, i) => message(i + 10, 'yahoo-' + i,
    { age: i / 24, subject: 'Yahoo ' + i, seen: i > 0 }));
  h.data.set(h.inbox, inbox);
  assert.deepEqual((await h.labels()).map(row => row.name), ['Inbox', 'Archive', project, 'Sent']);
  const page = await h.threads();
  assert.equal(page.total, 505);
  assert.deepEqual(h.calls.filter(([verb, path]) => verb === 'search' && path === h.inbox)
    .map(call => call[2].seq), ['6:505', '1:5']);
  const item = page.items[0];
  assert.equal(item.subject, 'Yahoo 0');
  assert.equal(item.unread, true);
  await h.get('thread?account=fixture&id=' + item.id);
  assert.equal(inbox[0].flags.has('\\Seen'), false);
  await h.action(item.id, 'read');
  assert.equal(inbox[0].flags.has('\\Seen'), true);
  await h.action(item.id, 'unread');
  assert.equal(inbox[0].flags.has('\\Seen'), false);
  const result = await h.request('/api/mail/send', { account: 'fixture', sendId: 'yahoo-send',
    mode: 'new', to: 'recipient@example.com', subject: 'Fixture', body: 'Fixture' });
  assert.equal(result.status, 200, JSON.stringify(result.answer));
  assert.equal(h.appended[0]?.path, 'Sent');
  assert.deepEqual(h.appended[0].flags, ['\\Seen']);
});

test('IMAP wide pages reuse the catalogue and carry PDF and unread on every row', async t => {
  const h = harness(t, false);
  const rows = Array.from({ length: 45 }, (_, i) => {
    const index = i + 1;
    const row = message(index, `bulk-${index}`, { age: index / 24, subject: `Bulk ${index}`, seen: index % 3 !== 0 });
    return { ...row, bodyStructure: { type: index % 2 === 0 ? 'application/pdf' : 'text/plain' } };
  });
  for (const path of h.data.keys()) h.data.set(path, path === 'INBOX' ? rows : []);
  for (const size of [22, 40]) {
    for (const page of [0, 1]) {
      const result = await h.threads('INBOX', `&page=${page}&size=${size}`);
      const start = page * size, end = start + size;
      assert.deepEqual([result.size, result.total, result.unread, result.hasMore], [size, 45, 15, end < 45]);
      assert.deepEqual(result.items.map(item => [item.subject, Boolean(item.hasPdf), item.unread]),
        rows.slice(start, end).map(row => [row.envelope.subject, row.uid % 2 === 0, row.uid % 3 === 0]));
    }
  }
  assert.equal(h.calls.filter(([kind]) => kind === 'fetch').length, 1, 'one metadata and BODYSTRUCTURE batch');
});

test('Gmail IMAP uses Gmail IDs, labels and search, and preserves labels across mutations', async t => {
  const h = harness(t, true);
  assert.deepEqual((await h.request('/api/capabilities')).answer.modules, ['coding', 'email', 'reader']);
  assert.deepEqual(await h.get('accounts'), [{ id: 'fixture', short: 'F', address, ok: true, provider: 'imap' }]);
  assert.equal((await h.request('/api/mail/accounts', null, { token: 'wrong' })).status, 401);
  assert.equal((await h.request('/api/mail/accounts', null, { host: 'public.example.test' })).status, 403);
  const labels = await h.labels();
  const work = labels.find(label => label.name === project);
  assert.deepEqual(labels.map(label => [label.name, label.unread]), [['Inbox', 0], [project, 1]]);
  assert(labels.every(label => !label.id.startsWith('CATEGORY_')));
  const page = await h.threads('INBOX', '&size=1');
  assert.equal(page.hasMore, false); // The older read Inbox member is outside the metadata window.
  assert.equal(page.items[0].id, 'gt_99');
  const id = `gt_${gmailThread}`;
  const filtered = await h.threads(work.id, '&q=Newsletter');
  assert.equal(filtered.items[0].id, id);
  assert.equal(filtered.unread, 1);
  assert.ok(h.calls.some(call => call[0] === 'search' && call[2].gmraw === '{newer_than:30d is:unread}'));
  assert.ok(h.calls.some(call => call[0] === 'fetch' && call[2].labels && call[2].threadId));

  const read = await h.get(`thread?account=fixture&id=${id}`);
  assert.equal(read.subject, 'Planning');
  assert.equal(read.messages.length, 2);
  assert.ok(read.messages[1].text.includes('[[img:0]]'));
  assert.ok(read.messages[1].text.includes('[[img:1]]'));
  assert.deepEqual(read.messages[1].images, [{ part: '1', name: 'photo.png' }, { remote: 1, name: '' }]);
  assert.deepEqual(h.images, []);
  const picturePath = `image?account=fixture&message=${read.messages[1].id}`;
  assert.equal((await h.get(picturePath + '&part=1')).bytes, picture.length);
  assert.equal((await h.get(picturePath + '&remote=1')).bytes, 987);
  assert.deepEqual(h.images, ['https://news.example.test/photo.png']);
  assert.ok(h.calls.some(call => call[0] === 'search' && call[2].threadId === gmailThread));
  assert.ok(h.calls.some(call => call[0] === 'search' && call[2].emailId === '102'));

  await h.action(id, 'read');
  assert.equal((await h.threads(work.id)).unread, 0);
  await h.action(id, 'unread');
  assert.equal((await h.threads('INBOX', '&size=1')).hasMore, true);
  assert.equal((await h.threads('INBOX', '&page=1&size=1')).items[0].id, 'gt_99');
  await h.action(id, 'star');
  assert.equal((await h.threads(work.id)).items[0].starred, true);
  await h.action(id, 'unstar');
  await h.action(id, 'archive');
  assert.equal((await h.threads()).items.length, 1);
  assert.ok(h.calls.some(call => call[0] === 'delete' && call[3][0] === '\\Inbox' && call[4].useLabels));
  await h.action(id, 'unarchive');
  assert.equal((await h.threads()).items.length, 2);
  await h.action(id, 'archive');
  await h.action(id, 'trash');
  assert.equal((await h.threads(work.id)).items.length, 0);
  await h.action(id, 'untrash');
  assert.equal((await h.threads(work.id)).items[0].id, id);
  assert.equal((await h.threads()).items.length, 1);
  assert.equal(h.data.get(all).filter(row => row.labels.has(project)).length, 2);
  assert.ok(!h.logs.join('\n').includes(secret));
});

test('generic IMAP groups References across folders and restores each copy to its origin', async t => {
  const h = harness(t, false);
  const labels = await h.labels();
  const work = labels.find(row => row.name === project);
  const sent = labels.find(row => row.name === 'Sent');
  const archive = labels.find(row => row.name === 'Archive');
  assert.deepEqual(labels.map(row => row.name), ['Inbox', 'Archive', project, 'Sent']);
  assert(labels.every(label => !label.id.startsWith('CATEGORY_')));
  assert.equal(work.unread, 1);
  const page = await h.threads(`INBOX,fixture:${work.id},fixture:${sent.id}`, '&size=1');
  const [summary] = page.items;
  assert.equal(summary.count, 2);
  assert.equal(page.hasMore, true);
  assert.equal(page.unread, 1);
  assert.equal((await h.threads(sent.id, '&q=Newsletter')).items[0].id, summary.id);
  const reader = await h.get(`thread?account=fixture&id=${summary.id}`);
  assert.equal(reader.messages.length, 2);
  assert.equal(reader.messages[0].text, 'Original plain body.');
  await h.action(summary.id, 'read');
  for (const path of ['INBOX', 'Sent', project]) assert.ok(h.data.get(path)[0].flags.has('\\Seen'));
  await h.action(summary.id, 'unread');
  await h.action(summary.id, 'star');
  assert.equal((await h.threads()).items[0].starred, true);
  await h.action(summary.id, 'unstar');
  assert.equal((await h.threads()).items[0].starred, false);
  await h.action(summary.id, 'archive');
  assert.equal((await h.threads()).items.length, 1);
  assert.equal((await h.threads(archive.id)).items[0].id, summary.id);
  await h.action(summary.id, 'unarchive');
  assert.equal((await h.threads()).items.length, 2);
  await h.action(summary.id, 'trash');
  assert.equal(h.data.get(trash).length, 3);
  await h.action(summary.id, 'untrash');
  assert.equal(h.data.get(trash).length, 0);
  assert.equal(h.data.get(project).length, 1);
  assert.equal(h.data.get('Sent').length, 1);
  assert.equal((await h.threads()).items[0].id, summary.id);
  assert.ok(!h.calls.some(call => call[0] === 'search' && call[2].gmraw));
});

// Row 0's '1-8 of 56' (2026-11-30): an IMAP list's total is what the list can page through, the
// folder's (or Gmail label's) threads in the window, exact once the catalog is read. Gmail IMAP's
// older read Inbox member is outside the window and is not counted.
for (const gmail of [true, false]) {
  test(`${gmail ? 'Gmail' : 'generic'} IMAP thread lists carry the window's thread count as an exact total`, async t => {
    const h = harness(t, gmail);
    const labels = await h.labels();
    for (const filter of ['INBOX', labels.map(label => label.id).join(',fixture:')]) {
      const seen = new Set();
      let first;
      for (let page = 0; page < 20; page++) {
        const answer = await h.threads(filter, `&size=1&page=${page}`);
        first ??= answer;
        assert.equal(answer.totalExact, true, filter);
        assert.equal(answer.total, first.total, filter);
        for (const item of answer.items) seen.add(item.id);
        if (!answer.hasMore) break;
      }
      assert.equal(first.total, seen.size, `${filter}: ${first.total} vs ${seen.size} reachable`);
    }
    if (gmail) assert.equal((await h.threads('INBOX')).total, 1);
  });
}

test('SMTP builds new, reply, reply-all and forward mail once per send ID', async t => {
  const h = harness(t, false);
  const [{ id }] = (await h.threads()).items;
  const base = { account: 'fixture', threadId: id, body: 'My reply' };
  for (const mode of ['new', 'reply', 'replyAll', 'forward']) {
    const fields = mode === 'new' ? { to: 'new@example.test', subject: 'New mail' }
      : await h.get(`compose?account=fixture&id=${id}&mode=${mode}`);
    if (mode === 'reply') assert.match(fields.to, /reply@example.test/);
    if (mode === 'replyAll') {
      assert.match(fields.to, /other@example.test/);
      assert.match(fields.cc, /copy@example.test/);
      assert.ok(!fields.to.includes(address));
    }
    if (mode === 'forward') {
      assert.equal(fields.to, '');
      fields.to = 'forward@example.test';
    }
    const draft = { ...base, ...fields, mode, sendId: `unique-${mode}` };
    const responses = await Promise.all([h.request('/api/mail/send', draft), h.request('/api/mail/send', draft)]);
    assert.equal(responses[0].status, 200, JSON.stringify(responses[0]));
    assert.deepEqual(responses[0], responses[1]);
    const submission = h.sent.at(-1);
    const parsed = await simpleParser(submission.raw);
    assert.equal(parsed.from.value[0].address, address);
    assert.equal(submission.envelope.from, address);
    assert.equal(parsed.messageId, responses[0].answer.id);
    assert.ok(parsed.date instanceof Date);
    if (mode === 'reply' || mode === 'replyAll') {
      assert.equal(parsed.inReplyTo, '<latest@example.test>');
      assert.deepEqual(parsed.references, ['<first@example.test>', '<missing@example.test>', '<latest@example.test>']);
      assert.match(parsed.text, /\nOn .+ wrote:/);
    } else {
      assert.equal(parsed.inReplyTo, undefined);
      assert.equal(parsed.references, undefined);
    }
    if (mode === 'forward') assert.match(parsed.text, /Forwarded message/);
  }
  assert.equal(h.sent.length, 4);
  assert.deepEqual(h.appended.map(({ path }) => path), ['Sent', 'Sent', 'Sent', 'Sent']);
  assert.ok(!JSON.stringify(h.sent).includes(secret));
});

test('server and transport errors expose fixed codes without secrets and uncertain sends stay deduplicated', async t => {
  const h = harness(t, true);
  h.failure.imap = true;
  const [account] = await h.get('accounts');
  assert.deepEqual({ ok: account.ok, error: account.error }, { ok: false, error: 'auth' });
  assert.deepEqual(await h.request('/api/mail/labels?account=fixture'), { status: 502, answer: { error: 'auth' } });
  h.failure.imap = false;
  h.failure.smtp = true;
  const draft = { account: 'fixture', mode: 'new', sendId: 'uncertain-001', to: 'recipient@example.test', body: 'Body' };
  const first = await h.request('/api/mail/send', draft);
  assert.deepEqual(first, { status: 502, answer: { error: 'send-uncertain' } });
  h.failure.smtp = false;
  assert.deepEqual(await h.request('/api/mail/send', draft), first);
  assert.equal(h.sent.length, 1);
  const next = { ...draft, sendId: 'successful-001' };
  assert.equal((await h.request('/api/mail/send', next)).status, 200);
  assert.equal(h.sent.length, 2);
  assert.equal(h.appended.length, 0);
  assert.ok(!JSON.stringify({ account, logs: h.logs }).includes(secret));
});

test('mail provider config accepts mixed accounts and refuses plaintext TLS and secret path escapes', () => {
  const imap = config.accounts[0];
  const mixed = structuredClone(config);
  mixed.accounts.push({ id: 'legacy', short: 'L', address, tokenFile: '.local/fake-token.json' });
  mixed.oauthClientFile = '.local/fake-client.json';
  assert.deepEqual(readMailConfig(mixed).accounts.map(account => account.provider), ['imap', 'gmail-api']);
  const asConfig = entry => ({ ...config, accounts: [{ ...imap, ...entry }] });
  for (const entry of [
    { secretFile: '.local/../out.txt' }, { smtp: { ...imap.smtp, tls: 'none' } }, { provider: 'other' },
    { imap: { ...imap.imap, host: 'https://user:password@example.test' } },
  ]) assert.equal(readMailConfig(asConfig(entry)), null);
  const normalized = readMailConfig(asConfig({ password: secret, smtp: { ...imap.smtp, password: secret } }));
  assert.ok(!JSON.stringify(normalized).includes(secret));
});

// The PDF mark on list rows (2026-11-30): the thread holds a message whose body structure, fetched with
// the envelope in the same FETCH (no extra round trip), has a PDF part.
test('IMAP list rows mark a thread with a PDF attachment from its body structure', async t => {
  const h = harness(t, false);
  const inbox = h.data.get('INBOX');
  inbox[1].bodyStructure = { type: 'multipart/mixed', childNodes: [{ type: 'text/plain' },
    { type: 'application/octet-stream', disposition: 'attachment', dispositionParameters: { filename: 'Harbour map.PDF' } }] };
  inbox[0].bodyStructure = { type: 'text/plain' };
  const page = await h.threads('INBOX');
  assert.equal(page.items.length, 2);
  assert.deepEqual(page.items.map(item => item.hasPdf), [undefined, true], 'the separate message has the PDF; the planning thread none');
  assert.ok(h.calls.some(call => call[0] === 'fetch' && call[2].bodyStructure === true), 'body structures come with the listing FETCH');
  assert.ok(h.calls.every(call => ['search', 'fetch'].includes(call[0])), 'read only');
});

// Content search over IMAP (2026-12-02; bridge/search.mjs, bridge/mail-imap.mjs): Enter on a Ctrl+F query in the
// Email list. Generic IMAP: a TEXT search in every listed folder (not Trash), whole folders (no date window), each
// folder opened read-only; the results are the catalogue's threads, newest first. Gmail over IMAP: its own grammar
// (X-GM-RAW) in All Mail. Nothing is written (no flag, label or move).
test('IMAP search: TEXT in every listed folder read-only, Gmail IMAP X-GM-RAW in All Mail, threads newest first, nothing written', async t => {
  const h = harness(t, false);
  const old = message(7, 'old-newsletter', { age: 200, subject: 'Old bulletin', html: true });
  h.data.set('Archive', [old]);
  const { status, answer } = await h.request('/api/mail/search?' + new URLSearchParams({ account: 'fixture', q: 'Newsletter' }));
  assert.equal(status, 200, JSON.stringify(answer));
  assert.deepEqual(answer.items.map(item => [item.subject, item.account]), [['Planning', 'fixture'], ['Old bulletin', 'fixture']],
    'the thread of the HTML newsletter and a 200-day-old one: no date window');
  const searched = h.calls.filter(([verb, , criteria]) => verb === 'search' && criteria?.text === 'Newsletter').map(([, path]) => path).sort();
  assert.deepEqual(searched, ['Archive', 'INBOX', project, 'Sent'].sort(), 'every listed folder, not Trash');
  assert.ok(!h.calls.some(([verb]) => ['add', 'delete', 'move'].includes(verb)), 'nothing written');
  assert.equal((await h.request('/api/mail/search?' + new URLSearchParams({ account: 'fixture', q: '' }))).status, 400);

  const gmail = harness(t, true);
  const result = await gmail.request('/api/mail/search?' + new URLSearchParams({ account: 'fixture', q: 'Newsletter' }));
  assert.equal(result.status, 200, JSON.stringify(result.answer));
  assert.ok(gmail.calls.some(([verb, path, criteria]) => verb === 'search' && path === all && criteria?.gmraw === 'Newsletter'));
  assert.ok(!gmail.calls.some(([verb]) => ['add', 'delete', 'move'].includes(verb)), 'nothing written');
});
