// Claude (workspace) "Run code and skills" (2026-12-15): CLI arguments, the PreToolUse hook, the after-turn sweep,
// the scratch location rules and a fake-CLI run through the bridge. No test starts the real Claude CLI.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, realpath, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { claudeFallbackScratch, claudeScratch, claudeWorkspaceArgs, cloudSynced, engineScratch, findLibreOffice, hookCommand,
  isCodePath, snapshotFolder, sweepNewCode, WORKSPACE_ENGINE, WORKSPACE_HOOK, workspaceOutput,
  workspaceSettings } from '../bridge/ai-workspace.mjs';
import { hookDecision } from '../bridge/workspace-hook.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const value = (args, key) => args[args.indexOf(key) + 1];
const frame = (emit, event) => emit(Buffer.from(JSON.stringify(event) + '\n'));
const sessionId = '26386564-32e5-4f0d-b975-9731b52067a8';

test('Run code and skills is on by default and only an explicit false turns it off', () => {
  assert.equal(workspaceSettings({}, {}).code, true);
  assert.equal(workspaceSettings({ code: false }, {}).code, false);
  assert.equal(workspaceSettings({ code: true }, {}).code, true);
});

test('code-enabled args add the shell and Skill tools, the scratch folder, and the hook only for a synced folder', () => {
  const scratch = 'C:\\Temp\\claude\\workspace\\' + sessionId + '\\scratchpad';
  const synced = claudeWorkspaceArgs({ model: 'sonnet', sessionId, web: true, platform: 'win32',
    code: { scratch, synced: true, hook: hookCommand('C:\\node\\node.exe', 'C:\\bridge\\workspace-hook.mjs') } });
  assert.equal(value(synced, '--tools'), 'Read,Glob,Grep,Write,Edit,Bash,PowerShell,Skill,WebSearch,WebFetch');
  assert.equal(value(synced, '--allowedTools'), value(synced, '--tools'));
  const denied = value(synced, '--disallowedTools').split(',');
  for (const tool of ['Bash', 'PowerShell']) assert.ok(!denied.includes(tool));
  for (const tool of ['NotebookEdit', 'Agent', 'Task', 'mcp__*']) assert.ok(denied.includes(tool));
  assert.ok(synced.includes('--restricted'));
  assert.ok(!synced.includes('--disable-slash-commands'), 'skills load');
  assert.equal(value(synced, '--add-dir'), scratch);
  const settings = JSON.parse(value(synced, '--settings'));
  assert.equal(settings.disableAllHooks, false);
  const [entry] = settings.hooks.PreToolUse;
  assert.equal(entry.matcher, 'Write|Edit|MultiEdit|NotebookEdit');
  assert.equal(entry.hooks[0].command, '"C:/node/node.exe" "C:/bridge/workspace-hook.mjs"');
  const rules = value(synced, '--append-system-prompt');
  assert.ok(rules.includes(scratch) && rules.includes('syncs to a cloud service') && rules.includes('no _build'));
  assert.ok(!rules.includes('never run commands'));
  for (const words of ['python-docx', 'openpyxl', 'python-pptx', 'document skills', 'save them in the working folder']) {
    assert.ok(rules.includes(words), words);
  }
  assert.ok(!rules.includes('LibreOffice'), 'not named when the bridge did not find it');
  const office = claudeWorkspaceArgs({ model: 'sonnet', sessionId, web: false, platform: 'win32',
    code: { scratch, synced: true, hook: 'x', libreOffice: 'C:\\LO\\program\\soffice.exe' } });
  assert.ok(value(office, '--append-system-prompt').includes('LibreOffice is installed at C:\\LO\\program\\soffice.exe'));

  const local = claudeWorkspaceArgs({ model: 'sonnet', sessionId, web: false, platform: 'linux',
    code: { scratch: '/tmp/claude/workspace/x/scratchpad', synced: false, hook: 'unused' } });
  assert.equal(value(local, '--tools'), 'Read,Glob,Grep,Write,Edit,Bash,Skill');
  assert.ok(value(local, '--disallowedTools').split(',').includes('PowerShell'));
  const localSettings = JSON.parse(value(local, '--settings'));
  assert.equal(localSettings.disableAllHooks, true);
  assert.equal(localSettings.hooks, undefined);
  assert.ok(value(local, '--append-system-prompt').includes('_build subfolder'));

  const off = claudeWorkspaceArgs({ model: 'sonnet', sessionId, web: false });
  assert.equal(value(off, '--tools'), 'Read,Glob,Grep,Write,Edit');
  assert.ok(off.includes('--disable-slash-commands') && !off.includes('--add-dir'));
  assert.ok(JSON.parse(value(off, '--settings')).disableAllHooks);
  assert.ok(value(off, '--append-system-prompt').includes('never run commands'));
});

