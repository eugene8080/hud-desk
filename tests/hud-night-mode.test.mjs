// HUD Night mode (Off / On / Automatic after dark; Eugene, 2026-12-13):
// Verifies phone-wide Night mode preference, 9-language <= 24 UTF-8 byte glasses menu labels,
// phone Settings > HUD home dropdown + 19:00-07:00 fallback note when no weather place is set,
// automatic sunset/sunrise switching (and 19:00-07:00 fallback) within a minute without reopening,
// Off byte-for-byte match against all 7 Demo goldens, zero interior panel fills in Night mode,
// crisp outlines around every former filled panel, bright-on-L0 badges replacing knockout pills,
// contrast checks, 0 clipped Demo lines, 100% clear centre, and composition with Larger + Extra dimming.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goldenHudTiles } from './hud-golden-fixture.mjs';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
import { assertTextContrast, measureTextContrast } from './hud-contrast.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const load = appLoader({
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});

const i18n = load('i18n.ts');
const catalog = load('hud-home/hud-catalog.ts');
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
  }, registeredHudStyleIds(load));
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

const levelAt = (pixels, x, y) => Math.round(pixels[y * W + x] / 17);
const litShare = pixels => {
  let lit = 0;
  for (let i = 0; i < pixels.length; i++) if (pixels[i] > 0) lit++;
  return lit / pixels.length;
};

test('HUD Night mode preference defaults to Off, parses safely, and fits 24 UTF-8 bytes in all 9 languages', () => {
  assert.equal(catalog.HUD_NIGHT_MODE_KEY, 'hud-night-mode');
  assert.deepEqual(plain(catalog.HUD_NIGHT_MODES), ['off', 'on', 'auto']);
  assert.equal(catalog.DEFAULT_HUD_NIGHT_MODE, 'off');
  assert.equal(catalog.parseHudNightMode(undefined), 'off');
  assert.equal(catalog.parseHudNightMode(''), 'off');
  assert.equal(catalog.parseHudNightMode('weird'), 'off');
  assert.equal(catalog.parseHudNightMode('on'), 'on');
  assert.equal(catalog.parseHudNightMode('auto'), 'auto');

  const enc = new TextEncoder();
  for (const code of i18n.LANGS) {
    const dict = i18n.dictionaryFor(code);
    assert.ok(typeof dict.hudNightModeLabel === 'string' && dict.hudNightModeLabel.trim().length > 0, `${code}: hudNightModeLabel non-empty`);
    assert.ok(dict.hudNightModeFallbackNote.includes('19:00') && dict.hudNightModeFallbackNote.includes('07:00'), `${code}: fallback note names 19:00-07:00`);
    assert.ok(enc.encode(dict.hudNightModeTitle).length <= 24, `${code}: hudNightModeTitle "${dict.hudNightModeTitle}" exceeds 24 bytes`);
    for (const [fullKey, shortKey] of [
      ['hudNightModeOff', 'hudNightModeOff'],
      ['hudNightModeOn', 'hudNightModeOn'],
      ['hudNightModeAuto', 'hudNightModeAutoShort'],
    ]) {
      assert.ok(typeof dict[fullKey] === 'string' && dict[fullKey].trim().length > 0, `${code}: ${fullKey} non-empty`);
      const menuLabel = dict.hudNightModeMenu.replace('{0}', dict[shortKey]);
      assert.ok(enc.encode(menuLabel).length <= 24, `${code}: menu "${menuLabel}" exceeds 24 bytes`);
    }
  }
});

