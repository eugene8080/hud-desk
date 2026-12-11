// Markdown tables fitted to the page (Eugene, 2026-11-30: a slide deck converted by Marker had tables
// wider than the page even in Scientifica 5x11). fine-text.ts fitMarkdownTables, text.ts ROW_BREAK and
// NO_ROWS, and the Reader's position mapping through fitted tables (reader-module.ts). Synthetic
// tables only: a 9-column financial table and a 3-column table with long cells, in Scientifica 5x11,
// Terminus 6x12, Galmuri14 (proportional) and native text.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };
const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const glyphs = load('fonts/glyphs.ts'), proportional = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { Uint8ClampedArray,
  require: name => ({ './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': proportional })[name] });
const canvasDocument = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.128', TextEncoder, document: canvasDocument,
  require: name => name === './i18n' ? i18n : text });
const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': { api: {} } })[name] });
const sort = load('sort.ts', { require: () => i18n });
const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': { api: {} }, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
const reader = load('reader-module.ts', { TextEncoder, setTimeout, clearTimeout,
  require: name => ({ './i18n': i18n, './api': { api: { reader: {} } }, './chat': chat, './session-list': list })[name] });

const { ROW_BREAK, NO_ROWS } = text;
const nl = '\n';

// The reader's layouts, as main.ts readerLayout sets them up: a pixel font wraps by its cells or
// pixels within fineLayout's width; native text by the measured firmware advances within 552 px,
// nine rows and 900 bytes a page (no canvas here: non-ASCII measures 21 px).
const nativeMeasure = value => text.glassTextWidth(value, () => 21);
function layoutOf(font) {
  if (font === 'native') return { font, fit: fine.nativeTableFit(nativeMeasure, 552), measure: nativeMeasure, width: 552, rows: 9, bytes: 900 };
  const { textWidth, rows } = fine.fineLayout(font);
  return { font, fit: fine.pixelTableFit(font), measure: fine.fineMeasure(font), width: textWidth, rows, bytes: Infinity };
}
const FONTS = ['scientifica', 'terminus', 'galmuri14', 'native'].map(layoutOf);
// Every row the reader draws for `shown`, in order.
// (Array.from: arrays made in the vm have another Array, which deepEqual tells apart.)
const drawnRows = (shown, L) => Array.from(text.readerPages(shown, L.measure, L.width, 100_000, L.bytes).flatMap(page => page.text.split(nl)));

// A pitch deck's financial table: 9 columns, numbers and short labels. Its padded rows are 116 cells,
// two more than Scientifica's 114 (the 1.0.128 layout wrapped every row at a space).
const years = ['FY2020A', 'FY2021A', 'FY2022A', 'FY2023A', 'FY2024E', 'FY2025E', 'FY2026E'];
const money = (label, values, cagr) => `| ${label} | ${values.join(' | ')} | ${cagr} |`;
const NINE = [
  `| Metric (US$ k) | ${years.join(' | ')} | CAGR 20-26 |`,
  `|:--|${years.map(() => '--:').join('|')}|--:|`,
  money('Recurring revenue', ['2,318.0', '4,077.9', '6,912.4', '10,850.2', '15,730.6', '21,904.1', '29,388.7'], '52.7%'),
  money('Gross margin (%)', ['51.7%', '55.0%', '58.4%', '61.3%', '63.8%', '65.5%', '66.9%'], 'n.m.'),
  money('Operating cash flow', ['(3,118.6)', '(2,904.4)', '(1,276.0)', '845.9', '3,512.7', '6,880.2', '10,415.0'], 'n.m.'),
  money('Headcount (FTE)', ['31', '54', '87', '122', '160', '205', '248'], '41.4%'),
].join(nl);
// Three columns with long cells: a sentence, a long URL (wider than the 12-figure cap, cut between
// characters) and a two-word label that wraps.
const THREE = [
  '| Term | Proposal | Comment |',
  '|---|---|---|',
  '| Valuation | US$120m pre-money, fully diluted including the enlarged option pool of 12% | Above the last round (US$85m) by 41%; see https://example.com/very/long/url/to/the/term/sheet/appendix |',
  '| Liquidation preference | 1x non-participating, pari passu with Series A | Market standard |',
].join(nl);
const NARROW = ['| Task | Crew |', '|---|--:|', '| Clear drains | 2 |', '| Repair steps | 3 |'].join(nl);
const cells = line => line.trim().slice(1, -1).split('|').map(cell => cell.trim());
const squeeze = value => value.replace(/\s+/g, '');

