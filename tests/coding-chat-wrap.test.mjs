// Coding sessions read the same on the glasses whether Orca shows the pane as its terminal or as a chat
// (2026-12-11). While Orca shows a chat, it leaves the hidden pane's PTY 10-22 columns wide and the agent's
// TUI wraps every reply there. All content below is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMessages, narrowSpan, screenSpan, terminalConversation } from '../bridge/reader-text.mjs';
import { transcriptBinding } from '../bridge/conversation.mjs';
import { terminalAgentText } from '../bridge/orca-chats.mjs';
import { latestTurn, paneAgentSession } from '../bridge/orca.mjs';
import { createWatch } from '../bridge/watch.mjs';
import { reply } from './fixtures/coding-reflow.mjs';

// wrap-ansi { hard: true } (Claude Code's Ink) and Codex both wrap at word boundaries and cut only a
// token wider than the whole row: the cut starts on the current row unless that adds a row.
function wrapHard(text, columns) {
  const rows = [];
  let row = '';
  const cut = word => {
    while (word.length > columns) { rows.push(word.slice(0, columns)); word = word.slice(columns); }
    row = word;
  };
  for (const word of text.split(' ')) {
    if (!row) { cut(word); continue; }
    if (row.length + 1 + word.length <= columns) { row += ' ' + word; continue; }
    if (word.length > columns) {
      const remaining = columns - row.length - 1;
      const breaksHere = 1 + Math.floor((word.length - remaining - 1) / columns);
      const breaksNext = Math.floor((word.length - 1) / columns);
      if (remaining > 0 && breaksNext >= breaksHere) {
        rows.push(row + ' ' + word.slice(0, remaining));
        row = '';
        cut(word.slice(remaining));
        continue;
      }
    }
    rows.push(row);
    row = '';
    cut(word);
  }
  if (row) rows.push(row);
  return rows;
}

const prompt = 'What changed in the sample report after the transfer review?';
const saved = 'The corrected copy is saved as C:/work/sample-reports/2026/summary-totals-with-transfers-final.md ' +
  'and the detail tables are at https://example.org/reports/2026/sample-report-detail-tables.html for the next reviewer.';
const items = ['- Check each sample total against the detail table and follow one entry back to the appendix',
  '- Keep the original calculations next to the corrected ones'];
const code = ['\x60\x60\x60js', 'const total = 10;', '\x60\x60\x60'];
const table = ['| Item | Total |', '| ---- | ----: |', '| A    |    10 |'];
const box = ['╭──────╮', '│ Done │', '╰──────╯'];

// The glasses text of that turn: what every width below must produce.
const expected = formatMessages([
  { role: 'user', text: prompt },
  { role: 'assistant', text: [reply, '', saved, '', ...items, '', ...code, '', ...table, '', ...box].join('\n') },
], { preserveIndent: true });

// One reply block as the TUI draws it: first row after `first`, the rest at the same text column.
const block = (text, first, rest, columns) =>
  wrapHard(text, columns - rest.length).map((row, i) => (i ? rest : first) + row);
const list = (columns, indent) => items.flatMap(item =>
  block(item.slice(2), indent + '- ', indent + '  ', columns));
const fixed = (rows, indent) => rows.map(row => indent + row);
const fit = (row, columns) => row.length > columns ? row.slice(0, columns - 1) + '…' : row;

function claudeScreen(columns) {
  return [
    ...block(prompt, '❯ ', '  ', columns), '',
    ...block(reply, '● ', '  ', columns), '',
    ...block(saved, '  ', '  ', columns), '',
    ...list(columns, '  '), '',
    ...fixed(code, '  '), '',
    ...fixed(table, '  '), '',
    ...fixed(box, '  '), '',
    '─'.repeat(columns), '❯ ', '─'.repeat(columns), fit('  ? for shortcuts', columns),
  ];
}

function codexScreen(columns) {
  return [
    ...block(prompt, '› ', '  ', columns), '',
    ...block(reply, '• ', '  ', columns), '',
    ...block(saved, '  ', '  ', columns), '',
    ...list(columns, '  '), '',
    ...fixed(code, '  '), '',
    ...fixed(table, '  '), '',
    ...fixed(box, '  '), '',
    fit('› Ask Codex to do anything', columns), fit('  gpt-6.1-sol medium · C:/work/sample · fixture', columns),
    fit('  ← for agents · ? for shortcuts', columns),
  ];
}

test('the fixture wraps the way the TUIs do: narrow panes cut the long path and URL', () => {
  for (const columns of [22, 24, 30, 40]) {
    const screen = claudeScreen(columns);
    assert.ok(screen.every(row => [...row].length <= columns), `rows fit ${columns} columns`);
    // The path and URL are wider than the row, so their pieces fill whole rows.
    assert.ok(screen.some(row => row.length === columns && /sample-reports|example\.org/.test(row)));
  }
  // At 80 columns the path and the URL each fit on one row: the terminal view has no cut.
  const wide = claudeScreen(80);
  assert.ok(wide.some(row => row.includes('C:/work/sample-reports/2026/summary-totals-with-transfers-final.md')));
  assert.ok(wide.some(row => row.includes('https://example.org/reports/2026/sample-report-detail-tables.html')));
});

