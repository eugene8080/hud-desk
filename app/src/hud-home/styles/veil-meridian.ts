// Veil Meridian (track 2, concept 03): curved aperture HUD with thin tapering top canopy, opposing left/right
// crescent arcs, gradual multi-level L4->1 perimeter veil washes, borderless data clusters hugging the curves,
// and a gently upward-curved bottom meridian rail with a luminous pearl orb and wide soft glow under the selected module.
//
// Compact scale tuned to match Vector Ledger (v1.2) and Rain Archive:
// - Apex clock 13.5 px, date/canopy 4.8 px, usage/markets/feeds 4.5-5.2 px, meridian rail 5.4-5.8 px (182 px span),
//   wide unobstructed 224x136 central aperture (~78% clear glass), crisp >= 10-level text contrast over the soft washes.
//
// Perspective text (per-style setting 'Text perspective: Off / Subtle / Full', default 'full'):
// - Off: strictly horizontal text baselines, horizontal bars/dividers, and flat rail labels.
// - Subtle / Full: renders each warped text run at 4x on an offscreen canvas, warps along the veil arcs
//   (canopy curve, radial crescent lens tilt, bottom meridian arc), and downsamples with 3x3 anti-aliasing into
//   16 monochrome green levels. Small runs (< MIN_FULL_WARP_CAP after warping) automatically fall back to Subtle.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudStyle, HudStyleFrame, ResolvedSlot, TextPerspective } from './types';
import { CHAKRA_METRICS, chakraCss, chakraEm } from './veil-meridian/font';
import { arcWarp, drawWarpedRun, effectivePerspective, type TextWarpSpec } from './text-warp';
import { dither, HALO_RADIUS } from '../../fine-text';

const W = 576;
const H = 288;
const RIGHT_COL_X0 = 420;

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

// Top canopy arcs cradling the compact centered apex clock.
const TOP_X_OUTER = 62;
const TOP_X_INNER = 252;
export function topCanopyY(u: number): number {
  const c = clamp(u, 0, 1);
  return 9 + 19 * Math.sin(c * Math.PI / 2);
}

// Bottom meridian arc bowing gently upward across the centre.
const BOT_X0 = 92;
const BOT_X1 = 484;
const BOT_HALF = (BOT_X1 - BOT_X0) / 2;
export function bottomArcY(x: number): number {
  const u = clamp((x - W / 2) / BOT_HALF, -1, 1);
  return 264 + 19 * u * u;
}

// Small text (< 6 px cap, e.g. 4.8 px Blex Mono bars/markets/lists) stays strictly horizontal and unwarped
// (matching Rain Archive's readability recipe) so 1px stems and lowercase counters stay sharp on G2.
export const VEIL_MIN_WARP_CAP = 5.8;

