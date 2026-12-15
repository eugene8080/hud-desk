import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';

const load = appLoader({
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});
const { createHudHome } = load('hud-home/hud-home');
const { HUD_JARVIS_RECTS, hasBottomLeftJarvis, hudJarvisRect, hudJarvisPalette, hudJarvisSupportsPower, paintHudJarvisTiles } = load('hud-home/styles/jarvis-panel');
const { privateHudStyle } = load('hud-home/styles/private-registry');
const { SCREEN, FINE_TILES, INK_MAX, scaleGlassPixel, scaleGlassPixels } = load('fine-text');
const { hudMaskInk } = load('hud-home/hud-crisp');
const { width: W, height: H } = SCREEN;
const now = Date.parse('2026-12-11T13:32:00Z');

const fontsDir = fileURLToPath(new URL('../app/src/hud-home/fonts/', import.meta.url));
for (const [file, family] of [
  ['blexmono.ttf', 'HUDF-blexmono'],
  ['robotomono.ttf', 'HUDF-robotomono'],
  ['chakra.ttf', 'HUDF-chakra'],
  ['chivo.ttf', 'HUDF-chivo'],
]) {
  GlobalFonts.registerFromPath(join(fontsDir, file), family);
}

const home = createHudHome({
  now: () => now,
  offsetMinutes: () => 60,
  modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
  active: () => 'coding',
  demo: () => true,
  bridge: () => false,
  inkLevel: () => INK_MAX,
  canvas: () => ({ ctx: createCanvas(W, H).getContext('2d') }),
  readers: {},
  changed() {},
}, registeredHudStyleIds(load));

function tilesToFull(tiles) {
  const full = new Uint8Array(W * H);
  for (const [i, tile] of FINE_TILES.entries()) {
    const src = tiles[i];
    for (let y = 0; y < tile.height; y++) {
      const off = (tile.yPosition + y) * W + tile.xPosition;
      const row = y * tile.width;
      for (let x = 0; x < tile.width; x++) full[off + x] = src[row + x];
    }
  }
  return full;
}

