import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { hudHomeModules } from './hud-home-modules.mjs';
import { assertTextContrast } from './hud-contrast.mjs';

// The same app modules, font metrics, Demo mapping and panel quantizer that the glasses use.
function load(path, imports = {}) {
  const source = readFileSync(new URL(`../app/src/${path}.ts`, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {};
  new Function('exports', 'require', compiled)(exports, name => {
    assert.ok(name in imports, `${path} imports ${name}`);
    return imports[name];
  });
  return exports;
}

const glyphs = load('fonts/glyphs');
const prop = load('fonts/proportional');
const i18n = { t: key => key };
const text = load('text', { './i18n': i18n });
const fine = load('fine-text', { './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': prop });
const modules = hudHomeModules({ fine, glyphs, prop });
const { demoDesign, hudDemoInputs, HUD_DEMO_INDICES, HUD_DEMO_TICKERS } = modules['./hud-home/hud-home'];
const { hudRenderer, renderStyleFrame } = modules['./hud-home/hud-render'];
const { hudData, designMarkets, designNeeds } = modules['./hud-home/hud-data'];
const { applyOverrides } = modules['./hud-home/hud-catalog'];
const { hudTextFilter } = load('hud-home/hud-fonts', { '../fonts/glyphs': glyphs, '../fonts/proportional': prop,
  './vector-metrics': load('hud-home/vector-metrics') });
const style = load('hud-home/styles/smoked-strata-hybrid').smokedStrataHybrid();
const hud = hudRenderer(style.design);
const now = Date.parse('2026-12-11T13:32:00Z');
const { width, height } = fine.SCREEN;

for (const id of ['robotomono', 'blexmono']) {
  const path = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
  assert.ok(GlobalFonts.registerFromPath(path, hud.VFONTS[id].family), `load ${id}`);
}

function setup(overrides = {}) {
  const design = demoDesign(applyOverrides(style.design, overrides));
  const inputs = {
    ...hudDemoInputs(now, designMarkets(design)), now, offsetMinutes: 60,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], ball: 0,
    textFilter: hudTextFilter(Object.values(hud.FONTS)),
    messages: [{ from: 'Alex', text: 'Deck ready' }, { from: 'Priya', text: 'Lunch at 12' }, { from: 'Ops', text: 'Build passed' }],
  };
  const data = hudData(design, inputs);
  // The preview fills the two standard list rows with invented detail. The current
  // app supplies only the waiting count, so it cannot populate these detail strings.
  data.coding = [
    { state: 'waiting', ws: 'UI', text: 'Review' },
    { state: 'done', ws: 'CI', text: 'Passed' },
  ];
  return { design, data, inputs };
}

function render(design, data, bridge = true) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const { tiles, report } = renderStyleFrame(style, hud, { ctx }, design, data, { demo: true, bridge, now: () => now });
  const pixels = new Uint8Array(width * height);
  for (const [i, tile] of fine.FINE_TILES.entries()) {
    for (let y = 0; y < tile.height; y++) {
      const start = (tile.yPosition + y) * width + tile.xPosition;
      pixels.set(tiles[i].slice(y * tile.width, (y + 1) * tile.width), start);
    }
  }
  return { report, pixels };
}

test('full and long lists stay in their slots, with all three message and two coding rows present', () => {
  const { design, data, inputs } = setup();
  const long = 'a message with many words '.repeat(100);
  data.feed = hudData(design, { ...inputs, messages: Array.from({ length: 8 }, (_, i) => ({ from: `Sender ${i}`, text: long })) }).feed;
  data.meetings[0].title = long;
  data.coding = [...data.coding.map(c => ({ ...c, text: long })), { state: 'waiting', text: 'beyond limit' }];
  const { report } = render(design, data);
  assert.equal(report.slots.length, design.slots.length);
  assert.equal(report.texts.filter(t => t.slot === 'messages').length, 3);
  assert.equal(report.texts.filter(t => t.slot === 'coding').length, 4);
  assert.ok(report.texts.some(t => t.slot === 'meeting' && t.clipped && t.text.endsWith('…')));
  for (const { slot, text, x0, x1, y0, y1 } of report.texts) {
    const [l, t, r, b] = report.slots.find(s => s.id === slot).box;
    assert.ok(0 <= l && l <= x0 && x0 < x1 && x1 <= r && r <= width, `${slot}: ${text} x ${x0}–${x1}`);
    assert.ok(0 <= t && t <= y0 && y0 < y1 && y1 <= b && b <= height, `${slot}: ${text} y ${y0}–${y1}`);
  }
  assert.equal(report.warnings.length, 0);
});

