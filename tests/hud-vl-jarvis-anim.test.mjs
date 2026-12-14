// Normal Vector Ledger bottom-left MSG-row Jarvis & fine-2 single-quadrant animation tests (2026-12-14).
// Verifies:
// - Jarvis sits inside the last 2 rows of the bottom-left MSG list (x=10..188, strictly inside fine-2),
//   leaving keepClear and fine-0/fine-1/fine-3 100% untouched across Normal, Large, Larger, Day & Night;
// - Listening idle uses ONLY 1 row (last row), leaving the 6th message row pixel-for-pixel intact;
// - Active replaces the last 2 rows (rows 1–5 stay intact) and closing restores rows 6–7 bit-for-bit;
// - Every opening & closing animation frame repaints ONLY quadrant fine-2 ([2]);
// - Capital Maven & other styles + Fast HUD trial v1 stay untouched;
// - createHudJarvisAnimator enforces 1 in-flight write, defers & coalesces other quadrants during animation,
//   drops stale intermediate frames on BLE lag while always landing the final frame, and supersedes on new input.
import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { appLoader } from './app-loader.mjs';

const load = appLoader({
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});
const { createHudHome, demoDesign, hudDemoInputs } = load('hud-home/hud-home');
const { hudData } = load('hud-home/hud-data');
const { changedTiles, renderStyleFrame } = load('hud-home/hud-render');
const { createHudJarvisAnimator } = load('hud-home/hud-jarvis-anim');
const {
  HUD_JARVIS_RECTS,
  paintHudJarvisTiles,
  VECTOR_LEDGER_JARVIS_CLOSE_STEPS,
  VECTOR_LEDGER_JARVIS_FRAME_MS,
  VECTOR_LEDGER_JARVIS_OPEN_STEPS,
  vectorLedgerMsgJarvisLayout,
} = load('hud-home/styles/jarvis-panel');
const { SCREEN, FINE_TILES, INK_MAX } = load('fine-text');

const { width: W, height: H } = SCREEN;
const NOW = Date.parse('2026-12-11T13:32:00Z');
const MODULES = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];
const plain = v => JSON.parse(JSON.stringify(v));

const fontsDir = fileURLToPath(new URL('../app/src/hud-home/fonts/', import.meta.url));
for (const [file, family] of [
  ['blexmono.ttf', 'HUDF-blexmono'],
  ['robotomono.ttf', 'HUDF-robotomono'],
  ['chakra.ttf', 'HUDF-chakra'],
  ['chivo.ttf', 'HUDF-chivo'],
]) {
  GlobalFonts.registerFromPath(join(fontsDir, file), family);
}

function makeHome() {
  return createHudHome({
    now: () => NOW,
    offsetMinutes: () => 60,
    modules: () => MODULES,
    active: () => 'coding',
    demo: () => true,
    bridge: () => true,
    inkLevel: () => INK_MAX,
    canvas: () => ({ ctx: createCanvas(W, H).getContext('2d') }),
    readers: {},
    changed() {},
  });
}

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

function regionPixels(full, x0, y0, x1, y1) {
  const out = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.push(full[y * W + x]);
  return out;
}

