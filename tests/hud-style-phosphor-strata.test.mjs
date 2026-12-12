import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import * as pure from '../app/src/hud-home/hud-pure.mjs';
import { assertTextContrast } from './hud-contrast.mjs';

const modules = new Map([['hud-home/hud-pure.mjs', pure]]);
function load(file) {
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  const path = new URL(`../app/src/${file}`, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, {
    exports, Intl, Date, TextEncoder,
    require: name => {
      // Vite asset imports (fonts as data URLs): nothing to load in the VM.
      if (name.includes('?inline')) return { default: '' };
      const dependency = posix.join(posix.dirname(file), name);
      if (name.endsWith('.mjs')) return load(dependency);
      return load(existsSync(new URL(`../app/src/${dependency}.ts`, import.meta.url))
        ? `${dependency}.ts` : `${dependency}/index.ts`);
    },
  }, { filename: file });
  modules.set(file, exports);
  return exports;
}

const { phosphorStrata: style } = load('hud-home/styles/phosphor-strata.ts');
const { styleFrame, hudRenderer, softCanvas, panelPixels } = load('hud-home/hud-render.ts');
const { hudData, drawnDesign } = load('hud-home/hud-data.ts');
const { demoDesign, hudDemoInputs } = load('hud-home/hud-home.ts');
const { applyOverrides } = load('hud-home/hud-catalog.ts');
const hud = hudRenderer(style.design);
const now = Date.parse('2026-12-11T13:32:00Z');
const display = { now, offsetMinutes: 60, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], ball: 0 };
const WIDTH = 576, HEIGHT = 288;

// Share the fixture with local preview generation. The app's Demo mapper and quotes supply all market values.
export function phosphorPreview(ctx = softCanvas().ctx, changes = {}) {
  const design = changes.design ?? demoDesign(style.design);
  const inputs = {
    ...display, ...hudDemoInputs(now),
    messages: [{ from: 'Alex', text: 'Deck is ready' }, { from: 'Priya', text: 'Lunch 12:30?' }],
    ...changes.inputs,
  };
  const data = {
    ...hudData(design, inputs),
    coding: [
      { state: 'waiting', ws: 'Desk', text: 'Approve' },
      { state: 'done', ws: 'QA', text: 'Tests pass' },
    ],
    ...changes.data,
  };
  const bridge = changes.bridge ?? true;
  const frame = styleFrame(hud, drawnDesign(design, data, hud, bridge), data, { bridge, demo: changes.demo ?? true, now });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const report = style.draw(ctx, frame);
  const pixels = panelPixels(ctx.getImageData(0, 0, WIDTH, HEIGHT).data, design);
  return { report, pixels, design };
}

test('Phosphor Strata bounds all rows and ellipsizes long chat and coding messages', () => {
  const stress = 'A very long message from a project with a very long name. '.repeat(100);
  const canvas = softCanvas();
  const fill = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    assert.ok(x >= 0 && y >= 0 && w >= 0 && h >= 0 && x + w <= WIDTH && y + h <= HEIGHT, `fill ${[x, y, w, h]}`);
    fill(x, y, w, h);
  };
  const { report, design } = phosphorPreview(canvas.ctx, { data: {
    feed: Array.from({ length: 12 }, (_, i) => ({ from: `Sender ${i}`, text: stress })),
    meetings: [{ title: stress, inMin: 24 }],
    codingFeed: Array.from({ length: 12 }, (_, i) => ({ from: `Desk ${i}`, text: stress })),
  } });
  assert.equal(report.slots.length, design.slots.length);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.texts.filter(text => text.slot === 'messages' && text.clipped).length, 4);
  assert.equal(report.texts.filter(text => text.slot === 'coding' && text.clipped).length, 4);
  const boxes = new Map(report.slots.map(slot => [slot.id, slot.box]));
  for (const text of report.texts) {
    const [x0, y0, x1, y1] = boxes.get(text.slot);
    assert.ok(text.x0 >= x0 && text.x1 <= x1 && text.y0 >= y0 && text.y1 <= y1, JSON.stringify(text));
  }
});

test('Phosphor Strata leaves the sightline and at least 77% of the panel clear', () => {
  const { pixels, design, report } = phosphorPreview();
  assert.deepEqual(Array.from(report.texts.filter(text => text.clipped)), []);
  const { w, h } = design.global.keepClear;
  for (let y = (HEIGHT - h) / 2; y < (HEIGHT + h) / 2; y++) {
    assert.ok(pixels.subarray(y * WIDTH + (WIDTH - w) / 2, y * WIDTH + (WIDTH + w) / 2).every(p => p === 0));
  }
  const clear = pixels.filter(p => p === 0).length / pixels.length;
  assert.ok(clear >= 0.77 && clear < 0.88, `clear share ${clear}`);
  assert.ok(pixels.every(p => p % 17 === 0));
});

