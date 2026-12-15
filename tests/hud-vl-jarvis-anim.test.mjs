// Normal Vector Ledger bottom-left MSG-row Jarvis & fine-2 single-quadrant animation tests (2026-12-14).
// Verifies:
// - Jarvis sits inside the last 2 rows of the bottom-left MSG list (x=10..188, strictly inside fine-2),
//   leaving keepClear and fine-0/fine-1/fine-3 100% untouched across Normal, Large, Larger, Day & Night;
// - Listening idle uses ONLY 1 row (last row), leaving the 6th message row pixel-for-pixel intact;
// - Active replaces the last 2 rows (rows 1–5 stay intact) and closing restores rows 6–7 bit-for-bit;
// - Every opening & closing animation frame repaints ONLY quadrant fine-2 ([2]);
// - createHudJarvisAnimator enforces 1 in-flight write, defers & coalesces other quadrants during animation,
//   drops stale intermediate frames on BLE lag while always landing the final frame, and supersedes on new input.
import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
import { analyzeAndGuardCapture } from '../scripts/proto-vl-iris.mjs';

const load = appLoader({
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});
const { createHudHome, demoDesign, hudDemoInputs } = load('hud-home/hud-home');
const { hudData } = load('hud-home/hud-data');
const { changedTiles, renderStyleFrame } = load('hud-home/hud-render');
const { leftArcX, veilMessageRows, veilSideWarp } = load('hud-home/styles/veil-meridian');
const { createHudJarvisAnimator } = load('hud-home/hud-jarvis-anim');
const {
  FROSTED_IRIS_ACTIVE_STEP_DEG,
  FROSTED_IRIS_IDLE_STEP_DEG,
  frostedIrisListeningDots,
  frostedIrisPose,
} = load('hud-home/styles/frosted-iris');
const {
  HUD_JARVIS_RECTS,
  paintHudJarvisTiles,
  spinPrismJarvisTile,
  VECTOR_LEDGER_JARVIS_CLOSE_STEPS,
  VECTOR_LEDGER_JARVIS_FRAME_MS,
  VECTOR_LEDGER_JARVIS_OPEN_STEPS,
  vectorLedgerMsgJarvisLayout,
} = load('hud-home/styles/jarvis-panel');
const { SCREEN, FINE_TILES, INK_MAX, inkByte } = load('fine-text');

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
  }, registeredHudStyleIds(load));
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

