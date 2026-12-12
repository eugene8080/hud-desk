// Smoked Optics (track 2 HUD style; app/src/hud-home/styles/smoked-optics.ts):
// standalone renderer checks covering HudStyle contract, Demo securities (no real tickers),
// full lists and long-text edge safety, 180x110 clear centre and open-glass share,
// app CJK fallback with emoji dropped (no missing-glyph boxes), missing-data dimming, and slot swaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { appLoader } from './app-loader.mjs';
import { assertTextContrast } from './hud-contrast.mjs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import * as pure from '../app/src/hud-home/hud-pure.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function load(path, imports = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(transpile(path), {
    exports, Intl, Date, TextEncoder, setTimeout, clearTimeout, ...globals,
    require: name => {
      if (!(name in imports)) throw new Error(`${path} requires ${name}`);
      return imports[name];
    },
  });
  return exports;
}

// Modules through the shared loader (tests/app-loader.mjs): every import resolved, every registered style included.
const appLoad = appLoader({ stubs: { 'hud-home/styles/smoked-optics/font': { CHAKRA_FAMILY: 'HUDF-chakra', loadSmokedOpticsFont: async () => false } } });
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
const renderMod = appLoad('hud-home/hud-render.ts');
const feed = appLoad('hud-home/hud-feed.ts');
const designMod = appLoad('hud-home/hud-design.ts');
const vectorLedger = appLoad('hud-home/styles/vector-ledger.ts');
const stylesIdx = appLoad('hud-home/styles/index.ts');
const homeMod = appLoad('hud-home/hud-home.ts');
const smokedOpticsMod = appLoad('hud-home/styles/smoked-optics.ts');

const W = 576;
const H = 288;
const NOW = Date.parse('2026-12-11T13:32:00Z');
const OFFSET_MIN = 60; // 14:32 FRI 11 DEC

function makeHud() {
  const hud = renderMod.hudRenderer({ global: { font: 'blexmono', labelFont: 'blexmono' }, slots: [] });
  const style = smokedOpticsMod.smokedOptics(hud);
  const textFilter = fonts.hudTextFilter(Object.values(hud.FONTS));
  return { hud, style, textFilter };
}

function tilesToScreen(tiles) {
  const px = new Uint8Array(W * H);
  const origins = [[0, 0], [288, 0], [0, 144], [288, 144]];
  for (let t = 0; t < 4; t++) {
    const [ox, oy] = origins[t];
    const tile = tiles[t];
    for (let y = 0; y < 144; y++) {
      for (let x = 0; x < 288; x++) {
        px[(oy + y) * W + (ox + x)] = tile[y * 288 + x];
      }
    }
  }
  return px;
}

const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const plain = v => JSON.parse(JSON.stringify(v));

test('smokedOptics satisfies HudStyle contract and bundles Chakra Petch subset with OFL text', () => {
  const { hud, style } = makeHud();
  assert.equal(style.id, 'smoked-optics');
  assert.equal(style.name, 'Smoked Optics');
  assert.equal(style.track, 2);
  assert.equal(style.resetLabel, 'Smoked Optics');
  assert.equal(typeof style.draw, 'function');
  assert.equal(typeof style.post, 'function');

  // Design validates cleanly with zero notes and uses only standard catalogue kinds & fields.
  const notes = [];
  const validated = hud.validateDesign(style.design, notes);
  assert.deepEqual(notes, []);
  assert.equal(validated.slots.length, 19);
  for (const s of validated.slots) {
    assert.ok(['readout', 'bar', 'list', 'modules'].includes(s.kind), `standard kind ${s.kind}`);
    assert.ok(hud.FIELD[s.field], `standard field ${s.field}`);
  }

  // Bundled font subset and OFL license match docs/hud-home/fonts/
  const ttfPath = new URL('../app/src/hud-home/fonts/chakra.ttf', import.meta.url) // the shared copy since 2026-12-11;
  const oflPath = new URL('../app/src/hud-home/fonts/chakra-OFL.txt', import.meta.url);
  assert.ok(existsSync(ttfPath), 'chakra.ttf bundled');
  assert.ok(existsSync(oflPath), 'chakra-OFL.txt bundled');
  assert.ok(readFileSync(ttfPath).equals(readFileSync(new URL('../docs/hud-home/fonts/chakra.ttf', import.meta.url))));
  assert.ok(readFileSync(oflPath).equals(readFileSync(new URL('../docs/hud-home/fonts/chakra-OFL.txt', import.meta.url))));
});

