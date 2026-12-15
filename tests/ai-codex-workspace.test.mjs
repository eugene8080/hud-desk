// Codex (workspace) (2026-12-15): the Codex CLI as a second workspace engine, and switching a workspace chat between
// Claude (workspace) and Codex (workspace) mid-chat. Arguments, scratch, the after-turn sweep, the mail MCP wiring and
// the switch both ways, all with fake CLIs. No test starts the real Codex or Claude CLI.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { createAiEngines } from '../bridge/ai-engines.mjs';
import { boundedHistory, codexFallbackScratch, codexScratch, codexTranscript, codexWindowsSandbox, codexWorkspaceArgs,
  codexWorkspaceOutput, CODEX_WORKSPACE_ENGINE, engineScratch, folderState, WORKSPACE_ENGINE } from '../bridge/ai-workspace.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const value = (args, key) => args[args.indexOf(key) + 1];
// Every -c value, in order.
const configs = args => args.flatMap((arg, i) => arg === '-c' ? [args[i + 1]] : []);
const emit = (onStdout, event) => onStdout(Buffer.from(JSON.stringify(event) + '\n'));
const key = '9d0b8a52-6a0e-4c4f-9a43-0d5a1c3e7b21';

test('Codex (workspace) args: workspace-write sandbox, the scratch as the only extra writable root, no user config or hooks', () => {
  const scratch = 'C:\\Temp\\codex\\workspace\\' + key + '\\scratchpad';
  const first = codexWorkspaceArgs({ model: 'gpt-fixture', effort: 'high', web: true, windowsSandbox: 'elevated',
    code: { scratch, synced: true, libreOffice: 'C:\\LO\\soffice.exe' } });
  assert.deepEqual(first.slice(0, 2), ['exec', '--json']);
  assert.ok(!first.includes('resume'));
  for (const flag of ['--skip-git-repo-check', '--ignore-user-config', '--ignore-rules']) assert.ok(first.includes(flag), flag);
  for (const flag of ['--ephemeral', '--dangerously-bypass-approvals-and-sandbox', '--dangerously-bypass-hook-trust',
    '--full-auto', 'danger-full-access']) assert.ok(!first.includes(flag), flag);
  assert.equal(value(first, '--model'), 'gpt-fixture');
  assert.deepEqual(first.slice(-2), ['--', '-'], 'prompt on stdin');
  const set = configs(first);
  for (const entry of ['approval_policy="never"', 'sandbox_mode="workspace-write"',
    `sandbox_workspace_write.writable_roots=${JSON.stringify([scratch])}`, 'sandbox_workspace_write.network_access=true',
    'sandbox_workspace_write.exclude_tmpdir_env_var=true', 'sandbox_workspace_write.exclude_slash_tmp=true',
    'windows.sandbox="elevated"', 'web_search="live"', 'features.hooks=false', 'features.multi_agent=false',
    'mcp_servers={}', 'project_doc_fallback_filenames=["CLAUDE.md"]', 'model_reasoning_effort="high"']) {
    assert.ok(set.includes(entry), entry);
  }
  assert.ok(!set.includes('features.skip_host_skill_discovery=true'), 'skills load with code on');
  const rules = JSON.parse(set.find(entry => entry.startsWith('developer_instructions=')).slice('developer_instructions='.length));
  for (const words of [scratch, 'syncs to a cloud service', 'AGENTS.md or CLAUDE.md', 'python-docx',
    'LibreOffice is installed at C:\\LO\\soffice.exe', 'Do not use git or GitHub']) assert.ok(rules.includes(words), words);

  // Run code off: no writable root outside the folder, no network, no skills, document rules.
  const off = configs(codexWorkspaceArgs({ model: 'auto', web: false }));
  assert.ok(off.includes('sandbox_workspace_write.writable_roots=[]'));
  assert.ok(off.includes('sandbox_workspace_write.network_access=false'));
  assert.ok(off.includes('features.skip_host_skill_discovery=true'));
  assert.ok(off.includes('web_search="disabled"'));
  assert.ok(off.find(entry => entry.startsWith('developer_instructions=')).includes('do not write scripts or code'));
  assert.ok(!codexWorkspaceArgs({ model: 'auto', web: false }).includes('--model'), 'auto: the CLI default');

  const resumed = codexWorkspaceArgs({ model: 'auto', web: true, threadId: key });
  assert.deepEqual(resumed.slice(0, 3), ['exec', 'resume', '--json']);
  assert.deepEqual(resumed.slice(-3), ['--', key, '-']);

  const mail = configs(codexWorkspaceArgs({ model: 'auto', web: false,
    mcp: { name: 'hud_mail', url: 'http://127.0.0.1:4000/mcp', tools: ['search_mail'], tokenEnv: 'HUD_MAIL_MCP_TOKEN' } }));
  assert.ok(mail.indexOf('mcp_servers={}') < mail.indexOf('mcp_servers.hud_mail.url="http://127.0.0.1:4000/mcp"'));
  assert.ok(mail.includes('mcp_servers.hud_mail.bearer_token_env_var="HUD_MAIL_MCP_TOKEN"'));
  assert.ok(mail.includes('mcp_servers.hud_mail.enabled_tools=["search_mail"]'));
});

