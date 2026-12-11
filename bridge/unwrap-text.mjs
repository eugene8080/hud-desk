// Test the original rows, even after several of them have been joined.
// joins(line, next, index) answers a falsy value (keep the break), any other truthy value (join with one
// space), or a string: the separator itself ('' joins a token the screen cut in the middle, 2026-12-11).
const separatorOf = answer => typeof answer === 'string' ? answer : answer ? ' ' : null;
export function joinSoftLines(lines, joins) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    let paragraph = lines[i];
    let separator;
    while (i + 1 < lines.length && (separator = separatorOf(joins(lines[i], lines[i + 1], i))) !== null) {
      paragraph = paragraph.trimEnd() + separator + lines[++i].trimStart();
    }
    out.push(paragraph);
  }
  return out;
}

const FENCE = /^\s*(\x60{3,}|~{3,})(.*)$/;
export const LIST_ITEM = /^(?:[-*+•]|\d+[.)])(?:\s+|$)/u;
const SETEXT = /^(?:=+|-+) *$/;
// A table or box row: a pipe or any box-drawing or block character (U+2500-U+259F), anywhere in the row
// (2026-12-11: box tops and bottoms such as '╭───╮' too, not only the '│' rows).
const STRUCTURE = /^(?:\s|#|\/\s|[❯›●⏺]|\[Image \d+\]\s*$|\[(?:!?\[|[^\]]+\]:)|<[/!\w]|(?:─{3,}|[*_-]{3,})\s*$)|[|\u2500-\u259f]/u;
const HARD_BREAK = /(?: {2,}|\\)$/;

// Saved text can contain lazy list and quote continuations. Terminal text has
// screen columns and hanging indents that can identify a wrapped list item.
export function reflowProse(lines, reflow, { terminal = false } = {}) {
  const out = [];
  let start = 0, fence = '', inListOrQuote = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], trimmed = line.trim();
    const content = terminal ? trimmed : line;
    const delimiter = FENCE.exec(line);
    if (delimiter) {
      const [, marker, suffix] = delimiter;
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length && !suffix.trim()) fence = '';
    }
    if (!trimmed || /^#{1,6}\s/.test(content)) inListOrQuote = false;
    else if (trimmed.startsWith('>') || (!terminal && LIST_ITEM.test(trimmed))) inListOrQuote = true;
    const next = lines[i + 1] || '';
    if (delimiter || fence || inListOrQuote || !trimmed || STRUCTURE.test(content) ||
        SETEXT.test(content) || SETEXT.test(terminal ? next.trim() : next)) {
      if (start < i) for (const row of reflow(lines.slice(start, i), start)) out.push(row);
      out.push(line);
      start = i + 1;
    }
  }
  if (start < lines.length) for (const row of reflow(lines.slice(start), start)) out.push(row);
  return out;
}

export const canJoinProse = line => !HARD_BREAK.test(line);

export function trimBlankRows(text) {
  const first = text.search(/\S/);
  if (first < 0) return '';
  const end = text.indexOf('\n', text.trimEnd().length);
  return text.slice(text.lastIndexOf('\n', first) + 1, end < 0 ? undefined : end);
}

export function unwrapUserText(text) {
  const lines = trimBlankRows(text.replace(/\r\n?/g, '\n')).split('\n');
  const width = line => [...line.trimEnd()].length;
  return reflowProse(lines, paragraph => {
    const longest = paragraph.reduce((max, line) => Math.max(max, width(line)), 0);
    if (longest < 60) return paragraph;
    // Lowercase continuation is evidence that this was one sentence. The
    // threshold is relative to the current paragraph, not to the whole turn.
    return joinSoftLines(paragraph, (line, next) => width(line) >= longest * 0.6 &&
      canJoinProse(line) && canJoinProse(next) && !/[.!?…:][”’"')\]]*\s*$/u.test(line) && /^\p{Ll}/u.test(next));
  }).join('\n');
}
