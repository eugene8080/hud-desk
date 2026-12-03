// The '/' picker's command list and the keyboard's draft typing (2026-12-03): app/src/slash.ts and
// app/src/draft-keys.ts (pure helpers), bridge/slash-commands.mjs on fixture folders (invented commands, skills and
// prompts in a temporary folder; never the PC's own), and the bridge route GET /api/commands. Nothing here starts an
// agent or sends to a session. The controller side (keys, glasses list, send) is in tests/ui.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { once } from 'node:events';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const load = name => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports });
  return exports;
};
const slash = load('slash.ts');
const keys = load('draft-keys.ts');
// Before the bridge loads (it resolves the Orca CLI once): no test here reaches the PC's real Orca.
process.env.ORCA_BIN = join(tmpdir(), 'hud-desk-missing-orca.exe');
const { BUILTIN, frontMatter, listSlashCommands, MAX_DESCRIPTION, slashCommandCache, terminalFolder } = await import('../bridge/slash-commands.mjs');
const { createBridge } = await import('../bridge/server.mjs');
// Plain arrays and objects from the vm realm, for deepEqual.
const plain = value => JSON.parse(JSON.stringify(value));

test('draft typing: which keys type, and the text after each, once at the caret', () => {
  for (const key of ['a', 'Z', '7', ' ', '/', 'é', '🙂']) assert.deepEqual(plain(keys.draftEdit({ key })), { insert: key }, key);
  assert.deepEqual(plain(keys.draftEdit({ key: 'Backspace' })), { erase: 'back' });
  assert.deepEqual(plain(keys.draftEdit({ key: 'Delete' })), { erase: 'forward' });
  for (const ev of [{ key: 'Enter' }, { key: 'Escape' }, { key: 'Tab' }, { key: 'ArrowUp' }, { key: 'Shift' }, { key: 'F3' }, { key: 'Unidentified' },
    { key: 'Process' }, { key: 'Dead' }, { key: 'a', ctrlKey: true }, { key: 'a', metaKey: true }, { key: 'a', isComposing: true }, { key: '' }, {}]) {
    assert.equal(keys.draftEdit(ev), null, JSON.stringify(ev));
  }
  // AltGr layouts type characters with Alt held.
  assert.deepEqual(plain(keys.draftEdit({ key: '@', altKey: true })), { insert: '@' });
  const edit = (value, start, end, e, max) => plain(keys.applyDraftEdit(value, start, end, e, max));
  assert.deepEqual(edit('Hi', 2, 2, { insert: '!' }), { value: 'Hi!', caret: 3 });
  assert.deepEqual(edit('Hlo', 1, 1, { insert: 'el' }), { value: 'Hello', caret: 3 });
  assert.deepEqual(edit('Hello', 1, 4, { insert: 'a' }), { value: 'Hao', caret: 2 }, 'replaces the selection');
  assert.deepEqual(edit('Hi', 2, 2, { erase: 'back' }), { value: 'H', caret: 1 });
  assert.deepEqual(edit('Hi🙂', 4, 4, { erase: 'back' }), { value: 'Hi', caret: 2 }, 'a whole emoji');
  assert.deepEqual(edit('🙂Hi', 0, 0, { erase: 'forward' }), { value: 'Hi', caret: 0 });
  assert.deepEqual(edit('Hello', 1, 3, { erase: 'back' }), { value: 'Hlo', caret: 1 });
  assert.equal(keys.applyDraftEdit('', 0, 0, { erase: 'back' }), null, 'nothing before the caret');
  assert.equal(keys.applyDraftEdit('Hi', 2, 2, { erase: 'forward' }), null);
  assert.equal(keys.applyDraftEdit('abc', 3, 3, { insert: 'd' }, 3), null, 'maxlength, as the browser');
  assert.deepEqual(edit('abc', 3, 3, { insert: 'd' }, -1), { value: 'abcd', caret: 4 }, 'no limit');
  assert.deepEqual(edit('abc', 99, 99, { insert: 'd' }), { value: 'abcd', caret: 4 }, 'a caret past the end is the end');
});

