// 4x supersampled offscreen text warping for Track 2 HUD styles (2026-12-11):
// Renders each text run at 4x onto a reusable offscreen canvas, applies an exact inverse warp
// (affine/projective for Prism Chassis's angled blades; arc-following for Veil Meridian's curved
// aperture), and downsamples with 3x3 stratified bilinear anti-aliasing into crisp 16-level G2 ink.
//
// Legibility rule: never apply Full warp to text whose cap height after warping is below MIN_FULL_WARP_CAP;
// in that case fall back to Subtle for that run. Pure math/buffer helpers are exported so Node
// tests verify warping, anti-aliasing and bounds without needing a DOM canvas.
import type { HudContext } from '../hud-pure.mjs';
import { isHudCrisp } from '../hud-crisp';
import type { TextPerspective } from './types';

export type { TextPerspective };

export const SUPERSAMPLE = 4;
// Proportional legibility threshold for the compact HUD scale (matches Vector Ledger / Rain Archive):
// headlines & rail (>= 5.0 px post-warp cap height) use Full perspective; smaller tabular/feed values
// (4.5-4.8 px) automatically fall back to Subtle so fine strokes stay sharp on the 576x288 G2 display.
export const MIN_FULL_WARP_CAP = 5.0;

// Guard small text: runs whose cap height after warping is below MIN_FULL_WARP_CAP fall back from 'full' to 'subtle'.
export function effectivePerspective(requested: TextPerspective, capHeightAfterWarp: number): TextPerspective {
  if (requested === 'off') return 'off';
  if (requested === 'subtle') return 'subtle';
  return capHeightAfterWarp >= MIN_FULL_WARP_CAP ? 'full' : 'subtle';
}

export type WarpPoint = [number, number];