test('the G2 frame has all 16 levels, a fully clear centre and at least 72% clear glass', () => {
  const { design, data } = setup();
  const { pixels, report } = render(design, data);
  for (let y = 89; y < 199; y++) assert.ok(pixels.slice(y * width + 198, y * width + 378).every(p => p === 0));
  const clearShare = pixels.filter(p => !p).length / pixels.length;
  assert.ok(clearShare >= 0.72, `clear share ${clearShare}`);
  assert.deepEqual([...new Set(pixels)].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i * 17));
  assert.deepEqual(report.texts.filter(t => t.clipped).map(t => t.slot), []);
  if (process.env.HUD_SMOKED_STRATA_PREVIEW === '1') {
    const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    pixels.forEach((green, i) => {
      image.data[i * 4 + 1] = green;
      image.data[i * 4 + 3] = 255;
    });
    ctx.putImageData(image, 0, 0);
    const folder = new URL('../.local/hud-styles/smoked-strata-hybrid/', import.meta.url);
    mkdirSync(folder, { recursive: true });
    writeFileSync(new URL('preview.png', folder), canvas.toBuffer('image/png'));
  }
});

test('Demo maps both indices and the paired ticker through the existing app mapper', () => {
  const { design, data } = setup({
    ticker: { field: 'ticker.price', params: { ticker: 'AAPL' } },
    'ticker-move': { field: 'ticker.change', params: { ticker: 'AAPL' } },
  });
  const { report } = render(design, data);
  const drawn = report.texts.map(t => t.text).join(' ');
  for (const [ticker] of [...HUD_DEMO_INDICES.slice(0, 2), ...HUD_DEMO_TICKERS.slice(0, 1)]) assert.ok(drawn.includes(ticker));
  assert.doesNotMatch(drawn, /\b(?:AAPL|NVDA|SPX|NDX)\b/);
  assert.equal(design.slots.find(s => s.id === 'ticker').params.ticker, design.slots.find(s => s.id === 'ticker-move').params.ticker);
});

test('mixed CJK and Latin draw real bitmap glyphs and omit emoji', () => {
  const { design, data, inputs } = setup();
  const mixed = hudData(design, { ...inputs, messages: [{ from: '香港', text: '你好 hello 🚀' }] });
  assert.equal(mixed.feed[0].text, '你好 hello');
  // Send an unfiltered emoji too to check the painter never delegates unsupported glyphs to Canvas.
  const { pixels, report } = render(design, { ...data, feed: [{ from: '香港', text: '你好 hello 🚀' }] });
  assert.equal(report.texts.find(t => t.slot === 'messages').text.trimEnd(), '香港: 你好 hello');
  const table = hud.FONTS.terminus.glyphs;
  const firstGlyph = table.split(';').find(entry => entry.startsWith('9999:'));
  assert.ok(firstGlyph);
  const [first] = report.texts.filter(t => t.slot === 'messages');
  const bitmap = Array.from({ length: 12 }, (_, row) =>
    Array.from({ length: 12 }, (_, col) => pixels[(first.y0 + row) * width + Math.round(first.x0) + col] === 14 * 17 ? '1' : '0').join(''));
  const glyphRows = firstGlyph.slice(-48).match(/.{4}/g).map(row => Number.parseInt(row, 16).toString(2).padStart(16, '0').slice(0, 12));
  assert.deepEqual(bitmap, glyphRows);
});

test('the layout subscribes to coding counts, swaps list fields and keeps missing readings dim', () => {
  assert.doesNotThrow(() => hud.validateDesign(style.design));
  assert.ok(designNeeds(style.design).coding);
  const { design, data } = setup({ messages: { field: 'feed.agenda', params: {} } });
  delete data.weather;
  delete data.usage;
  delete data.coding;
  const { pixels, report } = render(design, data);
  assert.ok(report.texts.some(t => t.slot === 'messages' && t.text.includes('Design review')));
  for (const slot of ['temp', 'claude-5h', 'coding', 'waiting']) {
    const [l, t, r, b] = report.slots.find(s => s.id === slot).box;
    for (let y = t; y < b; y++) assert.ok(pixels.slice(y * width + l, y * width + r).every(p => p <= 5 * 17), slot);
  }
});

test('every text run meets >= 10 contrast over dark level 1-2 fills (and inverse on knockout pills), including NO MEETINGS', () => {
  const { design, data } = setup();
  const demoFrame = render(design, data);
  const demoRows = assertTextContrast(demoFrame.pixels, demoFrame.report, { width, height, minContrast: 10, maxFill: 2, label: 'Smoked Strata Demo' });
  // Solid knockout pills (countdown, WAIT, active CODE) must render dark text on bright fill.
  for (const slot of ['countdown', 'coding', 'modules']) {
    assert.ok(demoRows.some(r => r.slot === slot && r.inverted && r.contrast >= 10), `${slot} has inverted knockout pill contrast >= 10`);
  }
  // Empty calendar ('NO MEETINGS' + 'NONE') must stay readable on the top-right frosted pane.
  const noMtgFrame = render(design, { ...data, meetings: [] });
  const noMtgRows = assertTextContrast(noMtgFrame.pixels, noMtgFrame.report, { width, height, minContrast: 10, maxFill: 2, label: 'Smoked Strata no meetings' });
  assert.ok(noMtgRows.some(r => r.slot === 'meeting' && r.text === 'NO MEETINGS' && r.contrast >= 10), 'NO MEETINGS readable');
  assert.ok(noMtgRows.some(r => r.slot === 'countdown' && r.text === 'NONE' && r.contrast >= 10), 'NONE readable');
});
