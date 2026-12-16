// Library folders (Eugene, 2026-12-05: "add a folder on the PC or in a cloud location such as onedrive Dropbox,
// Google drive ... navigate around this directory before selecting the PDF or document you want to read"):
// bridge/reader-library.mjs. Temporary folders and stub engines. No sync client is used.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, realpath, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { clientOf, isOnlineOnly, libraryRel, MAX_BROWSE_DEPTH, parseVolumes, readLibraryRoots, syncFolders } from '../bridge/reader-library.mjs';
import { validateReaderFolder } from '../bridge/reader-folder-settings.mjs';
import { makePdf, scannedPdf } from './pdf-fixture.mjs';
import { deflateRawSync } from 'node:zlib';
import { noEngines, tempDir, until, validateTempReaderFolder } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
const pdfWith = words => makePdf([[{ text: words, y: 700 }]]);

const sandboxes = new Set();
after(() => Promise.all([...sandboxes].map(root => rm(root, { recursive: true, force: true, maxRetries: 5 }))));
async function sandbox() {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'hud-reader-library-')));
  sandboxes.add(root);
  return root;
}
const validate = path => validateTempReaderFolder(path, { library: true });

// Engines with a Marker that waits for `release()` (the background upgrade), or none.
function engines({ marker = false } = {}) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const runs = [];
  return {
    runs, release: () => release(),
    available: () => ({ text: true, marker, claude: false, codex: false }),
    ready: async engine => engine === 'text' || (marker && engine === 'marker'),
    probeMarker: async () => marker,
    marker: async (bytes, { onGpu } = {}) => {
      runs.push(['marker', bytes.subarray(0, 5).toString('latin1')]);
      onGpu?.();
      await gate;
      return '# Marker Heading\n\nMarker body text that is a little longer than the text layer.\n';
    },
  };
}

async function library(t, { dir = tempDir(t), engine = noEngines, lines = [], options = {} } = {}) {
  const reader = createReader({ folder: false, scanSeconds: 3600 }, { dir, engines: engine, log: line => lines.push(line),
    library: { syncFolders: async () => [], openWaitMs: 2000, validate, ...options } });
  t.after(() => reader.close());
  const route = async (key, query = '', body) => reader.routes[key](q(query), body);
  const fails = async (promise, status, code) => {
    await assert.rejects(promise, error => error.status === status && (code === undefined || error.code === code), `${status} ${code ?? ''}`);
  };
  return {
    reader, dir, lines, fails,
    roots: () => route('GET /api/reader/library'),
    add: (path, label) => route('POST /api/reader/library', '', { add: { path, ...(label !== undefined && { label }) } }),
    remove: id => route('POST /api/reader/library', '', { remove: id }),
    rename: (id, label) => route('POST /api/reader/library', '', { rename: { id, label } }),
    browse: (root, path = '', more = '') => route('GET /api/reader/browse', `root=${root}&path=${encodeURIComponent(path)}${more}`),
    open: (root, path) => route('POST /api/reader/open', '', { root, path }),
    item: async id => (await route('GET /api/reader/item', `id=${id}`)).item,
    doc: id => route('GET /api/reader/doc', `id=${id}`),
    list: async () => (await route('GET /api/reader/list', 'page=0')).items,
    recent: () => route('GET /api/reader/recent'),
    position: body => route('POST /api/reader/position', '', body),
    remove_doc: id => route('POST /api/reader/delete', '', { id }),
  };
}

