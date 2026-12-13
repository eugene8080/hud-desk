// Prism Chassis (track 2, concept 04; docs/hud-home/track-2.md): true 3D planar perspective chamfered-glass visor
// blades, double-walled projected bevel rims, uniform flat L1 panel fills (matching Smoked Optics' fill level, zero
// interior gradient/fade/mesh), specular shoulder glints, projectively foreshortened 10-cell segmented usage gauges,
// converging market dividers, chamfered Messages and Coding drawers, and a slim symmetrical module dock aligned flush
// with the bottom edges of BL/BR.
//
// True 2-point cockpit perspective (exact PGL(3) planar homographies derived from concept art 04-prism-chassis):
// - Eye-level horizon at y = 144; left blades converge toward (VP_L_X, 144), right blades mirror toward (VP_R_X, 144).
// - Every side panel is defined as a flat local chamfered rectangle in (uInward, yWorld) and mapped through one exact
//   PlaneHomography (text-warp.ts): outlines, chamfers, inner bevels, gauge cells, dividers, icons and text
//   all converge to the exact same vanishing point, with near edges taller than far edges and far-edge cap >= 4.5 px.
// - Off = flat orthogonal rectangles; Subtle = 52% convergence; Full = 100% convergence.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import { emptyListText } from '../hud-data';
import type { HudStyle, HudStyleFrame, HudTextSize, ResolvedSlot, TextPerspective } from './types';
import { createPlaneHomography, drawWarpedRun, homographyTextWarp, type PlaneHomography, type TextWarpSpec } from './text-warp';

const W = 576, H = 288;

export const PRISM_CHASSIS_ID = 'prism-chassis';
export const PRISM_CHASSIS_NAME = 'Prism Chassis';

