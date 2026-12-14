// Smoked Optics (track 2; 2026-12-11): frosted mineral-glass corner wings with 45-degree inner chamfers,
// subtle vertical backlight washes, deterministic 1-level optical film grain, anti-aliased Chakra Petch SemiBold +
// IBM Plex Mono typography, luminous usage pills, and a frosted bottom module rail with a glowing optical orb.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import { emptyListText } from '../hud-data';
import type { HudStyle, HudStyleFrame, HudTextSize, ResolvedSlot } from './types';
import { CHAKRA_FAMILY, loadSmokedOpticsFont } from './smoked-optics/font';

export { loadSmokedOpticsFont };

export const SMOKED_OPTICS_ID = 'smoked-optics';
export const SMOKED_OPTICS_NAME = 'Smoked Optics';

const W = 576;
const H = 288;
const KEEP_W = 180;
const KEEP_H = 110;

// ---- Pane geometry -----------------------------------------------------------------------
// Four frosted mineral-glass zones (three corner wings + one joined bottom module rail and
// coding console) keeping the 180x110 centre 100% transparent (L0) and ~74%+ clear glass.
type CutCorner = 'none' | 'tl' | 'tr' | 'bl' | 'br';
type Pane = { id: string; x0: number; y0: number; x1: number; y1: number; r: number; cutCorner: CutCorner; cut: number };

const JOIN_BEVEL = 4;
type PaneSet = Record<'tl' | 'tr' | 'bl' | 'br' | 'rail', Pane>;
const PANES: PaneSet = {
  tl:   { id: 'tl',   x0: 26,  y0: 10,  x1: 181, y1: 46,  r: 6, cutCorner: 'br',   cut: 11 },
  tr:   { id: 'tr',   x0: 440, y0: 10,  x1: 550, y1: 74,  r: 6, cutCorner: 'bl',   cut: 18 },
  bl:   { id: 'bl',   x0: 26,  y0: 176, x1: 184, y1: 272, r: 6, cutCorner: 'tr',   cut: 52 },
  br:   { id: 'br',   x0: 378, y0: 206, x1: 550, y1: 272, r: 6, cutCorner: 'tl',   cut: 11 },
  rail: { id: 'rail', x0: 199, y0: 256, x1: 378, y1: 272, r: 5, cutCorner: 'none', cut: 0  },
};
function railUnionBox(panes: PaneSet): Pane {
  return { id: 'rail', x0: panes.rail.x0, y0: panes.rail.y0, x1: panes.br.x0 + 14, y1: panes.rail.y1, r: panes.rail.r, cutCorner: 'none', cut: 0 };
}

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

type StyleFontId = 'chakra' | 'blexmono' | 'robotomono';
type StyleFont = { id: StyleFontId; cap: number; wt?: number };

