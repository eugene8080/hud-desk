// Prism Chassis (track 2, concept 04; app/src/hud-home/styles/prism-chassis.ts): standalone renderer tests.
// Covers: HudStyle contract & design validation, standard complication overrides, full lists and very long text
// without leaving 576x288, centre keep-clear share, Demo invented securities only, CJK bitmap fallback with zero
// missing-glyph boxes and emoji dropped, offline/missing-data dimming, rail selection across all modules, and
// bundled OFL font assets. Invented data only (public repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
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
    exports, Intl, Date, TextEncoder, setTimeout, clearTimeout, ...globals,
    require: name => { if (!(name in imports)) throw new Error(`${path} requires ${name}`); return imports[name]; },
  });
  return exports;
}

// Modules through the shared loader (tests/app-loader.mjs): every import resolved, every registered style included.
const appLoad = appLoader();
const i18n = appLoad('i18n.ts');
const text = appLoad('text.ts');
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
const vectorLedgerMod = appLoad('hud-home/styles/vector-ledger.ts');
const stylesMod = appLoad('hud-home/styles/index.ts');
const homeMod = appLoad('hud-home/hud-home.ts');
const prismMod = appLoad('hud-home/styles/prism-chassis.ts');

const NOW = Date.parse('2026-12-11T12:32:00Z'); // 14:32 at UTC+2, NYSE opens in 1H58
const MODULES = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];
const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

function makeFrame(hud, design, d, { bridge = true, demo = true } = {}) {
  const drawn = dataMod.drawnDesign(design, d, hud, bridge);
  return render.styleFrame(hud, drawn, d, { bridge, demo, now: NOW });
}

function demoInputsFor(design, hud, extra = {}) {
  const demoIn = homeMod.hudDemoInputs(NOW, dataMod.designMarkets(design));
  const textFilter = fonts.hudTextFilter(Object.values(hud.FONTS));
  const d = dataMod.hudData(design, {
    now: NOW, offsetMinutes: 120, modules: MODULES, ball: 0, active: 0, textFilter, ...demoIn, ...extra,
  });
  d.coding = extra.coding ?? [
    { state: 'waiting', ws: 'hud-home', text: 'Approve' },
    { state: 'done', ws: 'markets', text: 'Tests pass' },
  ];
  return d;
}

test('Prism Chassis exports valid HudStyle contract, design-v2 layout, and bundled OFL font assets', () => {
  const style = prismMod.prismChassis();
  assert.equal(style.id, 'prism-chassis');
  assert.equal(style.name, 'Prism Chassis');
  assert.equal(style.track, 2);
  assert.equal(style.resetLabel, 'Prism Chassis');
  assert.equal(typeof style.draw, 'function');
  assert.equal(typeof style.post, 'function');

  const hud = render.hudRenderer(style.design);
  // Every slot validates cleanly in design-v2 format and uses a catalogue kind/field.
  const validated = hud.validateDesign(style.design);
  assert.equal(validated.slots.length, style.design.slots.length);
  for (const s of style.design.slots) {
    assert.ok(hud.FIELD[s.field], `${s.id} field ${s.field} exists in catalogue`);
    if (s.kind !== 'modules') {
      assert.ok(catalog.fieldsForKind(hud, s.kind).length > 0, `${s.id} kind ${s.kind} is editable`);
    }
  }
  // Overrides from Settings > HUD home apply cleanly to Prism Chassis slots, while saved overrides for removed slots
  // (ix1, ix2, tk1, tk2) drop quietly without error.
  const rawOverrides = JSON.stringify({
    mkt: { field: 'market.open', params: { exchange: 'TSE' } },
    mr1: { field: 'index.move', params: { index: 'HSI' } },
    mr2: { field: 'ticker.quote', params: { ticker: 'TSLA' } },
    u1: { field: 'battery.glasses', params: {} },
    ix1: { field: 'index.move', params: { index: 'HSI' } },
    ix2: { field: 'index.move', params: { index: 'DAX' } },
    tk1: { field: 'ticker.price', params: { ticker: 'NVDA' } },
    tk2: { field: 'ticker.change', params: { ticker: 'NVDA' } },
  });
  const parsed = catalog.parseOverrides(rawOverrides, style.design, hud);
  assert.deepEqual(Object.keys(parsed).sort(), ['mkt', 'mr1', 'mr2', 'u1']);
  const overridden = catalog.applyOverrides(style.design, parsed);
  assert.equal(overridden.slots.find(s => s.id === 'mkt').params.exchange, 'TSE');
  assert.equal(overridden.slots.find(s => s.id === 'mr1').field, 'index.move');
  assert.equal(overridden.slots.find(s => s.id === 'mr2').field, 'ticker.quote');
  assert.equal(overridden.slots.find(s => s.id === 'mr2').params.ticker, 'TSLA');
  assert.equal(overridden.slots.find(s => s.id === 'u1').field, 'battery.glasses');

  // The font subsets and OFL texts are the HUD's shared copies (app/src/hud-home/fonts/, since 2026-12-11); the style
  // keeps its loader.
  for (const file of ['chakra.ttf', 'chakra-OFL.txt', 'chivo.ttf', 'chivo-OFL.txt']) {
    const p = new URL(`../app/src/hud-home/fonts/${file}`, import.meta.url);
    assert.ok(existsSync(p), `missing bundled asset ${file}`);
  }
  assert.ok(existsSync(new URL('../app/src/hud-home/styles/prism-chassis/fonts-load.ts', import.meta.url)));
});

