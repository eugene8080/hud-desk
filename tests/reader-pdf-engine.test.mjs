// The Reader's 'PDF conversion' setting (Eugene, 2026-11-30: "It's also not clear what is doing the PDF
// transcription, whether it's the local AI, cloud, or codecs. I think you need to give the user the
// option to choose instead of just doing it. Some people might not want to pay tokens."). Kept on the
// bridge: local (Marker, else the text layer; the default), text (the text layer only), ask (a new PDF
// waits for the user's choice), claude, codex. Synthetic PDFs; Marker, Claude and Codex are stub
// executables that record each run (tests/fixtures/reader/stub-engine.mjs): no model is ever called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader, PDF_SETTINGS } from '../bridge/reader.mjs';
import { createEngines } from '../bridge/reader-engines.mjs';
import { articlePdf, makePdf, scannedPdf } from './pdf-fixture.mjs';
import { existingReaderDir, records, serve, stub, tempDir } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
// No proxy for the cloud runs (tests/reader-helpers.mjs points CLAUDE_CONFIG_DIR at an empty folder).
const DIRECT = { proxy: null, from: 'none' };
const pdfSettings = ({ ok, pdfEngine, options, cloudProxy }) => ({ ok, pdfEngine, options, cloudProxy });
// A one-page PDF with its own words, so that each file has its own bytes (uploads are matched by them).
const pdfWith = words => makePdf([[{ text: words, y: 700 }]]);

// Stub engines; runs() lists the conversions that ran (the Marker probe, '--help', left out), by mode.
function stubEngines(t, { marker = true, claude = true, codex = true, claudeMode = 'claude', claudeModel } = {}) {
  const record = join(tempDir(t), 'runs.jsonl');
  const commands = { ...(marker && { marker: stub('marker', record) }), ...(claude && { claude: stub(claudeMode, record) }),
    ...(codex && { codex: stub('codex', record) }) };
  const engines = createEngines({ markerPath: null, claude, codex, claudeModel }, { commands, agentCli: () => null, routeFile: null });
  return { engines, commandsRun: () => records(record), runs: () => records(record).filter(run => run.args[0] !== '--help').map(run => run.mode.replace(/-slow$/, '')) };
}

// A Reader on a temporary library (or `dir`), with a folder when `folder` is given (started).
async function library(t, engines, { dir = existingReaderDir(t), folder, log = () => {} } = {}) {
  const reader = createReader({ folder: false, scanSeconds: 3600 }, { dir, engines, log, ...(folder && { folder }) });
  t.after(() => reader.close());
  if (folder) await reader.start();
  const route = (key, query = '', body) => reader.routes[key](q(query), body);
  return {
    reader, dir,
    get: () => route('GET /api/reader/settings'),
    set: pdfEngine => route('POST /api/reader/settings', '', { pdfEngine }),
    list: async () => (await route('GET /api/reader/list', 'page=0')).items,
    item: async id => (await route('GET /api/reader/item', `id=${id}`)).item,
    doc: id => route('GET /api/reader/doc', `id=${id}`),
    upload: (name, bytes) => route('POST /api/reader/upload', `name=${encodeURIComponent(name)}`, bytes),
    // A PDF attachment from Chat, as bridge/server.mjs adds it (the download stubbed).
    chat: (key, bytes) => reader.addFile({ source: 'chat', key, fetch: async () => ({ name: 'Harbour report.pdf', bytes }) }),
    convert: body => route('POST /api/reader/convert', '', body),
  };
}

test('the setting: local by default; GET lists what the bridge takes; POST saves it; 400 unknown, 409 missing engine; it survives a restart', async t => {
  assert.deepEqual([...PDF_SETTINGS], ['local', 'text', 'ask', 'claude', 'codex']);
  const { engines } = stubEngines(t, { codex: false });
  const lib = await library(t, engines);
  assert.deepEqual(pdfSettings(await lib.get()), { ok: true, pdfEngine: 'local', options: ['local', 'text', 'ask', 'claude'], cloudProxy: DIRECT });
  assert.deepEqual(pdfSettings(await lib.set('ask')), { ok: true, pdfEngine: 'ask', options: ['local', 'text', 'ask', 'claude'], cloudProxy: DIRECT });
  await assert.rejects(lib.set('gpt'), { code: 'unknown setting', status: 400 });
  await assert.rejects(lib.set(undefined), { code: 'unknown setting', status: 400 });
  await assert.rejects(lib.set('codex'), { code: 'engine not available', status: 409 });
  assert.equal((await lib.get()).pdfEngine, 'ask', 'a refused change keeps the setting');
  const saved = JSON.parse(readFileSync(join(lib.dir, 'settings.json'), 'utf8'));
  assert.equal(saved.pdfEngine, 'ask');
  assert.ok(Number.isSafeInteger(saved.pdfEngineSince) && saved.pdfEngineSince > 0);
  // A bridge restart: a new Reader on the same library reads it back.
  await lib.reader.close();
  const again = await library(t, engines, { dir: lib.dir });
  assert.equal((await again.get()).pdfEngine, 'ask');
  await again.reader.close();
  // An unreadable settings file: the default, and the Reader still works.
  writeFileSync(join(lib.dir, 'settings.json'), '{not json');
  const third = await library(t, engines, { dir: lib.dir });
  assert.equal((await third.get()).pdfEngine, 'local');
});

