// The phone's 'On your glasses' preview as the ring (Eugene, 2026-12-10): app/src/preview-gestures.ts recognises tap,
// double-tap, hold and swipes from pointer events on the preview canvas. Synthetic pointer events and a fake clock
// only; what each gesture does on the glasses is checked in tests/ui.test.mjs ('phone preview ...').
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const source = name => readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source('preview-gestures.ts'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports });
const g = exports;

// A canvas drawn 288 x 144 CSS px at (10, 20): half the glasses' 576 x 288.
function fixture({ rect = { left: 10, top: 20, width: 288, height: 144 }, answer = () => undefined } = {}) {
  const listeners = {};
  const captured = [];
  const target = {
    addEventListener(type, fn) { listeners[type] = fn; },
    getBoundingClientRect: () => rect,
    setPointerCapture(id) { captured.push(id); },
  };
  // A fake clock: timers run only when the test moves time on.
  let now = 0, nextId = 0;
  const timers = new Map();
  const clock = {
    setTimeout(fn, ms) { timers.set(++nextId, { fn, at: now + ms }); return nextId; },
    clearTimeout(id) { timers.delete(id); },
  };
  const gestures = [];
  const feedback = [];
  const prevented = [];
  g.bindPreviewGestures(target, {
    handle: gesture => { gestures.push(gesture); return answer(gesture); },
    timers: clock,
    feedback: {
      touch: (kind, at) => feedback.push([kind, Math.round(at.x), Math.round(at.y)]),
      release: () => feedback.push(['release']),
      row: row => feedback.push(['row', row.top, row.height]),
      swipe: direction => feedback.push(['swipe', direction]),
    },
  });
  const advance = async ms => {
    const end = now + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
    }
    now = end;
    await new Promise(resolve => setImmediate(resolve));
  };
  const fire = (type, x, y, extra = {}) => {
    const event = { type, clientX: x, clientY: y, timeStamp: now, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch',
      preventDefault() { prevented.push(type); }, ...extra };
    listeners[type]?.(event);
  };
  const kinds = () => gestures.map(item => item.kind === 'swipe' ? `swipe ${item.direction}` : item.kind);
  return { listeners, gestures, kinds, feedback, prevented, captured, fire, advance, timers };
}

// A tap: down, 60 ms, up at the same place.
async function tap(f, x, y) {
  f.fire('pointerdown', x, y);
  await f.advance(60);
  f.fire('pointerup', x, y);
}

test('the thresholds: hold as Space (400 ms), the double-tap wait, the swipe as the page-turn swipe', () => {
  assert.equal(g.HOLD_MS, 400);
  assert.match(source('main.ts'), /const SPACE_HOLD_MS = 400;/, 'the same hold as Space');
  assert.ok(g.DOUBLE_TAP_MS >= 250 && g.DOUBLE_TAP_MS <= 300, 'about 250-300 ms');
  assert.deepEqual([g.SLOP_PX, g.SWIPE_PX, g.FLING_PX, g.FLING_SPEED], [10, 40, 24, 0.6]);
  assert.deepEqual([g.GLASSES_W, g.GLASSES_H], [576, 288]);
});

test('a tap is one tap, sent after the double-tap wait, at its point in glasses pixels', async () => {
  const f = fixture();
  await tap(f, 10 + 144, 20 + 36); // the middle of the canvas across, a quarter down
  assert.deepEqual(f.gestures, [], 'nothing before the wait is over');
  await f.advance(g.DOUBLE_TAP_MS - 1);
  assert.deepEqual(f.gestures, []);
  await f.advance(1);
  assert.deepEqual(f.kinds(), ['tap']);
  assert.deepEqual({ ...f.gestures[0].at }, { x: 288, y: 72 }, '288 x 144 CSS px scale to 576 x 288');
  assert.deepEqual(f.feedback, [['tap', 288, 72]]);
  assert.deepEqual(f.captured, [1], 'the canvas keeps the pointer');
  assert.ok(f.prevented.includes('pointerdown'), 'no text selection or emulated mouse events');
  await f.advance(2000);
  assert.deepEqual(f.kinds(), ['tap'], 'one tap only');
});

