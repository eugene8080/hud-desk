// Synthetic session content shared by the reflow checks.
export const brief = 'Please review the sample report and check that the totals on the summary page agree with the amounts in the detail tables. Before making any edits, read the notes below the last table and confirm whether the report counts transfers in both directions. If the totals differ, trace one example from the summary back to the detail and describe where the extra amount appears. Keep the sample values in the notes so that the next reviewer can repeat the check.';
export const reply = 'I checked the totals in the sample report and traced the difference to a transfer that was counted in both directions. The revised summary keeps the incoming and outgoing amounts in separate columns so the review can follow each entry back to the detail. The examples in the notes now use the same row labels as the report and explain which transfers are included in each total.';

export function wrapWords(text, width) {
  const rows = [''];
  for (const word of text.split(' ')) {
    const end = rows.length - 1;
    const candidate = rows[end] ? rows[end] + ' ' + word : word;
    if (candidate.length > width) rows.push(word);
    else rows[end] = candidate;
  }
  return rows;
}

export const numbered = ['1. Check each sample total and follow the entry back to the appendix',
  '2. Keep a copy of the sample report with its original calculations'];
export const code = ['\x60\x60\x60js', '// retain this break when the comment nearly fills the available pane width',
  '  const sample = { count: 10 };', '\x60\x60\x60'];
export const verse = ['the light moves', 'across the quiet room', 'and then it fades'];

export function terminalScreen(columns) {
  const prose = wrapWords(reply, columns - 2).map((line, i) => (i ? '  ' : '● ') + line);
  return ['❯ What changed in the report?', ...prose, '', ...numbered.map(line => '  ' + line),
    '', ...code.map(line => '  ' + line), '─'.repeat(columns), '❯ ', '  ? for shortcuts'];
}

// Mirrors the coordinator's quick count on each standalone prose fixture.
export function brokenLines(text) {
  const rows = text.split('\n').map(line => line.replace(/^[/>] /, '').trim());
  return rows.filter((line, i) => line.length >= 40 && !/[.!?:…]$/.test(line) &&
    /^\p{Ll}/u.test(rows[i + 1] || '')).length;
}