// Each setting on three new PDFs: an upload from the phone, a Chat attachment and a folder file.
const EFFECTS = [
  // setting, engines, the engine of each new PDF (null: waiting), the stub runs
  ['local', {}, 'marker', ['marker', 'marker', 'marker']],
  ['local', { marker: false }, 'text', []],
  ['text', {}, 'text', []],
  ['claude', {}, 'claude', ['claude', 'claude', 'claude']],
  ['codex', {}, 'codex', ['codex', 'codex', 'codex']],
  ['ask', {}, null, []],
];
for (const [setting, available, engine, expectedRuns] of EFFECTS) {
  const without = available.marker === false ? ' (no Marker)' : '';
  test(`setting ${setting}${without}: a new upload, Chat PDF and folder PDF ${engine ? `convert with ${engine}` : 'wait for a choice'}`, async t => {
    const { engines, runs } = stubEngines(t, available);
    const folder = join(tempDir(t), 'in');
    const lib = await library(t, engines, { folder });
    if (setting !== 'local') await lib.set(setting);
    const upload = await lib.upload('Ferry timetable.pdf', pdfWith('Ferry words.'));
    assert.equal(upload.status, engine ? 'converting' : 'waiting');
    const chat = await lib.chat('fixture-chat\nm1\n0', pdfWith('Chat words.'));
    writeFileSync(join(folder, 'Harbour notes.pdf'), pdfWith('Folder words.'));
    await lib.reader.scan();
    await lib.reader.idle();
    const items = await lib.list();
    const folderItem = items.find(item => item.source === 'folder');
    for (const id of [upload.id, chat.id, folderItem.id]) {
      const item = await lib.item(id);
      assert.deepEqual([item.status, item.engine], engine ? ['ready', engine] : ['waiting', null], `${item.source} ${setting}`);
      assert.equal('convertingWith' in item, false);
      if (!engine) assert.equal('error' in item, false, 'waiting for the user, not for a missing engine');
    }
    assert.deepEqual(runs(), expectedRuns);
  });
}

test('Ask each time: a waiting PDF has no text yet; the scan leaves an unchanged folder file waiting; the user\'s pick converts it', async t => {
  const { engines, runs } = stubEngines(t);
  const folder = join(tempDir(t), 'in');
  const lib = await library(t, engines, { folder });
  await lib.set('ask');
  writeFileSync(join(folder, 'Station log.pdf'), articlePdf());
  await lib.reader.scan();
  await lib.reader.idle();
  const [waiting] = await lib.list();
  assert.equal(waiting.status, 'waiting');
  assert.deepEqual(await lib.doc(waiting.id), { ok: true, id: waiting.id, title: 'Station log', text: '', engine: null, position: 0, kind: 'pdf' },
    'an older app reads an empty document');
  // The backstop scan again: the file has not changed, so nothing converts it.
  await lib.reader.scan();
  await lib.reader.idle();
  assert.equal((await lib.item(waiting.id)).status, 'waiting');
  assert.deepEqual(runs(), []);
  // The pick: Claude straight away (the choice page already said where it goes), in place: a waiting PDF
  // has no transcription to keep.
  assert.deepEqual(await lib.convert({ id: waiting.id, engine: 'claude' }), { ok: true, status: 'converting', id: waiting.id });
  await lib.reader.idle();
  assert.deepEqual(await lib.item(waiting.id).then(item => [item.status, item.engine]), ['ready', 'claude']);
  assert.deepEqual(runs(), ['claude']);
  // A changed folder file of a converted document becomes a new version, converted on this PC (not left
  // waiting); the Claude transcription stays.
  writeFileSync(join(folder, 'Station log.pdf'), pdfWith('A new version of the log.'));
  const later = new Date(Date.now() + 5000);
  utimesSync(join(folder, 'Station log.pdf'), later, later);
  await lib.reader.scan();
  await lib.reader.idle();
  assert.deepEqual(await lib.item(waiting.id).then(item => [item.status, item.engine]), ['ready', 'claude']);
  const [newer] = await lib.list();
  assert.deepEqual([newer.title, newer.status, newer.engine, newer.versions], ['Station log', 'ready', 'marker', 2]);
  assert.deepEqual(runs(), ['claude', 'marker']);
});

