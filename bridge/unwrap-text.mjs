// Test the original rows, even after several of them have been joined.
export function joinSoftLines(lines, joins) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    let paragraph = lines[i];
    while (i + 1 < lines.length && joins(lines[i], lines[i + 1], i)) {
      paragraph = paragraph.trimEnd() + ' ' + lines[++i].trimStart();
    }
    out.push(paragraph);
  }
  return out;
}

const FENCE = /^\s*(\x60{3,}|~{3,})(.*)$/;
const LIST_OR_QUOTE = /^(?:[-*+•]|\d+[.)])(?:\s|$)|^>/u;
const SETEXT = /^(?:=+|-+) *$/;
const STRUCTURE = /^(?:\s|#|\/\s|[❯›●⏺]|\[Image \d+\]\s*$|\[(?:!?\[|[^\]]+\]:)|<[/!\w]|(?:─{3,}|[*_-]{3,})\s*$)|[|│┃]/u;
const HARD_BREAK = /(?: {2,}|\\)$/;

// Work only within prose runs. Lists and quotes may have unmarked continuation
// lines, so keep the rest of their block until a blank line or a new heading.
export function reflowProse(lines, reflow) {
  const out = [];
  let start = 0, fence = '', inListOrQuote = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], trimmed = line.trim();
    const delimiter = FENCE.exec(line);
    if (delimiter) {
      const [, marker, suffix] = delimiter;
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length && !suffix.trim()) fence = '';
    }
    if (!trimmed || /^#{1,6}\s/.test(line)) inListOrQuote = false;
    else if (LIST_OR_QUOTE.test(trimmed)) inListOrQuote = true;
    if (delimiter || fence || inListOrQuote || !trimmed || STRUCTURE.test(line) ||
        SETEXT.test(line) || SETEXT.test(lines[i + 1] || '')) {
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
