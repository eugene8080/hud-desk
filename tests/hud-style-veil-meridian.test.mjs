// Veil Meridian HUD style (track 2, concept 03; app/src/hud-home/styles/veil-meridian.ts):
// standalone renderer contract, Demo invented securities, full lists & long-text clipping,
// keep-clear centre and clear-glass share, CJK pixel fallback with emoji dropped, missing-data
// dimming, complication swaps, and curved meridian pearl rail. Invented data only (public repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { loadI18n } from './load-i18n.mjs';
import { appLoader } from './app-loader.mjs';
import { assertTextContrast } from './hud-contrast.mjs';
import * as pure from '../app/src/hud-home/hud-pure.mjs';

const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function load(path, imports = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(transpile(path), {
    exports, Intl, Date, TextEncoder, setTimeout, clearTimeout, URLSearchParams, ...globals,
    require: name => {
      if (!(name in imports)) throw new Error(`${path} requires ${name}`);
      return imports[name];
    },
  });
  return exports;
}

// Modules through the shared loader (tests/app-loader.mjs): every import resolved, every registered style included.
const appLoad = appLoader();
const i18n = appLoad('i18n.ts');
const textMod = appLoad('text.ts');
const glyphs = appLoad('fonts/glyphs.ts');
const prop = appLoad('fonts/proportional.ts');
const fine = appLoad('fine-text.ts');
const metrics = appLoad('hud-home/vector-metrics.ts');
const fonts = appLoad('hud-home/hud-fonts.ts');
const exchanges = appLoad('hud-home/exchanges.ts');
const catalog = appLoad('hud-home/hud-catalog.ts');
const dataMod = appLoad('hud-home/hud-data.ts');
const render = appLoad('hud-home/hud-render.ts');
const feed = appLoad('hud-home/hud-feed.ts');
const designMod = appLoad('hud-home/hud-design.ts');
const vectorLedger = appLoad('hud-home/styles/vector-ledger.ts');
const stylesIdx = appLoad('hud-home/styles/index.ts');
const home = appLoad('hud-home/hud-home.ts');
const veilFont = appLoad('hud-home/styles/veil-meridian/font.ts');
const veil = appLoad('hud-home/styles/veil-meridian.ts');

const W = 576;
const H = 288;
const NOW = Date.parse('2026-12-11T13:32:00Z'); // 14:32 UTC+1, NYSE opens in 58M
const OFFSET_MIN = 60;
const MODULES = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];

const hits = (a, b, gap = 0) => a[0] < b[2] + gap && a[2] + gap > b[0] && a[1] < b[3] + gap && a[3] + gap > b[1];
const plain = v => JSON.parse(JSON.stringify(v));

function makeHud() {
  const hud = pure.createHud(fonts.hudPixelFontsFor(['terminus'], true), fonts.hudVectorFonts());
  dataMod.useRealMarketHours(hud);
  return hud;
}

function buildFrame(hud, design, data, opts = {}) {
  const bridge = opts.bridge ?? true;
  const demo = opts.demo ?? true;
  const drawn = dataMod.drawnDesign(design, data, hud, bridge);
  return render.styleFrame(hud, drawn, data, { bridge, demo, now: opts.now ?? NOW });
}

function demoDataFor(hud, design, over = {}) {
  const textFilter = fonts.hudTextFilter(Object.values(hud.FONTS));
  const demoIn = home.hudDemoInputs(NOW, dataMod.designMarkets(design));
  const d = dataMod.hudData(design, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: MODULES,
    ball: 0,
    active: 0,
    textFilter,
    ...demoIn,
    ...over,
  });
  if (!over.skipNamedCoding) {
    d.coding = over.coding ?? [
      { state: 'waiting', ws: 'hud-home', text: 'Approve' },
      { state: 'done', ws: 'markets', text: 'Tests pass' },
    ];
  }
  return d;
}

