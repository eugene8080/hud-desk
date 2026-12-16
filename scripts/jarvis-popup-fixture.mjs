import {
  CreateStartUpPageContainer, ImageContainerProperty, ImageRawDataUpdate,
  ImageRawDataUpdateResult, RebuildPageContainer, StartUpPageCreateResult, TextContainerProperty,
  TextContainerUpgrade, waitForEvenAppBridge,
} from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { FINE_TILES, SCREEN } from '../app/src/fine-text.ts';

const CENTER = { xPosition: 150, yPosition: 96, width: 276, height: 96 };
const CORNER = { ...CENTER, xPosition: 6, yPosition: 40 };
const BODY = { containerID: 1, containerName: 'body' };
const POPUP = { containerID: 2, containerName: 'popup' };
const BACKING = { containerID: 3, containerName: 'backing' };
const TEXT = [
  '01   FIELD NOTES    Cedar trail    08:15',
  '02   FIELD NOTES    North ridge    08:24',
  '03   FIELD NOTES    Stone bridge   08:37',
  '04   FIELD NOTES    Meadow gate    08:45',
  '05   FIELD NOTES    Summit path    09:06',
  '06   FIELD NOTES    Creek bend     09:12',
  '07   FIELD NOTES    Willow grove   09:20',
  '08   FIELD NOTES    River marker   09:34',
  '09   FIELD NOTES    Lake shelter   09:42',
  '10   FIELD NOTES    South trail    09:53',
].join('\n');
const TRANSCRIPT = [
  'JARVIS: Please take me',
  'JARVIS: Please take me\nto the home screen',
  'JARVIS: …to the home\nscreen\nwhen you are ready',
  'JARVIS: Navigate to Home',
];
const tileSlots = FINE_TILES.map((tile, i) => ({
  ...tile, containerID: i + 2, containerName: `fine-${i}`, zOrderIndex: i + 1,
}));
const status = document.querySelector('#status');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function requireResult(ok, description, result) {
  if (!ok) throw new Error(`${description} returned ${result}`);
}

function nativePage({ popup = false, backing = false, border = false } = {}) {
  return {
    containerTotalNum: 1 + Number(popup) + Number(backing),
    textObject: [
      new TextContainerProperty({
        ...BODY, xPosition: 0, yPosition: 0, ...SCREEN,
        content: TEXT, paddingLength: 6, isEventCapture: 1, zOrderIndex: 0,
      }),
      ...(popup ? [new TextContainerProperty({
        ...POPUP, ...CENTER, content: '', isEventCapture: 0, zOrderIndex: backing ? 2 : 1,
        paddingLength: 8, borderWidth: border ? 2 : 0, borderColor: 4, borderRadius: 0,
      })] : []),
    ],
    ...(backing && { imageObject: [new ImageContainerProperty({ ...BACKING, ...CENTER, zOrderIndex: 1 })] }),
  };
}

const bridge = await waitForEvenAppBridge();
let pageBuilds = 0;
async function mount(page) {
  if (!pageBuilds) {
    const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
    requireResult(result === StartUpPageCreateResult.success, 'createStartUpPageContainer', result);
  } else {
    const result = await bridge.rebuildPageContainer(new RebuildPageContainer(page));
    requireResult(result === true, 'rebuildPageContainer', result);
  }
  pageBuilds++;
}

async function text(content) {
  const result = await bridge.textContainerUpgrade(new TextContainerUpgrade({ ...POPUP, content }));
  requireResult(result === true, 'textContainerUpgrade', result);
}

async function image(slot, imageData) {
  const { containerID, containerName } = slot;
  const result = await bridge.updateImageRawData(new ImageRawDataUpdate({ containerID, containerName, imageData }));
  requireResult(ImageRawDataUpdateResult.isSuccess(result), `updateImageRawData ${containerName}`, result);
}

function borderedBacking() {
  const { width, height } = CENTER;
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < 2 || x >= width - 2 || y < 2 || y >= height - 2) data[y * width + x] = 255;
    }
  }
  return data;
}

async function clearBacking() {
  // Gray8 has no alpha channel. Probe whether a transparent PNG can clear a mounted image.
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: CENTER.width, height: CENTER.height });
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('Could not encode transparent PNG');
  const { containerID, containerName } = BACKING;
  return bridge.updateImageRawData(new ImageRawDataUpdate({
    containerID, containerName, imageData: new Uint8Array(await png.arrayBuffer()),
  }));
}

async function post(path, body) {
  const response = await fetch(path, { method: 'POST', body });
  if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
}

async function capture(name) {
  // SDK acknowledgement precedes the framebuffer refresh. Exclude this wait from all timings.
  await wait(160);
  await post(`/capture?name=${name}`);
}

function pixelScene() {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, SCREEN);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  ctx.fillStyle = '#aaa';
  ctx.font = '16px monospace';
  TEXT.split('\n').forEach((line, i) => ctx.fillText(line, 12, 23 + i * 27));
  for (let y = 12; y < SCREEN.height; y += 24) {
    for (let x = 460; x < SCREEN.width; x += 12) ctx.fillRect(x, y, 3, 3);
  }
  return ctx;
}

function tilePixels(ctx, { xPosition, yPosition, width, height }) {
  const { data } = ctx.getImageData(xPosition, yPosition, width, height);
  return Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]);
}

function intersects(a, b) {
  return a.xPosition < b.xPosition + b.width && b.xPosition < a.xPosition + a.width
    && a.yPosition < b.yPosition + b.height && b.yPosition < a.yPosition + a.height;
}

