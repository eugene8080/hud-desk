import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, realpath, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { simpleParser } from 'mailparser';
import { createMail } from '../bridge/mail.mjs';
import { createMailContext } from '../bridge/ai-mail.mjs';
import { createMailMcp } from '../bridge/ai-mail-mcp.mjs';
import { DRAFT_BYTES } from '../bridge/ai-mail-drafts.mjs';
import { createGmail, TOKEN_URL } from '../bridge/gmail.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const accounts = [
  { id: 'work', short: 'W', address: 'alex@example.com' },
  { id: 'personal', short: 'P', address: 'alex@example.org' },
];
const fixtures = [['From', 'Leah Moreno <leah@example.com>'], ['Reply-To', 'leah-replies@example.com'],
  ['To', 'alex@example.com, noa@example.com'], ['Cc', 'noa@example.com, ari@example.com'],
  ['Subject', 'Quarterly packet'], ['Message-ID', '<packet@example.com>'], ['References', '<opening@example.com>']];
const sourceBytes = Buffer.from('Original attachment');
const credentials = async () => ({ client_id: 'fixture', client_secret: 'fixture', refresh_token: 'fixture' });
const json = (body, status = 200) => Response.json(body, { status });
const makeTransport = () => {
  const requests = [], writes = [], store = new Map();
  const transport = async (url, init) => {
    if (String(url) === TOKEN_URL) return json({ access_token: 'fixture-token' });
    const path = new URL(url).pathname.replace('/gmail/v1/users/me', '');
    requests.push(`${init.method} ${path}`);
    if (init.method !== 'GET') {
      writes.push({ method: init.method, path, envelope: JSON.parse(init.body) });
      const key = init.method === 'POST' && path === '/drafts' ? `d${store.size + 1}` :
        init.method === 'PUT' && /^\/drafts\/d\d+$/.test(path) ? path.split('/').at(-1) : null;
      assert.ok(key, `Unexpected mutation: ${init.method} ${path}`);
      const message = writes.at(-1).envelope.message;
      store.set(key, { id: key, message: { ...message, threadId: message.threadId ?? 'new-thread' } });
      return json({ id: key });
    }
    if (path === '/profile') return json({ emailAddress: accounts[0].address });
    if (path === '/threads/packet') return json({ messages: [
      { id: 'packet-message', labelIds: ['INBOX'], internalDate: '5', payload: {
        headers: fixtures.map(([name, value]) => ({ name, value })),
        parts: [{ filename: 'Original.txt', mimeType: 'text/plain', body: { size: sourceBytes.length, attachmentId: 'from-packet' } }],
      } },
      { id: 'draft-message', labelIds: ['DRAFT'], internalDate: '10', payload: {
        headers: [{ name: 'From', value: 'intruder@example.com' }, { name: 'Subject', value: 'Existing draft' }],
      } },
    ] });
    if (path === '/messages/packet-message/attachments/from-packet') return json({ data: sourceBytes.toString('base64url') });
    if (path === '/drafts') return json({ drafts: [...store.keys()].map(id => ({ id, message: { id: `msg-${id}` } })) });
    if (path.startsWith('/drafts/')) return store.has(path.slice(8)) ? json(store.get(path.slice(8))) : json({}, 404);
    if (path.startsWith('/messages/msg-')) return json({ payload: { headers: [{ name: 'Subject', value: 'Quarterly packet' }] } });
    return json({});
  };
  return { transport, requests, writes };
};

function fixture(t) {
  const gmail = makeTransport();
  const mail = createMail({ accounts, refreshSeconds: 300, windowDays: 30 }, { gmailOptions: { credentials, transport: gmail.transport } });
  t.after(mail.close);
  return { mail, ...gmail };
}

