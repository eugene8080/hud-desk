import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, appendFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { transcriptBinding, readTranscript, readTranscriptImageFile, visibleMessage, visibleClaudeMessage,
  opencodeMessages, piMessages, cursorMessages } from '../bridge/conversation.mjs';
import { brief, brokenLines, code, numbered, verse, wrapWords } from './fixtures/coding-reflow.mjs';

const binding = { id: '01a187f8-bcde-7550-9ff0-f9ecc8c16ede', cwd: 'D:/dev/example', path: 'example.jsonl' };
const terminal = { tabId: 'tab', leafId: 'leaf', incarnationId: 'incarnation', worktreeId: 'workspace', worktreePath: binding.cwd, connected: true, agentIdentity: 'codex', executionHostId: 'local' };
const session = { terminalPtyIncarnationsByPaneKey: { 'tab:leaf': 'incarnation' }, sleepingAgentSessionsByPaneKey: {
  'tab:leaf': { paneKey: 'tab:leaf', worktreeId: 'workspace', agent: 'codex', origin: 'live', providerSession: { ...binding, transcriptPath: binding.path } },
} };
const message = (role, text, phase) => ({ type: 'response_item', payload: { type: 'message', role, phase, content: [{ type: 'input_text', text }] } });

test('history requires exact pane, incarnation, provider and workspace association', () => {
  assert.equal(transcriptBinding(session, terminal).id, binding.id);
  for (const change of [{ incarnationId: 'new' }, { leafId: 'other' }, { agentIdentity: 'claude' }, { connected: false }, { worktreePath: 'D:/other' }, { executionHostId: 'remote' }]) {
    assert.equal(transcriptBinding(session, { ...terminal, ...change }), null);
  }
});

test('reader extracts conversation text without instructions, tools or internal reasoning', () => {
  assert.equal(visibleMessage(message('assistant', 'Private reasoning', 'analysis')), null);
  assert.equal(visibleMessage(message('developer', 'Instructions')), null);
  assert.equal(visibleMessage(message('user', '# AGENTS.md instructions for example')), null);
  assert.equal(visibleMessage({ type: 'response_item', payload: { type: 'function_call_output', output: 'Secret tool output' } }), null);
  assert.equal(visibleMessage(message('assistant', 'Visible answer', 'final_answer')).text, 'Visible answer');
});

test('Coding transcript providers rejoin only user prose', () => {
  const wrapped = wrapWords(brief, 118).join('\n');
  assert.ok(brokenLines(wrapped) > 0);
  const structure = [
    numbered.join('\n'), code.join('\n'), verse.join('\n'),
    '    ' + wrapped.replaceAll('\n', '\n    '), '> ' + wrapped.replaceAll('\n', '\n> '),
    [wrapped.split('\n')[0] + '  ', ...verse].join('\n'),
    [wrapped.split('\n')[0] + '\\', ...verse].join('\n'),
    [wrapped.split('\n')[0], 'heading', '======='].join('\n'),
    '| Report | Notes |\n| --- | --- |\n| Summary | Example |',
    'A deliberately short line\n' + wrapped,
  ].join('\n\n');
  const input = wrapped + '\n\n' + structure;
  const expected = brief + '\n\n' + structure.replace('A deliberately short line\n' + wrapped,
    'A deliberately short line\n' + brief);
  const claude = (role, content) => visibleClaudeMessage({ type: role, message: { role, content } }).text;
  const opencode = (role, text) => opencodeMessages([{ type: role, data: JSON.stringify(role === 'user' ?
    { text } : { content: [{ type: 'text', text }] }) }]).messages[0].text;
  const pi = (role, content) => piMessages([{ type: 'message', id: 'entry', message: { role, content } }]).messages[0].text;
  const cursor = (role, text) => {
    const root = Buffer.from([0x0a, 0x20, ...Array(32).fill(1)]);
    const content = [{ type: 'text', text: role === 'user' ? '<user_query>' + text + '</user_query>' : text }];
    const blob = Buffer.from(JSON.stringify({ role, content }));
    return cursorMessages({ latestRootBlobId: 'root' }, id => id === 'root' ? root : blob)[0].text;
  };
  const codex = (role, text) => visibleMessage(message(role, text, 'final_answer')).text;
  for (const read of [claude, codex, opencode, pi, cursor]) {
    const reflowed = read('user', input);
    assert.equal(reflowed, expected);
    assert.equal(brokenLines(reflowed.split('\n\n')[0]), 0);
    assert.equal(read('assistant', input), input);
  }
});