type CanvasGradientLike = { addColorStop(offset: number, color: string): void };
type Canvas2DLike = HudContext & {
  globalAlpha?: number;
  createLinearGradient?(x0: number, y0: number, x1: number, y1: number): CanvasGradientLike;
  createRadialGradient?(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradientLike;
  clip?(): void;
};

// ---- Default slot layout (design-v2 shape) -------------------------------------------------------------------------
export type PrismChassisSlot = HudSlot & {
  role: 'clock' | 'date' | 'wx' | 'mtg-in' | 'mtg-title' | 'exchange' | 'meter' | 'mkt-row' | 'list' | 'rail';
  group?: string;
  order?: number;
  cap?: number;
  lines?: number;
  w?: number;
  h?: number;
};

const mkSlot = (s: Partial<PrismChassisSlot> & Pick<PrismChassisSlot, 'id' | 'kind' | 'field' | 'role' | 'x' | 'y' | 'brightness'>): PrismChassisSlot =>
  ({ params: {}, scale: 1, line: 0, font: '', labelFont: '', weight: 0, mirror: '', style: '', show: true, ...s }) as PrismChassisSlot;

export const PRISM_CHASSIS_SLOTS: PrismChassisSlot[] = [
  // Upper-left visor box: hero clock, date, weather (temp, cond, humidity)
  mkSlot({ id: 'time', kind: 'readout', field: 'time.clock', role: 'clock', group: 'upperLeft:box', x: 46, y: 23, w: 62, cap: 13.5, brightness: 15 }),
  mkSlot({ id: 'date', kind: 'readout', field: 'date', role: 'date', group: 'upperLeft:box', x: 112, y: 18, w: 76, cap: 5.2, brightness: 15 }),
  mkSlot({ id: 'wx1', kind: 'readout', field: 'weather.temp', role: 'wx', group: 'upperLeft:box', order: 0, x: 86, y: 31, w: 22, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'wx2', kind: 'readout', field: 'weather.cond', role: 'wx', group: 'upperLeft:box', order: 1, x: 112, y: 31, w: 32, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'wx3', kind: 'readout', field: 'weather.humidity', role: 'wx', group: 'upperLeft:box', order: 2, x: 140, y: 31, w: 22, cap: 4.8, brightness: 15 }),

  // Upper-right visor box: next meeting countdown + title, exchange open countdown
  mkSlot({ id: 'mtg1', kind: 'readout', field: 'meeting.in', role: 'mtg-in', group: 'upperRight:box', x: 454, y: 18, w: 46, cap: 5.2, brightness: 15 }),
  mkSlot({ id: 'mtg2', kind: 'readout', field: 'meeting.title', role: 'mtg-title', group: 'upperRight:box', x: 512, y: 18, w: 78, cap: 5.2, brightness: 15 }),
  mkSlot({ id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, role: 'exchange', group: 'upperRight:box', x: 504, y: 31, w: 94, cap: 4.8, brightness: 15 }),

  // Middle-left telemetry box: 5 projectively foreshortened 10-cell segmented LLM usage meters
  ...(['claude.5h', 'claude.week', 'codex.week', 'cursor.plan', 'agy.gemini.week'] as const).map((field, i) =>
    mkSlot({ id: `u${i + 1}`, kind: 'bar', field, role: 'meter', group: 'middleLeft:box', order: i, x: 61, y: 88 + i * 23, w: 82, h: 4, cap: 4.8, brightness: 15 })),

  // Middle-right markets box: 5 rows mirroring the 5 left bars, each one combined Price and change (%) slot
  ...(['NVDA', '0700.HK', 'AAPL', 'MSFT', 'AMZN'] as const).map((ticker, i) =>
    mkSlot({
      id: `mr${i + 1}`,
      kind: 'readout',
      field: 'ticker.quote',
      params: { ticker },
      role: 'mkt-row',
      group: 'middleRight:box',
      order: i,
      x: 514,
      y: 92 + i * 23,
      w: 90,
      cap: 4.8,
      brightness: 15,
    })),

  // Lower-left messages box (3 lines) & lower-right coding messages box (2 lines)
  mkSlot({ id: 'msgs', kind: 'list', field: 'feed.messages', role: 'list', group: 'lowerLeft:box', x: 90, y: 258, w: 154, cap: 4.65, brightness: 15, lines: 3, style: 'left' }),
  mkSlot({ id: 'code', kind: 'list', field: 'feed.codingMessages', role: 'list', group: 'lowerRight:box', x: 486, y: 258, w: 154, cap: 4.65, brightness: 15, lines: 2, style: 'left' }),

  // Bottom-centre slim beveled module dock aligned flush with projected inner bottom corners of BL/BR
  mkSlot({ id: 'modules', kind: 'modules', field: 'modules', role: 'rail', group: ':rail', x: 288, y: 246, w: 174, cap: 5.0, brightness: 15, style: 'rail' }),
];

export const PRISM_CHASSIS_DESIGN: HudDesign = {
  version: 2,
  name: PRISM_CHASSIS_NAME,
  canvas: { w: W, h: H },
  global: {
    ink: '#4dff7a', render: 'smooth', line: 1,
    font: 'blexmono', fontSize: 6, weight: 500,
    labelFont: 'robotomono', labelSize: 5.5, labelWeight: 600,
    glow: false, glowSize: 0, safe: 4,
    keepClear: { w: 280, h: 152 },
  },
  slots: PRISM_CHASSIS_SLOTS,
};

// ---- Embedded font metrics (docs/hud-home/fonts/metrics.json) ------------------------------------------------------
const CHAKRA_UPM = 1000, CHAKRA_CAP = 700, CHAKRA_DESC = 308;
const CHAKRA_ADV: Record<number, number> = {
  0x20: 263, 0x21: 264, 0x22: 420, 0x23: 707, 0x24: 629, 0x25: 859, 0x26: 654, 0x27: 236,
  0x28: 335, 0x29: 335, 0x2a: 346, 0x2b: 556, 0x2c: 227, 0x2d: 422, 0x2e: 227, 0x2f: 503,
  0x30: 644, 0x31: 374, 0x32: 566, 0x33: 595, 0x34: 571, 0x35: 598, 0x36: 614, 0x37: 514,
  0x38: 630, 0x39: 619, 0x3a: 223, 0x3b: 223, 0x3c: 606, 0x3d: 556, 0x3e: 606, 0x3f: 552,
  0x40: 827, 0x41: 637, 0x42: 662, 0x43: 647, 0x44: 680, 0x45: 598, 0x46: 568, 0x47: 668,
  0x48: 690, 0x49: 266, 0x4a: 572, 0x4b: 640, 0x4c: 553, 0x4d: 793, 0x4e: 689, 0x4f: 692,
  0x50: 638, 0x51: 692, 0x52: 667, 0x53: 629, 0x54: 576, 0x55: 692, 0x56: 642, 0x57: 874,
  0x58: 636, 0x59: 620, 0x5a: 584, 0x5b: 332, 0x5c: 518, 0x5d: 332, 0x5e: 650, 0x5f: 462,
  0x60: 240, 0x61: 567, 0x62: 593, 0x63: 550, 0x64: 595, 0x65: 576, 0x66: 392, 0x67: 595,
  0x68: 586, 0x69: 263, 0x6a: 278, 0x6b: 553, 0x6c: 253, 0x6d: 853, 0x6e: 584, 0x6f: 585,
  0x70: 595, 0x71: 588, 0x72: 401, 0x73: 528, 0x74: 406, 0x75: 583, 0x76: 501, 0x77: 722,
  0x78: 515, 0x79: 585, 0x7a: 490, 0x7b: 366, 0x7c: 254, 0x7d: 366, 0x7e: 578,
  0xb0: 352, 0xb7: 227, 0x2026: 682,
};
const CHIVO_UPM = 1000, CHIVO_CAP = 686, CHIVO_DESC = 250, CHIVO_ADV = 600;
const BLEX_UPM = 1000, BLEX_CAP = 698, BLEX_DESC = 220, BLEX_ADV = 600;

// ---- Unified 2-point cockpit planar homography (derived from concept art 04-prism-chassis/g2-source-raw.png) -------
// Measured concept art vanishing points lie on the y=144 horizon around x=1046..1403 (near/far height ratio 1.10-1.18).
// Choosing D=980 from near outer edge x=14 (VP_L_X=994, VP_R_X=-418) yields strong, unmistakable converging trapezoids
// (1.10x mid, 1.16x bottom, 1.18x top) while preserving projected cap >= 4.5 px at EVERY far inner edge.
export const PRISM_HORIZON_Y = 144;
export const PRISM_X_NEAR_L = 14;
export const PRISM_X_NEAR_R = W - PRISM_X_NEAR_L;
export const PRISM_FOCAL_D = 980;
export const PRISM_VP_L_X = PRISM_X_NEAR_L + PRISM_FOCAL_D;
export const PRISM_VP_R_X = PRISM_X_NEAR_R - PRISM_FOCAL_D;
export const PRISM_SUBTLE_K = 0.52;
export const PRISM_MIN_WARP_CAP = 4.5;
// Flat uniform panel background fill level matching Smoked Optics' measured L1 interior fill (no fade, gradient, or mesh).
export const PRISM_PANEL_FILL_LEVEL = 1;

export function prismHomography(side: 'left' | 'right', mode: TextPerspective): PlaneHomography {
  const perspK = mode === 'off' ? 0 : mode === 'subtle' ? PRISM_SUBTLE_K : 1;
  return createPlaneHomography({
    xNear: side === 'left' ? PRISM_X_NEAR_L : PRISM_X_NEAR_R,
    dir: side === 'left' ? 1 : -1,
    horizonY: PRISM_HORIZON_Y,
    invD: perspK / PRISM_FOCAL_D,
  });
}

// Instantaneous screen slope dy/dx of a horizontal plane ray passing through (x, y) toward VP_L / VP_R at Full mode.
export function prismPlaneSlope(side: 'left' | 'right', ax: number, ay: number): number {
  return side === 'left'
    ? (PRISM_HORIZON_Y - ay) / (PRISM_VP_L_X - ax)
    : -(PRISM_HORIZON_Y - ay) / (ax - PRISM_VP_R_X);
}

// Flat local chamfered blade polygons in (uInward, yWorld) plane coordinates (uInward=0 at outer near edge x=14/562).
// Projected through leftH / rightH so Off = flat orthogonal rectangles and Subtle/Full = true converging trapezoids.
type Pt = [number, number];
export const LOCAL_BLADE_TL: Pt[] = [[8, 5], [176, 5], [186, 15], [186, 28], [170, 44], [6, 44], [0, 38], [0, 13]];
export const LOCAL_BLADE_ML: Pt[] = [[6, 67], [30, 67], [36, 73], [92, 73], [102, 83], [102, 195], [92, 205], [8, 205], [0, 197], [0, 73]];
export const LOCAL_BLADE_BL: Pt[] = [[8, 235], [158, 235], [168, 245], [168, 272], [158, 282], [8, 282], [0, 274], [0, 243]];

const LOCAL_BLADE_TL_LARGE: Pt[] = [[8, 4], [194, 4], [204, 14], [204, 30], [188, 46], [6, 46], [0, 40], [0, 12]];
const LOCAL_BLADE_ML_LARGE: Pt[] = [[6, 65], [30, 65], [36, 71], [108, 71], [118, 81], [118, 201], [108, 211], [8, 211], [0, 203], [0, 71]];
const LOCAL_BLADE_BL_LARGE: Pt[] = [[2, 235], [160, 235], [170, 245], [170, 273], [160, 283], [2, 283], [-6, 275], [-6, 243]];

const LOCAL_BLADE_TL_LARGER: Pt[] = [[8, 4], [210, 4], [220, 14], [220, 32], [204, 48], [6, 48], [0, 42], [0, 12]];
const LOCAL_BLADE_ML_LARGER: Pt[] = [[6, 62], [30, 62], [36, 68], [120, 68], [130, 78], [130, 207], [120, 217], [8, 217], [0, 209], [0, 68]];
const LOCAL_BLADE_BL_LARGER: Pt[] = [[-1, 235], [164, 235], [174, 245], [174, 274], [164, 284], [-1, 284], [-9, 276], [-9, 243]];

function bladesFor(size: HudTextSize | undefined, mode: TextPerspective): { tl: Pt[]; ml: Pt[]; bl: Pt[] } {
  if (size === 'larger') {
    const blR = mode === 'off' ? 172 : mode === 'subtle' ? 186 : 200;
    const bl: Pt[] = [[-1, 237], [blR - 10, 237], [blR, 247], [blR, 274], [blR - 10, 284], [-1, 284], [-9, 276], [-9, 245]];
    return { tl: LOCAL_BLADE_TL_LARGER, ml: LOCAL_BLADE_ML_LARGER, bl };
  }
  if (size === 'large') {
    const blR = mode === 'off' ? 170 : mode === 'subtle' ? 180 : 190;
    const bl: Pt[] = [[2, 236], [blR - 10, 236], [blR, 246], [blR, 273], [blR - 10, 283], [2, 283], [-6, 275], [-6, 244]];
    return { tl: LOCAL_BLADE_TL_LARGE, ml: LOCAL_BLADE_ML_LARGE, bl };
  }
  return { tl: LOCAL_BLADE_TL, ml: LOCAL_BLADE_ML, bl: LOCAL_BLADE_BL };
}

export function projectedBlade(localPts: Pt[], hom: PlaneHomography): Pt[] {
  return localPts.map(([u, y]) => hom.forward(u, y));
}

export function prismDockBounds(mode: TextPerspective, size: HudTextSize = 'normal'): { top: number; bot: number; height: number } {
  const leftH = prismHomography('left', mode);
  const cornerU = size === 'larger'
    ? (mode === 'off' ? 162 : mode === 'subtle' ? 176 : 190)
    : size === 'large'
    ? (mode === 'off' ? 160 : mode === 'subtle' ? 170 : 180)
    : 158;
  const cornerY = size === 'larger' ? 284 : size === 'large' ? 283 : 282;
  // Align dock bottom dead flush with the projected inner bottom corner of BLADE_BL & BLADE_BR.
  const bot = Math.round(leftH.forward(cornerU, cornerY)[1]);
  const height = size === 'larger' ? 28 : size === 'large' ? 27 : 26;
  return { top: bot - height, bot, height };
}

type FontKind = 'chakra' | 'chivo' | 'blex';
type FontCfg = { kind: FontKind; cap: number; wt?: number };

const isOutlineCp = (cp: number) => (cp >= 0x20 && cp < 0x7f) || cp === 0xb0 || cp === 0xb7 || cp === 0x2026;
const emOfFont = (f: FontCfg) => (
  f.kind === 'chakra' ? f.cap * CHAKRA_UPM / CHAKRA_CAP
    : f.kind === 'blex' ? f.cap * BLEX_UPM / BLEX_CAP
    : f.cap * CHIVO_UPM / CHIVO_CAP
);
const cssOfFont = (f: FontCfg) => f.kind === 'chakra'
  ? `${Math.round(f.wt ?? 600)} ${emOfFont(f).toFixed(2)}px "HUDF-chakra", "HUDF-robotomono", monospace`
  : f.kind === 'blex'
  ? `${Math.round(f.wt ?? 400)} ${emOfFont(f).toFixed(2)}px "HUDF-blexmono", "HUDF-robotomono", monospace`
  : `${Math.round(f.wt ?? 500)} ${emOfFont(f).toFixed(2)}px "HUDF-chivo", "HUDF-blexmono", "HUDF-robotomono", monospace`;
const outlineAdv = (cp: number, f: FontCfg) => {
  if (f.kind === 'chakra') return (CHAKRA_ADV[cp] ?? 580) / CHAKRA_UPM * emOfFont(f);
  if (f.kind === 'blex') return BLEX_ADV / BLEX_UPM * emOfFont(f);
  return CHIVO_ADV / CHIVO_UPM * emOfFont(f);
};

// ---- App CJK bitmap fallback (from frame.hud.FONTS, populated with CJK_12 by hud-fonts.ts) -------------------------
type BitmapGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
type ParsedFallback = { map: Map<number, BitmapGlyph>; ascent: number; height: number };
const fallbackCache = new WeakMap<HudPixelFont, ParsedFallback>();

function getFallbackTable(hud: HudRenderer): ParsedFallback | null {
  const fonts = hud?.FONTS;
  if (!fonts) return null;
  const src = fonts.terminus ?? fonts.scientifica ?? Object.values(fonts)[0];
  if (!src || !src.glyphs) return null;
  const cached = fallbackCache.get(src);
  if (cached) return cached;
  const map = new Map<number, BitmapGlyph>();
  for (const e of src.glyphs.split(';')) {
    const colon = e.indexOf(':');
    if (colon < 0) continue;
    const cp = parseInt(e.slice(0, colon), 16);
    if (cp < 0x7f) continue;
    const p = e.slice(colon + 1).split(',');
    if (p.length < 6) continue;
    const w = +p[1], h = +p[2], bits = 8 * Math.ceil(w / 8), digits = bits / 4;
    const rows: number[] = [];
    for (let i = 0; i < h; i++) rows.push(parseInt(p[5].slice(i * digits, i * digits + digits), 16) || 0);
    map.set(cp, { adv: +p[0], w, h, xo: +p[3], yo: +p[4], rows, bits });
  }
  const parsed: ParsedFallback = { map, ascent: src.ascent || 10, height: src.height || 12 };
  fallbackCache.set(src, parsed);
  return parsed;
}

const METER_LABEL: Record<string, string> = {
  'claude.5h': 'CL 5H', 'claude.week': 'CL 1W', 'claude.fable': 'CL FA',
  'codex.5h': 'CX 5H', 'codex.week': 'CX',
  'cursor.plan': 'CR', 'cursor.auto': 'CR AU', 'cursor.api': 'CR API',
  'agy.gemini.5h': 'AG 5H', 'agy.gemini.week': 'AG', 'agy.other.week': 'AG CG',
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lv = (b: number, d: number) => clamp(Math.round(b + d), 1, 15);
const rgbInk = (inkHex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(inkHex || '');
  const n = m ? parseInt(m[1], 16) : 0x4dff7a;
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const rgbaLevel = (rgb: [number, number, number], level: number) => {
  const k = clamp(level, 0, 15) / 15;
  return `rgb(${Math.round(rgb[0] * k)},${Math.round(rgb[1] * k)},${Math.round(rgb[2] * k)})`;
};
const glowRgba = (rgb: [number, number, number], level: number, alpha = 1) => {
  const k = clamp(level, 0, 15) / 15;
  return `rgba(${Math.round(rgb[0] * k)},${Math.round(rgb[1] * k)},${Math.round(rgb[2] * k)},${clamp(alpha, 0, 1).toFixed(3)})`;
};

function insetPoly(pts: Pt[], dist: number): Pt[] {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  const sign = area >= 0 ? 1 : -1;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n], curr = pts[i], next = pts[(i + 1) % n];
    let e1x = curr[0] - prev[0], e1y = curr[1] - prev[1];
    const l1 = Math.hypot(e1x, e1y) || 1; e1x /= l1; e1y /= l1;
    let e2x = next[0] - curr[0], e2y = next[1] - curr[1];
    const l2 = Math.hypot(e2x, e2y) || 1; e2x /= l2; e2y /= l2;
    const n1x = -e1y * sign, n1y = e1x * sign;
    const n2x = -e2y * sign, n2y = e2x * sign;
    let bx = n1x + n2x, by = n1y + n2y;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-4) { out.push([curr[0] + n1x * dist, curr[1] + n1y * dist]); continue; }
    bx /= bl; by /= bl;
    const dot = clamp(bx * n1x + by * n1y, 0.45, 1);
    const step = dist / dot;
    out.push([curr[0] + bx * step, curr[1] + by * step]);
  }
  return out;
}

