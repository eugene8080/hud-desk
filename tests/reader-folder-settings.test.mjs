import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, mkdir, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { createReader } from '../bridge/reader.mjs';
import { validateReaderFolder } from '../bridge/reader-folder-settings.mjs';
import { existingReaderDir, PRIVATE_HOST, noEngines, serve, tempDir } from './reader-helpers.mjs';

const settingsUrl = '/api/reader/settings';

// The OS temp path may be within AppData or reached through a symlink. Create a synthetic sibling
// of the checkout so the test can use the same path policy as a real settings request.
async function sandbox(t) {
  const root = await mkdtemp(join(await realpath(dirname(resolve('.'))), 'hud-reader-folders-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  return root;
}

test('folder validation rejects protected paths before any filesystem access', async () => {
  const windows = { platform: 'win32', home: 'C:\\Users\\Sample', repo: 'D:\\Projects\\HUD Desk',
    env: { SystemRoot: 'C:\\Windows', ProgramFiles: 'E:\\Installed Programs' }, io: {} };
  const mac = { platform: 'darwin', home: '/Users/sample', repo: '/Users/sample/Projects/HUD Desk', env: {}, io: {} };
  for (const [context, cases] of [[windows, [
    ['relative', 'absolute'], ['C:relative', 'absolute'], ['\\root-relative', 'absolute'], ['\\\\?\\C:\\Folder', 'absolute'],
    ['C:\\', 'root'], ['\\\\host\\share\\', 'root'], ['C:\\Windows\\System32', 'system'],
    ['\\\\host\\ADMIN$\\drivers', 'system'], ['\\\\host\\.private\\Notes', 'hidden'],
    ['d:\\Program Files (x86)\\App', 'system'], ['E:\\Installed Programs\\App', 'system'],
    ['c:\\Users\\SAMPLE', 'profile'], ['C:\\Users\\Sample\\AppData\\Local', 'profileData'],
    ['D:\\.ssh\\Notes', 'hidden'], ['D:\\.config', 'hidden'], ['D:\\Links\\..\\Notes', 'hidden'],
    ['D:\\Projects\\HUD Desk', 'repo'], ['D:\\Projects\\HUD Desk\\.local', 'hidden'],
    ['D:\\Projects', 'repo'], ['D:\\Reader\\x:stream', 'absolute'], ['D:\\Reader\\Trailing.', 'hidden'],
  ]], [mac, [
    ['/', 'root'], ['/Volumes/Backup', 'root'], ['/System/Library', 'profileData'], ['/Applications/App', 'system'],
    ['/private/etc', 'system'], ['/Users/sample', 'profile'], ['/Users/sample/Library/Notes', 'profileData'],
    ['/Users/sample/.config/Notes', 'hidden'], ['/Users/sample/Projects/HUD Desk/bridge', 'repo'],
  ]]]) {
    for (const [path, key] of cases) await assert.rejects(validateReaderFolder(path, context), { key }, path);
  }
});

test('folder validation accepts readable folders and creates only an empty leaf under an existing parent', async t => {
  const root = await sandbox(t);
  const existing = join(root, 'Existing');
  await mkdir(existing);
  const target = join(root, 'New');
  await assert.rejects(validateReaderFolder(target), { key: 'missing' });
  await assert.rejects(validateReaderFolder(join(root, 'Missing parent', 'New'), { create: true }), { key: 'parent' });
  assert.equal(await validateReaderFolder(target, { create: true }), target);
  assert.deepEqual(await readdir(target), []);
  const regular = join(root, 'text.txt');
  await writeFile(regular, 'Regular file');
  await assert.rejects(validateReaderFolder(regular, { create: true }), { key: 'directory' });
  await writeFile(join(existing, 'text.txt'), 'Existing file');
  assert.equal(await validateReaderFolder(existing, { create: true }), existing);
  assert.equal(await readFile(join(existing, 'text.txt'), 'utf8'), 'Existing file');
  const link = join(root, 'Link');
  await symlink(existing, link, process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(validateReaderFolder(link), { key: 'link' });
  await assert.rejects(validateReaderFolder(join(link, 'New'), { create: true }), { key: 'link' });
  assert.deepEqual(await readdir(existing), ['text.txt']);

  const directory = { isSymbolicLink: () => false, isDirectory: () => true };
  const options = { platform: 'win32', home: 'C:\\Users\\Sample', env: {}, io: {
    lstat: async () => directory, realpath: async path => path,
    opendir: async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); },
  } };
  await assert.rejects(validateReaderFolder('C:\\Unreadable', options), { key: 'unreadable' });
  options.io.realpath = async () => 'C:\\Windows\\System32';
  await assert.rejects(validateReaderFolder('C:\\WINDOW~1\\System32', options), { key: 'system' });
});

test('authenticated folder change persists, closes the old watcher and keeps legacy documents bound to their own files', async t => {
  const root = await sandbox(t);
  const a = join(root, 'Old'), b = join(root, 'New');
  for (const [folder, text] of [[a, 'Old content'], [b, 'New content']]) {
    await mkdir(folder);
    await writeFile(join(folder, 'Shared name.txt'), text);
  }
  const dir = existingReaderDir(t);
  const index = join(dir, 'index.json');
  const config = { folder: a, scanSeconds: 3600 };
  const old = createReader(config, { dir, engines: noEngines, log: () => {} });
  await old.start();
  await old.idle();
  await old.close();
  // Simulate an index last written by beta 1.0.147, before it stored the original root.
  const legacy = JSON.parse(readFileSync(index, 'utf8'));
  const legacyId = legacy.items[0].id;
  delete legacy.items[0].folderPath;
  writeFileSync(index, JSON.stringify(legacy));

  const watchers = [], trashed = [], logs = [];
  const watch = path => {
    const item = Object.assign(new EventEmitter(), { path, closed: false, close() { this.closed = true; } });
    watchers.push(item);
    return item;
  };
  const trash = async (root, rel) => { trashed.push([root, rel]); await rm(join(root, rel)); };
  const folderContext = { home: root, env: { OneDriveConsumer: join(root, 'Cloud') }, query: async () => null };
  const options = { dir, engines: noEngines, folderContext, watch, trash, log: line => logs.push(line) };
  const { get, post, call, reader } = await serve(t, { readerConfig: config, readerOptions: options, start: true });
  const before = await get(settingsUrl);
  assert.deepEqual(before.data.accepted, ['.pdf', '.txt', '.md', '.markdown', '.epub']);
  assert.equal(before.data.folder.path, a);
  assert.equal(before.data.folder.source, 'config');
  assert.equal(before.data.folder.fileCount, 1);
  assert.deepEqual(before.data.folder.suggestions,
    ['Documents', 'Cloud', 'Desktop'].map(place => join(root, place, 'HUD Desk Reader')));
  for (const method of ['GET', 'POST']) {
    assert.equal((await call(settingsUrl, { method, host: PRIVATE_HOST, token: null })).status, 401);
    assert.equal((await call(settingsUrl, { method, host: 'public.example.test' })).status, 403);
  }
  const refused = await post(settingsUrl, { folder: join(root, '.config'), create: true });
  assert.equal(refused.status, 400);
  assert.equal(refused.data.folderIssue, 'hidden');
  assert.equal(watchers.length, 1);
  const changed = await post(settingsUrl, { folder: b });
  assert.equal(changed.status, 200);
  assert.deepEqual([changed.data.folder.path, changed.data.folder.source, changed.data.folder.watching], [b, 'phone', true]);
  assert.deepEqual(watchers.map(w => [w.path, w.closed]), [[a, true], [b, false]]);
  watchers[0].emit('error', new Error('stale'));
  assert.equal((await get(settingsUrl)).data.folder.watching, true, 'a stale watcher error leaves the new one running');
  await reader.idle();
  assert.equal((await get(settingsUrl)).data.folder.fileCount, 1);
  const list = async () => (await get('/api/reader/list')).data.items;
  const docs = await list();
  assert.equal(docs.length, 2, 'identical relative names are distinct files');
  assert.equal(docs.find(item => item.id === legacyId).source, 'folder');
  assert.equal((await get('/api/reader/doc?id=' + legacyId)).data.text, 'Old content');
  assert.equal((await post(settingsUrl, { pdfEngine: 'ask' })).data.folder.path, b);
  assert.equal((await post('/api/reader/delete', { id: legacyId })).status, 200);
  assert.deepEqual(trashed, [[a, 'Shared name.txt']]);
  assert.equal(await readFile(join(b, 'Shared name.txt'), 'utf8'), 'New content');
  assert.ok(logs.includes('setting folder changed from phone'));
  assert.ok(logs.every(line => !line.includes('Shared name') && !line.includes(root)));

  await reader.close();
  const restarted = createReader(config, options);
  t.after(() => restarted.close());
  await restarted.start();
  const answer = await restarted.routes['GET /api/reader/settings']();
  assert.equal(answer.pdfEngine, 'ask');
  assert.deepEqual([answer.folder.path, answer.folder.source, answer.folder.fileCount], [b, 'phone', 1]);
  const created = join(root, 'Created by phone');
  const change = restarted.routes['POST /api/reader/settings'];
  await Promise.all([change(null, { folder: created, create: true }), change(null, { pdfEngine: 'text' })]);
  assert.deepEqual(await readdir(created), []);
  const saved = await restarted.routes['GET /api/reader/settings']();
  assert.deepEqual([saved.folder.path, saved.pdfEngine], [created, 'text']);
});

test('settings reports an absent default without creating it before intake starts', async t => {
  const root = await sandbox(t);
  const reader = createReader({}, { dir: tempDir(t), engines: noEngines,
    folderContext: { home: root, env: {}, query: async () => null } });
  t.after(() => reader.close());
  const { folder } = await reader.routes['GET /api/reader/settings']();
  assert.deepEqual([folder.path, folder.source, folder.exists, folder.watching],
    [join(root, 'Documents', 'HUD Desk Reader'), 'default', false, false]);
  assert.deepEqual(await readdir(root), []);
});