function runStyle(style, frame) {
  const canvas = render.softCanvas(W, H);
  canvas.ctx.fillStyle = '#000';
  canvas.ctx.fillRect(0, 0, W, H);
  const report = style.draw(canvas.ctx, frame);
  const img = canvas.ctx.getImageData(0, 0, W, H);
  style.post(img.data, W, H, frame);
  const panel = render.panelPixels(img.data, frame.design, 15);
  return { canvas, report, rgba: img.data, panel };
}

test('Veil Meridian implements HudStyle contract and passes design validation', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  assert.equal(style.id, 'veil-meridian');
  assert.equal(style.name, 'Veil Meridian');
  assert.equal(style.track, 2);
  assert.equal(style.resetLabel, 'Veil Meridian');
  assert.equal(typeof style.draw, 'function');
  assert.equal(typeof style.post, 'function');

  // Every slot validates cleanly under the design-v2 validator.
  const notes = [];
  const validated = hud.validateDesign(style.design, notes);
  assert.deepEqual(notes, []);
  assert.equal(validated.slots.length, style.design.slots.length);
  for (const s of style.design.slots) {
    assert.ok(hud.KINDS[s.kind], `valid kind ${s.kind}`);
    assert.ok(hud.FIELD[s.field], `valid field ${s.field}`);
  }

  // Drawing through hud-render's renderStyleFrame produces 4 valid 288x144 tiles with zero warnings.
  const demoDes = home.demoDesign(validated);
  const d = demoDataFor(hud, demoDes);
  const tiled = render.renderStyleFrame(style, hud, render.softCanvas(W, H), demoDes, d, { bridge: true, demo: true, userLevel: 15, now: () => NOW });
  assert.deepEqual(plain(tiled.report.warnings), []);
  assert.equal(tiled.report.slots.length, validated.slots.filter(s => s.show).length);
  assert.equal(tiled.tiles.length, 4);
  for (const tile of tiled.tiles) assert.equal(tile.length, 288 * 144);
});

test('Demo mode uses only invented securities (no real tickers or indices)', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  const d = demoDataFor(hud, demoDes);
  const frame = buildFrame(hud, demoDes, d, { demo: true });
  const { report } = runStyle(style, frame);
  assert.deepEqual(plain(report.warnings), []);

  const allText = report.texts.map(t => t.text).join(' | ');
  for (const invented of ['DEMO500', 'DEMOTECH', 'FBKM US']) {
    assert.ok(allText.includes(invented), `Demo render includes ${invented}: ${allText}`);
  }
  for (const real of ['SPX', 'NDX', 'NVDA', 'AAPL', 'MSFT', 'TSLA', '0700']) {
    assert.equal(allText.includes(real), false, `Demo render must not contain real symbol ${real}: ${allText}`);
  }
});

test('full lists and long text stay inside 576x288 with zero warnings', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  const d = demoDataFor(hud, demoDes, {
    agenda: [
      { title: 'Quarterly Architecture And Optical Calibration Review Extended Session', startAt: NOW + 24 * 60_000, endAt: NOW + 84 * 60_000 },
    ],
    messages: [
      { from: 'Alexandria', text: 'Following up on the very long presentation deck for tomorrow morning review' },
      { from: 'Priya', text: 'Updated every single appendix slide and attached benchmark numbers' },
      { from: 'Operations', text: 'Build pipeline 418 finished cleanly across all regional targets' },
      { from: 'Extra', text: 'Fourth item should not overflow the 3-line list' },
    ],
    coding: [
      { state: 'waiting', ws: 'hud-style-veil-meridian-long-branch', text: 'Approve long multi-module refactor before merge' },
      { state: 'done', ws: 'markets-analytics-pipeline', text: 'All 1800 integration tests passed cleanly' },
      { state: 'done', ws: 'extra-workspace', text: 'Third item should not overflow the 2-line list' },
    ],
  });
  const frame = buildFrame(hud, demoDes, d);
  const { report } = runStyle(style, frame);
  assert.deepEqual(plain(report.warnings), []);
  for (const t of report.texts) {
    assert.ok(t.x0 >= 0 && t.y0 >= 0 && t.x1 <= W && t.y1 <= H, `text box inside canvas: ${JSON.stringify(t)}`);
  }
  for (const s of report.slots) {
    assert.ok(s.box[0] >= -0.5 && s.box[1] >= -0.5 && s.box[2] <= W + 0.5 && s.box[3] <= H + 0.5, `slot inside canvas: ${JSON.stringify(s)}`);
  }
});