test('Demo mode renders only invented securities, zero real tickers, deterministic 16-level tiles', () => {
  const { hud, style, textFilter } = makeHud();
  const demoD = homeMod.demoDesign(style.design);
  const demoInputs = homeMod.hudDemoInputs(NOW);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0,
    active: 0,
    textFilter,
    ...demoInputs,
  });
  d.coding = [
    { state: 'waiting', ws: 'hud-home', text: 'Approve plan' },
    { state: 'done', ws: 'markets', text: 'Tests pass' },
  ];

  const c1 = renderMod.softCanvas();
  const f1 = renderMod.renderStyleFrame(style, hud, c1, demoD, d, { bridge: true, demo: true, userLevel: 15, now: () => 0 });
  const c2 = renderMod.softCanvas();
  const f2 = renderMod.renderStyleFrame(style, hud, c2, demoD, d, { bridge: true, demo: true, userLevel: 15, now: () => 0 });

  assert.deepEqual(plain(f1.report.warnings), []);
  assert.equal(f1.report.slots.length, 19);
  assert.deepEqual(plain(f1.tiles), plain(f2.tiles), 'deterministic render for same frame');

  // Every tile pixel is a valid G2 16-level byte (0, 17, 34, ..., 255).
  assert.equal(f1.tiles.length, 4);
  for (const tile of f1.tiles) {
    assert.equal(tile.length, 288 * 144);
    for (const byte of tile) assert.equal(byte % 17, 0, `pixel byte ${byte} is a valid 16-level value`);
  }

  const allText = f1.report.texts.map(t => t.text).join(' | ');
  for (const expected of ['14:32', 'FRI 11 DEC', '21°', 'CLOUDY', '78%', 'DESIGN REVIEW', 'IN 28M', 'NYSE', 'DEMO500', 'DEMOTECH', 'FBKM US', 'CL 5H', 'CL 1W', 'CX', 'CR', 'AG', 'CODE', 'MKTS', 'atlas:', 'beacon:', 'tandem:', 'quartz:']) {
    assert.ok(allText.includes(expected), `expected "${expected}" in drawn texts (${allText})`);
  }
  for (const forbidden of ['NVDA', 'SPX', 'NDX', 'AAPL', 'TSLA', '0700.HK']) {
    assert.ok(!allText.includes(forbidden), `real ticker "${forbidden}" must not appear in Demo mode (${allText})`);
  }
});

test('keeps 180x110 centre 100% clear and preserves open-glass clear share (~70%+)', () => {
  const { hud, style, textFilter } = makeHud();
  const demoD = homeMod.demoDesign(style.design);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0,
    active: 0,
    textFilter,
    ...homeMod.hudDemoInputs(NOW),
  });

  // Check every rail ball position so orb bloom never invades keep-clear or screen edges.
  const kc = demoD.global.keepClear;
  const keep = [W / 2 - kc.w / 2, H / 2 - kc.h / 2, W / 2 + kc.w / 2, H / 2 + kc.h / 2];

  for (let ball = 0; ball < 6; ball++) {
    const db = { ...d, ball };
    const canvas = renderMod.softCanvas();
    const frame = renderMod.renderStyleFrame(style, hud, canvas, demoD, db, { bridge: true, demo: true, userLevel: 15 });
    assert.deepEqual(plain(frame.report.warnings), [], `no warnings at ball=${ball}`);
    for (const s of frame.report.slots) {
      assert.equal(hits(s.box, keep), false, `slot ${s.id} enters keep-clear box at ball=${ball}`);
    }
    for (const t of frame.report.texts) {
      assert.equal(hits([t.x0, t.y0, t.x1, t.y1], keep), false, `text "${t.text}" enters keep-clear box`);
    }

    const screen = tilesToScreen(frame.tiles);
    let centreLit = 0;
    let clearPx = 0;
    let washPx = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const lvl = Math.round(screen[y * W + x] / 17);
        if (lvl === 0) clearPx++;
        else if (lvl <= 4) washPx++;
        if (x >= keep[0] && x < keep[2] && y >= keep[1] && y < keep[3] && lvl > 0) centreLit++;
      }
    }
    assert.equal(centreLit, 0, `180x110 centre must be 100% L0 clear at ball=${ball}`);
    const clearShare = clearPx / (W * H);
    assert.ok(clearShare >= 0.72 && clearShare <= 0.85, `open-glass clear share ${(clearShare * 100).toFixed(1)}% should stay compact (~75.8%)`);
    assert.ok(washPx > 22000, `frosted low-level wash L1-4 should cover the glass panes (got ${washPx} px)`);
  }
});

