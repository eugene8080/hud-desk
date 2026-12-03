// Find in a module list and the match rule shared with the bridge's content search (2026-12-02; Eugene: "I also
// want Ctrl F and F3 allow searching on the main Code/message/email/reader/AI chat menus"). The pure parts:
// app/src/text-match.mjs and app/src/list-find.ts. The glasses side is in tests/ui.test.mjs ('List find', 'Search').
// Invented text only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import * as match from '../app/src/text-match.mjs';

const listFind = {};
// Objects made inside the vm context have its own prototypes: compare their JSON.
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/list-find.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: listFind, require: name => ({ './text-match.mjs': match })[name] });

test('the match rule: every word, any order, case and accents ignored; CJK as a substring; no words, no match', () => {
  const words = match.queryWords('  Café   INVOICE café ');
  assert.deepEqual(words, ['cafe', 'invoice']);
  assert.equal(match.matchesWords('The invoice from the CAFÉ', words), true);
  assert.equal(match.matchesWords('the cafe menu', words), false, 'one word missing');
  assert.equal(match.matchesWords('Ｆｕｌｌ width', match.queryWords('full')), true, 'NFKD folds full-width letters');
  assert.equal(match.matchesWords('会議の議事録を送ります', match.queryWords('議事録')), true);
  assert.equal(match.matchesWords('anything', match.queryWords('   ')), false);
  assert.equal(match.MAX_QUERY_CHARS, 100);
});

test('a snippet: the line of the first match, from a word start ahead of it, cut with three full stops; accents kept', () => {
  const words = match.queryWords('cafe');
  const text = 'First line has nothing.\nA long opening about the weather and the walk before we reached the Café on the corner for lunch and a rest';
  const snippet = match.matchSnippet(text, words, { width: 50, before: 20 });
  assert.match(snippet, /^\.\.\.\S/);
  assert.ok(snippet.includes('Café'), snippet);
  assert.ok(snippet.endsWith('...'), snippet);
  assert.ok(snippet.length <= 50 + 6, snippet.length);
  assert.equal(match.matchSnippet('no hit here', words), '');
  assert.equal(match.matchSnippet('Café at the start', words), 'Café at the start');
  assert.equal(match.leadSnippet('  one\n two  ', 120), 'one two');
});

// A list of `count` rows 'Row <n>' over pages of `size`, as Find sees them: item rows from screen row `first`.
function pages(count, size, first = 2) {
  const loads = [];
  const page = p => {
    const rows = Array.from({ length: size }, (_, i) => p * size + i).filter(n => n < count)
      .map((n, i) => ({ row: first + i, text: `Row ${n + 1} ${n % 7 === 3 ? 'needle' : ''}` }));
    return rows.length ? { rows, hasMore: (p + 1) * size < count } : null;
  };
  return { loads, load: async p => { loads.push(p); return page(p); } };
}

test('find step forward: the rest of this page, the next pages, then a wrap through the pages before and this page', async () => {
  const words = match.queryWords('needle'); // rows 4, 11, 18, 25 (n % 7 === 3)
  const list = pages(27, 8);
  // From page 0 row 2 (Row 1), not counting the cursor's row: Row 4 on page 0 (screen row 5).
  same(await listFind.findStep({ page: 0, row: 2, step: 1, inclusive: false, words, load: list.load, maxPages: 10 }), { page: 0, row: 5, wrapped: false });
  // From Row 4 itself (exclusive): Row 11 on page 1 (index 10 -> screen row 2 + 2).
  same(await listFind.findStep({ page: 0, row: 5, step: 1, inclusive: false, words, load: list.load, maxPages: 10 }), { page: 1, row: 4, wrapped: false });
  // Typing (inclusive): the cursor's own row counts.
  same(await listFind.findStep({ page: 0, row: 5, step: 1, inclusive: true, words, load: list.load, maxPages: 10 }), { page: 0, row: 5, wrapped: false });
  // From the last match (Row 25, page 3 screen row 2): wraps to Row 4 on page 0.
  same(await listFind.findStep({ page: 3, row: 2, step: 1, inclusive: false, words, load: list.load, maxPages: 10 }), { page: 0, row: 5, wrapped: true });
  // One match only: F3 on it wraps back to it.
  const single = pages(8, 8);
  same(await listFind.findStep({ page: 0, row: 5, step: 1, inclusive: false, words, load: single.load, maxPages: 10 }), { page: 0, row: 5, wrapped: true });
});

test('find step backward: the rows above, the pages before, then a wrap from the last page read', async () => {
  const words = match.queryWords('needle');
  const list = pages(27, 8);
  same(await listFind.findStep({ page: 1, row: 6, step: -1, inclusive: false, words, load: list.load, maxPages: 10 }), { page: 1, row: 4, wrapped: false });
  same(await listFind.findStep({ page: 1, row: 4, step: -1, inclusive: false, words, load: list.load, maxPages: 10 }), { page: 0, row: 5, wrapped: false });
  // Before the first match: the last match of the list (Row 25 on page 3), wrapped.
  same(await listFind.findStep({ page: 0, row: 3, step: -1, inclusive: false, words, load: list.load, maxPages: 10 }), { page: 3, row: 2, wrapped: true });
});

test('find step: no match, and the page cap (a match further on is not reached; capped says so)', async () => {
  const list = pages(400, 8);
  same(await listFind.findStep({ page: 0, row: 2, step: 1, inclusive: false, words: match.queryWords('absent'), load: pages(20, 8).load, maxPages: 10 }), { none: true, capped: false });
  // 'Row 200' is on page 24; with a cap of 10 more pages it is not reached.
  const capped = await listFind.findStep({ page: 0, row: 2, step: 1, inclusive: false, words: match.queryWords('Row 200 '), load: list.load, maxPages: 10 });
  same(capped, { none: true, capped: true });
  assert.equal(list.loads.filter(p => p > 0).length, 10, 'ten pages besides the current one');
  same(await listFind.findStep({ page: 0, row: 2, step: 1, inclusive: false, words: [], load: list.load, maxPages: 10 }), { none: true, capped: false });
});

test('the find label is fitted from the start of the query, keeping what was typed last', () => {
  const template = query => `Find: ${query}|`;
  const fits = text => text.length <= 16;
  assert.equal(listFind.fitFindLabel(template, 'short', fits), 'Find: short|');
  assert.equal(listFind.fitFindLabel(template, 'a much longer query', fits), 'Find: …er query|');
  assert.equal(listFind.fitFindLabel(template, 'x'.repeat(40), () => false), 'Find: …|');
  // The shown text of a row: title, its suffix and the right label.
  assert.equal(listFind.rowText({ title: 'Sam Lee', titleSuffix: '{3}', right: '[12:04|WhatsApp]' }), 'Sam Lee{3} [12:04|WhatsApp]');
});

test('match ranges: every place of every word, accents and case ignored, joined where they touch; markers keep the lines', () => {
  const words = match.queryWords('needle Café');
  const text = 'A needle, a NEEDLE and the café\nno match\nneedlecafe';
  assert.deepEqual(match.matchRanges(text, words), [[2, 8], [12, 18], [27, 31], [41, 51]]);
  const marked = match.markMatches(text, words, '▷', '◁');
  assert.equal(marked, 'A ▷needle◁, a ▷NEEDLE◁ and the ▷café◁\nno match\n▷needlecafe◁');
  assert.equal(marked.split('\n').length, text.split('\n').length);
  assert.equal(match.markMatches('nothing here', words, '▷', '◁'), 'nothing here');
  assert.deepEqual(match.matchRanges(text, []), []);
});
