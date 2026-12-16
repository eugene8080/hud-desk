// Sharing (Eugene, 2026-12-01, TODOS.md 'Sharing, chosen by Eugene'; no server, the user chooses what to
// share): a Reader document through the phone's share sheet, else a copy, else a text box, and 'Save on the
// PC' (bridge/reader-export.mjs); a picture of the glasses' screen (app/src/glasses-shot.ts); the optional
// mail signature is tested with the compose flow in tests/ui.test.mjs. Synthetic documents and pictures; the
// export folder lives in a temporary sandbox next to the checkout (the OS temp folder is inside AppData,
// which the folder checks refuse); the phone page is the real app/index.html in linkedom with stub
// navigator and deps. Nothing is sent anywhere.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { createReader } from '../bridge/reader.mjs';
import { EXPORT_FOLDER_NAME, exportFileName, MAX_EXPORT_IMAGE_BYTES } from '../bridge/reader-export.mjs';
import { loadI18n } from './load-i18n.mjs';
// The shared web-article text module (2026-12-02): chat-share.ts imports it, as the bridge does.
import * as chatArticle from '../app/src/chat-article.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';
import { noEngines, serve } from './reader-helpers.mjs';

const require = createRequire(import.meta.url);
const { parseHTML } = require('linkedom');
const { exports: i18n } = loadI18n();
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

// A sandbox beside the checkout: outside AppData, the profile root and the repo, as a real folder would be.
// Removed twice (2026-12-03: 57 'hud-export-test-*' folders had piled up beside the checkout). A test's own
// t.after hooks run in the order they were added, so the sandbox's removal ran before the Reader's close(),
// and close() saved library/index.json into the folder again. The file-level after() below runs once every
// test and its hooks are done and removes whatever came back.
const sandboxes = new Set();
const removeSandbox = root => rm(root, { recursive: true, force: true, maxRetries: 5 });
after(() => Promise.all([...sandboxes].map(removeSandbox)));
async function sandbox(t) {
  const root = await mkdtemp(join(await realpath(dirname(resolve('.'))), 'hud-export-test-'));
  sandboxes.add(root);
  t.after(() => removeSandbox(root));
  return root;
}
async function readerIn(t, root, options = {}) {
  const folder = join(root, 'HUD Desk Reader');
  await mkdir(folder, { recursive: true });
  const reader = createReader({ folder }, { dir: join(root, 'library'), engines: noEngines, log: () => {}, ...options });
  t.after(() => reader.close());
  return { reader, folder, routes: reader.routes };
}
const q = (params = {}) => new URLSearchParams(params);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);

// ---- The bridge: the export folder and its files ---------------------------------------------------------

test('export file names: one line, no characters Windows or macOS refuse, no hidden or device names, 80 characters', () => {
  assert.equal(exportFileName('Trail: notes / v2?', 'md'), 'Trail notes v2.md');
  assert.equal(exportFileName('  ..hidden title. ', 'md'), 'hidden title.md');
  assert.equal(exportFileName('Line one\nLine two\u2028three', 'md'), 'Line one Line two three.md');
  assert.equal(exportFileName('', 'png'), 'HUD Desk export.png');
  assert.equal(exportFileName('...', 'md'), 'HUD Desk export.md');
  assert.equal(exportFileName('CON', 'md'), 'CON (export).md');
  assert.equal(exportFileName('com1', 'md'), 'com1 (export).md');
  assert.equal(exportFileName('x'.repeat(200), 'md'), 'x'.repeat(80) + '.md');
  // Cut by characters: a surrogate pair is never split.
  assert.equal(exportFileName('😀'.repeat(100), 'md'), '😀'.repeat(80) + '.md');
});

test('Save on the PC: the default folder sits next to the Reader folder, made on the first save; a title never overwrites', async t => {
  const root = await sandbox(t);
  const { routes, folder } = await readerIn(t, root);
  const expected = join(await realpath(dirname(folder)), EXPORT_FOLDER_NAME);
  const before = await routes['GET /api/reader/exports'](q(), {});
  assert.deepEqual(before, { ok: true, folder: { path: join(dirname(folder), EXPORT_FOLDER_NAME), source: 'default', exists: false } });
  const first = await routes['POST /api/reader/export'](q(), { name: 'Field journal: week 1', text: '# Field journal\n\nBody.\n' });
  assert.deepEqual(first, { ok: true, name: 'Field journal week 1.md', folder: expected, path: join(expected, 'Field journal week 1.md') });
  const second = await routes['POST /api/reader/export'](q(), { name: 'Field journal: week 1', text: 'Second copy\n' });
  assert.equal(second.name, 'Field journal week 1 (2).md');
  assert.equal(await readFile(first.path, 'utf8'), '# Field journal\n\nBody.\n');
  assert.equal(await readFile(second.path, 'utf8'), 'Second copy\n');
  assert.equal((await routes['GET /api/reader/exports'](q(), {})).folder.exists, true);
  // Nothing landed in the Reader folder: the Reader would import it.
  assert.deepEqual(await readdir(folder), []);
  // Refused input.
  await assert.rejects(routes['POST /api/reader/export'](q(), { name: 'x', text: '   ' }), { code: 'empty text', status: 400 });
  await assert.rejects(routes['POST /api/reader/export'](q(), { name: 7, text: 'x' }), { code: 'bad name', status: 400 });
  await assert.rejects(routes['POST /api/reader/export'](q(), { text: 'x'.repeat(4 * 1024 * 1024 + 1) }), { code: 'text over 4 MB', status: 413 });
});

test('the export folder is never the Reader folder or inside it: refused before anything is made', async t => {
  const root = await sandbox(t);
  const { routes, folder } = await readerIn(t, root);
  for (const path of [folder, join(folder, 'Exports'), join(folder, 'deep', 'Exports')]) {
    await assert.rejects(routes['POST /api/reader/exports'](q(), { folder: path, create: true }), { status: 400, folderIssue: 'reader' }, path);
  }
  assert.deepEqual(await readdir(folder), [], 'no folder was made inside the Reader folder');
  // The usual folder checks apply too.
  await assert.rejects(routes['POST /api/reader/exports'](q(), { folder: 'relative/path' }), { status: 400, folderIssue: 'absolute' });
  await assert.rejects(routes['POST /api/reader/exports'](q(), { folder: join(root, 'missing') }), { status: 400, folderIssue: 'missing' });
  await assert.rejects(routes['POST /api/reader/exports'](q(), { folder: join(root, '.hidden'), create: true }), { status: 400, folderIssue: 'hidden' });
  await assert.rejects(routes['POST /api/reader/exports'](q(), { folder: join(root, 'x'), create: 'yes' }), { code: 'create must be a boolean', status: 400 });
});

test('a folder chosen on the phone is used and remembered; null goes back to the default; a Reader folder moved over it is refused at write', async t => {
  const root = await sandbox(t);
  const chosen = join(root, 'Shared copies');
  const { routes, folder } = await readerIn(t, root);
  const saved = await routes['POST /api/reader/exports'](q(), { folder: chosen, create: true });
  assert.deepEqual(saved.folder, { path: await realpath(chosen), source: 'phone', exists: true });
  const file = await routes['POST /api/reader/export'](q(), { name: 'Packing list', text: 'Notebook\n' });
  assert.equal(file.path, join(await realpath(chosen), 'Packing list.md'));
  // A new Reader with the same library reads the choice again.
  const again = await readerIn(t, root);
  assert.equal((await again.routes['GET /api/reader/exports'](q(), {})).folder.source, 'phone');
  const reset = await routes['POST /api/reader/exports'](q(), { folder: null });
  assert.equal(reset.folder.source, 'default');
  assert.equal(reset.folder.path, join(dirname(folder), EXPORT_FOLDER_NAME));
  // The Reader folder now watches the chosen folder's parent: an export there would be imported. Refused.
  await routes['POST /api/reader/exports'](q(), { folder: chosen });
  await routes['POST /api/reader/settings'](q(), { folder: root });
  await assert.rejects(routes['POST /api/reader/export'](q(), { name: 'x', text: 'x' }), { status: 409, folderIssue: 'reader' });
});