test('isHudNightAt picks night/day from injected sunrise/sunset and falls back to 19:00-07:00 without a location', () => {
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'off', nowMin: 23 * 60, sunrise: '06:52', sunset: '17:41' })), { night: false, source: 'off' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'on', nowMin: 12 * 60, sunrise: '06:52', sunset: '17:41' })), { night: true, source: 'on' });

  // With Open-Meteo daily sunrise/sunset
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 6 * 60 + 51, sunrise: '06:52', sunset: '17:41' })), { night: true, source: 'sun' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 6 * 60 + 52, sunrise: '06:52', sunset: '17:41' })), { night: false, source: 'sun' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 17 * 60 + 40, sunrise: '06:52', sunset: '17:41' })), { night: false, source: 'sun' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 17 * 60 + 41, sunrise: '06:52', sunset: '17:41' })), { night: true, source: 'sun' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 0, sunrise: '06:52', sunset: '17:41' })), { night: true, source: 'sun' });

  // No location (no sunrise/sunset): 19:00-07:00 local phone time
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 6 * 60 + 59 })), { night: true, source: 'clock' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 7 * 60 })), { night: false, source: 'clock' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 18 * 60 + 59 })), { night: false, source: 'clock' });
  assert.deepEqual(plain(catalog.isHudNightAt({ mode: 'auto', nowMin: 19 * 60 })), { night: true, source: 'clock' });
});

test('Automatic after dark switches at sunset/sunrise and 19:00-07:00 fallback on minute tick without reopening the HUD', async () => {
  // 1) Injected Open-Meteo sunrise/sunset (even on Vector Ledger which has no weather slot!)
  let clockMs = Date.UTC(2026, 11, 13, 18, 14, 0);
  let weatherReads = 0;
  let repaints = 0;
  let scheduledFn = null;
  let scheduledMs = 0;

  const home = makeHome({
    now: () => clockMs,
    offsetMinutes: () => 0,
    demo: () => false,
    bridge: () => true,
    readers: {
      provider: () => 'demo', quotas: () => [], quotesFor: async () => [],
      readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [],
      readAgenda: async () => [], readUsage: async () => ({}), readMailUnread: async () => null,
      readCoding: async () => [],
      readWeather: async () => { weatherReads++; return { temp: 18, sunrise: '06:30', sunset: '18:15' }; },
      readBatteries: async () => ({}),
    },
    changed: () => { repaints++; },
    setTimer: (fn, ms) => { scheduledFn = fn; scheduledMs = ms; return 1; },
    clearTimer: () => { scheduledFn = null; },
  });

  home.setStyle('phosphor-strata');
  home.setNightMode('auto');
  home.start();
  await home.feed.tick();
  assert.ok(weatherReads >= 1, 'Automatic night mode reads weather for sunrise/sunset');
  assert.equal(home.isNight(), false, '18:14 is still day before 18:15 sunset');
  assert.ok(scheduledMs <= 60_100, 'minute timer fires within a minute');
  const dayTiles = tilesToPanel(home.frame().tiles);

  // Minute boundary arrives at 18:15 (sunset) -> flips automatically without reopening HUD
  const beforeSunsetRepaints = repaints;
  clockMs = Date.UTC(2026, 11, 13, 18, 15, 0);
  scheduledFn();
  await Promise.resolve();
  assert.ok(repaints > beforeSunsetRepaints, 'sunset minute tick repaints HUD');
  assert.equal(home.isNight(), true, '18:15 flips to Night automatically');
  const nightTiles = tilesToPanel(home.frame().tiles);
  assert.ok(litShare(nightTiles) < litShare(dayTiles) * 0.5, 'Night frame has far fewer lit pixels than Day');

  // Next morning 06:29 still night; 06:30 sunrise flips back to Day
  clockMs = Date.UTC(2026, 11, 14, 6, 29, 0);
  assert.equal(home.isNight(), true, '06:29 is still night before 06:30 sunrise');
  clockMs = Date.UTC(2026, 11, 14, 6, 30, 0);
  const beforeSunriseRepaints = repaints;
  scheduledFn();
  await Promise.resolve();
  assert.ok(repaints > beforeSunriseRepaints, 'sunrise minute tick repaints HUD');
  assert.equal(home.isNight(), false, '06:30 flips back to Day automatically');
  home.stop();

  // 2) No weather location (readWeather -> null): falls back to 19:00-07:00 phone time
  let clock2 = Date.UTC(2026, 11, 13, 18, 59, 0);
  let timer2 = null;
  const home2 = makeHome({
    now: () => clock2,
    offsetMinutes: () => 0,
    demo: () => false,
    bridge: () => false,
    readers: {
      provider: () => 'demo', quotas: () => [], quotesFor: async () => [],
      readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [],
      readAgenda: async () => [], readUsage: async () => ({}), readMailUnread: async () => null,
      readCoding: async () => [],
      readWeather: async () => null,
      readBatteries: async () => ({}),
    },
    setTimer: fn => { timer2 = fn; return 2; },
    clearTimer: () => { timer2 = null; },
  });
  home2.setStyle('vector-ledger'); // no weather slot by default
  home2.setNightMode('auto');
  home2.start();
  await home2.feed.tick();
  assert.equal(home2.isNight(), false, '18:59 is day in 19:00-07:00 fallback');
  clock2 = Date.UTC(2026, 11, 13, 19, 0, 0);
  timer2();
  assert.equal(home2.isNight(), true, '19:00 flips to night in fallback');
  clock2 = Date.UTC(2026, 11, 14, 7, 0, 0);
  timer2();
  assert.equal(home2.isNight(), false, '07:00 flips back to day in fallback');
  home2.stop();
});

