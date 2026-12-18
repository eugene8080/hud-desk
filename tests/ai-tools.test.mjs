// One Claude and one Codex with tool switches (2026-12-18, Eugene: "keep the (workspace) ones and remove the ones
// without workspace and have toggles to turn off the tools"), Ask AI page items and the hidden empty chats
// (bridge/ai-chat.mjs). Provider fakes only: no CLI runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ENGINE_IDS, ENGINE_NAMES } from '../bridge/ai-engines.mjs';
import { effectiveTools, LEGACY_ENGINE, PLAIN_RUNNER, toolPatch } from '../bridge/ai-workspace.mjs';
import { serve, tempDir, until } from './reader-helpers.mjs';

const date = Date.parse('2026-12-18T09:00:00Z');
const idPath = id => '/api/ai/chats/' + id;

// A bridge whose provider lists the two workspace engines and records every turn.
async function bridgeWith(t, { records = {}, settings = null } = {}) {
  const root = await realpath(tempDir(t)), dir = join(root, 'data'), folder = join(root, 'Docs');
  await mkdir(join(dir, 'chats'), { recursive: true });
  await mkdir(folder, { recursive: true });
  if (settings) await writeFile(join(dir, 'settings.json'), JSON.stringify(settings));
  for (const [id, record] of Object.entries(records)) await writeFile(join(dir, 'chats', id + '.json'), JSON.stringify({ id, ...record }));
  const turns = [];
  let tick = date;
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, now: () => ++tick,
    workspaceEnv: { CODEX_HOME: join(root, 'codex'), CLAUDE_CONFIG_DIR: join(root, 'claude'), TEMP: join(root, 'tmp'), TMPDIR: join(root, 'tmp') },
    context: async () => ({ title: 'Fixture source', text: 'Fixture source text' }),
    provider: {
      engines: async () => [
        { id: 'claude-workspace', model: 'sonnet', models: ['sonnet', 'opus', 'haiku'], available: true },
        { id: 'codex-workspace', model: 'auto', models: ['auto', 'fixture-codex'], available: true },
        { id: 'local', model: 'fixture-local', models: ['fixture-local'], available: true },
      ],
      answer: async turn => { turns.push(turn); return turn.workspace ? { content: 'Answer', threadId: 'fixture-thread' } : 'Answer'; },
    } } });
  return { bridge, turns, dir, folder };
}
async function ask(bridge, id, text = 'Fixture question') {
  assert.equal((await bridge.post(idPath(id) + '/messages', { text })).status, 200);
  return until(async () => { const { data } = await bridge.get(idPath(id)); return !data.working && data; });
}

test('the engine list has one Claude and one Codex, named plainly; the plain ids stay runners', () => {
  assert.deepEqual(ENGINE_IDS.filter(id => /claude|codex/.test(id)), ['claude-workspace', 'codex-workspace']);
  assert.equal(ENGINE_NAMES['claude-workspace'], 'Claude');
  assert.equal(ENGINE_NAMES['codex-workspace'], 'Codex');
  assert.deepEqual(LEGACY_ENGINE, { claude: 'claude-workspace', codex: 'codex-workspace' });
  assert.deepEqual(PLAIN_RUNNER, { 'claude-workspace': 'claude', 'codex-workspace': 'codex' });
  assert.deepEqual(effectiveTools({ files: false, code: true, web: true }), { files: false, code: false, web: true }, 'code needs files');
  assert.deepEqual(toolPatch({ files: true }), { files: true });
  for (const bad of [null, {}, { files: 'yes' }, { shell: true }, []]) assert.equal(toolPatch(bad), null);
});

