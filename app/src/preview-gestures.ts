// The phone's 'On your glasses' preview as the ring (Eugene, 2026-12-10: "my tap and swipe and tap. Hold and all of
// the actions, on the ring are replicated ... on the on your glasses screen on the app. This is not just for this
// markets menu but all the other modules as well ... the glasses is mainly for viewing").
//
// This module recognises one gesture from the pointer events on the preview canvas and draws the touch feedback.
// It does not know what a gesture does: main.ts (previewGesture) sends each one down the ring's path, so every
// screen answers as it answers the ring.
//
// Recognition (one finger; a second finger ends the gesture as a cancel would):
// - tap: down and up within SLOP_PX of the start and before HOLD_MS. It is reported DOUBLE_TAP_MS after the lift
//   unless a second tap starts inside that wait, within DOUBLE_TAP_SLOP_PX of the first: then the pair is one
//   'double' and no 'tap'. A second press that becomes a hold or a swipe reports the first tap, then its own gesture.
// - hold: still (within SLOP_PX) for HOLD_MS: 'hold' at once, while the finger is down; 'release' on the lift (or on
//   a cancel, so a talk never stays open). Movement after the hold started does not make a swipe.
// - swipe: movement past SLOP_PX before HOLD_MS; on the lift a swipe when the travel on the larger axis is at least
//   SWIPE_PX, or FLING_PX with a speed of FLING_SPEED (today's page-turn swipe thresholds, 1.0.170). Direction: the
//   larger axis. A smaller movement is no gesture.
//
// The thresholds are CSS pixels and milliseconds: the finger's travel on the phone, not glasses pixels. The point a
// gesture reports is in glasses pixels (576 x 288), mapped through the canvas's drawn rectangle.

export const GLASSES_W = 576;
export const GLASSES_H = 288;
// The same as the keyboard's hold Space (main.ts SPACE_HOLD_MS, 2026-12-06): past a tap, still a deliberate hold.
export const HOLD_MS = 400;
// The wait after a tap for a second tap. Android's double-tap timeout is 300 ms from the first lift; a little less
// keeps a single tap (every row choice) quick, and two deliberate taps still land inside it.
export const DOUBLE_TAP_MS = 280;
// A finger moves a little while it taps: Android's touch slop is 8 dp.
export const SLOP_PX = 10;
// The second tap of a double-tap lands near the first; a tap further away is a new tap (the first one is reported
// at once). About three preview rows at 360 px.
export const DOUBLE_TAP_SLOP_PX = 40;
// Swipe thresholds, unchanged from the page-turn swipe (glasses-strip.ts bindSwipe, 1.0.170).
export const SWIPE_PX = 40;
export const FLING_PX = 24;
export const FLING_SPEED = 0.6; // px per ms

export type GlassesPoint = { x: number; y: number };
export type SwipeDirection = 'up' | 'down' | 'left' | 'right';
export type PreviewGesture =
  | { kind: 'tap'; at: GlassesPoint }
  | { kind: 'double'; at: GlassesPoint }
  | { kind: 'hold'; at: GlassesPoint }
  | { kind: 'release' }
  | { kind: 'swipe'; direction: SwipeDirection };

// What main.ts answers, for the feedback: the glasses row a tap chose (its band is flashed), and whether a swipe
// changed the screen (its arrow is shown).
export type PreviewAnswer = { row?: { top: number; height: number }; moved?: boolean } | void | undefined;

