import {
  CreateStartUpPageContainer, ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult,
  RebuildPageContainer, TextContainerProperty, TextContainerUpgrade, waitForEvenAppBridge,
} from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { FINE_TILES, INK_MAX, SCREEN } from '../app/src/fine-text.ts';
import { hudData } from '../app/src/hud-home/hud-data.ts';
import { loadHudFonts } from '../app/src/hud-home/hud-fonts-load.ts';
import { demoDesign, hudDemoInputs } from '../app/src/hud-home/hud-home.ts';
import { changedTiles, hudRenderer, renderStyleFrame } from '../app/src/hud-home/hud-render.ts';
import { vectorLedger } from '../app/src/hud-home/styles/vector-ledger.ts';
import {
  diffFastHudFrames, FAST_HUD_IMAGES, FAST_HUD_KEEP_CLEAR, FAST_HUD_TEXTS,
  FAST_RAIL_ANIM_FRACTIONS, FAST_RAIL_FRAME_MS, fastHudPageSpec, renderFastHudFrame, renderFastRailTile,
} from '../app/src/hud-home/fast-vector-ledger.ts';
import { checkPage } from '../app/src/page-limits.ts';

const repeat = 10;
const utf8 = new TextEncoder();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const assert = (value, message) => { if (!value) throw new Error(message); };

const bootstrap = hudRenderer(vectorLedger({ validateDesign: d => d, FONTS: {}, VFONTS: {} }).design);
const style = vectorLedger(bootstrap);
const design = demoDesign(style.design);
const hud = hudRenderer(design);
const baseNow = Date.UTC(2026, 11, 11, 13, 32); // 14:32 UTC+1 matching golden
const offsetMinutes = 60;
const modules = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];

const canvas = document.createElement('canvas');
canvas.width = SCREEN.width;
canvas.height = SCREEN.height;
const ctx = canvas.getContext('2d', { willReadFrequently: true });

function makeData({ minuteDelta = 0, priceBump = false, newMsg = false, ball = 0 } = {}) {
  const now = baseNow + minuteDelta * 60_000;
  const demo = hudDemoInputs(now);
  if (priceBump) {
    demo.quotes = {
      ...demo.quotes,
      DEMO500: { changePct: 0.72 },
      DEMOTECH: { changePct: 1.14 },
      DEMOASIA: { changePct: -0.28 },
      'FBKM US': { price: 132.15, changePct: 2.65 },
      'CTSO HK': { price: 18.24, changePct: -0.98 },
    };
  }
  if (newMsg) {
    demo.messages = [
      { from: 'Sam', text: 'Shipped the retile trial' },
      ...demo.messages.slice(0, 2),
    ];
    demo.unread = 6;
  }
  return { now, data: hudData(design, { ...demo, now, offsetMinutes, modules, active: 0, ball }) };
}

const drawLegacy = scenario => {
  const { now, data } = makeData(scenario);
  return renderStyleFrame(style, hud, { ctx }, design, data, { bridge: true, demo: true, userLevel: INK_MAX, now: () => now }).tiles;
};

const drawFast = (scenario, ballPos) => {
  const { now, data } = makeData(scenario);
  return renderFastHudFrame(hud, { ctx }, design, data, { bridge: true, night: false, userLevel: INK_MAX, ballPos, now: () => now });
};

const bytesOf = op => utf8.encode(JSON.stringify(op.toJson())).length;
const legacyImages = FINE_TILES.map((tile, i) => ({ ...tile, containerID: 2 + i, containerName: `fine-${i}`, zOrderIndex: 1 + i }));
const legacyEvents = { containerID: 1, containerName: 'fine-capture', xPosition: 0, yPosition: 0, width: SCREEN.width, height: SCREEN.height, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 };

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

async function mountPage(rawPage) {
  assert(checkPage(rawPage).length === 0, `Page failed checkPage: ${JSON.stringify(checkPage(rawPage))}`);
  const page = {
    containerTotalNum: rawPage.containerTotalNum,
    textObject: rawPage.textObject.map(t => new TextContainerProperty(t)),
    imageObject: rawPage.imageObject.map(img => new ImageContainerProperty(img)),
  };
  if (!started) {
    const res = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
    if (res !== 0) assert(await bridge.rebuildPageContainer(new RebuildPageContainer(page)), `Rebuild failed (${res})`);
    started = true;
  } else {
    assert(await bridge.rebuildPageContainer(new RebuildPageContainer(page)), 'Rebuild failed');
  }
}

