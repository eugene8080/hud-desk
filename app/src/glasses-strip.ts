// 'On your glasses' strip on the module page (Eugene, 2026-12-01): the glasses' screen, live, as see-through green
// over a scene, as in the style lab. The copy comes from glasses-mirror.ts; this module owns the strip,
// its Settings card (on/off and the scene) and the redraw pace.
import { drawMirror, isBlank, isExact, type MirrorState } from './glasses-mirror';

export const GLASSES_PREVIEW_KEY = 'phone-glasses-preview'; // 'off' hides the strip; anything else shows it
export const GLASSES_SCENE_KEY = 'phone-glasses-scene';
export const SCENES = ['office', 'cafe', 'street', 'plain'] as const;
export type Scene = typeof SCENES[number];
// The dark tint over each painting: the least that keeps the green text at 4.5:1 on its brightest 5 %
// (measured in the style lab: office 0.594, cafe 0.540, street 0.512).
export const SCENE_SCRIM: Record<Scene, number> = { office: 0.6, cafe: 0.55, street: 0.52, plain: 0 };
export const parseScene = (value: unknown): Scene => SCENES.includes(value as Scene) ? value as Scene : 'office';
// The glasses change their page often (a spinner turns once a second): the phone redraws at most this often.
export const STRIP_REDRAW_MS = 300;

type StripDeps = {
  state: MirrorState;
  load(key: string): Promise<string>;
  save(key: string, value: string): Promise<unknown>;
  label(key: 'glassesExact' | 'glassesApprox' | 'glassesStripAlt'): string;
  doc?: Pick<Document, 'getElementById' | 'querySelectorAll'>;
  timers?: { setTimeout(fn: () => void, ms: number): unknown };
};

export function createGlassesStrip(deps: StripDeps) {
  const doc = deps.doc ?? (typeof document === 'undefined' ? undefined : document);
  const timers = deps.timers ?? { setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) };
  let on = true;
  let scene: Scene = 'office';
  let pending = false;
  let drawn = -1;
  const byId = (id: string) => doc?.getElementById?.(id) ?? null;

  function draw() {
    pending = false;
    const strip = byId('glasses-strip');
    const canvas = byId('glasses-canvas') as HTMLCanvasElement | null;
    const kind = byId('glasses-strip-kind');
    if (!on || !strip || !canvas || typeof canvas.getContext !== 'function') return;
    if (kind) kind.textContent = isBlank(deps.state) ? '' : deps.label(isExact(deps.state) ? 'glassesExact' : 'glassesApprox');
    if (drawn === deps.state.version) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawMirror(ctx, deps.state, '"HD Mono", ui-monospace, monospace');
    drawn = deps.state.version;
  }

  // Every recorded glasses change: one redraw within STRIP_REDRAW_MS, however many changes came.
  function changed() {
    if (!on || pending) return;
    pending = true;
    timers.setTimeout(draw, STRIP_REDRAW_MS);
  }

  function render() {
    const strip = byId('glasses-strip');
    if (strip) {
      strip.hidden = !on;
      if (strip.dataset) strip.dataset.scene = scene;
      strip.style?.setProperty?.('--scrim', String(SCENE_SCRIM[scene]));
    }
    const canvas = byId('glasses-canvas');
    canvas?.setAttribute?.('aria-label', deps.label('glassesStripAlt'));
    const toggle = byId('glasses-preview-on') as HTMLInputElement | null;
    if (toggle) toggle.checked = on;
    doc?.querySelectorAll?.<HTMLButtonElement>('#glasses-scene [data-scene]')?.forEach(button => {
      const chosen = button.dataset.scene === scene;
      button.classList.toggle('on', chosen);
      button.setAttribute('aria-pressed', String(chosen));
    });
    if (on) { drawn = -1; draw(); }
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
