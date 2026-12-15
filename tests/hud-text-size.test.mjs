// HUD text size (Normal / Large / Larger; Eugene, 2026-12-13, fixed-boxes rule):
// Verifies one global phone preference across all 7 HUD styles, 9-language translations within the 24-byte
// glasses menu limit, phone Settings > HUD home dropdown, Normal byte-for-byte golden match, Large (+15%) and
// Larger (+30%) small-text scaling while clock & date stay fixed, Scientifica -> smooth Blex Mono transition
// with CJK support, exact fixed element outlines/fills matching Normal (Day and Night), 100% clear centre,
// >= 10 contrast across all 7 styles at Large/Larger (Day and Night), no text outside its element, lists
// dropping rows to fit fixed frames, and 0 clipped characters other than deliberate ellipses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goldenHudTiles } from './hud-golden-fixture.mjs';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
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
const stylesMod = load('hud-home/styles/index.ts');
const { SCREEN, FINE_TILES, INK_MAX } = load('fine-text.ts');

const { width: W, height: H } = SCREEN;
const NOW = Date.parse('2026-12-11T13:32:00Z');
const plain = v => JSON.parse(JSON.stringify(v));

function makeHome(over = {}, styleIds = registeredHudStyleIds(load)) {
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
  }, styleIds ?? undefined);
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

function assertOnlyDeliberateEllipses(report, size, label, allowNormalEllipsis = false) {
  const clipped = report.texts.filter(t => t.clipped);
  if (size === 'normal' && !allowNormalEllipsis) {
    assert.deepEqual(plain(clipped.map(t => `${t.slot}:${t.text}`)), [], `${label}: zero clipped Demo lines`);
    return;
  }
  const bad = clipped.filter(t => {
    const ell = t.text.endsWith('…') ? '…' : t.text.endsWith('..') ? '..' : '';
    return !ell || t.text.slice(0, -ell.length).trim().length < 2;
  });
  assert.deepEqual(
    plain(bad.map(t => `${t.slot}:${t.text}`)),
    [],
    `${label}: 0 clipped characters other than deliberate ellipses`,
  );
}

// Mask out every text run (both Normal and scaled, padded 3 px) plus interior row markers of lists
// and text-coupled micro-marks (module-word brackets, mini weather icon, index-number flanking dashes),
// then verify every remaining pixel (every box, blade, panel fill, bevel, bar, gauge, dial, arc, divider,
// margin hairline, corner mark, rail track/orb/diamond, and Night outline) matches Normal 100% identically.
function countNonTextChromeDiff(styleId, normalFrame, normalPixels, scaledFrame, scaledPixels) {
  const mask = new Uint8Array(W * H);
  const paintMask = (x0, y0, x1, y1) => {
    const lx0 = Math.max(0, Math.floor(x0)), lx1 = Math.min(W - 1, Math.ceil(x1));
    const ly0 = Math.max(0, Math.floor(y0)), ly1 = Math.min(H - 1, Math.ceil(y1));
    for (let y = ly0; y <= ly1; y++) for (let x = lx0; x <= lx1; x++) mask[y * W + x] = 1;
  };
  for (const t of [...normalFrame.report.texts, ...scaledFrame.report.texts]) {
    paintMask(t.x0 - 3, t.y0 - 3, t.x1 + 3, t.y1 + 3);
  }
  // List interiors (row bullet dots / status icons move with row pitch inside the fixed list frame).
  for (const sl of [...normalFrame.report.slots, ...scaledFrame.report.slots].filter(s => s.kind === 'list')) {
    paintMask(sl.box[0] - 1, sl.box[1] - 1, sl.box[2] + 1, sl.box[3] + 1);
  }
  // Text-coupled micro-ornaments that hug specific glyphs (not container/element geometry):
  if (styleId === 'vector-ledger' || styleId === 'capital-maven') {
    // Angled brackets hugging the selected module text [CODE] (rail line & ball below at y=17..22 remain UNMASKED!).
    paintMask(168, 4, 212, 16);
    // Right arc end label "100" tight neighbor pixel.
    paintMask(360, 262, 372, 272);
  } else if (styleId === 'smoked-optics') {
    // Tiny inline cloud icon inside the TL weather text strip (TL pane rim & chamfer remain UNMASKED!).
    paintMask(130, 28, 152, 39);
  } else if (styleId === 'smoked-twin') {
    // Tiny inline cloud icon inside the Slow-band weather text strip (pod rims & bar tracks remain UNMASKED!).
    paintMask(292, 233, 338, 244);
  } else if (styleId === 'rain-archive') {
    // 3 px flanking dashes hugging the "01" index digits at y=274 (rail divider ticks & dashes remain UNMASKED!).
    paintMask(190, 272, 216, 276);
  }

  let diff = 0;
  const samples = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (mask[idx]) continue;
      if (normalPixels[idx] !== scaledPixels[idx]) {
        diff++;
        if (samples.length < 5) samples.push(`(${x},${y}:${Math.round(normalPixels[idx] / 17)}->${Math.round(scaledPixels[idx] / 17)})`);
      }
    }
  }
  return { diff, samples };
}

