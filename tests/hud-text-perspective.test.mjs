// Perspective text for Prism Chassis & Veil Meridian (2026-12-11):
// - 4x supersampled warp primitives (bladeWarp, arcWarp, warpAlphaBuffer) and the MIN_FULL_WARP_CAP (5.0 px) guard;
// - per-style 'Text perspective: Off / Subtle / Full' (default Full) stored with style overrides;
// - Settings > HUD home picker (shown only on perspective styles, localized in all nine languages);
// - Off / Subtle / Full rendering on both Veil Meridian and Prism Chassis with zero warnings & 100% clear centre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const load = appLoader();

const i18n = load('i18n.ts');
const catalog = load('hud-home/hud-catalog.ts');
const dataMod = load('hud-home/hud-data.ts');
const render = load('hud-home/hud-render.ts');
const home = load('hud-home/hud-home.ts');
const weather = load('hud-home/hud-weather.ts');
const phoneHudMod = load('hud-home/phone-hud.ts');
const stylesIdx = load('hud-home/styles/index.ts');
const textWarp = load('hud-home/styles/text-warp.ts');

const plain = v => JSON.parse(JSON.stringify(v));
const W = 576;
const H = 288;
const NOW = Date.parse('2026-12-11T13:32:00Z');
const MODULES = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];

function controller(over = {}) {
  const deps = {
    now: () => NOW,
    offsetMinutes: () => 60,
    modules: () => MODULES,
    active: () => 'coding',
    bridge: () => true,
    demo: () => true,
    inkLevel: () => 15,
    canvas: () => null,
    readers: {
      provider: () => 'twelve-data', quotas: () => [], quotesFor: async () => [],
      readMessages: async () => ({ items: [], unread: 0 }), readAgenda: async () => [],
      readUsage: async () => ({}), readMailUnread: async () => null, readCoding: async () => null, readCodingMessages: async () => [],
      readWeather: async () => null, readBatteries: async () => ({}),
    },
    changed: () => {}, setTimer: () => 0, clearTimer: () => {},
    ...over,
  };
  return home.createHudHome(deps, registeredHudStyleIds(load));
}

test('effectivePerspective enforces the 5.0 px post-warp cap-height guard', () => {
  assert.equal(textWarp.MIN_FULL_WARP_CAP, 5);
  assert.equal(textWarp.effectivePerspective('off', 13.5), 'off');
  assert.equal(textWarp.effectivePerspective('off', 4.5), 'off');
  assert.equal(textWarp.effectivePerspective('subtle', 13.5), 'subtle');
  assert.equal(textWarp.effectivePerspective('subtle', 4.5), 'subtle');
  assert.equal(textWarp.effectivePerspective('full', 13.5), 'full');
  assert.equal(textWarp.effectivePerspective('full', 5), 'full');
  assert.equal(textWarp.effectivePerspective('full', 4.9), 'subtle');
  assert.equal(textWarp.effectivePerspective('full', 4.5), 'subtle');
});

