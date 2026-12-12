// Prism Chassis (track 2, concept 04; docs/hud-home/track-2.md): precision-milled 45-degree chamfered glass blades,
// double-walled bevel rims, directional glass sheen, diagonal micro-mesh etching, specular shoulder glints, slanted
// 10-cell segmented usage bars, chamfered Messages and Coding drawers, and a symmetrical beveled module dock with a
// milled recessed slider channel and glowing faceted prism diamond cursor.
//
// Pure procedural renderer: draws strictly from `frame` (no clock, network, DOM or storage reads). Compatible with the
// HudStyle contract (app/src/hud-home/styles/types.ts). Uses Chakra Petch SemiBold ('HUDF-chakra', fallback
// 'HUDF-robotomono') for display numerals, headers and module dock, Chivo Mono ('HUDF-chivo', fallback 'HUDF-blexmono')
// for tabular metrics, tickers and feeds, and the app's bundled CJK_12 bitmap table inside frame.hud.FONTS for CJK
// characters (emoji and unsupported glyphs are dropped rather than drawn as missing-glyph boxes).
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudStyle, HudStyleFrame, ResolvedSlot, TextPerspective } from './types';
import { bladeWarp, drawWarpedRun, type TextWarpSpec } from './text-warp';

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
  role: 'clock' | 'date' | 'wx' | 'mtg-in' | 'mtg-title' | 'exchange' | 'meter' | 'mkt-idx' | 'mkt-price' | 'mkt-chg' | 'list' | 'rail';
  order?: number;
  cap?: number;
  lines?: number;
  w?: number;
  h?: number;
};

const mkSlot = (s: Partial<PrismChassisSlot> & Pick<PrismChassisSlot, 'id' | 'kind' | 'field' | 'role' | 'x' | 'y' | 'brightness'>): PrismChassisSlot =>
  ({ params: {}, scale: 1, line: 0, font: '', labelFont: '', weight: 0, mirror: '', style: '', show: true, ...s }) as PrismChassisSlot;