test('the Windows sandbox level comes from the user\'s Codex config, read as text', async t => {
  const home = tempDir(t);
  assert.equal(await codexWindowsSandbox(home), null);
  await writeFile(join(home, 'config.toml'), 'sandbox_mode = "danger-full-access"\n[windows]\nsandbox = "elevated"\n[tui]\nsandbox = "x"\n');
  assert.equal(await codexWindowsSandbox(home), 'elevated');
  await writeFile(join(home, 'config.toml'), '[windows]\nsandbox = "something"\n');
  assert.equal(await codexWindowsSandbox(home), null);
});

test('Codex JSON events give the thread id, the answer, the files written and the status lines', () => {
  const seen = [];
  const output = codexWorkspaceOutput(status => seen.push(status));
  const events = [
    { type: 'thread.started', thread_id: key },
    { type: 'item.started', item: { type: 'command_execution', command: 'pwsh -Command "Get-Content Form.txt"' } },
    { type: 'item.started', item: { type: 'command_execution', command: 'python fill.py' } },
    { type: 'item.started', item: { type: 'command_execution', command: 'cat C:\\Users\\x\\.codex\\skills\\pdf\\SKILL.md' } },
    { type: 'item.started', item: { type: 'command_execution', command: 'mkdir out' } },
    { type: 'item.started', item: { type: 'web_search', query: 'fixture' } },
    { type: 'item.started', item: { type: 'mcp_tool_call', server: 'hud_mail', tool: 'search_mail' } },
    { type: 'item.started', item: { type: 'file_change', changes: [{ path: 'C:\\Docs\\Report.md', kind: 'add' }] } },
    { type: 'item.completed', item: { type: 'file_change', status: 'completed',
      changes: [{ path: 'C:\\Docs\\Report.md', kind: 'add' }, { path: 'C:\\Docs\\old.md', kind: 'delete' }] } },
    { type: 'item.completed', item: { type: 'agent_message', text: 'First' } },
    { type: 'item.completed', item: { type: 'agent_message', text: 'Done.' } },
    { type: 'turn.completed', usage: {} },
  ];
  // One chunk split mid-line, as a pipe can deliver it.
  const text = events.map(event => JSON.stringify(event)).join('\n') + '\n';
  output.chunk(Buffer.from(text.slice(0, 100)));
  output.chunk(Buffer.from(text.slice(100)));
  const result = output.finish();
  assert.equal(result.threadId, key);
  assert.equal(result.content, 'Done.');
  assert.equal(result.failure, undefined);
  assert.deepEqual(result.written, ['C:\\Docs\\Report.md']);
  assert.deepEqual(seen, [{ kind: 'read' }, { kind: 'python' }, { kind: 'skill', name: 'pdf' }, { kind: 'command' },
    { kind: 'web' }, { kind: 'read' }, { kind: 'write', file: 'Report.md' }]);
  const failed = codexWorkspaceOutput();
  failed.chunk(Buffer.from(JSON.stringify({ type: 'turn.failed', error: { message: 'You exceeded your usage: 429' } }) + '\n'));
  assert.match(failed.finish().failure, /429/);
});