test('a Claude or Codex default applies only to PDFs added after the change: nothing already in the Reader is sent', async t => {
  const { engines, runs } = stubEngines(t, { marker: false });
  const folder = join(tempDir(t), 'in');
  const lib = await library(t, engines, { folder });
  // Before the change: a readable PDF (text layer) and a scan the text layer cannot read.
  writeFileSync(join(folder, 'Readable.pdf'), articlePdf());
  writeFileSync(join(folder, 'Scan.pdf'), scannedPdf());
  await lib.reader.scan();
  await lib.reader.idle();
  const before = await lib.list();
  const readable = before.find(item => item.title === 'Readable');
  const scan = before.find(item => item.title === 'Scan');
  assert.deepEqual([readable.status, readable.engine], ['ready', 'text']);
  assert.deepEqual([scan.status, scan.error], ['failed', 'scanned PDF: no text layer']);
  await new Promise(resolve => setTimeout(resolve, 5)); // the change comes after the adds
  await lib.set('claude');
  // Both files change: converted again on this PC (the failed scan too: it was added before the change).
  const later = new Date(Date.now() + 5000);
  writeFileSync(join(folder, 'Readable.pdf'), pdfWith('Readable, second version.'));
  writeFileSync(join(folder, 'Scan.pdf'), Buffer.concat([scannedPdf(), Buffer.from('\n% changed\n')]));
  utimesSync(join(folder, 'Readable.pdf'), later, later);
  utimesSync(join(folder, 'Scan.pdf'), later, later);
  await lib.reader.scan();
  await lib.reader.idle();
  assert.deepEqual(await lib.item(readable.id).then(item => [item.status, item.engine]), ['ready', 'text']);
  assert.equal((await lib.item(scan.id)).status, 'failed');
  assert.deepEqual(runs(), [], 'no PDF from before the change went to Claude');
  // A PDF added after the change: Claude.
  writeFileSync(join(folder, 'New.pdf'), pdfWith('Added after the change.'));
  await lib.reader.scan();
  await lib.reader.idle();
  const added = (await lib.list()).find(item => item.title === 'New');
  assert.deepEqual([added.status, added.engine], ['ready', 'claude']);
  assert.deepEqual(runs(), ['claude']);
});

test('a Claude default without its CLI on the PC: a new PDF waits, with the reason; the setting stays and the list of options drops it', async t => {
  const { engines: real } = stubEngines(t);
  let claudeHere = true;
  const engines = { ...real,
    available: () => ({ ...real.available(), claude: claudeHere }),
    ready: async engine => engine === 'claude' ? claudeHere : real.ready(engine) };
  const lib = await library(t, engines);
  await lib.set('claude');
  claudeHere = false;
  const added = await lib.upload('Notes.pdf', pdfWith('Notes words.'));
  assert.equal(added.status, 'waiting');
  const item = await lib.item(added.id);
  assert.deepEqual([item.status, item.error], ['waiting', 'Claude Code is not available']);
  assert.deepEqual(pdfSettings(await lib.get()), { ok: true, pdfEngine: 'claude', options: ['local', 'text', 'ask', 'codex'], cloudProxy: DIRECT });
  // The user picks the text layer: converted, the reason gone.
  await lib.convert({ id: added.id, engine: 'text' });
  await lib.reader.idle();
  const ready = await lib.item(added.id);
  assert.deepEqual([ready.status, ready.engine, 'error' in ready], ['ready', 'text', false]);
});