test('centre keep-clear box is 100% clear and overall clear-glass share matches Veil Meridian target', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  const d = demoDataFor(hud, demoDes);
  const frame = buildFrame(hud, demoDes, d);
  const { report, panel } = runStyle(style, frame);

  const kc = frame.design.global.keepClear;
  const kx0 = Math.floor(W / 2 - kc.w / 2);
  const kx1 = Math.ceil(W / 2 + kc.w / 2);
  const ky0 = Math.floor(H / 2 - kc.h / 2);
  const ky1 = Math.ceil(H / 2 + kc.h / 2);
  const keepBox = [kx0, ky0, kx1, ky1];

  // No slot or text enters the 180x110 centre box.
  for (const s of report.slots) assert.equal(hits(s.box, keepBox), false, `slot ${s.id} enters keep-clear`);
  for (const t of report.texts) assert.equal(hits([t.x0, t.y0, t.x1, t.y1], keepBox), false, `text "${t.text}" enters keep-clear`);

  // Zero lit pixels inside 180x110 centre box after draw + post mist/bloom.
  let kcLit = 0;
  let clearTotal = 0;
  let mistTotal = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = panel[y * W + x];
      if (p === 0) clearTotal++;
      else if (p <= 4 * 17) mistTotal++;
      if (x >= kx0 && x < kx1 && y >= ky0 && y < ky1 && p > 0) kcLit++;
    }
  }
  assert.equal(kcLit, 0, 'centre keep-clear box must have zero lit pixels');
  const clearPct = (clearTotal / (W * H)) * 100;
  assert.ok(clearPct >= 84 && clearPct <= 98, `clear share ${clearPct.toFixed(1)}% with 8x8 Bayer pattern washes`);
  assert.ok(mistTotal > 2500, `8x8 Bayer crescent pattern wash should be drawn (${mistTotal} px)`);
});

test('CJK text uses bundled CJK fallback with zero boxes and emoji are dropped', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  // Deliberately omit textFilter to prove veil-meridian itself drops unsupported emoji safely.
  const d = demoDataFor(hud, demoDes, {
    textFilter: t => t,
    messages: [
      { from: '陳', text: '明天開會見 😀👍' },
      { from: '田中', text: '資料を確認しました ✅' },
      { from: '김', text: '회의 준비 완료 🚀' },
    ],
    coding: [
      { state: 'waiting', ws: 'hud-home', text: '確認お願いします 🔥' },
      { state: 'done', ws: 'markets', text: '測試通過 🎉' },
    ],
  });
  const frame = buildFrame(hud, demoDes, d);

  // Track fillRect calls to confirm real CJK glyph pixels are rasterized (not empty and not missing-glyph outline boxes).
  const baseCanvas = render.softCanvas(W, H);
  const rects = [];
  const ctx = new Proxy(baseCanvas.ctx, {
    get(target, prop) {
      if (prop === 'fillRect') {
        return (...args) => {
          rects.push(args);
          return target.fillRect(...args);
        };
      }
      return target[prop];
    },
  });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const report = style.draw(ctx, frame);
  assert.deepEqual(plain(report.warnings), []);

  const drawnText = report.texts.map(t => t.text).join(' ');
  assert.ok(drawnText.includes('明天開會見'), `Chinese drawn: ${drawnText}`);
  assert.ok(drawnText.includes('資料'), `Japanese drawn: ${drawnText}`);
  assert.ok(drawnText.includes('회의'), `Korean drawn: ${drawnText}`);
  for (const emoji of ['😀', '👍', '✅', '🚀', '🔥', '🎉']) {
    assert.equal(drawnText.includes(emoji), false, `emoji ${emoji} must be dropped`);
  }
  // CJK pixel glyphs emit many 1px-high horizontal bitmap runs via fillRect.
  const cjkRuns = rects.filter(([, , , h]) => h === 1);
  assert.ok(cjkRuns.length > 80, `expected bundled CJK bitmap runs, got ${cjkRuns.length}`);
});

