// Track 2 Direction 05 — Rain Archive and HUD home style switcher (2026-12-11; app/src/hud-home/hud-rain-archive.ts,
// hud-styles.ts): 576x288 16-level G2 rendering, 100% clear centre, dot-matrix meters, coding notifications feed,
// CJK/emoji safety, Extra dimming, dirty-tile diffing, per-style overrides, phone style picker, and 9-language menu limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import * as pure from '../app/src/hud-home/hud-pure.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function load(path, imports = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(transpile(path), { exports, Intl, Date, URLSearchParams, TextEncoder, setTimeout, clearTimeout, ...globals,
    require: name => { if (!(name in imports)) throw new Error(`${path} requires ${name}`); return imports[name]; } });
  return exports;
}

const { exports: i18n } = loadI18n();
const text = load('text.ts', { './i18n': i18n });
const glyphs = load('fonts/glyphs.ts');
const prop = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': prop });
const metrics = load('hud-home/vector-metrics.ts');
const fonts = load('hud-home/hud-fonts.ts', { '../fonts/glyphs': glyphs, '../fonts/proportional': prop, './vector-metrics': metrics });
const exchanges = load('hud-home/exchanges.ts');
const catalog = load('hud-home/hud-catalog.ts', { './exchanges': exchanges });
const data = load('hud-home/hud-data.ts', { './exchanges': exchanges, './hud-catalog': catalog });
const render = load('hud-home/hud-render.ts', { '../fine-text': fine, './hud-pure.mjs': pure, './hud-fonts': fonts, './hud-data': data });
const feed = load('hud-home/hud-feed.ts', { './exchanges': exchanges, './hud-catalog': catalog });
const design = load('hud-home/hud-design.ts');
const rainArchive = load('hud-home/hud-rain-archive.ts');
const styles = load('hud-home/hud-styles.ts', { './hud-design': design, './hud-catalog': catalog, './hud-rain-archive': rainArchive });
const home = load('hud-home/hud-home.ts', { './hud-feed': feed, './hud-data': data, './hud-render': render, './hud-design': design,
  './hud-fonts': fonts, './hud-catalog': catalog, './hud-styles': styles });
const weather = load('hud-home/hud-weather.ts');
const phoneHudMod = load('hud-home/phone-hud.ts', { '../i18n': i18n, './hud-catalog': catalog, './exchanges': exchanges, './hud-styles': styles });

const plain = v => JSON.parse(JSON.stringify(v));
const NOW = Date.parse('2026-12-11T06:32:00Z');
const HK = 8 * 60;

function makeHud(over = {}) {
  const deps = {
    now: () => NOW, offsetMinutes: () => HK, modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], active: () => 'coding',
    bridge: () => true, demo: () => true, inkLevel: () => 15, canvas: () => null,
    readers: {
      provider: () => 'twelve-data', quotas: () => [], quotesFor: async () => [],
      readMessages: async () => ({ items: [], unread: 0 }), readAgenda: async () => [], readUsage: async () => ({}),
      readMailUnread: async () => null, readCodingWaiting: async () => null, readCodingFeed: async () => [],
      readWeather: async () => null, readBatteries: async () => ({}),
    },
    changed: () => {}, setTimer: () => 0, clearTimer: () => {},
    ...over,
  };
  return home.createHudHome(deps);
}

test('HUD style registry parses saved ids, cycles styles, and shares Rain Archive overrides across compact/large', () => {
  assert.equal(styles.parseHudStyle(undefined), 'investor');
  assert.equal(styles.parseHudStyle('unknown'), 'investor');
  assert.equal(styles.parseHudStyle('rain-archive'), 'rain-archive');
  assert.equal(styles.parseHudStyle('rain-archive-large'), 'rain-archive-large');
  assert.equal(styles.nextHudStyle('investor'), 'rain-archive');
  assert.equal(styles.nextHudStyle('rain-archive'), 'rain-archive-large');
  assert.equal(styles.nextHudStyle('rain-archive-large'), 'investor');
  assert.equal(styles.hudOverridesKey('investor'), 'hud-overrides');
  assert.equal(styles.hudOverridesKey('rain-archive'), 'hud-overrides-rain-archive');
  assert.equal(styles.hudOverridesKey('rain-archive-large'), 'hud-overrides-rain-archive');
});