// The parts of a pointer event used here (a test passes plain objects).
export interface GesturePointer {
  type: string;
  pointerId: number;
  clientX: number;
  clientY: number;
  timeStamp: number;
  isPrimary?: boolean;
  button?: number;
  pointerType?: string;
  preventDefault?(): void;
}
export interface GestureTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}
type Rect = { left: number; top: number; width: number; height: number };
export interface GestureTarget {
  addEventListener(type: string, listener: (event: GesturePointer) => void, options?: AddEventListenerOptions): void;
  getBoundingClientRect?(): Rect;
  setPointerCapture?(id: number): void;
}
// Feedback drawn over the preview (glasses-strip.ts): a ripple where the finger was, a held ring until the lift, the
// band of the row a tap chose, the arrow of a swipe that changed the screen. All optional.
export interface GestureFeedback {
  touch?(kind: 'tap' | 'double' | 'hold', at: GlassesPoint): void;
  release?(): void;
  row?(row: { top: number; height: number }): void;
  swipe?(direction: SwipeDirection): void;
}
export interface GestureDeps {
  handle(gesture: PreviewGesture): PreviewAnswer | Promise<PreviewAnswer>;
  timers: GestureTimers;
  feedback?: GestureFeedback;
  // A failed handler is reported, never thrown into the browser's event dispatch.
  report?(error: unknown): void;
}

// Client coordinates to glasses pixels through the canvas's drawn rectangle (the canvas is 576 x 288 scaled to the
// phone's width). A target without a rectangle (a test's stub) takes client coordinates as glasses pixels.
export function toGlasses(target: Pick<GestureTarget, 'getBoundingClientRect'>, clientX: number, clientY: number): GlassesPoint {
  const rect = target.getBoundingClientRect?.();
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return { x: clamp(clientX, GLASSES_W), y: clamp(clientY, GLASSES_H) };
  return {
    x: clamp((clientX - rect.left) * GLASSES_W / rect.width, GLASSES_W),
    y: clamp((clientY - rect.top) * GLASSES_H / rect.height, GLASSES_H),
  };
}

// The swipe a finished movement makes, or null (too short and too slow). dx, dy in CSS pixels, ms the press's time.
export function swipeOf(dx: number, dy: number, ms: number): SwipeDirection | null {
  const vertical = Math.abs(dy) > Math.abs(dx);
  const distance = vertical ? Math.abs(dy) : Math.abs(dx);
  if (distance < SWIPE_PX && (distance < FLING_PX || distance / Math.max(1, ms) < FLING_SPEED)) return null;
  return vertical ? (dy < 0 ? 'up' : 'down') : (dx < 0 ? 'left' : 'right');
}

type Press = {
  id: number;
  start: { x: number; y: number; at: number };
  at: GlassesPoint;            // the press's point in glasses pixels
  moved: boolean;              // past SLOP_PX before the hold: a swipe or nothing
  held: boolean;               // the hold was reported; the lift reports 'release'
  holdTimer: unknown;
  first?: GlassesPoint;        // a waiting tap this press may complete into a double-tap
};