test("slash helpers: the query while the draft is one '/word', filtering, the fill, the rows and the bridge's answer checked", () => {
  assert.equal(slash.slashQuery('/'), '');
  assert.equal(slash.slashQuery('/com'), 'com');
  assert.equal(slash.slashQuery('/prompts:draft'), 'prompts:draft');
  for (const text of ['', 'com', ' /com', '/com ', '/compact keep the tests', '/a\nb', '//', 'a/b']) assert.equal(slash.slashQuery(text), null, JSON.stringify(text));
  const commands = ['compact', 'config', 'context', 'clear', 'unicode-scan', 'Review'].map(name => ({ name, description: '', source: 'builtin' }));
  assert.deepEqual(plain(slash.filterCommands(commands, '')).map(c => c.name), ['compact', 'config', 'context', 'clear', 'unicode-scan', 'Review']);
  assert.deepEqual(plain(slash.filterCommands(commands, 'co')).map(c => c.name), ['compact', 'config', 'context', 'unicode-scan'], 'starts first, then holds');
  assert.deepEqual(plain(slash.filterCommands(commands, 'REV')).map(c => c.name), ['Review'], 'case ignored');
  assert.deepEqual(plain(slash.filterCommands(commands, 'zz')), []);
  assert.equal(slash.slashFill({ name: 'compact', description: '', source: 'builtin' }), '/compact ');
  assert.equal(slash.slashRow({ name: 'compact', description: 'Free up context', source: 'builtin' }), '/compact  Free up context');
  assert.equal(slash.slashRow({ name: 'tidy', description: '', source: 'project' }), '/tidy');
  assert.deepEqual(plain(slash.slashAgents(['codex', 'claude', 'gemini'])), ['claude', 'codex']);
  assert.deepEqual(plain(slash.slashAgents(undefined)), []);
  // The answer: names as the bridge writes them, one-line capped descriptions, a known source; the rest dropped.
  const read = plain(slash.readCommands({ commands: [
    { name: 'compact', description: 'Free up\n  context', source: 'builtin' },
    { name: 'prompts:triage', description: 'x'.repeat(300), source: 'prompt' },
    { name: 'compact', description: 'a second compact', source: 'project' },
    { name: '../etc', description: 'a path', source: 'project' },
    { name: 'tidy', source: 'weird' },
    { name: 7 }, null,
  ] }));
  assert.deepEqual(read, [
    { name: 'compact', description: 'Free up context', source: 'builtin' },
    { name: 'prompts:triage', description: 'x'.repeat(slash.SLASH_DESCRIPTION_MAX), source: 'prompt' },
    { name: 'tidy', description: '', source: 'builtin' },
  ]);
  for (const answer of [null, {}, { commands: 'x' }, []]) assert.deepEqual(plain(slash.readCommands(answer)), []);
});

