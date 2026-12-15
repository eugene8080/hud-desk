// Mail and messages in AI Chat (2026-12-15, bridge/ai-mail.mjs, bridge/ai-mail-mcp.mjs). Fixture mailboxes and chats
// with invented people and example.com / example.org addresses; fake CLIs and a fake Ollama.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, mkdir } from 'node:fs/promises';
import { request } from 'node:http';
import { join } from 'node:path';
import { asksAboutChats, asksAboutMail, asksToSave, createMailContext, MAIL_LIMITS, mailToolDefinitions, questionTerms,
  SAVE_FOLDER } from '../bridge/ai-mail.mjs';
import { createMailMcp } from '../bridge/ai-mail-mcp.mjs';
import { claudeChatArgs, codexChatArgs, createAiEngines } from '../bridge/ai-engines.mjs';
import { claudeWorkspaceArgs } from '../bridge/ai-workspace.mjs';
import { captureConsole, serve, tempDir, until } from './reader-helpers.mjs';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-15T09:00:00Z');
const reply = content => new Response(JSON.stringify(content));

// ---- Fixtures ----
function fixtureMail({ accounts: accountRows } = {}) {
  const accounts = accountRows ?? [
    { id: 'work', short: 'W', address: 'me@example.com', ok: true, provider: 'gmail' },
    { id: 'personal', short: 'P', address: 'me@example.org', ok: true, provider: 'gmail' },
  ];
  const long = 'Long paragraph about the quarterly plan. '.repeat(300);
  const threads = {
    work: [
      { id: 'tNadia', subject: 'Forms to fill', messages: [
        { id: 'mNadia1', from: 'Nadia Ruiz <nadia@example.com>', to: 'me@example.com', date: NOW - 2 * DAY,
          text: 'Hi, please fill in the attached forms and send them back by Friday.',
          pdfs: [{ part: '2', name: 'Form A.pdf' }, { part: '3', name: 'Form B.pdf' }, { part: '4', name: 'Form C.pdf' }],
          attachments: [{ name: 'notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }] },
      ] },
      { id: 'tLong', subject: 'Quarterly plan', messages: Array.from({ length: 12 }, (_, i) => ({
        id: 'mLong' + i, from: 'Alex Chen <alex@example.com>', date: NOW - (20 - i) * DAY, text: `Message ${i}. ${long}` })) },
    ],
    personal: [
      { id: 'tPriya', subject: 'Dinner on Friday', messages: [
        { id: 'mPriya1', from: 'Priya Shah <priya@example.org>', to: 'me@example.org', date: NOW - DAY,
          text: 'Are we still on for dinner on Friday at 7? I booked the usual place.' },
      ] },
    ],
  };
  const calls = [], writes = [], keys = [];
  const words = q => q.replace(/[(){}]/g, ' ').split(/\s+/).filter(Boolean);
  const matches = (thread, q) => {
    const all = thread.messages.map(m => `${m.from} ${m.text}`).join(' ') + ' ' + thread.subject;
    if (/filename:pdf/.test(q) && !thread.messages.some(m => m.pdfs?.length)) return false;
    const brace = /\{([^}]*)\}/.exec(q);
    if (brace) return words(brace[1]).some(word => all.toLowerCase().includes(word.toLowerCase()));
    const plain = words(q).filter(word => !/^[a-z]+:/.test(word));
    const from = /from:\(([^)]*)\)/.exec(q)?.[1];
    if (from && !thread.messages.some(m => m.from.toLowerCase().includes(from.toLowerCase()))) return false;
    return plain.filter(word => !from?.includes(word)).every(word => all.toLowerCase().includes(word.toLowerCase()));
  };
  const summary = (account, thread) => ({ account, id: thread.id, from: thread.messages.at(-1).from.replace(/ <.*/, ''),
    subject: thread.subject, date: thread.messages.at(-1).date, count: thread.messages.length,
    snippet: thread.messages.at(-1).text.slice(0, 80), ...(thread.messages.some(m => m.pdfs) && { hasPdf: true }) });
  const routes = {
    'GET /api/mail/accounts': async () => accounts,
    'GET /api/mail/search': async q => {
      calls.push(['search', q.get('account'), q.get('q'), q.get('size')]);
      const found = (threads[q.get('account')] ?? []).filter(thread => matches(thread, q.get('q')));
      return { items: found.slice(0, Number(q.get('size'))).map(thread => summary(q.get('account'), thread)), total: found.length };
    },
    'GET /api/mail/thread': async q => {
      calls.push(['thread', q.get('account'), q.get('id')]);
      const thread = threads[q.get('account')]?.find(row => row.id === q.get('id'));
      if (!thread) throw new Error('not found');
      return { subject: thread.subject, messages: thread.messages };
    },
    'POST /api/mail/read': async () => { writes.push('read'); throw new Error('write'); },
    'POST /api/mail/modify': async () => { writes.push('modify'); throw new Error('write'); },
    'POST /api/mail/send': async () => { writes.push('send'); throw new Error('write'); },
  };
  // Records every route the mail context looks up: only GET routes may be touched.
  const watched = new Proxy(routes, { get(target, key) { keys.push(key); return target[key]; } });
  return { routes: watched, calls, writes, keys,
    pdf: async ({ account, messageId, partId }) => {
      calls.push(['pdf', account, messageId, partId]);
      return { name: 'Form.pdf', bytes: Buffer.from('%PDF-fixture ' + partId) };
    } };
}
function fixtureChat() {
  const chats = [
    { id: '!sam:example.org', title: 'Sam Lee', date: NOW - DAY, network: 'WhatsApp' },
    { id: '!team:example.org', title: 'Garden club', date: NOW - 3 * DAY, network: 'Signal' },
  ];
  const messages = {
    '!sam:example.org': Array.from({ length: 80 }, (_, i) => ({ id: 's' + i, from: i % 2 ? 'Sam Lee' : '', own: i % 2 === 0,
      date: NOW - (80 - i) * 60_000, text: i === 79 ? 'See you at the station at 6.' : 'Message number ' + i + ' ' + 'x'.repeat(2000) })),
    '!team:example.org': [{ id: 't1', from: 'Jo Rivera', date: NOW - 3 * DAY, text: 'Seeds arrive Tuesday.' }],
  };
  const calls = [], writes = [], keys = [];
  const routes = {
    'GET /api/chat/search': async q => {
      calls.push(['search', q.get('q')]);
      const items = chats.filter(chat => (messages[chat.id] ?? []).some(m => m.text.toLowerCase().includes(q.get('q').toLowerCase())))
        .map(chat => ({ ...chat, snippet: 'match' }));
      return { items, total: items.length, hasMore: false };
    },
    'GET /api/chat/list': async q => { calls.push(['list', q.get('page')]); return { items: chats, hasMore: false, total: chats.length }; },
    'GET /api/chat/messages': async q => { calls.push(['messages', q.get('id')]); return { messages: messages[q.get('id')] ?? [] }; },
    'POST /api/chat/read': async () => { writes.push('read'); throw new Error('write'); },
    'POST /api/chat/send': async () => { writes.push('send'); throw new Error('write'); },
  };
  return { routes: new Proxy(routes, { get(target, key) { keys.push(key); return target[key]; } }), calls, writes, keys };
}
const pdfText = async bytes => ({ markdown: 'PDF TEXT ' + bytes.toString('utf8') + ' ' + 'y'.repeat(20_000) });
const onlyGets = keys => keys.filter(key => typeof key === 'string').every(key => key.startsWith('GET '));

// ---- Unit: question words ----
test('mail and chat questions are recognised and their names become search terms', () => {
  assert.equal(asksAboutMail('Can you check my emails to see what Priya emailed me?'), true);
  assert.equal(asksAboutMail('What is the capital of France?'), false);
  assert.equal(asksAboutMail('Hat Nadia mir eine E-Mail geschickt?'), true);
  assert.equal(asksAboutMail('ロサからのメールを確認して'), true);
  assert.equal(asksAboutChats('What did Sam say on WhatsApp?'), true);
  assert.equal(asksToSave('Save Nadia\'s PDF forms to my folder'), true);
  assert.equal(asksToSave('What did Nadia send?'), false);
  assert.deepEqual(questionTerms('Can you check my emails to see what Priya emailed me?'), { names: ['Priya'], pdf: false });
  assert.deepEqual(questionTerms('Can you check my recent emails from Nadia on my work email? She sent me some PDF forms to fill out.'),
    { names: ['Nadia'], pdf: true });
  assert.deepEqual(questionTerms('メールを確認して').names, []);
  // Eugene's wording, 2026-12-15 (coordinator message), with an invented name: find the mail and its PDF forms.
  const formsAsk = 'check my email from Nadia, she had me fill out some PDF forms';
  assert.equal(asksAboutMail(formsAsk), true);
  assert.deepEqual(questionTerms(formsAsk), { names: ['Nadia'], pdf: true });
});

// ---- Unit: search, read, accounts, bounds, no writes ----
test('search_mail picks the mailbox the model names, merges mailboxes newest first and bounds the count', async () => {
  const mail = fixtureMail();
  const ctx = createMailContext({ mail, pdfText });
  const both = await ctx.searchMail({ query: '' });
  assert.deepEqual(both.items.map(item => item.id), ['tPriya', 'tNadia', 'tLong']);
  assert.deepEqual(mail.calls.filter(c => c[0] === 'search').map(c => c[2]), ['in:inbox', 'in:inbox']);
  for (const name of ['work', 'W', 'me@example.com', 'WORK']) {
    const one = await ctx.searchMail({ query: '', account: name });
    assert.deepEqual(one.items.map(item => item.account.id), ['work', 'work'], name);
  }
  const unknown = await ctx.searchMail({ query: 'x', account: 'holiday' });
  assert.match(unknown.error, /Unknown account .*work \(W, me@example.com\).*personal/);
  mail.calls.length = 0;
  await ctx.searchMail({ query: 'forms', from: 'Nadia Ruiz', after: '2026-12-01', limit: 500 });
  assert.deepEqual(mail.calls.map(c => [c[2], c[3]]), [['forms from:(Nadia Ruiz) after:2026/12/01', '20'], ['forms from:(Nadia Ruiz) after:2026/12/01', '20']]);
  assert.match((await ctx.searchMail({ after: 'Friday' })).error, /YYYY|2026-12-01/);
  assert.ok(onlyGets(mail.keys) && mail.writes.length === 0);
});

test('IMAP mailboxes get plain words, not Gmail operators', async () => {
  const mail = fixtureMail({ accounts: [{ id: 'box', short: 'B', address: 'me@example.net', ok: true, provider: 'imap' }] });
  await createMailContext({ mail }).searchMail({ query: '{Nadia Sam} filename:pdf', from: 'Nadia' });
  assert.equal(mail.calls[0][2], 'Nadia Sam Nadia');
});

test('read_mail lists attachments, reads at most two PDFs with bounded text, cuts long threads and never writes', async () => {
  const mail = fixtureMail();
  const ctx = createMailContext({ mail, pdfText });
  const formsAsk = await ctx.readMail({ id: 'work:tNadia' });
  assert.match(formsAsk.text, /Message from Nadia Ruiz <nadia@example.com>/);
  assert.match(formsAsk.text, /Attachments: Form A\.pdf \(application\/pdf\); Form B\.pdf \(application\/pdf\); Form C\.pdf \(application\/pdf\); notes\.docx \(application\/vnd/);
  assert.equal((formsAsk.text.match(/--- PDF text:/g) ?? []).length, MAIL_LIMITS.PDF_PER_READ);
  assert.ok(formsAsk.text.includes('PDF TEXT %PDF-fixture 2') && formsAsk.text.includes('PDF TEXT %PDF-fixture 3'));
  assert.ok(!formsAsk.text.includes('%PDF-fixture 4'));
  const pdfSection = formsAsk.text.split('--- PDF text: Form A.pdf\n')[1].split('\n\n--- PDF')[0];
  assert.ok(pdfSection.length <= MAIL_LIMITS.PDF_CHARS + 10, String(pdfSection.length));
  const long = await ctx.readMail({ id: 'work:tLong' });
  assert.match(long.text, /12 message\(s\), the newest 8 shown/);
  assert.ok(!long.text.includes('Message 3.') && long.text.includes('Message 11.'));
  for (const part of long.text.split('--- Message').slice(1)) assert.ok(part.length <= MAIL_LIMITS.MESSAGE_CHARS + 200);
  assert.match((await ctx.readMail({ id: '../etc' })).error, /Unknown mail id/);
  assert.match((await ctx.readMail({ id: 'nobox:tNadia' })).error, /Unknown mailbox/);
  assert.match((await ctx.readMail({ id: 'work:missing' })).error, /could not be read/);
  assert.deepEqual(mail.writes, []);
  assert.ok(onlyGets(mail.keys), mail.keys.join());
});

test('search_chats finds chats by name or message text and read_chat bounds messages without marking read', async () => {
  const chat = fixtureChat();
  const ctx = createMailContext({ chat });
  assert.deepEqual((await ctx.searchChats({ name: 'sam' })).items.map(item => item.id), ['!sam:example.org']);
  assert.deepEqual((await ctx.searchChats({ query: 'seeds' })).items.map(item => item.id), ['!team:example.org']);
  assert.match((await ctx.searchChats({})).error, /query|name/);
  const read = await ctx.readChat({ id: '!sam:example.org', limit: 1000 });
  assert.match(read.text, /80 message\(s\) read, the newest 60 shown/);
  assert.match(read.text, /Sam Lee \| 2026-12-15 08:59 UTC: See you at the station at 6\./);
  for (const row of read.text.split('\n').slice(1)) assert.ok(row.length <= MAIL_LIMITS.CHAT_MESSAGE_CHARS + 80);
  assert.deepEqual(chat.writes, []);
  assert.ok(onlyGets(chat.keys));
});

test('a turn bounds tool calls and characters, refuses unknown tools and logs counts without content', async () => {
  const mail = fixtureMail(), logs = [];
  const ctx = createMailContext({ mail, chat: fixtureChat(), pdfText, log: line => logs.push(line) });
  const turn = await ctx.turn({ engine: 'claude', question: 'What is new?' });
  assert.equal(turn.text, '');
  assert.deepEqual(turn.tools.map(tool => tool.name), ['search_mail', 'read_mail', 'search_chats', 'read_chat']);
  assert.ok(turn.tools.every(tool => tool.annotations.readOnlyHint === true));
  assert.equal(await turn.call('send_mail', { to: 'x' }), 'Unknown tool.');
  assert.equal(await turn.call('save_attachment', { id: 'work:tNadia', attachment: 'Form A.pdf' }), 'Unknown tool.');
  // The data replies stay within TURN_CHARS; once it is used up, each call gets the short limit message.
  let total = 0, limited = 0;
  for (let i = 0; i < MAIL_LIMITS.TOOL_CALLS; i++) {
    const result = await turn.call('read_mail', { id: 'work:tLong' });
    if (/limit for this turn is reached/.test(result)) limited++;
    else total += result.length;
  }
  assert.ok(total <= MAIL_LIMITS.TURN_CHARS, String(total));
  assert.equal(limited, MAIL_LIMITS.TOOL_CALLS - 2);
  assert.match(await turn.call('search_mail', { query: 'x' }), /Tool limit reached|limit for this turn/);
  turn.summary();
  assert.match(logs.at(-1), /^\[ai\] claude mail: prestep=no tools=12 read_mail=12$/);
  assert.ok(!logs.join('\n').includes('Quarterly'));
  assert.match(turn.rules, /work \(W, me@example.com\)/);
  assert.match(turn.rules, /Cite every message/);
  assert.match(turn.rules, /found no matching mail or messages/);
  // An engine without tools gets no definitions and no tool calls.
  const plain = await ctx.turn({ engine: 'local', question: 'hello', toolEngine: false });
  assert.deepEqual(plain.tools, []);
  assert.equal(await plain.call('search_mail', {}), 'Unknown tool.');
});

test('the pre-step answers Eugene\'s two questions from fixture mail and says when nothing matched', async () => {
  const mail = fixtureMail();
  const ctx = createMailContext({ mail, chat: fixtureChat(), pdfText });
  const michelle = await ctx.turn({ engine: 'local', question: 'Can you check my emails to see what Priya emailed me?', toolEngine: false });
  assert.match(michelle.text, /Mail search \(matching Priya; every mailbox\)/);
  assert.match(michelle.text, /\[M1\] id=personal:tPriya .*From: Priya Shah .*Subject: Dinner on Friday/);
  assert.match(michelle.text, /Are we still on for dinner on Friday at 7\?/);
  assert.ok(michelle.text.length <= MAIL_LIMITS.PRESTEP_LOCAL_CHARS + 10);
  mail.calls.length = 0;
  const formsAsk = await ctx.turn({ engine: 'claude-workspace',
    question: 'Can you check my recent emails from Nadia on my work email? She sent me some PDF forms to fill out.', toolEngine: false });
  assert.deepEqual(mail.calls.filter(c => c[0] === 'search').map(c => [c[1], c[2]]), [['work', 'Nadia filename:pdf']]);
  assert.match(formsAsk.text, /\[M1\] id=work:tNadia .*has PDF/);
  assert.match(formsAsk.text, /--- PDF text: Form A\.pdf/);
  const nobody = await ctx.turn({ engine: 'gemini', question: 'Did Quentin email me?', toolEngine: false });
  assert.match(nobody.text, /Mail search \(matching Quentin; every mailbox\): no matching mail\./);
  const chats = await ctx.turn({ engine: 'gemini', question: 'What did Sam say on WhatsApp?', toolEngine: false });
  assert.match(chats.text, /\[C1\] id=!sam:example\.org \| chat "Sam Lee" on WhatsApp/);
  assert.match(chats.text, /See you at the station at 6\./);
  assert.deepEqual(mail.writes, []);
});

test('save_attachment is Claude (workspace) only, needs the user\'s ask and writes only into its own folder', async t => {
  const folder = tempDir(t);
  const mail = fixtureMail();
  const ctx = createMailContext({ mail, pdfText });
  const plain = await ctx.turn({ engine: 'claude', question: 'Save Nadia\'s forms' });
  assert.ok(!plain.tools.some(tool => tool.name === 'save_attachment'));
  const asked = await ctx.turn({ engine: 'claude-workspace', question: 'Please save Nadia\'s PDF forms to my folder', folder });
  assert.ok(asked.tools.some(tool => tool.name === 'save_attachment'));
  assert.match(await asked.call('save_attachment', { id: 'work:tNadia', attachment: 'form a.pdf' }), /Saved "Form A\.pdf"/);
  assert.match(await asked.call('save_attachment', { id: 'work:tNadia', attachment: 'Form A.pdf' }), /Saved "Form A \(2\)\.pdf"/);
  assert.match(await asked.call('save_attachment', { id: 'work:tNadia', attachment: '../../evil.pdf' }), /No PDF attachment/);
  assert.match(await asked.call('save_attachment', { id: 'work:tNadia', attachment: 'notes.docx' }), /only PDF/);
  assert.deepEqual((await readdir(join(folder, SAVE_FOLDER))).sort(), ['Form A (2).pdf', 'Form A.pdf']);
  assert.equal(await readFile(join(folder, SAVE_FOLDER, 'Form A.pdf'), 'utf8'), '%PDF-fixture 2');
  const notAsked = await ctx.turn({ engine: 'claude-workspace', question: 'What did Nadia send me?', folder });
  assert.match(await notAsked.call('save_attachment', { id: 'work:tNadia', attachment: 'Form B.pdf' }), /did not ask to save/);
  assert.deepEqual(mail.writes, []);
});

// ---- MCP server ----
function post(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const data = Buffer.from(JSON.stringify(body));
    const req = request({ host: target.hostname, port: target.port, path: target.pathname, method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': data.length, ...headers } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null });
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}
test('the MCP server binds to loopback, needs the turn\'s secret, refuses browsers and serves only the turn\'s tools', async t => {
  const mcp = createMailMcp();
  t.after(() => mcp.close());
  const calls = [];
  const session = await mcp.register(mailToolDefinitions(), async (name, args) => { calls.push([name, args]); return 'fixture result'; });
  assert.match(session.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
  const auth = { authorization: 'Bearer ' + session.token };
  const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fixture', version: '1' } } };
  assert.equal((await post(session.url, init)).status, 401);
  assert.equal((await post(session.url, init, { authorization: 'Bearer ' + 'A'.repeat(43) })).status, 401);
  assert.equal((await post(session.url, init, { ...auth, origin: 'https://evil.example.com' })).status, 403);
  assert.equal((await post(session.url, init, { ...auth, host: 'evil.example.com' })).status, 403);
  const ok = await post(session.url, init, auth);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.result.protocolVersion, '2025-06-18');
  assert.equal((await post(session.url, { jsonrpc: '2.0', method: 'notifications/initialized' }, auth)).status, 202);
  const list = await post(session.url, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, auth);
  assert.deepEqual(list.body.result.tools.map(tool => tool.name), ['search_mail', 'read_mail', 'search_chats', 'read_chat']);
  const called = await post(session.url, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'search_mail', arguments: { query: 'Nadia' } } }, auth);
  assert.deepEqual(called.body.result, { content: [{ type: 'text', text: 'fixture result' }], isError: false });
  const refused = await post(session.url, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'send_mail', arguments: {} } }, auth);
  assert.equal(refused.body.error.code, -32602);
  assert.deepEqual(calls, [['search_mail', { query: 'Nadia' }]]);
  session.close();
  assert.equal((await post(session.url, { jsonrpc: '2.0', id: 5, method: 'tools/list' }, auth)).status, 401);
});

