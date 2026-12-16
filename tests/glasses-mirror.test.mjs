// The phone's live copy of the glasses' screen (style lab 'On your glasses' strip, live since 2026-12-01):
// app/src/glasses-mirror.ts records the pages, texts and images the glasses accepted; glasses-strip.ts
// draws them at most every 300 ms. Synthetic pages only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const load = (file, context = {}) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports, Proxy, Reflect, Uint8Array, Uint8ClampedArray, ArrayBuffer, ...context });
  return exports;
};
const mirror = load('glasses-mirror.ts');
const scenes = JSON.parse(readFileSync(new URL('../app/src/scenes/scrims.json', import.meta.url), 'utf8'));
const previewGestureExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/preview-gestures.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: previewGestureExports });
const strip = load('glasses-strip.ts', { require: name => ({ './glasses-mirror': mirror, './preview-gestures': previewGestureExports, './scenes/scrims.json': { default: scenes } })[name] });
const sceneUrl = scene => scenes[scene].file ?? undefined;

// A pixel-font page: four 288 x 144 image tiles and a blank capture text container (as fine-text.ts).
const tilesPage = () => ({
  containerTotalNum: 5,
  textObject: [{ containerID: 9, containerName: 'capture', xPosition: 0, yPosition: 0, width: 576, height: 288, content: ' ', isEventCapture: 1 }],
  imageObject: [0, 1, 2, 3].map(i => ({ containerID: i + 1, containerName: `tile-${i}`, xPosition: (i % 2) * 288, yPosition: Math.floor(i / 2) * 144, width: 288, height: 144 })),
});
const tile = (seed) => Array.from({ length: 288 * 144 }, (_, i) => (i * 7 + seed) % 256);

test('a pixel-font page is copied pixel for pixel and marked exact', () => {
  const state = mirror.emptyMirror();
  mirror.applyPage(state, tilesPage());
  assert.equal(mirror.isBlank(state), true, 'images start blank');
  for (let i = 0; i < 4; i++) mirror.applyImage(state, { containerID: i + 1, containerName: `tile-${i}`, imageData: tile(i) });
  const light = mirror.screenLight(state);
  for (const [x, y] of [[0, 0], [287, 143], [288, 0], [575, 287], [300, 200], [17, 250]]) {
    const i = (y >= 144 ? 2 : 0) + (x >= 288 ? 1 : 0);
    assert.equal(light[y * 576 + x], tile(i)[(y % 144) * 288 + (x % 288)], `${x},${y}`);
  }
  assert.equal(mirror.isExact(state), true);
  assert.equal(mirror.isBlank(state), false);
});

test('native text, borders and lists are approximate; text updates replace or splice the content', () => {
  const state = mirror.emptyMirror();
  mirror.applyPage(state, {
    textObject: [{ containerID: 1, containerName: 'body', xPosition: 8, yPosition: 32, width: 560, height: 162, content: 'Hello', borderWidth: 0 },
      { containerID: 2, containerName: 'frame', xPosition: 0, yPosition: 0, width: 576, height: 288, content: '', borderWidth: 1, borderColor: 15 }],
    listObject: [{ containerID: 3, containerName: 'list', xPosition: 0, yPosition: 40, width: 576, height: 200, itemContainer: { itemName: ['One', 'Two'] } }],
  });
  assert.equal(mirror.isExact(state), false);
  mirror.applyText(state, { containerID: 1, containerName: 'body', content: 'Hello glasses' });
  assert.equal(state.items.find(item => item.name === 'body').content, 'Hello glasses');
  mirror.applyText(state, { containerID: 1, containerName: 'body', contentOffset: 6, contentLength: 7, content: 'phone' });
  assert.equal(state.items.find(item => item.name === 'body').content, 'Hello phone');
  // An update for a container the page does not have is ignored.
  const version = state.version;
  mirror.applyText(state, { containerID: 77, containerName: 'nope', content: 'x' });
  mirror.applyImage(state, { containerID: 78, containerName: 'nope', imageData: [1, 2] });
  assert.equal(state.version, version);
});

