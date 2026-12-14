// Fast Vector Ledger (trial, 2026-12-14): verifies the 12-container retiled layout invariants,
// page-limits preflight, zero keepClear overlap, minimal diffing (0 images on clock/price/list/usage ticks,
// only hud-rail on rail moves + ~4.7 fps animation steps), Night mode, Extra dimming, and opt-in Settings toggle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';
import { loadI18n } from './load-i18n.mjs';

const load = appLoader();
const { createHudHome, demoDesign, hudDemoInputs } = load('hud-home/hud-home');
const { hudData } = load('hud-home/hud-data');
const { softCanvas } = load('hud-home/hud-render');
const { createPhoneHud } = load('hud-home/phone-hud');
const { checkPage, PAGE_LIMITS } = load('page-limits');
const { INK_MAX, nativeTextColor, SCREEN } = load('fine-text');
const {
  diffFastHudFrames,
  FAST_HUD_IMAGES,
  FAST_HUD_KEEP_CLEAR,
  FAST_HUD_RAIL_BYTES,
  FAST_HUD_TEXTS,
  FAST_HUD_TOTAL_IMAGE_BYTES,
  FAST_HUD_VISIBLE_TEXTS,
  FAST_RAIL_ANIM_FRACTIONS,
  FAST_RAIL_FRAME_MS,
  fastHudPageSpec,
  HUD_FAST_TRIAL_KEY,
  parseHudFastTrial,
  renderFastHudFrame,
  renderFastRailTile,
  scaleFastHudFrame,
} = load('hud-home/fast-vector-ledger');

const NOW = Date.parse('2026-12-11T13:32:00Z');
const OFFSET = 60;
const MODULES = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];

const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const plain = value => JSON.parse(JSON.stringify(value));

function makeHome() {
  return createHudHome({
    now: () => NOW,
    offsetMinutes: () => OFFSET,
    modules: () => MODULES,
    active: () => 'coding',
    bridge: () => true,
    demo: () => true,
    inkLevel: () => INK_MAX,
    canvas: () => softCanvas(),
    readers: {},
    changed() {},
  });
}

function makeScenarioData(home, { minuteDelta = 0, priceBump = false, newMsg = false, usage5h, ball = 0 } = {}) {
  const now = NOW + minuteDelta * 60_000;
  const design = demoDesign(home.base);
  const demo = hudDemoInputs(now);
  if (priceBump) {
    demo.quotes = {
      ...demo.quotes,
      DEMO500: { changePct: 0.72 },
      DEMOTECH: { changePct: 1.14 },
      DEMOASIA: { changePct: -0.28 },
      'FBKM US': { price: 132.15, changePct: 2.65 },
      'CTSO HK': { price: 18.24, changePct: -0.98 },
    };
  }
  if (newMsg) {
    demo.messages = [{ from: 'Sam', text: 'Shipped the retile trial' }, ...demo.messages.slice(0, 2)];
    demo.unread = 6;
  }
  if (typeof usage5h === 'number') {
    demo.claude5h = usage5h;
    demo.usage = { ...demo.usage, claude5h: usage5h };
  }
  return { design, now, data: hudData(design, { ...demo, now, offsetMinutes: OFFSET, modules: MODULES, active: 0, ball }) };
}

