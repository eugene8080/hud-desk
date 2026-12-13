// HUD Desk Reader, Delete (Eugene, 2026-11-30: 'deletion should be synced if it's on computer or
// phone'): POST /api/reader/delete takes a document out of the library; a folder document's file goes
// to the Recycle Bin (stubbed here: no real Recycle Bin is touched), only for a real file inside the
// folder; the folder scan does not bring it back. Synthetic files in temporary folders only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { moveToTrash, recycleWindows, TrashError } from '../bridge/reader-folder.mjs';
import { existingReaderDir, ARTICLE_HTML, noEngines, serve, tempDir } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
const page = (html, url) => ({ bytes: Buffer.from(html), contentType: 'text/html; charset=utf-8', url, status: 200 });

// A library with a PC folder (`folder`) and a stub Recycle Bin that moves the file into `bin`.
function library(t, { folder, trash, fetch } = {}) {
  const dir = existingReaderDir(t);
  const reader = createReader({ folder: false }, { dir, log: () => {}, engines: noEngines, folder,
    fetch: fetch ?? (async url => page(ARTICLE_HTML, url)), trash });
  t.after(() => reader.close());
  const call = (route, body) => reader.routes[route](null, body);
  return {
    reader, dir,
    items: async () => (await reader.routes['GET /api/reader/list'](q('page=0'))).items,
    add: body => call('POST /api/reader/add', body),
    del: id => call('POST /api/reader/delete', { id }),
    index: async () => { await reader.flush(); return JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).items; },
  };
}

test('Delete takes a link, its stored PDF and pasted text out of the library; added again, a link is new', async t => {
  const lib = library(t);
  const link = await lib.add({ url: 'https://news.example.test/gardens' });
  const text = await lib.add({ text: 'Packing list\n- Notebook', title: 'Packing list' });
  await lib.reader.idle();
  assert.equal(existsSync(join(lib.dir, 'docs', `${link.id}.md`)), true);
  assert.deepEqual({ ...await lib.del(link.id) }, { ok: true });
  assert.deepEqual({ ...await lib.del(text.id) }, { ok: true });
  assert.deepEqual(await lib.items(), []);
  assert.equal(existsSync(join(lib.dir, 'docs', `${link.id}.md`)), false, 'its text is deleted');
  assert.equal(existsSync(join(lib.dir, 'docs', `${text.id}.md`)), false);
  assert.deepEqual((await lib.index()).map(r => r.id), [], 'not kept as a hidden record');
  await assert.rejects(lib.del(link.id), { message: 'not found', status: 404 });
  const again = await lib.add({ url: 'https://news.example.test/gardens' });
  assert.notEqual(again.id, link.id);
  // A link that was a PDF: the stored copy goes too.
  const pdfLib = library(t, { fetch: async url => ({ bytes: Buffer.from('%PDF-1.4 synthetic'), contentType: 'application/pdf', url, status: 200 }) });
  const pdf = await pdfLib.add({ url: 'https://news.example.test/report.pdf' });
  await pdfLib.reader.idle();
  assert.equal(existsSync(join(pdfLib.dir, 'files', `${pdf.id}.pdf`)), true);
  await pdfLib.del(pdf.id);
  assert.equal(existsSync(join(pdfLib.dir, 'files', `${pdf.id}.pdf`)), false);
});

test('Delete while a conversion runs: the document goes, the job writes nothing afterwards', async t => {
  let release;
  const lib = library(t, { fetch: async url => { await new Promise(resolve => { release = resolve; }); return page(ARTICLE_HTML, url); } });
  const { id } = await lib.add({ url: 'https://news.example.test/slow' });
  while (!release) await new Promise(resolve => setImmediate(resolve));
  await lib.del(id);
  release();
  await lib.reader.idle();
  assert.deepEqual(await lib.items(), []);
  assert.equal(existsSync(join(lib.dir, 'docs', `${id}.md`)), false);
  assert.deepEqual((await lib.index()).map(r => r.id), []);
});