test('wrapping follows explicit breaks (including the table row joins U+2028 / U+2029), then the width', () => {
  const measure = text => text.length * 10;
  assert.deepEqual([...mirror.wrapNative('ab cd\nef\u2028gh\u2029ij', 1000, measure)], ['ab cd', 'ef', 'gh', 'ij']);
  assert.deepEqual([...mirror.wrapNative('one two three', 70, measure)], ['one two', 'three']);
  assert.deepEqual([...mirror.wrapNative('abcdefghij', 40, measure)], ['abcd', 'efgh', 'ij']);
});

test('the bridge wrapper records only what the glasses accepted and passes every call through unchanged', async () => {
  const state = mirror.emptyMirror();
  const calls = [];
  let changes = 0;
  let rebuildResult = true;
  const bridge = {
    createStartUpPageContainer: async page => { calls.push(['create', page]); return 0; },
    rebuildPageContainer: async page => { calls.push(['rebuild', page]); return rebuildResult; },
    textContainerUpgrade: async u => { calls.push(['text', u]); return true; },
    updateImageRawData: async u => { calls.push(['image', u]); return u.containerID === 1 ? 'success' : 'imageSizeInvalid'; },
    shutDownPageContainer: async () => true,
    getLocalStorage: async key => `value of ${key}`,
  };
  const wrapped = mirror.mirrorBridge(bridge, state, () => { changes++; });
  assert.equal(await wrapped.createStartUpPageContainer(tilesPage()), 0);
  assert.equal(state.items.length, 5);
  assert.equal(await wrapped.updateImageRawData({ containerID: 1, containerName: 'tile-0', imageData: tile(0) }), 'success');
  assert.equal(await wrapped.updateImageRawData({ containerID: 2, containerName: 'tile-1', imageData: tile(1) }), 'imageSizeInvalid');
  assert.ok(state.items.find(item => item.id === 1).data);
  assert.equal(state.items.find(item => item.id === 2).data, null, 'a refused image is not copied');
  // A rejected rebuild leaves the copy as it was.
  rebuildResult = false;
  assert.equal(await wrapped.rebuildPageContainer({ textObject: [{ containerID: 5, content: 'new page' }] }), false);
  assert.equal(state.items.length, 5);
  // Other members pass through, read at call time.
  assert.equal(await wrapped.getLocalStorage('lang'), 'value of lang');
  bridge.getLocalStorage = async () => 'replaced';
  assert.equal(await wrapped.getLocalStorage('lang'), 'replaced');
  await wrapped.shutDownPageContainer(1);
  assert.notEqual(state.items.length, 0, 'the confirmation keeps the current page mounted');
  await wrapped.shutDownPageContainer();
  assert.equal(state.items.length, 0);
  assert.equal(changes, 3, 'create, one accepted image, shutdown');
  assert.equal(calls.length, 4, 'every call reached the bridge');
});

test('drawing: images as green light with their grey as opacity, native text as green text in its box', () => {
  const state = mirror.emptyMirror();
  mirror.applyPage(state, { imageObject: [{ containerID: 1, xPosition: 10, yPosition: 20, width: 2, height: 1 }],
    textObject: [{ containerID: 2, xPosition: 0, yPosition: 40, width: 576, height: 100, content: 'Line one\nLine two', textColor: 2 }] });
  mirror.applyImage(state, { containerID: 1, imageData: [255, 17] });
  const texts = [];
  let image;
  const ctx = {
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: data => { image = data; },
    measureText: text => ({ width: text.length * 9 }),
    fillText: (text, x, y) => texts.push([text, x, y, ctx.fillStyle]),
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textBaseline: 'alphabetic',
  };
  mirror.drawMirror(ctx, state, 'monospace');
  const at = (x, y) => [...image.data.slice((y * 576 + x) * 4, (y * 576 + x) * 4 + 4)];
  assert.deepEqual(at(10, 20), [0, 255, 0, 255]);
  assert.deepEqual(at(11, 20), [0, 255, 0, 17]);
  assert.deepEqual(at(12, 20), [0, 0, 0, 0]);
  assert.deepEqual(texts.map(([text, x, y]) => [text, x, y]), [['Line one', 0, 45], ['Line two', 0, 72]], '27 px apart');
  assert.equal(texts[0][3], 'rgba(0, 255, 0, 0.500)', 'text brightness 2 of 4');
  assert.match(ctx.font, /^15px monospace$/);
});

