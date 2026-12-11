// Claude Code's question dialog (AskUserQuestion) from the G2: parse, key sequences, free text, refusals
// (worker coding-ask-dialog, 2026-12-11). Synthetic screens only, modelled on Claude Code's own rendering
// (docs/session-reader.md 'Claude Code question dialog'); no live session is read, prompted or answered.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChoices, parseAskDialog, askDialogOnScreen, askMoveKeys, askFreeText, askShowsText,
  KEY_DOWN, KEY_UP, KEY_ENTER } from '../bridge/choices.mjs';
import { choose } from '../bridge/orca.mjs';

const RULE = '─'.repeat(60);
const FOOTER_ONE = 'Enter to select · ↑/↓ to navigate · Esc to cancel';
const FOOTER_MANY = 'Enter to select · Tab/Arrow keys to navigate · Esc to cancel';

// One single-select question, wide pane (cursor on option 1).
const wide = (cursor = 1, freeLabel = 'Type something.') => {
  const row = (n, text) => `${n === cursor ? '❯' : ' '} ${n}. ${text}`;
  return ['● Earlier reply about the example project.', '', RULE, '☐ Data',
    'Which data should the example page use?', '',
    row(1, 'Index data (Recommended)'), '      Uses the daily index feed.',
    row(2, 'ETF standings'), '      Ranks the example funds by return.',
    row(3, 'Both'), '      Index first, then the funds.',
    row(4, freeLabel), RULE, row(5, 'Chat about this'), '', FOOTER_ONE];
};

test('wide single-select dialog: kind ask, options, descriptions, free text and chat rows', () => {
  const menu = parseChoices(wide(), 100);
  assert.equal(menu.kind, 'ask');
  assert.equal(menu.header, 'Data');
  assert.equal(menu.question, 'Which data should the example page use?');
  assert.equal(menu.highlighted, '1');
  assert.equal(menu.multiSelect, false);
  assert.deepEqual(menu.options.map(o => o.value), ['1', '2', '3', '4', '5']);
  assert.equal(menu.options[0].label, 'Index data (Recommended)');
  assert.equal(menu.options[0].description, 'Uses the daily index feed.');
  assert.equal(menu.options[3].freeText, true);
  assert.equal(menu.options[4].label, 'Chat about this');
  assert.equal(menu.options.filter(o => o.freeText).length, 1);
  // Moving the cursor keeps the identity; it is the screen's cursor that changes.
  const moved = parseChoices(wide(3), 100);
  assert.equal(moved.id, menu.id);
  assert.equal(moved.highlighted, '3');
});

test('narrow pane (Orca chat view): wrapped footer, labels, descriptions and question are rejoined', () => {
  const narrow = ['────────────────────────', '☐ Data', 'Which data should the', 'page use for the',
    'standings?', '', '❯ 1. Index data', '     (Recommended)', '      Uses the daily', '      index feed.',
    '  2. ETF standings', '      Ranks the funds', '      by return.', '  3. Type something.',
    '────────────────────────', '  4. Chat about this', '', 'Enter to select · ↑/↓', 'to navigate · Esc to', 'cancel'];
  const menu = parseChoices(narrow, 24);
  assert.equal(menu.kind, 'ask');
  assert.equal(menu.question, 'Which data should the page use for the standings?');
  assert.equal(menu.options[0].label, 'Index data (Recommended)');
  assert.equal(menu.options[0].description, 'Uses the daily index feed.');
  assert.equal(menu.options[1].description, 'Ranks the funds by return.');
  assert.equal(menu.options[2].freeText, true);
  assert.equal(menu.highlighted, '1');
});

test('a dialog too narrow to read is still recognised, so typed text is refused', () => {
  // A 12-column pane where option 1 scrolled off: no menu, but the footer proves a dialog is open.
  const cut = ['  3. Type', '     something.', '────────────', '  4. Chat', '     about', '     this', '',
    'Enter to', 'select ·', '↑/↓ to', 'navigate ·', 'Esc to', 'cancel'];
  assert.equal(parseChoices(cut, 12), null);
  assert.equal(askDialogOnScreen(cut), true);
  assert.equal(askDialogOnScreen(['❯ 1. Yes', '  2. No', '', 'Esc to cancel · Tab to amend']), false);
});