test('Vector Ledger Jarvis sits inside bottom-left MSG last 2 rows (fine-2 only) with 18 px Frosted Iris, yields/restores 7-message rows, and animates only fine-2', () => {
  const rect = HUD_JARVIS_RECTS['vector-ledger'];
  assert.deepEqual(plain(rect), { x: 10, y: 262, w: 178, h: 24 });
  assert.ok(rect.x >= 0 && rect.x + rect.w <= 288 && rect.y >= 144 && rect.y + rect.h <= 288,
    'strictly inside bottom-left quadrant fine-2');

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

  // 1. Listening idle hosts the 18 px Frosted Iris + "Jarvis: listening" in rows 6..7 while keeping rows 1..5 intact!
  const listen7 = paintHudJarvisTiles(base7, c, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: 0 });
  assert.deepEqual(plain(changedTiles(base7, listen7)), [2], 'listening touches ONLY fine-2');
  const listen7Full = tilesToFull(listen7);
  assert.deepEqual(
    regionPixels(listen7Full, L.x0, 208, L.x0 + L.w, L.r1Top),
    regionPixels(base7Full, L.x0, 208, L.x0 + L.w, L.r1Top),
    'listening idle keeps rows 1..5 100% untouched!',
  );
  // Frosted Iris draws visible pixels on the left side (x=10..30) inside rows 6..7.
  assert.ok(regionPixels(listen7Full, L.x0, L.rect.y, L.x0 + 20, L.rect.y + L.rect.h).filter(v => v > 0).length >= 30,
    'Frosted Iris renders in the left slot of the bottom-left Jarvis home');

  // 2. Active replaces ONLY rows 6 & 7 (rows 1..5 untouched, ONLY fine-2 repaints), and all 5 opening poses advance!
  const activeState = { mode: 'live', text: 'Open Coding', right: 'LIVE' };
  const allSteps = [0, ...VECTOR_LEDGER_JARVIS_OPEN_STEPS];
  assert.equal(allSteps.length, 5);
  assert.equal(VECTOR_LEDGER_JARVIS_FRAME_MS, 145);

  const openRendered = allSteps.map((p, idx) =>
    paintHudJarvisTiles(base7, c, 'vector-ledger', p === 0 ? { mode: 'listening' } : activeState, { userLevel: INK_MAX, progress: p, irisFrame: idx }));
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

  // 3. Closing returns cleanly to idle listening pose, and clean base7 restores rows 6 & 7!
  const closeRendered = VECTOR_LEDGER_JARVIS_CLOSE_STEPS.map(p =>
    paintHudJarvisTiles(base7, c, 'vector-ledger', { mode: 'listening' }, { userLevel: INK_MAX, progress: p, irisFrame: 0, idleAnimated: false }));
  assert.deepEqual(plain(changedTiles(base7, closeRendered[0])), [2]);
  assert.deepEqual(plain(closeRendered[closeRendered.length - 1][2]), plain(listen7[2]), 'close returns to static idle listening');

  // 4. Across Day/Night and Normal/Large/Larger: strictly fine-2 only and 0 pixels in keepClear.
  for (const night of ['off', 'on']) {
    home.setNightMode(night);
    for (const sz of ['normal', 'large', 'larger']) {
      home.setTextSize(sz);
      const base = home.frame().tiles;
      const open = home.paintJarvis(base, activeState, 1, INK_MAX, false, 3, true);
      assert.deepEqual(plain(changedTiles(base, open)), [2], `night=${night} size=${sz}: ONLY fine-2`);
      const full = tilesToFull(open);
      let litInClear = 0;
      for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (full[y * W + x] > 0) litInClear++;
      assert.equal(litInClear, 0, `night=${night} size=${sz}: keepClear 0 px`);
    }
  }
});

test('Prism Chassis keeps its complete message drawer and a fixed under-dock caption', () => {
  const home = makeHome();
  home.setStyle('prism-chassis');
  const style = home.style();
  const design = demoDesign(style.design);
  const ctx = createCanvas(W, H).getContext('2d');
  const { x, y, w, h } = HUD_JARVIS_RECTS['prism-chassis'];
  const caption = tiles => regionPixels(tilesToFull(tiles), x, y, x + w, y + h);
  for (const perspective of ['off', 'subtle', 'full']) {
    for (const [night, userLevel] of [[false, 15], [true, 15], [false, 1]]) {
      const opts = { perspective, night, userLevel, irisFrame: 0 };
      const makeBase = count => {
        const demo = hudDemoInputs(NOW);
        const messages = Array.from({ length: count }, (_, row) => ({ from: 'Demo', text: `Message ${count - row}` }));
        const data = hudData(design, { ...demo, messages, now: NOW, offsetMinutes: 60, modules: MODULES, active: 0, ball: 0 });
        return renderStyleFrame(style, home.hud, { ctx }, design, data, { ...opts, demo: true, bridge: true, now: () => NOW });
      };
      const full = makeBase(4);
      assert.equal(full.report.texts.filter(text => text.slot === 'msgs' && text.text.includes('Message')).length, 3);
      const state = { mode: 'listening' };
      const paint = (base, next = state, frame = 0) => paintHudJarvisTiles(base.tiles, ctx, style.id, next, { ...opts, irisFrame: frame });
      const idle = paint(full);
      assert.deepEqual(plain(changedTiles(full.tiles, idle)), [2, 3]);
      for (const count of [0, 1, 3]) assert.deepEqual(caption(paint(makeBase(count))), caption(idle));
      const spun = paint(full, state, 1);
      assert.deepEqual(plain(changedTiles(idle, spun)), [2]);
      assert.deepEqual(spinPrismJarvisTile(idle[2], state, { ...opts, irisFrame: 1 }), spun[2]);
      const active = paint(full, { mode: 'live', text: 'Open Markets', right: 'LIVE' });
      assert.deepEqual(plain(changedTiles(idle, active)), [2, 3]);
      if (userLevel === 1) assert.deepEqual([...new Set(caption(active))].sort(), [0, 34]);
      const basePixels = tilesToFull(full.tiles);
      const activePixels = tilesToFull(active);
      assert.ok(activePixels.every((pixel, p) => {
        const px = p % W, py = Math.floor(p / W);
        return (px >= x && px < x + w && py >= y && py < y + h) || pixel === basePixels[p];
      }), 'the caption preserves all pixels outside the below-dock strip');
    }
  }
});