for (const style of home.styles()) {
  const { id } = style;

  test(`Themed HUD Jarvis panel (${id}): matching ink, quadrant bounds, Night outlines, Large/Larger fixed`, () => {
    home.setStyle(id);
    const rect = HUD_JARVIS_RECTS[id];
    const customTiles = privateHudStyle(id)?.tiles;
    const isBottomLeft = hasBottomLeftJarvis(id);
    const isBelowDock = id === 'prism-chassis';
    assert.equal(hudJarvisSupportsPower(id), true, `${id}: supports power-level readout`);
    if (customTiles) {
      const t0 = customTiles[0];
      assert.ok(rect && rect.x >= t0.xPosition && rect.x + rect.w <= t0.xPosition + t0.width
        && rect.y >= t0.yPosition && rect.y + rect.h <= t0.yPosition + t0.height,
        `${id}: panel stays strictly inside its primary custom container`);
    } else if (isBottomLeft) {
      assert.ok(rect && rect.x >= 0 && rect.x + rect.w <= 288 && rect.y >= 144 && rect.y + rect.h <= 288,
        `${id}: panel stays strictly inside bottom-left quadrant fine-2`);
    } else if (isBelowDock) {
      assert.ok(rect.x < 288 && rect.x + rect.w > 288 && rect.y >= 144 && rect.y + rect.h <= 288,
        'Prism caption crosses the lower quadrant seam under the dock');
    } else {
      assert.ok(rect && rect.y + rect.h <= 84, `${id}: panel stays strictly in top half`);
    }

    const kc = style.design.global.keepClear;
    const kx0 = Math.floor((W - kc.w) / 2), kx1 = Math.ceil((W + kc.w) / 2);
    const ky0 = Math.floor((H - kc.h) / 2), ky1 = Math.ceil((H + kc.h) / 2);

    const checkKeepClearZero = (tiles, label) => {
      const full = tilesToFull(tiles);
      let lit = 0;
      for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (full[y * W + x] > 0) lit++;
      assert.equal(lit, 0, `${id} ${label}: keepClear must stay 100% L0`);
    };

    const untouchedTiles = customTiles ? [1, 3] : isBelowDock ? [0, 1] : isBottomLeft ? [0, 1, 3] : [2, 3];
    const checkUntouchedTilesIdentical = (baseTiles, nextTiles, label) => {
      for (const ti of untouchedTiles) {
        for (let p = 0; p < baseTiles[ti].length; p++) {
          assert.equal(nextTiles[ti][p], baseTiles[ti][p], `${id} ${label}: tile fine-${ti} must not repaint`);
        }
      }
    };

    const checkRectCleanOnBase = (baseTiles, r, label) => {
      const full = tilesToFull(baseTiles);
      let existing = 0;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (full[y * W + x] > 0) existing++;
      assert.equal(existing, 0, `${id} ${label}: caption rect must not overlap any existing base HUD pixels (found ${existing})`);
    };

    // Day Normal: listening, live, final Not a command, follow-up dim chatter
    const isIntegratedPod = style.twoBand;
    home.setNightMode('off');
    home.setTextSize('normal');
    home.setOverrides({ textPerspective: 'full' });
    const dayBase = home.frame().tiles;
    if (!isBottomLeft && !isIntegratedPod) checkRectCleanOnBase(dayBase, rect, 'day-normal');
    const listen = home.paintJarvis(dayBase, { mode: 'listening' });
    const live = home.paintJarvis(dayBase, { mode: 'live', text: 'open coding', right: 'LIVE' });
    const unmatched = home.paintJarvis(dayBase, { mode: 'final', text: 'Not a command' });
    const chatter = home.paintJarvis(dayBase, { mode: 'followup', text: '…', right: '5S', dim: true });

    for (const [label, tiles] of [['listen', listen], ['live', live], ['unmatched', unmatched], ['chatter', chatter]]) {
      if (!customTiles || label === 'listen') checkKeepClearZero(tiles, label);
      checkUntouchedTilesIdentical(dayBase, tiles, label);
    }

    // Night mode uses outlines and preserves the clear center and other quadrants.
    home.setNightMode('on');
    const nightBase = home.frame().tiles;
    const nightLive = home.paintJarvis(nightBase, { mode: 'live', text: 'open coding', right: 'LIVE' });
    if (!customTiles) checkKeepClearZero(nightLive, 'night');
    checkUntouchedTilesIdentical(nightBase, nightLive, 'night');
    const nightFull = tilesToFull(nightLive);
    let nightL1 = 0;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const lv = nightFull[y * W + x] / 17;
        if (lv === 1) nightL1++;
      }
    }
    assert.ok(nightL1 < rect.w * rect.h * 0.08, `${id}: Night mode has no panel fill (L1 ${nightL1}/${rect.w * rect.h})`);

    // Text size Large & Larger (+15% / +30%) keep panel strictly inside fixed rect & keepClear 0
    home.setNightMode('off');
    for (const sz of ['large', 'larger']) {
      home.setTextSize(sz);
      const szBase = home.frame().tiles;
      const szRect = hudJarvisRect(id, 'full', sz);
      if (!isBottomLeft && !isIntegratedPod) checkRectCleanOnBase(szBase, szRect, sz);
      const szLive = home.paintJarvis(szBase, { mode: 'live', text: 'open coding', right: 'LIVE' });
      if (!customTiles) checkKeepClearZero(szLive, sz);
      checkUntouchedTilesIdentical(szBase, szLive, sz);
    }

    // Perspective variants for Veil Meridian & Prism Chassis (with zero overlap on each perspective's base)
    if (style.perspective) {
      home.setTextSize('normal');
      for (const p of ['off', 'subtle', 'full']) {
        home.setOverrides({ textPerspective: p });
        const pBase = home.frame().tiles;
        const pRect = hudJarvisRect(id, p);
        if (!isBottomLeft) checkRectCleanOnBase(pBase, pRect, `perspective-${p}`);
        const c = createCanvas(W, H).getContext('2d');
        const pLive = paintHudJarvisTiles(pBase, c, id, { mode: 'live', text: 'open coding', right: 'LIVE' }, { perspective: p });
        checkKeepClearZero(pLive, `perspective-${p}`);
        checkUntouchedTilesIdentical(pBase, pLive, `perspective-${p}`);
      }
      home.setOverrides({ textPerspective: 'full' });
    }

    home.setTextSize('normal');
  });

  test(`Jarvis uses ${id}'s theme ink at Off, 7, 13 and 14 in Day and Night`, () => {
    home.setStyle(id);
    home.setTextSize('normal');
    home.setOverrides({ textPerspective: 'full' });
    const peak = tiles => tiles.reduce((max, tile) => tile.reduce((a, b) => Math.max(a, b), max), 0);
    for (const night of [false, true]) {
      home.setNightMode(night ? 'on' : 'off');
      const base = home.frame().tiles;
      const blank = base.map(tile => tile.map(() => 0));
      const palette = hudJarvisPalette(id, night, home.shownDesign());
      const maxThemeInk = Math.max(palette.label, palette.body, palette.rule, palette.mark) * 17;
      for (const state of [{ mode: 'listening' }, { mode: 'live', text: 'open coding', right: 'LIVE' }]) {
        const full = home.paintJarvis(blank, state);
        if (!night) assert.ok(peak(full) <= maxThemeInk, `${id} ${state.mode} only uses theme levels`);
        for (const level of [15, 8, 2, 1]) {
          const scaled = home.paintJarvis(blank, state, undefined, level);
          const expected = night || level <= 2 ? hudMaskInk(level, night) : scaleGlassPixel(peak(full), level);
          assert.equal(peak(scaled), expected, `${state.mode}, panel ink setting ${level}`);
          assert.ok(expected >= 34, `${id} ${state.mode} stays visible at setting ${level}`);
          assert.ok(scaled.every(tile => tile.every(byte => byte % 17 === 0 && (level === 15 || byte !== 17))));
          const dimmedBase = base.map(tile => scaleGlassPixels(tile, level));
          const composited = home.paintJarvis(dimmedBase, state, undefined, level);
          const customTiles = privateHudStyle(id)?.tiles;
          const changed = customTiles ? [0, 2] : id === 'prism-chassis' ? [2, 3] : hasBottomLeftJarvis(id) ? [2] : [0, 1];
          for (const [i, tile] of dimmedBase.entries()) {
            if (!changed.includes(i)) assert.ok(tile.every((byte, p) => byte === composited[i][p]));
          }
        }
        const mask = home.paintJarvis(blank, state, undefined, INK_MAX, true);
        for (const level of [5, 4, 3, 2, 1]) {
          const caption = home.paintJarvis(blank, state, undefined, level);
          assert.ok(caption.every((tile, i) => tile.every((byte, p) => byte === (mask[i][p] ? (level + 1) * 17 : 0))),
            `${id} ${state.mode} preserves the entire crisp caption at dimming ${INK_MAX - level}`);
        }
      }
    }
  });
}
