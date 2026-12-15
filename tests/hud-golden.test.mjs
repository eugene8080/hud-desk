import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
import { goldenHudTiles } from './hud-golden-fixture.mjs';

const load = appLoader({
  // The perspective renderer uses scratch canvases for supersampled outlines.
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});
const { createHudHome } = load('hud-home/hud-home');
const { renderStyleFrame } = load('hud-home/hud-render');
const { HUD_CRISP_START, hudMaskInk } = load('hud-home/hud-crisp');
const { hudData } = load('hud-home/hud-data');
const { SCREEN, FINE_TILES, INK_MAX, scaleGlassPixels } = load('fine-text');
const { width, height } = SCREEN;
const now = Date.parse('2026-12-11T13:32:00Z');
const target = new URL('./golden/hud/', import.meta.url);
const diagnostics = new URL('../.local/golden-diff/', import.meta.url);
const update = process.argv.includes('--update');

const home = createHudHome({
  now: () => now,
  offsetMinutes: () => 60,
  modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
  active: () => 'coding',
  demo: () => true,
  bridge: () => false,
  inkLevel: () => INK_MAX,
  canvas: () => ({ ctx: createCanvas(width, height).getContext('2d') }),
  readers: {},
  changed() {},
}, registeredHudStyleIds(load));
for (const { id, family } of Object.values(home.hud.VFONTS)) {
  const font = new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url);
  assert.ok(GlobalFonts.registerFromPath(fileURLToPath(font), family), `Failed to register HUD font ${id}`);
}

function renderPixels(id, ink = INK_MAX, crisp = false, listening = false) {
  home.setStyle(id);
  const base = home.frame(ink, crisp).tiles;
  const tiles = listening ? goldenHudTiles(home, base) : base;
  const pixels = Buffer.alloc(width * height);
  // Reassemble the same 16-level pixels that the app sends to the glasses.
  for (const [i, tile] of FINE_TILES.entries()) {
    const bytes = Buffer.from(tiles[i]);
    for (let y = 0; y < tile.height; y++) {
      const row = y * tile.width;
      const offset = (tile.yPosition + y) * width + tile.xPosition;
      bytes.copy(pixels, offset, row, row + tile.width);
    }
  }
  return pixels;
}

function panelPng(pixels) {
  return sharp(pixels, { raw: { width, height, channels: 1 } }).toColourspace('b-w').png();
}

test('combined weather keeps the full Fahrenheit temperature on narrow readouts at every text size', () => {
  for (const style of home.styles()) {
    const slots = style.design.slots.filter(slot => slot.kind === 'readout' && /^weather\.(temp|cond)$/.test(slot.field));
    if (!slots.length) slots.push(...style.design.slots.filter(slot => slot.id === 'nyse'));
    for (const slot of slots) for (const textSize of ['normal', 'large', 'larger']) {
      const design = { ...style.design, slots: style.design.slots.map(s => s.id === slot.id ? { ...s, field: 'weather.summary', params: {} } : s) };
      const data = hudData(design, { ...home.inputs(), weather: { temp: -99.6, unit: 'f', cond: 'cloud', code: 2 } });
      const ctx = createCanvas(width, height).getContext('2d');
      const { report } = renderStyleFrame(style, home.hud, { ctx }, design, data, { bridge: false, demo: true, textSize, userLevel: 1 });
      assert.ok(report.texts.some(t => t.slot === slot.id && t.text.includes('-100°F')), `${style.id} ${slot.id} ${textSize}`);
    }
  }
});

