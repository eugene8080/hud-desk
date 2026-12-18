import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { antigravityFrame } from '../bridge/agy-screen.mjs';
import { codingInputReady } from '../bridge/coding-screen.mjs';
import { antigravityBinding, antigravityTranscriptFile, cursorBinding, grokTranscriptFile,
  readAntigravityTranscript, readGrokTranscript, readOpencodeStore } from '../bridge/conversation.mjs';
import { latestCodingMessage } from '../bridge/hud.mjs';
import { reportedPaneConversation } from '../bridge/orca.mjs';
import { progressSummary } from '../bridge/progress.mjs';
import { codingConversation, terminalModel, UNAVAILABLE_CONVERSATION } from '../bridge/reader-text.mjs';

const rule = '─'.repeat(92);
const agyFooter = '? for shortcuts                                                      Gemini 4 Neon · high';
const agy = [
  '> Check the sample.',
  '○ Thought for 38.4s (internal thought)',
  '● Ran (private command)',
  '● Edited 1 file (notes.txt)',
  '● Explored 4 files (private paths)',
  '… 7 more actions (private arguments) …',
  '  The sample is ready.',
  '',
  '  The tests passed.',
];
const composer = [rule, '>', rule, agyFooter];
const plan = [
  '⣷  2/5 steps · Reading file... 10s',
  '  ⎿  ✓ Prepare sample',
  '     ● Check sample',
  '     ○ Finish report',
  '▸ Queued sample (alt+m to send immediately)',
];

test('Antigravity screen keeps public turns and shows compact progress, model and composer state', () => {
  for (const identity of ['antigravity', 'agy']) {
    const idle = [...agy, ...composer, '    ', ''];
    assert.equal(codingConversation(idle, identity), '/ Check the sample.\n> The sample is ready.\n  \n  The tests passed.');
    assert.equal(terminalModel(idle, identity), 'Gemini 4 Neon · high');
    assert.equal(antigravityFrame(idle).inputReady, true);
    const active = [...agy, ...plan, ...composer];
    assert.equal(antigravityFrame(active).busy, true);
    assert.equal(antigravityFrame(active).inputReady, false);
    assert.equal(progressSummary(active, identity), '2/5 steps · Reading file...');
    assert.equal(codingConversation(active, identity), codingConversation(idle, identity));
    assert.equal(progressSummary([agy[1]], identity), 'Thought for 38.4s');
    assert.equal(progressSummary([agy[5]], identity), '7 more actions');
    assert.equal(antigravityFrame([...agy, rule, '> unsent draft', rule, agyFooter]).inputReady, false);
    assert.doesNotMatch(codingConversation([...agy, '> You have 1 orchestration message. Run a command', '  wrapped hint', ...composer], identity), /orchestration|wrapped hint/);
    assert.equal(codingConversation(['> Check the sample.', '', '  The sample is ready.', ...composer], identity),
      '/ Check the sample.\n> The sample is ready.');
  }
});

