import {
  CreateStartUpPageContainer, ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult,
  RebuildPageContainer, TextContainerProperty, waitForEvenAppBridge,
} from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { FINE_TILES, INK_MAX, SCREEN } from '../app/src/fine-text.ts';
import { hudData } from '../app/src/hud-home/hud-data.ts';
import { loadHudFonts } from '../app/src/hud-home/hud-fonts-load.ts';
import { demoDesign, hudDemoInputs } from '../app/src/hud-home/hud-home.ts';
import { changedTiles, hudRenderer, renderStyleFrame } from '../app/src/hud-home/hud-render.ts';
import { createHudJarvisAnimator } from '../app/src/hud-home/hud-jarvis-anim.ts';
import { vectorLedger } from '../app/src/hud-home/styles/vector-ledger.ts';
import {
  HUD_JARVIS_RECTS, paintHudJarvisTiles, VECTOR_LEDGER_JARVIS_CLOSE_STEPS,
  VECTOR_LEDGER_JARVIS_FRAME_MS, VECTOR_LEDGER_JARVIS_OPEN_STEPS,
} from '../app/src/hud-home/styles/jarvis-panel.ts';
import { checkPage } from '../app/src/page-limits.ts';

const repeat = 10;
const utf8 = new TextEncoder();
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

const makeBase = ({ night = false, fullSeven = false } = {}) => {
  const demo = hudDemoInputs(baseNow);
  if (fullSeven) {
    demo.messages = [
      ...demo.messages,
      { from: 'Dana', text: 'Call moved to 16:00' },
      { from: 'Liam', text: 'Pushed PR #184' },
      { from: 'Maya', text: 'Row 6 yields while active' },
      { from: 'Noah', text: 'Row 7 yields while active' },
    ];
    demo.unread = 7;
  }
  const data = hudData(design, { ...demo, now: baseNow, offsetMinutes, modules, active: 0, ball: 0 });
  return renderStyleFrame(style, hud, { ctx }, design, data, {
    bridge: true, demo: true, night, userLevel: INK_MAX, now: () => baseNow,
  }).tiles;
};

const bytesOf = op => utf8.encode(JSON.stringify(op.toJson())).length;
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
  await wait(140);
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
  return { idx, ms, contentBytes: data.length, jsonBytes: bytesOf(op) };
}

function summarize(samples) {
  const sorted = arr => [...arr].sort((a, b) => a - b);
  const med = arr => { const s = sorted(arr); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const p95 = arr => { const s = sorted(arr); return s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]; };
  return {
    repeats: samples.length,
    calls: samples[0].calls,
    contentBytes: samples[0].contentBytes,
    jsonBytes: samples[0].jsonBytes,
    medianMs: Number(med(samples.map(s => s.ms)).toFixed(2)),
    p95Ms: Number(p95(samples.map(s => s.ms)).toFixed(2)),
    medianDrawMs: Number(med(samples.map(s => s.drawMs)).toFixed(2)),
  };
}

await loadHudFonts();
makeBase();
await document.fonts.ready;
await wait(150);

const dayBase = makeBase();
const full7Base = makeBase({ fullSeven: true });
const nightBase = makeBase({ night: true });
const listenTiles = paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: 0 });
const activeState = { mode: 'live', text: 'Open Coding', right: 'LIVE' };
const openTilesList = VECTOR_LEDGER_JARVIS_OPEN_STEPS.map(p =>
  paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', activeState, { userLevel: INK_MAX, progress: p }));
const closeTilesList = VECTOR_LEDGER_JARVIS_CLOSE_STEPS.map(p =>
  paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: p }));
const full7ActiveTiles = paintHudJarvisTiles(full7Base, ctx, 'vector-ledger', activeState, { userLevel: INK_MAX, progress: 1 });
const nightActiveTiles = paintHudJarvisTiles(nightBase, ctx, 'vector-ledger', activeState, { night: true, userLevel: INK_MAX, progress: 1 });

// Assert ONLY tile 2 (fine-2) changes for every single step!
for (const tiles of [listenTiles, ...openTilesList, ...closeTilesList]) {
  assert(JSON.stringify(changedTiles(dayBase, tiles)) === '[2]', 'Only fine-2 may change');
}

