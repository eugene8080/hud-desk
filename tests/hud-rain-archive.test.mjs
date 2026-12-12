// Track 2 Direction 05 — Rain Archive (2026-12-11; app/src/hud-home/styles/rain-archive.ts):
// 576x288 16-level G2 rendering through the shared HudStyle registry and shared test loader (tests/app-loader.mjs),
// 100% clear 180x110 centre, >=90% clear glass, 3x15 dot-matrix meters, smooth 4.5 px cap Blex Mono feeds
// fitting full sentences, CJK/emoji safety, long-workspace action preservation, Extra dimming, dirty-tile diffing,
// complication swaps, and flat compact Settings > HUD home rendering on main's HUD style picker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { appLoader } from './app-loader.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const load = appLoader();

const catalog = load('hud-home/hud-catalog.ts');
const data = load('hud-home/hud-data.ts');
const render = load('hud-home/hud-render.ts');
const stylesMod = load('hud-home/styles/index.ts');
const rainArchiveMod = load('hud-home/styles/rain-archive.ts');
const home = load('hud-home/hud-home.ts');
const weather = load('hud-home/hud-weather.ts');
const phoneHudMod = load('hud-home/phone-hud.ts');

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
      readCodingMessages: async () => [], readMailUnread: async () => null, readCoding: async () => [],
      readWeather: async () => null, readBatteries: async () => ({}),
    },
    changed: () => {}, setTimer: () => 0, clearTimer: () => {},
    ...over,
  };
  return home.createHudHome(deps);
}

test('Rain Archive is registered under id rain-archive with the HudStyle contract and isolated overrides key', () => {
  const hud = makeHud();
  const list = stylesMod.hudStyles(hud.hud);
  const ra = list.find(s => s.id === 'rain-archive');
  assert.ok(ra, 'rain-archive registered in styles/index.ts');
  assert.equal(ra.name, 'Rain Archive');
  assert.equal(ra.track, 2);
  assert.equal(ra.resetLabel, 'Rain Archive');
  assert.equal(ra.design, rainArchiveMod.RAIN_ARCHIVE_DESIGN);
  assert.equal(ra.design, rainArchiveMod.RAIN_DESIGN);
  assert.equal(stylesMod.parseHudStyle('rain-archive', list), 'rain-archive');
  assert.equal(stylesMod.parseHudStyle('unknown', list), 'vector-ledger');
  assert.equal(stylesMod.overridesKey('vector-ledger'), 'hud-overrides');
  assert.equal(stylesMod.overridesKey('rain-archive'), 'hud-overrides-rain-archive');
});