// The layout each table gets, per font (see fine-text.ts: wrapped pipes, then tight pipes, then blocks).
const EXPECTED = {
  NINE: { scientifica: 'pipes', terminus: 'tight', galmuri14: 'blocks', native: 'blocks' },
  THREE: { scientifica: 'pipes', terminus: 'pipes', galmuri14: 'pipes', native: 'pipes' },
};
const TABLES = { NINE, THREE };

// The '|' x positions of a drawn row (units of the layout's measure).
function bars(row, L) {
  const xs = [];
  let x = 0;
  for (const ch of row) { if (ch === '|') xs.push(L.measure(row.slice(0, x))); x += ch.length; }
  return xs;
}

test('the 1.0.128 alignment runs the 9-column table past Scientifica and the 3-column table past every font', () => {
  for (const L of FONTS.filter(L => L.font !== 'native')) {
    for (const table of [NINE, THREE]) {
      const widest = Math.max(...fine.alignMarkdownTables(table, L.font).split(nl).map(L.measure));
      assert.ok(widest > L.width, `${L.font}: ${widest} px > ${L.width} px`);
    }
  }
  assert.ok(Math.max(...NINE.split(nl).map(nativeMeasure)) > 552);
});

for (const [name, table] of Object.entries(TABLES)) {
  for (const L of FONTS) {
    test(`${name} in ${L.font}: every row fits the page and every cell stays in its column`, () => {
      const fitted = fine.fitMarkdownTables(table, L.fit);
      const lines = fitted.split(nl);
      assert.equal(lines.length, table.split(nl).length, 'one line per line of the text');
      // The reader draws each segment as it is: no segment is wrapped again.
      const segments = lines.flatMap(line => line === NO_ROWS ? [] : line.split(ROW_BREAK));
      const drawn = drawnRows(fitted, L);
      assert.deepEqual(drawn, segments);
      for (const row of drawn) assert.ok(L.measure(row) <= L.width, `${L.font}: ${L.measure(row)} > ${L.width}: ${JSON.stringify(row)}`);
      const mode = EXPECTED[name][L.font];
      const raw = table.split(nl).map(cells);
      if (mode === 'blocks') return;
      // The separators of every row of the table line up. Native text pads with its 5 px space: each
      // bar is within half a space of its place, so two rows' bars within one space of each other.
      const first = bars(segments[0], L);
      const slack = L.font === 'native' ? nativeMeasure(' ') : 0;
      for (const row of segments) {
        const xs = bars(row, L);
        assert.equal(xs.length, first.length, `${L.font}: ${JSON.stringify(row)}`);
        xs.forEach((x, i) => assert.ok(Math.abs(x - first[i]) <= slack, `${L.font}: bar ${i} at ${x}, not ${first[i]}: ${JSON.stringify(row)}`));
      }
      assert.equal(first.length, mode === 'pipes' ? raw[0].length + 1 : raw[0].length - 1, `${mode} separators`);
      // Reading a column top to bottom gives back the cell's text: every character, in its column.
      lines.forEach((line, r) => {
        if (r === 1) return;
        const columns = raw[r].map(() => '');
        for (const row of line.split(ROW_BREAK)) {
          const parts = row.split('|');
          (mode === 'pipes' ? parts.slice(1, -1) : parts).forEach((part, c) => { columns[c] += squeeze(part); });
        }
        assert.deepEqual(columns, raw[r].map(squeeze), `${L.font} row ${r}`);
      });
      // The rule under the header: one row of dashes in every column.
      assert.equal(lines[1].split(ROW_BREAK).length, 1);
      for (const part of (mode === 'pipes' ? lines[1].split('|').slice(1, -1) : lines[1].split('|'))) assert.match(part, /^\s*-+\s*$/u);
    });
  }
}

