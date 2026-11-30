// The Reader module's own logic (app/src/reader-module.ts, 2026-11-30), synthetic data only: list
// rows and marks, the phone's link-or-text input, the engines a document offers, and the saved
// character offset <-> page mapping in the native font and a pixel font, up to a 300-page document.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const canvasDocument = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.119', TextEncoder, document: canvasDocument,
  require: name => name === './i18n' ? i18n : text });
const glyphs = load('fonts/glyphs.ts'), proportional = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { Uint8ClampedArray,
  require: name => ({ './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': proportional })[name] });
const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': { api: {} } })[name] });
const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': { api: {} }, './session-list': list })[name] });
// api: the stubbed bridge calls; timers: the debounce's setTimeout, run by the test.
function readerModule(api = {}, timers = new Map()) {
  let id = 0;
  return load('reader-module.ts', { TextEncoder,
    setTimeout: (fn, delay) => { timers.set(++id, { fn, delay }); return id; }, clearTimeout: n => timers.delete(n),
    require: name => ({ './i18n': i18n, './api': { api: { reader: api } }, './chat': chat, './session-list': list })[name] });
}
const reader = readerModule();

const item = (extra = {}) => ({ id: 'doc', title: 'Field journal', kind: 'pdf', source: 'folder', addedAt: Date.parse('2026-11-30T01:05:00Z'),
  status: 'ready', engine: 'text', opened: false, position: 0, length: 100, ...extra });

test('Reader rows: / never opened, - opened, [kind|when] in Chat\'s time labels, a dot while converting', () => {
  const now = Date.parse('2026-11-30T02:00:00Z'), zone = 'Asia/Hong_Kong';
  const row = reader.readerColumns(item(), { now, zone });
  assert.deepEqual({ ...row }, { marker: '/', title: 'Field journal', right: '[PDF|09:05]', busy: false, preserveSuffix: false });
  assert.equal(reader.readerColumns(item({ opened: true }), { now, zone }).marker, '-');
  assert.equal(reader.readerColumns(item({ kind: 'article', addedAt: Date.parse('2026-11-29T03:00:00Z') }), { now, zone }).right, '[Web|Yesterday]');
  assert.equal(reader.readerColumns(item({ kind: 'text', addedAt: Date.parse('2026-11-27T03:00:00Z') }), { now, zone }).right, '[Text|Friday]');
  assert.equal(reader.readerColumns(item({ kind: 'markdown', addedAt: Date.parse('2026-11-12T03:00:00Z') }), { now, zone }).right, '[MD|12/11/2026]');
  const converting = reader.readerColumns(item({ status: 'converting' }), { now, zone });
  assert.equal(converting.busy, true, 'the moving dot in the gutter');
  assert.equal(converting.right, '[PDF|Converting…]');
  assert.equal(reader.readerColumns(item({ status: 'failed', error: 'scanned PDF: no text layer' }), { now, zone }).right, '[PDF|Failed]');
  assert.equal(reader.readerColumns(item({ title: '  \n ' }), { now, zone }).title, 'Untitled');
  assert.equal(reader.readerColumns(item({ title: 'Two\nlines' }), { now, zone }).title, 'Two lines');
});

test('Phone input: a link alone is a link, anything else text with its first line as the title', () => {
  assert.deepEqual({ ...reader.parseReaderInput('  https://example.test/a?b=1  ') }, { url: 'https://example.test/a?b=1' });
  assert.deepEqual({ ...reader.parseReaderInput('Packing list\n- Notebook\n- Pencil') }, { text: 'Packing list\n- Notebook\n- Pencil', title: 'Packing list' });
  // A link inside other text is text; a Markdown heading's # marks are not part of the title.
  assert.deepEqual({ ...reader.parseReaderInput('Read https://example.test later') }, { text: 'Read https://example.test later', title: 'Read https://example.test later' });
  assert.equal(reader.parseReaderInput('\n\n## Workshop agenda\n1. Welcome').title, 'Workshop agenda');
  assert.deepEqual({ ...reader.parseReaderInput('http://example.test/a') }, { error: 'readerHttpsOnly' });
  assert.deepEqual({ ...reader.parseReaderInput('   ') }, { error: 'readerAddEmpty' });
  assert.deepEqual({ ...reader.parseReaderInput('x'.repeat(2 * 1024 * 1024 + 1)) }, { error: 'readerTooLarge' });
  assert.equal(reader.parseReaderInput('t'.repeat(500)).title.length, 120);
});