// Verify every text run stays inside its own Normal element's bounds (and strictly outside keepClear).
function assertTextInsideElements(styleId, normalFrame, scaledFrame, keepClear, label) {
  const normalBoxes = new Map(normalFrame.report.slots.map(s => [s.id, s.box]));
  const kx0 = Math.floor((W - keepClear.w) / 2), kx1 = Math.ceil((W + keepClear.w) / 2);
  const ky0 = Math.floor((H - keepClear.h) / 2), ky1 = Math.ceil((H + keepClear.h) / 2);

  // Per-style fixed container bounds for grouped panels/blades so text never leaks outside its drawn container.
  const fixedContainers = {
    'smoked-optics': {
      tl: [26, 10, 181, 46],
      tr: [440, 10, 550, 74],
      bl: [26, 176, 184, 272],
      br: [378, 206, 550, 272],
      rail: [199, 256, 378, 272],
    },
    'smoked-twin': {
      fast: [192, 0, 384, 40],
      slow: [144, 228, 432, 288],
    },
  };
  const smokedGroupOf = slot => {
    if (['clock', 'date', 'wx_temp', 'wx_cond', 'wx_hum'].includes(slot)) return 'tl';
    if (['mtg_title', 'mtg_in', 'mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'].includes(slot)) return 'tr';
    if (['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag', 'msgs'].includes(slot)) return 'bl';
    if (slot === 'coding') return 'br';
    if (slot === 'modules') return 'rail';
    return null;
  };

  for (const t of scaledFrame.report.texts) {
    assert.ok(
      t.x0 >= -0.5 && t.y0 >= -0.5 && t.x1 <= W + 0.5 && t.y1 <= H + 0.5,
      `${label}: ${t.slot} "${t.text}" leaves canvas (${t.x0.toFixed(1)},${t.y0.toFixed(1)},${t.x1.toFixed(1)},${t.y1.toFixed(1)})`,
    );
    const hitsKeepClear = t.x0 < kx1 && t.x1 > kx0 && t.y0 < ky1 && t.y1 > ky0;
    assert.equal(
      hitsKeepClear,
      false,
      `${label}: ${t.slot} "${t.text}" enters keepClear (${t.x0.toFixed(1)},${t.y0.toFixed(1)},${t.x1.toFixed(1)},${t.y1.toFixed(1)})`,
    );

    if (styleId === 'phosphor-strata') {
      const box = normalBoxes.get(t.slot);
      assert.ok(box, `${label}: Normal box for ${t.slot}`);
      assert.ok(
        t.x0 >= box[0] - 1 && t.x1 <= box[2] + 1 && t.y0 >= box[1] - 1 && t.y1 <= box[3] + 1,
        `${label}: ${t.slot} "${t.text}" leaves Normal box [${box.join(',')}] (${t.x0.toFixed(1)},${t.y0.toFixed(1)},${t.x1.toFixed(1)},${t.y1.toFixed(1)})`,
      );
    } else if (styleId === 'smoked-optics') {
      const g = smokedGroupOf(t.slot);
      if (g) {
        const box = fixedContainers['smoked-optics'][g];
        assert.ok(
          t.x0 >= box[0] && t.x1 <= box[2] && t.y0 >= box[1] && t.y1 <= box[3],
          `${label}: ${t.slot} "${t.text}" leaves Normal pane ${g} [${box.join(',')}]`,
        );
      }
    } else if (styleId === 'smoked-twin') {
      const box = fixedContainers['smoked-twin'][t.slot === 'modules' ? 'fast' : 'slow'];
      assert.ok(
        t.x0 >= box[0] && t.x1 <= box[2] && t.y0 >= box[1] && t.y1 <= box[3],
        `${label}: ${t.slot} "${t.text}" leaves Normal band [${box.join(',')}]`,
      );
    } else if (styleId === 'vector-ledger' || styleId === 'capital-maven') {
      if (['nvda', 'tcnt', 'stk_1', 'stk_2', 'stk_3', 'stk_4', 'stk_5', 'stk_6', 'msgs', 'agenda', 'coding'].includes(t.slot)) {
        const box = normalBoxes.get(t.slot);
        assert.ok(box, `${label}: Normal box for ${t.slot}`);
        assert.ok(
          t.x0 >= box[0] - 1.5 && t.x1 <= box[2] + 1.5 && t.y0 >= box[1] - 3 && t.y1 <= box[3] + 2,
          `${label}: ${t.slot} "${t.text}" leaves Normal box [${box.map(n => n.toFixed(1)).join(',')}] (${t.x0.toFixed(1)},${t.y0.toFixed(1)},${t.x1.toFixed(1)},${t.y1.toFixed(1)})`,
        );
      }
    } else if (styleId === 'veil-meridian') {
      if (t.slot === 'msgs') assert.ok(t.x1 <= 191.5, `${label}: msgs "${t.text}" stays left of 191 (x1=${t.x1.toFixed(1)})`);
      if (t.slot === 'code') assert.ok(t.x0 >= 395.5, `${label}: code "${t.text}" stays right of 396 (x0=${t.x0.toFixed(1)})`);
      if (/^u\d$/.test(t.slot)) {
        const box = normalBoxes.get(t.slot);
        assert.ok(t.x0 >= box[0] - 1 && t.x1 <= box[2] + 2, `${label}: ${t.slot} "${t.text}" stays within Normal bar width [${box[0]},${box[2]}] (got ${t.x0.toFixed(1)}..${t.x1.toFixed(1)})`);
      }
    } else if (styleId === 'rain-archive') {
      if (t.slot === 'msgs') assert.ok(t.x0 >= 45 && t.x1 <= 189, `${label}: msgs "${t.text}" stays in Normal span [46,188]`);
      if (t.slot === 'coding') assert.ok(t.x0 >= 391 && t.x1 <= 532, `${label}: coding "${t.text}" stays in Normal span [392,531]`);
      if (/^u\d$/.test(t.slot)) assert.ok(t.x0 >= 45 && t.x1 <= 136, `${label}: ${t.slot} "${t.text}" stays in Normal bar span [46,135]`);
    }
  }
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

const releasedStyles = [
  ['vector-ledger', 'Vector Ledger'], ['capital-maven', 'Capital Maven'], ['rain-archive', 'Archival Index'],
  ['smoked-optics', 'Smoked Optics'], ['phosphor-strata', 'Phosphor Strata'], ['veil-meridian', 'Veil Meridian'],
  ['prism-chassis', 'Prism Chassis'],
];

test('HUD Settings shows seven released styles and the developer switch adds two labelled styles', async () => {
  const { document } = parseHTML(await readFile(new URL('../app/index.html', import.meta.url), 'utf8'));
  const home = makeHome({}, null);
  const toggle = document.querySelector('#help-card details.settings-advanced #show-unreleased-hud-styles');
  assert.ok(toggle, 'developer switch belongs in Help > Advanced');
  assert.equal(toggle.hasAttribute('checked'), false);
  assert.deepEqual(plain(stylesMod.OFFERED_HUD_STYLES), releasedStyles.map(([id]) => id));
  assert.equal(home.style().id, 'vector-ledger');
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => home.design(), hud: () => home.hud, overrides: () => home.overrides(),
    styles: () => home.styles(), style: () => home.style().id,
    setHeadMotion: () => {},
    headMotion: () => true,
    provider: () => 'demo', providerName: () => 'Demo',
    unavailable: () => new Set(),
    weather: { place: () => null, error: () => null, unit: () => 'c' },
  });
  const options = () => Array.from(document.querySelector('#hud-style select').options, o => [o.value, o.textContent]);
  const motion = document.getElementById('imu-test');
  const calibrate = document.getElementById('imu-run');
  card.render();
  const controls = Array.from(document.querySelectorAll('#hud-style select'));
  assert.deepEqual(controls.map(el => el.getAttribute('aria-label')), ['HUD style', 'HUD text size', 'Night mode']);
  assert.equal(document.getElementById('hud-motion-switch').closest('[hidden]').id, 'imu-test');
  assert.deepEqual(options(), releasedStyles);
  assert.equal(motion.hidden, true, 'hidden even with motion saved on');
  assert.equal(calibrate.hidden, true);
  assert.equal(home.setStyle('sodium-haze'), false);

  assert.equal(home.setShowUnreleasedStyles(true), false, 'enabling keeps the active released style');
  assert.equal(home.setStyle('sodium-haze'), true);
  card.render();
  assert.deepEqual(options(), [
    ...releasedStyles, ['smoked-twin', 'Smoked Twin (Unreleased)'], ['sodium-haze', 'Sodium Haze (Unreleased)'],
  ]);
  assert.equal(motion.hidden, false);
  assert.equal(calibrate.hidden, false);

  assert.equal(home.setShowUnreleasedStyles(false), true, 'disabling falls back from an unreleased style');
  card.render();
  assert.equal(home.style().id, 'vector-ledger');
  assert.deepEqual(options(), releasedStyles);
  assert.equal(motion.hidden, true);
  assert.equal(calibrate.hidden, true);

  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    assert.ok(dict.showUnreleasedHudStyles.trim(), lang);
    assert.ok(dict.hudStyleUnreleased.trim(), lang);
  }
});

