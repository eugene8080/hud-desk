import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { epubToMarkdown, epubZip } from '../bridge/reader-epub.mjs';
import { pdfToMarkdown } from '../bridge/reader-pdf.mjs';
import { createReader } from '../bridge/reader.mjs';
import { markerPages, markdownStructure, STRUCTURE_VERSION, textDigest } from '../bridge/reader-structure.mjs';
import { makePdf } from './pdf-fixture.mjs';
import { existingReaderDir, noEngines, serve, tempDir, until } from './reader-helpers.mjs';

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

function makeZip(entries) {
  const locals = [], directory = [];
  let at = 0;
  for (const [name, value] of entries) {
    const path = Buffer.from(name), bytes = Buffer.from(value);
    const method = name === 'mimetype' ? 0 : 8;
    const data = method ? deflateRawSync(bytes) : bytes;
    const crc = crc32(bytes);
    const local = Buffer.alloc(30), entry = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(path.length, 26);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4);
    local.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(at, 42);
    locals.push(local, path, data);
    directory.push(entry, path);
    at += local.length + path.length + data.length;
  }
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(directory.reduce((sum, entry) => sum + entry.length, 0), 12);
  eocd.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, ...directory, eocd]);
}

const html = content => `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Field guide</title></head><body>${content}</body></html>`;
function epub({ ncx = false, encryption, extra = [] } = {}) {
  const nav = ncx ? '<item id="nav" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'
    : '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>';
  return makeZip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="Book/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
    ['Book/book.opf', `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:example:field-guide</dc:identifier><dc:title>Coastal Field Guide</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-12-05T00:00:00Z</meta></metadata><manifest>${nav}<item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="chapters/two.xhtml" media-type="application/xhtml+xml"/></manifest><spine toc="nav"><itemref idref="one"/><itemref idref="two"/></spine></package>`],
    ['Book/one.xhtml', html('<h1>First shore</h1><p>Across the beach, <a href="chapters/two.xhtml#high%2Dtide">read the tide notes</a>.</p><script>omit this script</script>')],
    ['Book/chapters/two.xhtml', html('<h1>Second shore</h1><p>Older notes.</p><h2 id="high-tide">High tide</h2><p>Café lights across the harbour.</p>')],
    ncx ? ['Book/toc.ncx', '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint id="one"><navLabel><text>NCX shores</text></navLabel><content src="one.xhtml"/><navPoint id="two"><navLabel><text>NCX tides</text></navLabel><content src="chapters/two.xhtml#high-tide"/></navPoint></navPoint></navMap></ncx>']
      : ['Book/nav.xhtml', html('<nav epub:type="toc"><ol><li><a href="one.xhtml">Discover the shore</a><ol><li><a href="chapters/two.xhtml#high-tide">Discover high tide</a></li></ol></li></ol></nav>')],
    ...(encryption ? [['META-INF/encryption.xml', encryption]] : []),
    ...extra,
  ]);
}

const PDF = makePdf([[{ text: 'Our invented introduction to the shore.', y: 680 }],
  [{ text: 'Closing words on the harbour page.', y: 680 }]], { outline: true });
const mark = n => `{${n}}${'-'.repeat(48)}\n\n`;
const q = fields => new URLSearchParams(fields);

