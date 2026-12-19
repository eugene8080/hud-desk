// The Reader's contents from Markdown headings: shared by the bridge (bridge/reader-structure.mjs) and the phone app,
// which builds the same contents for a page pasted with no PC (app/src/reader-paste.ts, 2026-12-19, worker
// reader-paste). Plain ES module with no Node or DOM import.
export const MAX_CONTENTS = 4000;
export const MAX_LINKS = 8000;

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
