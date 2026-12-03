// Black screen for the pocket (2026-12-02, with the keyboard keep-awake in key-awake.ts). While a Bluetooth
// keyboard drives the glasses the phone's screen stays on, so the phone page can turn into a full black cover:
// on an OLED phone black pixels are off, so the screen draws almost nothing, and the phone in a pocket does not
// act on touches. The keys still reach the page (the cover takes no keys and never the key focus), so they keep
// driving the glasses: Esc and every other key stay G2 navigation and never close the cover.
//
// Leaving it: press and hold one finger still for COVER_HOLD_MS (1 s). Chosen over a double tap: a pocket's
// fabric taps and rubs, so a short double contact is more likely by chance than one finger held still for a
// second; two fingers (or a palm) or a finger that moves more than COVER_SLOP_PX cancel the hold. A dim hint
// shows for COVER_HINT_MS when the cover opens and after each touch, so the gesture can be found again.
// Every touch on the cover is swallowed: no scroll, no zoom, no click, no long-press menu, no focus change.

export const COVER_HOLD_MS = 1000;
export const COVER_HINT_MS = 2000;
export const COVER_SLOP_PX = 24;

// The events the cover listens to and swallows. Pointer events drive the hold; the touch and mouse events
// that follow them (and the click a tap makes) are cancelled so nothing under the cover sees them.
export const COVER_EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend',
  'touchcancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'] as const;

// The parts of the event used here (a test passes plain objects).
export interface CoverEvent {
  type: string;
  pointerId?: number;
  clientX?: number;
  clientY?: number;
  preventDefault?(): void;
  stopPropagation?(): void;
}
interface CoverElement {
  hidden: boolean;
  addEventListener(type: string, listener: (event: CoverEvent) => void, options?: AddEventListenerOptions): void;
}
export interface CoverTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}
export interface BlackCoverDeps {
  cover: CoverElement | null;          // #black-cover
  hint: { hidden: boolean } | null;    // #black-cover-hint
  timers: CoverTimers;
  keepFocus(): void;                   // gives the key focus back to the page (main.ts ensureKeyFocus)
  changed?(open: boolean): void;
}

export function createBlackCover(deps: BlackCoverDeps) {
  let open = false;
  let hold: { id: number; x: number; y: number; timer: unknown } | null = null;
  let hintTimer: unknown;
  const down = new Set<number>(); // pointers now on the cover

  function hideHint() {
    if (hintTimer !== undefined) { deps.timers.clearTimeout(hintTimer); hintTimer = undefined; }
    if (deps.hint) deps.hint.hidden = true;
  }
  function showHint() {
    if (!deps.hint) return;
    if (hintTimer !== undefined) deps.timers.clearTimeout(hintTimer);
    deps.hint.hidden = false;
    hintTimer = deps.timers.setTimeout(() => { hintTimer = undefined; if (deps.hint) deps.hint.hidden = true; }, COVER_HINT_MS);
  }
  function cancelHold() {
    if (hold) deps.timers.clearTimeout(hold.timer);
    hold = null;
  }

  function show() {
    if (open || !deps.cover) return;
    open = true;
    down.clear();
    cancelHold();
    deps.cover.hidden = false;
    showHint();
    deps.keepFocus(); // the button that opened it must not keep the DOM focus (Space or Enter would press it)
    deps.changed?.(true);
  }
  function close() {
    if (!open) return;
    open = false;
    cancelHold();
    down.clear();
    hideHint();
    if (deps.cover) deps.cover.hidden = true;
    deps.keepFocus();
    deps.changed?.(false);
  }

  function onEvent(event: CoverEvent) {
    // Cancelled before anything else: a touch on the cover must not scroll, zoom, click or move the focus.
    event.preventDefault?.();
    event.stopPropagation?.();
    if (!open) return;
    const id = event.pointerId ?? -1;
    const x = event.clientX ?? 0, y = event.clientY ?? 0;
    switch (event.type) {
      case 'pointerdown':
        down.add(id);
        showHint();
        cancelHold();
        // One finger only: a second finger, or a palm's extra contacts, is not the gesture.
        if (down.size === 1) hold = { id, x, y, timer: deps.timers.setTimeout(() => { hold = null; close(); }, COVER_HOLD_MS) };
        break;
      case 'pointermove':
        if (hold && hold.id === id && Math.hypot(x - hold.x, y - hold.y) > COVER_SLOP_PX) cancelHold();
        break;
      case 'pointerup':
      case 'pointercancel':
        down.delete(id);
        if (hold && hold.id === id) cancelHold();
        break;
      default:
        break;
    }
  }

  function start() {
    // passive: false, so preventDefault on touchstart and touchmove does stop the page from scrolling.
    for (const type of COVER_EVENTS) deps.cover?.addEventListener(type, onEvent, { passive: false });
  }

  return { start, show, close, isOpen: () => open };
}