test('PDF sidecar from destinations and annotations, and a separate sidecar rebuilt on re-conversion', async t => {
  const dir = tempDir(t);
  const engines = { ...noEngines, ready: async () => true,
    marker: async () => `${mark(0)}First page has new and much longer text.\n\n${mark(1)}Closing words on the harbour page.` };
  const reader = createReader({ folder: false, pdfEngine: 'text' }, { dir, engines });
  t.after(() => reader.close());
  const route = (method, fields = {}, body) => reader.routes[method](q(fields), body);
  await route('POST /api/reader/settings', {}, { pdfEngine: 'text' });
  const { id } = await route('POST /api/reader/upload', { name: 'Outline.pdf' }, PDF);
  await reader.idle();
  const original = await route('GET /api/reader/doc', { id });
  const second = original.text.indexOf('Closing words');
  assert.deepEqual(original.structure, { pages: [0, second], contents: [
    { title: 'Introduction from outline', level: 1, offset: 0 },
    { title: 'Appendix from outline', level: 2, offset: second },
  ], contentsSource: 'outline', links: [{ offset: 0, target: second }] });
  const sidecar = async id => JSON.parse(await readFile(join(dir, 'docs', `${id}.json`), 'utf8'));
  assert.equal((await sidecar(id)).digest, textDigest(original.text));
  const bookmarks = await route('POST /api/reader/bookmarks', {}, { id, action: 'add', offset: second });
  const converted = await route('POST /api/reader/convert', {}, { id, engine: 'marker' });
  assert.notEqual(converted.id, id);
  await reader.idle();
  const doc = await route('GET /api/reader/doc', { id: converted.id });
  const next = doc.text.indexOf('Closing words');
  assert.notEqual(next, second);
  assert.deepEqual(doc.structure.pages, [0, next]);
  assert.equal(doc.structure.contents[1].offset, next);
  assert.equal(doc.structure.contentsSource, 'outline');
  assert.equal(doc.structure.links[0].target, next);
  assert.equal((await sidecar(converted.id)).digest, textDigest(doc.text));
  assert.equal((await sidecar(id)).pages[1], second);
  const inherited = (await route('GET /api/reader/bookmarks', { id: converted.id })).items;
  assert.deepEqual(inherited, [{ ...bookmarks.items[0], offset: next }]);
  const found = await route('GET /api/reader/find', { id: converted.id, q: 'harbour' });
  assert.deepEqual(found.items, [{ offset: doc.text.indexOf('harbour'), snippet: 'Closing words on the harbour page.', page: 2 }]);
  assert.deepEqual(markerPages(`${mark(0)}Text only.\n\n${mark(2)}Unknown page.`).pages, []);
});

const paragraph = 'On the coast, the survey crew wrote down what they saw.';
const titleLine = (text, y = 590) => ({ text, size: 18, y });
const page = (...lines) => [{ text: paragraph, y: 720 }, ...lines, { text: paragraph, y: 500 }];
const printedPages = [
  page(),
  [
    titleLine('TABLE OF CONTENTS', 720),
    { text: 'Introduction. . . . . 1', y: 675 },
    { text: 'I. TIDAL ROUTES Chapter 1 Low Water...2 a. The Jetty. . . 3', y: 660 },
    { text: 'c. The Channel 4', x: 90, y: 645 },
    { text: 'Charts 5', x: 90, y: 630 },
  ],
  page(),
  page(titleLine('Introduction')),
  page(titleLine('I. TIDAL ROUTES', 630), titleLine('Chapter 1 Low Water')),
  page(titleLine('a. The Jetty')),
  page(titleLine('c. The Channel')),
  page(), // The printed reference still maps here when the title is absent.
];

test('Printed PDF contents resolve run-together entries, nesting, title offsets and missing titles', async () => {
  const { markdown, structure } = await pdfToMarkdown(makePdf(printedPages));
  const { pages, contents, contentsSource } = structure;
  assert.equal(contentsSource, 'printed');
  assert.deepEqual(contents, [
    { title: 'Introduction', level: 1, offset: markdown.lastIndexOf('## Introduction') },
    { title: 'I. TIDAL ROUTES', level: 1, offset: markdown.lastIndexOf('## I. TIDAL ROUTES') },
    { title: 'Chapter 1 Low Water', level: 2, offset: markdown.lastIndexOf('## Chapter 1 Low Water') },
    { title: 'a. The Jetty', level: 2, offset: markdown.lastIndexOf('## a. The Jetty') },
    { title: 'c. The Channel', level: 2, offset: markdown.lastIndexOf('## c. The Channel') },
    { title: 'Charts', level: 2, offset: pages[7] },
  ]);
  assert.deepEqual(contents.map(({ offset }) => pages.findLastIndex(start => start <= offset) + 1), [4, 5, 5, 6, 7, 8]);
  assert.ok(contents.every(({ offset }) => offset >= pages[3]));
  const withOutline = await pdfToMarkdown(makePdf(printedPages, { outline: true }));
  assert.equal(withOutline.structure.contentsSource, 'outline');
  assert.deepEqual(withOutline.structure.contents.map(row => row.title), ['Introduction from outline', 'Appendix from outline']);
});