test('two-row weather cluster fits the top-right and ticker boxes in Day, Night and dimming 14', () => {
  for (const [styleId, tickerId, tickerHeight] of [['vector-ledger', 'tcnt', 21], ['capital-maven', 'stk_1', 23]]) {
    const style = home.styles().find(s => s.id === styleId);
    for (const id of ['nyse', tickerId]) {
      const design = { ...style.design, slots: style.design.slots.map(s => s.id === id ? { ...s, field: 'weather.cluster', params: {} } : s) };
      const data = hudData(design, { ...home.inputs(), weather: { temp: 15.6, cond: 'cloud', code: 2, humidity: 100, rain: 98 } });
      for (const textSize of ['normal', 'large', 'larger']) for (const mode of [{}, { night: true }, { userLevel: 1 }]) {
        const ctx = createCanvas(width, height).getContext('2d');
        const { report, tiles } = renderStyleFrame(style, home.hud, { ctx }, design, data, { ...mode, bridge: false, demo: true, textSize });
        const [x0, y0, x1, y1] = report.slots.find(s => s.id === id).box;
        assert.deepEqual([x1 - x0, y1 - y0], id === 'nyse' ? [52, 17] : [70, tickerHeight]);
        const texts = report.texts.filter(t => t.slot === id);
        assert.deepEqual(Array.from(texts, t => t.text), textSize === 'larger' ? ['16°', '100%'] : ['16°', '100%', '98%']);
        assert.ok(texts[0].y1 < texts[1].y0);
        assert.ok(texts.every(t => t.x0 >= x0 && t.x1 <= x1 && t.y0 >= y0 && t.y1 <= y1));
        if (mode.userLevel) assert.deepEqual([...new Set(tiles.flat())].sort((a, b) => a - b), [0, 34]);
      }
    }
  }
});

