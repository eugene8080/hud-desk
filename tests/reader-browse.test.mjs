// Library folders in the app (2026-12-05): the browser's rows (app/src/reader-browse.ts) in the nine languages, and
// the phone's Library card and Settings > Reader > Library folders (app/src/phone-library.ts) on the real
// app/index.html in linkedom. Synthetic folders; the bridge is a stub api.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, Intl, ...context }); return exports; };

const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
// Native widths as tests/ui-languages.test.mjs measures them: Arial's 21 px advances, a wide character 21 px.
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
  (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.193', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
const sort = load('sort.ts', { require: () => i18n });
const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': { api: {} } })[name] });
const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': { api: {} }, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
const readerModule = load('reader-module.ts', { TextEncoder, require: name => ({ './i18n': i18n, './api': { api: {} }, './chat': chat, './session-list': list })[name] });
const browse = load('reader-browse.ts', { require: name => ({ './i18n': i18n, './reader-module': readerModule })[name] });
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };

const doc = extra => ({ id: 'doc-1', status: 'ready', engine: 'text', opened: true, position: 35, length: 100, ...extra });

test('rows: folders, files with kind and size, online-only files, read share once opened, and the library folders', () => {
  inLang('en', () => {
    assert.deepEqual({ ...browse.entryColumns({ name: 'Fiction', type: 'folder', modifiedAt: 1 }) },
      { marker: '', title: 'Fiction', right: '[Folder]', preserveSuffix: false });
    const file = (extra = {}) => ({ ...browse.entryColumns({ name: 'Handbook.pdf', type: 'file', kind: 'pdf', size: 2_400_000, modifiedAt: 1, ...extra }) });
    assert.deepEqual([file().marker, file().title, file().right], ['', 'Handbook', '[PDF|2.3 MB]']);
    assert.equal(file({ online: true, size: 80 * 1024 * 1024 }).right, '[PDF|Online|80 MB]');
    assert.deepEqual([file({ doc: doc() }).marker, file({ doc: doc() }).right], ['-', '[PDF|35%]']);
    assert.deepEqual([file({ doc: doc({ opened: false }) }).marker, file({ doc: doc({ opened: false }) }).right], ['/', '[PDF|2.3 MB]']);
    assert.deepEqual([file({ doc: doc({ status: 'converting' }) }).right, file({ doc: doc({ status: 'converting' }) }).busy], ['[PDF|Converting…]', true]);
    assert.equal(file({ doc: doc({ status: 'failed' }) }).right, '[PDF|Failed]');
    assert.equal(browse.entryColumns({ name: 'notes.txt', type: 'file', kind: 'text', size: 900, modifiedAt: 1 }).right, '[Text|900 B]');
    assert.equal(browse.entryColumns({ name: 'guide.markdown', type: 'file', kind: 'markdown', size: 12_800, modifiedAt: 1 }).right, '[MD|13 KB]');
    assert.equal(browse.rootColumns({ label: 'Books', available: true, client: 'OneDrive' }).right, '[OneDrive]');
    assert.equal(browse.rootColumns({ label: 'Books', available: true }).right, '');
    assert.equal(browse.rootColumns({ label: 'Old', available: false, client: 'Dropbox' }).right, '[Not available]');
    const recent = browse.recentColumns({ id: 'r', title: 'Atlas', kind: 'pdf', source: 'library', addedAt: 1, status: 'ready', engine: 'marker',
      opened: true, position: 90, length: 100 });
    assert.deepEqual([recent.marker, recent.title, recent.right], ['-', 'Atlas', '[PDF|90%]']);
    assert.equal(browse.sortRowLabel('name'), 'Sort: Name');
    assert.equal(browse.sortRowLabel(browse.nextSort('name')), 'Sort: Modified');
  });
  assert.equal(inLang('de', () => browse.formatSize(2_400_000)), '2,3 MB', 'the number in the interface language');
  assert.deepEqual([browse.progressOf({ position: 0, length: 0 }), browse.progressOf({ position: 150, length: 100 }), browse.progressOf({ position: 1, length: 3 })], [0, 100, 33]);
});