export type TextWarpSpec = {
  // Forward mapping: local (u, v) in 1x px relative to the run's anchor -> destination (x, y) on 576x288.
  // u = horizontal offset from anchor, v = vertical offset from visual midline (negative = up, positive = down).
  forward(u: number, v: number): WarpPoint;
  // Exact inverse mapping: destination (x, y) -> local (u, v).
  inverse(x: number, y: number): WarpPoint;
  // Minimum vertical scale factor over the run (used to compute post-warp cap height).
  minScaleY: number;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// Affine / projective blade warp: tilts baseline along `slope` (dy/dx), optionally leans vertical
// stems with `skewX` (dx/dy), and applies gentle projective vertical foreshortening `taperY` per px of u.
export function bladeWarp(
  ax: number,
  ay: number,
  opts: { slope: number; skewX?: number; taperY?: number; uMin?: number; uMax?: number },
): TextWarpSpec {
  const slope = opts.slope;
  const skewX = opts.skewX ?? 0;
  const taperY = opts.taperY ?? 0;
  const uMin = opts.uMin ?? -120;
  const uMax = opts.uMax ?? 120;
  const scaleYAt = (u: number) => clamp(1 + taperY * u, 0.72, 1.28);
  const minScaleY = Math.min(scaleYAt(uMin), scaleYAt(uMax), 1);

  const forward = (u: number, v: number): WarpPoint => [
    ax + u + skewX * v,
    ay + slope * u + v * scaleYAt(u),
  ];

  const inverse = (x: number, y: number): WarpPoint => {
    const dx = x - ax;
    const dy = y - ay;
    if (Math.abs(skewX) < 1e-6) {
      const u = dx;
      const v = (dy - slope * u) / scaleYAt(u);
      return [u, v];
    }
    let u = dx;
    let v = 0;
    for (let i = 0; i < 3; i++) {
      v = (dy - slope * u) / scaleYAt(u);
      u = dx - skewX * v;
    }
    v = (dy - slope * u) / scaleYAt(u);
    return [u, v];
  };

  return { forward, inverse, minScaleY };
}

// Exact 2D planar perspective homography (PGL(3)): projects a flat local plane (uInward, yWorld)
// rotated inward from near outer edge `xNear` toward vanishing point (xNear + dir / invD, horizonY).
// - invD = 0 -> exact identity (flat orthogonal rectangle, Off mode).
// - invD > 0 -> true 3D perspective: horizontal lines converge strictly to (xNear + dir/invD, horizonY),
//               near edges are taller than far edges, and both X and Y foreshorten projectively as t = 1/(1 + invD*u).
export type PlaneHomography = {
  forward(uInward: number, yWorld: number): WarpPoint;
  inverse(x: number, y: number): WarpPoint;
  scaleAt(uInward: number): number;
  vpX: number | null;
  horizonY: number;
};

export function createPlaneHomography(opts: {
  xNear: number;
  dir: 1 | -1;
  horizonY: number;
  invD: number;
}): PlaneHomography {
  const { xNear, dir, horizonY, invD } = opts;
  const scaleAt = (uInward: number) => 1 / Math.max(0.05, 1 + invD * uInward);
  const forward = (uInward: number, yWorld: number): WarpPoint => {
    const t = scaleAt(uInward);
    return [xNear + dir * uInward * t, horizonY + (yWorld - horizonY) * t];
  };
  const inverse = (x: number, y: number): WarpPoint => {
    const dx = dir * (x - xNear);
    const t = Math.max(0.05, 1 - invD * dx);
    return [dx / t, horizonY + (y - horizonY) / t];
  };
  const vpX = invD > 1e-9 ? xNear + dir / invD : null;
  return { forward, inverse, scaleAt, vpX, horizonY };
}

// Wrap a PlaneHomography as a TextWarpSpec for a text run anchored at local (anchorUInward, yWorld),
// where local reading coordinate `uRead` increases left-to-right (so uInward = anchorUInward + dir * uRead).
export function homographyTextWarp(
  homography: PlaneHomography,
  anchorUInward: number,
  yWorld: number,
  dir: 1 | -1,
  uReadMin: number,
  uReadMax: number,
): TextWarpSpec {
  const minScaleY = Math.min(
    homography.scaleAt(anchorUInward + dir * uReadMin),
    homography.scaleAt(anchorUInward + dir * uReadMax),
  );
  return {
    forward: (uRead: number, v: number): WarpPoint =>
      homography.forward(anchorUInward + dir * uRead, yWorld + v),
    inverse: (x: number, y: number): WarpPoint => {
      const [uIn, yW] = homography.inverse(x, y);
      return [dir * (uIn - anchorUInward), yW - yWorld];
    },
    minScaleY,
  };
}

// Arc-following warp: maps a run's baseline along an arbitrary smooth curve y = curveY(x),
// orienting glyph verticals perpendicular to the local curve tangent.
export function arcWarp(
  ax: number,
  curveY: (x: number) => number,
  opts?: { yOffset?: number; normalTilt?: number },
): TextWarpSpec {
  const yOffset = opts?.yOffset ?? 0;
  // normalTilt in [0, 1]: 1 = glyph stems strictly normal to curve, <1 = slightly more upright for crisp stems.
  const tilt = clamp(opts?.normalTilt ?? 0.88, 0, 1);
  const eps = 0.5;
  const slopeAt = (x: number) => (curveY(x + eps) - curveY(x - eps)) / (2 * eps);

  const forward = (u: number, v: number): WarpPoint => {
    const x = ax + u;
    const cy = curveY(x) + yOffset;
    const m = slopeAt(x) * tilt;
    const invL = 1 / Math.hypot(1, m);
    // Tangent = (1, m) * invL; downward normal = (-m, 1) * invL
    return [x - m * invL * v, cy + invL * v];
  };

  const inverse = (dx: number, dy: number): WarpPoint => {
    let u = dx - ax;
    let v = 0;
    for (let i = 0; i < 3; i++) {
      const x = ax + u;
      const cy = curveY(x) + yOffset;
      const m = slopeAt(x) * tilt;
      const invL = 1 / Math.hypot(1, m);
      v = ((dy - cy) - m * (dx - x)) * invL;
      u = (dx - ax) + m * invL * v;
    }
    const x = ax + u;
    const cy = curveY(x) + yOffset;
    const m = slopeAt(x) * tilt;
    const invL = 1 / Math.hypot(1, m);
    v = ((dy - cy) - m * (dx - x)) * invL;
    return [u, v];
  };

  return { forward, inverse, minScaleY: 1 };
}

// Compute tight destination bounding box of a local rectangle [u0..u1] x [v0..v1] under `warp`.
export function warpedBounds(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  warp: TextWarpSpec,
  samples = 7,
): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i <= samples; i++) {
    const u = u0 + (u1 - u0) * (i / samples);
    for (const v of [v0, v1]) {
      const [px, py] = warp.forward(u, v);
      if (px < x0) x0 = px;
      if (py < y0) y0 = py;
      if (px > x1) x1 = px;
      if (py > y1) y1 = py;
    }
  }
  return [x0, y0, x1, y1];
}

