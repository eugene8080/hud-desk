import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, utimes, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { promisify } from 'node:util';
import { createLocalAgents, localAgentKey } from '../bridge/local-agents.mjs';
import { orcaProviderSessions } from '../bridge/conversation.mjs';

const exec = promisify(execFile);
const id = n => `12345678-0123-4567-8901-${String(n).padStart(12, '0')}`;
const old = new Date(Date.now() - 120_000);
const older = new Date(Date.now() - 180_000);

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'hud-desk-cli-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  // Discovery resolves transcript roots, including aliases in the OS temp path.
  const resolvedDir = await realpath(dir);
  const cwd = join(resolvedDir, 'Sample workspace');
  const claude = join(resolvedDir, 'claude-home', 'projects'), codex = join(resolvedDir, 'codex-home', 'sessions');
  await mkdir(cwd);
  return {
    dir: resolvedDir, cwd, claude, codex,
    // extra: Claude records placed after the first user message (e.g. ai-title records).
    async put(agent, n, { at = old, pending = false, source = 'cli', folder, extra = [], sidechain = false } = {}) {
      const sessionId = id(n);
      const file = agent === 'claude'
        ? join(claude, folder ?? 'project', `${sessionId}.jsonl`)
        : join(codex, '2026', '11', '27', `rollout-2026-11-27T12-00-00-${sessionId}.jsonl`);
      await mkdir(dirname(file), { recursive: true });
      const records = agent === 'claude' ? [
        { type: 'attachment', attachment: { kind: 'fixture' } },
        { type: 'user', sessionId, cwd, entrypoint: source, isSidechain: sidechain, message: { role: 'user', content: 'Inspect the fixture\nsecond line' } },
        ...extra.map(row => ({ sessionId, ...row })),
        ...(!pending ? [{ type: 'assistant', sessionId, cwd, entrypoint: source, isSidechain: sidechain, message: { role: 'assistant', content: [{ type: 'text', text: 'Fixture inspected.' }], model: 'claude-sonnet-4-6', stop_reason: 'end_turn' } }] : []),
      ] : [
        { type: 'session_meta', payload: { id: sessionId, cwd, source } },
        { type: 'turn_context', payload: { model: 'gpt-6.2-sol', effort: 'medium' } },
        { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Check the fixture' }] } },
        ...(pending ? [{ type: 'event_msg', payload: { type: 'task_started' } }] : [
          { type: 'response_item', payload: { type: 'message', role: 'assistant', phase: 'final_answer', content: [{ type: 'output_text', text: 'Fixture checked.' }] } },
          { type: 'event_msg', payload: { type: 'task_complete' } },
        ]),
      ];
      await writeFile(file, records.map(row => JSON.stringify(row)).join('\n') + '\n');
      await utimes(file, at, at);
      return localAgentKey(agent, sessionId);
    },
  };
}

async function fakeCli(dir) {
  if (process.platform !== 'win32') {
    const file = join(dir, 'fake-cli');
    await writeFile(file, `#!/usr/bin/env node
const fs = require('node:fs');
fs.writeFileSync('fake-argv', process.argv.slice(2).join('\\n'));
fs.writeFileSync('fake-stdin', fs.readFileSync(0));
fs.writeFileSync('fake-homes', [process.env.CLAUDE_CONFIG_DIR, process.env.CODEX_HOME].join('\\n'));
`);
    await chmod(file, 0o755);
    return file;
  }
  const source = join(dir, 'FakeCli.cs'), file = join(dir, 'FakeCli.exe');
  await writeFile(source, `using System;
using System.IO;
using System.Text;
class FakeCli {
  static void Main(string[] args) {
    Console.InputEncoding = Encoding.UTF8;
    File.WriteAllLines("fake-argv", args);
    File.WriteAllText("fake-stdin", Console.In.ReadToEnd());
    File.WriteAllLines("fake-homes", new[] { Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR"), Environment.GetEnvironmentVariable("CODEX_HOME") });
  }
}`);
  const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
  await exec(compiler, ['/nologo', '/target:exe', `/out:${file}`, source], { windowsHide: true });
  return file;
}