test('paths: the folder title is shortened from the left; the last folders survive only in their own shape', () => {
  const fits = max => value => value.length <= max;
  assert.equal(browse.shortenLeft('Books/Fiction/Sea stories', fits(40)), 'Books/Fiction/Sea stories');
  assert.equal(browse.shortenLeft('Books/Fiction/Sea stories', fits(22)), '…/Fiction/Sea stories');
  assert.equal(browse.shortenLeft('Books/Fiction/Sea stories', fits(14)), '…/Sea stories');
  assert.equal(browse.shortenLeft('Books/Fiction/Sea stories', fits(6)), '…ories');
  assert.equal(browse.folderTitle('Books', ''), 'Books');
  assert.equal(browse.folderTitle('Books', 'Fiction/Sea'), 'Books/Fiction/Sea');
  assert.deepEqual([browse.childPath('', 'a'), browse.childPath('a', 'b'), browse.parentPath('a/b'), browse.parentPath('a')], ['a', 'a/b', 'a', '']);
  assert.deepEqual({ ...browse.parseLastFolders(JSON.stringify({ '0123456789abcdef': 'Fiction', bad: 'x', fedcba9876543210: 5 })) }, { '0123456789abcdef': 'Fiction' });
  assert.deepEqual({ ...browse.parseLastFolders('{broken') }, {});
  assert.equal(browse.parseSort('modified'), 'modified');
  assert.equal(browse.parseSort('size'), 'name');
  inLang('en', () => {
    assert.equal(browse.suggestionLabel({ kind: 'documents', name: 'Documents' }), 'Documents');
    assert.equal(browse.suggestionLabel({ kind: 'cloud', name: 'OneDrive - Example', client: 'OneDrive' }), 'OneDrive - Example');
    assert.equal(browse.suggestionLabel({ kind: 'cloud', name: 'My Drive (G:)', client: 'Google Drive' }), 'Google Drive · My Drive (G:)');
  });
  assert.equal(inLang('fr', () => browse.suggestionLabel({ kind: 'desktop', name: 'Desktop' })), 'Bureau');
});

test('every language: the right labels fit the native right column (242 px), the browse rows fit a list row', () => {
  const room = 242;
  for (const lang of LANGS) inLang(lang, () => {
    const rights = [
      browse.entryColumns({ name: 'x', type: 'folder', modifiedAt: 1 }).right,
      browse.entryColumns({ name: 'x.pdf', type: 'file', kind: 'pdf', size: 999 * 1024 * 1024, modifiedAt: 1, online: true }).right,
      browse.entryColumns({ name: 'x.pdf', type: 'file', kind: 'pdf', size: 1, modifiedAt: 1, doc: doc({ status: 'converting' }) }).right,
      browse.entryColumns({ name: 'x.pdf', type: 'file', kind: 'pdf', size: 1, modifiedAt: 1, doc: doc({ status: 'waiting' }) }).right,
      browse.rootColumns({ label: 'x', available: false }).right,
      browse.rootColumns({ label: 'x', available: true, client: 'Google Drive' }).right,
    ];
    for (const right of rights) assert.ok(list.glassWidth(right) <= room, `${lang}: '${right}' is ${list.glassWidth(right)} px`);
    // Row titles: the list cuts a long title with '…'; these rows should not need it.
    for (const key of ['readerBrowse', 'readerRecent', 'readerBrowseSortName', 'readerBrowseSortModified']) {
      const value = i18n.t(key);
      assert.ok(list.glassWidth(value) <= 300, `${lang}.${key}: '${value}' is ${list.glassWidth(value)} px`);
    }
    // Row 0's head on the library and recent pages, as a button.
    for (const key of ['readerBrowseHead', 'readerRecent']) assert.ok(list.glassWidth(`[${i18n.t(key)}]`) <= 260, `${lang}.${key}`);
    // The accepted types (2026-12-05: EPUB since 1.0.195), shown for the Reader folder and the library folders.
    assert.match(i18n.t('readerFolderTypes'), /PDF.+TXT.+Markdown.+EPUB$/, `${lang}.readerFolderTypes`);
  });
});

// ---- The phone (app/src/phone-library.ts) ----

const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
// Values made in the module's VM context compare by their JSON.
const plain = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
const ROOT = { id: '0123456789abcdef', label: 'Books', path: 'D:\\Books', available: true, client: 'OneDrive' };