test('migration: old plain Claude and Codex chats move with Files and Run code off and web as it was', async t => {
  const claudeId = '11111111-1111-4111-8111-111111111111', codexId = '22222222-2222-4222-8222-222222222222';
  const workspaceId = '33333333-3333-4333-8333-333333333333';
  const history = [{ role: 'user', content: 'Q' }, { role: 'assistant', content: 'A' }];
  const { bridge, turns, folder } = await bridgeWith(t, {
    settings: { webSearch: { codex: false } },
    records: {
      [claudeId]: { engine: 'claude', model: 'opus', item: null, title: 'Old Claude', history, updatedAt: date, repliedAt: date },
      [codexId]: { engine: 'codex', model: 'fixture-codex', item: null, title: 'Old Codex', history, updatedAt: date - 1, repliedAt: date - 1 },
      [workspaceId]: { engine: 'claude-workspace', model: 'sonnet', item: null, title: 'Workspace', history, updatedAt: date - 2, repliedAt: date - 2 },
    } });
  const claude = (await bridge.get(idPath(claudeId))).data;
  assert.deepEqual([claude.engine, claude.tools, claude.toolsOwn, claude.history[1].engine], ['claude-workspace', { files: false, code: false, web: true }, true, 'claude'],
    'its earlier answer keeps the plain engine that wrote it');
  const codex = (await bridge.get(idPath(codexId))).data;
  assert.deepEqual([codex.engine, codex.tools], ['codex-workspace', { files: false, code: false, web: false }], 'Codex web was off');
  // A workspace chat keeps following Settings (no own tools): Files on, code on by default, web on.
  const workspace = (await bridge.get(idPath(workspaceId))).data;
  assert.deepEqual([workspace.tools, workspace.toolsOwn], [{ files: true, code: true, web: true }, undefined]);
  // A migrated chat's turn runs the plain runner with its whole history (stateless), no workspace.
  await ask(bridge, claudeId);
  assert.deepEqual([turns[0].id, turns[0].model, turns[0].webEnabled, turns[0].workspace, turns[0].history.length], ['claude', 'opus', true, undefined, 3]);
  const after = (await bridge.get(idPath(claudeId))).data;
  assert.deepEqual([after.engine, after.history.at(-1).engine], ['claude-workspace', 'claude-workspace'], 'the new answer is labelled Claude');
  // Files on for this chat: the next turn is the workspace run in the working folder.
  assert.equal((await bridge.post('/api/ai/settings', { claudeWorkspace: { folder } })).status, 200);
  const switched = await bridge.post(idPath(codexId) + '/tools', { files: true, code: true });
  assert.deepEqual(switched.data.tools, { files: true, code: true, web: false });
  await ask(bridge, codexId);
  const turn = turns.at(-1);
  assert.deepEqual([turn.id, turn.webEnabled, turn.workspace?.folder], ['codex-workspace', false, folder]);
  assert.ok(turn.workspace.code?.scratch, 'Run code on: the engine scratch');
  assert.equal(turn.workspace.handoff !== undefined, true, 'a new session in a chat with answers gets the earlier turns');
  // Run code off for this chat: no scratch for code.
  await bridge.post(idPath(codexId) + '/tools', { code: false });
  await ask(bridge, codexId);
  assert.equal(turns.at(-1).workspace.code, undefined);
  // The route refuses anything but the three switches, and engines without tools.
  for (const bad of [{}, { files: 1 }, { shell: true }]) assert.equal((await bridge.post(idPath(codexId) + '/tools', bad)).status, 400);
  const local = (await bridge.post('/api/ai/chats', { engine: 'local' })).data;
  assert.equal((await bridge.post(idPath(local.id) + '/tools', { files: true })).status, 409);
  assert.equal(local.tools, undefined);
});