test('discovers recent CLI transcripts, skips Orca bindings and ambiguous IDs, and reuses the reader', async t => {
  const f = await fixture(t);
  const claude = await f.put('claude', 1);
  const codex = await f.put('codex', 2, { at: older });
  await f.put('codex', 3, { source: 'vscode' });
  await f.put('claude', 4);
  await f.put('claude', 4, { folder: 'another-project' });
  let clock = Date.now();
  let probes = 0;
  const agents = createLocalAgents({ limit: 1, cacheMs: 1000, claude: { root: f.claude }, codex: { root: f.codex } },
    { now: () => clock, running: async () => { probes++; return new Set(['claude', 'codex']); }, records: async () => null });
  assert.deepEqual((await agents.list()).map(row => [row.handle, row.title, row.workspaceName, row.model, row.state, row.readOnly]),
    [[claude, 'Inspect the fixture second line', 'Sample workspace', 'Sonnet4.6', 'idle', true]]);
  assert.deepEqual((await agents.list(new Set([claude]))).map(row => row.handle), [codex]);
  assert.equal((await agents.read(claude)).text, '/ Inspect the fixture\n  second line\n> Fixture inspected.');
  assert.equal((await agents.read(codex)).text, '/ Check the fixture\n> Fixture checked.');
  assert.equal(probes, 1);
  const fresh = await f.put('codex', 5, { at: new Date(), pending: true });
  assert.equal((await agents.list())[0].handle, claude, 'discovery is cached');
  clock += 1001;
  assert.equal((await agents.list())[0].handle, fresh);
  assert.deepEqual(await agents.activity(fresh), { state: 'working', elapsedSeconds: null, readOnly: true });
  assert.deepEqual(await createLocalAgents({ enabled: false }).list(), []);
});

test('lists Claude terminal, print and editor sessions, excluding SDK and sidechain-only transcripts', async t => {
  const f = await fixture(t);
  const cli = await f.put('claude', 1);
  const print = await f.put('claude', 2, { source: 'print' });
  const ide = await f.put('claude', 3, { source: 'claude-vscode' });
  for (const [index, source] of ['sdk-ts', 'sdk-py', 'sdk-cli', 'claude-desktop', 'vscode'].entries()) {
    await f.put('claude', index + 4, { source });
  }
  const sidechain = await f.put('claude', 9, { source: 'claude-vscode', sidechain: true });
  const agents = createLocalAgents({ claude: { root: f.claude }, codex: false },
    { running: async () => new Set(), records: async () => null });
  const rows = await agents.list();
  assert.deepEqual(new Map(rows.map(row => [row.handle, row.source])), new Map([[cli, undefined], [print, undefined], [ide, 'ide']]));
  assert.equal((await agents.read(ide)).text, '/ Inspect the fixture\n  second line\n> Fixture inspected.');
  await assert.rejects(agents.read(sidechain), /identity could not be verified/);
});

// Eugene on G2, 2026-11-29: after a reboot a resumed Claude Code session showed its new transcript's
// first request as its title, while Orca names it by Claude's own title ("Orca Glass super app S0
// E1 orchestration"). Claude Code writes that title as {"type":"ai-title","aiTitle":...} records.
test('plain Claude Code rows use the newest ai-title, else the first user message', async t => {
  const f = await fixture(t);
  const title = aiTitle => ({ type: 'ai-title', aiTitle });
  // A record longer than the 256 KB samples, so the head and the tail are read separately.
  const pad = { type: 'attachment', attachment: { kind: 'fixture', text: 'x'.repeat(300 * 1024) } };
  const handles = {
    named: await f.put('claude', 11, { extra: [title('Orca Glass  super app\nS0 E1 orchestration')] }),
    renamed: await f.put('claude', 12, { extra: [title('First title'), title('Second title')] }),
    none: await f.put('claude', 13),
    invalid: await f.put('claude', 14, { extra: [title(42), title('   '), title(null), { type: 'ai-title' }] }),
    newestValid: await f.put('claude', 15, { extra: [title('Kept title'), title(''), title({ text: 'object' })] }),
    headOnly: await f.put('claude', 16, { extra: [title('Head title'), pad] }),
    tailWins: await f.put('claude', 17, { extra: [title('Head title'), pad, title('Tail title')] }),
    long: await f.put('claude', 18, { extra: [title('T'.repeat(200))] }),
    codex: await f.put('codex', 19),
  };
  const agents = createLocalAgents({ limit: 20, claude: { root: f.claude }, codex: { root: f.codex } },
    { running: async () => new Set(['claude', 'codex']), records: async () => null });
  const titles = new Map((await agents.list()).map(row => [row.handle, row.title]));
  assert.deepEqual(Object.fromEntries(Object.entries(handles).map(([name, handle]) => [name, titles.get(handle)])), {
    named: 'Orca Glass super app S0 E1 orchestration',
    renamed: 'Second title',
    none: 'Inspect the fixture second line',
    invalid: 'Inspect the fixture second line',
    newestValid: 'Kept title',
    headOnly: 'Head title',
    tailWins: 'Tail title',
    long: 'T'.repeat(160),
    codex: 'Check the fixture',
  });
});

