// グラスの表示上限はバイト数で決まる(リスト項目 63B / テキスト 999B)。日本語は1文字3バイト。
const enc = new TextEncoder();

// Pixel advances of the native G2 text font for printable ASCII (space..~), measured
// 2026-11-04 in the official native simulator from synthetic bar-delimited rows of
// 13 and 26 repeated glyphs. Browser 21px Arial is ~10-15% wider, which wrapped
// reader rows and clipped list labels about 8-10 letters short of the right edge.
// Other characters fall back to the caller's measure (Arial overestimates, so safe).
const GLASS_ADVANCE = [5,4,6,14,12,14,15,4,6,6,8,10,5,10,5,5,12,7,11,12,12,12,12,12,12,12,4,5,10,10,10,12,17,13,12,11,12,10,10,12,12,5,8,12,9,16,12,12,12,12,12,11,10,12,13,16,13,13,12,7,5,7,10,9,4,11,11,10,11,10,7,11,11,5,5,9,4,16,11,10,11,11,7,10,6,11,11,15,11,11,9,8,4,8,16];
export function glassTextWidth(text: string, fallback: (ch: string) => number = () => 21): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0)! - 32;
    width += code >= 0 && code < GLASS_ADVANCE.length ? GLASS_ADVANCE[code] : fallback(ch);
  }
  return width;
}

// '[part/part/keep]' that `fits`: when too wide, the last part is shortened first, one character at a
// time down to one character and `mark`, then the part before it, and so on; `keep` never is. Used for
// a Coding row's '[repo/worktree/Agent]' (session-list.ts sessionAgentLabel, measured in native text;
// fine-text.ts fineListBase again in a pixel font's own widths, where more of the name fits).
export function fitLabel(parts: string[], keep: string, fits: (text: string) => boolean, mark = '...'): string {
  const chars = parts.map(part => Array.from(part));
  const kept = chars.map(c => c.length);
  const label = () => `[${[...chars.map((c, i) => kept[i] >= c.length ? c.join('') : c.slice(0, kept[i]).join('').trimEnd() + mark), keep].join('/')}]`;
  for (let i = chars.length - 1; i >= 0; i--) while (kept[i] > 1 && !fits(label())) kept[i]--;
  return label();
}

// Match a reviewed spoken number only, never infer approval from a sentence
// that happens to contain one. The server still revalidates the captured menu.
export function choiceNumber(text: string): string | null {
  const value = text.trim().toLowerCase().replace(/[.!?,]+$/g, '').replace(/^(?:option|number|choose|select)\s+/, '');
  const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  if (/^[1-9]$/.test(value)) return value;
  const index = words.indexOf(value);
  return index >= 0 ? String(index + 1) : null;
}

type MenuText = { question: string; options: { value: string; label: string; description?: string; freeText?: boolean; checked?: boolean; submit?: boolean }[];
  kind?: 'ask' | 'text'; highlighted?: string | null; header?: string; tabs?: string };

// One option row of a Claude Code question dialog (kind 'ask'): '>' marks the PC's cursor, '[x]'/'[ ]' a
// multiSelect tick; the 'Type something' row reads freeTextLabel; the Submit/Next row has no number.
export function askOptionRow(o: MenuText['options'][number], highlighted: string | null | undefined, freeTextLabel: string): string {
  const mark = o.value === highlighted ? '>' : ' ';
  const box = o.checked === undefined ? '' : o.checked ? '[x] ' : '[ ] ';
  const label = o.freeText ? freeTextLabel : o.label;
  return o.submit ? `${mark} ${label}` : `${mark}${o.value}. ${box}${label}`;
}

// The reader text below a conversation while a choice menu is open. A Claude Code question dialog (kind 'ask')
// shows its tab bar, header chip, question, every option with its description (indented) and the PC's cursor.
export function readerContent(text: string, menu?: MenuText | null, progress = '', working = false, freeTextLabel = 'Type something…', textChoiceHint = ''): string {
  // The conversation already contains the list. Append only the interaction hint.
  if (menu?.kind === 'text') return [text.trim(), textChoiceHint].filter(Boolean).join('\n');
  if (menu?.kind === 'ask') {
    const rows = menu.options.flatMap(o => [askOptionRow(o, menu.highlighted, freeTextLabel), ...(o.description ? [`    ${o.description}`] : [])]);
    return [text.trim(), menu.tabs ?? '', menu.header ? `[${menu.header}]` : '', menu.question, ...rows, 'Click for choices.'].filter(Boolean).join('\n');
  }
  if (menu) return [text.trim(), menu.question, ...menu.options.map(o => `${o.value}. ${o.label}`), 'Click for choices. Hold to speak a number.'].filter(Boolean).join('\n');
  return [text.trim(), working ? `~ ${progress || 'Working…'}` : ''].filter(Boolean).join('\n');
}