// Radial optical lens slope for crescent rows when cap >= VEIL_MIN_WARP_CAP; returns 0 for small text (< 5.8 px).
const SUBTLE_K = 0.52;
export function crescentSlope(y: number, side: 'left' | 'right', mode: TextPerspective, cap: number): number {
  if (cap < VEIL_MIN_WARP_CAP) return 0;
  const eff = effectivePerspective(mode, cap);
  if (eff === 'off') return 0;
  const k = eff === 'full' ? 1 : SUBTLE_K;
  const t = clamp((y - SIDE_CY) / SIDE_HALF, -1, 1);
  const fullSlope = (side === 'left' ? -t : t) * 0.135;
  return fullSlope * k;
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
  // Top apex: compact hero clock (13.5 px) & date (4.8 px)
  makeSlot({ id: 'time', kind: 'readout', field: 'time.clock', role: 'clock', x: 288, y: 21, w: 60, cap: 13.5, brightness: 15 }),
  makeSlot({ id: 'date', kind: 'readout', field: 'date', role: 'date', x: 288, y: 36, w: 80, cap: 4.8, brightness: 15 }),

  // Top-left canopy: weather (temp · cond · humidity)
  makeSlot({ id: 'wx1', kind: 'readout', field: 'weather.temp', role: 'canopy', row: 'topL', order: 0, align: 'right', x: 152, y: 15, w: 36, cap: 5.0, brightness: 15, sep: ' · ' }),
  makeSlot({ id: 'wx2', kind: 'readout', field: 'weather.cond', role: 'canopy', row: 'topL', order: 1, align: 'right', x: 174, y: 15, w: 46, cap: 5.0, brightness: 15, sep: ' · ' }),
  makeSlot({ id: 'wx3', kind: 'readout', field: 'weather.humidity', role: 'canopy', row: 'topL', order: 2, align: 'right', x: 194, y: 15, w: 36, cap: 5.0, brightness: 15, sep: ' · ' }),

  // Top-right canopy: next meeting countdown & title
  makeSlot({ id: 'mtg1', kind: 'readout', field: 'meeting.in', role: 'canopy', row: 'topR', order: 0, align: 'left', x: 386, y: 15, w: 54, cap: 5.0, brightness: 15, prefix: 'NEXT ', sep: ' · ' }),
  makeSlot({ id: 'mtg2', kind: 'readout', field: 'meeting.title', role: 'canopy', row: 'topR', order: 1, align: 'left', x: 432, y: 15, w: 94, cap: 5.0, brightness: 15, upper: true, sep: ' · ' }),

  // Left crescent: 5 compact LLM usage bars (flat 4.8 px Blex Mono 400 on L0 black, 14 px pitch)
  makeSlot({ id: 'u1', kind: 'bar', field: 'claude.5h', role: 'meter', x: 76, y: 102, w: 72, h: 3, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'u2', kind: 'bar', field: 'claude.week', role: 'meter', x: 73, y: 116, w: 72, h: 3, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'u3', kind: 'bar', field: 'codex.week', role: 'meter', x: 71, y: 130, w: 72, h: 3, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'u4', kind: 'bar', field: 'cursor.plan', role: 'meter', x: 71, y: 144, w: 72, h: 3, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'u5', kind: 'bar', field: 'agy.gemini.week', role: 'meter', x: 73, y: 158, w: 72, h: 3, cap: 4.8, brightness: 15 }),

  // Left crescent: newest rolling messages (flat 4.8 px Blex Mono 400, 11.5 px pitch; fits full Demo sentences)
  makeSlot({ id: 'msgs', kind: 'list', field: 'feed.messages', role: 'list', align: 'left', x: 102, y: 184, w: 134, lines: 3, step: 11.5, cap: 4.8, brightness: 15 }),

  // Right crescent: compact markets glance (flat 5.0 px exchange, 4.8 px rows, 15 px pitch)
  makeSlot({ id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, role: 'market', row: 'm1', align: 'right', x: 486, y: 108, w: 104, cap: 5.0, brightness: 15 }),
  makeSlot({ id: 'ix1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, role: 'market', row: 'm2', align: 'right', x: 486, y: 123, w: 104, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'ix2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, role: 'market', row: 'm3', align: 'right', x: 486, y: 138, w: 104, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'tk1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, role: 'market', row: 'm4', order: 0, align: 'right', x: 472, y: 153, w: 60, cap: 4.8, brightness: 15 }),
  makeSlot({ id: 'tk2', kind: 'readout', field: 'ticker.change', params: { ticker: 'NVDA' }, role: 'market', row: 'm4', order: 1, align: 'right', x: 514, y: 153, w: 46, cap: 4.8, brightness: 15 }),

  // Right crescent: coding notifications (2 lines, flat 4.8 px Blex Mono 400)
  makeSlot({ id: 'code', kind: 'list', field: 'feed.coding', role: 'list', align: 'right', x: 486, y: 184, w: 106, lines: 2, step: 12, cap: 4.8, brightness: 15 }),

  // Bottom meridian rail (compact 5.8 px cap, 6.2 px selected, 184 px span; curves along meridian arc)
  makeSlot({ id: 'modules', kind: 'modules', field: 'modules', role: 'rail', x: 288, y: 254, w: 184, cap: 5.8, brightness: 15 }),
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

// Concept-faithful compact labels for usage bars; any other field uses its catalogue short label.
const METER_LABEL: Record<string, string> = {
  'claude.5h': 'CL 5H',
  'claude.week': 'CL 1W',
  'claude.fable': 'CL FA',
  'codex.5h': 'CX 5H',
  'codex.week': 'CX',
  'cursor.plan': 'CR',
  'cursor.auto': 'CR AU',
  'cursor.api': 'CR API',
  'agy.gemini.5h': 'AG 5H',
  'agy.gemini.week': 'AG',
  'agy.other.week': 'AG CG',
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

type Piece = { text: string; level: number };

// Per-frame text/bar clearance boxes recorded during draw() so post() keeps a HALO_RADIUS (2 px) pure-black
// margin around every text run inside the 8x8 Bayer crescent washes (like fine-text.ts Reader backgrounds).
const frameHaloBoxes = new WeakMap<HudStyleFrame, [number, number, number, number][]>();

function draw(ctx: HudContext, f: HudStyleFrame): HudReport {
  const R: HudReport = { slots: [], texts: [], warnings: [] };
  const haloBoxes: [number, number, number, number][] = [];
  frameHaloBoxes.set(f, haloBoxes);
  const fallback = pixelFallbackFont(f.hud);
  const mode: TextPerspective = f.perspective ?? 'full';
  const baseInk = parseHexInk(f.design.global.ink);
  const levelRgb = (level: number): [number, number, number] => {
    const k = clamp(Math.round(level), 0, 15) / 15;
    return [Math.round(baseInk[0] * k), Math.round(baseInk[1] * k), Math.round(baseInk[2] * k)];
  };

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
    const fitted = fitLocal(raw, font, maxW, f.hud, fallback);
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
        if (slotId !== 'time') haloBoxes.push([box[0] - HALO_RADIUS, box[1] - HALO_RADIUS, box[2] + HALO_RADIUS, box[3] + HALO_RADIUS]);
      }
      return width;
    }

    const base = Math.round(y + font.cap / 2);
    const hasFallback = paintHybridRun(ctx, s, x0, base - font.cap / 2, font, f.ink(level));
    const yTop = hasFallback ? Math.min(base - font.cap, Math.round(y - 6)) : base - font.cap;
    const yBot = hasFallback ? Math.max(base + Math.ceil(font.cap * 0.3), Math.round(y + 6)) : base + Math.ceil(font.cap * 0.3);
    if (s.trim()) {
      R.texts.push({ slot: slotId, text: s, x0, y0: yTop, x1: x0 + width, y1: yBot, clipped: fitted.clipped });
      if (slotId !== 'time') haloBoxes.push([x0 - HALO_RADIUS, yTop - HALO_RADIUS, x0 + width + HALO_RADIUS, yBot + HALO_RADIUS]);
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
      .map(p => ({ text: sanitizeText(p.text, font.family, f.hud, fallback), level: p.level }))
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
      drawText(pieces[i].text, pen, y, font, pieces[i].level, 'left', slotId, 0, warp, warpAnchorX ?? x);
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

  // Top canopy arcs (left & right symmetric wings cradling the clock)
  const canopySpan = TOP_X_INNER - TOP_X_OUTER;
  const canopyLevel = (u: number) => {
    const fadeIn = Math.pow(clamp(u / 0.88, 0, 1), 1.35);
    const tipSoft = u > 0.92 ? 1 - (u - 0.92) / 0.08 * 0.35 : 1;
    return clamp(9 * fadeIn * tipSoft, 1, 9);
  };
  const canopyWidth = (u: number) => 0.5 + 0.95 * Math.pow(clamp(u, 0, 1), 1.1);
  strokeTaperedCurve(36, u => [TOP_X_OUTER + canopySpan * u, topCanopyY(u)], canopyLevel, canopyWidth);
  strokeTaperedCurve(18, u => [TOP_X_OUTER + canopySpan * (0.45 + 0.53 * u), topCanopyY(0.45 + 0.53 * u) + 1.5], u => 2.6 * Math.sin(u * Math.PI), () => 0.75);
  strokeTaperedCurve(36, u => [W - (TOP_X_OUTER + canopySpan * u), topCanopyY(u)], canopyLevel, canopyWidth);
  strokeTaperedCurve(18, u => [W - (TOP_X_OUTER + canopySpan * (0.45 + 0.53 * u)), topCanopyY(0.45 + 0.53 * u) + 1.5], u => 2.6 * Math.sin(u * Math.PI), () => 0.75);

  // Left & right crescent arcs
  const sideLevel = (t: number) => { const s = 2 * t - 1; return clamp(9 * Math.pow(Math.max(0, 1 - s * s), 1.15), 0, 9); };
  const sideWidth = (t: number) => { const s = 2 * t - 1; return 0.5 + 1.05 * Math.max(0, 1 - s * s); };
  strokeTaperedCurve(44, t => { const y = SIDE_Y0 + (SIDE_Y1 - SIDE_Y0) * t; return [leftArcX(y), y]; }, sideLevel, sideWidth);
  strokeTaperedCurve(28, t => { const y = SIDE_Y0 + 18 + (SIDE_Y1 - SIDE_Y0 - 36) * t; return [leftArcX(y) + 1.6, y]; }, t => { const s = 2 * t - 1; return 2.5 * Math.max(0, 1 - s * s); }, () => 0.75);
  strokeTaperedCurve(44, t => { const y = SIDE_Y0 + (SIDE_Y1 - SIDE_Y0) * t; return [rightArcX(y), y]; }, sideLevel, sideWidth);
  strokeTaperedCurve(28, t => { const y = SIDE_Y0 + 18 + (SIDE_Y1 - SIDE_Y0 - 36) * t; return [rightArcX(y) - 1.6, y]; }, t => { const s = 2 * t - 1; return 2.5 * Math.max(0, 1 - s * s); }, () => 0.75);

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
      R.slots.push({ id: s.id, kind: s.kind, box: drawMeter(s, meta, res.get(s.id)!) });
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
    const font: LocalFont = { family: 'chakra', cap: first.meta.cap };
    const pieces: Piece[] = [];

    entries.forEach(({ slot: c, meta }, idx) => {
      const r = res.get(c.id)!;
      let val = r.full;
      if (meta.upper) val = val.toUpperCase();
      if (meta.prefix && c.field === 'meeting.in') {
        val = r.value !== null ? `${meta.prefix}${val}` : val;
      } else if (
        !['weather.temp', 'weather.feels', 'weather.cond', 'weather.humidity', 'meeting.in', 'meeting.title', 'time.clock', 'date'].includes(c.field) &&
        r.short
      ) {
        val = `${r.short} ${val}`;
      }
      if (idx > 0) pieces.push({ text: `${meta.sep ?? ' · '}${val}`, level: r.warn ? 15 : (c.brightness <= 6 ? c.brightness : 15) });
      else pieces.push({ text: val, level: r.warn ? 15 : (c.brightness <= 6 ? c.brightness : 15) });
    });

    const anchorX = isLeftWing ? 248 : 328;
    const maxW = isLeftWing ? 136 : 152;
    const shrinkIdx = isLeftWing ? 0 : pieces.length - 1;
    const eff = first.meta.cap >= VEIL_MIN_WARP_CAP ? effectivePerspective(mode, first.meta.cap) : 'off';
    let canopyWarp: TextWarpSpec | undefined;
    let baseY = first.slot.y;
    if (eff !== 'off') {
      const k = eff === 'full' ? 1 : SUBTLE_K;
      baseY = 19;
      const anchorArcY = topCanopyY((TOP_X_INNER - TOP_X_OUTER) / canopySpan);
      const wingY = (x: number) => {
        const u = isLeftWing
          ? clamp((x - TOP_X_OUTER) / canopySpan, 0, 1)
          : clamp((W - TOP_X_OUTER - x) / canopySpan, 0, 1);
        return baseY + k * (topCanopyY(u) - anchorArcY);
      };
      canopyWarp = arcWarp(anchorX, wingY, { normalTilt: eff === 'full' ? 0.9 : 0.7 });
    }
    const box = drawPieces(pieces, anchorX, baseY, font, isLeftWing ? 'right' : 'left', first.slot.id, maxW, shrinkIdx, canopyWarp, anchorX);
    for (const { slot: c } of entries) R.slots.push({ id: c.id, kind: c.kind, box });
  }

  // ---- 4. Right Crescent Markets Glance (flat crisp Blex Mono 400 on pure L0 black) -----
  const marketOrder = [...marketRows.entries()].sort((a, b) => a[1][0].slot.y - b[1][0].slot.y);
  marketOrder.forEach(([, entries], rowIdx) => {
    entries.sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0));
    const first = entries[0];
    const y = first.slot.y;
    const x1 = Math.round(rightArcX(y) - 16);
    const x0 = RIGHT_COL_X0;
    const rowW = Math.max(60, x1 - x0);
    const font: LocalFont = { family: 'blexmono', cap: first.meta.cap };
    const slope = crescentSlope(y, 'right', mode, first.meta.cap);
    const rowMidX = (x0 + x1) / 2;
    const warp = undefined;

    let rowBox: [number, number, number, number];
    if (entries.length === 1) {
      const { slot: c } = first;
      const r = res.get(c.id)!;
      const label = (r.short || c.field).toUpperCase();
      const value = formatMarketVal(r);
      const labelW = drawText(label, x0, y, font, c.brightness <= 6 ? c.brightness : 15, 'left', c.id, rowW * 0.56, warp, rowMidX);
      const valMax = Math.max(24, rowW - labelW - 3);
      drawText(value, x1, y, font, c.brightness <= 6 ? c.brightness : 15, 'right', c.id, valMax, warp, rowMidX);
      const halfSpanY = Math.abs(slope) * (rowW / 2);
      rowBox = [x0, y - first.meta.cap / 2 - halfSpanY - 1, x1, y + first.meta.cap / 2 + halfSpanY + 2];
      R.slots.push({ id: c.id, kind: c.kind, box: rowBox });
    } else {
      const r0 = res.get(entries[0].slot.id)!;
      const r1 = res.get(entries[1].slot.id)!;
      const sameShort = r0.short && r0.short === r1.short;
      const b0 = entries[0].slot.brightness;
      const b1 = entries[1].slot.brightness;
      if (sameShort) {
        const label = compactTickerLabel(r0.short);
        const labelW = drawText(label, x0, y, font, Math.max(b0, b1) <= 6 ? Math.max(b0, b1) : 15, 'left', entries[0].slot.id, rowW * 0.44, warp, rowMidX);
        const valRoom = Math.max(36, rowW - labelW - 3);
        const combined = `${formatCompactPrice(r0)} ${formatMarketVal(r1)}`;
        drawText(combined, x1, y, font, Math.max(b0, b1) <= 6 ? Math.max(b0, b1) : 15, 'right', entries[1].slot.id, valRoom, warp, rowMidX);
      } else {
        const combined = `${r0.short} ${formatCompactPrice(r0)} ${r1.short} ${formatMarketVal(r1)}`;
        drawText(combined, x1, y, font, Math.max(b0, b1) <= 6 ? Math.max(b0, b1) : 15, 'right', entries[0].slot.id, rowW, warp, rowMidX);
      }
      const halfSpanY = Math.abs(slope) * (rowW / 2);
      rowBox = [x0, y - first.meta.cap / 2 - halfSpanY - 1, x1, y + first.meta.cap / 2 + halfSpanY + 2];
      for (const { slot: c } of entries) R.slots.push({ id: c.id, kind: c.kind, box: rowBox });
    }

    // Whisper-thin divider line beneath rows 1..3.
    if (rowIdx < marketOrder.length - 1) {
      const divY = Math.round(y + 7.5);
      const avgB = entries.reduce((sum, e) => sum + e.slot.brightness, 0) / entries.length;
      const divLvl = avgB <= 6 ? 1 : 2;
      ctx.fillStyle = f.ink(divLvl);
      ctx.fillRect(x0, divY, rowW, 1);
    }
  });

  // ---- 5. Left Crescent LLM Usage Bars (flat crisp 4.8 px Blex Mono 400 + slim horizontal bars) ---
  function drawMeter(s: HudSlot, meta: VeilSlotMeta, r: ResolvedSlot): [number, number, number, number] {
    const x0 = Math.round(leftArcX(s.y) + 18);
    const barW = Math.min(meta.w ?? 72, 154 - x0);
    const font: LocalFont = { family: 'blexmono', cap: meta.cap };
    const label = METER_LABEL[s.field] ?? (r.short || s.field).toUpperCase();
    const slope = crescentSlope(s.y, 'left', mode, meta.cap);
    const textY = s.y - 3.5;

    drawText(`${label} ${r.full}`, x0, textY, font, s.brightness <= 6 ? s.brightness : 15, 'left', s.id, Math.max(barW, 88));

    // Slim horizontal track + glowing fill bar beneath the label (with 1 px clearance from Bayer wash dots).
    const trackY = Math.round(s.y + 2.5);
    haloBoxes.push([x0 - 1, trackY - 2, x0 + barW + 1, trackY + 3]);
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
      Math.min(textY, textY + endDrop) - meta.cap / 2 - 1,
      x0 + barW,
      Math.max(trackY, trackY + endDrop) + 2.5,
    ];
  }

  // ---- 6. Borderless Lists (Messages Left, Coding Alerts Right, compact 4.5 px) ---------
  function drawList(s: HudSlot, meta: VeilSlotMeta): [number, number, number, number] {
    const font: LocalFont = { family: 'blexmono', cap: meta.cap };
    const items = listItems(s.field, f.data);
    const maxLines = meta.lines ?? 3;
    const step = meta.step ?? 11.5;
    const isRight = meta.align === 'right';

    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;

    if (!items.length) {
      const rowX0 = isRight ? RIGHT_COL_X0 : Math.round(leftArcX(s.y) + 9);
      drawText('--', rowX0, s.y, font, s.brightness <= 6 ? s.brightness : lv(s.brightness, -2), 'left', s.id, 40);
      return [rowX0, s.y - meta.cap / 2 - 1, rowX0 + 100, s.y + meta.cap / 2 + 2];
    }

    items.slice(0, maxLines).forEach((it, idx) => {
      const y = Math.round(s.y + idx * step);
      let x0: number;
      let maxW: number;
      if (isRight) {
        const edgeR = Math.round(rightArcX(y) - 14);
        x0 = RIGHT_COL_X0;
        maxW = Math.max(40, edgeR - x0);
      } else {
        x0 = Math.round(leftArcX(y) + 10);
        // Generous room for full unclipped Demo sentences while staying cleanly left of keepClear (x=192).
        maxW = Math.max(40, 191 - x0);
      }
      const slope = crescentSlope(y, isRight ? 'right' : 'left', mode, meta.cap);
      const anchorX = x0;
      const warp = undefined;

      const markW = it.mark === 'done' ? 9 : it.mark === 'wait' ? 8 : 6;
      if (it.mark === 'wait') {
        const dLvl = s.brightness <= 6 ? s.brightness : 15;
        drawDiamond(x0 + 2, y + slope * 2, dLvl);
      } else if (it.mark === 'done') {
        drawCheck(x0 + 0.5, y + slope * 2, s.brightness <= 6 ? s.brightness : lv(s.brightness, 0));
      } else {
        const by = y + slope * 1.5;
        ctx.fillStyle = f.ink(s.brightness <= 6 ? s.brightness : lv(s.brightness, 1));
        ctx.beginPath();
        ctx.arc(x0 + 1.8, by + 0.3, 1.3, 0, Math.PI * 2);
        ctx.fill();
        px(x0 + 1, by, 2, 2, s.brightness <= 6 ? s.brightness : lv(s.brightness, 1));
      }
      haloBoxes.push([x0 - HALO_RADIUS, y - Math.ceil(meta.cap / 2) - HALO_RADIUS, x0 + markW, y + Math.ceil(meta.cap / 2) + HALO_RADIUS]);

      const pieces: Piece[] = [];
      const dim = s.brightness <= 6;
      if (it.head) {
        pieces.push({ text: it.body ? `${it.head}: ` : it.head, level: dim ? s.brightness : 15 });
      }
      if (it.body) {
        pieces.push({ text: it.body, level: dim ? s.brightness : 15 });
      }
      const box = drawPieces(pieces, x0 + markW, y, font, 'left', s.id, maxW - markW, pieces.length - 1, warp, anchorX);
      minX = Math.min(minX, x0, box[0]);
      maxX = Math.max(maxX, x0 + maxW, box[2]);
      minY = Math.min(minY, box[1]);
      maxY = Math.max(maxY, box[3]);
    });

    return [minX, Math.min(minY, s.y - meta.cap / 2 - 1), maxX, Math.max(maxY, s.y + meta.cap / 2 + 2)];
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

    let minY = H;
    let maxY = 0;

    mods.forEach((mod, i) => {
      const mx = at(i);
      const arcY = bottomArcY(mx);
      const isBall = i === ballIdx;
      const isLast = i === activeIdx;
      const cap = isBall ? meta.cap + 0.4 : meta.cap;
      const eff = effectivePerspective(mode, cap);
      // Keep unselected rail labels whispering softly (>= 10 contrast even near pearl glow) while active stays peak L15 + larger cap + pearl.
      const level = isBall ? 15 : isLast ? 13 : 13;

      if (eff === 'off') {
        const flatY = 252;
        drawText(mod, mx, flatY, { family: 'chakra', cap }, level, 'center', s.id, sp - 3);
        minY = Math.min(minY, flatY - cap / 2 - 1);
      } else {
        const k = eff === 'full' ? 1 : SUBTLE_K;
        const apexY = bottomArcY(W / 2) - 13;
        const railCurveY = (x: number) => apexY + k * (bottomArcY(x) - bottomArcY(W / 2));
        const warp = arcWarp(mx, railCurveY, { normalTilt: eff === 'full' ? 0.92 : 0.55 });
        const beforeLen = R.texts.length;
        drawText(mod, mx, railCurveY(mx), { family: 'chakra', cap }, level, 'center', s.id, sp - 3, warp, mx);
        if (R.texts.length > beforeLen) minY = Math.min(minY, R.texts[R.texts.length - 1].y0);
      }
      maxY = Math.max(maxY, arcY + 4);
    });

    // Luminous pearl orb riding the meridian curve beneath the selected module (compact r=3.2 bead).
    const bx = at(ballIdx);
    const by = bottomArcY(bx);
    const pearlRings: [number, number][] = [
      [ORB_CORE_RADIUS, 7],
      [2.4, 12],
      [1.6, 14],
      [1.0, 15],
    ];
    for (const [rad, lvl] of pearlRings) {
      ctx.fillStyle = f.ink(lvl);
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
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
  if (field === 'feed.messages') {
    return ((d.feed as { from?: string; text?: string }[] | undefined) ?? []).map(m => ({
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

// ---- 8x8 Bayer pattern-faded glows & washes (reusing fine-text.ts dither(k) in absolute screen coords) ---
export const CRESCENT_WASH_INK = 3;    // single fixed low ink level (L3) for Bayer crescent washes
export const CRESCENT_WASH_PEAK = CRESCENT_WASH_INK;
export const CLOCK_BLOOM_RADIUS = 3;   // tight r=3 clock glow field (fixed L3 ink, Bayer pattern fade)
export const CLOCK_BLOOM_PEAK = 3;
export const ORB_CORE_RADIUS = 3.2;    // compact pearl bead radius
export const ORB_GLOW_RADIUS = 5;      // faint pattern-faded orb halo gone past 5 px from pearl edge (matches clock bloom)
export const ORB_GLOW_INK = 3;         // single fixed low ink level (L3, within clock bloom peak)
export const RAIL_GLOW_PEAK = ORB_GLOW_INK;

// Pre-built fine-text.ts 8x8 Bayer dither predicates for stepped fill fractions (1/2 -> 1/32 of 16).
const BAYER_STEPS = new Map<number, (x: number, y: number) => boolean>([
  [8, dither(8)],
  [5, dither(5)],
  [4, dither(4)],
  [2.5, dither(2.5)],
  [2, dither(2)],
  [1, dither(1)],
  [0.5, dither(0.5)],
]);
const bayerLit = (k: number, x: number, y: number) => k > 0 && !!BAYER_STEPS.get(k)?.(x, y);

// Stepped fill fraction (in sixteenths) for the bottom orb halo, falling monotonically with distance from pearl edge.
export function orbGlowFillSixteenths(edgeDist: number): number {
  if (edgeDist <= 0 || edgeDist > ORB_GLOW_RADIUS) return 0;
  if (edgeDist <= 1) return 8; // 1/2
  if (edgeDist <= 2) return 5; // 5/16
  if (edgeDist <= 3) return 4; // 1/4
  if (edgeDist <= 4) return 2; // 1/8
  return 1;                    // 1/16, gone past 5 px
}

// Screen-space pattern fade for the bottom orb halo: fixed low ink level, continuous absolute (x, y) Bayer pattern.
export function orbGlowLit(x: number, y: number, bx: number, by: number): boolean {
  return bayerLit(orbGlowFillSixteenths(Math.hypot(x - bx, y - by) - ORB_CORE_RADIUS), x, y);
}

// Stepped fill fraction (in sixteenths) for the clock glow field (0..1 box-blur intensity -> 1/2 .. 1/16 -> 0).
export function clockGlowFillSixteenths(fieldVal: number): number {
  if (fieldVal <= 0.04) return 0;
  if (fieldVal >= 0.34) return 8; // 1/2
  if (fieldVal >= 0.24) return 5; // 5/16
  if (fieldVal >= 0.16) return 4; // 1/4
  if (fieldVal >= 0.10) return 2; // 1/8
  return 1;                       // 1/16
}

// Normalized [0..1] crescent wash envelope (142 px depth at equator, tapering smoothly to zero at arc tips).
export function crescentWashEnvelope(x: number, y: number, side: 'left' | 'right'): number {
  if (y < SIDE_Y0 + 2 || y > SIDE_Y1 - 2) return 0;
  const t = (y - SIDE_CY) / (SIDE_HALF - 2);
  const vEnv = Math.max(0, 1 - t * t);
  if (vEnv <= 0.01) return 0;
  const arcX = side === 'left' ? leftArcX(y) : rightArcX(y);
  const dist = side === 'left' ? x - arcX : arcX - x;
  if (dist < 1) return 0;
  const depth = 142 * Math.pow(vEnv, 0.72);
  const u = dist / Math.max(1, depth);
  if (u >= 1) return 0;
  return Math.pow(vEnv, 1.25) * Math.pow(1 - u, 1.6);
}

// Stepped fill fraction (in sixteenths) for the crescent washes (1/2 -> 5/16 -> 1/4 -> 5/32 -> 1/8 -> 1/16 -> 1/32 -> 0).
export function crescentWashFillSixteenths(norm: number): number {
  if (norm <= 0.03) return 0;
  if (norm >= 0.72) return 8;   // 1/2
  if (norm >= 0.54) return 5;   // 5/16
  if (norm >= 0.38) return 4;   // 1/4
  if (norm >= 0.25) return 2.5; // 5/32
  if (norm >= 0.14) return 2;   // 1/8
  if (norm >= 0.07) return 1;   // 1/16
  return 0.5;                   // 1/32
}

// Screen-space pattern fade for the side crescent washes: fixed L3 ink, continuous absolute (x, y) Bayer pattern.
export function crescentWashLit(x: number, y: number, side: 'left' | 'right'): boolean {
  return bayerLit(crescentWashFillSixteenths(crescentWashEnvelope(x, y, side)), x, y);
}

export function crescentWashLevel(x: number, y: number, side: 'left' | 'right'): number {
  return crescentWashLit(x, y, side) ? CRESCENT_WASH_INK : 0;
}

export function railGlowLevel(x: number, y: number, bx: number, by: number): number {
  return orbGlowLit(x, y, bx, by) ? ORB_GLOW_INK : 0;
}

// ---- Atmospheric Post-Processing (8x8 Bayer Pattern Fade on Crescent Washes, Clock Glow & Bottom Orb) ---
function post(rgba: Uint8ClampedArray, w: number, h: number, f: HudStyleFrame): void {
  const ink = parseHexInk(f.design.global.ink);
  const ch = ink[1] >= ink[0] && ink[1] >= ink[2] ? 1 : ink[0] >= ink[2] ? 0 : 2;
  const full = Math.max(1, ink[ch]);

  const kc = f.design.global.keepClear ?? { w: 192, h: 120 };
  const kcX0 = Math.floor(w / 2 - kc.w / 2);
  const kcX1 = Math.ceil(w / 2 + kc.w / 2);
  const kcY0 = Math.floor(h / 2 - kc.h / 2);
  const kcY1 = Math.ceil(h / 2 + kc.h / 2);
  const inKeepClear = (x: number, y: number) => x >= kcX0 && x < kcX1 && y >= kcY0 && y < kcY1;

  const haloBoxes = frameHaloBoxes.get(f) ?? [];
  const inTextHalo = (x: number, y: number) => {
    for (let i = 0; i < haloBoxes.length; i++) {
      const b = haloBoxes[i];
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return true;
    }
    return false;
  };

  const levelAt = (i: number) => rgba[i * 4 + ch] / full;
  const raise = (x: number, y: number, v: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h || inKeepClear(x, y)) return;
    const i = y * w + x;
    if (v > levelAt(i)) {
      rgba[i * 4] = Math.round(ink[0] * v);
      rgba[i * 4 + 1] = Math.round(ink[1] * v);
      rgba[i * 4 + 2] = Math.round(ink[2] * v);
      rgba[i * 4 + 3] = 255;
    }
  };

  // 1. Side crescent washes: fixed L3 ink, 8x8 Bayer pattern fade in absolute screen coordinates, respecting 2 px text halo.
  const washV = CRESCENT_WASH_INK / 15;
  for (let y = SIDE_Y0 + 2; y <= SIDE_Y1 - 2; y++) {
    const lxStart = Math.ceil(leftArcX(y) + 1);
    const lxEnd = Math.min(kcX0 - 2, w - 1);
    for (let x = lxStart; x <= lxEnd; x++) {
      const env = crescentWashEnvelope(x, y, 'left');
      if (env <= 0.03) break;
      if (!inTextHalo(x, y) && bayerLit(crescentWashFillSixteenths(env), x, y)) raise(x, y, washV);
    }

    const rxEnd = Math.floor(rightArcX(y) - 1);
    const rxStart = Math.max(kcX1 + 2, 0);
    for (let x = rxEnd; x >= rxStart; x--) {
      const env = crescentWashEnvelope(x, y, 'right');
      if (env <= 0.03) break;
      if (!inTextHalo(x, y) && bayerLit(crescentWashFillSixteenths(env), x, y)) raise(x, y, washV);
    }
  }

  // 2. Clock glow: tight r=3 box-blur intensity mapped onto 8x8 Bayer pattern at fixed L3 ink (skipping date halo).
  const clockSlot = f.design.slots.find(s => s.show && ((s as VeilSlot).role === 'clock' || s.id === 'time'));
  if (clockSlot) {
    const ax0 = clamp(Math.floor(clockSlot.x - 32), 0, w - 1);
    const ax1 = clamp(Math.ceil(clockSlot.x + 32), 0, w - 1);
    const ay0 = clamp(Math.floor(clockSlot.y - 12), 0, h - 1);
    const ay1 = clamp(Math.ceil(clockSlot.y + 12), 0, h - 1);
    const bw = ax1 - ax0 + 1;
    const bh = ay1 - ay0 + 1;
    if (bw > 1 && bh > 1) {
      const src = new Float32Array(bw * bh);
      const tmp = new Float32Array(bw * bh);
      for (let yy = 0; yy < bh; yy++) {
        for (let xx = 0; xx < bw; xx++) src[yy * bw + xx] = levelAt((ay0 + yy) * w + (ax0 + xx));
      }
      const r = CLOCK_BLOOM_RADIUS;
      const span = 2 * r + 1;
      for (let yy = 0; yy < bh; yy++) {
        for (let xx = 0; xx < bw; xx++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += src[yy * bw + clamp(xx + k, 0, bw - 1)];
          tmp[yy * bw + xx] = sum / span;
        }
      }
      const clockV = CLOCK_BLOOM_PEAK / 15;
      for (let yy = 0; yy < bh; yy++) {
        for (let xx = 0; xx < bw; xx++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += tmp[clamp(yy + k, 0, bh - 1) * bw + xx];
          const gx = ax0 + xx;
          const gy = ay0 + yy;
          if (inTextHalo(gx, gy)) continue;
          const fk = clockGlowFillSixteenths(sum / span);
          if (bayerLit(fk, gx, gy)) raise(gx, gy, clockV);
        }
      }
    }
  }

  // 3. Bottom orb halo: small, faint 8x8 Bayer pattern fade (fixed L3 ink, <= 5 px past pearl edge).
  const railSlot = f.design.slots.find(s => s.show && s.kind === 'modules');
  if (railSlot) {
    const mods = f.rail.modules.length ? f.rail.modules : ['CODE'];
    const n = mods.length;
    const totalW = Math.min((railSlot.w as number | undefined) ?? 184, 210);
    const sp = totalW / n;
    const ballIdx = clamp(Math.round(f.rail.ball), 0, n - 1);
    const bx = railSlot.x - totalW / 2 + sp * (ballIdx + 0.5);
    const by = bottomArcY(bx);

    const maxR = Math.ceil(ORB_CORE_RADIUS + ORB_GLOW_RADIUS + 1);
    const yStart = Math.max(kcY1 + 1, Math.floor(by - maxR));
    const yEnd = Math.min(h - 1, Math.ceil(by + maxR));
    const xStart = Math.max(0, Math.floor(bx - maxR));
    const xEnd = Math.min(w - 1, Math.ceil(bx + maxR));
    const orbV = ORB_GLOW_INK / 15;
    for (let y = yStart; y <= yEnd; y++) {
      for (let x = xStart; x <= xEnd; x++) {
        if (!inTextHalo(x, y) && orbGlowLit(x, y, bx, by)) raise(x, y, orbV);
      }
    }
  }
}