test('bladeWarp and arcWarp forward/inverse mappings roundtrip and warpAlphaBuffer anti-aliases smoothly', () => {
  // Affine + projective blade warp roundtrip
  const bw = textWarp.bladeWarp(100, 30, { slope: 0.072, skewX: 0.025, taperY: -0.00045, uMin: -50, uMax: 80 });
  assert.ok(bw.minScaleY < 1 && bw.minScaleY > 0.9, `expected gentle vertical taper, got ${bw.minScaleY}`);
  for (const [u, v] of [[-40, -6], [0, 0], [50, 8], [75, -5]]) {
    const [dx, dy] = bw.forward(u, v);
    const [ru, rv] = bw.inverse(dx, dy);
    assert.ok(Math.abs(ru - u) < 1e-3 && Math.abs(rv - v) < 1e-3, `blade roundtrip (${u},${v}) -> (${ru},${rv})`);
  }

  // Exact PGL(3) planar homography forward/inverse roundtrip (left & right wings)
  for (const [xNear, dir, anchorU, uRead] of [[14, 1, 10, 120], [562, -1, 10, -120]]) {
    const hom = textWarp.createPlaneHomography({ xNear, dir, horizonY: 144, invD: 1 / 980 });
    const hw = textWarp.homographyTextWarp(hom, anchorU, 240, dir, Math.min(0, uRead), Math.max(0, uRead));
    assert.ok(hw.minScaleY < 0.92 && hw.minScaleY > 0.8, `expected projective far-edge shrink, got ${hw.minScaleY}`);
    for (const [u, v] of [[0, -4], [uRead / 2, 3], [uRead, -2]]) {
      const [dx, dy] = hw.forward(u, v);
      const [ru, rv] = hw.inverse(dx, dy);
      assert.ok(Math.abs(ru - u) < 1e-6 && Math.abs(rv - v) < 1e-6, `homography roundtrip (${u},${v}) -> (${ru},${rv})`);
    }
  }

  // Arc-following warp roundtrip
  const curve = x => 260 + 24 * Math.pow((x - 288) / 210, 2);
  const aw = textWarp.arcWarp(200, curve, { normalTilt: 0.9 });
  for (const [u, v] of [[-20, -4], [0, 0], [20, 4]]) {
    const [dx, dy] = aw.forward(u, v);
    const [ru, rv] = aw.inverse(dx, dy);
    assert.ok(Math.abs(ru - u) < 0.05 && Math.abs(rv - v) < 0.05, `arc roundtrip (${u},${v}) -> (${ru},${rv})`);
  }

  // 4x supersampled alpha buffer warp: horizontal white bar -> sloped anti-aliased strip
  const ss = 4;
  const srcW = 48 * ss;
  const srcH = 16 * ss;
  const src = new Uint8ClampedArray(srcW * srcH * 4);
  for (let y = 6 * ss; y < 10 * ss; y++) {
    for (let x = 4 * ss; x < 44 * ss; x++) {
      const i = (y * srcW + x) * 4;
      src[i] = src[i + 1] = src[i + 2] = src[i + 3] = 255;
    }
  }
  const slopeWarp = textWarp.bladeWarp(20, 20, { slope: 0.12 });
  const dstW = 56, dstH = 28;
  const cov = textWarp.warpAlphaBuffer(src, srcW, srcH, ss, -4, -8, 12, 8, dstW, dstH, slopeWarp);

  let aaPixels = 0;
  let leftSumY = 0, leftW = 0, rightSumY = 0, rightW = 0;
  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const v = cov[y * dstW + x];
      if (v > 0.05 && v < 0.95) aaPixels++;
      if (x >= 10 && x < 18) { leftSumY += y * v; leftW += v; }
      if (x >= 38 && x < 46) { rightSumY += y * v; rightW += v; }
    }
  }
  assert.ok(aaPixels > 10, `expected smooth anti-aliased edge pixels, got ${aaPixels}`);
  assert.ok(leftW > 0 && rightW > 0, 'both ends of warped bar rendered');
  const leftY = leftSumY / leftW;
  const rightY = rightSumY / rightW;
  assert.ok(rightY - leftY > 2.5, `positive slope should tilt bar downward (leftY=${leftY.toFixed(2)}, rightY=${rightY.toFixed(2)})`);
});

test('Text perspective setting persists with style overrides, defaults to Full, and localizes in all nine languages', async () => {
  const hud = controller();
  const styles = stylesIdx.hudStyles(hud.hud);
  const veil = styles.find(s => s.id === 'veil-meridian');
  const prism = styles.find(s => s.id === 'prism-chassis');
  const vector = styles.find(s => s.id === 'vector-ledger');
  assert.equal(veil.perspective, true);
  assert.equal(prism.perspective, true);
  assert.ok(!vector.perspective);

  // Default & override persistence
  assert.equal(catalog.textPerspectiveOf({}), 'full');
  const parsed = plain(catalog.parseOverrides(JSON.stringify({ _perspective: 'subtle', mkt: { field: 'market.open', params: { exchange: 'TSE' } } }), veil.design, hud.hud));
  assert.equal(parsed._perspective, 'subtle');
  assert.equal(parsed.mkt.params.exchange, 'TSE');
  const bad = plain(catalog.parseOverrides(JSON.stringify({ _perspective: 'bogus' }), veil.design, hud.hud));
  assert.equal('_perspective' in bad, false);

  const offOv = plain(catalog.withTextPerspective({}, 'off'));
  assert.equal(offOv._perspective, 'off');
  assert.equal(catalog.textPerspectiveOf(offOv), 'off');
  const backFull = plain(catalog.withTextPerspective(offOv, 'full'));
  assert.deepEqual(backFull, {}, 'setting back to default Full removes _perspective so Reset disables');

  // All 9 languages carry the perspective labels
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const key of ['hudPerspectiveLabel', 'hudPerspectiveOff', 'hudPerspectiveSubtle', 'hudPerspectiveFull']) {
      assert.ok(typeof dict[key] === 'string' && dict[key].trim().length > 0, `${lang}.${key} present`);
    }
  }

  // Phone UI: shown for Veil Meridian & Prism Chassis, hidden for Vector Ledger
  const { document } = parseHTML('<html><body><div id="hud-style"></div><div id="hud-slots"></div><button id="hud-reset">Reset</button></body></html>');
  const w = weather.createHudWeather({ fetch: async () => ({ ok: false }), now: () => NOW, geolocation: () => undefined, load: async () => '', save: async () => {}, locale: () => 'en-GB' });
  await w.load();
  let activeId = 'vector-ledger';
  const savedByStyle = new Map();
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => styles.find(s => s.id === activeId).design,
    hud: () => hud.hud,
    overrides: () => savedByStyle.get(activeId) ?? {},
    save: async next => { savedByStyle.set(activeId, plain(next)); card.render(); },
    styles: () => styles.map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective })),
    style: () => activeId,
    setStyle: async id => { activeId = id; card.render(); },
    provider: () => 'demo', providerName: () => 'Demo', watchlist: async () => [],
    checkTicker: async () => false, unavailable: () => new Set(), weather: w, weatherChanged: () => {},
  });
  card.render();
  assert.equal(document.querySelectorAll('#hud-style select').length, 3, 'flat style shows HUD style + HUD text size + Night mode and hides Text perspective picker');

  activeId = 'veil-meridian';
  card.render();
  const selects = [...document.querySelectorAll('#hud-style select')];
  assert.equal(selects.length, 4, 'Veil Meridian shows HUD style, HUD text size, Night mode and Text perspective pickers');
  const perspSelect = selects[3];
  assert.deepEqual([...perspSelect.options].map(o => o.value), ['off', 'subtle', 'full']);
  assert.equal([...perspSelect.options].find(o => o.selected).value, 'full', 'defaults to Full');

  // Switch to Subtle -> saved inside veil-meridian overrides; Reset clears back to Full
  Object.defineProperty(perspSelect, 'value', { configurable: true, get: () => 'subtle' });
  perspSelect.dispatchEvent(new document.defaultView.Event('change'));
  await Promise.resolve();
  assert.equal(savedByStyle.get('veil-meridian')._perspective, 'subtle');
  assert.equal(document.getElementById('hud-reset').disabled, false, 'Reset enabled when perspective differs from default');
});