test('a bridge stop during a Claude or Codex run: the PDF waits after the restart (not sent again); a local run runs again', async t => {
  const { engines, runs } = stubEngines(t);
  const dir = tempDir(t);
  mkdirSync(join(dir, 'files'), { recursive: true });
  const base = { title: 'Stored', kind: 'pdf', source: 'upload', addedAt: Date.now(), status: 'converting', engine: null, opened: false,
    position: 0, length: 0, stored: true };
  const ids = { claude: 'a1a1a1a1a1a1a1a1', codex: 'b2b2b2b2b2b2b2b2', text: 'c3c3c3c3c3c3c3c3' };
  const items = Object.entries(ids).map(([running, id], i) => {
    writeFileSync(join(dir, 'files', `${id}.pdf`), pdfWith(`Stored ${running}.`));
    return { ...base, id, running, attachment: `fixture-${i}` };
  });
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ version: 1, items }));
  const lib = await library(t, engines, { dir });
  await lib.reader.load();
  await lib.reader.idle();
  for (const engine of ['claude', 'codex']) {
    const item = await lib.item(ids[engine]);
    assert.deepEqual([item.status, item.error], ['waiting', 'conversion interrupted'], engine);
  }
  assert.deepEqual(await lib.item(ids.text).then(item => [item.status, item.engine]), ['ready', 'text']);
  assert.deepEqual(runs(), [], 'nothing sent to the cloud again');
  await lib.reader.flush();
  const saved = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).items;
  assert.ok(saved.every(record => !('running' in record)), 'no running engine left in the index');
});

test('PDF progress reports the configured model passed to the CLI and clears after conversion', async t => {
  const { engines, commandsRun } = stubEngines(t, { claudeMode: 'claude-slow', claudeModel: 'claude-opus-5-5' });
  const lib = await library(t, engines);
  const added = await lib.upload('Report.pdf', pdfWith('Report words.'));
  assert.equal((await lib.item(added.id)).convertingWith, 'marker', 'the default order with Marker set up');
  await lib.reader.idle();
  const version = await lib.convert({ id: added.id, engine: 'claude' });
  assert.deepEqual(await lib.item(version.id).then(item => [item.status, item.convertingWith]), ['converting', 'claude']);
  // The job reads the existing PDF asynchronously. Wait for the bridge to publish the running model.
  let processing;
  for (let attempt = 0; attempt < 50 && !processing; attempt++) {
    processing = (await lib.item(version.id)).processing;
    if (!processing) await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.deepEqual(processing, { engine: 'claude', model: 'claude-opus-5-5', modelLabel: 'Opus 5.5' });
  await lib.reader.idle();
  const args = commandsRun().find(run => run.mode === 'claude-slow').args;
  assert.equal(args[args.indexOf('--model') + 1], processing.model);
  const done = await lib.item(version.id);
  assert.deepEqual([done.status, done.engine, done.processing, 'convertingWith' in done], ['ready', 'claude', undefined, false]);
});

test('over HTTP: capabilities list readerPdfEngines; GET and POST /api/reader/settings behind the token; errors as { ok: false, error }', async t => {
  const { engines } = stubEngines(t, { claude: false });
  const { call, get, post } = await serve(t, { readerOptions: { dir: tempDir(t), engines, log: () => {} } });
  const capabilities = await get('/api/capabilities');
  assert.deepEqual(capabilities.data.readerPdfEngines, ['local', 'text', 'ask', 'codex']);
  assert.deepEqual(pdfSettings((await get('/api/reader/settings')).data), { ok: true, pdfEngine: 'local', options: ['local', 'text', 'ask', 'codex'], cloudProxy: DIRECT });
  assert.deepEqual(await post('/api/reader/settings', { pdfEngine: 'codex' }).then(r => [r.status, r.data.pdfEngine]), [200, 'codex']);
  assert.deepEqual(await post('/api/reader/settings', { pdfEngine: 'claude' }).then(r => [r.status, r.data]), [409, { ok: false, error: 'engine not available' }]);
  assert.deepEqual(await post('/api/reader/settings', { pdfEngine: 'everything' }).then(r => [r.status, r.data]), [400, { ok: false, error: 'unknown setting' }]);
  assert.equal((await call('/api/reader/settings', { token: 'wrong' })).status, 401);
  assert.equal((await call('/api/reader/settings', { host: 'example.com' })).status, 403);
  assert.equal((await get('/api/reader/settings')).data.pdfEngine, 'codex');
});

test('the setting change is logged by its value only', async t => {
  const { engines } = stubEngines(t);
  const lines = [];
  const lib = await library(t, engines, { log: line => lines.push(line) });
  await lib.set('ask');
  await lib.upload('Private name.pdf', pdfWith('Private words.'));
  assert.ok(lines.includes('setting pdfEngine=ask'));
  assert.ok(lines.some(line => /^pdf id=[0-9a-f]{16} waiting for a choice$/.test(line)));
  assert.ok(lines.every(line => !/Private/.test(line)), 'no file name or text');
});