test('a configured export folder is used and made on first use; a junction in its path is refused', async t => {
  const root = await sandbox(t);
  const configured = join(root, 'Configured exports');
  const { routes } = await readerIn(t, root, { exportFolder: configured });
  assert.equal((await routes['GET /api/reader/exports'](q(), {})).folder.source, 'config');
  const file = await routes['POST /api/reader/export'](q(), { name: 'Agenda', text: '1. Welcome\n' });
  assert.equal(file.folder, await realpath(configured));
  // A junction (Windows) or symbolic link (elsewhere) to another folder: the Reader folder's link rule.
  const target = join(root, 'elsewhere');
  await mkdir(target);
  const link = join(root, 'linked');
  try { await symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch { t.skip('links not available here'); return; }
  await assert.rejects(routes['POST /api/reader/exports'](q(), { folder: link }), { status: 400, folderIssue: 'link' });
});

test('the glasses picture: PNG only, up to 8 MB, through the bridge with its token; the capability and a link\'s address', async t => {
  const root = await sandbox(t);
  const folder = join(root, 'HUD Desk Reader');
  await mkdir(folder);
  const library = join(root, 'library');
  const { call, get, post, reader } = await serve(t, { readerConfig: { folder }, readerOptions: { dir: library, engines: noEngines, log: () => {} } });
  const caps = await get('/api/capabilities');
  assert.equal(caps.data.readerExport, true);
  const image = (body, name = 'HUD Desk glasses 2026-12-01 14-05', extra = {}) => call(`/api/reader/export-image?name=${encodeURIComponent(name)}`,
    { method: 'POST', raw: body, ...extra });
  // The helper sends JSON content: the picture route takes only raw bytes (the next test sends them).
  const asJson = await image(PNG);
  assert.equal(asJson.status, 415);
  // Routes directly (bridge/server.mjs passes the raw bytes as a Buffer).
  const saved = await reader.routes['POST /api/reader/export-image'](q({ name: 'HUD Desk glasses 2026-12-01 14-05' }), PNG);
  assert.equal(saved.name, 'HUD Desk glasses 2026-12-01 14-05.png');
  assert.deepEqual(await readFile(saved.path), PNG);
  await assert.rejects(reader.routes['POST /api/reader/export-image'](q({ name: 'x' }), Buffer.from('GIF89a not a png at all, long enough to pass')), { code: 'PNG only', status: 415 });
  await assert.rejects(reader.routes['POST /api/reader/export-image'](q({ name: 'x' }), { not: 'bytes' }), { code: 'bad request', status: 400 });
  await assert.rejects(reader.routes['POST /api/reader/export-image'](q({ name: 'x' }), Buffer.alloc(MAX_EXPORT_IMAGE_BYTES + 1)), { status: 413 });
  // Without the token, or from a host the private-host gate refuses: nothing is written.
  assert.equal((await call('/api/reader/export', { method: 'POST', body: { name: 'x', text: 'x' }, token: '' })).status, 401);
  assert.equal((await call('/api/reader/export', { method: 'POST', body: { name: 'x', text: 'x' }, host: 'pc.example.trycloudflare.com' })).status, 403);
  const text = await post('/api/reader/export', { name: 'Through the bridge', text: 'Hello\n' });
  assert.equal(text.status, 200);
  assert.equal(text.data.name, 'Through the bridge.md');
  // A pasted text has no web address; a link document's address comes with its text (the shared copy's
  // source line).
  const pasted = await post('/api/reader/add', { text: 'A note to share.' });
  const doc = await get(`/api/reader/doc?id=${pasted.data.id}`);
  assert.equal(doc.data.url, undefined);
});

test('the picture route reads raw bytes through bridge/server.mjs (octet-stream only)', async t => {
  const root = await sandbox(t);
  const folder = join(root, 'HUD Desk Reader');
  await mkdir(folder);
  const { server } = await serve(t, { readerConfig: { folder }, readerOptions: { dir: join(root, 'library'), engines: noEngines, log: () => {} } });
  const { request } = await import('node:http');
  const { port } = server.address();
  const send = (body, type) => new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path: '/api/reader/export-image?name=Picture', method: 'POST',
      headers: { host: 'device.example.test', authorization: 'Bearer reader-fixture-token', 'content-type': type, 'content-length': body.length } },
    res => { const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => done({ status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString()) })); });
    req.on('error', fail);
    req.end(body);
  });
  const ok = await send(PNG, 'application/octet-stream');
  assert.equal(ok.status, 200);
  assert.equal(ok.data.name, 'Picture.png');
  assert.deepEqual(await readFile(ok.data.path), PNG);
  assert.equal((await send(PNG, 'application/json')).status, 415);
});

test('a link document\'s text comes with its web address', async t => {
  const root = await sandbox(t);
  const library = join(root, 'library');
  await mkdir(library, { recursive: true });
  // A link record as the bridge keeps it (index.json and its text), read by a new Reader.
  const id = '0123456789abcdef';
  await writeFile(join(library, 'index.json'), JSON.stringify({ version: 1, items: [{ id, title: 'Trail notes', kind: 'article', source: 'link',
    url: 'https://example.org/trail-notes', addedAt: 1, status: 'ready', engine: 'readability', opened: false, position: 0, length: 5 }] }));
  await mkdir(join(library, 'docs'));
  await writeFile(join(library, 'docs', `${id}.md`), 'Hello');
  const reader = createReader({ folder: false }, { dir: library, engines: noEngines, log: () => {} });
  t.after(() => reader.close());
  const doc = await reader.routes['GET /api/reader/doc'](q({ id }), {});
  assert.equal(doc.url, 'https://example.org/trail-notes');
  assert.equal(doc.text, 'Hello');
});

// ---- The phone's share helpers (app/src/share.ts) ---------------------------------------------------------

// File: the page's File constructor (Node's), so the file-sharing check runs as in the WebView.
const share = load('share.ts', { require: () => i18n, File });
const PAGE = { createElement: () => ({ value: '', style: {}, setAttribute() {}, select() {}, remove() {} }), execCommand: () => false, body: { append() {} } };

test('the shared text: title, the web address, the text, and the footer only when on', () => {
  const doc = { title: 'Keeping a field journal', text: 'A field journal is a plain notebook.\n', url: 'https://example.org/field-journal' };
  const on = share.shareDocumentText(doc, true);
  assert.equal(on, '# Keeping a field journal\n\nSource: https://example.org/field-journal\n\nA field journal is a plain notebook.\n\n---\n\n' +
    'Converted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/\n');
  const off = share.shareDocumentText(doc, false);
  assert.doesNotMatch(off, /HUD Desk|eugene8080/);
  assert.match(off, /^# Keeping a field journal\n\nSource: /);
  // A text that starts with its own title gets no second heading; a pasted note has no source line.
  assert.equal(share.shareDocumentText({ title: 'Workshop agenda', text: '# Workshop agenda\n\n1. Welcome' }, false), '# Workshop agenda\n\n1. Welcome\n');
  i18n.setLang('de');
  try { assert.match(share.shareDocumentText(doc, true), /Quelle: https:\/\/example\.org\/field-journal[\s\S]*Auf der Even G2 mit HUD Desk umgewandelt · https:\/\/eugene8080\.github\.io\/hud-desk\/\n$/); }
  finally { i18n.setLang('en'); }
});

test('the share chain: the share sheet, else the clipboard, else the copy command, else the text box; a cancel stays a cancel', async () => {
  const doc = { title: 'Doc', text: 'Body' };
  const shared = [];
  const sheet = { share: async data => { shared.push(data); }, canShare: data => !data.files };
  assert.equal(await share.shareDocument(sheet, PAGE, doc), 'sheet');
  assert.deepEqual(shared.map(data => ({ ...data })), [{ title: 'Doc', text: 'Body' }]);
  const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
  assert.equal(await share.shareDocument({ share: async () => { throw abort; } }, PAGE, doc), 'cancelled');
  // No share sheet: the clipboard.
  const copied = [];
  assert.equal(await share.shareDocument({ clipboard: { writeText: async text => { copied.push(text); } } }, PAGE, doc), 'clipboard');
  assert.deepEqual(copied, ['Body']);
  // A share sheet that refuses (not a cancel), then a clipboard that refuses: the copy command.
  const refusing = { share: async () => { throw new Error('NotAllowedError'); }, clipboard: { writeText: async () => { throw new Error('denied'); } } };
  assert.equal(await share.shareDocument(refusing, { ...PAGE, execCommand: command => command === 'copy' }, doc), 'command');
  // Nothing works: the text box.
  assert.equal(await share.shareDocument(refusing, PAGE, doc), 'box');
  // canShare says no to text: straight to the copy.
  assert.equal(await share.shareDocument({ share: async () => assert.fail('not called'), canShare: () => false, clipboard: { writeText: async () => {} } }, PAGE, doc), 'clipboard');
});

test('a long document goes to the share sheet as a .md file where the WebView shares files', async () => {
  const long = { title: 'Trail: handbook', text: 'x'.repeat(share.SHARE_TEXT_LIMIT + 1) };
  const shared = [];
  const nav = { share: async data => { shared.push(data); }, canShare: () => true };
  const file = (parts, name, type) => ({ parts, name, type });
  assert.equal(await share.shareDocument(nav, PAGE, long, file), 'sheet');
  assert.equal(shared[0].files[0].name, 'Trail handbook.md');
  assert.equal(shared[0].files[0].type, 'text/markdown');
  assert.equal(shared[0].text, undefined);
  // Without file sharing: copied instead of a share sheet that would cut it.
  const copied = [];
  assert.equal(await share.shareDocument({ share: async () => assert.fail('no text share for a long document'), canShare: data => !data.files,
    clipboard: { writeText: async text => { copied.push(text.length); } } }, PAGE, long, file), 'clipboard');
  assert.deepEqual(copied, [long.text.length]);
});

// A ClipboardItem stand-in that says it takes PNGs (Chromium's ClipboardItem.supports, 2026-12-02).
function PngItem(items) { this.items = items; }
PngItem.supports = type => type === 'image/png';

test('the diagnostic line says what the WebView offers and what the last try did', () => {
  const none = share.shareSupport({}, {}, () => { throw new Error('no File'); });
  assert.deepEqual({ ...none }, { text: false, files: false, clipboard: false, image: false, command: false });
  assert.equal(share.shareDiagLine(none), 'Sharing: Web Share text no, files no; clipboard text no, picture no; copy command no.');
  const all = share.shareSupport({ share: async () => {}, canShare: () => true, clipboard: { writeText: async () => {}, write: async () => {} } }, { queryCommandSupported: () => true },
    (parts, name, type) => ({ parts, name, type }), PngItem);
  assert.deepEqual({ ...all }, { text: true, files: true, clipboard: true, image: true, command: true });
  assert.equal(share.shareDiagLine(all, { what: 'picture', result: 'pc' }),
    'Sharing: Web Share text yes, files yes; clipboard text yes, picture yes; copy command yes. Last (picture): saved on the PC.');
  assert.match(share.shareDiagLine(all, { what: 'document', result: 'chat' }), /Last \(document\): sent to a chat\.$/);
  // share without canShare: text only (a file cannot be checked first).
  assert.deepEqual({ ...share.shareSupport({ share: async () => {} }, {}, (p, n, t) => ({ p, n, t })) }, { text: true, files: false, clipboard: false, image: false, command: false });
  // A picture on the clipboard (2026-12-02): only where ClipboardItem.supports('image/png') says yes.
  const write = { clipboard: { write: async () => {} } };
  assert.equal(share.shareSupport(write, {}, undefined, PngItem).image, true);
  assert.equal(share.shareSupport(write, {}, undefined, function ClipboardItem() {}).image, false, 'no supports(): not trusted');
  assert.equal(share.shareSupport(write, {}, undefined, Object.assign(function ClipboardItem() {}, { supports: () => false })).image, false);
  assert.equal(share.shareSupport({ clipboard: {} }, {}, undefined, PngItem).image, false, 'no clipboard.write');
  assert.equal(share.shareSupport(write, {}, undefined, undefined).image, false, 'no ClipboardItem');
});

// ---- The glasses picture (app/src/glasses-shot.ts) ---------------------------------------------------------

const mirror = load('glasses-mirror.ts', { Proxy, Reflect, Uint8Array, Uint8ClampedArray, ArrayBuffer });
const scenes = JSON.parse(readFileSync(new URL('../app/src/scenes/scrims.json', import.meta.url), 'utf8'));
const previewGestureExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/preview-gestures.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: previewGestureExports });
const strip = load('glasses-strip.ts', { require: name => ({ './glasses-mirror': mirror, './preview-gestures': previewGestureExports, './scenes/scrims.json': { default: scenes } })[name], setTimeout, clearTimeout });
const shot = load('glasses-shot.ts', { require: name => ({ './glasses-mirror': mirror, './glasses-strip': strip })[name], DataView, Uint8Array, atob });

