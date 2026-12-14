import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { appLoader } from './app-loader.mjs';

const load = appLoader({
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});
const { createHudHome } = load('hud-home/hud-home');
const { HUD_JARVIS_RECTS, hudJarvisRect, paintHudJarvisTiles } = load('hud-home/styles/jarvis-panel');
const { SCREEN, FINE_TILES, INK_MAX } = load('fine-text');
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
});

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

  test(`Themed HUD Jarvis panel (${id}): keepClear 0 px, quadrant bounds, contrast >= 10, Night 0 fills, Large/Larger fixed`, () => {
    home.setStyle(id);
    const rect = HUD_JARVIS_RECTS[id];
    const isVlBottomLeft = id === 'vector-ledger';
    if (isVlBottomLeft) {
      assert.ok(rect && rect.x >= 0 && rect.x + rect.w <= 288 && rect.y >= 144 && rect.y + rect.h <= 288,
        `${id}: panel stays strictly inside bottom-left quadrant fine-2`);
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

    const untouchedTiles = isVlBottomLeft ? [0, 1, 3] : [2, 3];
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
    home.setNightMode('off');
    home.setTextSize('normal');
    home.setOverrides({ textPerspective: 'full' });
    const dayBase = home.frame().tiles;
    checkRectCleanOnBase(dayBase, rect, 'day-normal');
    const listen = home.paintJarvis(dayBase, { mode: 'listening' });
    const live = home.paintJarvis(dayBase, { mode: 'live', text: 'open coding', right: 'LIVE' });
    const unmatched = home.paintJarvis(dayBase, { mode: 'final', text: 'Not a command' });
    const chatter = home.paintJarvis(dayBase, { mode: 'followup', text: '…', right: '5S', dim: true });

    for (const [label, tiles] of [['listen', listen], ['live', live], ['unmatched', unmatched], ['chatter', chatter]]) {
      checkKeepClearZero(tiles, label);
      checkUntouchedTilesIdentical(dayBase, tiles, label);
    }

    // Listening peak >= 10 (clearly visible on G2 glass) and Active contrast >= 10 (peak >= L14)
    const listenFull = tilesToFull(listen);
    let listenPeak = 0;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const lv = listenFull[y * W + x] / 17;
        if (lv > listenPeak) listenPeak = lv;
      }
    }
    assert.ok(listenPeak >= 10, `${id}: Day listening peak ${listenPeak} >= 10`);

    const liveFull = tilesToFull(live);
    let dayPeak = 0;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const lv = liveFull[y * W + x] / 17;
        assert.equal(liveFull[y * W + x] % 17, 0, `${id}: strict 16-level G2 quantization`);
        if (lv > dayPeak) dayPeak = lv;
      }
    }
    assert.ok(dayPeak >= 14, `${id}: Day active peak ${dayPeak} >= 14`);

    // Night mode: 0 fills (outlines only), contrast >= 10, keepClear 0
    home.setNightMode('on');
    const nightBase = home.frame().tiles;
    const nightLive = home.paintJarvis(nightBase, { mode: 'live', text: 'open coding', right: 'LIVE' });
    checkKeepClearZero(nightLive, 'night');
    checkUntouchedTilesIdentical(nightBase, nightLive, 'night');
    const nightFull = tilesToFull(nightLive);
    let nightPeak = 0, nightL1 = 0;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const lv = nightFull[y * W + x] / 17;
        if (lv > nightPeak) nightPeak = lv;
        if (lv === 1) nightL1++;
      }
    }
    assert.ok(nightPeak >= 14, `${id}: Night active peak ${nightPeak} >= 14`);
    assert.ok(nightL1 < rect.w * rect.h * 0.08, `${id}: Night mode has no panel fill (L1 ${nightL1}/${rect.w * rect.h})`);

    // Text size Large & Larger (+15% / +30%) keep panel strictly inside fixed rect & keepClear 0
    home.setNightMode('off');
    for (const sz of ['large', 'larger']) {
      home.setTextSize(sz);
      const szBase = home.frame().tiles;
      const szRect = hudJarvisRect(id, 'full', sz);
      if (!isVlBottomLeft) checkRectCleanOnBase(szBase, szRect, sz);
      const szLive = home.paintJarvis(szBase, { mode: 'live', text: 'open coding', right: 'LIVE' });
      checkKeepClearZero(szLive, sz);
      checkUntouchedTilesIdentical(szBase, szLive, sz);
    }

    // Perspective variants for Veil Meridian & Prism Chassis (with zero overlap on each perspective's base)
    if (style.hasPerspective) {
      home.setTextSize('normal');
      for (const p of ['off', 'subtle', 'full']) {
        home.setOverrides({ textPerspective: p });
        const pBase = home.frame().tiles;
        const pRect = hudJarvisRect(id, p);
        checkRectCleanOnBase(pBase, pRect, `perspective-${p}`);
        const c = createCanvas(W, H).getContext('2d');
        const pLive = paintHudJarvisTiles(pBase, c, id, { mode: 'live', text: 'open coding', right: 'LIVE' }, { perspective: p });
        checkKeepClearZero(pLive, `perspective-${p}`);
        checkUntouchedTilesIdentical(pBase, pLive, `perspective-${p}`);
      }
      home.setOverrides({ textPerspective: 'full' });
    }

    home.setTextSize('normal');
  });
}
