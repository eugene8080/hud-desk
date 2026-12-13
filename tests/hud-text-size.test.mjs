// HUD text size (Normal / Large / Larger; Eugene, 2026-12-13):
// Verifies one global phone preference across all 7 HUD styles, 9-language translations within the 24-byte
// glasses menu limit, phone Settings > HUD home dropdown, Normal byte-for-byte golden match, Large (+15%) and
// Larger (+30%) small-text scaling while clock & date stay fixed, Scientifica -> smooth Blex Mono transition
// with CJK support, 0 clipped Demo lines, 100% clear centre, and real-canvas contrast checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader } from './app-loader.mjs';
import { assertTextContrast } from './hud-contrast.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const load = appLoader({
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});

const i18n = load('i18n.ts');
const catalog = load('hud-home/hud-catalog.ts');
const renderMod = load('hud-home/hud-render.ts');
const homeMod = load('hud-home/hud-home.ts');
const weatherMod = load('hud-home/hud-weather.ts');
const phoneHudMod = load('hud-home/phone-hud.ts');
const { SCREEN, FINE_TILES, INK_MAX } = load('fine-text.ts');

const { width: W, height: H } = SCREEN;
const NOW = Date.parse('2026-12-11T13:32:00Z');
const plain = v => JSON.parse(JSON.stringify(v));

function makeHome(over = {}) {
  const home = homeMod.createHudHome({
    now: () => NOW,
    offsetMinutes: () => 60,
    modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    active: () => 'coding',
    demo: () => true,
    bridge: () => false,
    inkLevel: () => INK_MAX,
    canvas: () => ({ ctx: createCanvas(W, H).getContext('2d') }),
    readers: {
      provider: () => 'demo', quotas: () => [], quotesFor: async () => [],
      readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [],
      readAgenda: async () => [], readUsage: async () => ({}), readMailUnread: async () => null,
      readCoding: async () => [], readWeather: async () => null, readBatteries: async () => ({}),
    },
    changed() {},
    setTimer: () => 0,
    clearTimer() {},
    ...over,
  });
  for (const { id, family } of Object.values(home.hud.VFONTS)) {
    const fontPath = fileURLToPath(new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url));
    GlobalFonts.registerFromPath(fontPath, family);
  }
  return home;
}

function tilesToPanel(tiles) {
  const pixels = Buffer.alloc(W * H);
  for (const [i, tile] of FINE_TILES.entries()) {
    const bytes = Buffer.from(tiles[i]);
    for (let y = 0; y < tile.height; y++) {
      bytes.copy(pixels, (tile.yPosition + y) * W + tile.xPosition, y * tile.width, (y + 1) * tile.width);
    }
  }
  return pixels;
}

test('HUD text size preference defaults to Normal, parses safely, and localizes within 24 UTF-8 bytes in all 9 languages', () => {
  assert.equal(catalog.HUD_TEXT_SIZE_KEY, 'hud-text-size');
  assert.deepEqual(plain(catalog.HUD_TEXT_SIZES), ['normal', 'large', 'larger']);
  assert.equal(catalog.DEFAULT_HUD_TEXT_SIZE, 'normal');
  assert.equal(catalog.parseHudTextSize(undefined), 'normal');
  assert.equal(catalog.parseHudTextSize(''), 'normal');
  assert.equal(catalog.parseHudTextSize('huge'), 'normal');
  assert.equal(catalog.parseHudTextSize('large'), 'large');
  assert.equal(catalog.parseHudTextSize('larger'), 'larger');
  assert.equal(catalog.hudTextSizeScale('normal'), 1);
  assert.equal(catalog.hudTextSizeScale('large'), 1.15);
  assert.equal(catalog.hudTextSizeScale('larger'), 1.3);

  const enc = new TextEncoder();
  const sizeKeys = ['hudTextSizeNormal', 'hudTextSizeLarge', 'hudTextSizeLarger'];
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const key of ['hudTextSizeLabel', 'hudTextSizeTitle', 'hudTextSizeMenu', ...sizeKeys]) {
      assert.ok(typeof dict[key] === 'string' && dict[key].trim().length > 0, `${lang}.${key} present`);
    }
    assert.ok(enc.encode(dict.hudTextSizeTitle).length <= 24, `${lang}.hudTextSizeTitle <= 24B: ${dict.hudTextSizeTitle}`);
    for (const sk of sizeKeys) {
      const rendered = dict.hudTextSizeMenu.replace('{0}', dict[sk]);
      assert.ok(enc.encode(rendered).length <= 24, `${lang} menu "${rendered}" (${enc.encode(rendered).length}B) <= 24B`);
    }
  }
});