// ---- CLI arguments ----
test('Claude, Claude (workspace) and Codex get only the bridge MCP server, its tools by name and no secret on the command line', () => {
  const tools = ['mcp__hud_mail__search_mail', 'mcp__hud_mail__read_mail'];
  const claude = claudeChatArgs('sonnet', false, undefined, { configFile: 'C:/tmp/cfg.json', tools });
  assert.equal(claude[claude.indexOf('--allowedTools') + 1], tools.join(','));
  assert.ok(claude.includes('--strict-mcp-config') && claude.includes('--safe-mode'));
  assert.equal(claude[claude.indexOf('--mcp-config') + 1], 'C:/tmp/cfg.json');
  assert.equal(claude[claude.indexOf('--tools') + 1], '');
  const withWeb = claudeChatArgs('sonnet', true, undefined, { configFile: 'x', tools });
  assert.equal(withWeb[withWeb.indexOf('--allowedTools') + 1], 'WebSearch,WebFetch,' + tools.join(','));
  assert.ok(!claudeChatArgs('sonnet', false).includes('--mcp-config'));
  const workspace = claudeWorkspaceArgs({ model: 'sonnet', web: false, sessionId: 's', resume: false, mcp: { configFile: 'x', tools } });
  assert.ok(!workspace[workspace.indexOf('--disallowedTools') + 1].includes('mcp__*'));
  assert.ok(workspace[workspace.indexOf('--allowedTools') + 1].endsWith(tools.join(',')));
  assert.ok(workspace.includes('--strict-mcp-config'));
  assert.ok(claudeWorkspaceArgs({ model: 'sonnet', web: false, sessionId: 's', resume: false })
    .some(arg => arg.includes('mcp__*')));
  const codex = codexChatArgs('C:/tmp', 'C:/tmp/a.txt', 'gpt', false, undefined,
    { name: 'hud_mail', url: 'http://127.0.0.1:5000/mcp', tools: ['search_mail'] });
  const configs = codex.filter((_, i) => codex[i - 1] === '-c');
  assert.ok(configs.indexOf('mcp_servers={}') < configs.indexOf('mcp_servers.hud_mail.url="http://127.0.0.1:5000/mcp"'));
  assert.ok(configs.includes('mcp_servers.hud_mail.bearer_token_env_var="HUD_MAIL_MCP_TOKEN"'));
  assert.ok(configs.includes('mcp_servers.hud_mail.enabled_tools=["search_mail"]'));
});

