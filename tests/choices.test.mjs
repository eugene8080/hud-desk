import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChoices, parseTextChoices, validateChoice } from '../bridge/choices.mjs';
import { formatMessages } from '../bridge/reader-text.mjs';
import { choose, textChoiceMenu } from '../bridge/orca.mjs';

const screen = ['Choose a colour for the test:', '› 1. Red', '  2. Green', '  3. Blue', '  4. Cancel'];
const reply = (text, role = 'assistant') => formatMessages([{ role, text }], { preserveIndent: true });
const optionsReply = reply('Reply with one of:\n\n1. Red\n2) Green\n(3) Blue\n\nPlease pick a number.');

test('a final text list has consecutive numbers, an optional lead-in and one short reply cue', () => {
  assert.deepEqual(parseTextChoices(optionsReply).options, [
    { value: '1', label: 'Red' }, { value: '2', label: 'Green' }, { value: '3', label: 'Blue' },
  ]);
  const letters = parseTextChoices(reply('a. Red\n\nB) Green\n   with a sample'));
  assert.deepEqual(letters.options, [{ value: '1', label: 'Red' }, { value: '2', label: 'Green with a sample' }]);
  assert.equal(parseTextChoices(reply(Array.from({ length: 9 }, (_, i) => `${i + 1}. Color ${i}`).join('\n'))).options.length, 9);
});

test('ignore mid-reply, quoted, fenced, indented-code, table, completed and invalid lists', () => {
  for (const text of [
    '1. Red\n2. Green\n\nThe sample uses warm colors.\nIt also uses dark borders.',
    'Example:\n\n```text\n1. Red\n2. Green\n```',
    'Example:\n~~~\n1. Red\n2. Green',
    'Example:\n\n    1. Red\n    2. Green',
    '| Choice | Color |\n| --- | --- |\n| 1. | Red |\n| 2. | Green |',
    '1. Red | warm\n2. Blue | cold',
    'What I changed:\n1. Color presets\n2. Contrast',
    '1. Added a palette.\n2. Checked the contrast.',
    '> 1. Red\n> 2. Green',
    '1. Red\n3. Green',
    '1. Red\n2. Green\n1. Blue\n2. Yellow',
    Array.from({ length: 10 }, (_, i) => `${i + 1}. Color ${i}`).join('\n'),
  ]) assert.equal(parseTextChoices(reply(text)), null, text);
  assert.equal(parseTextChoices(reply('1. Red\n2. Green', 'user')), null);
  assert.equal(parseTextChoices(`${optionsReply}\n${reply('I choose red.', 'user')}`), null);
});

test('text options require a waiting session and a current empty composer for each supported provider', async () => {
  const rule = '────────────────────';
  const composers = {
    claude: [rule, '❯', rule, '? for shortcuts'],
    codex: ['› Ask Codex to do anything', '  Model: Example'],
    cursor: ['→ Add a follow-up', '  Example'],
    antigravity: [rule, '>', rule, '  Gemini Fixture · low'],
  };
  for (const [agentIdentity, lines] of Object.entries(composers)) {
    const live = { agentIdentity, incarnationId: 'fixture' };
    const menu = (status, rows = lines) => textChoiceMenu(rows, live, optionsReply, async () => status);
    assert.ok(await menu({ state: 'waiting' }), agentIdentity);
    for (const status of [undefined, { state: 'working' }, { state: 'blocked' }, { state: 'waiting', restoredUnconfirmed: true },
      { state: 'done', mainAgent: { outcome: 'cancellation' } }]) {
      assert.equal(await menu(status), null, agentIdentity);
    }
    assert.equal(await menu({ state: 'waiting' }, lines.map(line => /^\s*[❯›→>]/.test(line) ? line[0] + ' draft' : line)), null, agentIdentity);
    assert.equal(await menu({ state: 'waiting' }, [...lines, 'PS C:\\example>']), null, agentIdentity);
  }
});