test('Convert choices: PDFs only, engines the bridge offers, never the current one, none while converting', () => {
  const all = { text: true, marker: true, claude: true, codex: true };
  assert.deepEqual([...reader.convertChoices(item({ engine: 'text' }), all)], ['marker', 'claude', 'codex']);
  assert.deepEqual([...reader.convertChoices(item({ engine: 'marker' }), all)], ['claude', 'codex', 'text']);
  assert.deepEqual([...reader.convertChoices(item({ engine: null, status: 'failed' }), all)], ['marker', 'claude', 'codex', 'text']);
  assert.deepEqual([...reader.convertChoices(item({ engine: 'text' }), { text: true, marker: false, claude: true, codex: false })], ['claude']);
  assert.deepEqual([...reader.convertChoices(item({ status: 'converting' }), all)], []);
  for (const kind of ['article', 'text', 'markdown']) assert.deepEqual([...reader.convertChoices(item({ kind, engine: 'plain' }), all)], [], kind);
  // A bridge before the Reader sends no readerEngines: the text layer only.
  assert.deepEqual({ ...reader.parseEngines(undefined) }, { text: true, marker: false, claude: false, codex: false });
  assert.deepEqual({ ...reader.parseEngines({ marker: true, claude: 'yes' }) }, { text: true, marker: true, claude: false, codex: false });
  assert.equal(reader.needsConfirmation('claude'), true);
  assert.equal(reader.needsConfirmation('codex'), true);
  assert.equal(reader.needsConfirmation('marker'), false);
  assert.equal(reader.needsConfirmation('text'), false);
});

// Fetch again and Save to Wayback (2026-11-30): which documents offer them, and what asks first.
test('Link actions: Fetch again for a link in any state but converting, Save to Wayback only when it failed, none from an older bridge', () => {
  const link = extra => item({ kind: 'article', source: 'link', engine: 'readability', ...extra });
  assert.deepEqual([...reader.linkActions(link({ status: 'ready' }), true)], ['refetch']);
  assert.deepEqual([...reader.linkActions(link({ status: 'failed', engine: null, error: 'site refused the fetch, no archive copy' }), true)], ['refetch', 'archive']);
  assert.deepEqual([...reader.linkActions(link({ status: 'converting' }), true)], [], 'the bridge answers 409 while it converts');
  // A link that turned out to be a PDF is still a link.
  assert.deepEqual([...reader.linkActions(link({ kind: 'pdf', status: 'failed' }), true)], ['refetch', 'archive']);
  for (const source of ['text', 'folder']) assert.deepEqual([...reader.linkActions(item({ source, status: 'failed' }), true)], [], source);
  // A bridge without capabilities.readerArchive has neither route.
  assert.deepEqual([...reader.linkActions(link({ status: 'failed' }), false)], []);
  const docs = new reader.Reader();
  assert.deepEqual([...docs.linkActions(link({ status: 'failed' }))], [], 'off until the bridge says so');
  docs.setLinks(true);
  assert.deepEqual([...docs.linkActions(link({ status: 'failed' }))], ['refetch', 'archive']);
  docs.setLinks('yes');
  assert.equal(docs.links, false, 'only true turns them on');
  // A failed link with no text opens on its actions; one with a teaser opens as a document.
  assert.equal(reader.opensOnActions(link({ status: 'failed', length: 0 }), true), true);
  assert.equal(reader.opensOnActions(link({ status: 'failed', length: 40 }), true), false);
  assert.equal(reader.opensOnActions(link({ status: 'failed', length: 0 }), false), false);
  assert.equal(reader.opensOnActions(item({ status: 'failed', length: 0 }), true), false, 'a failed folder PDF keeps its note page');
  // The labels, and what asks first on the phone: Save to Wayback publishes the link.
  assert.equal(reader.linkActionLabel('refetch'), 'Fetch again');
  assert.equal(reader.linkActionLabel('archive'), 'Save to Wayback…');
  assert.deepEqual(['refetch', 'archive', 'marker', 'text', 'claude', 'codex', 'delete'].map(reader.docAsksFirst),
    [false, true, false, false, true, true, true]);
  assert.deepEqual(['refetch', 'archive', 'delete', 'marker'].map(reader.docActionLabel), ['Fetch again', 'Save to Wayback…', 'Delete', 'Convert with Marker']);
});

// A file from the phone (2026-11-30): PDF, text or Markdown by extension, up to 50 MB.
test('uploadProblem: PDF, text and Markdown names up to 50 MB; everything else refused with its reason', () => {
  for (const name of ['report.pdf', 'Report.PDF', 'notes.txt', 'plan.md', 'plan.markdown', ' spaced.pdf ']) assert.equal(reader.uploadProblem(name, 10), null, name);
  for (const name of ['photo.jpg', 'archive.zip', 'report.pdf.exe', 'pdf', '']) assert.equal(reader.uploadProblem(name, 10), 'readerUploadType', name);
  assert.equal(reader.uploadProblem('big.pdf', 50 * 1024 * 1024), null);
  assert.equal(reader.uploadProblem('big.pdf', 50 * 1024 * 1024 + 1), 'readerUploadTooLarge');
  assert.equal(reader.uploadProblem('empty.txt', 0), 'readerAddEmpty');
  const docs = new reader.Reader();
  assert.equal(docs.files, false, 'off until the bridge says readerFiles');
  assert.equal(docs.setFiles(true), true);
  assert.equal(docs.setFiles(true), false, 'unchanged');
  assert.equal(docs.files, true);
});

