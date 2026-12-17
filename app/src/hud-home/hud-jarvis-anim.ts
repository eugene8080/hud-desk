// Single-quadrant Jarvis animator & scheduler for normal Vector Ledger (2026-12-14).
//
// Why: Vector Ledger's Jarvis sits inside the last two rows of the bottom-left MSG list (fine-2, x=0..288, y=144..288).
// Physical G2 display tests on beta 1.0.337 measured ~145–150 ms (~6.7–6.9 fps) per 288×144 quadrant, with one
// SDK write in flight at a time. This scheduler:
//   - repaints ONLY fine-2 during Jarvis activation (~5 frames, closed -> open) and during continuous spinning
//     (e.g. Vector Ledger's 3D Frosted Iris),
//   - paces frames by the acknowledgement rate (default 145 ms target), dropping stale intermediate frames
//     when BLE lags while ALWAYS landing the final frame of a finite sequence,
//   - immediately supersedes an in-flight finite animation on newer Jarvis input (live/final words, close, cancel),
//   - defers and coalesces (latest-wins) non-Jarvis HUD repaints during short finite transitions,
//   - fairly interleaves queued non-Jarvis quadrant writes (clock, list, prices, rail) 1-for-1 between continuous
//     loop frames (~150 ms pause per quadrant) so other quadrants never starve while keeping strictly 1 write in flight.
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
  readonly looping: boolean;
  readonly interleavedSent: number;
  readonly pendingInterleaved: number;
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

  type FrameSource = readonly number[][] | { readonly length: number; at(index: number): number[] };

  type AnimState = {
    seq: number;
    length: number;
    frameAt: (index: number) => number[];
    nextIndex: number;
    frameMs: number;
    startedAt: number | null;
    timer: ReturnType<typeof setTimeout> | undefined;
    onComplete?: () => void;
    // The frame index the glasses now show: called when its write is acknowledged (or when the frame is identical to
    // the one already shown). A sound kept in step with the animation uses this, not the nominal frame clock, because
    // the G2 shows frames later than the clock when writes are slow (power-level-sound.ts, 2026-12-16).
    onShown?: (index: number) => void;
  };

  type LoopState = {
    seq: number;
    nextFrame: () => number[] | null | undefined;
    frameMs: number;
    timer: ReturnType<typeof setTimeout> | undefined;
  };

  type InterleavedItem = {
    key: string;
    run: () => Promise<void> | void;
  };

  let anim: AnimState | undefined;
  let animSeq = 0;
  let loop: LoopState | undefined;
  let loopSeq = 0;
  let pendingImmediate: number[] | undefined;
  let lastAcked: number[] | undefined;
  let deferredHudRepaint: (() => void) | undefined;
  const interleavedQueue: InterleavedItem[] = [];
  let interleavedInFlight: string | undefined;
  let lastTurnWasInterleaved = false;
  let inFlight = false;
  let pumping = false;
  let sent = 0;
  let interleavedSent = 0;
  let droppedFrames = 0;
  let idleResolvers: (() => void)[] = [];

  const isBusy = () => inFlight || !!anim || !!pendingImmediate;

  function shown(state: AnimState, index: number) {
    if (state.onShown) try { state.onShown(index); } catch (err) { deps.onError?.(err); }
  }

  function clearAnimTimer() {
    if (anim?.timer !== undefined) {
      clearT(anim.timer);
      anim.timer = undefined;
    }
  }

  function clearLoopTimer() {
    if (loop?.timer !== undefined) {
      clearT(loop.timer);
      loop.timer = undefined;
    }
  }

  function stopAnim() {
    clearAnimTimer();
    animSeq++;
    anim = undefined;
  }

  function stopLoopInternal() {
    clearLoopTimer();
    loopSeq++;
    loop = undefined;
  }

  function scheduleLoop(ms: number) {
    if (!loop) return;
    clearLoopTimer();
    const seq = loop.seq;
    loop.timer = setT(() => {
      if (loop && loop.seq === seq) {
        loop.timer = undefined;
        pump();
      }
    }, Math.max(0, ms));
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

  type NextWork =
    | { kind: 'immediate'; tile: number[] }
    | { kind: 'anim'; tile: number[]; animRef: AnimState; index: number }
    | { kind: 'interleaved'; item: InterleavedItem }
    | { kind: 'loop'; tile: number[]; loopRef: LoopState };

  function pickNext(): NextWork | undefined {
    // Priority 1a: immediate Jarvis update (supersedes any finite animation)
    if (pendingImmediate) {
      const tile = pendingImmediate;
      pendingImmediate = undefined;
      if (samePixels(lastAcked, tile)) return pickNext();
      return { kind: 'immediate', tile };
    }

    // Priority 1b: active finite Jarvis transition (only target tile; other tiles stay deferred)
    if (anim) {
      if (anim.timer !== undefined) return undefined;
      if (anim.startedAt === null) anim.startedAt = now();
      const idx = anim.nextIndex;
      if (idx >= anim.length) {
        const done = anim.onComplete;
        anim = undefined;
        if (done) try { done(); } catch (err) { deps.onError?.(err); }
        return pickNext();
      }
      // Ack-paced catch-up: drop skipped intermediate frames if BLE lagged, ALWAYS landing the final frame.
      const elapsed = Math.max(0, now() - anim.startedAt);
      const dueIdx = Math.min(anim.length - 1, Math.floor(elapsed / anim.frameMs));
      const chosen = Math.max(idx, dueIdx);
      if (chosen > idx) droppedFrames += chosen - idx;
      anim.nextIndex = chosen + 1;
      const tile = anim.frameAt(chosen);
      const isFinal = chosen === anim.length - 1;
      if (samePixels(lastAcked, tile)) {
        shown(anim, chosen);
        if (isFinal) {
          const done = anim.onComplete;
          anim = undefined;
          if (done) try { done(); } catch (err) { deps.onError?.(err); }
          return pickNext();
        }
        return pickNext();
      }
      return { kind: 'anim', tile, animRef: anim, index: chosen };
    }

    // Priority 2: fair 1-for-1 interleaving between queued non-Jarvis quadrant writes and continuous loop.
    // A queued non-Jarvis write runs whenever the loop is absent, waiting on its timer, or just took the last turn.
    const loopReady = !!loop && loop.timer === undefined;
    if (interleavedQueue.length > 0 && (!loopReady || !lastTurnWasInterleaved)) {
      const item = interleavedQueue.shift()!;
      return { kind: 'interleaved', item };
    }

    // Priority 3: continuous spinning loop frame (yields every other turn if non-Jarvis writes are queued).
    if (loopReady && loop) {
      const activeLoop = loop;
      const tile = activeLoop.nextFrame();
      if (!tile) {
        if (loop === activeLoop) stopLoopInternal();
        return pickNext();
      }
      if (samePixels(lastAcked, tile)) {
        lastTurnWasInterleaved = false;
        scheduleLoop(activeLoop.frameMs);
        if (interleavedQueue.length > 0) return pickNext();
        return undefined;
      }
      return { kind: 'loop', tile, loopRef: activeLoop };
    }

    return undefined;
  }

  function pump() {
    if (inFlight || pumping) return;
    pumping = true;
    let next: NextWork | undefined;
    try {
      next = pickNext();
    } finally {
      pumping = false;
    }
    if (!next) { notifyAndDrainDeferred(); return; }

    inFlight = true;
    const writeStart = now();

    if (next.kind === 'interleaved') {
      interleavedInFlight = next.item.key;
      lastTurnWasInterleaved = true;
      void Promise.resolve()
        .then(() => next.item.run())
        .then(() => { interleavedSent++; })
        .catch(err => { deps.onError?.(err); })
        .finally(() => {
          interleavedInFlight = undefined;
          inFlight = false;
          if (pendingImmediate || anim) {
            pump();
            return;
          }
          if (loop) {
            // Interleaved write just finished; hand the next turn back to the iris cleanly via timer.
            scheduleLoop(0);
            return;
          }
          pump();
        });
      return;
    }

    if (next.kind === 'loop') {
      lastTurnWasInterleaved = false;
      const activeLoopSeq = next.loopRef.seq;
      void Promise.resolve(deps.sendTile(next.tile))
        .then(ok => {
          if (ok) {
            lastAcked = next.tile.slice();
            sent++;
          }
        })
        .catch(err => { deps.onError?.(err); })
        .finally(() => {
          inFlight = false;
          if (pendingImmediate || anim || interleavedQueue.length > 0) {
            pump();
            return;
          }
          if (loop && loop.seq === activeLoopSeq) {
            const elapsed = Math.max(0, now() - writeStart);
            const waitMs = Math.max(0, loop.frameMs - elapsed);
            scheduleLoop(waitMs);
            return;
          }
          pump();
        });
      return;
    }

    const activeSeq = next.kind === 'anim' ? next.animRef.seq : undefined;
    void Promise.resolve(deps.sendTile(next.tile))
      .then(ok => {
        if (ok) {
          lastAcked = next.tile.slice();
          sent++;
          if (next.kind === 'anim' && anim && anim.seq === activeSeq) shown(anim, next.index);
        }
      })
      .catch(err => {
        deps.onError?.(err);
      })
      .finally(() => {
        inFlight = false;
        if (next.kind === 'anim' && anim && anim.seq === activeSeq) {
          if (anim.nextIndex >= anim.length) {
            const done = anim.onComplete;
            anim = undefined;
            if (done) try { done(); } catch (err) { deps.onError?.(err); }
          } else {
            const elapsed = now() - (anim.startedAt ?? writeStart);
            const targetNext = anim.nextIndex * anim.frameMs;
            const waitMs = Math.min(anim.frameMs, Math.max(0, targetNext - elapsed));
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
        // If finite transition just completed and a continuous loop is waiting with no timer,
        // pace the first loop tick through setTimer so ack-paced hosts and tests settle cleanly.
        if (!pendingImmediate && !anim && loop && loop.timer === undefined && interleavedQueue.length === 0) {
          const elapsed = Math.max(0, now() - writeStart);
          scheduleLoop(Math.max(0, loop.frameMs - elapsed));
          notifyAndDrainDeferred();
          return;
        }
        pump();
      });
  }

  return {
    // Run a multi-frame single-quadrant animation (supersedes any previous finite animation).
    // Accepts either a pre-rendered array or a lazy frame source so skipped frames incur zero render cost.
    animate(frames: FrameSource, opts: { frameMs?: number; onComplete?: () => void; onShown?: (index: number) => void } = {}) {
      stopAnim();
      pendingImmediate = undefined;
      if (!frames.length) {
        opts.onComplete?.();
        pump();
        return;
      }
      const seq = ++animSeq;
      const isArray = Array.isArray(frames);
      const copy = isArray ? (frames as readonly number[][]).slice() : undefined;
      anim = {
        seq,
        length: frames.length,
        frameAt: copy ? (i => copy[i]) : (i => (frames as { at(index: number): number[] }).at(i)),
        nextIndex: 0,
        frameMs: Math.max(1, opts.frameMs ?? defaultFrameMs),
        startedAt: null,
        timer: undefined,
        onComplete: opts.onComplete,
        onShown: opts.onShown,
      };
      pump();
    },

    // Immediately supersede any in-progress finite animation and send a single quadrant frame (live/final words, close).
    sendImmediate(tile: number[]) {
      stopAnim();
      pendingImmediate = tile;
      pump();
    },

    // Start (or replace) a continuous ack-paced single-quadrant animation loop (e.g. spinning Frosted Iris).
    // Yields 1-for-1 to queued non-Jarvis quadrant writes via queueInterleaved so other quadrants never starve.
    startLoop(
      nextFrame: () => number[] | null | undefined,
      opts: { frameMs?: number; initialDelayMs?: number } = {},
    ) {
      stopLoopInternal();
      const seq = ++loopSeq;
      const frameMs = Math.max(1, opts.frameMs ?? defaultFrameMs);
      loop = { seq, nextFrame, frameMs, timer: undefined };
      const initialDelay = opts.initialDelayMs ?? 0;
      if (initialDelay > 0) {
        scheduleLoop(initialDelay);
      } else {
        pump();
      }
    },

    // Stop the continuous animation loop without cancelling an in-flight write.
    stopLoop() {
      stopLoopInternal();
      if (!inFlight) pump();
    },

    // Queue a non-Jarvis quadrant write (coalesced latest-wins by key) to interleave fairly between loop frames.
    queueInterleaved(key: string, run: () => Promise<void> | void) {
      const existing = interleavedQueue.find(item => item.key === key);
      if (existing) {
        existing.run = run;
      } else {
        interleavedQueue.push({ key, run });
      }
      if (!inFlight && !anim && !pendingImmediate) {
        pump();
      }
    },

    hasInterleaved(key: string) {
      return interleavedInFlight === key || interleavedQueue.some(item => item.key === key);
    },

    // Called by non-Jarvis HUD repaints (clock, prices, lists, module rail) during short finite animations.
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

    // Cancel any running animation, continuous loop, and clear queued/deferred state (leaving HUD / switching styles).
    cancel() {
      stopAnim();
      stopLoopInternal();
      pendingImmediate = undefined;
      deferredHudRepaint = undefined;
      interleavedQueue.length = 0;
      lastTurnWasInterleaved = false;
      lastAcked = undefined;
      if (!inFlight) {
        const list = idleResolvers;
        idleResolvers = [];
        for (const r of list) r();
      }
    },

    isAnimating: () => !!anim,
    isLooping: () => !!loop,
    isBusy,

    stats(): HudJarvisAnimatorStats {
      return {
        sent,
        droppedFrames,
        inFlight,
        animating: !!anim,
        looping: !!loop,
        interleavedSent,
        pendingInterleaved: interleavedQueue.length,
        hasDeferredHudRepaint: !!deferredHudRepaint,
      };
    },

    flush(): Promise<void> {
      if (!isBusy() && interleavedQueue.length === 0) return Promise.resolve();
      return new Promise(resolve => { idleResolvers.push(resolve); });
    },
  };
}

export type HudJarvisAnimator = ReturnType<typeof createHudJarvisAnimator>;