test('a Claude turn reads the same at 80 columns (terminal view) and at 22-40 columns (chat view)', () => {
  for (const columns of [22, 24, 30, 40, 80]) {
    assert.equal(terminalConversation(claudeScreen(columns), 'claude'), expected, `${columns} columns`);
  }
});

test('a Codex turn reads the same at 80 columns and at 22-40 columns', () => {
  for (const columns of [22, 30, 40, 80]) {
    assert.equal(terminalConversation(codexScreen(columns), 'codex'), expected, `${columns} columns`);
  }
});

test('narrow captures keep code, list, table and box rows on their own lines', () => {
  const text = terminalConversation(claudeScreen(24), 'claude').split('\n');
  for (const row of [...code, ...table, ...box]) assert.ok(text.includes('  ' + row), row);
  for (const item of items) assert.ok(text.includes('  ' + item), item);
  // A box row right under prose still stays apart.
  const prose = block('The totals agree with the detail tables now', '● ', '  ', 24);
  const boxed = [...prose, ...fixed(box, '  '), '─'.repeat(24), '❯ ', '─'.repeat(24)];
  assert.equal(terminalConversation(boxed, 'claude'),
    '> The totals agree with the detail tables now\n' + box.map(row => '  ' + row).join('\n'));
});

test('narrowSpan needs the pane edge on at least three rows; small captures stay on the 2026-12-01 rule', () => {
  assert.equal(narrowSpan(claudeScreen(24)), 24);
  assert.equal(narrowSpan(codexScreen(22)), 22);
  assert.equal(narrowSpan(claudeScreen(80)), 0);
  // One wide row is just the longest line of a short capture, not a narrow pane.
  const small = ['❯ Question', '● Update(file.txt)', '  hidden diff', '● Visible answer', '  continuation', '❯ '];
  assert.equal(screenSpan(small), 18);
  assert.equal(narrowSpan(small), 0);
  assert.equal(terminalConversation(small, 'claude'), '/ Question\n> Visible answer\n  continuation');
});

test('in a narrow pane, short deliberate lines whose next word would have fitted keep their breaks', () => {
  // 22 text columns: 'the light moves across' (22) and 'across the room and' (19) would each have fitted on
  // one row, so these breaks were written, not wrapped. ('across the quiet room' + 'and' would not have fitted:
  // at this width such a line is indistinguishable from a wrap and is joined.)
  const verse = ['● the light moves', '  across the room', '  and then it fades'];
  const screen = [...verse, '─'.repeat(24), '❯ ', '─'.repeat(24), fit('  ⏵⏵ accept edits on (shift+tab to cycle)', 24)];
  assert.equal(narrowSpan(screen), 24);
  assert.equal(terminalConversation(screen, 'claude'), '> the light moves\n  across the room\n  and then it fades');
});

test('a URL cut at a wide pane edge is rejoined without a space', () => {
  const url = 'https://example.org/reports/2026/sample/' + 'detail-table-'.repeat(5) + 'final.html';
  assert.ok(url.length > 78);
  const text = `The detail tables for the sample report are at ${url} and the summary is unchanged since the last review of the transfers.`;
  const rows = block(text, '● ', '  ', 80);
  assert.ok(rows.some(row => row.length === 80 && row.includes('example.org')));
  assert.equal(terminalConversation([...rows, '─'.repeat(80), '❯ ', '─'.repeat(80)], 'claude'), '> ' + text);
});

test('letters cut at a 10-column pane stay a word boundary; closing punctuation joins', () => {
  // 'transcri|pt' and 'long|sentence' draw the same rows; an extra space is the safer misread.
  const screen = ['● the full', '  transcri', '  pt where', '  there is', '  one, or', '  rejoin', '  the cut', '  lines.',
    '─'.repeat(10), '❯ ', '─'.repeat(10)];
  assert.equal(narrowSpan(screen), 10);
  assert.equal(terminalConversation(screen, 'claude'), '> the full transcri pt where there is one, or rejoin the cut lines.');
  const comma = ['● the total', '  is 10,000', '  ,000 not', '  10,000.', '─'.repeat(11), '❯ ', '─'.repeat(11)];
  assert.equal(terminalConversation(comma, 'claude'), '> the total is 10,000,000 not 10,000.');
});

// Transcript-backed sessions: Orca's saved pane record binds the transcript; the screen width never enters.
const terminal = { tabId: 'tab', leafId: 'leaf', agentIdentity: 'claude', connected: true, orphaned: false,
  executionHostId: 'local', incarnationId: 'run-2', worktreeId: 'workspace', worktreePath: 'C:/work/sample' };
