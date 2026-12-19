import { createHash } from 'node:crypto';

// Only interactive, cursor-marked menus qualify here. Plain replies have a separate
// parser and send path with an empty-composer check.
// Claude Code's question dialog (AskUserQuestion) has its own parser and kind 'ask' (parseAskDialog below);
// every other numbered menu (permission prompts, Codex menus) keeps the original parser unchanged.
export function parseChoices(lines, columns) {
  if (askFooter(lines) >= 0) return parseAskDialog(lines, columns);
  return parseNumberedMenu(lines);
}

function parseNumberedMenu(lines) {
  const selected = lines.findLastIndex((line) => /^\s*[›❯]\s*\d+[.)]\s+\S/.test(line));
  if (selected < 0) return null;
  const pattern = /^\s*(?:[›❯]\s*)?(\d+)[.)]\s+(.+?)\s*$/;
  // Claude's AskUserQuestion has wrapped descriptions and a separate final
  // "Chat about this" row. Its native footer proves these are interactive rows.
  const footer = lines.findIndex((line, i) => i > selected && /Enter to select.*Esc to cancel/i.test(line));
  let start = selected;
  while (start > 0 && pattern.test(lines[start - 1])) start--;
  if (footer >= 0) {
    for (let i = selected; i >= 0; i--) {
      if (pattern.exec(lines[i])?.[1] === '1') { start = i; break; }
      if (i < selected && lines[i].trim() && !/^\s/.test(lines[i]) && !/^─{3,}/.test(lines[i]) && !pattern.test(lines[i])) break;
    }
  }
  let end = selected + 1;
  while (end < lines.length && pattern.test(lines[end])) end++;
  if (footer >= 0) end = footer;
  // Claude echoes a sent message with the same ❯ marker (Codex: ›), so a typed
  // "❯ 1) … / 2) …" list looks like a cursor menu. A live menu is the bottom UI:
  // a later reply (●/⏺), another prompt row or the input-box footer means these
  // rows are sent history or an unsent draft, never choices.
  if (lines.slice(end).some(l => /^\s*(?:[●⏺]|[›❯])|⏵⏵|\? for shortcuts|shift\+tab to cycle/i.test(l))) return null;
  const options = [];
  for (const line of lines.slice(start, end)) {
    const match = line.match(pattern);
    if (match) options.push({ value: match[1], label: match[2] });
    else if (footer >= 0 && line.trim() && !/^\s*─{3,}/.test(line)) {
      // Only indented continuation text belongs to an option. Unexpected rows
      // invalidate the layout instead of becoming an accidental approval.
      if (!options.length || !/^\s+\S/.test(line)) return null;
      options.at(-1).description = [options.at(-1).description, line.trim()].filter(Boolean).join(' ');
    }
  }
  if (options.length < 2 || options.length > 9 || options.some((o, i) => Number(o.value) !== i + 1)) return null;
  // Include the screen context to invalidate an old selection even if the next
  // question reuses exactly the same option labels. Ignore cursor movement.
  let questionLines = lines.slice(0, start);
  const divider = questionLines.findLastIndex(line => /^\s*─{3,}/.test(line));
  if (divider >= 0) questionLines = questionLines.slice(divider + 1);
  questionLines = questionLines.map(line => line.replace(/^\s*[│|]\s?/, '').trim());
  const question = questionLines.slice(-8).join('\n').trim();
  const context = JSON.stringify({ question: questionLines.join('\n'), options });
  const id = createHash('sha256').update(context).digest('hex');
  return { id, options, question };
}

export function validateChoice(menu, id, value) {
  if (!menu || menu.id !== id) {
    throw Object.assign(new Error('Question changed. Reopen the thread before choosing.'), { code: 'menu-changed' });
  }
  if (!menu.options.some((option) => option.value === value)) {
    throw Object.assign(new Error('Unknown choice'), { code: 'unknown-choice' });
  }
  return value;
}

const textItem = /^( {0,3})(?:(\d+|[a-z])[.)]|\((\d+|[a-z])\))[ \t]+(\S.*)$/i;
const fenceLine = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const tableRow = /^\s*\||\s\|\s|\|\s*$/;
const completedHeading = /\b(?:completed|done|finished|implemented|changes made|what (?:i|we) (?:did|changed))\b/i;
const completedItem = /^(?:added|built|changed|checked|completed|confirmed|created|deployed|fixed|implemented|merged|passed|removed|ran|shipped|tested|updated|verified)\b/i;
const choiceFooter = /^(?:(?:please\s+)?(?:reply|choose|pick|select|let me know|tell me|say|enter|type)\b|which\b|what (?:would|do)\b)/i;

