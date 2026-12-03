// 'On your glasses' strip on the module page (Eugene, 2026-12-01): the glasses' screen, live, as see-through green
// over a scene, as in the style lab. The copy comes from glasses-mirror.ts; this module owns the strip,
// its Settings card (on/off and the scene) and the redraw pace.
import { drawMirror, isBlank, isExact, type MirrorState } from './glasses-mirror';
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
  load(key: string): Promise<string>;
  save(key: string, value: string): Promise<unknown>;
  sceneUrl(scene: Scene): string | undefined;
  label(key: 'glassesExact' | 'glassesApprox' | 'glassesStripAlt'): string;
  doc?: Pick<Document, 'getElementById' | 'querySelectorAll'>;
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
    if (turnPage) {
      for (const id of ['glasses-canvas', 'glasses-settings-canvas']) {
        const canvas = byId(id);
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