// A synthetic glasses screen: a frame, a line of native text and a lit image block (exact pixels).
function screen() {
  const state = mirror.emptyMirror();
  mirror.applyPage(state, {
    textObject: [{ containerID: 1, containerName: 'body', xPosition: 0, yPosition: 0, width: 576, height: 288, borderWidth: 1, borderColor: 15, paddingLength: 4,
      content: '/ Plan the rollout steps.\n> Here is a compact checklist.', textColor: 4 }],
    imageObject: [{ containerID: 2, containerName: 'tile', xPosition: 100, yPosition: 200, width: 20, height: 10 }],
  });
  mirror.applyImage(state, { containerID: 2, containerName: 'tile', imageData: new Uint8Array(200).fill(255) });
  return state;
}

test('the picture is 1152 x 576 with the HUD Desk mark in the bottom-right corner (recorded canvas)', async () => {
  const calls = [];
  const ctx = () => new Proxy({ font: '', measureText: text => ({ width: text.length * 13 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }) }, {
    get: (target, key) => key in target ? target[key] : (...args) => { calls.push([key, ...args]); },
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const canvases = [];
  const makeCanvas = (width, height) => { const c = { width, height, context: ctx(), getContext() { return this.context; } }; canvases.push(c); return c; };
  const out = await shot.drawGlassesShot({ makeCanvas, scene: async () => null, font: 'monospace' }, screen(), 'office');
  assert.equal(out.width, shot.SHOT_W);
  assert.equal(out.height, shot.SHOT_H);
  assert.deepEqual([shot.SHOT_W, shot.SHOT_H], [1152, 576]);
  const texts = calls.filter(([name]) => name === 'fillText');
  const mark = texts.find(([, text]) => text === 'HUD Desk');
  const icon = texts.find(([, text]) => text === '[>_]');
  assert.ok(mark && icon, 'the mark and its icon are drawn');
  const box = shot.markBox(text => text.length * 13);
  assert.ok(box.x > shot.SHOT_W / 2 && box.y > shot.SHOT_H / 2, 'bottom-right');
  assert.equal(box.x + box.w, shot.SHOT_W - shot.MARK_MARGIN);
  assert.equal(box.y + box.h, shot.SHOT_H - shot.MARK_MARGIN);
  assert.ok(mark[2] > icon[2] && mark[2] < box.x + box.w && icon[2] >= box.x, 'the words inside the box');
  // The glasses layer is drawn doubled onto the picture.
  assert.ok(calls.some(([name, , x, y, w, h]) => name === 'drawImage' && x === 0 && y === 0 && w === 1152 && h === 576));
});

test('a real rendered picture: PNG size, the green glasses light, the scene under the scrim, and the mark', async t => {
  let canvas;
  try { canvas = require('@napi-rs/canvas'); } catch { t.skip('@napi-rs/canvas not installed'); return; }
  // The office scene's file comes from scrims.json (office.webp since 1.0.167, Eugene's own picture).
  const scene = await canvas.loadImage(readFileSync(new URL(`../app/src/scenes/${scenes.office.file}`, import.meta.url)));
  const out = await shot.drawGlassesShot({ makeCanvas: (w, h) => canvas.createCanvas(w, h), scene: async () => scene, font: 'monospace' }, screen(), 'office');
  const png = await shot.canvasPng(out);
  assert.deepEqual({ ...shot.pngSize(png) }, { width: 1152, height: 576 });
  const pixels = out.getContext('2d').getImageData(0, 0, 1152, 576).data;
  const at = (x, y) => Array.from(pixels.slice((y * 1152 + x) * 4, (y * 1152 + x) * 4 + 3));
  // The lit 20 x 10 block at (100, 200) on the glasses: green at twice the size.
  const [r, g, b] = at(2 * 110, 2 * 205);
  assert.ok(g > 200 && r < 120 && b < 120, `green light: ${[r, g, b]}`);
  // Elsewhere: the scrim darkens every channel by at least its opacity.
  const [sr, sg, sb] = at(700, 60);
  assert.ok(Math.max(sr, sg, sb) <= (1 - scenes.office.scrim) * 255 + 2, `scene under the scrim: ${[sr, sg, sb]}`);
  // The mark: light letters inside its box.
  const box = shot.markBox(text => out.getContext('2d').measureText(text).width);
  let light = 0;
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) {
    const [pr, pg, pb] = at(x, y);
    if (pr > 200 && pg > 200 && pb > 200) light++;
  }
  assert.ok(light > 40, `mark letters: ${light} light pixels`);
  assert.deepEqual(shot.pngSize(new Uint8Array([1, 2, 3])), null);
});

test('the picture file name is the phone time', () => {
  assert.equal(shot.shotName(new Date(2026, 11, 1, 14, 5)), 'HUD Desk glasses 2026-12-01 14-05');
});

test('a glasses picture of Markets names the licence for Bloomberg and Twelve Data, and not for Demo', () => {
  i18n.setLang('en');
  assert.equal(share.sharePictureNote('markets', 'bloomberg'), 'shotMarketsLicence');
  assert.equal(share.sharePictureNote('markets', 'twelve-data'), 'shotMarketsLicence');
  assert.equal(share.sharePictureNote('markets', 'Twelve-Data'), 'shotMarketsLicence');
  assert.equal(share.sharePictureNote('markets', 'fmp'), 'shotMarketsLicence');
  assert.equal(share.sharePictureNote('markets', 'FMP'), 'shotMarketsLicence');
  assert.equal(share.sharePictureNote('markets', 'yahoo'), null);
  assert.equal(share.sharePictureNote('markets', 'demo'), null);
  assert.equal(share.sharePictureNote('markets', ''), null);
  assert.equal(share.sharePictureNote('markets'), null);
  for (const module of ['coding', 'email', 'chat', 'ai']) {
    assert.equal(share.sharePictureNote(module, 'bloomberg'), 'shotPrivate', module);
    assert.equal(share.sharePictureNote(module), 'shotPrivate', module);
  }
  assert.equal(share.sharePictureNote('reader', 'bloomberg'), null);
  // The private modules keep the line they had.
  assert.equal(i18n.t('shotPrivate'), 'This screen may show private mail, chats or session text.');
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    assert.ok(dict.shotMarketsLicence && dict.shotMarketsLicence !== dict.shotPrivate, lang);
    assert.equal(dict.shotYahooTerms, undefined, lang);
  }
});

// ---- The phone page (app/src/phone.ts in linkedom) ----------------------------------------------------------

