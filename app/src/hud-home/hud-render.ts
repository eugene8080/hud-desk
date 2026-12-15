// The HUD home as the glasses get it (2026-12-11; docs/hud-home/README.md 'Glasses build v1'): one 576x288 picture,
// drawn by the editor's renderer on a canvas, glow added on the finished pixels, snapped to the G2's 16 levels
// (exactly the editor's 'Exact G2 levels' view), scaled to the user's brightness (Extra dimming), and cut into the
// SDK's four 288x144 image tiles like every other picture page (fine-text.ts FINE_TILES).
// Night and deep dimming make a crisp geometry mask during drawing and assign panel ink to that mask.
import { FINE_TILES, inkByte, INK_MAX, scaleGlassPixel, SCREEN } from '../fine-text';
import { createHud, type HudContext, type HudData, type HudDesign, type HudRenderer, type HudReport } from './hud-pure.mjs';
import { designFontIds, hudPixelFontsFor, hudVectorFonts } from './hud-fonts';
import { drawnDesign, useRealMarketHours } from './hud-data';
import { crispHudContext, HUD_CRISP_START, hudMaskInk, writeHudMask } from './hud-crisp';
import { drawWeatherCluster } from './hud-weather-cluster';
import { weatherClusterArea, type HudBandOrder, type HudJarvisLook, type HudTextSize, type TextPerspective } from './hud-catalog';
import { privateHudStyles } from './styles/private-registry';
import type { HudFontSpec, HudRail, HudStyle, HudStyleFrame } from './styles/types';

export type HudCanvas = { ctx: HudContext & { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } };

// One renderer per design: it parses the fonts the design names once, and its countdown fields read the real
// exchange calendar.
export function hudRenderer(design: HudDesign): HudRenderer {
  const hud = createHud(hudPixelFontsFor(designFontIds(design)), hudVectorFonts());
  for (const style of privateHudStyles) {
    for (const field of style.fields ?? []) {
      if (Object.hasOwn(hud.FIELD, field.id)) throw new Error('Duplicate HUD field: ' + field.id);
      hud.FIELD[field.id] = field;
      hud.FIELDS.push(field);
    }
  }
  useRealMarketHours(hud);
  return hud;
}

// The ink's brightest channel (the editor's choice for glow and level snapping): green for the G2 ink.
function inkChannel(hex: string): { channel: number; full: number } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x4dff7a;
  const rgb = [n >> 16, (n >> 8) & 255, n & 255];
  const channel = rgb[1] >= rgb[0] && rgb[1] >= rgb[2] ? 1 : rgb[0] >= rgb[2] ? 0 : 2;
  return { channel, full: Math.max(1, rgb[channel]) };
}

// Snap the normal Day canvas to the editor's 16 levels, then apply the Extra dimming curve.
export function panelPixels(rgba: Uint8ClampedArray, design: HudDesign, userLevel = INK_MAX): Uint8ClampedArray {
  const { channel, full } = inkChannel(design.global.ink);
  const brightness = Math.max(1, Math.min(INK_MAX, Math.round(userLevel)));
  const out = new Uint8ClampedArray(SCREEN.width * SCREEN.height);
  for (let i = 0; i < out.length; i++) {
    const level = Math.round(Math.min(1, rgba[i * 4 + channel] / full) * INK_MAX);
    out[i] = scaleGlassPixel(inkByte(level), brightness);
  }
  return out;
}

export function panelTiles(pixels: Uint8ClampedArray): number[][] {
  return FINE_TILES.map(tile => {
    const out = new Array<number>(tile.width * tile.height);
    for (let y = 0; y < tile.height; y++) {
      const row = (tile.yPosition + y) * SCREEN.width + tile.xPosition;
      for (let x = 0; x < tile.width; x++) out[y * tile.width + x] = pixels[row + x];
    }
    return out;
  });
}

export type HudTileRect = { xPosition: number; yPosition: number; width: number; height: number };

// Slice arbitrary mounted image tile rects (e.g. two 288x144 middle-band containers) from the 4 FINE_TILES.
export function sliceHudTiles(fineTiles: readonly (readonly number[])[], rects: readonly HudTileRect[]): number[][] {
  const full = new Uint8Array(SCREEN.width * SCREEN.height);
  for (const [i, tile] of FINE_TILES.entries()) {
    const src = fineTiles[i];
    if (!src) continue;
    for (let y = 0; y < tile.height; y++) {
      const off = (tile.yPosition + y) * SCREEN.width + tile.xPosition;
      const row = y * tile.width;
      for (let x = 0; x < tile.width; x++) full[off + x] = src[row + x];
    }
  }
  return rects.map(rect => {
    const out = new Array<number>(rect.width * rect.height);
    for (let y = 0; y < rect.height; y++) {
      const off = (rect.yPosition + y) * SCREEN.width + rect.xPosition;
      const row = y * rect.width;
      for (let x = 0; x < rect.width; x++) out[row + x] = full[off + x];
    }
    return out;
  });
}