test('missing data and offline bridge dim slots without throwing', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const emptyData = dataMod.hudData(style.design, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: MODULES,
    ball: 0,
    active: 0,
  });
  const frame = buildFrame(hud, style.design, emptyData, { bridge: false, demo: false });
  // Bridge-only slots (usage, msgs, mtg) and unpriced market slots must be dimmed.
  for (const id of ['u1', 'msgs', 'mtg1', 'ix1', 'tk1']) {
    const baseB = style.design.slots.find(s => s.id === id).brightness;
    const drawnB = frame.design.slots.find(s => s.id === id).brightness;
    assert.ok(drawnB < baseB, `${id} dimmed when data missing (${drawnB} < ${baseB})`);
  }
  const { report } = runStyle(style, frame);
  assert.deepEqual(plain(report.warnings), []);
  assert.ok(report.texts.some(t => t.text.includes('--')), 'missing slots render dim -- placeholder');
});

test('standard complication swaps, rail positions and determinism all hold', () => {
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const overrides = catalog.parseOverrides(JSON.stringify({
    wx3: { field: 'battery.glasses', params: {} },
    u3: { field: 'index.move', params: { index: 'SPX' } },
    u5: { field: 'battery.phone', params: {} },
    mkt: { field: 'market.open', params: { exchange: 'TSE' } },
    msgs: { field: 'feed.agenda', params: {} },
  }), style.design, hud);
  const swapped = home.demoDesign(catalog.applyOverrides(style.design, overrides));
  const d = demoDataFor(hud, swapped, { skipNamedCoding: true });

  // Test every rail ball position along the curved meridian arc.
  for (let ball = 0; ball < MODULES.length; ball++) {
    const frame = buildFrame(hud, swapped, { ...d, ball });
    const { report } = runStyle(style, frame);
    assert.deepEqual(plain(report.warnings), [], `ball=${ball} has zero warnings`);
  }

  // Deterministic output: identical frames produce identical RGBA pixels.
  const f1 = buildFrame(hud, swapped, d);
  const f2 = buildFrame(hud, swapped, d);
  const r1 = runStyle(style, f1);
  const r2 = runStyle(style, f2);
  assert.equal(Buffer.compare(Buffer.from(r1.rgba), Buffer.from(r2.rgba)), 0);
});