// Bilinear alpha sample from a 4x source RGBA buffer (channel 3 = alpha in 0..255).
function sampleAlphaBilinear(src: Uint8ClampedArray, w: number, h: number, sx: number, sy: number): number {
  if (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1) return 0;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = sx - x0;
  const fy = sy - y0;
  const a00 = src[(y0 * w + x0) * 4 + 3];
  const a10 = src[(y0 * w + x1) * 4 + 3];
  const a01 = src[(y1 * w + x0) * 4 + 3];
  const a11 = src[(y1 * w + x1) * 4 + 3];
  const top = a00 + (a10 - a00) * fx;
  const bot = a01 + (a11 - a01) * fx;
  return (top + (bot - top) * fy) / 255;
}

// Stratified 3x3 subpixel offsets inside a destination pixel for crisp area-averaged downsampling.
const SUB_OFFSETS = [1 / 6, 0.5, 5 / 6];

// Pure supersampled warp from a 4x RGBA source buffer into a 1x destination coverage array (0..1 per pixel).
export function warpAlphaBuffer(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  ss: number,
  originU: number,
  originV: number,
  dstX0: number,
  dstY0: number,
  dstW: number,
  dstH: number,
  warp: TextWarpSpec,
): Float32Array {
  const out = new Float32Array(dstW * dstH);
  for (let py = 0; py < dstH; py++) {
    for (let px = 0; px < dstW; px++) {
      let acc = 0;
      for (let sy = 0; sy < 3; sy++) {
        const wy = dstY0 + py + SUB_OFFSETS[sy];
        for (let sx = 0; sx < 3; sx++) {
          const wx = dstX0 + px + SUB_OFFSETS[sx];
          const [u, v] = warp.inverse(wx, wy);
          const su = (u - originU) * ss;
          const sv = (v - originV) * ss;
          acc += sampleAlphaBilinear(srcRgba, srcW, srcH, su, sv);
        }
      }
      const raw = acc / 9;
      // Smooth 16-level optical AA lift: suppresses faint sub-6% bleed so thin counters stay open,
      // while preserving smooth grey-level anti-aliasing across tilted strokes and lifting core stems to L11-15 (>= 10 contrast).
      if (raw <= 0.06) {
        out[py * dstW + px] = 0;
      } else {
        const t = clamp((raw - 0.06) / 0.54, 0, 1);
        out[py * dstW + px] = Math.pow(t, 0.78);
      }
    }
  }
  return out;
}

// Reusable offscreen scratch canvases (browser / WebView only; lazy-created, zero per-run allocations).
type Canvas2D = {
  width: number;
  height: number;
  getContext(id: '2d'): CanvasRenderingContext2D | null;
};
let srcScratch: Canvas2D | null = null;
let dstScratch: Canvas2D | null = null;

function scratchCanvases(): { src: Canvas2D; dst: Canvas2D } | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  if (!srcScratch) {
    const a = document.createElement('canvas') as unknown as Canvas2D;
    const b = document.createElement('canvas') as unknown as Canvas2D;
    if (!a || typeof a.getContext !== 'function' || !a.getContext('2d')) return null;
    srcScratch = a;
    dstScratch = b;
  }
  return { src: srcScratch, dst: dstScratch! };
}