function paintPopup(ctx, { xPosition: x, yPosition: y, width, height }, content) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = '#000';
  ctx.fillRect(x + 2, y + 2, width - 4, height - 4);
  ctx.fillStyle = '#fff';
  ctx.font = '17px monospace';
  content.split('\n').forEach((line, i) => ctx.fillText(line, x + 10, y + 24 + i * 24));
}

async function pixelTrial() {
  const ctx = pixelScene();
  const original = ctx.getImageData(0, 0, SCREEN.width, SCREEN.height);
  const baseTiles = tileSlots.map(tile => tilePixels(ctx, tile));
  await mount({
    containerTotalNum: 5,
    textObject: [new TextContainerProperty({
      ...BODY, xPosition: 0, yPosition: 0, ...SCREEN,
      content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0,
    })],
    imageObject: tileSlots.map(tile => new ImageContainerProperty(tile)),
  });
  for (const [i, tile] of tileSlots.entries()) await image(tile, baseTiles[i]);
  await capture('pixel-baseline');

  const results = {};
  for (const [name, rect] of [['center', CENTER], ['one-tile', CORNER]]) {
    const affected = tileSlots.map((tile, i) => i).filter(i => intersects(tileSlots[i], rect));
    const trial = results[name] = { rect, tiles: affected, showMs: [], refreshMs: [], restoreMs: [] };
    // Keep transport serial, as in HUD Desk. Time paint, extraction and awaited SDK writes.
    for (let repeat = 0; repeat < 16; repeat++) {
      let start = performance.now();
      paintPopup(ctx, rect, TRANSCRIPT[2]);
      for (const i of affected) await image(tileSlots[i], tilePixels(ctx, tileSlots[i]));
      if (repeat) trial.showMs.push(performance.now() - start);

      start = performance.now();
      paintPopup(ctx, rect, TRANSCRIPT[3]);
      for (const i of affected) await image(tileSlots[i], tilePixels(ctx, tileSlots[i]));
      if (repeat) trial.refreshMs.push(performance.now() - start);
      else await capture(`pixel-${name}`);

      start = performance.now();
      ctx.putImageData(original, 0, 0, rect.xPosition, rect.yPosition, rect.width, rect.height);
      for (const i of affected) await image(tileSlots[i], baseTiles[i]);
      if (repeat) trial.restoreMs.push(performance.now() - start);
    }
    await capture(`pixel-${name}-restored`);
  }
  return results;
}

async function simulatorTrial() {
  await mount(nativePage());
  await capture('native-baseline');
  await mount(nativePage({ popup: true, border: true }));
  const borderedBuild = pageBuilds;
  await capture('native-empty');
  for (const [i, frame] of TRANSCRIPT.entries()) {
    await text(frame);
    await capture(`native-text-${i}`);
  }
  await text('');
  await capture('native-cleared');
  requireResult(pageBuilds === borderedBuild, 'bordered text rebuild count', pageBuilds - borderedBuild);

  await mount(nativePage({ popup: true, backing: true }));
  const hybridBuild = pageBuilds;
  await capture('image-unwritten');
  // All-zero Gray8 is the black backing. Capture it alone to measure surviving body pixels.
  await image(BACKING, new Uint8Array(CENTER.width * CENTER.height));
  await capture('image-black');
  await image(BACKING, borderedBacking());
  await capture('image-bordered');
  await text(TRANSCRIPT[2]);
  await capture('image-text');
  await text(TRANSCRIPT[3]);
  await capture('image-result');
  await text('');
  await capture('image-text-cleared');
  const clearResult = await clearBacking();
  await capture('image-clear-attempt');
  requireResult(pageBuilds === hybridBuild, 'hybrid rebuild count', pageBuilds - hybridBuild);
  await mount(nativePage());
  await capture('native-rebuilt');

  const pixels = await pixelTrial();
  await post('/results', JSON.stringify({ center: CENTER, clearResult, pixels, totalPageBuilds: pageBuilds }));
  status.textContent = 'Simulator capture complete.';
}

async function hardwareTrial() {
  await mount(nativePage());
  status.textContent = 'Baseline. Confirm the native field notes fill the screen.';
  const steps = [
    ['Mount empty native border', () => mount(nativePage({ popup: true, border: true }))],
    ['Show first transcript', () => text(TRANSCRIPT[0])],
    ['Show latest three lines', () => text(TRANSCRIPT[2])],
    ['Show navigation result', () => text(TRANSCRIPT[3])],
    ['Clear native text', () => text('')],
    ['Mount unwritten image and empty text', () => mount(nativePage({ popup: true, backing: true }))],
    ['Write black backing', () => image(BACKING, new Uint8Array(CENTER.width * CENTER.height))],
    ['Draw a border in the backing image', () => image(BACKING, borderedBacking())],
    ['Show latest three lines over backing', () => text(TRANSCRIPT[2])],
    ['Show navigation result over backing', () => text(TRANSCRIPT[3])],
    ['Clear text over backing', () => text('')],
    ['Try a transparent PNG to clear the backing', async () => `SDK result: ${await clearBacking()}`],
    ['Restore baseline', () => mount(nativePage())],
  ];
  const button = document.querySelector('#next');
  let index = 0;
  button.hidden = false;
  button.textContent = steps[index][0];
  button.addEventListener('click', async () => {
    const [label, run] = steps[index];
    button.disabled = true;
    try {
      const detail = await run();
      status.textContent = `${index + 1}/${steps.length} · ${detail || label}`;
      index++;
      button.hidden = index === steps.length;
      if (!button.hidden) button.textContent = steps[index][0];
    } catch (error) {
      status.textContent = `Failed at ${label}: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  });
}

try {
  if (document.body.dataset.mode === 'hardware') await hardwareTrial();
  else await simulatorTrial();
} catch (error) {
  status.textContent = error.message;
  console.error(error);
}