async function sendImage(id, name, data) {
  const op = new ImageRawDataUpdate({ containerID: id, containerName: name, imageData: data.slice() });
  const t0 = performance.now();
  const res = await bridge.updateImageRawData(op);
  const ms = performance.now() - t0;
  assert(res === ImageRawDataUpdateResult.success, `Image update rejected (${name}: ${res})`);
  return { kind: 'image', name, ms, contentBytes: data.length, jsonBytes: bytesOf(op) };
}

async function sendText(id, name, content, textColor) {
  const op = new TextContainerUpgrade({ containerID: id, containerName: name, content, textColor });
  const t0 = performance.now();
  const ok = await bridge.textContainerUpgrade(op);
  const ms = performance.now() - t0;
  assert(ok, `Text update rejected (${name})`);
  return { kind: 'text', name, ms, contentBytes: utf8.encode(content).length, jsonBytes: bytesOf(op) };
}

function summarize(samples) {
  const sorted = arr => [...arr].sort((a, b) => a - b);
  const med = arr => { const s = sorted(arr); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const p95 = arr => { const s = sorted(arr); return s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]; };
  return {
    repeats: samples.length,
    calls: samples[0].calls,
    imageCalls: samples[0].imageCalls,
    textCalls: samples[0].textCalls,
    contentBytes: samples[0].contentBytes,
    jsonBytes: samples[0].jsonBytes,
    medianMs: Number(med(samples.map(s => s.ms)).toFixed(2)),
    p95Ms: Number(p95(samples.map(s => s.ms)).toFixed(2)),
    medianDrawMs: Number(med(samples.map(s => s.drawMs)).toFixed(2)),
  };
}

await loadHudFonts();
// Warm font faces once
drawLegacy({});
await document.fonts.ready;
await wait(150);

// ---- 1. Capture Legacy Vector Ledger & measure ----
const legacyBase = drawLegacy({});
const legacyClock = drawLegacy({ minuteDelta: 1 });
const legacyPrice = drawLegacy({ priceBump: true });
const legacyMsg = drawLegacy({ newMsg: true });
const legacyRail = drawLegacy({ ball: 1 });

const legacyPage = { containerTotalNum: 5, textObject: [legacyEvents], imageObject: legacyImages };
await mountPage(legacyPage);
for (let i = 0; i < 4; i++) await sendImage(legacyImages[i].containerID, legacyImages[i].containerName, legacyBase[i]);
await capture('legacy');

async function measureLegacy(name, nextScenario) {
  const samples = [];
  for (let r = 0; r < repeat; r++) {
    // Reset to base
    const resetIdx = changedTiles(drawLegacy(nextScenario), legacyBase);
    for (const i of resetIdx) await sendImage(legacyImages[i].containerID, legacyImages[i].containerName, legacyBase[i]);
    const t0 = performance.now();
    const nextTiles = drawLegacy(nextScenario);
    const drawMs = performance.now() - t0;
    const dirty = changedTiles(legacyBase, nextTiles);
    const ops = [];
    for (const i of dirty) ops.push(await sendImage(legacyImages[i].containerID, legacyImages[i].containerName, nextTiles[i]));
    samples.push({
      ms: performance.now() - t0, drawMs,
      calls: ops.length, imageCalls: ops.length, textCalls: 0,
      contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
      jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
    });
  }
  return summarize(samples);
}

async function measureLegacyFirstPaint() {
  const samples = [];
  for (let r = 0; r < repeat; r++) {
    const t0 = performance.now();
    const tiles = drawLegacy({});
    const drawMs = performance.now() - t0;
    await mountPage(legacyPage);
    const ops = [];
    for (let i = 0; i < 4; i++) ops.push(await sendImage(legacyImages[i].containerID, legacyImages[i].containerName, tiles[i]));
    samples.push({
      ms: performance.now() - t0, drawMs,
      calls: ops.length, imageCalls: ops.length, textCalls: 0,
      contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
      jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
    });
  }
  return summarize(samples);
}

const legacyMetrics = {
  firstPaint: await measureLegacyFirstPaint(),
  clockTick: await measureLegacy('clock', { minuteDelta: 1 }),
  priceUpdate: await measureLegacy('price', { priceBump: true }),
  listUpdate: await measureLegacy('msg', { newMsg: true }),
  railMove: await measureLegacy('rail', { ball: 1 }),
  railMoveCrossSeam: await measureLegacy('rail-seam', { ball: 3 }),
};

// ---- 2. Capture Fast Vector Ledger & measure ----
const fastBase = drawFast({});
await mountPage(fastHudPageSpec(fastBase.texts, INK_MAX));
for (const spec of FAST_HUD_IMAGES) await sendImage(spec.id, spec.name, fastBase.images[spec.name].data);
await capture('fast');