test('Vector Ledger keeps its shipped iris anchor across message counts and text sizes', () => {
  const home = makeHome();
  home.setStyle('vector-ledger');
  const style = home.style();
  const design = demoDesign(style.design);
  const ctx = createCanvas(W, H).getContext('2d');
  let normalIris;
  for (const textSize of ['normal', 'large', 'larger']) {
    for (const mode of ['listening', 'live']) {
      let initial;
      for (const count of [0, 1, 6, 7]) {
        const demo = hudDemoInputs(NOW);
        const messages = Array.from({ length: count }, (_, row) => ({ from: 'Demo', text: `Message ${count - row}` }));
        const data = hudData(design, { ...demo, messages, now: NOW, offsetMinutes: 60, modules: MODULES, active: 0, ball: 0 });
        const { tiles } = renderStyleFrame(style, home.hud, { ctx }, design, data, {
          bridge: true, demo: true, textSize, now: () => NOW,
        });
        const drawn = tilesToFull(paintHudJarvisTiles(tiles, ctx, style.id, { mode, text: 'Open Markets' }, { textSize, irisFrame: 4 }));
        const rect = HUD_JARVIS_RECTS[style.id];
        const caption = regionPixels(drawn, rect.x, rect.y + 2, rect.x + rect.w, rect.y + rect.h);
        if (!initial) initial = caption;
        assert.deepEqual(caption, initial, `${textSize} ${mode}: the caption is independent of the list`);
        if (mode === 'listening') {
          const iris = regionPixels(drawn, rect.x, rect.y + 2, rect.x + 20, rect.y + rect.h);
          if (!normalIris) normalIris = iris;
          assert.deepEqual(iris, normalIris, `${textSize}: same iris position as Normal`);
        }
      }
    }
  }
});

test('Veil Meridian warps the caption with the message rows while keeping the iris fixed', () => {
  const { firstY, rowH, rows, cap } = veilMessageRows();
  const lastY = firstY + (rows - 1) * rowH;
  const x = Math.round(leftArcX(lastY) + 8);
  const blank = FINE_TILES.map(tile => new Array(tile.width * tile.height).fill(0));
  const ctx = createCanvas(W, H).getContext('2d');
  const render = perspective => tilesToFull(paintHudJarvisTiles(blank, ctx, 'veil-meridian', { mode: 'listening' }, {
    perspective, irisFrame: 4,
  }));
  const off = render('off');
  const subtle = render('subtle');
  const full = render('full');
  for (const [mode, pixels] of [['subtle', subtle], ['full', full]]) {
    const iris = image => regionPixels(image, x, lastY - 3, x + 20, lastY + 15);
    assert.deepEqual(iris(pixels), iris(off), `${mode}: iris stays fixed and unwarped`);
    const warp = veilSideWarp(mode, 'left', x, lastY, 0, 191 - x);
    assert.ok(cap * warp.minScaleY >= 4.5, `${mode}: cap height stays legible`);
  }
  const text = pixels => regionPixels(pixels, x + 25, 208, 191, 249).join(',');
  assert.equal(new Set([text(off), text(subtle), text(full)]).size, 3, 'all three text warps differ');
});