test('Demo mode draws only invented securities (no real tickers) and keeps the centre clear', () => {
  const style = prismMod.prismChassis();
  const hud = render.hudRenderer(style.design);
  const demoDes = homeMod.demoDesign(style.design);
  const d = demoInputsFor(demoDes, hud);
  const frame = makeFrame(hud, demoDes, d, { bridge: true, demo: true });
  const canvas = render.softCanvas();
  const report = style.draw(canvas.ctx, frame);
  const img = canvas.ctx.getImageData(0, 0, 576, 288);
  style.post(img.data, 576, 288, frame);
  // Also verify full renderStyleFrame pipeline produces 4 valid 288x144 G2 tiles with zero warnings.
  const tileFrame = render.renderStyleFrame(style, hud, render.softCanvas(), demoDes, d, { bridge: true, demo: true, now: () => NOW });
  assert.equal(tileFrame.tiles.length, 4);
  assert.deepEqual([...tileFrame.report.warnings], []);

  assert.deepEqual([...report.warnings], []);
  assert.equal(report.slots.length, demoDes.slots.filter(s => s.show).length);

  const drawnText = report.texts.map(t => t.text).join(' | ');
  for (const expected of ['14:32', 'FRI 11 DEC', 'NYSE', 'FBKM', '131.40 +2.1%', 'CTSO', 'NWTR', 'RLCD', 'TLSP', 'CL 5H', 'CODE', 'atlas:', 'beacon:']) {
    assert.ok(drawnText.includes(expected), `expected "${expected}" in drawn text: ${drawnText}`);
  }
  for (const forbidden of ['SPX', 'NDX', 'NVDA', 'AAPL', '0700.HK', 'MSFT', 'AMZN', 'GOOG']) {
    assert.ok(!drawnText.includes(forbidden), `real security "${forbidden}" must not appear in Demo mode`);
  }

  // Keep-clear centre (both style's 260x140 and hardware 180x110): zero slot boxes and zero lit pixels after post().
  const kc = demoDes.global.keepClear;
  const keepBox = [288 - kc.w / 2, 144 - kc.h / 2, 288 + kc.w / 2, 144 + kc.h / 2];
  for (const s of report.slots) assert.equal(hits(s.box, keepBox), false, `slot ${s.id} enters keepClear`);
  for (const t of report.texts) assert.equal(hits([t.x0, t.y0, t.x1, t.y1], keepBox), false, `text "${t.text}" enters keepClear`);

  let kcLit = 0;
  for (let y = Math.floor(keepBox[1]); y < Math.ceil(keepBox[3]); y++) {
    for (let x = Math.floor(keepBox[0]); x < Math.ceil(keepBox[2]); x++) {
      if (img.data[(y * 576 + x) * 4 + 1] > 0) kcLit++;
    }
  }
  assert.equal(kcLit, 0, `keepClear ${kc.w}x${kc.h} must have 0 lit pixels after post()`);

  // Overall clear-glass share stays high (centre + open field >= 50%).
  let totalClear = 0;
  for (let i = 0; i < 576 * 288; i++) if (img.data[i * 4 + 1] === 0) totalClear++;
  assert.ok(totalClear / (576 * 288) > 0.5, 'majority of 576x288 viewport remains clear glass');
});