test('Settings > HUD home shows Night mode next to HUD text size and displays the 19:00-07:00 note when Automatic has no location', async () => {
  i18n.setLang('en');
  const { document } = parseHTML('<html><body><div id="hud-style"></div><div id="hud-slots"></div><button id="hud-reset"></button></body></html>');
  const home = makeHome();
  const w = weatherMod.createHudWeather({
    fetch: async () => ({ ok: false }),
    now: () => NOW,
    geolocation: () => undefined,
    load: async () => '',
    save: async () => {},
    locale: () => 'en-US',
  });
  const calls = [];
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => home.base, hud: () => home.hud, overrides: () => home.overrides(),
    save: async next => { home.setOverrides(next); card.render(); },
    styles: () => home.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective })),
    style: () => home.style().id,
    setStyle: async id => { home.setStyle(id); card.render(); },
    textSize: () => home.textSize(),
    setTextSize: async next => { home.setTextSize(next); card.render(); },
    nightMode: () => home.nightMode(),
    setNightMode: async next => { calls.push(next); home.setNightMode(next); card.render(); },
    provider: () => 'demo', providerName: () => 'Demo', watchlist: async () => [],
    checkTicker: async () => false, unavailable: () => new Set(), weather: w, weatherChanged: () => {},
  });
  card.render();

  const selects = [...document.querySelectorAll('#hud-style select')];
  assert.equal(selects.length, 3);
  assert.equal(selects[1].getAttribute('aria-label'), 'HUD text size');
  assert.equal(selects[2].getAttribute('aria-label'), 'Night mode');
  assert.deepEqual([...selects[2].options].map(o => o.value), ['off', 'on', 'auto']);
  assert.equal([...selects[2].options].find(o => o.selected).value, 'off');
  assert.equal(document.querySelector('#hud-style .hud-night-note'), null, 'fallback note hidden while Night mode is Off');

  // Switch to Automatic after dark with no weather place -> one-line 19:00-07:00 note appears
  Object.defineProperty(selects[2], 'value', { configurable: true, get: () => 'auto' });
  selects[2].dispatchEvent(new document.defaultView.Event('change'));
  await Promise.resolve();
  assert.deepEqual(calls, ['auto']);
  assert.equal(home.nightMode(), 'auto');
  const note = document.querySelector('#hud-style .hud-night-note');
  assert.ok(note, 'fallback note shown when Automatic has no weather location');
  assert.match(note.textContent, /19:00.*07:00/);

  // Once a weather location is saved, the 19:00-07:00 fallback note disappears
  await w.setPlace({ name: 'Demo City', lat: 37.77, lon: -122.42, source: 'typed' });
  card.render();
  assert.equal(document.querySelector('#hud-style .hud-night-note'), null, 'fallback note hidden once location is set');
});