test('Printed Roman parts keep alphabetic sections at one level and jump past running headers to titles', async () => {
  const contents = [
    'I. WIND NOTES A. Foam Lab...1 B. Look-Through Survey...1',
    'C. Survey Principles....2',
    'D. Lantern Activity?...2 E. Gravel...2 F. Rain...2 G. Perches...2 H. Sand...2 I. Drift...2',
    'II. TIDE NOTES...3 A. Soundings...3 B. Shores...3',
    'C. The Watch...4 D. Further Readings...4',
    'III. MOORINGS...4 IV. ROUTES...4 V. MAPS...4',
  ].map((text, i) => ({ text, y: 685 - i * 14 }));
  const pdf = makePdf([
    page(),
    [titleLine('Contents', 722), ...contents],
    page(),
    [
      { text: '1 A. FOAM LAB [Vol. 8]', y: 750 },
      titleLine('I. WIND NOTES', 700),
      { text: 'The introduction comes before the first section.', y: 670 },
      { text: 'A. Foam Lab', y: 656 },
      { text: paragraph, y: 642 },
      titleLine('B. LOOK- Through', 590),
      titleLine('Survey.', 560),
      { text: paragraph, y: 520 },
    ],
    [
      { text: '2026] C. SURVEY PRINCIPLES 2', y: 750 },
      { text: paragraph, y: 690 },
      { text: 'C. Survey Principles1', y: 676 },
      { text: paragraph, y: 662 },
      { text: 'D. Lantern Activity?>3', y: 648 },
      { text: paragraph, y: 634 },
      titleLine('I. Drift'),
    ],
    page(titleLine('II. TIDE NOTES', 646), titleLine('A. Soundings', 614), titleLine('B. Shores', 580)),
    page(titleLine('C. The Watch', 690), titleLine('V. MAPS', 580)),
  ]);
  const { markdown, structure } = await pdfToMarkdown(pdf);
  assert.equal(structure.contentsSource, 'printed');
  const rows = structure.contents;
  assert.deepEqual(rows.map(row => row.level), [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 1, 1, 1]);
  const entry = title => rows.find(row => row.title === title);
  assert.equal(entry('I. WIND NOTES').offset, markdown.lastIndexOf('## I. WIND NOTES'));
  assert.equal(entry('A. Foam Lab').offset, markdown.lastIndexOf('A. Foam Lab'));
  assert.equal(entry('B. Look-Through Survey').offset, markdown.lastIndexOf('## B. LOOK- Through'));
  assert.equal(entry('C. Survey Principles').offset, markdown.lastIndexOf('C. Survey Principles1'));
  assert.equal(entry('D. Lantern Activity?').offset, markdown.lastIndexOf('D. Lantern Activity?>3'));
  assert.equal(entry('I. Drift').offset, markdown.lastIndexOf('## I. Drift'));
  assert.equal(entry('D. Further Readings').offset, structure.pages[6]);
});

