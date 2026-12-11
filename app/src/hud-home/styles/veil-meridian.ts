// Veil Meridian (track 2, concept 03): curved aperture HUD with thin tapering top canopy, opposing left/right
// crescent arcs, feathered elliptical L1-2 perimeter mist pockets, borderless horizontal data clusters hugging the
// curves, and a gently upward-curved bottom meridian rail with a luminous pearl orb under the selected module.
//
// Drawn procedurally (no pre-baked images) at 576x288 for 16-level monochrome green:
// - Display typography (apex clock, date, top canopy metadata, bottom meridian rail): Chakra Petch SemiBold
//   (the shared subset app/src/hud-home/fonts/chakra.ttf, SIL OFL 1.1), falling back gracefully to HUDF-robotomono.
// - Tabular data and feeds (LLM usage bars, messages, markets glance, coding alerts): IBM Plex Mono subset
//   (HUDF-blexmono), with the app's bundled 12x12 CJK pixel fallback for CJK/non-ASCII glyphs; unsupported
//   characters (emoji, rare symbols) are dropped cleanly so no missing-glyph box is ever drawn.
// - All text baselines are strictly horizontal (per docs/hud-home/track-2.md hardware note) while row anchors
//   and aperture arcs preserve the curved lens feel.
// - Every element is driven by a standard complication slot in VEIL_MERIDIAN_DESIGN so Settings > HUD home can
//   swap fields and parameters independently.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudStyle, HudStyleFrame, ResolvedSlot } from './types';
import { CHAKRA_METRICS, chakraCss, chakraEm } from './veil-meridian/font';

const W = 576;
const H = 288;
const RIGHT_COL_X0 = 420;

// ---- Aperture curve geometry (576 x 288) ------------------------------------------------
// Left & right opposing elliptical crescent arcs framing an open central oval.
const SIDE_Y0 = 34;
const SIDE_Y1 = 254;
const SIDE_CY = 144;
const SIDE_HALF = 110;

export function leftArcX(y: number): number {
  const t = clamp((y - SIDE_CY) / SIDE_HALF, -1, 1);
  return 39 + 33 * t * t;
}
export function rightArcX(y: number): number {
  return W - leftArcX(y);
}

// Top canopy arcs cradling the centered apex clock.
const TOP_X_OUTER = 68;
const TOP_X_INNER = 246;
export function topCanopyY(u: number): number {
  const c = clamp(u, 0, 1);
  return 10 + 22 * Math.sin(c * Math.PI / 2);
}

// Bottom meridian arc bowing gently upward across the centre.
const BOT_X0 = 78;
const BOT_X1 = 498;
const BOT_HALF = (BOT_X1 - BOT_X0) / 2;
export function bottomArcY(x: number): number {
  const u = clamp((x - W / 2) / BOT_HALF, -1, 1);
  return 260 + 24 * u * u;
}

// ---- Default slot layout (design-v2 shape) ----------------------------------------------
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
  ...(base.kind === 'readout' ? { w: 120, label: false } : {}),
  ...(base.kind === 'bar' ? { w: 104, h: 4 } : {}),
  ...(base.kind === 'list' ? { w: 128, lines: 3, title: false } : {}),
  ...(base.kind === 'modules' ? { w: 216 } : {}),
  ...base,
}) as VeilSlot;

