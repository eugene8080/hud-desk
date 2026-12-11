import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { chmod, mkdir, mkdtemp, realpath, rm, utimes, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { createHermesAdapter, hermesHandle } from '../bridge/hermes.mjs';
import { localAgentKey } from '../bridge/local-agents.mjs';
import { choose as realOrcaChoose, requireLiveTerminal, sendToThread as realOrcaSend } from '../bridge/orca.mjs';
import { createBridge } from '../bridge/server.mjs';
import { createWatch, handleWatch } from '../bridge/watch.mjs';
import { watchKey } from '../bridge/watch-key.mjs';

const exec = promisify(execFile);
const AT = 1_765_200_000_000;
const PAIR = 'fixture-pairing-token';
const HOST = 'watch.example.test';
const MENU = {
  id: 'fixture-menu-1',
  question: 'Continue?',
  options: [{ value: '1', label: 'Yes' }, { value: '2', label: 'No' }],
};
const CHAT_HANDLE = 'chat:0f1e2d3c-4b5a-4968-8776-655443322110';
const LOCAL_ID = '12345678-0123-4567-8901-000000000042';
const OLD_TIME = new Date(Date.now() - 120_000);
const errBody = code => ({ ok: false, error: code });

async function serve(t, options = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'watch-say-err-'));
  t.after(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }));
  const keyFile = join(folder, 'watch-key.sha256');
  const key = await watchKey(keyFile).replace();
  const logs = [];
  let menu = options.menu ?? null;
  const rows = options.rows ?? [
    { handle: 'term_1', title: 'Fixture terminal', agent: 'claude', lastOutputAt: AT, state: 'idle' },
    { handle: CHAT_HANDLE, title: 'Fixture chat', agent: 'claude', lastOutputAt: AT - 1000, state: 'idle', readOnly: true },
  ];
  const orca = {
    listThreads: async () => rows,
    readThread: async () => ({ text: '> Ready', menu }),
    readHistory: async () => ({ text: '> Ready' }),
    choose: async () => ({ sent: 'Yes' }),
    sendToThread: async () => ({ ok: true }),
    ...options.orca,
  };
  const beeperTransport = options.beeperTransport ?? (async (url, init) => {
    if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'wa', network: 'WhatsApp' }]);
    if (url.pathname === '/v1/chats') return Response.json({ items: [] });
    if (url.pathname === '/v1/chats/chat-1/messages' && init.method === 'POST') return Response.json({ pendingMessageID: 'p1' });
    if (url.pathname === '/v1/chats/chat-1/read' && init.method === 'POST') return Response.json({});
    assert.fail(`Unexpected fixture request ${init.method} ${url.pathname}`);
  });
  const server = createBridge({
    token: PAIR,
    privateHosts: [HOST],
    localAgentsConfig: options.localAgentsConfig ?? false,
    localAgentsOptions: options.localAgentsOptions,
    beeperConfig: options.beeperConfig === undefined ? {} : options.beeperConfig,
    mailConfig: null,
    readerConfig: { enabled: false },
    orcaClient: orca,
    beeperOptions: options.beeperConfig === null ? undefined : {
      clientOptions: { readToken: async () => 'fixture-beeper-token', transport: beeperTransport },
      speech: { available: () => false },
    },
    watchOptions: { keyFile, now: () => AT, log: line => logs.push(line), ...options.watch },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  await server.watchPublicImagesReady;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = (path, { bearer = key, host = HOST, method = 'GET', data } = {}) => {
    const body = data === undefined ? null : Buffer.from(JSON.stringify(data));
    return new Promise((resolve, reject) => {
      const req = httpRequest({
        hostname: '127.0.0.1',
        port: server.address().port,
        path,
        method,
        headers: {
          host,
          ...(bearer && { authorization: 'Bearer ' + bearer }),
          ...(body && { 'content-type': 'application/json', 'content-length': body.length }),
        },
      }, async res => {
        try {
          const parts = [];
          for await (const chunk of res) parts.push(chunk);
          const bytes = Buffer.concat(parts);
          resolve({ status: res.statusCode, data: bytes.length ? JSON.parse(bytes) : null });
        } catch (error) { reject(error); }
      });
      req.on('error', reject);
      req.end(body);
    });
  };
  const get = (route, opts) => request('/api/watch/' + route, opts);
  const post = (route, data, opts) => get(route, { method: 'POST', data, ...opts });
  const glassesPost = (route, data) => request('/api/' + route, { method: 'POST', data, bearer: PAIR });
  return { get, post, glassesPost, logs, key, folder, setMenu(next) { menu = next; } };
}

async function buildFailingCli(dir, name) {
  if (process.platform !== 'win32') {
    const file = join(dir, name);
    await writeFile(file, '#!/usr/bin/env node\nprocess.exit(2);\n');
    await chmod(file, 0o755);
    return file;
  }
  const source = join(dir, `${name}.cs`), file = join(dir, `${name}.exe`);
  await writeFile(source, 'using System; class App { static int Main() { return 2; } }');
  const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
  await exec(compiler, ['/nologo', '/target:exe', `/out:${file}`, source], { windowsHide: true });
  return file;
}

test('watch maps explicit coding error codes across say, reply, choice, and thread and keeps old codes unchanged', async t => {
  let sendError = null;
  let readError = null;
  let choiceError = null;
  const { get, post, logs, setMenu } = await serve(t, {
    orca: {
      readThread: async () => {
        if (readError) throw readError;
        return { text: '> Ready', menu: null };
      },
      sendToThread: async () => { if (sendError) throw sendError; },
      choose: async () => { if (choiceError) throw choiceError; return { sent: 'Yes' }; },
    },
  });

  // Explicit typed error codes on coding/say and coding/reply
  for (const [code, expectedStatus, expectExtraLog, message] of [
    ['terminal-closed', 409, false, 'Terminal is disconnected or orphaned.'],
    ['read-only', 409, false, 'This local session is read-only.'],
    ['send-uncertain', 502, true, 'Resume did not complete. Check the saved conversation before sending again.'],
    ['orca-unavailable', 503, true, 'Orca CLI ENOENT'],
  ]) {
    for (const [route, payload] of [
      ['coding/say', { h: 'term_1', text: 'fixture dictated words' }],
      ['coding/reply', { h: 'term_1', i: 0 }],
    ]) {
      const before = logs.length;
      sendError = Object.assign(new Error(message), { code });
      const res = await post(route, payload);
      assert.equal(res.status, expectedStatus, `${route} ${code}`);
      assert.deepEqual(res.data, errBody(code));
      const added = logs.slice(before);
      assert.equal(added.length, expectExtraLog ? 2 : 1, `${route} ${code}: ${added.join(' | ')}`);
      if (expectExtraLog) {
        assert.match(added[1], new RegExp(`^\\[watch\\] /api/watch/${route} ${expectedStatus} error=${code} reason=`));
        assert(added[1].includes(message));
      }
      assert(!added.join('\n').includes('fixture dictated words'));
    }
  }
  sendError = null;

  // Same codes on coding/choice (when orca.choose throws after menu check)
  const choiceCtx = await serve(t, {
    menu: MENU,
    orca: {
      choose: async () => { if (choiceError) throw choiceError; return { sent: 'Yes' }; },
    },
  });
  for (const [code, expectedStatus, expectExtraLog] of [
    ['terminal-closed', 409, false],
    ['read-only', 409, false],
    ['send-uncertain', 502, true],
    ['orca-unavailable', 503, true],
  ]) {
    const before = choiceCtx.logs.length;
    choiceError = Object.assign(new Error(`fixture ${code} detail`), { code });
    const res = await choiceCtx.post('coding/choice', { h: 'term_1', menuId: MENU.id, v: '1' });
    assert.equal(res.status, expectedStatus, `coding/choice ${code}`);
    assert.deepEqual(res.data, errBody(code));
    assert.equal(choiceCtx.logs.length - before, expectExtraLog ? 2 : 1);
  }
  choiceError = null;

  // Old codes remain unchanged and log no extra line
  const beforeOld = choiceCtx.logs.length;
  for (const [route, payload, status, code] of [
    ['coding/say', { h: 'term_1', text: 'Blocked by menu' }, 409, 'menu-open'],
    ['coding/reply', { h: 'term_1', i: 0 }, 409, 'menu-open'],
    ['coding/choice', { h: 'term_1', menuId: 'stale-id', v: '1' }, 409, 'menu-changed'],
    ['coding/choice', { h: 'term_1', menuId: MENU.id, v: '9' }, 400, 'unknown-choice'],
    ['coding/say', { h: 'unknown-session', text: 'Missing' }, 404, 'session-not-found'],
  ]) {
    const res = await choiceCtx.post(route, payload);
    assert.equal(res.status, status, `${route} ${code}`);
    assert.deepEqual(res.data, errBody(code));
  }
  assert.equal(choiceCtx.logs.length - beforeOld, 5, 'non-5xx answers emit only their summary line');

  // coding/thread also maps terminal-closed and orca-unavailable
  readError = Object.assign(new Error('Terminal is disconnected or orphaned.'), { code: 'terminal-closed' });
  const closedThread = await get('coding/thread?h=term_1');
  assert.equal(closedThread.status, 409);
  assert.deepEqual(closedThread.data, errBody('terminal-closed'));

  const beforeUnavail = logs.length;
  readError = Object.assign(new Error('Orca CLI timed out'), { code: 'orca-unavailable' });
  const unavailThread = await get('coding/thread?h=term_1');
  assert.equal(unavailThread.status, 503);
  assert.deepEqual(unavailThread.data, errBody('orca-unavailable'));
  assert.equal(logs.length - beforeUnavail, 2);
  assert(logs.at(-1).includes('error=orca-unavailable reason=Orca CLI timed out'));
  setMenu(null);
});

test('500 internal and other >= 500 watch answers log a filtered 200-char reason and never dictated text or tokens', async t => {
  const secretText = 'dictated private phrase 99123';
  const rawMessage = `Boom!\n"quoted"\t<tag> & 'single' 漢字 ` + 'A'.repeat(240);
  const { post, logs, key } = await serve(t, {
    orca: {
      sendToThread: async () => { throw new Error(rawMessage); },
    },
    beeperTransport: async (url, init) => {
      if (url.pathname === '/v1/chats/chat-1/messages' && init.method === 'POST') {
        throw new Error('Unexpected chat transport\nfailure! ' + 'B'.repeat(220));
      }
      if (url.pathname === '/v1/chats/chat-1/read' && init.method === 'POST') {
        throw new Error('socket closed');
      }
      return Response.json([]);
    },
  });

  // coding/say -> 500 internal + filtered 200-char reason
  const beforeSay = logs.length;
  const sayRes = await post('coding/say', { h: 'term_1', text: secretText });
  assert.equal(sayRes.status, 500);
  assert.deepEqual(sayRes.data, errBody('internal'));
  const sayLogs = logs.slice(beforeSay);
  assert.equal(sayLogs.length, 2);
  assert.match(sayLogs[0], /^\[watch\] \/api\/watch\/coding\/say 500 count=0 \d+ms$/);
  const prefix = '[watch] /api/watch/coding/say 500 error=internal reason=';
  assert(sayLogs[1].startsWith(prefix), sayLogs[1]);
  const loggedReason = sayLogs[1].slice(prefix.length);
  assert.equal(loggedReason.length, 200);
  assert.match(loggedReason, /^[A-Za-z0-9 :=,;|()#/_.>\[\]·?-]+$/);
  // '>' is allowed by /api/diag/page filter; '!', '\n', '"', '\t', '<', '&', "'", CJK become '?'
  assert(loggedReason.startsWith('Boom???quoted???tag> ? ?single? ?? AAAA'), loggedReason);
  assert(!sayLogs.join('\n').includes(secretText));
  assert(!sayLogs.join('\n').includes(key));

  // Beeper transport error on chat/send -> BeeperError >= 500 logs one extra line and never logs chat text
  const beforeChat = logs.length;
  const chatSecret = 'private chat body 77112';
  const chatRes = await post('chat/send', { id: 'chat-1', text: chatSecret });
  assert(chatRes.status >= 500, `expected >= 500, got ${chatRes.status}`);
  const chatLogs = logs.slice(beforeChat);
  assert.equal(chatLogs.length, 2);
  assert.match(chatLogs[1], /^\[watch\] \/api\/watch\/chat\/send 5\d\d error=\S+ reason=/);
  assert(!chatLogs.join('\n').includes(chatSecret));

  // Untyped error from chat/send route directly -> 500 internal + filtered 200-char reason, never chat text
  const directLogs = [];
  const directWatch = createWatch({
    coding: {},
    chat: {
      routes: {
        'POST /api/chat/send': async () => { throw new Error('Unexpected chat failure!\n"raw" ' + 'B'.repeat(220)); },
      },
    },
  });
  const directRes = { statusCode: 200, setHeader() {} };
  let directAnswer = null;
  await handleWatch(
    { method: 'POST', headers: { host: HOST, 'content-type': 'application/json' } },
    directRes,
    new URL('http://x/api/watch/chat/send'),
    directWatch['POST /api/watch/chat/send'],
    {
      authorized: async () => true,
      privateHostAllowed: () => true,
      raw: async () => Buffer.from(JSON.stringify({ id: 'chat-1', text: chatSecret })),
      send: (_res, status, data) => { directRes.statusCode = status; directAnswer = { status, data }; },
      log: line => directLogs.push(line),
    },
  );
  assert.deepEqual(directAnswer, { status: 500, data: errBody('internal') });
  assert.equal(directLogs.length, 2);
  const chatPrefix = '[watch] /api/watch/chat/send 500 error=internal reason=';
  assert(directLogs[1].startsWith(chatPrefix), directLogs[1]);
  assert.equal(directLogs[1].slice(chatPrefix.length).length, 200);
  assert(!directLogs.join('\n').includes(chatSecret));

  // BeeperError >= 500 (502 beeper-network) also logs one extra line
  const beforeBeeper = logs.length;
  const readRes = await post('chat/read', { id: 'chat-1' });
  assert.equal(readRes.status, 502);
  assert.deepEqual(readRes.data, errBody('beeper-network'));
  assert.equal(logs.length - beforeBeeper, 2);
  assert.equal(logs.at(-1), '[watch] /api/watch/chat/read 502 error=beeper-network reason=beeper-network');

  // WatchError >= 500 (503 chat-unavailable) logs one extra line
  const noChat = await serve(t, { beeperConfig: null });
  const unavail = await noChat.post('chat/send', { id: 'chat-1', text: 'should not be logged' });
  assert.equal(unavail.status, 503);
  assert.deepEqual(unavail.data, errBody('chat-unavailable'));
  assert.equal(noChat.logs.length, 2);
  assert.equal(noChat.logs[1], '[watch] /api/watch/chat/send 503 error=chat-unavailable reason=chat-unavailable');
  assert(!noChat.logs.join('\n').includes('should not be logged'));
});

test('502 response-too-large from handleWatch also logs one extra reason line', async () => {
  const logs = [];
  let sentStatus = 0;
  let sentBody = null;
  const req = { method: 'GET', headers: { host: HOST } };
  const res = {
    statusCode: 200,
    setHeader() {},
  };
  await handleWatch(
    req,
    res,
    new URL('http://x/api/watch/coding'),
    async () => ({ huge: 'x'.repeat(9000) }),
    {
      authorized: async () => true,
      privateHostAllowed: () => true,
      raw: async () => Buffer.alloc(0),
      send: (_res, status, data) => {
        res.statusCode = status;
        sentStatus = status;
        sentBody = data;
      },
      log: line => logs.push(line),
    },
  );
  assert.equal(sentStatus, 502);
  assert.deepEqual(sentBody, errBody('response-too-large'));
  assert.equal(logs.length, 2);
  assert.equal(logs[1], '[watch] /api/watch/coding 502 error=response-too-large reason=response-too-large');
});

test('real orca.mjs and hermes.mjs error sources attach typed codes without leaking --text or breaking glasses /api/say', async t => {
  // requireLiveTerminal: disconnected, orphaned, and Hermes terminal-not-gateway
  await assert.rejects(
    requireLiveTerminal('term_closed', async () => ({ terminal: { connected: false, orphaned: false } })),
    err => err.code === 'terminal-closed' && err.message === 'Terminal is disconnected or orphaned.',
  );
  await assert.rejects(
    requireLiveTerminal('term_orphaned', async () => ({ terminal: { connected: true, orphaned: true } })),
    err => err.code === 'terminal-closed' && err.message === 'Terminal is disconnected or orphaned.',
  );
  await assert.rejects(
    requireLiveTerminal('term_hermes', async () => ({ terminal: { connected: true, orphaned: false, agentIdentity: 'hermes' } })),
    err => err.code === 'read-only' && /verified Hermes gateway session/.test(err.message),
  );

  // Real orca.sendToThread / orca.choose for chat: handles -> 409 read-only on watch, unchanged message on glasses
  const { post, glassesPost, logs } = await serve(t, {
    orca: {
      sendToThread: realOrcaSend,
      choose: realOrcaChoose,
      readThread: async () => ({ text: '> Chat history', menu: null }),
    },
  });
  const watchChatSay = await post('coding/say', { h: CHAT_HANDLE, text: 'hello chat' });
  assert.equal(watchChatSay.status, 409);
  assert.deepEqual(watchChatSay.data, errBody('read-only'));
  assert.equal(logs.length, 1);

  const glassesChatSay = await glassesPost('say', { handle: CHAT_HANDLE, text: 'hello chat' });
  assert.equal(glassesChatSay.status, 500);
  assert.match(glassesChatSay.data.error, /Orca chats are read-only on the glasses/);

  // Real orca() with missing ORCA_BIN -> code 'orca-unavailable' and never leaks --text from argv
  const dir = await mkdtemp(join(tmpdir(), 'watch-orca-bin-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const savedOrca = process.env.ORCA_BIN;
  process.env.ORCA_BIN = join(dir, 'no-such-orca-binary');
  const orcaMod = await import(`../bridge/orca.mjs?test=${Date.now()}`);
  if (savedOrca === undefined) delete process.env.ORCA_BIN;
  else process.env.ORCA_BIN = savedOrca;

  const secret = 'my-secret-dictated-sentence-xyz';
  await assert.rejects(
    orcaMod.orca(['terminal', 'send', '--terminal', 'term_1', '--text', secret, '--enter']),
    err => err.code === 'orca-unavailable' && !err.message.includes(secret) && /^Orca CLI /.test(err.message),
  );

  // Real createHermesAdapter delivery_uncertain / !accepted -> code 'send-uncertain'
  const target = { profile: 'C:/synthetic/hermes/default', instance: 'i1', epoch: 1, session: 's1', started: 1, source: 'desktop' };
  const adapter = createHermesAdapter(async req => {
    if (req.action === 'list') return { sessions: [{ target, title: 'Hermes', state: 'waiting' }] };
    if (req.action === 'send') return { accepted: false };
    return {};
  }, { document: () => ({}), profiles: () => [] });
  await adapter.discover();
  await assert.rejects(
    adapter.send(hermesHandle(target), 'fixture text', true),
    err => err.code === 'send-uncertain' && /Delivery uncertain/.test(err.message),
  );
});

test('real local-agents.mjs: read-only, in-flight refusal, and failed resume map on watch while glasses /api/say stays unchanged', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'watch-local-agent-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  const rootDir = await realpath(dir);
  const cwd = join(rootDir, 'Sample workspace');
  const claudeRoot = join(rootDir, 'claude-home', 'projects');
  await mkdir(cwd, { recursive: true });
  const file = join(claudeRoot, 'proj', `${LOCAL_ID}.jsonl`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, [
    JSON.stringify({ type: 'user', sessionId: LOCAL_ID, cwd, entrypoint: 'cli', message: { role: 'user', content: 'Hello' } }),
    JSON.stringify({ type: 'assistant', sessionId: LOCAL_ID, cwd, message: { role: 'assistant', content: [{ type: 'text', text: 'Hi' }], stop_reason: 'end_turn' } }),
  ].join('\n') + '\n');
  await utimes(file, OLD_TIME, OLD_TIME);
  const handle = localAgentKey('claude', LOCAL_ID);

  const failCmd = await buildFailingCli(rootDir, 'fake-fail');

  // 1) Read-only (active process) -> 409 read-only on watch, unchanged 500 message on glasses
  let active = new Set(['claude']);
  const failBridge = await serve(t, {
    rows: [],
    localAgentsConfig: { claude: { root: claudeRoot, command: failCmd }, codex: false },
    localAgentsOptions: { records: async () => null, running: async () => active },
  });

  const roWatch = await failBridge.post('coding/say', { h: handle, text: 'blocked read-only' });
  assert.equal(roWatch.status, 409);
  assert.deepEqual(roWatch.data, errBody('read-only'));
  assert.equal(failBridge.logs.length, 1);

  const roGlasses = await failBridge.glassesPost('say', { handle, text: 'blocked read-only' });
  assert.equal(roGlasses.status, 500);
  assert.match(roGlasses.data.error, /This local session is read-only/);

  // 2) Resume did not complete (fake CLI exits 2) -> 502 send-uncertain + logged reason, glasses unchanged
  active = new Set();
  const beforeFail = failBridge.logs.length;
  const failSecret = 'never log this local prompt 88421';
  const failWatch = await failBridge.post('coding/say', { h: handle, text: failSecret });
  assert.equal(failWatch.status, 502);
  assert.deepEqual(failWatch.data, errBody('send-uncertain'));
  const failLogs = failBridge.logs.slice(beforeFail);
  assert.equal(failLogs.length, 2);
  assert.equal(
    failLogs[1],
    '[watch] /api/watch/coding/say 502 error=send-uncertain reason=Resume did not complete. Check the saved conversation before sending again.',
  );
  assert(!failLogs.join('\n').includes(failSecret));

  const failGlasses = await failBridge.glassesPost('say', { handle, text: 'glasses check' });
  assert.equal(failGlasses.status, 500);
  assert.match(failGlasses.data.error, /Resume did not complete/);

  // 3) In-flight refusal (concurrent second send while first send holds inFlight) -> 409 read-only
  let holdNext = false;
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const heldBridge = await serve(t, {
    rows: [],
    localAgentsConfig: { claude: { root: claudeRoot, command: failCmd }, codex: false },
    localAgentsOptions: {
      records: async () => null,
      running: async () => {
        if (!holdNext) return new Set();
        holdNext = false;
        entered.resolve();
        return await release.promise;
      },
    },
  });
  // Warm the listing process cache first so the send's loadProcesses() is the one that holds inFlight.
  assert.equal((await heldBridge.get('coding')).status, 200);
  holdNext = true;
  const first = heldBridge.post('coding/say', { h: handle, text: 'first send' });
  await entered.promise;
  const second = await heldBridge.post('coding/say', { h: handle, text: 'second concurrent send' });
  assert.equal(second.status, 409);
  assert.deepEqual(second.data, errBody('read-only'));
  const secondGlasses = await heldBridge.glassesPost('say', { handle, text: 'second glasses' });
  assert.equal(secondGlasses.status, 500);
  assert.match(secondGlasses.data.error, /This local session is read-only/);
  release.resolve(new Set(['claude']));
  assert.equal((await first).status, 409);
});

test('createWatch direct: error code mapping stays strictly scoped to known codes', async () => {
  const watch = createWatch({
    coding: {
      'GET /api/threads': async () => [{ handle: 'term_1', title: 'T', agent: 'claude', state: 'idle' }],
      'GET /api/replies': () => ['Continue'],
      'POST /api/say': async () => { throw Object.assign(new Error('prototype key'), { code: 'toString' }); },
    },
  });
  const logs = [];
  const res = { statusCode: 200, setHeader() {} };
  let answer = null;
  await handleWatch(
    { method: 'POST', headers: { host: HOST, 'content-type': 'application/json' } },
    res,
    new URL('http://x/api/watch/coding/say'),
    watch['POST /api/watch/coding/say'],
    {
      authorized: async () => true,
      privateHostAllowed: () => true,
      raw: async () => Buffer.from(JSON.stringify({ h: 'term_1', text: 'hi' })),
      send: (_res, status, data) => { res.statusCode = status; answer = { status, data }; },
      log: line => logs.push(line),
    },
  );
  assert.deepEqual(answer, { status: 500, data: errBody('internal') });
  assert.equal(logs.length, 2);
  assert.equal(logs[1], '[watch] /api/watch/coding/say 500 error=internal reason=prototype key');
});