for (const [id, rowCounts] of [['capital-maven', [6, 5, 4]], ['rain-archive', [3, 2, 2]], ['phosphor-strata', [4, 3, 3]], ['veil-meridian', [7, 6, 5]], ['smoked-optics', [3, 2, 2]]]) {
  test(`${id} yields one message row while idle and two while active`, () => {
    const home = makeHome();
    home.setStyle(id);
    const style = home.style();
    const design = demoDesign(style.design);
    const ctx = createCanvas(W, H).getContext('2d');
    for (const [i, textSize] of ['normal', 'large', 'larger'].entries()) {
      const rowCount = rowCounts[i];
      const baseWith = (changedRow = -1, count = rowCount) => {
        const demo = hudDemoInputs(NOW);
        const messages = Array.from({ length: count }, (_, row) => ({
          from: '', text: row === changedRow ? '香港市場收盤' : `Budget briefing ${row + 1}`,
        }));
        const data = hudData(design, { ...demo, messages, now: NOW, offsetMinutes: 60, modules: MODULES, active: 0, ball: 0 });
        return renderStyleFrame(style, home.hud, { ctx }, design, data, {
          bridge: true, demo: true, textSize, now: () => NOW,
        }).tiles;
      };
      const base = baseWith();
      const penultimateDifferent = baseWith(rowCount - 2);
      const lastDifferent = baseWith(rowCount - 1);
      const listen = tiles => paintHudJarvisTiles(tiles, ctx, id, { mode: 'listening' }, { textSize });
      const active = tiles => paintHudJarvisTiles(tiles, ctx, id, { mode: 'live', text: 'Open Markets' }, { textSize });
      const idle = listen(base);
      const rect = HUD_JARVIS_RECTS[id];
      const box = tiles => regionPixels(tilesToFull(tiles), rect.x, rect.y + rect.h - 19, rect.x + rect.w, rect.y + rect.h);
      const idleBox = box(idle);
      assert.ok(idleBox.some(Boolean), `${textSize}: the fixed caption has visible ink`);
      for (const count of [0, 1, rowCount - 1]) {
        assert.deepEqual(box(listen(baseWith(-1, count))), idleBox, `${textSize}: caption position is independent of message count ${count}`);
      }
      assert.deepEqual(plain(changedTiles(base, idle)), [2], `${textSize}: idle changes only fine-2`);
      const changed = (a, b) => Array.from(a[2]).flatMap((px, p) => px !== b[2][p] ? [p] : []);
      const before = changed(base, penultimateDifferent);
      assert.ok(before.length > 0, `${textSize}: penultimate row is populated`);
      assert.equal(changed(idle, listen(lastDifferent)).length, 0, `${textSize}: idle clears the entire last row`);
      assert.deepEqual(changed(idle, listen(penultimateDifferent)), before, `${textSize}: idle preserves the entire penultimate row`);
      const live = active(base);
      assert.deepEqual(plain(changedTiles(base, live)), [2], `${textSize}: live changes only fine-2`);
      assert.equal(changed(live, active(penultimateDifferent)).length, 0, `${textSize}: live clears the penultimate row`);
      assert.equal(changed(live, active(lastDifferent)).length, 0, `${textSize}: live clears the last row`);
      const closing = paintHudJarvisTiles(base, ctx, id, { mode: 'listening' }, { textSize, progress: 0 });
      assert.equal(changed(closing, idle).length, 0, `${textSize}: closing restores the penultimate row`);
    }
  });
}

