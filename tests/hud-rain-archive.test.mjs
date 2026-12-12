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
const veilMod = load('hud-home/styles/veil-meridian.ts');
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
      readMailUnread: async () => null, readCoding: async () => [],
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
  for (const want of ['14:32', 'FRI 11 DEC', '21°', 'CLOUD', '78%', 'DESIGN REVIEW', '28M', 'NYSE 7H58', 'DEMO500', 'DEMOTECH', 'FBKM US', 'CL 5H', '42%', 'Alex:', 'Still on for lunch tomorrow?', 'Sent the deck, see page 4', 'Build 412 passed', 'hud-home:', 'markets: Tests pass', 'CODE', 'MKTS']) {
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
  const codingFill = probe.texts.find(t => t.text.includes('markets: Tests pass'));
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
    { state: 'waiting', ws: 'a-very-long-workspace-name', text: 'Approve the plan' },
    { state: 'done', ws: 'markets', text: 'Tests pass' },
  ];
  const hud = makeHud({
    demo: () => false,
    readers: {
      provider: () => 'bloomberg', quotas: () => [],
      quotesFor: async syms => syms.map(symbol => ({ symbol, last: 184.2, changePct: 1.6 })),
      readMessages: async () => ({ items: [{ from: '陳大文', text: '明天下午三點開會 👍' }, { from: 'Maya', text: 'x'.repeat(120) }], unread: 2 }),
      readAgenda: async () => [{ title: 'Very Long Quarterly Architecture Review Meeting', startAt: NOW + 24 * 60_000 }],
      readUsage: async () => ({ claude5h: 85, claudeWeek: 61, codexWeek: 35, cursorPlan: 28, agyGemini5h: 18 }),
      readMailUnread: async () => 7, readCoding: async () => codingFeed,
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

test('Rain Archive glows stay within Veil Meridian measured bounds (clock exact, side/orb Veil+1 tight dithered halos)', () => {
  const hud = makeHud();
  hud.setStyle('rain-archive');
  const style = hud.style();
  assert.equal(typeof style.post, 'function', 'Rain Archive exposes post() for Veil-matched clock & Veil+1 accent blooms');

  // 1. Clock bloom parameters match Veil Meridian (r=3, gain=0.36, cap=0.22 -> peak <= L3 within 1-5 px of strokes).
  assert.equal(rainArchiveMod.CLOCK_BLOOM_RADIUS, 3);
  assert.equal(rainArchiveMod.CLOCK_BLOOM_GAIN, 0.36);
  assert.ok(rainArchiveMod.CLOCK_BLOOM_CAP <= 0.22 + 1e-9);
  assert.equal(rainArchiveMod.ACCENT_BLOOM_RADIUS, 4);
  assert.ok(rainArchiveMod.ACCENT_BLOOM_CAP <= 4 / 15 + 1e-9, 'accent bloom capped at Veil clock + 1 level (L4)');

  // Verify post() on synthetic L15 clock strokes produces a tight <=L3 halo within <=5 px and never touches keep-clear.
  const W = 576, H = 288;
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  for (let y = 23; y <= 41; y++) for (const sx of [50, 66, 82, 98, 114]) {
    for (let dx = 0; dx < 3; dx++) {
      const idx = (y * W + sx + dx) * 4;
      rgba[idx] = 0x4d; rgba[idx + 1] = 0xff; rgba[idx + 2] = 0x7a;
    }
  }
  const shown = home.demoDesign(hud.design());
  const f = render.styleFrame(hud.hud, shown, hud.data(), { bridge: true, demo: true, now: NOW });
  style.post(rgba, W, H, f);
  const postPanel = render.panelPixels(rgba, shown, 15);
  let clockHaloPeak = 0, clockHaloMaxDist = 0;
  for (let y = 10; y <= 52; y++) for (let x = 35; x <= 156; x++) {
    const lv = Math.round(postPanel[y * W + x] / 17);
    if (lv === 0 || lv >= 14) continue;
    if (lv > clockHaloPeak) clockHaloPeak = lv;
    let minD = 999;
    for (const sx of [50, 66, 82, 98, 114]) {
      const dx = x < sx ? sx - x : x > sx + 2 ? x - (sx + 2) : 0;
      const dy = y < 23 ? 23 - y : y > 41 ? y - 41 : 0;
      const d = Math.hypot(dx, dy);
      if (d < minD) minD = d;
    }
    if (minD > clockHaloMaxDist) clockHaloMaxDist = minD;
  }
  assert.ok(clockHaloPeak >= 1 && clockHaloPeak <= 3, `clock halo peak must match Veil (1..3), got L${clockHaloPeak}`);
  assert.ok(clockHaloMaxDist <= 5.0, `clock halo must stay tight within <=5 px of strokes, got ${clockHaloMaxDist.toFixed(1)} px`);

  // 2. Analytical Veil+1 anchor halo & bottom orb profiles stay bounded and decay monotonically to 0 by 6-8 px outside core.
  assert.ok(rainArchiveMod.SIDE_VEIL_PEAK <= veilMod.CLOCK_BLOOM_PEAK + 1.5, `side veil dots <= Veil+1 (${veilMod.CLOCK_BLOOM_PEAK + 1.5})`);
  assert.ok(rainArchiveMod.DATUM_THREAD_PEAK <= 3.5, `datum thread capped at <= L3, got ${rainArchiveMod.DATUM_THREAD_PEAK}`);
  assert.ok(rainArchiveMod.ANCHOR_HALO_PEAK <= 4.0, `anchor halo peak <= L4, got ${rainArchiveMod.ANCHOR_HALO_PEAK}`);
  assert.ok(rainArchiveMod.ORB_GLOW_PEAK <= 4.5 && rainArchiveMod.ORB_GLOW_PEAK <= veilMod.CLOCK_BLOOM_PEAK + 1.5,
    `orb glow peak ${rainArchiveMod.ORB_GLOW_PEAK} must stay within Veil+1 (<= L4)`);

  let prevAnchor = Infinity;
  for (let d = 1; d <= 9; d++) {
    const v = rainArchiveMod.anchorHaloLevel(34 + d, 32, 34, 32);
    assert.ok(v <= prevAnchor + 1e-9, `anchor halo monotonic at d=${d}`);
    prevAnchor = v;
  }
  assert.equal(prevAnchor, 0, 'anchor halo decays completely to 0 by 9 px');

  let prevOrb = Infinity;
  const orbLevels = new Set();
  for (let edge = 0; edge <= 10; edge++) {
    const v = rainArchiveMod.orbGlowLevel(203 + rainArchiveMod.ORB_GLOW_CORE_R + edge, 275, 203, 275);
    assert.ok(v <= prevOrb + 1e-9, `orb glow monotonic at edge=${edge}: ${v} > ${prevOrb}`);
    prevOrb = v;
    if (Math.round(v) > 0) orbLevels.add(Math.round(v));
  }
  assert.equal(prevOrb, 0, 'orb halo decays completely to 0 beyond ~8 px outside core');
  assert.ok(orbLevels.size >= 3, `orb glow spans >= 3 distinct non-zero levels before 0, got [${[...orbLevels].join(', ')}]`);

  // 3. Actual quantized 16-level frame confirms zero clock oval, zero flat meeting pill, rain dots/threads <= L3, and tight <= L4 orb halo.
  const frame = hud.frame();
  const full = new Uint8Array(W * H);
  const offsets = [[0, 0], [288, 0], [0, 144], [288, 144]];
  for (let t = 0; t < 4; t++) {
    const [ox, oy] = offsets[t];
    for (let y = 0; y < 144; y++) for (let x = 0; x < 288; x++) full[(oy + y) * W + ox + x] = Math.round(frame.tiles[t][y * 288 + x] / 17);
  }
  // Above the clock digits (where the old 108x42 oval sat): must be 100% clear (0).
  let oldOvalLit = 0;
  for (let y = 11; y <= 19; y++) for (let x = 42; x <= 142; x++) if (full[y * W + x] > 0) oldOvalLit++;
  assert.equal(oldOvalLit, 0, `old clock oval area above digits must be clear, found ${oldOvalLit} lit px`);

  // Left of the meeting text (where the old flat 146x15 pill extended): must be 100% clear (0).
  let oldPillLit = 0;
  for (let y = 21; y <= 37; y++) for (let x = 394; x <= 418; x++) if (full[y * W + x] > 0) oldPillLit++;
  assert.equal(oldPillLit, 0, `old flat meeting pill tail must be gone, found ${oldPillLit} lit px`);

  // Side rain-dot veil & datum thread preserved at <= L3.
  let veilPeak = 0, threadPeak = 0;
  for (let y = 80; y <= 155; y++) {
    if (full[y * W + 34] > threadPeak) threadPeak = full[y * W + 34];
    for (let x = 4; x <= 80; x++) if (x !== 34 && full[y * W + x] > veilPeak) veilPeak = full[y * W + x];
  }
  assert.ok(veilPeak >= 2 && veilPeak <= 3, `side rain-veil dots preserved at L2-L3, got L${veilPeak}`);
  assert.ok(threadPeak >= 2 && threadPeak <= 3, `datum thread capped at L2-L3, got L${threadPeak}`);

  // Bottom selected-module orb halo (ball=0 -> orbX=203, orbY=275, outside drop core d>5, excluding rail dots and right-side trail droplets): peak <= L4 and 0 by d>=13.
  let orbHaloPeak = 0, orbFarLit = 0;
  for (let y = 265; y < H; y++) for (let x = 165; x <= 245; x++) {
    if (y === 275 && Math.abs(x - 203) >= 8) continue;
    if (x >= 209 && Math.abs(y - 275) <= 4) continue; // skip the 3 fading phosphor trail droplets and their micro-halos
    const d = Math.hypot(x - 203, y - 275);
    const lv = full[y * W + x];
    if (d > 5.0 && lv > orbHaloPeak) orbHaloPeak = lv;
    if (d >= 13.0 && lv > 0) orbFarLit++;
  }
  assert.ok(orbHaloPeak >= 1 && orbHaloPeak <= 4, `bottom orb halo peak must be L1-L4, got L${orbHaloPeak}`);
  assert.equal(orbFarLit, 0, `bottom orb halo must decay to 0 by 13 px from orb centre, found ${orbFarLit} lit px`);
});