for (const style of home.styles()) {
  const { id } = style;
  test(`Unavailable and empty calendars are distinct in ${id}`, () => {
    const hasList = style.design.slots.some(slot => slot.kind === 'list');
    const design = { ...style.design, slots: style.design.slots.map(slot => (hasList
      ? (slot.kind === 'list' ? { ...slot, field: 'feed.agenda' } : slot)
      : (slot.id === 'wx_cond' ? { ...slot, field: 'meeting.title' } : slot))) };
    const base = { now, offsetMinutes: 60, modules: ['reader'], ball: 0 };
    const draw = (agenda, bridge) => {
      const data = hudData(design, { ...base, agenda });
      const ctx = createCanvas(width, height).getContext('2d');
      return renderStyleFrame(style, home.hud, { ctx }, design, data, { bridge, now: () => now }).report.texts;
    };
    const empty = draw([], true);
    assert.ok(empty.some(run => /NO MEETINGS/i.test(run.text)), id);
    for (const bridge of [false, true]) {
      const unavailable = draw(undefined, bridge);
      assert.ok(unavailable.some(run => /--$/.test(run.text)), id);
      assert.ok(!unavailable.some(run => /NO MEETINGS|^NONE$/i.test(run.text)), id);
    }
  });

  test(`Demo HUD golden image: ${id}`, async () => {
    const actual = renderPixels(id, INK_MAX, false, true);
    const reference = new URL(`${id}.png`, target);
    if (update) {
      await mkdir(target, { recursive: true });
      await panelPng(actual).toFile(fileURLToPath(reference));
      return;
    }

    const png = await readFile(reference).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      assert.fail(`Missing tests/golden/hud/${id}.png. Run npm run golden:update to create it.`);
    });
    const { data: expected, info } = await sharp(png).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height, info.channels], [width, height, 1], `Invalid golden dimensions for ${id}`);
    if (actual.equals(expected)) return;

    let changed = 0;
    const diff = Buffer.alloc(actual.length * 3);
    for (let i = 0; i < actual.length; i++) {
      const rgb = i * 3;
      if (actual[i] !== expected[i]) {
        changed++;
        diff[rgb] = 255;
      } else {
        diff.fill(actual[i] >> 2, rgb, rgb + 3);
      }
    }
    await mkdir(diagnostics, { recursive: true });
    await Promise.all([
      panelPng(actual).toFile(fileURLToPath(new URL(`${id}-actual.png`, diagnostics))),
      sharp(diff, { raw: { width, height, channels: 3 } }).png().toFile(fileURLToPath(new URL(`${id}-diff.png`, diagnostics))),
    ]);
    assert.fail(`${id}: ${changed} changed pixels out of ${actual.length}. See .local/golden-diff/${id}-{actual,diff}.png`);
  });

  test(`The crisp ${id} HUD keeps the same pixel mask at full brightness and dimming 10 through 14`, () => {
    const full = [...renderPixels(id)];
    const previous14 = full.map(byte => Math.round(byte / 255) * 17);
    assert.deepEqual([...new Set(previous14)].sort((a, b) => a - b), [0, 17], 'the shipped maximum dimming put all surviving pixels at L1');
    const mask = [...renderPixels(id, INK_MAX, true)];
    assert.deepEqual([...new Set(mask)].sort((a, b) => a - b), [0, 255]);
    const { report } = home.frame(INK_MAX, true);
    const rail = report.slots.find(slot => slot.kind === 'modules');
    const messageSlot = style.design.slots.find(slot => slot.field === 'feed.messages')
      ?? style.design.slots.find(slot => slot.field === 'messages.unread');
    const smallRuns = report.texts.filter(run => run.slot === rail?.id || run.slot === messageSlot?.id);
    assert.ok(smallRuns.some(run => run.slot === rail?.id), `${id} rail text is present`);
    assert.ok(smallRuns.some(run => run.slot === messageSlot?.id), `${id} message text is present`);
    for (const run of smallRuns) {
      let lit = 0;
      for (let y = Math.max(0, Math.floor(run.y0)); y < Math.min(height, Math.ceil(run.y1)); y++) {
        for (let x = Math.max(0, Math.floor(run.x0)); x < Math.min(width, Math.ceil(run.x1)); x++) lit += Number(mask[y * width + x] !== 0);
      }
      assert.ok(lit > 0, `${id} ${run.slot} "${run.text}" has solid strokes`);
    }
    for (let level = HUD_CRISP_START; level >= 1; level--) {
      const pixels = renderPixels(id, level);
      assert.ok(pixels.every((byte, i) => byte === (mask[i] ? (level + 1) * 17 : 0)), `dimming ${INK_MAX - level}`);
    }
  });

  test(`Night HUD stays visible at Extra dimming 12 through 14 in ${id}`, () => {
    home.setNightMode('on');
    const full = [...renderPixels(id)];
    let prior = full;
    for (const setting of [12, 13, 14]) {
      const pixels = [...renderPixels(id, INK_MAX - setting)];
      assert.ok(pixels.every((pixel, i) => pixel === (prior[i] ? hudMaskInk(INK_MAX - setting, true) : 0)));
      assert.ok(pixels.some(pixel => pixel >= 34));
      prior = pixels;
    }
    home.setNightMode('off');
    if (id === 'prism-chassis') {
      const { prismDockBounds, PRISM_NIGHT_OUTLINE_LEVEL } = load('hud-home/styles/prism-chassis');
      const { top } = prismDockBounds('full');
      // The dock's long edge and angled shoulder are a continuous one-pixel run even at setting 14.
      const outline = hudMaskInk(INK_MAX, true);
      assert.equal(PRISM_NIGHT_OUTLINE_LEVEL, 8);
      for (let x = 198; x <= 377; x++) assert.equal(full[Math.floor(top + 0.5) * width + x], outline);
      for (let step = 0; step <= 10; step++) {
        const offset = (Math.floor(top + 0.5) + step) * width + 377 + step;
        assert.equal(full[offset], outline);
        assert.equal(prior[offset], 34);
      }
    }
  });
}

test('the Extra dimming curve stays monotonic for every pixel at every setting', () => {
  const raw = Array.from({ length: 16 }, (_, level) => level * 17);
  let prior = raw;
  for (let ink = 14; ink >= 1; ink--) {
    const pixels = scaleGlassPixels(raw, ink);
    assert.equal(pixels[0], 0);
    assert.ok(pixels.every((byte, i) => byte <= prior[i] && byte !== 17));
    assert.ok(pixels.every((byte, i) => i === 0 || byte >= pixels[i - 1]));
    prior = pixels;
  }
});