// Reassemble a full 4-quadrant FINE_TILES array from mounted custom tile rects (black outside them).
export function composeHudTiles(mounted: readonly (readonly number[])[], rects: readonly HudTileRect[]): number[][] {
  const full = new Uint8ClampedArray(SCREEN.width * SCREEN.height);
  for (const [i, rect] of rects.entries()) {
    const src = mounted[i];
    if (!src) continue;
    for (let y = 0; y < rect.height; y++) {
      const off = (rect.yPosition + y) * SCREEN.width + rect.xPosition;
      const row = y * rect.width;
      for (let x = 0; x < rect.width; x++) full[off + x] = src[row + x];
    }
  }
  return panelTiles(full);
}

export type HudFrame = { tiles: number[][]; report: HudReport; ms: number };

// Draw one frame. canvas: a 576x288 2D context the caller owns (kept between frames). bridge: whether the PC answers
// (bridge-only slots dim without it).
export function renderHudFrame(hud: HudRenderer, canvas: HudCanvas, design: HudDesign, data: HudData, bridge: boolean,
  userLevel = INK_MAX, now: () => number = Date.now): HudFrame {
  // Vector Ledger, the editor's renderer (kept for callers that draw track 1 directly).
  const style: HudStyle = { id: 'vector-ledger', name: 'Vector Ledger', track: 1, design, resetLabel: '',
    draw: (ctx, f) => f.hud.drawHud(ctx, f.data, f.design), post: (px, w, h, f) => f.hud.applyGlow(px, w, h, f.design) };
  return renderStyleFrame(style, hud, canvas, design, data, { bridge, userLevel, now });
}

// The frame a style draws from (styles/types.ts HudStyleFrame).
export function styleFrame(hud: HudRenderer, design: HudDesign, data: HudData, opts: { bridge: boolean; demo?: boolean; now?: number; perspective?: TextPerspective; bandOrder?: HudBandOrder; jarvisLook?: HudJarvisLook; textSize?: HudTextSize; night?: boolean; motion?: HudStyleFrame['motion'] }): HudStyleFrame {
  const rail: HudRail = {
    modules: Array.isArray(data.modules) ? (data.modules as string[]) : [],
    module: typeof data.module === 'number' ? data.module : 0,
    ball: typeof data.ball === 'number' ? data.ball : 0,
  };
  const textSize: HudTextSize = opts.textSize === 'large' || opts.textSize === 'larger' ? opts.textSize : 'normal';
  const textScale = textSize === 'large' ? 1.15 : textSize === 'larger' ? 1.3 : 1;
  const emOf = (f: HudFontSpec) => { const v = hud.VFONTS[f.id]; return v ? f.cap * v.upm / v.cap : f.cap * 1.4; };
  return {
    design, data, rail, hud, bridge: opts.bridge, demo: !!opts.demo, now: opts.now ?? 0,
    perspective: opts.perspective ?? 'full',
    bandOrder: opts.bandOrder,
    jarvisLook: opts.jarvisLook,
    textSize,
    textScale,
    night: !!opts.night,
    motion: opts.motion,
    resolve: slot => hud.resolveField(slot.field, slot.params, data) as unknown as ReturnType<HudStyleFrame['resolve']>,
    ink: level => hud.inkAt(design, level),
    measure: (text, f) => hud.textW(text, { id: f.id, v: true, cap: f.cap, wt: f.wt ?? 400 }),
    fit: (text, f, maxW) => hud.fitText(text, { id: f.id, v: true, cap: f.cap, wt: f.wt ?? 400 }, maxW),
    css: f => `${Math.round(f.wt ?? 400)} ${emOf(f).toFixed(2)}px "${hud.VFONTS[f.id]?.family ?? `HUDF-${f.id}`}"`,
  };
}