test('Printed back matter is top-level and section jumps tolerate fragmented titles and missing labels', async () => {
  const backMatter = ['CLOSING REFLECTIONS', 'NOTES AND CREDITS', 'INDEX OF ESTUARIES', 'INDEX OF VESSELS', 'FIELD GLOSSARY'];
  const contents = [
    'OPENING REMARKS...1',
    'I.AIRFLOW STUDIES...2 B. Comparing Offshore Sensor Recounts with Buoy Logs...2',
    'H. Coastal Winds...3 I.Lofting of the Coastline Thermal Layer...4',
    ...backMatter.map((title, i) => title + '...' + (i + 5)),
  ].map((text, i) => ({ text, y: 685 - i * 14 }));
  contents[3] = { ...contents[3], text: 'Boxed Observations...4 ' + contents[3].text, x: 92 };
  const pdf = makePdf([
    page(),
    [titleLine('Contents', 730), ...contents],
    page(),
    page(titleLine('OPENING REMARKS')),
    [
      { text: '2 AIRFLOW REVIEW [Vol. 7]', y: 750 },
      titleLine('I. AIRFLOW STUDIES', 720),
      ...Array.from({ length: 7 }, (_, i) => ({ text: paragraph, y: 690 - i * 14 })),
      titleLine('B. Comparing Offshore', 560),
      titleLine('Sensor Re-', 530),
      titleLine('counts with', 500),
      titleLine('Buoy Logs.', 470),
    ],
    page(titleLine('H. Coastal Winds')),
    [
      { text: '2032] COASTAL WEATHER FIELD REPORT 4', y: 750 },
      titleLine('Lofting of the Coastline Thermal Layer', 690),
      { text: paragraph, y: 630 },
    ],
    ...backMatter.map(title => page(titleLine(title))),
  ]);
  const { markdown, structure } = await pdfToMarkdown(pdf);
  assert.equal(structure.contentsSource, 'printed');
  const byTitle = new Map(structure.contents.map(row => [row.title, row]));
  assert.deepEqual(backMatter.map(title => byTitle.get(title).level), [1, 1, 1, 1, 1]);
  assert.equal(byTitle.get('Boxed Observations').level, 2);
  const split = byTitle.get('B. Comparing Offshore Sensor Recounts with Buoy Logs');
  assert.equal(split.level, 2);
  assert.equal(split.offset, markdown.lastIndexOf('## B. Comparing Offshore'));
  assert.ok(split.offset - structure.pages[4] > 400);
  const letter = byTitle.get('I.Lofting of the Coastline Thermal Layer');
  assert.equal(letter.level, 2);
  assert.equal(letter.offset, markdown.lastIndexOf('## Lofting of the Coastline Thermal Layer'));
  assert.ok(letter.offset > structure.pages[6]);
});

test('Printed contents use the second page’s own indentation and match a damaged final title letter', async () => {
  const correct = 'B. Comparing Distant Pressure Records Against Baywindows';
  const damaged = 'B. Comparing Distant Pressure Records Against Baywindowp9';
  const similar = 'B. Comparing Distant Pressure Totals Against Baywindowp9';
  const pdf = makePdf([
    page(), page(),
    [
      { ...titleLine('Contents', 730), x: 170 },
      { text: 'OPENING NOTE 1', x: 56, y: 690 },
      { text: 'I. PRESSURE SURVEYS 2', x: 68, y: 675 },
      { text: 'A. Inland Calibration 2', x: 91, y: 660 },
      { text: correct + ' 2', x: 92, y: 645 },
    ],
    [
      { text: 'H. Crosswind Logs 3', x: 119, y: 730 },
      { text: 'I. Upland Readings 4', x: 119, y: 715 },
      { text: 'J. Coastline Readings 4', x: 119, y: 700 },
      { text: 'FINAL OBSERVATIONS 5', x: 84, y: 680 },
      { text: 'NOTES AND CREDITS 6', x: 84, y: 665 },
      { text: 'INDEX OF HARBORS 7', x: 84, y: 650 },
      { text: 'FIELD GLOSSARY 8', x: 84, y: 635 },
      { text: 'Source Notes 8', x: 85, y: 620 },
      { text: 'Reading List 8', x: 119, y: 605 },
    ],
    page(titleLine('OPENING NOTE')),
    [
      { text: '2 COASTAL WEATHER REVIEW [Vol. 5]', y: 750 },
      titleLine('I. PRESSURE SURVEYS', 708),
      titleLine(similar, 674),
      ...Array.from({ length: 7 }, (_, i) => ({ text: paragraph, y: 640 - i * 14 })),
      titleLine(damaged, 520),
    ],
    page(titleLine('H. Crosswind Logs')),
    page(titleLine('I. Upland Readings', 625), titleLine('J. Coastline Readings')),
    page(titleLine('FINAL OBSERVATIONS')),
    page(titleLine('NOTES AND CREDITS')),
    page(titleLine('INDEX OF HARBORS')),
    page(titleLine('FIELD GLOSSARY')),
  ]);
  const { markdown, structure } = await pdfToMarkdown(pdf);
  assert.equal(structure.contentsSource, 'printed');
  assert.deepEqual(structure.contents.map(row => row.level), [1, 1, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 2]);
  const row = structure.contents.find(row => row.title === correct);
  assert.equal(row.offset, markdown.lastIndexOf('## ' + damaged));
  assert.ok(row.offset - structure.pages[5] > 400);
});

