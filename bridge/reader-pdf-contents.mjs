import { MAX_CONTENTS } from './reader-structure.mjs';

export const CONTENTS_PAGES = 15;
const MAX_FRONT_MATTER = 30;
const CONTENTS_HEADING = /^(?:table of contents|contents|sommaire|table des matières|inhaltsverzeichnis|inhalt|[íi]ndice(?: general)?|tabla de contenidos?|contenido|sommario|目录|目錄|目次|목차|차례)\s*[:：]?$/iu;
const ROMAN_PART = /^[IVXLCDM]+\s*[.)]\s+/u;
const PREVIOUS_ROMAN = { V: 'IV', X: 'IX', L: 'XLIX', C: 'XCIX', D: 'CDXCIX', M: 'CMXCIX' };
const NAMED_PART = /^(?:part(?:ie|e)?|teil)\s+(?:[IVXLCDM]+|\d+|\p{L}+)(?=[\s:.-]|$)/iu;
const CHAPTER = /^(?:(?:chapter|chapitre|kapitel|cap[ií]tulo|capitolo)\s+|\d{1,3}[.)]\s+)/iu;
const SUBSECTION = /^(\p{L})[.)]\s+/u;
const INLINE_CHILD = /\s+(?=(?:chapter|chapitre|kapitel|cap[ií]tulo|capitolo)\s+(?:\d|[IVXLCDM]+\b)|\d{1,3}[.)]\s+|\p{L}[.)]\s+)/iu;
const hasLetter = value => /\p{L}/u.test(value);
const normalize = value => value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '');
const FOOTNOTE = /(?<=[\p{L}.!?>)\]])[\d⁰¹²³⁴⁵⁶⁷⁸⁹]{1,4}$/u;
const titleKey = value => normalize(value.replace(FOOTNOTE, ''))
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const RUNNING_HEADER = /^[ \t]*(?:#{1,6}[ \t]+)?[*_]*(?:\d{1,5}[ \t]+[^\n]+?\[\s*vol\.?\s*[\d.:–—-]+\]?|\[?\d{4}\][ \t]+[^\n]+?[ \t]+\d{1,5}\b)[*_]*/i;

function printedRows(pages, count) {
  const rows = [];
  let headingPage = -1, numbered = false;
  let romanPart = '', nextLetter = 'A';
  const kindOf = title => {
    const label = SUBSECTION.exec(title)?.[1];
    // In an alphabetic section sequence C., D. and I. are also Roman numerals.
    if (ROMAN_PART.test(title) &&
        (!romanPart || !label || (PREVIOUS_ROMAN[label] === romanPart && label !== nextLetter))) return 'roman';
    if (NAMED_PART.test(title)) return 'part';
    if (label) return 'letter';
    return CHAPTER.test(title) ? 'chapter' : 'plain';
  };
  const emit = (title, number, x, page, kind) => {
    if (kind === 'part' || kind === 'roman') {
      romanPart = kind === 'roman' ? /^[IVXLCDM]+/.exec(title)[0] : '';
      nextLetter = 'A';
    } else if (romanPart && kind === 'letter') {
      const label = SUBSECTION.exec(title)[1].toUpperCase();
      nextLetter = String.fromCharCode(label.charCodeAt(0) + 1);
    }
    rows.push({ title, number, x, page, kind });
  };
  for (const [page, lines] of pages.entries()) {
    for (const { text, x } of lines) {
      const line = text.normalize('NFKC').trim();
      if (CONTENTS_HEADING.test(line)) {
        if (headingPage < 0) headingPage = page;
        continue;
      }
      if (headingPage < 0 || /^(?:\d+|[ivxlcdm]+)$/i.test(line)) continue;
      // Prefer leaders: each can end a row even when pdf.js merged it into the next row.
      const leaders = line.matchAll(/[.\u00b7\u2024\u2027](?:[ \t]*[.\u00b7\u2024\u2027])+/gu);
      const pageNumber = /\s*(\d{1,5})(?!\d)/y;
      let from = 0;
      const add = (title, digits) => {
        const number = Number(digits);
        if (rows.length >= MAX_CONTENTS || title.length > 200 || !hasLetter(title) ||
            (digits && (number < 1 || number > count))) return;
        let kind = kindOf(title);
        if (kind === 'roman' || kind === 'part') {
          const child = INLINE_CHILD.exec(title);
          if (digits && child) {
            emit(title.slice(0, child.index), undefined, x, page, kind);
            title = title.slice(child.index).trimStart();
            kind = kindOf(title);
          }
        }
        numbered ||= Boolean(digits);
        emit(title, digits ? number : undefined, x, page, kind);
      };
      for (const match of leaders) {
        pageNumber.lastIndex = match.index + match[0].length;
        const number = pageNumber.exec(line);
        if (!number) continue;
        add(line.slice(from, match.index).trim(), number[1]);
        from = pageNumber.lastIndex;
      }
      const tail = line.slice(from).trim();
      const plain = /^(.+?)\s+(\d{1,5})$/.exec(tail);
      if (plain) add(plain[1], plain[2]);
      else if (['roman', 'part'].includes(kindOf(tail))) add(tail);
      else if (tail && numbered) return rows;
      if (rows.length >= MAX_CONTENTS) return rows.slice(0, MAX_CONTENTS);
    }
  }
  return rows;
}

// Match a title for printed-page voting against the PDF's physical lines.
function titleLine(lines, key) {
  return lines.findIndex((line, i) => {
    if (line === key) return true;
    if (!line || !key.startsWith(line + ' ')) return false;
    const continuation = lines.slice(i + 1, i + 3).filter(Boolean);
    return [line, continuation[0]].join(' ') === key || [line, ...continuation].join(' ') === key;
  });
}

function searchablePage(text) {
  return {
    text,
    headerEnd: RUNNING_HEADER.exec(text)?.[0].length ?? 0,
    tokens: [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)]
      .map(match => ({ key: normalize(match[0]), at: match.index, end: match.index + match[0].length })),
  };
}