test('draws full lists and long text cleanly without leaving the 576x288 screen', () => {
  const { hud, style, textFilter } = makeHud();
  const demoD = homeMod.demoDesign(style.design);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 5,
    active: 1,
    textFilter,
    ...homeMod.hudDemoInputs(NOW),
    messages: [
      { from: 'Alexandria Longname', text: 'This is an intentionally very long message line that must truncate cleanly inside the glass wing' },
      { from: 'Bartholomew', text: 'Second extremely verbose unread message checking bottom-left chamfer clearance and clipping' },
      { from: 'Cassandra', text: 'Third full list row with lots of trailing text past the panel right edge' },
      { from: 'Overflow4', text: 'Fourth message should not draw past 3 lines' },
      { from: 'Overflow5', text: 'Fifth message should not draw past 3 lines' },
    ],
    agenda: [
      { title: 'Extremely Long Quarterly Architecture And Design Strategy Review Meeting', startAt: NOW + 135 * 60_000 },
    ],
  });
  d.codingFeed = [
    { from: 'very-long-workspace-name-hud-style', text: 'Approve extensive multi-file refactor plan right now please' },
    { from: 'another-long-workspace-name-markets', text: 'All 1,850 integration and unit tests passed without error' },
    { from: 'bridge-relay', text: 'Third coding message line fits cleanly inside taller joined box' },
    { from: 'reader-sync', text: 'Fourth coding message line fits cleanly above bottom rim' },
    { from: 'overflow-workspace', text: 'Fifth coding row should not overflow bottom-right wing' },
  ];

  const canvas = renderMod.softCanvas();
  const frame = renderMod.renderStyleFrame(style, hud, canvas, demoD, d, { bridge: true, demo: true, userLevel: 15 });
  assert.deepEqual(plain(frame.report.warnings), []);
  for (const t of frame.report.texts) {
    assert.ok(t.x0 >= 0 && t.y0 >= 0 && t.x1 <= W && t.y1 <= H, `text "${t.text}" inside canvas`);
  }
  for (const s of frame.report.slots) {
    assert.ok(s.box[0] >= 0 && s.box[1] >= 0 && s.box[2] <= W && s.box[3] <= H, `slot ${s.id} inside canvas`);
  }
  assert.ok(frame.report.texts.some(t => t.clipped), 'long inputs are cleanly truncated with ellipsis');
  assert.ok(frame.report.texts.some(t => t.text.includes('bridge-relay')) && frame.report.texts.some(t => t.text.includes('reader-sync')), 'coding box renders 4 rows');
  assert.ok(!frame.report.texts.some(t => t.text.includes('Overflow4') || t.text.includes('overflow-workspace')), 'lists cap at configured line count');
});