test('Fast HUD container map satisfies all G2 page limits and has zero overlap with keepClear', () => {
  assert.ok(FAST_HUD_IMAGES.length <= PAGE_LIMITS.images, 'at most 4 image containers');
  assert.ok(FAST_HUD_TEXTS.length <= PAGE_LIMITS.texts, 'at most 8 text containers');
  assert.ok(FAST_HUD_IMAGES.length + FAST_HUD_TEXTS.length <= PAGE_LIMITS.containersTotal, 'at most 12 total containers');
  assert.equal(FAST_HUD_TEXTS.filter(t => t.eventCapture === 1).length, 1, 'exactly 1 event capture container');
  assert.equal(FAST_HUD_IMAGES.filter(i => i.role === 'animated').length, 1, 'exactly 1 animated image container');

  // All 4 image containers within SDK bounds and outside keepClear.
  for (const img of FAST_HUD_IMAGES) {
    assert.ok(img.w >= PAGE_LIMITS.imageWidth[0] && img.w <= PAGE_LIMITS.imageWidth[1], `${img.name} width ${img.w}`);
    assert.ok(img.h >= PAGE_LIMITS.imageHeight[0] && img.h <= PAGE_LIMITS.imageHeight[1], `${img.name} height ${img.h}`);
    assert.ok(img.x >= 0 && img.y >= 0 && img.x + img.w <= SCREEN.width && img.y + img.h <= SCREEN.height, `${img.name} inside screen`);
    assert.equal(overlaps(img, FAST_HUD_KEEP_CLEAR), false, `${img.name} must not overlap keepClear`);
    assert.ok(img.name.length <= PAGE_LIMITS.nameChars, `${img.name} name within 16 chars`);
  }

  // All 7 visible native text containers inside screen and outside keepClear.
  for (const txt of FAST_HUD_VISIBLE_TEXTS) {
    assert.ok(txt.x >= 0 && txt.y >= 0 && txt.x + txt.w <= SCREEN.width && txt.y + txt.h <= SCREEN.height, `${txt.name} inside screen`);
    assert.equal(overlaps(txt, FAST_HUD_KEEP_CLEAR), false, `${txt.name} must not overlap keepClear`);
    assert.ok(txt.name.length <= PAGE_LIMITS.nameChars, `${txt.name} name within 16 chars`);
  }

  // Image containers do not overlap each other; visible text containers do not overlap each other.
  for (let i = 0; i < FAST_HUD_IMAGES.length; i++) {
    for (let j = i + 1; j < FAST_HUD_IMAGES.length; j++) {
      assert.equal(overlaps(FAST_HUD_IMAGES[i], FAST_HUD_IMAGES[j]), false,
        `${FAST_HUD_IMAGES[i].name} and ${FAST_HUD_IMAGES[j].name} overlap`);
    }
  }
  for (let i = 0; i < FAST_HUD_VISIBLE_TEXTS.length; i++) {
    for (let j = i + 1; j < FAST_HUD_VISIBLE_TEXTS.length; j++) {
      assert.equal(overlaps(FAST_HUD_VISIBLE_TEXTS[i], FAST_HUD_VISIBLE_TEXTS[j]), false,
        `${FAST_HUD_VISIBLE_TEXTS[i].name} and ${FAST_HUD_VISIBLE_TEXTS[j].name} overlap`);
    }
  }

  // Total image bytes are much smaller than 4 quadrants (165,888 B) and rail box is tiny.
  assert.ok(FAST_HUD_TOTAL_IMAGE_BYTES < 80_000, `total image bytes ${FAST_HUD_TOTAL_IMAGE_BYTES} < 80,000`);
  assert.ok(FAST_HUD_RAIL_BYTES < 8_000, `rail bytes ${FAST_HUD_RAIL_BYTES} < 8,000`);

  // Page-limits preflight passes cleanly on both empty mount and populated Demo frame.
  assert.deepEqual(plain(checkPage(fastHudPageSpec())), []);
  const home = makeHome();
  const { design, data, now } = makeScenarioData(home);
  const frame = renderFastHudFrame(home.hud, softCanvas(), design, data, { bridge: true, now: () => now });
  assert.deepEqual(plain(checkPage(fastHudPageSpec(frame.texts, INK_MAX))), []);
});