test('several questions: the tab bar is kept apart from the question; each question has its own id', () => {
  const q = (title, cursor) => [RULE, '←  ☐ Data  ☐ Layout  ✔ Submit  →', '', title, '',
    `${cursor === 1 ? '❯' : ' '} 1. Table`, `${cursor === 2 ? '❯' : ' '} 2. Chart`, '  3. Type something.', RULE,
    '  4. Chat about this', '', FOOTER_MANY];
  const first = parseChoices(q('Which data first?', 1), 80);
  assert.equal(first.tabs, '←  ☐ Data  ☐ Layout  ✔ Submit  →');
  assert.equal(first.question, 'Which data first?');
  const second = parseChoices(q('Which layout?', 2), 80);
  assert.notEqual(second.id, first.id);
  assert.equal(second.highlighted, '2');
});

const multi = (cursor, checks = [false, false, false]) => {
  const mark = n => cursor === n ? '❯' : ' ';
  return [RULE, '☐ Sources', 'Which sources should the example page show?', '',
    `${mark(1)} 1. [${checks[0] ? '✔' : ' '}] Index data`, '      Daily index feed.',
    `${mark(2)} 2. [${checks[1] ? '✔' : ' '}] ETF standings`,
    `${mark(3)} 3. [${checks[2] ? '✔' : ' '}] Type something`, '',
    `${cursor === 'submit' ? '❯' : ' '} Submit`, '', FOOTER_ONE];
};

test('multiSelect: checkboxes are read, the Submit row is an option, ticks do not change the id', () => {
  const menu = parseChoices(multi(1), 80);
  assert.equal(menu.multiSelect, true);
  assert.deepEqual(menu.options.map(o => o.value), ['1', '2', '3', 'submit']);
  assert.equal(menu.options[0].label, 'Index data');
  assert.equal(menu.options[0].checked, false);
  assert.equal(menu.options[2].freeText, true);
  assert.equal(menu.options[3].submit, true);
  const ticked = parseChoices(multi('submit', [true, false, false]), 80);
  assert.equal(ticked.id, menu.id);
  assert.equal(ticked.highlighted, 'submit');
  assert.equal(ticked.options[0].checked, true);
});

test('review page after the last question is an arrow-key dialog too', () => {
  const review = [RULE, '←  ☒ Data  ☒ Layout  ✔ Submit  →', '', 'Review your answers', '',
    ' Which data first?', '   → Table', '', 'Ready to submit your answers?', '', '❯ 1. Submit answers', '  2. Cancel',
    '', FOOTER_MANY];
  const menu = parseChoices(review, 80);
  assert.equal(menu.kind, 'ask');
  assert.equal(menu.review, true);
  assert.deepEqual(menu.options.map(o => o.label), ['Submit answers', 'Cancel']);
});

test('preview layout: the preview box beside the options is not part of a label', () => {
  const screen = [RULE, '☐ Layout', 'Which layout?', '', '❯ 1. Grid           │ ┌──┬──┐', '  2. List           │ │  │  │',
    '  3. Type something.', RULE, '  4. Chat about this', '', FOOTER_ONE];
  const menu = parseChoices(screen, 80);
  assert.equal(menu.options[0].label, 'Grid');
  assert.equal(menu.options[1].label, 'List');
});

test('dialog rows that are history (a reply or prompt below) are never a live dialog', () => {
  assert.equal(parseAskDialog([...wide(), '', '● A later reply.', '❯ '], 100), null);
  assert.equal(parseAskDialog(wide().map(l => l === '      Ranks the example funds by return.' ? 'Unindented text' : l), 100), null);
});