test('Unverified printed numbering falls back to filtered text headings and logs a fixed reason', async t => {
  const dir = tempDir(t), logs = [];
  const reader = createReader({ folder: false, pdfEngine: 'text' }, { dir, engines: noEngines, log: line => logs.push(line) });
  t.after(() => reader.close());
  const route = (method, fields = {}, body) => reader.routes[method](q(fields), body);
  const bytes = makePdf([
    page(titleLine('***'), titleLine('---', 650), titleLine('###', 548)),
    [{ text: 'Contents', y: 700 }, { text: 'Shallows...1', y: 680 }, { text: 'Headland...2', y: 665 }],
    page(titleLine('Shallows'), titleLine('A' + 'i'.repeat(123), 550)),
    page(titleLine('a sentence fragment'), titleLine('Goodwill47', 550)),
    page(titleLine('Headland')),
  ]);
  const { id } = await route('POST /api/reader/upload', { name: 'Unverified.pdf' }, bytes);
  await reader.idle();
  const { structure } = await route('GET /api/reader/doc', { id });
  assert.equal(structure.contentsSource, 'headings');
  assert.deepEqual(structure.contents.map(row => row.title), ['Shallows', 'Goodwill', 'Headland']);
  assert.equal(structure.pages.length, 5);
  assert.match(logs.join('\n'), /no consistent page offset/);
  assert.doesNotMatch(logs.join('\n'), /Shallows|Headland|Goodwill|Unverified/i);
  const sparse = await pdfToMarkdown(makePdf([page(titleLine('Shallows')), page(titleLine('Headland'))]));
  assert.deepEqual(sparse.structure.contents, []);
  assert.equal(sparse.structure.pages.length, 2);
});

test('Opening an old PDF sidecar rebuilds printed contents without changing stored text or reading position', async t => {
  const dir = tempDir(t);
  const engines = { ...noEngines, ready: async () => true,
    marker: async () => printedPages.map((_, i) => mark(i) + [
      'A new title page.', '# Contents', 'A longer foreword.', 'Before the title.\n\n# Introduction',
      '# I. TIDAL ROUTES\n\n## Chapter 1 Low Water', 'The transcription missed the title.', '### c. The Channel', 'Charts appear here.',
    ][i]).join('\n\n') };
  const reader = createReader({ folder: false, pdfEngine: 'text' }, { dir, engines });
  t.after(() => reader.close());
  const route = (method, fields = {}, body) => reader.routes[method](q(fields), body);
  await route('POST /api/reader/settings', {}, { pdfEngine: 'text' });
  const { id } = await route('POST /api/reader/upload', { name: 'Tides.pdf' }, makePdf(printedPages));
  await reader.idle();
  const original = await route('GET /api/reader/doc', { id });
  const path = join(dir, 'docs', id + '.json');
  const old = { ...markdownStructure(original.text), version: 1, digest: textDigest(original.text), pages: original.structure.pages };
  await writeFile(path, JSON.stringify(old));
  const open = () => route('GET /api/reader/doc', { id });
  const [rebuilt, simultaneous] = await Promise.all([open(), open()]);
  assert.deepEqual(rebuilt, original);
  assert.deepEqual(simultaneous, original);
  const metadata = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(metadata.version, STRUCTURE_VERSION);
  assert.equal(metadata.contentsSource, 'printed');
  for (const version of [2, 3]) {
    const stalePrinted = { ...metadata, version, contents: metadata.contents.map(row => ({ ...row, level: 1, offset: 0 })) };
    await writeFile(path, JSON.stringify(stalePrinted));
    assert.deepEqual(await open(), original);
    assert.equal(JSON.parse(await readFile(path, 'utf8')).version, STRUCTURE_VERSION);
  }
  const converted = await route('POST /api/reader/convert', {}, { id, engine: 'marker' });
  await reader.idle();
  const doc = await route('GET /api/reader/doc', { id: converted.id });
  assert.equal(doc.structure.contentsSource, 'printed');
  assert.equal(doc.structure.contents[0].offset, doc.text.indexOf('# Introduction'));
  assert.equal(doc.structure.contents[3].offset, doc.structure.pages[5]);
});

