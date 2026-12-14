// Browser fixture served to the official Even Hub G2 Simulator 0.9.5 by scripts/proto-vl-iris.mjs.
// Renders the selected bottom-left Jarvis style in Demo mode (Day, Night, Extra dimming 14; idle spinning iris, wake,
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
import { HUD_STYLE_FACTORIES } from '../app/src/hud-home/styles/index.ts';
import { HUD_DESIGN } from '../app/src/hud-home/hud-design.ts';
import {
  HUD_JARVIS_RECTS, paintHudJarvisTiles, spinPrismJarvisTile, VECTOR_LEDGER_JARVIS_FRAME_MS, VECTOR_LEDGER_JARVIS_OPEN_STEPS,
} from '../app/src/hud-home/styles/jarvis-panel.ts';
import { checkPage } from '../app/src/page-limits.ts';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const assert = (value, message) => { if (!value) throw new Error(message); };

const settings = new URLSearchParams(location.search);
const styleId = settings.get('style') ?? 'vector-ledger';
const perspective = settings.get('perspective') ?? 'full';
const prism = styleId === 'prism-chassis';
const { factory } = HUD_STYLE_FACTORIES.find(({ id }) => id === styleId);
const style = factory(hudRenderer(HUD_DESIGN));
const design = demoDesign(style.design);
const hud = hudRenderer(design);
const baseNow = Date.UTC(2026, 11, 11, 13, 32);
const offsetMinutes = 60;
const modules = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];

const canvas = document.createElement('canvas');
canvas.width = SCREEN.width;
canvas.height = SCREEN.height;
const ctx = canvas.getContext('2d', { willReadFrequently: true });

const makeBase = ({ night = false, userLevel = INK_MAX, now = baseNow, newMessage = false } = {}) => {
  const demo = hudDemoInputs(now);
  if (styleId === 'capital-maven' || styleId === 'veil-meridian') {
    demo.messages.push(
      { from: 'Dana', text: 'Call moved to 16:00' },
      { from: 'Liam', text: 'Build is ready' },
      { from: 'Maya', text: 'Notes are in the folder' },
    );
    if (styleId === 'veil-meridian') demo.messages.push({ from: 'Noah', text: 'The build passed' });
    demo.unread = demo.messages.length;
  }
  if (styleId === 'phosphor-strata') {
    demo.messages.push({ from: 'Dana', text: 'Call moved to 16:00' });
    demo.unread = demo.messages.length;
  }
  if (newMessage) {
    demo.messages.unshift({ from: 'Sam', text: 'New message just arrived' });
    demo.unread++;
  }
  const data = hudData(design, { ...demo, now, offsetMinutes, modules, active: 0, ball: 0 });
  return renderStyleFrame(style, hud, { ctx }, design, data, {
    bridge: true, demo: true, night, userLevel, perspective, now: () => now,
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

const rect = HUD_JARVIS_RECTS[styleId];
const dim14Sample = paintHudJarvisTiles(dim14Base, ctx, styleId, { mode: 'listening' }, { userLevel: 1, progress: 0, irisFrame: 4, idleAnimated: true });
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

// Each mode shows the same progression and iris poses.
const fine2Times = [];
let companionWrites = 0;
const activeState = { mode: 'live', text: 'Open Markets', right: 'LIVE' };
for (const [mode, base, night, userLevel] of [
  ['day', dayBase, false, INK_MAX],
  ['night', nightBase, true, INK_MAX],
  ['dim14', dim14Base, false, 1],
]) {
  for (let i = 0; i < 4; i++) await sendTile(i, base[i]);
  let companion = base[3];
  const paint = async (name, state, progress, irisFrame) => {
    const currentBase = name.startsWith('idle-') && irisFrame < 6 ? base : makeBase({ night, userLevel, newMessage: true });
    const tiles = paintHudJarvisTiles(currentBase, ctx, styleId, state, {
      night, userLevel, perspective, progress, irisFrame, idleAnimated: true,
    });
    assert(JSON.stringify(changedTiles(currentBase, tiles)) === (prism ? '[2,3]' : '[2]'), 'Caption stays in its configured quadrants');
    const ms = await sendTile(2, tiles[2]);
    if (prism && companion.some((pixel, i) => pixel !== tiles[3][i])) {
      assert(irisFrame === 0 || name === 'wake-0' || name === 'settled', 'Fine-3 only changes with caption text');
      await sendTile(3, tiles[3]);
      companion = tiles[3];
      companionWrites++;
    }
    if (mode === 'day' && name.startsWith('idle-')) fine2Times.push(ms);
    await capture(`${mode}-${name}`);
  };
  for (let f = 0; f < 12; f++) await paint(`idle-${f}`, { mode: 'listening' }, 0, f);
  for (let f = 0; f < 3; f++) await paint(`wake-${f}`, activeState, VECTOR_LEDGER_JARVIS_OPEN_STEPS[f], 12 + f);
  for (let f = 0; f < 3; f++) await paint(`live-${f}`, activeState, 1, 15 + f);
  await paint('settled', { mode: 'final', text: 'Markets' }, 1, 0);
}

// Check live 1-for-1 interleaving through the official simulator SDK.
for (let i = 0; i < 4; i++) await sendTile(i, dayBase[i]);
const idleState = { mode: 'listening' };
const still = paintHudJarvisTiles(dayBase, ctx, styleId, idleState, { perspective, irisFrame: 0 });
if (prism) await sendTile(3, still[3]);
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
    return prism ? spinPrismJarvisTile(still[2], idleState, { irisFrame: f })
      : paintHudJarvisTiles(dayBase, ctx, styleId, idleState, { userLevel: INK_MAX, progress: 0, irisFrame: f, idleAnimated: true })[2];
  }, { frameMs: 50 });
});
await animator.flush();

fine2Times.sort((a, b) => a - b);
const med = fine2Times[Math.floor(fine2Times.length / 2)];
document.getElementById('status').textContent = 'Done';
await post('/results', JSON.stringify({
  styleId,
  perspective,
  ...(prism && { companionWrites }),
  metrics: {
    simFine2MedianMs: Number(med.toFixed(2)),
    dim14L1,
    dim14L2,
    keepClearLit,
    interleave: { maxConcurrent, order },
  },
}));