test('the strip redraws at most every 300 ms, hides when switched off, and keeps its scene', async () => {
  const state = mirror.emptyMirror();
  const saved = new Map();
  const timers = [];
  const el = id => ({ id, hidden: false, dataset: {}, textContent: '', style: { setProperty(k, v) { this[k] = v; } }, attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {}, classList: { toggle() {} } });
  const nodes = { 'glasses-strip': el('glasses-strip'), 'glasses-strip-kind': el('kind'), 'glasses-preview-on': el('toggle'),
    'glasses-canvas': Object.assign(el('canvas'), { getContext: () => null }) };
  const s = strip.createGlassesStrip({ state, load: async key => saved.get(key) ?? '', save: async (key, value) => { saved.set(key, value); },
    sceneUrl, label: key => key, doc: { getElementById: id => nodes[id] ?? null, querySelectorAll: () => [] },
    timers: { setTimeout: (fn, ms) => { timers.push([fn, ms]); } } });
  await s.start();
  assert.equal(s.on(), true, 'on unless switched off');
  assert.equal(s.scene(), 'office');
  assert.equal(nodes['glasses-strip'].style['--scrim'], String(scenes.office.scrim));
  for (let i = 0; i < 10; i++) s.changed();
  assert.deepEqual(timers.map(([, ms]) => ms), [300], 'ten changes, one redraw');
  timers[0][0]();
  s.changed();
  assert.equal(timers.length, 2);
  await s.setScene('street');
  assert.equal(saved.get(strip.GLASSES_SCENE_KEY), 'street');
  assert.equal(nodes['glasses-strip'].dataset.scene, 'street');
  assert.equal(nodes['glasses-strip'].style['--scrim'], String(scenes.street.scrim));
  await s.setOn(false);
  assert.equal(nodes['glasses-strip'].hidden, true);
  assert.equal(saved.get(strip.GLASSES_PREVIEW_KEY), 'off');
  s.changed();
  assert.equal(timers.length, 2, 'no redraw while off');
  assert.equal(strip.parseScene('beach'), 'office');
});