test('code paths: scripts, config and environment folders count; documents do not', () => {
  for (const path of ['fill.py', 'a/b/run.PS1', 'venv', '.venv/Lib/x.txt', 'sub/__pycache__/m.cpython.pyc',
    'node_modules/a/readme.md', 'config.json', 'notes.ipynb', 'pkg.dist-info/RECORD']) assert.ok(isCodePath(path), path);
  for (const path of ['Form.pdf', 'Report.docx', 'Budget.xlsx', 'Deck.pptx', 'data.csv', 'notes.md', 'image.png',
    '_build/out.xlsx', '']) {
    assert.ok(!isCodePath(path), path);
  }
});

test('the hook denies code in the working folder and allows it in scratch and documents anywhere', async t => {
  const root = await realpath(tempDir(t)), folder = join(root, 'Docs'), scratch = join(root, 'scratch');
  await Promise.all([mkdir(folder), mkdir(scratch)]);
  const env = { HUD_WORKSPACE_FOLDER: folder, HUD_WORKSPACE_SCRATCH: scratch };
  const decide = (tool, file, cwd = folder) => hookDecision({ tool_name: tool, cwd,
    tool_input: tool === 'NotebookEdit' ? { notebook_path: file } : { file_path: file } }, env);
  const deny = result => result?.hookSpecificOutput?.permissionDecision === 'deny';
  assert.ok(deny(decide('Write', join(folder, 'fill.py'))));
  assert.ok(deny(decide('Write', 'fill.py')), 'relative to the cwd');
  assert.ok(deny(decide('Edit', join(folder, 'venv', 'pyvenv.cfg'))));
  assert.ok(deny(decide('NotebookEdit', join(folder, 'a.ipynb'))));
  assert.ok(decide('Write', join(folder, 'fill.py')).hookSpecificOutput.permissionDecisionReason.includes(scratch));
  assert.equal(decide('Write', join(scratch, 'fill.py')), null);
  assert.equal(decide('Write', join(folder, 'Filled form.pdf')), null);
  assert.equal(decide('Write', join(folder, 'Report.md')), null);
  assert.ok(deny(hookDecision({ tool_name: 'Write', tool_input: {} }, env)), 'unreadable input is denied');
  assert.equal(hookDecision({ tool_name: 'Write', tool_input: { file_path: join(folder, 'x.py') } }, {}), null,
    'no folder in the environment: not a guarded run');

  // The script itself, as Claude Code runs it: JSON on stdin, the decision on stdout.
  const run = input => spawnSync(process.execPath, [WORKSPACE_HOOK], { input: JSON.stringify(input),
    env: { ...process.env, ...env }, encoding: 'utf8' });
  const denied = run({ tool_name: 'Write', cwd: folder, tool_input: { file_path: join(folder, 'build.py') } });
  assert.equal(denied.status, 0);
  assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, 'deny');
  const allowed = run({ tool_name: 'Write', cwd: folder, tool_input: { file_path: join(scratch, 'build.py') } });
  assert.equal(allowed.status, 0);
  assert.equal(allowed.stdout, '');
});