test('the Codex scratch sits in the OS temp folder under codex, never in the working folder or a synced folder', async t => {
  const root = await realpath(tempDir(t)), cwd = join(root, 'Docs'), temp = join(root, 'temp');
  await mkdir(cwd);
  const env = { TEMP: temp, TMPDIR: temp };
  const fallback = codexFallbackScratch(key, env);
  assert.equal(fallback, join(temp, 'codex', 'workspace', key, 'scratchpad'));
  assert.equal(await codexScratch({ sessionId: key, cwd, env }), fallback);
  assert.equal(await engineScratch(CODEX_WORKSPACE_ENGINE, { sessionId: key, cwd, env }), fallback);
  assert.equal(await engineScratch('codex', { sessionId: key, cwd, env }), null, 'plain Codex has no workspace');
  const stored = join(root, 'earlier');
  await mkdir(stored);
  assert.equal(await codexScratch({ sessionId: key, cwd, stored, env }), stored, 'the folder this chat used before wins');
  assert.equal(await codexScratch({ sessionId: key, cwd: root, env: { TEMP: join(root, 'inside'), TMPDIR: join(root, 'inside') } }),
    null, 'never inside the working folder');
  const synced = join(root, 'OneDrive - Example', 't');
  assert.equal(await codexScratch({ sessionId: key, cwd, env: { TEMP: synced, TMPDIR: synced } }), null, 'never synced');
  assert.equal(await codexScratch({ sessionId: '../x', cwd, env }), null);
});

test('handoff helpers: newest turns up to the bound, and the folder\'s documents without code', async t => {
  const messages = [{ content: 'a'.repeat(50) }, { content: 'b'.repeat(50) }, { content: 'c'.repeat(50) }, { content: 'q' }];
  assert.deepEqual(boundedHistory(messages, 100), { messages: messages.slice(2), omitted: 2 });
  assert.deepEqual(boundedHistory([{ content: 'x'.repeat(500) }], 10).omitted, 0, 'the question always goes');
  const folder = await realpath(tempDir(t));
  await mkdir(join(folder, 'sub'));
  await Promise.all([writeFile(join(folder, 'Report.docx'), 'x'), writeFile(join(folder, 'sub', 'Notes.md'), 'x'),
    writeFile(join(folder, 'fill.py'), 'x')]);
  const state = await folderState(folder);
  assert.match(state, /Report\.docx/);
  assert.match(state, /sub\/Notes\.md/);
  assert.doesNotMatch(state, /fill\.py/);
});