function polyBounds(pts: Pt[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}

function tracePoly(ctx: HudContext, pts: Pt[]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

// ---- Factory -------------------------------------------------------------------------------------------------------
export function prismChassis(_hud?: HudRenderer): HudStyle {
  return {
    id: PRISM_CHASSIS_ID,
    name: PRISM_CHASSIS_NAME,
    track: 2,
    design: PRISM_CHASSIS_DESIGN,
    resetLabel: PRISM_CHASSIS_NAME,
    perspective: true,
    draw,
    post,
  };
}

// ---- Main Draw -----------------------------------------------------------------------------------------------------
function draw(ctx: HudContext, f: HudStyleFrame): HudReport {
  const c2d = ctx as Canvas2DLike;
  const R: HudReport = { slots: [], texts: [], warnings: [] };
  const rgb = rgbInk(f.design.global.ink);
  const col = (level: number) => rgbaLevel(rgb, level);
  const gcol = (level: number, alpha = 1) => glowRgba(rgb, level, alpha);
  const levelRgb = (level: number): [number, number, number] => {
    const k = clamp(level, 0, 15) / 15;
    return [Math.round(rgb[0] * k), Math.round(rgb[1] * k), Math.round(rgb[2] * k)];
  };
  const mode: TextPerspective = f.perspective ?? 'full';
  const size: HudTextSize = f.textSize ?? 'normal';
  const night = !!f.night;
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const isLarger = size === 'larger';
  const blades = bladesFor(size, mode);
  const leftH = prismHomography('left', mode);
  const rightH = prismHomography('right', mode);
  const isFlat = mode === 'off';
  const cjk = getFallbackTable(f.hud);

  // Guarantee post-projection cap height stays >= 4.52 px even at the farthest inner edge `farU`.
  const capForFarFloor = (baseCap: number, hom: PlaneHomography, farU: number) =>
    Math.max(baseCap, 4.52 / hom.scaleAt(farU));

  const cjkScale = (cap: number) => clamp(cap / 8.2, 0.65, 1.15);

  function measureMixed(str: string, font: FontCfg): number {
    let w = 0;
    const sc = cjkScale(font.cap);
    for (const ch of Array.from(String(str ?? ''))) {
      const cp = ch.codePointAt(0)!;
      if (isOutlineCp(cp)) w += outlineAdv(cp, font);
      else if (cjk) {
        const g = cjk.map.get(cp);
        if (g) w += g.adv * sc;
      }
    }
    return w;
  }

  function fitMixed(str: string, font: FontCfg, maxW: number): { s: string; clipped: boolean } {
    const clean = Array.from(String(str ?? '')).filter(ch => {
      const cp = ch.codePointAt(0)!;
      return isOutlineCp(cp) || !!cjk?.map.get(cp);
    });
    const full = clean.join('');
    if (!(maxW > 0) || measureMixed(full, font) <= maxW) return { s: full, clipped: false };
    const ell = font.kind === 'chivo' ? '..' : '\u2026';
    const ellW = measureMixed(ell, font);
    while (clean.length && measureMixed(clean.join('').trimEnd(), font) + ellW > maxW) clean.pop();
    return { s: clean.length ? clean.join('').trimEnd() + ell : '', clipped: true };
  }

  function drawCjkGlyphOn(
    target: { fillStyle: unknown; fillRect(x: number, y: number, w: number, h: number): void },
    g: BitmapGlyph,
    x: number,
    cy: number,
    sc: number,
    fillCss: string,
  ) {
    const top = cy - (g.h * sc) / 2;
    target.fillStyle = fillCss;
    for (let r = 0; r < g.h; r++) {
      const row = g.rows[r];
      if (!row) continue;
      const py = top + r * sc;
      const ph = Math.max(0.7, sc * 0.92);
      for (let c = 0; c < g.w; c++) {
        if (!((row >>> (g.bits - 1 - c)) & 1)) continue;
        let e = c;
        while (e + 1 < g.w && ((row >>> (g.bits - 2 - e)) & 1)) e++;
        const px0 = x + (g.xo + c) * sc;
        const pw = (e - c + 1) * sc;
        target.fillRect(px0, py, pw, ph);
        c = e;
      }
    }
  }

  function paintMixedOn(
    target: { fillStyle: unknown; font: string; textBaseline: string; textAlign: string; fontKerning?: string; fillText(t: string, x: number, y: number): void; fillRect(x: number, y: number, w: number, h: number): void },
    s: string,
    x0: number,
    yMid: number,
    font: FontCfg,
    fillCss: string,
  ) {
    const base = yMid + font.cap / 2;
    const sc = cjkScale(font.cap);
    const css = cssOfFont(font);
    let pen = x0;
    let run = '';
    let runX = x0;
    const flush = () => {
      if (!run) return;
      target.fillStyle = fillCss;
      target.font = css;
      target.textBaseline = 'alphabetic';
      target.textAlign = 'left';
      target.fontKerning = 'none';
      target.fillText(run, runX, base);
      run = '';
    };
    for (const ch of Array.from(s)) {
      const cp = ch.codePointAt(0)!;
      if (isOutlineCp(cp)) {
        if (!run) runX = pen;
        run += ch;
        pen += outlineAdv(cp, font);
      } else if (cjk) {
        const g = cjk.map.get(cp);
        if (g) {
          flush();
          drawCjkGlyphOn(target, g, pen, yMid, sc, fillCss);
          pen += g.adv * sc;
        }
      }
    }
    flush();
  }

  // Draw text on a flat local blade plane (uRead relative to anchorUInward), projected via exact PlaneHomography.
  // In Off mode (isFlat), draws directly at exact screen coordinates for pixel-crisp horizontal text.
  function drawPlaneText(
    str: string,
    side: 'left' | 'right',
    anchorUInward: number,
    uReadOffset: number,
    yWorld: number,
    font: FontCfg,
    level: number,
    align: 'left' | 'right' | 'center',
    slotId: string,
    maxW = 0,
  ): number {
    const fit = fitMixed(str, font, maxW);
    const s = fit.s;
    if (!s) return 0;
    const width = measureMixed(s, font);
    const u0 = align === 'center' ? uReadOffset - width / 2 : align === 'right' ? uReadOffset - width : uReadOffset;
    const u1 = u0 + width;
    const descRatio = font.kind === 'chakra' ? CHAKRA_DESC / CHAKRA_UPM : font.kind === 'blex' ? BLEX_DESC / BLEX_UPM : CHIVO_DESC / CHIVO_UPM;
    const desc = /[gjpqy,;]/.test(s) ? descRatio * emOfFont(font) : 0;
    const hom = side === 'left' ? leftH : rightH;
    const dir: 1 | -1 = side === 'left' ? 1 : -1;

    const warp: TextWarpSpec = homographyTextWarp(hom, anchorUInward, yWorld, dir, u0, u1);
    const box = drawWarpedRun({
      ctx,
      canvasW: W,
      canvasH: H,
      u0,
      u1,
      v0: -font.cap / 2 - 1,
      v1: font.cap / 2 + desc + 1,
      warp,
      rgb: levelRgb(level),
      renderAt4x: sctx => { paintMixedOn(sctx, s, u0, 0, font, '#ffffff'); },
      fallbackDraw: () => {
        const [fx, fy] = warp.forward(u0, 0);
        paintMixedOn(ctx, s, fx, fy, font, col(level));
      },
    });
    R.texts.push({ slot: slotId, text: s, x0: box[0], y0: box[1], x1: box[2], y1: box[3], clipped: fit.clipped });
    return width;
  }

  // Flat screen-space text (used only for the front-facing bottom module dock), 4x supersampled for >= 10 contrast over L1 fill.
  function drawFlatText(
    str: string, x: number, y: number, font: FontCfg, level: number,
    align: 'left' | 'right' | 'center', slotId: string, maxW = 0,
  ): number {
    const fit = fitMixed(str, font, maxW);
    const s = fit.s;
    if (!s) return 0;
    const width = measureMixed(s, font);
    const u0 = align === 'center' ? -width / 2 : align === 'right' ? -width : 0;
    const u1 = u0 + width;
    const descRatio = font.kind === 'chakra' ? CHAKRA_DESC / CHAKRA_UPM : BLEX_DESC / BLEX_UPM;
    const desc = /[gjpqy,;]/.test(s) ? descRatio * emOfFont(font) : 0;
    const flatWarp: TextWarpSpec = {
      forward: (u, v) => [x + u, y + v],
      inverse: (dx, dy) => [dx - x, dy - y],
      minScaleY: 1,
    };
    const box = drawWarpedRun({
      ctx,
      canvasW: W,
      canvasH: H,
      u0,
      u1,
      v0: -font.cap / 2 - 1,
      v1: font.cap / 2 + desc + 1,
      warp: flatWarp,
      rgb: levelRgb(level),
      renderAt4x: sctx => { paintMixedOn(sctx, s, u0, 0, font, '#ffffff'); },
      fallbackDraw: () => {
        const base = Math.round(y + font.cap / 2);
        paintMixedOn(ctx, s, x + u0, base - font.cap / 2, font, col(level));
      },
    });
    R.texts.push({ slot: slotId, text: s, x0: box[0], y0: box[1], x1: box[2], y1: box[3], clipped: fit.clipped });
    return width;
  }

  // ---- 3D Milled-Glass Projected Blade Renderer --------------------------------------------------------------------
  // Flat uniform L1 panel fill (matching Smoked Optics; zero gradient, fade, or interior mesh) with projected bevel outlines.
  function drawGlassBlade(
    pts: Pt[],
    inner: Pt[],
    opts: {
      lightSide: 'left' | 'right' | 'top';
      glintEdges?: number[];
      glintPeak?: number;
    },
  ) {
    ctx.save();
    if (night) {
      // Night mode: pure L0 see-through interior (no fill, no bevel quads, no specular glints), clean 1 px dim outline.
      ctx.strokeStyle = col(4.5);
      ctx.lineWidth = 1.0;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      tracePoly(ctx, pts);
      ctx.stroke();
      ctx.restore();
      return;
    }
    tracePoly(ctx, pts);
    ctx.fillStyle = col(PRISM_PANEL_FILL_LEVEL);
    ctx.fill();

    // Machined 3D bevel ring (between projected outer and projected inner polygon)
    const n = pts.length;
    const lx = opts.lightSide === 'right' ? 0.55 : opts.lightSide === 'top' ? 0 : -0.55;
    const ly = -0.83;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], ia = inner[i], ib = inner[(i + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const imx = (ia[0] + ib[0]) / 2, imy = (ia[1] + ib[1]) / 2;
      let nx = mx - imx, ny = my - imy;
      const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const ndotl = clamp(nx * lx + ny * ly, -1, 1);

      const quadLevel = 2.0 + Math.max(0, ndotl) * 3.0 + (ndotl < 0 ? 0.3 : 0.6);
      tracePoly(ctx, [a, b, ib, ia]);
      ctx.fillStyle = col(quadLevel);
      ctx.fill();

      const rimLevel = 4.2 + Math.max(0, ndotl) * 4.4;
      ctx.strokeStyle = col(rimLevel);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();

      const inLevel = 2.4 + Math.max(0, -ndotl) * 2.4 + Math.max(0, ndotl) * 1.4;
      ctx.strokeStyle = col(inLevel);
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(ia[0], ia[1]);
      ctx.lineTo(ib[0], ib[1]);
      ctx.stroke();

      if (len > 4) {
        ctx.strokeStyle = col(3.6 + Math.max(0, ndotl) * 2.5);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(ia[0], ia[1]);
        ctx.stroke();
      }
    }

    // Specular shoulder glints
    const peak = opts.glintPeak ?? 13.5;
    for (const ei of opts.glintEdges ?? [0]) {
      const a = pts[ei % n], b = pts[(ei + 1) % n];
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      if (c2d.createLinearGradient) {
        const g = c2d.createLinearGradient(a[0], a[1], b[0], b[1]);
        g.addColorStop(0, col(peak * 0.55));
        g.addColorStop(0.28, col(peak));
        g.addColorStop(0.65, col(peak * 0.68));
        g.addColorStop(1, col(peak * 0.35));
        ctx.strokeStyle = g;
      } else {
        ctx.strokeStyle = col(peak);
      }
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // Project a local flat blade (outer + local inset bevel) through `hom` and draw it.
  const drawProjectedBlade = (
    localPts: Pt[],
    side: 'left' | 'right',
    glintEdges: number[],
    glintPeak: number,
  ) => {
    const hom = side === 'left' ? leftH : rightH;
    const outer = projectedBlade(localPts, hom);
    const innerLocal = insetPoly(localPts, 2.4);
    const inner = projectedBlade(innerLocal, hom);
    drawGlassBlade(outer, inner, {
      lightSide: side,
      glintEdges,
      glintPeak,
    });
  };

  // ---- Draw all 7 Milled-Glass Chassis Blades (6 projected true-perspective blades + flush slim centre dock) -------
  drawProjectedBlade(blades.tl, 'left', [0, 7], 14);
  drawProjectedBlade(blades.tl, 'right', [0, 7], 14);
  drawProjectedBlade(blades.ml, 'left', [0, 9], 12.5);
  drawProjectedBlade(blades.ml, 'right', [0, 9], 12.5);
  drawProjectedBlade(blades.bl, 'left', [0, 7], 11.5);
  drawProjectedBlade(blades.bl, 'right', [0, 7], 11.5);

  const dock = prismDockBounds(mode, size);
  const dockPts: Pt[] = night
    ? [
      [198.5, dock.top + 0.5], [377.5, dock.top + 0.5], [387.5, dock.top + 10.5], [387.5, dock.bot - 10.5],
      [377.5, dock.bot - 0.5], [198.5, dock.bot - 0.5], [188.5, dock.bot - 10.5], [188.5, dock.top + 10.5],
    ]
    : [
      [198, dock.top], [378, dock.top], [388, dock.top + 10], [388, dock.bot - 10],
      [378, dock.bot], [198, dock.bot], [188, dock.bot - 10], [188, dock.top + 10],
    ];
  drawGlassBlade(dockPts, insetPoly(dockPts, 2.2), {
    lightSide: 'top',
    glintEdges: [0],
    glintPeak: 13.5,
  });

  // ---- Resolve shown slots -----------------------------------------------------------------------------------------
  const shown = f.design.slots.filter(s => s.show) as PrismChassisSlot[];
  const byRole = (role: PrismChassisSlot['role']) => shown.filter(s => s.role === role).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const res = new Map<string, ResolvedSlot>(shown.map(s => [s.id, f.resolve(s)]));
  const isMissing = (s: PrismChassisSlot, r: ResolvedSlot) => r.text === '--' || s.brightness <= 6;

  const drawPlaneSepDot = (side: 'left' | 'right', uInward: number, yWorld: number, level: number) => {
    const hom = side === 'left' ? leftH : rightH;
    const [dx, dy] = hom.forward(uInward, yWorld);
    const sz = Math.max(1.1, 1.45 * hom.scaleAt(uInward));
    ctx.fillStyle = col(level);
    ctx.fillRect(Math.round(dx - sz / 2), Math.round(dy - sz / 2), sz, sz);
  };

  // ---- 1. Top-Left Blade: Clock, Date, Weather (all projected via leftH) ------------------------------------------
  const clockSlot = byRole('clock')[0];
  if (clockSlot) {
    const r = res.get(clockSlot.id)!;
    const cap = isFlat ? (clockSlot.cap ?? 13.5) : 14.5;
    const beforeLen = R.texts.length;
    const w = drawPlaneText(r.full, 'left', 10, 0, 24.5, { kind: 'chakra', cap, wt: 600 }, clockSlot.brightness, 'left', clockSlot.id, 62);
    const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
    const [fx, fy] = leftH.forward(10, 24.5);
    R.slots.push({ id: clockSlot.id, kind: clockSlot.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [fx, fy - cap / 2 - 1, fx + w, fy + cap / 2 + 2] });
  }
  const dateSlot = byRole('date')[0];
  if (dateSlot) {
    const r = res.get(dateSlot.id)!;
    const cap = capForFarFloor(dateSlot.cap ?? 5.2, leftH, 148);
    const label = r.full.toUpperCase();
    const beforeLen = R.texts.length;
    const w = drawPlaneText(label, 'left', 74, 0, 18.5, { kind: 'chakra', cap, wt: 600 }, dateSlot.brightness, 'left', dateSlot.id, 86);
    const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
    const [fx, fy] = leftH.forward(74, 18.5);
    R.slots.push({ id: dateSlot.id, kind: dateSlot.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [fx, fy - cap / 2 - 1, fx + w, fy + cap / 2 + 2] });
  }
  const wxSlots = byRole('wx');
  if (wxSlots.length) {
    const maxU = size === 'normal' ? 94 : isLarger ? 128 : 112;
    const cap = capForFarFloor(+(4.9 * k).toFixed(2), leftH, 74 + maxU);
    const font: FontCfg = { kind: 'chivo', cap, wt: 550 };
    let pen = 0;
    const yW = size === 'normal' ? 31.5 : isLarger ? 34.5 : 33.0;
    wxSlots.forEach((s, i) => {
      const r = res.get(s.id)!;
      if (i === 1) pen += 3;
      else if (i > 1 && pen < maxU - 6) {
        pen += 2.8;
        drawPlaneSepDot('left', 74 + pen, yW, lv(s.brightness, -2));
        pen += 3.6;
      }
      const val = r.full.toUpperCase();
      const rem = Math.max(0, maxU - pen);
      const beforeLen = R.texts.length;
      const w = rem > 4 ? drawPlaneText(val, 'left', 74, pen, yW, font, isMissing(s, r) ? Math.min(s.brightness, 5) : s.brightness, 'left', s.id, rem) : 0;
      const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      const [fx, fy] = leftH.forward(74 + pen, yW);
      R.slots.push({ id: s.id, kind: s.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [fx, fy - cap / 2 - 1, fx + w, fy + cap / 2 + 2] });
      pen += w;
    });
  }

  // ---- 2. Top-Right Blade: Alert Pip, Next Meeting, Exchange Countdown (all projected via rightH) -----------------
  const mtgIn = byRole('mtg-in')[0];
  const mtgTitle = byRole('mtg-title')[0];
  const hasMtg = !!((mtgIn && res.get(mtgIn.id)?.value !== null) || (mtgTitle && res.get(mtgTitle.id)?.text !== '--' && res.get(mtgTitle.id)?.text !== 'No meetings'));

  // Glowing alert beacon pip projected onto inner-left pocket of BLADE_TR
  {
    const pipU = size === 'normal' ? 170 : isLarger ? 204 : 188;
    const [px, py] = rightH.forward(pipU, 24.5);
    const sc = rightH.scaleAt(pipU);
    const pipLvl = hasMtg && (mtgIn?.brightness ?? 12) > 6 ? 15 : 5;
    if (!night && c2d.createRadialGradient) {
      const rg = c2d.createRadialGradient(px, py, 0.4, px, py, 6.4 * sc);
      rg.addColorStop(0, gcol(pipLvl, 1));
      rg.addColorStop(0.32, gcol(pipLvl, 0.56));
      rg.addColorStop(0.68, gcol(pipLvl, 0.2));
      rg.addColorStop(1, gcol(pipLvl, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, 6.4 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = col(Math.max(2, Math.round(pipLvl * 0.45)));
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(px, py, 3.4 * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = col(pipLvl);
    ctx.beginPath();
    ctx.arc(px, py, 1.7 * sc, 0, Math.PI * 2);
    ctx.fill();
  }

  if (mtgIn || mtgTitle) {
    const yW = 18.5;
    const anchorU = 10;
    const avail = size === 'normal' ? 148 : isLarger ? 182 : 166;
    const cap = capForFarFloor(+((mtgIn?.cap ?? mtgTitle?.cap ?? 5.2) * k).toFixed(2), rightH, anchorU + avail);
    const font: FontCfg = { kind: 'chakra', cap, wt: 600 };

    const rIn = mtgIn ? res.get(mtgIn.id)! : null;
    const rTitle = mtgTitle ? res.get(mtgTitle.id)! : null;
    const inStr = rIn
      ? (mtgIn!.field === 'meeting.in' ? (rIn.value !== null ? `NEXT ${rIn.full}` : 'NEXT --') : `${rIn.short ? rIn.short + ' ' : ''}${rIn.full}`).toUpperCase()
      : '';
    const titleStr = rTitle ? rTitle.full.toUpperCase() : '';
    const hasSep = Boolean(inStr && titleStr);
    const sepW = hasSep ? 6.5 : 0;

    const inW = inStr ? measureMixed(inStr, font) : 0;
    const titleBudget = Math.max(24, avail - inW - sepW);
    const fittedTitle = titleStr ? fitMixed(titleStr, font, titleBudget).s : '';
    const titleW = fittedTitle ? measureMixed(fittedTitle, font) : 0;
    const totalW = Math.min(avail, inW + sepW + titleW);
    let pen = -totalW;

    if (mtgIn && inStr) {
      const beforeLen = R.texts.length;
      const w = drawPlaneText(inStr, 'right', anchorU, pen, yW, font, mtgIn.brightness, 'left', mtgIn.id, Math.min(avail, inW + 1));
      const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      const [fx, fy] = rightH.forward(anchorU - pen, yW);
      R.slots.push({ id: mtgIn.id, kind: mtgIn.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [fx, fy - cap / 2 - 1, fx + w, fy + cap / 2 + 2] });
      pen += w;
    }
    if (hasSep) {
      drawPlaneSepDot('right', anchorU - (pen + sepW / 2), yW, lv((mtgIn ?? mtgTitle)!.brightness, -2));
      pen += sepW;
    }
    if (mtgTitle && titleStr) {
      const beforeLen = R.texts.length;
      const w = drawPlaneText(titleStr, 'right', anchorU, pen, yW, font, mtgTitle.brightness, 'left', mtgTitle.id, Math.max(12, -pen + 0.5));
      const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      const [fx, fy] = rightH.forward(anchorU - pen, yW);
      R.slots.push({ id: mtgTitle.id, kind: mtgTitle.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [fx, fy - cap / 2 - 1, fx + w, fy + cap / 2 + 2] });
    }
  }

  const mktSlot = byRole('exchange')[0];
  if (mktSlot) {
    const r = res.get(mktSlot.id)!;
    const yW = size === 'normal' ? 31.5 : isLarger ? 34.5 : 33.0;
    const anchorU = 10;
    const cap = capForFarFloor(+(4.9 * k).toFixed(2), rightH, anchorU + 86);
    const label = `${r.short ? r.short.toUpperCase() + ' ' : ''}${r.full.toUpperCase()}`;
    const beforeLen = R.texts.length;
    const w = drawPlaneText(label, 'right', anchorU, 0, yW, { kind: 'chivo', cap, wt: 550 }, mktSlot.brightness, 'right', mktSlot.id, size === 'normal' ? 128 : 168);
    const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
    const [fx, fy] = rightH.forward(anchorU, yW);
    R.slots.push({ id: mktSlot.id, kind: mktSlot.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [fx - w, fy - cap / 2 - 1, fx, fy + cap / 2 + 2] });
  }

  // ---- 3. Mid-Left Telemetry Rack: 5 Projectively Foreshortened 10-Cell Usage Gauges (via leftH) ------------------
  const meters = byRole('meter');
  meters.forEach((s, i) => {
    const r = res.get(s.id)!;
    const u0 = 8;
    const rowU = size === 'normal' ? 84 : isLarger ? 112 : 98;
    const ty = size === 'normal' ? (88 + i * 23) : isLarger ? (86 + i * 25.5) : (87 + i * 24.5);
    const cap = capForFarFloor(+(4.9 * k).toFixed(2), leftH, u0 + rowU);
    const font: FontCfg = { kind: 'chivo', cap, wt: 550 };
    const tag = (METER_LABEL[s.field] ?? r.short).toUpperCase();
    const valStr = r.full.toUpperCase();
    const dim = isMissing(s, r);
    const lblLvl = dim ? Math.min(s.brightness, 5) : s.brightness;
    const valLvl = dim ? Math.min(s.brightness, 5) : (r.warn ? 15 : lv(s.brightness, 1));

    const lw = drawPlaneText(tag, 'left', u0, 0, ty, font, lblLvl, 'left', s.id, Math.round(46 * k));
    drawPlaneText(valStr, 'left', u0, lw + 3.5, ty, font, valLvl, 'left', s.id, rowU - lw - 3.5);

    // 10 slanted parallelogram cells defined in flat local (u, Y) and projected through leftH -> true 3D foreshortening!
    const by = ty + (size === 'normal' ? 6.4 : isLarger ? 8.2 : 7.3);
    const bh = 4.5;
    const cells = 10;
    const gap = 1.6;
    const slant = 1.6;
    const cw = (rowU - gap * (cells - 1) - slant) / cells;
    const frac = r.value === null ? 0 : clamp((r.value - r.min) / ((r.max - r.min) || 1), 0, 1);
    const exactLit = frac * cells;
    const fullLit = Math.floor(exactLit + 1e-6);
    const partial = exactLit - fullLit;

    for (let c = 0; c < cells; c++) {
      const cu0 = u0 + c * (cw + gap);
      const cellPts: Pt[] = [
        leftH.forward(cu0 + slant, by),
        leftH.forward(cu0 + slant + cw, by),
        leftH.forward(cu0 + cw, by + bh),
        leftH.forward(cu0, by + bh),
      ];
      const isFull = r.value !== null && c < fullLit;
      const isPart = r.value !== null && c === fullLit && partial > 0.12;
      const isLeading = (isPart && c === fullLit) || (!isPart && isFull && c === fullLit - 1);
      if (isFull || isPart) {
        const baseLvl = dim ? Math.min(s.brightness, 5) : (r.warn ? 14 : (isLeading ? lv(s.brightness, 1) : lv(s.brightness, -1)));
        tracePoly(ctx, cellPts);
        if (c2d.createLinearGradient) {
          const g = c2d.createLinearGradient(cellPts[0][0], cellPts[0][1], cellPts[3][0], cellPts[3][1]);
          g.addColorStop(0, col(Math.min(15, baseLvl + 2)));
          g.addColorStop(0.6, col(baseLvl));
          g.addColorStop(1, col(Math.max(2, baseLvl - 2.5)));
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = col(baseLvl);
        }
        ctx.fill();
      } else {
        tracePoly(ctx, cellPts);
        ctx.fillStyle = col(3.0);
        ctx.fill();
      }
    }

    const bPts = [
      leftH.forward(u0, ty - cap / 2 - 1),
      leftH.forward(u0 + rowU, ty - cap / 2 - 1),
      leftH.forward(u0 + rowU, by + bh + 1),
      leftH.forward(u0, by + bh + 1),
    ];
    R.slots.push({ id: s.id, kind: s.kind, box: polyBounds(bPts) });
  });

  // ---- 4. Mid-Right Markets Blade: 5 Rows Mirroring Left Bars + Exact Converging Dividers (via rightH) ------------
  const mrUNear = 6, mrUFar = size === 'normal' ? 96 : isLarger ? 124 : 110, mrU = mrUFar - mrUNear;
  const drawPlaneDivider = (yWorld: number) => {
    const [xA, yA] = rightH.forward(mrUFar, yWorld);
    const [xB, yB] = rightH.forward(mrUNear, yWorld);
    ctx.strokeStyle = col(4.2);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(xA, yA);
    ctx.lineTo(xB, yB);
    ctx.stroke();
  };

  const mrSlots = byRole('mkt-row');
  const mrPitch = size === 'normal' ? 23 : isLarger ? 26 : 24.5;
  const mrStartY = size === 'normal' ? 92 : isLarger ? 88 : 90;
  mrSlots.forEach((s, i) => {
    const r = res.get(s.id)!;
    const yW = mrStartY + i * mrPitch;
    const cap = capForFarFloor(+(4.8 * k).toFixed(2), rightH, mrUFar);
    const font: FontCfg = { kind: 'chivo', cap, wt: 550 };
    const dim = isMissing(s, r);
    const valLvl = dim ? Math.min(s.brightness, 5) : (r.warn ? 15 : lv(s.brightness, 1));
    const lblLvl = dim ? Math.min(s.brightness, 5) : s.brightness;

    const valText = r.full.toUpperCase();
    const vw = drawPlaneText(valText, 'right', mrUNear, 0, yW, font, valLvl, 'right', s.id, Math.round(60 * k));
    const leftAvail = Math.max(18, mrU - vw - 4.5);
    let label = r.short.toUpperCase();
    if (measureMixed(label, font) > leftAvail && label.includes(' ')) {
      const compact = label.split(' ')[0];
      if (measureMixed(compact, font) <= leftAvail) label = compact;
    }
    drawPlaneText(label, 'right', mrUNear, -mrU, yW, font, lblLvl, 'left', s.id, leftAvail);
    if (i < mrSlots.length - 1) drawPlaneDivider(yW + mrPitch / 2);
    const bPts = [
      rightH.forward(mrUFar, yW - cap / 2 - 1),
      rightH.forward(mrUNear, yW - cap / 2 - 1),
      rightH.forward(mrUNear, yW + cap / 2 + 2),
      rightH.forward(mrUFar, yW + cap / 2 + 2),
    ];
    R.slots.push({ id: s.id, kind: s.kind, box: polyBounds(bPts) });
  });

  // ---- 5. Bottom-Left Messages & Bottom-Right Coding Drawers (all projected via leftH / rightH) -------------------
  for (const s of byRole('list')) {
    const isRight = s.x > W / 2;
    const side: 'left' | 'right' = isRight ? 'right' : 'left';
    const hom = isRight ? rightH : leftH;
    const uNear = size === 'normal' ? 5.5 : isLarger ? -5.5 : -2.5;
    const maxU = size === 'normal'
      ? 158
      : isLarger
      ? (mode === 'off' ? 176 : mode === 'subtle' ? 190 : 204)
      : (mode === 'off' ? 170 : mode === 'subtle' ? 180 : 190);
    const uFar = uNear + maxU;
    const n = s.lines ?? (s.field === 'feed.coding' ? 2 : 3);
    const normalCap = capForFarFloor(4.72, hom, 5.5 + 158);
    const cap = size === 'normal'
      ? normalCap
      : capForFarFloor(+(normalCap * (isLarger ? (mode === 'off' ? 1.22 : 1.24) : 1.12)).toFixed(2), hom, uFar);
    const font: FontCfg = { kind: 'chivo', cap, wt: size === 'normal' ? 600 : 800 };
    const items = extractListItems(s.field, f.data).slice(0, n);
    const step = size === 'normal'
      ? (n <= 2 ? 14 : 11.5)
      : isLarger
      ? (n <= 2 ? 15.5 : 13)
      : (n <= 2 ? 15 : 12.5);
    const yStart = size === 'normal'
      ? (n <= 2 ? 252 : 247)
      : isLarger
      ? (n <= 2 ? 252 : 247)
      : (n <= 2 ? 251 : 246.5);
    const dim = s.brightness <= 6;
    let minX = W, minY = H, maxX = 0, maxY = 0;

    if (!items.length) {
      drawPlaneText(emptyListText(s.field, f.data), side, uNear, isRight ? -maxU : 0, yStart, font, Math.min(s.brightness, 5), 'left', s.id, maxU);
      const bPts = [hom.forward(uNear, yStart - cap / 2 - 2), hom.forward(uFar, yStart + cap / 2 + 2)];
      [minX, minY, maxX, maxY] = polyBounds(bPts);
    } else {
      items.forEach((it, idx) => {
        const yW = yStart + idx * step;
        let uStartRead = isRight ? -maxU : 0;
        if (it.mark) {
          const iconU = isRight ? uFar - 4 : uNear + 4;
          const [ix, iy] = hom.forward(iconU, yW);
          drawAlertIcon(it.mark, ix, iy, dim ? Math.min(s.brightness, 5) : (it.mark === 'wait' ? 15 : lv(s.brightness, 0)), hom.scaleAt(iconU));
          uStartRead += 10.5;
        }
        const avail = (isRight ? 0 : maxU) - uStartRead;
        const headRaw = it.head ? `${it.head}:` : '';
        const body = it.body || '';
        const headLvl = dim ? Math.min(s.brightness, 5) : 15;
        const bodyLvl = dim ? Math.min(s.brightness, 5) : (it.mark === 'wait' ? 15 : s.brightness);

        const beforeLen = R.texts.length;
        if (headRaw && body && headLvl !== bodyLvl) {
          const hw = measureMixed(headRaw, font);
          const headCap = Math.min(avail * 0.46, hw);
          const drawnH = drawPlaneText(headRaw, side, uNear, uStartRead, yW, font, headLvl, 'left', s.id, headCap);
          const gap = 2;
          const rem = Math.max(0, avail - drawnH - gap);
          if (rem > 8) drawPlaneText(body, side, uNear, uStartRead + drawnH + gap, yW, font, bodyLvl, 'left', s.id, rem);
        } else {
          const line = headRaw && body ? `${headRaw} ${body}` : (headRaw || body);
          drawPlaneText(line, side, uNear, uStartRead, yW, font, headLvl, 'left', s.id, avail);
        }
        for (let ti = beforeLen; ti < R.texts.length; ti++) {
          const t = R.texts[ti];
          minX = Math.min(minX, t.x0); minY = Math.min(minY, t.y0);
          maxX = Math.max(maxX, t.x1); maxY = Math.max(maxY, t.y1);
        }
      });
    }
    if (minX > maxX) {
      const bPts = [hom.forward(uNear, yStart - 4), hom.forward(uFar, yStart + (n - 1) * step + 4)];
      [minX, minY, maxX, maxY] = polyBounds(bPts);
    }
    R.slots.push({ id: s.id, kind: s.kind, box: [minX - 1, minY - 1, maxX + 1, maxY + 1] });
  }

  function drawAlertIcon(kind: 'wait' | 'done', cx: number, cy: number, level: number, sc = 1) {
    if (kind === 'wait') {
      const r = 3.0 * sc;
      const pts: Pt[] = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
      tracePoly(ctx, pts);
      ctx.fillStyle = col(level);
      ctx.fill();
      ctx.fillStyle = col(Math.min(15, level + 1));
      tracePoly(ctx, [[cx, cy - r], [cx + r * 0.5, cy - r * 0.1], [cx, cy + r * 0.2], [cx - r * 0.5, cy - r * 0.1]]);
      ctx.fill();
    } else {
      ctx.strokeStyle = col(level);
      ctx.lineWidth = Math.max(1.0, 1.25 * sc);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 2.6 * sc, cy + 0.2 * sc);
      ctx.lineTo(cx - 0.6 * sc, cy + 2.3 * sc);
      ctx.lineTo(cx + 3.0 * sc, cy - 2.1 * sc);
      ctx.stroke();
    }
  }

  // ---- 6. Bottom-Centre Slim Module Dock (aligned flush with bottom lines of BL/BR across Off/Subtle/Full) --------
  const railSlot = byRole('rail')[0];
  if (railSlot) {
    const mods = f.rail.modules.length ? f.rail.modules : ['CODE'];
    const n = mods.length;
    const dockSpan = railSlot.w ?? 174;
    const x0 = railSlot.x - dockSpan / 2;
    const sp = dockSpan / n;
    const centerOf = (i: number) => x0 + sp * (i + 0.5);
    const ballIdx = clamp(Math.round(f.rail.ball), 0, n - 1);
    const modIdx = clamp(Math.round(f.rail.module), 0, n - 1);
    const cap = +((railSlot.cap ?? 5.0) * k).toFixed(2);
    const font: FontCfg = { kind: 'chakra', cap, wt: 600 };

    const bx = centerOf(ballIdx);
    if (!night && c2d.createLinearGradient) {
      const gx0 = clamp(bx - 18, 200, 376), gx1 = clamp(bx + 18, 200, 376);
      const sg = c2d.createLinearGradient(gx0, dock.top, gx1, dock.top);
      sg.addColorStop(0, gcol(15, 0));
      sg.addColorStop(0.5, gcol(15, 0.95));
      sg.addColorStop(1, gcol(15, 0));
      ctx.strokeStyle = sg;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx0, dock.top + 0.3);
      ctx.lineTo(gx1, dock.top + 0.3);
      ctx.stroke();
    }

    const labelY = dock.top + 8.5;
    mods.forEach((m, i) => {
      const isBall = i === ballIdx;
      const isOpen = i === modIdx;
      const level = isBall ? 15 : isOpen ? lv(railSlot.brightness, -1) : lv(railSlot.brightness, -1);
      const cx = centerOf(i);
      const tw = drawFlatText(m.toUpperCase(), cx, labelY, font, level, 'center', railSlot.id, sp - 3);
      if (isBall) {
        ctx.fillStyle = col(11);
        ctx.fillRect(Math.round(cx - tw / 2), Math.round(labelY + cap / 2 + 1.6), Math.round(tw), 1);
      }
    });

    const trackY = dock.bot - 7;
    const trackPoly: Pt[] = [
      [200, trackY - 3], [376, trackY - 3], [380, trackY],
      [376, trackY + 3], [200, trackY + 3], [196, trackY],
    ];
    ctx.save();
    if (!night) {
      tracePoly(ctx, trackPoly);
      ctx.fillStyle = col(PRISM_PANEL_FILL_LEVEL);
      ctx.fill();
    }
    ctx.strokeStyle = col(night ? 4.0 : 3.2);
    ctx.lineWidth = 0.85;
    tracePoly(ctx, trackPoly);
    ctx.stroke();
    if (!night) {
      ctx.strokeStyle = col(7.0);
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(200, trackY + 3);
      ctx.lineTo(376, trackY + 3);
      ctx.lineTo(380, trackY);
      ctx.stroke();
    }
    ctx.strokeStyle = col(2.4);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(202, trackY);
    ctx.lineTo(374, trackY);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < n; i++) {
      const tx = Math.round(centerOf(i));
      ctx.fillStyle = col(i === ballIdx ? 12 : 3.5);
      ctx.fillRect(tx, trackY - 2, 1, 4);
    }

    drawPrismDiamond(bx, trackY);

    R.slots.push({ id: railSlot.id, kind: railSlot.kind, box: [188, dock.top, 388, dock.bot] });
  }

  function drawPrismDiamond(cx: number, cy: number) {
    const rx = 5.4, ry = 4.8;
    const top: Pt = [cx, cy - ry];
    const right: Pt = [cx + rx, cy];
    const bot: Pt = [cx, cy + ry];
    const left: Pt = [cx - rx, cy];
    const tTop: Pt = [cx, cy - ry * 0.44];
    const tRight: Pt = [cx + rx * 0.46, cy - ry * 0.04];
    const tBot: Pt = [cx, cy + ry * 0.42];
    const tLeft: Pt = [cx - rx * 0.46, cy - ry * 0.04];

    if (!night && c2d.createRadialGradient) {
      const g = c2d.createRadialGradient(cx, cy, 1.0, cx, cy, 7.2);
      g.addColorStop(0, gcol(15, 0.72));
      g.addColorStop(0.45, gcol(12, 0.3));
      g.addColorStop(0.8, gcol(8, 0.08));
      g.addColorStop(1, gcol(6, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 7.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!night) {
      const facets: [Pt[], number][] = [
        [[top, tTop, tLeft, left], 15],
        [[top, right, tRight, tTop], 11.5],
        [[left, tLeft, tBot, bot], 9.5],
        [[right, bot, tBot, tRight], 6.5],
        [[tTop, tRight, tLeft], 14.5],
        [[tLeft, tRight, tBot], 12],
      ];
      for (const [pts, level] of facets) {
        tracePoly(ctx, pts);
        ctx.fillStyle = col(level);
        ctx.fill();
      }
    }

    ctx.strokeStyle = col(15);
    ctx.lineWidth = night ? 1.0 : 0.8;
    tracePoly(ctx, [top, right, bot, left]);
    ctx.stroke();
    ctx.strokeStyle = col(night ? 10.5 : 13.5);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]); ctx.lineTo(tLeft[0], tLeft[1]); ctx.lineTo(tRight[0], tRight[1]); ctx.lineTo(right[0], right[1]);
    ctx.moveTo(top[0], top[1]); ctx.lineTo(tTop[0], tTop[1]); ctx.lineTo(tBot[0], tBot[1]); ctx.lineTo(bot[0], bot[1]);
    ctx.stroke();
  }

  // ---- Bounds checks for report warnings ---------------------------------------------------------------------------
  for (const t of R.texts) {
    if (t.x0 < 0 || t.y0 < 0 || t.x1 > W || t.y1 > H) R.warnings.push(`${t.slot}: text "${t.text}" leaves the canvas`);
  }
  for (const sl of R.slots) {
    if (sl.box[0] < -0.5 || sl.box[1] < -0.5 || sl.box[2] > W + 0.5 || sl.box[3] > H + 0.5) R.warnings.push(`${sl.id}: crosses the screen edge`);
  }
  return R;
}

// ---- List data extraction ------------------------------------------------------------------------------------------
type ListItem = { head: string; body: string; mark?: 'wait' | 'done' };
function extractListItems(field: string, d: HudData): ListItem[] {
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = (field === 'feed.messages' ? d.feed : d.codingFeed) as { from?: string; text?: string }[] | undefined;
    return (feed ?? []).map(m => ({
      head: String(m.from ?? ''),
      body: String(m.text ?? ''),
    }));
  }
  if (field === 'feed.coding') {
    const raw = (d.coding as { state?: string; ws?: string; text?: string }[]) ?? [];
    const rich = raw.filter(c => c.ws || c.text).map(c => ({
      mark: c.state === 'waiting' ? 'wait' as const : 'done' as const,
      head: String(c.ws ?? ''),
      body: String(c.text ?? ''),
    }));
    if (rich.length) return rich;
    const waiting = raw.filter(c => c.state === 'waiting').length;
    return waiting > 0 ? [{ mark: 'wait', head: 'CODE', body: `${waiting} waiting` }] : [];
  }
  if (field === 'feed.agenda') {
    const m = /^(\d{2}):(\d{2})$/.exec(String(d.time ?? ''));
    const now = m ? +m[1] * 60 + +m[2] : 0;
    return ((d.meetings as { title?: string; inMin?: number }[]) ?? []).map(e => {
      const t = ((now + (e.inMin || 0)) % 1440 + 1440) % 1440;
      return {
        head: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`,
        body: String(e.title ?? ''),
      };
    });
  }
  return [];
}

// ---- Localized optical post-pass (prism bloom & alert pip halo; keeps body text crisp and centre 100% clear) ------
function post(rgba: Uint8ClampedArray, w: number, h: number, f: HudStyleFrame) {
  if (f.night) return;
  const rgb = rgbInk(f.design.global.ink);
  const kc = f.design.global.keepClear;
  const kx0 = Math.floor((w - kc.w) / 2), kx1 = Math.ceil((w + kc.w) / 2);
  const ky0 = Math.floor((h - kc.h) / 2), ky1 = Math.ceil((h + kc.h) / 2);
  const inKeepClear = (x: number, y: number) => x >= kx0 && x < kx1 && y >= ky0 && y < ky1;

  const ch = rgb[1] >= rgb[0] && rgb[1] >= rgb[2] ? 1 : rgb[0] >= rgb[2] ? 0 : 2;
  const full = Math.max(1, rgb[ch]);
  const getV = (i: number) => rgba[i * 4 + ch] / full;
  const raise = (x: number, y: number, v: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h || inKeepClear(x, y)) return;
    const i = y * w + x;
    if (v > getV(i)) {
      rgba[i * 4] = Math.round(rgb[0] * v);
      rgba[i * 4 + 1] = Math.round(rgb[1] * v);
      rgba[i * 4 + 2] = Math.round(rgb[2] * v);
      rgba[i * 4 + 3] = 255;
    }
  };

  const localBloom = (x0: number, y0: number, x1: number, y1: number, r: number, gain: number, thresh = 0.55) => {
    x0 = clamp(Math.floor(x0), 0, w - 1); x1 = clamp(Math.ceil(x1), 0, w - 1);
    y0 = clamp(Math.floor(y0), 0, h - 1); y1 = clamp(Math.ceil(y1), 0, h - 1);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const src = new Float32Array(bw * bh), tmp = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const v = getV((y0 + y) * w + (x0 + x));
      src[y * bw + x] = v >= thresh ? v : 0;
    }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) s += src[y * bw + clamp(x + d, 0, bw - 1)];
      tmp[y * bw + x] = s / (2 * r + 1);
    }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) s += tmp[clamp(y + d, 0, bh - 1) * bw + x];
      const v = Math.min(0.65, (s / (2 * r + 1)) * gain);
      if (v > 0.04) raise(x0 + x, y0 + y, v);
    }
  };

  const mode: TextPerspective = f.perspective ?? 'full';
  const dock = prismDockBounds(mode, f.textSize ?? 'normal');
  const railSlot = (f.design.slots as PrismChassisSlot[]).find(s => s.role === 'rail' && s.show);
  if (railSlot) {
    const n = Math.max(1, f.rail.modules.length);
    const wd = railSlot.w ?? 174;
    const sp = wd / n;
    const bx = Math.round(railSlot.x - wd / 2 + sp * (clamp(Math.round(f.rail.ball), 0, n - 1) + 0.5));
    const by = dock.bot - 7;
    localBloom(bx - 9, by - 5, bx + 9, by + 6, 2, 0.8, 0.48);
  }

  const rightH = prismHomography('right', mode);
  const [pipX, pipY] = rightH.forward(170, 24.5);
  localBloom(pipX - 9, pipY - 9, pipX + 9, pipY + 9, 2, 0.85, 0.5);
}
