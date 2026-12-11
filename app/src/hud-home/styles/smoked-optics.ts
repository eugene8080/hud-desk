// Smoked Optics (track 2; 2026-12-11): frosted mineral-glass corner wings with 45-degree inner chamfers,
// subtle vertical backlight washes, deterministic 1-level optical film grain, anti-aliased Chakra Petch SemiBold +
// IBM Plex Mono typography, luminous usage pills, and a frosted bottom module rail with a glowing optical orb.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudStyle, HudStyleFrame, ResolvedSlot } from './types';
import { CHAKRA_FAMILY, loadSmokedOpticsFont } from './smoked-optics/font';

export { loadSmokedOpticsFont };

export const SMOKED_OPTICS_ID = 'smoked-optics';
export const SMOKED_OPTICS_NAME = 'Smoked Optics';

const W = 576;
const H = 288;
const KEEP_W = 180;
const KEEP_H = 110;

// ---- Pane geometry -----------------------------------------------------------------------
// Five frosted mineral-glass wings keeping the 180x110 centre 100% transparent (L0) and ~73%
// of the total 576x288 viewport clear glass, matching docs/hud-home/track-2.md section 01.
type CutCorner = 'none' | 'tl' | 'tr' | 'bl' | 'br';
type Pane = { id: string; x0: number; y0: number; x1: number; y1: number; r: number; cutCorner: CutCorner; cut: number };

const PANES: Record<'tl' | 'tr' | 'bl' | 'br' | 'rail', Pane> = {
  tl:   { id: 'tl',   x0: 24,  y0: 8,   x1: 202, y1: 53,  r: 7, cutCorner: 'br',   cut: 15 },
  tr:   { id: 'tr',   x0: 382, y0: 8,   x1: 552, y1: 96,  r: 7, cutCorner: 'bl',   cut: 44 },
  bl:   { id: 'bl',   x0: 24,  y0: 166, x1: 164, y1: 271, r: 7, cutCorner: 'tr',   cut: 36 },
  br:   { id: 'br',   x0: 406, y0: 227, x1: 552, y1: 271, r: 7, cutCorner: 'tl',   cut: 18 },
  rail: { id: 'rail', x0: 188, y0: 249, x1: 388, y1: 271, r: 6, cutCorner: 'none', cut: 0  },
};
const ALL_PANES: Pane[] = [PANES.tl, PANES.tr, PANES.bl, PANES.br, PANES.rail];

// ---- Font metrics ------------------------------------------------------------------------
// Exact advance table for Chakra Petch SemiBold (docs/hud-home/fonts/metrics.json) so widths
// match identically in Node tests and the G2 WebView.
type FontMetrics = { family: string; upm: number; cap: number; desc: number; adv: Map<number, number>; adv0: number; wt: number };

const CHAKRA_ADV: Record<string, number> = {
  '20': 263, '21': 264, '22': 420, '23': 707, '24': 629, '25': 859, '26': 654, '27': 236,
  '28': 335, '29': 335, '2a': 346, '2b': 556, '2c': 227, '2d': 422, '2e': 227, '2f': 503,
  '30': 644, '31': 374, '32': 566, '33': 595, '34': 571, '35': 598, '36': 614, '37': 514,
  '38': 630, '39': 619, '3a': 223, '3b': 223, '3c': 606, '3d': 556, '3e': 606, '3f': 552,
  '40': 827, '41': 637, '42': 662, '43': 647, '44': 680, '45': 598, '46': 568, '47': 668,
  '48': 690, '49': 266, '4a': 572, '4b': 640, '4c': 553, '4d': 793, '4e': 689, '4f': 692,
  '50': 638, '51': 692, '52': 667, '53': 629, '54': 576, '55': 692, '56': 642, '57': 874,
  '58': 636, '59': 620, '5a': 584, '5b': 332, '5c': 518, '5d': 332, '5e': 650, '5f': 462,
  '60': 240, '61': 567, '62': 593, '63': 550, '64': 595, '65': 576, '66': 392, '67': 595,
  '68': 586, '69': 263, '6a': 278, '6b': 553, '6c': 253, '6d': 853, '6e': 584, '6f': 585,
  '70': 595, '71': 588, '72': 401, '73': 528, '74': 406, '75': 583, '76': 501, '77': 722,
  '78': 515, '79': 585, '7a': 490, '7b': 366, '7c': 254, '7d': 366, '7e': 578,
  'b0': 352, 'b7': 227, '2026': 682,
};

function makeMetrics(family: string, upm: number, cap: number, desc: number, advObj: Record<string, number>, wt: number): FontMetrics {
  const adv = new Map<number, number>();
  for (const [hex, u] of Object.entries(advObj)) adv.set(parseInt(hex, 16), u);
  return { family, upm, cap, desc, adv, adv0: adv.get(0x30) ?? upm * 0.6, wt };
}

const CHAKRA_METRICS = makeMetrics(`${CHAKRA_FAMILY}", "HUDF-robotomono", monospace`, 1000, 700, -308, CHAKRA_ADV, 600);

const MONO_ADV: Record<string, number> = {};
for (let c = 0x20; c <= 0x7e; c++) MONO_ADV[c.toString(16)] = 600;
MONO_ADV['b0'] = 600;
MONO_ADV['b7'] = 600;
MONO_ADV['2026'] = 600;
const BLEX_FALLBACK = makeMetrics('HUDF-blexmono", "HUDF-robotomono", monospace', 1000, 698, -275, MONO_ADV, 400);

type StyleFontId = 'chakra' | 'blexmono';
type StyleFont = { id: StyleFontId; cap: number; wt?: number };

function fontMetricsFor(frame: HudStyleFrame, id: StyleFontId): FontMetrics {
  if (id === 'chakra') return CHAKRA_METRICS;
  const vf = frame.hud.VFONTS?.blexmono;
  if (!vf) return BLEX_FALLBACK;
  return makeMetrics(`${vf.family}", "HUDF-robotomono", monospace`, vf.upm, vf.cap, vf.desc, vf.adv, 400);
}

// ---- App CJK bitmap fallback -------------------------------------------------------------
// Parses non-ASCII bitmap glyphs (CJK_12 merged into hud.FONTS by hud-fonts.ts) once per
// HudRenderer instance so CJK messages/titles render crisply without missing-glyph boxes.
type BitmapGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
type CjkTable = { ascent: number; height: number; map: Map<number, BitmapGlyph> };

const cjkCache = new WeakMap<HudRenderer, CjkTable>();