test('crescent washes, clock glow and bottom orb all fade via fine-text.ts 8x8 Bayer pattern at fixed L3 ink', () => {
  // 1. Fixed low ink levels & stepped fill fractions for all three glows
  assert.equal(veil.CRESCENT_WASH_INK, 3, 'crescent washes use fixed L3 ink');
  assert.equal(veil.CLOCK_BLOOM_PEAK, 3, 'clock glow uses fixed L3 ink');
  assert.ok(veil.ORB_GLOW_INK >= 1 && veil.ORB_GLOW_INK <= veil.CLOCK_BLOOM_PEAK, `orb glow ink L${veil.ORB_GLOW_INK} <= clock bloom L${veil.CLOCK_BLOOM_PEAK}`);
  assert.ok(veil.ORB_GLOW_RADIUS <= 5, `orb glow radius ${veil.ORB_GLOW_RADIUS} <= 5 px`);

  assert.deepEqual(
    [0.8, 0.6, 0.45, 0.3, 0.18, 0.1, 0.05, 0.01].map(n => veil.crescentWashFillSixteenths(n)),
    [8, 5, 4, 2.5, 2, 1, 0.5, 0],
    'crescent pattern fill fraction steps down monotonically to 0',
  );
  assert.deepEqual(
    [0.4, 0.28, 0.2, 0.12, 0.06, 0.02].map(v => veil.clockGlowFillSixteenths(v)),
    [8, 5, 4, 2, 1, 0],
    'clock glow pattern fill fraction steps down monotonically to 0',
  );
  const orbSteps = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map(d => veil.orbGlowFillSixteenths(d));
  assert.deepEqual(orbSteps, [8, 5, 4, 2, 1, 0], 'orb pattern fill fraction steps down 1/2 -> 5/16 -> 1/4 -> 1/8 -> 1/16 -> 0');

  // Crescent envelope decays monotonically from left/right arcs to 0
  for (const [name, xs, side] of [
    ['left crescent envelope', Array.from({ length: 157 }, (_, i) => 29 + i), 'left'],
    ['right crescent envelope', Array.from({ length: 158 }, (_, i) => 547 - i), 'right'],
  ]) {
    const env = xs.map(x => veil.crescentWashEnvelope(x, 144, side));
    assert.ok(env[0] > 0.9, `${name} starts near 1.0, got ${env[0].toFixed(2)}`);
    assert.equal(env[env.length - 1], 0, `${name} fades completely to 0`);
    for (let i = 1; i < env.length; i++) assert.ok(env[i] <= env[i - 1] + 1e-9, `${name} monotonic at ${i}`);
  }

  // 2. Actual 16-level quantized post() pixels on a clean canvas + synthetic L15 clock strokes
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  const d = demoDataFor(hud, demoDes);
  const frame = buildFrame(hud, demoDes, d);
  const blank = new Uint8ClampedArray(W * H * 4);
  for (let i = 3; i < blank.length; i += 4) blank[i] = 255;
  // Synthetic L15 clock strokes around (288, 21) so clock Bayer bloom can be audited independently
  for (let y = 16; y <= 26; y++) for (const sx of [272, 282, 292, 302]) {
    for (let dx = 0; dx < 2; dx++) {
      const idx = (y * W + sx + dx) * 4;
      blank[idx] = 0x4d; blank[idx + 1] = 0xff; blank[idx + 2] = 0x7a;
    }
  }
  style.post(blank, W, H, frame);
  const panel = render.panelPixels(blank, frame.design, 15);
  const lvlAt = (x, y) => Math.round(panel[y * W + x] / 17);

  // Left crescent Bayer pattern audit: ONLY ONE fixed low ink level (L3), and 8x8 block fill fraction falls inward
  const washLevels = new Set();
  const blockFracs = [];
  for (let x = 32; x <= 168; x += 16) {
    let lit = 0;
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
      const l = lvlAt(x + dx, 140 + dy);
      if (l > 0) { washLevels.add(l); lit++; }
    }
    blockFracs.push(lit / 64);
  }
  assert.deepEqual([...washLevels], [veil.CRESCENT_WASH_INK], `crescent wash lights pixels at ONE fixed ink L${veil.CRESCENT_WASH_INK}`);
  assert.ok(blockFracs[0] >= 0.3 && blockFracs[blockFracs.length - 1] === 0, `crescent fill falls to 0 (${blockFracs.map(v => v.toFixed(2)).join(' -> ')})`);
  for (let i = 1; i < blockFracs.length; i++) {
    assert.ok(blockFracs[i] <= blockFracs[i - 1] + 0.05, `crescent fill fraction falls inward at block ${i}`);
  }

  // Clock glow Bayer pattern audit: ONLY ONE fixed low ink level (L3) outside strokes, stays tight <= 5 px
  const clockGlowLevels = new Set();
  let maxClockDist = 0;
  for (let y = 8; y <= 34; y++) for (let x = 260; x <= 316; x++) {
    const l = lvlAt(x, y);
    if (l === 0 || l >= 14) continue;
    clockGlowLevels.add(l);
    let minD = 999;
    for (const sx of [272, 282, 292, 302]) {
      const dx = x < sx ? sx - x : x > sx + 1 ? x - (sx + 1) : 0;
      const dy = y < 16 ? 16 - y : y > 26 ? y - 26 : 0;
      minD = Math.min(minD, Math.hypot(dx, dy));
    }
    if (minD > maxClockDist) maxClockDist = minD;
  }
  assert.deepEqual([...clockGlowLevels], [veil.CLOCK_BLOOM_PEAK], `clock glow lights pixels at ONE fixed ink L${veil.CLOCK_BLOOM_PEAK}`);
  assert.ok(maxClockDist <= 5.0, `clock Bayer glow stays within <= 5 px of strokes, got ${maxClockDist.toFixed(1)} px`);

  // Bottom orb quantized pattern audit: one fixed low ink level (L3), gone past 5 px from pearl edge, fill fraction falls with distance.
  const railSlot = frame.design.slots.find(s => s.kind === 'modules');
  const sp = (railSlot.w ?? 184) / MODULES.length;
  const bx = railSlot.x - (railSlot.w ?? 184) / 2 + sp * 0.5;
  const by = veil.bottomArcY(bx);
  const orbLevels = new Set();
  let maxOrbEdgeDist = 0;
  let innerLit = 0, innerTot = 0, outerLit = 0, outerTot = 0;
  for (let y = Math.floor(by - 18); y <= Math.min(H - 1, Math.ceil(by + 18)); y++) {
    for (let x = Math.floor(bx - 18); x <= Math.ceil(bx + 18); x++) {
      const edgeDist = Math.hypot(x - bx, y - by) - veil.ORB_CORE_RADIUS;
      const l = lvlAt(x, y);
      if (l > 0) {
        orbLevels.add(l);
        if (edgeDist > maxOrbEdgeDist) maxOrbEdgeDist = edgeDist;
      }
      if (edgeDist > 0 && edgeDist <= 2) { innerTot++; if (l > 0) innerLit++; }
      else if (edgeDist > 2 && edgeDist <= 5) { outerTot++; if (l > 0) outerLit++; }
    }
  }
  assert.deepEqual([...orbLevels], [veil.ORB_GLOW_INK], `orb glow lights pixels at ONE fixed low ink level L${veil.ORB_GLOW_INK}`);
  assert.ok(maxOrbEdgeDist <= veil.ORB_GLOW_RADIUS + 1e-6, `orb glow gone past ${veil.ORB_GLOW_RADIUS} px (max=${maxOrbEdgeDist.toFixed(2)})`);
  const innerFrac = innerLit / Math.max(1, innerTot);
  const outerFrac = outerLit / Math.max(1, outerTot);
  assert.ok(innerFrac > outerFrac && outerFrac > 0, `orb pattern fill fraction falls with distance (${innerFrac.toFixed(2)} -> ${outerFrac.toFixed(2)})`);
});