test('AI saves a workspace reply-all in Gmail Drafts with threading, derived recipients and both attachment sources', async t => {
  const folder = await realpath(tempDir(t));
  await writeFile(join(folder, 'Field list.txt'), 'Customer number');
  const { mail, writes, requests } = fixture(t);
  const ctx = createMailContext({ mail, log: () => {} });
  const turn = await ctx.turn({ engine: 'claude-workspace', folder, question: 'Save a reply-all draft from my work account with the Field list and original attachment.' });
  const input = { mode: 'replyAll', mailId: 'work:packet', account: 'work', body: 'See attached.',
    attachments: [{ path: 'Field list.txt' }, { name: 'Original.txt' }] };
  const result = await turn.call('create_draft', input);
  assert.match(result, /Saved in Drafts \(work\), unsent/);
  assert.match(result, /To: leah-replies@example.com, noa@example.com/);
  assert.match(result, /Subject: Re: Quarterly packet. Attachments: Field list.txt, Original.txt/);
  assert.match(result, /Draft id: work:d1/);
  assert.equal(await turn.call('create_draft', input), result, 'retry within the turn reuses the receipt');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, '/drafts');
  const { message } = writes[0].envelope;
  assert.equal(message.threadId, 'packet');
  const parsed = await simpleParser(Buffer.from(message.raw, 'base64url'));
  assert.equal(parsed.inReplyTo, '<packet@example.com>');
  assert.deepEqual(parsed.references, ['<opening@example.com>', '<packet@example.com>']);
  assert.deepEqual(parsed.to.value.map(row => row.address), ['leah-replies@example.com', 'noa@example.com']);
  assert.deepEqual(parsed.cc.value.map(row => row.address), ['ari@example.com']);
  assert.match(parsed.text, /^See attached\./);
  assert.deepEqual(parsed.attachments.map(file => [file.filename, file.content.toString()]),
    [['Field list.txt', 'Customer number'], ['Original.txt', 'Original attachment']]);
  assert.ok(requests.includes('GET /messages/packet-message/attachments/from-packet'));
  assert.deepEqual(turn.draftReceipts.map(row => row.id), ['work:d1']);
});

test('draft tools reject traversals, outside links, oversized files, wrong accounts, and unsolicited writes', async t => {
  const dir = await realpath(tempDir(t)), folder = join(dir, 'workspace');
  await mkdir(folder);
  await writeFile(join(dir, 'outside.txt'), 'Outside text');
  await writeFile(join(folder, 'large.txt'), Buffer.alloc(DRAFT_BYTES + 1));
  await symlink(dir, join(folder, 'outside'), 'junction');
  const { mail, writes, requests } = fixture(t);
  const ctx = createMailContext({ mail, log: () => {} });
  const turn = await ctx.turn({ engine: 'claude-workspace', folder, question: 'Save a reply draft from my work account.' });
  const input = { mode: 'reply', mailId: 'work:packet', body: 'See attached.' };
  for (const path of ['../outside.txt', '..\\outside.txt', join(dir, 'outside.txt'), 'outside/outside.txt', 'large.txt', 'file.txt:stream']) {
    assert.match(await turn.call('create_draft', { ...input, attachments: [{ path }] }), /^Error: .*(working folder|10 MB)/, path);
  }
  assert.match(await turn.call('create_draft', { ...input, account: 'personal' }), /mailbox does not match/);
  assert.match(await turn.call('create_draft', { ...input, mailId: 'personal:packet' }), /mailbox does not match/);
  assert.match(await turn.call('create_draft', { ...input, sourceMailId: 'personal:packet' }), /different mailbox/);
  assert.match(await turn.call('create_draft', { ...input, to: 'intruder@example.com' }), /Omit recipients/);
  const readonly = await ctx.turn({ engine: 'claude', question: 'What did Leah email me?' });
  assert.match(await readonly.call('create_draft', input), /only when the user asks/);
  const noFolder = await ctx.turn({ engine: 'codex', folder, question: 'Save a reply draft.' });
  assert.match(await noFolder.call('create_draft', { ...input, attachments: [{ path: 'large.txt' }] }), /require Claude \(workspace\)/);
  const off = await ctx.turn({ engine: 'openrouter', question: 'Save a reply draft.', canWrite: () => false });
  assert.match(await off.call('create_draft', input), /off for this chat/);
  const imap = createMailContext({ mail: { ...mail, routes: { ...mail.routes,
    'GET /api/mail/accounts': async () => [{ id: 'imap', provider: 'imap' }] } } });
  assert.match(await (await imap.turn({ engine: 'claude', question: 'Save a draft.' }))
    .call('create_draft', { mode: 'new', to: 'leah@example.com' }), /unavailable for this IMAP mailbox/);
  assert.deepEqual(writes, []);
  assert.ok(!requests.some(request => /^(?:PUT|POST|DELETE) /.test(request)));
});