test('Phone Settings > HUD home shows HUD text size directly under HUD style and persists across styles', async () => {
  const { document } = parseHTML('<html><body><div id="hud-style"></div><div id="hud-slots"></div><button id="hud-reset">Reset</button></body></html>');
  const home = makeHome();
  const w = weatherMod.createHudWeather({ fetch: async () => ({ ok: false }), now: () => NOW, geolocation: () => undefined, load: async () => '', save: async () => {}, locale: () => 'en-GB' });
  await w.load();
  const calls = [];
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => home.base,
    hud: () => home.hud,
    overrides: () => home.overrides(),
    save: async next => { home.setOverrides(plain(next)); card.render(); },
    styles: () => home.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective })),
    style: () => home.style().id,
    setStyle: async id => { home.setStyle(id); card.render(); },
    textSize: () => home.textSize(),
    setTextSize: async next => { calls.push(next); home.setTextSize(next); card.render(); },
    provider: () => 'demo', providerName: () => 'Demo', watchlist: async () => [],
    checkTicker: async () => false, unavailable: () => new Set(), weather: w, weatherChanged: () => {},
  });
  card.render();

  const selects = [...document.querySelectorAll('#hud-style select')];
  assert.equal(selects.length, 3, 'HUD style + HUD text size + Night mode');
  assert.equal(selects[0].getAttribute('aria-label'), 'HUD style');
  assert.equal(selects[1].getAttribute('aria-label'), 'HUD text size');
  assert.deepEqual([...selects[1].options].map(o => o.value), ['normal', 'large', 'larger']);
  assert.equal([...selects[1].options].find(o => o.selected).value, 'normal');

  Object.defineProperty(selects[1], 'value', { configurable: true, get: () => 'larger' });
  selects[1].dispatchEvent(new document.defaultView.Event('change'));
  await Promise.resolve();
  assert.deepEqual(calls, ['larger']);
  assert.equal(home.textSize(), 'larger');

  // Switching HUD style keeps the same global HUD text size selected.
  home.setStyle('veil-meridian');
  card.render();
  const after = [...document.querySelectorAll('#hud-style select')];
  assert.equal(after.length, 4, 'HUD style + HUD text size + Night mode + Text perspective on Veil Meridian');
  assert.equal(after[1].getAttribute('aria-label'), 'HUD text size');
  assert.equal([...after[1].options].find(o => o.selected).value, 'larger');
});

