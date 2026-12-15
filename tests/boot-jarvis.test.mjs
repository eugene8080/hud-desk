// Jarvis opening animation unit tests (2026-12-14).
// Verifies:
// - 3-container boot page layout obeys all app/src/page-limits.ts rules (<= 192x96 image box,
//   zero container overlap, 1 event-capture container) across all 9 languages;
// - All 3 original opening animations (wireframe default, aperture, signal) produce non-blank,
//   progressively changing frames that resolve into the 6-blade Frosted Iris;
// - Extra dimming 10-14 and Night mode produce crisp solid masks via hud-crisp.ts (exact L2 = 34
//   at dimming 14 with 0 L1 pixels; exact L12 = 204 in Night mode);
// - createBootJarvisRunner serializes writes, holds the first screen within a fixed budget, and cancels cleanly;
// - Settings > Glasses display #boot-anim switch is checked by default and localized in 9 languages.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { appLoader } from './app-loader.mjs';
import { loadI18n } from './load-i18n.mjs';
import { analyzeAndGuardBootCapture } from '../scripts/proto-boot-jarvis.mjs';

const load = appLoader();
const boot = load('boot-jarvis');
const pageLimits = load('page-limits');
const textMod = load('text');
const { exports: i18n } = loadI18n();
const INDEX_HTML = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');

function diffPixels(a, b) {
  let changed = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) changed++;
  return changed;
}

test('boot animation page meets all PAGE_LIMITS rules, <= 192x96 image box, zero overlap, in all 9 languages', () => {
  assert.ok(boot.BOOT_IMAGE_W <= 192 && boot.BOOT_IMAGE_H <= 96,
    `image box ${boot.BOOT_IMAGE_W}x${boot.BOOT_IMAGE_H} must stay <= 192x96 for ~8 fps G2 budget`);
  assert.equal(boot.BOOT_IMAGE.width, boot.BOOT_IMAGE_W);
  assert.equal(boot.BOOT_IMAGE.height, boot.BOOT_IMAGE_H);
  assert.equal(boot.BOOT_IMAGE_BYTES, boot.BOOT_IMAGE_W * boot.BOOT_IMAGE_H);

  // Zero geometric overlap between boot-jarvis image, head, and body.
  const imgRight = boot.BOOT_IMAGE.xPosition + boot.BOOT_IMAGE.width;
  assert.ok(imgRight < boot.BOOT_HEAD.xPosition, 'image sits cleanly left of heading text');
  assert.ok(imgRight < boot.BOOT_BODY.xPosition, 'image sits cleanly left of connecting text');
  assert.ok(boot.BOOT_HEAD.yPosition + boot.BOOT_HEAD.height <= boot.BOOT_BODY.yPosition,
    'heading sits cleanly above connecting line');

  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    assert.ok(dict.bootAnimLabel?.trim(), `${lang}.bootAnimLabel`);
    assert.ok(dict.startingHudDesk?.trim(), `${lang}.startingHudDesk`);
    assert.ok(dict.connConnecting?.trim(), `${lang}.connConnecting`);

    const page = boot.bootAnimationPageSpec(dict.startingHudDesk, dict.connConnecting);
    assert.deepEqual([...pageLimits.checkPage(page)], [], `${lang}: checkPage violations`);
    assert.equal(page.containerTotalNum, 3);
    assert.equal(page.textObject.length, 2);
    assert.equal(page.imageObject.length, 1);

    const headPx = textMod.glassTextWidth(dict.startingHudDesk, () => 18);
    assert.ok(headPx <= boot.BOOT_HEAD.width,
      `${lang}.startingHudDesk ("${dict.startingHudDesk}") width ${headPx}px exceeds ${boot.BOOT_HEAD.width}px`);
  }
});