function phoneLibrary({ roots = [ROOT], failAdd = null } = {}) {
  const { document } = parseHTML(INDEX);
  const calls = { library: [], change: [], browse: [], recent: [], openFile: [], openDoc: [] };
  const state = { roots: roots.map(root => ({ ...root })) };
  const answer = () => ({ ok: true, roots: state.roots.map(root => ({ ...root })), max: 20,
    suggestions: [{ kind: 'documents', path: 'C:\\Users\\someone\\Documents', name: 'Documents', added: false },
      { kind: 'cloud', path: 'D:\\Books', name: 'Books', client: 'OneDrive', added: true },
      { kind: 'cloud', path: 'G:\\My Drive', name: 'My Drive (G:)', client: 'Google Drive', added: false }] });
  const folders = {
    '': [{ name: 'Fiction', type: 'folder', modifiedAt: 2 }, { name: 'Handbook.pdf', type: 'file', kind: 'pdf', size: 2_400_000, modifiedAt: 3, doc: doc() },
      { name: 'Atlas.pdf', type: 'file', kind: 'pdf', size: 5_000_000, modifiedAt: 1, online: true }],
    Fiction: [{ name: 'Sea stories.md', type: 'file', kind: 'markdown', size: 4000, modifiedAt: 4 }],
  };
  const api = {
    library: async suggestions => { calls.library.push(suggestions); return answer(); },
    changeLibrary: async change => {
      calls.change.push(change);
      if (change.add) {
        if (failAdd) throw Object.assign(new Error('refused'), { folderIssue: failAdd });
        state.roots.push({ id: 'fedcba9876543210', label: change.add.label ?? 'New', path: change.add.path, available: true });
      }
      if (change.remove) state.roots = state.roots.filter(root => root.id !== change.remove);
      if (change.rename) state.roots = state.roots.map(root => (root.id === change.rename.id ? { ...root, label: change.rename.label } : root));
      return answer();
    },
    browse: async (root, path, page, sortBy, size) => {
      calls.browse.push([root, path, page, sortBy, size]);
      const items = folders[path] ?? [];
      return { ok: true, root: { id: root, label: 'Books' }, path, name: path || 'Books', parent: path ? '' : null, sort: sortBy, page, size,
        items, total: items.length, folders: 0, files: items.length, hasMore: false };
    },
    recent: async page => { calls.recent.push(page); return { ok: true, items: [{ id: 'doc-1', title: 'Handbook', kind: 'pdf', source: 'library', addedAt: 1,
      status: 'ready', engine: 'text', opened: true, position: 50, length: 100 }], hasMore: false, total: 1 }; },
  };
  const FOLDER_ISSUES = { missing: 'readerFolderMissing', link: 'readerFolderLink' };
  const library = load('phone-library.ts', { document, require: name => ({ './api': { api: { reader: api } }, './i18n': i18n, './reader-folder': { FOLDER_ISSUES },
    './reader-browse': browse, './reader-module': readerModule })[name] }).createPhoneLibrary({
    offered: () => true,
    openFile: async (root, path) => { calls.openFile.push([root, path]); },
    openDoc: async item => { calls.openDoc.push(item.id); },
  }, document);
  const $ = id => document.getElementById(id);
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  const rows = () => [...document.querySelectorAll('#library-list .doc')].map(row => [row.querySelector('.doc-title').textContent,
    row.querySelector('.muted')?.textContent ?? '']);
  const tapRow = title => click([...document.querySelectorAll('#library-list .doc')].find(row => row.querySelector('.doc-title').textContent === title)
    .querySelector('button'));
  const navButton = label => [...document.querySelectorAll('#library-nav button')].find(button => button.textContent === label);
  return { document, library, calls, state, $, click, rows, tapRow, navButton };
}

test('phone Library card: Recently opened and the folders, a folder\'s rows, Up and All folders, the sort, a file read on the glasses', async () => {
  i18n.setLang('en');
  const p = phoneLibrary();
  p.library.render(true, false);
  await settle();
  assert.equal(p.$('library-card').hidden, false);
  assert.deepEqual(p.rows(), [['Recently opened', ''], ['Books', 'OneDrive']]);
  p.tapRow('Books');
  await settle();
  assert.deepEqual(p.calls.browse.at(-1), [ROOT.id, '', 0, 'name', 20]);
  assert.equal(p.$('library-place').textContent, 'Books');
  assert.deepEqual(p.rows(), [['Fiction', 'Folder'], ['Handbook', 'PDF · 2.3 MB · 35%'], ['Atlas', 'PDF · 4.8 MB · Online']]);
  assert.ok(p.navButton('All folders') && p.navButton('Sort: Name') && !p.navButton('Up'), 'no Up at the top');
  p.tapRow('Fiction');
  await settle();
  assert.deepEqual(p.calls.browse.at(-1).slice(1, 2), ['Fiction']);
  assert.equal(p.$('library-place').textContent, 'Books/Fiction');
  p.click(p.navButton('Up'));
  await settle();
  assert.deepEqual(p.calls.browse.at(-1).slice(1, 4), ['', 0, 'name']);
  p.click(p.navButton('Sort: Name'));
  await settle();
  assert.deepEqual(p.calls.browse.at(-1).slice(3, 4), ['modified']);
  assert.ok(p.navButton('Sort: Modified'));
  p.tapRow('Atlas');
  await settle();
  assert.deepEqual(p.calls.openFile, [[ROOT.id, 'Atlas.pdf']]);
  p.click(p.navButton('All folders'));
  await settle();
  p.tapRow('Recently opened');
  await settle();
  assert.deepEqual(p.rows(), [['Handbook', 'PDF · 50%']]);
  p.tapRow('Handbook');
  await settle();
  assert.deepEqual(p.calls.openDoc, ['doc-1']);
  // Not on the Reader page, or not offered: the card hides.
  p.library.render(false, false);
  assert.equal(p.$('library-card').hidden, true);
});