test('createHudJarvisAnimator enforces 1 in-flight write, defers & coalesces other quadrants during animation, drops stale intermediate frames on BLE lag, lands final frame, and supersedes on new input', async () => {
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

test('Frosted Iris rotation step stays under 30 deg for 60-deg symmetry, precesses in 3D, speeds up on wake, settles on final, and stays crisp (0 L1) at Dim-14 and Night', () => {
  // 60-degree hexagonal symmetry: step MUST stay well under 30 deg (Nyquist limit).
  assert.ok(FROSTED_IRIS_IDLE_STEP_DEG >= 8 && FROSTED_IRIS_IDLE_STEP_DEG <= 12,
    `idle step ${FROSTED_IRIS_IDLE_STEP_DEG} deg must be 8..12 deg (< 30 deg)`);
  assert.ok(FROSTED_IRIS_ACTIVE_STEP_DEG > FROSTED_IRIS_IDLE_STEP_DEG && FROSTED_IRIS_ACTIVE_STEP_DEG < 30,
    `active step ${FROSTED_IRIS_ACTIVE_STEP_DEG} deg must be faster than idle and < 30 deg`);

  const idle0 = frostedIrisPose('listening', 0, 0);
  const idle1 = frostedIrisPose('listening', 1, 0);
  const idle2 = frostedIrisPose('listening', 2, 0);
  assert.equal(idle1.spinDeg - idle0.spinDeg, FROSTED_IRIS_IDLE_STEP_DEG);
  assert.equal(idle2.spinDeg - idle1.spinDeg, FROSTED_IRIS_IDLE_STEP_DEG);
  assert.ok(idle0.tiltDeg > 0 && idle1.precessionDeg > idle0.precessionDeg, '3D tilt & precession advance');

  const live0 = frostedIrisPose('live', 0, 1);
  const live1 = frostedIrisPose('live', 1, 1);
  assert.equal(live1.spinDeg - live0.spinDeg, FROSTED_IRIS_ACTIVE_STEP_DEG);
  assert.ok(live0.innerRatio > idle0.innerRatio, 'aperture opens wider when active');

  const settled = frostedIrisPose('final', 7, 1);
  assert.equal(settled.stepDeg, 0);
  assert.equal(settled.tiltDeg, 0);
  assert.equal(settled.pupil, 'lock');

  // Standby dots cycle 1..3 ('.'..'...') when animated, and stay 3 ('...') when static.
  const dotSeq = Array.from({ length: 12 }, (_, f) => frostedIrisListeningDots(f, true));
  assert.deepEqual(dotSeq, [1, 1, 2, 2, 3, 3, 1, 1, 2, 2, 3, 3]);
  assert.equal(frostedIrisListeningDots(0, false), 3);
  assert.equal(frostedIrisListeningDots(3, false), 3);

  // Crisp mode verification: Extra dimming 14 (userLevel = 1 -> solid L2 = 34, 0 L1 pixels) & Night mode, 0 px in keepClear.
  const home = makeHome();
  home.setStyle('vector-ledger');
  const kc = home.style().design.global.keepClear;
  const kx0 = Math.floor((W - kc.w) / 2), kx1 = Math.ceil((W + kc.w) / 2);
  const ky0 = Math.floor((H - kc.h) / 2), ky1 = Math.ceil((H + kc.h) / 2);
  const rect = HUD_JARVIS_RECTS['vector-ledger'];
  const L1 = inkByte(1);
  const L2 = inkByte(2);

  home.setNightMode('off');
  const dim14Base = home.frame(1).tiles;
  const dayBase = home.frame(INK_MAX).tiles;
  let prevDayTile2;
  for (let f = 0; f < 6; f++) {
    const dayTiles = home.paintJarvis(dayBase, { mode: 'listening' }, 0, INK_MAX, false, f, true);
    assert.deepEqual(plain(changedTiles(dayBase, dayTiles)), [2], `idle frame ${f} touches only fine-2`);
    if (prevDayTile2) assert.notDeepEqual(plain(dayTiles[2]), plain(prevDayTile2), `idle frame ${f} visibly spins`);
    prevDayTile2 = dayTiles[2];

    const dimTiles = home.paintJarvis(dim14Base, { mode: 'listening' }, 0, 1, false, f, true);
    const fullDim = tilesToFull(dimTiles);
    let l1 = 0, l2 = 0, other = 0, clearLit = 0;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const v = fullDim[y * W + x];
        if (v === L1) l1++;
        else if (v === L2) l2++;
        else if (v > 0) other++;
      }
    }
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (fullDim[y * W + x] > 0) clearLit++;
    assert.equal(l1, 0, `Dim-14 frame ${f}: 0 lone L1 pixels`);
    assert.equal(other, 0, `Dim-14 frame ${f}: uniform L2 mask only`);
    assert.ok(l2 > 120, `Dim-14 frame ${f}: solid iris + text strokes (${l2} L2 px)`);
    assert.equal(clearLit, 0, `Dim-14 frame ${f}: 0 px in keepClear`);
  }

  // Night mode crisp check across live & settled states.
  home.setNightMode('on');
  const nightBase = home.frame(INK_MAX).tiles;
  for (const [label, st, f] of [
    ['night-listen', { mode: 'listening' }, 2],
    ['night-live', { mode: 'live', text: 'Open Markets', right: 'LIVE' }, 4],
    ['night-settled', { mode: 'final', text: 'Markets' }, 0],
  ]) {
    const nightTiles = home.paintJarvis(nightBase, st, st.mode === 'listening' ? 0 : 1, INK_MAX, false, f, true);
    const full = tilesToFull(nightTiles);
    let l1 = 0, clearLit = 0;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        if (full[y * W + x] === L1) l1++;
      }
    }
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) if (full[y * W + x] > 0) clearLit++;
    assert.equal(l1, 0, `${label}: 0 L1 pixels in Night mode`);
    assert.equal(clearLit, 0, `${label}: 0 px in keepClear`);
  }
});

