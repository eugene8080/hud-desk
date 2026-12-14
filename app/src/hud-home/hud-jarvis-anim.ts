// Single-quadrant Jarvis activation animator & scheduler for normal Vector Ledger (2026-12-14).
//
// Why: Vector Ledger's Jarvis sits inside the last two rows of the bottom-left MSG list (fine-2, x=0..288, y=144..288).
// Physical G2 display tests on beta 1.0.337 measured ~145–150 ms (~6.7–6.9 fps) per 288×144 quadrant, with one
// SDK write in flight at a time. This scheduler:
//   - repaints ONLY fine-2 during Jarvis activation (~5 frames, closed -> open),
//   - paces frames by the acknowledgement rate (default 145 ms target), dropping stale intermediate frames
//     when BLE lags while ALWAYS landing the final frame,
//   - immediately supersedes an in-flight animation on newer Jarvis input (live/final words, close, cancel),
//   - defers and coalesces (latest-wins) non-Jarvis HUD repaints across all quadrants while Jarvis is animating,
//     flushing the deferred repaint automatically as soon as the final Jarvis frame lands.
import { VECTOR_LEDGER_JARVIS_FRAME_MS } from './styles/jarvis-panel';

export type HudJarvisAnimatorDeps = {
  // Send a single 288×144 pixel array to the target quadrant (fine-2 for Vector Ledger). Returns true when accepted.
  sendTile: (tile: number[]) => Promise<boolean>;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  frameMs?: number;
  onError?: (err: unknown) => void;
};

export type HudJarvisAnimatorStats = {
  readonly sent: number;
  readonly droppedFrames: number;
  readonly inFlight: boolean;
  readonly animating: boolean;
  readonly hasDeferredHudRepaint: boolean;
};

