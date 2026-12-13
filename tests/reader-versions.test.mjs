// Versions of a document (Eugene, 2026-11-30: "the new transcription should not overwrite the old one it
// should just add to the list of transcriptions ... it's okay if there are duplicate names. don't
// overright the old one."). Converting a PDF that has text adds a new document with the same title and
// source; the versions share the folder file or the one stored PDF; Delete takes one version, the file
// (Recycle Bin) or the stored PDF only with the last. Synthetic PDFs, a stub Marker, the Recycle Bin
// stubbed; no model is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { createEngines } from '../bridge/reader-engines.mjs';
import { makePdf } from './pdf-fixture.mjs';
import { existingReaderDir, records, stub, tempDir } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
const pdfWith = words => makePdf([[{ text: words, y: 700 }]]);

async function library(t, { folder } = {}) {
  const record = join(tempDir(t), 'runs.jsonl');
  const engines = createEngines({ markerPath: null, claude: true, codex: false },
    { commands: { marker: stub('marker', record), claude: stub('claude', record) }, agentCli: () => null });
  const dir = existingReaderDir(t);
  const trashed = [];
  const reader = createReader({ folder: false, scanSeconds: 3600 }, { dir, engines, log: () => {}, ...(folder && { folder }),
    trash: async (root, rel) => { trashed.push(rel); } });
  t.after(() => reader.close());
  if (folder) await reader.start();
  const route = (key, query = '', body) => reader.routes[key](q(query), body);
  return {
    reader, dir, trashed, runs: () => records(record).filter(run => run.args[0] !== '--help').map(run => run.mode),
    list: async () => (await route('GET /api/reader/list', 'page=0')).items,
    item: async id => (await route('GET /api/reader/item', `id=${id}`)).item,
    text: async id => (await route('GET /api/reader/doc', `id=${id}`)).text,
    convert: (id, engine) => route('POST /api/reader/convert', '', { id, engine }),
    remove: id => route('POST /api/reader/delete', '', { id }),
    upload: (name, bytes) => route('POST /api/reader/upload', `name=${encodeURIComponent(name)}`, bytes),
    storedPdfs: () => existsSync(join(dir, 'files')) ? readdirSync(join(dir, 'files')).filter(name => name.endsWith('.pdf')) : [],
  };
}

test('Convert adds a version: the old text stays, the list shows both (newest first, same title), one stored PDF for both', async t => {
  const lib = await library(t);
  const added = await lib.upload('Pitch deck.pdf', pdfWith('Pitch deck words.'));
  await lib.reader.idle();
  const first = await lib.item(added.id);
  assert.deepEqual([first.engine, 'versions' in first], ['marker', false]);
  const oldText = await lib.text(added.id);
  const version = await lib.convert(added.id, 'claude');
  assert.notEqual(version.id, added.id);
  await lib.reader.idle();
  const items = await lib.list();
  assert.deepEqual(items.map(item => [item.id, item.title, item.engine, item.versions]),
    [[version.id, 'Pitch deck', 'claude', 2], [added.id, 'Pitch deck', 'marker', 2]]);
  assert.ok(items[0].addedAt >= items[1].addedAt);
  assert.equal(await lib.text(added.id), oldText, 'the Marker text is kept');
  assert.equal(await lib.text(version.id), '# Claude Transcript\n\nTranscribed by the stub.');
  // The same method again: another version (duplicate names are fine).
  const again = await lib.convert(version.id, 'marker');
  await lib.reader.idle();
  assert.deepEqual((await lib.list()).map(item => [item.id, item.engine, item.versions]),
    [[again.id, 'marker', 3], [version.id, 'claude', 3], [added.id, 'marker', 3]]);
  assert.deepEqual(lib.runs(), ['marker', 'claude', 'marker']);
  assert.equal(lib.storedPdfs().length, 1, 'the versions share the one stored PDF');
});