export function clipBytes(s: string, max: number): string {
  if (enc.encode(s).length <= max) return s;
  let out = '';
  for (const ch of s) {
    if (enc.encode(out + ch + '…').length > max) break;
    out += ch;
  }
  return out + '…';
}

// 末尾を残して先頭を落とす(ターミナルは最新が下にあるため)
export function tailBytes(s: string, max: number): string {
  if (enc.encode(s).length <= max) return s;
  const chars = [...s];
  let out = '';
  for (let i = chars.length - 1; i >= 0; i--) {
    if (enc.encode(chars[i] + out).length > max - 3) break;
    out = chars[i] + out;
  }
  return '…' + out;
}

// 表示行数で末尾を切る。1行 = 半角約56字(全角約28字)。折り返しを見積もって最新 maxRows 行分だけ残す
const COLS = 54;
const width = (s: string) => [...s].reduce((n, c) => n + (/[ᄀ-￿]/.test(c) ? 2 : 1), 0);

// Keep every character while fitting both display rows and the SDK byte budget.
export function textPages(text: string, maxRows = 8, maxBytes = 999): string[] {
  const rows: string[] = [];
  for (const line of text.split('\n')) {
    let row = '', columns = 0;
    for (const ch of line) {
      const w = width(ch);
      if (columns + w > COLS) { rows.push(row); row = ''; columns = 0; }
      row += ch;
      columns += w;
    }
    rows.push(row);
  }
  const pages: string[] = [];
  let page: string[] = [];
  for (const row of rows) {
    if (page.length && (page.length >= maxRows || enc.encode([...page, row].join('\n')).length > maxBytes)) {
      pages.push(page.join('\n')); page = [];
    }
    page.push(row);
  }
  if (page.length) pages.push(page.join('\n'));
  return pages.length ? pages : [''];
}

export function textLines(text: string): string[] {
  return textPages(text, 1, 999);
}

export function lastLineOffset(text: string, rows = 8): number {
  return Math.max(0, textLines(text).length - rows);
}

export function textWindow(text: string, offset: number, rows = 8, bytes = 999): string {
  const lines = textLines(text).slice(offset, offset + rows);
  while (lines.length > 1 && enc.encode(lines.join('\n')).length > bytes) lines.pop();
  return lines.join('\n');
}

export function tailRows(s: string, maxRows: number): string {
  const out: string[] = [];
  let rows = 0;
  for (const line of s.split('\n').reverse()) {
    const r = Math.max(1, Math.ceil(width(line) / COLS));
    if (rows + r > maxRows) {
      const room = maxRows - rows;
      if (room > 0) out.unshift('…' + [...line].slice(-Math.floor((room * COLS) / 2)).join(''));
      break;
    }
    out.unshift(line);
    rows += r;
  }
  return out.join('\n');
}

// G2 rejected the 2,000-byte upload on hardware. Retain the working 900-byte
// budget until a larger native update is verified on this device.
// Fill from the end so the latest block is full, not a tiny remainder. Preserve
// every character and let firmware wrap/scroll the intact block.
export function textSections(text: string, limit = 900): string[] {
  if (!Number.isInteger(limit) || limit < 4) throw new Error('Invalid text section limit');
  const sections: string[] = [];
  let section = '', bytes = 0;
  const chars = [...text];
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i];
    const size = enc.encode(ch).length;
    if (bytes + size > limit) { sections.push(section); section = ''; bytes = 0; }
    section = ch + section;
    bytes += size;
  }
  sections.push(section);
  return sections.reverse();
}

// Explicit six-row pages fit above the voice panel. Keep every source character
// and the hardware-proven byte budget; page boundaries never slice list numbers.
// Reader text marks turns with '/ ' (user) and '> ' (assistant) at line start;
// continuation lines are indented. A turn can hold several assistant messages
// (progress notes, then the final answer); the latest response is the LAST
// assistant message after the last user line. Returns its character index, or
// -1 when no response follows the last user message (or no turn markers exist).
export function latestResponseStart(text: string): number {
  const lines = text.split('\n');
  let start = -1;
  let index = 0;
  for (const line of lines) {
    if (line.startsWith('/ ')) start = -1;
    else if (line.startsWith('> ')) start = index;
    index += line.length + 1;
  }
  return start;
}