test('all 7 HUD styles match Normal goldens byte-for-byte and render Large (+15%) and Larger (+30%) cleanly with fixed clock/date', async () => {
  const home = makeHome();
  const contrastContract = {
    'veil-meridian': { minContrast: 10, maxFill: 0 },
    'prism-chassis': { minContrast: 10, maxFill: 1 },
    'smoked-optics': { minContrast: 8, maxFill: 2 },
    'phosphor-strata': { minContrast: 8, maxFill: 2 },
    'capital-maven': { minContrast: 8, maxFill: 0, slots: new Set(['time', 'mkt_clock', 'use_1', 'use_2', 'use_3', 'use_4', 'use_5', 'use_6', 'stk_1', 'stk_2', 'stk_3', 'stk_4', 'stk_5', 'stk_6', 'coding']) },
  };
  const smallSlotOf = {
    'vector-ledger': 'msgs',
    'capital-maven': 'msgs',
    'rain-archive': 'msgs',
    'smoked-optics': 'msgs',
    'phosphor-strata': 'messages',
    'veil-meridian': 'msgs',
    'prism-chassis': 'msgs',
  };
  const clockSlotOf = {
    'vector-ledger': 'time',
    'capital-maven': 'time',
    'rain-archive': 'time',
    'smoked-optics': 'clock',
    'phosphor-strata': 'clock',
    'veil-meridian': 'time',
    'prism-chassis': 'time',
  };

  for (const style of home.styles()) {
    const { id } = style;
    home.setStyle(id);
    const kc = style.design.global.keepClear;
    const kx0 = Math.floor((W - kc.w) / 2), kx1 = Math.ceil((W + kc.w) / 2);
    const ky0 = Math.floor((H - kc.h) / 2), ky1 = Math.ceil((H + kc.h) / 2);

    const runHeight = (report, slotId) => {
      const r = report.texts.find(t => t.slot === slotId && t.text.trim().length > 1);
      assert.ok(r, `${id}: expected text run for slot ${slotId}`);
      return r.y1 - r.y0;
    };
    const runWidth = (report, slotId) => {
      const r = report.texts.find(t => t.slot === slotId && t.text.includes('Alex'));
      assert.ok(r, `${id}: expected Alex message run in ${slotId}`);
      return r.x1 - r.x0;
    };

    const frames = {};
    for (const size of ['normal', 'large', 'larger']) {
      home.setTextSize(size);
      const frame = home.frame();
      const pixels = tilesToPanel(frame.tiles);
      frames[size] = { frame, pixels };

      assert.deepEqual(plain(frame.report.warnings), [], `${id} (${size}): zero warnings`);
      assert.deepEqual(plain(frame.report.texts.filter(t => t.clipped).map(t => `${t.slot}:${t.text}`)), [], `${id} (${size}): zero clipped Demo lines`);

      let kcLit = 0;
      for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (pixels[y * W + x] > 0) kcLit++;
      assert.equal(kcLit, 0, `${id} (${size}): keep-clear centre 100% clear`);

      if (size === 'normal') {
        const refPath = new URL(`./golden/hud/${id}.png`, import.meta.url);
        const { data: expected } = await sharp(await readFile(refPath)).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
        assert.ok(pixels.equals(expected), `${id}: Normal must match golden byte-for-byte`);
      }

      const rule = contrastContract[id];
      if (rule) {
        const filtered = rule.slots
          ? { ...frame.report, texts: frame.report.texts.filter(t => rule.slots.has(t.slot)) }
          : frame.report;
        assertTextContrast(pixels, filtered, { width: W, height: H, minContrast: rule.minContrast, maxFill: rule.maxFill, label: `${id} (${size})` });
      }
    }

    // Clock stays the exact same height across Normal / Large / Larger.
    const cN = runHeight(frames.normal.frame.report, clockSlotOf[id]);
    const cL = runHeight(frames.large.frame.report, clockSlotOf[id]);
    const cX = runHeight(frames.larger.frame.report, clockSlotOf[id]);
    assert.ok(Math.abs(cL - cN) <= 1 && Math.abs(cX - cN) <= 1, `${id}: clock size fixed (${cN.toFixed(1)}, ${cL.toFixed(1)}, ${cX.toFixed(1)})`);

    // Date (where present) also stays the exact same height across Normal / Large / Larger.
    if (frames.normal.frame.report.texts.some(t => t.slot === 'date')) {
      const dN = runHeight(frames.normal.frame.report, 'date');
      const dL = runHeight(frames.large.frame.report, 'date');
      const dX = runHeight(frames.larger.frame.report, 'date');
      assert.ok(Math.abs(dL - dN) <= 1 && Math.abs(dX - dN) <= 1, `${id}: date size fixed (${dN.toFixed(1)}, ${dL.toFixed(1)}, ${dX.toFixed(1)})`);
    }

    // Small list text strictly grows Normal -> Large -> Larger.
    const sN = runWidth(frames.normal.frame.report, smallSlotOf[id]);
    const sL = runWidth(frames.large.frame.report, smallSlotOf[id]);
    const sX = runWidth(frames.larger.frame.report, smallSlotOf[id]);
    assert.ok(sL > sN * 1.05, `${id}: Large small text grows (${sN.toFixed(1)} -> ${sL.toFixed(1)})`);
    assert.ok(sX > sL * 1.05, `${id}: Larger small text grows further (${sL.toFixed(1)} -> ${sX.toFixed(1)})`);
  }
});