function phoneModule(document, navigator, clipboardItem) {
  const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
  const text = load('text.ts', { TextEncoder });
  const list = load('session-list.ts', { __APP_VERSION__: '1.0.153', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
  const api = { api: {} };
  const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': api })[name] });
  const sort = load('sort.ts', { require: () => i18n });
  const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': api, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
  const modules = {
    './api': api, './i18n': i18n, './session-list': list, './mail': mail, './chat': chat, './sort': sort,
    './filters': load('filters.ts', { require: () => i18n }),
    './usage-reset': load('usage-reset.ts', { require: () => i18n }),
    './reader-module': load('reader-module.ts', { TextEncoder, require: name => ({ './i18n': i18n, './api': api, './chat': chat, './session-list': list })[name] }),
    './reader-send': load('reader-send.ts', { document, navigator: {}, require: () => i18n }),
    './reader-folder': load('reader-folder.ts', { document, navigator, require: () => i18n }),
    './share': clipboardItem ? load('share.ts', { require: () => i18n, File, Blob, ClipboardItem: clipboardItem }) : share,
    './ai-chat': load('ai-chat.ts', { require: name => name === './coding-read' ? load('coding-read.ts') : i18n }),
    './pick-rows': load('pick-rows.ts', { document }),
  };
  // Library folders (2026-12-05): app/src/phone-library.ts and its rows (app/src/reader-browse.ts).
  modules['./reader-browse'] = load('reader-browse.ts', { Intl, require: name => ({ './i18n': i18n, './reader-module': modules['./reader-module'] })[name] });
  modules['./phone-library'] = load('phone-library.ts', { document, require: name => ({ './api': api, './i18n': i18n, './reader-folder': modules['./reader-folder'],
    './reader-browse': modules['./reader-browse'], './reader-module': modules['./reader-module'] })[name] });
  // News feeds (2026-12-07): app/src/phone-news.ts and its rows (app/src/reader-news.ts).
  modules['./reader-news'] = load('reader-news.ts', { require: name => ({ './i18n': i18n })[name] });
  modules['./phone-news'] = load('phone-news.ts', { document, require: name => ({ './api': api, './i18n': i18n, './reader-news': modules['./reader-news'] })[name] });
  // Markets (2026-12-10): app/src/phone-markets.ts and its helpers (app/src/markets.ts).
  modules['./markets-read'] = load('markets-read.ts', { require: () => load('coding-read.ts', {}) });
  modules['./markets-chart-axes'] = load('markets-chart-axes.ts', { require: name => (name === './i18n' ? i18n : undefined) });
  modules['./markets-asset-class'] = load('markets-asset-class.ts', {});
  modules['./markets-intraday'] = load('markets-intraday.ts', { require: name => modules[name] });
  modules['./markets-twelve-data'] = load('markets-twelve-data.ts', { require: name => modules[name] });
  modules['./markets-fmp'] = load('markets-fmp.ts', { require: name => modules[name] });
  modules['./markets-combined'] = load('markets-combined.ts', { require: name => modules[name] });
  modules['./markets'] = load('markets.ts', { Intl, require: name => name === './i18n' ? i18n : modules[name] });
  modules['./phone-key-field'] = load('phone-key-field.ts', {});
  modules['./phone-card'] = load('phone-card.ts', { document });
  modules['./phone-markets'] = load('phone-markets.ts', { document, require: name => name === './i18n' ? i18n : modules[name] });
  // Offline reading (2026-12-07): app/src/phone-offline.ts and the store it reads its constants from.
  modules['./offline-store'] = load('offline-store.ts', { TextEncoder, URL, Intl, require: () => ({}) });
  modules['./phone-offline'] = load('phone-offline.ts', { document, Intl, require: name => ({ './i18n': i18n, './offline-store': modules['./offline-store'] })[name] });
  modules['./coding-board'] = load('coding-board.ts', { require: () => i18n });
  modules['./phone-coding-board'] = load('phone-coding-board.ts', { document, require: name => modules[name] });
  // Settings > Calendars and Add to calendar (2026-12-02): app/src/phone-calendar.ts.
  modules['./phone-calendar'] = load('phone-calendar.ts', { document, navigator, require: name => ({ './api': api, './i18n': i18n,
    './ai-calendar': load('ai-calendar.ts', { require: () => i18n }), './pick-rows': modules['./pick-rows'] })[name] });
  modules['./phone-local-cloud-ai'] = load('phone-local-cloud-ai.ts', { document, require: name => ({ './api': api, './i18n': i18n,
    './pick-rows': modules['./pick-rows'] })[name] });
  const chatShare = load('chat-share.ts', { require: name => ({ './i18n': i18n, './share': share, './chat-article.mjs': chatArticle })[name] });
  modules['./chat-share'] = chatShare;
  modules['./phone-chat'] = load('phone-chat.ts', { document, require: name => ({ './i18n': i18n, './chat': chat, './chat-share': chatShare,
    './compose': load('compose.ts', { require: () => i18n }) })[name] });
  modules['./swipe-delete'] = load('swipe-delete.ts', {});
  return load('phone.ts', { document, navigator, window: document.defaultView, TextEncoder, Blob, URL, File, btoa,
    HTMLInputElement: document.defaultView.HTMLInputElement,
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0,
    require: name => modules[name] });
}
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
const docs = [
  { id: 'journal', title: 'Keeping a field journal', kind: 'article', source: 'link', addedAt: Date.parse('2026-11-30T01:00:00Z'), status: 'ready', engine: 'readability', opened: true, position: 0, length: 120 },
  { id: 'map', title: 'East loop map', kind: 'pdf', source: 'chat', addedAt: Date.parse('2026-11-30T02:00:00Z'), status: 'converting', engine: null, opened: false, position: 0, length: 0 },
];
const TEXTS = { journal: { title: 'Keeping a field journal', text: 'A field journal is a plain notebook.', url: 'https://example.org/field-journal' } };

function page({ navigator = {}, extra = {}, prefs = {}, module = 'reader', execCopy = false, clipboardItem } = {}) {
  const { document } = parseHTML(INDEX);
  for (const id of ['reader-folder-sheet', 'shot-sheet']) {
    const sheet = document.getElementById(id);
    sheet.showModal = () => { sheet.open = true; };
    sheet.close = () => { sheet.open = false; sheet.dispatchEvent(new document.defaultView.Event('close')); };
  }
  for (const select of document.querySelectorAll('select')) {
    let value = '';
    Object.defineProperty(select, 'value', { get: () => value, set: next => { value = String(next); }, configurable: true });
  }
  const make = document.createElement.bind(document);
  document.createElement = (tag, options) => {
    const element = make(tag, options);
    if (tag === 'select') { let value = ''; Object.defineProperty(element, 'value', { get: () => value, set: next => { value = String(next); }, configurable: true }); }
    if (tag === 'textarea') element.select = () => {};
    return element;
  };
  document.execCommand = () => execCopy;
  const saved = new Map(Object.entries(prefs));
  const calls = { exportText: [], exportImage: [], setFolder: [], signature: [] };
  const deps = new Proxy({
    modules: () => ({ offered: ['coding', 'email', 'reader'], selected: module }),
    reader: () => ({ font: 'native', menuFont: 'native', fonts: [{ id: 'native', label: 'Native' }], background: 'none',
      backgrounds: [{ id: 'none', label: 'None' }], halo: true, ink: 15, inks: [15] }),
    readerList: async () => ({ ok: true, items: docs.map(d => ({ ...d })), hasMore: false, total: docs.length, unread: 0 }),
    readerChoices: () => [], readerLinkActions: () => [], readerPagesOffered: () => false, readerFilesOffered: () => false,
    phonePref: key => saved.get(key) ?? '',
    setPhonePref: async (key, value) => { saved.set(key, value); },
    readerDocument: async id => TEXTS[id],
    exportOffered: () => true,
    exportFolder: async () => ({ ok: true, folder: { path: '/Users/sample/Documents/HUD Desk exports', source: 'default', exists: false } }),
    setExportFolder: async (path, create) => {
      calls.setFolder.push([path, create]);
      if (path && path.startsWith('/Users/sample/Documents/HUD Desk Reader')) throw Object.assign(new Error('refused'), { folderIssue: 'reader' });
      return { ok: true, folder: { path: path ?? '/Users/sample/Documents/HUD Desk exports', source: path ? 'phone' : 'default', exists: true } };
    },
    exportText: async (name, text) => { calls.exportText.push([name, text]); return { ok: true, name: `${name}.md`, folder: '/x', path: `/Users/sample/Documents/HUD Desk exports/${name}.md` }; },
    exportImage: async (name, png) => { calls.exportImage.push([name, png.length]); return { ok: true, name: `${name}.png`, folder: '/x', path: `/Users/sample/Documents/HUD Desk exports/${name}.png` }; },
    glassesPicture: async () => ({ png: new Uint8Array(PNG), name: 'HUD Desk glasses 2026-12-01 14-05' }),
    glassesPrivate: () => ['coding', 'email', 'chat', 'ai'].includes(module),
    mailSignature: () => saved.get('mail-signature') === 'on',
    setMailSignature: async on => { calls.signature.push(on); saved.set('mail-signature', on ? 'on' : 'off'); },
    mailAccounts: async () => [],
    ...extra,
  }, { get: (target, key) => (key in target ? target[key] : () => undefined) });
  const phone = phoneModule(document, navigator, clipboardItem).createPhone(deps);
  phone.connection({ state: 'connected', ms: 10 });
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  const row = title => [...document.querySelectorAll('#docs-list .doc')].find(r => r.querySelector('.doc-title')?.textContent === title);
  const button = (root, label) => [...root.querySelectorAll('button')].find(b => b.textContent === label || b.getAttribute('aria-label') === label);
  return { document, phone, calls, saved, click, row, button, $: id => document.getElementById(id) };
}

test('phone: a document opens its share panel from the icon on its title line; the footer is on by default, one tap off, remembered', async () => {
  const shared = [];
  const p = page({ navigator: { share: async data => { shared.push(data); }, canShare: data => !data.files } });
  await settle();
  const journal = p.row('Keeping a field journal');
  // A converting document has nothing to share yet: no icon.
  assert.equal(p.button(p.row('East loop map'), 'Share'), undefined);
  p.click(p.button(journal, 'Share'));
  await settle();
  const panel = p.row('Keeping a field journal').querySelector('.share-panel');
  assert.ok(panel, 'the panel takes the action row\'s place');
  const footer = panel.querySelector('input[role="switch"]');
  assert.equal(footer.checked, true, 'on by default');
  assert.match(panel.textContent, /Converted on Even G2 with HUD Desk · https:\/\/eugene8080\.github\.io\/hud-desk\//);
  p.click(p.button(panel, 'Share…'));
  await settle();
  assert.equal(shared.length, 1);
  assert.equal(shared[0].title, 'Keeping a field journal');
  assert.match(shared[0].text, /^# Keeping a field journal\n\nSource: https:\/\/example\.org\/field-journal\n\nA field journal is a plain notebook\.\n\n---\n\nConverted on Even G2 with HUD Desk/);
  assert.match(panel.textContent, /Shared\./);
  assert.match(p.$('share-diag').textContent, /Web Share text yes, files no; .* Last \(document\): share sheet: shared\./);
  // One tap off: saved on the phone, and the next share has no footer.
  footer.checked = false;
  footer.dispatchEvent(new p.document.defaultView.Event('change'));
  assert.equal(p.saved.get('phone-share-footer'), 'off');
  p.click(p.button(panel, 'Share…'));
  await settle();
  assert.doesNotMatch(shared[1].text, /HUD Desk/);
  // Remembered: a panel opened again starts off.
  p.click(p.button(panel, 'Close'));
  await settle();
  assert.equal(p.row('Keeping a field journal').querySelector('.share-panel'), null);
  p.click(p.button(p.row('Keeping a field journal'), 'Share'));
  await settle();
  assert.equal(p.row('Keeping a field journal').querySelector('.share-panel input[role="switch"]').checked, false);
});

test('phone: without a share sheet the button copies; when copying fails the text is shown to copy by hand', async () => {
  const copied = [];
  const p = page({ navigator: { clipboard: { writeText: async text => { copied.push(text); } } } });
  await settle();
  p.click(p.button(p.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel = () => p.row('Keeping a field journal').querySelector('.share-panel');
  assert.ok(p.button(panel(), 'Copy text'), 'the button says what it does');
  p.click(p.button(panel(), 'Copy text'));
  await settle();
  assert.equal(copied.length, 1);
  assert.match(panel().textContent, /Copied\./);
  assert.match(p.$('share-diag').textContent, /Last \(document\): copied \(Clipboard API\)\./);
  // No clipboard and a copy command that does nothing: the text box.
  const q2 = page({ navigator: {} });
  await settle();
  q2.click(q2.button(q2.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel2 = q2.row('Keeping a field journal').querySelector('.share-panel');
  q2.click(q2.button(panel2, 'Copy text'));
  await settle();
  const box = panel2.querySelector('textarea.share-box');
  assert.ok(box, 'the text box');
  assert.equal(box.readOnly, true);
  assert.match(box.value, /^# Keeping a field journal/);
  assert.match(panel2.textContent, /select the text below and copy it/);
  assert.match(q2.$('share-diag').textContent, /Last \(document\): copy failed: text box shown\./);
  // The copy command works: no box.
  const q3 = page({ navigator: {}, execCopy: true });
  await settle();
  q3.click(q3.button(q3.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel3 = q3.row('Keeping a field journal').querySelector('.share-panel');
  q3.click(q3.button(panel3, 'Copy text'));
  await settle();
  assert.equal(panel3.querySelector('textarea'), null);
  assert.match(q3.$('share-diag').textContent, /copied \(copy command\)/);
});

test('phone: Save on the PC sends the shared text and shows the saved path with Copy; a refusal says why', async () => {
  const p = page({ navigator: {} });
  await settle();
  p.click(p.button(p.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel = p.row('Keeping a field journal').querySelector('.share-panel');
  p.click(p.button(panel, 'Save on the PC'));
  await settle();
  assert.equal(p.calls.exportText.length, 1);
  assert.equal(p.calls.exportText[0][0], 'Keeping a field journal');
  assert.match(p.calls.exportText[0][1], /Converted on Even G2 with HUD Desk/);
  assert.match(panel.textContent, /Saved on the PC:/);
  assert.equal(panel.querySelector('code.folder-path').textContent, '/Users/sample/Documents/HUD Desk exports/Keeping a field journal.md');
  const refusing = page({ navigator: {}, extra: { exportText: async () => { throw Object.assign(new Error('export folder: ...'), { folderIssue: 'reader' }); } } });
  await settle();
  refusing.click(refusing.button(refusing.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel2 = refusing.row('Keeping a field journal').querySelector('.share-panel');
  refusing.click(refusing.button(panel2, 'Save on the PC'));
  await settle();
  assert.match(panel2.textContent, /Not saved on the PC: Choose a folder outside the Reader folder/);
  // A bridge without Save on the PC: no button.
  const old = page({ navigator: {}, extra: { exportOffered: () => false } });
  await settle();
  old.click(old.button(old.row('Keeping a field journal'), 'Share'));
  await settle();
  assert.equal(old.button(old.row('Keeping a field journal').querySelector('.share-panel'), 'Save on the PC').hidden, true);
});

test('phone: the glasses picture warns before sharing mail, chats or sessions; shares the PNG as a file where it can; Save on the PC', async () => {
  const shared = [];
  const files = { share: async data => { shared.push(data); }, canShare: data => !!data.files || !!data.text };
  const p = page({ navigator: files, module: 'email' });
  p.click(p.$('glasses-share'));
  await settle();
  assert.equal(p.$('shot-sheet').open, true);
  assert.equal(p.$('shot-private').hidden, false, 'Email on the glasses: the warning');
  assert.equal(p.$('shot-share').hidden, false);
  assert.equal(p.$('shot-hold'), null, 'no long-press hint: the Even WebView has no long-press save');
  assert.equal(p.$('shot-copy').hidden, true, 'no clipboard for pictures here');
  assert.equal(p.$('shot-chat').hidden, true, 'no Messaging send from this bridge');
  assert.match(p.$('shot-image').getAttribute('src'), /^blob:/);
  p.click(p.$('shot-share'));
  await settle();
  assert.equal(shared.length, 1);
  assert.equal(shared[0].files[0].name, 'HUD Desk glasses 2026-12-01 14-05.png');
  assert.equal(shared[0].files[0].type, 'image/png');
  assert.match(p.$('share-diag').textContent, /Last \(picture\): share sheet: shared\./);
  p.click(p.$('shot-save'));
  await settle();
  assert.deepEqual(p.calls.exportImage, [['HUD Desk glasses 2026-12-01 14-05', PNG.length]]);
  assert.equal(p.$('shot-saved').hidden, false);
  assert.equal(p.$('shot-saved-path').textContent, '/Users/sample/Documents/HUD Desk exports/HUD Desk glasses 2026-12-01 14-05.png');
  p.click(p.$('shot-close'));
  assert.equal(p.$('shot-sheet').open, false);
  assert.equal(p.$('shot-image').getAttribute('src'), null);
  // The Reader on the glasses: no warning. No file sharing: no Share button; Save on the PC stays.
  const r = page({ navigator: { share: async () => {}, canShare: data => !data.files }, module: 'reader' });
  r.click(r.$('glasses-share'));
  await settle();
  assert.equal(r.$('shot-private').hidden, true);
  assert.equal(r.$('shot-share').hidden, true);
  assert.equal(r.$('shot-save').hidden, false);
  // The share sheet that refuses after saying it could: the button goes, the reason shows.
  const refusing = page({ navigator: { share: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); }, canShare: () => true }, module: 'reader' });
  refusing.click(refusing.$('glasses-share'));
  await settle();
  refusing.click(refusing.$('shot-share'));
  await settle();
  assert.equal(refusing.$('shot-share').hidden, true);
  assert.equal(refusing.$('shot-status').textContent, 'Could not share: failed');
  assert.match(refusing.$('share-diag').textContent, /Last \(picture\): share sheet: refused\./);
  // The glasses show nothing yet.
  const empty = page({ module: 'reader', extra: { glassesPicture: async () => null } });
  empty.click(empty.$('glasses-share'));
  await settle();
  assert.equal(empty.$('shot-status').textContent, 'The glasses show nothing yet.');
  assert.equal(empty.$('shot-save').hidden, true);
});

test('phone: Markets shows the licence line for Bloomberg and Twelve Data, and none for Demo', async () => {
  // The sheet follows the glasses module (glassesShareNote), not which phone card is open. The page stays
  // on Reader so this stub does not start the Coding list load.
  const open = (module, provider) => {
    const p = page({
      navigator: { share: async () => {}, canShare: () => false },
      module: 'reader',
      extra: {
        glassesPrivate: () => share.sharePictureNote(module, provider) != null,
        glassesShareNote: () => share.sharePictureNote(module, provider),
      },
    });
    p.click(p.$('glasses-share'));
    return p;
  };
  const bloomberg = open('markets', 'bloomberg');
  await settle();
  assert.equal(bloomberg.$('shot-private').hidden, false);
  assert.equal(bloomberg.$('shot-private').textContent, 'Market data on this picture is licensed to you; check your data provider\'s terms before you share it.');
  const twelve = open('markets', 'twelve-data');
  await settle();
  assert.equal(twelve.$('shot-private').hidden, false);
  assert.equal(twelve.$('shot-private').textContent, bloomberg.$('shot-private').textContent);
  const demo = open('markets', 'demo');
  await settle();
  assert.equal(demo.$('shot-private').hidden, true);
  const email = open('email', 'bloomberg');
  await settle();
  assert.equal(email.$('shot-private').hidden, false);
  assert.equal(email.$('shot-private').textContent, 'This screen may show private mail, chats or session text.');
  const reader = open('reader');
  await settle();
  assert.equal(reader.$('shot-private').hidden, true);
});

test('phone Settings: the export folder with Copy and Change; a folder in the Reader folder is refused; the mail signature switch', async () => {
  const p = page({ navigator: {} });
  p.click(p.$('tab-settings'));
  await settle();
  assert.equal(p.$('export-folder').hidden, false);
  assert.equal(p.$('reader-settings-card').hidden, false);
  assert.equal(p.$('export-path').textContent, '/Users/sample/Documents/HUD Desk exports');
  assert.equal(p.$('export-state').textContent, 'The default folder, next to the Reader folder. Made on the first save.');
  assert.equal(p.$('export-default').hidden, true);
  p.click(p.$('export-change'));
  assert.equal(p.$('export-form').hidden, false);
  p.$('export-input').value = '/Users/sample/Documents/HUD Desk Reader/Exports';
  p.$('export-form').dispatchEvent(new p.document.defaultView.Event('submit'));
  await settle();
  assert.equal(p.$('export-error').textContent, 'Choose a folder outside the Reader folder: the Reader would import your exports.');
  p.$('export-input').value = '/Users/sample/Shared copies';
  p.$('export-create').checked = true;
  p.$('export-form').dispatchEvent(new p.document.defaultView.Event('submit'));
  await settle();
  assert.deepEqual(p.calls.setFolder.at(-1), ['/Users/sample/Shared copies', true]);
  assert.equal(p.$('export-path').textContent, '/Users/sample/Shared copies');
  assert.equal(p.$('export-state').textContent, 'Chosen on this phone.');
  assert.equal(p.$('export-default').hidden, false);
  p.click(p.$('export-default'));
  await settle();
  assert.deepEqual(p.calls.setFolder.at(-1), [null, false]);
  // The mail signature: off by default, shown with Email, the words it adds in the note.
  assert.equal(p.$('mail-signature-row').hidden, false);
  assert.equal(p.$('mail-signature').checked, false);
  assert.equal(p.$('mail-signature-note').textContent, 'Adds “Sent from my glasses with HUD Desk”.');
  p.$('mail-signature').checked = true;
  p.$('mail-signature').dispatchEvent(new p.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(p.calls.signature, [true]);
  assert.equal(p.$('mail-signature').checked, true);
  // Without Email: no signature row.
  const noMail = page({ extra: { modules: () => ({ offered: ['coding', 'reader'], selected: 'reader' }) } });
  noMail.click(noMail.$('tab-settings'));
  await settle();
  assert.equal(noMail.$('mail-signature-row').hidden, true);
});

// ---- Copy picture and Send to a chat on the phone (Eugene, 2026-12-02) ----------------------------------------
test('phone: Copy picture is offered only where the clipboard takes a PNG; a refusal takes the button away', async () => {
  const written = [];
  const p = page({ navigator: { clipboard: { write: async items => { written.push(items); } } }, clipboardItem: PngItem, module: 'reader' });
  p.click(p.$('glasses-share'));
  await settle();
  assert.equal(p.$('shot-copy').hidden, false);
  p.click(p.$('shot-copy'));
  await settle();
  assert.equal(written.length, 1);
  assert.equal(written[0].length, 1);
  const blob = written[0][0].items['image/png'];
  assert.equal(blob.type, 'image/png');
  assert.equal(blob.size, PNG.length);
  assert.equal(p.$('shot-status').textContent, 'Picture copied. Paste it where you want it.');
  assert.match(p.$('share-diag').textContent, /picture yes; .* Last \(picture\): picture copied \(Clipboard API\)\./);
  // The WebView refuses it all the same: the button goes, with the reason.
  const r = page({ navigator: { clipboard: { write: async () => { throw new Error('NotAllowedError'); } } }, clipboardItem: PngItem, module: 'reader' });
  r.click(r.$('glasses-share'));
  await settle();
  r.click(r.$('shot-copy'));
  await settle();
  assert.equal(r.$('shot-copy').hidden, true);
  assert.equal(r.$('shot-status').textContent, 'The picture cannot be copied here.');
  assert.match(r.$('share-diag').textContent, /Last \(picture\): picture copy refused\./);
  // A ClipboardItem that cannot say it takes PNGs: not offered.
  const old = page({ navigator: { clipboard: { write: async () => {} } }, clipboardItem: function ClipboardItem() {}, module: 'reader' });
  old.click(old.$('glasses-share'));
  await settle();
  assert.equal(old.$('shot-copy').hidden, true);
});

const CHATS = [
  { id: 'c1', title: 'Riverly', network: 'WhatsApp', date: Date.now() - 60_000, unread: true, unreadCount: 2 },
  { id: 'c2', title: 'Harbour Office', network: 'Signal', date: Date.now() - 3_600_000, unread: false },
  { id: 'c3', title: 'Announcements', network: 'Signal', date: Date.now() - 7_200_000, unread: false, readOnly: true },
];
// The phone's Send to a chat deps: recent chats by page, a document's share source, the two sends (recorded;
// `failures` are thrown in turn by the sends).
function chatDeps({ pages = [CHATS], source, failures = [] } = {}) {
  const calls = { pages: [], sources: [], docs: [], pictures: [] };
  const deps = {
    chatShareOffered: () => true,
    recentChats: async n => { calls.pages.push(n); return { items: (pages[n] ?? []).map(chat => ({ ...chat })), hasMore: n + 1 < pages.length, unread: 0 }; },
    shareSource: async id => { calls.sources.push(id); return source ?? { ok: true, id, title: TEXTS[id].title, url: TEXTS[id].url }; },
    sendDocToChat: async (chat, readerId, text, sendId, attach) => { calls.docs.push({ chat: chat.id, readerId, text, sendId, attach }); if (failures.length) throw new Error(failures.shift()); },
    sendPictureToChat: async (chat, png, name, sendId) => { calls.pictures.push({ chat: chat.id, size: png.length, name, sendId }); if (failures.length) throw new Error(failures.shift()); },
  };
  return { calls, deps };
}

test('phone: Send to a chat from the glasses picture: the recent chats with search and More, the review, one send', async () => {
  const { calls, deps } = chatDeps({ pages: [CHATS.slice(0, 2), CHATS.slice(2)] });
  const p = page({ module: 'reader', extra: deps });
  p.click(p.$('glasses-share'));
  await settle();
  assert.equal(p.$('shot-chat').hidden, false);
  p.click(p.$('shot-chat'));
  await settle();
  const host = p.$('shot-send');
  const rows = () => [...host.querySelectorAll('.glist-row')];
  const names = () => rows().map(row => row.getAttribute('aria-label'));
  assert.deepEqual(names(), ['Riverly [WhatsApp]', 'Harbour Office [Signal]']);
  assert.match(rows()[0].textContent, /^\/Riverly\{2\}\[\d\d:\d\d\|WhatsApp\]$/, 'the Chats card\'s row: mark, title, {N}, [time|network]');
  // More chats: the next page of the bridge's list; none after it.
  p.click(p.button(host, 'More chats'));
  await settle();
  assert.deepEqual(calls.pages, [0, 1]);
  assert.deepEqual(names(), ['Riverly [WhatsApp]', 'Harbour Office [Signal]', 'Announcements [Signal] · Read-only chat']);
  assert.equal(p.button(host, 'More chats').hidden, true);
  // Search: every word, in the title or the network, case and accents ignored.
  const search = host.querySelector('input[type="search"]');
  const type = value => { search.value = value; search.dispatchEvent(new p.document.defaultView.Event('input')); };
  type('HARB');
  assert.deepEqual(names(), ['Harbour Office [Signal]']);
  type('signal ann');
  assert.deepEqual(names(), ['Announcements [Signal] · Read-only chat']);
  p.click(rows()[0]);
  await settle();
  assert.match(host.textContent, /This chat is read-only: pick another\./);
  assert.equal(host.querySelector('.chat-send-to'), null, 'no review for a read-only chat');
  type('nothing like it');
  assert.match(host.textContent, /No chat matches\./);
  type('rivérly');
  p.click(rows()[0]);
  await settle();
  // The review: who, no message text (the picture goes alone), the file with its size.
  assert.equal(host.querySelector('.chat-send-to').textContent, 'To: Riverly [WhatsApp]');
  assert.equal(host.querySelector('.chat-send-message').hidden, true);
  assert.match(host.textContent, new RegExp(`Attached: HUD Desk glasses 2026-12-01 14-05\\.png \\(${PNG.length} B\\)`));
  const send = p.button(host, 'Send');
  p.click(send);
  p.click(send); // a second tap while it is sent: ignored
  await settle();
  assert.equal(calls.pictures.length, 1);
  assert.deepEqual({ ...calls.pictures[0], sendId: undefined }, { chat: 'c1', size: PNG.length, name: 'HUD Desk glasses 2026-12-01 14-05', sendId: undefined });
  assert.match(calls.pictures[0].sendId, /^og-/);
  assert.match(host.textContent, /Sent to Riverly \[WhatsApp\]\./);
  assert.equal(send.hidden, true);
  assert.match(p.$('share-diag').textContent, /Last \(picture\): sent to a chat\./);
  p.click(p.button(host, 'Close'));
  assert.equal(host.children.length, 0);
  // A bridge without Messaging sends: no button.
  const none = page({ module: 'reader' });
  none.click(none.$('glasses-share'));
  await settle();
  assert.equal(none.$('shot-chat').hidden, true);
});

test('phone: a document goes to a chat as its reviewed message; the bridge attaches the file; a failure keeps the send id; no retry after no answer', async () => {
  const { calls, deps } = chatDeps({ failures: ['beeper-request'] });
  const p = page({ navigator: {}, extra: deps });
  await settle();
  p.click(p.button(p.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel = () => p.row('Keeping a field journal').querySelector('.share-panel');
  p.click(p.button(panel(), 'Send to a chat'));
  await settle();
  p.click(panel().querySelector('.glist-row'));
  await settle();
  const message = 'Keeping a field journal\nhttps://example.org/field-journal\n\nConverted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/';
  assert.equal(panel().querySelector('.chat-send-to').textContent, 'To: Riverly [WhatsApp]');
  assert.equal(panel().querySelector('.chat-send-message').textContent, message);
  assert.equal(panel().querySelector('.chat-send-message').hidden, false);
  assert.deepEqual(calls.sources, ['journal']);
  // Refused: the reason, and Send tries again under the same send id.
  p.click(p.button(panel(), 'Send'));
  await settle();
  assert.match(panel().textContent, /Not sent: beeper-request/);
  assert.match(p.$('share-diag').textContent, /Last \(document\): Send to a chat failed\./);
  p.click(p.button(panel(), 'Send'));
  await settle();
  assert.equal(calls.docs.length, 2);
  assert.deepEqual({ ...calls.docs[0], sendId: undefined }, { chat: 'c1', readerId: 'journal', text: message, sendId: undefined, attach: false });
  assert.equal(calls.docs[1].sendId, calls.docs[0].sendId);
  assert.match(panel().textContent, /Sent to Riverly \[WhatsApp\]\./);
  // The footer switch off, Other chat: the next review's message has no HUD Desk line.
  const box = panel().querySelector('input[role="switch"]');
  box.checked = false;
  box.dispatchEvent(new p.document.defaultView.Event('change'));
  p.click(p.button(panel(), 'Send to a chat'));
  await settle();
  p.click(panel().querySelectorAll('.glist-row')[1]);
  await settle();
  assert.equal(panel().querySelector('.chat-send-message').textContent, 'Keeping a field journal\nhttps://example.org/field-journal');
  assert.equal(panel().querySelector('.chat-send-to').textContent, 'To: Harbour Office [Signal]');

  // A document with a file: the review names it; no answer from Beeper offers no retry.
  const file = chatDeps({ source: { ok: true, id: 'journal', title: 'Keeping a field journal', file: { name: 'Keeping a field journal.md', type: 'text/markdown', size: 1234 } },
    failures: ['delivery uncertain'] });
  const q = page({ navigator: {}, extra: file.deps });
  await settle();
  q.click(q.button(q.row('Keeping a field journal'), 'Share'));
  await settle();
  const qpanel = () => q.row('Keeping a field journal').querySelector('.share-panel');
  q.click(q.button(qpanel(), 'Send to a chat'));
  await settle();
  q.click(qpanel().querySelector('.glist-row'));
  await settle();
  assert.match(qpanel().textContent, /Attached: Keeping a field journal\.md \(1\.2 kB\)/);
  q.click(q.button(qpanel(), 'Send'));
  await settle();
  assert.match(qpanel().textContent, /No answer from Beeper: it may have been sent\./);
  assert.equal(q.button(qpanel(), 'Send').hidden, true);
  // Not offered by a bridge without Messaging sends.
  const none = page({ navigator: {} });
  await settle();
  none.click(none.button(none.row('Keeping a field journal'), 'Share'));
  await settle();
  assert.equal(none.button(none.row('Keeping a field journal').querySelector('.share-panel'), 'Send to a chat').hidden, true);
});

// ---- The message helpers (app/src/chat-share.ts) -------------------------------------------------------------
const chatShare = load('chat-share.ts', { require: name => ({ './i18n': i18n, './share': share, './chat-article.mjs': chatArticle })[name] });
test('chat-share helpers: the message, the review text, sizes, the search, the error words', () => {
  assert.equal(chatShare.chatShareText({ title: '  Tidal\n gardens ', url: 'https://example.org/a' }, false), 'Tidal gardens\nhttps://example.org/a');
  assert.equal(chatShare.chatShareText({ title: 'Packing list' }, true), 'Packing list\n\nConverted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/');
  assert.equal(chatShare.chatShareReview({ title: 'Riverly', network: 'WhatsApp' }, 'Packing list', { name: 'Packing list.md', size: 834 }),
    'To: Riverly [WhatsApp]\n\nPacking list\n\nAttached: Packing list.md (834 B)');
  assert.equal(chatShare.chatShareReview({ title: '', network: '' }, ''), 'To: Chat');
  assert.deepEqual([0, 999, 1000, 12_345, 1_234_567, 25_000_000, 3e9].map(chatShare.fileSize), ['0 B', '999 B', '1 kB', '12 kB', '1.2 MB', '25 MB', '3 GB']);
  const items = [{ title: 'Café Rive', network: 'WhatsApp' }, { title: 'Harbour', network: 'Signal' }];
  assert.deepEqual(chatShare.matchChats(items, ' cafe  WHATS ').map(item => item.title), ['Café Rive']);
  assert.deepEqual(chatShare.matchChats(items, '').length, 2);
  assert.equal(chatShare.chatShareError('chat-read-only'), 'This chat is read-only: pick another.');
  assert.equal(chatShare.chatShareError('delivery uncertain'), 'No answer from Beeper: it may have been sent. Check the chat before you send it again.');
  assert.equal(chatShare.chatShareError('file not available'), 'The document’s file is no longer on the PC.');
  assert.equal(chatShare.chatShareError('Delivery uncertain. Reopen the thread before sending again.'), 'Not sent: Delivery uncertain. Reopen the thread before sending again.',
    'the phone\'s own lost answer is safe to retry: the bridge remembers the send id');
});

// ---- A web article's TEXT (2026-12-02, task share-article-text) ---------------------------------------------
// The bridge gives the article's text as a chat shows it (body) and the .txt for a chat whose cap the message
// passes (textFile); each chat row carries its cap (shareLimit, UTF-8 bytes). Invented example.org article.
const FOOTER_LINE = 'Converted on Even G2 with HUD Desk · https://eugene8080.github.io/hud-desk/';
const PARAGRAPH = 'A field journal is a plain notebook kept outdoors: the date, the place, the weather, and what was seen, in that order.';
const ARTICLE_BODY = Array.from({ length: 40 }, (_, i) => `${i % 8 === 0 ? `**Part ${i / 8 + 1}**\n\n` : ''}${PARAGRAPH} (${i + 1})`).join('\n\n');
const ARTICLE = { ok: true, id: 'journal', title: 'Keeping a field journal', url: 'https://example.org/field-journal', body: ARTICLE_BODY,
  textFile: { name: 'Keeping a field journal.txt', type: 'text/plain', size: 5_321 } };
const WIDE = { text: 65_536, caption: 65_536 };
const fullText = (footer = true) => [`${ARTICLE.title}\n${ARTICLE.url}`, ARTICLE_BODY, footer ? FOOTER_LINE : ''].filter(Boolean).join('\n\n');

test('chat-share: a web article\'s message within the chat\'s cap, over it, from an older bridge, and a non-link document', () => {
  const whatsapp = { title: 'Riverly', network: 'WhatsApp', shareLimit: WIDE };
  // Within the cap: title, link, blank line, text, HUD Desk line; nothing attached.
  const inCap = chatShare.chatShareMessage(ARTICLE, whatsapp, true);
  assert.equal(inCap.text, fullText());
  assert.equal(inCap.attach, false);
  assert.equal(inCap.file, undefined);
  assert.equal([inCap.head, inCap.body, inCap.tail].join('\n\n'), inCap.text, 'head, body and tail make the message');
  assert.equal(chatShare.chatShareMessage(ARTICLE, whatsapp, false).text, fullText(false), 'footer off');
  // Over the cap: the title, the link, the attached line, the HUD Desk line; the .txt goes with it.
  const small = { title: 'Allotment', network: 'Telegram', shareLimit: { text: 4_096, caption: 1_024 } };
  const over = chatShare.chatShareMessage(ARTICLE, small, true);
  assert.ok(chatShare.utf8Length(fullText()) > 4_096);
  assert.equal(over.text, `${ARTICLE.title}\n${ARTICLE.url}\n\nThe full text is attached as a file.\n\n${FOOTER_LINE}`);
  assert.equal(over.attach, true);
  assert.deepEqual(over.file, ARTICLE.textFile);
  assert.ok(chatShare.utf8Length(over.text) <= 1_024, 'fits the caption cap');
  assert.equal(chatShare.chatShareMessage(ARTICLE, small, false).text, `${ARTICLE.title}\n${ARTICLE.url}\n\nThe full text is attached as a file.`);
  // Exactly at the cap: one message; one byte over: the file.
  const exact = { shareLimit: { text: chatShare.utf8Length(fullText()), caption: 1_024 } };
  assert.equal(chatShare.chatShareMessage(ARTICLE, exact, true).attach, false);
  assert.equal(chatShare.chatShareMessage(ARTICLE, { shareLimit: { text: exact.shareLimit.text - 1, caption: 1_024 } }, true).attach, true);
  // Bytes, not characters: a CJK text of 2,000 characters is 6,000 bytes.
  const cjk = { ...ARTICLE, body: '潮'.repeat(2_000) };
  assert.equal(chatShare.chatShareMessage(cjk, { shareLimit: { text: 4_096, caption: 1_024 } }, false).attach, true);
  // A chat row without shareLimit (a bridge from 1.0.154): 4,000.
  assert.equal(chatShare.chatShareMessage({ ...ARTICLE, body: 'x'.repeat(3_900) }, {}, true).attach, true);
  assert.equal(chatShare.chatShareMessage({ ...ARTICLE, body: 'x'.repeat(3_700) }, {}, false).attach, false);
  // An older bridge (no body): title and link, as in 1.0.154. A web article with no text yet: the same.
  const old = { ok: true, id: 'journal', title: ARTICLE.title, url: ARTICLE.url };
  assert.equal(chatShare.chatShareMessage(old, whatsapp, true).text, `${ARTICLE.title}\n${ARTICLE.url}\n\n${FOOTER_LINE}`);
  assert.equal(chatShare.chatShareMessage({ ...old, body: '' }, whatsapp, true).text, `${ARTICLE.title}\n${ARTICLE.url}\n\n${FOOTER_LINE}`);
  // A document that is not a web article: its title, its file attached by the bridge (attach stays false).
  const pdf = chatShare.chatShareMessage({ ok: true, id: 'map', title: 'East loop map', file: { name: 'East loop map.pdf', type: 'application/pdf', size: 2_000 } }, whatsapp, true);
  assert.deepEqual({ text: pdf.text, attach: pdf.attach, file: pdf.file },
    { text: `East loop map\n\n${FOOTER_LINE}`, attach: false, file: { name: 'East loop map.pdf', type: 'application/pdf', size: 2_000 } });
  assert.equal(chatShare.chatShareError('too long for this chat'), 'Too long for this chat now. Go back and pick the chat again.');
});

test('chat-share: the glasses review shows the head, the first lines, how many characters more, and the tail', () => {
  const whatsapp = { title: 'Riverly', network: 'WhatsApp', shareLimit: WIDE };
  const message = chatShare.chatShareMessage(ARTICLE, whatsapp, true);
  const review = chatShare.chatShareGlassesReview(whatsapp, message);
  const head = `To: Riverly [WhatsApp]\n\n${ARTICLE.title}\n${ARTICLE.url}\n\n`;
  assert.ok(review.startsWith(head), review);
  assert.ok(review.endsWith(`\n\n${FOOTER_LINE}`), 'the HUD Desk line as it goes');
  const middle = review.slice(head.length, review.length - FOOTER_LINE.length - 2);
  const match = /^([\s\S]*)\n… \+ ([\d,]+) more characters of article text$/.exec(middle);
  assert.ok(match, middle);
  const [, shown, count] = match;
  assert.ok(ARTICLE_BODY.startsWith(shown), 'the first lines exactly as they go');
  assert.ok(shown.length > 100);
  assert.equal(Number(count.replace(/,/g, '')), Array.from(ARTICLE_BODY).length - Array.from(shown).length, 'the count is exact');
  assert.ok(chatShare.utf8Length(review) <= chatShare.GLASSES_REVIEW_BYTES);
  // A short article: the whole message.
  const short = chatShare.chatShareMessage({ ...ARTICLE, body: PARAGRAPH }, whatsapp, true);
  assert.equal(chatShare.chatShareGlassesReview(whatsapp, short), `To: Riverly [WhatsApp]\n\n${short.text}`);
  // Over the cap: the whole (short) message and the attached file.
  const over = chatShare.chatShareMessage(ARTICLE, { shareLimit: { text: 4_096, caption: 1_024 } }, true);
  assert.equal(chatShare.chatShareGlassesReview({ title: 'Allotment', network: 'Telegram' }, over),
    `To: Allotment [Telegram]\n\n${over.text}\n\nAttached: Keeping a field journal.txt (5.3 kB)`);
  // One long paragraph: cut after a word, still a true prefix.
  const long = chatShare.chatShareMessage({ ...ARTICLE, body: `${'tide '.repeat(400)}end` }, whatsapp, false);
  const cut = /\n\n(tide[\s\S]*?)\n… \+ ([\d,]+) more/.exec(chatShare.chatShareGlassesReview(whatsapp, long));
  assert.ok(cut && long.body.startsWith(cut[1]) && cut[1].endsWith('tide'));
  assert.equal(Number(cut[2].replace(/,/g, '')), long.body.length - cut[1].length);
  // German: its words and its number format.
  i18n.setLang('de');
  try {
    const de = chatShare.chatShareGlassesReview(whatsapp, chatShare.chatShareMessage(ARTICLE, whatsapp, true));
    assert.match(de, /^An: Riverly \[WhatsApp\]/);
    assert.match(de, /\n… \+ \d\.\d{3} weitere Zeichen Artikeltext\n\nAuf der Even G2 mit HUD Desk umgewandelt · /);
    assert.equal(chatShare.chatShareMessage(ARTICLE, { shareLimit: { text: 4_096, caption: 1_024 } }, false).text,
      `${ARTICLE.title}\n${ARTICLE.url}\n\nDer vollständige Text ist als Datei angehängt.`);
  } finally { i18n.setLang('en'); }
});

test('phone: a web article\'s review shows the whole message in a scrolling box; Send carries exactly that, in-cap or with the .txt', async () => {
  const chats = [{ ...CHATS[0], shareLimit: WIDE }, { ...CHATS[1], shareLimit: { text: 2_000, caption: 2_000 } }];
  const { calls, deps } = chatDeps({ pages: [chats], source: ARTICLE });
  const p = page({ navigator: {}, extra: deps });
  await settle();
  p.click(p.button(p.row('Keeping a field journal'), 'Share'));
  await settle();
  const panel = () => p.row('Keeping a field journal').querySelector('.share-panel');
  p.click(p.button(panel(), 'Send to a chat'));
  await settle();
  p.click(panel().querySelector('.glist-row')); // Riverly, WhatsApp: the whole text fits
  await settle();
  const box = () => panel().querySelector('.chat-send-message');
  const attached = () => [...panel().querySelectorAll('p.note')].find(node => /^Attached:/.test(node.textContent));
  assert.equal(box().textContent, fullText());
  assert.equal(attached()?.hidden ?? true, true, 'nothing attached');
  p.click(p.button(panel(), 'Send'));
  await settle();
  assert.equal(calls.docs.length, 1);
  assert.deepEqual({ ...calls.docs[0], sendId: undefined }, { chat: 'c1', readerId: 'journal', text: fullText(), sendId: undefined, attach: false });
  assert.equal(calls.docs[0].text, box().textContent, 'sent = reviewed, byte for byte');
  // Harbour Office (2,000 bytes): the short message, and the .txt named.
  p.click(p.button(panel(), 'Send to a chat'));
  await settle();
  p.click(panel().querySelectorAll('.glist-row')[1]);
  await settle();
  const short = `${ARTICLE.title}\n${ARTICLE.url}\n\nThe full text is attached as a file.\n\n${FOOTER_LINE}`;
  assert.equal(box().textContent, short);
  assert.equal(attached().hidden, false);
  assert.equal(attached().textContent, 'Attached: Keeping a field journal.txt (5.3 kB)');
  p.click(p.button(panel(), 'Send'));
  await settle();
  assert.deepEqual({ ...calls.docs[1], sendId: undefined }, { chat: 'c2', readerId: 'journal', text: short, sendId: undefined, attach: true });
  assert.notEqual(calls.docs[1].sendId, calls.docs[0].sendId, 'a new review, a new send id');
  // The message box scrolls (app/index.html), so Send stays in reach under a long article.
  assert.match(INDEX, /\.chat-send-message \{ max-height: 45vh; overflow-y: auto;/);
});