const session = (origin, incarnation = 'run-2') => ({
  terminalPtyIncarnationsByPaneKey: { 'tab:leaf': incarnation },
  sleepingAgentSessionsByPaneKey: { 'tab:leaf': { paneKey: 'tab:leaf', worktreeId: 'workspace', agent: 'claude', origin,
    providerSession: { id: '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9', transcriptPath: 'C:/work/sample/transcript.jsonl', cwd: 'C:\\work\\sample' } } },
});

test("a pane that outlived an Orca restart ('quit' record, same PTY incarnation) keeps its transcript", () => {
  assert.equal(transcriptBinding(session('live'), terminal)?.id, '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9');
  assert.equal(transcriptBinding(session('quit'), terminal)?.id, '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9');
  assert.equal(transcriptBinding(session('worktree-sleep'), terminal), null);
  assert.equal(transcriptBinding(session('quit', 'run-1'), terminal), null, 'another PTY incarnation');
  assert.equal(transcriptBinding(session(undefined), terminal), null);
});

test('latestTurn is a suffix that starts at the last user message, or inside the last 20,000 characters', () => {
  const text = formatMessages([{ role: 'user', text: 'First question' }, { role: 'assistant', text: 'First answer' },
    { role: 'user', text: 'Second question\ncontinued' }, { role: 'assistant', text: 'Second answer' }]);
  assert.equal(latestTurn(text), '/ Second question\n  continued\n> Second answer');
  assert.ok(text.endsWith(latestTurn(text)));
  assert.equal(latestTurn('> Only an answer'), '> Only an answer');
  const long = formatMessages([{ role: 'user', text: 'Question' },
    ...Array.from({ length: 30 }, (_, i) => ({ role: 'assistant', text: `Answer ${i} ` + 'x'.repeat(1_000) }))]);
  const tail = latestTurn(long);
  assert.ok(long.endsWith(tail) && tail.length <= 20_000 && tail.startsWith('> Answer '));
});

test('the watch pages a narrow pane through the whole transcript: the screen read answers its newest turn', async () => {
  const history = formatMessages(Array.from({ length: 6 }, (_, i) => [
    { role: 'user', text: `Question ${i}` }, { role: 'assistant', text: `Answer ${i}` }]).flat());
  const row = { handle: 'fixture-narrow', title: 'Narrow pane', state: 'idle' };
  const watch = createWatch({ coding: {
    'GET /api/threads': async () => [row],
    'GET /api/thread': async () => ({ text: latestTurn(history), menu: null }),
    'GET /api/history': async () => ({ text: history, source: 'claude-transcript' }),
    'GET /api/replies': () => [],
  }, now: () => 0, threadRevision: async () => 'revision' });
  const page = await watch['GET /api/watch/coding/thread'](new URLSearchParams({ h: 'fixture-narrow', n: '2' }));
  assert.deepEqual(page.lines, ['Question 5', 'Answer 5']);
  assert.ok(page.older, 'older history is reachable');
  const older = await watch['GET /api/watch/coding/thread'](new URLSearchParams({ h: 'fixture-narrow', n: '2', before: page.older }));
  assert.deepEqual(older.lines, ['Question 4', 'Answer 4']);
});

test("Orca's own read of a terminal agent formats like the bridge transcript and keeps Orca's cut marker", () => {
  const entries = [
    { kind: 'message', role: 'user', text: 'Please check the sample\nreport totals against the detail tables before the review starts today.' },
    { kind: 'message', role: 'assistant', text: '', tools: [{ name: 'Read' }] },
    { kind: 'message', role: 'user', text: '<system-reminder>injected</system-reminder>' },
    { kind: 'message', role: 'assistant', text: 'The totals agree.\n\nOne transfer was counted twice… (truncated)' },
  ];
  assert.equal(terminalAgentText(entries),
    '/ Please check the sample\n  report totals against the detail tables before the review starts today.\n' +
    '> The totals agree.\n  \n  One transfer was counted twice… (truncated)');
});

test('paneAgentSession takes Orca\u2019s session ID for this pane and agent only', () => {
  const id = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
  const agents = [
    { kind: 'chat', paneKey: 'tab:leaf', agent: 'claude', orcaSessionId: '9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' },
    { kind: 'terminal', paneKey: 'tab:other', agent: 'claude', orcaSessionId: '8a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d' },
    { kind: 'terminal', paneKey: 'tab:leaf', agent: 'codex', orcaSessionId: null },
    { kind: 'terminal', paneKey: 'tab:leaf', agent: 'claude', hostId: 'local', orcaSessionId: id },
  ];
  assert.equal(paneAgentSession(agents, terminal), id);
  assert.equal(paneAgentSession(agents, { ...terminal, agentIdentity: 'codex' }), null, 'Codex panes have no Orca session ID');
  assert.equal(paneAgentSession([{ ...agents[3], hostId: 'remote-host' }], terminal), null);
  assert.equal(paneAgentSession(null, terminal), null);
});