test('the sweep moves only new code files and folders, and leaves documents and older files', async t => {
  const root = await realpath(tempDir(t)), folder = join(root, 'Docs'), scratch = join(root, 'scratch');
  await Promise.all([mkdir(join(folder, 'old-venv'), { recursive: true }), mkdir(scratch)]);
  await Promise.all([writeFile(join(folder, 'kept.py'), 'old'), writeFile(join(folder, 'Report.docx'), 'old')]);
  const before = await snapshotFolder(folder);
  const startedAt = Date.now();
  await mkdir(join(folder, 'venv', 'Lib'), { recursive: true });
  await mkdir(join(folder, '_build'));
  await Promise.all([writeFile(join(folder, 'fill.py'), 'new'), writeFile(join(folder, 'venv', 'Lib', 'a.py'), 'x'),
    writeFile(join(folder, '_build', 'make.ps1'), 'x'), writeFile(join(folder, 'Filled.pdf'), 'pdf'),
    writeFile(join(folder, 'synced-in.py', ), 'from another PC')]);
  // A sync client keeps a file's own time: an old time means it did not come from this turn.
  const old = new Date(startedAt - 3_600_000);
  await utimes(join(folder, 'synced-in.py'), old, old);
  const moved = await sweepNewCode({ folder, scratch, before, startedAt });
  assert.deepEqual(moved.sort(), ['_build/make.ps1', 'fill.py', 'venv/']);
  for (const left of ['kept.py', 'Report.docx', 'Filled.pdf', 'synced-in.py', '_build', 'old-venv']) {
    assert.ok(existsSync(join(folder, left)), left);
  }
  for (const gone of ['fill.py', 'venv', join('_build', 'make.ps1')]) assert.ok(!existsSync(join(folder, gone)), gone);
  const [target] = await readdir(scratch);
  assert.match(target, /^moved-\d{8}-\d{6}$/);
  assert.equal(await readFile(join(scratch, target, 'venv', 'Lib', 'a.py'), 'utf8'), 'x');
  assert.deepEqual(await sweepNewCode({ folder, scratch, before: { entries: new Map(), truncated: true }, startedAt }), [],
    'a truncated listing moves nothing');
});

test('the scratch is the session\'s own Claude scratchpad, else a session folder in the CLI temp root, never synced', async t => {
  const root = await realpath(tempDir(t)), cwd = join(root, 'Docs'), temp = join(root, 'temp');
  await mkdir(cwd);
  const env = { CLAUDE_CODE_TMPDIR: temp };
  const fallback = claudeFallbackScratch(sessionId, env);
  assert.equal(fallback, join(temp, 'claude', 'workspace', sessionId, 'scratchpad'));
  assert.equal(await claudeScratch({ sessionId, cwd, env }), fallback);
  assert.ok(existsSync(fallback));
  assert.equal(await engineScratch(WORKSPACE_ENGINE, { sessionId, cwd, env }), fallback);
  assert.equal(await engineScratch('codex', { sessionId, cwd, env }), null, 'no workspace scratch for other engines yet');
  const own = join(temp, 'claude', '0123456789abcdef', sessionId, 'scratchpad');
  await mkdir(own, { recursive: true });
  assert.equal(await claudeScratch({ sessionId, cwd, env }), own, 'Claude\'s own scratchpad wins');
  assert.equal(await claudeScratch({ sessionId, cwd: root, env: { CLAUDE_CODE_TMPDIR: join(root, 'inside') } }), null,
    'never inside the working folder');
  assert.equal(await claudeScratch({ sessionId, cwd, env: { CLAUDE_CODE_TMPDIR: join(root, 'OneDrive - Example', 't') } }),
    null, 'never in a synced folder');
  assert.equal(await claudeScratch({ sessionId: '../x', cwd, env }), null);
  assert.ok(cloudSynced('G:\\My Drive\\Forms', {}, 'C:\\Users\\someone', 'win32'));
  assert.ok(cloudSynced('C:\\Users\\someone\\OneDrive\\Docs', {}, 'C:\\Users\\someone', 'win32'));
  assert.ok(cloudSynced('D:\\sync\\Docs', { OneDriveCommercial: 'D:\\sync' }, 'C:\\Users\\someone', 'win32'));
  assert.ok(!cloudSynced('\\\\nas\\share\\Finance', {}, 'C:\\Users\\someone', 'win32'));
  assert.ok(!cloudSynced('C:\\Users\\someone\\AppData\\Local\\Temp\\claude', {}, 'C:\\Users\\someone', 'win32'));
});