test('byteRows: rows of at most 48 bytes, broken at spaces, CJK cut between characters, an ellipsis past the last row', () => {
  const bytes = value => new TextEncoder().encode(value).length;
  assert.deepEqual([...reader.byteRows('Failed: site refused the fetch, no archive copy')], ['Failed: site refused the fetch, no archive copy']);
  const long = reader.byteRows('Failed: Wayback could not save it (HTTP 520) and the site refused the fetch as well', 48, 4);
  assert.deepEqual([...long], ['Failed: Wayback could not save it (HTTP 520) and', 'the site refused the fetch as well']);
  const cjk = reader.byteRows('失敗: ' + '保存できませんでした'.repeat(4), 48, 4);
  for (const row of cjk) assert.ok(bytes(row) <= 48, row);
  assert.equal(cjk.join('').replace(/\s/g, ''), ('失敗:' + '保存できませんでした'.repeat(4)));
  const cut = reader.byteRows('word '.repeat(60), 48, 2);
  assert.equal(cut.length, 2);
  assert.ok(cut[1].endsWith('…') && bytes(cut[1]) <= 48, cut[1]);
  assert.deepEqual([...reader.byteRows('  \n ')], []);
});

// The reader's two layouts, as main.ts readerLayout cuts a Reader document: the native font wraps by
// the measured firmware advances (552 px, nine rows, 900 bytes a page); a pixel font wraps by cells
// with its Markdown tables aligned (or fitted, when wider than the page) first.
const nativePages = doc => text.readerPages(doc, value => text.glassTextWidth(value, () => 21), 552, 9);
function pixelLayout(doc, font) {
  const shown = fine.fitMarkdownTables(doc, fine.pixelTableFit(font));
  const { textWidth, rows } = fine.fineLayout(font);
  return { shown, pages: text.readerPages(shown, fine.fineMeasure(font), textWidth, rows, Infinity) };
}
function documentText(paragraphs) {
  const rows = ['# Trail maintenance handbook', '', '| Task | Tools | Crew |', '|---|:-:|---:|', '| Clear drains | Rake | 2 |', '| Repair steps | Saw, drill | 3 |', ''];
  for (let i = 1; i <= paragraphs; i++) {
    rows.push(`## Section ${i}`, '', `Paragraph ${i}. Walk the section from the lower gate and note the drains, the steps and the signs in order, then mark it done on the map board.`, '');
    if (i % 25 === 0) rows.push('| Check | Every |', '|---|---|', `| Section ${i} | Month |`, '');
  }
  return rows.join('\n');
}

test('a saved offset opens on the page holding it, in the native font and in Terminus', () => {
  const doc = documentText(60);
  for (const marker of ['Paragraph 1.', 'Paragraph 30.', 'Paragraph 60.', '| Section 50 | Month |']) {
    const position = doc.indexOf(marker);
    assert.ok(position > 0, marker);
    const layouts = [['native', { shown: doc, pages: nativePages(doc) }], ['terminus', pixelLayout(doc, 'terminus')], ['scientifica', pixelLayout(doc, 'scientifica')]];
    for (const [font, { shown, pages }] of layouts) {
      const page = reader.pageForPosition(doc, shown, pages, position);
      const start = reader.positionOfPage(doc, shown, pages, page);
      const next = page + 1 < pages.length ? reader.positionOfPage(doc, shown, pages, page + 1) : doc.length;
      // The page holds the character: its own start is at or before it, the next page's after it.
      assert.ok(start <= position && position < next, `${font} ${marker}: page ${page + 1} covers ${start}..${next}, offset ${position}`);
      if (!marker.startsWith('|')) assert.ok(pages[page].text.replace(/\s+/g, ' ').includes(marker.split(' ')[0]), `${font}: ${marker} on its page`);
    }
  }
  // The same offset lands on different page numbers in the two fonts (it is the text that stays).
  const position = doc.indexOf('Paragraph 30.');
  assert.notEqual(reader.pageForPosition(doc, doc, nativePages(doc), position),
    reader.pageForPosition(doc, pixelLayout(doc, 'terminus').shown, pixelLayout(doc, 'terminus').pages, position));
});