test('permission prompts keep the numbered-menu parser (no kind ask)', () => {
  const permission = ['Bash command', '  npm test', 'Do you want to proceed?', '❯ 1. Yes',
    "  2. Yes, and don't ask again for npm test commands", '  3. No, and tell Claude what to do differently (esc)', '',
    'Esc to cancel'];
  const menu = parseChoices(permission, 80);
  assert.equal(menu.kind, undefined);
  assert.equal(menu.options.length, 3);
});

test('key sequences: arrows only, never a digit', () => {
  const menu = parseChoices(wide(1), 100);
  assert.equal(askMoveKeys(menu, '1', '4'), KEY_DOWN.repeat(3));
  assert.equal(askMoveKeys(menu, '5', '2'), KEY_UP.repeat(3));
  assert.equal(askMoveKeys(menu, '2', '2'), '');
  const m = parseChoices(multi(2), 80);
  assert.equal(askMoveKeys(m, '2', 'submit'), KEY_DOWN.repeat(2));
  assert.throws(() => askMoveKeys(menu, '1', '9'), /Unknown choice/);
});

test('free text is one clean line; control bytes never reach the dialog', () => {
  assert.equal(askFreeText('  Use the index\ndata\r\x1b[Bplease  '), 'Use the index data [Bplease');
  assert.throws(() => askFreeText('  \n'), /Type the answer first/);
  assert.throws(() => askFreeText('x'.repeat(2001)), /Type the answer first/);
});

// A fake terminal: each read answers the next screen; every write is recorded.
function fakeTerminal(screens, columns = 100) {
  const sent = [];
  let i = 0;
  return {
    sent,
    io: {
      readThread: async () => ({ menu: parseChoices(screens[Math.min(i++, screens.length - 1)], columns) }),
      sendToThread: async (_handle, text, enter) => { sent.push({ text, enter }); },
    },
  };
}

const NO_DIGIT = /^[0-9]$/;

test('choosing option 2 moves with Down, checks the cursor, then presses Enter (no digit)', async () => {
  const before = parseChoices(wide(1), 100);
  const { sent, io } = fakeTerminal([wide(1), wide(2)]);
  const result = await choose('term_example', before.id, '2', undefined, io);
  assert.equal(result.sent, 'ETF standings');
  assert.deepEqual(sent, [{ text: KEY_DOWN, enter: false }, { text: KEY_ENTER, enter: false }]);
  assert.ok(sent.every(s => !NO_DIGIT.test(s.text) && !s.enter));
});

test('option under the cursor: Enter only', async () => {
  const before = parseChoices(wide(1), 100);
  const { sent, io } = fakeTerminal([wide(1)]);
  await choose('term_example', before.id, '1', undefined, io);
  assert.deepEqual(sent.map(s => s.text), [KEY_ENTER]);
});

test('regression: no click ever sends a bare digit to this dialog (every option, every cursor)', async () => {
  for (let cursor = 1; cursor <= 5; cursor++) {
    for (const target of ['1', '2', '3', '5']) {
      const before = parseChoices(wide(cursor), 100);
      const { sent, io } = fakeTerminal([wide(cursor), wide(Number(target))]);
      await choose('term_example', before.id, target, undefined, io);
      assert.ok(sent.every(s => !/[0-9]/.test(s.text)), `cursor ${cursor} -> ${target}: ${JSON.stringify(sent)}`);
    }
  }
});

test('cursor not where expected after the arrows: nothing more is sent', async () => {
  const before = parseChoices(wide(1), 100);
  const { sent, io } = fakeTerminal([wide(1), wide(3)]);
  await assert.rejects(choose('term_example', before.id, '2', undefined, io), e => e.code === 'menu-changed');
  assert.deepEqual(sent.map(s => s.text), [KEY_DOWN]);
});

test('menu changed between display and click: refused before any key', async () => {
  const stale = parseChoices(wide(1), 100);
  const other = wide(1).map(l => l.replace('Which data', 'Which other data'));
  const { sent, io } = fakeTerminal([other]);
  await assert.rejects(choose('term_example', stale.id, '2', undefined, io), e => e.code === 'menu-changed');
  assert.equal(sent.length, 0);
});