// One frame of any style: dim missing slots, draw, the style's pixel pass, the 16-level snap, the four tiles.
export function renderStyleFrame(style: HudStyle, hud: HudRenderer, canvas: HudCanvas, design: HudDesign, data: HudData,
  opts: { bridge: boolean; demo?: boolean; userLevel?: number; now?: () => number; perspective?: TextPerspective;
    bandOrder?: HudBandOrder; jarvisLook?: HudJarvisLook; textSize?: HudTextSize; night?: boolean; crisp?: boolean;
    motion?: HudStyleFrame['motion'] }): HudFrame {
  const now = opts.now ?? Date.now;
  const start = now();
  const brightness = opts.userLevel ?? INK_MAX;
  const crisp = opts.crisp || opts.night || brightness <= HUD_CRISP_START;
  const drawn = drawnDesign(design, data, hud, opts.bridge);
  const frame = styleFrame(hud, drawn, data, { bridge: opts.bridge, demo: opts.demo, now: start,
    perspective: opts.perspective, bandOrder: opts.bandOrder, jarvisLook: opts.jarvisLook, textSize: opts.textSize, night: crisp, motion: opts.motion });
  canvas.ctx.save();
  canvas.ctx.fillStyle = '#000';
  canvas.ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  canvas.ctx.restore();
  const ctx = crisp ? crispHudContext(canvas.ctx) : canvas.ctx;
  const clusters = new Map(drawn.slots.flatMap(slot => {
    const area = slot.show && slot.field === 'weather.cluster' ? weatherClusterArea(drawn, slot) : undefined;
    return area ? [[slot, area] as const] : [];
  }));
  const baseFrame = clusters.size ? { ...frame, design: { ...drawn, slots: drawn.slots.filter(s => !clusters.has(s)) } } : frame;
  const report = style.draw(ctx, baseFrame);
  for (const [slot, area] of clusters) drawWeatherCluster(ctx, frame, report, slot, area, !!opts.night);
  const image = canvas.ctx.getImageData(0, 0, SCREEN.width, SCREEN.height);
  let pixels: Uint8ClampedArray;
  if (crisp) {
    pixels = new Uint8ClampedArray(SCREEN.width * SCREEN.height);
    writeHudMask(image.data, hudMaskInk(brightness, !!opts.night), pixels, SCREEN.width, SCREEN.height);
  } else {
    style.post?.(image.data, SCREEN.width, SCREEN.height, frame);
    pixels = panelPixels(image.data, drawn, brightness);
  }
  return { tiles: panelTiles(pixels), report, ms: now() - start };
}

// Which of the four tiles differ from what the glasses show (all four when nothing is shown yet).
export function changedTiles(before: readonly (ArrayLike<number> | null | undefined)[] | undefined, next: number[][]): number[] {
  return next.map((tile, i) => i).filter(i => {
    const old = before?.[i];
    if (!old || old.length !== next[i].length) return true;
    for (let p = 0; p < old.length; p++) if (old[p] !== next[i][p]) return true;
    return false;
  });
}

// A software 2D context for where no canvas exists (Node tests, a WebView without one): fillRect into RGBA, exact
// for everything the renderer draws in pixel mode with pixel fonts. Outline-font text (fillText) is only recorded,
// not drawn, and path calls (smooth mode) draw nothing; texts records each fillText for the tests.
export function softCanvas(width = SCREEN.width, height = SCREEN.height) {
  const data = new Uint8ClampedArray(width * height * 4);
  const texts: { text: string; x: number; y: number; font: string; fill: string }[] = [];
  const stack: string[] = [];
  let rgb = [0, 0, 0];
  const parse = (value: unknown) => {
    const s = String(value);
    const m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(s);
    if (m) return [+m[1], +m[2], +m[3]];
    const h = /^#([0-9a-f]{6})$/i.exec(s) ?? /^#([0-9a-f]{3})$/i.exec(s);
    if (h) {
      const hex = h[1].length === 3 ? h[1].split('').map(c => c + c).join('') : h[1];
      return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
    }
    return [0, 0, 0];
  };
  let fill = '#000';
  const ctx = {
    get fillStyle() { return fill; },
    set fillStyle(v: unknown) { fill = String(v); rgb = parse(v); },
    strokeStyle: '#000' as unknown, lineWidth: 1, font: '', textBaseline: 'alphabetic', textAlign: 'left', fontKerning: 'none',
    lineCap: 'butt', lineJoin: 'miter',
    save() { stack.push(fill); },
    restore() { const f = stack.pop(); if (f !== undefined) ctx.fillStyle = f; },
    fillRect(x: number, y: number, w: number, h: number) {
      const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(width, Math.round(x + w)), y1 = Math.min(height, Math.round(y + h));
      for (let row = y0; row < y1; row++) for (let col = x0; col < x1; col++) {
        const i = (row * width + col) * 4;
        data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
      }
    },
    fillText(text: string, x: number, y: number) { texts.push({ text, x, y, font: ctx.font, fill }); },
    beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, closePath() {}, stroke() {}, fill() {},
    getImageData(x = 0, y = 0, w = width, h = height) {
      if (x === 0 && y === 0 && w === width && h === height) return { data: data.slice() };
      const cropped = new Uint8ClampedArray(w * h * 4);
      const left = Math.max(0, x), right = Math.min(width, x + w);
      if (left < right) {
        for (let sy = Math.max(0, y); sy < Math.min(height, y + h); sy++) {
          const start = (sy * width + left) * 4;
          cropped.set(data.subarray(start, start + (right - left) * 4), ((sy - y) * w + left - x) * 4);
        }
      }
      return { data: cropped };
    },
  };
  return { ctx, texts, data };
}
