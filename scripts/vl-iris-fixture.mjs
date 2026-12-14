// Browser fixture served to the official Even Hub G2 Simulator 0.9.5 by scripts/proto-vl-iris.mjs.
// Renders Vector Ledger in Demo mode (Day, Night, Extra dimming 14; idle spinning iris, wake,
// live, and settled states) through the real Even Hub SDK and verifies live 1-for-1 quadrant interleaving.
import {
  CreateStartUpPageContainer, ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult,
  RebuildPageContainer, TextContainerProperty, waitForEvenAppBridge,
} from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { FINE_TILES, INK_MAX, inkByte, SCREEN } from '../app/src/fine-text.ts';
import { hudData } from '../app/src/hud-home/hud-data.ts';
import { loadHudFonts } from '../app/src/hud-home/hud-fonts-load.ts';
import { demoDesign, hudDemoInputs } from '../app/src/hud-home/hud-home.ts';
import { changedTiles, hudRenderer, renderStyleFrame } from '../app/src/hud-home/hud-render.ts';
import { createHudJarvisAnimator } from '../app/src/hud-home/hud-jarvis-anim.ts';
import { vectorLedger } from '../app/src/hud-home/styles/vector-ledger.ts';
import {
  HUD_JARVIS_RECTS, paintHudJarvisTiles, VECTOR_LEDGER_JARVIS_FRAME_MS, VECTOR_LEDGER_JARVIS_OPEN_STEPS,
} from '../app/src/hud-home/styles/jarvis-panel.ts';
import { checkPage } from '../app/src/page-limits.ts';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const assert = (value, message) => { if (!value) throw new Error(message); };

const bootstrap = hudRenderer(vectorLedger({ validateDesign: d => d, FONTS: {}, VFONTS: {} }).design);
const style = vectorLedger(bootstrap);
const design = demoDesign(style.design);
const hud = hudRenderer(design);
const baseNow = Date.UTC(2026, 11, 11, 13, 32);
const offsetMinutes = 60;
const modules = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];

const canvas = document.createElement('canvas');
canvas.width = SCREEN.width;
canvas.height = SCREEN.height;
const ctx = canvas.getContext('2d', { willReadFrequently: true });

const makeBase = ({ night = false, userLevel = INK_MAX, now = baseNow } = {}) => {
  const demo = hudDemoInputs(now);
  const data = hudData(design, { ...demo, now, offsetMinutes, modules, active: 0, ball: 0 });
  return renderStyleFrame(style, hud, { ctx }, design, data, {
    bridge: true, demo: true, night, userLevel, now: () => now,
  }).tiles;
};

const tileSpecs = FINE_TILES.map((tile, i) => ({ ...tile, containerID: 2 + i, containerName: `fine-${i}`, zOrderIndex: 1 + i }));
const eventSpec = { containerID: 1, containerName: 'fine-capture', xPosition: 0, yPosition: 0, width: SCREEN.width, height: SCREEN.height, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 };
const pageSpec = { containerTotalNum: 5, textObject: [eventSpec], imageObject: tileSpecs };

const bridge = await waitForEvenAppBridge();
let started = false;

async function post(path, body) {
  const response = await fetch(path, { method: 'POST', body });
  if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
}

async function capture(name) {
  await wait(80);
  await post(`/capture?name=${name}`);
}

async function mountPage() {
  assert(checkPage(pageSpec).length === 0, 'Page failed checkPage');
  const page = {
    containerTotalNum: pageSpec.containerTotalNum,
    textObject: pageSpec.textObject.map(t => new TextContainerProperty(t)),
    imageObject: pageSpec.imageObject.map(img => new ImageContainerProperty(img)),
  };
  if (!started) {
    const res = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
    if (res !== 0) assert(await bridge.rebuildPageContainer(new RebuildPageContainer(page)), `Rebuild failed (${res})`);
    started = true;
  } else {
    assert(await bridge.rebuildPageContainer(new RebuildPageContainer(page)), 'Rebuild failed');
  }
}

async function sendTile(idx, data) {
  const spec = tileSpecs[idx];
  const op = new ImageRawDataUpdate({ containerID: spec.containerID, containerName: spec.containerName, imageData: data.slice() });
  const t0 = performance.now();
  const res = await bridge.updateImageRawData(op);
  const ms = performance.now() - t0;
  assert(res === ImageRawDataUpdateResult.success, `Tile ${idx} rejected (${res})`);
  return ms;
}

await loadHudFonts();
makeBase();
await document.fonts.ready;
await wait(120);

const dayBase = makeBase({ night: false, userLevel: INK_MAX });
const nightBase = makeBase({ night: true, userLevel: INK_MAX });
const dim14Base = makeBase({ night: false, userLevel: 1 });
const nextMinBase = makeBase({ night: false, userLevel: INK_MAX, now: baseNow + 60_000 });

const rect = HUD_JARVIS_RECTS['vector-ledger'];
const dim14Sample = paintHudJarvisTiles(dim14Base, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: 1, progress: 0, irisFrame: 4, idleAnimated: true });
let dim14L1 = 0, dim14L2 = 0, keepClearLit = 0;
const fullDim = new Uint8Array(SCREEN.width * SCREEN.height);
for (const [i, t] of FINE_TILES.entries()) {
  for (let y = 0; y < t.height; y++) {
    for (let x = 0; x < t.width; x++) fullDim[(t.yPosition + y) * SCREEN.width + (t.xPosition + x)] = dim14Sample[i][y * t.width + x];
  }
}
for (let y = rect.y; y < rect.y + rect.h; y++) {
  for (let x = rect.x; x < rect.x + rect.w; x++) {
    const v = fullDim[y * SCREEN.width + x];
    if (v === inkByte(1)) dim14L1++;
    else if (v === inkByte(2)) dim14L2++;
  }
}
const kc = style.design.global.keepClear;
const kx0 = Math.floor((SCREEN.width - kc.w) / 2), kx1 = Math.ceil((SCREEN.width + kc.w) / 2);
const ky0 = Math.floor((SCREEN.height - kc.h) / 2), ky1 = Math.ceil((SCREEN.height + kc.h) / 2);
for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (fullDim[y * SCREEN.width + x] > 0) keepClearLit++;