// Reader messages have a role prefix on their first line and a two-space
// continuation prefix. Read only the final assistant message of the live turn.
export function parseTextChoices(conversation, revision = '') {
  const lines = conversation.split('\n');
  const start = lines.findLastIndex(line => /^(?:> |\/ )/.test(line));
  if (start < 0 || !lines[start].startsWith('> ')) return null;
  const reply = lines.slice(start).map(line => line.slice(2).trimEnd());
  while (reply.length && !reply.at(-1)) reply.pop();

  // Track fenced Markdown before considering any candidate. A closing fence or
  // table after a list also means that list is not the reply's final block.
  const available = [];
  let fence = '';
  for (const line of reply) {
    const marker = fenceLine.exec(line);
    available.push(!fence && !marker && !tableRow.test(line));
    if (marker && !fence) fence = marker[1];
    else if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = '';
  }

  let end = reply.length;
  const tail = reply.at(-1)?.trim() || '';
  if (tail.length <= 96 && choiceFooter.test(tail) && /^\S/.test(reply.at(-1))) {
    end--;
    while (end > 0 && !reply[end - 1]) end--;
  }
  let first = end;
  while (first > 0 && available[first - 1] &&
      (!reply[first - 1] || textItem.test(reply[first - 1]) || /^ {3,}\S/.test(reply[first - 1]))) first--;
  while (first < end && !reply[first]) first++;
  if (first >= end || !textItem.test(reply[first])) return null;
  const lead = reply.slice(0, first).findLast(line => line.trim())?.trim() || '';
  if (completedHeading.test(lead) || (first > 0 && !available[first - 1] && tableRow.test(reply[first - 1]))) return null;

  const options = [];
  let letters, indent, continuationIndent;
  for (let i = first; i < end; i++) {
    if (!reply[i]) continue;
    const item = textItem.exec(reply[i]);
    if (item) {
      const token = item[2] ?? item[3];
      const isLetter = /^[a-z]$/i.test(token);
      letters ??= isLetter;
      indent ??= item[1];
      const number = isLetter ? token.toLowerCase().charCodeAt(0) - 96 : Number(token);
      if (letters !== isLetter || item[1] !== indent || number !== options.length + 1 || options.length === 9) return null;
      options.push({ value: String(number), label: item[4] });
      continuationIndent = item[0].length - item[4].length;
    } else if (options.length && /^ +/.exec(reply[i])?.[0].length >= continuationIndent && reply[i - 1]) {
      options.at(-1).label += ` ${reply[i].trim()}`;
    } else return null;
  }
  if (options.length < 2 || options.every(option => completedItem.test(option.label))) return null;
  const id = createHash('sha256').update(JSON.stringify(['text', revision, conversation])).digest('hex');
  return { kind: 'text', id, question: lead.length <= 160 && /[:?]$/.test(lead) ? lead : '', options };
}

// ---------------------------------------------------------------------------------------------------------
// Claude Code's question dialog (AskUserQuestion), worker coding-ask-dialog 2026-12-11.
//
// Modelled on Claude Code's own select code (read from the installed build, 2026-12-11; no live dialog was
// opened): a digit key selects option N only while the cursor is on a plain row. On the 'Type something' row
// (a text input) the select ignores digits, so they are TYPED into that row. HUD Desk sent each choice as a
// bare digit, so a click on option 4 moved the cursor into the text row and the next clicks typed '5', '1',
// '4' as text (Eugene's G2 report, 2026-12-11). A choice in this dialog is therefore never a digit: the bridge
// moves the cursor with arrow keys, checks the screen, then presses Enter (bridge/orca.mjs choose).
//
// Screen shape (wide; the same rows wrap in a narrow pane such as Orca's chat view, 10-40 columns):
//   ← ☐ Scope  ☐ Data  ✔ Submit →          several questions: a tab bar ('☒' = answered)
//   ☐ Scope                                 one question: its header chip
//   Which data should the page use?          the question
//   ❯ 1. Index data (Recommended)            ❯ = the cursor
//        Uses the index feed.                 description, indented
//     2. ETF standings
//     3. Type something.                     free text row (placeholder 'Type something.'; multiSelect 'Type something')
//   ────────
//     4. Chat about this                     single-select only
//   Enter to select · ↑/↓ to navigate · Esc to cancel     (several questions: 'Tab/Arrow keys to navigate')
// multiSelect rows read '❯ 1. [ ] Label' / '[✔]', followed by a 'Submit' (last question) or 'Next' row that
// the cursor reaches with Down from the last option. After the last question Claude Code shows 'Review your
// answers' with '1. Submit answers' / '2. Cancel'.