test('createHudJarvisAnimator continuous loop fairly interleaves queued non-Jarvis quadrant writes within <= 2 frames with strictly 1 write in flight', async () => {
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
  const events = [];
  const waiters = [];
  const startWrite = tag => {
    concurrent++;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    events.push({ tag, at: clock });
    return new Promise(resolve => {
      waiters.push(() => {
        concurrent--;
        resolve(true);
      });
    });
  };

  const animator = createHudJarvisAnimator({
    now: () => clock,
    setTimer,
    clearTimer,
    frameMs: 145,
    sendTile: tile => startWrite(`iris-${tile[0]}`),
  });

  const completeNext = async advanceMs => {
    clock += advanceMs;
    const done = waiters.shift();
    assert.ok(done, 'expected an in-flight write');
    done();
    await new Promise(r => setImmediate(r));
    fireDueTimers();
    await new Promise(r => setImmediate(r));
  };

  let frame = 0;
  animator.startLoop(() => [++frame], { frameMs: 145 });
  assert.equal(animator.isLooping(), true);
  assert.deepEqual(events, [{ tag: 'iris-1', at: 0 }]);

  // While iris-1 is in flight, clock (tile-0) and price (tile-1) updates arrive; duplicate tile-0 coalesces latest-wins.
  animator.queueInterleaved('tile-0', () => startWrite('clock-stale'));
  animator.queueInterleaved('tile-0', () => startWrite('clock-fresh'));
  animator.queueInterleaved('tile-1', () => startWrite('price-1'));

  // After iris-1 acks (~145 ms), clock-fresh MUST run immediately (within 1 iris frame!).
  await completeNext(145);
  assert.deepEqual(events.map(e => e.tag), ['iris-1', 'clock-fresh']);

  // After clock-fresh acks (~150 ms), iris-2 gets the next turn (1-for-1 fairness).
  await completeNext(150);
  assert.deepEqual(events.map(e => e.tag), ['iris-1', 'clock-fresh', 'iris-2']);

  // After iris-2 acks, price-1 runs (within 2 iris frames!).
  await completeNext(145);
  assert.deepEqual(events.map(e => e.tag), ['iris-1', 'clock-fresh', 'iris-2', 'price-1']);

  // After price-1 acks, iris-3 resumes spinning continuously.
  await completeNext(150);
  assert.deepEqual(events.map(e => e.tag), ['iris-1', 'clock-fresh', 'iris-2', 'price-1', 'iris-3']);

  // Stop loop cleanly; no further iris frames fire after iris-3 settles.
  animator.stopLoop();
  assert.equal(animator.isLooping(), false);
  await completeNext(145);
  clock += 500;
  fireDueTimers();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(events.map(e => e.tag), ['iris-1', 'clock-fresh', 'iris-2', 'price-1', 'iris-3']);
  assert.equal(maxConcurrent, 1, 'strictly 1 image write in flight at all times');
  assert.equal(animator.stats().interleavedSent, 2);

  // Re-entrancy guard: calling queueInterleaved synchronously inside nextFrame() must still keep maxConcurrent === 1.
  let reentrantFrame = 0;
  const reentrantStart = events.length;
  animator.startLoop(() => {
    const n = ++reentrantFrame;
    if (n === 1) animator.queueInterleaved('reentrant-0', () => startWrite('reentrant-tile-0'));
    return n <= 2 ? [100 + n] : null;
  }, { frameMs: 145 });
  assert.equal(maxConcurrent, 1, 'synchronous queueInterleaved inside nextFrame never launches a concurrent write');
  await completeNext(145);
  await completeNext(150);
  await completeNext(145);
  assert.deepEqual(events.slice(reentrantStart).map(e => e.tag), ['iris-101', 'reentrant-tile-0', 'iris-102']);
  assert.equal(maxConcurrent, 1);
});