test('Phosphor Strata draws the app’s invented Demo securities even with real watchlist overrides', () => {
  const overridden = { ...style.design, slots: style.design.slots.map(slot => slot.field.startsWith('ticker.')
    ? { ...slot, params: { ticker: 'AAPL', symbol: 'AAPL US' } } : slot) };
  const { report } = phosphorPreview(undefined, { design: demoDesign(overridden) });
  const market = report.texts.filter(({ slot }) => slot.startsWith('market-bar-'));
  const text = market.map(row => row.text).join(' ');
  assert.match(text, /DEMO500/);
  assert.match(text, /DEMOTECH/);
  assert.match(text, /FBKM US/);
  assert.doesNotMatch(text, /\b(?:AAPL|NVDA|SPX|NDX|0700\.HK)\b/);
  assert.ok(market.every(row => !row.clipped));
});

test('Phosphor Strata draws bundled CJK glyph pixels and drops emoji and unsupported characters', () => {
  const canvas = softCanvas();
  const full = phosphorPreview(canvas.ctx, { data: { feed: [{ from: '', text: '你好世界 🎉 龘' }] } });
  const empty = phosphorPreview(undefined, { data: { feed: [{ from: '', text: '' }] } });
  const row = full.report.texts.find(({ slot }) => slot === 'messages');
  assert.equal(row.text, '你好世界');
  assert.equal(row.clipped, false);
  assert.ok(canvas.texts.every(({ text }) => !/[你好世界🎉龘]/u.test(text)), 'CJK uses bitmap glyphs');
  for (let n = 0; n < 4; n++) {
    const added = [];
    for (let y = row.y0; y < row.y1; y++) {
      for (let x = row.x0 + n * 13; x < row.x0 + n * 13 + 12; x++) {
        const offset = y * WIDTH + x;
        if (full.pixels[offset] > empty.pixels[offset]) added.push(x - row.x0 - n * 13 + (y - row.y0) * 12);
      }
    }
    assert.ok(added.length > 12, `glyph ${n} has strokes`);
    assert.ok(added.length < 80, `glyph ${n} has gaps`);
    assert.ok(added.some(index => {
      const x = index % 12, y = index / 12 | 0;
      return x > 1 && x < 10 && y > 1 && y < 10;
    }), `glyph ${n} has strokes inside its outline`);
  }
});

test('Phosphor Strata dims unavailable fields and uses the selected rail position', () => {
  const live = { design: style.design, demo: false, bridge: false,
    inputs: { ball: 4, active: 0, usage: {}, quotes: {}, weather: undefined },
    data: { meetings: undefined, coding: undefined } };
  const { report, pixels } = phosphorPreview(undefined, live);
  const at = (x, y) => pixels[y * WIDTH + x];
  // Offline meeting-in uses dark level-1 slab (no bright background wash); idle rail is level 1; selected AI pill is level 15.
  assert.equal(at(425, 22), 1 * 17);
  assert.equal(at(206, 258), 1 * 17);
  assert.equal(at(325, 258), 15 * 17);
  assert.equal(report.texts.find(({ slot }) => slot === 'coding').text, 'CODE --');
});