test('Night mode Off matches all 7 Demo goldens byte-for-byte; Night strips panel fills, outlines silhouettes, keeps contrast & 0 clipping', async () => {
  const home = makeHome();
  const dayLit = {};
  const nightLit = {};

  for (const style of home.styles()) {
    const id = style.id;
    home.setStyle(id);
    home.setTextSize('normal');

    // 1. Night mode Off = byte-identical to Demo golden
    home.setNightMode('off');
    const offFrame = home.frame();
    const offPixels = tilesToPanel(offFrame.tiles);
    const goldenPath = fileURLToPath(new URL(`./golden/hud/${id}.png`, import.meta.url));
    const goldenPixels = await sharp(await readFile(goldenPath)).extractChannel(0).raw().toBuffer();
    assert.ok(tilesToPanel(goldenHudTiles(home, offFrame.tiles)).equals(goldenPixels), `${id} Night=Off must be byte-identical to golden`);
    dayLit[id] = litShare(offPixels);

    // 2. Night mode On
    home.setNightMode('on');
    const nightFrame = home.frame();
    const nightPixels = tilesToPanel(nightFrame.tiles);
    nightLit[id] = litShare(nightPixels);

    assert.deepEqual(plain(nightFrame.report.warnings), [], `${id} Night: 0 warnings`);
    assert.deepEqual(
      plain(nightFrame.report.texts.filter(t => t.clipped).map(t => `${t.slot}:"${t.text}"`)),
      [],
      `${id} Night: 0 clipped Demo lines`,
    );

    // 100% clear keepClear centre
    const kc = home.base.global.keepClear;
    const kx0 = Math.floor(W / 2 - kc.w / 2), kx1 = Math.ceil(W / 2 + kc.w / 2);
    const ky0 = Math.floor(H / 2 - kc.h / 2), ky1 = Math.ceil(H / 2 + kc.h / 2);
    let kcLit = 0;
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (nightPixels[y * W + x] > 0) kcLit++;
    assert.equal(kcLit, 0, `${id} Night: keepClear centre must be 100% clear`);

    // Contrast & zero background fill checks
    if (id === 'prism-chassis' || id === 'veil-meridian') {
      assertTextContrast(nightPixels, nightFrame.report, { width: W, height: H, minContrast: 10, maxFill: 0, label: `${id} Night` });
    } else if (id === 'phosphor-strata') {
      assertTextContrast(nightPixels, nightFrame.report, { width: W, height: H, minContrast: 8, maxFill: 0, label: `${id} Night` });
      const primary = new Set(['clock', 'date', 'meeting-in', 'meeting-title', 'rail']);
      const rows = assertTextContrast(nightPixels, { ...nightFrame.report, texts: nightFrame.report.texts.filter(t => primary.has(t.slot)) }, {
        width: W, height: H, minContrast: 10, maxFill: 0, label: `${id} Night primary`,
      });
      // Knockout pills (urgent meeting-in & selected rail) must now be non-inverted bright text on L0!
      for (const r of rows) {
        assert.equal(r.inverted, false, `Phosphor Strata Night ${r.slot}("${r.text}") must not be an inverted knockout fill`);
        assert.equal(r.fill, 0, `Phosphor Strata Night ${r.slot}("${r.text}") interior must be L0`);
      }
    } else if (id === 'smoked-optics' || id === 'smoked-twin' || id === 'sodium-haze') {
      assertTextContrast(nightPixels, nightFrame.report, { width: W, height: H, minContrast: 8, maxFill: 0, label: `${id} Night` });
      const headers = new Set(id === 'smoked-twin' ? ['clock', 'date', 'msg_cnt', 'code_cnt', 'modules']
        : id === 'sodium-haze' ? ['clock', 'date', 'mtg_title', 'mtg_in', 'alert', 'modules']
          : ['clock', 'date', 'mtg_title', 'mtg_in', 'modules']);
      const rows = assertTextContrast(nightPixels, { ...nightFrame.report, texts: nightFrame.report.texts.filter(t => headers.has(t.slot)) }, {
        width: W, height: H, minContrast: 10, maxFill: 0, label: `${id} Night headers`,
      });
      if (id === 'sodium-haze') {
        for (const r of rows) {
          assert.equal(r.inverted, false, `Sodium Haze Night ${r.slot}("${r.text}") must not be an inverted knockout fill`);
          assert.equal(r.fill, 0, `Sodium Haze Night ${r.slot}("${r.text}") interior must be L0`);
        }
      }
    } else {
      const rows = measureTextContrast(nightPixels, nightFrame.report, { width: W, height: H });
      for (const r of rows) assert.equal(r.fill, 0, `${id} Night ${r.slot} has L0 background`);
    }
  }

  // 3. Filled styles: verify dramatic lit-pixel drop, pure L0 panel interiors, and lit silhouette outlines!
  assert.ok(dayLit['phosphor-strata'] > 0.18 && nightLit['phosphor-strata'] < 0.10, `Phosphor Strata lit share drops (${dayLit['phosphor-strata']} -> ${nightLit['phosphor-strata']})`);
  assert.ok(dayLit['smoked-optics'] > 0.20 && nightLit['smoked-optics'] < 0.08, `Smoked Optics lit share drops (${dayLit['smoked-optics']} -> ${nightLit['smoked-optics']})`);
  assert.ok(dayLit['smoked-twin'] > 0.12 && nightLit['smoked-twin'] < 0.05, `Smoked Twin lit share drops (${dayLit['smoked-twin']} -> ${nightLit['smoked-twin']})`);
  assert.ok(dayLit['prism-chassis'] > 0.25 && nightLit['prism-chassis'] < 0.10, `Prism Chassis lit share drops (${dayLit['prism-chassis']} -> ${nightLit['prism-chassis']})`);
  assert.ok(dayLit['sodium-haze'] > 0.14 && nightLit['sodium-haze'] < 0.08, `Sodium Haze lit share drops (${dayLit['sodium-haze']} -> ${nightLit['sodium-haze']})`);

  // Sample empty interior points (where Day had L1 fill and no text sits) -> must be L0 in Night,
  // and verify perimeter outline pixels are lit (L3-L6 or L12-L15 on urgent pill) on every former filled panel!
  const hasLitOnSegment = (pixels, x0, y0, x1, y1, minLvl = 3) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      if (levelAt(pixels, x, y) >= minLvl) return true;
    }
    return false;
  };

  // Phosphor Strata interior L0 & panel outlines
  home.setStyle('phosphor-strata');
  home.setNightMode('on');
  const psNight = tilesToPanel(home.frame().tiles);
  for (const [x, y, label] of [
    [118, 25, 'clock interior'], [185, 245, 'messages interior'], [390, 245, 'coding interior'],
    [418, 20, 'meeting-in interior'], [210, 259, 'rail selected interior'],
  ]) {
    assert.equal(levelAt(psNight, x, y), 0, `Phosphor Strata Night ${label} (${x},${y}) must be L0`);
  }
  assert.ok(hasLitOnSegment(psNight, 47, 16, 124, 16, 3), 'Phosphor Strata clock top outline');
  assert.ok(hasLitOnSegment(psNight, 47, 41, 188, 41, 3), 'Phosphor Strata date/weather strip top outline');
  assert.ok(hasLitOnSegment(psNight, 415, 18, 446, 18, 12), 'Phosphor Strata meeting-in bright outline');
  assert.ok(hasLitOnSegment(psNight, 47, 201, 196, 201, 3), 'Phosphor Strata messages box outline');
  assert.ok(hasLitOnSegment(psNight, 379, 201, 528, 201, 3), 'Phosphor Strata coding box outline');
  assert.ok(hasLitOnSegment(psNight, 201, 257, 229, 257, 12), 'Phosphor Strata selected rail bright outline');

  // Smoked Optics interior L0 & chamfered pane outlines (including joined Rail+BR)
  home.setStyle('smoked-optics');
  home.setNightMode('on');
  const soNight = tilesToPanel(home.frame().tiles);
  for (const [x, y, label] of [
    [172, 20, 'TL interior'], [460, 40, 'TR interior'], [150, 200, 'BL interior'], [535, 220, 'BR interior'],
  ]) {
    assert.equal(levelAt(soNight, x, y), 0, `Smoked Optics Night ${label} (${x},${y}) must be L0`);
  }
  assert.ok(hasLitOnSegment(soNight, 40, 10, 160, 10, 3), 'Smoked Optics TL top rim outline');
  assert.ok(hasLitOnSegment(soNight, 450, 10, 540, 10, 3), 'Smoked Optics TR top rim outline');
  assert.ok(hasLitOnSegment(soNight, 40, 271, 160, 271, 3), 'Smoked Optics BL bottom rim outline');
  assert.ok(hasLitOnSegment(soNight, 210, 271, 540, 271, 3), 'Smoked Optics joined Rail+BR bottom rim outline');

  // Smoked Twin interior L0 & thin two-band pod rim outlines (Fast 192x40 top + Slow 288x60 bottom)
  home.setStyle('smoked-twin');
  home.setNightMode('on');
  const stNight = tilesToPanel(home.frame().tiles);
  for (const [x, y, label] of [
    [220, 28, 'Fast pod interior'], [350, 28, 'Fast pod right interior'],
    [200, 232, 'Slow header interior'], [320, 245, 'Slow divider interior'],
  ]) {
    assert.equal(levelAt(stNight, x, y), 0, `Smoked Twin Night ${label} (${x},${y}) must be L0`);
  }
  assert.ok(hasLitOnSegment(stNight, 204, 1, 372, 1, 3), 'Smoked Twin Fast top rim outline');
  assert.ok(hasLitOnSegment(stNight, 204, 38, 372, 38, 3), 'Smoked Twin Fast bottom rim outline');
  assert.ok(hasLitOnSegment(stNight, 158, 229, 418, 229, 3), 'Smoked Twin Slow top rim outline');
  assert.ok(hasLitOnSegment(stNight, 158, 286, 418, 286, 3), 'Smoked Twin Slow bottom rim outline');

  // Prism Chassis interior L0 & projected perspective blade outlines
  const { prismDockBounds } = load('hud-home/styles/prism-chassis.ts');
  const dock = prismDockBounds('full', 'normal');
  home.setStyle('prism-chassis');
  home.setNightMode('on');
  const pcNight = tilesToPanel(home.frame().tiles);
  for (const [x, y, label] of [
    [160, 42, 'TL blade interior'], [440, 44, 'TR blade interior'], [140, 255, 'BL blade interior'], [440, 255, 'BR blade interior'],
  ]) {
    assert.equal(levelAt(pcNight, x, y), 0, `Prism Chassis Night ${label} (${x},${y}) must be L0`);
  }
  assert.ok(hasLitOnSegment(pcNight, 200, dock.top, 376, dock.top, 3), 'Prism Chassis dock top outline');
  assert.ok(hasLitOnSegment(pcNight, 200, dock.bot - 1, 376, dock.bot - 1, 3), 'Prism Chassis dock bottom outline');
  assert.ok(hasLitOnSegment(pcNight, 10, 8, 160, 40, 3), 'Prism Chassis TL blade outline');
  assert.ok(hasLitOnSegment(pcNight, 415, 40, 565, 8, 3), 'Prism Chassis TR blade outline');
});

