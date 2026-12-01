import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMessages, terminalConversation, stripTerminalChrome } from '../bridge/reader-text.mjs';
import { parseChoices } from '../bridge/choices.mjs';
import { brokenLines, code, numbered, reply, terminalScreen, wrapWords } from './fixtures/coding-reflow.mjs';

test('compact role markers hang-indent continuation lines without blank rows between turns', () => {
  assert.equal(formatMessages([{ role: 'user', text: 'Question\ncontinued' }, { role: 'assistant', text: 'Answer\ncontinued' }]),
    '/ Question\n  continued\n> Answer\n  continued');
});


test('long conversation paragraphs use native width without character-count line breaks', () => {
  const paragraph = 'A continuous response should use the full native reader width instead of stopping after a fixed number of narrow or wide characters.';
  assert.equal(formatMessages([{ role: 'assistant', text: paragraph }]), '> ' + paragraph);
  const code = 'const message = "keep explicit code and paragraph breaks";\nreturn message;';
  assert.equal(formatMessages([{ role: 'assistant', text: code }]), '> const message = "keep explicit code and paragraph breaks";\n  return message;');
});

test('Codex composer/model/path/shortcut chrome does not become a user turn', () => {
  assert.equal(terminalConversation(['› Real question', '• Real answer', '› Ask Codex to do anything',
    '  GPT-6.1-Sol low · D:\\dev\\orca-glass · orca-glass beta', '  ← for agents · ? for shortcuts'], 'codex'), '/ Real question\n> Real answer');
});

test('synthetic Claude and other harness footers are stripped without live harness access', () => {
  assert.equal(terminalConversation(['❯ Question', '⏺ Answer', '❯ ', '  ⏵⏵ accept edits on (shift+tab to cycle)', '  ? for shortcuts'], 'claude'), '/ Question\n> Answer');
  assert.deepEqual(stripTerminalChrome(['Visible reply', '> Type your message', '~/work · model', '? for shortcuts']), ['Visible reply']);
  assert.equal(terminalConversation(['› Explain the phrase Ask Codex to do anything', '• The footer shows GPT-6.1-Sol and ? for shortcuts.'], 'codex'), '/ Explain the phrase Ask Codex to do anything\n> The footer shows GPT-6.1-Sol and ? for shortcuts.');
});

test('Codex screen keeps user/reply turns but omits tool blocks, thinking and empty input prompt', () => {
  const text = terminalConversation(['› My question', '  continued', '• Ran a command', '  private tool output', '• Thinking about tools',
    '  internal continuation', '• Exited (status 1) node helper.mjs', '• Public reply', '  More reply', '└ command output', '  hidden', '› '], 'codex');
  assert.equal(text, '/ My question\n  continued\n> Public reply\n  More reply');
});

test('synthetic Claude tool blocks and unsupported formats never expose raw tool output', () => {
  assert.equal(terminalConversation(['❯ Question', '⏺ Bash(secret)', '  output', '⏺ Answer', '✻ Thinking'], 'claude'), '/ Question\n> Answer');
  assert.equal(terminalConversation(['unrecognized tool output'], 'unknown'), '');
});


test('Claude solid-circle replies are recognized while tool-only screens stay filtered', () => {
  assert.equal(terminalConversation(['❯ Question', '● Update(file.txt)', '  hidden diff', '● Visible answer', '  continuation', '❯ ', '? for shortcuts'], 'claude'), '/ Question\n> Visible answer\n  continuation');
  assert.equal(terminalConversation(['● Update(file.txt)', '  hidden diff', '⎿ Allowed by auto', '✻ Thinking'], 'claude'), '');
});

test('Claude screen prose rejoins at both reported and inferred pane widths', () => {
  const expected = formatMessages([
    { role: 'user', text: 'What changed in the report?' },
    { role: 'assistant', text: [reply, '', ...numbered, '', ...code].join('\n') },
  ]);
  for (const columns of [80, 120]) {
    assert.ok(brokenLines(wrapWords(reply, columns - 2).join('\n')) > 0);
    const screen = terminalScreen(columns);
    for (const width of [columns, undefined]) {
      const reflowed = terminalConversation(screen, 'claude', width);
      assert.equal(reflowed, expected);
      assert.equal(brokenLines(reflowed.split('\n').slice(1, 3).join('\n')), 0);
    }
  }
});