test('Fast HUD diff sends 0 images on clock, price, list and usage updates, and only hud-rail on rail moves', () => {
  const home = makeHome();
  const canvas = softCanvas();
  const render = opts => {
    const { design, data, now } = makeScenarioData(home, opts);
    return renderFastHudFrame(home.hud, canvas, design, data, { bridge: true, now: () => now });
  };

  const base = render({});
  assert.match(base.texts['hud-clock'].content, /14:32/);
  assert.match(base.texts['hud-top-r'].content, /NYSE/);
  assert.match(base.texts['hud-mkt-l'].content, /131\.40/);
  assert.match(base.texts['hud-mkt-r'].content, /18\.02/);
  assert.match(base.texts['hud-list-l'].content, /Alex:/);
  assert.match(base.texts['hud-list-r'].content, /atlas:/);
  assert.match(base.texts['hud-arc-val'].content, /42%/);

  // 1. Clock tick (+1 min): 0 image updates, only clock + top-right countdown text!
  const clockDiff = diffFastHudFrames(base, render({ minuteDelta: 1 }));
  assert.equal(clockDiff.images.length, 0, 'clock tick sends 0 images');
  assert.deepEqual(plain(clockDiff.texts.map(t => t.name)).sort(), ['hud-clock', 'hud-top-r']);

  // 2. Price update: 0 image updates, only left & right market text containers!
  const priceDiff = diffFastHudFrames(base, render({ priceBump: true }));
  assert.equal(priceDiff.images.length, 0, 'price update sends 0 images');
  assert.deepEqual(plain(priceDiff.texts.map(t => t.name)).sort(), ['hud-mkt-l', 'hud-mkt-r']);

  // 3. List update (new message): 0 image updates, only hud-list-l!
  const listDiff = diffFastHudFrames(base, render({ newMsg: true }));
  assert.equal(listDiff.images.length, 0, 'list update sends 0 images');
  assert.deepEqual(plain(listDiff.texts.map(t => t.name)), ['hud-list-l']);

  // 4. Usage/battery arc update: 0 image updates, only hud-arc-val!
  const arcDiff = diffFastHudFrames(base, render({ usage5h: 77 }));
  assert.equal(arcDiff.images.length, 0, 'usage update sends 0 images');
  assert.deepEqual(plain(arcDiff.texts.map(t => t.name)), ['hud-arc-val']);
  assert.match(arcDiff.texts[0].content, /77%/);

  // 5. Rail move: 0 text updates, ONLY hud-rail (6,448 B) image!
  const railDiff = diffFastHudFrames(base, render({ ball: 1 }));
  assert.equal(railDiff.texts.length, 0, 'rail move sends 0 texts');
  assert.deepEqual(plain(railDiff.images.map(i => i.name)), ['hud-rail']);
  assert.equal(railDiff.images[0].data.length, FAST_HUD_RAIL_BYTES);

  // 6. Rail animation (~4.7 fps): every fractional step produces distinct pixels in hud-rail.
  assert.ok(FAST_RAIL_FRAME_MS >= 180 && FAST_RAIL_FRAME_MS <= 260, 'rail animation targets ~4-5 fps');
  const { design, data } = makeScenarioData(home, { ball: 1 });
  const frames = [0, ...FAST_RAIL_ANIM_FRACTIONS].map(pos =>
    plain(renderFastRailTile(home.hud, canvas, design, data, { ballPos: pos }).data));
  for (let i = 1; i < frames.length; i++) {
    assert.notDeepEqual(frames[i], frames[i - 1], `rail step ${i} visibly moves the ball`);
  }
});

test('Fast HUD handles Night mode, Extra dimming, and keeps keepClear pixels 100% L0', () => {
  const home = makeHome();
  const { design, data, now } = makeScenarioData(home);

  const dayCanvas = softCanvas();
  const day = renderFastHudFrame(home.hud, dayCanvas, design, data, { bridge: true, night: false, now: () => now });
  const nightCanvas = softCanvas();
  const night = renderFastHudFrame(home.hud, nightCanvas, design, data, { bridge: true, night: true, now: () => now });

  // Verify 0 lit pixels inside keepClear on full canvas for both Day and Night.
  for (const [label, c] of [['day', dayCanvas], ['night', nightCanvas]]) {
    let litInCenter = 0;
    for (let y = FAST_HUD_KEEP_CLEAR.y; y < FAST_HUD_KEEP_CLEAR.y + FAST_HUD_KEEP_CLEAR.h; y++) {
      for (let x = FAST_HUD_KEEP_CLEAR.x; x < FAST_HUD_KEEP_CLEAR.x + FAST_HUD_KEEP_CLEAR.w; x++) {
        if (c.data[(y * SCREEN.width + x) * 4 + 1] > 0) litInCenter++;
      }
    }
    assert.equal(litInCenter, 0, `${label} has 0 pixels inside keepClear`);
  }

  // Night mode dims static wing artwork compared to Day while staying clearly lit.
  const maxByte = arr => arr.reduce((m, v) => Math.max(m, v), 0);
  assert.ok(maxByte(night.images['hud-art-l'].data) > 0, 'night static art stays visible');
  assert.ok(maxByte(night.images['hud-art-l'].data) < maxByte(day.images['hud-art-l'].data), 'night static art is dimmer than day');

  // Extra dimming scales both images and native text colors cleanly.
  const dimmed = scaleFastHudFrame(day, 5);
  assert.ok(maxByte(dimmed.images['hud-art-l'].data) < maxByte(day.images['hud-art-l'].data));
  for (const t of Object.values(dimmed.texts)) {
    assert.ok(t.textColor >= 1 && t.textColor <= nativeTextColor(5));
  }
});

