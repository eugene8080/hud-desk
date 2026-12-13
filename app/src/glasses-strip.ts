// 'On your glasses' strip on the module page (Eugene, 2026-12-01): the glasses' screen, live, as see-through green
// over a scene, as in the style lab. The copy comes from glasses-mirror.ts; this module owns the strip,
// its Settings card (on/off and the scene) and the redraw pace.
import { drawMirror, isBlank, isExact, type MirrorState } from './glasses-mirror';
import { bindPreviewGestures, GLASSES_H, GLASSES_W, type GestureFeedback, type GestureTimers, type PreviewAnswer, type PreviewGesture, type SwipeDirection } from './preview-gestures';
import scenes from './scenes/scrims.json';

export const GLASSES_PREVIEW_KEY = 'phone-glasses-preview'; // 'off' hides the strip; anything else shows it
export const GLASSES_SCENE_KEY = 'phone-glasses-scene';
export { scenes };
export type Scene = keyof typeof scenes;
export const parseScene = (value: unknown): Scene =>
  typeof value === 'string' && Object.hasOwn(scenes, value) ? value as Scene : 'office';
// The glasses change their page often (a spinner turns once a second): the phone redraws at most this often.
export const STRIP_REDRAW_MS = 300;

type StripDeps = {
  state: MirrorState;
  turnPage?(step: -1 | 1): boolean | Promise<boolean>;
  // The preview as the ring (2026-12-10, preview-gestures.ts): every gesture on the module page's preview goes here
  // (main.ts previewGesture). Without it the preview keeps the page-turn swipe only.
  gesture?(gesture: PreviewGesture): PreviewAnswer | Promise<PreviewAnswer>;
  // The gesture clock (the double-tap wait, the hold): main.ts's own timers, which a test replaces.
  gestureTimers?: GestureTimers;
  report?(error: unknown): void;
  load(key: string): Promise<string>;
  save(key: string, value: string): Promise<unknown>;
  sceneUrl(scene: Scene): string | undefined;
  label(key: 'glassesExact' | 'glassesApprox' | 'glassesStripAlt'): string;
  doc?: Pick<Document, 'getElementById' | 'querySelectorAll'> & Partial<Pick<Document, 'createElement'>>;
  timers?: { setTimeout(fn: () => void, ms: number): unknown };
};

function bindSwipe(canvas: HTMLElement, turnPage: (step: -1 | 1) => boolean | Promise<boolean>) {
  let drag: { id: number; x: number; y: number; at: number; horizontal: boolean } | undefined;
  let flash: Animation | undefined;
  canvas.addEventListener('pointerdown', ev => {
    if (!ev.isPrimary || ev.button !== 0 || ev.pointerType === 'mouse') return;
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, at: ev.timeStamp, horizontal: false };
  });
  canvas.addEventListener('pointermove', ev => {
    if (!drag || drag.id !== ev.pointerId || drag.horizontal) return;
    const dx = Math.abs(ev.clientX - drag.x), dy = Math.abs(ev.clientY - drag.y);
    if (Math.max(dx, dy) < 8) return;
    // Lock the first deliberate movement, leaving vertical panning to the WebView.
    if (dy >= dx) { drag = undefined; return; }
    drag.horizontal = true;
    canvas.setPointerCapture?.(ev.pointerId);
  });
  const release = (ev: PointerEvent) => {
    if (drag?.id !== ev.pointerId) return;
    const ended = drag;
    drag = undefined;
    return ended;
  };
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('pointerup', async ev => {
    const ended = release(ev);
    if (!ended?.horizontal) return;
    const dx = ev.clientX - ended.x;
    const distance = Math.abs(dx);
    if (distance < 40 && (distance < 24 || distance / Math.max(1, ev.timeStamp - ended.at) < 0.6)) return;
    const step = dx < 0 ? 1 : -1;
    if (!await turnPage(step)) return;
    const cue = canvas.nextElementSibling;
    if (!cue) return;
    flash?.cancel();
    cue.textContent = step > 0 ? '←' : '→';
    flash = cue.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], 420);
  });
}