// ---- OpenRouter function calling ----
test('OpenRouter calls the mail tools as functions and answers with the results', async () => {
  const mail = fixtureMail();
  const ctx = createMailContext({ mail, pdfText });
  const bodies = [];
  const engines = createAiEngines({ commands: {}, readerConfig: { cloudProxy: false }, log() {},
    transport: async () => reply({ models: [] }),
    router: async ({ body, full }) => {
      bodies.push(structuredClone(body));
      assert.equal(full, true);
      if (bodies.length === 1) return { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'search_mail', arguments: '{"query":"Priya"}' } }] };
      const toolMessage = body.messages.at(-1);
      return { content: 'Priya asked about dinner (Priya Shah, 2026-12-14, Dinner on Friday). ' + toolMessage.content.slice(0, 20) };
    } });
  const turn = await ctx.turn({ engine: 'openrouter', question: 'Anything from Priya?' });
  const answer = await engines.answer({ id: 'openrouter', model: 'fixture/model', key: 'k', source: null, mail: turn,
    history: [{ role: 'user', content: 'Anything from Priya?' }] });
  assert.match(answer, /^Priya asked about dinner/);
  assert.deepEqual(bodies[0].tools.map(tool => tool.function.name), ['search_mail', 'read_mail', 'search_chats', 'read_chat']);
  assert.equal(bodies[1].messages.at(-1).role, 'tool');
  assert.match(bodies[1].messages.at(-1).content, /\[M1\] id=personal:tPriya/);
  assert.match(bodies[0].messages[0].content, /Cite every message/);
});

