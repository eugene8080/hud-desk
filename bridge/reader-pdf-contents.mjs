import { MAX_CONTENTS } from './reader-structure.mjs';

export const CONTENTS_PAGES = 15;
const MAX_FRONT_MATTER = 30;
const CONTENTS_HEADING = /^(?:table of contents|contents|sommaire|table des matières|inhaltsverzeichnis|inhalt|[íi]ndice(?: general)?|tabla de contenidos?|contenido|sommario|目录|目錄|目次|목차|차례)\s*[:：]?$/iu;
const ROMAN_PART = /^[IVXLCDM]+\s*[.)]\s+/u;
const NAMED_PART = /^(?:part(?:ie|e)?|teil)\s+(?:[IVXLCDM]+|\d+|\p{L}+)(?=[\s:.-]|$)/iu;
const CHAPTER = /^(?:(?:chapter|chapitre|kapitel|cap[ií]tulo|capitolo)\s+|\d{1,3}[.)]\s+)/iu;
const SUBSECTION = /^\p{L}[.)]\s+/u;
const INLINE_CHILD = /\s+(?=(?:chapter|chapitre|kapitel|cap[ií]tulo|capitolo)\s+(?:\d|[IVXLCDM]+\b)|\d{1,3}[.)]\s+|\p{L}[.)]\s+)/iu;
const hasLetter = value => /\p{L}/u.test(value);
const isPart = title => ROMAN_PART.test(title) || NAMED_PART.test(title);
const titleKey = value => value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function printedRows(pages, count) {
  const rows = [];
  let headingPage = -1, numbered = false;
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
        if (digits && isPart(title)) {
          const child = INLINE_CHILD.exec(title);
          if (child) {
            rows.push({ title: title.slice(0, child.index), x, page });
            title = title.slice(child.index).trimStart();
          }
        }
        numbered ||= Boolean(digits);
        rows.push({ title, number: digits ? number : undefined, x, page });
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
      else if (isPart(tail)) add(tail);
      else if (tail && numbered) return rows;
      if (rows.length >= MAX_CONTENTS) return rows.slice(0, MAX_CONTENTS);
    }
  }
  return rows;
}

// Match the start of a title line, including titles wrapped across three lines.
function titleLine(lines, key, allowPrefix = false) {
  const matches = line => line === key || (allowPrefix && line.startsWith(key + ' '));
  return lines.findIndex((line, i) => {
    if (matches(line)) return true;
    if (!line || !key.startsWith(line + ' ')) return false;
    const continuation = lines.slice(i + 1, i + 3).filter(Boolean);
    return matches([line, continuation[0]].join(' ')) || matches([line, ...continuation].join(' '));
  });
}

export async function printedContents(front, count, sourceLines, markdown, starts) {
  const rows = printedRows(front, count);
  const numbered = rows.filter(row => row.number).map(row => ({ ...row, key: titleKey(row.title) }));
  if (!numbered.length) return { contents: [], unresolved: false };
  const firstBodyPage = numbered.at(-1).page + 1;
  const votes = new Map(), pageKeys = new Map();
  for (const { number, key } of numbered) {
    for (let index = Math.max(firstBodyPage, number - 1); index < Math.min(count, number + MAX_FRONT_MATTER); index++) {
      if (!pageKeys.has(index)) pageKeys.set(index, (await sourceLines(index)).map(line => titleKey(line.text)));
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
  const left = Math.min(...rows.map(row => row.x));
  let inPart = false, parentLevel = 1;
  const targetFor = (title, index) => {
    const start = starts[index];
    const lines = markdown.slice(start, starts[index + 1]).split('\n');
    const match = titleLine(lines.map(titleKey), titleKey(title), true);
    return match < 0 ? start : start + lines.slice(0, match).reduce((sum, line) => sum + line.length + 1, 0);
  };
  let nextNumber;
  const destinations = rows.map(row => row.number);
  for (let i = rows.length - 1; i >= 0; i--) destinations[i] = nextNumber = destinations[i] ?? nextNumber;
  for (const [i, row] of rows.entries()) {
    const index = destinations[i] - 1 + offset;
    if (!Number.isInteger(index) || index < firstBodyPage || index >= count) continue;
    let level = row.x > left + 8 ? 2 : 1;
    const part = isPart(row.title);
    if (part) {
      inPart = true;
      level = 1;
    } else if (CHAPTER.test(row.title)) level = inPart ? 2 : level;
    else if (SUBSECTION.test(row.title)) level = parentLevel + 1;
    else if (inPart) level = 2;
    if (!SUBSECTION.test(row.title) || part) parentLevel = level;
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