test('mail tools reach Codex (workspace) through the bridge MCP server, the secret only in the environment', async t => {
  const folder = await realpath(tempDir(t));
  const runs = [];
  let closed = false;
  const engines = createAiEngines({ commands: { codex: { file: 'codex-stub' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, home: folder, log() {},
    run: async ({ args }, config) => {
      runs.push({ args, config });
      emit(config.onStdout, { type: 'thread.started', thread_id: key });
      emit(config.onStdout, { type: 'item.completed', item: { type: 'agent_message', text: 'Two mails match.' } });
    } });
  const mail = { text: '', rules: 'MAIL RULES', mcp: async () => ({ name: 'hud_mail', url: 'http://127.0.0.1:4000/mcp',
    token: 'turn-secret-fixture', tools: ['search_mail', 'read_mail'], close() { closed = true; } }) };
  const answer = await engines.answer({ id: CODEX_WORKSPACE_ENGINE, model: 'auto', source: null, webEnabled: false, mail,
    history: [{ role: 'user', content: 'Any mail from Nadia?' }], workspace: { folder, threadId: null } });
  assert.equal(answer.content, 'Two mails match.');
  assert.equal(answer.threadId, key);
  const [{ args, config }] = runs;
  assert.ok(configs(args).includes('mcp_servers.hud_mail.url="http://127.0.0.1:4000/mcp"'));
  assert.equal(config.env.HUD_MAIL_MCP_TOKEN, 'turn-secret-fixture');
  assert.ok(!JSON.stringify(args).includes('turn-secret-fixture'), 'never on the command line');
  assert.equal(config.cwd, folder);
  assert.ok(JSON.parse(config.input).some(message => message.content === 'MAIL RULES'));
  assert.ok(closed, 'the secret is revoked when the CLI exits');
});

test('a failed Codex turn maps to a known reason; a resumed thread that changes id is refused', async t => {
  const folder = await realpath(tempDir(t));
  let mode = 'fail';
  const engines = createAiEngines({ commands: { codex: { file: 'codex-stub' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, home: folder, log() {},
    run: async (_command, { onStdout }) => {
      if (mode === 'fail') {
        emit(onStdout, { type: 'turn.failed', error: { message: 'stream error: 429 Too Many Requests' } });
        throw Object.assign(new Error('Codex exited'), { code: 'Codex failed' });
      }
      emit(onStdout, { type: 'thread.started', thread_id: randomUUID() });
      emit(onStdout, { type: 'item.completed', item: { type: 'agent_message', text: 'x' } });
    } });
  const ask = threadId => engines.answer({ id: CODEX_WORKSPACE_ENGINE, model: 'auto', source: null, webEnabled: false,
    history: [{ role: 'user', content: 'Hi' }], workspace: { folder, threadId } });
  await assert.rejects(ask(null), { code: 'rate limited' });
  mode = 'other thread';
  await assert.rejects(ask(key), { code: 'codex session unavailable' });
});

// The fake CLIs for the bridge runs: Claude Code's stream-json and Codex's --json, each writing its own session file.
function fakeClis(root, codexHome, folderWrites) {
  const spawned = [];
  const run = async ({ args, file }, { cwd, input, onStdout }) => {
    if (file === 'fixture-claude') {
      const resume = args.includes('--resume');
      const id = value(args, resume ? '--resume' : '--session-id');
      spawned.push({ engine: 'claude', id, resume, input: JSON.parse(input), cwd, args });
      await mkdir(join(root, 'projects', 'fixture'), { recursive: true });
      await writeFile(join(root, 'projects', 'fixture', id + '.jsonl'), '{}\n', { flag: 'a' });
      const write = folderWrites.shift();
      if (write) {
        await writeFile(join(cwd, write), 'claude');
        emit(onStdout, { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'w', name: 'Write', input: { file_path: write } }] } });
        emit(onStdout, { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'w' }] } });
      }
      emit(onStdout, { type: 'result', session_id: id, result: `Claude answer ${spawned.length}` });
      return;
    }
    const resume = args.includes('resume');
    const id = resume ? args[args.indexOf('--') + 1] : randomUUID();
    spawned.push({ engine: 'codex', id, resume, input: JSON.parse(input), cwd, args });
    const day = join(codexHome, 'sessions', '2026', '12', '15');
    await mkdir(day, { recursive: true });
    await writeFile(join(day, `rollout-2026-12-15T10-00-00-${id}.jsonl`), '{}\n', { flag: 'a' });
    emit(onStdout, { type: 'thread.started', thread_id: id });
    const write = folderWrites.shift();
    if (write) {
      await writeFile(join(cwd, write), 'codex');
      const change = { type: 'file_change', changes: [{ path: join(cwd, write), kind: 'add' }] };
      emit(onStdout, { type: 'item.started', item: change });
      emit(onStdout, { type: 'item.completed', item: { ...change, status: 'completed' } });
    }
    emit(onStdout, { type: 'item.completed', item: { type: 'agent_message', text: `Codex answer ${spawned.length}` } });
    emit(onStdout, { type: 'turn.completed' });
  };
  return { spawned, run };
}

