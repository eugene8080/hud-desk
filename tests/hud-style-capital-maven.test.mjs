// Capital Maven (track 1 HUD style; app/src/hud-home/styles/capital-maven.ts):
// standalone checks for HudStyle contract, Settings slot grouping (6 LLM bars + 6 stock boxes +
// paired bottom lists + upper-left market-hours clock), 24-hour 8-exchange market clock open/closed
// geometry, Demo securities (zero real tickers), 180x110 clear centre, CJK fallback with emoji dropped,
// missing-data dimming, complication swaps, and real-canvas contrast with zero glow on open glass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { appLoader } from './app-loader.mjs';
import { assertTextContrast } from './hud-contrast.mjs';

const appLoad = appLoader();
const fonts = appLoad('hud-home/hud-fonts.ts');
const catalog = appLoad('hud-home/hud-catalog.ts');
const dataMod = appLoad('hud-home/hud-data.ts');
const renderMod = appLoad('hud-home/hud-render.ts');
const homeMod = appLoad('hud-home/hud-home.ts');
const stylesIdx = appLoad('hud-home/styles/index.ts');
const capitalMavenMod = appLoad('hud-home/styles/capital-maven.ts');

const W = 576;
const H = 288;
const NOW = Date.parse('2026-12-11T13:32:00Z'); // Fri 13:32 UTC = 14:32 CET (LSE + XETRA open, NYSE opens in 58M)
const OFFSET_MIN = 60;

function makeHud() {
  const hud = renderMod.hudRenderer({ global: { font: 'blexmono', labelFont: 'blexmono' }, slots: [] });
  const style = capitalMavenMod.capitalMaven(hud);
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
      for (let x = 0; x < 288; x++) px[(oy + y) * W + (ox + x)] = tile[y * 288 + x];
    }
  }
  return px;
}

const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const plain = v => JSON.parse(JSON.stringify(v));

test('capitalMaven satisfies HudStyle contract, registers in track 1, and groups Settings slots cleanly', () => {
  const { hud, style } = makeHud();
  assert.equal(style.id, 'capital-maven');
  assert.equal(style.name, 'Capital Maven');
  assert.equal(style.track, 1);
  assert.equal(style.resetLabel, 'Capital Maven');
  assert.equal(style.post, undefined, 'zero glow on open glass');
  assert.ok(stylesIdx.HUD_STYLE_FACTORIES.some(f => f.id === 'capital-maven'), 'registered in HUD_STYLE_FACTORIES');

  const notes = [];
  const validated = hud.validateDesign(style.design, notes);
  assert.deepEqual(notes, []);
  assert.equal(validated.slots.length, 19);
  for (const s of validated.slots) {
    assert.ok(['dial', 'readout', 'bar', 'list', 'arc', 'modules'].includes(s.kind), `standard kind ${s.kind}`);
    assert.ok(hud.FIELD[s.field], `standard field ${s.field}`);
  }

  const rows = catalog.slotRows(validated);
  const barGroup = rows.find(r => r.layout === 'group' && r.position === 'lowerLeft' && r.kind === 'bar');
  const boxGroup = rows.find(r => r.layout === 'group' && r.position === 'upperRight' && r.kind === 'readout');
  const listPair = rows.find(r => r.layout === 'pair' && r.slots.map(s => s.id).join(',') === 'msgs,coding');
  assert.equal(barGroup?.slots.length, 6, '6 lower-left LLM bars grouped 1..6');
  assert.equal(boxGroup?.slots.length, 6, '6 right-side stock boxes grouped 1..6');
  assert.ok(listPair, 'bottom-left and bottom-right lists paired in Settings');
});