// The arrow a swipe shows in the cue circle: the way the page or the cursor went.
const ARROWS: Record<SwipeDirection, string> = { left: '←', right: '→', up: '↑', down: '↓' };
// Touch feedback over the preview (2026-12-10): a ripple where a tap or a double-tap landed, a ring that stays while
// a hold lasts, a flash over the row a tap chose, and the swipe arrow in the cue circle (1.0.170's cue). Drawn in the
// .lens-touch layer, which takes no touches; a page without it (or without Web Animations) shows the arrow only.
function touchFeedback(canvas: HTMLElement, layer: HTMLElement | null, doc: StripDeps['doc']): GestureFeedback {
  let flash: Animation | undefined;
  let held: HTMLElement | undefined;
  const percent = (value: number, of: number) => `${(100 * value / of).toFixed(2)}%`;
  const make = (className: string) => {
    if (!layer || typeof doc?.createElement !== 'function') return null;
    const element = doc.createElement('span');
    element.className = className;
    layer.append(element);
    return element;
  };
  // Fades out, then leaves the page. Without Web Animations the element goes at once.
  const fade = (element: HTMLElement, frames: Keyframe[], ms: number) => {
    const animation = typeof element.animate === 'function' ? element.animate(frames, { duration: ms, easing: 'ease-out' }) : undefined;
    if (animation) animation.onfinish = () => element.remove();
    else element.remove();
  };
  const spot = (className: string, at: { x: number; y: number }) => {
    const element = make(className);
    if (!element) return null;
    element.style.left = percent(at.x, GLASSES_W);
    element.style.top = percent(at.y, GLASSES_H);
    return element;
  };
  return {
    touch(kind, at) {
      if (kind === 'hold') {
        held?.remove();
        held = spot('lens-ripple held', at) ?? undefined;
        return;
      }
      const ripple = spot(kind === 'double' ? 'lens-ripple double' : 'lens-ripple', at);
      if (ripple) fade(ripple, [{ opacity: 1, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(1.4)' }], kind === 'double' ? 420 : 320);
    },
    release() {
      const ring = held;
      held = undefined;
      if (ring) fade(ring, [{ opacity: 1 }, { opacity: 0 }], 200);
    },
    row(row) {
      const band = make('lens-row');
      if (!band) return;
      band.style.top = percent(row.top, GLASSES_H);
      band.style.height = percent(row.height, GLASSES_H);
      fade(band, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 450);
    },
    swipe(direction) {
      const cue = canvas.nextElementSibling;
      if (!cue) return;
      flash?.cancel();
      cue.textContent = ARROWS[direction];
      flash = cue.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], 420);
    },
  };
}

export function createGlassesStrip(deps: StripDeps) {
  const doc = deps.doc ?? (typeof document === 'undefined' ? undefined : document);
  const timers = deps.timers ?? { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) };
  let on = true;
  let scene: Scene = 'office';
  let pending = false;
  const drawn = new WeakMap<HTMLCanvasElement, number>();
  const byId = (id: string) => doc?.getElementById?.(id) ?? null;

  function drawCanvas(id: string) {
    const canvas = byId(id) as HTMLCanvasElement | null;
    if (!canvas || drawn.get(canvas) === deps.state.version) return;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;
    drawMirror(ctx, deps.state, '"HD Mono", ui-monospace, monospace');
    drawn.set(canvas, deps.state.version);
  }

  function draw() {
    pending = false;
    const blank = isBlank(deps.state);
    const settings = byId('glasses-settings-lens');
    settings?.classList.toggle('scene-sample', blank);
    byId('glasses-settings-canvas')?.setAttribute('aria-hidden', String(blank));
    drawCanvas('glasses-settings-canvas');
    if (!on) return;
    const kind = byId('glasses-strip-kind');
    if (kind) kind.textContent = blank ? '' : deps.label(isExact(deps.state) ? 'glassesExact' : 'glassesApprox');
    drawCanvas('glasses-canvas');
  }

  // Every recorded glasses change: one redraw within STRIP_REDRAW_MS, however many changes came.
  function changed() {
    if (pending || (!on && !byId('glasses-settings-canvas'))) return;
    pending = true;
    timers.setTimeout(draw, STRIP_REDRAW_MS);
  }

  function paintScene(element: HTMLElement, value: Scene) {
    const url = deps.sceneUrl(value);
    element.style.setProperty('--scene-image', url ? `url("${url}")` : '');
    element.style.setProperty('--scrim', String(scenes[value].scrim));
  }

  function render() {
    const strip = byId('glasses-strip');
    if (strip) {
      strip.hidden = !on;
      if (strip.dataset) strip.dataset.scene = scene;
      paintScene(strip, scene);
    }
    const settings = byId('glasses-settings-lens');
    if (settings) {
      settings.dataset.scene = scene;
      paintScene(settings, scene);
    }
    for (const id of ['glasses-canvas', 'glasses-settings-canvas']) {
      byId(id)?.setAttribute?.('aria-label', deps.label('glassesStripAlt'));
    }
    const toggle = byId('glasses-preview-on') as HTMLInputElement | null;
    if (toggle) toggle.checked = on;
    doc?.querySelectorAll?.<HTMLButtonElement>('#glasses-scene [data-scene]')?.forEach(button => {
      const value = parseScene(button.dataset.scene);
      const chosen = value === scene;
      paintScene(button, value);
      button.classList.toggle('on', chosen);
      button.setAttribute('aria-pressed', String(chosen));
    });
    if (!pending) draw();
  }

  async function setOn(value: boolean) {
    on = value;
    render();
    await deps.save(GLASSES_PREVIEW_KEY, value ? 'on' : 'off');
  }
  async function setScene(value: Scene) {
    scene = value;
    render();
    await deps.save(GLASSES_SCENE_KEY, value);
  }

  async function load() {
    const [preview, savedScene] = await Promise.all([deps.load(GLASSES_PREVIEW_KEY), deps.load(GLASSES_SCENE_KEY)]);
    on = preview !== 'off';
    scene = parseScene(savedScene);
    render();
  }

  async function start() {
    const turnPage = deps.turnPage;
    const gesture = deps.gesture;
    // Both the module page's preview and Settings > Glasses preview take the ring's gestures (tap, double-tap, hold,
    // swipes) through the same bindPreviewGestures handler and touch feedback.
    const previews: readonly [string, string][] = [
      ['glasses-canvas', 'glasses-touch'],
      ['glasses-settings-canvas', 'glasses-settings-touch'],
    ];
    if (gesture) {
      const gestureTimers = deps.gestureTimers ?? {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>),
      };
      for (const [canvasId, touchId] of previews) {
        const canvas = byId(canvasId);
        if (!canvas) continue;
        bindPreviewGestures(canvas, {
          handle: gesture,
          timers: gestureTimers,
          feedback: touchFeedback(canvas, byId(touchId), doc),
          report: deps.report,
        });
      }
    } else if (turnPage) {
      for (const [canvasId] of previews) {
        const canvas = byId(canvasId);
        if (canvas) bindSwipe(canvas, step => !isBlank(deps.state) && turnPage(step));
      }
    }
    byId('glasses-preview-on')?.addEventListener?.('change', event => {
      void setOn((event.target as HTMLInputElement).checked);
    });
    doc?.querySelectorAll?.<HTMLButtonElement>('#glasses-scene [data-scene]')?.forEach(button => {
      button.addEventListener('click', () => { void setScene(parseScene(button.dataset.scene)); });
    });
    await load();
  }

  return { start, load, changed, render, on: () => on, scene: () => scene, setOn, setScene };
}