// Wrap points. Latin text breaks at spaces only. Japanese (and Chinese) has no
// spaces, so each kana/kanji/full-width character is its own token and a row may
// break between any two of them, with simple kinsoku: closing punctuation, small
// kana and the long-vowel mark stay on the row before (never start a row), and an
// opening bracket stays with the character after it (never ends a row).
const CJK = '\\u3001-\\u303f\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\uff01-\\uff60';
const NO_START = '、。，．・：；？！」』）】〕〉》ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ…‥\\uff09\\uff0c\\uff0e\\uff1a\\uff1b\\uff1f\\uff01\\uff5d\\uff3d';
const NO_END = '「『（【〔〈《\\uff08\\uff3b\\uff5b';
const WRAP_TOKENS = new RegExp(`\\s+|[${NO_END}]*[${CJK}][${NO_START}]*|[^\\s${CJK}]+`, 'gu');

export type ReaderPage = { text: string; userTurns: number[]; firstLine: number; lastLine: number; continuation?: string };

// Markdown tables fitted to the page (fine-text.ts fitMarkdownTables, 2026-11-30) keep one line per
// line of the text, so line indexes (Chat's voice notes, PDFs on a page) and Reader positions still
// count the text's own lines. ROW_BREAK inside a line starts a new screen row: a table row wrapped
// over several rows, or a row shown as a block. A line that is only NO_ROWS draws no row: a table's
// header and rule lines when its rows are shown as blocks. Both are white space to \s, so counting
// non-space characters (positions, readerChars) skips them. Neither reaches the glasses: page text
// is rows joined by '\n'.
export const ROW_BREAK = '\u2028';
export const NO_ROWS = '\u2029';

// fromEnd: fill pages from the last row back, so the newest page is full and the oldest page is
// the short one (Chat and Email, 2026-11-28). Default: from the first row, as Coding pages.
export function readerPages(text: string, measure: (text: string) => number, width = 550, rowsPerPage = 6, byteLimit = 900,
  startLine = 0, fromEnd = false, redditThread = false): ReaderPage[] {
  const rows: { text: string; turn: number; lineIndex: number; continuation?: string }[] = [];
  const fits = (candidate: string) => measure(candidate) <= width && enc.encode(candidate).length <= byteLimit;
  let userTurn = 0, lastTurn = 0;
  let reddit: { userPrefix: string; label: string; pad: string } | undefined;
  for (const [index, line] of text.split('\n').entries()) {
    const lineIndex = index + startLine;
    // Checked before the role: such a line neither starts nor ends a turn.
    if (line === NO_ROWS) continue;
    // Resolve the role before wrapping, including when a wrap starts a new page.
    if (line.startsWith('/ ')) userTurn = ++lastTurn;
    // Progress and choice prompts are unindented, outside the transcript turn.
    else if (line && !line.startsWith('  ')) userTurn = 0;
    if (!line) { rows.push({ text: '', turn: userTurn, lineIndex }); continue; }
    // Hanging indent: a wrapped row continues under the text after the role
    // marker ('/ ', '> ') or the two-space continuation, never at column 0.
    // The indent is the run of spaces closest in width to that prefix: exactly
    // two cells in a monospace font, nearest match in the proportional native font.
    // A list marker after it ('- ', '* ', '• ', '1. ', '2) ') extends the hang to the item text.
    const continuing = !!(reddit && line.startsWith('  '));
    if (redditThread && !continuing) {
      const header = /^(-{0,4})(u\/[\w-]{1,32})(?: \{OP\})?: /.exec(line.replace(/[▷◁]/g, ''));
      const depth = header?.[1].length ?? /^(-{1,4})…/.exec(line)?.[1].length ?? 0;
      const pad = ' '.repeat(depth * 2);
      reddit = header && { userPrefix: `${pad}${header[1]}u/`, label: `${pad}(cont.) ${header[2]}`, pad } || undefined;
      if (!reddit && depth) {
        rows.push({ text: pad + line, turn: userTurn, lineIndex });
        continue;
      }
    }
    // Empty Reddit body lines divide paragraphs in the source. On glasses the next paragraph starts
    // under the first letter of the username, and only separators between threads are visibly empty.
    if (continuing && !line.trim()) continue;
    const prefix = reddit?.userPrefix || /^(?:[/>] | {2})(?:\s*(?:[-*•]|\d{1,3}[.)]) )?/u.exec(line.split(ROW_BREAK, 1)[0])?.[0] || '';
    let indent = '';
    if (prefix) {
      const target = measure(prefix);
      const max = reddit ? Math.ceil(target / Math.max(1, measure(' '))) + 1 : 12;
      for (let k = 1; k <= max; k++) {
        const spaces = ' '.repeat(k);
        if (!indent || Math.abs(measure(spaces) - target) < Math.abs(measure(indent) - target)) indent = spaces;
      }
    }
    let row = continuing ? indent : reddit?.pad ?? '';
    let marker = continuing ? reddit?.label : undefined;
    const push = (text: string) => rows.push({ text, turn: userTurn, lineIndex, ...(marker && { continuation: marker }) });
    const wrap = () => { push(row.trimEnd()); row = indent; marker = reddit?.label; }; // drop the space before a wrap point
    // A fitted table's segments already fit the width and carry their own leading blank, so each one
    // starts its row as written; one that still does not fit wraps like any other text.
    for (const [k, segment] of (continuing ? line.slice(2) : line).split(ROW_BREAK).entries()) {
      if (k) { push(row); row = reddit ? indent : ''; marker = reddit?.label; }
      for (const token of segment.match(WRAP_TOKENS) || []) {
        if (fits(row + token)) { row += token; continue; }
        if (row.trim()) wrap();
        if (!token.trim()) continue; // whitespace at a wrap point is dropped, never leads a row
        for (const ch of token) {
          if (row.trim() && !fits(row + ch)) wrap();
          row += ch;
        }
      }
    }
    push(row);
  }
  // Blank rows that end a user turn (the gap before the agent's reply) are not part of the
  // block, so the highlight stops at the last row with text. Walk backwards so a run of
  // blank rows clears together.
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].turn && !rows[i].text.trim() && rows[i + 1]?.turn !== rows[i].turn) rows[i].turn = 0;
  }
  const full = (page: typeof rows, row: (typeof rows)[number], before: boolean) => page.length > 0 &&
    (page.length + Number(!before && rowsPerPage > 1 && !!page[0].continuation) >= rowsPerPage ||
    (byteLimit !== Infinity && enc.encode((before ? [row, ...page] : [...page, row]).map(r => r.text).join('\n')).length > byteLimit));
  const groups: (typeof rows)[] = [];
  let page: typeof rows = [];
  if (fromEnd) {
    // Walk back from the newest row; each page is closed when the row before it would not fit.
    for (let i = rows.length - 1; i >= 0; i--) {
      if (full(page, rows[i], true)) { groups.unshift(page); page = []; }
      page.unshift(rows[i]);
    }
    groups.unshift(page);
  } else {
    for (const [i, row] of rows.entries()) {
      // A separator already at either page edge does not take a row on its own.
      if (redditThread && !row.text && (!page.length || (rows[i + 1] && full([...page, row], rows[i + 1], false)))) continue;
      if (full(page, row, false)) { groups.push(page); page = []; }
      page.push(row);
    }
    groups.push(page);
  }
  return groups.map(group => ({ text: group.map(row => row.text).join('\n'), userTurns: group.map(row => row.turn),
    firstLine: group[0].lineIndex, lastLine: group[group.length - 1].lineIndex,
    ...(!fromEnd && rowsPerPage > 1 && group[0].continuation && { continuation: group[0].continuation }) }));
}