test('wrapped pipes: long cells take several rows, a word longer than the column is cut, numbers keep their side', () => {
  const L = layoutOf('terminus');
  const lines = fine.fitMarkdownTables(THREE, L.fit).split(nl);
  const valuation = lines[2].split(ROW_BREAK);
  assert.ok(valuation.length >= 3, `${valuation.length} rows`);
  assert.ok(valuation.some(row => /https:\/\/example\.com\/\S+\s*\|$/.test(row)), 'the URL is cut inside its column');
  // 'Liquidation preference' wraps under itself in the first column.
  const liquidation = lines[3].split(ROW_BREAK).map(row => row.split('|')[1].trim());
  assert.deepEqual(liquidation.slice(0, 2), ['Liquidation', 'preference']);
  // A right-aligned column ('--:') keeps its numbers against the right edge in the tight layout.
  const nine = fine.fitMarkdownTables(NINE, L.fit).split(nl);
  const revenue = nine[2].split(ROW_BREAK)[0].split('|');
  assert.match(revenue[1], /^ +2,318\.0$/);
  assert.match(revenue[0], /^Recurring/);
});

test('blocks: Header: value rows, values lined up, a rule (native text: a blank row) between blocks; header and rule lines draw nothing', () => {
  for (const font of ['galmuri14', 'native']) {
    const L = layoutOf(font);
    const lines = fine.fitMarkdownTables(NINE, L.fit).split(nl);
    assert.deepEqual(lines.slice(0, 2), [NO_ROWS, NO_ROWS]);
    const raw = NINE.split(nl).map(cells);
    lines.slice(2).forEach((line, b) => {
      const rows = line.split(ROW_BREAK);
      if (b > 0) {
        const rule = rows.shift();
        if (font === 'native') assert.equal(rule.trim(), '');
        else assert.match(rule, /^─+$/u);
      }
      // One row a cell (every value fits a row here), 'Header:' then the value, in column order.
      assert.deepEqual(rows.map(row => row.replace(/[\s\u200a]+/gu, ' ')), raw[0].map((header, c) => `${header}: ${raw[b + 2][c]}`));
      // Where each value starts: after its label and the blank that lines it up.
      const valueAt = row => { const colon = row.indexOf(':') + 1; return L.measure(row.slice(0, colon) + /^\s*/u.exec(row.slice(colon))[0]); };
      const starts = rows.map(valueAt);
      for (const x of starts) assert.ok(Math.abs(x - starts[0]) <= (font === 'native' ? nativeMeasure(' ') : 0), `${font}: value at ${x}, not ${starts[0]}`);
    });
  }
  // An empty header cell (a row-title column) shows its value alone; an empty value is left out.
  const L = layoutOf('native');
  const titled = ['|  | FY2020A | FY2021A | FY2022A | FY2023A | FY2024E | FY2025E | FY2026E | Note |', '|---|---|---|---|---|---|---|---|---|',
    '| Recurring revenue | 2,318.0 | 4,077.9 | 6,912.4 | 10,850.2 | 15,730.6 | 21,904.1 | 29,388.7 |  |'].join(nl);
  const block = fine.fitMarkdownTables(titled, L.fit).split(nl)[2].split(ROW_BREAK);
  assert.equal(block[0], 'Recurring revenue');
  assert.equal(block.length, 8);
  assert.ok(!block.some(row => row.startsWith('Note')));
});

