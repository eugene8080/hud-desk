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
      { from: 'Maya', text: 'Notes ready for review across every regional team' },
      { from: 'Sam', text: 'Flight lands at 18:10 local time at terminal three' },
      { from: 'Jules', text: 'Added two mockups to the shared review folder' },
      { from: 'Dana', text: 'Ship build 415 tonight once checks finish' },
      { from: 'Extra', text: 'Eighth item should not overflow the 7-line list' },
    ],
    codingMessages: [
      { from: 'atlas', text: 'Import skips duplicate entries cleanly across shards' },
      { from: 'beacon', text: 'Retry harness passed all 48 timeout assertions' },
      { from: 'tandem', text: 'Tab order fixed across Settings and HUD home cards' },
      { from: 'quartz', text: 'Chart layout fits narrow mobile viewports cleanly' },
      { from: 'cobalt', text: 'Cache warmup finishes in under two hundred ms' },
      { from: 'lumen', text: 'Sync integration tests green across all targets' },
      { from: 'extra', text: 'Seventh item should not overflow the 6-line list' },
    ],
    coding: [
      { state: 'waiting', ws: 'hud-style-veil-meridian-long-branch', text: 'Approve long multi-module refactor before merge' },
      { state: 'done', ws: 'markets-analytics-pipeline', text: 'All 1800 integration tests passed cleanly' },
      { state: 'done', ws: 'extra-workspace', text: 'Third item should not overflow' },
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
  assert.ok(clearPct >= 90 && clearPct <= 100, `clear share ${clearPct.toFixed(1)}% with thin side curves and no side wash`);
  assert.ok(mistTotal < 900, `side crescent washes removed completely (only dim tracks/curves & tight smooth glows remain, got ${mistTotal} px)`);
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

test('zero glow everywhere: post() adds 0 lit pixels (no clock, date, orb or side glow)', () => {
  // 1. All glow constants and analytical glow helpers are strictly 0
  assert.equal(veil.CRESCENT_WASH_INK, 0);
  assert.equal(veil.CRESCENT_WASH_PEAK, 0);
  assert.equal(veil.CLOCK_BLOOM_PEAK, 0);
  assert.equal(veil.ORB_GLOW_INK, 0);
  assert.equal(veil.ORB_GLOW_RADIUS, 0);
  assert.equal(veil.RAIL_GLOW_PEAK, 0);
  assert.equal(veil.crescentWashEnvelope(40, 144, 'left'), 0);
  assert.equal(veil.crescentWashLit(40, 144, 'left'), false);
  assert.equal(veil.crescentWashLevel(536, 144, 'right'), 0);
  assert.equal(veil.orbGlowLevel(200, 260, 200, 260), 0);
  assert.equal(veil.railGlowLevel(200, 260, 200, 260), 0);

  // 2. Concave-up top canopy matches concept art (lowest beside clock, curving upward toward outer tips)
  assert.ok(veil.topCanopyY(0) < veil.topCanopyY(0.5) && veil.topCanopyY(0.5) < veil.topCanopyY(1), 'top canopy slopes smoothly down toward clock');
  const midSlope = veil.topCanopyY(1) - veil.topCanopyY(0.5);
  const outerSlope = veil.topCanopyY(0.5) - veil.topCanopyY(0);
  assert.ok(outerSlope > midSlope, 'top canopy is concave-up like the concept art');

  // 3. post() adds strictly 0 lit pixels on a canvas containing bright L15 time, date and orb pixels
  const hud = makeHud();
  const style = veil.veilMeridian(hud);
  const demoDes = home.demoDesign(style.design);
  const d = demoDataFor(hud, demoDes);
  const frame = buildFrame(hud, demoDes, d);
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  for (let y = 16; y <= 26; y++) for (const sx of [272, 282, 292, 302]) {
    const idx = (y * W + sx) * 4;
    rgba[idx] = 0x4d; rgba[idx + 1] = 0xff; rgba[idx + 2] = 0x7a;
  }
  const before = Buffer.from(rgba);
  style.post(rgba, W, H, frame);
  let glowDiffPixels = 0;
  for (let i = 0; i < W * H; i++) {
    if (rgba[i * 4 + 1] !== before[i * 4 + 1]) glowDiffPixels++;
  }
  assert.equal(glowDiffPixels, 0, `post() must add 0 lit glow pixels, got ${glowDiffPixels}`);
});

test('compact scale matches Vector Ledger / Rain Archive reference range and tilts side panels in Subtle/Full (flat in Off)', () => {
  const slots = new Map(veil.VEIL_MERIDIAN_SLOTS.map(s => [s.id, s]));
  const capOf = id => slots.get(id).cap;

  assert.equal(veil.VEIL_MIN_WARP_CAP, 4.5, 'post-warp small-text cap floor is 4.5 px');
  assert.ok(capOf('time') >= 12 && capOf('time') <= 16, `clock cap ${capOf('time')} within 12-16 px`);
  for (const id of ['date', 'wx1', 'wx2', 'wx3', 'mtg1', 'mtg2']) {
    assert.ok(capOf(id) >= 4.5 && capOf(id) <= 5.8, `${id} cap ${capOf(id)} within 4.5-5.8 px`);
  }
  for (const id of ['u1', 'u2', 'u3', 'u4', 'u5', 'ix1', 'ix2', 'tk1', 'tk2', 'msgs', 'code']) {
    assert.ok(capOf(id) >= 4.5 && capOf(id) <= 5.2, `${id} cap ${capOf(id)} within 4.5-5.2 px`);
  }
  assert.equal(slots.get('msgs').lines, 7, 'left messages list renders up to 7 rows (Round 5)');
  assert.equal(slots.get('code').lines, 6, 'right coding messages list renders up to 6 rows (Round 5)');
  assert.equal(veil.crescentSlope(98, 'left', 'off'), 0, 'Off mode is strictly flat');
  assert.ok(veil.crescentSlope(98, 'left', 'full') > veil.crescentSlope(98, 'left', 'subtle') && veil.crescentSlope(98, 'left', 'subtle') > 0, 'upper-left tilts down-right progressively');
  assert.ok(veil.crescentSlope(200, 'left', 'full') < veil.crescentSlope(200, 'left', 'subtle') && veil.crescentSlope(200, 'left', 'subtle') < 0, 'lower-left tilts up-right progressively');
  assert.ok(veil.crescentSlope(104, 'right', 'full') < 0 && veil.crescentSlope(200, 'right', 'full') > 0, 'right side mirrors left curve');
  assert.ok(capOf('mkt') >= 4.5 && capOf('mkt') <= 6.0, `exchange cap ${capOf('mkt')} within 4.5-6.0 px`);
  assert.ok(capOf('modules') >= 5.0 && capOf('modules') <= 6.2, `rail cap ${capOf('modules')} within 5.0-6.2 px`);
  assert.ok(slots.get('modules').w <= 200, `rail span ${slots.get('modules').w} <= 200 px`);
  const kc = veil.VEIL_MERIDIAN_DESIGN.global.keepClear;
  assert.ok(kc.w >= 180 && kc.h >= 110, `keepClear ${kc.w}x${kc.h} >= 180x110`);
});

test('curved canopy, perspective side panels and smooth glows meet contrast >= 10 (Subtle/Full) over <= L1 background', () => {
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

  const dFullLists = rData.hudData(demoDes, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: MODULES,
    ball: 0,
    active: 0,
    textFilter,
    ...rHome.hudDemoInputs(NOW, rData.designMarkets(demoDes)),
    messages: [
      { from: 'Alex', text: 'Still on for lunch tomorrow?' },
      { from: 'Priya', text: 'Sent the deck, see page 4' },
      { from: 'Ops', text: 'Build 412 passed' },
      { from: 'Maya', text: 'Notes ready for review' },
      { from: 'Sam', text: 'Flight lands at 18:10' },
      { from: 'Jules', text: 'Added two mockups' },
      { from: 'Dana', text: 'Ship build 415 tonight' },
    ],
    codingMessages: [
      { from: 'atlas', text: 'Import skips dupes.' },
      { from: 'beacon', text: 'Retries pass.' },
      { from: 'tandem', text: 'Tab order fixed.' },
      { from: 'quartz', text: 'Chart fits mobile.' },
      { from: 'cobalt', text: 'Cache warms fast.' },
      { from: 'lumen', text: 'Sync tests green.' },
    ],
  });

  const modePixels = new Map();
  for (const [label, data, perspective, minContrast] of [
    ['Veil Meridian Demo (full)', d, 'full', 10],
    ['Veil Meridian Demo (subtle)', d, 'subtle', 10],
    ['Veil Meridian Demo (off)', d, 'off', 8],
    ['Veil Meridian 7x6 lists (full)', dFullLists, 'full', 10],
    ['Veil Meridian 7x6 lists (subtle)', dFullLists, 'subtle', 10],
    ['Veil Meridian 7x6 lists (off)', dFullLists, 'off', 8],
    ['Veil Meridian no meetings (full)', { ...d, meetings: [] }, 'full', 10],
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
    if (data === dFullLists) {
      modePixels.set(perspective, pixels);
      assert.equal(frame.report.texts.filter(t => t.slot === 'msgs').length, 7, `${label} renders 7 message rows`);
      assert.equal(frame.report.texts.filter(t => t.slot === 'code').length, 6, `${label} renders 6 coding message rows`);
      const railBox = frame.report.slots.find(s => s.id === 'modules').box;
      const msgsBox = frame.report.slots.find(s => s.id === 'msgs').box;
      const codeBox = frame.report.slots.find(s => s.id === 'code').box;
      assert.equal(hits(msgsBox, railBox), false, `${label} 7-row msgs clears bottom rail`);
      assert.equal(hits(codeBox, railBox), false, `${label} 6-row code clears bottom rail`);
      const kc = demoDes.global.keepClear;
      const kx0 = Math.floor(W / 2 - kc.w / 2), kx1 = Math.ceil(W / 2 + kc.w / 2);
      const ky0 = Math.floor(H / 2 - kc.h / 2), ky1 = Math.ceil(H / 2 + kc.h / 2);
      let kcLit = 0;
      for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (pixels[y * W + x] > 0) kcLit++;
      assert.equal(kcLit, 0, `${label} keeps 192x120 centre 100% clear`);
    }
    assertTextContrast(pixels, frame.report, { width: W, height: H, minContrast, maxFill: 0, label });
  }

  // Verify top canopy wings, side bars/lists/markets, and bottom rail ALL curve/tilt progressively Off -> Subtle -> Full.
  const pxOff = modePixels.get('off');
  const pxSub = modePixels.get('subtle');
  const pxFull = modePixels.get('full');
  const diffRect = (a, b, x0, y0, x1, y1) => {
    let diff = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (a[y * W + x] !== b[y * W + x]) diff++;
    return diff;
  };
  for (const [name, x0, y0, x1, y1] of [
    ['top-left canopy weather', 140, 4, 250, 26],
    ['top-right canopy meeting', 326, 4, 480, 26],
    ['left usage bars & labels', 44, 56, 152, 142],
    ['left 7-row messages list', 34, 148, 192, 244],
    ['right markets & dividers', 412, 72, 536, 140],
    ['right 6-row coding messages', 392, 148, 538, 232],
    ['bottom meridian rail', 192, 240, 384, 266],
  ]) {
    const dOffSub = diffRect(pxOff, pxSub, x0, y0, x1, y1);
    const dSubFull = diffRect(pxSub, pxFull, x0, y0, x1, y1);
    assert.ok(dOffSub > 20, `${name} curves/tilts Off -> Subtle (${dOffSub} px)`);
    assert.ok(dSubFull > 20, `${name} curves/tilts further Subtle -> Full (${dSubFull} px)`);
  }
});