test('Rain Archive renders cleanly on 576x288: zero warnings, 100% clear 180x110 centre, exact 16 levels, Demo securities, Extra dimming', () => {
  const hud = makeHud();
  assert.equal(hud.setStyle('rain-archive'), true);
  assert.equal(hud.style().id, 'rain-archive');
  assert.equal(hud.base.name, 'Rain Archive');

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
  for (const v of levels) assert.equal(v % 17, 0, `${v} is a valid G2 level`);
  assert.ok(levels.size >= 8 && levels.size <= 16, `expected rich multi-level ramp, got ${levels.size}`);
  let clearPx = 0;
  for (let i = 0; i < full.length; i++) if (full[i] === 0) clearPx++;
  assert.ok(clearPx / full.length >= 0.90, `expected >= 90% open glass, got ${(100 * clearPx / full.length).toFixed(1)}%`);
  for (let y = 89; y < 199; y++) for (let x = 198; x < 378; x++) {
    assert.equal(full[y * 576 + x], 0, `keep-clear centre pixel (${x},${y}) must be level 0`);
  }

  // Key compact Rain Archive text elements are emitted, with Demo securities only and full smooth Blex Mono feed lines.
  const texts = frame.report.texts.map(t => t.text);
  for (const want of ['14:32', 'FRI 11 DEC', '21°', 'CLOUD', '78%', 'DESIGN REVIEW', '28M', 'NYSE 7H58', 'DEMO500', 'DEMOTECH', 'FBKM US', 'CL 5H', '42%', 'Alex:', 'Still on for lunch tomorrow?', 'Sent the deck, see page 4', 'Build 412 passed', 'atlas:', 'beacon: Retries pass.', 'CODE', 'MKTS']) {
    assert.ok(texts.some(t => t.includes(want)), `missing "${want}" in: ${texts.join(' | ')}`);
  }
  for (const t of frame.report.texts.filter(x => x.slot === 'msgs' || x.slot === 'coding')) {
    assert.equal(t.clipped, false, `standard Demo feed line should fit without clipping: "${t.text}"`);
  }
  assert.ok(!texts.some(t => /\b(NVDA|SPX|NDX)\b/.test(t)), `Demo mode must not show real tickers: ${texts.join(' | ')}`);

  // Confirm small feeds draw through smooth outline font (Blex Mono, 4.5 px cap) rather than bitmap glyphs.
  const probe = render.softCanvas();
  const shown = home.demoDesign(hud.design());
  const fProbe = render.styleFrame(hud.hud, shown, hud.data(), { bridge: true, demo: true, now: NOW });
  hud.style().draw(probe.ctx, fProbe);
  const feedFill = probe.texts.find(t => t.text.includes('Still on for lunch tomorrow?'));
  assert.ok(feedFill, 'message feed drawn via fillText (smooth Blex Mono)');
  assert.match(feedFill.font, /HUDF-blexmono/, `expected Blex Mono outline font, got ${feedFill.font}`);
  const codingFill = probe.texts.find(t => t.text.includes('beacon: Retries pass.'));
  assert.ok(codingFill, 'coding feed drawn via fillText (smooth Blex Mono)');
  assert.match(codingFill.font, /HUDF-blexmono/, `expected Blex Mono outline font, got ${codingFill.font}`);

  // Extra dimming scales bright pixels cleanly without turning any lit pixel off.
  const dim = makeHud({ inkLevel: () => 5 });
  dim.setStyle('rain-archive');
  const dimFrame = dim.frame();
  assert.ok(dimFrame.tiles.flat().reduce((m, v) => Math.max(m, v), 0) <= 5 * 17);
  assert.equal(dimFrame.tiles.flat().filter(v => v > 0).length, frame.tiles.flat().filter(v => v > 0).length);

  // Moving the raindrop orb from CODE (tile 2) to MKTS (tile 3) changes only the bottom tiles (2 & 3).
  for (let i = 0; i < 5; i++) hud.moveBall(1);
  assert.equal(hud.ballModule(), 'markets');
  const moved = hud.frame();
  assert.deepEqual(plain(render.changedTiles(frame.tiles, moved.tiles)), [2, 3]);
});