test('Vector Ledger at Large/Larger uses smooth Blex Mono (not scaled Scientifica) and draws CJK via bitmap fallback', () => {
  const home = makeHome({ demo: () => false, bridge: () => true });
  home.setStyle('vector-ledger');
  const design = home.design();
  const data = {
    ...home.data(),
    feed: [{ from: '陳明', text: '明天開會' }],
  };
  for (const size of ['large', 'larger']) {
    const probe = renderMod.softCanvas();
    const frame = renderMod.styleFrame(home.hud, design, data, { bridge: true, demo: false, now: NOW, textSize: size });
    const report = home.style().draw(probe.ctx, frame);
    assert.deepEqual(plain(report.warnings), []);
    const boxText = probe.texts.find(t => t.text.includes('FBKM') || t.text.includes('NVDA') || t.text.includes('MSG'));
    assert.ok(boxText, `Vector Ledger (${size}) emits smooth outline text`);
    assert.match(boxText.font, /HUDF-blexmono/, `Vector Ledger (${size}) switches Scientifica to smooth Blex Mono`);
    // CJK characters in the bottom-left list draw real bitmap pixels into softCanvas.
    let cjkPx = 0;
    for (let y = 195; y < 285; y++) for (let x = 0; x < 200; x++) if (probe.data[(y * W + x) * 4 + 1] > 100) cjkPx++;
    assert.ok(cjkPx > 40, `Vector Ledger (${size}) renders CJK bitmap fallback pixels (${cjkPx})`);
  }
});

test('Veil Meridian and Prism Chassis keep zero warnings, zero clipping, clear centre, and >= 10 contrast across Off/Subtle/Full at Large/Larger', () => {
  const home = makeHome();
  for (const id of ['veil-meridian', 'prism-chassis']) {
    home.setStyle(id);
    const kc = home.style().design.global.keepClear;
    const kx0 = Math.floor((W - kc.w) / 2), kx1 = Math.ceil((W + kc.w) / 2);
    const ky0 = Math.floor((H - kc.h) / 2), ky1 = Math.ceil((H + kc.h) / 2);
    for (const mode of ['off', 'subtle', 'full']) {
      home.setOverrides(catalog.withTextPerspective({}, mode));
      for (const size of ['large', 'larger']) {
        home.setTextSize(size);
        const frame = home.frame();
        const pixels = tilesToPanel(frame.tiles);
        assert.deepEqual(plain(frame.report.warnings), [], `${id} ${mode}/${size}: zero warnings`);
        assert.deepEqual(plain(frame.report.texts.filter(t => t.clipped).map(t => `${t.slot}:${t.text}`)), [], `${id} ${mode}/${size}: zero clipped Demo lines`);
        let kcLit = 0;
        for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (pixels[y * W + x] > 0) kcLit++;
        assert.equal(kcLit, 0, `${id} ${mode}/${size}: 100% clear centre`);
        if (id === 'prism-chassis' || mode !== 'off') {
          assertTextContrast(pixels, frame.report, { width: W, height: H, minContrast: 10, maxFill: id === 'prism-chassis' ? 1 : 0, label: `${id} ${mode}/${size}` });
        }
      }
    }
  }
});