test('a 109-column outlier does not set the width of the nearby 80-column wraps', () => {
  const stray = 'a '.repeat(52) + 'stale';
  assert.equal(stray.length, 109);
  const wrapped = wrapWords(reply, 78).map(row => '  ' + row);
  const screen = ['● ' + stray.slice(2), ...wrapped, '❯ '];
  assert.equal(terminalConversation(screen, 'claude'), '> ' + stray.slice(2) + '\n  ' + reply);
  assert.equal(terminalConversation(screen, 'claude', 110), '> ' + stray.slice(2) + ' ' + wrapped[0].trim() +
    '\n' + wrapped.slice(1).join('\n'));
});

test('terminal list items rejoin at their hanging indent and preserve the next marker', () => {
  const items = [
    ['  - ', 'verify each subtotal in the current report before sending the new copy to the review team'],
    ['  1. ', 'make a record of the first example so the next reviewer can trace the original transfer'],
    ['     * ', 'confirm that the labels in the report agree with those in the appendix and the notes'],
  ];
  assert.deepEqual(items.map(([prefix]) => prefix.length), [4, 5, 7]);
  const list = items.flatMap(([prefix, line]) =>
    wrapWords(line, 80 - prefix.length).map((row, i) => (i ? ' '.repeat(prefix.length) : prefix) + row));
  const separateItems = ['  - ' + 'x'.repeat(75), '    * Nested item', '  - Next item'];
  const screen = ['● Checklist', ...list, ...separateItems, '❯ '];
  const expected = ['> Checklist', ...items.map(([prefix, line]) => prefix + line), ...separateItems].join('\n');
  assert.equal(terminalConversation(screen, 'claude', 80), expected);
  assert.equal(terminalConversation(screen, 'claude'), expected);
});

test('terminal prose at a deeper indent keeps the original paragraph indent', () => {
  const paragraph = reply.toLowerCase();
  const rows = wrapWords(paragraph, 76).map(row => '    ' + row);
  const screen = ['● Details', '', ...rows, '', ...code.map(row => '    ' + row), '❯ '];
  const expected = ['> Details', '  ', '    ' + paragraph, '  ', ...code.map(row => '    ' + row)].join('\n');
  assert.equal(terminalConversation(screen, 'claude'), expected);
});

test('a word that fits or an indented code row does not join the prior terminal row', () => {
  const rows = ['● ' + 'a'.repeat(72), '  short continuation',
    '    nested code stays on its own line', '  [Image 2]'];
  assert.equal(terminalConversation(rows, 'claude', 80),
    '> ' + 'a'.repeat(72) + '\n  short continuation\n    nested code stays on its own line\n  [Image 2]');
});

test('Claude choices still use the original cursor, option and description rows', () => {
  const screen = [...terminalScreen(80).slice(0, -2), 'Choose a sample report', '❯ 1. Summary',
    '     Includes the source totals.', '  2. Detail', '     Includes each entry.',
    'Enter to select · Esc to cancel'];
  const before = parseChoices(screen);
  assert.deepEqual(before.options, [
    { value: '1', label: 'Summary', description: 'Includes the source totals.' },
    { value: '2', label: 'Detail', description: 'Includes each entry.' },
  ]);
  terminalConversation(Object.freeze(screen), 'claude', 80);
  assert.deepEqual(parseChoices(screen), before);
});

test('nested bullets and two-digit list numbers remain literal in conversation display', () => {
  const source = 'Open:\n- Group\n  - Nested bullet\n  1. Nested ordered\n  2. Second\n\n11. Eleven\n12. Twelve\n13. Thirteen\n14. Fourteen\n15. Fifteen\n19. Nineteen';
  assert.equal(formatMessages([{ role: 'assistant', text: source }]),
    source.split('\n').map((line, i) => (i ? '  ' : '> ') + line).join('\n'));
});

test('model labels are compact for the one-row reader status', async () => {
  const { modelLabel, terminalModel } = await import('../bridge/reader-text.mjs');
  assert.equal(modelLabel('claude-opus-5-5'), 'Opus5.5');
  assert.equal(modelLabel('claude-haiku-4-5-20251001'), 'Haiku4.5');
  assert.equal(modelLabel('<synthetic>'), '');
  assert.equal(modelLabel('gpt-6-astra', 'medium'), 'GPT-6-Astra med');
  assert.equal(modelLabel('gpt-6.1-sol', 'low'), 'GPT-6.1-Sol low');
  // Synthetic Codex footer; quoted prose higher up the screen is ignored.
  assert.equal(terminalModel(['GPT-9 high · quoted earlier', ...Array(8).fill(''), '› Ask Codex to do anything', '  GPT-6-Astra medium · D:\dev\example · Example title']), 'GPT-6-Astra med');
  assert.equal(terminalModel(['No footer here']), '');
});