test('switch both ways: each engine keeps its own session, gets the other\'s turns and the folder, same folder', async t => {
  const root = await realpath(tempDir(t)), folder = join(root, 'Work', 'Docs'), codexHome = join(root, 'codex-home');
  await mkdir(folder, { recursive: true });
  const writes = ['Brief.md', 'Plan.md', null, 'Final.md'];
  const { spawned, run } = fakeClis(root, codexHome, writes);
  const bridge = await serve(t, { aiOptions: { dir: join(root, 'data'), home: root,
    workspaceEnv: { CLAUDE_CONFIG_DIR: root, CLAUDE_CODE_TMPDIR: join(root, 'tmp'), CODEX_HOME: codexHome, TEMP: join(root, 'tmp') },
    commands: { claude: { file: 'fixture-claude' }, codex: { file: 'fixture-codex' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, transport: async () => new Response('{}'), run } });
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { folder, code: false } })).status, 200);
  const engines = (await bridge.get('/api/ai/engines')).data.engines;
  assert.deepEqual(engines.filter(row => row.id.endsWith('-workspace')).map(row => [row.id, row.available]),
    [[WORKSPACE_ENGINE, true], [CODEX_WORKSPACE_ENGINE, true]]);
  const chat = await bridge.post('/api/ai/chats', { engine: WORKSPACE_ENGINE });
  const route = '/api/ai/chats/' + chat.data.id;
  const ask = async text => {
    assert.equal((await bridge.post(route + '/messages', { text })).status, 200);
    return until(async () => {
      const { data } = await bridge.get(route);
      return !data.working && data;
    });
  };
  const switchTo = async (engine, model) => {
    const result = await bridge.post(route + '/engine', { engine, model });
    assert.equal(result.status, 200, JSON.stringify(result.data));
  };

  // 1. Claude (workspace) starts the chat and writes Brief.md.
  const first = await ask('Draft a brief');
  assert.equal(first.error, undefined);
  // The settings folder changes later; the chat keeps its own.
  const other = join(root, 'Elsewhere');
  await mkdir(other);
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { folder: other } })).status, 200);

  // 2. Switch to Codex (workspace): a new Codex thread in the same folder, with the Claude turn and the folder state.
  await switchTo(CODEX_WORKSPACE_ENGINE, 'auto');
  const second = await ask('Now make a plan');
  assert.equal(second.error, undefined);
  const codexFirst = spawned[1];
  assert.equal(codexFirst.engine, 'codex');
  assert.equal(codexFirst.resume, false);
  assert.equal(codexFirst.cwd, folder);
  const handoff = codexFirst.input.find(message => message.content.startsWith('This chat started with another engine'));
  assert.ok(handoff, 'handoff note');
  assert.match(handoff.content, /Brief\.md/);
  assert.deepEqual(codexFirst.input.slice(-3).map(message => message.content), ['Draft a brief', 'Claude answer 1', 'Now make a plan']);
  assert.equal(second.history.at(-1).engine, CODEX_WORKSPACE_ENGINE);

  // 3. Codex again: it resumes its own thread and gets only the new question.
  const third = await ask('Shorter please');
  assert.equal(third.error, undefined);
  assert.equal(spawned[2].resume, true);
  assert.equal(spawned[2].id, codexFirst.id);
  assert.deepEqual(spawned[2].input, [{ role: 'user', content: 'Shorter please' }]);

  // 4. Back to Claude (workspace): Claude resumes its own session and gets the two Codex turns and the folder state.
  await switchTo(WORKSPACE_ENGINE, 'sonnet');
  const fourth = await ask('Finish it');
  assert.equal(fourth.error, undefined);
  const claudeBack = spawned[3];
  assert.equal(claudeBack.engine, 'claude');
  assert.equal(claudeBack.resume, true);
  assert.equal(claudeBack.id, spawned[0].id);
  assert.equal(claudeBack.cwd, folder);
  const back = claudeBack.input.find(message => message.content.startsWith('This chat started with another engine'));
  assert.match(back.content, /Plan\.md/);
  assert.deepEqual(claudeBack.input.slice(-5).map(message => message.content),
    ['Now make a plan', 'Codex answer 2', 'Shorter please', 'Codex answer 3', 'Finish it']);

  // The chat: eight messages, one folder, both session files, the files written by either engine.
  assert.equal(fourth.history.length, 8);
  assert.equal(fourth.files.folder, folder);
  assert.equal(fourth.files.transcript, join(root, 'projects', 'fixture'));
  assert.equal(fourth.files.codexTranscript, await codexTranscript(codexHome, codexFirst.id));
  assert.ok(fourth.files.codexTranscript.endsWith(codexFirst.id + '.jsonl'));
  assert.deepEqual([...fourth.files.recent].sort(), ['Brief.md', 'Final.md', 'Plan.md']);
  for (const name of ['Brief.md', 'Plan.md', 'Final.md']) assert.ok(existsSync(join(folder, name)), name);
  assert.equal(writes.length, 0);
});