export type DrawWarpedRunOpts = {
  ctx: HudContext;
  canvasW: number;
  canvasH: number;
  // Local bounds of the text run relative to warp anchor (0, 0):
  // u0..u1 = horizontal extent, v0..v1 = vertical extent (typically [-cap/2 - pad, cap/2 + desc + pad]).
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  warp: TextWarpSpec;
  // Target G2 colour RGB (already scaled to the run's brightness level, e.g. ink * level/15).
  rgb: [number, number, number];
  // Callback to render the run at 1x logical coordinates onto `sctx` (which is already pre-scaled by SUPERSAMPLE
  // and translated so local (u, v) maps cleanly inside the 4x canvas). Draw in pure '#ffffff'.
  renderAt4x: (sctx: CanvasRenderingContext2D) => void;
  // Fallback when no DOM offscreen canvas exists (Node softCanvas tests).
  fallbackDraw: () => void;
};

// Rasterizes a text run at 4x offscreen, warps via exact inverse mapping + 3x3 AA downsample,
// and composites transparently onto `ctx`. Returns the tight destination bounding box.
export function drawWarpedRun(opts: DrawWarpedRunOpts): [number, number, number, number] {
  const { ctx, canvasW, canvasH, u0, u1, v0, v1, warp, rgb, renderAt4x, fallbackDraw } = opts;
  const rawBox = warpedBounds(u0, u1, v0, v1, warp);
  const c2d = ctx as unknown as { drawImage?: (img: unknown, dx: number, dy: number) => void };
  const canvases = typeof c2d.drawImage === 'function' ? scratchCanvases() : null;
  if (!canvases) {
    fallbackDraw();
    return rawBox;
  }

  const pad = 3;
  const originU = u0 - pad;
  const originV = v0 - pad;
  const localW = Math.max(2, (u1 - u0) + pad * 2);
  const localH = Math.max(2, (v1 - v0) + pad * 2);
  const srcW = Math.ceil(localW * SUPERSAMPLE);
  const srcH = Math.ceil(localH * SUPERSAMPLE);

  const dstX0 = clamp(Math.floor(rawBox[0] - 2), 0, canvasW - 1);
  const dstY0 = clamp(Math.floor(rawBox[1] - 2), 0, canvasH - 1);
  const dstX1 = clamp(Math.ceil(rawBox[2] + 2), dstX0 + 1, canvasW);
  const dstY1 = clamp(Math.ceil(rawBox[3] + 2), dstY0 + 1, canvasH);
  const dstW = dstX1 - dstX0;
  const dstH = dstY1 - dstY0;
  if (dstW <= 0 || dstH <= 0) return rawBox;

  const { src, dst } = canvases;
  if (src.width < srcW) src.width = srcW;
  if (src.height < srcH) src.height = srcH;
  const sctx = src.getContext('2d')!;
  sctx.save();
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, srcW, srcH);
  sctx.scale(SUPERSAMPLE, SUPERSAMPLE);
  sctx.translate(-originU, -originV);
  renderAt4x(sctx);
  sctx.restore();

  const srcData = sctx.getImageData(0, 0, srcW, srcH).data;
  const cov = warpAlphaBuffer(srcData, srcW, srcH, SUPERSAMPLE, originU, originV, dstX0, dstY0, dstW, dstH, warp);

  if (dst.width !== dstW) dst.width = dstW;
  if (dst.height !== dstH) dst.height = dstH;
  const dctx = dst.getContext('2d')!;
  const outImg = dctx.createImageData(dstW, dstH);
  const out = outImg.data;
  const crisp = isHudCrisp(ctx);
  const [r, g, b] = crisp ? [255, 255, 255] : rgb;
  for (let i = 0; i < cov.length; i++) {
    const a = crisp ? (cov[i] >= 0.38 ? 255 : 0) : Math.round(cov[i] * 255);
    if (a <= 0) continue;
    const o = i * 4;
    out[o] = r;
    out[o + 1] = g;
    out[o + 2] = b;
    out[o + 3] = a;
  }
  dctx.putImageData(outImg, 0, 0);
  c2d.drawImage!(dst, dstX0, dstY0);
  return rawBox;
}
