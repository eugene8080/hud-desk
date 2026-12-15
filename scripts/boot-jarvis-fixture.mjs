// Browser fixture served to the official Even Hub G2 Simulator 0.9.5 by scripts/proto-boot-jarvis.mjs.
// Exercises the exact startup path:
//   1. Captures pre-startup glasses state (before createStartUpPageContainer) to confirm no host "Starting HUD Desk"
//      text is drawn by our app;
//   2. Mounts the unchanged 2-container native CreateStartUpPageContainer bootstrap;
//   3. Rebuilds once into the 3-container boot animation page (144x96 boot-jarvis + "Starting HUD Desk" + "Connecting...")
//      and captures Day F0..F13, Night, Dim-14 crisp, and immediate handoff to Vector Ledger HUD;
//   4. Measures start-to-first-screen times in the official simulator with Opening animation OFF vs ON across
//      simulated network latencies, verifying maxConcurrent = 1 and zero post-handoff writes.
import {
  CreateStartUpPageContainer, ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult,
  RebuildPageContainer, TextContainerProperty, waitForEvenAppBridge,
} from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import {
  BOOT_BODY, BOOT_FRAME_MS, BOOT_HANDOFF_MS, BOOT_HEAD, BOOT_IMAGE, BOOT_OPENING_FRAMES, BOOT_VISIBLE_MS,
  bootAnimationPageSpec, createBootJarvisRunner, renderBootJarvisFrame,
} from '../app/src/boot-jarvis.ts';
import { FINE_TILES, INK_MAX, inkByte, nativeTextColor, SCREEN } from '../app/src/fine-text.ts';
import { emptyMirror, mirrorBridge } from '../app/src/glasses-mirror.ts';
import { createGlassesTransport } from '../app/src/glasses-transport.ts';
import { hudData } from '../app/src/hud-home/hud-data.ts';
import { loadHudFonts } from '../app/src/hud-home/hud-fonts-load.ts';
import { demoDesign, hudDemoInputs } from '../app/src/hud-home/hud-home.ts';
import { hudRenderer, renderStyleFrame } from '../app/src/hud-home/hud-render.ts';
import { vectorLedger } from '../app/src/hud-home/styles/vector-ledger.ts';
import { checkPage } from '../app/src/page-limits.ts';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const assert = (value, message) => { if (!value) throw new Error(message); };
const median = arr => {
  const s = [...arr].sort((a, b) => a - b);
  return Number(s[Math.floor(s.length / 2)].toFixed(2));
};

async function post(path, body) {
  const response = await fetch(path, { method: 'POST', body });
  if (!response.ok) throw new Error(`${path}: ${await response.text()}`);
}

async function capture(name) {
  await wait(80);
  await post(`/capture?name=${name}`);
}

const rawBridge = await waitForEvenAppBridge();
const mirror = emptyMirror();
let inFlight = 0;
let maxConcurrent = 0;
let imageDelayMs = 0;
const instrumented = {
  ...rawBridge,
  createStartUpPageContainer: async p => { inFlight++; maxConcurrent = Math.max(maxConcurrent, inFlight); try { return await rawBridge.createStartUpPageContainer(p); } finally { inFlight--; } },
  rebuildPageContainer: async p => { inFlight++; maxConcurrent = Math.max(maxConcurrent, inFlight); try { return await rawBridge.rebuildPageContainer(p); } finally { inFlight--; } },
  shutDownPageContainer: async m => rawBridge.shutDownPageContainer(m),
  updateImageRawData: async d => {
    inFlight++;
    maxConcurrent = Math.max(maxConcurrent, inFlight);
    try {
      if (imageDelayMs) await wait(imageDelayMs);
      return await rawBridge.updateImageRawData(d);
    } finally { inFlight--; }
  },
  getDeviceInfo: async () => rawBridge.getDeviceInfo?.(),
};
const bridge = mirrorBridge(instrumented, mirror, () => {});
const transport = createGlassesTransport(bridge, mirror);

// Prepare Vector Ledger Demo HUD first screen
const vlBootstrap = hudRenderer(vectorLedger({ validateDesign: d => d, FONTS: {}, VFONTS: {} }).design);
const vlStyle = vectorLedger(vlBootstrap);
const vlDesign = demoDesign(vlStyle.design);
const vlHud = hudRenderer(vlDesign);
const canvas = document.createElement('canvas');
canvas.width = SCREEN.width;
canvas.height = SCREEN.height;
const ctx = canvas.getContext('2d', { willReadFrequently: true });
await loadHudFonts();
await document.fonts.ready;
await wait(80);
const baseNow = Date.UTC(2026, 11, 11, 13, 32);
const vlTiles = renderStyleFrame(
  vlStyle, vlHud, { ctx }, vlDesign,
  hudData(vlDesign, { ...hudDemoInputs(baseNow), now: baseNow, offsetMinutes: 60, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], active: 0, ball: 0 }),
  { bridge: true, demo: true, night: false, userLevel: INK_MAX, now: () => baseNow },
).tiles;