test('all 3 Jarvis opening concepts produce progressive, non-blank frames and Day depth shading', () => {
  assert.equal(boot.DEFAULT_BOOT_ANIM_STYLE, 'wireframe');
  for (const style of boot.BOOT_ANIM_STYLES) {
    const frames = [];
    for (let f = 0; f < boot.BOOT_OPENING_FRAMES; f++) {
      const px = boot.renderBootJarvisFrame(f, { style, inkLevel: 15, night: false });
      assert.equal(px.length, boot.BOOT_IMAGE_BYTES, `${style} F${f} byte length`);
      let lit = 0;
      const levels = new Set();
      for (const b of px) {
        assert.ok(b >= 0 && b <= 255, `${style} F${f} byte range`);
        if (b > 0) { lit++; levels.add(b); }
      }
      assert.ok(lit >= 20, `${style} F${f} should draw visible geometry (got ${lit} lit px)`);
      frames.push({ px, lit, levels });
    }

    // Consecutive opening frames must visibly advance (more than a static logo)
    let changingTransitions = 0;
    for (let f = 1; f < frames.length; f++) {
      const d = diffPixels(frames[f - 1].px, frames[f].px);
      if (d >= 20) changingTransitions++;
    }
    assert.ok(changingTransitions >= boot.BOOT_OPENING_FRAMES - 2,
      `${style}: expected progressive motion across opening frames (got ${changingTransitions}/${boot.BOOT_OPENING_FRAMES - 1})`);

    // Final resolved Frosted Iris frame (F12) should have multi-level 4-bit optical shading in Day mode
    assert.ok(frames[12].levels.size >= 3,
      `${style} F12 Day mode should have >= 3 optical depth levels (got ${frames[12].levels.size})`);
    // Settled frames continue smoothly past BOOT_OPENING_FRAMES if connecting takes > 1.75 s
    const f14 = boot.renderBootJarvisFrame(14, { style, inkLevel: 15, night: false });
    const f15 = boot.renderBootJarvisFrame(15, { style, inkLevel: 15, night: false });
    assert.ok(diffPixels(f14, f15) >= 20, `${style}: smooth settled iris spin continues after opening`);
  }
});

test('Extra dimming 10-14 and Night mode render crisp solid pixel masks with 0 L1 pixels at dimming 14', () => {
  for (const style of boot.BOOT_ANIM_STYLES) {
    for (const f of [0, 4, 8, 12]) {
      // Dimming 14 (inkLevel = 1): EVERY lit pixel must be exact L2 (34), ZERO L1 (17)!
      const dim14 = boot.renderBootJarvisFrame(f, { style, inkLevel: 1, night: false });
      const dim14Vals = new Set(dim14.filter(v => v > 0));
      assert.deepEqual([...dim14Vals], [34], `${style} F${f} Dim-14 must be solid L2 (34) with 0 L1 px`);

      // Dimming 13 (inkLevel = 2): exact L3 (51)
      const dim13 = boot.renderBootJarvisFrame(f, { style, inkLevel: 2, night: false });
      assert.deepEqual([...new Set(dim13.filter(v => v > 0))], [51], `${style} F${f} Dim-13 must be solid L3 (51)`);

      // Dimming 12 (inkLevel = 3): exact L4 (68)
      const dim12 = boot.renderBootJarvisFrame(f, { style, inkLevel: 3, night: false });
      assert.deepEqual([...new Set(dim12.filter(v => v > 0))], [68], `${style} F${f} Dim-12 must be solid L4 (68)`);

      // Night mode at full brightness (inkLevel = 15): solid L12 (204), zero fills
      const night = boot.renderBootJarvisFrame(f, { style, inkLevel: 15, night: true });
      assert.deepEqual([...new Set(night.filter(v => v > 0))], [204], `${style} F${f} Night must be solid L12 (204)`);

      // Night + Dimming 14 shares the exact same crisp mask at L2 (34)
      const nightDim14 = boot.renderBootJarvisFrame(f, { style, inkLevel: 1, night: true });
      assert.deepEqual(nightDim14, dim14, `${style} F${f} Night+Dim14 shares identical crisp mask`);
    }
  }
});