test('compact scale matches Vector Ledger / Rain Archive reference range and keeps small text (<5.8 px) unwarped', () => {
  const slots = new Map(veil.VEIL_MERIDIAN_SLOTS.map(s => [s.id, s]));
  const capOf = id => slots.get(id).cap;

  assert.ok(capOf('time') >= 12 && capOf('time') <= 16, `clock cap ${capOf('time')} within 12-16 px`);
  for (const id of ['date', 'wx1', 'wx2', 'wx3', 'mtg1', 'mtg2']) {
    assert.ok(capOf(id) >= 4.5 && capOf(id) <= 5.8, `${id} cap ${capOf(id)} within 4.5-5.8 px`);
  }
  for (const id of ['u1', 'u2', 'u3', 'u4', 'u5', 'ix1', 'ix2', 'tk1', 'tk2', 'msgs', 'code']) {
    assert.ok(capOf(id) >= 4.5 && capOf(id) <= 5.2, `${id} cap ${capOf(id)} within 4.5-5.2 px`);
    assert.equal(veil.crescentSlope(102, 'left', 'full', capOf(id)), 0, `small text ${id} (${capOf(id)} px) stays unwarped`);
  }
  assert.ok(capOf('mkt') >= 4.5 && capOf('mkt') <= 6.0, `exchange cap ${capOf('mkt')} within 4.5-6.0 px`);
  assert.ok(capOf('modules') >= 5.0 && capOf('modules') <= 6.2, `rail cap ${capOf('modules')} within 5.0-6.2 px`);
  assert.ok(slots.get('modules').w <= 200, `rail span ${slots.get('modules').w} <= 200 px`);
  const kc = veil.VEIL_MERIDIAN_DESIGN.global.keepClear;
  assert.ok(kc.w >= 180 && kc.h >= 110, `keepClear ${kc.w}x${kc.h} >= 180x110`);
});

