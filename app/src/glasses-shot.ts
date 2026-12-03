// 'Share what my glasses see' (Eugene, 2026-12-01, TODOS.md 'Sharing, chosen by Eugene'): a PNG of the
// glasses' screen as see-through green over one of the 'On your glasses' strip's scenes, with a small
// HUD Desk mark in the bottom-right corner. Built from the same copy and drawing as the strip
// (glasses-mirror.ts drawMirror): pixel fonts, the status icon and pictures exactly as the glasses got
// them; native text in a similar monospace font (approximate). The picture does not say which: it is a
// picture to share, and the Settings note about the strip says it already.
//
// The screen is 576 x 288; the picture doubles it (1152 x 576) with nearest-neighbour scaling, so every
// glasses pixel is a sharp 2 x 2 block, over the scene drawn at full resolution.
import { drawMirror, SCREEN_H, SCREEN_W, type MirrorState } from './glasses-mirror';
import { scenes, type Scene } from './glasses-strip';

export const SHOT_SCALE = 2;
export const SHOT_W = SCREEN_W * SHOT_SCALE;
export const SHOT_H = SCREEN_H * SHOT_SCALE;
export const MARK_TEXT = 'HUD Desk';
// The app icon's prompt, drawn in the Lens green before the name.
export const MARK_ICON = '[>_]';
export const MARK_FONT_PX = 22;
export const MARK_MARGIN = 16;
const MARK_PAD_X = 12;
const MARK_HEIGHT = 40;
const MARK_GAP = 8;
const LENS_GREEN = '#5fd38d';
// The strip's glow (CSS drop-shadow(0 0 1.5px rgba(0, 255, 0, .45)) at 1x), doubled with the picture.
const GLOW = 'rgba(0, 255, 0, 0.45)';
const GLOW_BLUR = 3;

type Ctx2d = Pick<CanvasRenderingContext2D, 'clearRect' | 'createImageData' | 'putImageData' | 'save' | 'restore' | 'beginPath' | 'rect' | 'clip' |
  'fillText' | 'measureText' | 'strokeRect' | 'fillRect' | 'drawImage' | 'createRadialGradient' | 'moveTo' | 'arcTo' | 'closePath' | 'fill'> & {
  font: string; fillStyle: string | CanvasGradient | CanvasPattern; strokeStyle: string | CanvasGradient | CanvasPattern; lineWidth: number;
  textBaseline: CanvasTextBaseline; imageSmoothingEnabled: boolean; shadowColor: string; shadowBlur: number };
export type ShotCanvas = { width: number; height: number; getContext(kind: '2d'): unknown;
  toBlob?(callback: (blob: Blob | null) => void, type?: string): void; toDataURL?(type?: string): string };
// makeCanvas: a canvas of that size (the page's document, or a test's canvas library); scene: the scene's
// picture, or null when it cannot be loaded (then the Dark scene's gradient is drawn); font: the
// monospace face for native text and the mark.
export type ShotDeps = {
  makeCanvas(width: number, height: number): ShotCanvas;
  scene(scene: Scene): Promise<CanvasImageSource | null>;
  font: string;
};

// The mark's box: right and bottom MARK_MARGIN in from the corner; its width from the measured words.
export function markBox(measure: (text: string) => number) {
  const width = Math.ceil(MARK_PAD_X + measure(MARK_ICON) + MARK_GAP + measure(MARK_TEXT) + MARK_PAD_X);
  return { x: SHOT_W - MARK_MARGIN - width, y: SHOT_H - MARK_MARGIN - MARK_HEIGHT, w: width, h: MARK_HEIGHT };
}