test('a folder document: its file goes to the Recycle Bin (the path inside the folder), and the scan does not bring it back', async t => {
  const folder = tempDir(t, 'hud-reader-folder-');
  const bin = tempDir(t, 'hud-reader-bin-');
  mkdirSync(join(folder, 'notes'));
  writeFileSync(join(folder, 'notes', 'harbour.txt'), 'Harbour notes\n\nThe ferry runs every forty minutes.');
  writeFileSync(join(folder, 'keep.md'), '# Keep\n\nThis one stays.');
  const calls = [];
  const trash = async (root, rel) => { calls.push([root, rel]); renameSync(join(root, ...rel.split('/')), join(bin, rel.split('/').at(-1))); };
  const lib = library(t, { folder, trash });
  await lib.reader.start();
  await lib.reader.idle();
  const harbour = (await lib.items()).find(item => item.title === 'harbour');
  assert.ok(harbour, 'scanned');
  await lib.del(harbour.id);
  // The bridge hands the Recycle Bin the folder's real path (fs.promises.realpath, the native call): on macOS the
  // temp folder /var/... is /private/var/..., and on a Windows runner os.tmpdir() can carry an 8.3 short name
  // (RUNNER~1) that the real path spells out. Compare with the same native resolution (CI, 2026-12-05).
  assert.deepEqual(calls, [[realpathSync.native(folder), 'notes/harbour.txt']]);
  assert.equal(existsSync(join(folder, 'notes', 'harbour.txt')), false);
  assert.equal(existsSync(join(bin, 'harbour.txt')), true, 'in the (stub) Recycle Bin, restorable');
  await lib.reader.scan();
  await lib.reader.idle();
  assert.deepEqual((await lib.items()).map(item => item.title), ['keep'], 'not re-added by the scan');
  // Restored from the Recycle Bin: a new document.
  renameSync(join(bin, 'harbour.txt'), join(folder, 'notes', 'harbour.txt'));
  await lib.reader.scan();
  await lib.reader.idle();
  const back = (await lib.items()).find(item => item.title === 'harbour');
  assert.ok(back && back.id !== harbour.id);
});

test('a folder document the Recycle Bin does not take stays, with the reason', async t => {
  const folder = tempDir(t, 'hud-reader-folder-');
  writeFileSync(join(folder, 'locked.txt'), 'A file another program holds open.');
  const lib = library(t, { folder, trash: async () => { throw new TrashError('could not move the file to the Recycle Bin (IOException)', 500); } });
  await lib.reader.start();
  await lib.reader.idle();
  const [item] = await lib.items();
  await assert.rejects(lib.del(item.id), { message: 'could not move the file to the Recycle Bin (IOException)', status: 500 });
  assert.deepEqual((await lib.items()).map(i => i.id), [item.id]);
  assert.equal(existsSync(join(folder, 'locked.txt')), true);
});