const fineTileSpecs = FINE_TILES.map((tile, i) => ({ ...tile, containerID: 2 + i, containerName: `fine-${i}`, zOrderIndex: 1 + i }));
const hudPage = {
  containerTotalNum: 5,
  textObject: [new TextContainerProperty({ containerID: 1, containerName: 'fine-input', xPosition: 0, yPosition: 0, width: SCREEN.width, height: SCREEN.height, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 })],
  imageObject: fineTileSpecs.map(t => new ImageContainerProperty(t)),
};

// 1. Capture pre-startup glasses state (before our app calls createStartUpPageContainer)
await capture('pre-startup');

// 2. Unchanged 2-container native CreateStartUpPageContainer bootstrap
const bootstrapPage = {
  containerTotalNum: 2,
  textObject: [
    new TextContainerProperty({ containerID: 1, containerName: 'head', xPosition: 0, yPosition: 0, width: 576, height: 36, content: 'HUD Desk 1.0.345', isEventCapture: 0 }),
    new TextContainerProperty({ containerID: 2, containerName: 'body', xPosition: 0, yPosition: 40, width: 576, height: 248, content: 'Loading sessions…', isEventCapture: 1 }),
  ],
};
const startRes = await transport.createStartUpPageContainer(new CreateStartUpPageContainer(bootstrapPage));
if (startRes !== 0) assert(await transport.rebuildPageContainer(new RebuildPageContainer(bootstrapPage)), `Bootstrap fallback failed (${startRes})`);
await capture('bootstrap');

function makeBootRebuild(inkLevel) {
  const spec = bootAnimationPageSpec('Starting HUD Desk', 'Connecting…');
  assert(checkPage(spec).length === 0, 'Boot page failed checkPage');
  const textColor = nativeTextColor(inkLevel);
  return new RebuildPageContainer({
    containerTotalNum: 3,
    textObject: [
      new TextContainerProperty({ ...BOOT_HEAD, content: 'Starting HUD Desk', isEventCapture: 0, paddingLength: 0, zOrderIndex: 1, textColor }),
      new TextContainerProperty({ ...BOOT_BODY, content: 'Connecting…', isEventCapture: 1, paddingLength: 0, zOrderIndex: 2, textColor }),
    ],
    imageObject: [
      new ImageContainerProperty({ ...BOOT_IMAGE, zOrderIndex: 0 }),
    ],
  });
}

// 3. DAY boot animation (F0..F13) + single-frame write timing
assert(await transport.rebuildPageContainer(makeBootRebuild(INK_MAX)), 'Boot Day rebuild rejected');
const dayPage = mirror.items;
const frameTimes = [];
for (let f = 0; f < BOOT_OPENING_FRAMES; f++) {
  const px = renderBootJarvisFrame(f, { inkLevel: INK_MAX, night: false });
  const t0 = performance.now();
  const res = await transport.updateImageRawData(new ImageRawDataUpdate({ containerID: BOOT_IMAGE.containerID, containerName: BOOT_IMAGE.containerName, imageData: px }), dayPage);
  frameTimes.push(performance.now() - t0);
  assert(res === ImageRawDataUpdateResult.success, `Day F${f} rejected (${res})`);
  await capture(`day-f${f}`);
}

// 4. NIGHT boot animation (crisp L12)
assert(await transport.rebuildPageContainer(makeBootRebuild(INK_MAX)), 'Boot Night rebuild rejected');
const nightPage = mirror.items;
for (const f of [0, 4, 6, 8, 12]) {
  const px = renderBootJarvisFrame(f, { inkLevel: INK_MAX, night: true });
  const res = await transport.updateImageRawData(new ImageRawDataUpdate({ containerID: BOOT_IMAGE.containerID, containerName: BOOT_IMAGE.containerName, imageData: px }), nightPage);
  assert(res === ImageRawDataUpdateResult.success, `Night F${f} rejected (${res})`);
  await capture(`night-f${f}`);
}

// 5. DIM-14 CRISP boot animation (solid L2, 0 L1 px)
assert(await transport.rebuildPageContainer(makeBootRebuild(1)), 'Boot Dim-14 rebuild rejected');
const dimPage = mirror.items;
let dim14L1 = 0, dim14L2 = 0;
for (const f of [0, 4, 6, 8, 12]) {
  const px = renderBootJarvisFrame(f, { inkLevel: 1, night: false });
  if (f === 6) {
    for (const b of px) {
      if (b === inkByte(1)) dim14L1++;
      else if (b === inkByte(2)) dim14L2++;
    }
  }
  const res = await transport.updateImageRawData(new ImageRawDataUpdate({ containerID: BOOT_IMAGE.containerID, containerName: BOOT_IMAGE.containerName, imageData: px }), dimPage);
  assert(res === ImageRawDataUpdateResult.success, `Dim-14 F${f} rejected (${res})`);
  await capture(`dim14-f${f}`);
}
assert(dim14L1 === 0 && dim14L2 > 50, `Dim-14 crisp guard: L1=${dim14L1}, L2=${dim14L2}`);