test('an old app or saved default naming plain Claude or Codex gets the workspace engine with tools off', async t => {
  const { bridge, turns, dir } = await bridgeWith(t, { settings: { claude: 'haiku', webSearch: { claude: false } } });
  const created = (await bridge.post('/api/ai/chats', { engine: 'claude' })).data;
  assert.deepEqual([created.engine, created.model, created.tools, created.toolsOwn], ['claude-workspace', 'haiku', { files: false, code: false, web: false }, true],
    'the plain engine\'s own preset model and web switch');
  await ask(bridge, created.id);
  assert.equal(turns.at(-1).id, 'claude');
  // Switching an existing chat to the old id does the same.
  const workspace = (await bridge.post('/api/ai/chats', { engine: 'codex-workspace' })).data;
  const moved = (await bridge.post(idPath(workspace.id) + '/engine', { engine: 'claude', model: 'opus' })).data;
  assert.deepEqual([moved.engine, moved.model, moved.tools], ['claude-workspace', 'opus', { files: false, code: false, web: false }]);
  // A new chat on the workspace engine follows Settings; Settings tools change the defaults per engine.
  const fresh = (await bridge.post('/api/ai/chats', { engine: 'claude-workspace' })).data;
  assert.deepEqual([fresh.tools, fresh.toolsOwn], [{ files: true, code: true, web: true }, undefined]);
  const saved = (await bridge.post('/api/ai/settings', { tools: { 'claude-workspace': { files: false } } })).data;
  assert.deepEqual(saved.engines.find(row => row.id === 'claude-workspace').tools, { files: false, code: true, web: true }, 'as saved; a turn runs code off');
  assert.deepEqual((await bridge.get(idPath(fresh.id))).data.tools, { files: false, code: false, web: true });
  // Explicit tools at creation.
  const own = (await bridge.post('/api/ai/chats', { engine: 'codex-workspace', tools: { web: false } })).data;
  assert.deepEqual([own.tools, own.toolsOwn], [{ files: true, code: true, web: false }, true]);
  for (const bad of [{ tools: { 'claude-workspace': { web: true } } }, { tools: { local: { files: true } } }, { tools: { 'codex-workspace': {} } }]) {
    assert.equal((await bridge.post('/api/ai/settings', bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await bridge.post('/api/ai/chats', { engine: 'local', tools: { files: true } })).status, 400);
  // An older app's plain-id settings patch reaches the workspace engine.
  const legacyPatch = (await bridge.post('/api/ai/settings', { models: { codex: 'fixture-codex' }, webSearch: { codex: false } })).data;
  assert.equal(legacyPatch.engines.find(row => row.id === 'codex-workspace').webEnabled, false);
  const stored = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'));
  assert.deepEqual([stored['codex-workspace'], stored.codex, stored.webSearch['codex-workspace']], ['fixture-codex', undefined, false]);
});

test('a chat with no question is not listed, counted or searched; it is still on disk and opens by id', async t => {
  const { bridge, dir } = await bridgeWith(t);
  const empty = (await bridge.post('/api/ai/chats', { engine: 'local' })).data;
  const asked = (await bridge.post('/api/ai/chats', { engine: 'local' })).data;
  await ask(bridge, asked.id, 'Fixture search word');
  const list = (await bridge.get('/api/ai/chats')).data;
  assert.deepEqual([list.items.map(row => row.id), list.total], [[asked.id], 1]);
  assert.deepEqual((await bridge.get('/api/ai/search?q=Fixture')).data.items.map(row => row.id), [asked.id]);
  assert.equal((await bridge.get(idPath(empty.id))).status, 200);
  assert.ok(JSON.parse(await readFile(join(dir, 'chats', empty.id + '.json'), 'utf8')).id, 'kept on disk');
  // A first turn that failed is listed (it has a reason to show).
});

test('Ask AI page items keep their text as the source of every turn and validate their id', async t => {
  const { bridge, turns } = await bridgeWith(t);
  const source = 'Messaging chat list as shown on the glasses:\n- Project Alder · Signal · 3 unread';
  const chat = (await bridge.post('/api/ai/chats', { engine: 'local', item: { kind: 'page', id: 'messaging' }, title: 'Messaging', source })).data;
  assert.deepEqual([chat.item, chat.title, chat.pageText], [{ kind: 'page', id: 'messaging' }, 'Messaging', undefined], 'the text is not sent back');
  await ask(bridge, chat.id, 'Which chats need an answer?');
  assert.equal(turns.at(-1).source, source);
  const company = (await bridge.post('/api/ai/chats', { engine: 'local', item: { kind: 'page', id: 'markets:ABC' }, title: 'ABC', source: '[Quote]\nLast 1' })).data;
  const filtered = (await bridge.get('/api/ai/chats?' + new URLSearchParams({ item: JSON.stringify({ kind: 'page', id: 'markets:ABC' }) }))).data;
  assert.equal(filtered.total, 0, 'listed after its first question');
  await ask(bridge, company.id);
  assert.deepEqual((await bridge.get('/api/ai/chats?' + new URLSearchParams({ item: JSON.stringify({ kind: 'page', id: 'markets:ABC' }) }))).data.items.map(row => row.id), [company.id]);
  for (const bad of [
    { engine: 'local', item: { kind: 'page', id: 'settings' }, source: 'x' },
    { engine: 'local', item: { kind: 'page', id: 'messaging' } },
    { engine: 'local', item: { kind: 'page', id: 'messaging' }, source: 'x'.repeat(24_001) },
    { engine: 'local', item: null, source: 'not a page' },
  ]) assert.equal((await bridge.post('/api/ai/chats', bad)).status, 400, JSON.stringify(bad).slice(0, 80));
  const caps = (await bridge.get('/api/capabilities')).data;
  assert.deepEqual([caps.aiPage, caps.aiTools], [true, true]);
});
