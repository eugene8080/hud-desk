import {
  CreateStartUpPageContainer, ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult,
  RebuildPageContainer, TextContainerProperty, TextContainerUpgrade, waitForEvenAppBridge,
} from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { captionTiles, FINE_TILES, SCREEN, INK_MAX, inkByte, nativeTextColor, scaleGlassPixels } from '../app/src/fine-text.ts';
import { hudData } from '../app/src/hud-home/hud-data.ts';
import { loadHudFonts } from '../app/src/hud-home/hud-fonts-load.ts';
import { demoDesign, hudDemoInputs } from '../app/src/hud-home/hud-home.ts';
import { changedTiles, hudRenderer, renderStyleFrame } from '../app/src/hud-home/hud-render.ts';
import { veilMeridian } from '../app/src/hud-home/styles/veil-meridian.ts';
import { checkPage } from '../app/src/page-limits.ts';

const caption = { xPosition: 312, yPosition: 43, width: 168, height: 32 };
const hudImages = FINE_TILES.map((tile, i) => ({ ...tile, containerID: 2 + i, containerName: `fine-${i}`, zOrderIndex: 2 + i }));
// Real G2 pages have four image slots. For the dedicated-tile comparison, replace the top-right
// quadrant with the small crop rather than testing an unsupported fifth image over a full HUD.
const patchImages = hudImages.map((tile, index) => index === 1 ? { ...tile, ...caption } : tile);
const textSlot = { containerID: 9, containerName: 'jarvis-caption', xPosition: 336, yPosition: 43,
  width: 144, height: 32, content: ' ', isEventCapture: 0, paddingLength: 0, zOrderIndex: 6,
  textColor: nativeTextColor(INK_MAX) };
const events = { containerID: 1, containerName: 'events', xPosition: 0, yPosition: 0,
  width: SCREEN.width, height: SCREEN.height, content: ' ', isEventCapture: 1, zOrderIndex: 1 };
const repeat = 15;
const utf8 = new TextEncoder();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const assert = (value, message) => { if (!value) throw new Error(message); };

const style = veilMeridian();
const design = demoDesign(style.design);
const hud = hudRenderer(design);
const now = Date.UTC(2026, 11, 14, 17, 28);
const modules = ['reader', 'markets', 'coding', 'email', 'messages', 'ai-chat'];
const canvas = document.createElement('canvas');
canvas.width = SCREEN.width;
canvas.height = SCREEN.height;
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const draw = alternate => {
  const time = now + (alternate ? 11 * 60_000 : 0);
  const demo = hudDemoInputs(time);
  if (alternate) {
    demo.weather = { ...demo.weather, temp: 15 };
    demo.messages = [{ from: 'Jordan', text: 'Ready for the review' }];
    demo.codingMessages = [{ from: 'atlas', text: 'Build finished.' }];
  }
  const data = hudData(design, { ...demo, now: time, offsetMinutes: 0, modules, ball: alternate ? 1 : 0 });
  return renderStyleFrame(style, hud, { ctx }, design, data, { bridge: true, demo: true, now: () => time })
    .tiles.map(tile => scaleGlassPixels(tile, INK_MAX));
};

const patchCanvas = document.createElement('canvas');
patchCanvas.width = caption.width;
patchCanvas.height = caption.height;
const patchCtx = patchCanvas.getContext('2d', { willReadFrequently: true });
function patch(base, arm, words = '') {
  const { xPosition, yPosition, width, height } = caption;
  const patchData = patchCtx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const start = (yPosition + y) * hudImages[1].width + xPosition - hudImages[1].xPosition;
    for (let x = 0; x < width; x++) {
      patchData.data.set([0, base[start + x], 0, 255], (y * width + x) * 4);
    }
  }
  patchCtx.putImageData(patchData, 0, 0);
  patchCtx.fillStyle = '#00ff00';
  patchCtx.fillRect(1, 15, arm, 2);
  if (arm > 2) {
    patchCtx.fillRect(1, 11, 2, 10);
    patchCtx.fillRect(arm - 1, 11, 2, 10);
  }
  patchCtx.font = '600 21px "HUDF-chakra"';
  patchCtx.fillText(words, textSlot.xPosition - xPosition, 23);
  const rgba = patchCtx.getImageData(0, 0, width, height).data;
  return Array.from({ length: width * height }, (_, i) => inkByte(Math.round(rgba[i * 4 + 1] / 17)));
}

const payload = (tile, imageData) => new ImageRawDataUpdate({
  containerID: tile.containerID, containerName: tile.containerName, imageData: imageData.slice(),
});
const words = content => new TextContainerUpgrade({
  containerID: textSlot.containerID, containerName: textSlot.containerName, content, textColor: textSlot.textColor,
});
const bytesOf = operation => utf8.encode(JSON.stringify(operation.toJson())).length;
async function post(path, body) {
  const response = await fetch(path, { method: 'POST', body });
  if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
}