// Capture 4-step ~4.7 fps animated rail move (CODE -> MAIL)
await capture('rail-0');
const { data: railData } = makeData({ ball: 1 });
for (let step = 0; step < FAST_RAIL_ANIM_FRACTIONS.length; step++) {
  const pos = FAST_RAIL_ANIM_FRACTIONS[step];
  const tile = renderFastRailTile(hud, { ctx }, design, railData, { ballPos: pos, night: false, userLevel: INK_MAX });
  await sendImage(tile.id, tile.name, tile.data);
  await capture(`rail-${step + 1}`);
}
// Restore base rail before measurements
await sendImage(5, 'hud-rail', fastBase.images['hud-rail'].data);

async function applyFastDiff(before, next) {
  const diff = diffFastHudFrames(before, next);
  const ops = [];
  for (const t of diff.texts) ops.push(await sendText(t.id, t.name, t.content, t.textColor));
  for (const img of diff.images) ops.push(await sendImage(img.id, img.name, img.data));
  return ops;
}

async function measureFastFirstPaint() {
  const samples = [];
  for (let r = 0; r < repeat; r++) {
    const t0 = performance.now();
    const frame = drawFast({});
    const drawMs = performance.now() - t0;
    const page = fastHudPageSpec(frame.texts, INK_MAX);
    await mountPage(page);
    const ops = [];
    for (const spec of FAST_HUD_IMAGES) ops.push(await sendImage(spec.id, spec.name, frame.images[spec.name].data));
    samples.push({
      ms: performance.now() - t0, drawMs,
      calls: ops.length, imageCalls: ops.length, textCalls: 0,
      contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
      jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
    });
  }
  return summarize(samples);
}

async function measureFastUpdate(nextScenario) {
  const samples = [];
  let currentFrame = drawFast({});
  await applyFastDiff(undefined, currentFrame);
  for (let r = 0; r < repeat; r++) {
    // Reset to base
    await applyFastDiff(currentFrame, fastBase);
    currentFrame = fastBase;
    const t0 = performance.now();
    const next = drawFast(nextScenario);
    const drawMs = performance.now() - t0;
    const ops = await applyFastDiff(fastBase, next);
    currentFrame = next;
    samples.push({
      ms: performance.now() - t0, drawMs,
      calls: ops.length,
      imageCalls: ops.filter(o => o.kind === 'image').length,
      textCalls: ops.filter(o => o.kind === 'text').length,
      contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
      jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
    });
  }
  await applyFastDiff(currentFrame, fastBase);
  return summarize(samples);
}

async function measureFastRailAnimated() {
  const samples = [];
  const { data } = makeData({ ball: 1 });
  for (let r = 0; r < repeat; r++) {
    await sendImage(5, 'hud-rail', fastBase.images['hud-rail'].data);
    const t0 = performance.now();
    let drawMs = 0;
    const ops = [];
    let prevStart = t0 - FAST_RAIL_FRAME_MS;
    for (const frac of FAST_RAIL_ANIM_FRACTIONS) {
      const waitMs = prevStart + FAST_RAIL_FRAME_MS - performance.now();
      if (waitMs > 0) await wait(waitMs);
      prevStart = performance.now();
      const d0 = performance.now();
      const tile = renderFastRailTile(hud, { ctx }, design, data, { ballPos: frac, night: false, userLevel: INK_MAX });
      drawMs += performance.now() - d0;
      ops.push(await sendImage(tile.id, tile.name, tile.data));
    }
    samples.push({
      ms: performance.now() - t0, drawMs,
      calls: ops.length, imageCalls: ops.length, textCalls: 0,
      contentBytes: ops.reduce((a, b) => a + b.contentBytes, 0),
      jsonBytes: ops.reduce((a, b) => a + b.jsonBytes, 0),
    });
  }
  await sendImage(5, 'hud-rail', fastBase.images['hud-rail'].data);
  return summarize(samples);
}

const fastMetrics = {
  firstPaint: await measureFastFirstPaint(),
  clockTick: await measureFastUpdate({ minuteDelta: 1 }),
  priceUpdate: await measureFastUpdate({ priceBump: true }),
  listUpdate: await measureFastUpdate({ newMsg: true }),
  railMoveSingle: await measureFastUpdate({ ball: 1 }),
  railMoveAnimated4fps: await measureFastRailAnimated(),
};

await post('/results', JSON.stringify({
  repeat,
  railFrameMs: FAST_RAIL_FRAME_MS,
  railSteps: FAST_RAIL_ANIM_FRACTIONS.length,
  containers: { images: FAST_HUD_IMAGES, texts: FAST_HUD_TEXTS, keepClear: FAST_HUD_KEEP_CLEAR },
  legacy: legacyMetrics,
  fast: fastMetrics,
}));
document.getElementById('status').textContent = 'HUD retile trial completed.';