test('a double-tap is one double and no tap; a second tap far away is two taps', async () => {
  const f = fixture();
  await tap(f, 100, 80);
  await f.advance(120);
  await tap(f, 104, 83);
  assert.deepEqual(f.kinds(), ['double'], 'sent on the second lift');
  assert.deepEqual({ ...f.gestures[0].at }, { x: 180, y: 120 }, 'at the first tap');
  await f.advance(2000);
  assert.deepEqual(f.kinds(), ['double'], 'no tap afterwards');
  assert.deepEqual(f.feedback, [['double', 180, 120]]);

  const far = fixture();
  await tap(far, 100, 40);
  await far.advance(100);
  await tap(far, 100, 40 + g.DOUBLE_TAP_SLOP_PX + 5);
  assert.deepEqual(far.kinds(), ['tap'], 'the first tap is sent when the far one starts');
  await far.advance(g.DOUBLE_TAP_MS);
  assert.deepEqual(far.kinds(), ['tap', 'tap']);

  // Two taps further apart in time than the wait: two taps.
  const slow = fixture();
  await tap(slow, 100, 80);
  await slow.advance(g.DOUBLE_TAP_MS + 10);
  await tap(slow, 100, 80);
  await slow.advance(g.DOUBLE_TAP_MS);
  assert.deepEqual(slow.kinds(), ['tap', 'tap']);
});

test('a hold is hold while the finger is down, then release on the lift; moving after the hold stays a hold', async () => {
  const f = fixture();
  f.fire('pointerdown', 50, 50);
  await f.advance(g.HOLD_MS - 1);
  assert.deepEqual(f.gestures, []);
  await f.advance(1);
  assert.deepEqual(f.kinds(), ['hold'], 'sent at once, the finger still down');
  f.fire('pointermove', 50, 120);
  f.fire('pointerup', 50, 120);
  assert.deepEqual(f.kinds(), ['hold', 'release'], 'no swipe after a hold');
  assert.deepEqual(f.feedback.map(item => item[0]), ['hold', 'release']);
  await f.advance(2000);
  assert.deepEqual(f.kinds(), ['hold', 'release']);

  // A cancelled hold (the WebView takes the touch) and a lost capture still release: a talk never stays open.
  for (const end of ['pointercancel', 'lostpointercapture']) {
    const c = fixture();
    c.fire('pointerdown', 50, 50);
    await c.advance(g.HOLD_MS);
    c.fire(end, 50, 50);
    assert.deepEqual(c.kinds(), ['hold', 'release'], end);
  }
  // A second finger during a hold releases it.
  const two = fixture();
  two.fire('pointerdown', 50, 50);
  await two.advance(g.HOLD_MS);
  two.fire('pointerdown', 90, 50, { pointerId: 2, isPrimary: false });
  assert.deepEqual(two.kinds(), ['hold', 'release']);
});

test('swipes: the larger axis, past 40 px or a 24 px fling; a hold that turns into a swipe before 400 ms is a swipe', async () => {
  const swipe = async (dx, dy, ms = 200, steps = 2) => {
    const f = fixture({ answer: () => ({ moved: true }) });
    f.fire('pointerdown', 200, 100);
    for (let i = 1; i <= steps; i++) {
      await f.advance(ms / (steps + 1));
      f.fire('pointermove', 200 + dx * i / steps, 100 + dy * i / steps);
    }
    await f.advance(ms / (steps + 1));
    f.fire('pointerup', 200 + dx, 100 + dy);
    await f.advance(g.DOUBLE_TAP_MS + g.HOLD_MS);
    return f;
  };
  assert.deepEqual((await swipe(0, -50)).kinds(), ['swipe up']);
  assert.deepEqual((await swipe(0, 50)).kinds(), ['swipe down']);
  assert.deepEqual((await swipe(-50, 10)).kinds(), ['swipe left']);
  assert.deepEqual((await swipe(50, -10)).kinds(), ['swipe right']);
  assert.deepEqual((await swipe(-30, 0, 30)).kinds(), ['swipe left'], 'a short fast fling');
  assert.deepEqual((await swipe(-30, 0, 300)).kinds(), [], 'short and slow: no gesture');
  assert.deepEqual((await swipe(6, 6)).kinds(), ['tap'], 'inside the slop: a tap');
  const late = await swipe(0, 60, 380, 4); // still moving when the hold would start
  assert.deepEqual(late.kinds(), ['swipe down'], 'no hold once the finger moved');
  // A flick whose only point past the slop is the lift.
  const flick = fixture();
  flick.fire('pointerdown', 100, 100);
  await flick.advance(40);
  flick.fire('pointerup', 100, 160);
  assert.deepEqual(flick.kinds(), ['swipe down']);
  // The arrow shows when main.ts says the screen changed.
  const moved = await swipe(0, 50);
  assert.deepEqual(moved.feedback, [['swipe', 'down']]);
  const still = fixture({ answer: () => ({ moved: false }) });
  still.fire('pointerdown', 100, 100);
  still.fire('pointermove', 30, 100);
  still.fire('pointerup', 30, 100);
  await still.advance(1);
  assert.deepEqual(still.kinds(), ['swipe left']);
  assert.deepEqual(still.feedback, [], 'no arrow when nothing changed');
});