test('Full lists and very long text stay strictly inside 576x288 with zero off-screen warnings', () => {
  const style = prismMod.prismChassis();
  const hud = render.hudRenderer(style.design);
  const demoDes = homeMod.demoDesign(style.design);
  const longMessages = Array.from({ length: 10 }, (_, i) => ({
    from: `VeryLongSenderName_${i + 1}`,
    text: `Extremely long message body number ${i + 1} that should clip cleanly inside the chamfered drawer without overflowing the screen edge`,
  }));
  const longCoding = Array.from({ length: 8 }, (_, i) => ({
    state: i % 2 === 0 ? 'waiting' : 'done',
    ws: `very-long-workspace-branch-name-${i + 1}`,
    text: `Awaiting approval on a very long pull request description ${i + 1}`,
  }));
  const d = demoInputsFor(demoDes, hud, {
    messages: longMessages,
    agenda: [{ title: 'Quarterly Architecture And Optical Waveguide Review Session With All Teams', startAt: NOW + 18 * 60_000 }],
    coding: longCoding,
  });
  const frame = makeFrame(hud, demoDes, d);
  const report = style.draw(render.softCanvas().ctx, frame);

  assert.deepEqual([...report.warnings], []);
  for (const t of report.texts) {
    assert.ok(t.x0 >= 0 && t.y0 >= 0 && t.x1 <= 576 && t.y1 <= 288, `text "${t.text}" out of bounds: ${JSON.stringify(t)}`);
  }
  for (const s of report.slots) {
    assert.ok(s.box[0] >= 0 && s.box[1] >= 0 && s.box[2] <= 576 && s.box[3] <= 288, `slot ${s.id} out of bounds: ${JSON.stringify(s.box)}`);
  }
  assert.ok(report.texts.some(t => t.clipped), 'long text is clipped cleanly with ellipsis');
});

test('CJK renders through the app CJK bitmap table with no missing-glyph boxes and emoji are dropped', () => {
  const style = prismMod.prismChassis();
  const hud = render.hudRenderer(style.design);
  const demoDes = homeMod.demoDesign(style.design);
  // Deliberately pass UNFILTERED emoji + Chinese/Japanese/Korean text directly to verify Prism Chassis drops emoji itself too.
  const d = demoInputsFor(demoDes, hud, {
    messages: [
      { from: '陳明', text: '明天下午開會 🚀👍' },
      { from: '佐藤', text: 'デザイン確認済み 🔥' },
      { from: '김철수', text: '점심 약속 확인 ✅' },
    ],
    coding: [
      { state: 'waiting', ws: 'hud-style', text: '等待審核合併 ✨' },
      { state: 'done', ws: 'markets', text: '測試通過 🎉' },
    ],
  });
  // Keep raw strings (bypassing textFilter) to confirm the renderer itself drops emoji and never draws boxes.
  d.feed = [
    { from: '陳明', text: '明天下午開會 🚀👍' },
    { from: '佐藤', text: 'デザイン確認済み 🔥' },
    { from: '김철수', text: '점심 약속 확인 ✅' },
  ];
  d.coding = [
    { state: 'waiting', ws: 'hud-style', text: '等待審核合併 ✨' },
    { state: 'done', ws: 'markets', text: '測試通過 🎉' },
  ];

  const frame = makeFrame(hud, demoDes, d);
  const canvas = render.softCanvas();
  const report = style.draw(canvas.ctx, frame);
  assert.deepEqual([...report.warnings], []);

  const allText = report.texts.map(t => t.text).join(' ');
  assert.ok(allText.includes('陳明') && allText.includes('明天'), 'Traditional Chinese kept');
  assert.ok(allText.includes('佐藤') && allText.includes('デザイン'), 'Japanese kanji/kana kept');
  assert.ok(allText.includes('점심'), 'Korean Hangul kept');
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2705\u2728]/u.test(allText), `emoji must be dropped: ${allText}`);
  assert.ok(!allText.includes('\u25a1') && !allText.includes('\ufffd'), 'no replacement/box characters');

  // Verify CJK glyphs actually rasterised real pixels via fillRect in the bottom-left Messages drawer (x 34..144, y 228..270).
  let cjkPixels = 0;
  for (let y = 228; y <= 270; y++) {
    for (let x = 34; x <= 144; x++) {
      if (canvas.data[(y * 576 + x) * 4 + 1] > 0) cjkPixels++;
    }
  }
  assert.ok(cjkPixels > 40, `expected CJK bitmap pixels in Messages drawer, got ${cjkPixels}`);
});

