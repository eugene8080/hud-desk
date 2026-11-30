// The phone page's Reader card (app/src/phone.ts, 2026-11-30), on the real app/index.html in linkedom:
// Delete asks Yes/No in place (no browser dialog: it would block the Even WebView), a tap on a title
// opens the document on the glasses, Refresh reads at once, and the card reads again every 20 s
// (3 s while one converts). Synthetic documents; the bridge and the glasses are stubbed deps.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const { exports: i18n } = loadI18n();
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

// The phone page's modules, each with its own imports; the DOM ones on `document`.
function phoneModule(document, timers) {
  const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
  const text = load('text.ts', { TextEncoder });
  const list = load('session-list.ts', { __APP_VERSION__: '1.0.126', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
  const api = { api: {} };
  const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': api })[name] });
  const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': api, './session-list': list })[name] });
  const modules = {
    './api': api, './i18n': i18n, './session-list': list, './mail': mail, './chat': chat,
    './filters': load('filters.ts', { require: () => i18n }),
    './usage-reset': load('usage-reset.ts', { require: () => i18n }),
    './reader-module': load('reader-module.ts', { TextEncoder, require: name => ({ './i18n': i18n, './api': api, './chat': chat, './session-list': list })[name] }),
    './reader-send': load('reader-send.ts', { document, navigator: {}, require: () => i18n }),
  };
  return load('phone.ts', { document, navigator: {}, window: document.defaultView, TextEncoder,
    setTimeout: (fn, delay) => { timers.push({ fn, delay }); return timers.length; }, clearTimeout: () => {}, setInterval: () => 0,
    require: name => modules[name] });
}

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
const doc = extra => ({ id: 'doc', title: 'Doc', kind: 'pdf', source: 'folder', addedAt: Date.parse('2026-11-30T01:00:00Z'), status: 'ready',
  engine: 'text', opened: true, position: 0, length: 100, ...extra });

function card({ items = [doc({ id: 'doc-handbook', title: 'Trail handbook' }), doc({ id: 'doc-journal', title: 'Field journal', kind: 'article', source: 'link', engine: 'readability' })],
  files = false, uploadError = null } = {}) {
  const { document } = parseHTML(INDEX);
  // linkedom's <select> has a read-only value; the Settings card writes it.
  for (const select of document.querySelectorAll('select')) {
    let value = '';
    Object.defineProperty(select, 'value', { get: () => value, set: next => { value = String(next); }, configurable: true });
  }
  const timers = [];
  const calls = { list: 0, delete: [], open: [], upload: [] };
  const deps = new Proxy({
    modules: () => ({ offered: ['coding', 'reader'], selected: 'reader' }),
    reader: () => ({ font: 'native', menuFont: 'native', fonts: [{ id: 'native', label: 'Native' }], background: 'none',
      backgrounds: [{ id: 'none', label: 'None' }], halo: true, ink: 15, inks: [15] }),
    readerList: async page => { calls.list++; return { ok: true, items: page === 0 ? items.map(item => ({ ...item })) : [], hasMore: false, total: items.length, unread: 0 }; },
    readerChoices: () => [], readerLinkActions: () => [], readerPagesOffered: () => false,
    readerBookmarklet: async () => 'javascript:void 0',
    deleteDocument: async item => { calls.delete.push(item.id); items.splice(items.findIndex(entry => entry.id === item.id), 1); },
    openOnGlasses: async item => { calls.open.push(item.id); },
    readerFilesOffered: () => files,
    uploadToReader: async file => {
      calls.upload.push(file.name);
      if (uploadError) throw new Error(uploadError);
      return { ok: true, id: 'doc-upload', status: 'converting', title: file.name, ...(calls.upload.length > 1 && { existing: true }) };
    },
  }, { get: (target, key) => (key in target ? target[key] : () => undefined) });
  const phone = phoneModule(document, timers).createPhone(deps);
  phone.connection({ state: 'connected', ms: 10 });
  const rows = () => [...document.querySelectorAll('#docs-list .doc')];
  const row = title => rows().find(r => r.querySelector('.doc-title')?.textContent === title);
  const button = (r, label) => [...r.querySelectorAll('button')].find(b => b.textContent === label);
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  return { document, timers, calls, items, rows, row, button, click, status: () => document.getElementById('docs-status').textContent };
}

test('Delete on the phone asks Yes/No in place (the Recycle Bin named for a PC file); No keeps it; Yes deletes and reads the list again', async () => {
  const c = card();
  await settle();
  assert.deepEqual(c.rows().map(r => r.querySelector('.doc-title').textContent), ['Trail handbook', 'Field journal']);
  c.click(c.button(c.row('Trail handbook'), 'Delete'));
  const asking = c.row('Trail handbook');
  assert.match(asking.querySelector('p').textContent, /^Delete this document\? The file goes to the PC's Recycle Bin\.$/);
  assert.ok(c.button(asking, 'Yes, delete') && c.button(asking, 'No'), 'Yes, delete and No');
  assert.equal(c.button(asking, 'Delete'), undefined);
  c.click(c.button(asking, 'No'));
  assert.ok(c.button(c.row('Trail handbook'), 'Delete'), 'No: the row as before');
  assert.deepEqual(c.calls.delete, []);
  // A link: the question without the Recycle Bin.
  c.click(c.button(c.row('Field journal'), 'Delete'));
  assert.equal(c.row('Field journal').querySelector('p').textContent, 'Delete this document?');
  c.click(c.button(c.row('Field journal'), 'No'));
  const reads = c.calls.list;
  c.click(c.button(c.row('Trail handbook'), 'Delete'));
  c.click(c.button(c.row('Trail handbook'), 'Yes, delete'));
  await settle();
  assert.deepEqual(c.calls.delete, ['doc-handbook']);
  assert.equal(c.status(), 'Deleted');
  assert.ok(c.calls.list > reads, 'read again after its own delete');
  assert.deepEqual(c.rows().map(r => r.querySelector('.doc-title').textContent), ['Field journal']);
});

test('a tap on a title opens it on the glasses; Refresh reads at once; the card reads again every 20 s, every 3 s while one converts', async () => {
  const c = card();
  await settle();
  const title = c.row('Field journal').querySelector('.doc-title');
  assert.equal(title.tagName, 'BUTTON');
  c.click(title);
  assert.equal(c.status(), 'Opening on the glasses…');
  await settle();
  assert.deepEqual(c.calls.open, ['doc-journal']);
  assert.equal(c.status(), '');
  assert.equal(c.document.querySelector('[data-i18n="readerOpenNote"]').textContent, 'Tap a title to read it on the glasses.');
  const reads = c.calls.list;
  c.click(c.document.getElementById('docs-refresh'));
  await settle();
  assert.equal(c.calls.list, reads + 1);
  assert.equal(c.timers.at(-1).delay, 20000);
  // While one converts: every 3 s.
  c.items[0].status = 'converting';
  c.timers.at(-1).fn();
  await settle();
  assert.equal(c.timers.at(-1).delay, 3000);
});

test('Choose file: shown when the bridge takes files; a picked file is uploaded and the list read again; without a picker nothing happens', async () => {
  const off = card();
  await settle();
  assert.equal(off.document.getElementById('docs-upload-box').hidden, true, 'an older bridge: no upload');
  const c = card({ files: true });
  await settle();
  assert.equal(c.document.getElementById('docs-upload-box').hidden, false);
  const input = c.document.getElementById('docs-file');
  assert.equal(input.getAttribute('type'), 'file');
  assert.match(input.getAttribute('accept'), /\.pdf.*\.txt.*\.md/);
  assert.match(c.document.querySelector('[data-i18n="readerUploadNote"]').textContent, /PDF, text or Markdown/);
  let opened = 0;
  input.click = () => { opened++; };
  c.click(c.document.getElementById('docs-upload'));
  assert.equal(opened, 1, 'the button opens the file picker');
  // A WebView without a picker: no change event, nothing sent, the card as it was.
  await settle();
  assert.deepEqual(c.calls.upload, []);
  assert.equal(c.status(), '');
  const pick = name => {
    Object.defineProperty(input, 'files', { value: [{ name, size: 10, arrayBuffer: async () => new ArrayBuffer(10) }], configurable: true });
    input.dispatchEvent(new c.document.defaultView.Event('change'));
  };
  const reads = c.calls.list;
  pick('Ferry timetable.pdf');
  assert.equal(c.status(), 'Uploading…');
  await settle();
  assert.deepEqual(c.calls.upload, ['Ferry timetable.pdf']);
  assert.equal(c.status(), 'Added. The PC fetches or converts it now.');
  assert.ok(c.calls.list > reads, 'the list is read again');
  pick('Ferry timetable.pdf');
  await settle();
  assert.equal(c.status(), 'Already in the Reader.');
  const failing = card({ files: true, uploadError: 'Files over 50 MB cannot be added.' });
  await settle();
  const other = failing.document.getElementById('docs-file');
  Object.defineProperty(other, 'files', { value: [{ name: 'huge.pdf', size: 1, arrayBuffer: async () => new ArrayBuffer(1) }], configurable: true });
  other.dispatchEvent(new failing.document.defaultView.Event('change'));
  await settle();
  assert.equal(failing.status(), 'Files over 50 MB cannot be added.');
});