test('LibreOffice is found on PATH or in Program Files, and absent means null', async t => {
  const root = await realpath(tempDir(t)), onPath = join(root, 'bin'), programs = join(root, 'Programs');
  await mkdir(onPath);
  await mkdir(join(programs, 'LibreOffice', 'program'), { recursive: true });
  assert.equal(findLibreOffice({ Path: onPath }, 'win32'), null);
  await writeFile(join(programs, 'LibreOffice', 'program', 'soffice.exe'), '');
  assert.equal(findLibreOffice({ ProgramFiles: programs }, 'win32'), join(programs, 'LibreOffice', 'program', 'soffice.exe'));
  await writeFile(join(onPath, 'soffice.exe'), '');
  assert.equal(findLibreOffice({ Path: `C:\\missing;${onPath}`, ProgramFiles: programs }, 'win32'), join(onPath, 'soffice.exe'),
    'PATH first');
  assert.equal(findLibreOffice({}, 'win32'), null);
});

test('status lines name Python runs, other commands and the skill in use', () => {
  const seen = [];
  const output = workspaceOutput(status => seen.push(status));
  frame(output.chunk, { type: 'assistant', message: { content: [
    { type: 'tool_use', id: '1', name: 'Bash', input: { command: 'cd "$S" && python fill.py "Form.pdf"' } },
    { type: 'tool_use', id: '2', name: 'PowerShell', input: { command: '& C:\\venv\\Scripts\\pip.exe install pypdf' } },
    { type: 'tool_use', id: '3', name: 'Bash', input: { command: 'ls -la' } },
    { type: 'tool_use', id: '4', name: 'Skill', input: { skill: 'pdf' } },
    { type: 'tool_use', id: '5', name: 'Bash', input: { command: 'echo pythonic' } },
  ] } });
  assert.deepEqual(seen, [{ kind: 'python' }, { kind: 'python' }, { kind: 'command' }, { kind: 'skill', name: 'pdf' },
    { kind: 'command' }]);
});

// End to end through the bridge with a fake CLI (no real Claude run): a synced working folder gets the hook and the
// sweep; Chat files lists the scratch and what moved; deleting the chat removes the bridge's fallback scratch.
test('a code turn in a synced folder: hook in the args, code moved to scratch, documents kept, scratch removed with the chat', async t => {
  const root = await realpath(tempDir(t)), oneDrive = join(root, 'OneDrive'), folder = join(oneDrive, 'HUD Desk Chat');
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'Blank form.pdf'), 'blank');
  await mkdir(join(root, 'lo'));
  await writeFile(join(root, 'lo', 'soffice.exe'), '');
  const spawned = [];
  const options = { aiOptions: { dir: join(root, 'data'),
    workspaceEnv: { CLAUDE_CONFIG_DIR: root, CLAUDE_CODE_TMPDIR: join(root, 'temp'), OneDriveConsumer: oneDrive,
      Path: join(root, 'lo') },
    commands: { claude: { file: 'fixture-claude' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, transport: async () => new Response('{}'),
    run: async ({ args }, { cwd, env, onStdout }) => {
      const id = value(args, args.includes('--resume') ? '--resume' : '--session-id');
      spawned.push({ args, env, cwd });
      await mkdir(join(root, 'projects', 'fixture'), { recursive: true });
      await writeFile(join(root, 'projects', 'fixture', id + '.jsonl'), '{}\n', { flag: 'a' });
      // What the hook would answer for a Write of a script into the working folder.
      const hook = spawnSync(process.execPath, [WORKSPACE_HOOK], { encoding: 'utf8', env: { ...process.env, ...env },
        input: JSON.stringify({ tool_name: 'Write', cwd, tool_input: { file_path: join(cwd, 'fill.py') } }) });
      spawned.at(-1).hook = JSON.parse(hook.stdout || '{}');
      // A shell run that ignores the rule: a script and a _build folder in the working folder, and the finished form.
      await mkdir(join(cwd, '_build'));
      await Promise.all([writeFile(join(cwd, 'fill.py'), 'print(1)'), writeFile(join(cwd, '_build', 'builder.py'), 'x'),
        writeFile(join(cwd, 'Filled form.pdf'), 'filled'), writeFile(join(cwd, 'Budget.xlsx'), 'xlsx'),
        writeFile(join(cwd, 'Letter.docx'), 'docx')]);
      frame(onStdout, { type: 'assistant', message: { content: [
        { type: 'tool_use', id: 'b1', name: 'Bash', input: { command: 'python fill.py' } }] } });
      frame(onStdout, { type: 'result', session_id: id, result: 'Filled the form.' });
    } } };
  const bridge = await serve(t, options);
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { code: 'yes' } })).status, 400);
  const saved = await bridge.post('/api/ai/settings', { claudeWorkspace: { folder } });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.claudeWorkspace.libreOffice, join(root, 'lo', 'soffice.exe'));
  const chat = await bridge.post('/api/ai/chats', { engine: WORKSPACE_ENGINE });
  const route = '/api/ai/chats/' + chat.data.id;
  await bridge.post(route + '/messages', { text: 'Fill in the PDF form in my folder' });
  const done = await until(async () => {
    const { data } = await bridge.get(route);
    return !data.working && data;
  });
  assert.equal(done.error, undefined);
  const [{ args, env, hook }] = spawned;
  const scratch = done.files.scratch;
  assert.ok(scratch.startsWith(join(root, 'temp', 'claude', 'workspace')));
  assert.equal(value(args, '--add-dir'), scratch);
  assert.ok(value(args, '--tools').split(',').includes('Bash'));
  assert.ok(JSON.parse(value(args, '--settings')).hooks.PreToolUse);
  assert.equal(env.HUD_WORKSPACE_FOLDER, folder);
  assert.equal(env.HUD_WORKSPACE_SCRATCH, scratch);
  assert.equal(hook.hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual([...done.files.moved].sort(), ['_build/builder.py', 'fill.py']);
  for (const kept of ['Blank form.pdf', 'Filled form.pdf', 'Budget.xlsx', 'Letter.docx', '_build']) {
    assert.ok(existsSync(join(folder, kept)), kept);
  }
  assert.ok(value(args, '--append-system-prompt').includes('LibreOffice is installed at ' + join(root, 'lo', 'soffice.exe')));
  assert.ok(!existsSync(join(folder, 'fill.py')));
  const [moved] = await readdir(scratch);
  assert.equal(await readFile(join(scratch, moved, 'fill.py'), 'utf8'), 'print(1)');

  // Turned off: the next turn is document-only again.
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { code: false } })).status, 200);
  await bridge.post(route + '/messages', { text: 'Thanks' });
  await until(async () => !(await bridge.get(route)).data.working);
  assert.ok(!value(spawned[1].args, '--tools').split(',').includes('Bash'));
  assert.ok(spawned[1].args.includes('--disable-slash-commands'));
  assert.equal(spawned[1].env.HUD_WORKSPACE_FOLDER, undefined);

  assert.equal((await bridge.post(route + '/delete', {})).status, 200);
  assert.ok(!existsSync(scratch), 'the fallback scratch goes with the chat');
});