test('Scanned PDF can use printed contents from Marker or fall back to its headings', async t => {
  const dir = tempDir(t);
  const engines = { ...noEngines, ready: async () => true, marker: async () => [
    '# Sommaire\n\nEaux calmes ... 1\nCourants ... 2', 'Préface',
    '# Eaux calmes\n\nUne courte note.', '# Courants\n\nUne autre note.',
  ].map((text, i) => mark(i) + text).join('\n\n') };
  const reader = createReader({ folder: false, pdfEngine: 'local' }, { dir, engines });
  t.after(() => reader.close());
  const route = (method, fields = {}, body) => reader.routes[method](q(fields), body);
  const { id } = await route('POST /api/reader/upload', { name: 'Waters.pdf' }, makePdf([[], [], [], []]));
  await reader.idle();
  const scanned = await route('GET /api/reader/doc', { id });
  assert.equal(scanned.structure.contentsSource, 'printed');
  assert.deepEqual(scanned.structure.contents.map(row => row.offset), scanned.structure.pages.slice(2));
  engines.marker = async () => mark(0) + '# Tiny Marker Heading';
  const single = await route('POST /api/reader/upload', { name: 'Short.pdf' }, makePdf([[]]));
  await reader.idle();
  const heading = await route('GET /api/reader/doc', { id: single.id });
  assert.equal(heading.structure.contentsSource, 'headings');
  assert.deepEqual(heading.structure.contents.map(row => row.title), ['Tiny Marker Heading']);
});

test('Markdown headings and links, with fallback for missing or stale sidecars', async t => {
  const dir = tempDir(t);
  const { get, post } = await serve(t, { readerOptions: { dir, engines: noEngines } });
  const text = '# Shore\n\n[Jump](#water)\n\n```md\n## Ignore this\n```\n\nWater\n-----\n\nTide below the dock.';
  const { id } = (await post('/api/reader/add', { text })).data;
  const target = text.indexOf('Water');
  const wanted = { pages: [], contents: [{ title: 'Shore', level: 1, offset: 0 }, { title: 'Water', level: 2, offset: target }],
    links: [{ title: 'Jump', offset: text.indexOf('[Jump]'), target }] };
  const sidecar = join(dir, 'docs', `${id}.json`);
  assert.deepEqual(markdownStructure(text), wanted);
  assert.deepEqual((await get(`/api/reader/doc?id=${id}`)).data.structure, wanted);
  assert.equal(JSON.parse(await readFile(sidecar, 'utf8')).digest, textDigest(text));
  await rm(sidecar);
  assert.deepEqual((await get(`/api/reader/doc?id=${id}`)).data.structure, wanted);
  await writeFile(sidecar, JSON.stringify({ version: 1, digest: textDigest('old'), pages: [99], contents: [], links: [] }));
  assert.deepEqual((await get(`/api/reader/doc?id=${id}`)).data.structure, wanted);
});