test('Rain Archive handles CJK messages, emoji stripping, long workspace names, offline dimming, and complication swaps', async () => {
  const codingFeed = [
    { from: 'a-very-long-workspace-name', text: 'Approve the plan' },
    { from: 'markets', text: 'Tests pass' },
  ];
  const hud = makeHud({
    demo: () => false,
    readers: {
      provider: () => 'bloomberg', quotas: () => [],
      quotesFor: async syms => syms.map(symbol => ({ symbol, last: 184.2, changePct: 1.6 })),
      readMessages: async () => ({ items: [{ from: '陳大文', text: '明天下午三點開會 👍' }, { from: 'Maya', text: 'x'.repeat(120) }], unread: 2 }),
      readAgenda: async () => [{ title: 'Very Long Quarterly Architecture Review Meeting', startAt: NOW + 24 * 60_000 }],
      readUsage: async () => ({ claude5h: 85, claudeWeek: 61, codexWeek: 35, cursorPlan: 28, agyGemini5h: 18 }),
      readCodingMessages: async () => codingFeed, readMailUnread: async () => 7, readCoding: async () => [],
      readWeather: async () => ({ temp: 21, humidity: 68, cond: 'cloud' }), readBatteries: async () => ({ glasses: 82, phone: 64 }),
    },
  });
  hud.setStyle('rain-archive');
  assert.equal(data.designNeeds(hud.design()).codingMessages, true);
  assert.equal(data.designNeeds(hud.design()).weather, true);
  await hud.feed.tick();
  const frame = hud.frame();
  assert.deepEqual(plain(frame.report.warnings), []);
  assert.ok(frame.report.texts.some(t => t.slot === 'msgs' && t.text.includes('陳大文')), 'CJK message preserved');
  assert.ok(!frame.report.texts.some(t => /👍/.test(t.text)), 'emoji stripped');
  assert.ok(frame.report.texts.some(t => t.slot === 'msgs' && t.clipped), 'long message clipped with ellipsis');
  assert.ok(frame.report.texts.some(t => t.slot === 'mtg_title' && t.clipped), 'long meeting title clipped');
  assert.ok(frame.report.texts.some(t => t.slot === 'coding' && t.text.includes('Approve')), 'long workspace trims head so action stays readable');

  // Swap complications on Rain Archive via standard overrides (usage bar -> glasses battery, coding list -> agenda, index -> HSI).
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

test('Phone HUD card switches style via #hud-style and renders flat compact hairline slot rows for Rain Archive', async () => {
  const { document } = parseHTML('<html><body><div class="hud-style" id="hud-style"></div><div id="hud-slots"></div><button id="hud-reset">Reset</button></body></html>');
  const hud = makeHud();
  const w = weather.createHudWeather({ fetch: async () => ({ ok: false }), now: () => NOW, geolocation: () => undefined, load: async () => '', save: async () => {}, locale: () => 'en-GB' });
  await w.load();
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => hud.base, hud: () => hud.hud,
    styles: () => hud.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel })),
    style: () => hud.style().id,
    setStyle: async next => { hud.setStyle(next); card.render(); },
    overrides: () => hud.overrides(),
    save: async next => { hud.setOverrides(plain(next)); card.render(); },
    provider: () => 'demo', providerName: () => 'Demo data',
    watchlist: async () => [], checkTicker: async () => false,
    unavailable: () => new Set(), weather: w, weatherChanged: () => {},
  });
  card.render();

  const styleSel = document.querySelector('#hud-style select');
  assert.ok(styleSel, 'HUD style dropdown rendered');
  assert.ok([...styleSel.options].some(o => o.value === 'rain-archive' && o.textContent === 'Rain Archive'));
  for (const o of styleSel.options) o.selected = o.value === 'rain-archive';
  Object.defineProperty(styleSel, 'value', { configurable: true, get: () => 'rain-archive' });
  styleSel.dispatchEvent(new document.defaultView.Event('change'));
  await new Promise(r => setImmediate(r));

  assert.equal(hud.style().id, 'rain-archive');
  assert.equal(document.getElementById('hud-reset').textContent, 'Reset to Rain Archive');
  assert.equal(document.querySelectorAll('#hud-slots .hud-slot').length, 19);

  // Flat compact rows omit redundant visible "Shows" labels while preserving aria-label on every <select>.
  assert.equal(document.querySelectorAll('#hud-slots .hud-slot label.hud-pick').length, 0);
  const slotSelects = [...document.querySelectorAll('#hud-slots .hud-slot select')];
  assert.ok(slotSelects.length >= 18);
  for (const s of slotSelects) assert.ok(s.getAttribute('aria-label'), 'select keeps accessible aria-label');
  assert.ok(document.querySelector('#hud-slots .hud-group .hud-slot-1'), 'grouped single-select slots use compact layout');
  assert.ok(document.querySelector('#hud-slots .hud-group .hud-ctls-2'), 'dual-select slots have a second control');
  assert.deepEqual([...document.querySelectorAll('#hud-slots .hud-group-h')].map(n => n.textContent),
    ['Top left box', 'Top right box', 'Upper right box', 'Lower left bars']);

  // Every Rain Archive slot name in Settings > HUD home is unique.
  const names = [...document.querySelectorAll('#hud-slots .hud-slot')].map(n => n.dataset.slotName);
  assert.equal(new Set(names).size, names.length, names.join(' | '));
});

