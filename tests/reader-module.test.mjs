// The Reader module's own logic (app/src/reader-module.ts, 2026-11-30), synthetic data only: list
// rows and marks, the phone's link-or-text input, the engines a document offers, and the saved
// character offset <-> page mapping in the native font and a pixel font, up to a 300-page document.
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
const navigate = load('reader-navigate.ts', { require: () => text });
const canvasDocument = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.119', TextEncoder, document: canvasDocument,
  require: name => name === './i18n' ? i18n : text });
const glyphs = load('fonts/glyphs.ts'), proportional = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { Uint8ClampedArray,
  require: name => ({ './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': proportional })[name] });
const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': { api: {} } })[name] });
const sort = load('sort.ts', { require: () => i18n });
const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': { api: {} }, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
// api: the stubbed bridge calls; timers: the debounce's setTimeout, run by the test.
function readerModule(api = {}, timers = new Map()) {
  let id = 0;
  return load('reader-module.ts', { TextEncoder,
    setTimeout: (fn, delay) => { timers.set(++id, { fn, delay }); return id; }, clearTimeout: n => timers.delete(n),
    require: name => ({ './i18n': i18n, './api': { api: { reader: api } }, './chat': chat, './session-list': list })[name] });
}
const reader = readerModule();

test('Reader navigation converts physical pages and percentages to bounded offsets', () => {
  const starts = [0, 127, 413];
  assert.equal(navigate.goToOffset('１２', 700, starts), null);
  assert.equal(navigate.goToOffset('Page 2.', 700, starts), 127);
  assert.equal(navigate.goToOffset('three', 700, starts), 413);
  assert.equal(navigate.goToOffset('0', 700, starts), null);
  assert.equal(navigate.goToOffset('4', 700, starts), null);
  assert.equal(navigate.goToOffset('1.5', 700, starts), null);
  assert.equal(navigate.goToOffset('100%', 700, []), 700);
  assert.equal(navigate.goToOffset('35 percent', 700, []), 245);
  assert.equal(navigate.goToOffset('101', 700, []), null);
  assert.equal(navigate.sourcePage(starts, 412), 2);
  assert.equal(navigate.sourcePage(starts, 413), 3);
});

test('Reader navigation stores a single raw return offset, including zero', () => {
  const nav = new navigate.ReaderNavigation();
  assert.equal(nav.jump(0, 45), 45);
  assert.equal(nav.returnTo(), 0);
  assert.equal(nav.returnTo(), undefined);
  nav.jump(10, 35);
  nav.jump(35, 90);
  nav.jump(90, 90);
  assert.equal(nav.returnTo(), 35);
});

const item = (extra = {}) => ({ id: 'doc', title: 'Field journal', kind: 'pdf', source: 'folder', addedAt: Date.parse('2026-11-30T01:05:00Z'),
  status: 'ready', engine: 'text', opened: false, position: 0, length: 100, ...extra });