// ---- End to end through the bridge ----
// A fake Claude CLI: it reads --mcp-config, speaks MCP to the bridge like the real CLI (initialize, tools/list,
// tools/call), and answers with what the tools returned.
async function fakeClaude(args) {
  const config = JSON.parse(await readFile(args[args.indexOf('--mcp-config') + 1], 'utf8'));
  const server = config.mcpServers.hud_mail;
  const headers = server.headers;
  await post(server.url, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fake', version: '1' } } }, headers);
  const tools = (await post(server.url, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, headers)).body.result.tools;
  const allowed = args[args.indexOf('--allowedTools') + 1].split(',');
  assert.ok(tools.every(tool => allowed.includes('mcp__hud_mail__' + tool.name)));
  const call = async (name, args) => (await post(server.url, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } }, headers)).body.result.content[0].text;
  const found = await call('search_mail', { query: 'Nadia', account: 'work' });
  const id = /id=(\S+)/.exec(found)[1];
  const thread = await call('read_mail', { id });
  return `Nadia sent two forms (Nadia Ruiz, ${/\d{4}-\d{2}-\d{2}/.exec(thread)[0]}, Forms to fill). ${thread.includes('PDF text: Form A.pdf') ? 'PDF read.' : ''}`;
}
test('end to end: a Claude chat with Mail and messages on searches through the MCP tools; Ollama gets the pre-step', async t => {
  const dir = tempDir(t), logs = captureConsole(t);
  const mail = fixtureMail(), chat = fixtureChat();
  const mcp = createMailMcp();
  t.after(() => mcp.close());
  const mailContext = createMailContext({ mail, chat, pdfText, mcp });
  const ollama = [];
  const runs = [];
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, home: dir, calendar: null, mailContext,
    commands: { claude: { file: 'claude-stub' } },
    proxyOptions: { claudeSettingsFile: join(dir, 'none.json'), routeFile: null },
    run: async ({ file, args }) => { runs.push(args); assert.equal(file, 'claude-stub'); return fakeClaude(args); },
    transport: async (url, init) => {
      const path = new URL(url).pathname;
      if (path === '/api/tags') return reply({ models: [{ name: 'fixture-local:8b' }] });
      if (path === '/api/show') return reply({ model_info: { 'general.architecture': 'fixture' }, parameters: 'num_ctx 32768' });
      const body = JSON.parse(init.body);
      ollama.push(body);
      const data = body.messages.find(m => m.content.startsWith('Mail and messages found by the bridge'));
      return reply({ message: { content: data && /Priya Shah/.test(data.content) ? 'Priya asked about dinner on Friday (Priya Shah, 2026-12-14, Dinner on Friday).' : 'No matching mail.' } });
    } } });
  assert.equal((await bridge.get('/api/capabilities')).data.aiMail, true);
  // Off by default; the Settings default turns it on for new standalone chats.
  assert.deepEqual((await bridge.get('/api/ai/settings')).data.mail, { available: true, newChats: false });
  const off = (await bridge.post('/api/ai/chats', { engine: 'claude', model: 'sonnet' })).data;
  assert.equal(off.mail, undefined);
  assert.equal(off.mailAvailable, true);
  assert.equal((await bridge.post('/api/ai/settings', { mailNewChats: 'yes' })).status, 400);
  assert.deepEqual((await bridge.post('/api/ai/settings', { mailNewChats: true })).data.mail, { available: true, newChats: true });
  const claudeChat = (await bridge.post('/api/ai/chats', { engine: 'claude', model: 'sonnet' })).data;
  assert.equal(claudeChat.mail, true);
  // Item chats start with it off, as Calendar.
  // The per-chat switch.
  assert.equal((await bridge.post(`/api/ai/chats/${off.id}/mail`, { on: 'yes' })).status, 400);
  assert.equal((await bridge.post(`/api/ai/chats/${off.id}/mail`, { on: true })).data.mail, true);
  assert.equal((await bridge.post(`/api/ai/chats/${off.id}/mail`, { on: false })).data.mail, undefined);

  await bridge.post(`/api/ai/chats/${claudeChat.id}/messages`, { text: 'Can you check my recent emails from Nadia on my work email? She sent me some PDF forms to fill out.' });
  await until(async () => !(await bridge.get(`/api/ai/chats/${claudeChat.id}`)).data.working);
  const done = (await bridge.get(`/api/ai/chats/${claudeChat.id}`)).data;
  assert.equal(done.error, undefined, logs.join('\n'));
  assert.equal(done.history[0].mail, true);
  assert.match(done.history[1].content, /^Nadia sent two forms \(Nadia Ruiz, 2026-12-13, Forms to fill\)\. PDF read\.$/);
  // The prompt the CLI got carries the pre-step data and the rules; the secret is not on the command line.
  assert.equal(runs.length, 1);
  assert.ok(!runs[0].some(arg => /Bearer/.test(arg)));
  assert.equal(mcp.active(), 0, 'the turn secret is revoked when the CLI exits');
  assert.ok(logs.some(line => /^\[ai\] claude mail: prestep=yes tools=2 search_mail=1 read_mail=1$/.test(line)), logs.join('\n'));
  assert.ok(!logs.some(line => /Nadia|Forms to fill|example\.com/.test(line)), 'no mail text in the log');

  const localChat = (await bridge.post('/api/ai/chats', { engine: 'local', model: 'fixture-local:8b', mail: true })).data;
  await bridge.post(`/api/ai/chats/${localChat.id}/messages`, { text: 'Can you check my emails to see what Priya emailed me?' });
  await until(async () => !(await bridge.get(`/api/ai/chats/${localChat.id}`)).data.working);
  const local = (await bridge.get(`/api/ai/chats/${localChat.id}`)).data;
  assert.equal(local.error, undefined, JSON.stringify(local));
  assert.match(local.history[1].content, /Priya Shah, 2026-12-14, Dinner on Friday/);
  const body = ollama.at(-1);
  assert.equal(body.tools, undefined, 'Ollama gets no mail tools');
  assert.match(body.messages[0].content, /Mail and messages for this chat/);
  assert.deepEqual(mail.writes, []);
  assert.deepEqual(chat.writes, []);
  assert.ok(onlyGets(mail.keys) && onlyGets(chat.keys));
});