function samePixels(a: readonly number[] | undefined, b: readonly number[]): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function createHudJarvisAnimator(deps: HudJarvisAnimatorDeps) {
  const now = deps.now ?? Date.now;
  const setT = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearT = deps.clearTimer ?? (id => clearTimeout(id));
  const defaultFrameMs = deps.frameMs ?? VECTOR_LEDGER_JARVIS_FRAME_MS;

  type AnimState = {
    seq: number;
    frames: readonly number[][];
    nextIndex: number;
    frameMs: number;
    startedAt: number | null;
    timer: ReturnType<typeof setTimeout> | undefined;
  };

  let anim: AnimState | undefined;
  let animSeq = 0;
  let pendingImmediate: number[] | undefined;
  let lastAcked: number[] | undefined;
  let deferredHudRepaint: (() => void) | undefined;
  let inFlight = false;
  let sent = 0;
  let droppedFrames = 0;
  let idleResolvers: (() => void)[] = [];

  const isBusy = () => inFlight || !!anim || !!pendingImmediate;

  function clearAnimTimer() {
    if (anim?.timer !== undefined) {
      clearT(anim.timer);
      anim.timer = undefined;
    }
  }

  function stopAnim() {
    clearAnimTimer();
    animSeq++;
    anim = undefined;
  }

  function notifyAndDrainDeferred() {
    if (isBusy()) return;
    const deferred = deferredHudRepaint;
    deferredHudRepaint = undefined;
    if (deferred) {
      try { deferred(); } catch (err) { deps.onError?.(err); }
    }
    if (!isBusy()) {
      const list = idleResolvers;
      idleResolvers = [];
      for (const r of list) r();
    }
  }

  function pickNext(): { tile: number[]; kind: 'immediate' | 'anim'; animRef?: AnimState } | undefined {
    // Priority 1a: immediate Jarvis update (supersedes any animation)
    if (pendingImmediate) {
      const tile = pendingImmediate;
      pendingImmediate = undefined;
      if (samePixels(lastAcked, tile)) return pickNext();
      return { tile, kind: 'immediate' };
    }

    // Priority 1b: active Jarvis animation (only fine-2; other quadrants stay deferred)
    if (anim) {
      if (anim.timer !== undefined) return undefined;
      if (anim.startedAt === null) anim.startedAt = now();
      const idx = anim.nextIndex;
      if (idx >= anim.frames.length) {
        anim = undefined;
        return pickNext();
      }
      // Ack-paced catch-up: drop skipped intermediate frames if BLE lagged, ALWAYS landing the final frame.
      const elapsed = Math.max(0, now() - anim.startedAt);
      const dueIdx = Math.min(anim.frames.length - 1, Math.floor(elapsed / anim.frameMs));
      const chosen = Math.max(idx, dueIdx);
      if (chosen > idx) droppedFrames += chosen - idx;
      anim.nextIndex = chosen + 1;
      const tile = anim.frames[chosen];
      const isFinal = chosen === anim.frames.length - 1;
      if (samePixels(lastAcked, tile)) {
        if (isFinal) { anim = undefined; return pickNext(); }
        return pickNext();
      }
      return { tile, kind: 'anim', animRef: anim };
    }

    return undefined;
  }

  function pump() {
    if (inFlight) return;
    const next = pickNext();
    if (!next) { notifyAndDrainDeferred(); return; }

    inFlight = true;
    const writeStart = now();
    const activeSeq = next.animRef?.seq;
    void Promise.resolve(deps.sendTile(next.tile))
      .then(ok => {
        if (ok) {
          lastAcked = next.tile.slice();
          sent++;
        }
      })
      .catch(err => {
        deps.onError?.(err);
      })
      .finally(() => {
        inFlight = false;
        if (next.kind === 'anim' && anim && anim.seq === activeSeq) {
          if (anim.nextIndex >= anim.frames.length) {
            anim = undefined;
          } else {
            const elapsed = now() - (anim.startedAt ?? writeStart);
            const targetNext = anim.nextIndex * anim.frameMs;
            const waitMs = Math.max(0, targetNext - elapsed);
            if (waitMs > 0) {
              const seq = anim.seq;
              anim.timer = setT(() => {
                if (anim && anim.seq === seq) {
                  anim.timer = undefined;
                  pump();
                }
              }, waitMs);
              return;
            }
          }
        }
        pump();
      });
  }

  return {
    // Run a multi-frame single-quadrant opening/closing animation (supersedes any previous animation).
    animate(frames: readonly number[][], opts: { frameMs?: number } = {}) {
      stopAnim();
      pendingImmediate = undefined;
      if (!frames.length) { pump(); return; }
      const seq = ++animSeq;
      anim = {
        seq,
        frames: frames.slice(),
        nextIndex: 0,
        frameMs: Math.max(1, opts.frameMs ?? defaultFrameMs),
        startedAt: null,
        timer: undefined,
      };
      pump();
    },

    // Immediately supersede any in-progress animation and send a single quadrant frame (live/final words, close).
    sendImmediate(tile: number[]) {
      stopAnim();
      pendingImmediate = tile;
      pump();
    },

    // Called by non-Jarvis HUD repaints (clock, prices, lists, module rail).
    // Returns true when deferred (caller MUST NOT send any quadrant now); coalesces latest-wins until Jarvis ends.
    deferHudRepaint(fn: () => void): boolean {
      if (!isBusy()) return false;
      deferredHudRepaint = fn;
      return true;
    },

    // Seed last-known tile pixels after an external paintHud so identical Jarvis frames can be skipped.
    noteExternalTile(tile: readonly number[] | undefined) {
      lastAcked = tile ? tile.slice() : undefined;
    },

    // Cancel any running animation and clear queued/deferred state (on leaving the HUD or switching styles).
    cancel() {
      stopAnim();
      pendingImmediate = undefined;
      deferredHudRepaint = undefined;
      lastAcked = undefined;
      if (!inFlight) {
        const list = idleResolvers;
        idleResolvers = [];
        for (const r of list) r();
      }
    },

    isAnimating: () => !!anim,
    isBusy,

    stats(): HudJarvisAnimatorStats {
      return {
        sent,
        droppedFrames,
        inFlight,
        animating: !!anim,
        hasDeferredHudRepaint: !!deferredHudRepaint,
      };
    },

    flush(): Promise<void> {
      if (!isBusy()) return Promise.resolve();
      return new Promise(resolve => { idleResolvers.push(resolve); });
    },
  };
}

export type HudJarvisAnimator = ReturnType<typeof createHudJarvisAnimator>;