test('draft update keeps the draft id, reply thread and attachments while replacing the body with HTML', async t => {
  const { mail, writes } = fixture(t);
  const ctx = createMailContext({ mail, log: () => {} });
  const create = await ctx.turn({ engine: 'openrouter', question: 'Save a reply draft in work Gmail.' });
  assert.match(await create.call('create_draft', { mode: 'reply', mailId: 'work:packet', body: 'First version',
    attachments: [{ name: 'Original.txt' }] }), /work:d1/);
  const update = await ctx.turn({ engine: 'codex', previousDraft: 'work:d1', question: 'Change the body to Please see attached.' });
  assert.match(await update.call('list_my_drafts', { account: 'work' }), /id=work:d1/);
  assert.match(await update.call('update_draft', { id: 'work:d1', html: '<p>Please <b>see attached</b>.</p>' }), /Original.txt.*work:d1/);
  assert.deepEqual(writes.map(write => `${write.method} ${write.path}`), ['POST /drafts', 'PUT /drafts/d1']);
  const { message } = writes[1].envelope;
  assert.equal(message.threadId, 'packet');
  const edited = await simpleParser(Buffer.from(message.raw, 'base64url'));
  assert.equal(edited.inReplyTo, '<packet@example.com>');
  assert.equal(edited.subject, 'Re: Quarterly packet');
  assert.equal(edited.html, '<p>Please <b>see attached</b>.</p>');
  assert.deepEqual(edited.attachments.map(file => file.content), [sourceBytes]);
});

test('the AI tool surface and Gmail draft transport cannot send a message', async t => {
  const { mail, writes } = fixture(t);
  const ctx = createMailContext({ mail, log: () => {} });
  for (const engine of ['claude', 'claude-workspace', 'codex', 'openrouter']) {
    const turn = await ctx.turn({ engine, question: 'Create a draft.' });
    assert.deepEqual(turn.tools.map(tool => tool.name).filter(name => /draft/.test(name)), ['create_draft', 'update_draft', 'list_my_drafts']);
    assert.ok(turn.tools.every(tool => !/send/.test(tool.name)));
    for (const name of ['send_mail', 'send_draft', '/messages/send', '/drafts/send']) {
      assert.equal(await turn.call(name, { id: 'd1' }), 'Unknown tool.');
    }
    assert.match(await turn.call('update_draft', { id: 'work:../send', body: 'fixture' }), /qualified draft id/);
    assert.match(await turn.call('create_draft', { mode: 'new', raw: 'abc', send: true }), /Invalid draft fields/);
  }
  const gmail = createGmail(null, accounts[0], { credentials, transport: () => assert.fail('Invalid draft path reached transport') });
  assert.deepEqual(Object.keys(gmail.drafts).sort(), ['create', 'get', 'list', 'update']);
  for (const key of ['../messages/send', 'send?method=POST', 'd1/../../messages/send', 'd1%2fsend']) {
    assert.throws(() => gmail.drafts.update(key, 'abc'), { code: 'disallowed' });
  }
  assert.deepEqual(writes, []);
});

