import { inkByte } from '../fine-text';
import type { HudContext } from './hud-pure.mjs';

export const HUD_CRISP_START = 5; // Extra dimming 10, where the intensity ramp starts to cost thin strokes.
const WHITE = '#ffffff';
const BLACK = '#000000';
const masks = new WeakSet<HudContext>();
const textCanvases = new WeakMap<HudContext, CanvasRenderingContext2D>();
type GlyphMask = { left: number; top: number; runs: [x: number, y: number, width: number][] };
const glyphMasks = new WeakMap<HudContext, Map<string, GlyphMask>>();

export const isHudCrisp = (ctx: HudContext) => masks.has(ctx);

export function hudMaskInk(brightness: number, night: boolean): number {
  return inkByte(brightness <= HUD_CRISP_START ? brightness + 1 : night ? Math.min(brightness, 12) : brightness);
}

// Build shapes and glyphs in neutral ink. Theme colors may hide decorative fills, but they
// never enter the raster coverage decision. The panel level is assigned to the finished mask.
export function crispHudContext<T extends HudContext>(ctx: T): T {
  const canvas = ctx as unknown as CanvasRenderingContext2D;
  const colors = new Map<string, number>();
  const intensity = (style: unknown) => {
    if (typeof style !== 'string') return 0; // Night uses flat shapes, without optical gradients.
    const cached = colors.get(style);
    if (cached !== undefined) return cached;
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(style)?.[1];
    const value = hex
      ? Math.max(...hex.match(hex.length === 3 ? /./g : /../g)!.map(pair => parseInt(pair, 16) * (hex.length === 3 ? 17 : 1)))
      : Math.max(0, ...(style.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 3).map(Number));
    colors.set(style, value);
    return value;
  };
  function draw(prop: 'fillStyle' | 'strokeStyle', operation: () => void, minimum = 30) {
    const style = ctx[prop];
    if (typeof style !== 'string') return;
    const grade = intensity(style);
    if (grade > 0 && grade < minimum) return;
    ctx[prop] = grade > 0 ? WHITE : BLACK;
    try { operation(); } finally { ctx[prop] = style; }
  }

  function paintText(text: string, x: number, y: number) {
    if (!text.trim()) return;
    if (typeof document === 'undefined' || typeof canvas.measureText !== 'function') {
      ctx.fillText(text, Math.round(x), Math.round(y));
      return;
    }
    let scratch = textCanvases.get(ctx);
    if (!scratch) {
      scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true }) ?? undefined;
      if (!scratch) { ctx.fillText(text, x, y); return; }
      textCanvases.set(ctx, scratch);
    }
    const target = scratch;
    const baseline = canvas.textBaseline;
    const shaped = /[^\x20-\x7e]/.test(text); // Keep combining and complex-script runs shaped by the browser.
    const align = canvas.textAlign;
    const total = canvas.measureText(text).width;
    const start = shaped ? x : x - (align === 'center' ? total / 2 : align === 'right' || align === 'end' ? total : 0);
    let cache = glyphMasks.get(ctx);
    if (!cache) { cache = new Map(); glyphMasks.set(ctx, cache); }

    function rasterize(value: string, anchor: CanvasTextAlign): GlyphMask {
      target.font = canvas.font;
      target.textAlign = anchor;
      target.textBaseline = baseline;
      if (canvas.fontKerning) target.fontKerning = canvas.fontKerning;
      const bounds = target.measureText(value);
      const left = Math.floor(-bounds.actualBoundingBoxLeft) - 1;
      const top = Math.floor(-bounds.actualBoundingBoxAscent) - 1;
      const width = Math.ceil(bounds.actualBoundingBoxRight) - left + 1;
      const height = Math.ceil(bounds.actualBoundingBoxDescent) - top + 1;
      const runs: GlyphMask['runs'] = [];
      if (!(width > 0 && height > 0)) return { left, top, runs };
      if (target.canvas.width < width) target.canvas.width = width;
      if (target.canvas.height < height) target.canvas.height = height;
      target.clearRect(0, 0, width, height);
      target.font = canvas.font;
      target.textAlign = anchor;
      target.textBaseline = baseline;
      if (canvas.fontKerning) target.fontKerning = canvas.fontKerning;
      target.fillStyle = WHITE;
      target.fillText(value, -left, -top);
      const { data } = target.getImageData(0, 0, width, height);
      let maxCoverage = 0;
      for (let i = 3; i < data.length; i += 4) maxCoverage = Math.max(maxCoverage, data[i]);
      const cutoff = Math.max(1, Math.ceil(maxCoverage / 2));
      for (let row = 0; row < height; row++) {
        let run = -1;
        for (let col = 0; col <= width; col++) {
          const on = col < width && data[(row * width + col) * 4 + 3] >= cutoff;
          if (on && run < 0) run = col;
          if (!on && run >= 0) { runs.push([run, row, col - run]); run = -1; }
        }
      }
      return { left, top, runs };
    }

    const glyphs = shaped ? [text] : Array.from(text);
    for (const [i, glyph] of glyphs.entries()) {
      if (!glyph.trim()) continue;
      const anchor = shaped ? align : 'left';
      const key = `${canvas.font}/${baseline}/${anchor}/${canvas.fontKerning ?? ''}/${glyph}`;
      let mask = cache.get(key);
      if (!mask) {
        mask = rasterize(glyph, anchor);
        if (cache.size >= 512) cache.clear();
        cache.set(key, mask);
      }
      const x0 = Math.round(start + (i ? canvas.measureText(text.slice(0, i)).width : 0)) + mask.left;
      const y0 = Math.round(y) + mask.top;
      for (const [col, row, width] of mask.runs) ctx.fillRect(x0 + col, y0 + row, width, 1);
    }
  }

  const center = (px: number) => Math.floor(px) + 0.5;
  function stroke(operation: () => void) {
    const previous = ctx.lineWidth;
    ctx.lineWidth = Math.max(1, Math.round(previous));
    try { draw('strokeStyle', operation); } finally { ctx.lineWidth = previous; }
  }
  const raster: Partial<CanvasRenderingContext2D> = {
    fillText: (text, x, y) => draw('fillStyle', () => paintText(text, x, y), 1),
    fillRect: (x, y, w, h) => draw('fillStyle', () => {
      const left = Math.round(x), top = Math.round(y);
      const width = Math.round(x + w) - left, height = Math.round(y + h) - top;
      ctx.fillRect(left, top, w > 0 ? Math.max(1, width) : width, h > 0 ? Math.max(1, height) : height);
    }),
    fill: () => draw('fillStyle', () => ctx.fill()),
    stroke: () => stroke(() => ctx.stroke()),
    strokeRect: (x, y, w, h) => stroke(() => canvas.strokeRect(center(x), center(y), Math.round(w), Math.round(h))),
    moveTo: (x, y) => ctx.moveTo(center(x), center(y)),
    lineTo: (x, y) => ctx.lineTo(center(x), center(y)),
  };
  const proxy = new Proxy(ctx, {
    get(target, key) {
      if (Object.hasOwn(raster, key)) return Reflect.get(raster, key);
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set: (target, key, value) => Reflect.set(target, key, value, target),
  });
  masks.add(proxy);
  return proxy;
}

export function writeHudMask(rgba: Uint8ClampedArray, ink: number, target: Uint8Array | Uint8ClampedArray,
  width: number, height: number, stride = width, offset = 0): void {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      target[offset + y * stride + x] = rgba[(y * width + x) * 4 + 1] >= 128 ? ink : 0;
    }
  }
}