test('a second press that becomes a hold or a swipe sends the waiting tap first', async () => {
  const f = fixture();
  await tap(f, 100, 80);
  await f.advance(100);
  f.fire('pointerdown', 100, 80);
  await f.advance(g.HOLD_MS);
  assert.deepEqual(f.kinds(), ['tap', 'hold']);
  f.fire('pointerup', 100, 80);
  assert.deepEqual(f.kinds(), ['tap', 'hold', 'release']);

  const s = fixture();
  await tap(s, 100, 80);
  await s.advance(100);
  s.fire('pointerdown', 100, 80);
  s.fire('pointermove', 100, 140);
  s.fire('pointerup', 100, 140);
  assert.deepEqual(s.kinds(), ['tap', 'swipe down']);
});

test('the row feedback, the mouse, other buttons and the browser\'s own gestures on the canvas', async () => {
  const f = fixture({ answer: gesture => gesture.kind === 'tap' ? { row: { top: 55, height: 27 } } : undefined });
  await tap(f, 100, 50);
  await f.advance(g.DOUBLE_TAP_MS);
  assert.deepEqual(f.feedback, [['tap', 180, 60], ['row', 55, 27]]);
  // A desktop mouse: the main button taps; the right button is no gesture.
  const m = fixture();
  m.fire('pointerdown', 100, 80, { pointerType: 'mouse', button: 2 });
  m.fire('pointerup', 100, 80, { pointerType: 'mouse', button: 2 });
  await m.advance(1000);
  assert.deepEqual(m.kinds(), []);
  m.fire('pointerdown', 100, 80, { pointerType: 'mouse' });
  m.fire('pointerup', 100, 80, { pointerType: 'mouse' });
  await m.advance(g.DOUBLE_TAP_MS);
  assert.deepEqual(m.kinds(), ['tap']);
  // No long-press menu, double-tap zoom, selection or drag of the canvas image.
  for (const type of ['contextmenu', 'dblclick', 'selectstart', 'dragstart']) {
    f.fire(type, 0, 0);
    assert.ok(f.prevented.includes(type), type);
  }
  // Another pointer's events do not end the press.
  const p = fixture();
  p.fire('pointerdown', 100, 80);
  p.fire('pointerup', 100, 80, { pointerId: 7 });
  await p.advance(g.HOLD_MS);
  assert.deepEqual(p.kinds(), ['hold']);
});

test('a failing handler is reported and the next gesture still works', async () => {
  const reports = [];
  const listeners = {};
  let calls = 0;
  const timers = [];
  g.bindPreviewGestures({ addEventListener(type, fn) { listeners[type] = fn; } }, {
    handle: () => { calls++; if (calls === 1) throw new Error('first'); return Promise.reject(new Error('second')); },
    timers: { setTimeout(fn) { timers.push(fn); return timers.length; }, clearTimeout() {} },
    report: error => reports.push(error.message),
  });
  const ev = (type, y) => listeners[type]({ type, clientX: 10, clientY: y, timeStamp: 0, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' });
  ev('pointerdown', 10); ev('pointermove', 10); ev('pointermove', 80); ev('pointerup', 80);
  ev('pointerdown', 10); ev('pointermove', 80); ev('pointerup', 80);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
  assert.deepEqual(reports, ['first', 'second']);
});

test('a canvas without a drawn rectangle takes client points as glasses pixels, clamped to the screen', () => {
  assert.deepEqual({ ...g.toGlasses({}, 120, 40) }, { x: 120, y: 40 });
  assert.deepEqual({ ...g.toGlasses({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) }, 900, -5) }, { x: 575, y: 0 });
  assert.deepEqual({ ...g.toGlasses({ getBoundingClientRect: () => ({ left: 12, top: 100, width: 336, height: 168 }) }, 12 + 336, 100 + 84) }, { x: 575, y: 144 });
});