test('a Codex turn in a synced folder moves new code out to its scratch; the scratch goes with the chat', async t => {
  const root = await realpath(tempDir(t)), oneDrive = join(root, 'OneDrive'), folder = join(oneDrive, 'HUD Desk Chat');
  const codexHome = join(root, 'codex-home');
  await mkdir(folder, { recursive: true });
  const spawned = [];
  const bridge = await serve(t, { aiOptions: { dir: join(root, 'data'), home: root,
    workspaceEnv: { CLAUDE_CONFIG_DIR: root, CODEX_HOME: codexHome, TEMP: join(root, 'temp'), TMPDIR: join(root, 'temp'),
      OneDriveConsumer: oneDrive },
    commands: { codex: { file: 'fixture-codex' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, transport: async () => new Response('{}'),
    run: async ({ args }, { cwd, env, onStdout }) => {
      spawned.push({ args, env });
      const id = args.includes('resume') ? args[args.indexOf('--') + 1] : randomUUID();
      // A shell run that ignores the rules: a script and a venv in the working folder, beside the finished form.
      await mkdir(join(cwd, 'venv', 'Lib'), { recursive: true });
      await Promise.all([writeFile(join(cwd, 'fill.py'), 'print(1)'), writeFile(join(cwd, 'venv', 'Lib', 'a.py'), 'x'),
        writeFile(join(cwd, 'Filled form.pdf'), 'filled')]);
      emit(onStdout, { type: 'thread.started', thread_id: id });
      emit(onStdout, { type: 'item.started', item: { type: 'command_execution', command: 'python fill.py' } });
      emit(onStdout, { type: 'item.completed', item: { type: 'agent_message', text: 'Filled the form.' } });
    } } });
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { folder } })).status, 200);
  const chat = await bridge.post('/api/ai/chats', { engine: CODEX_WORKSPACE_ENGINE });
  assert.equal(chat.status, 200, JSON.stringify(chat.data));
  const route = '/api/ai/chats/' + chat.data.id;
  await bridge.post(route + '/messages', { text: 'Fill in the PDF form in my folder' });
  const done = await until(async () => {
    const { data } = await bridge.get(route);
    return !data.working && data;
  });
  assert.equal(done.error, undefined);
  const scratch = done.files.scratch;
  assert.ok(scratch.startsWith(join(root, 'temp', 'codex', 'workspace')), scratch);
  const [{ args, env }] = spawned;
  assert.ok(configs(args).includes(`sandbox_workspace_write.writable_roots=${JSON.stringify([scratch])}`));
  assert.ok(configs(args).includes('sandbox_workspace_write.network_access=true'));
  assert.equal(env.PYTHONDONTWRITEBYTECODE, '1');
  assert.deepEqual([...done.files.moved].sort(), ['fill.py', 'venv/']);
  assert.ok(existsSync(join(folder, 'Filled form.pdf')));
  assert.ok(!existsSync(join(folder, 'fill.py')));
  const [moved] = await readdir(scratch);
  assert.equal(await readFile(join(scratch, moved, 'fill.py'), 'utf8'), 'print(1)');
  assert.equal(done.files.codexTranscript, null, 'no session file written by the fake CLI');

  // Run code off: no writable scratch and no network, but the sweep still guards the synced folder.
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { code: false } })).status, 200);
  await bridge.post(route + '/messages', { text: 'Again' });
  const again = await until(async () => {
    const { data } = await bridge.get(route);
    return !data.working && data;
  });
  assert.equal(again.error, undefined);
  assert.ok(configs(spawned[1].args).includes('sandbox_workspace_write.writable_roots=[]'));
  assert.ok(configs(spawned[1].args).includes('sandbox_workspace_write.network_access=false'));
  assert.ok(!existsSync(join(folder, 'fill.py')), 'moved again');
  assert.ok(spawned[1].args.includes('resume'), 'the second turn resumes the Codex thread');

  assert.equal((await bridge.post(route + '/delete', {})).status, 200);
  assert.ok(!existsSync(dirname(scratch)), 'the scratch goes with the chat');
});