test('Phosphor Strata meets contrast over dark level 1-2 fills (Demo and NO MEETINGS) with only small urgent knockouts', () => {
  for (const id of ['robotomono', 'blexmono']) {
    const path = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    assert.ok(GlobalFonts.registerFromPath(path, hud.VFONTS[id].family), `load ${id}`);
  }
  const topSlots = new Set(['clock', 'date', 'temperature', 'conditions', 'humidity', 'meeting-in', 'meeting-title', 'exchange', 'rail']);
  const demo = phosphorPreview(createCanvas(WIDTH, HEIGHT).getContext('2d'));
  // Every run (including single-pass Blex Mono 400 lower bars/lists with open counters) meets >= 8 contrast over L1 fill.
  const demoRows = assertTextContrast(demo.pixels, demo.report, { width: WIDTH, height: HEIGHT, minContrast: 8, maxFill: 2, label: 'Phosphor Strata Demo' });
  // Top row + rail keep >= 10 contrast; big clock slab is dark fill + bright text; small urgent pills stay inverted.
  assertTextContrast(demo.pixels, { ...demo.report, texts: demo.report.texts.filter(t => topSlots.has(t.slot)) },
    { width: WIDTH, height: HEIGHT, minContrast: 10, maxFill: 2, label: 'Phosphor Strata Demo top' });
  assert.ok(demoRows.some(r => r.slot === 'clock' && !r.inverted && r.fill <= 2 && r.contrast >= 10), 'clock uses dark fill + bright text');
  for (const slot of ['meeting-in', 'rail']) {
    assert.ok(demoRows.some(r => r.slot === slot && r.inverted && r.contrast >= 10), `${slot} keeps small urgent knockout pill`);
  }
  const noMtg = phosphorPreview(createCanvas(WIDTH, HEIGHT).getContext('2d'), { data: { meetings: [] } });
  const noMtgRows = assertTextContrast(noMtg.pixels, noMtg.report, { width: WIDTH, height: HEIGHT, minContrast: 8, maxFill: 2, label: 'Phosphor Strata no meetings' });
  assert.ok(noMtgRows.some(r => r.slot === 'meeting-title' && r.text === 'NO MEETINGS' && r.contrast >= 10));
  assert.ok(noMtgRows.some(r => r.slot === 'meeting-in' && r.text === 'NONE' && !r.inverted && r.contrast >= 10));
});

test('Phosphor Strata folds count-only Coding data cleanly and honors a list swap', () => {
  const coding = Array.from({ length: 3 }, () => ({ state: 'waiting', ws: '', text: '' }));
  const alerts = applyOverrides(style.design, { coding: { field: 'feed.coding', params: {} } });
  const { report } = phosphorPreview(undefined, { design: alerts, demo: false, data: { coding } });
  const displayed = id => Array.from(report.texts.filter(({ slot }) => slot === id), row => row.text);
  assert.deepEqual(displayed('coding'), ['3 sessions waiting']);

  const swapped = applyOverrides(style.design, { coding: { field: 'feed.agenda', params: {} } });
  const agenda = phosphorPreview(undefined, { design: swapped, demo: false });
  assert.deepEqual(Array.from(agenda.report.texts.filter(({ slot }) => slot === 'coding'), row => row.text),
    ['28M Design review', '118M Supplier call']);
});

test('Phosphor Strata role sizes, rail width, and panel footprints stay inside the Vector Ledger / Rain Archive scale range', () => {
  const { report, pixels } = phosphorPreview(undefined, {
    inputs: { messages: [
      { from: 'Alex', text: 'Still on for lunch tomorrow?' },
      { from: 'Priya', text: 'Sent the deck, see page 4' },
      { from: 'Ops', text: 'Build 412 passed' },
      { from: 'Sam', text: 'Need a quick sign-off on v2' },
    ] },
    data: { coding: [
      { state: 'waiting', ws: 'hud-home', text: 'Approve plan' },
      { state: 'done', ws: 'markets', text: 'Tests pass' },
      { state: 'done', ws: 'reader', text: 'Dimming verified' },
      { state: 'waiting', ws: 'bridge', text: 'Check port 8443' },
    ] },
  });
  assert.deepEqual(Array.from(report.texts.filter(t => t.clipped), t => `${t.slot}:${t.text}`), []);
  assert.equal(report.texts.filter(t => t.slot === 'messages').length, 4, 'lower-left list draws 4 rows');
  assert.equal(report.texts.filter(t => t.slot === 'coding').length, 4, 'mirrored lower-right list draws 4 rows');

  // Cap heights measured from non-descender text boxes per role (refs: Rain Archive 4.5..19.5, Vector Ledger 6.0..13.0 / rail 8.1).
  const capOf = slot => {
    const run = report.texts.find(t => t.slot === slot && !/[gjpqy,;]/u.test(t.text));
    assert.ok(run, `non-descender text run for ${slot}`);
    return +(run.y1 - run.y0).toFixed(2);
  };
  const clockCap = capOf('clock');
  const dateCap = capOf('date');
  const wxCap = capOf('temperature');
  const mtgCap = capOf('meeting-title');
  const mtgInCap = capOf('meeting-in');
  const exCap = capOf('exchange');
  const mktCap = capOf('market-bar-1');
  const useCap = capOf('claude-5h');
  const listCap = capOf('messages');
  const railRuns = report.texts.filter(t => t.slot === 'rail');
  const railActiveCap = +(railRuns[0].y1 - railRuns[0].y0).toFixed(2);
  const railIdleCap = +(railRuns[1].y1 - railRuns[1].y0).toFixed(2);

  assert.ok(clockCap >= 13 && clockCap <= 19.5, `clock cap ${clockCap}px in [13, 19.5]`);
  for (const [name, cap] of [['date', dateCap], ['meeting-title', mtgCap], ['meeting-in', mtgInCap], ['exchange', exCap]]) {
    assert.ok(cap >= 4.5 && cap <= 6.5, `${name} cap ${cap}px in [4.5, 6.5]`);
  }
  for (const [name, cap] of [['weather', wxCap], ['markets', mktCap], ['usage', useCap], ['lists', listCap]]) {
    assert.ok(cap >= 4.5 && cap <= 6.5, `${name} small text cap ${cap}px in [4.5, 6.5] (>= Rain Archive 4.5px floor)`);
  }
  assert.ok(railActiveCap >= 4.5 && railActiveCap <= 8.1, `active rail cap ${railActiveCap}px in [4.5, 8.1]`);
  assert.ok(railIdleCap >= 4.5 && railIdleCap <= 8.1, `idle rail cap ${railIdleCap}px in [4.5, 8.1]`);

  // Compact rail footprint (174px vs Rain Archive 170px) and open glass share >= 77%.
  const railBox = report.slots.find(s => s.id === 'rail').box;
  const railW = railBox[2] - railBox[0];
  assert.ok(railW >= 165 && railW <= 190, `rail width ${railW}px compact near Rain Archive (170px)`);
  const clear = pixels.filter(p => p === 0).length / pixels.length;
  assert.ok(clear >= 0.77, `clear share ${(clear * 100).toFixed(1)}% >= 77%`);
});

