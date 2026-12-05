import { createHash } from 'node:crypto';
import { matchRanges } from '../app/src/text-match.mjs';
import { MAX_RESULTS, matchesWords, snippetOf } from './search.mjs';

export const textDigest = text => createHash('sha256').update(text).digest('hex');
export const MAX_CONTENTS = 4000;
export const MAX_LINKS = 8000;
export const STRUCTURE_VERSION = 2;

export function markdownStructure(text) {
  const contents = [], links = [], anchors = new Map();
  let fence, previous, offset = 0;
  for (const line of text.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
    }
    if (!fence && !marker) {
      const atx = /^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/.exec(line);
      const setext = previous && /^ {0,3}(=+|-+)\s*$/.exec(line);
      const heading = atx ? { title: atx[2].replace(/[ \t]+#+$/, ''), level: atx[1].length, offset }
        : setext ? { title: previous.line.trim(), level: setext[1][0] === '=' ? 1 : 2, offset: previous.offset } : null;
      if (heading && contents.length < MAX_CONTENTS) {
        heading.title = heading.title.slice(0, 200);
        contents.push(heading);
        const base = heading.title.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replace(/ /g, '-');
        let anchor = base;
        for (let i = 1; anchors.has(anchor); i++) anchor = `${base}-${i}`;
        anchors.set(anchor, heading.offset);
      }
      for (const match of line.matchAll(/(?<!!)\[([^\]]+)\]\(#([^\s)]+)\)/g)) {
        if (links.length >= MAX_LINKS) break;
        links.push({ title: match[1].slice(0, 200), offset: offset + match.index, anchor: match[2] });
      }
      previous = !heading && /^ {0,3}[^\s>#`~|=-]/.test(line) ? { line, offset } : null;
    } else previous = null;
    offset += line.length + 1;
  }
  return { pages: [], contents, links: links.flatMap(({ anchor, ...link }) => {
    try {
      const target = anchors.get(decodeURIComponent(anchor));
      return target === undefined ? [] : [{ ...link, target }];
    } catch { return []; }
  }) };
}

export function structureFor(text, raw) {
  const fallback = markdownStructure(text);
  return {
    pages: raw?.pages ?? fallback.pages,
    contents: raw?.contentsSource || raw?.contents?.length ? raw.contents : fallback.contents,
    ...(raw?.contentsSource && { contentsSource: raw.contentsSource }),
    links: raw?.links?.length ? raw.links : fallback.links,
  };
}

export function pdfHeadingStructure(text, engine, raw) {
  const fallback = markdownStructure(text);
  // Marker already supplies a heading hierarchy. In the text layer, type size
  // can also pick out separators, footnotes and snippets of ordinary prose.
  const contents = engine === 'marker' ? fallback.contents : fallback.contents.flatMap(entry => {
    const title = entry.title.replace(/(?<=\p{L})\d{1,4}$/u, '');
    if (title.length > 120 || !/\p{L}/u.test(title) || /^[^\p{L}\p{N}]*\p{Ll}/u.test(title)) return [];
    return [{ ...entry, title }];
  });
  return {
    pages: raw?.pages ?? fallback.pages,
    contents: engine === 'marker' || contents.length >= 3 ? contents : [],
    contentsSource: 'headings',
    links: raw?.links?.length ? raw.links : fallback.links,
  };
}

// Convert Marker's zero-based page delimiters into offsets in the text that will actually be saved.
export function markerPages(source) {
  const text = source.replace(/\r\n?/g, '\n');
  const marks = [...text.matchAll(/^\{(\d+)\}-{48}[ \t]*(?:\n|$)/gm)];
  if (!marks.length || text.slice(0, marks[0].index).trim() || marks.some((mark, i) => Number(mark[1]) !== i)) return { markdown: text, pages: [] };
  let markdown = '';
  const pages = marks.map((mark, i) => {
    if (markdown) markdown += '\n\n';
    const offset = markdown.length;
    markdown += text.slice(mark.index + mark[0].length, marks[i + 1]?.index).trim();
    return offset;
  });
  return markdown ? { markdown: `${markdown}\n`, pages } : { markdown: text, pages: [] };
}

function location(structure, offset) {
  if (structure.pages.length) {
    let low = 0, high = structure.pages.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (structure.pages[mid] <= offset) low = mid + 1;
      else high = mid;
    }
    return { page: Math.max(1, low) };
  }
  let current;
  for (const entry of structure.contents) {
    if (entry.offset <= offset && (!current || entry.offset >= current.offset)) current = entry;
  }
  return current ? { section: current.title } : {};
}

// Search in the stored text, independent of the glasses font. Bound matching work per chunk and
// retain a little overlap for phrases crossing a chunk boundary. A result points to the match.
export function findInDocument(text, structure, words) {
  const results = [];
  const chunk = 600;
  for (let start = 0; start < text.length; start += chunk) {
    const sample = text.slice(start, start + chunk + 120);
    if (!matchesWords(sample, words)) continue;
    const hits = matchRanges(sample, words);
    for (const [at] of words.length === 1 ? hits : hits.slice(0, 1)) {
      if (at >= chunk) continue;
      const offset = start + at;
      const lineStart = offset ? text.lastIndexOf('\n', offset - 1) + 1 : 0;
      const newline = text.indexOf('\n', offset);
      const lineEnd = newline < 0 ? text.length : newline;
      const from = Math.max(lineStart, offset - 26), to = Math.min(lineEnd, offset + 100);
      const excerpt = snippetOf([text.slice(from, to)], words);
      results.push({ offset, snippet: `${from > lineStart ? '…' : ''}${excerpt}${to < lineEnd ? '…' : ''}`, ...location(structure, offset) });
      if (results.length >= MAX_RESULTS) return results;
    }
  }
  return results;
}

export const bookmarkLabel = (text, offset) => text.slice(offset, offset + 180).trimStart()
  .replace(/^#{1,6}\s+/, '').replace(/\s+/gu, ' ').trim().slice(0, 72);

export function moveBookmarks(bookmarks, text, previousLength) {
  return (bookmarks ?? []).map(bookmark => {
    const estimate = Math.round(bookmark.offset * text.length / Math.max(1, previousLength));
    const anchor = bookmark.anchor;
    const after = anchor ? text.indexOf(anchor, estimate) : -1;
    const before = anchor ? text.lastIndexOf(anchor, estimate) : -1;
    const offset = before < 0 ? (after < 0 ? estimate : after)
      : after < 0 || estimate - before <= after - estimate ? before : after;
    return { ...bookmark, offset: Math.min(text.length, offset) };
  });
}