test('Demo mode renders top-left clock, compact 24h market clock + status line, 6 compact LLM bars, and 6 narrow stock boxes', () => {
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

  const f1 = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), demoD, d, { bridge: true, demo: true, userLevel: 15, now: () => NOW });
  const f2 = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), demoD, d, { bridge: true, demo: true, userLevel: 15, now: () => NOW });
  assert.deepEqual(plain(f1.report.warnings), []);
  assert.equal(f1.report.slots.length, 19);
  assert.deepEqual(plain(f1.tiles), plain(f2.tiles), 'deterministic output');

  // Top-left digital clock, compact module rail (~5.5px cap matching Smoked Optics 5.6px), compact LLM bars (<= 115px), and narrower 6 stock boxes (<= 74px).
  const timeBox = f1.report.slots.find(s => s.id === 'time').box;
  assert.ok(timeBox[0] <= 12 && timeBox[2] <= 84, `time sits in top-left corner (${timeBox.join(', ')})`);
  const modRun = f1.report.texts.find(t => t.slot === 'modules' && t.text === 'CODE');
  const modCap = +(modRun.y1 - modRun.y0).toFixed(2);
  assert.ok(modCap >= 5.2 && modCap <= 5.9, `module rail cap ${modCap}px matches Smoked Optics (5.6px)`);
  const modBox = f1.report.slots.find(s => s.id === 'modules').box;
  assert.equal(modBox[2] - modBox[0], 240, 'proportional module rail width (240px)');
  const barBox = f1.report.slots.find(s => s.id === 'use_1').box;
  assert.ok(barBox[2] - barBox[0] <= 115, `compact LLM bar width (${barBox[2] - barBox[0]}px <= 115px)`);
  const stkBox = f1.report.slots.find(s => s.id === 'stk_1').box;
  assert.ok(stkBox[0] >= 492 && stkBox[2] - stkBox[0] <= 74, `narrow stock box (${stkBox.join(', ')})`);

  const allText = f1.report.texts.map(t => t.text).join(' | ');
  for (const expected of [
    '14:32', 'CODE', 'MKTS', 'NYSE',
    '24', '06', '12', '18',
    'Open: XETRA, LSE · NYSE opens 58m',
    'CL 5H', 'CL 1W', 'CX 1W', 'CR PL', 'AG 5H', 'AG 1W',
    'FBKM US', 'CTSO HK', 'NWTR US', 'RLCD US', 'TLSP US', 'WWIM LN',
    'MSG', 'Alex:', 'atlas:', 'quartz:',
  ]) {
    assert.ok(allText.includes(expected), `expected "${expected}" in drawn texts (${allText})`);
  }
  // Per-exchange side table is gone.
  for (const removed of ['ASX', 'TSE', 'HKEX', 'SSE', 'NSDQ']) {
    assert.ok(!allText.includes(removed), `per-exchange side list label "${removed}" must not be drawn (${allText})`);
  }
  for (const forbidden of ['NVDA', '0700', 'AAPL', 'MSFT', 'AMZN', 'GOOGL', 'SPX', 'NDX']) {
    assert.ok(!allText.includes(forbidden), `real ticker/index "${forbidden}" must not appear in Demo mode (${allText})`);
  }

  // All-closed instant (Mon 04:00 HKT = Sun 20:00 UTC): "All closed · Sydney opens 3h"
  const closedAt = Date.parse('2026-12-13T20:00:00Z');
  const dClosed = dataMod.hudData(demoD, {
    now: closedAt, offsetMinutes: 480, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 0, active: 0, textFilter, ...homeMod.hudDemoInputs(closedAt),
  });
  const fClosed = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), demoD, dClosed, { bridge: true, demo: true, userLevel: 15, now: () => closedAt });
  assert.deepEqual(plain(fClosed.report.warnings), []);
  assert.ok(fClosed.report.texts.some(t => t.slot === 'mkt_clock' && t.text === 'All closed · Sydney opens 3h'),
    `expected all-closed status line (got ${fClosed.report.texts.filter(t => t.slot === 'mkt_clock').map(t => t.text).join(' | ')})`);
});