test('Rain Archive compact and large both render cleanly on 576x288 with 100% clear centre, 16 levels, and Extra dimming', () => {
  for (const [styleId, expectedName] of [['rain-archive', 'Rain Archive'], ['rain-archive-large', 'Rain Archive (L)']]) {
    const hud = makeHud();
    hud.setStyle(styleId);
    assert.equal(hud.style(), styleId);
    assert.equal(hud.base.name, expectedName);

    const frame = hud.frame();
    assert.deepEqual(plain(frame.report.warnings), []);
    assert.equal(frame.report.slots.length, 19);
    assert.equal(frame.tiles.length, 4);
    for (const tile of frame.tiles) assert.equal(tile.length, 288 * 144);

    // Reconstruct 576x288 panel bytes and check exact 16-level quantization and 100% clear 180x110 centre box.
    const full = new Uint8Array(576 * 288);
    const offsets = [[0, 0], [288, 0], [0, 144], [288, 144]];
    for (let t = 0; t < 4; t++) {
      const [ox, oy] = offsets[t];
      for (let y = 0; y < 144; y++) for (let x = 0; x < 288; x++) full[(oy + y) * 576 + ox + x] = frame.tiles[t][y * 288 + x];
    }
    const levels = new Set(full);
    for (const v of levels) assert.equal(v % 17, 0, `${styleId}: ${v} is a valid G2 level`);
    assert.ok(levels.size >= 8 && levels.size <= 16, `${styleId}: expected rich multi-level ramp, got ${levels.size}`);
    for (let y = 89; y < 199; y++) for (let x = 198; x < 378; x++) {
      assert.equal(full[y * 576 + x], 0, `${styleId}: keep-clear centre pixel (${x},${y}) must be level 0`);
    }

    // Key Rain Archive text elements are emitted.
    const texts = frame.report.texts.map(t => t.text);
    for (const want of ['14:32', 'FRI 11 DEC', '21°', 'CLOUD', '78%', 'DESIGN REVIEW', '28M', 'NYSE 7H58', 'SPX', 'NDX', 'NVDA', 'CL 5H', '42%', 'Alex:', 'hud-home:', 'CODE', 'MKTS']) {
      assert.ok(texts.some(t => t.includes(want)), `${styleId}: missing "${want}" in: ${texts.join(' | ')}`);
    }

    // Compact mode keeps full Scientifica lines without premature truncation on standard demo items.
    if (styleId === 'rain-archive') {
      assert.ok(texts.some(t => t.includes('Build 412 passed')), `compact should fit full Ops message: ${texts.join(' | ')}`);
      assert.ok(texts.some(t => t.includes('markets: Tests pass')), `compact should fit full coding line: ${texts.join(' | ')}`);
    }

    // Extra dimming scales bright pixels cleanly without turning any lit pixel off.
    const dim = makeHud({ inkLevel: () => 5 });
    dim.setStyle(styleId);
    const dimFrame = dim.frame();
    assert.ok(dimFrame.tiles.flat().reduce((m, v) => Math.max(m, v), 0) <= 5 * 17);
    assert.equal(dimFrame.tiles.flat().filter(v => v > 0).length, frame.tiles.flat().filter(v => v > 0).length);

    // Moving the raindrop orb from CODE (tile 2) to MKTS (tile 3) changes only the bottom tiles (2 & 3).
    for (let i = 0; i < 5; i++) hud.moveBall(1);
    assert.equal(hud.ballModule(), 'markets');
    const moved = hud.frame();
    assert.deepEqual(plain(render.changedTiles(frame.tiles, moved.tiles)), [2, 3]);
  }
});