test('a table that fits is unchanged: aligned in a pixel font as before, as written in native text', () => {
  for (const L of FONTS) {
    const doc = ['Before.', '', NARROW, '', 'After.'].join(nl);
    const fitted = fine.fitMarkdownTables(doc, L.fit);
    assert.equal(fitted, L.font === 'native' ? doc : fine.alignMarkdownTables(doc, L.font), L.font);
    assert.ok(!fitted.includes(ROW_BREAK) && !fitted.includes(NO_ROWS));
  }
  // Pipe text without a rule row is not a table.
  assert.equal(fine.fitMarkdownTables('| a | b |' + nl + '| ' + 'x '.repeat(200) + '|', layoutOf('terminus').fit), '| a | b |' + nl + '| ' + 'x '.repeat(200) + '|');
});

test('a font change fits the stored text again: each font\'s layout fits only its own page', () => {
  const term = layoutOf('terminus'), sci = layoutOf('scientifica');
  const inTerminus = fine.fitMarkdownTables(NINE, term.fit), inScientifica = fine.fitMarkdownTables(NINE, sci.fit);
  assert.notEqual(inTerminus, inScientifica);
  assert.ok(Math.max(...drawnRows(inScientifica, sci).map(term.measure)) > term.width, 'Scientifica\'s rows are too wide for Terminus');
  assert.ok(Math.max(...drawnRows(inTerminus, term).map(sci.measure)) < sci.width * 0.9, 'and Terminus\'s leave Scientifica\'s page part empty');
});

test('a role prefix stays on the first row; rows under it start blank as wide; the latest response is still found', () => {
  const reply = ['/ Show me the plan', '', '> Here it is:', ...NINE.split(nl).map(line => '  ' + line), '  Anything else?'].join(nl);
  for (const L of FONTS) {
    const fitted = fine.fitMarkdownTables(reply, L.fit);
    assert.equal(text.latestResponseStart(fitted), text.latestResponseStart(reply), L.font);
    const pages = text.readerPages(fitted, L.measure, L.width, 100_000, L.bytes);
    const rows = pages[0].text.split(nl);
    for (const row of rows.slice(3)) assert.ok(row === '' || row.startsWith('  ') || /^ ?[\u200a]* /u.test(row), `${L.font}: ${JSON.stringify(row)}`);
    for (const row of rows) assert.ok(L.measure(row) <= L.width);
    // No row of the table is highlighted as the user's turn.
    assert.deepEqual([...pages[0].userTurns.slice(3).filter(Boolean)], [], L.font);
  }
  // A table that opens the reply in the block layout keeps its '> ' row, so the reply still starts there.
  const opens = ['/ Plan?', '', '> ' + NINE.split(nl)[0], ...NINE.split(nl).slice(1).map(line => '  ' + line)].join(nl);
  const L = layoutOf('native');
  const fitted = fine.fitMarkdownTables(opens, L.fit);
  assert.equal(fitted.split(nl)[2], '> ');
  assert.equal(text.latestResponseStart(fitted), text.latestResponseStart(opens));
});

test('readerPages: ROW_BREAK starts a row, NO_ROWS draws none and keeps the user turn, rows keep their line index', () => {
  const doc = ['/ question', `  ${'part one'}${ROW_BREAK}  part two`, NO_ROWS, '  still yours', '> reply'].join(nl);
  const [page] = text.readerPages(doc, value => value.length, 200, 10, Infinity);
  assert.equal(page.text, ['/ question', '  part one', '  part two', '  still yours', '> reply'].join(nl));
  assert.deepEqual([...page.userTurns], [1, 1, 1, 1, 0]);
  const pages = text.readerPages(doc, value => value.length, 200, 2, Infinity);
  assert.deepEqual(Array.from(pages, p => [p.firstLine, p.lastLine]), [[0, 1], [1, 3], [4, 4]]);
});