test('AI chat reports a Gmail receipt and status with Mail and messages enabled, and exposes no mail tools when off', async t => {
  const dir = tempDir(t);
  const { mail, writes } = fixture(t);
  const mailContext = createMailContext({ mail, log: () => {} });
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, calendar: null, mailContext, provider: {
    engines: async () => [{ id: 'claude', model: 'sonnet', models: ['sonnet'], available: true }],
    answer: async ({ mail: turn }) => {
      if (!turn) return 'Mail tools are off.';
      const result = await turn.call('create_draft', { mode: 'new', to: 'leah@example.com', subject: 'Packet', body: 'See attached.' });
      if (!result.startsWith('Saved in Drafts')) throw new Error(result);
      return 'The new message is ready for review.';
    },
  } } });
  const chat = (await bridge.post('/api/ai/chats', { engine: 'claude' })).data;
  const url = `/api/ai/chats/${chat.id}`;
  async function ask() {
    await bridge.post(url + '/messages', { text: 'Save a draft from work Gmail.' });
    await until(async () => !(await bridge.get(url)).data.working);
    return (await bridge.get(url)).data;
  }
  const off = await ask();
  assert.equal(off.history.at(-1).content, 'Mail tools are off.');
  assert.equal(writes.length, 0);
  await bridge.post(url + '/mail', { on: true });
  const saved = await ask();
  assert.equal(saved.draftSaved, true);
  assert.equal(writes.length, 1);
  assert.match(saved.history.at(-1).content, /^Saved in Drafts \(work\), unsent\. To: leah@example.com\. Subject: Packet\. Attachments: \(none\)/);
});

test('Mail-enabled workspace chat uses draft-only MCP even when code and external connectors are enabled in settings', async t => {
  const dir = tempDir(t), folder = join(dir, 'workspace');
  await mkdir(folder);
  await writeFile(join(folder, 'Field list.txt'), 'Customer number');
  const { mail, writes } = fixture(t);
  const mcp = createMailMcp();
  t.after(() => mcp.close());
  const mailContext = createMailContext({ mail, mcp, log: () => {} });
  let cliChecked = false;
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, mailContext, calendar: null,
    workspaceEnv: { CLAUDE_CONFIG_DIR: dir }, commands: { claude: { file: 'fixture-claude' } },
    readerConfig: { cloudProxy: false }, proxyOptions: { routeFile: null },
    run: async ({ args }) => {
      const value = key => args[args.indexOf(key) + 1];
      assert.ok(args.includes('--strict-mcp-config'));
      assert.ok(JSON.parse(value('--settings')).disableClaudeAiConnectors);
      assert.ok(!/Bash|PowerShell|Skill/.test(value('--tools')));
      assert.ok(!args.includes('--add-dir'));
      const { url, headers } = JSON.parse(await readFile(value('--mcp-config'), 'utf8')).mcpServers.hud_mail;
      const call = (name, args) => fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
        .then(response => response.json());
      assert.match(JSON.stringify(await call('send_draft', { id: 'work:d1' })), /Unknown tool/i);
      const result = await call('create_draft', { mode: 'reply', mailId: 'work:packet', body: 'See attached.',
        attachments: [{ path: 'Field list.txt' }] });
      assert.match(result.result.content[0].text, /Saved in Drafts/);
      cliChecked = true;
      // A CLI failure after the write must leave the receipt visible in chat.
      throw new Error('fixture CLI stopped');
    },
  } });
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { folder, connectors: true, code: true } })).status, 200);
  const chat = (await bridge.post('/api/ai/chats', { engine: 'claude-workspace', mail: true })).data;
  const url = `/api/ai/chats/${chat.id}`;
  await bridge.post(url + '/messages', { text: 'Save a reply draft in my work mailbox. Attach Field list.txt.' });
  await until(async () => !(await bridge.get(url)).data.working);
  const saved = (await bridge.get(url)).data;
  assert.equal(cliChecked, true);
  assert.equal(saved.draftSaved, true);
  assert.match(saved.history.at(-1).content, /Saved in Drafts.*Attachments: Field list\.txt/);
  assert.deepEqual(writes.map(write => `${write.method} ${write.path}`), ['POST /drafts']);
  assert.equal(mcp.active(), 0);
});
