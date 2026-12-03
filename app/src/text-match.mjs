// Text matching for Find and Search (2026-12-02; Eugene: "Ctrl F and F3 allow searching on the main
// Code/message/email/reader/AI chat menus"). One rule shared by the app (list find, reader find, the demo's
// search) and the bridge (bridge/search.mjs), so an item the bridge finds is found again on its own pages:
// - Case and accents are ignored: 'cafe' finds 'Café' and 'CAFÉ'. NFKD splits a letter from its accent marks
//   (U+0301 and the rest of Unicode category M), which are dropped; NFKD also folds compatibility forms, so a
//   full-width 'ＡＢＣ' finds 'abc'. Letters that NFKD does not split stay as they are ('ß', 'ø', 'ł').
// - Every word of the query must appear, in any order (Gmail's and Beeper's own rule for their searches).
//   A query with no space is one word, so CJK text (no spaces between words) matches as a substring.

// The longest query the app sends and the bridge takes, in UTF-16 units (a sentence, not a document).
export const MAX_QUERY_CHARS = 100;

const MARKS = /\p{M}+/gu;

// The form both sides compare: NFKD without marks, lower case.
export function foldText(text) {
  return String(text ?? '').normalize('NFKD').replace(MARKS, '').toLowerCase();
}

// The words of a query, folded, each once, in typed order. An empty or blank query has none.
export function queryWords(query) {
  return [...new Set(foldText(query).split(/\s+/u).filter(Boolean))];
}

// True when every word appears in `text` (folded). No words: no match (an empty query finds nothing).
export function matchesWords(text, words) {
  if (!words.length) return false;
  const folded = foldText(text);
  return words.every(word => folded.includes(word));
}

// A line folded one code point at a time: at[k] = the index in `line` of the character that folded to
// mapped[k] (at[mapped.length] = line.length), so a folded position maps back to the original text, whose
// length NFKD can change.
function foldMap(line) {
  let mapped = '';
  const at = [];
  let index = 0;
  for (const ch of line) {
    const part = foldText(ch);
    for (let k = 0; k < part.length; k++) at.push(index);
    mapped += part;
    index += ch.length;
  }
  at.push(index);
  return { mapped, at };
}

// Every place a query word appears in `text`, as [start, end) offsets into `text` (UTF-16), in order, with
// overlapping or touching places joined. Line by line: only a line holding a word is folded character by
// character. The find marks on a reader page use it (2026-12-02: pixel fonts box these characters, native text
// puts markers around them).
export function matchRanges(text, words) {
  const ranges = [];
  if (!words.length) return ranges;
  let base = 0;
  for (const line of String(text ?? '').split('\n')) {
    const folded = foldText(line);
    if (words.some(word => folded.includes(word))) {
      const { mapped, at } = foldMap(line);
      const hits = [];
      for (const word of words) {
        for (let i = mapped.indexOf(word); i >= 0; i = mapped.indexOf(word, i + 1)) hits.push([at[i], at[i + word.length]]);
      }
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [start, end] of hits) {
        const last = ranges.at(-1);
        if (last && base + start <= last[1]) last[1] = Math.max(last[1], base + end);
        else if (end > start) ranges.push([base + start, base + end]);
      }
    }
    base += line.length + 1;
  }
  return ranges;
}

// `text` with `open` before and `close` after every match (matchRanges). Line breaks are kept, so line
// numbers do not move.
export function markMatches(text, words, open, close) {
  const source = String(text ?? '');
  const ranges = matchRanges(source, words);
  if (!ranges.length) return source;
  let out = '', from = 0;
  for (const [start, end] of ranges) {
    out += source.slice(from, start) + open + source.slice(start, end) + close;
    from = end;
  }
  return out + source.slice(from);
}

// A single-line excerpt of `text` around the first place any query word appears, for a status row: up to
// `width` characters, starting `before` characters ahead of the match (moved to the start of a word), with
// '...' where text was cut (three full stops: two pixel fonts have no '…'). '' when no word appears.
// The search runs line by line, so only the line that matches is folded character by character.
export function matchSnippet(text, words, { width = 120, before = 30 } = {}) {
  if (!words.length) return '';
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const folded = foldText(line);
    if (!words.some(word => folded.includes(word))) continue;
    const { mapped, at } = foldMap(line);
    const hits = words.map(word => mapped.indexOf(word)).filter(hit => hit >= 0);
    if (!hits.length) continue; // folding per character differed from the whole line (rare); try the next
    const start = at[Math.min(...hits)];
    let from = Math.max(0, start - before);
    // Start at a word: skip forward to the character after the first space, unless that passes the match.
    if (from > 0) {
      const space = line.slice(from, start).search(/\s/u);
      if (space >= 0) from += space + 1;
    }
    const excerpt = line.slice(from, from + width).replace(/\s+/gu, ' ').trim();
    return `${from > 0 ? '...' : ''}${excerpt}${from + width < line.length ? '...' : ''}`;
  }
  return '';
}

// One line of `text` from its start (no match needed): a row's fallback snippet.
export function leadSnippet(text, width = 120) {
  const line = String(text ?? '').replace(/\s+/gu, ' ').trim();
  return line.length > width ? `${line.slice(0, width)}...` : line;
}