test('Antigravity transcript requires the exact local Orca session binding and excludes private entries', async t => {
  const home = await mkdtemp(join(tmpdir(), 'coding-agy-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const id = '12345678-1234-4321-abcd-123456789abc';
  const base = join(home, '.gemini', 'antigravity-cli', 'brain');
  const file = join(base, id, '.system_generated', 'logs', 'transcript_full.jsonl');
  await mkdir(dirname(file), { recursive: true });
  const terminal = { tabId: 'tab', leafId: 'pane', incarnationId: 'incarnation', connected: true,
    agentIdentity: 'agy', worktreeId: 'example', executionHostId: 'local' };
  const paneKey = 'tab:pane';
  const session = { terminalPtyIncarnationsByPaneKey: { [paneKey]: terminal.incarnationId },
    sleepingAgentSessionsByPaneKey: { [paneKey]: { paneKey, agent: 'antigravity', worktreeId: 'example',
      origin: 'live', providerSession: { id, transcriptPath: file } } } };
  const binding = antigravityBinding(session, terminal);
  for (const change of [{ incarnationId: 'other' }, { executionHostId: 'paired' }, { orphaned: true }, { worktreeId: 'other' }]) {
    assert.equal(antigravityBinding(session, { ...terminal, ...change }), null);
  }
  const records = [
    { source: 'USER_EXPLICIT', type: 'USER_INPUT', status: 'DONE', content: 'Check the sample.' },
    { source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', model: 'gemini-4-neon-high', thinking: 'internal thought' },
    { source: 'MODEL', type: 'GENERIC', status: 'DONE', content: 'private tool output' },
    { source: 'SYSTEM', type: 'SYSTEM_MESSAGE', status: 'DONE', content: 'private system message' },
    { source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'RUNNING', content: 'incomplete response' },
    { source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', content: 'The sample is ready.' },
  ];
  await writeFile(file, records.map(row => JSON.stringify(row)).join('\n') + '\n{');
  assert.equal(await antigravityTranscriptFile(binding, home), realpathSync.native(file));
  assert.equal(await antigravityTranscriptFile({ ...binding, path: file.replace(id, 'another-session') }, home), null);
  const result = await readAntigravityTranscript(file);
  assert.equal(result.source, 'antigravity-transcript');
  assert.equal(result.model, 'Gemini 4 Neon · high');
  assert.equal(result.messageCount, 2);
  assert.equal(result.text, '/ Check the sample.\n> The sample is ready.');
  const other = join(base, '99887766-1234-4321-abcd-123456789abc');
  await symlink(join(base, id), other, process.platform === 'win32' ? 'junction' : 'dir');
  const redirected = { ...binding, id: basename(other), path: file.replace(id, basename(other)) };
  assert.equal(await antigravityTranscriptFile(redirected, home), null);
});

const openCode = [
  '  ┃', '  ┃  Check the sample.', '  ┃', '     + Thought · 30ms',
  '     → Explored: 1 read', '     The sample is ready.', '     Build · Example Model · 502ms',
  '  ┃', '  ┃', '  ┃', '  ┃  Build · Example Model Ollama (local)',
  '  ╹' + '▀'.repeat(88), '  ~/sample                    shift+tab agents  ctrl+p commands',
];
const pi = [rule, rule, '~/sample (main)', '↑2.4k ↓26 1.8%/131k (auto)                                  sample-model'];
const grok = [
  '     > Check the sample.                           12:51 AM',
  '  ┌' + rule + '┐', '  │ > ' + ' '.repeat(89) + '│',
  '  └─────────────── Grok 4.7 (high) · always-approve ─┘',
];
const openClaude = ['❯ Check the sample.', '⏺ Read(notes.txt)', '⏺ The sample is ready.',
  rule, '❯', rule, 'GPT-5.6 Sol · ctx ~984/272K (<1%) · $0.00   ● high · /effort'];

test('OpenCode, OpenCode 2, Pi, OpenClaude and Grok Build read their observed screen fields', () => {
  for (const identity of ['opencode', 'opencode2']) {
    assert.equal(codingConversation(openCode, identity), '/ Check the sample.\n> The sample is ready.');
    assert.equal(terminalModel(openCode, identity), 'Example Model');
    assert.equal(codingInputReady(openCode, identity), true);
    assert.equal(codingInputReady([...openCode, '   ⬝■■ esc interrupt'], identity), false);
    assert.equal(progressSummary(openCode, identity), 'Reading files');
    const terminal = { tabId: 'tab', leafId: 'pane', connected: true, incarnationId: '1', worktreeId: 'sample', agentIdentity: identity };
    const record = { agent: identity === 'opencode' ? 'opencode2' : 'opencode', worktreeId: 'sample', paneKey: 'tab:pane',
      origin: 'live', providerSession: { id: 'ses_0123456789abcdefghijkl' } };
    assert.equal(cursorBinding({ terminalPtyIncarnationsByPaneKey: { 'tab:pane': '1' },
      sleepingAgentSessionsByPaneKey: { 'tab:pane': record } }, terminal)?.provider, 'opencode');
  }
  assert.equal(codingConversation(pi, 'pi'), '');
  assert.equal(terminalModel(pi, 'pi'), 'Sample-Model');
  assert.equal(codingInputReady(pi, 'pi'), true);
  assert.equal(codingInputReady([rule, 'unsent Pi draft', ...pi.slice(1)], 'pi'), false);
  assert.equal(codingConversation(openClaude, 'openclaude'), '/ Check the sample.\n> The sample is ready.');
  assert.equal(progressSummary(openClaude, 'openclaude'), 'Reading files');
  assert.equal(terminalModel(openClaude, 'openclaude'), 'GPT-5.6 Sol high');
  assert.equal(codingInputReady(openClaude, 'openclaude'), true);
  assert.equal(codingConversation(grok, 'grok'), '/ Check the sample.');
  assert.equal(terminalModel(grok, 'grok'), 'Grok 4.7 (high)');
  assert.equal(codingInputReady(grok, 'grok'), true);
  assert.equal(codingInputReady(grok.slice(0, 1), 'grok'), false);
});

test('known Coding providers omit the unknown-format placeholder even on an empty frame', () => {
  for (const agent of ['claude', 'codex', 'cursor', 'opencode', 'opencode2', 'pi', 'openclaude', 'hermes', 'grok', 'antigravity', 'agy']) {
    assert.equal(codingConversation([], agent), '', agent);
  }
  assert.equal(codingConversation([], 'example-unknown'), '> ' + UNAVAILABLE_CONVERSATION);
  assert.equal(latestCodingMessage('> Real reply.\n> ' + UNAVAILABLE_CONVERSATION, 'terminal-buffer'), 'Real reply.');
});

test('Pi uses only the live matching Orca pane’s public prompt and completed reply when unbound', () => {
  const terminal = { connected: true, worktreeId: 'example', tabId: 'tab', leafId: 'pane',
    agentIdentity: 'pi', incarnationId: 'incarnation', executionHostId: 'local' };
  const agent = { paneKey: 'tab:pane', agentType: 'pi', hasLivePty: true,
    orcaSessionId: '12345678-1234-4321-abcd-123456789abc', state: 'done',
    prompt: 'Check the sample.', lastAssistantMessage: 'The sample is ready.', toolInput: 'private arguments' };
  const worktrees = [{ worktreeId: 'example', agents: [agent] }];
  assert.equal(reportedPaneConversation(worktrees, terminal), '/ Check the sample.\n> The sample is ready.');
  agent.state = 'working';
  assert.equal(reportedPaneConversation(worktrees, terminal), '/ Check the sample.');
  assert.equal(reportedPaneConversation(worktrees, { ...terminal, executionHostId: 'other' }), '');
  assert.equal(reportedPaneConversation(worktrees, { ...terminal, leafId: 'other' }), '');
  agent.hasLivePty = false;
  assert.equal(reportedPaneConversation(worktrees, terminal), '');
});

test('Grok chat history uses the known session ID and excludes synthetic prompts and tool records', async t => {
  const home = await mkdtemp(join(tmpdir(), 'coding-grok-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const id = '23456789-1234-4321-abcd-123456789abc';
  const cwd = join(home, 'Example project');
  const path = join(home, '.grok', 'sessions', encodeURIComponent(cwd), id, 'chat_history.jsonl');
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, [
    { type: 'user', content: [{ type: 'text', text: 'Check the sample.' }] },
    { type: 'user', content: [{ type: 'text', text: 'private continuation' }], synthetic_reason: 'resume' },
    { type: 'assistant', content: '', tool_calls: [{ name: 'example' }] },
    { type: 'reasoning', content: 'internal thought' },
    { type: 'tool_result', content: 'private tool output' },
    { type: 'assistant', content: 'The sample is ready.', model_id: 'grok-4.7', reasoning_effort: 'high' },
  ].map(row => JSON.stringify(row)).join('\n'));
  assert.equal(await grokTranscriptFile({ id, cwd }, home), realpathSync.native(path));
  assert.equal(await grokTranscriptFile({ id, cwd: join(home, 'Other project'), path }, home), null);
  assert.equal(await grokTranscriptFile({ id: 'other', cwd, path }, home), null);
  const result = await readGrokTranscript(path);
  assert.equal(result.source, 'grok-transcript');
  assert.equal(result.text, '/ Check the sample.\n> The sample is ready.');
  assert.equal(result.model, 'Grok-4.7 high');
});

test('OpenCode v1 reads only visible parts for the bound SQLite session', async t => {
  const home = await mkdtemp(join(tmpdir(), 'coding-opencode-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const file = join(home, 'opencode.db');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE session (id TEXT);
    CREATE TABLE message (id TEXT, session_id TEXT, time_created INT, data TEXT);
    CREATE TABLE part (id TEXT, message_id TEXT, session_id TEXT, time_created INT, data TEXT);
    INSERT INTO session VALUES ('ses_example');
    INSERT INTO message VALUES ('m1', 'ses_example', 1, '{"role":"user"}'),
      ('m2', 'ses_example', 2, '{"role":"assistant","modelID":"sample-model"}');
    INSERT INTO part VALUES ('p1', 'm1', 'ses_example', 2, '{"type":"text","text":"Check the sample."}'),
      ('p2', 'm1', 'ses_example', 1, '{"type":"text","text":"system context","synthetic":true}'),
      ('p3', 'm2', 'ses_example', 1, '{"type":"reasoning","text":"internal thought"}'),
      ('p4', 'm2', 'ses_example', 2, '{"type":"text","text":"The sample is ready."}'),
      ('p5', 'm2', 'ses_other', 3, '{"type":"text","text":"other session"}');`);
  db.close();
  const result = await readOpencodeStore({ id: 'ses_example' }, file);
  assert.equal(result.text, '/ Check the sample.\n> The sample is ready.');
  assert.equal(result.model, 'Sample-Model');
  assert.equal(await readOpencodeStore({ id: 'ses_other' }, file), null);
});