test('a page\'s saved offset is its first character, and it opens on that page again', () => {
  const doc = documentText(40);
  for (const [font, { shown, pages }] of [['native', { shown: doc, pages: nativePages(doc) }], ['terminus', pixelLayout(doc, 'terminus')]]) {
    assert.equal(reader.positionOfPage(doc, shown, pages, 0), 0, `${font}: page 1 is offset 0`);
    for (let page = 0; page < pages.length; page++) {
      const position = reader.positionOfPage(doc, shown, pages, page);
      assert.equal(reader.pageForPosition(doc, shown, pages, position), page, `${font}: page ${page + 1}`);
      if (page) assert.ok(!/\s/.test(doc[position]), `${font}: page ${page + 1} starts on a character, not a space`);
    }
    // Out of range: the first or the last page.
    assert.equal(reader.pageForPosition(doc, shown, pages, -5), 0);
    assert.equal(reader.pageForPosition(doc, shown, pages, doc.length + 50), pages.length - 1);
    assert.equal(reader.pageForPosition(doc, shown, pages, Number.NaN), 0);
  }
});

// Eugene's brief: "check the reader's limits with a 300-page synthetic document; say what the cost
// is". The whole text is paged at once when it opens and in each font change; one page goes to the
// glasses at a time. The time limits are loose (a slow CI machine); the report has the measured times.
test('a 300-page document pages in both fonts within the reader\'s limits, and every page maps back', () => {
  const doc = documentText(560);
  let t0 = performance.now();
  const native = nativePages(doc);
  const nativeMs = performance.now() - t0;
  t0 = performance.now();
  const terminus = pixelLayout(doc, 'terminus');
  const terminusMs = performance.now() - t0;
  assert.ok(native.length >= 300, `native: ${native.length} pages`);
  assert.ok(terminus.pages.length >= 100, `terminus: ${terminus.pages.length} pages`); // 20 rows of 95 cells a page
  // Every native page fits one text container: nine rows, 900 bytes (the hardware-proven budget).
  for (const page of native) {
    assert.ok(page.text.split('\n').length <= 9);
    assert.ok(new TextEncoder().encode(page.text).length <= 900);
  }
  t0 = performance.now();
  for (let page = 0; page < native.length; page += 7) assert.equal(reader.pageForPosition(doc, doc, native, reader.positionOfPage(doc, doc, native, page)), page);
  const mapMs = (performance.now() - t0) / Math.ceil(native.length / 7);
  assert.ok(nativeMs < 3000, `native paging took ${nativeMs} ms`);
  assert.ok(terminusMs < 3000, `Terminus paging took ${terminusMs} ms`);
  assert.ok(mapMs < 50, `one position save took ${mapMs} ms`);
  if (process.env.REPORT === '1') console.log(`300-page document: ${doc.length} characters; native ${native.length} pages in ${Math.round(nativeMs)} ms; ` +
    `Terminus ${terminus.pages.length} pages in ${Math.round(terminusMs)} ms; one page<->offset mapping ${mapMs.toFixed(2)} ms`);
});

test('DocReader saves the place after a pause, once, and marks a never-opened document opened at once', async () => {
  const saved = [];
  const timers = new Map();
  const api = { position: async (id, position) => { saved.push([id, position]); return { ok: true }; },
    doc: async () => ({ ok: true, id: 'doc', title: 'Doc', text: 'One.\nTwo.', engine: 'text', position: 3, kind: 'pdf' }) };
  const module = readerModule(api, timers);
  const doc = new module.DocReader(item({ opened: false, position: 0 }));
  assert.deepEqual({ ...await doc.load() }, { text: 'One.\nTwo.' });
  assert.equal(doc.position, 3, 'the bridge\'s place');
  await doc.afterDisplay();
  assert.deepEqual(saved, [['doc', 3]], 'opening a new document saves its place (marks it opened)');
  doc.turned(5);
  doc.turned(9);
  assert.equal(saved.length, 1, 'nothing before the pause');
  assert.equal(timers.size, 1, 'one timer for both turns');
  assert.equal([...timers.values()][0].delay, module.POSITION_SAVE_MS);
  for (const [id, { fn }] of timers) { timers.delete(id); fn(); }
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(saved, [['doc', 3], ['doc', 9]]);
  await doc.flush();
  assert.equal(saved.length, 2, 'an unchanged place is not saved again');
  // A note (converting, failed) is not the document: its pages save nothing.
  const waiting = new module.DocReader(item());
  const notes = readerModule({ doc: async () => { throw new Error('converting'); }, position: api.position });
  const note = new notes.DocReader(item());
  assert.match((await note.load()).text, /^Converting…/);
  note.turned(40);
  await note.flush();
  assert.equal(saved.length, 2);
  assert.equal(waiting.real, false);
});
