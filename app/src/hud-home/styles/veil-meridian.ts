// Veil Meridian (track 2, concept 03): curved aperture HUD with thin tapering concave-up top canopy arcs,
// opposing thin left/right curved lines matching the bottom meridian curve, borderless perspective data clusters
// hugging all four arcs, and a crisp solid pearl bead on the bottom meridian rail. Zero glow/bloom anywhere
// (Eugene, 2026-12-12: crisp elements only on 16-level G2).
//
// Perspective text (per-style setting 'Text perspective: Off / Subtle / Full', default 'full'):
// - Off: strictly horizontal text baselines, horizontal bars/dividers, flat canopy, and flat rail labels.
// - Subtle / Full: renders every curved/tilted run at 4x on an offscreen canvas with smooth 16-level optical AA
//   (top canopy wings curving along concave-up topCanopyY, side-panel bars/labels/values/lists/dividers following
//   the curved side lines, bottom meridian rail curving along bottomArcY) while preserving post-warp cap >= 4.5 px.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import { emptyListText } from '../hud-data';
import type { HudStyle, HudStyleFrame, HudTextSize, ResolvedSlot, TextPerspective } from './types';
import { CHAKRA_METRICS, chakraCss, chakraEm } from './veil-meridian/font';
import { arcWarp, bladeWarp, drawWarpedRun, type TextWarpSpec } from './text-warp';

const W = 576;
const H = 288;
const RIGHT_COL_X0 = 416;
const RIGHT_LIST_X0 = 396;

// ---- Aperture curve geometry (576 x 288) ------------------------------------------------
const SIDE_Y0 = 32;
const SIDE_Y1 = 256;
const SIDE_CY = 144;
const SIDE_HALF = 112;

export function leftArcX(y: number): number {
  const t = clamp((y - SIDE_CY) / SIDE_HALF, -1, 1);
  return 28 + 30 * t * t;
}
export function rightArcX(y: number): number {
  return W - leftArcX(y);
}

// Top canopy arcs cradling the compact centered apex clock (concave-up bowl matching concept art g2-source-raw.png:
// lowest beside the clock at y=32, curving steadily upward to y=10 at the outer tips).
const TOP_X_OUTER = 62;
const TOP_X_INNER = 250;
export function topCanopyY(u: number): number {
  const c = 1 - clamp(u, 0, 1);
  return 32 - 22 * c * c;
}

// Bottom meridian arc bowing gently upward across the centre.
const BOT_X0 = 92;
const BOT_X1 = 484;
const BOT_HALF = (BOT_X1 - BOT_X0) / 2;
export function bottomArcY(x: number): number {
  const u = clamp((x - W / 2) / BOT_HALF, -1, 1);
  return 264 + 19 * u * u;
}

// Post-warp small-text cap-height floor preserved across all curved/tilted Blex Mono 400 runs.
export const VEIL_MIN_WARP_CAP = 4.5;

// Radial optical lens slope for side-panel rows following the curved left/right aperture lines:
// Off = strictly flat (0); Subtle = 52%; Full = 100% curved-lens convergence toward the y=144 equator.
const SUBTLE_K = 0.52;
export function crescentSlope(y: number, side: 'left' | 'right', mode: TextPerspective, _cap?: number): number {
  if (mode === 'off') return 0;
  const k = mode === 'full' ? 1 : SUBTLE_K;
  const t = clamp((y - SIDE_CY) / SIDE_HALF, -1, 1);
  const fullSlope = (side === 'left' ? -t : t) * 0.14;
  return fullSlope * k;
}

export function veilSideWarp(mode: TextPerspective, side: 'left' | 'right', x: number, y: number,
  uMin: number, uMax: number): TextWarpSpec | undefined {
  if (mode === 'off') return undefined;
  const taperY = (side === 'left' ? -0.00024 : 0.00024) * (mode === 'subtle' ? SUBTLE_K : 1);
  return bladeWarp(x, y, { slope: crescentSlope(y, side, mode), skewX: 0, taperY, uMin, uMax });
}

export function veilMessageRows(size: HudTextSize = 'normal') {
  const rowH = size === 'larger' ? 17.5 : size === 'large' ? 15 : 13;
  const rows = Math.floor(78 / rowH) + 1;
  const scale = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  return { firstY: 236 - (rows - 1) * rowH, rowH, rows, cap: +(5 * scale).toFixed(2) };
}

// ---- Default slot layout (design-v2 shape, compact scale matching Vector Ledger / Rain Archive) ---
type VeilRole = 'clock' | 'date' | 'canopy' | 'meter' | 'market' | 'list' | 'rail';
type VeilSlotMeta = {
  role: VeilRole;
  row?: string;
  order?: number;
  align?: 'left' | 'right' | 'center';
  cap: number;
  sep?: string;
  upper?: boolean;
  prefix?: string;
  step?: number;
  w?: number;
  lines?: number;
};
export type VeilSlot = HudSlot & Partial<VeilSlotMeta>;

const makeSlot = (
  base: Partial<VeilSlot> & Pick<VeilSlot, 'id' | 'kind' | 'field' | 'x' | 'y' | 'brightness'>,
): VeilSlot => ({
  params: {},
  scale: 1,
  line: 0,
  font: '',
  labelFont: '',
  weight: 0,
  mirror: '',
  style: base.kind === 'bar' ? 'solid' : base.kind === 'list' ? (base.align === 'right' ? 'right' : 'left') : base.kind === 'modules' ? 'rail' : 'plain',
  show: true,
  ...(base.kind === 'readout' ? { w: 108, label: false } : {}),
  ...(base.kind === 'bar' ? { w: 72, h: 3 } : {}),
  ...(base.kind === 'list' ? { w: 128, lines: 3, title: false } : {}),
  ...(base.kind === 'modules' ? { w: 184 } : {}),
  ...base,
}) as VeilSlot;

