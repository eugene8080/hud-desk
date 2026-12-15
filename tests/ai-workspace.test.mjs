import assert from 'node:assert/strict';
import { mkdir, realpath, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { claudeWorkspaceArgs, newestWorkspaceFiles, workingFolder, workspaceOutput, workspaceSettings,
  WORKSPACE_ENGINE } from '../bridge/ai-workspace.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const settings = '/api/ai/settings';
const value = (args, key) => args[args.indexOf(key) + 1];
const frame = (emit, event) => emit(Buffer.from(JSON.stringify(event) + '\n'));

test('workspace CLI uses restricted mode and exposes only the requested file and web tools', () => {
  const sessionId = '26386564-32e5-4f0d-b975-9731b52067a8';
  const first = claudeWorkspaceArgs({ model: 'sonnet', sessionId, web: true });
  assert.ok(first.includes('--restricted'));
  assert.ok(first.includes('--strict-mcp-config'));
  assert.equal(value(first, '--session-id'), sessionId);
  assert.equal(value(first, '--permission-mode'), 'dontAsk');
  assert.equal(value(first, '--permission-prompts'), 'none');
  assert.equal(value(first, '--tools'), 'Read,Glob,Grep,Write,Edit,WebSearch,WebFetch');
  assert.equal(value(first, '--allowedTools'), value(first, '--tools'));
  for (const tool of ['Bash', 'PowerShell', 'NotebookEdit', 'Agent', 'mcp__*']) {
    assert.ok(value(first, '--disallowedTools').split(',').includes(tool));
  }
  assert.ok(JSON.parse(value(first, '--settings')).disableClaudeAiConnectors);
  for (const forbidden of ['--safe-mode', '--no-session-persistence', '--add-dir', '--dangerously-skip-permissions']) {
    assert.ok(!first.includes(forbidden));
  }
  const next = claudeWorkspaceArgs({ model: 'sonnet', sessionId, resume: true, connectors: true, web: false });
  assert.equal(value(next, '--resume'), sessionId);
  assert.equal(value(next, '--tools'), 'Read,Glob,Grep,Write,Edit');
  assert.equal(value(next, '--permission-prompt-tool'), 'stdio');
  assert.ok(!next.includes('--strict-mcp-config'));
  assert.equal(JSON.parse(value(next, '--settings')).disableClaudeAiConnectors, false);
});

test('the connector permission channel only approves MCP tool requests when opted in', () => {
  for (const enabled of [true, false]) {
    const send = [];
    const handle = workspaceOutput(undefined, enabled);
    for (const tool of ['mcp__fixture__query', 'mcp__gmail__send_draft', 'mcp__fixture__sendEmail', 'PowerShell', 'Bash', 'NotebookEdit', 'Write']) {
      frame(chunk => handle.chunk(chunk, line => send.push(JSON.parse(line))), { type: 'control_request', request_id: tool,
        request: { subtype: 'can_use_tool', tool_name: tool, input: { fixture: true } } });
    }
    assert.deepEqual(send.map(x => x.response.response.behavior), enabled ? ['allow', 'deny', 'deny', 'deny', 'deny', 'deny', 'deny'] : []);
  }
});

test('workspace file listings ignore escapes, other directories, and links outside the folder', async t => {
  const dir = tempDir(t), folder = join(dir, 'one'), sibling = join(dir, 'one-other');
  await Promise.all([mkdir(folder), mkdir(sibling)]);
  const outside = join(sibling, 'outside.md');
  await Promise.all([writeFile(outside, ''), writeFile(join(folder, 'inside.md'), '')]);
  await symlink(sibling, join(folder, 'link'), 'junction');
  const cwd = await realpath(folder);
  assert.deepEqual(await newestWorkspaceFiles(cwd, ['inside.md', outside, '../one-other/outside.md', 'link/outside.md', '.']), ['inside.md']);
  assert.equal(await workingFolder('relative/path'), null);
  assert.equal(await workingFolder(outside), null);
  assert.equal(workspaceSettings({}, { OneDriveConsumer: dir }).folder, join(dir, 'Documents Personal', 'HUD Desk Chat'));
});

test('a workspace chat resumes one saved session after a bridge restart and exposes paths and names', async t => {
  const root = tempDir(t), folder = await realpath(root), project = join(root, 'projects', 'fixture');
  await mkdir(project, { recursive: true });
  const spawned = [];
  const options = { aiOptions: { dir: join(root, 'data'), workspaceEnv: { CLAUDE_CONFIG_DIR: root, CLAUDE_CODE_TMPDIR: join(root, 'tmp') },
    commands: { claude: { file: 'fixture-claude' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, transport: async () => new Response('{}'),
    run: async ({ args }, { cwd, input, onStdout }) => {
      const resume = args.includes('--resume');
      const id = value(args, resume ? '--resume' : '--session-id');
      spawned.push({ id, resume, input, cwd, args });
      const path = join(project, id + '.jsonl');
      await writeFile(path, '{}\n', { flag: resume ? 'a' : 'wx' });
      if (!resume) {
        await writeFile(join(cwd, 'Note.md'), 'fixture');
        frame(onStdout, { type: 'assistant', message: { content: [
          { type: 'tool_use', id: 'write-1', name: 'Write', input: { file_path: 'Note.md' } },
          { type: 'tool_use', id: 'write-2', name: 'Write', input: { file_path: '../denied.md' } },
        ] } });
        frame(onStdout, { type: 'user', message: { content: [
          { type: 'tool_result', tool_use_id: 'write-1' },
          { type: 'tool_result', tool_use_id: 'write-2', is_error: true },
        ] } });
      }
      frame(onStdout, { type: 'result', session_id: id, result: 'Fixture answer' });
    } } };
  const bridge = await serve(t, options);
  assert.deepEqual((await bridge.get(settings)).data.claudeWorkspace, { folder: null, connectors: false, code: true, libreOffice: null });
  assert.equal((await bridge.post(settings, { claudeWorkspace: { folder: 'relative' } })).status, 400);
  assert.equal((await bridge.post(settings, { claudeWorkspace: { connectors: 'true' } })).status, 400);
  assert.equal((await bridge.post(settings, { claudeWorkspace: { folder } })).status, 200);
  const init = await bridge.post('/api/ai/chats', { engine: WORKSPACE_ENGINE });
  assert.equal(init.status, 200);
  const route = '/api/ai/chats/' + init.data.id;
  await bridge.post(route + '/messages', { text: 'First question' });
  const first = await until(async () => {
    const { data } = await bridge.get(route);
    return !data.working && data;
  });
  assert.equal(first.error, undefined);
  assert.equal(first.files.folder, folder);
  assert.equal(first.files.transcript, project);
  assert.equal(dirname(first.files.record), join(root, 'data', 'chats'));
  assert.deepEqual(first.files.recent, ['Note.md']);
  assert.ok(spawned[0].args.includes('--strict-mcp-config'));
  const reopened = await serve(t, options);
  await reopened.post(route + '/messages', { text: 'Follow-up' });
  const last = await until(async () => {
    const { data } = await reopened.get(route);
    return !data.working && data;
  });
  assert.equal(last.error, undefined);
  assert.equal(last.history.length, 4);
  assert.equal(spawned[1].id, spawned[0].id);
  assert.equal(spawned[1].resume, true);
  assert.equal(spawned[1].cwd, folder);
  assert.deepEqual(JSON.parse(spawned[1].input), [{ role: 'user', content: 'Follow-up' }]);
  assert.deepEqual(last.files.recent, ['Note.md']);
});