test('renders CJK text via app CJK fallback and drops emoji with zero missing-glyph boxes', () => {
  const { hud, style, textFilter } = makeHud();
  const demoD = homeMod.demoDesign(style.design);
  // Deliberately pass raw unfiltered emoji as well as CJK (Traditional Chinese, Japanese, Korean)
  // to verify Smoked Optics itself drops unsupported codepoints and draws real CJK bitmap pixels.
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 2,
    active: 0,
    ...homeMod.hudDemoInputs(NOW),
    messages: [
      { from: '陳明', text: '午餐好嗎 🚀🎉' },
      { from: '田中', text: 'レビュー完了 👍' },
      { from: '김민수', text: '확인 부탁 🔥' },
    ],
    agenda: [
      { title: '設計評審 🗓️', startAt: NOW + 15 * 60_000 },
    ],
  });
  d.codingFeed = [
    { from: 'atlas', text: '需要確認變更 🔥' },
    { from: 'beacon', text: 'テスト完了 ✅' },
  ];

  const canvas = renderMod.softCanvas();
  // Draw directly (without post() grain) so we can verify CJK bitmap glyphs draw actual high-level pixels in softCanvas.
  const drawn = dataMod.drawnDesign(demoD, d, hud, true);
  const sf = renderMod.styleFrame(hud, drawn, d, { bridge: true, demo: true, now: NOW });
  const report = style.draw(canvas.ctx, sf);

  assert.deepEqual(plain(report.warnings), []);
  const joined = report.texts.map(t => t.text).join(' ');
  // CJK survived and emoji were dropped
  assert.ok(joined.includes('陳明'), 'Traditional Chinese drawn');
  assert.ok(joined.includes('田中'), 'Japanese drawn');
  assert.ok(joined.includes('김민수'), 'Korean drawn');
  assert.ok(joined.includes('設計評審'), 'CJK meeting title drawn');
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2705\uFE0F]/u.test(joined), `emoji must be dropped from drawn text: ${joined}`);

  // Verify CJK glyphs actually wrote bright bitmap pixels into softCanvas in the bottom-left message region (y 230..270)
  // and bottom-right coding region (y 234..266), NOT hollow missing-glyph boxes.
  const countBright = (x0, y0, x1, y1) => {
    let n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (canvas.data[(y * W + x) * 4 + 1] > 120) n++;
      }
    }
    return n;
  };
  assert.ok(countBright(30, 230, 160, 270) > 80, 'CJK message bitmap pixels drawn in bottom-left pane');
  assert.ok(countBright(382, 210, 548, 268) > 30, 'CJK coding bitmap pixels drawn in joined bottom-right chamber');

  // Also ensure textFilter integration produces the same clean result.
  const dFiltered = dataMod.hudData(demoD, {
    now: NOW, offsetMinutes: OFFSET_MIN, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 2, active: 0, textFilter, ...homeMod.hudDemoInputs(NOW),
    messages: [{ from: '陳明', text: '午餐 🚀' }],
  });
  const c2 = renderMod.softCanvas();
  const f2 = renderMod.renderStyleFrame(style, hud, c2, demoD, dFiltered, { bridge: true, demo: true, userLevel: 15 });
  assert.deepEqual(plain(f2.report.warnings), []);
});

test('missing data draws dim and standard complication overrides swap cleanly', () => {
  const { hud, style } = makeHud();
  // Offline with missing weather, quotes, usage, messages, coding
  const emptyData = dataMod.hudData(style.design, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0,
    active: 0,
  });
  const cOff = renderMod.softCanvas();
  const fOff = renderMod.renderStyleFrame(style, hud, cOff, style.design, emptyData, { bridge: false, demo: false, userLevel: 15 });
  assert.deepEqual(plain(fOff.report.warnings), []);
  // Verify offline missing slots dimmed their brightness relative to online design.
  const dimmed = dataMod.drawnDesign(style.design, emptyData, hud, false);
  const origBar = style.design.slots.find(s => s.id === 'use_cl5h');
  const dimBar = dimmed.slots.find(s => s.id === 'use_cl5h');
  assert.ok(dimBar.brightness < origBar.brightness, 'offline bridge slot dims');
  const dimTemp = dimmed.slots.find(s => s.id === 'wx_temp');
  const origTemp = style.design.slots.find(s => s.id === 'wx_temp');
  assert.ok(dimTemp.brightness < origTemp.brightness, 'missing weather slot dims');

  // Swapping complications via Settings > HUD home overrides
  const overrides = catalog.parseOverrides(JSON.stringify({
    wx_hum: { field: 'battery.glasses', params: {} },
    use_ag: { field: 'battery.phone', params: {} },
    mkt_tkr: { field: 'ticker.change', params: { ticker: 'FBKM US' } },
    coding: { field: 'feed.agenda', params: {} },
  }), style.design, hud);
  assert.equal(Object.keys(overrides).length, 4, 'all four overrides accepted by catalog');
  const swapped = homeMod.demoDesign(catalog.applyOverrides(style.design, overrides));
  const dSwap = dataMod.hudData(swapped, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 3,
    active: 3,
    ...homeMod.hudDemoInputs(NOW),
  });
  const cSwap = renderMod.softCanvas();
  const fSwap = renderMod.renderStyleFrame(style, hud, cSwap, swapped, dSwap, { bridge: true, demo: true, userLevel: 15 });
  assert.deepEqual(plain(fSwap.report.warnings), []);
  const swapTexts = fSwap.report.texts.map(t => t.text).join(' | ');
  assert.ok(swapTexts.includes('76%'), 'swapped glasses battery rendered');
  assert.ok(swapTexts.includes('58%'), 'swapped phone battery bar rendered');
  assert.ok(swapTexts.includes('Supplier call'), 'swapped bottom-right agenda list rendered');
});