test('the four translated scene thumbnails select the same live picture in Settings and on the module page', async () => {
  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  const { exports: i18n } = loadI18n();
  // The four scene pictures; the fifth choice, Camera (2026-12-16, overlay.ts), has no data-scene and is not a saved scene.
  const choices = [...document.querySelectorAll('#glasses-scene button[data-scene]')];
  const camera = document.querySelector('#glasses-scene #scene-camera');
  assert.ok(camera && !camera.hasAttribute('data-scene'));
  assert.equal(camera.querySelector('[data-i18n]').getAttribute('data-i18n'), 'sceneCamera');
  const state = mirror.emptyMirror();
  const saved = new Map();
  const timers = [];
  const phoneText = [];
  const settingsText = [];
  function attachCanvas(id, draws) {
    const ctx = new Proxy({
      measureText: text => ({ width: text.length * 10 }),
      fillText: text => draws.push(text),
    }, { get: (target, name) => target[name] ?? (() => {}) });
    document.getElementById(id).getContext = () => ctx;
  }
  attachCanvas('glasses-canvas', phoneText);
  attachCanvas('glasses-settings-canvas', settingsText);
  const s = strip.createGlassesStrip({ state, sceneUrl, doc: document, label: i18n.t,
    load: async key => saved.get(key) ?? '', save: async (key, value) => saved.set(key, value),
    timers: { setTimeout: fn => timers.push(fn) } });
  await s.start();
  const tags = ['sceneOffice', 'sceneCafe', 'sceneStreet', 'sceneDark'];
  assert.deepEqual(choices.map(button => button.dataset.scene), ['office', 'cafe', 'street', 'plain']);
  assert.deepEqual(choices.map(button => button.querySelector('[data-i18n]').getAttribute('data-i18n')), tags);
  assert.ok(choices.every(button => button.querySelector('.lens-view[aria-hidden="true"]')));
  for (const lang of i18n.LANGS) {
    i18n.setLang(lang);
    assert.ok(tags.every(tag => i18n.t(tag).trim()), `four usable labels for ${lang}`);
  }
  const lens = document.getElementById('glasses-settings-lens');
  const module = document.getElementById('glasses-strip');
  for (const button of choices) {
    button.click();
    const value = button.dataset.scene;
    assert.equal(saved.get(strip.GLASSES_SCENE_KEY), value);
    assert.deepEqual(choices.filter(choice => choice.getAttribute('aria-pressed') === 'true'), [button]);
    for (const element of [button, lens, module]) {
      assert.equal(element.dataset.scene, value);
      assert.equal(element.style.getPropertyValue('--scrim'), String(scenes[value].scrim));
      assert.equal(element.style.getPropertyValue('--scene-image'), scenes[value].file ? `url("${scenes[value].file}")` : '');
    }
  }
  assert.equal(lens.classList.contains('scene-sample'), true, 'a sample appears before the glasses send a page');
  mirror.applyPage(state, { textObject: [{ containerID: 1, width: 576, height: 288, content: 'Live screen' }] });
  s.changed();
  timers.shift()();
  assert.deepEqual(settingsText, ['Live screen']);
  assert.deepEqual(phoneText, settingsText);
  assert.equal(lens.classList.contains('scene-sample'), false);
  await s.setOn(false);
  mirror.applyText(state, { containerID: 1, content: 'New screen' });
  s.changed();
  timers.shift()();
  assert.equal(module.hidden, true);
  assert.deepEqual(phoneText, ['Live screen']);
  assert.deepEqual(settingsText, ['Live screen', 'New screen']);
});

test('native Reader titles and padded labels occupy separate columns on the same rows', () => {
  const state = mirror.emptyMirror();
  mirror.applyPage(state, { textObject: [
    { containerID: 2, containerName: 'body', xPosition: 28, yPosition: 28, width: 548, height: 260,
      content: ' ' + 'A very long title '.repeat(5) + '\n A second long title ' + 'PDF '.repeat(15) + '\n An unlabelled row' },
    { containerID: 6, containerName: 'menu-right', xPosition: 328, yPosition: 28, width: 248, height: 260,
      content: ' '.repeat(25) + '[Web|Chrome]\n' + ' '.repeat(16) + '[PDF|Marker|20:04]\n' },
  ] });
  const draws = [];
  const ctx = {
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {}, putImageData() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: line => ({ width: [...line].length * 10 }),
    fillText: (line, x, y, max = Infinity) => draws.push({ line, y, x, right: x + Math.min([...line].length * 10, max) }),
  };
  mirror.drawMirror(ctx, state, 'monospace');
  assert.equal(draws.length, 5, 'three titles and two intact labels');
  for (const [index, label] of ['[Web|Chrome]', '[PDF|Marker|20:04]'].entries()) {
    const title = draws[index];
    const right = draws.find(entry => entry.line === label);
    assert.equal(right.y, 33 + index * 27);
    assert.equal(title.y, right.y);
    assert.match(title.line, /…$/);
    assert.ok(title.right + 12 <= right.x);
    assert.equal(right.right, 570);
  }
  assert.equal(draws[2].line, ' An unlabelled row');
});