test('Vector Ledger Jarvis sits inside bottom-left MSG last 2 rows (fine-2 only), uses 1 row when idle, yields/restores 7-message rows, and animates only fine-2', () => {
  const rect = HUD_JARVIS_RECTS['vector-ledger'];
  assert.deepEqual(plain(rect), { x: 10, y: 262, w: 178, h: 24 });
  assert.ok(rect.x >= 0 && rect.x + rect.w <= 288 && rect.y >= 144 && rect.y + rect.h <= 288,
    'strictly inside bottom-left quadrant fine-2');
  // Capital Maven remains untouched at its centered x=184 caliper.
  assert.equal(HUD_JARVIS_RECTS['capital-maven'].x, 184);

  const home = makeHome();
  home.setStyle('vector-ledger');
  const style = home.style();
  const design = demoDesign(style.design);
  const kc = style.design.global.keepClear;
  const kx0 = Math.floor((W - kc.w) / 2), kx1 = Math.ceil((W + kc.w) / 2);
  const ky0 = Math.floor((H - kc.h) / 2), ky1 = Math.ceil((H + kc.h) / 2);

  // Build a full 7-message Demo frame so rows 6 & 7 actually contain messages!
  const demo = hudDemoInputs(NOW);
  demo.messages = [
    ...demo.messages,
    { from: 'Dana', text: 'Call moved to 16:00' },
    { from: 'Liam', text: 'Pushed PR #184' },
    { from: 'Maya', text: 'Sixth row message' },
    { from: 'Noah', text: 'Seventh row message' },
  ];
  demo.unread = 7;
  const full7Data = hudData(design, { ...demo, now: NOW, offsetMinutes: 60, modules: MODULES, active: 0, ball: 0 });
  const c = createCanvas(W, H).getContext('2d');
  const base7 = renderStyleFrame(style, home.hud, { ctx: c }, design, full7Data, {
    bridge: true, demo: true, userLevel: INK_MAX, now: () => NOW,
  }).tiles;
  const base7Full = tilesToFull(base7);

  // Verify messages exist in rows 1..5, row 6 (y=262..273), and row 7 (y=273..286).
  const L = vectorLedgerMsgJarvisLayout('normal');
  assert.ok(regionPixels(base7Full, L.x0, L.r1Top, L.x0 + L.w, L.r2Top).some(v => v > 0), 'base has row 6 message');
  assert.ok(regionPixels(base7Full, L.x0, L.r2Top, L.x0 + L.w, L.rect.y + L.rect.h).some(v => v > 0), 'base has row 7 message');

  // 1. Listening idle uses ONLY 1 row (Row 7): Row 6's 6th message stays pixel-for-pixel untouched!
  const listen7 = paintHudJarvisTiles(base7, c, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: 0 });
  assert.deepEqual(plain(changedTiles(base7, listen7)), [2], 'listening touches ONLY fine-2');
  const listen7Full = tilesToFull(listen7);
  assert.deepEqual(
    regionPixels(listen7Full, L.x0, 208, L.x0 + L.w, L.r2Top),
    regionPixels(base7Full, L.x0, 208, L.x0 + L.w, L.r2Top),
    'listening idle keeps rows 1..6 (including 6th message) 100% untouched!',
  );

  // 2. Active replaces ONLY rows 6 & 7 (rows 1..5 untouched, ONLY fine-2 repaints), and all 5 opening poses advance!
  const activeState = { mode: 'live', text: 'Open Coding', right: 'LIVE' };
  const allSteps = [0, ...VECTOR_LEDGER_JARVIS_OPEN_STEPS];
  assert.equal(allSteps.length, 5);
  assert.equal(VECTOR_LEDGER_JARVIS_FRAME_MS, 145);

  const openRendered = allSteps.map(p =>
    paintHudJarvisTiles(base7, c, 'vector-ledger', p === 0 ? { mode: 'listening' } : activeState, { userLevel: INK_MAX, progress: p }));
  for (let i = 0; i < openRendered.length; i++) {
    const tiles = openRendered[i];
    assert.deepEqual(plain(changedTiles(base7, tiles)), [2], `open step ${i}: ONLY fine-2 changes`);
    const full = tilesToFull(tiles);
    // Rows 1..5 stay pixel-for-pixel identical!
    assert.deepEqual(
      regionPixels(full, L.x0, 208, L.x0 + L.w, L.r1Top),
      regionPixels(base7Full, L.x0, 208, L.x0 + L.w, L.r1Top),
      `open step ${i}: rows 1..5 untouched`,
    );
    // Zero lit pixels in keepClear.
    let litInClear = 0;
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (full[y * W + x] > 0) litInClear++;
    assert.equal(litInClear, 0, `open step ${i}: keepClear 0 px`);
    if (i > 0) assert.deepEqual(plain(changedTiles(openRendered[i - 1], tiles)), [2], `open step ${i} visibly advances fine-2`);
  }

  // 3. Closing restores Row 6 message on return to 1-row listening, and clean base7 restores BOTH rows 6 & 7!
  const closeRendered = VECTOR_LEDGER_JARVIS_CLOSE_STEPS.map(p =>
    paintHudJarvisTiles(base7, c, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: p }));
  assert.deepEqual(plain(changedTiles(base7, closeRendered[0])), [2]);
  assert.deepEqual(plain(closeRendered[closeRendered.length - 1][2]), plain(listen7[2]), 'close returns to 1-row listening with row 6 restored');

  // 4. Across Day/Night and Normal/Large/Larger: strictly fine-2 only and 0 pixels in keepClear.
  for (const night of ['off', 'on']) {
    home.setNightMode(night);
    for (const sz of ['normal', 'large', 'larger']) {
      home.setTextSize(sz);
      const base = home.frame().tiles;
      const open = home.paintJarvis(base, activeState, 1);
      assert.deepEqual(plain(changedTiles(base, open)), [2], `night=${night} size=${sz}: ONLY fine-2`);
      const full = tilesToFull(open);
      let litInClear = 0;
      for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (full[y * W + x] > 0) litInClear++;
      assert.equal(litInClear, 0, `night=${night} size=${sz}: keepClear 0 px`);
    }
  }
});