export const VEIL_MERIDIAN_SLOTS: VeilSlot[] = [
  // Centre apex: compact hero clock (13.5 px) & date (4.8 px)
  makeSlot({ id: 'time', kind: 'readout', field: 'time.clock', role: 'clock', group: 'centre:clock', x: 288, y: 21, w: 60, cap: 13.5, brightness: 15 }),
  makeSlot({ id: 'date', kind: 'readout', field: 'date', role: 'date', group: 'centre:clock', x: 288, y: 36, w: 80, cap: 4.8, brightness: 15 }),

  // Upper-left canopy: weather (temp · cond · humidity)
  makeSlot({ id: 'wx1', kind: 'readout', field: 'weather.temp', role: 'canopy', group: 'upperLeft:header', row: 'topL', order: 0, align: 'right', x: 152, y: 20, w: 36, cap: 5.0, brightness: 15, sep: ' · ' }),
  makeSlot({ id: 'wx2', kind: 'readout', field: 'weather.cond', role: 'canopy', group: 'upperLeft:header', row: 'topL', order: 1, align: 'right', x: 174, y: 20, w: 46, cap: 5.0, brightness: 15, sep: ' · ' }),
  makeSlot({ id: 'wx3', kind: 'readout', field: 'weather.humidity', role: 'canopy', group: 'upperLeft:header', row: 'topL', order: 2, align: 'right', x: 194, y: 20, w: 36, cap: 5.0, brightness: 15, sep: ' · ' }),

  // Upper-right canopy: next meeting countdown & title
  makeSlot({ id: 'mtg1', kind: 'readout', field: 'meeting.in', role: 'canopy', group: 'upperRight:header', row: 'topR', order: 0, align: 'left', x: 386, y: 20, w: 54, cap: 5.0, brightness: 15, prefix: 'NEXT ', sep: ' · ' }),
  makeSlot({ id: 'mtg2', kind: 'readout', field: 'meeting.title', role: 'canopy', group: 'upperRight:header', row: 'topR', order: 1, align: 'left', x: 432, y: 20, w: 94, cap: 5.0, brightness: 15, upper: true, sep: ' · ' }),

  // Middle-left: 5 compact LLM usage bars (Blex Mono 400 5.0 px, 16 px pitch; follows left curve in Subtle/Full)
  makeSlot({ id: 'u1', kind: 'bar', field: 'claude.5h', role: 'meter', group: 'middleLeft:bars', x: 76, y: 66, w: 72, h: 3, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'u2', kind: 'bar', field: 'claude.week', role: 'meter', group: 'middleLeft:bars', x: 73, y: 82, w: 72, h: 3, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'u3', kind: 'bar', field: 'codex.week', role: 'meter', group: 'middleLeft:bars', x: 71, y: 98, w: 72, h: 3, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'u4', kind: 'bar', field: 'cursor.plan', role: 'meter', group: 'middleLeft:bars', x: 71, y: 114, w: 72, h: 3, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'u5', kind: 'bar', field: 'agy.gemini.week', role: 'meter', group: 'middleLeft:bars', x: 73, y: 130, w: 72, h: 3, cap: 5.0, brightness: 15 }),

  // Lower-left: newest rolling messages (7 lines, Blex Mono 400 5.0 px, 13 px pitch; follows lower-left curve in Subtle/Full)
  makeSlot({ id: 'msgs', kind: 'list', field: 'feed.messages', role: 'list', group: 'lowerLeft:list', align: 'left', x: 102, y: 158, w: 148, lines: 7, step: 13, cap: 5.0, brightness: 15 }),

  // Middle-right: compact markets glance (Blex Mono 400 5.0 px, 16 px pitch; aligned with u2..u5, follows right curve in Subtle/Full)
  makeSlot({ id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, role: 'market', group: 'middleRight:block', row: 'm1', align: 'right', x: 486, y: 82, w: 104, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'ix1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, role: 'market', group: 'middleRight:block', row: 'm2', align: 'right', x: 486, y: 98, w: 104, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'ix2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, role: 'market', group: 'middleRight:block', row: 'm3', align: 'right', x: 486, y: 114, w: 104, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'tk1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, role: 'market', group: 'middleRight:block', row: 'm4', order: 0, align: 'right', x: 472, y: 130, w: 60, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'tk2', kind: 'readout', field: 'ticker.change', params: { ticker: 'NVDA' }, role: 'market', group: 'middleRight:block', row: 'm4', order: 1, align: 'right', x: 514, y: 130, w: 46, cap: 5.0, brightness: 15 }),

  // Lower-right: newest coding messages (6 lines, Blex Mono 400 5.0 px, 13 px pitch; mirrors msgs along lower-right curve in Subtle/Full)
  makeSlot({ id: 'code', kind: 'list', field: 'feed.codingMessages', role: 'list', group: 'lowerRight:list', align: 'right', x: 486, y: 158, w: 140, lines: 6, step: 13, cap: 5.0, brightness: 15 }),

  // Module bar (compact 5.8 px cap, 6.2 px selected, 184 px span; curves along meridian arc)
  makeSlot({ id: 'modules', kind: 'modules', field: 'modules', role: 'rail', group: ':rail', x: 288, y: 254, w: 184, cap: 5.8, brightness: 15 }),
];

// Fallback slot metadata table keyed by slot id (survives validateDesign stripping custom keys).
const SLOT_META: Record<string, VeilSlotMeta> = Object.fromEntries(
  VEIL_MERIDIAN_SLOTS.map(s => [s.id, {
    role: s.role!,
    row: s.row,
    order: s.order,
    align: s.align,
    cap: s.cap!,
    sep: s.sep,
    upper: s.upper,
    prefix: s.prefix,
    step: s.step,
    w: s.w as number | undefined,
    lines: s.lines as number | undefined,
  }]),
);

export const VEIL_MERIDIAN_DESIGN: HudDesign = {
  version: 2,
  name: 'Veil Meridian',
  canvas: { w: W, h: H },
  global: {
    ink: '#4dff7a',
    render: 'smooth',
    line: 1,
    font: 'blexmono',
    fontSize: 4.5,
    weight: 400,
    labelFont: 'blexmono',
    labelSize: 4.5,
    labelWeight: 400,
    glow: false,
    glowSize: 0,
    safe: 4,
    keepClear: { w: 192, h: 120 },
  },
  slots: VEIL_MERIDIAN_SLOTS,
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lv = (b: number, d: number) => clamp(Math.round(b + d), 1, 15);
const dimTrack = (b: number) => clamp(Math.round(b * 0.25), 1, 4);

// ---- Pixel fallback table cache (CJK_12 + Latin-1 from frame.hud.FONTS) ----------------
type PixelGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
type ParsedPixelFont = { ascent: number; height: number; map: Map<number, PixelGlyph> };
const parsedPixelCache = new WeakMap<HudPixelFont, ParsedPixelFont>();

function pixelFallbackFont(hud: HudRenderer): ParsedPixelFont | null {
  const f = hud.FONTS.terminus ?? Object.values(hud.FONTS)[0];
  if (!f) return null;
  const cached = parsedPixelCache.get(f);
  if (cached) return cached;
  const map = new Map<number, PixelGlyph>();
  for (const entry of f.glyphs.split(';')) {
    const colon = entry.indexOf(':');
    if (colon < 0) continue;
    const code = parseInt(entry.slice(0, colon), 16);
    const p = entry.slice(colon + 1).split(',');
    if (p.length < 6) continue;
    const w = +p[1], h = +p[2], bits = 8 * Math.ceil(w / 8), digits = bits / 4;
    const rows: number[] = [];
    for (let i = 0; i < h; i++) rows.push(parseInt(p[5].slice(i * digits, i * digits + digits), 16) || 0);
    map.set(code, { adv: +p[0], w, h, xo: +p[3], yo: +p[4], rows, bits });
  }
  const out = { ascent: f.ascent, height: f.height, map };
  parsedPixelCache.set(f, out);
  return out;
}

// ---- Font measurement, sanitization, and hybrid outline+CJK rendering ------------------
type LocalFont = { family: 'chakra' | 'blexmono' | 'robotomono'; cap: number; wt?: number };

function outlineAdvanceUnits(family: LocalFont['family'], cp: number, hud: HudRenderer): number | null {
  if (family === 'chakra') {
    const u = CHAKRA_METRICS.adv[cp];
    return u !== undefined ? u : null;
  }
  const vf = hud.VFONTS[family];
  if (!vf) return null;
  const u = vf.adv[cp.toString(16)];
  return typeof u === 'number' ? u : null;
}

function outlineScale(family: LocalFont['family'], cap: number, hud: HudRenderer): number {
  if (family === 'chakra') return chakraEm(cap) / CHAKRA_METRICS.upm;
  const vf = hud.VFONTS[family];
  if (!vf) return cap / 700;
  return (cap * vf.upm / vf.cap) / vf.upm;
}

function outlineCss(font: LocalFont, frame: HudStyleFrame): string {
  if (font.family === 'chakra') return chakraCss(font.cap);
  return frame.css({ id: font.family, cap: font.cap, wt: font.wt ?? 400 });
}

function sanitizeText(raw: string, family: LocalFont['family'], hud: HudRenderer, fallback: ParsedPixelFont | null): string {
  let out = '';
  for (const ch of Array.from(String(raw ?? ''))) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x20 || outlineAdvanceUnits(family, cp, hud) !== null || fallback?.map.has(cp)) {
      out += ch;
    }
  }
  return out;
}

function measureLocal(str: string, font: LocalFont, hud: HudRenderer, fallback: ParsedPixelFont | null): number {
  const sc = outlineScale(font.family, font.cap, hud);
  let width = 0;
  for (const ch of Array.from(str)) {
    const cp = ch.codePointAt(0)!;
    const u = outlineAdvanceUnits(font.family, cp, hud);
    if (u !== null) {
      width += u * sc;
    } else {
      const g = fallback?.map.get(cp);
      if (g) width += g.adv;
    }
  }
  return width;
}

function fitLocal(raw: string, font: LocalFont, maxW: number, hud: HudRenderer, fallback: ParsedPixelFont | null): { s: string; clipped: boolean } {
  const clean = sanitizeText(raw, font.family, hud, fallback);
  if (!(maxW > 0) || measureLocal(clean, font, hud, fallback) <= maxW) return { s: clean, clipped: false };
  const ell = '…';
  const chars = Array.from(clean);
  while (chars.length && measureLocal(chars.join('').trimEnd() + ell, font, hud, fallback) > maxW) chars.pop();
  return { s: chars.length ? chars.join('').trimEnd() + ell : '', clipped: true };
}

function parseHexInk(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x4dff7a;
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export function veilMeridian(_hud?: HudRenderer): HudStyle {
  return {
    id: 'veil-meridian',
    name: 'Veil Meridian',
    track: 2,
    design: VEIL_MERIDIAN_DESIGN,
    resetLabel: 'Veil Meridian',
    perspective: true,
    draw,
    post,
  };
}

type Piece = { text: string; level: number; weatherSlot?: string };

function draw(ctx: HudContext, f: HudStyleFrame): HudReport {
  const R: HudReport = { slots: [], texts: [], warnings: [] };
  const fallback = pixelFallbackFont(f.hud);
  const mode: TextPerspective = f.perspective ?? 'full';
  const size: HudTextSize = f.textSize ?? 'normal';
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const isLarger = size === 'larger';
  const perspK = mode === 'off' ? 0 : mode === 'subtle' ? SUBTLE_K : 1;
  const baseInk = parseHexInk(f.design.global.ink);
  const levelRgb = (level: number): [number, number, number] => {
    const k = clamp(Math.round(level), 0, 15) / 15;
    return [Math.round(baseInk[0] * k), Math.round(baseInk[1] * k), Math.round(baseInk[2] * k)];
  };

  // Build side-curve perspective warp for any left/right side element (bars, labels, markets, lists).
  // Strictly vertical stems (skewX = 0) and gentle projective taper keeping post-warp cap >= 4.5 px everywhere.
  const makeSideWarp = (side: 'left' | 'right', x: number, y: number, uMin: number, uMax: number) =>
    veilSideWarp(mode, side, x, y, uMin, uMax);

  const px = (x: number, y: number, w: number, h: number, level: number) => {
    ctx.fillStyle = f.ink(level);
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };

  // Core hybrid outline+CJK run painter targeting any 2D context (either main canvas or 4x scratch canvas).
  // Uses a single clean fillText pass (matching Rain Archive's Blex Mono 400 recipe) so thin 1px stems
  // and lowercase counters stay sharp and open on the 576x288 G2 display.
  const paintHybridRun = (
    target: { fillStyle: unknown; font: string; textBaseline: string; textAlign: string; fontKerning?: string; fillText(t: string, x: number, y: number): void; fillRect(x: number, y: number, w: number, h: number): void },
    s: string,
    x0: number,
    yMid: number,
    font: LocalFont,
    fillCss: string,
  ): boolean => {
    const base = yMid + font.cap / 2;
    const sc = outlineScale(font.family, font.cap, f.hud);
    const css = outlineCss(font, f);

    target.fillStyle = fillCss;
    target.font = css;
    target.textBaseline = 'alphabetic';
    target.textAlign = 'left';
    target.fontKerning = 'none';

    let pen = x0;
    let run = '';
    let runX = x0;
    let hasFallback = false;

    const flushRun = () => {
      if (!run) return;
      target.fillText(run, runX, base);
      run = '';
    };

    for (const ch of Array.from(s)) {
      const cp = ch.codePointAt(0)!;
      const u = outlineAdvanceUnits(font.family, cp, f.hud);
      if (u !== null) {
        if (!run) runX = pen;
        run += ch;
        pen += u * sc;
      } else {
        flushRun();
        const g = fallback?.map.get(cp);
        if (g) {
          hasFallback = true;
          const gx0 = pen + g.xo;
          const gy0 = yMid - g.h / 2;
          for (let rowIdx = 0; rowIdx < g.h; rowIdx++) {
            const rowBits = g.rows[rowIdx];
            if (!rowBits) continue;
            for (let col = 0; col < g.w; col++) {
              if (!((rowBits >>> (g.bits - 1 - col)) & 1)) continue;
              let end = col;
              while (end + 1 < g.w && ((rowBits >>> (g.bits - 2 - end)) & 1)) end++;
              target.fillRect(gx0 + col, gy0 + rowIdx, end - col + 1, 1);
              col = end;
            }
          }
          pen += g.adv;
        }
      }
    }
    flushRun();
    return hasFallback;
  };

  // Draw hybrid smooth outline text with bundled CJK pixel fallback and optional 4x supersampled warp.
  const drawText = (
    raw: string,
    x: number,
    y: number,
    font: LocalFont,
    level: number,
    align: 'left' | 'right' | 'center',
    slotId: string,
    maxW = 0,
    warp?: TextWarpSpec,
    warpAnchorX?: number,
  ): number => {
    const weather = f.hud.fitWeatherSummary(raw, maxW, text => measureLocal(text, font, f.hud, fallback));
    if (weather && weather.scale < 1) font = { ...font, cap: font.cap * weather.scale };
    const fitted = weather ?? fitLocal(raw, font, maxW, f.hud, fallback);
    const s = fitted.s;
    if (!s) return 0;
    const width = measureLocal(s, font, f.hud, fallback);
    const x0 = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    const hasCjk = Array.from(s).some(ch => outlineAdvanceUnits(font.family, ch.codePointAt(0)!, f.hud) === null);
    const vTop = hasCjk ? -Math.max(font.cap / 2, 6) : -font.cap / 2;
    const vBot = hasCjk ? Math.max(font.cap / 2 + Math.ceil(font.cap * 0.3), 6) : font.cap / 2 + Math.ceil(font.cap * 0.3);

    if (warp) {
      const anchorX = warpAnchorX ?? x;
      const u0 = x0 - anchorX;
      const u1 = u0 + width;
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
        renderAt4x: sctx => { paintHybridRun(sctx, s, u0, 0, font, '#ffffff'); },
        fallbackDraw: () => {
          const [fx, fy] = warp.forward(u0, 0);
          paintHybridRun(ctx, s, fx, fy, font, f.ink(level));
        },
      });
      if (s.trim()) {
        R.texts.push({ slot: slotId, text: s, x0: box[0], y0: box[1], x1: box[2], y1: box[3], clipped: fitted.clipped });
      }
      return width;
    }

    const base = Math.round(y + font.cap / 2);
    const hasFallback = paintHybridRun(ctx, s, x0, base - font.cap / 2, font, f.ink(level));
    const yTop = hasFallback ? Math.min(base - font.cap, Math.round(y - 6)) : base - font.cap;
    const yBot = hasFallback ? Math.max(base + Math.ceil(font.cap * 0.3), Math.round(y + 6)) : base + Math.ceil(font.cap * 0.3);
    if (s.trim()) {
      R.texts.push({ slot: slotId, text: s, x0, y0: yTop, x1: x0 + width, y1: yBot, clipped: fitted.clipped });
    }
    return width;
  };

  // Draw a multi-piece line with independent brightness levels, safe truncation, and optional warp.
  const drawPieces = (
    piecesInput: Piece[],
    x: number,
    y: number,
    font: LocalFont,
    align: 'left' | 'right',
    slotId: string,
    maxW: number,
    shrinkIdx = 0,
    warp?: TextWarpSpec,
    warpAnchorX?: number,
  ): [number, number, number, number] => {
    const pieces = piecesInput
      .map(p => ({ ...p, text: sanitizeText(p.text, font.family, f.hud, fallback) }))
      .filter(p => p.text.length > 0);
    if (!pieces.length) return [x, y - font.cap / 2, x, y + font.cap / 2];

    const widths = pieces.map(p => measureLocal(p.text, font, f.hud, fallback));
    let total = widths.reduce((a, b) => a + b, 0);

    if (maxW > 0 && total > maxW) {
      const idx = clamp(shrinkIdx, 0, pieces.length - 1);
      const others = total - widths[idx];
      const room = Math.max(8, maxW - others);
      const cut = fitLocal(pieces[idx].text, font, room, f.hud, fallback).s;
      pieces[idx] = { ...pieces[idx], text: cut };
      widths[idx] = measureLocal(cut, font, f.hud, fallback);
      total = widths.reduce((a, b) => a + b, 0);

      for (let i = pieces.length - 1; i >= 0 && total > maxW; i--) {
        const rest = total - widths[i];
        const allow = Math.max(0, maxW - rest);
        const trimmed = allow >= 6 ? fitLocal(pieces[i].text, font, allow, f.hud, fallback).s : '';
        pieces[i] = { ...pieces[i], text: trimmed };
        widths[i] = measureLocal(trimmed, font, f.hud, fallback);
        total = widths.reduce((a, b) => a + b, 0);
      }
    }

    let pen = align === 'right' ? x - total : x;
    const xStart = pen;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let i = 0; i < pieces.length; i++) {
      if (!pieces[i].text) continue;
      const beforeLen = R.texts.length;
      drawText(pieces[i].text, pen, y, font, pieces[i].level, 'left', pieces[i].weatherSlot ?? slotId, 0, warp, warpAnchorX ?? x);
      if (R.texts.length > beforeLen) {
        const t = R.texts[R.texts.length - 1];
        bx0 = Math.min(bx0, t.x0); by0 = Math.min(by0, t.y0);
        bx1 = Math.max(bx1, t.x1); by1 = Math.max(by1, t.y1);
      }
      pen += widths[i];
    }
    if (bx0 === Infinity) return [xStart, y - font.cap / 2 - 1, xStart + total, y + font.cap / 2 + 2];
    return [bx0, by0, bx1, by1];
  };

  // ---- 1. Curved Veil Aperture Arcs (anti-aliased, tapering smoothly at tips) -----------
  const strokeTaperedCurve = (
    steps: number,
    pointAt: (t: number) => [number, number],
    levelAt: (t: number) => number,
    widthAt: (t: number) => number,
  ) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const tm = (t0 + t1) / 2;
      const l = levelAt(tm);
      if (l < 0.5) continue;
      const [x0, y0] = pointAt(t0);
      const [x1, y1] = pointAt(t1);
      ctx.strokeStyle = f.ink(Math.round(l));
      ctx.lineWidth = widthAt(tm);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  };

  // Top canopy arcs (left & right crisp symmetric concave-up wings cradling the clock; no secondary glow sheen)
  const canopySpan = TOP_X_INNER - TOP_X_OUTER;
  const canopyLevel = (u: number) => {
    const fadeIn = Math.pow(clamp(u / 0.88, 0, 1), 1.35);
    const tipSoft = u > 0.92 ? 1 - (u - 0.92) / 0.08 * 0.35 : 1;
    return clamp(9.5 * fadeIn * tipSoft, 1, 10);
  };
  const canopyWidth = (u: number) => 0.5 + 1.0 * Math.pow(clamp(u, 0, 1), 1.1);
  strokeTaperedCurve(44, u => [TOP_X_OUTER + canopySpan * u, topCanopyY(u)], canopyLevel, canopyWidth);
  strokeTaperedCurve(44, u => [W - (TOP_X_OUTER + canopySpan * u), topCanopyY(u)], canopyLevel, canopyWidth);

  // Left & right thin curved lines (exact same tapered curve style as the bottom meridian curve; no side fade glow)
  const sideLevel = (t: number) => { const s = 2 * t - 1; return clamp(9.5 * Math.pow(Math.max(0, 1 - s * s), 1.25), 0, 10); };
  const sideWidth = (t: number) => { const s = 2 * t - 1; return 0.5 + 1.05 * Math.max(0, 1 - s * s); };
  strokeTaperedCurve(56, t => { const y = SIDE_Y0 + (SIDE_Y1 - SIDE_Y0) * t; return [leftArcX(y), y]; }, sideLevel, sideWidth);
  strokeTaperedCurve(56, t => { const y = SIDE_Y0 + (SIDE_Y1 - SIDE_Y0) * t; return [rightArcX(y), y]; }, sideLevel, sideWidth);

  // Bottom meridian arc
  strokeTaperedCurve(
    56,
    t => { const x = BOT_X0 + (BOT_X1 - BOT_X0) * t; return [x, bottomArcY(x)]; },
    t => { const u = 2 * t - 1; return clamp(9.5 * Math.pow(Math.max(0, 1 - u * u), 1.25), 0, 10); },
    t => { const u = 2 * t - 1; return 0.5 + 1.05 * Math.max(0, 1 - u * u); },
  );

  // ---- 2. Resolve & group slots ---------------------------------------------------------
  const metaOf = (s: HudSlot): VeilSlotMeta => {
    const v = s as VeilSlot;
    const m = SLOT_META[s.id];
    return {
      role: v.role ?? m?.role ?? (s.kind === 'modules' ? 'rail' : s.kind === 'bar' ? 'meter' : s.kind === 'list' ? 'list' : 'canopy'),
      row: v.row ?? m?.row,
      order: v.order ?? m?.order ?? 0,
      align: v.align ?? m?.align ?? (s.x > W / 2 ? 'right' : 'left'),
      cap: v.cap ?? m?.cap ?? 4.8,
      sep: v.sep ?? m?.sep,
      upper: v.upper ?? m?.upper,
      prefix: v.prefix ?? m?.prefix,
      step: v.step ?? m?.step,
      w: (v.w as number | undefined) ?? m?.w,
      lines: (v.lines as number | undefined) ?? m?.lines,
    };
  };

  const shown = f.design.slots.filter(s => s.show);
  const res = new Map<string, ResolvedSlot>(shown.map(s => [s.id, f.resolve(s)]));

  const canopyRows = new Map<string, { slot: HudSlot; meta: VeilSlotMeta }[]>();
  const marketRows = new Map<string, { slot: HudSlot; meta: VeilSlotMeta }[]>();
  let meterIdx = 0;

  for (const s of shown) {
    const meta = metaOf(s);
    if (meta.role === 'canopy') {
      const key = meta.row ?? s.id;
      canopyRows.set(key, [...(canopyRows.get(key) ?? []), { slot: s, meta }]);
      continue;
    }
    if (meta.role === 'market') {
      const key = meta.row ?? s.id;
      marketRows.set(key, [...(marketRows.get(key) ?? []), { slot: s, meta }]);
      continue;
    }
    if (meta.role === 'clock') {
      const r = res.get(s.id)!;
      const font: LocalFont = { family: 'chakra', cap: meta.cap };
      const tw = drawText(r.full, s.x, s.y, font, r.warn ? 15 : s.brightness, 'center', s.id, 92);
      R.slots.push({ id: s.id, kind: s.kind, box: [s.x - tw / 2, s.y - meta.cap / 2 - 1, s.x + tw / 2, s.y + meta.cap / 2 + 2] });
    } else if (meta.role === 'date') {
      const r = res.get(s.id)!;
      const font: LocalFont = { family: 'chakra', cap: meta.cap };
      const tw = drawText(r.full.toUpperCase(), s.x, s.y, font, r.warn ? 15 : s.brightness, 'center', s.id, 96);
      R.slots.push({ id: s.id, kind: s.kind, box: [s.x - tw / 2, s.y - meta.cap / 2 - 1, s.x + tw / 2, s.y + meta.cap / 2 + 2] });
    } else if (meta.role === 'meter') {
      R.slots.push({ id: s.id, kind: s.kind, box: drawMeter(s, meta, res.get(s.id)!, meterIdx++) });
    } else if (meta.role === 'list') {
      R.slots.push({ id: s.id, kind: s.kind, box: drawList(s, meta) });
    } else if (meta.role === 'rail') {
      R.slots.push({ id: s.id, kind: s.kind, box: drawRail(s, meta) });
    }
  }

  // ---- 3. Top Canopy Wings (Weather Left, Next Meeting Right, following canopy arcs) ----
  for (const [rowKey, entries] of canopyRows.entries()) {
    entries.sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0));
    const first = entries[0];
    const isLeftWing = rowKey === 'topL' || first.meta.align === 'right';
    const canopyCap = +(first.meta.cap * k).toFixed(2);
    const font: LocalFont = { family: 'chakra', cap: canopyCap };
    const pieces: Piece[] = [];

    entries.forEach(({ slot: c, meta }, idx) => {
      const r = res.get(c.id)!;
      let val = r.full;
      if (meta.upper) val = val.toUpperCase();
      if (meta.prefix && c.field === 'meeting.in') {
        val = r.value !== null ? `${meta.prefix}${val}` : val;
      } else if (
        !['weather.temp', 'weather.feels', 'weather.cond', 'weather.summary', 'weather.humidity', 'meeting.in', 'meeting.title', 'time.clock', 'date'].includes(c.field) &&
        r.short
      ) {
        val = `${r.short} ${val}`;
      }
      const separator = idx > 0 ? (meta.sep ?? ' · ') : '';
      if (r.id === 'weather.summary') {
        // Reserve the nominal width of each cell when this wing has multiple summaries.
        const measure = (text: string) => measureLocal(text, font, f.hud, fallback);
        const budget = entries.some(({ slot }) => slot.id !== c.id && slot.field === 'weather.summary') ? Number(c.w) : 70;
        val = f.hud.fitWeatherSummary(val, budget - measure(separator), measure)?.s ?? val;
      }
      pieces.push({ text: `${separator}${val}`, level: r.warn ? 15 : (c.brightness <= 6 ? c.brightness : 15),
        ...(r.id === 'weather.summary' && { weatherSlot: c.id }) });
    });

    const anchorX = isLeftWing ? 246 : 330;
    const maxW = isLeftWing ? 136 : 152;
    const shrinkIdx = isLeftWing ? 0 : pieces.length - 1;
    let canopyWarp: TextWarpSpec | undefined;
    let baseY = first.slot.y;
    if (perspK > 0) {
      // Curve top-left weather & top-right meeting smoothly along concave-up topCanopyY (7.5 px above the arc, matching concept).
      const anchorU = clamp((anchorX <= W / 2 ? anchorX - TOP_X_OUTER : W - TOP_X_OUTER - anchorX) / canopySpan, 0, 1);
      const anchorArcY = topCanopyY(anchorU);
      const lift = 7.5;
      baseY = first.slot.y + perspK * (anchorArcY - lift - first.slot.y);
      const wingY = (x: number) => {
        const u = isLeftWing
          ? clamp((x - TOP_X_OUTER) / canopySpan, 0, 1)
          : clamp((W - TOP_X_OUTER - x) / canopySpan, 0, 1);
        return baseY + perspK * (topCanopyY(u) - anchorArcY);
      };
      canopyWarp = arcWarp(anchorX, wingY, { normalTilt: mode === 'full' ? 0.85 : 0.48 });
    }
    const box = drawPieces(pieces, anchorX, baseY, font, isLeftWing ? 'right' : 'left', first.slot.id, maxW, shrinkIdx, canopyWarp, anchorX);
    for (const { slot: c } of entries) R.slots.push({ id: c.id, kind: c.kind, box });
  }

  // ---- 4. Right Side Markets Glance (follows right curve in Subtle/Full; flat in Off) ---
  const marketOrder = [...marketRows.entries()].sort((a, b) => a[1][0].slot.y - b[1][0].slot.y);
  marketOrder.forEach(([, entries], rowIdx) => {
    entries.sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0));
    const first = entries[0];
    const y = first.slot.y;
    const x1 = Math.round(rightArcX(y) - 16);
    const x0 = RIGHT_COL_X0;
    const rowW = Math.max(60, x1 - x0);
    const mktCap = +(first.meta.cap * k).toFixed(2);
    const font: LocalFont = { family: 'blexmono', cap: mktCap };
    const slope = crescentSlope(y, 'right', mode);
    const warp = makeSideWarp('right', x1, y, -rowW, 0);

    let rowBox: [number, number, number, number];
    if (entries.length === 1) {
      const { slot: c } = first;
      const r = res.get(c.id)!;
      const label = (r.short || c.field).toUpperCase();
      let value = formatMarketVal(r);
      if (size !== 'normal' && value.endsWith('%') && measureLocal(label, font, f.hud, fallback) + 3 + measureLocal(value, font, f.hud, fallback) > rowW) {
        value = value.slice(0, -1);
      }
      const valNeed = measureLocal(value, font, f.hud, fallback);
      const lblMax = size === 'normal' ? rowW * 0.56 : Math.max(24, Math.min(rowW * 0.62, rowW - valNeed - 3));
      const labelW = drawText(label, x0, y, font, c.brightness <= 6 ? c.brightness : 15, 'left', c.id, lblMax, warp, x1);
      const valMax = Math.max(24, rowW - labelW - 3);
      drawText(value, x1, y, font, c.brightness <= 6 ? c.brightness : 15, 'right', c.id, valMax, warp, x1);
      const dropY = slope * (-rowW);
      rowBox = [x0, Math.min(y, y + dropY) - mktCap / 2 - 1, x1, Math.max(y, y + dropY) + mktCap / 2 + 2];
      R.slots.push({ id: c.id, kind: c.kind, box: rowBox });
    } else {
      const r0 = res.get(entries[0].slot.id)!;
      const r1 = res.get(entries[1].slot.id)!;
      const sameShort = r0.short && r0.short === r1.short;
      const b0 = entries[0].slot.brightness;
      const b1 = entries[1].slot.brightness;
      if (r0.id === 'weather.summary' || r1.id === 'weather.summary') {
        const left = entries[0].slot, right = entries[1].slot;
        const measure = (text: string) => measureLocal(text, font, f.hud, fallback);
        const leftText = r0.id === 'weather.summary' ? r0.full : `${r0.short} ${formatMarketVal(r0)}`;
        const rightText = r1.id === 'weather.summary' ? r1.full : formatMarketVal(r1);
        const leftBudget = Math.min(Math.max(rowW * 0.45, rowW - measure(rightText) - 3), rowW - 30);
        const leftWidth = drawText(leftText, x0, y, font, b0, 'left', left.id, leftBudget, warp, x1);
        drawText(rightText, x1, y, font, b1, 'right', right.id, rowW - leftWidth - 3, warp, x1);
      } else if (sameShort) {
        let label = compactTickerLabel(r0.short);
        let chgStr = formatMarketVal(r1);
        let combined = `${formatCompactPrice(r0)} ${chgStr}`;
        if (size !== 'normal' && measureLocal(label, font, f.hud, fallback) + 3 + measureLocal(combined, font, f.hud, fallback) > rowW) {
          if (label.includes(' ')) label = label.split(' ')[0];
          if (measureLocal(label, font, f.hud, fallback) + 3 + measureLocal(combined, font, f.hud, fallback) > rowW && chgStr.endsWith('%')) {
            chgStr = chgStr.slice(0, -1);
            combined = `${formatCompactPrice(r0)} ${chgStr}`;
          }
        }
        const labelW = drawText(label, x0, y, font, Math.max(b0, b1) <= 6 ? Math.max(b0, b1) : 15, 'left', entries[0].slot.id, rowW * 0.44, warp, x1);
        const valRoom = Math.max(36, rowW - labelW - 3);
        drawText(combined, x1, y, font, Math.max(b0, b1) <= 6 ? Math.max(b0, b1) : 15, 'right', entries[1].slot.id, valRoom, warp, x1);
      } else {
        const combined = `${r0.short} ${formatCompactPrice(r0)} ${r1.short} ${formatMarketVal(r1)}`;
        drawText(combined, x1, y, font, Math.max(b0, b1) <= 6 ? Math.max(b0, b1) : 15, 'right', entries[0].slot.id, rowW, warp, x1);
      }
      const dropY = slope * (-rowW);
      rowBox = [x0, Math.min(y, y + dropY) - mktCap / 2 - 1, x1, Math.max(y, y + dropY) + mktCap / 2 + 2];
      for (const { slot: c } of entries) R.slots.push({ id: c.id, kind: c.kind, box: rowBox });
    }

    // Whisper-thin divider line beneath rows 1..3 following the exact right-side curve perspective.
    if (rowIdx < marketOrder.length - 1) {
      const divY = y + 8;
      const avgB = entries.reduce((sum, e) => sum + e.slot.brightness, 0) / entries.length;
      const divLvl = avgB <= 6 ? 1 : 2.5;
      if (slope !== 0) {
        const divSlope = crescentSlope(divY, 'right', mode);
        ctx.strokeStyle = f.ink(Math.round(divLvl));
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(x0, divY + divSlope * (x0 - x1));
        ctx.lineTo(x1, divY);
        ctx.stroke();
      } else {
        ctx.fillStyle = f.ink(Math.round(divLvl));
        ctx.fillRect(x0, Math.round(divY), rowW, 1);
      }
    }
  });

  // ---- 5. Left Side LLM Usage Bars (Blex Mono 400 + bars following left curve in Subtle/Full; flat in Off) ---
  function drawMeter(s: HudSlot, meta: VeilSlotMeta, r: ResolvedSlot, _idx: number): [number, number, number, number] {
    const sy = s.y;
    const x0 = Math.round(leftArcX(sy) + 18);
    const barW = Math.min(meta.w ?? 72, 154 - x0);
    const meterCap = +(meta.cap * k).toFixed(2);
    const font: LocalFont = { family: 'blexmono', cap: meterCap };
    let label = (r.short || s.field).toUpperCase();
    let valStr = r.full;
    // Give scaled usage captions an extra pixel of clearance from the preceding track.
    const scaledUsage = size !== 'normal' && f.hud.FIELD[s.field]?.group === 'LLM usage';
    const textY = sy - (scaledUsage ? 2.5 : 3.5);
    const slope = crescentSlope(sy, 'left', mode);
    const textMaxW = size === 'normal' ? Math.max(barW, 88) : barW;
    if (scaledUsage) {
      label = label.replace(/ /g, '');
    }
    if (size !== 'normal' && measureLocal(`${label} ${valStr}`, font, f.hud, fallback) > textMaxW) {
      label = label.replace(/\s+/g, '');
      if (measureLocal(`${label} ${valStr}`, font, f.hud, fallback) > textMaxW && valStr.endsWith('%')) {
        valStr = valStr.slice(0, -1);
      }
    }
    const warp = makeSideWarp('left', x0, textY, 0, textMaxW);

    drawText(`${label} ${valStr}`, x0, textY, font, s.brightness <= 6 ? s.brightness : 15, 'left', s.id, textMaxW, warp, x0);

    // Slim track + glowing fill bar directly beneath the label, tilted along the exact same curve slope.
    const trackY = sy + 5.0;
    const min = typeof s.min === 'number' ? s.min : r.min;
    const max = typeof s.max === 'number' ? s.max : r.max;
    const span = max > min ? max - min : 1;
    const t = r.value === null ? null : clamp((r.value - min) / span, 0, 1);
    const t0 = r.type === 'chg' && min < 0 && max > 0 ? clamp((0 - min) / span, 0, 1) : 0;

    if (slope !== 0) {
      ctx.lineCap = 'butt';
      ctx.strokeStyle = f.ink(dimTrack(s.brightness));
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, trackY);
      ctx.lineTo(x0 + barW, trackY + slope * barW);
      ctx.stroke();

      if (t !== null) {
        const lo = Math.min(t0, t);
        const hi = Math.max(t0, t);
        const fx0 = x0 + barW * lo;
        const fw = Math.max(hi > lo ? 2 : 0, barW * (hi - lo));
        if (fw > 0) {
          const fillLvl = r.warn ? 15 : lv(s.brightness, 1);
          ctx.strokeStyle = f.ink(fillLvl);
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(fx0, trackY + slope * (fx0 - x0));
          ctx.lineTo(fx0 + fw, trackY + slope * (fx0 + fw - x0));
          ctx.stroke();
          if (fw >= 4 && s.brightness >= 8) {
            ctx.strokeStyle = f.ink(lv(fillLvl, 1));
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(fx0 + fw - 2, trackY + slope * (fx0 + fw - 2 - x0));
            ctx.lineTo(fx0 + fw, trackY + slope * (fx0 + fw - x0));
            ctx.stroke();
          }
        }
        if (t0 > 0) {
          const zx = x0 + barW * t0;
          const zy = trackY + slope * (zx - x0);
          ctx.strokeStyle = f.ink(lv(s.brightness, -2));
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(zx, zy - 1.8);
          ctx.lineTo(zx, zy + 1.8);
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = f.ink(dimTrack(s.brightness));
      ctx.fillRect(x0, Math.round(trackY), barW, 1.2);
      if (t !== null) {
        const lo = Math.min(t0, t);
        const hi = Math.max(t0, t);
        const fx0 = x0 + barW * lo;
        const fw = Math.max(hi > lo ? 2 : 0, barW * (hi - lo));
        if (fw > 0) {
          const fillLvl = r.warn ? 15 : lv(s.brightness, 1);
          ctx.fillStyle = f.ink(fillLvl);
          ctx.fillRect(fx0, Math.round(trackY) - 0.5, fw, 2.0);
          if (fw >= 4 && s.brightness >= 8) {
            ctx.fillStyle = f.ink(lv(fillLvl, 1));
            ctx.fillRect(Math.round(fx0 + fw - 2), Math.round(trackY) - 0.5, 2, 2.0);
          }
        }
        if (t0 > 0) {
          ctx.fillStyle = f.ink(lv(s.brightness, -2));
          ctx.fillRect(Math.round(x0 + barW * t0), Math.round(trackY) - 1, 1, 3.5);
        }
      }
    }

    const endDrop = slope * barW;
    return [
      x0,
      Math.min(textY, textY + endDrop) - meterCap / 2 - 1,
      x0 + barW,
      Math.max(trackY, trackY + endDrop) + 2.5,
    ];
  }

  // ---- 6. Borderless lists (Messages left, Coding messages right) ---------
  function drawList(s: HudSlot, meta: VeilSlotMeta): [number, number, number, number] {
    const listCap = +(meta.cap * k).toFixed(2);
    const font: LocalFont = { family: 'blexmono', cap: listCap };
    const items = listItems(s.field, f.data);
    const isRight = meta.align === 'right';
    const messageLayout = s.id === 'msgs' ? veilMessageRows(size) : undefined;
    const baseY = messageLayout?.firstY ?? s.y;
    const normalLines = meta.lines ?? (isRight ? 6 : 7);
    const normalStep = meta.step ?? 13;
    const step = messageLayout?.rowH ?? (size === 'normal' ? normalStep : isLarger ? 17.5 : 15);
    const normalSpan = (normalLines - 1) * normalStep;
    const maxLines = messageLayout?.rows ?? (size === 'normal'
      ? (meta.lines ?? 3)
      : Math.max(1, Math.min(normalLines, Math.floor(normalSpan / step) + 1)));

    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;

    if (!items.length) {
      const rowX0 = isRight ? RIGHT_LIST_X0 : Math.round(leftArcX(baseY) + 9);
      drawText(emptyListText(s.field, f.data), rowX0, baseY, font, s.brightness <= 6 ? s.brightness : lv(s.brightness, -2), 'left', s.id, 100);
      return [rowX0, baseY - listCap / 2 - 1, rowX0 + 100, baseY + listCap / 2 + 2];
    }

    items.slice(0, maxLines).forEach((it, idx) => {
      const y = Math.round(baseY + idx * step);
      let x0: number;
      let maxW: number;
      if (isRight) {
        const edgeR = Math.round(rightArcX(y) - 8);
        x0 = RIGHT_LIST_X0;
        maxW = Math.max(40, edgeR - x0);
      } else {
        x0 = Math.round(leftArcX(y) + 8);
        // Fixed Normal left-list footprint staying strictly left of keepClear (x=192).
        maxW = Math.max(40, 191 - x0);
      }
      const side: 'left' | 'right' = isRight ? 'right' : 'left';
      const anchorX = isRight ? x0 + maxW : x0;
      const warp = makeSideWarp(side, anchorX, y, isRight ? -maxW : 0, isRight ? 0 : maxW);

      const markW = it.mark === 'done' ? 9 : it.mark === 'wait' ? 8 : 6;
      const [mx, my] = warp ? warp.forward((x0 + 2) - anchorX, 0) : [x0 + 2, y];
      if (it.mark === 'wait') {
        const dLvl = s.brightness <= 6 ? s.brightness : 15;
        drawDiamond(mx, my, dLvl);
      } else if (it.mark === 'done') {
        drawCheck(mx - 1.5, my, s.brightness <= 6 ? s.brightness : lv(s.brightness, 0));
      } else {
        ctx.fillStyle = f.ink(s.brightness <= 6 ? s.brightness : lv(s.brightness, 1));
        ctx.beginPath();
        ctx.arc(mx, my + 0.3, 1.3, 0, Math.PI * 2);
        ctx.fill();
        px(mx - 1, my, 2, 2, s.brightness <= 6 ? s.brightness : lv(s.brightness, 1));
      }

      const dim = s.brightness <= 6;
      const lineLevel = dim ? s.brightness : 15;
      const fullLine = it.head && it.body ? `${it.head}: ${it.body}` : (it.head || it.body);
      const beforeLen = R.texts.length;
      const drawnW = drawText(fullLine, x0 + markW, y, font, lineLevel, 'left', s.id, maxW - markW, warp, anchorX);
      const t = R.texts.length > beforeLen ? R.texts[R.texts.length - 1] : null;
      const box: [number, number, number, number] = t
        ? [t.x0, t.y0, t.x1, t.y1]
        : [x0 + markW, y - listCap / 2 - 1, x0 + markW + drawnW, y + listCap / 2 + 2];
      minX = Math.min(minX, x0, box[0]);
      maxX = Math.max(maxX, x0 + maxW, box[2]);
      minY = Math.min(minY, box[1]);
      maxY = Math.max(maxY, box[3]);
    });

    return [minX, Math.min(minY, baseY - listCap / 2 - 1), maxX, Math.max(maxY, baseY + listCap / 2 + 2)];
  }

  function drawDiamond(cx: number, cy: number, level: number) {
    const x = Math.round(cx), y = Math.round(cy);
    [[0, 1], [-1, 3], [-2, 5], [-1, 3], [0, 1]].forEach(([dx, w], i) => px(x + dx, y - 2 + i, w, 1, level));
  }

  function drawCheck(x: number, y: number, level: number) {
    const rx = Math.round(x), ry = Math.round(y);
    [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0], [5, -1]].forEach(([dx, dy]) => px(rx + dx, ry + dy, 1, 1, level));
  }

  // ---- 7. Bottom Curved Meridian Module Rail + Luminous Pearl Bead ----------------------
  function drawRail(s: HudSlot, meta: VeilSlotMeta): [number, number, number, number] {
    const mods = f.rail.modules.length ? f.rail.modules : ['CODE'];
    const n = mods.length;
    const totalW = Math.min(meta.w ?? 184, 210);
    const sp = totalW / n;
    const x0 = s.x - totalW / 2;
    const at = (i: number) => x0 + sp * (i + 0.5);
    const ballIdx = clamp(Math.round(f.rail.ball), 0, n - 1);
    const activeIdx = clamp(Math.round(f.rail.module), 0, n - 1);
    const baseRailCap = size === 'normal' ? meta.cap : isLarger ? 6.8 : 6.3;

    let minY = H;
    let maxY = 0;

    mods.forEach((mod, i) => {
      const mx = at(i);
      const arcY = bottomArcY(mx);
      const isBall = i === ballIdx;
      const isLast = i === activeIdx;
      const cap = isBall ? baseRailCap + 0.4 : baseRailCap;
      const level = isBall ? 15 : isLast ? 13 : 13;

      if (perspK === 0) {
        const flatY = 252;
        drawText(mod, mx, flatY, { family: 'chakra', cap }, level, 'center', s.id, sp - 3);
        minY = Math.min(minY, flatY - cap / 2 - 1);
      } else {
        const apexY = bottomArcY(W / 2) - 13;
        const railCurveY = (x: number) => apexY + perspK * (bottomArcY(x) - bottomArcY(W / 2));
        const warp = arcWarp(mx, railCurveY, { normalTilt: mode === 'full' ? 0.92 : 0.55 });
        const beforeLen = R.texts.length;
        drawText(mod, mx, railCurveY(mx), { family: 'chakra', cap }, level, 'center', s.id, sp - 3, warp, mx);
        if (R.texts.length > beforeLen) minY = Math.min(minY, R.texts[R.texts.length - 1].y0);
      }
      maxY = Math.max(maxY, arcY + 4);
    });

    // Crisp solid pearl orb riding the meridian curve beneath the selected module (no glow or soft falloff rings).
    const bx = at(ballIdx);
    const by = bottomArcY(bx);
    ctx.fillStyle = f.ink(15);
    ctx.beginPath();
    ctx.arc(bx, by, ORB_CORE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    px(bx - 1, by - 1, 3, 3, 15);

    return [x0, minY, x0 + totalW, Math.min(H, maxY)];
  }

  // ---- 8. Bounds & keep-clear warnings --------------------------------------------------
  for (const t of R.texts) {
    if (t.x0 < 0 || t.y0 < 0 || t.x1 > W || t.y1 > H) {
      R.warnings.push(`${t.slot}: text "${t.text}" leaves the canvas`);
    }
  }
  for (const sl of R.slots) {
    if (sl.box[0] < -0.5 || sl.box[1] < -0.5 || sl.box[2] > W + 0.5 || sl.box[3] > H + 0.5) {
      R.warnings.push(`${sl.id}: crosses the screen edge`);
    }
  }
  return R;
}