// Eugene, 2026-12-01: under Outside Orca a session from a child worktree showed the worktree's folder
// name ('phone-lists') instead of the repo. Rows name the repo and the worktree (bridge/workspace-label.mjs).
test('rows name the repo and the child worktree; in an Orca worktree they take its ID', async t => {
  const f = await fixture(t);
  const repo = join(f.dir, 'repos', 'sample-repo');
  await mkdir(join(repo, '.git', 'worktrees', 'Sample workspace'), { recursive: true });
  // f.cwd plays a linked worktree of sample-repo (the pointers git writes for `git worktree add`).
  await writeFile(join(f.cwd, '.git'), `gitdir: ${join(repo, '.git', 'worktrees', 'Sample workspace')}\n`);
  await writeFile(join(repo, '.git', 'worktrees', 'Sample workspace', 'commondir'), '../..\n');
  const handle = await f.put('claude', 21);
  const agents = createLocalAgents({ limit: 5, claude: { root: f.claude }, codex: false },
    { running: async () => new Set(['claude']), records: async () => null });
  const row = async (worktrees = []) => (await agents.list(new Set(), worktrees)).find(r => r.handle === handle);
  const git = await row();
  assert.deepEqual([git.workspaceName, git.worktreeName, git.workspaceLabel], ['sample-repo', 'Sample workspace', 'sample-repo / Sample workspace']);
  assert.match(git.workspaceId, /^local:[0-9a-f]{20}$/);
  // The same folder registered as an Orca worktree: Orca's names and ID.
  const orca = await row([{ worktreeId: 'repo-9::feature', path: f.cwd, repo: 'sample-repo', displayName: 'Feature', isMainWorktree: false }]);
  assert.deepEqual([orca.workspaceId, orca.workspaceName, orca.worktreeName], ['repo-9::feature', 'sample-repo', 'Feature']);
});

test('extracts exact Orca terminal and chat provider IDs without matching workspaces', async t => {
  const f = await fixture(t);
  const profileDb = join(f.dir, 'profile.db'), agentDb = join(f.dir, 'chats.db');
  const profile = new DatabaseSync(profileDb), chats = new DatabaseSync(agentDb);
  const key = 'tab:pane';
  const terminal = { tabId: 'tab', leafId: 'pane', connected: true, worktreeId: 'workspace', worktreePath: f.cwd,
    incarnationId: 'incarnation', agentIdentity: 'claude' };
  const record = { paneKey: key, worktreeId: 'workspace', agent: 'claude', origin: 'live',
    providerSession: { id: id(1), cwd: f.cwd, transcriptPath: join(f.claude, 'project', `${id(1)}.jsonl`) } };
  profile.exec('CREATE TABLE profile_state_documents (domain TEXT, payload TEXT)');
  profile.prepare('INSERT INTO profile_state_documents VALUES (?, ?)').run('workspaceSession', JSON.stringify({
    terminalPtyIncarnationsByPaneKey: { [key]: terminal.incarnationId }, sleepingAgentSessionsByPaneKey: { [key]: record },
  }));
  chats.exec('CREATE TABLE agent_session_records (session_id TEXT, adopted_native_id TEXT)');
  chats.prepare('INSERT INTO agent_session_records VALUES (?, ?)').run(id(3), id(2));
  profile.close();
  chats.close();
  const bindings = orcaProviderSessions([terminal, { ...terminal, incarnationId: 'other' }], [
    { orcaSessionId: id(3), agent: 'codex', hostId: 'local' }, { orcaSessionId: id(3), agent: 'codex', hostId: 'remote' },
  ], { profileDb, agentDb });
  assert.deepEqual(bindings.map(({ provider, id: sessionId }) => localAgentKey(provider, sessionId)),
    [localAgentKey('claude', id(1)), localAgentKey('codex', id(2))]);
});