test('every text run meets contrast over dark level 1-2 fills on real canvas (Demo and NO MEETINGS)', () => {
  const { hud, style, textFilter } = makeHud();
  for (const id of ['robotomono', 'blexmono', 'chakra']) {
    const path = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    assert.ok(GlobalFonts.registerFromPath(path, hud.VFONTS[id].family), `load ${id}`);
  }
  const demoD = homeMod.demoDesign(style.design);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0,
    active: 0,
    textFilter,
    ...homeMod.hudDemoInputs(NOW),
  });
  const headerSlots = new Set(['clock', 'date', 'mtg_title', 'mtg_in', 'modules']);

  for (const [label, data] of [['Smoked Optics Demo', d], ['Smoked Optics no meetings', { ...d, meetings: [] }]]) {
    const canvas = createCanvas(W, H);
    const frame = renderMod.renderStyleFrame(style, hud, { ctx: canvas.getContext('2d') }, demoD, data, { bridge: true, demo: true, userLevel: 15, now: () => NOW });
    assert.deepEqual(plain(frame.report.warnings), []);
    const pixels = tilesToScreen(frame.tiles);
    // Rain Archive Blex Mono 400 small text meets >= 8 over L1-2 frosted fills; Chakra headers & rail meet >= 10.
    assertTextContrast(pixels, frame.report, { width: W, height: H, minContrast: 8, maxFill: 2, label });
    assertTextContrast(pixels, { ...frame.report, texts: frame.report.texts.filter(t => headerSlots.has(t.slot)) }, {
      width: W, height: H, minContrast: 10, maxFill: 2, label: `${label} headers`,
    });
  }
});

test('compact TR wing, seamlessly joined rail + 4-row wider BR console, and zero open-glass orb glow', () => {
  const { hud, style, textFilter } = makeHud();
  for (const id of ['robotomono', 'blexmono', 'chakra']) {
    const path = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    GlobalFonts.registerFromPath(path, hud.VFONTS[id].family);
  }
  const demoD = homeMod.demoDesign(style.design);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0,
    active: 0,
    textFilter,
    ...homeMod.hudDemoInputs(NOW),
  });

  for (let ball = 0; ball < 6; ball++) {
    const canvas = createCanvas(W, H);
    const frame = renderMod.renderStyleFrame(style, hud, { ctx: canvas.getContext('2d') }, demoD, { ...d, ball }, {
      bridge: true, demo: true, userLevel: 15, now: () => NOW,
    });
    const screen = tilesToScreen(frame.tiles);

    if (ball === 0) {
      // 1. Shrunk TR wing leaves old dead strip x=416..438 and y=76..82 completely clear (L0).
      let oldTrDeadLit = 0;
      for (let y = 10; y <= 82; y++) {
        for (let x = 416; x <= 438; x++) if (screen[y * W + x] > 0) oldTrDeadLit++;
      }
      for (let y = 76; y <= 82; y++) {
        for (let x = 440; x <= 550; x++) if (screen[y * W + x] > 0) oldTrDeadLit++;
      }
      assert.equal(oldTrDeadLit, 0, 'shrunk TR wing leaves former empty margin clear glass');

      // 2. Rail and BR box are visually joined with zero open-glass gap across the junction (x=370..390 at y=264).
      for (let x = 370; x <= 390; x++) {
        assert.ok(screen[264 * W + x] > 0, `joined rail+BR fill must be unbroken at x=${x}, y=264`);
      }
      // Unbroken continuous bottom rim along y=271 from rail left curve to BR right curve.
      for (let x = 206; x <= 542; x++) {
        assert.ok(screen[271 * W + x] > 0, `continuous bottom edge must be unbroken at x=${x}, y=271`);
      }

      // 3. Coding chamber is wider (>= 150px text width), taller, and renders 4 distinct rows.
      const codingSlot = frame.report.slots.find(s => s.id === 'coding');
      assert.ok(codingSlot, 'coding slot present');
      assert.ok(codingSlot.box[2] - codingSlot.box[0] >= 150, `wider coding text width (${codingSlot.box[2] - codingSlot.box[0]}px >= 150px)`);
      assert.ok(codingSlot.box[3] - codingSlot.box[1] >= 48, `taller 4-row coding box (${codingSlot.box[3] - codingSlot.box[1]}px >= 48px)`);
      const codingYs = [...new Set(frame.report.texts.filter(t => t.slot === 'coding').map(t => Math.round(t.y0)))];
      assert.equal(codingYs.length, 4, `expected 4 distinct coding text rows (got ${codingYs.join(', ')})`);
    }

    // 4. Glow rule: zero orb bloom on open glass below the orb ring (y=276..287 beneath rail).
    let openGlassGlow = 0;
    for (let y = 276; y < H; y++) {
      for (let x = 195; x <= 385; x++) if (screen[y * W + x] > 0) openGlassGlow++;
    }
    assert.equal(openGlassGlow, 0, `no orb glow on open glass below rail at ball=${ball}`);
  }
});