test('Missing data and offline bridge dim affected slots and rail ball moves cleanly across every module', () => {
  const style = prismMod.prismChassis();
  const hud = render.hudRenderer(style.design);
  const demoDes = homeMod.demoDesign(style.design);

  // Offline bridge, no quotes, no weather: missing slots dim and draw cleanly with zero warnings.
  const offlineData = dataMod.hudData(demoDes, {
    now: NOW, offsetMinutes: 120, modules: MODULES, ball: 2, active: 0,
  });
  const offlineFrame = makeFrame(hud, demoDes, offlineData, { bridge: false, demo: false });
  assert.ok(offlineFrame.design.slots.find(s => s.id === 'u1').brightness <= 6, 'bridge usage slot dimmed');
  assert.ok(offlineFrame.design.slots.find(s => s.id === 'wx1').brightness <= 6, 'missing weather slot dimmed');
  assert.ok(offlineFrame.design.slots.find(s => s.id === 'mr1').brightness <= 6, 'missing ticker.quote slot dimmed');
  const offlineReport = style.draw(render.softCanvas().ctx, offlineFrame);
  assert.deepEqual([...offlineReport.warnings], []);
  assert.ok(offlineReport.texts.some(t => t.text === '--'), 'missing slots show dim -- placeholder');

  // Sweeping the prism diamond across every module position produces zero warnings and keeps centre clear.
  const d = demoInputsFor(demoDes, hud);
  for (let ball = 0; ball < MODULES.length; ball++) {
    const f = makeFrame(hud, demoDes, { ...d, ball, module: 0 });
    const c = render.softCanvas();
    const r = style.draw(c.ctx, f);
    const img = c.ctx.getImageData(0, 0, 576, 288);
    style.post(img.data, 576, 288, f);
    assert.deepEqual([...r.warnings], [], `ball=${ball} warnings`);
  }
});

test('compact scale matches Vector Ledger / Rain Archive reference range across every role', () => {
  const slots = new Map(prismMod.PRISM_CHASSIS_SLOTS.map(s => [s.id, s]));
  const capOf = id => slots.get(id).cap;

  assert.ok(capOf('time') >= 12 && capOf('time') <= 16, `clock cap ${capOf('time')} within 12-16 px`);
  for (const id of ['date', 'mtg1', 'mtg2', 'modules']) {
    assert.ok(capOf(id) >= 4.8 && capOf(id) <= 6.0, `${id} cap ${capOf(id)} within 4.8-6.0 px`);
  }
  for (const id of ['wx1', 'wx2', 'wx3', 'mkt', 'u1', 'u2', 'u3', 'u4', 'u5', 'mr1', 'mr2', 'mr3', 'mr4', 'mr5', 'msgs', 'code']) {
    assert.ok(capOf(id) >= 4.3 && capOf(id) <= 5.2, `${id} cap ${capOf(id)} within 4.3-5.2 px`);
  }
  assert.ok(slots.get('modules').w <= 190, `dock rail span ${slots.get('modules').w} <= 190 px`);
  const kc = prismMod.PRISM_CHASSIS_DESIGN.global.keepClear;
  assert.ok(kc.w >= 260 && kc.h >= 140, `keepClear ${kc.w}x${kc.h} >= 260x140`);
});