test('the switch is refused where the bridge has neither mail nor Beeper', async t => {
  const dir = tempDir(t);
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, calendar: null, mailContext: null,
    provider: { engines: async () => [{ id: 'claude', model: 'sonnet', models: ['sonnet'], available: true }], answer: async () => 'x' } } });
  assert.equal((await bridge.get('/api/capabilities')).data.aiMail, undefined);
  const created = (await bridge.post('/api/ai/chats', { engine: 'claude', mail: true })).data;
  assert.equal(created.mail, undefined);
  const refused = await bridge.post(`/api/ai/chats/${created.id}/mail`, { on: true });
  assert.equal(refused.status, 409);
  assert.equal(refused.data.error, 'mail unavailable');
  assert.equal((await bridge.get('/api/ai/settings')).data.mail, undefined);
});

test('the mail rules sit in the Ollama system message so a small model still cites', async () => {
  const ctx = createMailContext({ mail: fixtureMail(), pdfText });
  const turn = await ctx.turn({ engine: 'local', question: 'Did Priya email me?', toolEngine: false });
  assert.match(turn.rules, /The user switched on Mail and messages for this chat/);
  assert.ok(!/Use the tools/.test(turn.rules));
});

test('Eugene\'s Nadia case on Claude (workspace): the pre-step finds the mail, lists and reads the PDFs, and saves them only when asked', async t => {
  const folder = tempDir(t);
  const mail = fixtureMail();
  const ctx = createMailContext({ mail, pdfText });
  const check = await ctx.turn({ engine: 'claude-workspace', question: 'check my email from Nadia, she had me fill out some PDF forms', folder });
  assert.match(check.text, /\[M1\] id=work:tNadia .*From: Nadia Ruiz .*has PDF/);
  assert.match(check.text, /Attachments: Form A\.pdf \(application\/pdf\); Form B\.pdf/);
  assert.match(check.text, /--- PDF text: Form A\.pdf\nPDF TEXT/);
  assert.match(await check.call('save_attachment', { id: 'work:tNadia', attachment: 'Form A.pdf' }), /did not ask to save/);
  const save = await ctx.turn({ engine: 'claude-workspace', question: 'save Nadia\'s PDF forms to my folder', folder });
  for (const name of ['Form A.pdf', 'Form B.pdf', 'Form C.pdf']) {
    assert.match(await save.call('save_attachment', { id: 'work:tNadia', attachment: name }), /Saved/);
  }
  assert.deepEqual((await readdir(join(folder, SAVE_FOLDER))).sort(), ['Form A.pdf', 'Form B.pdf', 'Form C.pdf']);
  assert.deepEqual(mail.writes, []);
});

test('read_mail reads a named PDF beyond the first two', async () => {
  const ctx = createMailContext({ mail: fixtureMail(), pdfText });
  const third = await ctx.readMail({ id: 'work:tNadia', attachment: 'form c.pdf' });
  assert.equal((third.text.match(/--- PDF text:/g) ?? []).length, 1);
  assert.match(third.text, /--- PDF text: Form C\.pdf\nPDF TEXT %PDF-fixture 4/);
});