test('CJK cells wrap between characters inside their column', () => {
  const table = ['| 項目 | 說明 |', '|---|---|', `| 估值 | ${'呢個估值係根據最新一輪融資計算出嚟嘅'.repeat(4)} |`].join(nl);
  for (const L of FONTS) {
    const fitted = fine.fitMarkdownTables(table, L.fit);
    for (const row of drawnRows(fitted, L)) assert.ok(L.measure(row) <= L.width, `${L.font}: ${JSON.stringify(row)}`);
    assert.equal(squeeze(fitted.replace(/[|\-]/g, '').split(ROW_BREAK).join('').split(NO_ROWS).join('')), squeeze(table.replace(/[|\-]/g, '')), L.font);
  }
});

// The Reader's saved position is a character offset into the stored text. With tables fitted, a page
// can start inside a wrapped table row or a block: its offset must open on that page again.
test('Reader positions: every page maps back to itself, and a place in a table opens on a page showing its row', () => {
  const paragraphs = n => Array.from({ length: n }, (_, i) => `Paragraph ${i + 1}. Walk the section from the lower gate and note the drains, the steps and the signs in order.`).join(nl + nl);
  const doc = ['# Five-year plan', '', paragraphs(12), '', NINE, '', paragraphs(5), '', THREE, '', paragraphs(7), '', NINE, '', THREE, '', paragraphs(9)].join(nl);
  for (const L of FONTS) {
    const shown = fine.fitMarkdownTables(doc, L.fit);
    const pages = text.readerPages(shown, L.measure, L.width, L.rows, L.bytes);
    assert.ok(pages.length >= 5, `${L.font}: ${pages.length} pages`);
    for (let page = 0; page < pages.length; page++) {
      const position = reader.positionOfPage(doc, shown, pages, page);
      assert.equal(reader.pageForPosition(doc, shown, pages, position), page, `${L.font}: page ${page + 1} of ${pages.length}`);
      if (page) assert.ok(!/\s/.test(doc[position]), `${L.font}: page ${page + 1} starts on a character`);
    }
    // Pages that start inside a fitted table line exist (the case the proportional mapping is for).
    const rawLines = doc.split(nl), shownLines = shown.split(nl);
    const inside = pages.filter((page, i) => i && pages[i - 1].lastLine === page.firstLine && shownLines[page.firstLine] !== rawLines[page.firstLine]).length;
    assert.ok(inside > 0, `${L.font}: a page starts inside a table row`);
    for (const marker of ['Recurring revenue', 'Headcount (FTE)', 'Liquidation preference', 'Market standard', 'Paragraph 3.']) {
      const position = doc.lastIndexOf(marker);
      const line = doc.slice(0, position).split(nl).length - 1;
      const at = reader.pageForPosition(doc, shown, pages, position);
      assert.ok(pages[at].firstLine <= line && line <= pages[at].lastLine, `${L.font} ${marker}: page ${at + 1} shows lines ${pages[at].firstLine}-${pages[at].lastLine}, not ${line}`);
    }
  }
});

test('Email and Chat texts: a table inside a message is fitted like a document\'s', () => {
  const L = layoutOf('native');
  // Email: headers, the body with a table; Chat: '> Name: ' then the message's lines indented.
  const { text: mailText } = mail.mailReaderText({ subject: 'Plan', messages: [{ id: 'm', from: 'Desk', date: Date.UTC(2026, 10, 30), text: `Numbers below.${nl}${nl}${THREE}${nl}${nl}Thanks.` }] });
  const chatText = ['> Fixture sender: Numbers:', ...NINE.split(nl).map(line => '  ' + line)].join(nl);
  for (const value of [mailText, chatText]) {
    const fitted = fine.fitMarkdownTables(value, L.fit);
    assert.notEqual(fitted, value);
    assert.equal(fitted.split(nl).length, value.split(nl).length);
    for (const row of drawnRows(fitted, L)) assert.ok(L.measure(row) <= L.width, JSON.stringify(row));
  }
});