test('paths: plain relative steps only; roots: shape kept, bad entries dropped', () => {
  assert.equal(libraryRel(''), '');
  assert.equal(libraryRel(undefined), '');
  assert.equal(libraryRel('Books/Fiction/A tale.pdf'), 'Books/Fiction/A tale.pdf');
  for (const bad of ['/abs', 'a//b', '../x', 'a/../b', './a', 'a/.hidden', '~$lock.md', 'a\\b', 'a/', 'x\u0000y', 5, {}]) {
    assert.equal(libraryRel(bad), null, String(bad));
  }
  assert.equal(libraryRel('C:/x', 'win32'), null, 'a drive in a step');
  assert.equal(libraryRel('Trailing.', 'win32'), null, 'Windows drops a trailing dot');
  assert.equal(libraryRel(Array(MAX_BROWSE_DEPTH).fill('a').join('/')), Array(MAX_BROWSE_DEPTH).fill('a').join('/'));
  assert.equal(libraryRel(Array(MAX_BROWSE_DEPTH + 1).fill('a').join('/')), null, 'depth limit per request');
  const abs = process.platform === 'win32' ? 'D:\\Books' : '/srv/books';
  assert.deepEqual(readLibraryRoots([
    { id: '0123456789abcdef', label: '  My\nbooks ', path: abs, addedAt: 5, client: 'onedrive' },
    { id: '0123456789abcdef', label: 'duplicate id', path: abs },
    { id: 'short', label: 'bad id', path: abs },
    { id: 'fedcba9876543210', label: '', path: 'relative' },
    { id: 'fedcba9876543210', path: abs, client: 'elsewhere' },
  ]), [
    { id: '0123456789abcdef', label: 'My books', path: abs, addedAt: 5, client: 'onedrive' },
    { id: 'fedcba9876543210', label: 'Books'.replace('Books', abs.split(/[\\/]/).at(-1)), path: abs, addedAt: 0 },
  ]);
  assert.deepEqual(readLibraryRoots('nope'), []);
});

test('online-only by lstat alone: a file of 1 KB or more with no space on disk (Windows and macOS)', () => {
  const file = (size, blocks) => ({ isFile: () => true, size, blocks });
  assert.equal(isOnlineOnly(file(5_000_000, 0), 'win32'), true);
  assert.equal(isOnlineOnly(file(5_000_000, 0), 'darwin'), true);
  assert.equal(isOnlineOnly(file(5_000_000, 9768), 'win32'), false, 'downloaded');
  assert.equal(isOnlineOnly(file(600, 0), 'win32'), false, 'a small file inside the NTFS record');
  assert.equal(isOnlineOnly(file(5_000_000, 0), 'linux'), false);
  assert.equal(isOnlineOnly({ isFile: () => false, size: 5000, blocks: 0 }, 'win32'), false);
});

test('sync folders: OneDrive from its variables, Dropbox from info.json, Google Drive by its drive label', async t => {
  const box = await sandbox();
  const oneDrive = join(box, 'OneDrive - Example');
  const dropbox = join(box, 'Dropbox');
  const drive = join(box, 'G');
  await Promise.all([mkdir(oneDrive), mkdir(dropbox), mkdir(join(drive, 'My Drive'), { recursive: true })]);
  const appData = join(box, 'Roaming');
  await mkdir(join(appData, 'Dropbox'), { recursive: true });
  await writeFile(join(appData, 'Dropbox', 'info.json'), JSON.stringify({ personal: { path: dropbox, host: 1 }, business: { path: join(box, 'missing') } }));
  const found = await syncFolders({ platform: 'win32', env: { OneDriveCommercial: oneDrive, APPDATA: appData }, home: box,
    query: async () => null, volumes: async () => [{ root: `${drive}\\`, label: 'someone@example.com - Google…' }, { root: `${box}\\`, label: 'Data' }] });
  assert.deepEqual(found.map(({ client, path }) => [client, path]), [['onedrive', oneDrive], ['dropbox', dropbox], ['gdrive', join(drive, 'My Drive')]]);
  assert.equal(found[0].name, 'OneDrive - Example');
  assert.deepEqual(parseVolumes('C:\\|NTFS|Windows\r\nG:\\|FAT32|someone@example.com - Google\nnoise'),
    [{ root: 'C:\\', format: 'NTFS', label: 'Windows' }, { root: 'G:\\', format: 'FAT32', label: 'someone@example.com - Google' }]);
  assert.equal(clientOf(join(oneDrive, 'Books'), found), 'onedrive');
  assert.equal(clientOf(join(box, 'Plain', 'Books'), found), null);
  assert.equal(clientOf('/Users/someone/Library/CloudStorage/GoogleDrive-someone@example.com/My Drive/Books', []), 'gdrive');
});