function titleOffset({ text, headerEnd, tokens }, title) {
  const words = titleKey(title).split(' ');
  for (let i = 0; i + words.length <= tokens.length; i++) {
    const token = tokens[i];
    if (token.at < headerEnd) continue;
    const matches = words.every((word, j) => {
      const key = tokens[i + j].key;
      return key === word || (j === words.length - 1 && key.replace(FOOTNOTE, '') === word);
    });
    if (!matches) continue;
    const last = tokens[i + words.length - 1];
    if (text.slice(token.at, last.end).split(/\r?\n[ \t]*(?:\r?\n[ \t]*)*/).length > 2) continue;
    // Keep Markdown heading offsets at the line start. The text-layer converter
    // can join a section title onto the previous paragraph at the same font size.
    const lineStart = token.at ? text.lastIndexOf('\n', token.at - 1) + 1 : 0;
    return lineStart >= headerEnd && /^[\s#*_>]*$/.test(text.slice(lineStart, token.at)) ? lineStart : token.at;
  }
  return 0;
}

export async function printedContents(front, count, sourceLines, markdown, starts) {
  const rows = printedRows(front, count);
  const numbered = rows.filter(row => row.number).map(row => ({ ...row, key: titleKey(row.title) }));
  if (!numbered.length) return { contents: [], unresolved: false };
  const firstBodyPage = numbered.at(-1).page + 1;
  const votes = new Map(), pageKeys = new Map();
  for (const { number, key } of numbered) {
    for (let index = Math.max(firstBodyPage, number - 1); index < Math.min(count, number + MAX_FRONT_MATTER); index++) {
      if (!pageKeys.has(index)) pageKeys.set(index, (await sourceLines(index))
        .map((line, i) => titleKey(i === 0 ? line.text.replace(RUNNING_HEADER, '') : line.text)));
      if (titleLine(pageKeys.get(index), key) < 0) continue;
      const offset = index - (number - 1);
      if (!votes.has(offset)) votes.set(offset, new Set());
      votes.get(offset).add(number);
    }
  }
  // Two distinct printed pages must agree. Ties leave the numbering ambiguous.
  const ranked = [...votes].sort((a, b) => b[1].size - a[1].size);
  const [offset, matches] = ranked[0] ?? [];
  if (!matches || matches.size < 2 || matches.size === ranked[1]?.[1].size) return { contents: [], unresolved: true };

  const contents = [];
  const renderedPages = new Map();
  const left = Math.min(...rows.map(row => row.x));
  let inPart = false, romanPart = false, parentLevel = 1;
  const targetFor = (title, index) => {
    if (!renderedPages.has(index)) renderedPages.set(index, searchablePage(markdown.slice(starts[index], starts[index + 1])));
    return starts[index] + titleOffset(renderedPages.get(index), title);
  };
  let nextNumber;
  const destinations = rows.map(row => row.number);
  for (let i = rows.length - 1; i >= 0; i--) destinations[i] = nextNumber = destinations[i] ?? nextNumber;
  for (const [i, row] of rows.entries()) {
    const index = destinations[i] - 1 + offset;
    if (!Number.isInteger(index) || index < firstBodyPage || index >= count) continue;
    let level = row.x > left + 8 ? 2 : 1;
    const part = row.kind === 'roman' || row.kind === 'part';
    if (part) {
      inPart = true;
      romanPart = row.kind === 'roman';
      level = 1;
    } else if (row.kind === 'chapter') level = inPart ? 2 : level;
    else if (row.kind === 'letter') level = romanPart ? 2 : parentLevel + 1;
    else if (inPart) level = 2;
    if (row.kind !== 'letter') parentLevel = level;
    contents.push({ title: row.title, level, offset: targetFor(row.title, index) });
  }
  return { contents, unresolved: false };
}

export async function printedContentsFromMarkdown(markdown, starts) {
  const sourceLines = index => markdown.slice(starts[index], starts[index + 1]).split('\n')
    .filter(line => line.trim()).map(line => ({
      x: line.length - line.trimStart().length,
      text: line.trim().replace(/^#{1,6}\s+|[*_]+$/g, '').replace(/^[*_]+/, ''),
    }));
  return printedContents(starts.slice(0, CONTENTS_PAGES).map((_, i) => sourceLines(i)), starts.length, sourceLines, markdown, starts);
}