test('createBootJarvisRunner serializes writes and cancels during bootstrap or a frame', async () => {
  // A lifecycle cancellation while bootstrap is in flight must skip the rebuild and all frames.
  let resolveBoot;
  let mountCalls = 0;
  let sendCalls = 0;
  const fastRunner = boot.createBootJarvisRunner({
    ensureBootstrap: () => new Promise(r => { resolveBoot = r; }),
    mountBootPage: async () => { mountCalls++; return true; },
    isBootPageMounted: () => true,
    renderFrame: f => boot.renderBootJarvisFrame(f),
    sendFrame: async () => { sendCalls++; return 'success'; },
  });
  fastRunner.start();
  fastRunner.stop('FOREGROUND_EXIT');
  resolveBoot();
  await fastRunner.done();
  assert.equal(mountCalls, 0, 'fast start must skip boot rebuild');
  assert.equal(sendCalls, 0, 'fast start must send 0 boot frames');
  assert.equal(fastRunner.isActive(), false);

  // 2. Normal connecting run: strictly 1 write in flight, stops immediately on stop() with 0 leaked timers.
  const timers = new Map();
  let nextTimer = 1;
  let inFlight = 0;
  let maxConcurrent = 0;
  let mounted = false;
  const sentFrames = [];
  let releaseWrite = null;

  const runner = boot.createBootJarvisRunner({
    ensureBootstrap: async () => {},
    mountBootPage: async () => { mounted = true; return true; },
    isBootPageMounted: () => mounted,
    renderFrame: f => { sentFrames.push(f); return boot.renderBootJarvisFrame(f); },
    sendFrame: () => new Promise(resolve => {
      inFlight++;
      maxConcurrent = Math.max(maxConcurrent, inFlight);
      releaseWrite = () => { inFlight--; resolve('success'); };
    }),
    frameMs: 125,
    now: () => 1000,
    setTimer: (fn, ms) => { const id = nextTimer++; timers.set(id, { fn, ms }); return id; },
    clearTimer: id => { timers.delete(id); },
  });

  runner.start();
  // Wait for frame 0 sendFrame to begin
  await new Promise(r => setImmediate(r));
  assert.equal(inFlight, 1);
  assert.equal(sentFrames.length, 1);
  releaseWrite();
  await new Promise(r => setImmediate(r));
  assert.equal(runner.framesAcknowledged(), 1);
  assert.equal(timers.size, 1, 'sleeping for next 125 ms frame');

  // Fire timer -> frame 1 starts
  const [tid, tentry] = [...timers.entries()][0];
  timers.delete(tid);
  tentry.fn();
  await new Promise(r => setImmediate(r));
  assert.equal(inFlight, 1);
  assert.equal(sentFrames.length, 2);

  runner.stop('setting-off');
  mounted = false;
  releaseWrite();
  await runner.done();

  assert.equal(maxConcurrent, 1, 'never more than 1 SDK image write in flight');
  assert.equal(sentFrames.length, 2, 'zero new frames after stop()');
  assert.equal(timers.size, 0, 'zero leaked timers after stop()');
  assert.equal(runner.isActive(), false);
});