// Inline Markdown as plain text for the glasses (ui-guards, 2026-12-18): an agent's reply shows `**1.0.436**` and
// backticked names with their markers on a screen that cannot style text. The markers go and the words stay:
// **bold**, __bold__, *italic*, _italic_, ~~strike~~ and `code`. The line count never changes (a fence line keeps its
// '/ ' or '> ' turn prefix and loses the fence; the text inside a fence is left exactly as it is), so page numbers,
// find marks and voice-note line indexes still hold. snake_case, '2 * 3', a '* ' list bullet and a lone asterisk stay.
export function plainMarkdown(text: string): string {
  let fenced = false;
  return text.split('\n').map(line => {
    if (/^(?:[/>] )?\s*(?:```|~~~)/.test(line)) { fenced = !fenced; return line.replace(/^((?:[/>] )?\s*)(?:```|~~~).*$/, '$1'); }
    if (fenced) return line;
    // Code spans first: what is inside is literal, so its asterisks and underscores must survive the emphasis rules.
    const spans: string[] = [];
    let out = line.replace(/`([^`\n]+)`/g, (_, code: string) => `\u0001${spans.push(code) - 1}\u0002`);
    out = out.replace(/\*\*([^*\n]+?)\*\*/g, '$1').replace(/(^|[^\w])__([^_\n]+?)__(?!\w)/g, '$1$2').replace(/~~([^~\n]+?)~~/g, '$1');
    out = out.replace(/(^|[^\w*])\*([^*\s][^*\n]*?)\*(?![\w*])/g, '$1$2').replace(/(^|[^\w])_([^_\s][^_\n]*?)_(?!\w)/g, '$1$2');
    return out.replace(/\u0001(\d+)\u0002/g, (_, i: string) => spans[Number(i)]);
  }).join('\n');
}