test('reflow keeps pasted images on their original numbered rows', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'orca-reflow-images-'));
  const path = join(dir, 'session.jsonl');
  try {
    const prompt = message('user', wrapWords(brief, 118).join('\n'));
    const images = [Buffer.from('synthetic first image'), Buffer.from('synthetic second image')];
    for (const image of images) prompt.payload.content.push({
      type: 'input_image', image_url: 'data:image/png;base64,' + image.toString('base64'),
    });
    const records = [{ type: 'session_meta', payload: { id: binding.id, cwd: binding.cwd } },
      prompt, message('assistant', 'Checked.', 'final_answer')];
    await writeFile(path, records.map(r => JSON.stringify(r)).join('\n') + '\n');
    const { text } = await readTranscript(path, binding);
    assert.equal(text, '/ ' + brief + '\n  [Image 1]\n  [Image 2]\n> Checked.');
    for (const [i, image] of images.entries()) assert.deepEqual(await readTranscriptImageFile(path, binding, i + 1), image);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('saved history survives compaction, incremental partial writes and concurrent reads', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'orca-history-test-'));
  const path = join(dir, 'session.jsonl');
  try {
    const records = [{ type: 'session_meta', payload: { id: binding.id, cwd: binding.cwd } }, message('user', 'Old question'), message('assistant', 'Old answer', 'final_answer'), { type: 'compacted', payload: { message: 'Internal summary', replacement_history: [message('user', 'Old question')] } }];
    await writeFile(path, records.map(r => JSON.stringify(r)).join('\n') + '\n');
    const initial = await readTranscript(path, binding);
    assert.equal(initial.messageCount, 2);
    assert.equal(initial.text, '/ Old question\n> Old answer');
    const next = JSON.stringify(message('user', 'New question'));
    await appendFile(path, next.slice(0, 30));
    assert.equal((await readTranscript(path, binding)).messageCount, 2);
    await appendFile(path, next.slice(30) + '\n');
    const results = await Promise.all([readTranscript(path, binding), readTranscript(path, binding)]);
    assert.ok(results.every(r => r.messageCount === 3 && r.text.endsWith('New question')));
    await assert.rejects(readTranscript(path, { ...binding, id: 'wrong' }), /identity/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test('Claude saved history requires the same exact live pane association', () => {
  const claude = structuredClone(session);
  claude.sleepingAgentSessionsByPaneKey['tab:leaf'].agent = 'claude';
  assert.equal(transcriptBinding(claude, { ...terminal, agentIdentity: 'claude' }).provider, 'claude');
  assert.equal(transcriptBinding(claude, terminal), null);
  assert.equal(transcriptBinding(claude, { ...terminal, agentIdentity: 'claude', incarnationId: 'replaced' }), null);
});

test('Claude saved chat remains available during tools and excludes internal blocks', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'orca-claude-history-'));
  const path = join(dir, 'session.jsonl');
  const b = { ...binding, provider: 'claude' };
  const row = (type, content, uuid, extra = {}) => ({ type, sessionId: b.id, cwd: b.cwd, uuid, message: { role: type, content }, ...extra });
  try {
    const records = [row('user', 'Original question', 'u1'),
      row('assistant', [{ type: 'thinking', thinking: 'Private' }, { type: 'text', text: 'Earlier reply' }], 'a1'),
      row('assistant', [{ type: 'tool_use', name: 'Read', input: {} }], 'a2'),
      row('user', [{ type: 'tool_result', content: 'Private tool output' }], 'u2'),
      row('user', 'Internal reminder', 'u3', { isMeta: true }),
      row('assistant', [{ type: 'text', text: 'Child agent' }], 'a3', { isSidechain: true })];
    await writeFile(path, records.map(r => JSON.stringify(r)).join('\n') + '\n');
    const first = await readTranscript(path, b);
    assert.equal(first.source, 'claude-transcript');
    assert.equal(first.text, '/ Original question\n> Earlier reply');
    assert.equal(first.messageCount, 2);
    const next = JSON.stringify(row('assistant', [{ type: 'text', text: 'Final reply' }], 'a4', { cwd: 'D:/dev/example/subfolder' }));
    await appendFile(path, next.slice(0, 20));
    assert.equal((await readTranscript(path, b)).text, first.text);
    await appendFile(path, next.slice(20) + '\n' + next + '\n');
    assert.equal((await readTranscript(path, b)).text, first.text + '\n> Final reply');
    await assert.rejects(readTranscript(path, { ...b, cwd: 'D:/wrong' }), /identity/);
    assert.equal(visibleClaudeMessage(row('user', '<task-notification>worker</task-notification>', 'u4')), null);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