export function bindPreviewGestures(target: GestureTarget, deps: GestureDeps) {
  let press: Press | null = null;
  // A tap waiting DOUBLE_TAP_MS for its second tap.
  let waiting: { at: GlassesPoint; client: { x: number; y: number }; timer: unknown } | null = null;

  // Every gesture goes to main.ts in order; the feedback follows its answer. A handler's failure is reported only.
  function send(gesture: PreviewGesture) {
    const fb = deps.feedback;
    if (gesture.kind === 'tap' || gesture.kind === 'double' || gesture.kind === 'hold') fb?.touch?.(gesture.kind, gesture.at);
    if (gesture.kind === 'release') fb?.release?.();
    let answer: PreviewAnswer | Promise<PreviewAnswer>;
    try { answer = deps.handle(gesture); } catch (error) { deps.report?.(error); return Promise.resolve(); }
    return Promise.resolve(answer).then(result => {
      if (result?.row) fb?.row?.(result.row);
      if (gesture.kind === 'swipe' && result?.moved) fb?.swipe?.(gesture.direction);
    }, error => { deps.report?.(error); });
  }

  // The waiting tap, reported now (its wait is over, or a later gesture needs it first).
  function flushWaiting() {
    if (!waiting) return;
    const { at, timer } = waiting;
    waiting = null;
    deps.timers.clearTimeout(timer);
    void send({ kind: 'tap', at });
  }

  function endPress(cancelled: boolean) {
    const ended = press;
    press = null;
    if (!ended) return;
    deps.timers.clearTimeout(ended.holdTimer);
    if (ended.held) { void send({ kind: 'release' }); return; }
    // A second press that did not finish as a tap: its first tap still counts.
    if (cancelled && ended.first) void send({ kind: 'tap', at: ended.first });
  }

  target.addEventListener('pointerdown', ev => {
    // Mouse: the main button only (a desktop browser or the simulator page); touch and pen: the first finger only.
    if (ev.isPrimary === false || (ev.pointerType === 'mouse' && ev.button !== 0)) {
      // A second finger ends the gesture in progress (a pinch is not a ring gesture).
      if (press) endPress(true);
      return;
    }
    ev.preventDefault?.(); // no text selection, no focus change, no emulated mouse events
    if (press) endPress(true);
    const at = toGlasses(target, ev.clientX, ev.clientY);
    let first: GlassesPoint | undefined;
    if (waiting) {
      const near = Math.hypot(ev.clientX - waiting.client.x, ev.clientY - waiting.client.y) <= DOUBLE_TAP_SLOP_PX;
      if (near) {
        first = waiting.at;
        deps.timers.clearTimeout(waiting.timer);
        waiting = null;
      } else flushWaiting();
    }
    const current: Press = { id: ev.pointerId, start: { x: ev.clientX, y: ev.clientY, at: ev.timeStamp }, at, moved: false, held: false, holdTimer: undefined, first };
    current.holdTimer = deps.timers.setTimeout(() => {
      if (press !== current || current.moved) return;
      current.held = true;
      // A double-tap that became a hold: the first tap, then the hold.
      if (current.first) { void send({ kind: 'tap', at: current.first }); current.first = undefined; }
      void send({ kind: 'hold', at: current.at });
    }, HOLD_MS);
    press = current;
    try { target.setPointerCapture?.(ev.pointerId); } catch { /* the pointer already left: its up still ends the press */ }
  });

  target.addEventListener('pointermove', ev => {
    if (!press || press.id !== ev.pointerId || press.moved || press.held) return;
    if (Math.hypot(ev.clientX - press.start.x, ev.clientY - press.start.y) <= SLOP_PX) return;
    press.moved = true;
    deps.timers.clearTimeout(press.holdTimer);
  });

  target.addEventListener('pointerup', ev => {
    if (!press || press.id !== ev.pointerId) return;
    const ended = press;
    press = null;
    deps.timers.clearTimeout(ended.holdTimer);
    if (ended.held) { void send({ kind: 'release' }); return; }
    const dx = ev.clientX - ended.start.x, dy = ev.clientY - ended.start.y;
    // The lift can be the first point past the slop (a fast flick reports no move in between).
    const moved = ended.moved || Math.hypot(dx, dy) > SLOP_PX;
    if (moved) {
      if (ended.first) void send({ kind: 'tap', at: ended.first });
      const direction = swipeOf(dx, dy, ev.timeStamp - ended.start.at);
      if (direction) void send({ kind: 'swipe', direction });
      return;
    }
    if (ended.first) { void send({ kind: 'double', at: ended.first }); return; }
    const tap = { at: ended.at, client: { x: ended.start.x, y: ended.start.y }, timer: undefined as unknown };
    tap.timer = deps.timers.setTimeout(() => {
      if (waiting !== tap) return;
      waiting = null;
      void send({ kind: 'tap', at: tap.at });
    }, DOUBLE_TAP_MS);
    waiting = tap;
  });

  const cancel = (ev: GesturePointer) => { if (press && press.id === ev.pointerId) endPress(true); };
  target.addEventListener('pointercancel', cancel);
  // Capture lost without an up (the page hid, the WebView took the touch): end as a cancel.
  target.addEventListener('lostpointercapture', cancel);
  // The browser's own answers to a press on the canvas: the long-press menu, double-tap zoom, text selection, a drag.
  for (const type of ['contextmenu', 'dblclick', 'selectstart', 'dragstart']) {
    target.addEventListener(type, ev => { ev.preventDefault?.(); });
  }

  return {
    // For a page that hides or loses the strip: a hold in progress releases, a waiting tap is dropped.
    reset() {
      if (waiting) { deps.timers.clearTimeout(waiting.timer); waiting = null; }
      endPress(false);
    },
  };
}