test('Veil Meridian and Prism Chassis render Off, Subtle and Full with zero warnings, clear centre and distinct perspective geometry', () => {
  const hud = controller();
  for (const id of ['veil-meridian', 'prism-chassis']) {
    assert.equal(hud.setStyle(id), true);
    const results = {};
    for (const mode of ['off', 'subtle', 'full']) {
      hud.setOverrides(catalog.withTextPerspective({}, mode));
      const frame = hud.frame();
      assert.deepEqual(plain(frame.report.warnings), [], `${id} (${mode}) has zero warnings`);
      assert.equal(frame.tiles.length, 4);
      for (const tile of frame.tiles) assert.equal(tile.length, 288 * 144);

      // Reconstruct 576x288 panel from tiles and check 100% clear centre box
      const kc = hud.base.global.keepClear;
      const kx0 = Math.floor(W / 2 - kc.w / 2), kx1 = Math.ceil(W / 2 + kc.w / 2);
      const ky0 = Math.floor(H / 2 - kc.h / 2), ky1 = Math.ceil(H / 2 + kc.h / 2);
      let kcLit = 0;
      const origins = [[0, 0], [288, 0], [0, 144], [288, 144]];
      frame.tiles.forEach((tile, ti) => {
        const [ox, oy] = origins[ti];
        for (let ty = 0; ty < 144; ty++) {
          for (let tx = 0; tx < 288; tx++) {
            const x = ox + tx, y = oy + ty;
            if (x >= kx0 && x < kx1 && y >= ky0 && y < ky1 && tile[ty * 288 + tx] > 0) kcLit++;
          }
        }
      });
      assert.equal(kcLit, 0, `${id} (${mode}) keeps centre 100% clear`);
      results[mode] = plain(frame.report.texts);
    }

    // Verify Off vs Subtle vs Full produce genuinely distinct warped text coordinates for >= 5.0 px headline/rail runs.
    const boxSpanY = (texts, slotId) => {
      const hit = texts.filter(t => t.slot === slotId);
      assert.ok(hit.length > 0, `${id} draws ${slotId}`);
      return Math.max(...hit.map(t => t.y1)) - Math.min(...hit.map(t => t.y0));
    };
    if (id === 'prism-chassis') {
      // Every blade element (clock, weather, bars, markets, lists) gets stronger perspective tilt off -> subtle -> full
      for (const slotId of ['time', 'wx1', 'u1', 'mr1', 'msgs']) {
        const offSpan = boxSpanY(results.off, slotId);
        const subSpan = boxSpanY(results.subtle, slotId);
        const fullSpan = boxSpanY(results.full, slotId);
        assert.ok(subSpan > offSpan, `Prism Chassis ${slotId} tilts in Subtle (${subSpan.toFixed(1)} > ${offSpan.toFixed(1)})`);
        assert.ok(fullSpan > subSpan, `Prism Chassis ${slotId} tilts more in Full (${fullSpan.toFixed(1)} > ${subSpan.toFixed(1)})`);
      }
    } else {
      // Top canopy, side panels, and meridian rail all curve/tilt progressively off -> subtle -> full
      for (const slotId of ['modules', 'wx1', 'u1', 'mkt', 'msgs']) {
        const offSpan = boxSpanY(results.off, slotId);
        const subSpan = boxSpanY(results.subtle, slotId);
        const fullSpan = boxSpanY(results.full, slotId);
        assert.ok(subSpan > offSpan, `Veil Meridian ${slotId} curves/tilts in Subtle (${subSpan.toFixed(1)} > ${offSpan.toFixed(1)})`);
        assert.ok(fullSpan > subSpan, `Veil Meridian ${slotId} curves/tilts more in Full (${fullSpan.toFixed(1)} > ${subSpan.toFixed(1)})`);
      }
    }
  }
});