test('Phosphor Strata mirrors lower-left bars and 4-row list to the right side and keeps right-panel -- bright', () => {
  for (const id of ['robotomono', 'blexmono']) {
    const path = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    GlobalFonts.registerFromPath(path, hud.VFONTS[id].family);
  }
  const demo = phosphorPreview(createCanvas(WIDTH, HEIGHT).getContext('2d'));
  const boxOf = id => demo.report.slots.find(s => s.id === id).box;
  const pairs = [
    ['claude-5h', 'market-bar-1'],
    ['claude-week', 'market-bar-2'],
    ['codex', 'market-bar-3'],
    ['cursor', 'market-bar-4'],
    ['antigravity', 'market-bar-5'],
    ['messages', 'coding'],
  ];
  for (const [lId, rId] of pairs) {
    const l = boxOf(lId), r = boxOf(rId);
    assert.equal(l[0] + r[2], WIDTH, `${lId}/${rId} mirrored outer edges`);
    assert.equal(l[2] + r[0], WIDTH, `${lId}/${rId} mirrored inner edges`);
    assert.equal(l[1], r[1], `${lId}/${rId} aligned top`);
    assert.equal(l[3], r[3], `${lId}/${rId} aligned bottom`);
  }
  // Right-side market bars show signed % moves and grow right-to-left (right end of track lit for positive & negative moves).
  const mktTexts = demo.report.texts.filter(t => t.slot.startsWith('market-bar-')).map(t => t.text).join(' ');
  assert.match(mktTexts, /\+2\.1%/);
  assert.match(mktTexts, /-2\.2%/);
  const r1 = boxOf('market-bar-4'); // CTSO HK -2.2% (negative move still draws bar magnitude from right end of track)
  const barTrackRight = r1[0] + 27 + 5 + (116 - 27 - 38 - 12) - 1;
  assert.equal(demo.pixels[(r1[1] + 4) * WIDTH + barTrackRight], 15 * 17, 'mirrored bar fills from right edge of track');

  // When markets and coding have missing ('--') data, mirrored right-side slots stay bright over dark L1 fill.
  const dashes = phosphorPreview(createCanvas(WIDTH, HEIGHT).getContext('2d'), {
    design: style.design, demo: false, bridge: true,
    inputs: { quotes: {}, usage: { claude5h: 12, claudeWeek: 45, codexWeek: 10, cursorPlan: 30, agyGemini5h: 5 } },
    data: { meetings: [], coding: undefined },
  });
  const rightSlots = new Set(['market-bar-1', 'market-bar-2', 'market-bar-3', 'market-bar-4', 'market-bar-5', 'coding']);
  const rightReport = { ...dashes.report, texts: dashes.report.texts.filter(t => rightSlots.has(t.slot)) };
  assert.ok(rightReport.texts.some(t => t.text.includes('--')), 'missing right-panel runs show --');
  assertTextContrast(dashes.pixels, rightReport, { width: WIDTH, height: HEIGHT, minContrast: 8, maxFill: 2, label: 'Phosphor Strata right --' });
});