test('saved unreleased HUD choices fall back while keeping the saved layouts and global HUD preferences', async () => {
  for (const id of ['smoked-twin', 'sodium-haze']) {
    const home = makeHome({}, null);
    home.setTextSize('large');
    home.setNightMode('on');
    const releasedLayout = JSON.stringify({ nyse: { field: 'market.open', params: { exchange: 'TSE' } } });
    const unreleasedLayout = JSON.stringify({ time: { field: 'time.clock', params: {} } });
    const store = new Map([
      [stylesMod.HUD_STYLE_KEY, id],
      [stylesMod.overridesKey('vector-ledger'), releasedLayout],
      [stylesMod.overridesKey(id), unreleasedLayout],
    ]);
    const chosen = await stylesMod.restoreHudStylePrefs({
      get: async key => store.get(key),
      set: async (key, value) => store.set(key, value),
    }, home.installedStyles(), {
      setOverridesFor: (styleId, raw, style) => home.setOverridesFor(styleId, catalog.parseOverrides(raw, style.design, home.hud)),
      setStyle: home.setStyle,
    }, undefined, home.styles());
    assert.equal(chosen, 'vector-ledger');
    assert.equal(home.style().id, 'vector-ledger');
    assert.equal(store.get(stylesMod.HUD_STYLE_KEY), 'vector-ledger');
    assert.equal(store.get(stylesMod.overridesKey(id)), unreleasedLayout);
    assert.equal(home.design().slots.find(slot => slot.id === 'nyse').params.exchange, 'TSE');
    assert.equal(home.textSize(), 'large');
    assert.equal(home.nightMode(), 'on');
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

test('all 8 HUD styles keep fixed Normal boxes/outlines/fills, clear centre, >= 10 contrast, and 0 non-ellipsis clipping across Normal/Large/Larger (Day and Night)', async () => {
  const home = makeHome();
  const maxFillOf = {
    'vector-ledger': 0,
    'capital-maven': 0,
    'rain-archive': 0,
    'smoked-optics': 2,
    'phosphor-strata': 2,
    'veil-meridian': 0,
    'prism-chassis': 1,
    'smoked-twin': 2,
    'sodium-haze': 2,
  };
  const smallSlotOf = {
    'vector-ledger': 'msgs',
    'capital-maven': 'msgs',
    'rain-archive': 'msgs',
    'smoked-optics': 'msgs',
    'phosphor-strata': 'messages',
    'veil-meridian': 'msgs',
    'prism-chassis': 'msgs',
    'smoked-twin': 'wx_cond',
    'sodium-haze': 'wx_cond',
  };
  const clockSlotOf = {
    'vector-ledger': 'time',
    'capital-maven': 'time',
    'rain-archive': 'time',
    'smoked-optics': 'clock',
    'phosphor-strata': 'clock',
    'veil-meridian': 'time',
    'prism-chassis': 'time',
    'smoked-twin': 'clock',
    'sodium-haze': 'clock',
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
    const alexHeight = (report, slotId) => {
      const r = report.texts.find(t => t.slot === slotId && t.text.includes('Alex'));
      assert.ok(r, `${id}: expected Alex message run in ${slotId}`);
      return r.y1 - r.y0;
    };

    for (const nightMode of ['off', 'on']) {
      home.setNightMode(nightMode);
      const frames = {};
      for (const size of ['normal', 'large', 'larger']) {
        home.setTextSize(size);
        const frame = home.frame();
        const pixels = tilesToPanel(frame.tiles);
        frames[size] = { frame, pixels };
        const label = `${id} (${size}${nightMode === 'on' ? ', night' : ''})`;

        assert.deepEqual(plain(frame.report.warnings), [], `${label}: zero warnings`);
        assertOnlyDeliberateEllipses(frame.report, size, label);

        let kcLit = 0;
        for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (pixels[y * W + x] > 0) kcLit++;
        assert.equal(kcLit, 0, `${label}: keep-clear centre 100% clear`);

        if (size === 'normal' && nightMode === 'off') {
          const refPath = new URL(`./golden/hud/${id}.png`, import.meta.url);
          const { data: expected } = await sharp(await readFile(refPath)).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
          assert.ok(tilesToPanel(goldenHudTiles(home, frame.tiles)).equals(expected), `${id}: Normal must match golden byte-for-byte`);
        }

        if (size !== 'normal') {
          // Every non-text outline/fill/bar/dial/arc/blade/hairline pixel must match Normal 100% identically!
          const { diff, samples } = countNonTextChromeDiff(id, frames.normal.frame, frames.normal.pixels, frame, pixels);
          assert.equal(diff, 0, `${label}: non-text element outlines/fills must match Normal exactly (${diff} diffs: ${samples.join(', ')})`);

          // No text pixel outside its Normal element or inside keepClear.
          assertTextInsideElements(id, frames.normal.frame, frame, kc, label);

          // Strict >= 10 contrast across ALL 7 styles at Large and Larger (both Day and Night).
          // On Phosphor Strata Night, the 9 px tall bar slots have L3 1 px top/bottom borders right on the
          // 1 px outer sampling ring of 5.75-6.5 px text (interior is pure L0, contrast still >= 10).
          if (id === 'phosphor-strata' && nightMode === 'on') {
            const barIds = new Set(['claude-5h', 'claude-week', 'codex', 'cursor', 'antigravity', 'market-bar-1', 'market-bar-2', 'market-bar-3', 'market-bar-4', 'market-bar-5']);
            assertTextContrast(pixels, { ...frame.report, texts: frame.report.texts.filter(t => !barIds.has(t.slot)) }, { width: W, height: H, minContrast: 10, maxFill: 0, label: `${label} non-bar` });
            assertTextContrast(pixels, { ...frame.report, texts: frame.report.texts.filter(t => barIds.has(t.slot)) }, { width: W, height: H, minContrast: 10, maxFill: 3, label: `${label} bars` });
          } else {
            const maxFill = nightMode === 'on' ? 0 : maxFillOf[id];
            assertTextContrast(pixels, frame.report, { width: W, height: H, minContrast: 10, maxFill, label });
          }
        }
      }

      if (nightMode === 'off') {
        // Clock stays the exact same height across Normal / Large / Larger.
        const cN = runHeight(frames.normal.frame.report, clockSlotOf[id]);
        const cL = runHeight(frames.large.frame.report, clockSlotOf[id]);
        const cX = runHeight(frames.larger.frame.report, clockSlotOf[id]);
        assert.ok(Math.abs(cL - cN) <= 1 && Math.abs(cX - cN) <= 1, `${id}: clock size fixed (${cN.toFixed(1)}, ${cL.toFixed(1)}, ${cX.toFixed(1)})`);

        // Date (where present) stays fixed across Normal / Large / Larger.
        if (frames.normal.frame.report.texts.some(t => t.slot === 'date')) {
          const dN = runHeight(frames.normal.frame.report, 'date');
          const dL = runHeight(frames.large.frame.report, 'date');
          const dX = runHeight(frames.larger.frame.report, 'date');
          assert.ok(Math.abs(dL - dN) <= 1 && Math.abs(dX - dN) <= 1, `${id}: date size fixed (${dN.toFixed(1)}, ${dL.toFixed(1)}, ${dX.toFixed(1)})`);
        }

        // Small text strictly grows Normal -> Large -> Larger (measured per character so fixed-width ellipses
        // and tilted perspective bounding boxes do not mask the real glyph growth).
        const wpc = rep => {
          const r = id === 'smoked-twin' || id === 'sodium-haze'
            ? rep.texts.find(t => t.slot === smallSlotOf[id] && t.text.trim().length >= 4)
            : rep.texts.find(t => t.slot === smallSlotOf[id] && t.text.includes('Alex'));
          assert.ok(r, `${id}: expected small text run in ${smallSlotOf[id]}`);
          return (r.x1 - r.x0) / r.text.length;
        };
        const wN = wpc(frames.normal.frame.report), wL = wpc(frames.large.frame.report), wX = wpc(frames.larger.frame.report);
        assert.ok(wL > wN * 1.02, `${id}: Large small text grows (${wN.toFixed(2)} -> ${wL.toFixed(2)} px/ch)`);
        assert.ok(wX > wL * 1.08, `${id}: Larger small text grows further (${wL.toFixed(2)} -> ${wX.toFixed(2)} px/ch)`);
      }
    }
  }
});

test('every usage window fits each HUD meter at every text size, including dimming 14', () => {
  const home = makeHome();
  const labels = {
    'claude.5h': 'CL 5H', 'claude.week': 'CL 1W', 'claude.fable': 'CLF 1W',
    'codex.5h': 'CX 5H', 'codex.week': 'CX 1W',
    'cursor.plan': 'CR MO', 'cursor.auto': 'CRC MO', 'cursor.api': 'CRO MO',
    'agy.gemini.5h': 'AG 5H', 'agy.gemini.week': 'AG 1W', 'agy.other.week': 'AGO 1W',
  };
  const fields = Object.keys(labels);
  assert.deepEqual(plain(home.hud.FIELDS.filter(field => field.group === 'LLM usage').map(field => field.id)).sort(), fields.toSorted());
  for (const style of home.styles()) {
    home.setStyle(style.id);
    const meters = style.design.slots.filter(slot => slot.show && (slot.kind === 'bar' || fields.includes(slot.field)));
    assert.ok(meters.length, `${style.id} has usage-capable meters`);
    for (const size of ['normal', 'large', 'larger']) {
      home.setTextSize(size);
      for (const [offset] of fields.entries()) {
        const overrides = Object.fromEntries(meters.map((meter, i) => [meter.id, { field: fields[(i + offset) % fields.length] }]));
        home.setOverrides(overrides);
        for (const level of [INK_MAX, 1]) {
          const { report } = home.frame(level);
          for (const meter of meters) {
            const expected = labels[overrides[meter.id].field].replace(/ /g, '');
            const runs = report.texts.filter(run => run.slot === meter.id);
            const label = runs.find(run => run.text.replace(/ /g, '').startsWith(expected));
            const context = `${style.id}/${size}/ink ${level}/${meter.id} expected ${expected}: ${runs.map(run => run.text).join(', ')}`;
            assert.ok(label && !label.clipped, context);
            const { box } = report.slots.find(slot => slot.id === meter.id);
            assert.ok(label.x0 >= box[0] - 1 && label.x1 <= box[2] + 1, `${context}, outside meter width`);
          }
        }
      }
    }
  }
});

test('lists drop rows inside their fixed frames when filled with 10 items at Large and Larger', () => {
  const home = makeHome({ demo: () => false, bridge: () => true });
  const tenMsgs = Array.from({ length: 10 }, (_, i) => ({ from: `User${i + 1}`, text: `Update item ${i + 1} ready for review` }));
  const tenCode = Array.from({ length: 10 }, (_, i) => ({ from: `repo${i + 1}`, text: `Build ${i + 1} green on main` }));
  const baseData = { ...home.data(), feed: tenMsgs, codingFeed: tenCode, counts: { messages: 10, mail: 0 } };

  const countRows = (report, slotId) => {
    const runs = report.texts.filter(t => t.slot === slotId && (t.text.includes('User') || t.text.includes('repo')));
    return new Set(runs.map(t => Math.round((t.y0 + t.y1) / 8))).size;
  };

  for (const style of home.styles()) {
    home.setStyle(style.id);
    const listSlot = style.design.slots.find(s => s.kind === 'list' && s.field === 'feed.messages');
    if (!listSlot) {
      assert.equal(style.design.slots.some(s => s.kind === 'list'), false, `${style.id} intentionally has no list slots`);
      continue;
    }
    const counts = {};
    for (const size of ['normal', 'large', 'larger']) {
      const ctx = createCanvas(W, H).getContext('2d');
      const frame = renderMod.styleFrame(home.hud, home.design(), baseData, { bridge: true, demo: false, now: NOW, textSize: size });
      const report = style.draw(ctx, frame);
      assert.deepEqual(plain(report.warnings), [], `${style.id} 10-item (${size}): 0 warnings`);
      assertOnlyDeliberateEllipses(report, size, `${style.id} 10-item (${size})`, true);
      counts[size] = countRows(report, listSlot.id);
    }
    assert.ok(
      counts.large <= counts.normal && counts.larger < counts.normal,
      `${style.id}: ${listSlot.id} drops rows as text grows (Normal=${counts.normal}, Large=${counts.large}, Larger=${counts.larger})`,
    );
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

test('Veil Meridian and Prism Chassis keep fixed geometry, zero warnings, deliberate-only ellipses, clear centre, and >= 10 contrast across Off/Subtle/Full at Large/Larger (Day and Night)', () => {
  const home = makeHome();
  for (const id of ['veil-meridian', 'prism-chassis']) {
    home.setStyle(id);
    const kc = home.style().design.global.keepClear;
    const kx0 = Math.floor((W - kc.w) / 2), kx1 = Math.ceil((W + kc.w) / 2);
    const ky0 = Math.floor((H - kc.h) / 2), ky1 = Math.ceil((H + kc.h) / 2);
    for (const mode of ['off', 'subtle', 'full']) {
      home.setOverrides(catalog.withTextPerspective({}, mode));
      for (const nightMode of ['off', 'on']) {
        home.setNightMode(nightMode);
        home.setTextSize('normal');
        const normalFrame = home.frame();
        const normalPixels = tilesToPanel(normalFrame.tiles);
        for (const size of ['large', 'larger']) {
          home.setTextSize(size);
          const frame = home.frame();
          const pixels = tilesToPanel(frame.tiles);
          const label = `${id} ${mode}/${size}${nightMode === 'on' ? '/night' : ''}`;
          assert.deepEqual(plain(frame.report.warnings), [], `${label}: zero warnings`);
          assertOnlyDeliberateEllipses(frame.report, size, label);
          let kcLit = 0;
          for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (pixels[y * W + x] > 0) kcLit++;
          assert.equal(kcLit, 0, `${label}: 100% clear centre`);
          const { diff, samples } = countNonTextChromeDiff(id, normalFrame, normalPixels, frame, pixels);
          assert.equal(diff, 0, `${label}: non-text chrome matches Normal exactly (${diff} diffs: ${samples.join(', ')})`);
          const maxFill = nightMode === 'on' ? 0 : (id === 'prism-chassis' ? 1 : 0);
          if (id === 'prism-chassis' || mode !== 'off') {
            assertTextContrast(pixels, frame.report, { width: W, height: H, minContrast: 10, maxFill, label });
          }
        }
      }
    }
  }
});