test('keeps 180x110 centre 100% clear across every rail ball position and preserves >= 85% clear glass', () => {
  const { hud, style, textFilter } = makeHud();
  for (const id of ['robotomono', 'blexmono']) {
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
  const kc = demoD.global.keepClear;
  const keep = [W / 2 - kc.w / 2, H / 2 - kc.h / 2, W / 2 + kc.w / 2, H / 2 + kc.h / 2];

  for (let ball = 0; ball < 6; ball++) {
    const canvas = createCanvas(W, H);
    const frame = renderMod.renderStyleFrame(style, hud, { ctx: canvas.getContext('2d') }, demoD, { ...d, ball }, {
      bridge: true, demo: true, userLevel: 15, now: () => NOW,
    });
    assert.deepEqual(plain(frame.report.warnings), []);
    for (const s of frame.report.slots) assert.equal(hits(s.box, keep), false, `slot ${s.id} enters keep-clear at ball=${ball}`);
    for (const t of frame.report.texts) assert.equal(hits([t.x0, t.y0, t.x1, t.y1], keep), false, `text "${t.text}" enters keep-clear`);

    const screen = tilesToScreen(frame.tiles);
    let centreLit = 0;
    let clearPx = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = screen[y * W + x];
        if (v === 0) clearPx++;
        if (x >= keep[0] && x < keep[2] && y >= keep[1] && y < keep[3] && v > 0) centreLit++;
      }
    }
    assert.equal(centreLit, 0, `180x110 centre must be 100% L0 clear at ball=${ball}`);
    assert.ok(clearPx / (W * H) >= 0.85, `clear glass ${(clearPx / (W * H) * 100).toFixed(1)}% >= 85%`);
  }
});