test('a code turn in a local (not synced) folder keeps the scripts, as Claude Code normally does', async t => {
  const root = await realpath(tempDir(t)), folder = join(root, 'Finance', 'Model');
  await mkdir(folder, { recursive: true });
  const spawned = [];
  const bridge = await serve(t, { aiOptions: { dir: join(root, 'data'),
    workspaceEnv: { CLAUDE_CONFIG_DIR: root, CLAUDE_CODE_TMPDIR: join(root, 'temp') },
    commands: { claude: { file: 'fixture-claude' } }, readerConfig: { cloudProxy: false },
    proxyOptions: { routeFile: null }, transport: async () => new Response('{}'),
    run: async ({ args }, { cwd, onStdout }) => {
      const id = value(args, '--session-id');
      spawned.push(args);
      await mkdir(join(root, 'projects', 'fixture'), { recursive: true });
      await writeFile(join(root, 'projects', 'fixture', id + '.jsonl'), '{}\n');
      await mkdir(join(cwd, '_build'));
      await writeFile(join(cwd, '_build', 'builder.py'), 'x');
      frame(onStdout, { type: 'result', session_id: id, result: 'Built.' });
    } } });
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { folder } })).status, 200);
  const chat = await bridge.post('/api/ai/chats', { engine: WORKSPACE_ENGINE });
  const route = '/api/ai/chats/' + chat.data.id;
  await bridge.post(route + '/messages', { text: 'Build the model' });
  const done = await until(async () => {
    const { data } = await bridge.get(route);
    return !data.working && data;
  });
  assert.equal(done.error, undefined);
  assert.ok(value(spawned[0], '--tools').split(',').includes('Bash'));
  assert.equal(JSON.parse(value(spawned[0], '--settings')).hooks, undefined);
  assert.ok(existsSync(join(folder, '_build', 'builder.py')));
  assert.equal(done.files.moved, undefined);
});