// A fixture tree: a session folder with project commands (one in a subfolder) and a skill, a Claude home with user
// commands and skills (one not user-invocable), a Codex home with prompts. Invented text only.
function fixtureTree(t) {
  const root = mkdtempSync(join(tmpdir(), 'hud-slash-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), text); };
  write('repo/.claude/commands/check-links.md', '---\ndescription: Check every link in the docs folder\nallowed-tools: Bash\n---\nSECRET BODY TEXT one\n');
  write('repo/.claude/commands/release/notes-draft.md', '---\ndescription: "Draft release notes: merged changes"\n---\nSECRET BODY TEXT two');
  write('repo/.claude/commands/no-front-matter.md', 'SECRET BODY TEXT three, the first line\n');
  write('repo/.claude/commands/bad name!.md', '---\ndescription: dropped\n---\n');
  write('repo/.claude/commands/compact.md', '---\ndescription: The project compact first\n---\n');
  write('repo/.claude/commands/notes.txt', 'not a command');
  write('repo/.claude/skills/tidy-imports/SKILL.md', '---\nname: tidy-imports\ndescription: >\n  Sort and group\n  the imports\n---\nSECRET SKILL BODY');
  write('home/.claude/commands/standup.md', `---\ndescription: ${'Long '.repeat(40)}\n---\n`);
  write('home/.claude/commands/check-links.md', '---\ndescription: the user one, shadowed by the project one\n---\n');
  write('home/.claude/skills/helper-only/SKILL.md', '---\nname: helper-only\ndescription: Background knowledge\nuser-invocable: false\n---\n');
  write('home/.claude/skills/named-differently/SKILL.md', "---\nname: weekly-review\ndescription: 'Review the week'\n---\n");
  write('home/.claude/skills/no-skill-file/README.md', 'not a skill');
  write('home/.codex/prompts/triage.md', '---\ndescription: Triage the newest failing test\nargument-hint: [FILE]\n---\nSECRET PROMPT BODY');
  write('home/.codex/prompts/nested/ignored.md', '---\ndescription: one level only\n---\n');
  return root;
}

test('bridge: a Claude Code session lists project, user and skill commands by name and front-matter description, then the built-ins', async t => {
  const root = fixtureTree(t);
  const result = await listSlashCommands({ agent: 'claude', folder: join(root, 'repo'), env: {}, home: join(root, 'home') });
  assert.equal(result.version, BUILTIN.claude.version);
  const custom = result.commands.filter(c => c.source !== 'builtin');
  assert.deepEqual(custom, [
    { name: 'check-links', description: 'Check every link in the docs folder', source: 'project' },
    { name: 'compact', description: 'The project compact first', source: 'project' },
    { name: 'no-front-matter', description: '', source: 'project' },
    { name: 'notes-draft', description: 'Draft release notes: merged changes', source: 'project' },
    { name: 'standup', description: 'Long '.repeat(40).trim().slice(0, MAX_DESCRIPTION), source: 'user' },
    { name: 'tidy-imports', description: 'Sort and group the imports', source: 'skill' },
    { name: 'weekly-review', description: 'Review the week', source: 'skill' },
  ]);
  // The built-ins follow, without a name listed twice (the project's /compact is kept, the built-in is not repeated).
  const builtins = result.commands.filter(c => c.source === 'builtin').map(c => c.name);
  assert.ok(builtins.includes('clear') && builtins.includes('model') && builtins.includes('help'));
  assert.ok(!builtins.includes('compact'));
  assert.equal(new Set(result.commands.map(c => c.name)).size, result.commands.length);
  // No file text leaves the PC: only names and front-matter descriptions.
  assert.doesNotMatch(JSON.stringify(result), /SECRET|first line|allowed-tools|Bash/);
  // CLAUDE_CONFIG_DIR is the user's folder when set; with no session folder only the user's and the built-ins.
  const moved = await listSlashCommands({ agent: 'claude', folder: null, env: { CLAUDE_CONFIG_DIR: join(root, 'repo', '.claude') }, home: join(root, 'nowhere') });
  assert.deepEqual(moved.commands.filter(c => c.source !== 'builtin').map(c => [c.name, c.source]),
    [['check-links', 'user'], ['compact', 'user'], ['no-front-matter', 'user'], ['notes-draft', 'user'], ['tidy-imports', 'skill']]);
});

test('bridge: a Codex session lists its custom prompts as /prompts:<name>, then the built-ins; other agents list none', async t => {
  const root = fixtureTree(t);
  const result = await listSlashCommands({ agent: 'codex', folder: join(root, 'repo'), env: {}, home: join(root, 'home') });
  assert.equal(result.version, BUILTIN.codex.version);
  assert.deepEqual(result.commands[0], { name: 'prompts:triage', description: 'Triage the newest failing test', source: 'prompt' });
  assert.equal(result.commands.filter(c => c.source === 'prompt').length, 1, 'one level only');
  assert.ok(result.commands.some(c => c.name === 'compact' && c.source === 'builtin'));
  assert.ok(!result.commands.some(c => c.name === 'check-links'), "Claude Code's commands are not Codex's");
  const viaEnv = await listSlashCommands({ agent: 'codex', env: { CODEX_HOME: join(root, 'home', '.codex') }, home: join(root, 'nowhere') });
  assert.equal(viaEnv.commands[0].name, 'prompts:triage');
  for (const agent of ['cursor', 'hermes', '', undefined]) assert.deepEqual((await listSlashCommands({ agent, env: {}, home: root })).commands, [], String(agent));
  // A missing folder is no commands of its own, not an error.
  const bare = await listSlashCommands({ agent: 'claude', folder: join(root, 'missing'), env: {}, home: join(root, 'missing') });
  assert.ok(bare.commands.every(c => c.source === 'builtin'));
});

test('bridge: built-in lists are names the agents take, one line each; front matter, the session folder and the cache', async () => {
  for (const [agent, { version, commands }] of Object.entries(BUILTIN)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, agent);
    assert.ok(commands.length >= 20, agent);
    for (const [name, description] of commands) {
      assert.match(name, /^[a-z][a-z0-9-]*$/, `${agent} ${name}`);
      assert.ok(description && description.length <= MAX_DESCRIPTION && !/\n/.test(description), `${agent} ${name}`);
    }
    assert.equal(new Set(commands.map(([name]) => name)).size, commands.length, `${agent}: unique`);
  }
  assert.deepEqual(frontMatter('---\r\nname: x\r\ndescription: "quoted: yes"\r\n---\r\nbody'), { name: 'x', description: 'quoted: yes' });
  assert.deepEqual(frontMatter('\uFEFF---\ndescription: |\n  two\n  lines\n---\n'), { description: 'two lines' });
  assert.deepEqual(frontMatter('---\ndescription: never closed\n'), {});
  assert.deepEqual(frontMatter('no front matter'), {});
  assert.equal(terminalFolder({ worktreePath: 'C:/work/repo', executionHostId: 'local' }), 'C:/work/repo');
  assert.equal(terminalFolder({ worktreePath: 'C:/work/repo' }), 'C:/work/repo');
  assert.equal(terminalFolder({ worktreePath: '/srv/repo', executionHostId: 'ssh-box' }), null, "another host's folder is not on this disk");
  assert.equal(terminalFolder({}), null);
  let reads = 0, clock = 0;
  const cached = slashCommandCache({ list: async ({ agent, folder }) => ({ agent, folder, n: ++reads }), now: () => clock, ttlMs: 30_000 });
  assert.equal((await cached('claude', 'C:/a')).n, 1);
  assert.equal((await cached('claude', 'C:/a')).n, 1, 'kept');
  assert.equal((await cached('claude', 'C:/b')).n, 2, 'per folder');
  clock = 30_001;
  assert.equal((await cached('claude', 'C:/a')).n, 3, 'read again after 30 s');
});

test('bridge route: GET /api/commands answers no commands for a session that would take /name as text, checks the handle, and is announced', async t => {
  const server = createBridge({ token: 'slash-fixture', localAgentsConfig: false, readerConfig: { enabled: false }, mailConfig: null, beeperConfig: null }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const get = path => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path, headers: { authorization: 'Bearer slash-fixture' } }, res => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null }));
    });
    req.on('error', reject);
    req.end();
  });
  for (const handle of ['local:claude:0f1e2d3c-4b5a-4968-8776-655443322110', 'local:codex:0f1e2d3c-4b5a-4968-8776-655443322110', 'hermes:abc', 'chat:abc', 'ai:7']) {
    assert.deepEqual(await get(`/api/commands?${new URLSearchParams({ handle })}`), { status: 200, data: { commands: [] } }, handle);
  }
  for (const query of ['', '?handle=', `?${new URLSearchParams({ handle: 'term\u0001x' })}`, `?${new URLSearchParams({ handle: 'x'.repeat(301) })}`]) {
    assert.equal((await get(`/api/commands${query}`)).status, 400, query);
  }
  // An Orca handle with no Orca on this test PC: an error, never a guess (the bridge logs it; kept off the output).
  const { error } = console;
  console.error = () => {};
  try { assert.equal((await get(`/api/commands?${new URLSearchParams({ handle: 'term_fixture' })}`)).status, 500); }
  finally { console.error = error; }
  const capabilities = await get('/api/capabilities');
  assert.deepEqual(capabilities.data.slashCommands, ['claude', 'codex']);
});