test('only an explicit current text choice sends its number with Enter, while interactive choices send a digit alone', async () => {
  const sent = [];
  let menu = parseTextChoices(optionsReply, 'turn-1');
  const io = { readThread: async () => ({ menu }), sendToThread: async (...args) => { sent.push(args); } };
  const original = menu.id;
  await assert.rejects(choose('fixture', original, '4', undefined, io), /Unknown choice/);
  await assert.rejects(choose('fixture', original, '2', 'extra', io), /no typed answer/);
  menu = parseTextChoices(optionsReply, 'turn-2');
  await assert.rejects(choose('fixture', original, '2', undefined, io), /Question changed/);
  assert.deepEqual(sent, []);
  assert.deepEqual(await choose('fixture', menu.id, '2', undefined, io), { sent: 'Green' });
  menu = parseChoices(screen);
  await choose('fixture', menu.id, '3', undefined, io);
  assert.deepEqual(sent, [['fixture', '2', true], ['fixture', '3', false]]);
});
test('Codex four-option menu retains real labels and option four', () => {
  const menu = parseChoices(screen);
  assert.equal(menu.options.length, 4);
  assert.equal(menu.options[3].label, 'Cancel');
  assert.equal(validateChoice(menu, menu.id, '4'), '4');
});
test('numbered prose and partial menus are not actionable', () => {
  assert.equal(parseChoices(['1. Red', '2. Green']), null);
  assert.equal(parseChoices(['› 2. Green', '3. Blue']), null);
  assert.equal(parseChoices(['› 1. Red']), null);
});
test('a changed question or an unknown option cannot be submitted', () => {
  const menu = parseChoices(screen);
  const changed = parseChoices(['A different question:', ...screen.slice(1)]);
  assert.throws(() => validateChoice(changed, menu.id, '1'), /Question changed/);
  assert.throws(() => validateChoice(menu, menu.id, '5'), /Unknown choice/);
});

const claude = ['● Earlier reply', '────────────────────', '□ Test choice',
  '│ Which approach should the example use?', '│ Choose one approach.', '',
  '❯ 1. Validate first (Recommended)', '   Run the checks before applying.',
  '   Report the result afterwards.', '  2. Ask each time', '   Wait for confirmation.',
  '  3. Code changes only', '   Leave the example data alone.', '  4. Type something.',
  '────────────────────', '  5. Chat about this', '', 'Enter to select · ↑/↓ to navigate · Esc to cancel'];

test('Claude wrapped choices retain descriptions and separated final option', () => {
  const menu = parseChoices(claude);
  assert.equal(menu.options.length, 5);
  assert.equal(menu.options[0].description, 'Run the checks before applying. Report the result afterwards.');
  assert.equal(menu.options[4].label, 'Chat about this');
  assert.match(menu.question, /Which approach/);
  assert.doesNotMatch(menu.question, /Earlier reply/);
  const moved = claude.map(l => l.replace('❯ 1.', '  1.').replace('  5.', '❯ 5.'));
  assert.equal(parseChoices(moved).id, menu.id);
  assert.equal(validateChoice(parseChoices(moved), menu.id, '5'), '5');
});

test('wrapped unverified prose or a changed Claude question is never submitted', () => {
  assert.equal(parseChoices(claude.slice(0, -1)), null);
  assert.equal(parseChoices(claude.map(l => l === '   Wait for confirmation.' ? 'Unexpected unindented text' : l)), null);
  const old = parseChoices(claude);
  const changed = parseChoices(claude.map(l => l.replace('Which approach', 'Which other approach')));
  assert.throws(() => validateChoice(changed, old.id, '1'), /Question changed/);
});

// Synthetic shapes of a user-typed numbered list in Claude Code (no real content).
const sentList = ['● Earlier reply', '', '❯ 1) is the plan up to date [Image #1]',
  '  2) what are the next steps?', '  ⎿  [Image #1]', '', '● Two parts: first I will check the plan.', '',
  '────────────────────', '❯ ', '────────────────────', '  ⏵⏵ auto mode on (shift+tab to cycle)'];

test('a sent numbered message followed by replies is not a choice menu', () => {
  assert.equal(parseChoices(sentList), null);
});

test('an unsent numbered draft in the input box is not a choice menu', () => {
  assert.equal(parseChoices(['● Earlier reply', '────────────────────', '❯ 1. first task',
    '  2. second task', '────────────────────', '  ? for shortcuts']), null);
});

test('a real Claude menu below a sent numbered message is still recognized', () => {
  const menu = parseChoices([...sentList.slice(0, 8), ...claude.slice(1)]);
  assert.equal(menu.options.length, 5);
  assert.equal(menu.options[0].label, 'Validate first (Recommended)');
});