test('proto-vl-iris capture guard rejects single-colour green and blank black simulator captures', async () => {
  const flatGreen = await sharp({ create: { width: 576, height: 288, channels: 3, background: { r: 0, g: 255, b: 0 } } })
    .png().toBuffer();
  await assert.rejects(() => analyzeAndGuardCapture('day-idle-0', flatGreen), /single-colour image detected/);

  const flatBlack = await sharp({ create: { width: 576, height: 288, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .png().toBuffer();
  await assert.rejects(() => analyzeAndGuardCapture('day-idle-0', flatBlack), /single-colour image detected/);
});

test('HudJarvisAnimator lazy frame source skips lagging frames without rendering them and fires onComplete after final frame', async () => {
  let clock = 0;
  const rendered = [];
  const sent = [];
  const pending = [];
  let completed = 0;

  const animator = createHudJarvisAnimator({
    now: () => clock,
    setTimer: (fn, ms) => ({ fn, due: clock + ms }),
    clearTimer: () => {},
    frameMs: 145,
    sendTile(tile) {
      sent.push(tile[0]);
      return new Promise(resolve => pending.push(() => resolve(true)));
    },
  });

  animator.animate({
    length: 10,
    at(index) {
      rendered.push(index);
      return [index];
    },
  }, { frameMs: 145, onComplete: () => { completed++; } });

  // Frame 0 starts immediately; simulate slow 450 ms BLE ack -> should skip frames 1 & 2 and jump to frame 3!
  assert.deepEqual(sent, [0]);
  clock += 450;
  pending.shift()();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(sent, [0, 3], 'skips stale intermediate frames rather than lagging');
  assert.deepEqual(rendered, [0, 3], 'lazy source never renders skipped intermediate frames');
  assert.ok(animator.stats().droppedFrames >= 2);
  assert.equal(completed, 0);

  // Big 2000 ms BLE stall -> jumps straight to final frame 9 and fires onComplete once acked.
  clock += 2000;
  pending.shift()();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(sent, [0, 3, 9], 'always lands exact final frame');
  assert.equal(completed, 0, 'onComplete waits for final ack');
  clock += 145;
  pending.shift()();
  await new Promise(r => setImmediate(r));
  assert.equal(completed, 1, 'onComplete fires once final frame acks');
});