test('Rain Archive R3: half-size 9.75 px clock, tidy date/weather, L1 thinned rain veil & threads, and ZERO glow/bloom/halo anywhere', () => {
  const hud = makeHud();
  hud.setStyle('rain-archive');
  const style = hud.style();

  // 1. Zero glow pass and zero glow/bloom/halo constants everywhere.
  assert.equal(style.post, undefined, 'Rain Archive must have no post() glow pass (0 lit pixels from glow passes)');
  assert.equal(rainArchiveMod.RAIN_ARCHIVE_DESIGN.global.glow, false);
  assert.equal(rainArchiveMod.RAIN_ARCHIVE_DESIGN.global.glowSize, 0);
  assert.equal(rainArchiveMod.CLOCK_CAP_PX, 9.75);
  assert.equal(rainArchiveMod.CLOCK_BLOOM_RADIUS, 0);
  assert.equal(rainArchiveMod.CLOCK_BLOOM_GAIN, 0);
  assert.equal(rainArchiveMod.CLOCK_BLOOM_CAP, 0);
  assert.equal(rainArchiveMod.ACCENT_BLOOM_RADIUS, 0);
  assert.equal(rainArchiveMod.ACCENT_BLOOM_GAIN, 0);
  assert.equal(rainArchiveMod.ACCENT_BLOOM_CAP, 0);
  assert.equal(rainArchiveMod.ANCHOR_HALO_PEAK, 0);
  assert.equal(rainArchiveMod.ANCHOR_HALO_RADIUS, 0);
  assert.equal(rainArchiveMod.ORB_GLOW_PEAK, 0);
  assert.equal(rainArchiveMod.ORB_GLOW_FALLOFF, 0);
  assert.equal(rainArchiveMod.SIDE_VEIL_PEAK, 1.0, 'side rain-veil dots minimized to L1');
  assert.equal(rainArchiveMod.DATUM_THREAD_PEAK, 1.0, 'outer datum threads minimized to L1');

  for (let d = 0; d <= 10; d++) {
    assert.equal(rainArchiveMod.anchorHaloLevel(34 + d, 28, 34, 28), 0, `anchor halo must be 0 at d=${d}`);
    assert.equal(rainArchiveMod.orbGlowLevel(203 + d, 275, 203, 275), 0, `orb halo must be 0 at d=${d}`);
  }

  // 2. Actual quantized 16-level frame confirms tidy upper-left block, zero clock/meeting/anchor/orb glow, and L1 thinned rain veil & threads.
  const W = 576, H = 288;
  const frame = hud.frame();
  const timeRec = frame.report.texts.find(t => t.slot === 'time');
  const dateRec = frame.report.texts.find(t => t.slot === 'date');
  const wxRec = frame.report.texts.find(t => t.slot === 'wx_temp');
  assert.ok(timeRec && dateRec && wxRec, 'upper-left clock, date, and weather reported');
  assert.ok(timeRec.y1 - timeRec.y0 <= 11, `clock height halved to ~10 px, got ${timeRec.y1 - timeRec.y0}`);
  assert.ok(dateRec.y0 > timeRec.y1 && dateRec.y0 - timeRec.y1 <= 8, `date tucked cleanly below clock (${timeRec.y1} -> ${dateRec.y0})`);
  assert.ok(wxRec.y0 > dateRec.y1 && wxRec.y0 - dateRec.y1 <= 7, `weather tucked cleanly below date (${dateRec.y1} -> ${wxRec.y0})`);

  const full = new Uint8Array(W * H);
  const offsets = [[0, 0], [288, 0], [0, 144], [288, 144]];
  for (let t = 0; t < 4; t++) {
    const [ox, oy] = offsets[t];
    for (let y = 0; y < 144; y++) for (let x = 0; x < 288; x++) full[(oy + y) * W + ox + x] = Math.round(frame.tiles[t][y * 288 + x] / 17);
  }

  // Zero glow / oval / anchor halo anywhere around the upper-left clock (outside the 3x3 datum mark at (34, 28)).
  let clockHaloPx = 0;
  for (let y = 11; y <= 38; y++) for (let x = 36; x <= 142; x++) if (full[y * W + x] > 0) clockHaloPx++;
  assert.equal(clockHaloPx, 0, `upper-left clock backdrop must be 100% glow-free, found ${clockHaloPx} lit backdrop px`);

  // Zero meeting pill or bloom anywhere in the upper-right meeting band (outside the 3x3 datum mark at (541, 29)).
  let mtgBackdropPx = 0;
  for (let y = 21; y <= 37; y++) for (let x = 394; x <= 539; x++) if (full[y * W + x] > 0) mtgBackdropPx++;
  assert.equal(mtgBackdropPx, 0, `meeting band must have 0 glow/pill backdrop pixels, found ${mtgBackdropPx}`);

  // Zero radial anchor halos around all datum anchor marks (distance 2..6 px outside each 3x3 crosshair).
  let anchorHaloPx = 0;
  for (const [ax, ay] of [[34, 28], [541, 29], [541, 50], [34, 236], [541, 242]]) {
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const d = Math.hypot(dx, dy);
      if (d < 2 || d > 6) continue;
      const gx = ax + dx, gy = ay + dy;
      if (gx === ax) continue; // L1 datum thread column
      if (full[gy * W + gx] > 1) anchorHaloPx++; // L1 rain veil dots allowed; any > L1 is halo
    }
  }
  assert.equal(anchorHaloPx, 0, `all datum anchors must have 0 radial halo pixels, found ${anchorHaloPx}`);

  // Zero orb or trail droplet halo pixels anywhere around the bottom rail cursor (ball=0 -> orbX=203, orbY=275).
  let orbHaloPx = 0;
  for (let y = 264; y < H; y++) for (let x = 185; x <= 238; x++) {
    if (y === 275 && Math.abs(x - 203) >= 8) continue; // single-pixel rail dots
    if ((y === 274 || y === 275) && ((x >= 213 && x <= 214) || (x >= 221 && x <= 222) || (x >= 229 && x <= 230))) continue; // 3 crisp 2x2 trail droplets
    if (Math.abs(x - 203) <= 3 && y >= 270 && y <= 278) continue; // crisp raindrop cursor silhouette
    if (full[y * W + x] > 0) orbHaloPx++;
  }
  assert.equal(orbHaloPx, 0, `bottom raindrop cursor and trail must have 0 halo pixels, found ${orbHaloPx}`);

  // Side rain-dot veil & datum threads kept as a pattern strictly at L1 (and thinned below solid density).
  let veilPeak = 0, veilLit = 0, threadPeak = 0, threadLit = 0;
  for (let y = 75; y <= 155; y++) {
    for (const tx of [34, 541]) {
      const lv = full[y * W + tx];
      if (lv > threadPeak) threadPeak = lv;
      if (lv > 0) threadLit++;
    }
    for (let x = 4; x <= 80; x++) {
      if (x === 34) continue;
      const lv = full[y * W + x];
      if (lv > veilPeak) veilPeak = lv;
      if (lv > 0) veilLit++;
    }
  }
  assert.equal(veilPeak, 1, `side rain-veil dots must be strictly L1, got L${veilPeak}`);
  assert.ok(veilLit >= 15 && veilLit <= 70, `thinned side rain-veil pattern preserved (${veilLit} L1 dots in mid-left zone)`);
  assert.equal(threadPeak, 1, `datum threads must be strictly L1, got L${threadPeak}`);
  assert.ok(threadLit >= 50 && threadLit <= 100, `datum threads kept and stippled below solid density (${threadLit}/162 mid px)`);
});