function roundRect(ctx: Ctx2d, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The Dark scene: the strip's CSS radial-gradient(ellipse at 30% 25%, #2b3036, #111316 70%).
function darkScene(ctx: Ctx2d) {
  const cx = SHOT_W * 0.3, cy = SHOT_H * 0.25;
  const far = Math.hypot(Math.max(cx, SHOT_W - cx), Math.max(cy, SHOT_H - cy));
  const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, far * 0.7);
  gradient.addColorStop(0, '#2b3036');
  gradient.addColorStop(1, '#111316');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SHOT_W, SHOT_H);
}

// A scene picture over the whole frame, as CSS background-size: cover.
function coverScene(ctx: Ctx2d, image: CanvasImageSource) {
  const size = image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number };
  const w = size.naturalWidth || size.width || SHOT_W, h = size.naturalHeight || size.height || SHOT_H;
  const scale = Math.max(SHOT_W / w, SHOT_H / h);
  const dw = w * scale, dh = h * scale;
  ctx.fillStyle = '#15171a';
  ctx.fillRect(0, 0, SHOT_W, SHOT_H);
  ctx.drawImage(image, (SHOT_W - dw) / 2, (SHOT_H - dh) / 2, dw, dh);
}

export function drawMark(ctx: Ctx2d, font: string) {
  ctx.save();
  ctx.font = `600 ${MARK_FONT_PX}px ${font}`;
  ctx.textBaseline = 'middle';
  const box = markBox(text => ctx.measureText(text).width);
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.fill();
  const y = box.y + box.h / 2;
  ctx.fillStyle = LENS_GREEN;
  ctx.fillText(MARK_ICON, box.x + MARK_PAD_X, y);
  ctx.fillStyle = '#f2f2f2';
  ctx.fillText(MARK_TEXT, box.x + MARK_PAD_X + ctx.measureText(MARK_ICON).width + MARK_GAP, y);
  ctx.restore();
  return box;
}

// The picture on a canvas of SHOT_W x SHOT_H.
export async function drawGlassesShot(deps: ShotDeps, state: MirrorState, scene: Scene): Promise<ShotCanvas> {
  const glass = deps.makeCanvas(SCREEN_W, SCREEN_H);
  const glassCtx = glass.getContext('2d') as Ctx2d | null;
  const out = deps.makeCanvas(SHOT_W, SHOT_H);
  const ctx = out.getContext('2d') as Ctx2d | null;
  if (!glassCtx || !ctx) throw new Error('canvas unavailable');
  drawMirror(glassCtx, state, deps.font);
  const image = scenes[scene].file ? await deps.scene(scene).catch(() => null) : null;
  if (image) coverScene(ctx, image); else darkScene(ctx);
  // The scrim that keeps the green readable over the painting (the strip's --scrim).
  const scrim = image ? scenes[scene].scrim : 0;
  if (scrim > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${scrim})`;
    ctx.fillRect(0, 0, SHOT_W, SHOT_H);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.shadowColor = GLOW;
  ctx.shadowBlur = GLOW_BLUR;
  ctx.drawImage(glass as unknown as CanvasImageSource, 0, 0, SHOT_W, SHOT_H);
  ctx.restore();
  drawMark(ctx, deps.font);
  return out;
}

// The canvas as PNG bytes: toBlob where the WebView has it, else the data URL decoded.
export async function canvasPng(canvas: ShotCanvas): Promise<Uint8Array> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob!(resolve, 'image/png'));
    if (blob) return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof canvas.toDataURL !== 'function') throw new Error('PNG unavailable');
  const url = canvas.toDataURL('image/png');
  const comma = url.indexOf(',');
  if (!url.startsWith('data:image/png;base64,') || comma < 0) throw new Error('PNG unavailable');
  const binary = atob(url.slice(comma + 1));
  return Uint8Array.from(binary, ch => ch.charCodeAt(0));
}

// A PNG's width and height from its IHDR chunk (tests; null for anything else).
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// The picture's file name: 'HUD Desk glasses 2026-12-01 14-05.png' in the phone's time.
export function shotName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `HUD Desk glasses ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}-${pad(now.getMinutes())}`;
}