test('bridge discovers, reads, refuses live replies, and sends exact resume argv with Orca absent', async t => {
  const f = await fixture(t);
  const command = await fakeCli(f.dir);
  const claude = await f.put('claude', 1);
  const codex = await f.put('codex', 2, { at: older });
  const recent = await f.put('codex', 3, { at: new Date(), pending: true });
  const ide = await f.put('claude', 4, { source: 'claude-vscode', at: older });
  const recentIde = await f.put('claude', 5, { source: 'claude-vscode', at: new Date() });
  const unfinishedIde = await f.put('claude', 6, {
    source: 'claude-vscode', pending: true,
    extra: [{ type: 'assistant', message: { role: 'assistant', stop_reason: 'tool_use', content: [{ type: 'text', text: 'About to use a tool.' }] } }],
  });
  const interruptedIde = await f.put('claude', 7, {
    source: 'claude-vscode', pending: true,
    extra: [{ type: 'assistant', message: { role: 'assistant', stop_reason: null, content: [{ type: 'text', text: 'Partial output.' }] } }],
  });
  const savedOrca = process.env.ORCA_BIN;
  process.env.ORCA_BIN = join(f.dir, 'missing-orca');
  const { createBridge } = await import('../bridge/server.mjs');
  if (savedOrca === undefined) delete process.env.ORCA_BIN;
  else process.env.ORCA_BIN = savedOrca;
  let live = new Set();
  const server = createBridge({ token: 'fixture-only', mailConfig: false, beeperConfig: false,
    readerConfig: { enabled: false }, privateHosts: [],
    localAgentsConfig: { claude: { root: f.claude, command }, codex: { root: f.codex, command } },
    localAgentsOptions: { records: async () => null, running: async () => {
      if (live === null) throw new Error('simulated process query failure');
      return live;
    } },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function call(route, body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${route}`, {
      method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer fixture-only', 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  }
  const args = async () => (await readFile(join(f.cwd, 'fake-argv'), 'utf8')).trim().split(/\r?\n/);
  const stdin = () => readFile(join(f.cwd, 'fake-stdin'), 'utf8');
  const caps = (await call('capabilities')).data;
  assert.equal(caps.orca, false);
  assert.deepEqual(caps.localAgents, { claude: { resume: true }, codex: { resume: true } });
  assert.ok(caps.modules.includes('coding'));
  assert.deepEqual((await call('workspaces')).data, []);
  assert.deepEqual((await call('providers')).data, []);
  assert.deepEqual(new Map((await call('threads')).data.map(row => [row.handle, [row.readOnly, row.panelReplyBlocked]])),
    new Map([[recent, [true, undefined]], [claude, [false, undefined]], [codex, [false, undefined]],
      [ide, [false, false]], [recentIde, [true, true]], [unfinishedIde, [true, true]], [interruptedIde, [true, true]]]));
  assert.equal((await call(`activity?handle=${recentIde}`)).data.panelReplyBlocked, true);
  assert.equal((await call(`history?handle=${claude}`)).data.source, 'claude-transcript');
  assert.equal((await call(`thread?handle=${codex}`)).data.text, '/ Check the fixture\n> Fixture checked.');

  // Simulate a quiet interactive terminal opened after the list is displayed.
  live = new Set(['claude']);
  const panelError = { status: 409, data: { error: 'Close the Claude panel in your editor before replying.', code: 'claude-panel-open' } };
  assert.deepEqual(await call('say', { handle: ide, text: 'Blocked by the active process' }), panelError);
  assert.match((await call('say', { handle: claude, text: 'Blocked' })).data.error, /read-only/);
  live = null;
  assert.match((await call('reply', { handle: codex, index: 0 })).data.error, /read-only/);
  live = new Set();
  assert.deepEqual(await call('say', { handle: recentIde, text: 'Recent write' }), panelError);
  assert.deepEqual(await call('reply', { handle: unfinishedIde, index: 0 }), panelError);
  assert.deepEqual(await call('say', { handle: interruptedIde, text: 'Interrupted response' }), panelError);
  assert.match((await call('say', { handle: recent, text: 'Still writing' })).data.error, /read-only/);
  assert.match((await call('choice', { handle: codex, menuId: 'fake', value: '1' })).data.error, /terminal choices/);
  await assert.rejects(args(), { code: 'ENOENT' });

  const reviewed = '--option \"quoted\" & $value\nsecond line';
  assert.equal((await call('say', { handle: claude, text: reviewed })).status, 200);
  assert.deepEqual(await args(), ['-p', '--resume', id(1)]);
  assert.equal(await stdin(), reviewed);
  let homes = (await readFile(join(f.cwd, 'fake-homes'), 'utf8')).split(/\r?\n/);
  assert.equal(homes[0], dirname(f.claude));

  assert.equal((await call('say', { handle: ide, text: 'Continue from the editor session' })).status, 200);
  assert.deepEqual(await args(), ['-p', '--resume', id(4)]);
  assert.equal(await stdin(), 'Continue from the editor session');

  assert.equal((await call('reply', { handle: codex, index: 0 })).status, 200);
  assert.deepEqual(await args(), ['exec', 'resume', '--skip-git-repo-check', id(2), '-']);
  assert.equal(await stdin(), 'Continue');
  homes = (await readFile(join(f.cwd, 'fake-homes'), 'utf8')).split(/\r?\n/);
  assert.equal(homes[1], dirname(f.codex));
});

// Content search in Coding (2026-12-02; bridge/search.mjs, bridge/server.mjs): Enter on a Ctrl+F query in the Coding
// list. The app sends the handles its list shows, newest first; the bridge reads each transcript as the reader does,
// keeps the app's order, skips a handle it does not list, and writes nothing (the transcript files are unchanged).
test('Coding search reads the listed sessions\' transcripts, bounded, read only, in the app\'s order', async t => {
  const f = await fixture(t);
  const claude = await f.put('claude', 1);
  const codex = await f.put('codex', 2, { at: older });
  const savedOrca = process.env.ORCA_BIN;
  process.env.ORCA_BIN = join(f.dir, 'missing-orca');
  const { createBridge } = await import('../bridge/server.mjs');
  if (savedOrca === undefined) delete process.env.ORCA_BIN;
  else process.env.ORCA_BIN = savedOrca;
  const server = createBridge({ token: 'fixture-only', mailConfig: false, beeperConfig: false, readerConfig: { enabled: false }, privateHosts: [],
    localAgentsConfig: { claude: { root: f.claude }, codex: { root: f.codex } }, localAgentsOptions: { records: async () => null, running: async () => new Set() } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = async query => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/threads/search?${new URLSearchParams(query)}`, { headers: { authorization: 'Bearer fixture-only' } });
    return { status: response.status, data: await response.json() };
  };
  const files = async () => Promise.all([f.claude, f.codex].map(async root => (await exec('node', ['-e',
    `const fs=require('fs'),p=require('path');const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(p.join(d,e.name)):[[p.join(d,e.name),fs.statSync(p.join(d,e.name)).mtimeMs,fs.statSync(p.join(d,e.name)).size]]);console.log(JSON.stringify(walk(process.argv[1])))`, root])).stdout));
  const before = await files();
  // 'fixture' is in both transcripts; 'inspected' only in Claude's answer; 'checked' only in Codex's.
  const both = (await get({ q: 'FIXTURE', handles: [codex, claude, 'local:claude:not-listed'].join(',') })).data;
  assert.deepEqual(both.items.map(item => item.handle), [codex, claude], 'the app\'s order; the unknown handle skipped');
  assert.deepEqual([both.searched, both.of, both.partial], [2, 2, undefined]);
  const one = (await get({ q: 'inspected', handles: [claude, codex].join(',') })).data;
  assert.deepEqual(one.items.map(item => [item.handle, item.snippet]), [[claude, '> Fixture inspected.']]);
  assert.equal((await get({ q: 'checked', handles: codex, size: '1' })).data.items.length, 1);
  for (const query of [{ q: '', handles: claude }, { q: 'fixture', handles: '' }, { q: 'fixture', handles: Array.from({ length: 31 }, (_, i) => `h${i}`).join(',') },
    { q: 'x'.repeat(101), handles: claude }]) {
    assert.equal((await get(query)).status, 400, JSON.stringify(query).slice(0, 60));
  }
  assert.deepEqual(await files(), before, 'no transcript written');
});