// ---- Formatting helpers -----------------------------------------------------------------
function formatMarketVal(r: ResolvedSlot): string {
  if (r.type === 'chg' && r.value !== null) {
    return `${r.value > 0 ? '+' : ''}${r.value.toFixed(1)}%`;
  }
  return r.full;
}

function formatCompactPrice(r: ResolvedSlot): string {
  if (r.value === null) return r.full;
  if (r.type === 'num') {
    const abs = Math.abs(r.value);
    return abs >= 100 ? r.value.toFixed(1) : r.value.toFixed(2);
  }
  return r.full;
}

function compactTickerLabel(short: string): string {
  return short.trim().toUpperCase();
}

type ListItem = { head: string; body: string; mark?: 'wait' | 'done' };
function listItems(field: string, d: HudData): ListItem[] {
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = (field === 'feed.messages' ? d.feed : d.codingFeed) as { from?: string; text?: string }[] | undefined;
    return (feed ?? []).map(m => ({
      head: String(m.from ?? ''),
      body: String(m.text ?? ''),
    }));
  }
  if (field === 'feed.coding') {
    const raw = (d.coding as { state?: string; ws?: string; text?: string }[] | undefined) ?? [];
    const named = raw.filter(c => c.ws || c.text);
    if (named.length) {
      return named.map(c => ({
        mark: c.state === 'waiting' ? 'wait' as const : 'done' as const,
        head: String(c.ws ?? ''),
        body: String(c.text ?? ''),
      }));
    }
    const waiting = raw.filter(c => c.state === 'waiting').length;
    const done = raw.filter(c => c.state !== 'waiting').length;
    const out: ListItem[] = [];
    if (waiting > 0) out.push({ mark: 'wait', head: 'coding', body: waiting === 1 ? '1 waiting' : `${waiting} waiting` });
    if (done > 0) out.push({ mark: 'done', head: 'coding', body: done === 1 ? '1 finished' : `${done} finished` });
    return out;
  }
  if (field === 'feed.agenda') {
    const m = /^(\d{2}):(\d{2})$/.exec(String(d.time ?? ''));
    const now = m ? +m[1] * 60 + +m[2] : 0;
    return ((d.meetings as { title?: string; inMin?: number }[] | undefined) ?? []).map(e => {
      const t = ((now + (e.inMin || 0)) % 1440 + 1440) % 1440;
      return {
        head: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`,
        body: String(e.title ?? ''),
      };
    });
  }
  return [];
}

// ---- Zero glow/bloom anywhere (Eugene, 2026-12-12: crisp elements only on 16-level G2) ---
export const CRESCENT_WASH_INK = 0;
export const CRESCENT_WASH_PEAK = 0;
export const CLOCK_BLOOM_RADIUS = 0;
export const CLOCK_BLOOM_GAIN = 0;
export const CLOCK_BLOOM_PEAK = 0;
export const ORB_CORE_RADIUS = 3.0;
export const ORB_GLOW_RADIUS = 0;
export const ORB_GLOW_INK = 0;
export const RAIL_GLOW_PEAK = 0;

export function crescentWashEnvelope(_x: number, _y: number, _side: 'left' | 'right'): number {
  return 0;
}
export function crescentWashFillSixteenths(_norm: number): number {
  return 0;
}
export function crescentWashLit(_x: number, _y: number, _side: 'left' | 'right'): boolean {
  return false;
}
export function crescentWashLevel(_x: number, _y: number, _side: 'left' | 'right'): number {
  return 0;
}
export function orbGlowLevel(_x: number, _y: number, _bx: number, _by: number): number {
  return 0;
}
export function railGlowLevel(_x: number, _y: number, _bx: number, _by: number): number {
  return 0;
}

// ---- Post-Processing: strict no-op (0 lit pixels added; zero clock, date, orb, or side glow) ---
function post(_rgba: Uint8ClampedArray, _w: number, _h: number, _f: HudStyleFrame): void {
  // Intentionally empty: Veil Meridian draws crisp elements only with zero glow/bloom passes.
}
