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

test('Phosphor Strata bounds all rows and ellipsizes long messages and alerts', () => {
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
    coding: Array.from({ length: 12 }, (_, i) => ({ state: i ? 'done' : 'waiting', ws: `Desk ${i}`, text: stress })),
  } });
  assert.equal(report.slots.length, design.slots.length);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.texts.filter(text => text.slot === 'messages' && text.clipped).length, 3);
  assert.equal(report.texts.filter(text => text.slot === 'coding' && text.clipped).length, 2);
  const boxes = new Map(report.slots.map(slot => [slot.id, slot.box]));
  for (const text of report.texts) {
    const [x0, y0, x1, y1] = boxes.get(text.slot);
    assert.ok(text.x0 >= x0 && text.x1 <= x1 && text.y0 >= y0 && text.y1 <= y1, JSON.stringify(text));
  }
});

test('Phosphor Strata leaves the sightline and at least 79% of the panel clear', () => {
  const { pixels, design, report } = phosphorPreview();
  assert.deepEqual(Array.from(report.texts.filter(text => text.clipped)), []);
  const { w, h } = design.global.keepClear;
  for (let y = (HEIGHT - h) / 2; y < (HEIGHT + h) / 2; y++) {
    assert.ok(pixels.subarray(y * WIDTH + (WIDTH - w) / 2, y * WIDTH + (WIDTH + w) / 2).every(p => p === 0));
  }
  const clear = pixels.filter(p => p === 0).length / pixels.length;
  assert.ok(clear >= 0.79 && clear < 0.87, `clear share ${clear}`);
  assert.ok(pixels.every(p => p % 17 === 0));
});

test('Phosphor Strata draws the app’s invented Demo securities even with real watchlist overrides', () => {
  const overridden = { ...style.design, slots: style.design.slots.map(slot => slot.field.startsWith('ticker.')
    ? { ...slot, params: { ticker: 'AAPL', symbol: 'AAPL US' } } : slot) };
  const { report } = phosphorPreview(undefined, { design: demoDesign(overridden) });
  const market = report.texts.filter(({ slot }) => slot.startsWith('index') || slot.startsWith('ticker'));
  const text = market.map(row => row.text).join(' ');
  assert.match(text, /DEMO500/);
  assert.match(text, /DEMOTECH/);
  assert.match(text, /FBKM US/);
  assert.doesNotMatch(text, /\b(?:AAPL|NVDA|SPX|NDX)\b/);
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
  assert.equal(at(400, 22), 1 * 17);
  assert.equal(at(195, 256), 1 * 17);
  assert.equal(at(333, 256), 15 * 17);
  assert.equal(report.texts.find(({ slot }) => slot === 'coding-waiting').text, '--');
});

test('Phosphor Strata meets >= 10 contrast over dark level 1-2 fills (Demo and NO MEETINGS) with only small urgent knockouts', () => {
  for (const id of ['robotomono', 'blexmono']) {
    const path = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    assert.ok(GlobalFonts.registerFromPath(path, hud.VFONTS[id].family), `load ${id}`);
  }
  const demo = phosphorPreview(createCanvas(WIDTH, HEIGHT).getContext('2d'));
  const demoRows = assertTextContrast(demo.pixels, demo.report, { width: WIDTH, height: HEIGHT, minContrast: 10, maxFill: 2, label: 'Phosphor Strata Demo' });
  // Big clock slab is now dark fill with bright text (NOT inverted); small urgent pills stay inverted.
  assert.ok(demoRows.some(r => r.slot === 'clock' && !r.inverted && r.fill <= 2 && r.contrast >= 10), 'clock uses dark fill + bright text');
  for (const slot of ['meeting-in', 'coding-waiting', 'rail']) {
    assert.ok(demoRows.some(r => r.slot === slot && r.inverted && r.contrast >= 10), `${slot} keeps small urgent knockout pill`);
  }
  const noMtg = phosphorPreview(createCanvas(WIDTH, HEIGHT).getContext('2d'), { data: { meetings: [] } });
  const noMtgRows = assertTextContrast(noMtg.pixels, noMtg.report, { width: WIDTH, height: HEIGHT, minContrast: 10, maxFill: 2, label: 'Phosphor Strata no meetings' });
  assert.ok(noMtgRows.some(r => r.slot === 'meeting-title' && r.text === 'NO MEETINGS' && r.contrast >= 10));
  assert.ok(noMtgRows.some(r => r.slot === 'meeting-in' && r.text === 'NONE' && !r.inverted && r.contrast >= 10));
});

test('Phosphor Strata represents live count-only Coding data once and honors a list swap', () => {
  const coding = Array.from({ length: 3 }, () => ({ state: 'waiting', ws: '', text: '' }));
  const { report } = phosphorPreview(undefined, { demo: false, data: { coding } });
  const displayed = id => Array.from(report.texts.filter(({ slot }) => slot === id), row => row.text);
  assert.deepEqual(displayed('coding'), ['Waiting']);
  assert.deepEqual(displayed('coding-waiting'), ['3']);

  const swapped = applyOverrides(style.design, { coding: { field: 'feed.agenda', params: {} } });
  const agenda = phosphorPreview(undefined, { design: swapped, demo: false });
  assert.deepEqual(Array.from(agenda.report.texts.filter(({ slot }) => slot === 'coding'), row => row.text),
    ['28M Design review', '118M Supplier ca…']);
});