export const PRISM_CHASSIS_SLOTS: PrismChassisSlot[] = [
  // Top-left visor blade: hero clock, date, weather (temp, cond, humidity)
  mkSlot({ id: 'time', kind: 'readout', field: 'time.clock', role: 'clock', x: 46, y: 23, w: 50, cap: 13.5, brightness: 15 }),
  mkSlot({ id: 'date', kind: 'readout', field: 'date', role: 'date', x: 112, y: 23, w: 76, cap: 5.2, brightness: 15 }),
  mkSlot({ id: 'wx1', kind: 'readout', field: 'weather.temp', role: 'wx', order: 0, x: 86, y: 34, w: 22, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'wx2', kind: 'readout', field: 'weather.cond', role: 'wx', order: 1, x: 112, y: 34, w: 32, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'wx3', kind: 'readout', field: 'weather.humidity', role: 'wx', order: 2, x: 140, y: 34, w: 22, cap: 4.8, brightness: 15 }),

  // Top-right visor blade: next meeting countdown + title, exchange open countdown
  mkSlot({ id: 'mtg1', kind: 'readout', field: 'meeting.in', role: 'mtg-in', x: 454, y: 23, w: 46, cap: 5.2, brightness: 15 }),
  mkSlot({ id: 'mtg2', kind: 'readout', field: 'meeting.title', role: 'mtg-title', x: 512, y: 23, w: 78, cap: 5.2, brightness: 15 }),
  mkSlot({ id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, role: 'exchange', x: 504, y: 34, w: 94, cap: 4.8, brightness: 15 }),

  // Mid-left telemetry rack: 5 slanted 10-cell segmented LLM usage meters (fanned across eye-level horizon y=144)
  ...(['claude.5h', 'claude.week', 'codex.week', 'cursor.plan', 'agy.gemini.week'] as const).map((field, i) =>
    mkSlot({ id: `u${i + 1}`, kind: 'bar', field, role: 'meter', order: i, x: 61, y: 89 + i * 23, w: 78, h: 4, cap: 4.8, brightness: 15 })),

  // Mid-right markets blade: 2 indices + ticker (price & % change) with converging perspective dividers
  mkSlot({ id: 'ix1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, role: 'mkt-idx', order: 0, x: 514, y: 98, w: 80, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'ix2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, role: 'mkt-idx', order: 1, x: 514, y: 126, w: 80, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'tk1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, role: 'mkt-price', order: 2, x: 498, y: 154, w: 50, cap: 4.8, brightness: 15 }),
  mkSlot({ id: 'tk2', kind: 'readout', field: 'ticker.change', params: { ticker: 'NVDA' }, role: 'mkt-chg', order: 2, x: 538, y: 154, w: 28, cap: 4.8, brightness: 15 }),

  // Bottom-left messages drawer (2-3 lines) & bottom-right coding alerts drawer (2 lines)
  mkSlot({ id: 'msgs', kind: 'list', field: 'feed.messages', role: 'list', x: 90, y: 253, w: 140, cap: 4.65, brightness: 15, lines: 3, style: 'left' }),
  mkSlot({ id: 'code', kind: 'list', field: 'feed.codingMessages', role: 'list', x: 486, y: 253, w: 140, cap: 4.65, brightness: 15, lines: 2, style: 'left' }),

  // Bottom-centre slim beveled module dock aligned flush with bottom edges of BL/BR drawers
  mkSlot({ id: 'modules', kind: 'modules', field: 'modules', role: 'rail', x: 288, y: 249.5, w: 174, cap: 5.0, brightness: 15, style: 'rail' }),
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
// Chakra Petch SemiBold (display, headers, dock) & Chivo Mono (tabular telemetry, markets, lists).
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

// Unified 2-point cockpit perspective geometry (matching concept art 04-prism-chassis):
// Eye-level horizon at y = 144; left blades converge toward (VP_L_X, 144), right blades mirror toward (VP_R_X, 144),
// and the slim centre module dock bridges horizontally flush with the recessed inner bottom corners of BL/BR (y = 268).
export const PRISM_HORIZON_Y = 144;
export const PRISM_VP_L_X = 1450;
export const PRISM_VP_R_X = W - PRISM_VP_L_X;
export const PRISM_MIN_WARP_CAP = 4.5; // post-warp cap-height floor preserved across every run

export function prismPlaneSlope(side: 'left' | 'right', ax: number, ay: number): number {
  return side === 'left'
    ? (PRISM_HORIZON_Y - ay) / (PRISM_VP_L_X - ax)
    : -(PRISM_HORIZON_Y - ay) / (ax - PRISM_VP_R_X);
}

export function prismPlaneTaperY(side: 'left' | 'right', ax: number): number {
  // Gentle projective vertical foreshortening (~3% across a drawer) keeping post-warp cap >= 4.5 px everywhere.
  return side === 'left'
    ? -0.32 / (PRISM_VP_L_X - ax)
    : 0.32 / (ax - PRISM_VP_R_X);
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
    if (cp < 0x7f) continue; // ASCII is handled by smooth outline fonts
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

// ---- Concept blade polygons (mirrored horizontally across x = 288; edges lie on exact rays to VP_L / VP_R) ---------
type Pt = [number, number];
const mirrorPts = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [W - x, y]);

const BLADE_TL: Pt[] = [[22, 6], [172, 20], [180, 28], [180, 32], [162, 49], [20, 39], [14, 33], [14, 14]];
const BLADE_TR: Pt[] = mirrorPts(BLADE_TL);

const BLADE_ML: Pt[] = [[20, 68], [44, 69], [50, 75], [98, 78], [108, 88], [108, 189], [98, 199], [22, 202], [14, 194], [14, 74]];
const BLADE_MR: Pt[] = mirrorPts(BLADE_ML);

const BLADE_BL: Pt[] = [[22, 234], [160, 225], [170, 235], [170, 258], [160, 268], [22, 281], [14, 273], [14, 242]];
const BLADE_BR: Pt[] = mirrorPts(BLADE_BL);

// Shorter module dock (27 px tall, y 241..268): bottom edge aligns flush with inner bottom corners of BL/BR (y = 268).
const BLADE_DOCK: Pt[] = [[196, 241], [380, 241], [390, 251], [390, 258], [380, 268], [196, 268], [186, 258], [186, 251]];
const DOCK_TRACK: Pt[] = [[198, 258], [378, 258], [382, 261], [378, 264], [198, 264], [194, 261]];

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
// Translucent glow colour (alpha=0 at outer stop so radial halos never paint opaque black over glass or text).
const glowRgba = (rgb: [number, number, number], level: number, alpha = 1) => {
  const k = clamp(level, 0, 15) / 15;
  return `rgba(${Math.round(rgb[0] * k)},${Math.round(rgb[1] * k)},${Math.round(rgb[2] * k)},${clamp(alpha, 0, 1).toFixed(3)})`;
};

// Inset a convex/mildly-concave clockwise/counter-clockwise polygon inward by `dist` px along bisectors.
function insetPoly(pts: Pt[], dist: number): Pt[] {
  const n = pts.length;
  // Signed area tells winding (screen coords y-down: positive = clockwise).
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
    // Inward normals (pointing inside polygon)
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
  const SUBTLE_K = 0.52;
  const perspK = mode === 'off' ? 0 : mode === 'subtle' ? SUBTLE_K : 1;
  const cjk = getFallbackTable(f.hud);

  // Build blade-plane perspective warp for ANY element (text, headers, Blex Mono readouts/meters/lists).
  // Off = strictly flat (undefined); Subtle = 52% tilt; Full = 100% blade-plane perspective converging to VP_L / VP_R.
  // Vertical stems stay strictly vertical (skewX = 0) matching 2-point cockpit perspective and keeping 1px stems crisp.
  const makePlaneWarp = (
    side: 'left' | 'right',
    ax: number,
    ay: number,
    uMin: number,
    uMax: number,
  ): TextWarpSpec | undefined => {
    if (perspK === 0) return undefined;
    const slope = prismPlaneSlope(side, ax, ay) * perspK;
    const taperY = prismPlaneTaperY(side, ax) * perspK;
    return bladeWarp(ax, ay, { slope, skewX: 0, taperY, uMin, uMax });
  };

  const cjkScale = (cap: number) => clamp(cap / 8.2, 0.65, 1.15);

  // Measure string with outline ASCII + app CJK bitmap fallback; unknown glyphs (emoji) are dropped (width 0).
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

  // Filter unsupported characters (emoji) and clip to maxW with compact '..' (chivo's U+2026 glyph renders as a bar at small cap).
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

  // Draw mixed smooth-outline + CJK-bitmap text with optional 4x supersampled blade perspective warp.
  function drawText(
    str: string, x: number, y: number, font: FontCfg, level: number,
    align: 'left' | 'right' | 'center', slotId: string, maxW = 0,
    warp?: TextWarpSpec, warpAnchorX?: number,
  ): number {
    const fit = fitMixed(str, font, maxW);
    const s = fit.s;
    if (!s) return 0;
    const width = measureMixed(s, font);
    const x0 = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    const descRatio = font.kind === 'chakra' ? CHAKRA_DESC / CHAKRA_UPM : font.kind === 'blex' ? BLEX_DESC / BLEX_UPM : CHIVO_DESC / CHIVO_UPM;
    const desc = /[gjpqy,;]/.test(s) ? descRatio * emOfFont(font) : 0;

    if (warp) {
      const anchorX = warpAnchorX ?? x;
      const u0 = x0 - anchorX;
      const u1 = u0 + width;
      const vTop = -font.cap / 2 - 1;
      const vBot = font.cap / 2 + desc + 1;
      const box = drawWarpedRun({
        ctx,
        canvasW: W,
        canvasH: H,
        u0,
        u1,
        v0: vTop,
        v1: vBot,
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

    const base = Math.round(y + font.cap / 2);
    paintMixedOn(ctx, s, x0, base - font.cap / 2, font, col(level));
    R.texts.push({ slot: slotId, text: s, x0, y0: base - font.cap, x1: x0 + width, y1: base + desc, clipped: fit.clipped });
    return width;
  }

  // ---- 3D Milled-Glass Bevel Blade Renderer ------------------------------------------------------------------------
  function drawGlassBlade(
    pts: Pt[],
    opts: { lightSide: 'left' | 'right' | 'top'; glintEdges?: number[]; glintPeak?: number; fillTop?: number; fillBot?: number; meshStep?: number },
  ) {
    const [x0, y0, x1, y1] = polyBounds(pts);
    const inner = insetPoly(pts, 2.4);
    const fillTop = opts.fillTop ?? 1.45;
    const fillBot = opts.fillBot ?? 0.45;

    // 1. Base directional smoked-glass wash (clipped to outer polygon; kept <= L2 so text contrast stays >= 10)
    ctx.save();
    tracePoly(ctx, pts);
    if (c2d.createLinearGradient) {
      const gx0 = opts.lightSide === 'right' ? x1 : opts.lightSide === 'top' ? (x0 + x1) / 2 : x0;
      const gx1 = opts.lightSide === 'right' ? x0 : opts.lightSide === 'top' ? (x0 + x1) / 2 : x1;
      const grad = c2d.createLinearGradient(gx0, y0, gx1, y1);
      grad.addColorStop(0, col(fillTop));
      grad.addColorStop(0.42, col((fillTop + fillBot) * 0.52));
      grad.addColorStop(1, col(fillBot));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = col(Math.round((fillTop + fillBot) / 2));
    }
    ctx.fill();

    // 2. Diagonal micro-mesh glass etching clipped to inner pane
    if (c2d.clip) {
      ctx.save();
      tracePoly(ctx, inner);
      c2d.clip();
      const step = opts.meshStep ?? 5;
      ctx.strokeStyle = col(0.9);
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      const span = (x1 - x0) + (y1 - y0);
      for (let d = -span; d <= span; d += step) {
        ctx.moveTo(x0 + d, y0);
        ctx.lineTo(x0 + d - (y1 - y0), y1);
      }
      ctx.stroke();
      // Subtle cross-etch every 3rd pitch to catch low-level optical sheen
      ctx.strokeStyle = col(0.6);
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (let d = -span; d <= span; d += step * 3) {
        ctx.moveTo(x0 + d, y0);
        ctx.lineTo(x0 + d + (y1 - y0), y1);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Machined 3D bevel ring (between outer and inner polygon) — lit facets brighter, shadowed facets dimmer
    const n = pts.length;
    const lx = opts.lightSide === 'right' ? 0.55 : opts.lightSide === 'top' ? 0 : -0.55;
    const ly = -0.83; // primary specular light from upper outer shoulder
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], ia = inner[i], ib = inner[(i + 1) % n];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      // Outward normal of edge a->b (estimate using midpoint vs inner midpoint)
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const imx = (ia[0] + ib[0]) / 2, imy = (ia[1] + ib[1]) / 2;
      let nx = mx - imx, ny = my - imy;
      const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const ndotl = clamp(nx * lx + ny * ly, -1, 1);

      // Bevel quad fill (gives real solid glass thickness!)
      const quadLevel = 2.0 + Math.max(0, ndotl) * 3.0 + (ndotl < 0 ? 0.3 : 0.6);
      tracePoly(ctx, [a, b, ib, ia]);
      ctx.fillStyle = col(quadLevel);
      ctx.fill();

      // Outer bevel ridge stroke
      const rimLevel = 4.2 + Math.max(0, ndotl) * 4.4;
      ctx.strokeStyle = col(rimLevel);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();

      // Inner chamfer wall stroke
      const inLevel = 2.4 + Math.max(0, -ndotl) * 2.4 + Math.max(0, ndotl) * 1.4;
      ctx.strokeStyle = col(inLevel);
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(ia[0], ia[1]);
      ctx.lineTo(ib[0], ib[1]);
      ctx.stroke();

      // Mitre corner seam connecting outer corner to inner corner
      if (len > 4) {
        ctx.strokeStyle = col(3.6 + Math.max(0, ndotl) * 2.5);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(ia[0], ia[1]);
        ctx.stroke();
      }
    }

    // 4. Specular shoulder glints (gleaming L12-L15 catch-lights along selected bevel edges)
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

  // ---- Draw all 7 Milled-Glass Chassis Blades (compact perimeter frame, dark <= L1 interiors behind text) ----------
  drawGlassBlade(BLADE_TL, { lightSide: 'left', glintEdges: [0, 7], glintPeak: 14, fillTop: 1.25, fillBot: 0.35 });
  drawGlassBlade(BLADE_TR, { lightSide: 'right', glintEdges: [0, 7], glintPeak: 14, fillTop: 1.25, fillBot: 0.35 });
  drawGlassBlade(BLADE_ML, { lightSide: 'left', glintEdges: [0, 9], glintPeak: 12.5, fillTop: 1.15, fillBot: 0.35 });
  drawGlassBlade(BLADE_MR, { lightSide: 'right', glintEdges: [0, 9], glintPeak: 12.5, fillTop: 1.15, fillBot: 0.35 });
  drawGlassBlade(BLADE_BL, { lightSide: 'left', glintEdges: [0, 7], glintPeak: 11.5, fillTop: 1.15, fillBot: 0.35 });
  drawGlassBlade(BLADE_BR, { lightSide: 'right', glintEdges: [0, 7], glintPeak: 11.5, fillTop: 1.15, fillBot: 0.35 });
  drawGlassBlade(BLADE_DOCK, { lightSide: 'top', glintEdges: [0], glintPeak: 13.5, fillTop: 1.25, fillBot: 0.35 });

  // ---- Resolve shown slots -----------------------------------------------------------------------------------------
  const shown = f.design.slots.filter(s => s.show) as PrismChassisSlot[];
  const byRole = (role: PrismChassisSlot['role']) => shown.filter(s => s.role === role).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const res = new Map<string, ResolvedSlot>(shown.map(s => [s.id, f.resolve(s)]));
  const isMissing = (s: PrismChassisSlot, r: ResolvedSlot) => r.text === '--' || s.brightness <= 6;

  // Crisp small geometric separator dot (avoids faint 1-char punctuation runs while staying aligned to blade slope).
  const drawSepDot = (x: number, y: number, level: number, warp?: TextWarpSpec, anchorX = x) => {
    const [dx, dy] = warp ? warp.forward(x - anchorX, 0) : [x, y];
    ctx.fillStyle = col(level);
    ctx.fillRect(Math.round(dx - 0.5), Math.round(dy - 0.5), 1.4, 1.4);
  };

  // ---- 1. Top-Left Blade: Clock, Date, Weather (all converging on BLADE_TL plane toward VP_L) ----------------------
  const clockSlot = byRole('clock')[0];
  if (clockSlot) {
    const r = res.get(clockSlot.id)!;
    const cap = clockSlot.cap ?? 13.5;
    const cy = mode === 'off' ? 24.5 : 21.5;
    const wSpec = makePlaneWarp('left', 23, cy, 0, 50);
    const beforeLen = R.texts.length;
    const w = drawText(r.full, 23, cy, { kind: 'chakra', cap, wt: 600 }, clockSlot.brightness, 'left', clockSlot.id, 50, wSpec, 23);
    const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
    R.slots.push({ id: clockSlot.id, kind: clockSlot.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [23, cy - cap / 2 - 1, 23 + w, cy + cap / 2 + 2] });
  }
  const dateSlot = byRole('date')[0];
  if (dateSlot) {
    const r = res.get(dateSlot.id)!;
    const cap = dateSlot.cap ?? 5.2;
    const label = r.full.toUpperCase();
    const dy = mode === 'off' ? 23.5 : 22;
    const wSpec = makePlaneWarp('left', 76, dy, 0, 76);
    const beforeLen = R.texts.length;
    const w = drawText(label, 76, dy, { kind: 'chakra', cap, wt: 600 }, dateSlot.brightness, 'left', dateSlot.id, 76, wSpec, 76);
    const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
    R.slots.push({ id: dateSlot.id, kind: dateSlot.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [76, dy - cap / 2 - 1, 76 + w, dy + cap / 2 + 2] });
  }
  const wxSlots = byRole('wx');
  if (wxSlots.length) {
    const cap = Math.max(4.8, wxSlots[0].cap ?? 4.8);
    const font: FontCfg = { kind: 'blex', cap, wt: 400 };
    const maxW = 84;
    let pen = 76;
    const y = mode === 'off' ? 34 : 33;
    const wSpec = makePlaneWarp('left', 76, y, 0, maxW);
    wxSlots.forEach((s, i) => {
      const r = res.get(s.id)!;
      if (i === 1) pen += 3;
      else if (i > 1 && pen < 76 + maxW - 5) {
        pen += 2.5;
        drawSepDot(pen, y, lv(s.brightness, -2), wSpec, 76);
        pen += 3.5;
      }
      const val = r.full.toUpperCase();
      const rem = Math.max(0, 76 + maxW - pen);
      const beforeLen = R.texts.length;
      const w = rem > 4 ? drawText(val, pen, y, font, isMissing(s, r) ? Math.min(s.brightness, 5) : s.brightness, 'left', s.id, rem, wSpec, 76) : 0;
      const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      R.slots.push({ id: s.id, kind: s.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [pen, y - cap / 2 - 1, pen + w, y + cap / 2 + 2] });
      pen += w;
    });
  }

  // ---- 2. Top-Right Blade: Alert Pip, Next Meeting, Exchange Countdown (all converging on BLADE_TR toward VP_R) ----
  const mtgIn = byRole('mtg-in')[0];
  const mtgTitle = byRole('mtg-title')[0];
  const hasMtg = !!((mtgIn && res.get(mtgIn.id)?.value !== null) || (mtgTitle && res.get(mtgTitle.id)?.text !== '--' && res.get(mtgTitle.id)?.text !== 'No meetings'));

  // Glowing alert beacon pip on inner-left side of top-right blade (aligned with meeting plane)
  {
    const px = 409, py = 31;
    const pipLvl = hasMtg && (mtgIn?.brightness ?? 12) > 6 ? 15 : 5;
    if (c2d.createRadialGradient) {
      const rg = c2d.createRadialGradient(px, py, 0.4, px, py, 6.8);
      rg.addColorStop(0, gcol(pipLvl, 1));
      rg.addColorStop(0.32, gcol(pipLvl, 0.56));
      rg.addColorStop(0.68, gcol(pipLvl, 0.2));
      rg.addColorStop(1, gcol(pipLvl, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, 6.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = col(Math.max(2, Math.round(pipLvl * 0.45)));
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = col(pipLvl);
    ctx.beginPath();
    ctx.arc(px, py, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (mtgIn || mtgTitle) {
    const y = mode === 'off' ? 23.5 : 18.5;
    const cap = (mtgIn?.cap ?? mtgTitle?.cap ?? 5.2);
    const font: FontCfg = { kind: 'chakra', cap, wt: 600 };
    const rightEdge = 550;
    const leftEdge = 418;
    const avail = rightEdge - leftEdge;
    const wSpec = makePlaneWarp('right', rightEdge, y, -avail, 0);

    const rIn = mtgIn ? res.get(mtgIn.id)! : null;
    const rTitle = mtgTitle ? res.get(mtgTitle.id)! : null;
    const inStr = rIn
      ? (mtgIn!.field === 'meeting.in' ? (rIn.value !== null ? `NEXT ${rIn.full}` : 'NEXT --') : `${rIn.short ? rIn.short + ' ' : ''}${rIn.full}`).toUpperCase()
      : '';
    const titleStr = rTitle ? rTitle.full.toUpperCase() : '';
    const hasSep = Boolean(inStr && titleStr);
    const sepW = hasSep ? 6 : 0;

    const inW = inStr ? measureMixed(inStr, font) : 0;
    const titleBudget = Math.max(24, avail - inW - sepW);
    const fittedTitle = titleStr ? fitMixed(titleStr, font, titleBudget).s : '';
    const titleW = fittedTitle ? measureMixed(fittedTitle, font) : 0;
    const totalW = Math.min(avail, inW + sepW + titleW);
    let pen = rightEdge - totalW;

    if (mtgIn && inStr) {
      const beforeLen = R.texts.length;
      const w = drawText(inStr, pen, y, font, mtgIn.brightness, 'left', mtgIn.id, Math.min(avail, inW + 1), wSpec, rightEdge);
      const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      R.slots.push({ id: mtgIn.id, kind: mtgIn.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [pen, y - cap / 2 - 1, pen + w, y + cap / 2 + 2] });
      pen += w;
    }
    if (hasSep) {
      drawSepDot(pen + sepW / 2, y, lv((mtgIn ?? mtgTitle)!.brightness, -2), wSpec, rightEdge);
      pen += sepW;
    }
    if (mtgTitle && titleStr) {
      const beforeLen = R.texts.length;
      const w = drawText(titleStr, pen, y, font, mtgTitle.brightness, 'left', mtgTitle.id, Math.max(12, rightEdge - pen + 0.5), wSpec, rightEdge);
      const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      R.slots.push({ id: mtgTitle.id, kind: mtgTitle.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [pen, y - cap / 2 - 1, pen + w, y + cap / 2 + 2] });
    }
  }

  const mktSlot = byRole('exchange')[0];
  if (mktSlot) {
    const r = res.get(mktSlot.id)!;
    const cap = Math.max(4.8, mktSlot.cap ?? 4.8);
    const y = mode === 'off' ? 34 : 29.5;
    const label = `${r.short ? r.short.toUpperCase() + ' ' : ''}${r.full.toUpperCase()}`;
    const wSpec = makePlaneWarp('right', 550, y, -116, 0);
    const beforeLen = R.texts.length;
    const w = drawText(label, 550, y, { kind: 'blex', cap, wt: 400 }, mktSlot.brightness, 'right', mktSlot.id, 116, wSpec, 550);
    const tb = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
    R.slots.push({ id: mktSlot.id, kind: mktSlot.kind, box: tb ? [tb.x0, tb.y0, tb.x1, tb.y1] : [550 - w, y - cap / 2 - 1, 550, y + cap / 2 + 2] });
  }

  // ---- 3. Mid-Left Telemetry Rack: 5 Slanted 10-Cell Usage Meters (labels + gauges fanned across y=144 horizon) ----
  const meters = byRole('meter');
  meters.forEach((s, i) => {
    const r = res.get(s.id)!;
    const x0 = 22;
    const rowW = 78;
    const ty = 89 + i * 23;
    const cap = Math.max(4.8, s.cap ?? 4.8);
    const font: FontCfg = { kind: 'blex', cap, wt: 400 };
    const tag = (METER_LABEL[s.field] ?? r.short).toUpperCase();
    const valStr = r.full.toUpperCase();
    const dim = isMissing(s, r);
    const lblLvl = dim ? Math.min(s.brightness, 5) : s.brightness;
    const valLvl = dim ? Math.min(s.brightness, 5) : (r.warn ? 15 : lv(s.brightness, 1));
    const wSpec = makePlaneWarp('left', x0, ty, 0, rowW);
    const rowSlope = prismPlaneSlope('left', x0, ty + 5.6) * perspK;
    const barTaper = prismPlaneTaperY('left', x0) * perspK;

    const lw = drawText(tag, x0, ty, font, lblLvl, 'left', s.id, 44, wSpec, x0);
    drawText(valStr, x0 + lw + 3.5, ty, font, valLvl, 'left', s.id, rowW - lw - 3.5, wSpec, x0);

    // 10 slanted parallelogram cells directly below label, tilted and gently foreshortened onto the exact blade plane.
    const by = ty + 5.6;
    const bh = 4.2;
    const cells = 10;
    const gap = 1.5;
    const slant = 1.6;
    const cw = (rowW - gap * (cells - 1) - slant) / cells;
    const frac = r.value === null ? 0 : clamp((r.value - r.min) / ((r.max - r.min) || 1), 0, 1);
    const exactLit = frac * cells;
    const fullLit = Math.floor(exactLit + 1e-6);
    const partial = exactLit - fullLit;

    for (let c = 0; c < cells; c++) {
      const cx0 = x0 + c * (cw + gap);
      const u0 = cx0 - x0;
      const u1 = cx0 + cw - x0;
      const yOff0 = rowSlope * u0;
      const yOff1 = rowSlope * u1;
      const h0 = bh * clamp(1 + barTaper * u0, 0.8, 1.1);
      const h1 = bh * clamp(1 + barTaper * u1, 0.8, 1.1);
      const cellPts: Pt[] = [
        [cx0 + slant, by + yOff0],
        [cx0 + slant + cw, by + yOff1],
        [cx0 + cw, by + h1 + yOff1],
        [cx0, by + h0 + yOff0],
      ];
      const isFull = r.value !== null && c < fullLit;
      const isPart = r.value !== null && c === fullLit && partial > 0.12;
      const isLeading = (isPart && c === fullLit) || (!isPart && isFull && c === fullLit - 1);
      if (isFull || isPart) {
        const baseLvl = dim ? Math.min(s.brightness, 5) : (r.warn ? 14 : (isLeading ? lv(s.brightness, 1) : lv(s.brightness, -1)));
        tracePoly(ctx, cellPts);
        if (c2d.createLinearGradient) {
          const g = c2d.createLinearGradient(cx0, by + yOff0, cx0, by + h0 + yOff0);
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

    const endShift = rowSlope * rowW;
    R.slots.push({ id: s.id, kind: s.kind, box: [x0, Math.min(ty, ty + endShift) - cap / 2 - 1, x0 + rowW, Math.max(by + bh, by + bh + endShift) + 1] });
  });

  // ---- 4. Mid-Right Markets Blade: 2 Indices + Ticker + Converging Perspective Dividers ----------------------------
  const mrLeft = 474, mrRight = 554, mrW = mrRight - mrLeft;
  const drawDivider = (yAtRight: number) => {
    const slope = prismPlaneSlope('right', mrRight, yAtRight) * perspK;
    ctx.strokeStyle = col(4.2);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(mrLeft, yAtRight + slope * (mrLeft - mrRight));
    ctx.lineTo(mrRight, yAtRight);
    ctx.stroke();
  };

  const idxSlots = byRole('mkt-idx');
  idxSlots.forEach((s, i) => {
    const r = res.get(s.id)!;
    const y = 98 + i * 28;
    const cap = Math.max(4.8, s.cap ?? 4.8);
    const font: FontCfg = { kind: 'blex', cap, wt: 400 };
    const dim = isMissing(s, r);
    const valLvl = dim ? Math.min(s.brightness, 5) : (r.warn ? 15 : lv(s.brightness, 1));
    const lblLvl = dim ? Math.min(s.brightness, 5) : s.brightness;
    const rowSlope = prismPlaneSlope('right', mrRight, y) * perspK;
    const wSpec = makePlaneWarp('right', mrRight, y, -mrW, 0);

    const vw = drawText(r.full.toUpperCase(), mrRight, y, font, valLvl, 'right', s.id, 36, wSpec, mrRight);
    drawText(r.short.toUpperCase(), mrLeft, y, font, lblLvl, 'left', s.id, Math.max(20, mrW - vw - 3), wSpec, mrRight);
    drawDivider(y + 13);
    const dropY = rowSlope * (-mrW);
    R.slots.push({ id: s.id, kind: s.kind, box: [mrLeft, Math.min(y, y + dropY) - cap / 2 - 1, mrRight, Math.max(y, y + dropY) + cap / 2 + 2] });
  });

  const tkPrice = byRole('mkt-price')[0];
  const tkChg = byRole('mkt-chg')[0];
  if (tkPrice || tkChg) {
    const y = 98 + idxSlots.length * 28;
    const cap = Math.max(4.8, tkPrice?.cap ?? tkChg?.cap ?? 4.8);
    const font: FontCfg = { kind: 'blex', cap, wt: 400 };
    const rP = tkPrice ? res.get(tkPrice.id)! : null;
    const rC = tkChg ? res.get(tkChg.id)! : null;
    const rowSlope = prismPlaneSlope('right', mrRight, y) * perspK;
    const wSpec = makePlaneWarp('right', mrRight, y, -mrW, 0);

    const chgText = rC
      ? (rP && rC.short === rP.short ? rC.full : `${rC.short} ${rC.full}`).toUpperCase()
      : '';
    const cw = tkChg && chgText
      ? drawText(chgText, mrRight, y, font, isMissing(tkChg, rC!) ? Math.min(tkChg.brightness, 5) : lv(tkChg.brightness, 1), 'right', tkChg.id, 34, wSpec, mrRight)
      : 0;

    const dropY = rowSlope * (-mrW);
    if (tkPrice && rP) {
      const leftAvail = Math.max(24, mrW - cw - 3);
      let leftStr = `${rP.short} ${rP.full}`.toUpperCase();
      if (measureMixed(leftStr, font) > leftAvail && rP.short.includes(' ')) {
        const shortBase = rP.short.split(' ')[0];
        const compact = `${shortBase} ${rP.full}`.toUpperCase();
        if (measureMixed(compact, font) <= leftAvail) leftStr = compact;
      }
      const pw = drawText(leftStr, mrLeft, y, font, isMissing(tkPrice, rP) ? Math.min(tkPrice.brightness, 5) : tkPrice.brightness, 'left', tkPrice.id, leftAvail, wSpec, mrRight);
      R.slots.push({ id: tkPrice.id, kind: tkPrice.kind, box: [mrLeft, Math.min(y, y + dropY) - cap / 2 - 1, mrLeft + pw, Math.max(y, y + dropY) + cap / 2 + 2] });
    }
    if (tkChg) {
      R.slots.push({ id: tkChg.id, kind: tkChg.kind, box: [mrRight - cw, Math.min(y, y + dropY) - cap / 2 - 1, mrRight, Math.max(y, y + dropY) + cap / 2 + 2] });
    }
    drawDivider(y + 13);
  }

  // ---- 5. Bottom-Left Messages Drawer & Bottom-Right Coding Drawer (all text & icons on converging blade planes) ---
  for (const s of byRole('list')) {
    const isRight = s.x > W / 2;
    const side: 'left' | 'right' = isRight ? 'right' : 'left';
    const x0 = isRight ? 416 : 20;
    const maxW = 140;
    const anchorX = isRight ? x0 + maxW : x0;
    const n = s.lines ?? (s.field === 'feed.coding' ? 2 : 3);
    const cap = Math.max(4.65, s.cap ?? 4.65);
    const font: FontCfg = { kind: 'blex', cap, wt: 400 };
    const items = extractListItems(s.field, f.data).slice(0, n);
    // Slightly tighter flat pitch when Off so 3 flat lines stay comfortably inside the converging drawer bevels.
    const step = n <= 2 ? (mode === 'off' ? 12 : 13.5) : (mode === 'off' ? 9.5 : 11.5);
    const yStart = n <= 2
      ? (mode === 'off' ? 245 : 249.5)
      : (mode === 'off' ? 242 : 246);
    const dim = s.brightness <= 6;
    let minBoxY = H, maxBoxY = 0;

    if (!items.length) {
      const wSpec = makePlaneWarp(side, anchorX, yStart, isRight ? -maxW : 0, isRight ? 0 : maxW);
      drawText('--', x0, yStart, font, Math.min(s.brightness, 5), 'left', s.id, maxW, wSpec, anchorX);
      minBoxY = yStart - cap / 2 - 2;
      maxBoxY = yStart + cap / 2 + 2;
    } else {
      items.forEach((it, idx) => {
        const y = yStart + idx * step;
        const wSpec = makePlaneWarp(side, anchorX, y, isRight ? -maxW : 0, isRight ? 0 : maxW);
        let tx = x0;
        if (it.mark) {
          const [ix, iy] = wSpec ? wSpec.forward((x0 + 3.5) - anchorX, 0) : [x0 + 3.5, y];
          drawAlertIcon(it.mark, ix, iy, dim ? Math.min(s.brightness, 5) : (it.mark === 'wait' ? 15 : lv(s.brightness, 0)));
          tx = x0 + 10;
        }
        const avail = x0 + maxW - tx;
        const headRaw = it.head ? `${it.head}:` : '';
        const body = it.body || '';
        const headLvl = dim ? Math.min(s.brightness, 5) : 15;
        const bodyLvl = dim ? Math.min(s.brightness, 5) : (it.mark === 'wait' ? 15 : s.brightness);

        const beforeLen = R.texts.length;
        if (headRaw && body) {
          const hw = measureMixed(headRaw, font);
          const headCap = Math.min(avail * 0.46, hw);
          const drawnH = drawText(headRaw, tx, y, font, headLvl, 'left', s.id, headCap, wSpec, anchorX);
          const gap = 3;
          const rem = Math.max(0, avail - drawnH - gap);
          if (rem > 8) drawText(body, tx + drawnH + gap, y, font, bodyLvl, 'left', s.id, rem, wSpec, anchorX);
        } else {
          drawText(headRaw || body, tx, y, font, headLvl, 'left', s.id, avail, wSpec, anchorX);
        }
        for (let ti = beforeLen; ti < R.texts.length; ti++) {
          minBoxY = Math.min(minBoxY, R.texts[ti].y0);
          maxBoxY = Math.max(maxBoxY, R.texts[ti].y1);
        }
      });
    }
    if (minBoxY > maxBoxY) { minBoxY = yStart - cap / 2 - 2; maxBoxY = yStart + (n - 1) * step + cap / 2 + 2; }
    R.slots.push({ id: s.id, kind: s.kind, box: [x0, minBoxY - 1, x0 + maxW, maxBoxY + 1] });
  }

  function drawAlertIcon(kind: 'wait' | 'done', cx: number, cy: number, level: number) {
    if (kind === 'wait') {
      const r = 3.0;
      const pts: Pt[] = [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
      tracePoly(ctx, pts);
      ctx.fillStyle = col(level);
      ctx.fill();
      // Facet highlight on upper half of waiting diamond
      ctx.fillStyle = col(Math.min(15, level + 1));
      tracePoly(ctx, [[cx, cy - r], [cx + r * 0.5, cy - r * 0.1], [cx, cy + r * 0.2], [cx - r * 0.5, cy - r * 0.1]]);
      ctx.fill();
    } else {
      ctx.strokeStyle = col(level);
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 2.6, cy + 0.2);
      ctx.lineTo(cx - 0.6, cy + 2.3);
      ctx.lineTo(cx + 3.0, cy - 2.1);
      ctx.stroke();
    }
  }

  // ---- 6. Bottom-Centre Slim Module Dock (aligned flush with bottom lines of BL/BR drawers at y=268) ---------------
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
    const cap = railSlot.cap ?? 5.0;
    const font: FontCfg = { kind: 'chakra', cap, wt: 600 };

    // Specular glint on the dock's top rim directly above the active module
    const bx = centerOf(ballIdx);
    if (c2d.createLinearGradient) {
      const gx0 = clamp(bx - 18, 198, 378), gx1 = clamp(bx + 18, 198, 378);
      const sg = c2d.createLinearGradient(gx0, 241, gx1, 241);
      sg.addColorStop(0, gcol(15, 0));
      sg.addColorStop(0.5, gcol(15, 0.95));
      sg.addColorStop(1, gcol(15, 0));
      ctx.strokeStyle = sg;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx0, 241.3);
      ctx.lineTo(gx1, 241.3);
      ctx.stroke();
    }

    const labelY = 249.5;
    mods.forEach((m, i) => {
      const isBall = i === ballIdx;
      const isOpen = i === modIdx;
      const level = isBall ? 15 : isOpen ? lv(railSlot.brightness, -1) : lv(railSlot.brightness, -1);
      const cx = centerOf(i);
      const tw = drawText(m.toUpperCase(), cx, labelY, font, level, 'center', railSlot.id, sp - 3);
      if (isBall) {
        // Subtle crisp luminous bar directly under active module name
        ctx.fillStyle = col(11);
        ctx.fillRect(Math.round(cx - tw / 2), Math.round(labelY + cap / 2 + 1.8), Math.round(tw), 1);
      }
    });

    // Slim milled recessed horizontal slider channel (y 258..264, centered at y=261)
    ctx.save();
    tracePoly(ctx, DOCK_TRACK);
    if (c2d.createLinearGradient) {
      const tg = c2d.createLinearGradient(0, 258, 0, 264);
      tg.addColorStop(0, col(0.45));
      tg.addColorStop(0.55, col(0.95));
      tg.addColorStop(1, col(1.8));
      ctx.fillStyle = tg;
    } else {
      ctx.fillStyle = col(1);
    }
    ctx.fill();
    ctx.strokeStyle = col(3.2);
    ctx.lineWidth = 0.85;
    tracePoly(ctx, DOCK_TRACK);
    ctx.stroke();
    ctx.strokeStyle = col(7.0);
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(198, 264);
    ctx.lineTo(378, 264);
    ctx.lineTo(382, 261);
    ctx.stroke();
    ctx.strokeStyle = col(2.4);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(200, 261);
    ctx.lineTo(376, 261);
    ctx.stroke();
    ctx.restore();

    // Subtle detent ticks on the track for each module
    for (let i = 0; i < n; i++) {
      const tx = Math.round(centerOf(i));
      ctx.fillStyle = col(i === ballIdx ? 12 : 3.5);
      ctx.fillRect(tx, 259, 1, 4);
    }

    // Faceted glowing crystal prism diamond cursor centered on slim track (y=261)
    drawPrismDiamond(bx, 261);

    R.slots.push({ id: railSlot.id, kind: railSlot.kind, box: [186, 241, 390, 268] });
  }

  function drawPrismDiamond(cx: number, cy: number) {
    const rx = 5.6, ry = 5.0;
    const top: Pt = [cx, cy - ry];
    const right: Pt = [cx + rx, cy];
    const bot: Pt = [cx, cy + ry];
    const left: Pt = [cx - rx, cy];
    // Inner table vertices (cut crystal facets)
    const tTop: Pt = [cx, cy - ry * 0.44];
    const tRight: Pt = [cx + rx * 0.46, cy - ry * 0.04];
    const tBot: Pt = [cx, cy + ry * 0.42];
    const tLeft: Pt = [cx - rx * 0.46, cy - ry * 0.04];

    // Translucent radial crystal halo (sized to the slim 27 px dock so it never raises glass behind the module label)
    if (c2d.createRadialGradient) {
      const g = c2d.createRadialGradient(cx, cy, 1.0, cx, cy, 8.8);
      g.addColorStop(0, gcol(15, 0.72));
      g.addColorStop(0.45, gcol(12, 0.32));
      g.addColorStop(0.8, gcol(8, 0.1));
      g.addColorStop(1, gcol(6, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 8.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4 outer pavilion/crown facets + 2 table facets, each at distinct G2 levels for crisp 3D gem lighting
    const facets: [Pt[], number][] = [
      [[top, tTop, tLeft, left], 15],        // upper-left crown: brightest specular catch
      [[top, right, tRight, tTop], 11.5],    // upper-right crown: medium-bright
      [[left, tLeft, tBot, bot], 9.5],       // lower-left pavilion: mid tone
      [[right, bot, tBot, tRight], 6.5],     // lower-right pavilion: shaded gem facet
      [[tTop, tRight, tLeft], 14.5],         // upper crystal table
      [[tLeft, tRight, tBot], 12],           // lower crystal table
    ];
    for (const [pts, level] of facets) {
      tracePoly(ctx, pts);
      ctx.fillStyle = col(level);
      ctx.fill();
    }

    // Crisp specular crystal edge ridges
    ctx.strokeStyle = col(15);
    ctx.lineWidth = 0.8;
    tracePoly(ctx, [top, right, bot, left]);
    ctx.stroke();
    ctx.strokeStyle = col(13.5);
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
    // Fallback when hudData() populated anonymous waiting entries from codingWaiting count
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

  // Localized box bloom in a bounding box (only raises pixels above threshold, never blurs body text)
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

  // 1. Prism diamond cursor bloom on the bottom dock (centered at y=261)
  const railSlot = (f.design.slots as PrismChassisSlot[]).find(s => s.role === 'rail' && s.show);
  if (railSlot) {
    const n = Math.max(1, f.rail.modules.length);
    const wd = railSlot.w ?? 174;
    const sp = wd / n;
    const bx = Math.round(railSlot.x - wd / 2 + sp * (clamp(Math.round(f.rail.ball), 0, n - 1) + 0.5));
    const by = 261;
    localBloom(bx - 10, by - 8, bx + 10, by + 8, 3, 0.85, 0.45);
  }

  // 2. Top-right alert beacon bloom (centered at 409, 31)
  localBloom(400, 23, 418, 41, 2, 0.85, 0.5);

  // 3. Subtle shoulder glint bloom along top outer bevel corners (high threshold so text stays razor sharp)
  localBloom(12, 4, 96, 20, 2, 0.5, 0.82);
  localBloom(480, 4, 564, 20, 2, 0.5, 0.82);
}