test('phone Settings > Reader > Library folders: suggestions not added yet, add with a name, a refusal\'s reason, rename, remove', async () => {
  i18n.setLang('en');
  const p = phoneLibrary();
  p.library.render(false, true);
  await settle();
  assert.equal(p.$('library-folders').hidden, false);
  assert.deepEqual(p.calls.library, [true], 'the settings read the suggestions');
  assert.equal(p.document.querySelector('#library-folders [data-i18n="readerFolderTypes"]').textContent, 'PDF, TXT, Markdown, EPUB');
  const roots = () => [...p.document.querySelectorAll('#library-roots .library-root')].map(root => [root.querySelector('.doc-title')?.textContent,
    root.querySelector('.folder-path').textContent]);
  assert.deepEqual(roots(), [['Books', 'D:\\Books']]);
  p.click(p.$('library-add'));
  await settle();
  assert.equal(p.$('library-form').hidden, false);
  const offered = [...p.document.querySelectorAll('#library-suggestions button')].map(button => button.firstChild.textContent);
  assert.deepEqual(offered, ['Documents', 'Google Drive · My Drive (G:)'], 'an added folder is not offered again');
  p.click(p.document.querySelectorAll('#library-suggestions button')[1]);
  assert.deepEqual([p.$('library-path').value, p.$('library-label').value], ['G:\\My Drive', 'Google Drive · My Drive (G:)']);
  p.$('library-label').value = 'Drive books';
  p.$('library-form').dispatchEvent(new p.document.defaultView.Event('submit', { cancelable: true }));
  await settle();
  assert.deepEqual(plain(p.calls.change.at(-1)), { add: { path: 'G:\\My Drive', label: 'Drive books' } });
  assert.equal(p.$('library-form').hidden, true);
  assert.deepEqual(roots().map(([label]) => label), ['Books', 'Drive books']);
  // Rename inline, then Remove.
  const button = (root, label) => [...p.document.querySelectorAll('#library-roots .library-root')][root].querySelectorAll('button')
    .values().find(b => b.textContent === label);
  p.click(button(1, 'Rename'));
  const box = p.document.querySelector('.library-rename');
  assert.equal(box.value, 'Drive books');
  box.value = 'Drive';
  box.dispatchEvent(new p.document.defaultView.Event('input'));
  // The phone draws the card again while the name is typed: the typed name stays.
  p.library.render(false, true);
  assert.equal(p.document.querySelector('.library-rename').value, 'Drive');
  p.click(button(1, 'Save'));
  await settle();
  assert.deepEqual(plain(p.calls.change.at(-1)), { rename: { id: 'fedcba9876543210', label: 'Drive' } });
  p.click(button(1, 'Remove'));
  await settle();
  assert.deepEqual(plain(p.calls.change.at(-1)), { remove: 'fedcba9876543210' });
  assert.equal(p.$('library-settings-status').textContent, 'Documents already opened stay in the Reader.');
  // A refused path: the Reader folder's message for its folderIssue.
  const refused = phoneLibrary({ failAdd: 'link' });
  refused.library.render(false, true);
  await settle();
  refused.click(refused.$('library-add'));
  refused.$('library-path').value = 'D:\\Linked';
  refused.$('library-form').dispatchEvent(new refused.document.defaultView.Event('submit', { cancelable: true }));
  await settle();
  assert.equal(refused.$('library-error').textContent, 'Paths through symbolic links or junctions are not allowed.');
  const duplicate = phoneLibrary({ failAdd: 'duplicate' });
  duplicate.library.render(false, true);
  await settle();
  duplicate.click(duplicate.$('library-add'));
  duplicate.$('library-path').value = 'D:\\Books';
  duplicate.$('library-form').dispatchEvent(new duplicate.document.defaultView.Event('submit', { cancelable: true }));
  await settle();
  assert.equal(duplicate.$('library-error').textContent, 'This folder is already a library folder.');
});