const OPTION = /^\s*(?:[›❯]\s*)?(\d+)[.)]\s+(.+?)\s*$/;
const POINTER = /^\s*[›❯]/;
const SUBMIT_ROW = /^\s*(?:[›❯]\s*)?(Submit|Next)\s*$/;
const DIVIDER = /^\s*[─━]{3,}\s*$/;
const CHECKBOX = /^\[([ ✔√×xX✓])\]\s+/;
const FREE_TEXT = /^Type something\.?$/i;
const FOOTER = /Enter to select\b.*\bEsc to cancel/i;
// A sent message or a later reply below the dialog means the rows are history, not a live dialog.
const LATER_UI = /^\s*(?:[●⏺]|[›❯])|⏵⏵|\? for shortcuts|shift\+tab to cycle/i;

// The dialog's hint line, joined over up to FOOTER_ROWS rows because a narrow pane wraps it (a 10-column pane
// puts one or two words on a row). The LAST such footer counts. -1 if none.
const FOOTER_ROWS = 10;
export function askFooter(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!/\bEnter\b/i.test(lines[i])) continue;
    if (FOOTER.test(lines.slice(i, i + FOOTER_ROWS).map(l => l.trim()).join(' '))) return i;
  }
  return -1;
}

// The last row of the footer that starts at `start`.
function footerEnd(lines, start) {
  for (let j = start; j < Math.min(lines.length, start + FOOTER_ROWS); j++) {
    if (FOOTER.test(lines.slice(start, j + 1).map(l => l.trim()).join(' '))) return j;
  }
  return start;
}

// True while a Claude Code question dialog is on the screen, even one this parser cannot read (a pane too
// narrow for its rows). Typed text must never reach such a screen.
export function askDialogOnScreen(lines) {
  return askFooter(lines) >= 0;
}

// The screen's width: the pane's columns when Orca gives them, else the longest row.
function screenWidth(lines, columns) {
  if (Number.isSafeInteger(columns) && columns > 0) return columns;
  return Math.max(0, ...lines.map(l => l.trimEnd().length));
}

// Word wrap left `prev` full: the next row's first word would not have fitted after it, so the next row
// continues the same sentence. A short row (a wide pane) is never joined with the row below.
function wrapped(prev, next, width) {
  const word = next.trim().split(/\s+/)[0] || '';
  return width > 0 && prev.trimEnd().length + 1 + word.length > width;
}

// Strip a right-hand preview box ('│ …') from an option row of the preview layout.
const noPreview = line => line.replace(/\s{2,}[│┃╭╮╰╯].*$/, '');