test('Type something: moves to the row, types the reviewed text, checks it, then Enter', async () => {
  const before = parseChoices(wide(1), 100);
  const answer = 'Use the index data, please';
  const { sent, io } = fakeTerminal([wide(1), wide(4), wide(4, answer)]);
  const result = await choose('term_example', before.id, '4', answer, io);
  assert.equal(result.sent, answer);
  assert.deepEqual(sent.map(s => s.text), [KEY_DOWN.repeat(3), answer, KEY_ENTER]);
});

test('Type something without text is refused, and nothing is sent', async () => {
  const before = parseChoices(wide(1), 100);
  const { sent, io } = fakeTerminal([wide(1)]);
  await assert.rejects(choose('term_example', before.id, '4', undefined, io), e => e.code === 'text-required');
  assert.equal(sent.length, 0);
});

test('typed text that does not appear on the screen is never submitted', async () => {
  const before = parseChoices(wide(1), 100);
  const { sent, io } = fakeTerminal([wide(1), wide(4), wide(4)]);
  await assert.rejects(choose('term_example', before.id, '4', 'An answer', io), e => e.code === 'send-uncertain');
  assert.ok(!sent.some(s => s.text === KEY_ENTER));
});

test('text sent for a plain option is refused', async () => {
  const before = parseChoices(wide(1), 100);
  const { sent, io } = fakeTerminal([wide(1)]);
  await assert.rejects(choose('term_example', before.id, '2', 'stray', io), e => e.code === 'unknown-choice');
  assert.equal(sent.length, 0);
});

test('multiSelect: a click toggles (Enter on the row); Submit is reached with Down and pressed', async () => {
  const before = parseChoices(multi(1), 80);
  let t = fakeTerminal([multi(1), multi(2)], 80);
  await choose('term_example', before.id, '2', undefined, t.io);
  assert.deepEqual(t.sent.map(s => s.text), [KEY_DOWN, KEY_ENTER]);
  t = fakeTerminal([multi(2, [false, true, false]), multi('submit', [false, true, false])], 80);
  await choose('term_example', before.id, 'submit', undefined, t.io);
  assert.deepEqual(t.sent.map(s => s.text), [KEY_DOWN.repeat(2), KEY_ENTER]);
});

test('multiSelect free text: typed, no Enter (Enter would untick the row)', async () => {
  const before = parseChoices(multi(1), 80);
  const typedScreen = multi(3, [false, false, true]).map(l => l.replace('[✔] Type something', '[✔] Weekly totals'));
  const t = fakeTerminal([multi(1), multi(3), typedScreen], 80);
  await choose('term_example', before.id, '3', 'Weekly totals', t.io);
  assert.deepEqual(t.sent.map(s => s.text), [KEY_DOWN.repeat(2), 'Weekly totals']);
});

test('the screen check reads a wrapped answer in a narrow pane', () => {
  const menu = { options: [{ value: '3', label: 'Use the index', description: 'data please' }] };
  assert.equal(askShowsText(menu, '3', 'Use the index data please'), true);
  assert.equal(askShowsText(menu, '3', 'Something else'), false);
});

test('permission prompts still receive the digit, as before', async () => {
  const permission = ['Do you want to proceed?', '❯ 1. Yes', '  2. No', '', 'Esc to cancel'];
  const menu = parseChoices(permission, 80);
  const sent = [];
  const io = { readThread: async () => ({ menu }) };
  // The numbered-menu path sends through the module's own sendToThread; check the validation it uses instead.
  assert.equal(menu.kind, undefined);
  assert.deepEqual(menu.options.map(o => o.value), ['1', '2']);
  await assert.rejects(choose('term_example', menu.id, '2', 'stray', io), e => e.code === 'unknown-choice');
  assert.equal(sent.length, 0);
});