// Mount & capture official G2 simulator screenshots
await mountPage();
for (let i = 0; i < 4; i++) await sendTile(i, listenTiles[i]);
await capture('listening');
await capture('step-0');

for (let i = 0; i < openTilesList.length; i++) {
  await sendTile(2, openTilesList[i][2]);
  await capture(`step-${i + 1}`);
}
await capture('active');

await sendTile(2, full7ActiveTiles[2]);
await capture('full7-active');

for (let i = 0; i < 4; i++) await sendTile(i, nightActiveTiles[i]);
await capture('night');

// Restore Day listening before measurements
for (let i = 0; i < 4; i++) await sendTile(i, listenTiles[i]);

// Measure single fine-2 Jarvis update
const singleSamples = [];
for (let r = 0; r < repeat; r++) {
  await sendTile(2, listenTiles[2]);
  const t0 = performance.now();
  const next = paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', activeState, { userLevel: INK_MAX, progress: 1 });
  const drawMs = performance.now() - t0;
  const dirty = changedTiles(listenTiles, next);
  assert(dirty.length === 1 && dirty[0] === 2, 'Single update must send only fine-2');
  const op = await sendTile(2, next[2]);
  singleSamples.push({ ms: performance.now() - t0, drawMs, calls: 1, contentBytes: op.contentBytes, jsonBytes: op.jsonBytes });
}

// Measure 4-step paced open animation + verify deferral of other-quadrant writes
const openSamples = [];
let otherQuadrantWritesDuringAnim = 0;
let drainedAfterAnim = 0;
for (let r = 0; r < repeat; r++) {
  await sendTile(2, listenTiles[2]);
  const t0 = performance.now();
  const frames = VECTOR_LEDGER_JARVIS_OPEN_STEPS.map(p =>
    paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', activeState, { userLevel: INK_MAX, progress: p })[2]);
  const drawMs = performance.now() - t0;
  const ops = [];
  const animator = createHudJarvisAnimator({
    frameMs: VECTOR_LEDGER_JARVIS_FRAME_MS,
    async sendTile(tile2) {
      ops.push(await sendTile(2, tile2));
      return true;
    },
  });
  animator.animate(frames);
  if (r === 0) {
    const deferred = animator.deferHudRepaint(() => {
      if (animator.isAnimating()) otherQuadrantWritesDuringAnim++;
      else drainedAfterAnim++;
    });
    assert(deferred, 'Expected HUD repaint to be deferred during Jarvis animation');
  }
  await animator.flush();
  openSamples.push({
    ms: performance.now() - t0, drawMs,
    calls: ops.length,
    contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
    jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
  });
}

// Measure 2-step paced close animation
const closeSamples = [];
for (let r = 0; r < repeat; r++) {
  await sendTile(2, openTilesList[openTilesList.length - 1][2]);
  const t0 = performance.now();
  const frames = VECTOR_LEDGER_JARVIS_CLOSE_STEPS.map(p =>
    paintHudJarvisTiles(dayBase, ctx, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: p })[2]);
  const drawMs = performance.now() - t0;
  const ops = [];
  const animator = createHudJarvisAnimator({
    frameMs: VECTOR_LEDGER_JARVIS_FRAME_MS,
    async sendTile(tile2) {
      ops.push(await sendTile(2, tile2));
      return true;
    },
  });
  animator.animate(frames);
  await animator.flush();
  closeSamples.push({
    ms: performance.now() - t0, drawMs,
    calls: ops.length,
    contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
    jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
  });
}

await post('/results', JSON.stringify({
  repeat,
  frameMs: VECTOR_LEDGER_JARVIS_FRAME_MS,
  rect: HUD_JARVIS_RECTS['vector-ledger'],
  deferralCheck: { otherQuadrantWritesDuringAnim, drainedAfterAnim },
  metrics: {
    singleUpdate: summarize(singleSamples),
    openAnimPaced: summarize(openSamples),
    closeAnimPaced: summarize(closeSamples),
  },
}));
document.getElementById('status').textContent = 'Vector Ledger MSG-row Jarvis trial completed.';