export function parseAskDialog(lines, columns) {
  const footer = askFooter(lines);
  if (footer < 0) return null;
  if (lines.slice(footerEnd(lines, footer) + 1).some(l => LATER_UI.test(l))) return null;
  const width = screenWidth(lines, columns);
  // The option rows: back from the footer to the last row numbered '1.'.
  let start = -1;
  for (let i = footer - 1; i >= 0; i--) {
    const m = OPTION.exec(noPreview(lines[i]));
    if (m?.[1] === '1') { start = i; break; }
  }
  if (start < 0) return null;
  const options = [];
  // labelCol: where the option's label starts; a wrapped label continues at that column, its description
  // is a separate block.
  let highlighted = null, continuesLabel = false, prevRow = '', labelCol = -1;
  for (let i = start; i < footer; i++) {
    const line = noPreview(lines[i]);
    if (!line.trim() || DIVIDER.test(line) || /^\s*[╭╰][─━]+[╮╯]\s*$/.test(line)) { continuesLabel = false; continue; }
    const m = OPTION.exec(line);
    const submit = SUBMIT_ROW.exec(line);
    if (m) {
      if (Number(m[1]) !== options.length + 1) return null;
      const label = m[2];
      const option = { value: m[1], label };
      const box = CHECKBOX.exec(label);
      if (box) { option.checked = box[1] !== ' '; option.label = label.slice(box[0].length); }
      if (POINTER.test(line)) highlighted = option.value;
      options.push(option);
      continuesLabel = true; prevRow = line;
      labelCol = line.lastIndexOf(m[2]) + (box ? box[0].length : 0);
      continue;
    }
    if (submit && options.length) {
      const option = { value: 'submit', label: submit[1], submit: true };
      if (POINTER.test(line)) highlighted = 'submit';
      options.push(option);
      continuesLabel = false;
      continue;
    }
    // Only indented text belongs to an option; anything else is an unknown layout, never an approval.
    if (!options.length || !/^\s+\S/.test(line) || options.at(-1).submit) return null;
    const option = options.at(-1);
    const indent = line.length - line.trimStart().length;
    if (continuesLabel && !option.description && indent === labelCol && wrapped(prevRow, line, width)) {
      option.label = `${option.label} ${line.trim()}`;
    } else {
      // Description rows (also wrapped ones) join with a space.
      option.description = option.description ? `${option.description} ${line.trim()}` : line.trim();
      continuesLabel = false;
    }
    prevRow = line;
  }
  const numbered = options.filter(o => !o.submit);
  if (numbered.length < 2 || numbered.length > 20 || highlighted === null) return null;
  const multiSelect = numbered.some(o => o.checked !== undefined);
  // A 'Submit'/'Next' row belongs to multiSelect only (rows with checkboxes); anywhere else it is unknown.
  if (options.some(o => o.submit) && !multiSelect) return null;
  for (const o of numbered) if (FREE_TEXT.test(o.label)) o.freeText = true;
  // Without a free-text row this is the review page ('Submit answers' / 'Cancel') or another Claude Code
  // select with the same footer: still an arrow-key dialog.
  // The question: rows after the last divider above the options, without the tab bar and header chip.
  let top = lines.slice(0, start);
  const divider = top.findLastIndex(l => DIVIDER.test(l));
  if (divider >= 0) top = top.slice(divider + 1);
  let tabs, header;
  const body = [];
  for (const raw of top) {
    const line = raw.replace(/^\s*[│|]\s?/, '');
    if (/←.*→/.test(line) && /[☐☒□■✔√]/.test(line)) { tabs = line.trim(); continue; }
    const chip = /^\s*[☐☒□■]\s+(.+?)\s*$/.exec(line);
    if (chip && !header && !body.some(l => l.trim())) { header = chip[1]; continue; }
    // Rejoin the question's wrapped rows (narrow pane); keep its own line breaks.
    if (body.length && body.at(-1).trim() && line.trim() && wrapped(body.at(-1), line, width)) {
      body[body.length - 1] = `${body.at(-1).trimEnd()} ${line.trim()}`;
    } else body.push(line);
  }
  const question = body.map(l => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const review = /Review your answers/i.test(question);
  // Cursor movement and ticks are not part of the identity; the question, the options and their order are.
  const context = JSON.stringify({ kind: 'ask', question, tabs: tabs?.replace(/[☐☒□■✔√]/g, ''),
    options: options.map(({ value, label, description }) => ({ value, label, description })) });
  const id = createHash('sha256').update(context).digest('hex');
  return { id, kind: 'ask', question, options, highlighted, multiSelect,
    ...(header ? { header } : {}), ...(tabs ? { tabs } : {}), ...(review ? { review: true } : {}) };
}

// The key bytes that move the dialog's cursor from `from` to `to` (option values; 'submit' is the row after
// the last option). Arrow keys only: never a digit, which the free-text row would type as text.
export const KEY_DOWN = '\x1b[B', KEY_UP = '\x1b[A', KEY_ENTER = '\r';
export function askMoveKeys(menu, from, to) {
  const at = value => menu.options.findIndex(o => o.value === value);
  const a = at(from), b = at(to);
  if (a < 0 || b < 0) throw Object.assign(new Error('Unknown choice'), { code: 'unknown-choice' });
  return (b > a ? KEY_DOWN : KEY_UP).repeat(Math.abs(b - a));
}

// Text for the free-text row: one line, no control bytes (an Escape would cancel the dialog, a CR or LF
// would submit early), at most 2000 characters.
export function askFreeText(text) {
  const clean = String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 2000) throw Object.assign(new Error('Type the answer first. Nothing sent.'), { code: 'text-required' });
  return clean;
}

// Does the free-text row, as the screen shows it now, hold this text? Compared without spaces because a
// narrow pane wraps it; a long answer is compared on the part the screen shows.
export function askShowsText(menu, value, text) {
  const option = menu?.options.find(o => o.value === value);
  if (!option) return false;
  const squash = s => String(s).replace(/\s+/g, '');
  const shown = squash(`${option.label}${option.description ?? ''}`);
  const want = squash(text);
  if (!shown || !want) return false;
  return shown.startsWith(want) || (shown.length >= 12 && want.startsWith(shown.replace(/…$/, '')));
}