test('fast first screen gives acknowledged frames time to display within the handoff budget', async () => {
  let now = 0;
  const timers = new Map();
  const reports = [];
  let writeMs = 120;
  const wait = ms => new Promise(resolve => timers.set(resolve, now + ms));
  const tick = async until => {
    await new Promise(resolve => setImmediate(resolve));
    while (true) {
      const next = [...timers].sort((a, b) => a[1] - b[1])[0];
      if (!next || next[1] > until) break;
      const [fn, at] = next;
      timers.delete(fn);
      now = at;
      fn();
      await new Promise(resolve => setImmediate(resolve));
    }
    now = until;
  };
  const makeRunner = (result = 'success') => boot.createBootJarvisRunner({
    ensureBootstrap: () => wait(50),
    mountBootPage: async () => { await wait(50); return true; },
    isBootPageMounted: () => true,
    renderFrame: f => [f],
    sendFrame: async () => { await wait(writeMs); return result; },
    now: () => now,
    setTimer: (fn, ms) => { timers.set(fn, now + ms); return fn; },
    clearTimer: fn => timers.delete(fn),
    onStop: summary => reports.push(summary),
  });
  const runner = makeRunner();
  runner.start();
  await tick(40); // The bridge answers before the SDK bootstrap.
  let handedOff = false;
  const handoff = runner.handoff().then(() => { handedOff = true; });
  await tick(219);
  assert.equal(runner.framesAcknowledged(), 0);
  assert.equal(handedOff, false);
  await tick(1389);
  assert.equal(handedOff, false);
  assert.equal(runner.framesAcknowledged(), 10);
  await tick(1390);
  await handoff;
  await runner.done();
  assert.match(reports[0], /bootstrap=50ms rebuild=100ms sent=10 ack=10 firstAck=220ms.*ready=40ms stop=first-screen at=1390ms/);
  assert.equal(timers.size, 0);

  const refused = makeRunner('sendFailed');
  refused.start();
  const nextHandoff = refused.handoff();
  await tick(1610);
  await nextHandoff;
  assert.match(reports[1], /sent=1 ack=0 firstAck=- lastImage=sendFailed.*stop=image-rejected at=220ms/);

  writeMs = 2000;
  const stalled = makeRunner();
  stalled.start();
  const stalledHandoff = stalled.handoff();
  await tick(2960);
  await stalledHandoff;
  assert.match(reports[2], /sent=1 ack=0.*lastImage=pending.*stop=first-screen-no-ack at=1350ms/);
  await tick(3710);
  await stalled.done();
  assert.equal(timers.size, 0);
});

test('Settings > Glasses display includes Opening animation switch (on by default) and preference parser defaults on', () => {
  assert.equal(boot.bootAnimEnabled(undefined), true);
  assert.equal(boot.bootAnimEnabled(''), true);
  assert.equal(boot.bootAnimEnabled('on'), true);
  assert.equal(boot.bootAnimEnabled('off'), false);

  const displaySection = INDEX_HTML.slice(INDEX_HTML.indexOf('id="reader-card"'), INDEX_HTML.indexOf('id="keyboard-card"'));
  assert.match(displaySection, /id="boot-anim" aria-describedby="boot-anim-note" checked/);
  assert.match(displaySection, /id="boot-anim-note" data-i18n="bootAnimNote"[^]*?up to 1\.5 seconds/);
});

test('simulator capture guard rejects flat-green, blank, and missing-mark captures and accepts valid boot frames', async () => {
  const flatGreen = await sharp({
    create: { width: 576, height: 288, channels: 3, background: { r: 0, g: 255, b: 0 } },
  }).png().toBuffer();
  await assert.rejects(() => analyzeAndGuardBootCapture('day-f8', flatGreen), /single-colour/);

  const blankBlack = await sharp({
    create: { width: 576, height: 288, channels: 3, background: { r: 0, g: 0, b: 0 } },
  }).png().toBuffer();
  await assert.rejects(() => analyzeAndGuardBootCapture('day-f8', blankBlack), /single-colour|blank/);

  // Valid flattened 576x288 RGB frame with multi-level Jarvis mark at (96,96) and text pixels at (260,120)
  const raw = Buffer.alloc(576 * 288 * 3);
  const frame = boot.renderBootJarvisFrame(8, { inkLevel: 15, night: false });
  for (let y = 0; y < boot.BOOT_IMAGE_H; y++) {
    for (let x = 0; x < boot.BOOT_IMAGE_W; x++) {
      const v = frame[y * boot.BOOT_IMAGE_W + x];
      if (!v) continue;
      const idx = ((96 + y) * 576 + (96 + x)) * 3;
      raw[idx + 1] = v;
    }
  }
  for (let y = 118; y < 134; y++) {
    for (let x = 260; x < 340; x += 2) raw[(y * 576 + x) * 3 + 1] = 255;
  }
  const validPng = await sharp(raw, { raw: { width: 576, height: 288, channels: 3 } }).png().toBuffer();
  const checked = await analyzeAndGuardBootCapture('day-f8', validPng);
  assert.ok(checked.stats.markLitPixels >= 100);
  assert.ok(checked.stats.textLitPixels >= 200);
  assert.ok(checked.stats.distinctGreen >= 3);
});