await loadHudFonts();
const bridge = await waitForEvenAppBridge();
let started = false;
async function mount(images, pixels, initialCaption) {
  const textObject = [new TextContainerProperty(events), new TextContainerProperty({ ...textSlot, content: initialCaption })];
  const imageObject = images.map(image => new ImageContainerProperty(image));
  const page = { containerTotalNum: textObject.length + imageObject.length, textObject, imageObject };
  assert(!checkPage(page).length, 'Prototype page exceeds HUD Desk G2 container limits');
  if (!started) {
    const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
    // Reloads keep the simulator page mounted. Rebuild it if startup is already done.
    if (result !== 0) {
      assert(await bridge.rebuildPageContainer(new RebuildPageContainer(page)), `Simulator rejected startup page (${result})`);
    }
    started = true;
  } else {
    assert(await bridge.rebuildPageContainer(new RebuildPageContainer(page)), 'Simulator rejected rebuild');
  }
  for (const [index, tile] of images.entries()) await send(payload(tile, pixels[index]));
}

async function send(operation) {
  if (operation instanceof ImageRawDataUpdate) {
    const result = await bridge.updateImageRawData(operation);
    assert(result === ImageRawDataUpdateResult.success, `Simulator rejected image update (${result})`);
  } else {
    assert(await bridge.textContainerUpgrade(operation), 'Simulator rejected text update');
  }
}

async function capture(name) {
  await wait(100);
  await post(`/capture?name=${name}`);
}

function finish(timing, operations) {
  const contentBytes = operations.reduce((bytes, operation) => bytes + (operation instanceof ImageRawDataUpdate
    ? operation.imageData.length : utf8.encode(operation.content).length), 0);
  return { ...timing, contentBytes, jsonBytes: operations.reduce((bytes, operation) => bytes + bytesOf(operation), 0) };
}

async function take(operations, { interval = 0, captureAs } = {}) {
  const times = [];
  const acks = [];
  const start = performance.now();
  let previous = start - interval;
  for (const [index, operation] of operations.entries()) {
    const waitFor = previous + interval - performance.now();
    if (waitFor > 0) await wait(waitFor);
    previous = performance.now();
    await send(operation);
    const accepted = performance.now();
    times.push(accepted - previous);
    acks.push(accepted - start);
    if (captureAs) await capture(`${captureAs}-${index + 1}`);
  }
  return finish({ ms: performance.now() - start, callsMs: times, acksMs: acks }, operations);
}

// Let the first canvas paint activate its font faces before we take a comparison baseline.
draw(false);
await document.fonts.ready;
await wait(150);
const base = draw(false);
const alternate = draw(true);
assert(changedTiles(base, alternate).length === 4, 'Choose two HUD states that dirty all four quadrants');
const listening = tiles => captionTiles(tiles, 'Listening', 'scientifica');
assert(changedTiles(base, listening(base)).length === 1, 'The current listening caption should dirty one quadrant');
const listeningPatch = patch(base[1], 2);
const cropped = base.map((tile, index) => index === 1 ? listeningPatch : tile);
const textFrames = ['J', 'JA', 'JAR', 'JARV', 'JARVIS'].map(words);
const variants = [
  { name: 'text', images: hudImages, pixels: base, initial: '|', frames: textFrames },
  { name: 'tile', images: patchImages, pixels: cropped, initial: ' ',
    frames: [[6, 'J'], [12, 'JAR'], [18, 'JARVIS']].map(([arm, label]) => payload(patchImages[1], patch(base[1], arm, label))) },
  { name: 'hybrid', images: patchImages, pixels: cropped, initial: ' ',
    frames: [...textFrames, payload(patchImages[1], patch(base[1], 18))] },
];

const baselines = { unchanged: [], oneTile: [], fourTiles: [] };
await mount(hudImages, base, ' ');
for (const [name, repaint] of Object.entries({
  unchanged: () => draw(false), oneTile: () => listening(draw(false)), fourTiles: () => draw(true),
})) {
  const indexes = changedTiles(base, repaint());
  for (let i = 0; i < repeat; i++) {
    // Return the changed slots to the baseline before each measurement.
    for (const index of indexes) await send(payload(hudImages[index], base[index]));
    const start = performance.now();
    const next = repaint();
    const drawMs = performance.now() - start;
    const times = [];
    const operations = changedTiles(base, next).map(index => payload(hudImages[index], next[index]));
    assert(indexes.length === operations.length, `${name}: expected ${indexes.length} changed tiles, got ${operations.length}`);
    for (const operation of operations) {
      const sent = performance.now();
      await send(operation);
      times.push(performance.now() - sent);
    }
    baselines[name].push(finish({ ms: performance.now() - start, drawMs, callsMs: times }, operations));
  }
}

const timings = {};
for (const variant of variants) {
  await mount(variant.images, variant.pixels, variant.initial);
  const { name, frames } = variant;
  timings[name] = [];
  for (let i = 0; i < repeat; i++) {
    if (name !== 'tile') await send(words(variant.initial));
    if (name !== 'text') await send(payload(patchImages[1], listeningPatch));
    timings[name].push(await take(frames));
  }
  if (name !== 'tile') await send(words(variant.initial));
  if (name !== 'text') await send(payload(patchImages[1], listeningPatch));
  await capture(`${name}-0`);
  await take(frames, { captureAs: name });
}

await mount(hudImages, base, '|');
timings.textPaced = [];
for (let i = 0; i < repeat; i++) {
  await send(words('|'));
  timings.textPaced.push(await take(textFrames, { interval: 70 }));
}
await capture('hud-1');
await post('/results', JSON.stringify({ baselines, timings, caption, repeat }));
document.getElementById('status').textContent = 'Jarvis G2 trial completed. Metrics and screenshots saved.';