function getCjkTable(hud: HudRenderer): CjkTable {
  const cached = cjkCache.get(hud);
  if (cached) return cached;
  const map = new Map<number, BitmapGlyph>();
  const fonts: HudPixelFont[] = hud.FONTS ? Object.values(hud.FONTS) : [];
  // Prefer terminus (always loaded wide by hudPixelFontsFor) or whichever font carries CJK.
  const ordered = [...fonts].sort((a, b) => (a.id === 'terminus' ? -1 : b.id === 'terminus' ? 1 : 0));
  let ascent = 10;
  let height = 12;
  for (const f of ordered) {
    if (!f?.glyphs) continue;
    for (const entry of f.glyphs.split(';')) {
      const colon = entry.indexOf(':');
      if (colon < 0) continue;
      const cp = parseInt(entry.slice(0, colon), 16);
      if (cp <= 0x7e || cp === 0xb0 || cp === 0xb7 || cp === 0x2026 || map.has(cp)) continue;
      const p = entry.slice(colon + 1).split(',');
      if (p.length < 6) continue;
      const w = +p[1], h = +p[2], bits = 8 * Math.ceil(w / 8), digits = bits / 4;
      const rows: number[] = [];
      for (let i = 0; i < h; i++) rows.push(parseInt(p[5].slice(i * digits, i * digits + digits), 16) || 0);
      map.set(cp, { adv: +p[0], w, h, xo: +p[3], yo: +p[4], rows, bits });
    }
    if (map.size > 0) {
      ascent = f.ascent || 10;
      height = f.height || 12;
      break;
    }
  }
  const tbl: CjkTable = { ascent, height, map };
  cjkCache.set(hud, tbl);
  return tbl;
}

// Keep only outline-supported glyphs and app CJK fallback glyphs; drop emoji & unsupported chars.
function sanitize(str: string, m: FontMetrics, cjk: CjkTable): string {
  let out = '';
  for (const ch of Array.from(String(str ?? ''))) {
    const cp = ch.codePointAt(0)!;
    if (m.adv.has(cp) || cjk.map.has(cp)) out += ch;
  }
  return out;
}

function measureMixed(str: string, m: FontMetrics, cap: number, cjk: CjkTable): number {
  const em = cap * m.upm / m.cap;
  let w = 0;
  for (const ch of Array.from(str)) {
    const cp = ch.codePointAt(0)!;
    const u = m.adv.get(cp);
    if (u !== undefined) { w += (u / m.upm) * em; continue; }
    const g = cjk.map.get(cp);
    if (g) w += g.adv;
  }
  return w;
}

function fitMixed(raw: string, m: FontMetrics, cap: number, maxW: number, cjk: CjkTable): { text: string; clipped: boolean } {
  const clean = sanitize(raw, m, cjk);
  if (!(maxW > 0) || measureMixed(clean, m, cap, cjk) <= maxW) return { text: clean, clipped: false };
  const ell = m.adv.has(0x2026) ? '\u2026' : '...';
  const chars = Array.from(clean);
  while (chars.length && measureMixed(chars.join('').trimEnd() + ell, m, cap, cjk) > maxW) chars.pop();
  return { text: chars.length ? chars.join('').trimEnd() + ell : '', clipped: true };
}

function drawBitmapGlyph(ctx: HudContext, g: BitmapGlyph, penX: number, centerY: number): void {
  const gy = Math.round(centerY - g.h / 2);
  const gx = Math.round(penX + g.xo);
  for (let r = 0; r < g.h; r++) {
    const row = g.rows[r];
    if (!row) continue;
    for (let c = 0; c < g.w; c++) {
      if (!((row >>> (g.bits - 1 - c)) & 1)) continue;
      let e = c;
      while (e + 1 < g.w && ((row >>> (g.bits - 2 - e)) & 1)) e++;
      ctx.fillRect(gx + c, gy + r, e - c + 1, 1);
      c = e;
    }
  }
}

function drawMixedText(
  ctx: HudContext,
  report: HudReport,
  frame: HudStyleFrame,
  cjk: CjkTable,
  slotId: string,
  raw: string,
  x: number,
  y: number,
  font: StyleFont,
  align: 'left' | 'center' | 'right',
  maxW: number,
  level: number,
): { width: number; x0: number; x1: number; text: string } {
  const m = fontMetricsFor(frame, font.id);
  const fit = fitMixed(raw, m, font.cap, maxW, cjk);
  const s = fit.text;
  if (!s) return { width: 0, x0: x, x1: x, text: '' };
  const w = measureMixed(s, m, font.cap, cjk);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const base = Math.round(y + font.cap / 2);
  const em = font.cap * m.upm / m.cap;
  const css = `${Math.round(font.wt ?? m.wt)} ${em.toFixed(2)}px "${m.family}`;

  ctx.fillStyle = frame.ink(clampLevel(level));
  ctx.font = css;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fontKerning = 'none';

  let pen = x0;
  let run = '';
  let runX = pen;
  let hasCjk = false;
  const flush = () => {
    if (!run) return;
    ctx.fillText(run, runX, base);
    run = '';
  };
  for (const ch of Array.from(s)) {
    const cp = ch.codePointAt(0)!;
    const u = m.adv.get(cp);
    if (u !== undefined) {
      if (!run) runX = pen;
      run += ch;
      pen += (u / m.upm) * em;
    } else {
      const g = cjk.map.get(cp);
      if (g) {
        flush();
        hasCjk = true;
        drawBitmapGlyph(ctx, g, pen, y);
        pen += g.adv;
      }
    }
  }
  flush();

  const desc = /[gjpqy,;]/.test(s) ? (Math.abs(m.desc) / m.upm) * em : 0;
  const topY = hasCjk ? Math.min(base - font.cap, Math.round(y - 6)) : base - font.cap;
  const botY = hasCjk ? Math.max(base + desc, Math.round(y + 6)) : base + desc;
  report.texts.push({ slot: slotId, text: s, x0, y0: topY, x1: x0 + w, y1: botY, clipped: fit.clipped });
  return { width: w, x0, x1: x0 + w, text: s };
}

// ---- Math & drawing primitives -----------------------------------------------------------
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clampLevel = (l: number) => clamp(Math.round(l), 0, 15);
const scaleBright = (slotB: number, target: number, ref = 12) => clampLevel(Math.max(1, (slotB / ref) * target));

// Parse the ink hex colour into [R, G, B] so post() stays colour-honest with design.global.ink.
function inkRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x4dff7a;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Trace a rounded rectangle with an optional 45-degree chamfer on one inner corner.
// Uses only HudContext primitives (beginPath, moveTo, lineTo, arc, closePath).
function tracePane(ctx: HudContext, p: Pane, inset = 0): void {
  const x0 = p.x0 + inset, y0 = p.y0 + inset, x1 = p.x1 - inset, y1 = p.y1 - inset;
  const r = Math.max(1, p.r - inset);
  const c = Math.max(0, p.cut - inset * 0.42);
  ctx.beginPath();
  // Start after top-left corner along top edge, going clockwise.
  if (p.cutCorner === 'tl') ctx.moveTo(x0 + c, y0);
  else ctx.moveTo(x0 + r, y0);

  // Top edge -> Top-right corner
  if (p.cutCorner === 'tr') {
    ctx.lineTo(x1 - c, y0);
    ctx.lineTo(x1, y0 + c);
  } else {
    ctx.lineTo(x1 - r, y0);
    ctx.arc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
  }

  // Right edge -> Bottom-right corner
  if (p.cutCorner === 'br') {
    ctx.lineTo(x1, y1 - c);
    ctx.lineTo(x1 - c, y1);
  } else {
    ctx.lineTo(x1, y1 - r);
    ctx.arc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  }

  // Bottom edge -> Bottom-left corner
  if (p.cutCorner === 'bl') {
    ctx.lineTo(x0 + c, y1);
    ctx.lineTo(x0, y1 - c);
  } else {
    ctx.lineTo(x0 + r, y1);
    ctx.arc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  }

  // Left edge -> Top-left corner
  if (p.cutCorner === 'tl') {
    ctx.lineTo(x0, y0 + c);
    ctx.lineTo(x0 + c, y0);
  } else {
    ctx.lineTo(x0, y0 + r);
    ctx.arc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  }
  ctx.closePath();
}