test('Delete takes only that version; the stored PDF stays while a version uses it, and goes with the last', async t => {
  const lib = await library(t);
  const added = await lib.upload('Ferry timetable.pdf', pdfWith('Ferry words.'));
  await lib.reader.idle();
  const version = await lib.convert(added.id, 'claude');
  await lib.reader.idle();
  // The first one goes; the version keeps its text and the shared PDF.
  assert.deepEqual(await lib.remove(added.id), { ok: true });
  assert.deepEqual((await lib.list()).map(item => [item.id, 'versions' in item]), [[version.id, false]]);
  assert.equal(lib.storedPdfs().length, 1);
  // The shared PDF still converts: another version from it.
  const third = await lib.convert(version.id, 'marker');
  await lib.reader.idle();
  assert.equal((await lib.item(third.id)).status, 'ready');
  await lib.remove(version.id);
  assert.equal(lib.storedPdfs().length, 1, 'the third version still uses it');
  await lib.remove(third.id);
  assert.deepEqual(lib.storedPdfs(), [], 'gone with the last version');
  assert.deepEqual(await lib.list(), []);
});

test('A folder file goes to the Recycle Bin only when the last document made from it is deleted', async t => {
  const folder = join(tempDir(t), 'in');
  const lib = await library(t, { folder });
  writeFileSync(join(folder, 'Harbour plan.pdf'), pdfWith('Harbour words.'));
  await lib.reader.scan();
  await lib.reader.idle();
  const [original] = await lib.list();
  const version = await lib.convert(original.id, 'claude');
  await lib.reader.idle();
  assert.deepEqual((await lib.list()).map(item => [item.source, item.versions]), [['folder', 2], ['folder', 2]]);
  // An unchanged file: the scan adds nothing.
  await lib.reader.scan();
  await lib.reader.idle();
  assert.equal((await lib.list()).length, 2);
  await lib.remove(original.id);
  assert.deepEqual(lib.trashed, [], 'the file stays for the other version');
  assert.deepEqual((await lib.list()).map(item => item.id), [version.id]);
  await lib.remove(version.id);
  assert.deepEqual(lib.trashed, ['Harbour plan.pdf'], 'the last one sends the file to the Recycle Bin');
});

test('a folder file deleted on the PC hides every version; when it comes back its newest version returns, the others leave', async t => {
  const folder = join(tempDir(t), 'in');
  const lib = await library(t, { folder });
  const file = join(folder, 'Survey.pdf');
  writeFileSync(file, pdfWith('Survey words.'));
  await lib.reader.scan();
  await lib.reader.idle();
  const [original] = await lib.list();
  const version = await lib.convert(original.id, 'claude');
  await lib.reader.idle();
  rmSync(file);
  await lib.reader.scan();
  await lib.reader.idle();
  assert.deepEqual(await lib.list(), []);
  writeFileSync(file, pdfWith('Survey words, back again.'));
  await lib.reader.scan();
  await lib.reader.idle();
  const back = await lib.list();
  assert.deepEqual(back.map(item => [item.id, item.status, 'versions' in item]), [[version.id, 'ready', false]]);
  await lib.reader.flush();
  const index = JSON.parse(readFileSync(join(lib.dir, 'index.json'), 'utf8')).items;
  assert.equal(index.some(record => record.id === original.id), false, 'the older version left the library');
});

test('Open PDF in Reader on an attachment already converted opens its newest version', async t => {
  const lib = await library(t);
  let downloads = 0;
  const open = () => lib.reader.addFile({ source: 'chat', key: 'chat-1\nmessage-1\n0',
    fetch: async () => { downloads++; return { name: 'Harbour report.pdf', bytes: pdfWith('Report words.') }; } });
  const first = await open();
  await lib.reader.idle();
  const version = await lib.convert(first.id, 'claude');
  await lib.reader.idle();
  const again = await open();
  assert.deepEqual([again.id, again.existing], [version.id, true]);
  assert.equal(downloads, 1, 'nothing downloaded again');
  // The same bytes uploaded from the phone: the newest document with those bytes too.
  const upload = await lib.upload('Copy.pdf', pdfWith('Upload words.'));
  await lib.reader.idle();
  const uploadVersion = await lib.convert(upload.id, 'claude');
  await lib.reader.idle();
  assert.equal((await lib.upload('Copy.pdf', pdfWith('Upload words.'))).id, uploadVersion.id);
});