// 6. First real screen handoff (Vector Ledger HUD)
assert(await transport.rebuildPageContainer(new RebuildPageContainer(hudPage)), 'HUD rebuild rejected');
const hudMounted = mirror.items;
for (let i = 0; i < 4; i++) {
  const res = await transport.updateImageRawData(new ImageRawDataUpdate({ ...fineTileSpecs[i], imageData: vlTiles[i].slice() }), hudMounted);
  assert(res === ImageRawDataUpdateResult.success, `HUD tile ${i} rejected (${res})`);
}
await capture('first-screen');

// 7. Start-to-first-screen comparison with a fast bridge and injected BLE-scale image latency.
async function paintFirstScreen() {
  assert(await transport.rebuildPageContainer(new RebuildPageContainer(hudPage)), 'Bench HUD rebuild failed');
  const page = mirror.items;
  for (let i = 0; i < 4; i++) {
    const res = await transport.updateImageRawData(new ImageRawDataUpdate({ ...fineTileSpecs[i], imageData: vlTiles[i].slice() }), page);
    assert(res === ImageRawDataUpdateResult.success, `Bench HUD tile ${i} failed`);
  }
}

const bridgeMs = 50;
imageDelayMs = 120;
async function timeStartup(mode) {
  const began = performance.now();
  let bootMounted = null;
  let bootDone;
  let summary;
  let ready = Infinity;
  let firstAck = Infinity;
  const captures = [];
  const writes = [];
  const ensureBoot = () => bootDone ??= transport.rebuildPageContainer(new RebuildPageContainer(bootstrapPage))
    .then(ok => assert(ok, 'Bench bootstrap failed'));
  const runner = createBootJarvisRunner({
    ensureBootstrap: ensureBoot,
    async mountBootPage() {
      if (runner.isCancelled()) return false;
      const ok = await transport.rebuildPageContainer(makeBootRebuild(INK_MAX));
      if (ok) bootMounted = mirror.items;
      return ok;
    },
    isBootPageMounted: () => bootMounted !== null && mirror.items === bootMounted,
    renderFrame: f => renderBootJarvisFrame(f),
    async sendFrame(px) {
      const sent = performance.now();
      const result = await transport.updateImageRawData(new ImageRawDataUpdate({
        containerID: BOOT_IMAGE.containerID, containerName: BOOT_IMAGE.containerName, imageData: px,
      }), bootMounted);
      if (mode === 'bounded' && result === ImageRawDataUpdateResult.success && !runner.isCancelled()) {
        const ack = performance.now();
        firstAck = Math.min(firstAck, ack);
        // A late screenshot would see the next page's rebuild. Only capture while the boot scene has time to settle.
        const frame = writes.length;
        const captureFrame = ack + 100 < Math.min(ready + BOOT_HANDOFF_MS, firstAck + BOOT_VISIBLE_MS);
        writes.push({ ackMs: Math.round(ack - began), writeMs: ack - sent, captureFrame });
        if (captureFrame) captures.push(wait(32).then(() => post(`/capture?name=slow-f${frame}`)));
      }
      return result;
    },
    now: () => performance.now(),
    onStop: line => { summary = line; },
  });
  if (mode !== 'off') runner.start();
  await wait(bridgeMs);
  ready = performance.now();
  if (mode === 'early-cut') runner.stop('first-screen');
  if (mode === 'bounded') await runner.handoff();
  const handoffMs = Math.round(performance.now() - ready);
  await ensureBoot();
  await paintFirstScreen();
  const startupMs = Math.round(performance.now() - began);
  await runner.done();
  await Promise.all(captures);
  if (mode === 'bounded') await capture('slow-hud');
  return { mode, startupMs, handoffMs, frames: runner.framesAcknowledged(), writes, summary };
}
const timings = [];
for (const mode of ['off', 'early-cut', 'bounded']) timings.push(await timeStartup(mode));
assert(timings[1].frames === 0, 'Early cut should replace the boot page before any frame can be acknowledged');
assert(timings[2].frames >= 6, 'Bounded handoff must show multiple slow frames');
assert(timings[2].handoffMs <= 1400 && timings[2].startupMs - timings[0].startupMs <= 1500, 'Bounded startup over budget');
assert(maxConcurrent === 1, 'SDK writes overlapped');

document.getElementById('status').textContent = 'Done';
await post('/results', JSON.stringify({
  metrics: {
    simFrameMedianMs: median(frameTimes),
    dim14L1,
    dim14L2,
    maxConcurrent,
    bridgeMs,
    imageDelayMs,
    timings,
  },
}));