test('moveToTrash: only a real file inside the folder; links, "..", absolute paths refused; the Windows call gets the real path', async t => {
  const root = tempDir(t, 'hud-reader-folder-');
  const outside = tempDir(t, 'hud-reader-outside-');
  mkdirSync(join(root, 'sub'));
  writeFileSync(join(root, 'sub', 'a.txt'), 'synthetic');
  writeFileSync(join(outside, 'secret.txt'), 'outside the folder');
  const calls = [];
  const recycle = async path => { calls.push(path); renameSync(path, join(outside, 'moved.txt')); return { ok: true }; };
  const moved = await moveToTrash(root, 'sub/a.txt', { platform: 'win32', recycle });
  assert.equal(calls.length, 1);
  assert.equal(moved, calls[0]);
  assert.ok(calls[0].endsWith(join('sub', 'a.txt')));
  assert.equal(existsSync(join(root, 'sub', 'a.txt')), false);
  for (const bad of ['../secret.txt', 'sub/../../secret.txt', join(outside, 'secret.txt'), 'C:/Windows/win.ini', '', 'sub\\a.txt', './a.txt']) {
    await assert.rejects(moveToTrash(root, bad, { platform: 'win32', recycle }), { message: 'not a file in the Reader folder', status: 400 }, bad);
  }
  // A junction (Windows) or a directory link inside the folder that points outside: refused, nothing called.
  symlinkSync(outside, join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(moveToTrash(root, 'link/secret.txt', { platform: 'win32', recycle }), { message: 'not a file in the Reader folder' });
  await assert.rejects(moveToTrash(root, 'sub', { platform: 'win32', recycle }), { message: 'not a file in the Reader folder' }, 'a folder');
  assert.equal(calls.length, 1);
  assert.equal(existsSync(join(outside, 'secret.txt')), true);
  // Already gone: nothing to move.
  assert.equal(await moveToTrash(root, 'sub/gone.txt', { platform: 'win32', recycle }), null);
  // The Recycle Bin refuses, or says yes but the file is still there.
  writeFileSync(join(root, 'b.txt'), 'synthetic');
  await assert.rejects(moveToTrash(root, 'b.txt', { platform: 'win32', recycle: async () => ({ ok: false, error: 'IOException' }) }),
    { message: 'could not move the file to the Recycle Bin (IOException)', status: 500 });
  await assert.rejects(moveToTrash(root, 'b.txt', { platform: 'win32', recycle: async () => ({ ok: true }) }), { message: 'the file is still in the Reader folder' });
  // macOS: ~/.Trash under a free name; elsewhere: no Recycle Bin.
  const home = tempDir(t, 'hud-reader-home-');
  await moveToTrash(root, 'b.txt', { platform: 'darwin', home });
  writeFileSync(join(root, 'b.txt'), 'synthetic again');
  await moveToTrash(root, 'b.txt', { platform: 'darwin', home });
  assert.equal(existsSync(join(home, '.Trash', 'b.txt')), true);
  assert.equal(existsSync(join(home, '.Trash', 'b 2.txt')), true);
  writeFileSync(join(root, 'c.txt'), 'synthetic');
  await assert.rejects(moveToTrash(root, 'c.txt', { platform: 'linux' }), { message: 'no Recycle Bin on this system', status: 501 });
});

// A stand-in for child_process.spawn: records the call, then exits as told.
function fakeSpawn({ code = 0, stderr = '', hang = false } = {}) {
  const calls = [];
  const spawnFn = (file, args, options) => {
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    child.killed = 0;
    child.kill = () => { child.killed++; };
    calls.push({ file, args, options, child });
    if (!hang) setImmediate(() => { if (stderr) child.stderr.emit('data', Buffer.from(stderr)); child.emit('close', code); });
    return child;
  };
  return { spawnFn, calls };
}

test('the Windows Recycle Bin call: PowerShell with an argument list, the path in the environment, never in the command', async () => {
  const path = 'D:\\Folder with spaces\\it\'s "quoted" & odd.txt';
  const ok = fakeSpawn();
  assert.deepEqual(await recycleWindows(path, { spawnFn: ok.spawnFn, env: { SystemRoot: 'C:\\Windows' } }), { ok: true });
  const [{ file, args, options }] = ok.calls;
  assert.equal(file, join('C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'));
  assert.deepEqual(args.slice(0, 5), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']);
  const script = Buffer.from(args[5], 'base64').toString('utf16le');
  assert.match(script, /\[Microsoft\.VisualBasic\.FileIO\.FileSystem\]::DeleteFile\(\$env:HUD_READER_TRASH_PATH,/);
  assert.match(script, /RecycleOption\]::SendToRecycleBin/);
  assert.equal(args.some(arg => arg.includes('Folder with spaces')), false, 'the path is not in the arguments');
  assert.equal(script.includes('Folder with spaces'), false);
  assert.equal(options.shell, false);
  assert.equal(options.env.HUD_READER_TRASH_PATH, path);
  const failed = fakeSpawn({ code: 1, stderr: 'HUDERR IOException\r\n' });
  assert.deepEqual(await recycleWindows(path, { spawnFn: failed.spawnFn, env: {} }), { ok: false, error: 'IOException' });
  const hanging = fakeSpawn({ hang: true });
  assert.deepEqual(await recycleWindows(path, { spawnFn: hanging.spawnFn, env: {}, timeoutMs: 20 }), { ok: false, error: 'timeout' });
  assert.equal(hanging.calls[0].child.killed, 1, 'stopped after the time limit');
});

// The real PowerShell and .NET call, on a path that does not exist inside a new temporary folder: it
// starts PowerShell, loads Microsoft.VisualBasic and calls DeleteFile, which finds nothing to move, so
// nothing anywhere is touched (the Recycle Bin included). Windows only.
test('the real Recycle Bin call runs and reports a missing file (Windows; touches nothing)', { skip: process.platform !== 'win32' }, async t => {
  const missing = join(tempDir(t, 'hud-reader-recycle-'), 'never-created.txt');
  const result = await recycleWindows(missing);
  assert.equal(result.ok, false);
  assert.match(result.error, /NotFound/);
  assert.equal(existsSync(missing), false);
});

test('the bridge offers readerDelete and serves the route behind the token; the old remove still only hides', async t => {
  const h = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines, log: () => {} } });
  assert.equal((await h.call('/api/capabilities')).data.readerDelete, true);
  const a = await h.post('/api/reader/add', { text: 'One\n\nThe first note.' });
  const b = await h.post('/api/reader/add', { text: 'Two\n\nThe second note.' });
  assert.equal((await h.call('/api/reader/delete', { method: 'POST', body: { id: a.data.id }, token: '' })).status, 401);
  assert.deepEqual((await h.post('/api/reader/delete', { id: a.data.id })).data, { ok: true });
  assert.deepEqual((await h.post('/api/reader/delete', { id: a.data.id })).data, { ok: false, error: 'not found' });
  assert.deepEqual((await h.post('/api/reader/remove', { id: b.data.id })).data, { ok: true });
  assert.deepEqual((await h.call('/api/reader/list?page=0')).data.items, []);
});