test('every text run sits on pure L0 black (2 px halo) with crisp contrast across Off, Subtle and Full modes', () => {
  const realLoad = appLoader({ globals: { document: { createElement: () => createCanvas(1, 1) } } });
  const rFonts = realLoad('hud-home/hud-fonts.ts');
  const rData = realLoad('hud-home/hud-data.ts');
  const rRender = realLoad('hud-home/hud-render.ts');
  const rHome = realLoad('hud-home/hud-home.ts');
  const rVeil = realLoad('hud-home/styles/veil-meridian.ts');

  const hud = rRender.hudRenderer({ global: { font: 'blexmono', labelFont: 'blexmono' }, slots: [] });
  for (const id of ['robotomono', 'blexmono', 'chakra']) {
    const p = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    assert.ok(GlobalFonts.registerFromPath(p, hud.VFONTS[id].family), `load ${id}`);
  }
  const style = rVeil.veilMeridian(hud);
  const demoDes = rHome.demoDesign(style.design);
  const textFilter = rFonts.hudTextFilter(Object.values(hud.FONTS));
  const d = rData.hudData(demoDes, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: MODULES,
    ball: 0,
    active: 0,
    textFilter,
    ...rHome.hudDemoInputs(NOW, rData.designMarkets(demoDes)),
  });
  d.coding = [
    { state: 'waiting', ws: 'hud-home', text: 'Approve plan' },
    { state: 'done', ws: 'markets', text: 'Tests pass' },
  ];

  const tilesToScreen = tiles => {
    const px = new Uint8Array(W * H);
    const origins = [[0, 0], [288, 0], [0, 144], [288, 144]];
    for (let t = 0; t < 4; t++) {
      const [ox, oy] = origins[t];
      for (let y = 0; y < 144; y++) {
        for (let x = 0; x < 288; x++) px[(oy + y) * W + (ox + x)] = tiles[t][y * 288 + x];
      }
    }
    return px;
  };

  for (const [label, data, perspective] of [
    ['Veil Meridian Demo (full)', d, 'full'],
    ['Veil Meridian Demo (subtle)', d, 'subtle'],
    ['Veil Meridian Demo (off)', d, 'off'],
    ['Veil Meridian no meetings (full)', { ...d, meetings: [] }, 'full'],
  ]) {
    const canvas = createCanvas(W, H);
    const frame = rRender.renderStyleFrame(style, hud, { ctx: canvas.getContext('2d') }, demoDes, data, {
      bridge: true,
      demo: true,
      perspective,
      userLevel: 15,
      now: () => NOW,
    });
    assert.deepEqual(plain(frame.report.warnings), [], `${label} warnings`);
    assert.equal(frame.report.texts.filter(t => t.clipped).length, 0, `${label} zero clipped Demo text`);
    const pixels = tilesToScreen(frame.tiles);
    // Single-pass Blex Mono 400 (Rain Archive recipe) sits on pure L0 black (<= L1 halo) with zero wash behind text.
    assertTextContrast(pixels, frame.report, { width: W, height: H, minContrast: 8, maxFill: 1, label });
  }
});