test('Fast HUD (trial) preference defaults off, Settings toggle appears for Vector Ledger only, and all 9 languages define keys', () => {
  assert.equal(HUD_FAST_TRIAL_KEY, 'hud-fast-trial');
  assert.equal(parseHudFastTrial(undefined), false);
  assert.equal(parseHudFastTrial(null), false);
  assert.equal(parseHudFastTrial(''), false);
  assert.equal(parseHudFastTrial('off'), false);
  assert.equal(parseHudFastTrial('on'), true);

  // All 9 i18n dictionaries define the 4 Fast HUD trial keys.
  const { exports: i18n } = loadI18n();
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const key of ['hudFastTrialLabel', 'hudFastTrialOff', 'hudFastTrialOn', 'hudFastTrialNote']) {
      assert.ok(typeof dict[key] === 'string' && dict[key].trim().length > 0, `${lang}.${key} missing`);
    }
  }

  // Minimal stub DOM to verify phone-hud.ts renders the toggle ONLY for vector-ledger.
  function stubEl(tag) {
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      value: '',
      selected: false,
      disabled: false,
      dataset: {},
      attrs: {},
      children: [],
      listeners: {},
      classList: { add() {} },
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k]; },
      append(...kids) { this.children.push(...kids); },
      replaceChildren(...kids) { this.children = [...kids]; },
      addEventListener(ev, fn) { (this.listeners[ev] ??= []).push(fn); },
    };
    return node;
  }
  const styleHost = stubEl('div');
  const slotsHost = stubEl('div');
  const doc = {
    activeElement: null,
    getElementById: id => (id === 'hud-style' ? styleHost : id === 'hud-slots' ? slotsHost : null),
    createElement: tag => stubEl(tag),
  };
  const home = makeHome();
  let styleId = 'vector-ledger';
  let fastOn = false;
  const saved = [];
  const phoneHud = createPhoneHud(doc, {
    design: () => home.base,
    hud: () => home.hud,
    overrides: () => ({}),
    save: async () => {},
    styles: () => home.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective })),
    style: () => styleId,
    setStyle: async id => { styleId = id; },
    fastTrial: () => fastOn,
    setFastTrial: async next => { fastOn = next; saved.push(next); },
    provider: () => 'demo',
    providerName: () => 'Demo data',
    watchlist: async () => [],
    checkTicker: async () => true,
    unavailable: () => new Set(),
    weather: { place: () => null, error: () => '', unit: () => 'c', useGps: async () => {}, findPlace: async () => {}, setUnit: async () => {} },
    weatherChanged() {},
  });

  const findFastSelect = () => styleHost.children
    .flatMap(row => row.children ?? [])
    .find(el => el.tagName === 'SELECT' && el.getAttribute('aria-label') === 'Fast HUD (trial)');

  // Visible for Vector Ledger, no note while Off.
  phoneHud.render();
  const sel = findFastSelect();
  assert.ok(sel, 'Fast HUD (trial) toggle shown for Vector Ledger');
  assert.equal(styleHost.children.some(el => el.className.includes('hud-fast-note')), false);

  // Turning On calls setFastTrial(true) and shows the native-font trade-off note.
  sel.value = 'on';
  sel.listeners.change[0]();
  assert.deepEqual(saved, [true]);
  phoneHud.render();
  assert.equal(styleHost.children.some(el => el.className.includes('hud-fast-note')), true);

  // Hidden for every other HUD style.
  for (const other of home.styles().filter(s => s.id !== 'vector-ledger')) {
    styleId = other.id;
    phoneHud.render();
    assert.equal(findFastSelect(), undefined, `Fast HUD (trial) hidden on ${other.id}`);
  }
});