export const VEIL_MERIDIAN_SLOTS: VeilSlot[] = [
  // Top apex: centered clock & date
  makeSlot({ id: 'time', kind: 'readout', field: 'time.clock', role: 'clock', x: 288, y: 26, w: 72, cap: 16.5, brightness: 15 }),
  makeSlot({ id: 'date', kind: 'readout', field: 'date', role: 'date', x: 288, y: 45, w: 96, cap: 5.5, brightness: 10 }),

  // Top-left canopy: weather (temp · cond · humidity)
  makeSlot({ id: 'wx1', kind: 'readout', field: 'weather.temp', role: 'canopy', row: 'topL', order: 0, align: 'right', x: 145, y: 15, w: 40, cap: 5.5, brightness: 11, sep: ' · ' }),
  makeSlot({ id: 'wx2', kind: 'readout', field: 'weather.cond', role: 'canopy', row: 'topL', order: 1, align: 'right', x: 168, y: 15, w: 50, cap: 5.5, brightness: 10, sep: ' · ' }),
  makeSlot({ id: 'wx3', kind: 'readout', field: 'weather.humidity', role: 'canopy', row: 'topL', order: 2, align: 'right', x: 188, y: 15, w: 40, cap: 5.5, brightness: 10, sep: ' · ' }),

  // Top-right canopy: next meeting countdown & title
  makeSlot({ id: 'mtg1', kind: 'readout', field: 'meeting.in', role: 'canopy', row: 'topR', order: 0, align: 'left', x: 390, y: 15, w: 60, cap: 5.5, brightness: 12, prefix: 'NEXT ', sep: ' · ' }),
  makeSlot({ id: 'mtg2', kind: 'readout', field: 'meeting.title', role: 'canopy', row: 'topR', order: 1, align: 'left', x: 440, y: 15, w: 100, cap: 5.5, brightness: 11, upper: true, sep: ' · ' }),

  // Left crescent: 5 LLM usage bars (vertically balanced with right crescent markets)
  makeSlot({ id: 'u1', kind: 'bar', field: 'claude.5h', role: 'meter', x: 96, y: 88, w: 84, h: 4, cap: 5.4, brightness: 12 }),
  makeSlot({ id: 'u2', kind: 'bar', field: 'claude.week', role: 'meter', x: 93, y: 106, w: 84, h: 4, cap: 5.4, brightness: 12 }),
  makeSlot({ id: 'u3', kind: 'bar', field: 'codex.week', role: 'meter', x: 91, y: 124, w: 84, h: 4, cap: 5.4, brightness: 11 }),
  makeSlot({ id: 'u4', kind: 'bar', field: 'cursor.plan', role: 'meter', x: 91, y: 142, w: 84, h: 4, cap: 5.4, brightness: 11 }),
  makeSlot({ id: 'u5', kind: 'bar', field: 'agy.gemini.week', role: 'meter', x: 93, y: 160, w: 84, h: 4, cap: 5.4, brightness: 11 }),

  // Left crescent: newest rolling messages (up to 3 lines, generous spacing for 12px CJK fallback)
  makeSlot({ id: 'msgs', kind: 'list', field: 'feed.messages', role: 'list', align: 'left', x: 112, y: 182, w: 124, lines: 3, step: 13.5, cap: 5.2, brightness: 11 }),

  // Right crescent: markets glance (exchange countdown, 2 indices, ticker price + change)
  makeSlot({ id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, role: 'market', row: 'm1', align: 'right', x: 472, y: 94, w: 106, cap: 5.6, brightness: 12 }),
  makeSlot({ id: 'ix1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, role: 'market', row: 'm2', align: 'right', x: 472, y: 113, w: 106, cap: 5.4, brightness: 11 }),
  makeSlot({ id: 'ix2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, role: 'market', row: 'm3', align: 'right', x: 472, y: 132, w: 106, cap: 5.4, brightness: 11 }),
  makeSlot({ id: 'tk1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, role: 'market', row: 'm4', order: 0, align: 'right', x: 456, y: 151, w: 60, cap: 5.4, brightness: 11 }),
  makeSlot({ id: 'tk2', kind: 'readout', field: 'ticker.change', params: { ticker: 'NVDA' }, role: 'market', row: 'm4', order: 1, align: 'right', x: 502, y: 151, w: 46, cap: 5.4, brightness: 11 }),

  // Right crescent: coding notifications (2 lines)
  makeSlot({ id: 'code', kind: 'list', field: 'feed.coding', role: 'list', align: 'right', x: 472, y: 182, w: 106, lines: 2, step: 14, cap: 5.2, brightness: 11 }),

  // Bottom meridian rail
  makeSlot({ id: 'modules', kind: 'modules', field: 'modules', role: 'rail', x: 288, y: 254, w: 216, cap: 5.5, brightness: 12 }),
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
    fontSize: 5.5,
    weight: 400,
    labelFont: 'blexmono',
    labelSize: 5,
    labelWeight: 400,
    glow: false,
    glowSize: 0,
    safe: 4,
    keepClear: { w: 180, h: 110 },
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
const dimTrack = (b: number) => clamp(Math.round(b * 0.28), 1, 5);
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return (h ^ (h >>> 16)) / 4294967296;
};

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
    draw,
    post,
  };
}

type Piece = { text: string; level: number };

function draw(ctx: HudContext, f: HudStyleFrame): HudReport {
  const R: HudReport = { slots: [], texts: [], warnings: [] };
  const fallback = pixelFallbackFont(f.hud);

  const px = (x: number, y: number, w: number, h: number, level: number) => {
    ctx.fillStyle = f.ink(level);
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };

  // Draw hybrid smooth outline text with crisp bundled CJK pixel fallback (never draws missing-glyph boxes).
  const drawText = (
    raw: string,
    x: number,
    y: number,
    font: LocalFont,
    level: number,
    align: 'left' | 'right' | 'center',
    slotId: string,
    maxW = 0,
  ): number => {
    const fitted = fitLocal(raw, font, maxW, f.hud, fallback);
    const s = fitted.s;
    if (!s) return 0;
    const width = measureLocal(s, font, f.hud, fallback);
    const x0 = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    const base = Math.round(y + font.cap / 2);
    const sc = outlineScale(font.family, font.cap, f.hud);
    const css = outlineCss(font, f);

    ctx.fillStyle = f.ink(level);
    ctx.font = css;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fontKerning = 'none';

    let pen = x0;
    let run = '';
    let runX = x0;
    let hasFallback = false;

    const flushRun = () => {
      if (!run) return;
      ctx.fillText(run, runX, base);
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
          // Vertically centre the 12px fallback glyph on the line's visual midpoint y.
          const gx0 = Math.round(pen + g.xo);
          const gy0 = Math.round(y - g.h / 2);
          for (let rowIdx = 0; rowIdx < g.h; rowIdx++) {
            const rowBits = g.rows[rowIdx];
            if (!rowBits) continue;
            for (let col = 0; col < g.w; col++) {
              if (!((rowBits >>> (g.bits - 1 - col)) & 1)) continue;
              let end = col;
              while (end + 1 < g.w && ((rowBits >>> (g.bits - 2 - end)) & 1)) end++;
              ctx.fillRect(gx0 + col, gy0 + rowIdx, end - col + 1, 1);
              col = end;
            }
          }
          pen += g.adv;
        }
      }
    }
    flushRun();

    const yTop = hasFallback ? Math.min(base - font.cap, Math.round(y - 6)) : base - font.cap;
    const yBot = hasFallback ? Math.max(base + Math.ceil(font.cap * 0.3), Math.round(y + 6)) : base + Math.ceil(font.cap * 0.3);
    R.texts.push({ slot: slotId, text: s, x0, y0: yTop, x1: x0 + width, y1: yBot, clipped: fitted.clipped });
    return width;
  };

  // Draw a multi-piece line with independent brightness levels and safe truncation.
  const drawPieces = (
    piecesInput: Piece[],
    x: number,
    y: number,
    font: LocalFont,
    align: 'left' | 'right',
    slotId: string,
    maxW: number,
    shrinkIdx = 0,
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

      // If still over maxW (multiple long pieces), trim from the end piece backwards.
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
    for (let i = 0; i < pieces.length; i++) {
      if (!pieces[i].text) continue;
      drawText(pieces[i].text, pen, y, font, pieces[i].level, 'left', slotId);
      pen += widths[i];
    }
    return [xStart, y - font.cap / 2 - 1, xStart + total, y + font.cap / 2 + 2];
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
    return clamp(9.5 * fadeIn * tipSoft, 1, 10);
  };
  const canopyWidth = (u: number) => 0.55 + 1.05 * Math.pow(clamp(u, 0, 1), 1.1);
  // Left top canopy
  strokeTaperedCurve(
    36,
    u => [TOP_X_OUTER + canopySpan * u, topCanopyY(u)],
    canopyLevel,
    canopyWidth,
  );
  // Subtle lower sheen parallel to inner half of left top canopy
  strokeTaperedCurve(
    18,
    u => [TOP_X_OUTER + canopySpan * (0.45 + 0.53 * u), topCanopyY(0.45 + 0.53 * u) + 1.6],
    u => 3 * Math.sin(u * Math.PI),
    () => 0.8,
  );
  // Right top canopy (mirror)
  strokeTaperedCurve(
    36,
    u => [W - (TOP_X_OUTER + canopySpan * u), topCanopyY(u)],
    canopyLevel,
    canopyWidth,
  );
  strokeTaperedCurve(
    18,
    u => [W - (TOP_X_OUTER + canopySpan * (0.45 + 0.53 * u)), topCanopyY(0.45 + 0.53 * u) + 1.6],
    u => 3 * Math.sin(u * Math.PI),
    () => 0.8,
  );

  // Left & right crescent arcs
  const sideLevel = (t: number) => {
    const s = 2 * t - 1; // -1..1
    return clamp(9 * Math.pow(Math.max(0, 1 - s * s), 1.15), 0, 9);
  };
  const sideWidth = (t: number) => {
    const s = 2 * t - 1;
    return 0.5 + 1.15 * Math.max(0, 1 - s * s);
  };
  strokeTaperedCurve(
    44,
    t => { const y = SIDE_Y0 + (SIDE_Y1 - SIDE_Y0) * t; return [leftArcX(y), y]; },
    sideLevel,
    sideWidth,
  );
  // Soft inner optical rim along the left arc
  strokeTaperedCurve(
    28,
    t => { const y = SIDE_Y0 + 18 + (SIDE_Y1 - SIDE_Y0 - 36) * t; return [leftArcX(y) + 1.8, y]; },
    t => { const s = 2 * t - 1; return 2.6 * Math.max(0, 1 - s * s); },
    () => 0.8,
  );
  // Right crescent arc (mirror)
  strokeTaperedCurve(
    44,
    t => { const y = SIDE_Y0 + (SIDE_Y1 - SIDE_Y0) * t; return [rightArcX(y), y]; },
    sideLevel,
    sideWidth,
  );
  strokeTaperedCurve(
    28,
    t => { const y = SIDE_Y0 + 18 + (SIDE_Y1 - SIDE_Y0 - 36) * t; return [rightArcX(y) - 1.8, y]; },
    t => { const s = 2 * t - 1; return 2.6 * Math.max(0, 1 - s * s); },
    () => 0.8,
  );

  // Bottom meridian arc
  strokeTaperedCurve(
    56,
    t => { const x = BOT_X0 + (BOT_X1 - BOT_X0) * t; return [x, bottomArcY(x)]; },
    t => { const u = 2 * t - 1; return clamp(10 * Math.pow(Math.max(0, 1 - u * u), 1.25), 0, 10); },
    t => { const u = 2 * t - 1; return 0.55 + 1.15 * Math.max(0, 1 - u * u); },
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
      cap: v.cap ?? m?.cap ?? 5.5,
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
      const tw = drawText(r.full, s.x, s.y, font, r.warn ? 15 : s.brightness, 'center', s.id, 108);
      R.slots.push({ id: s.id, kind: s.kind, box: [s.x - tw / 2, s.y - meta.cap / 2 - 1, s.x + tw / 2, s.y + meta.cap / 2 + 2] });
    } else if (meta.role === 'date') {
      const r = res.get(s.id)!;
      const font: LocalFont = { family: 'chakra', cap: meta.cap };
      const tw = drawText(r.full.toUpperCase(), s.x, s.y, font, r.warn ? 15 : s.brightness, 'center', s.id, 112);
      R.slots.push({ id: s.id, kind: s.kind, box: [s.x - tw / 2, s.y - meta.cap / 2 - 1, s.x + tw / 2, s.y + meta.cap / 2 + 2] });
    } else if (meta.role === 'meter') {
      R.slots.push({ id: s.id, kind: s.kind, box: drawMeter(s, meta, res.get(s.id)!) });
    } else if (meta.role === 'list') {
      R.slots.push({ id: s.id, kind: s.kind, box: drawList(s, meta) });
    } else if (meta.role === 'rail') {
      R.slots.push({ id: s.id, kind: s.kind, box: drawRail(s, meta) });
    }
  }

  // ---- 3. Top Canopy Wings (Weather Left, Next Meeting Right) ---------------------------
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
      // Only prepend 'NEXT ' when the slot is still showing meeting.in (so swaps in Settings stay truthful).
      if (meta.prefix && c.field === 'meeting.in') {
        val = r.value !== null ? `${meta.prefix}${val}` : val;
      } else if (
        // If user swapped a weather/meeting canopy slot to a metric needing a label (battery, usage, exchange, index), show short label.
        !['weather.temp', 'weather.feels', 'weather.cond', 'weather.humidity', 'meeting.in', 'meeting.title', 'time.clock', 'date'].includes(c.field) &&
        r.short
      ) {
        val = `${r.short} ${val}`;
      }
      if (idx > 0) pieces.push({ text: meta.sep ?? ' · ', level: clamp(Math.round(c.brightness * 0.55), 1, 8) });
      pieces.push({ text: val, level: r.warn ? 15 : c.brightness });
    });

    // Anchor cleanly beside the apex clock above the canopy arcs.
    const anchorX = isLeftWing ? 242 : 334;
    const maxW = isLeftWing ? 132 : 148;
    const shrinkIdx = isLeftWing ? 0 : pieces.length - 1;
    const box = drawPieces(pieces, anchorX, first.slot.y, font, isLeftWing ? 'right' : 'left', first.slot.id, maxW, shrinkIdx);
    for (const { slot: c } of entries) R.slots.push({ id: c.id, kind: c.kind, box });
  }

  // ---- 4. Right Crescent Markets Glance -------------------------------------------------
  const marketOrder = [...marketRows.entries()].sort((a, b) => a[1][0].slot.y - b[1][0].slot.y);
  marketOrder.forEach(([, entries], rowIdx) => {
    entries.sort((a, b) => (a.meta.order ?? 0) - (b.meta.order ?? 0));
    const first = entries[0];
    const y = first.slot.y;
    const x1 = Math.round(rightArcX(y) - 10);
    const x0 = RIGHT_COL_X0;
    const rowW = Math.max(60, x1 - x0);
    const font: LocalFont = { family: 'blexmono', cap: first.meta.cap };

    // Single-slot market row: label left, value right (e.g., NYSE .... 1H18, SPX .... +0.8%).
    if (entries.length === 1) {
      const { slot: c } = first;
      const r = res.get(c.id)!;
      const label = (r.short || c.field).toUpperCase();
      const value = formatMarketVal(r);
      const labelW = drawText(label, x0, y, font, lv(c.brightness, -1), 'left', c.id, rowW * 0.54);
      const valMax = Math.max(24, rowW - labelW - 4);
      drawText(value, x1, y, font, r.warn ? 15 : lv(c.brightness, 1), 'right', c.id, valMax);
      R.slots.push({ id: c.id, kind: c.kind, box: [x0, y - first.meta.cap / 2 - 1, x1, y + first.meta.cap / 2 + 2] });
    } else {
      // Paired ticker row (e.g., tk1 price + tk2 change): shared short label on the left, values on the right.
      const r0 = res.get(entries[0].slot.id)!;
      const r1 = res.get(entries[1].slot.id)!;
      const sameShort = r0.short && r0.short === r1.short;
      const b0 = entries[0].slot.brightness;
      const b1 = entries[1].slot.brightness;
      if (sameShort) {
        const label = compactTickerLabel(r0.short);
        const labelW = drawText(label, x0, y, font, lv(Math.max(b0, b1), -1), 'left', entries[0].slot.id, rowW * 0.44);
        const valRoom = Math.max(36, rowW - labelW - 4);
        const pPieces: Piece[] = [
          { text: formatCompactPrice(r0), level: r0.warn ? 15 : lv(b0, 1) },
          { text: ' ', level: lv(b1, -3) },
          { text: formatMarketVal(r1), level: r1.warn ? 15 : lv(b1, 1) },
        ];
        drawPieces(pPieces, x1, y, font, 'right', entries[1].slot.id, valRoom, 0);
      } else {
        const pPieces: Piece[] = [
          { text: `${r0.short} ${formatCompactPrice(r0)}`, level: r0.warn ? 15 : b0 },
          { text: ' ', level: lv(b1, -3) },
          { text: `${r1.short} ${formatMarketVal(r1)}`, level: r1.warn ? 15 : b1 },
        ];
        drawPieces(pPieces, x1, y, font, 'right', entries[0].slot.id, rowW, 0);
      }
      const box: [number, number, number, number] = [x0, y - first.meta.cap / 2 - 1, x1, y + first.meta.cap / 2 + 2];
      for (const { slot: c } of entries) R.slots.push({ id: c.id, kind: c.kind, box });
    }

    // Whisper-thin divider line beneath rows 1..3 (matching the concept's subtle market separators).
    if (rowIdx < marketOrder.length - 1) {
      const divY = Math.round(y + 9.5);
      const avgB = entries.reduce((sum, e) => sum + e.slot.brightness, 0) / entries.length;
      const divLvl = avgB <= 5 ? 1 : 2;
      ctx.fillStyle = f.ink(divLvl);
      ctx.fillRect(x0, divY, rowW, 1);
    }
  });

  // ---- 5. Left Crescent LLM Usage Bars --------------------------------------------------
  function drawMeter(s: HudSlot, meta: VeilSlotMeta, r: ResolvedSlot): [number, number, number, number] {
    const x0 = Math.round(leftArcX(s.y) + 10);
    const barW = Math.min(meta.w ?? 84, 152 - x0);
    const font: LocalFont = { family: 'blexmono', cap: meta.cap };
    const label = METER_LABEL[s.field] ?? (r.short || s.field).toUpperCase();
    const textY = s.y - 4.5;
    const pieces: Piece[] = [
      { text: `${label} `, level: lv(s.brightness, -1) },
      { text: r.full, level: r.warn ? 15 : lv(s.brightness, 1) },
    ];
    drawPieces(pieces, x0, textY, font, 'left', s.id, Math.max(barW, 96), 0);

    // Slim horizontal track + glowing fill bar
    const trackY = Math.round(s.y + 3);
    const min = typeof s.min === 'number' ? s.min : r.min;
    const max = typeof s.max === 'number' ? s.max : r.max;
    const span = max > min ? max - min : 1;
    const t = r.value === null ? null : clamp((r.value - min) / span, 0, 1);
    const t0 = r.type === 'chg' && min < 0 && max > 0 ? clamp((0 - min) / span, 0, 1) : 0;

    // Dim track (1.5px smooth line)
    ctx.fillStyle = f.ink(dimTrack(s.brightness));
    ctx.fillRect(x0, trackY, barW, 1.5);

    if (t !== null) {
      const lo = Math.min(t0, t);
      const hi = Math.max(t0, t);
      const fx0 = x0 + barW * lo;
      const fw = Math.max(hi > lo ? 2 : 0, barW * (hi - lo));
      if (fw > 0) {
        const fillLvl = r.warn ? 15 : lv(s.brightness, 2);
        ctx.fillStyle = f.ink(fillLvl);
        ctx.fillRect(fx0, trackY - 0.5, fw, 2.5);
        // Subtle specular tip at the bar head
        if (fw >= 4 && s.brightness >= 8) {
          ctx.fillStyle = f.ink(lv(fillLvl, 1));
          ctx.fillRect(Math.round(fx0 + fw - 2), trackY - 0.5, 2, 2.5);
        }
      }
      if (t0 > 0) {
        ctx.fillStyle = f.ink(lv(s.brightness, -2));
        ctx.fillRect(Math.round(x0 + barW * t0), trackY - 1, 1, 4);
      }
    }

    return [x0, textY - meta.cap / 2 - 1, x0 + barW, trackY + 3];
  }

  // ---- 6. Borderless Lists (Messages Left, Coding Alerts Right) -------------------------
  function drawList(s: HudSlot, meta: VeilSlotMeta): [number, number, number, number] {
    const font: LocalFont = { family: 'blexmono', cap: meta.cap };
    const items = listItems(s.field, f.data);
    const maxLines = meta.lines ?? 3;
    const step = meta.step ?? 12;
    const isRight = meta.align === 'right';

    let minX = W;
    let maxX = 0;

    if (!items.length) {
      const rowX0 = isRight ? RIGHT_COL_X0 : Math.round(leftArcX(s.y) + 10);
      drawText('--', rowX0, s.y, font, lv(s.brightness, -5), 'left', s.id, 40);
      return [rowX0, s.y - meta.cap / 2 - 1, rowX0 + 104, s.y + meta.cap / 2 + 2];
    }

    items.slice(0, maxLines).forEach((it, idx) => {
      const y = Math.round(s.y + idx * step);
      let x0: number;
      let maxW: number;
      if (isRight) {
        const edgeR = Math.round(rightArcX(y) - 10);
        x0 = RIGHT_COL_X0;
        maxW = Math.max(40, edgeR - x0);
      } else {
        x0 = Math.round(leftArcX(y) + 10);
        maxW = Math.max(40, 176 - x0);
      }
      minX = Math.min(minX, x0);
      maxX = Math.max(maxX, x0 + maxW);

      const markW = it.mark === 'done' ? 10 : it.mark === 'wait' ? 9 : 7;
      if (it.mark === 'wait') {
        // Luminous waiting diamond (5x5 px)
        const dLvl = s.brightness <= 5 ? s.brightness : 15;
        drawDiamond(x0 + 2.5, y, dLvl);
      } else if (it.mark === 'done') {
        // Crisp finished checkmark with clean gap before text
        drawCheck(x0 + 0.5, y, lv(s.brightness, 0));
      } else {
        // Message bullet dot
        ctx.fillStyle = f.ink(lv(s.brightness, 1));
        ctx.beginPath();
        ctx.arc(x0 + 2, y + 0.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
        // Software canvas fallback pixel for bullet
        px(x0 + 1, y, 2, 2, lv(s.brightness, 1));
      }

      const pieces: Piece[] = [];
      if (it.head) {
        pieces.push({ text: it.body ? `${it.head}: ` : it.head, level: it.mark === 'wait' ? lv(s.brightness, 2) : lv(s.brightness, 1) });
      }
      if (it.body) {
        pieces.push({ text: it.body, level: it.mark === 'wait' ? lv(s.brightness, 1) : lv(s.brightness, -1) });
      }
      drawPieces(pieces, x0 + markW, y, font, 'left', s.id, maxW - markW, pieces.length - 1);
    });

    const bottomY = Math.round(s.y + (Math.min(maxLines, items.length) - 1) * step + meta.cap / 2 + 3);
    return [minX, s.y - meta.cap / 2 - 1, maxX, bottomY];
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
    const totalW = Math.min(meta.w ?? 216, 260);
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
      const labelY = Math.round(arcY - 13);
      const cap = isBall ? meta.cap + 0.5 : meta.cap;
      const level = isBall ? 15 : isLast ? lv(s.brightness, -2) : lv(s.brightness, -5);
      drawText(mod, mx, labelY, { family: 'chakra', cap }, level, 'center', s.id, sp - 3);
      minY = Math.min(minY, labelY - cap / 2 - 1);
      maxY = Math.max(maxY, arcY + 5);
    });

    // Luminous pearl orb riding the meridian curve beneath the selected module.
    const bx = at(ballIdx);
    const by = bottomArcY(bx);
    const pearlRings: [number, number][] = [
      [5.2, 6],
      [4.0, 11],
      [2.8, 14],
      [1.6, 15],
    ];
    for (const [rad, lvl] of pearlRings) {
      ctx.fillStyle = f.ink(lvl);
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Software-canvas fallback core so Node pixel checks see the pearl even without path rasterisation.
    px(bx - 2, by - 2, 5, 5, 15);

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
  // Keep compact display matching concept when space is tight (e.g. 'FBKM US' -> 'FBKM US' fits, long names truncate via fitLocal).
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
    // Fallback when hudData only carries anonymous waiting count entries.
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

// ---- Atmospheric Post-Processing (Feathered L1-2 Crescent Mist + Pearl & Clock Bloom) ---
function post(rgba: Uint8ClampedArray, w: number, h: number, f: HudStyleFrame): void {
  const ink = parseHexInk(f.design.global.ink);
  const ch = ink[1] >= ink[0] && ink[1] >= ink[2] ? 1 : ink[0] >= ink[2] ? 0 : 2;
  const full = Math.max(1, ink[ch]);

  const kc = f.design.global.keepClear ?? { w: 180, h: 110 };
  const kcX0 = Math.floor(w / 2 - kc.w / 2);
  const kcX1 = Math.ceil(w / 2 + kc.w / 2);
  const kcY0 = Math.floor(h / 2 - kc.h / 2);
  const kcY1 = Math.ceil(h / 2 + kc.h / 2);
  const inKeepClear = (x: number, y: number) => x >= kcX0 && x < kcX1 && y >= kcY0 && y < kcY1;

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

  // 1. Feathered elliptical mist pockets inside the left & right curved crescents (levels 1-2,
  // dissolving smoothly to L0 well before the central sightline).
  for (let y = SIDE_Y0 + 4; y <= SIDE_Y1 - 4; y++) {
    const t = (y - SIDE_CY) / (SIDE_HALF - 2);
    const vEnv = Math.max(0, 1 - t * t);
    if (vEnv <= 0.02) continue;

    const arcL = leftArcX(y);
    const innerDepth = 128 * Math.pow(vEnv, 0.45); // cradles the bars, markets, and feeds cleanly

    // Left crescent pocket
    const lxStart = Math.ceil(arcL + 1);
    const lxEnd = Math.min(kcX0 - 4, Math.floor(arcL + innerDepth));
    for (let x = lxStart; x <= lxEnd; x++) {
      const dx = (x - arcL) / Math.max(1, innerDepth);
      // Smooth plateau in the crescent heart, feathering softly to 0 well before the centre
      const radial = Math.sin(Math.min(1, dx * 1.6) * Math.PI * 0.5) * Math.pow(Math.max(0, 1 - dx), 1.05);
      const mist = (2.5 / 15) * Math.pow(vEnv, 0.65) * radial * 1.55;
      const grain = (hash(x, y) - 0.5) * (0.32 / 15);
      const val = mist + grain;
      if (val >= 0.48 / 15) raise(x, y, Math.min(2.3 / 15, val));
    }

    // Right crescent pocket (exact mirror)
    const arcR = rightArcX(y);
    const rxEnd = Math.floor(arcR - 1);
    const rxStart = Math.max(kcX1 + 4, Math.ceil(arcR - innerDepth));
    for (let x = rxStart; x <= rxEnd; x++) {
      const dx = (arcR - x) / Math.max(1, innerDepth);
      const radial = Math.sin(Math.min(1, dx * 1.6) * Math.PI * 0.5) * Math.pow(Math.max(0, 1 - dx), 1.05);
      const mist = (2.5 / 15) * Math.pow(vEnv, 0.65) * radial * 1.55;
      const grain = (hash(w - 1 - x, y) - 0.5) * (0.32 / 15);
      const val = mist + grain;
      if (val >= 0.48 / 15) raise(x, y, Math.min(2.3 / 15, val));
    }
  }

  // Localized separable box-blur bloom helper (stays outside keep-clear).
  const bloomRect = (x0: number, y0: number, x1: number, y1: number, r: number, gain: number, capV = 0.55) => {
    const ax0 = clamp(Math.floor(x0), 0, w - 1);
    const ax1 = clamp(Math.ceil(x1), 0, w - 1);
    const ay0 = clamp(Math.floor(y0), 0, h - 1);
    const ay1 = clamp(Math.ceil(y1), 0, h - 1);
    const bw = ax1 - ax0 + 1;
    const bh = ay1 - ay0 + 1;
    if (bw <= 1 || bh <= 1) return;
    const src = new Float32Array(bw * bh);
    const tmp = new Float32Array(bw * bh);
    for (let yy = 0; yy < bh; yy++) {
      for (let xx = 0; xx < bw; xx++) src[yy * bw + xx] = levelAt((ay0 + yy) * w + (ax0 + xx));
    }
    const span = 2 * r + 1;
    for (let yy = 0; yy < bh; yy++) {
      for (let xx = 0; xx < bw; xx++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += src[yy * bw + clamp(xx + k, 0, bw - 1)];
        tmp[yy * bw + xx] = sum / span;
      }
    }
    for (let yy = 0; yy < bh; yy++) {
      for (let xx = 0; xx < bw; xx++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += tmp[clamp(yy + k, 0, bh - 1) * bw + xx];
        const v = Math.min(capV, (sum / span) * gain);
        if (v >= 0.5 / 15) raise(ax0 + xx, ay0 + yy, v);
      }
    }
  };

  // 2. Soft apex clock halo (L1-2 behind 14:32)
  const clockSlot = f.design.slots.find(s => s.show && ((s as VeilSlot).role === 'clock' || s.id === 'time'));
  if (clockSlot) {
    bloomRect(clockSlot.x - 40, clockSlot.y - 16, clockSlot.x + 40, clockSlot.y + 16, 3, 0.42, 0.25);
  }

  // 3. Meridian pearl luminous upward halo (L1-4 mist behind pearl and selected module label)
  const railSlot = f.design.slots.find(s => s.show && s.kind === 'modules');
  if (railSlot) {
    const mods = f.rail.modules.length ? f.rail.modules : ['CODE'];
    const n = mods.length;
    const totalW = Math.min((railSlot.w as number | undefined) ?? 216, 260);
    const sp = totalW / n;
    const ballIdx = clamp(Math.round(f.rail.ball), 0, n - 1);
    const bx = railSlot.x - totalW / 2 + sp * (ballIdx + 0.5);
    const by = bottomArcY(bx);

    // Feathered upward Gaussian mist plume enveloping the pearl and lifting softly behind the selected module
    const rx = 30;
    const ry = 28;
    const hcy = by - 9;
    for (let y = Math.max(kcY1 + 1, Math.floor(hcy - ry)); y <= Math.min(h - 1, Math.ceil(by + 14)); y++) {
      for (let x = Math.max(0, Math.floor(bx - rx)); x <= Math.min(w - 1, Math.ceil(bx + rx)); x++) {
        const dx = (x - bx) / rx;
        const dy = (y - hcy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.35) {
          const halo = (2.7 / 15) * Math.exp(-d2 * 2.1);
          const coreDx = (x - bx) / 11;
          const coreDy = (y - by) / 9;
          const coreD2 = coreDx * coreDx + coreDy * coreDy;
          const coreGlow = coreD2 < 1.4 ? (5.8 / 15) * Math.exp(-coreD2 * 2.4) : 0;
          const grain = (hash(x + 17, y + 31) - 0.5) * (0.22 / 15);
          const val = Math.max(halo, coreGlow) + grain;
          if (val >= 0.48 / 15) raise(x, y, val);
        }
      }
    }
    bloomRect(bx - 14, by - 14, bx + 14, by + 10, 2, 0.65, 0.5);
  }
}