test('role sizes, rail width, and panel footprints stay inside the Vector Ledger / Rain Archive scale range', () => {
  const { hud, style, textFilter } = makeHud();
  const demoD = homeMod.demoDesign(style.design);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0,
    active: 0,
    textFilter,
    ...homeMod.hudDemoInputs(NOW),
  });
  d.coding = [
    { state: 'waiting', ws: 'hud-home', text: 'Approve plan' },
    { state: 'done', ws: 'markets', text: 'Tests pass' },
  ];
  const frame = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), demoD, d, { bridge: true, demo: true, userLevel: 15, now: () => NOW });
  assert.deepEqual(plain(frame.report.warnings), []);
  // All Demo lines fit without ugly truncation at compact scale.
  assert.deepEqual(plain(frame.report.texts.filter(t => t.clipped).map(t => `${t.slot}:${t.text}`)), []);

  // Cap heights measured from non-descender text boxes per role (refs: Rain Archive 4.5..19.5, Vector Ledger 6.0..13.0 / rail 8.1).
  const capOf = slot => {
    const run = frame.report.texts.find(t => t.slot === slot && !/[gjpqy,;]/u.test(t.text));
    assert.ok(run, `non-descender text run for ${slot}`);
    return +(run.y1 - run.y0).toFixed(2);
  };
  const clockCap = capOf('clock');
  const dateCap = capOf('date');
  const mtgCap = capOf('mtg_title');
  const mtgInCap = capOf('mtg_in');
  const wxCap = capOf('wx_temp');
  const exCap = capOf('mkt_ex');
  const mktCap = capOf('mkt_idx1');
  const useCap = capOf('use_cl5h');
  const listCap = capOf('msgs');
  const railCap = capOf('modules');

  assert.ok(clockCap >= 13 && clockCap <= 19.5, `clock cap ${clockCap}px in [13, 19.5]`);
  for (const [name, cap] of [['date', dateCap], ['mtg_title', mtgCap], ['mtg_in', mtgInCap], ['mkt_ex', exCap]]) {
    assert.ok(cap >= 4.5 && cap <= 6.5, `${name} cap ${cap}px in [4.5, 6.5]`);
  }
  for (const [name, cap] of [['weather', wxCap], ['markets', mktCap], ['usage', useCap], ['lists', listCap]]) {
    assert.ok(cap >= 4.5 && cap <= 6.5, `${name} small text cap ${cap}px in [4.5, 6.5] (>= Rain Archive 4.5px floor)`);
  }
  assert.ok(railCap >= 4.5 && railCap <= 8.1, `rail cap ${railCap}px in [4.5, 8.1]`);

  // Compact rail footprint (Rain Archive 170px span, Vector Ledger 320px) and keep-clear margins.
  const railSlot = frame.report.slots.find(s => s.id === 'modules');
  const railW = railSlot.box[2] - railSlot.box[0];
  assert.ok(railW >= 165 && railW <= 190, `rail width ${railW}px compact near Rain Archive (170px)`);
});