await mountPage();

// 1. DAY captures (12 idle frames + 3 wake + 3 live + settled)
const fine2Times = [];
for (let i = 0; i < 4; i++) await sendTile(i, dayBase[i]);
for (let f = 0; f < 12; f++) {
  const tiles = paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: 0, irisFrame: f, idleAnimated: true });
  assert(JSON.stringify(changedTiles(dayBase, tiles)) === '[2]', 'Only fine-2 may change');
  fine2Times.push(await sendTile(2, tiles[2]));
  await capture(`day-idle-${f}`);
}
const activeState = { mode: 'live', text: 'Open Markets', right: 'LIVE' };
for (let i = 0; i < 3; i++) {
  const p = VECTOR_LEDGER_JARVIS_OPEN_STEPS[i];
  const tiles = paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', activeState, { userLevel: INK_MAX, progress: p, irisFrame: 12 + i, idleAnimated: true });
  await sendTile(2, tiles[2]);
  await capture(`day-wake-${i}`);
}
for (let i = 0; i < 3; i++) {
  const tiles = paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', activeState, { userLevel: INK_MAX, progress: 1, irisFrame: 15 + i, idleAnimated: true });
  await sendTile(2, tiles[2]);
  await capture(`day-live-${i}`);
}
const settledDay = paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', { mode: 'final', text: 'Markets' }, { userLevel: INK_MAX, progress: 1, irisFrame: 0 });
await sendTile(2, settledDay[2]);
await capture('day-settled');

// 2. NIGHT captures (8 idle + live + settled)
for (let i = 0; i < 4; i++) await sendTile(i, nightBase[i]);
for (let f = 0; f < 8; f++) {
  const tiles = paintHudJarvisTiles(nightBase, ctx, 'vector-ledger', { mode: 'listening' }, { night: true, userLevel: INK_MAX, progress: 0, irisFrame: f, idleAnimated: true });
  await sendTile(2, tiles[2]);
  await capture(`night-idle-${f}`);
}
const nightLive = paintHudJarvisTiles(nightBase, ctx, 'vector-ledger', activeState, { night: true, userLevel: INK_MAX, progress: 1, irisFrame: 3, idleAnimated: true });
await sendTile(2, nightLive[2]);
await capture('night-live-0');
const nightSettled = paintHudJarvisTiles(nightBase, ctx, 'vector-ledger', { mode: 'final', text: 'Markets' }, { night: true, userLevel: INK_MAX, progress: 1, irisFrame: 0 });
await sendTile(2, nightSettled[2]);
await capture('night-settled');

// 3. DIM-14 CRISP captures (8 idle + live + settled)
for (let i = 0; i < 4; i++) await sendTile(i, dim14Base[i]);
for (let f = 0; f < 8; f++) {
  const tiles = paintHudJarvisTiles(dim14Base, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: 1, progress: 0, irisFrame: f, idleAnimated: true });
  await sendTile(2, tiles[2]);
  await capture(`dim14-idle-${f}`);
}
const dim14Live = paintHudJarvisTiles(dim14Base, ctx, 'vector-ledger', activeState, { userLevel: 1, progress: 1, irisFrame: 3, idleAnimated: true });
await sendTile(2, dim14Live[2]);
await capture('dim14-live-0');
const dim14Settled = paintHudJarvisTiles(dim14Base, ctx, 'vector-ledger', { mode: 'final', text: 'Markets' }, { userLevel: 1, progress: 1, irisFrame: 0 });
await sendTile(2, dim14Settled[2]);
await capture('dim14-settled');

// 4. Live interleaving verification in the official simulator using createHudJarvisAnimator
for (let i = 0; i < 4; i++) await sendTile(i, dayBase[i]);
let concurrent = 0, maxConcurrent = 0, irisTick = 0;
const order = [];
const animator = createHudJarvisAnimator({
  frameMs: VECTOR_LEDGER_JARVIS_FRAME_MS,
  async sendTile(tile2) {
    concurrent++;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    order.push(`fine-2#${irisTick}`);
    await sendTile(2, tile2);
    concurrent--;
    return true;
  },
});
await new Promise(resolve => {
  animator.startLoop(() => {
    if (irisTick >= 4) {
      animator.stopLoop();
      resolve();
      return null;
    }
    const f = ++irisTick;
    if (f === 1) {
      animator.queueInterleaved('tile-0', async () => {
        concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
        order.push('fine-0');
        await sendTile(0, nextMinBase[0]);
        concurrent--;
      });
      animator.queueInterleaved('tile-1', async () => {
        concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
        order.push('fine-1');
        await sendTile(1, nextMinBase[1]);
        concurrent--;
      });
    }
    return paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: 0, irisFrame: f, idleAnimated: true })[2];
  }, { frameMs: 50 });
});
await animator.flush();

fine2Times.sort((a, b) => a - b);
const med = fine2Times[Math.floor(fine2Times.length / 2)];
document.getElementById('status').textContent = 'Done';
await post('/results', JSON.stringify({
  metrics: {
    simFine2MedianMs: Number(med.toFixed(2)),
    dim14L1,
    dim14L2,
    keepClearLit,
    interleave: { maxConcurrent, order },
  },
}));
