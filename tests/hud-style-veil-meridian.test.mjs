// Veil Meridian HUD style (track 2, concept 03; app/src/hud-home/styles/veil-meridian.ts):
// standalone renderer contract, Demo invented securities, full lists & long-text clipping,
// keep-clear centre and clear-glass share, CJK pixel fallback with emoji dropped, missing-data
// dimming, complication swaps, and curved meridian pearl rail. Invented data only (public repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { appLoader } from './app-loader.mjs';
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
  assert.ok(clearPct >= 72 && clearPct <= 88, `clear share ${clearPct.toFixed(1)}% should stay near concept (~80%)`);
  assert.ok(mistTotal > 10000, `feathered L1-4 crescent mist should be drawn (${mistTotal} px)`);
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

test('veil washes and bottom rail glow peak around level 4-5, decay monotonically and use at least 4 distinct levels before 0', () => {
  // 1. Continuous analytical wash profiles (left crescent, right crescent, bottom rail glow)
  assert.ok(veil.CRESCENT_WASH_PEAK >= 3.5 && veil.CRESCENT_WASH_PEAK <= 5.5, `crescent peak ${veil.CRESCENT_WASH_PEAK}`);
  assert.ok(veil.RAIL_GLOW_PEAK >= 3.5 && veil.RAIL_GLOW_PEAK <= 5.5, `rail glow peak ${veil.RAIL_GLOW_PEAK}`);

  const checkProfile = (name, samples) => {
    assert.ok(samples[0] >= 3.5 && samples[0] <= 5.5, `${name} starts around L4-5, got ${samples[0].toFixed(2)}`);
    assert.equal(samples[samples.length - 1], 0, `${name} fades completely to 0`);
    const levels = new Set();
    for (let i = 0; i < samples.length; i++) {
      if (i > 0) assert.ok(samples[i] <= samples[i - 1] + 1e-9, `${name} monotonic at step ${i}: ${samples[i]} > ${samples[i - 1]}`);
      const q = Math.round(samples[i]);
      if (q > 0) levels.add(q);
    }
    assert.ok(levels.size >= 4, `${name} uses at least 4 distinct non-zero levels before 0, got [${[...levels].sort().join(', ')}]`);
  };

  // Left crescent inward from arc at equator (y = 144)
  const leftSamples = [];
  for (let x = 40; x <= 195; x++) leftSamples.push(veil.crescentWashLevel(x, 144, 'left'));
  checkProfile('left crescent wash', leftSamples);

  // Right crescent inward from arc at equator (y = 144)
  const rightSamples = [];
  for (let x = 535; x >= 380; x--) rightSamples.push(veil.crescentWashLevel(x, 144, 'right'));
  checkProfile('right crescent wash', rightSamples);

  // Bottom meridian pearl glow radially outward along x
  const bx = 190, by = veil.bottomArcY(bx);
  const railSamples = [];
  for (let dx = 0; dx <= 96; dx++) railSamples.push(veil.railGlowLevel(bx + dx, by - 8, bx, by));
  checkProfile('bottom rail glow', railSamples);

  // 2. Actual 16-level quantized post() pixels on a clean canvas (no text/arc pixels interfering)
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  const d = demoDataFor(hud, demoDes);
  const frame = buildFrame(hud, demoDes, d);
  const blank = new Uint8ClampedArray(W * H * 4);
  for (let i = 3; i < blank.length; i += 4) blank[i] = 255;
  style.post(blank, W, H, frame);
  const panel = render.panelPixels(blank, frame.design, 15);
  const lvlAt = (x, y) => Math.round(panel[y * W + x] / 17);

  // Left crescent quantized scan strictly inside the arc (4x4 cell means smooth Bayer dithering to verify monotonic falloff)
  const qLeftLevels = new Set();
  let prevMean = Infinity;
  let maxLeft = 0;
  for (let x = 42; x <= 188; x += 4) {
    let sum = 0;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
      const l = lvlAt(x + dx, 142 + dy);
      if (l > maxLeft) maxLeft = l;
      if (l > 0) qLeftLevels.add(l);
      sum += l;
    }
    const mean = sum / 16;
    assert.ok(mean <= prevMean + 1e-6, `quantized left wash monotonic at x=${x}: ${mean} > ${prevMean}`);
    prevMean = mean;
  }
  assert.ok(maxLeft >= 4 && maxLeft <= 5, `quantized left wash peak around L4-5, got L${maxLeft}`);
  assert.ok(qLeftLevels.size >= 4, `quantized left wash uses >= 4 non-zero levels: [${[...qLeftLevels].sort().join(', ')}]`);

  // Rail glow quantized scan outward from pearl centre
  const qRailLevels = new Set();
  const railSlot = frame.design.slots.find(s => s.kind === 'modules');
  const sp = (railSlot.w ?? 236) / MODULES.length;
  const px0 = Math.round(railSlot.x - (railSlot.w ?? 236) / 2 + sp * 0.5);
  const py0 = Math.round(veil.bottomArcY(px0) - 8);
  let prevRail = Infinity;
  let maxRail = 0;
  for (let dx = 0; dx <= 92; dx += 4) {
    let sum = 0;
    for (let oy = 0; oy < 4; oy++) for (let ox = 0; ox < 4; ox++) {
      const l = lvlAt(px0 + dx + ox, py0 - 2 + oy);
      if (l > maxRail) maxRail = l;
      if (l > 0) qRailLevels.add(l);
      sum += l;
    }
    const mean = sum / 16;
    assert.ok(mean <= prevRail + 1e-6, `quantized rail glow monotonic at dx=${dx}: ${mean} > ${prevRail}`);
    prevRail = mean;
  }
  assert.ok(maxRail >= 4 && maxRail <= 5, `quantized rail glow peak around L4-5, got L${maxRail}`);
  assert.ok(qRailLevels.size >= 4, `quantized rail glow uses >= 4 non-zero levels: [${[...qRailLevels].sort().join(', ')}]`);
});