test('Night mode composes cleanly with Larger text size and Extra dimming across all 7 styles', () => {
  const home = makeHome({ inkLevel: () => 5 });
  home.setTextSize('larger');
  home.setNightMode('on');
  for (const style of home.styles()) {
    home.setStyle(style.id);
    const frame = home.frame();
    const pixels = tilesToPanel(frame.tiles);
    assert.deepEqual(plain(frame.report.warnings), [], `${style.id} Night+Larger+Dim: 0 warnings`);
    const badClip = frame.report.texts.filter(t => t.clipped && !t.text.endsWith('…') && !t.text.endsWith('..'));
    assert.deepEqual(plain(badClip), [], `${style.id} Night+Larger+Dim: 0 hard-clipped lines (only deliberate ellipses)`);
    // Night and deep dimming use the same solid strokes at a single panel level.
    let maxLvl = 0, zeros = 0;
    for (let i = 0; i < pixels.length; i++) {
      const lvl = Math.round(pixels[i] / 17);
      assert.ok(lvl === 0 || lvl === 6, style.id);
      if (lvl === 0) zeros++;
      if (lvl > maxLvl) maxLvl = lvl;
    }
    assert.equal(maxLvl, 6, `${style.id} Night+Larger+Dim peak ink`);
    assert.ok(zeros > pixels.length * 0.85, `${style.id} Night+Larger+Dim stays >= 85% transparent L0`);
  }
});