function fontMetricsFor(frame: HudStyleFrame, id: StyleFontId): FontMetrics {
  if (id === 'chakra') return CHAKRA_METRICS;
  const vf = frame.hud.VFONTS?.[id] ?? frame.hud.VFONTS?.blexmono;
  if (!vf) return BLEX_FALLBACK;
  return makeMetrics(`${vf.family}", "HUDF-robotomono", monospace`, vf.upm, vf.cap, vf.desc, vf.adv, id === 'robotomono' ? 500 : 400);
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
  const weather = frame.hud.fitWeatherSummary(raw, maxW, text => measureMixed(text, m, font.cap, cjk));
  if (weather && weather.scale < 1) font = { ...font, cap: font.cap * weather.scale };
  const fit = weather ? { text: weather.s, clipped: weather.clipped } : fitMixed(raw, m, font.cap, maxW, cjk);
  const s = fit.text;
  if (!s) return { width: 0, x0: x, x1: x, text: '' };
  const w = measureMixed(s, m, font.cap, cjk);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const base = Math.round(y + font.cap / 2);
  const em = font.cap * m.upm / m.cap;
  const css = `${Math.round(font.wt ?? m.wt)} ${em.toFixed(2)}px "${m.family}`;

  const clampedLvl = clampLevel(level);
  const solidInk = frame.ink(clampedLvl);
  const size = frame.textSize ?? 'normal';
  const boostInk = size !== 'normal' && clampedLvl >= 12
    ? (() => {
        const [r, g, b] = inkRgb(frame.design.global.ink);
        const k = clampedLvl / 15;
        return `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},0.65)`;
      })()
    : '';
  ctx.fillStyle = solidInk;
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
    ctx.fillStyle = solidInk;
    ctx.fillText(run, Math.round(runX), base);
    if (boostInk) {
      ctx.fillStyle = boostInk;
      ctx.fillText(run, Math.round(runX), base);
      ctx.fillStyle = solidInk;
    }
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
  const night = !!frame.night;
  ctx.save();
  if (!night) {
    // Dark translucent smoked-glass tint (L1.35 along top rim fading smoothly to L1.0 downward).
    if (typeof c2d.createLinearGradient === 'function') {
      const grad = c2d.createLinearGradient(p.x0, p.y0, p.x0, p.y1);
      const [r, g, b] = inkRgb(frame.design.global.ink);
      const rgbaAt = (lvl: number) => `rgb(${Math.round(r * lvl / 15)},${Math.round(g * lvl / 15)},${Math.round(b * lvl / 15)})`;
      grad.addColorStop(0, rgbaAt(1.35));
      grad.addColorStop(0.35, rgbaAt(1.12));
      grad.addColorStop(1, rgbaAt(0.95));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = frame.ink(1);
    }
    tracePane(ctx, p, 0.5);
    ctx.fill();
  }

  // Outer chamfered glass rim bevel: subtle crisp mineral edge (L5 -> L3; flat dim L4 at night).
  if (!night && typeof c2d.createLinearGradient === 'function') {
    const rim = c2d.createLinearGradient(p.x0, p.y0, p.x0, p.y1);
    rim.addColorStop(0, frame.ink(5));
    rim.addColorStop(0.5, frame.ink(4));
    rim.addColorStop(1, frame.ink(3));
    ctx.strokeStyle = rim;
  } else {
    ctx.strokeStyle = frame.ink(4);
  }
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePane(ctx, p, 0.5);
  ctx.stroke();

  if (!night) {
    // Subtle inner upper specular line for smoked mineral-glass depth.
    const topLeft = p.cutCorner === 'tl' ? p.x0 + p.cut + 2 : p.x0 + p.r;
    const topRight = p.cutCorner === 'tr' ? p.x1 - p.cut - 2 : p.x1 - p.r;
    if (topRight - topLeft > 8) {
      ctx.strokeStyle = frame.ink(2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(topLeft, p.y0 + 1.5);
      ctx.lineTo(topRight, p.y0 + 1.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Trace the visually joined bottom module rail + bottom-right coding console as one continuous
// closed silhouette (flat unbroken bottom rim, 45-degree inner junction bevel, chamfered BR top-left).
function traceJoinedRailBr(ctx: HudContext, panes: PaneSet, inset = 0): void {
  const rx0 = panes.rail.x0 + inset;
  const ry0 = panes.rail.y0 + inset;
  const rr = Math.max(1, panes.rail.r - inset);
  const bx0 = panes.br.x0 + inset;
  const by0 = panes.br.y0 + inset;
  const bx1 = panes.br.x1 - inset;
  const by1 = panes.br.y1 - inset;
  const br = Math.max(1, panes.br.r - inset);
  const bcut = Math.max(0, panes.br.cut + inset * 0.414);
  const jOff = inset * 0.414;

  ctx.beginPath();
  // Start along top edge of rail after its top-left rounded corner, going clockwise.
  ctx.moveTo(rx0 + rr, ry0);
  // Rail top edge -> 45-degree inner concave bevel rising into BR left wall
  ctx.lineTo(panes.br.x0 - JOIN_BEVEL + jOff, ry0);
  ctx.lineTo(bx0, panes.rail.y0 - JOIN_BEVEL + jOff);
  // BR left wall -> BR top-left 45-degree chamfer
  ctx.lineTo(bx0, panes.br.y0 + bcut);
  ctx.lineTo(panes.br.x0 + bcut, by0);
  // BR top edge -> BR top-right rounded corner
  ctx.lineTo(bx1 - br, by0);
  ctx.arc(bx1 - br, by0 + br, br, -Math.PI / 2, 0);
  // BR right edge -> BR bottom-right rounded corner
  ctx.lineTo(bx1, by1 - br);
  ctx.arc(bx1 - br, by1 - br, br, 0, Math.PI / 2);
  // One unbroken flat bottom edge spanning BR and rail -> rail bottom-left rounded corner
  ctx.lineTo(rx0 + rr, by1);
  ctx.arc(rx0 + rr, by1 - rr, rr, Math.PI / 2, Math.PI);
  // Rail left edge -> rail top-left rounded corner
  ctx.lineTo(rx0, ry0 + rr);
  ctx.arc(rx0 + rr, ry0 + rr, rr, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

function drawJoinedRailBr(ctx: HudContext, frame: HudStyleFrame, panes: PaneSet): void {
  const c2d = ctx as Canvas2DLike;
  const night = !!frame.night;
  ctx.save();
  if (!night) {
    if (typeof c2d.createLinearGradient === 'function') {
      const grad = c2d.createLinearGradient(panes.br.x0, panes.br.y0, panes.br.x0, panes.br.y1);
      const [r, g, b] = inkRgb(frame.design.global.ink);
      const rgbaAt = (lvl: number) => `rgb(${Math.round(r * lvl / 15)},${Math.round(g * lvl / 15)},${Math.round(b * lvl / 15)})`;
      grad.addColorStop(0, rgbaAt(1.35));
      grad.addColorStop(0.45, rgbaAt(1.12));
      grad.addColorStop(1, rgbaAt(0.95));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = frame.ink(1);
    }
    traceJoinedRailBr(ctx, panes, 0.5);
    ctx.fill();
  }

  if (!night && typeof c2d.createLinearGradient === 'function') {
    const rim = c2d.createLinearGradient(panes.br.x0, panes.br.y0, panes.br.x0, panes.br.y1);
    rim.addColorStop(0, frame.ink(5));
    rim.addColorStop(0.55, frame.ink(4));
    rim.addColorStop(1, frame.ink(3));
    ctx.strokeStyle = rim;
  } else {
    ctx.strokeStyle = frame.ink(4);
  }
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceJoinedRailBr(ctx, panes, 0.5);
  ctx.stroke();

  if (!night) {
    // Subtle inner upper specular lines along both upper horizontal edges (BR top and rail top).
    ctx.strokeStyle = frame.ink(2);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panes.br.x0 + panes.br.cut + 2, panes.br.y0 + 1.5);
    ctx.lineTo(panes.br.x1 - panes.br.r, panes.br.y0 + 1.5);
    ctx.moveTo(panes.rail.x0 + panes.rail.r, panes.rail.y0 + 1.5);
    ctx.lineTo(panes.br.x0 - JOIN_BEVEL - 1, panes.rail.y0 + 1.5);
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
    ctx.arc(x - 1.9, y + 0.5, 1.6, Math.PI * 0.5, Math.PI * 1.55);
    ctx.arc(x + 0.1, y - 0.5, 2.0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.arc(x + 2.1, y + 0.6, 1.4, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    if (filled) ctx.fill();
    else ctx.stroke();
  };
  if (cond === 'sun') {
    ctx.beginPath();
    ctx.arc(cx, cy, 1.7, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 2.5, cy + Math.sin(a) * 2.5);
      ctx.lineTo(cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4);
      ctx.stroke();
    }
  } else if (cond === 'cloud') {
    drawCloud(cx, cy + 0.2, true);
  } else if (cond === 'rain') {
    drawCloud(cx, cy - 0.6, true);
    for (const dx of [-1.8, 0.1, 2.0]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx + 0.3, cy + 1.8);
      ctx.lineTo(cx + dx - 0.4, cy + 3.2);
      ctx.stroke();
    }
  } else if (cond === 'storm') {
    drawCloud(cx, cy - 0.7, true);
    ctx.beginPath();
    ctx.moveTo(cx + 0.5, cy + 1.2);
    ctx.lineTo(cx - 0.8, cy + 2.5);
    ctx.lineTo(cx + 0.4, cy + 2.5);
    ctx.lineTo(cx - 0.6, cy + 3.8);
    ctx.stroke();
  } else if (cond === 'snow') {
    drawCloud(cx, cy - 0.7, true);
    for (const dx of [-1.8, 0.1, 1.9]) {
      ctx.fillRect(Math.round(cx + dx), Math.round(cy + 2.2), 1, 1);
    }
  } else if (cond === 'fog') {
    for (const [dy, w] of [[-1.6, 2.9], [0, 3.4], [1.6, 2.6]] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - w, cy + dy);
      ctx.lineTo(cx + w, cy + dy);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 2.0, cy);
    ctx.lineTo(cx + 2.0, cy);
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

// Exact signed distance for the joined Rail+BR console (negative inside, 0 on boundary).
function joinedRailBrSdf(x: number, y: number, panes: PaneSet): number {
  const dRail = paneSdf(x, y, railUnionBox(panes));
  const dBr = paneSdf(x, y, panes.br);
  const fillet = Math.max(
    ((panes.br.x0 - x) + (panes.rail.y0 - y) - JOIN_BEVEL) * Math.SQRT1_2,
    x - (panes.br.x0 + 4),
    y - (panes.rail.y0 + 4),
  );
  return Math.min(dRail, dBr, fillet);
}

// Fast deterministic integer hash in [-1, 1] for static optical film grain (no flicker).
function grainHash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return ((h & 0xffff) / 32767.5) - 1;
}

function frostedWashLevel(x: number, y: number, vertical: number, current: number): number {
  const base = 1.22 - 0.26 * vertical;
  const grain = grainHash(x, y);
  const delta = grain > 0.84 ? 0.52 : grain * 0.14;
  return Math.max(0.85, Math.min(1.95, (current > 0.4 ? current * 0.35 + base * 0.65 : base) + delta));
}

export function smokedOpticsMessagePaneContains(x: number, y: number): boolean {
  return paneSdf(x + 0.5, y + 0.5, PANES.bl) <= -1;
}

export function smokedOpticsMessagePaneWash(x: number, y: number): number {
  const vertical = (y - PANES.bl.y0) / (PANES.bl.y1 - PANES.bl.y0);
  // The caption sits in the lower gradient segment, below the 35% stop.
  const tint = 1.12 + (0.95 - 1.12) * (vertical - 0.35) / 0.65;
  return frostedWashLevel(x, y, vertical, tint);
}

export function smokedOpticsMessageRows(size: HudTextSize = 'normal') {
  const rowH = size === 'larger' ? 17 : size === 'large' ? 16 : 12;
  const rows = size === 'normal' ? 3 : 2;
  const cap = size === 'larger' ? 6.5 : size === 'large' ? 5.75 : 5;
  return { x: 32, w: 149, firstY: 258 - (rows - 1) * rowH, rowH, rows, cap };
}

// ---- Formatting helpers ------------------------------------------------------------------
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
function moduleCenterX(index: number, count: number, panes: PaneSet = PANES): number {
  const n = Math.max(1, count);
  const padX = 5;
  const innerW = (panes.rail.x1 - panes.rail.x0) - 2 * padX;
  const step = innerW / n;
  return panes.rail.x0 + padX + step * (index + 0.5);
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
      fontSize: 5,
      weight: 600,
      labelFont: 'blexmono',
      labelSize: 5,
      labelWeight: 400,
      glow: false,
      glowSize: 0,
      safe: 6,
      keepClear: { w: KEEP_W, h: KEEP_H },
    },
    slots: [
      // Upper-left glass box: hero clock, date, and weather strip
      { id: 'clock',   kind: 'readout', field: 'time.clock',       params: {},                  group: 'upperLeft:box', x: 58,  y: 28, w: 56,  scale: 2, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
      { id: 'date',    kind: 'readout', field: 'date',             params: {},                  group: 'upperLeft:box', x: 124, y: 21, w: 70,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
      { id: 'wx_temp', kind: 'readout', field: 'weather.temp',     params: {},                  group: 'upperLeft:box', x: 98,  y: 33, w: 18,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
      { id: 'wx_cond', kind: 'readout', field: 'weather.cond',     params: {},                  group: 'upperLeft:box', x: 124, y: 33, w: 34,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'icon',  show: true, label: false },
      { id: 'wx_hum',  kind: 'readout', field: 'weather.humidity', params: {},                  group: 'upperLeft:box', x: 152, y: 33, w: 18,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'plain', show: true, label: false },

      // Upper-right glass box (compact around meeting + markets glance)
      { id: 'mtg_title', kind: 'readout', field: 'meeting.title', params: {},                  group: 'upperRight:box', x: 478, y: 20, w: 68,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'plain',      show: true, label: false },
      { id: 'mtg_in',    kind: 'readout', field: 'meeting.in',    params: {},                  group: 'upperRight:box', x: 528, y: 20, w: 34,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'box',        show: true, label: false },
      { id: 'mkt_ex',    kind: 'readout', field: 'market.open',   params: { exchange: 'NYSE' },group: 'upperRight:box', x: 496, y: 37, w: 96,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'label-left', show: true, label: true },
      { id: 'mkt_idx1',  kind: 'readout', field: 'index.move',    params: { index: 'SPX' },    group: 'upperRight:box', x: 496, y: 47, w: 96,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'label-left', show: true, label: true },
      { id: 'mkt_idx2',  kind: 'readout', field: 'index.move',    params: { index: 'NDX' },    group: 'upperRight:box', x: 498, y: 57, w: 92,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'label-left', show: true, label: true },
      { id: 'mkt_tkr',   kind: 'readout', field: 'ticker.price',  params: { ticker: 'NVDA' },  group: 'upperRight:box', x: 502, y: 66, w: 86,  scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'label-left', show: true, label: true },

      // Lower-left glass box: five LLM usage bars stacked over rolling messages
      { id: 'use_cl5h', kind: 'bar',  field: 'claude.5h',       params: {}, group: 'lowerLeft:bars', x: 74, y: 188, w: 84, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'solid', show: true },
      { id: 'use_cl1w', kind: 'bar',  field: 'claude.week',     params: {}, group: 'lowerLeft:bars', x: 74, y: 197, w: 84, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'solid', show: true },
      { id: 'use_cx',   kind: 'bar',  field: 'codex.week',      params: {}, group: 'lowerLeft:bars', x: 74, y: 206, w: 84, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'solid', show: true },
      { id: 'use_cr',   kind: 'bar',  field: 'cursor.plan',     params: {}, group: 'lowerLeft:bars', x: 74, y: 215, w: 84, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'solid', show: true },
      { id: 'use_ag',   kind: 'bar',  field: 'agy.gemini.week', params: {}, group: 'lowerLeft:bars', x: 74, y: 224, w: 84, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'solid', show: true },
      { id: 'msgs',     kind: 'list', field: 'feed.messages',   params: {}, group: 'lowerLeft:list', x: 106, y: 250, w: 148, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'left', show: true, lines: 3, title: false },

      // Lower-right coding chamber (visually joined to the bottom module rail, 4 wider lines)
      { id: 'coding',   kind: 'list', field: 'feed.codingMessages', params: {}, group: 'lowerRight:list', x: 465, y: 239, w: 157, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 400, mirror: '', brightness: 15, style: 'left', show: true, lines: 4, title: false },

      // Module bar (visually joined into the lower-right coding chamber)
      { id: 'modules',  kind: 'modules', field: 'modules',      params: {}, group: ':rail', x: 288, y: 264, w: 179, scale: 1, line: 0, font: 'blexmono', labelFont: '', weight: 600, mirror: '', brightness: 15, style: 'rail', show: true },
    ],
  };
}

// ---- List item extractor -----------------------------------------------------------------
type ListItem = { mark?: 'wait' | 'done'; head: string; body: string };

function extractListItems(field: string, data: HudData): ListItem[] {
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = ((field === 'feed.messages' ? data.feed : data.codingFeed) as { from?: string; text?: string }[] | undefined) ?? [];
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
  const size = frame.textSize ?? 'normal';
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const panes = PANES;

  const slots = frame.design.slots.filter(s => s.show);
  const byId = new Map<string, HudSlot>(slots.map(s => [s.id, s]));

  // Draw the frosted mineral-glass zones (rail + BR render as one seamless joined shape when both are shown).
  const hasAny = (ids: string[]) => ids.some(id => byId.has(id));
  if (hasAny(['clock', 'date', 'wx_temp', 'wx_cond', 'wx_hum'])) drawFrostedPane(ctx, frame, panes.tl);
  if (hasAny(['mtg_title', 'mtg_in', 'mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'])) drawFrostedPane(ctx, frame, panes.tr);
  if (hasAny(['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag', 'msgs'])) drawFrostedPane(ctx, frame, panes.bl);
  const showCoding = byId.has('coding');
  const showModules = byId.has('modules');
  if (showCoding && showModules) drawJoinedRailBr(ctx, frame, panes);
  else if (showCoding) drawFrostedPane(ctx, frame, panes.br);
  else if (showModules) drawFrostedPane(ctx, frame, panes.rail);

  // ---- 1. Top-Left Pane (Clock + Date stay fixed; Weather grows) -------------------------
  const clockX = panes.tl.x0 + 6;
  const clockSlot = byId.get('clock');
  if (clockSlot) {
    const f = frame.resolve(clockSlot);
    const dim = f.value === null && f.text === '--';
    const lvl = dim ? scaleBright(clockSlot.brightness, 5, 15) : clampLevel(clockSlot.brightness);
    const val = f.type === 'clock' ? f.text : f.full;
    drawMixedText(ctx, report, frame, cjk, clockSlot.id, val, clockX, 28, { id: 'chakra', cap: 14.5, wt: 600 }, 'left', 60, lvl);
    report.slots.push({ id: clockSlot.id, kind: clockSlot.kind, box: [clockX - 1, 19, clockX + 60, 37] });
  }

  const dateX = panes.tl.x0 + 69;
  const dateSlot = byId.get('date');
  if (dateSlot) {
    const f = frame.resolve(dateSlot);
    const val = f.type === 'text' ? f.text.toUpperCase() : (f.type === 'clock' ? f.text : `${f.short.toUpperCase()} ${f.full}`);
    drawMixedText(ctx, report, frame, cjk, dateSlot.id, val, dateX, 21, { id: 'chakra', cap: 5.5, wt: 600 }, 'left', 72, clampLevel(dateSlot.brightness));
    report.slots.push({ id: dateSlot.id, kind: dateSlot.kind, box: [dateX - 1, 17, dateX + 72, 25] });
  }

  // Weather strip (three standard slots; scales with HUD text size inside fixed TL pane)
  const wxCap = +(5.0 * k).toFixed(2);
  const wxY = size === 'larger' ? 34 : size === 'large' ? 33.5 : 33;
  let wxPen = dateX;
  const wxRight = panes.tl.x1 - 11;
  const wxTempSlot = byId.get('wx_temp');
  if (wxTempSlot) {
    const f = frame.resolve(wxTempSlot);
    const txt = f.full;
    const tempMax = size === 'normal' ? 20 : Math.ceil(20 * k);
    const res = drawMixedText(ctx, report, frame, cjk, wxTempSlot.id, txt, wxPen, wxY, { id: 'blexmono', cap: wxCap, wt: 400 }, 'left', tempMax, clampLevel(wxTempSlot.brightness));
    report.slots.push({ id: wxTempSlot.id, kind: wxTempSlot.kind, box: [wxPen, wxY - 3, Math.max(wxPen + 8, res.x1), wxY + 4] });
    wxPen = res.x1 + (size === 'normal' ? 2.5 : 2);
  }

  const wxHumSlot = byId.get('wx_hum');
  const humW = wxHumSlot ? (size === 'normal' ? 17 : Math.ceil(17 * k)) : 0;
  const wxCondSlot = byId.get('wx_cond');
  if (wxCondSlot) {
    const f = frame.resolve(wxCondSlot);
    const avail = Math.max(16, wxRight - humW - wxPen - 2);
    const lvl = clampLevel(wxCondSlot.brightness);
    if (f.type === 'cond') {
      let lbl = f.cond ? condLabel(f.cond, f.text) : '--';
      const mWx = fontMetricsFor(frame, 'blexmono');
      let iconW = f.cond ? 8 : 0;
      if (size !== 'normal' && lbl === 'CLOUDY' && measureMixed(lbl, mWx, wxCap, cjk) + iconW > avail) {
        lbl = 'CLOUD';
      }
      if (size !== 'normal' && iconW > 0 && measureMixed(lbl, mWx, wxCap, cjk) + iconW > avail) {
        iconW = 0;
      }
      const res = drawMixedText(ctx, report, frame, cjk, wxCondSlot.id, lbl, wxPen, wxY, { id: 'blexmono', cap: wxCap, wt: 400 }, 'left', Math.max(14, avail - iconW), lvl);
      if (f.cond && iconW > 0 && res.x1 + 8 <= wxRight - humW) {
        drawMiniWeatherIcon(ctx, frame, f.cond, res.x1 + 5.2, wxY - 0.2, scaleBright(wxCondSlot.brightness, 14, 15));
      }
      report.slots.push({ id: wxCondSlot.id, kind: wxCondSlot.kind, box: [wxPen, wxY - 3, Math.min(wxRight - humW, res.x1 + iconW), wxY + 4] });
    } else {
      const txt = f.id === 'weather.summary' ? f.full : `${f.short.toUpperCase()} ${f.full}`;
      const res = drawMixedText(ctx, report, frame, cjk, wxCondSlot.id, txt, wxPen, wxY, { id: 'blexmono', cap: wxCap, wt: 400 }, 'left', avail, lvl);
      report.slots.push({ id: wxCondSlot.id, kind: wxCondSlot.kind, box: [wxPen, wxY - 3, res.x1, wxY + 4] });
    }
  }

  if (wxHumSlot) {
    const f = frame.resolve(wxHumSlot);
    const txt = f.full;
    const humMax = size === 'normal' ? 18 : Math.ceil(18 * k);
    const res = drawMixedText(ctx, report, frame, cjk, wxHumSlot.id, txt, wxRight, wxY, { id: 'blexmono', cap: wxCap, wt: 400 }, 'right', humMax, clampLevel(wxHumSlot.brightness));
    report.slots.push({ id: wxHumSlot.id, kind: wxHumSlot.kind, box: [Math.min(wxRight - 12, res.x0), wxY - 3, wxRight, wxY + 4] });
  }

  // ---- 2. Top-Right Pane (Compact Meeting + Countdown Pill + Divider + Markets Glance) ---
  const trRight = panes.tr.x1 - 6;
  let badgeLeft = trRight;
  const mtgInCap = +(5.2 * k).toFixed(2);
  const mtgTitleCap = +(5.6 * k).toFixed(2);
  const mtgY = 20.5;
  const mtgInSlot = byId.get('mtg_in');
  if (mtgInSlot) {
    const f = frame.resolve(mtgInSlot);
    const m = fontMetricsFor(frame, 'chakra');
    const normalBadge = f.type === 'dur' && f.value !== null ? `IN ${f.full}` : f.full.toUpperCase();
    const normalPillW = clamp(Math.ceil(measureMixed(fitMixed(normalBadge, m, 5.2, 36, cjk).text, m, 5.2, cjk) + 8), 26, 40);
    let badgeText = normalBadge;
    if (size !== 'normal' && f.type === 'dur' && f.value !== null && measureMixed(badgeText, m, mtgInCap, cjk) > normalPillW - 4) {
      badgeText = f.full.toUpperCase();
    }
    const pillW = size === 'normal'
      ? normalPillW
      : normalPillW;
    const cleanBadge = f.id === 'weather.summary' ? f.full : fitMixed(badgeText, m, mtgInCap, pillW - 4, cjk).text;
    const pillH = 11;
    const px0 = trRight - pillW;
    const py0 = Math.round(mtgY - pillH / 2);
    badgeLeft = px0;

    // Dark frosted countdown badge pill (L1 fill in day, pure L0 interior at night; L6 rim, bright L15 text -> contrast >= 10)
    const borderLvl = scaleBright(mtgInSlot.brightness, 6, 15);
    const fillLvl = scaleBright(mtgInSlot.brightness, 1, 15);
    ctx.save();
    if (!frame.night) {
      ctx.fillStyle = frame.ink(fillLvl);
      traceRoundedRect(ctx, px0 + 0.5, py0 + 0.5, pillW - 1, pillH - 1, 2.5);
      ctx.fill();
    }
    ctx.strokeStyle = frame.ink(borderLvl);
    ctx.lineWidth = 1;
    traceRoundedRect(ctx, px0 + 0.5, py0 + 0.5, pillW - 1, pillH - 1, 2.5);
    ctx.stroke();
    ctx.restore();

    drawMixedText(ctx, report, frame, cjk, mtgInSlot.id, cleanBadge, px0 + pillW / 2, mtgY, { id: 'chakra', cap: mtgInCap, wt: 600 }, 'center', pillW - 4, clampLevel(mtgInSlot.brightness));
    report.slots.push({ id: mtgInSlot.id, kind: mtgInSlot.kind, box: [px0, py0, trRight, py0 + pillH] });
  }

  const mtgTitleSlot = byId.get('mtg_title');
  if (mtgTitleSlot) {
    const f = frame.resolve(mtgTitleSlot);
    const raw = f.type === 'text' ? f.text : `${f.short} ${f.full}`;
    // Uppercase ASCII meeting titles to match concept art while keeping CJK untouched.
    const txt = /[\u1100-\uFFFF]/.test(raw) ? raw : raw.toUpperCase();
    const titleRight = mtgInSlot ? badgeLeft - 5 : trRight;
    const titleLeft = panes.tr.x0 + 5;
    const titleMaxW = Math.max(26, titleRight - titleLeft);
    const res = drawMixedText(ctx, report, frame, cjk, mtgTitleSlot.id, txt, titleRight, mtgY, { id: 'chakra', cap: mtgTitleCap, wt: 600 }, 'right', titleMaxW, clampLevel(mtgTitleSlot.brightness));
    report.slots.push({ id: mtgTitleSlot.id, kind: mtgTitleSlot.kind, box: [Math.max(titleLeft, res.x0), Math.round(mtgY - 5), titleRight, Math.round(mtgY + 5)] });
  }

  // Subtle etched hairline separating meeting header from markets stack (fixed Normal position).
  const trDivY = 29.5;
  if (hasAny(['mtg_title', 'mtg_in']) && hasAny(['mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'])) {
    ctx.save();
    ctx.strokeStyle = frame.ink(3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panes.tr.x0 + 8, trDivY);
    ctx.lineTo(trRight, trDivY);
    ctx.stroke();
    ctx.restore();
  }

  const trRows: { id: string; y: number; leftBound: number; cap: number }[] = [
    { id: 'mkt_ex',   y: 37,   leftBound: 446, cap: +(5.2 * k).toFixed(2) },
    { id: 'mkt_idx1', y: 47,   leftBound: 446, cap: +(5.0 * k).toFixed(2) },
    { id: 'mkt_idx2', y: 56.5, leftBound: 450, cap: +(5.0 * k).toFixed(2) },
    { id: 'mkt_tkr',  y: 66,   leftBound: 457, cap: +(5.0 * k).toFixed(2) },
  ];
  const tickers = (frame.data.tickers as Record<string, { price?: number; chg?: number }> | undefined) ?? {};

  for (const row of trRows) {
    const slot = byId.get(row.id);
    if (!slot) continue;
    const f = frame.resolve(slot);
    const maxW = trRight - row.leftBound;
    const b = clampLevel(slot.brightness);
    const labelLvl = b;
    const valLvl = b;
    const m = fontMetricsFor(frame, 'blexmono');
    const cap = row.cap;

    let display: string;
    let splitVal = '';
    let splitHead = '';
    if (slot.field === 'ticker.price' && f.value !== null) {
      let tName = f.short.toUpperCase();
      const tInfo = tickers[slot.params.ticker ?? ''] ?? tickers[f.short];
      const priceStr = fmtPrice(f.value);
      let chgVal = typeof tInfo?.chg === 'number' && Number.isFinite(tInfo.chg) ? fmtChg(tInfo.chg) : '';
      if (size !== 'normal' && measureMixed(`${tName} ${priceStr}${chgVal ? ' ' + chgVal : ''}`, m, cap, cjk) > maxW) {
        if (tName.includes(' ')) tName = tName.split(' ')[0];
        if (chgVal.endsWith('%') && measureMixed(`${tName} ${priceStr} ${chgVal}`, m, cap, cjk) > maxW) {
          chgVal = chgVal.slice(0, -1);
        }
      }
      splitHead = `${tName} ${priceStr}`;
      splitVal = chgVal;
      display = chgVal ? `${splitHead} ${chgVal}` : splitHead;
    } else if (f.type === 'chg' && f.value !== null) {
      splitHead = f.short.toUpperCase();
      splitVal = fmtChg(f.value);
      if (size !== 'normal' && splitVal.endsWith('%') && measureMixed(`${splitHead} ${splitVal}`, m, cap, cjk) > maxW) {
        splitVal = splitVal.slice(0, -1);
      }
      display = `${splitHead} ${splitVal}`;
    } else if (f.type === 'text') {
      display = f.text;
    } else {
      splitHead = f.short.toUpperCase();
      splitVal = f.full;
      display = `${splitHead} ${splitVal}`;
    }

    if (splitHead && splitVal && measureMixed(display, m, cap, cjk) <= maxW) {
      const vRes = drawMixedText(ctx, report, frame, cjk, slot.id, splitVal, trRight, row.y, { id: 'blexmono', cap, wt: 400 }, 'right', maxW, valLvl);
      const spaceW = measureMixed(' ', m, cap, cjk);
      const hRes = drawMixedText(ctx, report, frame, cjk, slot.id, splitHead, vRes.x0 - spaceW, row.y, { id: 'blexmono', cap, wt: 400 }, 'right', Math.max(10, vRes.x0 - spaceW - row.leftBound), labelLvl);
      report.slots.push({ id: slot.id, kind: slot.kind, box: [Math.min(hRes.x0, vRes.x0), row.y - 4, trRight, row.y + 4] });
    } else {
      const res = drawMixedText(ctx, report, frame, cjk, slot.id, display, trRight, row.y, { id: 'blexmono', cap, wt: 400 }, 'right', maxW, valLvl);
      report.slots.push({ id: slot.id, kind: slot.kind, box: [Math.max(row.leftBound, res.x0), row.y - 4, trRight, row.y + 4] });
    }
  }

  // ---- 3. Bottom-Left Pane (5 Usage Bars + 2-3 Rolling Messages, fixed Normal geometry) --
  const barRows: { id: string; y: number }[] = [
    { id: 'use_cl5h', y: 186 },
    { id: 'use_cl1w', y: 195 },
    { id: 'use_cx',   y: 204 },
    { id: 'use_cr',   y: 213 },
    { id: 'use_ag',   y: 222 },
  ];
  const barCap = +(5.2 * k).toFixed(2);
  const barLabelX = panes.bl.x0 + 7;
  const barTrackX = 59;
  const barTrackW = 36;
  const barValX = barTrackX + barTrackW + 4;
  const blexM = fontMetricsFor(frame, 'blexmono');

  for (const row of barRows) {
    const slot = byId.get(row.id);
    if (!slot) continue;
    const f = frame.resolve(slot);
    const b = clampLevel(slot.brightness);
    const usage = frame.hud.FIELD[slot.field]?.group === 'LLM usage';
    let lbl = f.short.toUpperCase();
    const lblMaxW = barTrackX - barLabelX - 2;
    if ((usage || size !== 'normal') && measureMixed(lbl, blexM, barCap, cjk) > lblMaxW) {
      lbl = lbl.replace(/\s+/g, '');
    }
    const labelWidth = measureMixed(lbl, blexM, barCap, cjk);
    const labelCap = usage && labelWidth > lblMaxW ? barCap * (lblMaxW - 0.25) / labelWidth : barCap;
    drawMixedText(ctx, report, frame, cjk, slot.id, lbl, barLabelX, row.y, { id: 'blexmono', cap: labelCap, wt: 400 }, 'left', lblMaxW, b);

    const trackLvl = scaleBright(b, 3, 15);
    drawCapsule(ctx, barTrackX, row.y - 1.1, barTrackW, 2.2, frame.ink(trackLvl));

    const frac = slotFrac(slot, f);
    if (frac !== null && frac > 0) {
      const fillW = Math.max(2.5, Math.round(barTrackW * frac));
      const fillLvl = f.warn ? 15 : clampLevel(Math.min(15, b));
      drawCapsule(ctx, barTrackX, row.y - 1.1, fillW, 2.2, frame.ink(fillLvl));
    }

    let valStr = f.value === null ? '--' : f.full;
    const chamferRight = Math.min(panes.bl.x1 - 5, panes.bl.x1 - panes.bl.cut + (row.y - panes.bl.y0) - 5);
    const valMaxW = size === 'normal' ? 22 : Math.max(18, chamferRight - barValX);
    if (size !== 'normal' && valStr.endsWith('%') && measureMixed(valStr, blexM, barCap, cjk) > valMaxW) {
      valStr = valStr.slice(0, -1);
    }
    const valLvl = f.value === null ? scaleBright(b, 5, 15) : b;
    const vRes = drawMixedText(ctx, report, frame, cjk, slot.id, valStr, barValX, row.y, { id: 'blexmono', cap: barCap, wt: 400 }, 'left', valMaxW, valLvl);
    report.slots.push({ id: slot.id, kind: slot.kind, box: [barLabelX, row.y - 3.5, Math.max(barValX + 14, vRes.x1), row.y + 3.5] });
  }

  const msgsSlot = byId.get('msgs');
  if (msgsSlot) {
    const { x, w, firstY, rowH, rows, cap } = smokedOpticsMessageRows(size);
    drawWingList(ctx, report, frame, cjk, msgsSlot, x, firstY, w, rowH, rows, cap);
  }

  // ---- 4. Bottom-Right Coding Chamber (Joined to Rail, fixed Normal box) -----------------
  const codingSlot = byId.get('coding');
  if (codingSlot) {
    if (size === 'normal') {
      drawWingList(ctx, report, frame, cjk, codingSlot, 387, 219, 157, 13, 4, 5.0);
    } else if (size === 'large') {
      drawWingList(ctx, report, frame, cjk, codingSlot, 387, 221, 157, 16, 3, 5.75);
    } else {
      drawWingList(ctx, report, frame, cjk, codingSlot, 387, 220, 157, 17.5, 3, 6.5);
    }
  }

  // ---- 5. Bottom-Centre Module Rail Pill + Optical Orb -----------------------------------
  const modSlot = byId.get('modules');
  if (modSlot) {
    const mods = frame.rail.modules.length ? frame.rail.modules : ['CODE'];
    const n = mods.length;
    const ball = clamp(Math.round(frame.rail.ball), 0, n - 1);
    const active = clamp(Math.round(frame.rail.module), 0, n - 1);
    const b = clampLevel(modSlot.brightness);
    const cellW = (panes.rail.x1 - panes.rail.x0 - 10) / n;
    const railCap = size === 'larger' ? 6.8 : size === 'large' ? 6.2 : 5.6;
    const railMidY = (panes.rail.y0 + panes.rail.y1) / 2;

    for (let i = 0; i < n; i++) {
      const cx = moduleCenterX(i, n, panes);
      const isBall = i === ball;
      const isActive = i === active;
      const lvl = clampLevel(Math.max(15, b));
      drawMixedText(ctx, report, frame, cjk, modSlot.id, mods[i].toUpperCase(), cx, railMidY, { id: 'chakra', cap: railCap, wt: 600 }, 'center', Math.max(14, cellW - 2), lvl);
      if (isActive && !isBall) {
        // Subtle marker above last-open module when the ball has moved elsewhere.
        ctx.fillStyle = frame.ink(scaleBright(b, 8, 15));
        ctx.fillRect(Math.round(cx - 3), panes.rail.y0 + 2, 6, 1);
      }
    }

    // Glowing optical orb docked cleanly on the bottom rim beneath the selected module.
    const orbX = moduleCenterX(ball, n, panes);
    const orbY = panes.rail.y1;
    ctx.save();
    ctx.fillStyle = frame.ink(scaleBright(b, 12, 15));
    ctx.beginPath();
    ctx.arc(orbX, orbY, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = frame.ink(clampLevel(Math.max(15, b)));
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 3.0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    report.slots.push({ id: modSlot.id, kind: modSlot.kind, box: [panes.rail.x0, panes.rail.y0, panes.rail.x1, panes.rail.y1 + 4] });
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
  cap = 6.2,
): void {
  const maxLines = clamp(Math.round(typeof slot.lines === 'number' ? slot.lines : defaultLines), 1, defaultLines);
  const items = extractListItems(slot.field, frame.data).slice(0, maxLines);
  const b = clampLevel(slot.brightness);
  const m = fontMetricsFor(frame, 'blexmono');

  if (!items.length) {
    drawMixedText(ctx, report, frame, cjk, slot.id, emptyListText(slot.field, frame.data), x0, firstY, { id: 'blexmono', cap, wt: 400 }, 'left', maxW, scaleBright(b, 5, 15));
    report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, firstY - 6, x0 + maxW, firstY + (maxLines - 1) * rowH + 6] });
    return;
  }

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const y = firstY + i * rowH;
    let pen = x0;
    let avail = maxW;

    if (it.mark) {
      const mx = x0 + 3;
      ctx.save();
      if (it.mark === 'wait') {
        ctx.fillStyle = frame.ink(clampLevel(Math.max(b, 15)));
        ctx.beginPath();
        ctx.moveTo(mx, y - 2.5);
        ctx.lineTo(mx + 2.5, y);
        ctx.lineTo(mx, y + 2.5);
        ctx.lineTo(mx - 2.5, y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.strokeStyle = frame.ink(scaleBright(b, 13, 15));
        ctx.lineWidth = 1.1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(mx - 2.1, y + 0.1);
        ctx.lineTo(mx - 0.5, y + 1.9);
        ctx.lineTo(mx + 2.3, y - 1.9);
        ctx.stroke();
      }
      ctx.restore();
      pen += 9;
      avail -= 9;
    }

    const headLvl = clampLevel(b);
    const bodyLvl = clampLevel(b);

    if (it.head) {
      const headMax = Math.min(avail, Math.round(avail * 0.55));
      const hRes = drawMixedText(ctx, report, frame, cjk, slot.id, it.head, pen, y, { id: 'blexmono', cap, wt: 400 }, 'left', headMax, headLvl);
      const sp = measureMixed(' ', m, cap, cjk);
      pen = hRes.x1 + sp;
      avail = Math.max(0, x0 + maxW - pen);
    }
    if (it.body && avail > 6) {
      drawMixedText(ctx, report, frame, cjk, slot.id, it.body, pen, y, { id: 'blexmono', cap, wt: 400 }, 'left', avail, bodyLvl);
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
  // Night mode: zero pane wash, zero optical grain, zero bloom/glow — pure L0 see-through interiors.
  if (frame.night) return;
  const [ir, ig, ib] = inkRgb(frame.design.global.ink);
  const ch = ig >= ir && ig >= ib ? 1 : ir >= ib ? 0 : 2;
  const full = Math.max(1, ch === 1 ? ig : ch === 0 ? ir : ib);

  const panes = PANES;
  const slots = frame.design.slots.filter(s => s.show);
  const shown = new Set(slots.map(s => s.id));
  const byId = new Map<string, HudSlot>(slots.map(s => [s.id, s]));
  const activePanes: Pane[] = [];
  if (['clock', 'date', 'wx_temp', 'wx_cond', 'wx_hum'].some(id => shown.has(id))) activePanes.push(panes.tl);
  if (['mtg_title', 'mtg_in', 'mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr'].some(id => shown.has(id))) activePanes.push(panes.tr);
  if (['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag', 'msgs'].some(id => shown.has(id))) activePanes.push(panes.bl);
  const joinBottom = shown.has('coding') && shown.has('modules');
  if (!joinBottom && shown.has('coding')) activePanes.push(panes.br);
  if (!joinBottom && shown.has('modules')) activePanes.push(panes.rail);

  const setLevel = (idx: number, lvl: number) => {
    const k = clamp(lvl, 0, 15) / 15;
    rgba[idx] = Math.round(ir * k);
    rgba[idx + 1] = Math.round(ig * k);
    rgba[idx + 2] = Math.round(ib * k);
    rgba[idx + 3] = 255;
  };

  // 1. Dark smoked-glass wash (L1 dominant) with subtle 1-level deterministic optical grain strictly in L1-L2.
  const applyPaneWash = (bx0: number, by0: number, bx1: number, by1: number, sdfAt: (x: number, y: number) => number) => {
    const x0 = Math.max(0, Math.floor(bx0));
    const y0 = Math.max(0, Math.floor(by0));
    const x1 = Math.min(width - 1, Math.ceil(bx1));
    const y1 = Math.min(height - 1, Math.ceil(by1));
    const ph = Math.max(1, by1 - by0);
    for (let y = y0; y <= y1; y++) {
      const vt = (y - by0) / ph;
      for (let x = x0; x <= x1; x++) {
        const d = sdfAt(x + 0.5, y + 0.5);
        if (d > -1.0) continue; // preserve anti-aliased bevel rim and clear exterior
        const idx = (y * width + x) * 4;
        const cur = (rgba[idx + ch] / full) * 15;
        // Only grain the dark frosted background wash (never muddy crisp text or bars).
        if (cur > 2.2) continue;
        setLevel(idx, frostedWashLevel(x, y, vt, cur));
      }
    }
  };

  for (const p of activePanes) {
    applyPaneWash(p.x0, p.y0, p.x1, p.y1, (x, y) => paneSdf(x, y, p));
  }
  if (joinBottom) {
    applyPaneWash(panes.rail.x0, panes.br.y0, panes.br.x1, panes.br.y1, (x, y) => joinedRailBrSdf(x, y, panes));
  }

  // 2. Soft halo around bright focal strokes strictly inside each panel's fill (never on open glass).
  const bloomBox = (bx0: number, by0: number, bx1: number, by1: number, sdfAt: (x: number, y: number) => number, r: number, gain: number, minSrc: number) => {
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
        if (sdfAt(px + 0.5, py + 0.5) > -0.5) continue;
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

  if (shown.has('clock')) bloomBox(panes.tl.x0 + 4, 14, panes.tl.x0 + 68, 42, (x, y) => paneSdf(x, y, panes.tl), 2, 0.20, 11);
  if (['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag'].some(id => shown.has(id))) {
    const bx1 = frame.textSize && frame.textSize !== 'normal' ? panes.bl.x0 + 86 : 98;
    const by1 = frame.textSize && frame.textSize !== 'normal' ? panes.bl.y0 + 68 : 228;
    bloomBox(panes.bl.x0 + 28, panes.bl.y0 + 8, bx1, by1, (x, y) => paneSdf(x, y, panes.bl), 2, 0.30, 11);
  }
  if (byId.get('coding')?.field === 'feed.coding') {
    const codingSdf = joinBottom ? (x: number, y: number) => joinedRailBrSdf(x, y, panes) : (x: number, y: number) => paneSdf(x, y, panes.br);
    bloomBox(panes.br.x0 + 7, panes.br.y0 + 7, panes.br.x0 + 20, panes.br.y1 - 8, codingSdf, 2, 0.34, 12);
  }

  // 3. Optical orb radial bloom strictly inside the frosted rail/console fill (never leaks onto open glass).
  if (shown.has('modules')) {
    const mods = frame.rail.modules.length ? frame.rail.modules : ['CODE'];
    const ball = clamp(Math.round(frame.rail.ball), 0, mods.length - 1);
    const orbX = moduleCenterX(ball, mods.length, panes);
    const orbY = panes.rail.y1;
    const rad = 10;
    const railSdf = joinBottom ? (x: number, y: number) => joinedRailBrSdf(x, y, panes) : (x: number, y: number) => paneSdf(x, y, panes.rail);
    const x0 = Math.max(0, Math.floor(orbX - rad));
    const x1 = Math.min(width - 1, Math.ceil(orbX + rad));
    const y0 = Math.max(0, Math.floor(orbY - rad));
    const y1 = Math.min(height - 1, Math.ceil(orbY + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (railSdf(x + 0.5, y + 0.5) > -0.5) continue; // keep open glass below the rail 100% clear
        const dx = x + 0.5 - orbX;
        const dy = y + 0.5 - orbY;
        const dist = Math.hypot(dx, dy);
        if (dist > rad || dist < 2.8) continue;
        const glow = 4.6 * Math.exp(-((dist - 2.8) * (dist - 2.8)) / 16);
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