test('draws full 6-row wide lists with CJK fallback, drops emoji, dims missing data, and swaps complications cleanly', () => {
  const { hud, style, textFilter } = makeHud();
  const demoD = homeMod.demoDesign(style.design);
  const d = dataMod.hudData(demoD, {
    now: NOW,
    offsetMinutes: OFFSET_MIN,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ball: 1,
    active: 0,
    ...homeMod.hudDemoInputs(NOW),
    messages: [
      { from: '陳明', text: '午餐好嗎 🚀🎉' },
      { from: '田中', text: 'レビュー完了 👍' },
      { from: '김민수', text: '확인 부탁 🔥' },
      { from: 'Alexandria', text: 'Long line four checking clean clipping on the wide bottom left list in Capital Maven' },
      { from: 'Sam', text: 'Line five inside expanded bottom left list' },
      { from: 'Nora', text: 'Line six inside expanded bottom left list' },
      { from: 'Overflow7', text: 'Seventh line must not draw' },
    ],
    codingMessages: [
      { from: 'atlas', text: '需要確認變更 🔥' },
      { from: 'beacon', text: 'テスト完了 ✅' },
      { from: 'tandem', text: 'Third coding line rendered' },
      { from: 'quartz', text: 'Fourth coding line rendered' },
      { from: 'harbor', text: 'Fifth coding line rendered' },
      { from: 'meridian', text: 'Sixth coding line rendered' },
      { from: 'overflow7', text: 'Seventh coding line must not draw' },
    ],
  });

  const c = renderMod.softCanvas();
  const sf = renderMod.styleFrame(hud, dataMod.drawnDesign(demoD, d, hud, true), d, { bridge: true, demo: true, now: NOW });
  const report = style.draw(c.ctx, sf);
  assert.deepEqual(plain(report.warnings), []);
  const joined = report.texts.map(t => t.text).join(' ');
  assert.ok(joined.includes('陳明') && joined.includes('田中') && joined.includes('김민수') && joined.includes('Nora:'), '6 message rows including CJK');
  assert.ok(joined.includes('meridian:'), '6 coding rows rendered');
  assert.ok(!joined.includes('Overflow7') && !joined.includes('overflow7'), 'caps cleanly at 6 rows');
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2705\uFE0F]/u.test(joined), 'emoji dropped');

  // Verify CJK bitmap glyphs wrote real bright pixels in both bottom lists.
  const countBright = (x0, y0, x1, y1) => {
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (c.data[(y * W + x) * 4 + 1] > 120) n++;
    return n;
  };
  assert.ok(countBright(8, 215, 190, 286) > 80, 'CJK pixels drawn in bottom-left list');
  assert.ok(countBright(386, 215, 568, 286) > 40, 'CJK pixels drawn in bottom-right list');

  // Offline / missing data dims bridge & quote slots without warnings.
  const emptyData = dataMod.hudData(style.design, {
    now: NOW, offsetMinutes: OFFSET_MIN, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], ball: 0, active: 0,
  });
  const fOff = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), style.design, emptyData, { bridge: false, demo: false, userLevel: 15, now: () => NOW });
  assert.deepEqual(plain(fOff.report.warnings), []);

  // Complication overrides: custom exchange on clock, fallback numeric dial, battery bar, weather box, agenda list.
  const ov1 = catalog.parseOverrides(JSON.stringify({
    mkt_clock: { field: 'market.open', params: { exchange: 'SGX' } },
    use_6: { field: 'battery.phone', params: {} },
    stk_6: { field: 'weather.temp', params: {} },
    coding: { field: 'feed.agenda', params: {} },
  }), style.design, hud);
  assert.equal(Object.keys(ov1).length, 4);
  const d1 = homeMod.demoDesign(catalog.applyOverrides(style.design, ov1));
  const f1 = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), d1, dataMod.hudData(d1, {
    now: NOW, offsetMinutes: OFFSET_MIN, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], ball: 0, active: 0, textFilter, ...homeMod.hudDemoInputs(NOW),
  }), { bridge: true, demo: true, userLevel: 15, now: () => NOW });
  assert.deepEqual(plain(f1.report.warnings), []);
  const t1 = f1.report.texts.map(t => t.text).join(' | ');
  assert.ok(t1.includes('Open: XETRA, LSE') && t1.includes('58%') && t1.includes('21°') && t1.includes('Supplier call'));

  // Numeric fallback dial when user swaps mkt_clock away from market hours.
  const ov2 = catalog.parseOverrides(JSON.stringify({ mkt_clock: { field: 'battery.glasses', params: {} } }), style.design, hud);
  const d2 = homeMod.demoDesign(catalog.applyOverrides(style.design, ov2));
  const f2 = renderMod.renderStyleFrame(style, hud, renderMod.softCanvas(), d2, dataMod.hudData(d2, {
    now: NOW, offsetMinutes: OFFSET_MIN, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], ball: 0, active: 0, textFilter, ...homeMod.hudDemoInputs(NOW),
  }), { bridge: true, demo: true, userLevel: 15, now: () => NOW });
  assert.deepEqual(plain(f2.report.warnings), []);
  assert.ok(f2.report.texts.some(t => t.slot === 'mkt_clock' && t.text.includes('76%')));
});

test('primary Capital Maven text runs meet >= 8 contrast over pure black L0 open glass on real canvas', () => {
  const { hud, style, textFilter } = makeHud();
  for (const id of ['robotomono', 'blexmono']) {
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
  const canvas = createCanvas(W, H);
  const frame = renderMod.renderStyleFrame(style, hud, { ctx: canvas.getContext('2d') }, demoD, d, {
    bridge: true, demo: true, userLevel: 15, now: () => NOW,
  });
  assert.deepEqual(plain(frame.report.warnings), []);
  const pixels = tilesToScreen(frame.tiles);
  const primary = new Set(['time', 'mkt_clock', 'use_1', 'use_2', 'use_3', 'use_4', 'use_5', 'use_6', 'stk_1', 'stk_2', 'stk_3', 'stk_4', 'stk_5', 'stk_6', 'coding']);
  assertTextContrast(pixels, { ...frame.report, texts: frame.report.texts.filter(t => primary.has(t.slot)) }, {
    width: W, height: H, minContrast: 8, maxFill: 0, label: 'Capital Maven primary',
  });
});