test('the native Reddit mirror keeps firmware row breaks, proportional indents and the dim continuation label', () => {
  assert.ok(Buffer.byteLength(mirror.REDDIT_CONTINUATION_NAME) <= 15);
  const state = mirror.emptyMirror();
  const first = 'A line that fits in the proportional glasses font but not the phone font.';
  mirror.applyPage(state, { textObject: [
    { containerID: 1, containerName: mirror.REDDIT_CONTINUATION_NAME, xPosition: 8, yPosition: 4, width: 560, height: 284,
      content: '    (cont.) u/fixture', textColor: 3 },
    { containerID: 2, containerName: 'body', xPosition: 8, yPosition: 4, width: 560, height: 243,
      content: `\n${' '.repeat(38)}${first}\n${' '.repeat(38)}The next row.`, textColor: 4 },
  ] });
  const draws = [];
  const ctx = {
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {}, putImageData() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: line => ({ width: line.length * 10 }),
    fillText(line, x, y, width) { draws.push([line, x, y, width, this.fillStyle]); },
  };
  mirror.drawMirror(ctx, state, 'monospace');
  assert.deepEqual(draws, [
    ['(cont.) u/fixture', 28, 9, 540, 'rgba(0, 255, 0, 0.750)'],
    [first, 198, 36, 370, 'rgba(0, 255, 0, 1.000)'],
    ['The next row.', 198, 63, 370, 'rgba(0, 255, 0, 1.000)'],
  ]);
});

// Row 0 with the module strip open (2026-12-10): one line from the left, whichever module has the brackets; a module
// button followed by the version still splits into the button and the centred version.
test('rowZeroLayout draws the module strip as one line and still centres the version after a module button', () => {
  const box = (name, x, w, content) => ({ kind: 'text', name, id: 1, x, y: 0, w, h: 28, z: 0, content, border: 0, borderColor: 15, padding: 0, level: 4 });
  const nine = value => [...value].length * 9;
  const blank = box('menu-count', 300, 276, ' '.repeat(50));
  for (const strip of ['[Coding]  Email   Messaging ', ' Coding  [Email]  Messaging ', ' Coding   Email  [Messaging]']) {
    const row = mirror.rowZeroLayout(box('head', 28, 548, strip), blank, nine);
    assert.equal(row.button, strip.trim());
    assert.equal(row.title, '');
    assert.equal(row.range, '');
  }
  const row = mirror.rowZeroLayout(box('head', 28, 548, '[Email {3}]          HUD Desk 1.0.241'), box('menu-count', 300, 276, '   1-8 of 56'), nine);
  assert.equal(row.button, '[Email {3}]');
  assert.equal(row.title, 'HUD Desk 1.0.241');
  assert.equal(row.range, '1-8 of 56');
});

test('native reader status row mirrors left status and right page counter without clipping or overlapping', () => {
  for (const left of ['[Tap to transcribe]', 'Image Transcribe', '[Image] Transcribe', 'Transcription failed: busy [Tap to retry]']) {
    const state = mirror.emptyMirror();
    mirror.applyPage(state, { textObject: [
      { containerID: 3, containerName: 'voice', xPosition: 16, yPosition: 254, width: 544, height: 28, content: left, borderWidth: 0, paddingLength: 0 },
      { containerID: 6, containerName: 'hint', xPosition: 280, yPosition: 254, width: 280, height: 28, content: ' '.repeat(40) + 'Pg2/2', borderWidth: 0, paddingLength: 0 },
    ] });
    const draws = [];
    const ctx = {
      clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {}, putImageData() {},
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText: line => ({ width: [...line].length * 9 }),
      fillText: (line, x, y, max = Infinity) => draws.push({ line, x, y, right: x + Math.min([...line].length * 9, max) }),
    };
    mirror.drawMirror(ctx, state, 'monospace');
    assert.equal(draws.length, 2, left);
    assert.equal(draws[0].line, left);
    assert.equal(draws[1].line, 'Pg2/2');
    assert.equal(draws[0].y, draws[1].y);
    assert.ok(draws[0].right + 10 <= draws[1].x, `${left}: left status stops before right page counter`);
    assert.equal(draws[1].right, 554, 'right counter sits 6 px inside right edge');
  }
});