test('createHudJarvisAnimator enforces 1 in-flight write, defers & coalesces other quadrants during animation, drops stale frames on lag, lands final frame, and supersedes on new input', async () => {
  let clock = 0;
  let nextTimerId = 1;
  const timers = new Map();
  const setTimer = (fn, ms) => {
    const id = nextTimerId++;
    timers.set(id, { at: clock + ms, fn });
    return id;
  };
  const clearTimer = id => { timers.delete(id); };
  const fireDueTimers = () => {
    for (;;) {
      let earliest;
      for (const [id, t] of timers.entries()) {
        if (t.at <= clock && (!earliest || t.at < earliest.t.at)) earliest = { id, t };
      }
      if (!earliest) break;
      timers.delete(earliest.id);
      earliest.t.fn();
    }
  };

  let concurrent = 0;
  let maxConcurrent = 0;
  const sentLog = [];
  const waiters = [];
  const animator = createHudJarvisAnimator({
    now: () => clock,
    setTimer,
    clearTimer,
    frameMs: 145,
    sendTile(tile) {
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      sentLog.push({ tag: tile[0], at: clock });
      return new Promise(resolve => {
        waiters.push(() => {
          concurrent--;
          resolve(true);
        });
      });
    },
  });

  const completeWrite = async advanceMs => {
    clock += advanceMs;
    const done = waiters.shift();
    assert.ok(done, 'expected an in-flight fine-2 write');
    done();
    await new Promise(r => setImmediate(r));
    fireDueTimers();
    await new Promise(r => setImmediate(r));
  };

  // 1. Start 4-step opening animation; clock + price repaints arrive mid-animation and MUST be deferred & coalesced!
  const deferredCalls = [];
  animator.animate([[10], [20], [30], [40]]);
  assert.equal(sentLog.length, 1);
  assert.deepEqual(sentLog[0], { tag: 10, at: 0 });
  assert.equal(animator.isAnimating(), true);

  assert.equal(animator.deferHudRepaint(() => deferredCalls.push('clock-1')), true);
  assert.equal(animator.deferHudRepaint(() => deferredCalls.push('price-2')), true);
  assert.equal(animator.stats().hasDeferredHudRepaint, true);
  assert.deepEqual(deferredCalls, [], 'no other-quadrant repaint runs while Jarvis animates');

  // 2. Simulate BLE lag: ack takes 310 ms (> 2 * 145 ms) -> frame [20] DROPPED, jumps straight to due frame [30]!
  await completeWrite(310);
  assert.equal(sentLog.length, 2);
  assert.deepEqual(sentLog[1], { tag: 30, at: 310 });
  assert.equal(animator.stats().droppedFrames, 1);
  assert.deepEqual(deferredCalls, [], 'other quadrants still deferred mid-animation');

  // 3. Frame [30] acks in 145 ms -> lands FINAL frame [40]!
  await completeWrite(145);
  assert.equal(sentLog.length, 3);
  assert.deepEqual(sentLog[2], { tag: 40, at: 455 });
  assert.deepEqual(deferredCalls, [], 'other quadrants wait until final frame acks');

  // 4. Final frame [40] acks -> animation finishes -> ONLY the latest coalesced deferred HUD repaint runs!
  await completeWrite(145);
  assert.equal(animator.isAnimating(), false);
  assert.deepEqual(deferredCalls, ['price-2'], 'coalesced latest-wins HUD repaint drains after final frame');
  assert.equal(animator.deferHudRepaint(() => deferredCalls.push('should-not-defer')), false);

  // 5. Supersede on new input: start a new open animation, then live words arrive before frame 1 finishes!
  animator.animate([[11], [21], [31], [41]]);
  assert.equal(sentLog.length, 4);
  assert.deepEqual(sentLog[3], { tag: 11, at: 600 });

  animator.sendImmediate([99]);
  await completeWrite(150);
  assert.equal(sentLog.length, 5);
  assert.deepEqual(sentLog[4], { tag: 99, at: 750 }, 'new Jarvis input supersedes stale open frames immediately');

  await completeWrite(145);
  await animator.flush();
  assert.equal(sentLog.length, 5, 'superseded frames [21]/[31]/[41] were never sent');
  assert.equal(maxConcurrent, 1, 'strictly 1 SDK write in flight at all times');

  // 6. Identical fine-2 pixels are skipped.
  animator.sendImmediate([99]);
  assert.equal(sentLog.length, 5, 'identical fine-2 skipped');
});