test('EPUB uploads convert spine text, nav fragments and internal links without leaking content', async t => {
  const dir = tempDir(t), lines = [];
  const { get, call } = await serve(t, { readerOptions: { dir, engines: noEngines, log: line => lines.push(line) } });
  const result = await call('/api/reader/upload?name=Guide.epub', { method: 'POST', raw: epub(), contentType: 'application/octet-stream' });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  const { id } = result.data;
  const { title, text, kind, structure } = (await get(`/api/reader/doc?id=${id}`)).data;
  assert.equal(title, 'Coastal Field Guide');
  assert.equal(kind, 'epub');
  assert.match(text, /^# First shore/);
  assert.match(text, /# Second shore\n\nOlder notes\.\n\n## High tide/);
  assert.doesNotMatch(text, /omit this script|EPUBMARK/);
  const target = text.indexOf('## High tide');
  assert.deepEqual(structure, { pages: [], contents: [
    { title: 'Discover the shore', level: 1, offset: 0 }, { title: 'Discover high tide', level: 2, offset: target },
  ], links: [{ title: 'read the tide notes', offset: text.indexOf('read the tide notes'), target }] });
  assert.deepEqual((await get(`/api/reader/find?${q({ id, q: 'cafe lights' })}`)).data.items,
    [{ offset: text.indexOf('Café lights'), snippet: 'Café lights across the harbour.', section: 'Discover high tide' }]);
  assert.doesNotMatch(lines.join('\n'), /Coastal Field Guide|cafe lights|across the harbour/i);
  const ncx = epubToMarkdown(epub({ ncx: true }));
  assert.deepEqual(ncx.structure.contents.map(row => [row.title, row.level, ncx.markdown.slice(row.offset, row.offset + 4)]),
    [['NCX shores', 1, '# Fi'], ['NCX tides', 2, '## H']]);
});

test('EPUB folder accepts valid books and reports a fixed DRM reason for protected books', async t => {
  const dir = existingReaderDir(t), folder = join(tempDir(t), 'in');
  await mkdir(folder);
  await writeFile(join(folder, 'Guide.epub'), epub());
  await writeFile(join(folder, 'Locked.epub'), epub({ encryption: '<encryption><EncryptedData><KeyInfo><EncryptedKey/></KeyInfo></EncryptedData></encryption>' }));
  const { get } = await serve(t, { start: true, readerOptions: { dir, folder, engines: noEngines } });
  const items = await until(async () => {
    const { items } = (await get('/api/reader/list')).data;
    return items.length === 2 && items.every(item => item.status !== 'converting') && items;
  });
  assert.equal(items.find(item => item.status === 'ready').title, 'Coastal Field Guide');
  assert.equal(items.find(item => item.status === 'failed').error, 'DRM-protected EPUB');
});

test('EPUB ZIP rejects traversal, encryption and inflated sizes while permitting font obfuscation', () => {
  for (const path of ['../walkout', '/rooted', 'C:/rooted', 'Book\\..\\escape']) {
    assert.throws(() => epubToMarkdown(epub({ extra: [[path, 'ignored']] })), { code: 'unsafe EPUB ZIP path' });
  }
  assert.throws(() => epubZip(epub(), { maxEntries: 2 }), { code: 'EPUB exceeds ZIP entry limit' });
  assert.throws(() => epubZip(epub(), { maxInflated: 200 }), { code: 'EPUB exceeds inflated size limit' });
  assert.throws(() => epubZip(epub(), { maxEntry: 200 }), { code: 'EPUB exceeds inflated size limit' });
  const encrypted = algorithm => `<encryption><EncryptedData><EncryptionMethod Algorithm="${algorithm}"/></EncryptedData></encryption>`;
  assert.throws(() => epubToMarkdown(epub({ encryption: encrypted('urn:example:content-key') })), { code: 'DRM-protected EPUB' });
  assert.match(epubToMarkdown(epub({ encryption: encrypted('http://www.idpf.org/2008/embedding') })).markdown, /High tide/);
  const zip = makeZip([['mimetype', 'application/epub+zip'], ['chapter', 'x'.repeat(1000)]]);
  const second = zip.indexOf(Buffer.from('504b0102', 'hex'), zip.indexOf(Buffer.from('504b0102', 'hex')) + 4);
  zip.writeUInt32LE(40, second + 24);
  assert.throws(() => epubZip(zip)('chapter'), { code: 'not a readable EPUB' });
});

test('Bookmark routes add, list, delete and persist across bridge instances', async t => {
  const dir = tempDir(t);
  const { get, post, reader } = await serve(t, { readerOptions: { dir, engines: noEngines } });
  const text = '# Shore\n\nA lantern on the shore near the pier.';
  const id = (await post('/api/reader/add', { text })).data.id;
  const offset = text.indexOf('A lantern');
  const path = `/api/reader/bookmarks?id=${id}`;
  const added = await post('/api/reader/bookmarks', { id, action: 'add', offset });
  assert.equal(added.status, 200);
  const [item] = added.data.items;
  assert.deepEqual(item, { id: item.id, offset, label: 'A lantern on the shore near the pier.' });
  assert.equal((await post('/api/reader/bookmarks', { id, action: 'add', offset })).data.items.length, 1);
  assert.equal((await post('/api/reader/bookmarks', { id, action: 'add', offset: text.length + 1 })).status, 400);
  assert.deepEqual((await get(path)).data.items, [item]);
  await reader.close();
  const restarted = await serve(t, { readerOptions: { dir, engines: noEngines } });
  assert.deepEqual((await restarted.get(path)).data.items, [item]);
  assert.deepEqual((await restarted.post('/api/reader/bookmarks', { id, action: 'delete', bookmark: item.id })).data.items, []);
  assert.deepEqual((await restarted.get(path)).data.items, []);
});