test('Rain Archive handles CJK messages, emoji stripping, long text clipping, offline dimming, and complication swaps', async () => {
  const codingFeed = [{ state: 'waiting', ws: 'hud-home', text: 'Approve plan' }, { state: 'done', ws: 'markets', text: 'Tests pass' }];
  const hud = makeHud({
    demo: () => false,
    readers: {
      provider: () => 'bloomberg', quotas: () => [],
      quotesFor: async syms => syms.map(symbol => ({ symbol, last: 184.2, changePct: 1.6 })),
      readMessages: async () => ({ items: [{ from: '陳大文', text: '明天下午三點開會 👍' }, { from: 'Maya', text: 'x'.repeat(120) }], unread: 2 }),
      readAgenda: async () => [{ title: 'Very Long Quarterly Architecture Review Meeting', startAt: NOW + 24 * 60_000 }],
      readUsage: async () => ({ claude5h: 85, claudeWeek: 61, codexWeek: 35, cursorPlan: 28, agyGemini5h: 18 }),
      readMailUnread: async () => 7, readCodingWaiting: async () => 1, readCodingFeed: async () => codingFeed,
      readWeather: async () => ({ temp: 21, humidity: 68, cond: 'cloud' }), readBatteries: async () => ({ glasses: 82, phone: 64 }),
    },
  });
  hud.setStyle('rain-archive');
  assert.equal(data.designNeeds(hud.design()).coding, true);
  assert.equal(data.designNeeds(hud.design()).weather, true);
  await hud.feed.tick();
  const frame = hud.frame();
  assert.deepEqual(plain(frame.report.warnings), []);
  assert.ok(frame.report.texts.some(t => t.slot === 'msgs' && t.text.includes('陳大文')), 'CJK message preserved');
  assert.ok(!frame.report.texts.some(t => /👍/.test(t.text)), 'emoji stripped');
  assert.ok(frame.report.texts.some(t => t.slot === 'msgs' && t.clipped), 'long message clipped with ellipsis');
  assert.ok(frame.report.texts.some(t => t.slot === 'mtg_title' && t.clipped), 'long meeting title clipped');
  assert.ok(frame.report.texts.some(t => t.slot === 'coding' && t.text.includes('hud-home: Approve')), 'live coding feed rendered');

  // Swap complications on Rain Archive via standard overrides (usage bar -> glasses battery, coding list -> agenda).
  const swapped = catalog.parseOverrides(JSON.stringify({
    u5: { field: 'battery.glasses', params: {} },
    coding: { field: 'feed.agenda', params: {} },
    idx1: { field: 'index.move', params: { index: 'HSI' } },
  }), hud.base, hud.hud);
  hud.setOverrides(swapped);
  assert.equal(data.designNeeds(hud.design()).battery, true);
  await hud.feed.tick();
  const f2 = hud.frame();
  assert.deepEqual(plain(f2.report.warnings), []);
  assert.ok(f2.report.texts.some(t => t.slot === 'u5' && t.text.includes('82%')), 'swapped battery bar renders');
  assert.ok(f2.report.texts.some(t => t.slot === 'coding' && t.text.includes('24M')), 'swapped coding slot renders agenda');
  assert.ok(f2.report.texts.some(t => t.slot === 'idx1' && t.text.includes('HSI')), 'swapped index renders HSI');
});

test('Phone HUD card switches style, lists distinct slot titles for Rain Archive, and all 9 i18n glasses menu labels fit 32 UTF-8 bytes', async () => {
  const { document } = parseHTML('<html><body><div id="hud-style-row"></div><div id="hud-slots"></div><button id="hud-reset">Reset</button></body></html>');
  const hud = makeHud();
  let curStyle = 'investor';
  let overrides = {};
  const w = weather.createHudWeather({ fetch: async () => ({ ok: false }), now: () => NOW, geolocation: () => undefined, load: async () => '', save: async () => {}, locale: () => 'en-GB' });
  await w.load();
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => hud.base, hud: () => hud.hud,
    style: () => curStyle,
    setStyle: async next => { curStyle = next; overrides = {}; hud.setStyle(next, overrides); card.render(); },
    overrides: () => overrides,
    save: async next => { overrides = plain(next); card.render(); },
    provider: () => 'demo', providerName: () => 'Demo data',
    watchlist: async () => [], checkTicker: async () => false,
    unavailable: () => new Set(), weather: w, weatherChanged: () => {},
  });
  card.render();
  const styleSel = document.querySelector('#hud-style-row select');
  assert.ok(styleSel, 'style dropdown rendered');
  assert.deepEqual([...styleSel.options].map(o => o.value), ['investor', 'rain-archive', 'rain-archive-large']);
  for (const o of styleSel.options) o.selected = o.value === 'rain-archive';
  Object.defineProperty(styleSel, 'value', { configurable: true, get: () => 'rain-archive' });
  styleSel.dispatchEvent(new document.defaultView.Event('change'));
  await new Promise(r => setImmediate(r));
  assert.equal(curStyle, 'rain-archive');
  assert.equal(document.querySelectorAll('#hud-slots .hud-slot').length, 19);
  assert.equal(document.getElementById('hud-reset').textContent, 'Reset to default');

  // Every Rain Archive slot row title in Settings > HUD home is unique.
  const titles = [...document.querySelectorAll('#hud-slots .hud-slot-t')].map(n => n.textContent);
  assert.equal(new Set(titles).size, titles.length, titles.join(' | '));

  // All 9 languages carry the new keys and stay within the G2's 32-byte UTF-8 menu label limit.
  const enc = new TextEncoder();
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const k of ['hudF_feed_coding', 'hudStyleLabel', 'hudStyleInvestor', 'hudStyleRainArchive', 'hudStyleRainArchiveLarge', 'hudStyleMenu', 'hudResetStyle']) {
      assert.ok(dict[k], `${lang} missing ${k}`);
    }
    for (const styleKey of ['hudStyleInvestor', 'hudStyleRainArchive', 'hudStyleRainArchiveLarge']) {
      const label = dict.hudStyleMenu.replace('{0}', dict[styleKey]);
      assert.ok(enc.encode(label).length <= 32, `${lang} "${label}" exceeds 32 UTF-8 bytes (${enc.encode(label).length})`);
    }
  }
});