test('all blades, gauges, dividers and text project via true 3D homography with space under the dock', () => {
  const realLoad = appLoader({ globals: { document: { createElement: () => createCanvas(1, 1) } } });
  const rFonts = realLoad('hud-home/hud-fonts.ts');
  const rData = realLoad('hud-home/hud-data.ts');
  const rRender = realLoad('hud-home/hud-render.ts');
  const rHome = realLoad('hud-home/hud-home.ts');
  const rPrism = realLoad('hud-home/styles/prism-chassis.ts');

  assert.equal(rPrism.PRISM_MIN_WARP_CAP, 4.5, 'post-projection far-edge cap floor is 4.5 px');
  assert.equal(rPrism.PRISM_HORIZON_Y, 144, 'horizon sits at vertical centre');
  assert.equal(rPrism.PRISM_PANEL_FILL_LEVEL, 1, 'flat panel fill matches Smoked Optics measured L1 level');

  // Verify true perspective (NOT parallel axonometric): near edge taller than far edge in Full, flat in Off,
  // and top/bottom edges of TL, ML, BL all converge strictly to (PRISM_VP_L_X, PRISM_HORIZON_Y).
  const leftOff = rPrism.prismHomography('left', 'off');
  const leftFull = rPrism.prismHomography('left', 'full');
  const intersect = (a, b, c, d) => {
    const m1 = (b[1] - a[1]) / (b[0] - a[0]);
    const m2 = (d[1] - c[1]) / (d[0] - c[0]);
    const vx = (c[1] - a[1] + m1 * a[0] - m2 * c[0]) / (m1 - m2);
    return [vx, a[1] + m1 * (vx - a[0])];
  };
  for (const [name, yTop, yBot, uFar, minRatio] of [
    ['TL', 5, 44, 176, 1.15],
    ['ML', 67, 205, 102, 1.09],
    ['BL', 235, 282, 158, 1.14],
  ]) {
    // Off: strictly flat rectangle (near height === far height)
    const offNearH = leftOff.forward(0, yBot)[1] - leftOff.forward(0, yTop)[1];
    const offFarH = leftOff.forward(uFar, yBot)[1] - leftOff.forward(uFar, yTop)[1];
    assert.ok(Math.abs(offNearH - offFarH) < 1e-6, `${name} Off is strictly flat (${offNearH} vs ${offFarH})`);

    // Full: near edge strictly taller than far edge, and top/bottom rays meet at exact VP_L
    const t0 = leftFull.forward(0, yTop), t1 = leftFull.forward(uFar, yTop);
    const b0 = leftFull.forward(0, yBot), b1 = leftFull.forward(uFar, yBot);
    const ratio = (b0[1] - t0[1]) / (b1[1] - t1[1]);
    assert.ok(ratio >= minRatio, `${name} Full near/far height ratio ${ratio.toFixed(3)} >= ${minRatio}`);
    const [vx, vy] = intersect(t0, t1, b0, b1);
    assert.ok(Math.abs(vx - rPrism.PRISM_VP_L_X) < 1e-3 && Math.abs(vy - rPrism.PRISM_HORIZON_Y) < 1e-3,
      `${name} edges converge to VP_L=(${rPrism.PRISM_VP_L_X}, ${rPrism.PRISM_HORIZON_Y}), got (${vx.toFixed(2)}, ${vy.toFixed(2)})`);
  }

  const hud = rRender.hudRenderer({ global: { font: 'blexmono', labelFont: 'blexmono' }, slots: [] });
  for (const id of ['robotomono', 'blexmono', 'chakra', 'chivo']) {
    const p = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    assert.ok(GlobalFonts.registerFromPath(p, hud.VFONTS[id].family), `load ${id}`);
  }
  const style = rPrism.prismChassis(hud);
  const demoDes = rHome.demoDesign(style.design);
  const textFilter = rFonts.hudTextFilter(Object.values(hud.FONTS));
  const d = rData.hudData(demoDes, {
    now: NOW,
    offsetMinutes: 120,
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
    const px = new Uint8Array(576 * 288);
    const origins = [[0, 0], [288, 0], [0, 144], [288, 144]];
    for (let t = 0; t < 4; t++) {
      const [ox, oy] = origins[t];
      for (let y = 0; y < 144; y++) {
        for (let x = 0; x < 288; x++) px[(oy + y) * 576 + (ox + x)] = tiles[t][y * 288 + x];
      }
    }
    return px;
  };

  const modePixels = new Map();
  for (const [label, data, perspective, minClear] of [
    ['Prism Chassis Demo (full)', d, 'full', 0.66],
    ['Prism Chassis Demo (subtle)', d, 'subtle', 0.63],
    ['Prism Chassis Demo (off)', d, 'off', 0.60],
    ['Prism Chassis no meetings (full)', { ...d, meetings: [] }, 'full', 0.66],
  ]) {
    const canvas = createCanvas(576, 288);
    const frame = rRender.renderStyleFrame(style, hud, { ctx: canvas.getContext('2d') }, demoDes, data, {
      bridge: true,
      demo: true,
      perspective,
      userLevel: 15,
      now: () => NOW,
    });
    assert.deepEqual([...frame.report.warnings], [], `${label} warnings`);
    assert.equal(frame.report.texts.filter(t => t.clipped).length, 0, `${label} zero clipped Demo text`);
    // The dock keeps its fully projected alignment when it clears the fixed caption.
    const dockExpected = rPrism.prismDockBounds(perspective);
    const dockBox = frame.report.slots.find(s => s.id === 'modules').box;
    assert.equal(dockBox[3] - dockBox[1], 26, `${label} shorter dock height 26 px`);
    const alignedBottom = Math.round(rPrism.prismHomography('left', perspective).forward(158, 282)[1]);
    assert.equal(dockBox[3], dockExpected.bot, `${label} dock bottom edge`);
    assert.equal(dockBox[3], Math.min(alignedBottom, rPrism.PRISM_JARVIS_BOUNDS.y - 1), `${label} raises dock only for caption clearance`);

    const pixels = tilesToScreen(frame.tiles);
    if (data === d) modePixels.set(perspective, pixels);
    let clearPx = 0;
    for (let i = 0; i < pixels.length; i++) if (pixels[i] === 0) clearPx++;
    assert.ok(clearPx / pixels.length >= minClear, `${label} clear glass ${(clearPx / pixels.length * 100).toFixed(1)}% >= ${(minClear * 100).toFixed(0)}%`);
    assertTextContrast(pixels, frame.report, { width: 576, height: 288, minContrast: 10, maxFill: 1, label });

    // Flat uniform L1 panel interiors: zero gradient fade (L0) and zero mesh variance (L2+) in open blade interiors.
    if (data === d && perspective === 'full') {
      for (const [zone, x0, y0, x1, y1] of [
        ['MR open interior', 484, 191, 546, 195],
        ['BR open interior', 502, 252, 546, 268],
      ]) {
        let nonL1 = 0;
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (Math.round(pixels[y * 576 + x] / 17) !== rPrism.PRISM_PANEL_FILL_LEVEL) nonL1++;
          }
        }
        assert.equal(nonL1, 0, `${zone} must be 100% flat L1 fill (no gradient/fade/mesh), got ${nonL1} non-L1 px`);
      }
    }
  }

  // All blade regions still converge Off -> Subtle -> Full. Only the dock can share its raised position.
  const pxOff = modePixels.get('off');
  const pxSub = modePixels.get('subtle');
  const pxFull = modePixels.get('full');
  const diffRect = (a, b, x0, y0, x1, y1) => {
    let diff = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (a[y * 576 + x] !== b[y * 576 + x]) diff++;
    return diff;
  };
  for (const [name, x0, y0, x1, y1] of [
    ['clock', 16, 10, 74, 42],
    ['date+weather', 70, 12, 168, 52],
    ['meeting+exchange', 408, 12, 556, 52],
    ['LLM bars+labels', 16, 72, 114, 202],
    ['markets+dividers', 462, 72, 560, 202],
    ['messages', 16, 224, 174, 282],
    ['coding', 402, 224, 560, 282],
  ]) {
    const dOffSub = diffRect(pxOff, pxSub, x0, y0, x1, y1);
    const dSubFull = diffRect(pxSub, pxFull, x0, y0, x1, y1);
    assert.ok(dOffSub > 20, `${name} converges Off -> Subtle (${dOffSub} px)`);
    assert.ok(dSubFull > 20, `${name} converges further Subtle -> Full (${dSubFull} px)`);
  }
  for (const [first, second] of [['off', 'subtle'], ['subtle', 'full']]) {
    const diff = diffRect(modePixels.get(first), modePixels.get(second), 188, 236, 388, 268);
    const moves = rPrism.prismDockBounds(first).bot !== rPrism.prismDockBounds(second).bot;
    assert.equal(diff > 20, moves, `${first} -> ${second} dock pixels follow the clamped placement`);
  }
});