function traceRoundedRect(ctx: HudContext, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arc(x + w - rad, y + rad, rad, -Math.PI / 2, 0);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arc(x + w - rad, y + h - rad, rad, 0, Math.PI / 2);
  ctx.lineTo(x + rad, y + h);
  ctx.arc(x + rad, y + h - rad, rad, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + rad);
  ctx.arc(x + rad, y + rad, rad, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function drawCapsule(ctx: HudContext, x: number, y: number, w: number, h: number, fillStyle: string): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = fillStyle;
  traceRoundedRect(ctx, x, y, Math.max(w, h), h, h / 2);
  ctx.fill();
}

type Canvas2DLike = HudContext & {
  createLinearGradient?(x0: number, y0: number, x1: number, y1: number): { addColorStop(t: number, color: string): void };
};

function drawFrostedPane(ctx: HudContext, frame: HudStyleFrame, p: Pane): void {
  const c2d = ctx as Canvas2DLike;
  // Calm vertical smoked-glass tint (L2.35 along top rim fading smoothly to L1.85 downward).
  ctx.save();
  if (typeof c2d.createLinearGradient === 'function') {
    const grad = c2d.createLinearGradient(p.x0, p.y0, p.x0, p.y1);
    const [r, g, b] = inkRgb(frame.design.global.ink);
    const rgbaAt = (lvl: number) => `rgb(${Math.round(r * lvl / 15)},${Math.round(g * lvl / 15)},${Math.round(b * lvl / 15)})`;
    grad.addColorStop(0, rgbaAt(2.35));
    grad.addColorStop(0.3, rgbaAt(2.05));
    grad.addColorStop(1, rgbaAt(1.8));
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = frame.ink(2);
  }
  tracePane(ctx, p, 0.5);
  ctx.fill();

  // Outer chamfered glass rim bevel: slightly brighter along top/chamfered shoulders.
  if (typeof c2d.createLinearGradient === 'function') {
    const rim = c2d.createLinearGradient(p.x0, p.y0, p.x0, p.y1);
    rim.addColorStop(0, frame.ink(6));
    rim.addColorStop(0.45, frame.ink(5));
    rim.addColorStop(1, frame.ink(4));
    ctx.strokeStyle = rim;
  } else {
    ctx.strokeStyle = frame.ink(5);
  }
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePane(ctx, p, 0.5);
  ctx.stroke();

  // Subtle inner upper specular line for smoked mineral-glass depth.
  const topLeft = p.cutCorner === 'tl' ? p.x0 + p.cut + 2 : p.x0 + p.r;
  const topRight = p.cutCorner === 'tr' ? p.x1 - p.cut - 2 : p.x1 - p.r;
  if (topRight - topLeft > 8) {
    ctx.strokeStyle = frame.ink(3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(topLeft, p.y0 + 1.5);
    ctx.lineTo(topRight, p.y0 + 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

// Smooth vector mini weather icon matching the frosted glass aesthetic.
function drawMiniWeatherIcon(ctx: HudContext, frame: HudStyleFrame, cond: string | null, cx: number, cy: number, level: number): void {
  ctx.save();
  ctx.fillStyle = frame.ink(level);
  ctx.strokeStyle = frame.ink(level);
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const drawCloud = (x: number, y: number, filled: boolean) => {
    ctx.beginPath();
    ctx.arc(x - 2.3, y + 0.6, 2.0, Math.PI * 0.5, Math.PI * 1.55);
    ctx.arc(x + 0.2, y - 0.6, 2.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.arc(x + 2.7, y + 0.7, 1.8, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    if (filled) ctx.fill();
    else ctx.stroke();
  };
  if (cond === 'sun') {
    ctx.beginPath();
    ctx.arc(cx, cy, 2.1, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 3.1, cy + Math.sin(a) * 3.1);
      ctx.lineTo(cx + Math.cos(a) * 4.2, cy + Math.sin(a) * 4.2);
      ctx.stroke();
    }
  } else if (cond === 'cloud') {
    drawCloud(cx, cy + 0.3, true);
  } else if (cond === 'rain') {
    drawCloud(cx, cy - 0.8, true);
    for (const dx of [-2.2, 0.2, 2.5]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx + 0.4, cy + 2.2);
      ctx.lineTo(cx + dx - 0.5, cy + 4.0);
      ctx.stroke();
    }
  } else if (cond === 'storm') {
    drawCloud(cx, cy - 0.9, true);
    ctx.beginPath();
    ctx.moveTo(cx + 0.6, cy + 1.4);
    ctx.lineTo(cx - 1.0, cy + 3.0);
    ctx.lineTo(cx + 0.5, cy + 3.0);
    ctx.lineTo(cx - 0.8, cy + 4.7);
    ctx.stroke();
  } else if (cond === 'snow') {
    drawCloud(cx, cy - 0.9, true);
    for (const dx of [-2.2, 0.2, 2.4]) {
      ctx.fillRect(Math.round(cx + dx), Math.round(cy + 2.8), 1, 1);
    }
  } else if (cond === 'fog') {
    for (const [dy, w] of [[-2, 3.6], [0, 4.2], [2, 3.2]] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - w, cy + dy);
      ctx.lineTo(cx + w, cy + dy);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 2.5, cy);
    ctx.lineTo(cx + 2.5, cy);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Exact Pane SDF for post() grain and masks -------------------------------------------
// Returns negative inside the pane, 0 on boundary, positive outside.
function paneSdf(x: number, y: number, p: Pane): number {
  const cx = (p.x0 + p.x1) / 2;
  const cy = (p.y0 + p.y1) / 2;
  const hw = (p.x1 - p.x0) / 2;
  const hh = (p.y1 - p.y0) / 2;
  const qx = Math.abs(x - cx) - (hw - p.r);
  const qy = Math.abs(y - cy) - (hh - p.r);
  const roundBox = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - p.r;
  if (p.cutCorner === 'none' || p.cut <= 0) return roundBox;
  const invSqrt2 = Math.SQRT1_2;
  let chamfer = -1e6;
  if (p.cutCorner === 'br') chamfer = ((x - (p.x1 - p.cut)) + (y - p.y1)) * invSqrt2;
  else if (p.cutCorner === 'bl') chamfer = (((p.x0 + p.cut) - x) + (y - p.y1)) * invSqrt2;
  else if (p.cutCorner === 'tr') chamfer = ((x - (p.x1 - p.cut)) + (p.y0 - y)) * invSqrt2;
  else if (p.cutCorner === 'tl') chamfer = (((p.x0 + p.cut) - x) + (p.y0 - y)) * invSqrt2;
  return Math.max(roundBox, chamfer);
}

// Fast deterministic integer hash in [-1, 1] for static optical film grain (no flicker).
function grainHash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return ((h & 0xffff) / 32767.5) - 1;
}

// ---- Formatting helpers ------------------------------------------------------------------
const BAR_SHORT: Record<string, string> = {
  'claude.5h': 'CL 5H',
  'claude.week': 'CL 1W',
  'claude.fable': 'CL FA',
  'codex.5h': 'CX 5H',
  'codex.week': 'CX',
  'cursor.plan': 'CR',
  'cursor.auto': 'CR AU',
  'cursor.api': 'CR AP',
  'agy.gemini.5h': 'AG 5H',
  'agy.gemini.week': 'AG',
  'agy.other.week': 'AG 1W',
};

function condLabel(cond: string | null, fallback: string): string {
  if (cond === 'cloud') return 'CLOUDY';
  if (cond === 'sun') return 'CLEAR';
  if (cond === 'rain') return 'RAIN';
  if (cond === 'storm') return 'STORM';
  if (cond === 'fog') return 'FOG';
  if (cond === 'snow') return 'SNOW';
  return fallback;
}

function fmtChg(v: number): string {
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function fmtPrice(v: number): string {
  if (Math.abs(v) >= 1000) return v.toFixed(0);
  if (Math.abs(v) >= 100) return v.toFixed(1);
  return v.toFixed(2);
}

function slotFrac(slot: HudSlot, f: ResolvedSlot): number | null {
  if (f.value === null) return null;
  const min = typeof slot.min === 'number' ? slot.min : f.min;
  const max = typeof slot.max === 'number' ? slot.max : f.max;
  if (max <= min) return 0;
  return clamp((f.value - min) / (max - min), 0, 1);
}

// Compute the module centre x on the frosted bottom rail pill.
function moduleCenterX(index: number, count: number): number {
  const n = Math.max(1, count);
  const padX = 6;
  const innerW = (PANES.rail.x1 - PANES.rail.x0) - 2 * padX;
  const step = innerW / n;
  return PANES.rail.x0 + padX + step * (index + 0.5);
}

// ---- Default design-v2 layout ------------------------------------------------------------
// Every visual element is backed by a standard catalogue slot so Settings > HUD home can swap
// complications freely while preserving Smoked Optics's five frosted-glass wings.
function rawSmokedOpticsDesign(): unknown {
  return {
    version: 2,
    name: SMOKED_OPTICS_NAME,
    canvas: { w: W, h: H },
    global: {
      ink: '#4dff7a',
      render: 'smooth',
      line: 1,
      font: 'blexmono',
      fontSize: 7,
      weight: 600,
      labelFont: 'blexmono',
      labelSize: 6,
      labelWeight: 400,
      glow: false,
      glowSize: 0,
      safe: 6,
      keepClear: { w: KEEP_W, h: KEEP_H },
    },
    slots: [
      // Top-left glass wing: hero clock, date, and weather strip
      { id: 'clock',   kind: 'readout', field: 'time.clock',       params: {},                  x: 68,  y: 31, w: 72,  scale: 2, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
      { id: 'date',    kind: 'readout', field: 'date',             params: {},                  x: 149, y: 23, w: 78,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 12, style: 'plain', show: true, label: false },
      { id: 'wx_temp', kind: 'readout', field: 'weather.temp',     params: {},                  x: 118, y: 39, w: 24,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },
      { id: 'wx_cond', kind: 'readout', field: 'weather.cond',     params: {},                  x: 147, y: 39, w: 40,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 10, style: 'icon',  show: true, label: false },
      { id: 'wx_hum',  kind: 'readout', field: 'weather.humidity', params: {},                  x: 179, y: 39, w: 22,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 10, style: 'plain', show: true, label: false },

      // Top-right glass wing: next meeting + countdown pill over markets glance
      { id: 'mtg_title', kind: 'readout', field: 'meeting.title', params: {},                  x: 440, y: 22, w: 104, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 13, style: 'plain',      show: true, label: false },
      { id: 'mtg_in',    kind: 'readout', field: 'meeting.in',    params: {},                  x: 520, y: 22, w: 46,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 13, style: 'box',        show: true, label: false },
      { id: 'mkt_ex',    kind: 'readout', field: 'market.open',   params: { exchange: 'NYSE' },x: 472, y: 46, w: 142, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 10, style: 'label-left', show: true, label: true },
      { id: 'mkt_idx1',  kind: 'readout', field: 'index.move',    params: { index: 'SPX' },    x: 474, y: 59, w: 138, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 11, style: 'label-left', show: true, label: true },
      { id: 'mkt_idx2',  kind: 'readout', field: 'index.move',    params: { index: 'NDX' },    x: 480, y: 72, w: 128, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 11, style: 'label-left', show: true, label: true },
      { id: 'mkt_tkr',   kind: 'readout', field: 'ticker.price',  params: { ticker: 'NVDA' },  x: 484, y: 85, w: 122, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 11, style: 'label-left', show: true, label: true },

      // Bottom-left glass wing: five LLM usage bars stacked over rolling messages
      { id: 'use_cl5h', kind: 'bar',  field: 'claude.5h',       params: {}, x: 86, y: 178, w: 104, h: 4, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 13, style: 'solid', show: true },
      { id: 'use_cl1w', kind: 'bar',  field: 'claude.week',     params: {}, x: 86, y: 189, w: 104, h: 4, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 13, style: 'solid', show: true },
      { id: 'use_cx',   kind: 'bar',  field: 'codex.week',      params: {}, x: 86, y: 200, w: 104, h: 4, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 13, style: 'solid', show: true },
      { id: 'use_cr',   kind: 'bar',  field: 'cursor.plan',     params: {}, x: 86, y: 211, w: 104, h: 4, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 13, style: 'solid', show: true },
      { id: 'use_ag',   kind: 'bar',  field: 'agy.gemini.week', params: {}, x: 86, y: 222, w: 104, h: 4, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 13, style: 'solid', show: true },
      { id: 'msgs',     kind: 'list', field: 'feed.messages',   params: {}, x: 95, y: 250, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 11, style: 'left', show: true, lines: 3, title: false },

      // Bottom-right glass wing: coding notifications (2 lines)
      { id: 'coding',   kind: 'list', field: 'feed.coding',     params: {}, x: 484, y: 250, w: 120, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 12, style: 'left', show: true, lines: 2, title: false },

      // Bottom-centre frosted module rail pill with optical orb
      { id: 'modules',  kind: 'modules', field: 'modules',      params: {}, x: 288, y: 260, w: 208, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 14, style: 'rail', show: true },
    ],
  };
}

// ---- List item extractor -----------------------------------------------------------------
type ListItem = { mark?: 'wait' | 'done'; head: string; body: string };

function extractListItems(field: string, data: HudData): ListItem[] {
  if (field === 'feed.messages') {
    const feed = Array.isArray(data.feed) ? (data.feed as { from?: string; text?: string }[]) : [];
    return feed.map(m => ({ head: m.from ? `${String(m.from)}:` : '', body: String(m.text ?? '') }));
  }
  if (field === 'feed.coding') {
    const coding = Array.isArray(data.coding) ? (data.coding as { state?: string; ws?: string; text?: string }[]) : [];
    // If hud-data only has anonymous count-only waiting placeholders (ws === '' && text === ''),
    // fold them into one readable status line so Demo/live count-only frames look clean.
    const named = coding.filter(c => (c.ws && c.ws.trim()) || (c.text && c.text.trim()));
    if (!named.length && coding.length > 0) {
      const nWait = coding.filter(c => c.state === 'waiting').length;
      const nDone = coding.length - nWait;
      const out: ListItem[] = [];
      if (nWait > 0) out.push({ mark: 'wait', head: '', body: `${nWait} ${nWait === 1 ? 'session' : 'sessions'} waiting` });
      if (nDone > 0) out.push({ mark: 'done', head: '', body: `${nDone} ${nDone === 1 ? 'session' : 'sessions'} finished` });
      return out;
    }
    return named.map(c => ({
      mark: c.state === 'waiting' ? 'wait' : 'done',
      head: c.ws ? `${String(c.ws)}:` : '',
      body: String(c.text ?? ''),
    }));
  }
  if (field === 'feed.agenda') {
    const meetings = Array.isArray(data.meetings) ? (data.meetings as { title?: string; inMin?: number }[]) : [];
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(data.time ?? ''));
    const nowMin = tm ? (+tm[1] * 60 + +tm[2]) : 0;
    return meetings.map(m => {
      const mins = ((Math.round(nowMin + (Number(m.inMin) || 0)) % 1440) + 1440) % 1440;
      const hh = String(Math.floor(mins / 60)).padStart(2, '0');
      const mm = String(mins % 60).padStart(2, '0');
      return { head: `${hh}:${mm}`, body: String(m.title ?? '') };
    });
  }
  return [];
}

// ---- Main draw() pass --------------------------------------------------------------------
function drawSmokedOptics(ctx: HudContext, frame: HudStyleFrame): HudReport {
  void loadSmokedOpticsFont();
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const cjk = getCjkTable(frame.hud);

  const slots = frame.design.slots.filter(s => s.show);
  const byId = new Map<string, HudSlot>(slots.map(s => [s.id, s]));

  // Draw the five frosted mineral-glass wings (only draw a wing if at least one of its slots is shown).
  const hasAny = (ids: string[]) => ids.some(id => byId.has(id));
  if (hasAny(['clock', 'date', 'wx_temp', 'wx_cond', 'wx_hum'])) drawFrostedPane(ctx, frame, PANES.tl);
  if (hasAny(['mtg_title', 'mtg_in', 'mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'])) drawFrostedPane(ctx, frame, PANES.tr);
  if (hasAny(['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag', 'msgs'])) drawFrostedPane(ctx, frame, PANES.bl);
  if (hasAny(['coding'])) drawFrostedPane(ctx, frame, PANES.br);
  if (hasAny(['modules'])) drawFrostedPane(ctx, frame, PANES.rail);

  // ---- 1. Top-Left Pane (Clock + Date + Weather) -----------------------------------------
  const clockSlot = byId.get('clock');
  if (clockSlot) {
    const f = frame.resolve(clockSlot);
    const dim = f.value === null && f.text === '--';
    const lvl = dim ? scaleBright(clockSlot.brightness, 5, 15) : clampLevel(clockSlot.brightness);
    const val = f.type === 'clock' ? f.text : f.full;
    drawMixedText(ctx, report, frame, cjk, clockSlot.id, val, 33, 30, { id: 'chakra', cap: 17, wt: 600 }, 'left', 70, lvl);
    report.slots.push({ id: clockSlot.id, kind: clockSlot.kind, box: [32, 19, 103, 41] });
  }

  const dateSlot = byId.get('date');
  if (dateSlot) {
    const f = frame.resolve(dateSlot);
    const val = f.type === 'text' ? f.text.toUpperCase() : (f.type === 'clock' ? f.text : `${f.short.toUpperCase()} ${f.full}`);
    drawMixedText(ctx, report, frame, cjk, dateSlot.id, val, 107, 22, { id: 'chakra', cap: 7.4, wt: 600 }, 'left', 85, clampLevel(dateSlot.brightness));
    report.slots.push({ id: dateSlot.id, kind: dateSlot.kind, box: [106, 17, 192, 27] });
  }

  // Weather strip (three standard slots sharing y = 37; adapts cleanly if any slot is swapped)
  let wxPen = 107;
  const wxRight = 192;
  const wxTempSlot = byId.get('wx_temp');
  if (wxTempSlot) {
    const f = frame.resolve(wxTempSlot);
    const txt = f.type === 'temp' ? f.full : f.full;
    const res = drawMixedText(ctx, report, frame, cjk, wxTempSlot.id, txt, wxPen, 37, { id: 'blexmono', cap: 5.5 }, 'left', 24, clampLevel(wxTempSlot.brightness));
    report.slots.push({ id: wxTempSlot.id, kind: wxTempSlot.kind, box: [wxPen, 33, Math.max(wxPen + 10, res.x1), 42] });
    wxPen = res.x1 + 4;
  }

  const wxHumSlot = byId.get('wx_hum');
  const humW = wxHumSlot ? 20 : 0;
  const wxCondSlot = byId.get('wx_cond');
  if (wxCondSlot) {
    const f = frame.resolve(wxCondSlot);
    const avail = Math.max(18, wxRight - humW - wxPen - 2);
    const lvl = clampLevel(wxCondSlot.brightness);
    if (f.type === 'cond') {
      const lbl = f.cond ? condLabel(f.cond, f.text) : '--';
      const iconW = f.cond ? 11 : 0;
      const res = drawMixedText(ctx, report, frame, cjk, wxCondSlot.id, lbl, wxPen, 37, { id: 'blexmono', cap: 5.4 }, 'left', Math.max(14, avail - iconW), lvl);
      if (f.cond && res.x1 + 12 <= wxRight - humW) {
        drawMiniWeatherIcon(ctx, frame, f.cond, res.x1 + 8, 36.8, scaleBright(wxCondSlot.brightness, 11, 10));
      }
      report.slots.push({ id: wxCondSlot.id, kind: wxCondSlot.kind, box: [wxPen, 33, Math.min(wxRight - humW, res.x1 + iconW), 42] });
    } else {
      const txt = `${f.short.toUpperCase()} ${f.full}`;
      const res = drawMixedText(ctx, report, frame, cjk, wxCondSlot.id, txt, wxPen, 37, { id: 'blexmono', cap: 5.4 }, 'left', avail, lvl);
      report.slots.push({ id: wxCondSlot.id, kind: wxCondSlot.kind, box: [wxPen, 33, res.x1, 42] });
    }
  }

  if (wxHumSlot) {
    const f = frame.resolve(wxHumSlot);
    const txt = f.full;
    const res = drawMixedText(ctx, report, frame, cjk, wxHumSlot.id, txt, wxRight, 37, { id: 'blexmono', cap: 5.5 }, 'right', 22, clampLevel(wxHumSlot.brightness));
    report.slots.push({ id: wxHumSlot.id, kind: wxHumSlot.kind, box: [Math.min(wxRight - 14, res.x0), 33, wxRight, 42] });
  }

  // ---- 2. Top-Right Pane (Meeting + Countdown Pill + Divider + Markets Glance) -----------
  const trRight = 542;
  let badgeLeft = trRight;
  const mtgInSlot = byId.get('mtg_in');
  if (mtgInSlot) {
    const f = frame.resolve(mtgInSlot);
    const badgeText = f.type === 'dur' && f.value !== null ? `IN ${f.full}` : f.full.toUpperCase();
    const m = fontMetricsFor(frame, 'chakra');
    const cleanBadge = fitMixed(badgeText, m, 6.4, 48, cjk).text;
    const tw = measureMixed(cleanBadge, m, 6.4, cjk);
    const pillW = clamp(Math.ceil(tw + 10), 32, 54);
    const pillH = 14;
    const px0 = trRight - pillW;
    const py0 = 15;
    badgeLeft = px0;

    // Frosted countdown badge pill
    const borderLvl = scaleBright(mtgInSlot.brightness, 8, 13);
    const fillLvl = scaleBright(mtgInSlot.brightness, 3, 13);
    ctx.save();
    ctx.fillStyle = frame.ink(fillLvl);
    traceRoundedRect(ctx, px0 + 0.5, py0 + 0.5, pillW - 1, pillH - 1, 3);
    ctx.fill();
    ctx.strokeStyle = frame.ink(borderLvl);
    ctx.lineWidth = 1;
    traceRoundedRect(ctx, px0 + 0.5, py0 + 0.5, pillW - 1, pillH - 1, 3);
    ctx.stroke();
    ctx.restore();

    drawMixedText(ctx, report, frame, cjk, mtgInSlot.id, cleanBadge, px0 + pillW / 2, 22, { id: 'chakra', cap: 6.4, wt: 600 }, 'center', pillW - 6, clampLevel(mtgInSlot.brightness));
    report.slots.push({ id: mtgInSlot.id, kind: mtgInSlot.kind, box: [px0, py0, trRight, py0 + pillH] });
  }

  const mtgTitleSlot = byId.get('mtg_title');
  if (mtgTitleSlot) {
    const f = frame.resolve(mtgTitleSlot);
    const raw = f.type === 'text' ? f.text : `${f.short} ${f.full}`;
    // Uppercase ASCII meeting titles to match concept art while keeping CJK untouched.
    const txt = /[\u1100-\uFFFF]/.test(raw) ? raw : raw.toUpperCase();
    const titleRight = mtgInSlot ? badgeLeft - 6 : trRight;
    const titleMaxW = Math.max(30, titleRight - 392);
    const res = drawMixedText(ctx, report, frame, cjk, mtgTitleSlot.id, txt, titleRight, 22, { id: 'chakra', cap: 7.2, wt: 600 }, 'right', titleMaxW, clampLevel(mtgTitleSlot.brightness));
    report.slots.push({ id: mtgTitleSlot.id, kind: mtgTitleSlot.kind, box: [Math.max(392, res.x0), 16, titleRight, 28] });
  }

  // Subtle etched hairline separating meeting header from markets stack.
  if (hasAny(['mtg_title', 'mtg_in']) && hasAny(['mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'])) {
    ctx.save();
    ctx.strokeStyle = frame.ink(4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(418, 34.5);
    ctx.lineTo(trRight, 34.5);
    ctx.stroke();
    ctx.restore();
  }

  const trRows: { id: string; y: number; leftBound: number }[] = [
    { id: 'mkt_ex',   y: 46, leftBound: 396 },
    { id: 'mkt_idx1', y: 58, leftBound: 400 },
    { id: 'mkt_idx2', y: 71, leftBound: 412 },
    { id: 'mkt_tkr',  y: 84, leftBound: 424 },
  ];
  const tickers = (frame.data.tickers as Record<string, { price?: number; chg?: number }> | undefined) ?? {};

  for (const row of trRows) {
    const slot = byId.get(row.id);
    if (!slot) continue;
    const f = frame.resolve(slot);
    const maxW = trRight - row.leftBound;
    const b = clampLevel(slot.brightness);
    const labelLvl = scaleBright(b, 9, 11);
    const valLvl = b;

    let display: string;
    let splitVal = '';
    let splitHead = '';
    if (slot.field === 'ticker.price' && f.value !== null) {
      const tName = f.short.toUpperCase();
      const tInfo = tickers[slot.params.ticker ?? ''] ?? tickers[f.short];
      const priceStr = fmtPrice(f.value);
      const chgStr = typeof tInfo?.chg === 'number' && Number.isFinite(tInfo.chg) ? ` ${fmtChg(tInfo.chg)}` : '';
      splitHead = `${tName} ${priceStr}`;
      splitVal = chgStr.trim();
      display = `${splitHead}${chgStr}`;
    } else if (f.type === 'chg' && f.value !== null) {
      splitHead = f.short.toUpperCase();
      splitVal = fmtChg(f.value);
      display = `${splitHead} ${splitVal}`;
    } else if (f.type === 'text') {
      display = f.text;
    } else {
      splitHead = f.short.toUpperCase();
      splitVal = f.full;
      display = `${splitHead} ${splitVal}`;
    }

    const m = fontMetricsFor(frame, 'blexmono');
    const cap = 5.9;
    if (splitHead && splitVal && measureMixed(display, m, cap, cjk) <= maxW) {
      const vRes = drawMixedText(ctx, report, frame, cjk, slot.id, splitVal, trRight, row.y, { id: 'blexmono', cap }, 'right', maxW, valLvl);
      const spaceW = measureMixed(' ', m, cap, cjk);
      const hRes = drawMixedText(ctx, report, frame, cjk, slot.id, splitHead, vRes.x0 - spaceW, row.y, { id: 'blexmono', cap }, 'right', Math.max(10, vRes.x0 - spaceW - row.leftBound), labelLvl);
      report.slots.push({ id: slot.id, kind: slot.kind, box: [Math.min(hRes.x0, vRes.x0), row.y - 5, trRight, row.y + 5] });
    } else {
      const res = drawMixedText(ctx, report, frame, cjk, slot.id, display, trRight, row.y, { id: 'blexmono', cap }, 'right', maxW, valLvl);
      report.slots.push({ id: slot.id, kind: slot.kind, box: [Math.max(row.leftBound, res.x0), row.y - 5, trRight, row.y + 5] });
    }
  }

  // ---- 3. Bottom-Left Pane (5 Usage Bars + 2-3 Rolling Messages) -------------------------
  const barRows: { id: string; y: number }[] = [
    { id: 'use_cl5h', y: 177 },
    { id: 'use_cl1w', y: 187.5 },
    { id: 'use_cx',   y: 198 },
    { id: 'use_cr',   y: 208.5 },
    { id: 'use_ag',   y: 219 },
  ];
  const barLabelX = 33;
  const barTrackX = 61;
  const barTrackW = 46;
  const barValX = 112;

  for (const row of barRows) {
    const slot = byId.get(row.id);
    if (!slot) continue;
    const f = frame.resolve(slot);
    const b = clampLevel(slot.brightness);
    const lbl = BAR_SHORT[slot.field] ?? f.short.toUpperCase();
    drawMixedText(ctx, report, frame, cjk, slot.id, lbl, barLabelX, row.y, { id: 'blexmono', cap: 5.5 }, 'left', 26, scaleBright(b, 9, 13));

    const trackLvl = scaleBright(b, 4, 13);
    drawCapsule(ctx, barTrackX, row.y - 1.3, barTrackW, 2.6, frame.ink(trackLvl));

    const frac = slotFrac(slot, f);
    if (frac !== null && frac > 0) {
      const fillW = Math.max(3, Math.round(barTrackW * frac));
      const fillLvl = f.warn ? clampLevel(b + 2) : clampLevel(Math.min(15, b + 1));
      drawCapsule(ctx, barTrackX, row.y - 1.3, fillW, 2.6, frame.ink(fillLvl));
    }

    const valStr = f.value === null ? '--' : f.full;
    const valLvl = f.value === null ? scaleBright(b, 5, 13) : scaleBright(b, 10, 13);
    const vRes = drawMixedText(ctx, report, frame, cjk, slot.id, valStr, barValX, row.y, { id: 'blexmono', cap: 5.5 }, 'left', 26, valLvl);
    report.slots.push({ id: slot.id, kind: slot.kind, box: [barLabelX, row.y - 4.5, Math.max(barValX + 16, vRes.x1), row.y + 4.5] });
  }

  const msgsSlot = byId.get('msgs');
  if (msgsSlot) {
    drawWingList(ctx, report, frame, cjk, msgsSlot, 33, 236, 123, 13, 3, 5.6);
  }

  // ---- 4. Bottom-Right Pane (Coding Alerts, 2 Lines) -------------------------------------
  const codingSlot = byId.get('coding');
  if (codingSlot) {
    drawWingList(ctx, report, frame, cjk, codingSlot, 418, 242, 126, 16, 2, 5.6);
  }

  // ---- 5. Bottom-Centre Module Rail Pill + Optical Orb -----------------------------------
  const modSlot = byId.get('modules');
  if (modSlot) {
    const mods = frame.rail.modules.length ? frame.rail.modules : ['CODE'];
    const n = mods.length;
    const ball = clamp(Math.round(frame.rail.ball), 0, n - 1);
    const active = clamp(Math.round(frame.rail.module), 0, n - 1);
    const b = clampLevel(modSlot.brightness);
    const cellW = (PANES.rail.x1 - PANES.rail.x0 - 12) / n;

    for (let i = 0; i < n; i++) {
      const cx = moduleCenterX(i, n);
      const isBall = i === ball;
      const isActive = i === active;
      const lvl = isBall ? clampLevel(Math.max(14, b)) : isActive ? scaleBright(b, 10, 14) : scaleBright(b, 7, 14);
      drawMixedText(ctx, report, frame, cjk, modSlot.id, mods[i].toUpperCase(), cx, 260, { id: 'chakra', cap: 7.2, wt: 600 }, 'center', Math.max(16, cellW - 2), lvl);
      if (isActive && !isBall) {
        // Subtle marker above last-open module when the ball has moved elsewhere.
        ctx.fillStyle = frame.ink(scaleBright(b, 8, 14));
        ctx.fillRect(Math.round(cx - 4), 252, 8, 1);
      }
    }

    // Glowing optical orb docked cleanly on the bottom rim beneath the selected module.
    const orbX = moduleCenterX(ball, n);
    const orbY = PANES.rail.y1;
    ctx.save();
    ctx.fillStyle = frame.ink(scaleBright(b, 11, 14));
    ctx.beginPath();
    ctx.arc(orbX, orbY, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = frame.ink(clampLevel(Math.max(15, b)));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 4.0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    report.slots.push({ id: modSlot.id, kind: modSlot.kind, box: [PANES.rail.x0, PANES.rail.y0, PANES.rail.x1, PANES.rail.y1 + 5] });
  }

  // ---- Boundary & keep-clear checks in report --------------------------------------------
  for (const t of report.texts) {
    if (t.x0 < 0 || t.y0 < 0 || t.x1 > W || t.y1 > H) {
      report.warnings.push(`${t.slot}: text "${t.text}" leaves the canvas`);
    }
  }
  for (const r of report.slots) {
    if (r.box[0] < -0.5 || r.box[1] < -0.5 || r.box[2] > W + 0.5 || r.box[3] > H + 0.5) {
      report.warnings.push(`${r.id}: crosses the screen edge`);
    }
  }
  return report;
}

function drawWingList(
  ctx: HudContext,
  report: HudReport,
  frame: HudStyleFrame,
  cjk: CjkTable,
  slot: HudSlot,
  x0: number,
  firstY: number,
  maxW: number,
  rowH: number,
  defaultLines: number,
  cap = 5.6,
): void {
  const maxLines = clamp(Math.round(typeof slot.lines === 'number' ? slot.lines : defaultLines), 1, defaultLines);
  const items = extractListItems(slot.field, frame.data).slice(0, maxLines);
  const b = clampLevel(slot.brightness);
  const m = fontMetricsFor(frame, 'blexmono');

  if (!items.length) {
    drawMixedText(ctx, report, frame, cjk, slot.id, '--', x0, firstY, { id: 'blexmono', cap }, 'left', maxW, scaleBright(b, 5, 11));
    report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, firstY - 6, x0 + maxW, firstY + (maxLines - 1) * rowH + 6] });
    return;
  }

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const y = firstY + i * rowH;
    let pen = x0;
    let avail = maxW;

    if (it.mark) {
      const mx = x0 + 4;
      ctx.save();
      if (it.mark === 'wait') {
        ctx.fillStyle = frame.ink(clampLevel(Math.max(b + 3, 14)));
        ctx.beginPath();
        ctx.moveTo(mx, y - 3.2);
        ctx.lineTo(mx + 3.2, y);
        ctx.lineTo(mx, y + 3.2);
        ctx.lineTo(mx - 3.2, y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = frame.ink(scaleBright(b, 11, 12));
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(mx - 2.6, y + 0.2);
        ctx.lineTo(mx - 0.6, y + 2.4);
        ctx.lineTo(mx + 2.8, y - 2.3);
        ctx.stroke();
      }
      ctx.restore();
      pen += 11;
      avail -= 11;
    }

    const headLvl = it.mark === 'wait' ? clampLevel(b) : scaleBright(b, 11, 11);
    const bodyLvl = it.mark === 'wait' ? scaleBright(b, 11, 12) : scaleBright(b, 9, 11);

    if (it.head) {
      const headMax = Math.min(avail, Math.round(avail * 0.55));
      const hRes = drawMixedText(ctx, report, frame, cjk, slot.id, it.head, pen, y, { id: 'blexmono', cap }, 'left', headMax, headLvl);
      const sp = measureMixed(' ', m, cap, cjk);
      pen = hRes.x1 + sp;
      avail = Math.max(0, x0 + maxW - pen);
    }
    if (it.body && avail > 6) {
      drawMixedText(ctx, report, frame, cjk, slot.id, it.body, pen, y, { id: 'blexmono', cap }, 'left', avail, bodyLvl);
    }
  }

  report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, firstY - 6, x0 + maxW, firstY + (maxLines - 1) * rowH + 6] });
}

// ---- Post-render optical pass (grain + localized optical blooms) -------------------------
// Runs on the 576x288 RGBA buffer before 16-level quantization:
// 1. Deterministic 1-level optical film grain strictly inside the 5 frosted panes (never touches
//    bright text or the L0 transparent centre).
// 2. Soft localized radial optical bloom around the active module rail orb, subtle glow around
//    the hero clock strokes and lit usage pills, and a micro-halo on waiting coding diamonds.
function postSmokedOptics(rgba: Uint8ClampedArray, width: number, height: number, frame: HudStyleFrame): void {
  const [ir, ig, ib] = inkRgb(frame.design.global.ink);
  const ch = ig >= ir && ig >= ib ? 1 : ir >= ib ? 0 : 2;
  const full = Math.max(1, ch === 1 ? ig : ch === 0 ? ir : ib);

  const slots = frame.design.slots.filter(s => s.show);
  const shown = new Set(slots.map(s => s.id));
  const activePanes: Pane[] = [];
  if (['clock', 'date', 'wx_temp', 'wx_cond', 'wx_hum'].some(id => shown.has(id))) activePanes.push(PANES.tl);
  if (['mtg_title', 'mtg_in', 'mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'].some(id => shown.has(id))) activePanes.push(PANES.tr);
  if (['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag', 'msgs'].some(id => shown.has(id))) activePanes.push(PANES.bl);
  if (shown.has('coding')) activePanes.push(PANES.br);
  if (shown.has('modules')) activePanes.push(PANES.rail);

  const setLevel = (idx: number, lvl: number) => {
    const k = clamp(lvl, 0, 15) / 15;
    rgba[idx] = Math.round(ir * k);
    rgba[idx + 1] = Math.round(ig * k);
    rgba[idx + 2] = Math.round(ib * k);
    rgba[idx + 3] = 255;
  };

  // 1. Calm silky frosted-glass wash with ultra-subtle 1-level deterministic optical grain.
  // Dominantly L2 across pane interiors (~82% L2, subtle L3 near upper bevel, sparse L1 toward bottom).
  for (const p of activePanes) {
    const x0 = Math.max(0, Math.floor(p.x0));
    const y0 = Math.max(0, Math.floor(p.y0));
    const x1 = Math.min(width - 1, Math.ceil(p.x1));
    const y1 = Math.min(height - 1, Math.ceil(p.y1));
    const ph = Math.max(1, p.y1 - p.y0);
    for (let y = y0; y <= y1; y++) {
      const vt = (y - p.y0) / ph;
      // Frosted vertical gradient: gently warmer near top edge, calmer downward
      const baseWash = 2.22 - 0.36 * vt;
      for (let x = x0; x <= x1; x++) {
        const d = paneSdf(x + 0.5, y + 0.5, p);
        if (d > -1.0) continue; // preserve anti-aliased bevel rim and clear exterior
        const idx = (y * width + x) * 4;
        const cur = (rgba[idx + ch] / full) * 15;
        // Only grain the frosted background wash (never muddy crisp text or bars).
        if (cur > 3.2) continue;
        const g = grainHash(x, y);
        // Subtle 1-level organic micro-grain: ~8% sparse L3 highlights near top, ~6% L1 near bottom.
        const delta = g > 0.86 ? 0.52 : g < -0.88 ? -0.48 : g * 0.14;
        const next = Math.max(1.1, Math.min(2.85, (cur > 0.4 ? (cur * 0.4 + baseWash * 0.6) : baseWash) + delta));
        setLevel(idx, next);
      }
    }
  }

  // 2. Soft halo around bright focal strokes (hero clock inside TL, lit usage bars inside BL).
  const bloomBox = (bx0: number, by0: number, bx1: number, by1: number, pane: Pane, r: number, gain: number, minSrc: number) => {
    const x0 = Math.max(0, bx0), y0 = Math.max(0, by0), x1 = Math.min(width - 1, bx1), y1 = Math.min(height - 1, by1);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw <= 0 || bh <= 0) return;
    const src = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const cur = (rgba[((y0 + y) * width + (x0 + x)) * 4 + ch] / full) * 15;
        src[y * bw + x] = cur >= minSrc ? cur : 0;
      }
    }
    const tmp = new Float32Array(bw * bh);
    const span = 2 * r + 1;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) { const c = x + k; if (c >= 0 && c < bw) s += src[y * bw + c]; }
        tmp[y * bw + x] = s / span;
      }
    }
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const px = x0 + x, py = y0 + y;
        if (paneSdf(px + 0.5, py + 0.5, pane) > -0.5) continue;
        let s = 0;
        for (let k = -r; k <= r; k++) { const c = y + k; if (c >= 0 && c < bh) s += tmp[c * bw + x]; }
        const halo = (s / span) * gain;
        if (halo <= 0.15) continue;
        const idx = (py * width + px) * 4;
        const cur = (rgba[idx + ch] / full) * 15;
        if (cur < 9) {
          const next = Math.min(8, Math.max(cur, cur + halo * 0.45));
          if (next > cur + 0.05) setLevel(idx, next);
        }
      }
    }
  };

  if (shown.has('clock')) bloomBox(28, 14, 106, 48, PANES.tl, 2, 0.22, 11);
  if (['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag'].some(id => shown.has(id))) {
    bloomBox(56, 172, 112, 224, PANES.bl, 2, 0.34, 11);
  }
  if (shown.has('coding')) bloomBox(414, 234, 434, 266, PANES.br, 3, 0.38, 12);

  // 3. Optical orb radial bloom on the module rail (casts L1-L4 glow upward into the pill and onto the rim).
  if (shown.has('modules')) {
    const mods = frame.rail.modules.length ? frame.rail.modules : ['CODE'];
    const ball = clamp(Math.round(frame.rail.ball), 0, mods.length - 1);
    const orbX = moduleCenterX(ball, mods.length);
    const orbY = PANES.rail.y1;
    const rad = 14;
    const x0 = Math.max(0, Math.floor(orbX - rad));
    const x1 = Math.min(width - 1, Math.ceil(orbX + rad));
    const y0 = Math.max(0, Math.floor(orbY - rad));
    const y1 = Math.min(height - 1, Math.ceil(orbY + rad));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - orbX;
        const dy = y + 0.5 - orbY;
        const dist = Math.hypot(dx, dy);
        if (dist > rad || dist < 3.6) continue;
        // Slightly stronger upward bloom into the frosted rail pill.
        const upward = dy < 0 ? 1.15 : 0.92;
        const glow = 4.6 * upward * Math.exp(-((dist - 3.6) * (dist - 3.6)) / 24);
        if (glow < 0.45) continue;
        const idx = (y * width + x) * 4;
        const cur = (rgba[idx + ch] / full) * 15;
        const next = Math.min(15, Math.max(cur, cur < 4 ? cur + glow * 0.72 : cur + glow * 0.25));
        if (next > cur + 0.05) setLevel(idx, next);
      }
    }
  }
}

// ---- Factory -----------------------------------------------------------------------------
export function smokedOptics(hud: HudRenderer): HudStyle {
  void loadSmokedOpticsFont();
  const design: HudDesign = hud.validateDesign(rawSmokedOpticsDesign());
  return {
    id: SMOKED_OPTICS_ID,
    name: SMOKED_OPTICS_NAME,
    track: 2,
    design,
    resetLabel: SMOKED_OPTICS_NAME,
    draw: drawSmokedOptics,
    post: postSmokedOptics,
  };
}