test('Reader rows: / never opened, - opened, [kind|when] in Chat\'s time labels, a dot while converting', () => {
  const now = Date.parse('2026-11-30T02:00:00Z'), zone = 'Asia/Hong_Kong';
  const row = reader.readerColumns(item(), { now, zone });
  // A PDF names the engine of its text (2026-11-30): this fixture's is the text layer.
  assert.deepEqual({ ...row }, { marker: '/', title: 'Field journal', right: '[PDF|Text|09:05]', busy: false, preserveSuffix: false });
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

test('Convert choices: PDFs only, engines the bridge offers, local first, never the current one, none while converting', () => {
  const all = { text: true, marker: true, claude: true, codex: true };
  // Local engines first (2026-11-30): the choice page's cursor starts on the first row.
  assert.deepEqual([...reader.convertChoices(item({ engine: 'text' }), all)], ['marker', 'claude', 'codex']);
  assert.deepEqual([...reader.convertChoices(item({ engine: 'marker' }), all)], ['text', 'claude', 'codex']);
  assert.deepEqual([...reader.convertChoices(item({ engine: null, status: 'failed' }), all)], ['marker', 'text', 'claude', 'codex']);
  // A PDF waiting for a choice: every engine offered.
  assert.deepEqual([...reader.convertChoices(item({ engine: null, status: 'waiting', length: 0 }), all)], ['marker', 'text', 'claude', 'codex']);
  assert.deepEqual([...reader.convertChoices(item({ engine: null, status: 'waiting', length: 0 }), { text: true, marker: false, claude: false, codex: true })], ['text', 'codex']);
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
  // The phone's Convert buttons name where the engine runs (2026-11-30).
  assert.deepEqual(['refetch', 'archive', 'delete', 'marker', 'text', 'claude', 'codex'].map(reader.docActionLabel),
    ['Fetch again', 'Save to Wayback…', 'Delete', 'Convert with Marker (local)', 'Convert with text layer (local)', 'Convert with Claude (cloud)', 'Convert with Codex (cloud)']);
});

// Eugene, 2026-11-30: "It's also not clear what is doing the PDF transcription, whether it's the local
// AI, cloud, or codecs. I think you need to give the user the option to choose instead of just doing it."
test('PDF engines: each label says local or cloud; the choice rows say where the PDF goes; a waiting PDF reads Waiting', () => {
  assert.deepEqual(['marker', 'text', 'claude', 'codex'].map(reader.pdfEngineLabel),
    ['Marker (local)', 'Text layer (local)', 'Claude (cloud)', 'Codex (cloud)']);
  assert.deepEqual(['marker', 'text', 'claude', 'codex'].map(reader.choiceLabel),
    ['Marker · local, free', 'Text layer · local, free', 'Claude · cloud: Anthropic', 'Codex · cloud: OpenAI']);
  assert.deepEqual(['marker', 'text', 'claude', 'codex', 'readability', 'plain', null].map(reader.isConvertEngine), [true, true, true, true, false, false, false]);
  assert.deepEqual(['marker', 'text', 'claude', 'codex'].map(reader.isCloudEngine), [false, false, true, true]);
  const now = Date.parse('2026-11-30T02:00:00Z'), zone = 'Asia/Hong_Kong';
  const waiting = reader.readerColumns(item({ status: 'waiting', engine: null, length: 0 }), { now, zone });
  assert.equal(waiting.right, '[PDF|Waiting|09:05]');
  assert.equal(reader.readerColumns(item({ status: 'waiting', engine: null, length: 0 }), { now, zone, native: true }).right, '[PDF|Waiting]');
  assert.equal(waiting.busy, false, 'no moving dot: nothing runs');
  // The converting page names the engine when the bridge says which.
  assert.equal(reader.convertingText('claude'), 'Converting with Claude (cloud)… This document opens when it is ready. Double tap to go back to the list.');
  assert.equal(reader.convertingText(undefined), 'Converting… This document opens when it is ready. Double tap to go back to the list.');
});

test('The PDF conversion setting: options from the bridge, a saved one it no longer offers still listed, labels and notes', async () => {
  assert.deepEqual([...reader.PDF_SETTINGS], ['local', 'text', 'ask', 'claude', 'codex']);
  assert.equal(reader.parsePdfOptions(undefined), null, 'a bridge without the setting');
  assert.deepEqual([...reader.parsePdfOptions(['codex', 'ask', 'local', 'bogus', 'text'])], ['local', 'text', 'ask', 'codex']);
  assert.equal(reader.parsePdfSetting({ pdfEngine: 'ask' }), 'ask');
  assert.equal(reader.parsePdfSetting({ pdfEngine: 'gpt' }), null);
  assert.deepEqual([...reader.PDF_SETTINGS.map(reader.pdfSettingLabel)],
    ['Local: Marker, else text layer', 'Text layer only', 'Ask each time', 'Claude · cloud: Anthropic', 'Codex · cloud: OpenAI']);
  assert.deepEqual([...reader.PDF_SETTINGS.map(reader.pdfSettingMenuLabel)],
    ['PDFs: Local', 'PDFs: Text layer', 'PDFs: Ask', 'PDFs: Claude (cloud)', 'PDFs: Codex (cloud)']);
  assert.match(reader.pdfSettingNote('claude'), /Anthropic through the Claude Code login on the PC\. It counts toward that plan's usage; with an API key it is paid per token\./);
  assert.match(reader.pdfSettingNote('codex'), /OpenAI through the Codex login/);
  assert.match(reader.pdfSettingNote('local'), /^Free, on this PC/);
  // The Reader object: read and save through the bridge.
  const calls = [];
  let saved = 'claude';
  const api = {
    settings: async () => { calls.push(['get']); return { ok: true, pdfEngine: saved, options: ['local', 'text', 'ask'] }; },
    setSettings: async value => { calls.push(['set', value]); saved = value; return { ok: true, pdfEngine: value, options: ['local', 'text', 'ask', 'codex'] }; },
  };
  const docs = new (readerModule(api).Reader)();
  assert.equal(await docs.readPdfSetting(), false, 'not read from a bridge without the setting');
  assert.deepEqual(calls, []);
  assert.equal(docs.setPdfOptions(['local', 'text', 'ask']), true);
  assert.equal(docs.setPdfOptions(['local', 'text', 'ask']), false, 'unchanged');
  assert.equal(await docs.readPdfSetting(), true);
  assert.equal(docs.pdfSetting, 'claude');
  // Claude's CLI is gone: still listed (so the user sees what is set), after the options.
  assert.deepEqual([...docs.pdfChoices()], ['local', 'text', 'ask', 'claude']);
  await docs.savePdfSetting('ask');
  assert.deepEqual(calls.at(-1), ['set', 'ask']);
  assert.equal(docs.pdfSetting, 'ask');
  assert.deepEqual([...docs.pdfChoices()], ['local', 'text', 'ask', 'codex'], 'the answer\'s options');
  // A bridge that loses the setting: nothing offered.
  docs.setPdfOptions(undefined);
  assert.equal(docs.pdfSetting, null);
});

test('A PDF\'s status row names its engine (local or cloud); place not saved takes its place; other documents show nothing', async () => {
  const docsFor = (doc, position = async () => ({ ok: true })) => readerModule({ doc: async () => doc, position });
  for (const [engine, label] of [['marker', 'Marker (local)'], ['text', 'Text layer (local)'], ['claude', 'Claude (cloud)'], ['codex', 'Codex (cloud)']]) {
    const module = docsFor({ ok: true, id: 'doc', title: 'T', text: 'Body', engine, position: 0, kind: 'pdf' });
    const doc = new module.DocReader(item({ engine: 'text', opened: true }));
    assert.equal(doc.statusText(), ' ', 'nothing before the text is on screen');
    await doc.load();
    assert.equal(doc.statusText(), label, engine);
  }
  const article = docsFor({ ok: true, id: 'doc', title: 'T', text: 'Body', engine: 'readability', position: 0, kind: 'article' });
  const page = new article.DocReader(item({ kind: 'article', engine: 'readability', opened: true }));
  await page.load();
  assert.equal(page.statusText(), ' ');
  // A paywalled link's kept start (2026-12-04): the status row says only the start came through.
  const teaser = docsFor({ ok: true, id: 'doc', title: 'T', text: 'The first paragraphs.', engine: 'readability', position: 0, kind: 'article' });
  const partial = new teaser.DocReader(item({ kind: 'article', source: 'link', engine: 'readability', status: 'failed', error: 'paywalled, no archive copy', partial: true, opened: true }));
  assert.equal(partial.statusText(), ' ', 'nothing before the text is on screen');
  await partial.load();
  assert.equal(partial.statusText(), 'Only the start (paywall)');
  const failing = docsFor({ ok: true, id: 'doc', title: 'T', text: 'Body', engine: 'marker', position: 0, kind: 'pdf' }, async () => { throw new Error('offline'); });
  const doc = new failing.DocReader(item({ engine: 'marker', opened: true }));
  await doc.load();
  doc.turned(5, true);
  await doc.flush();
  assert.equal(doc.statusText(), 'place not saved');
});

// Eugene, 2026-11-30: 'in the reader menu can you show [pdf|maker|time] or [pdf|claude|time], etc. so the
// user knows which method made this transcription'; then 'if that's taking too much space then don't show
// the time on the native text menu, only in the smaller non-native text menus'.
test('Reader list column: the method between kind and time; Native text shows it without the time', () => {
  const now = Date.parse('2026-11-30T02:00:00Z'), zone = 'Asia/Hong_Kong';
  const at = days => Date.parse('2026-11-30T01:05:00Z') - days * 86_400_000;
  const cases = [
    // item, pixel menu fonts, Native
    [{ engine: 'marker' }, '[PDF|Marker|09:05]', '[PDF|Marker]'],
    [{ engine: 'text', addedAt: at(1) }, '[PDF|Text|Yesterday]', '[PDF|Text]'],
    [{ engine: 'claude', addedAt: Date.parse('2026-11-27T03:00:00Z') }, '[PDF|Claude|Friday]', '[PDF|Claude]'],
    [{ engine: 'codex', addedAt: Date.parse('2026-11-12T03:00:00Z') }, '[PDF|Codex|12/11/2026]', '[PDF|Codex]'],
    // Waiting for the user's choice of engine (Ask each time).
    [{ engine: null, status: 'waiting', length: 0 }, '[PDF|Waiting|09:05]', '[PDF|Waiting]'],
    // Converting: the engine running it, the column's short word; the moving dot in the gutter.
    [{ engine: 'text', status: 'converting', convertingWith: 'claude' }, '[PDF|Claude|Converting…]', '[PDF|Claude]'],
    // An older bridge (no convertingWith), and a first conversion before its engine is known: as before.
    [{ engine: null, status: 'converting' }, '[PDF|Converting…]', '[PDF|Converting…]'],
    // A failed document names no method: its reason is the news.
    [{ engine: 'marker', status: 'failed', error: 'Marker exited with an error' }, '[PDF|Failed]', '[PDF|Failed]'],
    // A paywalled link that kept the start of its article (2026-12-04): 'Paywall', not 'Failed'.
    [{ kind: 'article', source: 'link', engine: 'readability', status: 'failed', error: 'paywalled, no archive copy', partial: true }, '[Web|Paywall]', '[Web|Paywall]'],
    [{ kind: 'article', source: 'link', engine: null, status: 'failed', error: 'site refused the fetch, no archive copy', length: 0 }, '[Web|Failed]', '[Web|Failed]'],
    // Web articles: a source only when it is not the page itself.
    [{ kind: 'article', source: 'link', engine: 'readability' }, '[Web|09:05]', '[Web|09:05]'],
    [{ kind: 'article', source: 'link', engine: 'archive' }, '[Web|Wayback|09:05]', '[Web|Wayback]'],
    [{ kind: 'article', source: 'link', engine: 'browser', addedAt: at(1) }, '[Web|Chrome|Yesterday]', '[Web|Chrome]'],
    // An article being fetched again: no source (the old one may not come back).
    [{ kind: 'article', source: 'link', engine: 'archive', status: 'converting' }, '[Web|Converting…]', '[Web|Converting…]'],
    // Text and Markdown as before.
    [{ kind: 'text', source: 'text', engine: 'plain' }, '[Text|09:05]', '[Text|09:05]'],
    [{ kind: 'markdown', engine: 'plain', addedAt: at(1) }, '[MD|Yesterday]', '[MD|Yesterday]'],
  ];
  for (const [extra, pixel, native] of cases) {
    const doc = item({ addedAt: at(0), ...extra });
    assert.equal(reader.readerColumns(doc, { now, zone }).right, pixel, JSON.stringify(extra));
    assert.equal(reader.readerColumns(doc, { now, zone, native: true }).right, native, `native ${JSON.stringify(extra)}`);
    assert.equal(reader.readerColumns(doc, { now, zone }).busy, doc.status === 'converting');
  }
  assert.deepEqual(['marker', 'text', 'claude', 'codex'].map(reader.pdfEngineShort), ['Marker', 'Text', 'Claude', 'Codex']);
  // In the interface language: the text layer and the words; product names as they are.
  const de = i18n.getLang();
  try {
    i18n.setLang('de');
    assert.equal(reader.readerColumns(item({ engine: 'text', addedAt: Date.parse('2026-11-26T03:00:00Z') }), { now, zone }).right, '[PDF|Text|Donnerstag]');
    assert.equal(reader.readerColumns(item({ engine: 'text', status: 'converting', convertingWith: 'marker' }), { now, zone }).right, '[PDF|Marker|Läuft…]');
    i18n.setLang('ja');
    assert.equal(reader.readerColumns(item({ engine: 'text' }), { now, zone }).right, '[PDF|テキスト|09:05]');
  } finally { i18n.setLang(de); }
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