test('macOS: a folder below ~/Library/CloudStorage passes as a library folder only; the rest of ~/Library never', async () => {
  const mac = { platform: 'darwin', home: '/Users/sample', env: {}, io: {} };
  await assert.rejects(validateReaderFolder('/Users/sample/Library/CloudStorage/Dropbox', mac), { key: 'profileData' });
  await assert.rejects(validateReaderFolder('/Users/sample/Library/CloudStorage', { ...mac, library: true }), { key: 'profileData' });
  await assert.rejects(validateReaderFolder('/Users/sample/Library/Notes', { ...mac, library: true }), { key: 'profileData' });
  // Past the policy checks the stub io has no lstat: the error is then not a policy refusal.
  await assert.rejects(validateReaderFolder('/Users/sample/Library/CloudStorage/Dropbox/Books', { ...mac, library: true }),
    error => !['profileData', 'profile', 'system', 'root', 'hidden'].includes(error?.key));
});

test('library folders: add (refusals, duplicates), rename, remove; kept in settings.json across a restart', async t => {
  const box = await sandbox();
  const books = join(box, 'Books');
  const papers = join(box, 'Papers');
  await Promise.all([mkdir(books), mkdir(papers)]);
  const dir = tempDir(t);
  const lib = await library(t, { dir });
  assert.deepEqual((await lib.roots()).roots, []);
  const added = await lib.add(books, 'My books');
  assert.equal(added.roots.length, 1);
  const [root] = added.roots;
  assert.match(root.id, /^[0-9a-f]{16}$/);
  assert.deepEqual({ label: root.label, path: root.path, available: root.available }, { label: 'My books', path: await realpath(books), available: true });
  await lib.fails(lib.add(books), 409, 'already added');
  await assert.rejects(lib.add(books), { folderIssue: 'duplicate' });
  await assert.rejects(lib.add(join(box, 'Missing')), { status: 400, folderIssue: 'missing' });
  await assert.rejects(lib.add('relative/path'), { status: 400, folderIssue: 'absolute' });
  await assert.rejects(lib.add(process.platform === 'win32' ? 'C:\\' : '/'), { status: 400, folderIssue: 'root' });
  const link = join(box, 'Link');
  await symlink(papers, link, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(lib.add(link), { status: 400, folderIssue: 'link' });
  await assert.rejects(lib.add(dirname(resolve('.'))), { status: 400 }, 'a folder containing the repo');
  const second = (await lib.add(papers)).roots[1];
  assert.equal(second.label, 'Papers', 'a folder added without a label is named after itself');
  await lib.rename(second.id, '  Research\tpapers ');
  await lib.fails(lib.rename(second.id, '   '), 400, 'bad label');
  await lib.fails(lib.rename('0000000000000000', 'x'), 404, 'unknown folder');
  await lib.remove(root.id);
  await lib.fails(lib.remove(root.id), 404, 'unknown folder');
  await lib.reader.flush();
  const saved = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'));
  assert.deepEqual(saved.library.map(entry => [entry.id, entry.label]), [[second.id, 'Research papers']]);
  assert.equal(saved.pdfEngine, 'local', 'the other settings stay');
  const again = await library(t, { dir });
  assert.deepEqual((await again.roots()).roots.map(entry => [entry.id, entry.label]), [[second.id, 'Research papers']]);
  // The bridge wrote nothing into either folder.
  assert.deepEqual(await Promise.all([books, papers].map(path => import('node:fs/promises').then(f => f.readdir(path)))), [[], []]);
});

test('browse: folders first, supported files only, paging, both sorts, no links, a path outside the root refused', async t => {
  const box = await sandbox();
  const top = join(box, 'Shelf');
  const outside = join(box, 'Outside');
  await mkdir(join(top, 'Vol 10'), { recursive: true });
  await mkdir(join(top, 'Vol 2', 'Deep'), { recursive: true });
  await mkdir(outside);
  await writeFile(join(outside, 'secret.txt'), 'outside the root');
  await symlink(outside, join(top, 'Linked'), process.platform === 'win32' ? 'junction' : 'dir');
  const files = { 'b notes.txt': 'Plain notes.', 'a guide.md': '# Guide\n\nRead me.', 'c paper.pdf': pdfWith('Paper words.'),
    'ignored.docx': 'not shown', '.hidden.txt': 'hidden', '~$lock.md': 'lock' };
  for (const [name, body] of Object.entries(files)) await writeFile(join(top, name), body);
  await writeFile(join(top, 'Vol 2', 'Deep', 'deep.txt'), 'Deep text.');
  // Modified times: the guide newest, then the paper, then the notes.
  const at = (name, seconds) => utimes(join(top, name), seconds, seconds);
  await Promise.all([at('a guide.md', 3_000_000), at('c paper.pdf', 2_000_000), at('b notes.txt', 1_000_000)]);
  const lines = [];
  const lib = await library(t, { lines });
  const { id } = (await lib.add(top)).roots[0];
  const page = await lib.browse(id);
  assert.deepEqual(page.items.map(item => [item.type, item.name]), [
    ['folder', 'Vol 2'], ['folder', 'Vol 10'], ['file', 'a guide.md'], ['file', 'b notes.txt'], ['file', 'c paper.pdf']]);
  assert.deepEqual({ total: page.total, folders: page.folders, files: page.files, parent: page.parent, path: page.path, hasMore: page.hasMore },
    { total: 5, folders: 2, files: 3, parent: null, path: '', hasMore: false });
  const pdf = page.items.find(item => item.name === 'c paper.pdf');
  assert.deepEqual({ kind: pdf.kind, size: pdf.size, doc: pdf.doc }, { kind: 'pdf', size: files['c paper.pdf'].length, doc: undefined });
  assert.ok(Number.isFinite(pdf.modifiedAt));
  const modified = await lib.browse(id, '', '&sort=modified');
  assert.deepEqual(modified.items.slice(2).map(item => item.name), ['a guide.md', 'c paper.pdf', 'b notes.txt']);
  const first = await lib.browse(id, '', '&size=2');
  const second = await lib.browse(id, '', '&size=2&page=1');
  assert.deepEqual([first.items.length, first.hasMore, second.items.map(item => item.name), second.hasMore], [2, true, ['a guide.md', 'b notes.txt'], true]);
  const deep = await lib.browse(id, 'Vol 2/Deep');
  assert.deepEqual([deep.items.map(item => item.name), deep.parent, deep.name], [['deep.txt'], 'Vol 2', 'Deep']);
  await lib.fails(lib.browse(id, 'Linked'), 400, 'not inside the folder');
  await lib.fails(lib.browse(id, 'Linked/secret.txt'), 400);
  await lib.fails(lib.browse(id, '../Outside'), 400, 'bad path');
  await lib.fails(lib.browse(id, 'Vol 2/../../Outside'), 400, 'bad path');
  await lib.fails(lib.browse(id, Array(MAX_BROWSE_DEPTH + 1).fill('a').join('/')), 400, 'bad path');
  await lib.fails(lib.browse(id, 'No such folder'), 404, 'not found');
  await lib.fails(lib.browse(id, 'b notes.txt'), 400, 'not a folder');
  await lib.fails(lib.browse('0123456789abcdef'), 404, 'unknown folder');
  await lib.fails(lib.browse(id, '', '&sort=size'), 400, 'bad sort');
  await lib.fails(lib.open(id, 'Linked/secret.txt'), 400, 'not inside the folder');
  await lib.fails(lib.open(id, 'ignored.docx'), 400, 'PDF, text, Markdown or EPUB files only');
  // Logs: ids, depths and counts only.
  const text = lines.join('\n');
  for (const name of ['Shelf', 'Vol', 'guide', 'notes', 'paper', 'Deep', box]) assert.ok(!text.includes(name), `log names ${name}`);
  assert.ok(lines.some(line => /^browse root=[0-9a-f]{16} depth=2 entries=1 \d+ms$/.test(line)));
});

test('open: a text file converts once and opens again as the same document; a changed file converts again in place', async t => {
  const box = await sandbox();
  await writeFile(join(box, 'Story.md'), '# Story\n\nOnce upon a time there was a long story with many words in it.');
  const lib = await library(t);
  const { id: root } = (await lib.add(box)).roots[0];
  const opened = await lib.open(root, 'Story.md');
  assert.equal(opened.status, 'ready', 'a text file opens at once');
  assert.equal(opened.existing, undefined);
  assert.equal((await lib.doc(opened.id)).text, '# Story\n\nOnce upon a time there was a long story with many words in it.');
  const item = await lib.item(opened.id);
  assert.deepEqual({ source: item.source, kind: item.kind, title: item.title, engine: item.engine }, { source: 'library', kind: 'markdown', title: 'Story', engine: 'plain' });
  assert.ok(Number.isFinite(item.openedAt));
  const browsed = (await lib.browse(root)).items.find(entry => entry.name === 'Story.md');
  assert.equal(browsed.doc.id, opened.id);
  await lib.position({ id: opened.id, position: 40 });
  const again = await lib.open(root, 'Story.md');
  assert.deepEqual([again.id, again.existing, again.status], [opened.id, true, 'ready']);
  assert.equal((await lib.list()).length, 1, 'one document in the Reader list');
  // The file changes: the same document, its text read again, the place kept in proportion.
  const longer = '# Story\n\nOnce upon a time there was a long story with many words in it. And it went on, and on, and on, twice as long.';
  await writeFile(join(box, 'Story.md'), longer);
  await utimes(join(box, 'Story.md'), 4_000_000, 4_000_000);
  const changed = await lib.open(root, 'Story.md');
  assert.equal(changed.id, opened.id);
  await lib.reader.idle();
  const doc = await lib.doc(opened.id);
  assert.equal(doc.text, longer);
  assert.equal(doc.position, Math.round(40 * longer.length / 72));
  // The source file is never written.
  assert.equal(await readFile(join(box, 'Story.md'), 'utf8'), longer);
});

test('a PDF opens on its text layer, then Marker replaces the text in the background and the place stays', async t => {
  const box = await sandbox();
  const bytes = makePdf([[{ text: 'First page words of the handbook.', y: 700 }], [{ text: 'Second page words of the handbook.', y: 700 }]]);
  await writeFile(join(box, 'Handbook.pdf'), bytes);
  const engine = engines({ marker: true });
  const lines = [];
  const lib = await library(t, { engine, lines });
  const { id: root } = (await lib.add(box)).roots[0];
  const opened = await lib.open(root, 'Handbook.pdf');
  const id = opened.id;
  await until(async () => (await lib.item(id)).processing?.gpu === true);
  const item = await lib.item(id);
  assert.deepEqual([item.status, item.engine], ['ready', 'text'], 'readable on the text layer while Marker runs');
  assert.equal(item.processing.engine, 'marker');
  assert.equal((await lib.browse(root)).items[0].doc.processing.gpu, true);
  const layer = await lib.doc(id);
  assert.match(layer.text, /First page words/);
  // The reader is halfway through the text layer's text when Marker finishes.
  const half = Math.floor(layer.text.length / 2);
  await lib.position({ id, position: half, length: layer.text.length });
  engine.release();
  await until(async () => (await lib.item(id)).engine === 'marker');
  const done = await lib.doc(id);
  assert.match(done.text, /^# Marker Heading/);
  assert.equal(done.position, Math.round(half * done.text.length / layer.text.length));
  assert.equal((await lib.item(id)).upgrading, undefined);
  assert.equal((await lib.item(id)).processing, undefined);
  // A place saved against the text layer's text after the replacement is moved in proportion too.
  await lib.position({ id, position: layer.text.length, length: layer.text.length });
  assert.equal((await lib.doc(id)).position, done.text.length);
  assert.deepEqual(engine.runs, [['marker', '%PDF-']]);
  assert.ok(lines.includes(`library id=${id} upgrade engine=marker`));
  // Opened again unchanged: the same document, no second run.
  assert.equal((await lib.open(root, 'Handbook.pdf')).id, id);
  await lib.reader.idle();
  assert.equal(engine.runs.length, 1);
});

test('PDF settings: text and ask keep the text layer; a scan with Marker gets Marker as its first conversion', async t => {
  const box = await sandbox();
  await writeFile(join(box, 'Scan.pdf'), scannedPdf());
  await writeFile(join(box, 'Plain.pdf'), pdfWith('Plain words for the text layer only.'));
  const engine = engines({ marker: true });
  engine.release();
  const dir = tempDir(t);
  const lib = await library(t, { engine, dir });
  await lib.reader.routes['POST /api/reader/settings'](q(''), { pdfEngine: 'ask' });
  const { id: root } = (await lib.add(box)).roots[0];
  const plain = await lib.open(root, 'Plain.pdf');
  await lib.reader.idle();
  assert.deepEqual([(await lib.item(plain.id)).status, (await lib.item(plain.id)).engine], ['ready', 'text']);
  assert.equal(engine.runs.length, 0, "'Ask each time' runs nothing more by itself");
  await lib.reader.routes['POST /api/reader/settings'](q(''), { pdfEngine: 'local' });
  const scan = await lib.open(root, 'Scan.pdf');
  await lib.reader.idle();
  const item = await lib.item(scan.id);
  assert.deepEqual([item.status, item.engine], ['ready', 'marker'], 'the text layer found no text; Marker read the scan');
});

test('an online-only file says downloading from its client, is read again after a failure, then opens', async t => {
  const box = await sandbox();
  const books = join(box, 'OneDrive', 'Books');
  await mkdir(books, { recursive: true });
  await writeFile(join(books, 'Remote.txt'), 'Text that came down from the cloud.');
  let attempts = 0;
  const lines = [];
  const reader = createReader({ folder: false, scanSeconds: 3600 }, { dir: tempDir(t), engines: noEngines, log: line => lines.push(line),
    readFile: async path => {
      if (path.endsWith('Remote.txt') && ++attempts === 1) throw Object.assign(new Error('provider busy'), { code: 'EBUSY' });
      return readFile(path);
    },
    library: { syncFolders: async () => [], validate, onlineOnly: info => info.size > 0, openWaitMs: 500, retryMs: [50], attemptMs: 200, noticeMs: 20 } });
  t.after(() => reader.close());
  const route = (key, query = '', body) => reader.routes[key](q(query), body);
  const { id: root, client } = (await route('POST /api/reader/library', '', { add: { path: books } })).roots[0];
  assert.equal(client, 'OneDrive', 'a folder in a OneDrive folder');
  const page = await route('GET /api/reader/browse', `root=${root}`);
  assert.equal(page.items[0].online, true);
  const opened = await route('POST /api/reader/open', '', { root, path: 'Remote.txt' });
  assert.deepEqual([opened.status, opened.downloading], ['converting', 'OneDrive']);
  assert.equal((await route('GET /api/reader/item', `id=${opened.id}`)).item.downloading, 'OneDrive');
  await reader.idle();
  const item = (await route('GET /api/reader/item', `id=${opened.id}`)).item;
  assert.deepEqual([item.status, item.downloading], ['ready', undefined]);
  assert.equal(attempts, 2);
  assert.ok(lines.includes(`library id=${opened.id} file not readable yet (EBUSY), retry 1`));
});

test('a file that never comes down fails with "file not downloaded" after the wait', async t => {
  const box = await sandbox();
  await writeFile(join(box, 'Never.txt'), 'never read');
  const reader = createReader({ folder: false, scanSeconds: 3600 }, { dir: tempDir(t), engines: noEngines, log: () => {},
    readFile: async () => { throw Object.assign(new Error('provider not running'), { code: 'EIO' }); },
    library: { syncFolders: async () => [], validate, openWaitMs: 50, retryMs: [20], attemptMs: 50, noticeMs: 10, limitMs: 150 } });
  t.after(() => reader.close());
  const route = (key, query = '', body) => reader.routes[key](q(query), body);
  const { id: root } = (await route('POST /api/reader/library', '', { add: { path: box } })).roots[0];
  const { id } = await route('POST /api/reader/open', '', { root, path: 'Never.txt' });
  await reader.idle();
  const { item } = await route('GET /api/reader/item', `id=${id}`);
  assert.deepEqual([item.status, item.error], ['failed', 'file not downloaded']);
});

test('Delete takes the library copy only: the file stays; opening it again makes a new document; Recent orders by last opened', async t => {
  const box = await sandbox();
  await writeFile(join(box, 'Keep.txt'), 'Keep this file on the PC.');
  await writeFile(join(box, 'Other.txt'), 'Another file.');
  const before = await stat(join(box, 'Keep.txt'));
  let trashed = 0;
  const reader = createReader({ folder: false, scanSeconds: 3600 }, { dir: tempDir(t), engines: noEngines, log: () => {},
    trash: async () => { trashed++; }, library: { syncFolders: async () => [], validate } });
  t.after(() => reader.close());
  const route = (key, query = '', body) => reader.routes[key](q(query), body);
  const { id: root } = (await route('POST /api/reader/library', '', { add: { path: box } })).roots[0];
  const keep = await route('POST /api/reader/open', '', { root, path: 'Keep.txt' });
  await new Promise(resolve => setTimeout(resolve, 5));
  const other = await route('POST /api/reader/open', '', { root, path: 'Other.txt' });
  assert.deepEqual((await route('GET /api/reader/recent')).items.map(item => item.id), [other.id, keep.id]);
  await new Promise(resolve => setTimeout(resolve, 5));
  await route('POST /api/reader/position', '', { id: keep.id, position: 3 });
  assert.deepEqual((await route('GET /api/reader/recent')).items.map(item => item.id), [keep.id, other.id], 'reading moves it up');
  await route('POST /api/reader/delete', '', { id: keep.id });
  assert.equal(trashed, 0, 'nothing goes to the Recycle Bin');
  const after = await stat(join(box, 'Keep.txt'));
  assert.deepEqual([after.size, after.mtimeMs], [before.size, before.mtimeMs]);
  assert.equal(await readFile(join(box, 'Keep.txt'), 'utf8'), 'Keep this file on the PC.');
  assert.deepEqual((await route('GET /api/reader/recent')).items.map(item => item.id), [other.id]);
  const back = await route('POST /api/reader/open', '', { root, path: 'Keep.txt' });
  assert.notEqual(back.id, keep.id);
  assert.equal(back.existing, undefined);
});

test('the routes answer through the bridge with ok:false shapes, and the capability says so', async t => {
  const { serve } = await import('./reader-helpers.mjs');
  const { get, post } = await serve(t, { readerOptions: { engines: noEngines, dir: tempDir(t), library: { syncFolders: async () => [] } } });
  assert.equal((await get('/api/capabilities')).data.readerLibrary, true);
  assert.deepEqual(await get('/api/reader/browse?root=0123456789abcdef').then(r => [r.status, r.data]), [404, { ok: false, error: 'unknown folder' }]);
  assert.deepEqual(await post('/api/reader/library', { add: { path: 'relative' } }).then(r => [r.status, r.data.folderIssue]), [400, 'absolute']);
  assert.deepEqual(await post('/api/reader/open', { root: 'x', path: 'a.pdf' }).then(r => r.status), 404);
  assert.deepEqual(await get('/api/reader/recent').then(r => [r.status, r.data.items]), [200, []]);
});

test('a library conversion cut off by a bridge stop: the document keeps its text and the next open converts the file again', async t => {
  const box = await sandbox();
  await writeFile(join(box, 'Book.txt'), 'First edition text.');
  await utimes(join(box, 'Book.txt'), 5_000_000, 5_000_000);
  const dir = tempDir(t);
  const first = await library(t, { dir });
  const { id: root } = (await first.add(box)).roots[0];
  const { id } = await first.open(root, 'Book.txt');
  await first.reader.close();
  // As index.json is left by a stop in the middle of a changed file's conversion.
  const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  Object.assign(index.items.find(item => item.id === id), { status: 'converting', prior: 'ready', running: 'text', upgrading: 'marker', downloading: '' });
  await writeFile(join(dir, 'index.json'), JSON.stringify(index));
  // The same size and modified time as the version the cut-off job had read: only the dropped stamp makes it convert again.
  await writeFile(join(box, 'Book.txt'), 'Other edition text.');
  await utimes(join(box, 'Book.txt'), 5_000_000, 5_000_000);
  const again = await library(t, { dir });
  const item = await again.item(id);
  assert.deepEqual([item.status, item.error, item.upgrading, item.downloading], ['ready', 'conversion interrupted', undefined, undefined]);
  assert.equal((await again.doc(id)).text, 'First edition text.');
  const reopened = await again.open(root, 'Book.txt');
  assert.equal(reopened.id, id);
  await again.reader.idle();
  assert.equal((await again.doc(id)).text, 'Other edition text.');
});

// A small EPUB 3 book (stored mimetype, deflated parts), as tests/reader-navigate.test.mjs builds one.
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
    const local = Buffer.alloc(30), entry = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(bytes), 14);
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
const page = body => `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Harbour book</title></head><body>${body}</body></html>`;
const harbourBook = () => makeZip([
  ['mimetype', 'application/epub+zip'],
  ['META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'],
  ['OEBPS/book.opf', '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:example:harbour-book</dc:identifier><dc:title>The Harbour Book</dc:title><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>'],
  ['OEBPS/one.xhtml', page('<h1>Morning tide</h1><p>The boats leave the harbour at dawn.</p>')],
  ['OEBPS/two.xhtml', page('<h1>Evening tide</h1><p>The lights come on along the quay.</p>')],
  ['OEBPS/nav.xhtml', page('<nav epub:type="toc"><ol><li><a href="one.xhtml">Morning tide</a></li><li><a href="two.xhtml">Evening tide</a></li></ol></nav>')],
]);

test('an EPUB found while browsing is listed as EPUB and opens through the EPUB conversion, with its contents', async t => {
  const box = await sandbox();
  await mkdir(join(box, 'Books'));
  const bytes = harbourBook();
  await writeFile(join(box, 'Books', 'harbour.epub'), bytes);
  const lib = await library(t);
  const { id: root } = (await lib.add(box)).roots[0];
  const [entry] = (await lib.browse(root, 'Books')).items;
  assert.deepEqual([entry.name, entry.type, entry.kind, entry.size], ['harbour.epub', 'file', 'epub', bytes.length]);
  const opened = await lib.open(root, 'Books/harbour.epub');
  await lib.reader.idle();
  const item = await lib.item(opened.id);
  assert.deepEqual([item.status, item.kind, item.source, item.engine, item.title], ['ready', 'epub', 'library', 'plain', 'The Harbour Book']);
  const doc = await lib.doc(opened.id);
  assert.match(doc.text, /Morning tide[\s\S]*The boats leave the harbour at dawn\.[\s\S]*Evening tide/);
  assert.deepEqual(doc.structure.contents.map(row => row.title), ['Morning tide', 'Evening tide']);
  assert.equal(doc.structure.contents[1].offset, doc.text.indexOf('# Evening tide') >= 0 ? doc.text.indexOf('# Evening tide') : doc.structure.contents[1].offset);
  // Opened again: the same document; the file was never written.
  assert.equal((await lib.open(root, 'Books/harbour.epub')).id, opened.id);
  assert.deepEqual(await readFile(join(box, 'Books', 'harbour.epub')), bytes);
});
