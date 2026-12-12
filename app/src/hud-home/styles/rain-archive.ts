// Track 2 Direction 05 — Rain Archive (2026-12-11, docs/hud-home/track-2.md):
// Borderless archival monospace HUD with fading outer micro-dot rain coordinate veils, thin vertical datum
// threads with anchor nodes, Veil-matched tight stroke-hugging clock bloom (post pass, r=3, peak <= L3 at
// 1-2 px, L1 at 3-5 px, zero oval halo), Veil+1 Bayer-dithered tight halos (peak <= L4 at 1-2 px, fading
// monotonically to L1 by 6-8 px, zero stepped rings or flat ovals) on the focal meeting row, side anchors,
// and selected-module raindrop orb, 3x15 dot-matrix usage bars, crisp smooth Blex Mono feeds (4.5 px cap
// height anti-aliased into 16 levels, with bundled CJK pixel fallback), and a dotted bottom whisper rail
// with a glowing raindrop orb + phosphor trail.
//
// Concept-art proportions with all small text sized by cap height in smooth Blex Mono / Roboto Mono
// (4.5 px feeds/meters/market rows, 5.0 px weather/rail, 5.5 px date/meeting, 6.0 px exchange, 19.5 px clock),
// delicate 2x1 micro-dot bars, and ~94% clear glass (100% clear 180x110 centre).
//
// Pure: no DOM, clock, or network. Every slot is a standard HudSlot from the same complication catalogue so
// Settings > HUD home can swap any field or parameter on the phone.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudStyle, HudStyleFrame, ResolvedSlot } from './types';

const W = 576;
const H = 288;

// Default Rain Archive design (version 2): 19 standard editable slots arranged along the left, right, and
// bottom perimeter with a wide 100%-clear centre window (keepClear 180x110).
export const RAIN_ARCHIVE_DESIGN: HudDesign = {
  version: 2,
  name: 'Rain Archive',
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
    glow: false,       // Localized optical bloom is painted in the backdrop; small body text stays razor-crisp.
    glowSize: 0,
    safe: 4,
    keepClear: { w: 180, h: 110 },
  },
  slots: [
    // Upper-left cluster: clock, date, weather strip
    { id: 'time', kind: 'readout', field: 'time.clock', params: {}, x: 96, y: 30, w: 118, scale: 2.4, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
    { id: 'date', kind: 'readout', field: 'date', params: {}, x: 96, y: 55, w: 120, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'plain', show: true, label: false },
    { id: 'wx_temp', kind: 'readout', field: 'weather.temp', params: {}, x: 60, y: 69, w: 42, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },
    { id: 'wx_cond', kind: 'readout', field: 'weather.cond', params: {}, x: 108, y: 69, w: 50, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },
    { id: 'wx_hum', kind: 'readout', field: 'weather.humidity', params: {}, x: 156, y: 69, w: 42, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },

    // Upper-right cluster: meeting ribbon + markets glance
    { id: 'mtg_title', kind: 'readout', field: 'meeting.title', params: {}, x: 444, y: 30, w: 106, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'plain', show: true, label: false },
    { id: 'mtg_in', kind: 'readout', field: 'meeting.in', params: {}, x: 516, y: 30, w: 36, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'plain', show: true, label: false },
    { id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, x: 492, y: 56, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'label-left', show: true, label: true },
    { id: 'idx1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, x: 492, y: 74, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'label-left', show: true, label: true },
    { id: 'idx2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, x: 492, y: 88, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'label-left', show: true, label: true },
    { id: 'tkr1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, x: 492, y: 102, w: 144, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'label-left', show: true, label: true },

    // Lower-left cluster: 5 dot-matrix usage bars
    { id: 'u1', kind: 'bar', field: 'claude.5h', params: {}, x: 116, y: 158, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u2', kind: 'bar', field: 'claude.week', params: {}, x: 116, y: 171, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u3', kind: 'bar', field: 'codex.week', params: {}, x: 116, y: 184, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u4', kind: 'bar', field: 'cursor.plan', params: {}, x: 116, y: 197, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u5', kind: 'bar', field: 'agy.gemini.5h', params: {}, x: 116, y: 210, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },

    // Bottom-left & bottom-right borderless feeds
    { id: 'msgs', kind: 'list', field: 'feed.messages', params: {}, x: 116, y: 252, w: 142, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: 'coding', brightness: 13, style: 'left', show: true, lines: 3, title: false },
    { id: 'coding', kind: 'list', field: 'feed.coding', params: {}, x: 460, y: 252, w: 142, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: 'msgs', brightness: 14, style: 'right', show: true, lines: 2, title: false },

    // Bottom-centre whisper rail
    { id: 'modules', kind: 'modules', field: 'modules', params: {}, x: 288, y: 266, w: 184, scale: 1, line: 0, font: 'robotomono', labelFont: 'robotomono', weight: 500, mirror: '', brightness: 15, style: 'tube', show: true },
  ],
};

// Alias kept for shared HUD style tests expecting RAIN_DESIGN.
export const RAIN_DESIGN: HudDesign = RAIN_ARCHIVE_DESIGN;

// Compact typography & layout metrics faithful to the concept art: smooth Blex Mono sized by cap height
// (4.5 px smallest cap height empirically picked from 4.0 / 4.5 / 5.0 px 16-level legibility comparison).
type LayoutSpec = {
  lx: number; rx: number; textLeft: number; rightX: number;
  clockCap: number; clockAltCap: number; clockY: number; clockBloom: [number, number, number, number, number];
  dateCap: number; dateY: number; wxCap: number; wxY: number; wxMaxRight: number;
  mtgCap: number; mtgY: number; mtgRibbonX0: number; mtgRibbonY0: number; mtgRibbonY1: number; mtgMaxW: number;
  mktOpenCap: number; mktOpenY: number; mktRowCap: number; mktRowsY: [number, number, number];
  barYs: [number, number, number, number, number]; barCap: number; barX: number; barValX: number;
  barCols: number; barPitchX: number; barPitchY: number; barDotW: number; barDotH: number;
  msgsY: number; msgsPitch: number; msgsMaxRight: number; msgsCap: number;
  codingY: number; codingPitch: number; codingMinLeft: number; codingCap: number;
  railY: number; railCap: number; railSpan: number; railStep: number;
  veilPeak: number; veilCols: number[];
};

const LAYOUT: LayoutSpec = {
  lx: 34, rx: W - 35, textLeft: 46, rightX: 531,
  clockCap: 19.5, clockAltCap: 15, clockY: 32, clockBloom: [87, 32, 54, 21, 0],
  dateCap: 5.5, dateY: 49, wxCap: 5.0, wxY: 59, wxMaxRight: 184,
  mtgCap: 5.5, mtgY: 29, mtgRibbonX0: 394, mtgRibbonY0: 21, mtgRibbonY1: 37, mtgMaxW: 128,
  mktOpenCap: 6.0, mktOpenY: 50, mktRowCap: 4.5, mktRowsY: [61, 70, 79],
  barYs: [168, 178, 188, 198, 208], barCap: 4.5, barX: 70, barValX: 135,
  barCols: 15, barPitchX: 3, barPitchY: 2, barDotW: 2, barDotH: 1,
  msgsY: 236, msgsPitch: 11, msgsMaxRight: 188, msgsCap: 4.5,
  codingY: 242, codingPitch: 13, codingMinLeft: 392, codingCap: 4.5,
  railY: 261, railCap: 5.0, railSpan: 170, railStep: 34,
  veilPeak: 3.4, veilCols: [6, 13, 20, 27, 41, 48, 55, 62, 69, 76],
};

// Exported glow calibration constants & continuous profiles:
// - Clock: exact Veil Meridian tight stroke bloom (r=3, gain=0.36, cap=0.22 -> peak <= L3 at 1-2 px, L1 at 3-5 px).
// - Side anchors, focal meeting row, and selected-module orb: Veil + 1 tight Bayer-dithered profile
//   (peak <= L4 at 1-2 px outside core/strokes, decaying monotonically to L1 by 6-8 px, 0 beyond ~9 px, no flat ovals).
// - Outer rain-dot veils and datum threads kept at design strength (<= L3) with softened halos only.
export const CLOCK_BLOOM_RADIUS = 3;
export const CLOCK_BLOOM_GAIN = 0.36;
export const CLOCK_BLOOM_CAP = 0.22;
export const ACCENT_BLOOM_RADIUS = 4;
export const ACCENT_BLOOM_GAIN = 0.42;
export const ACCENT_BLOOM_CAP = 4 / 15; // Veil clock cap (L3) + 1 level = L4 max at 1-2 px
export const SIDE_VEIL_PEAK = 3.4;
export const DATUM_THREAD_PEAK = 3.4;
export const ANCHOR_HALO_PEAK = 3.8;
export const ANCHOR_HALO_RADIUS = 8.5; // 1.5 px core -> halo extends 1-7 px outside core edge (L4 -> L1 -> 0)
export const ORB_GLOW_PEAK = 4.2;
export const ORB_GLOW_CORE_R = 3.2;    // raindrop core radius (~3 px)
export const ORB_GLOW_FALLOFF = 8.0;   // halo decays monotonically from core edge out to ~8 px (L4 at 1-2 px -> L1 at 6-8 px -> 0)

// 4x4 ordered Bayer dithering matrix normalized to [-0.5, +0.5] for smooth 16-level transitions without hard rims.
const BAYER_4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];
const bayerOffset = (x: number, y: number) => (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 - 0.5;

// Continuous monotonic radial glow level outside the raindrop core (L4 at 1-2 px -> L1 at 6-8 px -> 0 at >8 px).
export function orbGlowLevel(x: number, y: number, orbX: number, orbY: number): number {
  const dist = Math.hypot(x - orbX, (y - orbY) * 1.15);
  const edgeDist = Math.max(0, dist - ORB_GLOW_CORE_R);
  if (edgeDist >= ORB_GLOW_FALLOFF) return 0;
  const u = edgeDist / ORB_GLOW_FALLOFF;
  return ORB_GLOW_PEAK * Math.pow(1 - u, 1.75);
}

// Continuous monotonic radial halo outside a 3x3 datum anchor node (L4 at 1-2 px -> L1 at 6-7 px -> 0).
export function anchorHaloLevel(x: number, y: number, cx: number, cy: number, peak = ANCHOR_HALO_PEAK): number {
  const dist = Math.hypot(x - cx, y - cy);
  const edgeDist = Math.max(0, dist - 1.5);
  const span = ANCHOR_HALO_RADIUS - 1.5;
  if (edgeDist >= span) return 0;
  return peak * Math.pow(1 - edgeDist / span, 1.8);
}

// Short labels tuned for Rain Archive's compact usage column while falling back cleanly to the field's own short label.
const USAGE_SHORT: Record<string, string> = {
  'claude.5h': 'CL 5H',
  'claude.week': 'CL 1W',
  'claude.fable': 'CL FA',
  'codex.5h': 'CX 5H',
  'codex.week': 'CX',
  'cursor.plan': 'CR',
  'cursor.auto': 'CR AU',
  'cursor.api': 'CR AP',
  'agy.gemini.5h': 'AG',
  'agy.gemini.week': 'AG 1W',
  'agy.other.week': 'AG CG',
};

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hasNonAscii = (s: string) => /[^\x20-\x7e\u00b0\u00b7\u2026]/.test(s);

type Glyph = { adv: number; w: number; h: number; xo: number; yo: number; bits: number; rows: number[] };
type ParsedPixelFont = { f: HudPixelFont; map: Map<number, Glyph>; capH: number; capTop: number };

const pixelCache = new WeakMap<HudPixelFont, ParsedPixelFont>();
function parsePixel(f: HudPixelFont): ParsedPixelFont {
  const cached = pixelCache.get(f);
  if (cached) return cached;
  const map = new Map<number, Glyph>();
  for (const e of f.glyphs.split(';')) {
    const c = e.indexOf(':');
    if (c < 0) continue;
    const p = e.slice(c + 1).split(',');
    const w = +p[1], h = +p[2], hex = p[5] || '', step = Math.ceil(w / 8) * 2 || 2;
    const rows: number[] = [];
    for (let i = 0; i < h; i++) rows.push(parseInt(hex.slice(i * step, (i + 1) * step) || '0', 16));
    map.set(parseInt(e.slice(0, c), 16), { adv: +p[0], w, h, xo: +p[3], yo: +p[4], bits: step * 4, rows });
  }
  const HGlyph = map.get(0x48);
  let r0 = 0, r1 = HGlyph ? HGlyph.h - 1 : f.ascent - 1;
  if (HGlyph) {
    while (r0 < HGlyph.h && !HGlyph.rows[r0]) r0++;
    while (r1 > r0 && !HGlyph.rows[r1]) r1--;
  }
  const top = HGlyph ? f.ascent - HGlyph.h - HGlyph.yo + r0 : 0;
  const out = { f, map, capH: HGlyph ? r1 - r0 + 1 : f.ascent, capTop: top };
  pixelCache.set(f, out);
  return out;
}

// Measure text width using outline font metrics for ASCII and the bundled Scientifica/CJK table for non-ASCII.
function measureMixed(str: string, cap: number, fontId: 'blexmono' | 'robotomono', hud: HudRenderer, pxFont: ParsedPixelFont | null): number {
  const vf = hud.VFONTS[fontId];
  const em = vf ? cap * vf.upm / vf.cap : cap * 1.4;
  const monoAdv = vf ? (vf.adv['30'] ?? vf.upm * 0.6) / vf.upm * em : cap * 0.65;
  if (!hasNonAscii(str) || !pxFont) return Array.from(str).length * monoAdv;
  let w = 0;
  for (const ch of Array.from(str)) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 0x7e || cp === 0xb0 || cp === 0xb7 || cp === 0x2026) w += monoAdv;
    else w += (pxFont.map.get(cp)?.adv ?? Math.round(cap * 1.05));
  }
  return w;
}

function clipMixed(str: string, maxW: number, cap: number, fontId: 'blexmono' | 'robotomono', hud: HudRenderer, pxFont: ParsedPixelFont | null): { text: string; width: number; clipped: boolean } {
  const full = measureMixed(str, cap, fontId, hud, pxFont);
  if (full <= maxW + 0.5) return { text: str, width: full, clipped: false };
  const ell = '\u2026';
  const ellW = measureMixed(ell, cap, fontId, hud, pxFont);
  const chars = Array.from(str);
  let out = '';
  let w = 0;
  for (const ch of chars) {
    const cw = measureMixed(ch, cap, fontId, hud, pxFont);
    if (w + cw + ellW > maxW + 0.5) break;
    out += ch;
    w += cw;
  }
  const text = out.trimEnd() + ell;
  return { text, width: measureMixed(text, cap, fontId, hud, pxFont), clipped: true };
}

// Draw crisp text (outline font for ASCII, bundled pixel glyphs for CJK so no CJK character ever draws as a box).
function drawMixedText(
  ctx: HudContext,
  hud: HudRenderer,
  ink: (level: number) => string,
  report: HudReport,
  pxFont: ParsedPixelFont | null,
  slotId: string,
  raw: string,
  x: number,
  yCenter: number,
  cap: number,
  maxW: number,
  align: 'left' | 'center' | 'right',
  level: number,
  fontId: 'blexmono' | 'robotomono' = 'blexmono',
  weight = 400,
): number {
  const s = raw.trim();
  if (!s || maxW <= 0) return 0;
  const fit = clipMixed(s, maxW, cap, fontId, hud, pxFont);
  const vf = hud.VFONTS[fontId];
  const em = vf ? cap * vf.upm / vf.cap : cap * 1.4;
  const x0 = align === 'center' ? x - fit.width / 2 : align === 'right' ? x - fit.width : x;
  const base = Math.round(yCenter + cap / 2);
  ctx.fillStyle = ink(level);

  if (!hasNonAscii(fit.text) || !pxFont) {
    ctx.font = `${weight} ${em.toFixed(2)}px "${vf ? vf.family : 'monospace'}"`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fontKerning = 'none';
    ctx.fillText(fit.text, x0, base);
  } else {
    const monoAdv = vf ? (vf.adv['30'] ?? vf.upm * 0.6) / vf.upm * em : cap * 0.65;
    let pen = Math.round(x0);
    let asciiBuf = '';
    let asciiStart = pen;
    const flushAscii = () => {
      if (!asciiBuf) return;
      ctx.font = `${weight} ${em.toFixed(2)}px "${vf ? vf.family : 'monospace'}"`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fontKerning = 'none';
      ctx.fillText(asciiBuf, asciiStart, base);
      asciiBuf = '';
    };
    const topPx = Math.round(yCenter - pxFont.capH / 2) - pxFont.capTop;
    const basePx = topPx + pxFont.f.ascent;
    for (const ch of Array.from(fit.text)) {
      const cp = ch.codePointAt(0)!;
      if (cp <= 0x7e || cp === 0xb0 || cp === 0xb7 || cp === 0x2026) {
        if (!asciiBuf) asciiStart = Math.round(pen);
        asciiBuf += ch;
        pen += monoAdv;
      } else {
        flushAscii();
        const g = pxFont.map.get(cp);
        if (g) {
          const gy = basePx - g.h - g.yo;
          for (let r = 0; r < g.h; r++) {
            const row = g.rows[r];
            if (!row) continue;
            for (let c = 0; c < g.w; c++) {
              if (!((row >>> (g.bits - 1 - c)) & 1)) continue;
              let e = c;
              while (e + 1 < g.w && ((row >>> (g.bits - 2 - e)) & 1)) e++;
              ctx.fillRect(Math.round(pen) + g.xo + c, gy + r, e - c + 1, 1);
              c = e;
            }
          }
          pen += g.adv;
        } else {
          pen += Math.round(cap * 0.7);
        }
      }
    }
    flushAscii();
  }

  const desc = /[gjpqy,;]/.test(fit.text) ? Math.ceil(cap * 0.28) : 0;
  report.texts.push({ slot: slotId, text: fit.text, x0: Math.round(x0), y0: Math.round(base - cap), x1: Math.round(x0 + fit.width), y1: Math.round(base + desc), clipped: fit.clipped });
  return fit.width;
}

// ---- Atmospheric Backdrop Buffer (exact 0..15 G2 levels, Bayer-dithered glows, run-length fillRect) ----
function createGlowBuffer() {
  const buf = new Float32Array(W * H);
  const ditherMask = new Uint8Array(W * H); // 1 for continuous soft glows (dithered), 0 for crisp pixel elements
  const putMax = (x: number, y: number, v: number, dither = false) => {
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const i = iy * W + ix;
    if (v > buf[i]) {
      buf[i] = v;
      ditherMask[i] = dither ? 1 : 0;
    }
  };
  const addSoftEllipse = (cx: number, cy: number, rx: number, ry: number, peak: number) => {
    if (peak <= 0) return;
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / ry;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const r = Math.hypot(dx, dy);
        if (r >= 1) continue;
        const v = peak * Math.pow(1 - r, 1.85);
        putMax(x, y, v, true);
      }
    }
  };
  const addAnchorNode = (cx: number, cy: number, core = 12, halo = ANCHOR_HALO_PEAK) => {
    const r = Math.ceil(ANCHOR_HALO_RADIUS);
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
        const v = anchorHaloLevel(x, y, cx, cy, halo);
        if (v > 0.12) putMax(x, y, v, true);
      }
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        putMax(cx + dx, cy + dy, dx === 0 && dy === 0 ? core : Math.round(core * 0.55), false);
      }
    }
  };
  const flush = (ctx: HudContext, ink: (level: number) => string, design: HudDesign) => {
    const kc = design.global.keepClear;
    const kx0 = Math.round(W / 2 - kc.w / 2), kx1 = Math.round(W / 2 + kc.w / 2);
    const ky0 = Math.round(H / 2 - kc.h / 2), ky1 = Math.round(H / 2 + kc.h / 2);
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) buf[y * W + x] = 0;

    const quant = (x: number, y: number) => {
      const i = y * W + x;
      const raw = buf[i];
      if (raw <= 0) return 0;
      const v = ditherMask[i] ? (raw <= 0.12 ? 0 : raw + bayerOffset(x, y) * 0.42) : raw;
      return clamp(Math.round(v), 0, 15);
    };

    for (let y = 0; y < H; y++) {
      let x = 0;
      while (x < W) {
        const lv = quant(x, y);
        if (lv === 0) { x++; continue; }
        let e = x + 1;
        while (e < W && quant(e, y) === lv) e++;
        ctx.fillStyle = ink(lv);
        ctx.fillRect(x, y, e - x, 1);
        x = e;
      }
    }
  };
  return { buf, putMax, addSoftEllipse, addAnchorNode, flush };
}

function paintAtmosphere(
  ctx: HudContext,
  ink: (level: number) => string,
  design: HudDesign,
  spec: LayoutSpec,
  orbX: number,
  orbTrailDir: 1 | -1,
  opts: { hasClock: boolean; hasMeeting: boolean; hasMkt: boolean; hasMsgs: boolean; hasCoding: boolean; hasWaiting: boolean; hasRail: boolean },
) {
  const g = createGlowBuffer();
  const { lx, rx } = spec;

  // 1. Vertical outer datum threads (design thread kept, capped at L3 so it never reads as glare)
  for (let y = 10; y <= 274; y++) {
    const fadeTop = clamp((y - 10) / 20, 0, 1);
    const fadeBot = clamp((274 - y) / 20, 0, 1);
    const v = DATUM_THREAD_PEAK * Math.min(fadeTop, fadeBot);
    g.putMax(lx, y, v);
    g.putMax(rx, y, v);
  }

  // 2. Fading outer micro-dot rain coordinate veils (design L1-3 dots preserved; masked off text blocks)
  const leftCols = spec.veilCols;
  const maxColX = leftCols[leftCols.length - 1];
  for (let ci = 0; ci < leftCols.length; ci++) {
    const x = leftCols[ci];
    const rxDist = Math.abs(x - (lx - 4)) / Math.max(36, maxColX - (lx - 14));
    const colWeight = Math.max(0, 1 - rxDist * rxDist);
    for (let y = 34; y <= 248; y += 7) {
      const yDist = Math.abs(y - 134) / 118;
      const env = colWeight * Math.max(0, 1 - yDist * yDist);
      if (env < 0.2) continue;
      const pulse = 0.72 + 0.28 * (((ci * 7 + Math.floor(y / 7) * 3) % 5) / 4);
      const lv = Math.min(spec.veilPeak, env * (spec.veilPeak + 0.3) * pulse);
      if (lv < 0.72) continue;
      const clearLeftText = x >= spec.textLeft - 5 && (y < spec.wxY + 12 || y > spec.barYs[0] - 12);
      if (!clearLeftText) g.putMax(x, y, lv);
      const mx = W - 1 - x;
      const clearRightText = mx <= spec.rightX + 5 && (y < spec.mktRowsY[2] + 12 || y > spec.codingY - 12);
      if (!clearRightText) g.putMax(mx, y, lv);
    }
  }

  // 3. Hero clock datum anchor (clock glow itself is a Veil-matched tight stroke-hugging post() bloom, no oval!)
  if (opts.hasClock) {
    g.addAnchorNode(lx, spec.clockY, 12, ANCHOR_HALO_PEAK);
  }

  // 4. Focal meeting datum anchor (meeting row glow is a Veil+1 tight stroke-hugging post() bloom, no flat pill!)
  if (opts.hasMeeting) {
    g.addAnchorNode(rx, spec.mtgY, 12, ANCHOR_HALO_PEAK);
  }

  // 5. Quiet datum anchor nodes for markets, messages, and coding alerts (Bayer-dithered tight halos <= L4 -> L1)
  if (opts.hasMkt) g.addAnchorNode(rx, spec.mktOpenY, 11, 3.0);
  if (opts.hasMsgs) {
    g.addAnchorNode(lx, spec.msgsY, 10, 2.6);
    g.addAnchorNode(lx, spec.msgsY + spec.msgsPitch, 8, 2.0);
  }
  if (opts.hasCoding) {
    g.addAnchorNode(rx, spec.codingY, opts.hasWaiting ? 13 : 10, opts.hasWaiting ? ANCHOR_HALO_PEAK : 2.6);
    g.addAnchorNode(rx, spec.codingY + spec.codingPitch, 9, 2.2);
  }

  // 6. Bottom whisper dotted horizon rail + tight Bayer-dithered Veil+1 orb halo + 3 fading phosphor droplets
  if (opts.hasRail) {
    const ry = 275;
    for (let x = 166; x <= 410; x += 5) {
      const rel = (x - orbX) * orbTrailDir;
      if (Math.abs(x - orbX) <= 7 || (rel > 0 && rel <= 30)) continue;
      const edge = Math.min(clamp((x - 166) / 34, 0, 1), clamp((410 - x) / 34, 0, 1));
      const lv = Math.max(1, Math.round(edge * 4.5));
      g.putMax(x, ry, lv);
    }
    // Tight Bayer-dithered radial halo around the raindrop orb (L4 at 1-2 px outside core -> L1 by 6-8 px -> 0)
    const reach = Math.ceil(ORB_GLOW_CORE_R + ORB_GLOW_FALLOFF);
    const gx0 = Math.max(0, Math.floor(orbX - reach));
    const gx1 = Math.min(W - 1, Math.ceil(orbX + reach));
    const gy0 = Math.max(200, Math.floor(ry - reach));
    const gy1 = Math.min(H - 1, Math.ceil(ry + reach));
    for (let y = gy0; y <= gy1; y++) {
      for (let x = gx0; x <= gx1; x++) {
        const v = orbGlowLevel(x, y, orbX, ry);
        if (v > 0.12) g.putMax(x, y, v, true);
      }
    }
    const dropRows: [number, number, number][] = [
      [-5, 0, 11],
      [-4, 0, 14],
      [-3, 1, 14],
      [-2, 2, 15],
      [-1, 2, 15],
      [0, 3, 15],
      [1, 3, 15],
      [2, 2, 14],
      [3, 1, 12],
    ];
    for (const [dy, hw, lv] of dropRows) {
      for (let dx = -hw; dx <= hw; dx++) {
        const edgeFade = Math.abs(dx) === hw && hw >= 2 ? lv - 3 : lv;
        g.putMax(orbX + dx, ry + dy, edgeFade);
      }
    }
    const trail: [number, number][] = [[10, 11], [18, 7], [26, 4]];
    for (const [offset, lv] of trail) {
      const tx = orbX + orbTrailDir * offset;
      if (tx >= 170 && tx <= 406) {
        g.addSoftEllipse(tx, ry, 4.0, 3.5, Math.min(2.2, lv * 0.2));
        g.putMax(tx, ry, lv);
        g.putMax(tx + 1, ry, lv);
        g.putMax(tx, ry - 1, Math.max(2, Math.round(lv * 0.85)));
        g.putMax(tx + 1, ry - 1, Math.max(2, Math.round(lv * 0.85)));
      }
    }
  }

  g.flush(ctx, ink, design);
}

// Draw a crisp 3-row dot-matrix progress bar sized per layout spec.
function drawDotMatrixBar(
  ctx: HudContext,
  ink: (level: number) => string,
  spec: LayoutSpec,
  x0: number,
  yCenter: number,
  ratio: number | null,
  litLevel: number,
) {
  const { barCols: cols, barPitchX: px, barPitchY: py, barDotW: dw, barDotH: dh } = spec;
  const rows = 3;
  const totalH = (rows - 1) * py + dh;
  const top = Math.round(yCenter - totalH / 2);
  const litCols = ratio === null ? 0 : clamp(Math.round(clamp(ratio, 0, 1) * cols), 0, cols);
  const dimLevel = ratio === null ? 1 : 2;
  for (let c = 0; c < cols; c++) {
    const lv = c < litCols ? litLevel : dimLevel;
    ctx.fillStyle = ink(lv);
    const x = x0 + c * px;
    for (let r = 0; r < rows; r++) {
      ctx.fillRect(x, top + r * py, dw, dh);
    }
  }
}

// Crisp pixel waiting diamond (5x5) and finished checkmark (6x5) for coding notifications.
function drawCodingMark(ctx: HudContext, ink: (level: number) => string, kind: 'waiting' | 'done', cx: number, cy: number, level: number) {
  ctx.fillStyle = ink(level);
  const x = Math.round(cx), y = Math.round(cy);
  if (kind === 'waiting') {
    ctx.fillRect(x, y - 2, 1, 5);
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillRect(x - 2, y, 5, 1);
  } else {
    ctx.fillRect(x - 2, y, 1, 1);
    ctx.fillRect(x - 1, y + 1, 1, 1);
    ctx.fillRect(x, y + 2, 1, 1);
    ctx.fillRect(x + 1, y + 1, 1, 1);
    ctx.fillRect(x + 2, y, 1, 1);
    ctx.fillRect(x + 3, y - 1, 1, 1);
  }
}

function fieldRatio(slot: HudSlot, f: ResolvedSlot, hud: HudRenderer): number | null {
  if (f.value === null || !Number.isFinite(f.value)) return null;
  const def = hud.FIELD[slot.field] as { range?: [number, number] } | undefined;
  const min = typeof slot.min === 'number' ? slot.min : def?.range?.[0] ?? 0;
  const max = typeof slot.max === 'number' ? slot.max : def?.range?.[1] ?? 100;
  if (max === min) return 0;
  return clamp((f.value - min) / (max - min), 0, 1);
}

type ListRow = { mark?: 'waiting' | 'done'; head: string; body: string };
function resolveListRows(field: string, data: HudData): ListRow[] {
  if (field === 'feed.messages') {
    const feed = (data.feed as { from?: string; text?: string }[] | undefined) ?? [];
    return feed.map(m => ({ head: m.from ? `${m.from}:` : '', body: m.text ?? '' }));
  }
  if (field === 'feed.coding') {
    const coding = (data.coding as { state?: string; ws?: string; text?: string }[] | undefined) ?? [];
    return coding.map(c => ({
      mark: c.state === 'waiting' ? 'waiting' : 'done',
      head: c.ws ? `${c.ws}:` : '',
      body: c.text ?? (c.state === 'waiting' ? 'Waiting' : 'Done'),
    }));
  }
  if (field === 'feed.agenda') {
    const meetings = (data.meetings as { title?: string; inMin?: number }[] | undefined) ?? [];
    return meetings.map(m => {
      const mins = typeof m.inMin === 'number' ? m.inMin : 0;
      const head = mins <= 0 ? 'NOW' : mins < 60 ? `${mins}M` : `${Math.floor(mins / 60)}H${String(mins % 60).padStart(2, '0')}`;
      return { head, body: m.title ?? '' };
    });
  }
  return [];
}

function fmtSignedPct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function railPositions(modules: string[], spec: LayoutSpec): number[] {
  const n = modules.length;
  if (!n) return [];
  if (n === 1) return [W / 2];
  const span = Math.min(spec.railSpan, (n - 1) * spec.railStep);
  const start = W / 2 - span / 2;
  return modules.map((_, i) => Math.round(start + (span * i) / (n - 1)));
}

// Main Track 2 Rain Archive renderer implementing HudStyle#draw.
export function drawRainArchive(ctx: HudContext, frame: HudStyleFrame): HudReport {
  const { design, data, hud, ink } = frame;
  const spec = LAYOUT;
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const byId = new Map(design.slots.filter(s => s.show).map(s => [s.id, s]));
  const pxFont = hud.FONTS.scientifica ? parsePixel(hud.FONTS.scientifica) : null;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const modules = frame.rail.modules.filter(Boolean);
  const ball = modules.length ? clamp(Math.round(frame.rail.ball), 0, modules.length - 1) : 0;
  const active = modules.length ? clamp(Math.round(frame.rail.module), 0, modules.length - 1) : 0;
  const xs = railPositions(modules, spec);
  const orbX = xs[ball] ?? W / 2;
  const orbTrailDir: 1 | -1 = ball >= modules.length - 1 && modules.length > 1 ? -1 : 1;

  const codingSlot = byId.get('coding');
  const codingRows = codingSlot ? resolveListRows(codingSlot.field, data) : [];
  const hasWaiting = codingRows.some(r => r.mark === 'waiting');

  // 1. Atmospheric layer (datum threads, outer micro-dot rain veil, localized focal bloom, whisper rail + raindrop orb)
  paintAtmosphere(ctx, ink, design, spec, orbX, orbTrailDir, {
    hasClock: byId.has('time'),
    hasMeeting: byId.has('mtg_title') || byId.has('mtg_in'),
    hasMkt: byId.has('mkt') || byId.has('idx1') || byId.has('idx2') || byId.has('tkr1'),
    hasMsgs: byId.has('msgs'),
    hasCoding: !!codingSlot,
    hasWaiting,
    hasRail: byId.has('modules') && modules.length > 0,
  });

  const rec = (s: HudSlot, x0: number, y0: number, x1: number, y1: number) => {
    report.slots.push({ id: s.id, kind: s.kind, box: [x0, y0, x1, y1] });
  };
  const showVal = (s: HudSlot) => frame.resolve(s);

  // 2. Upper-left: hero time, date, combined crisp weather/sub-readout line
  const timeSlot = byId.get('time');
  if (timeSlot) {
    const f = showVal(timeSlot);
    const label = timeSlot.field === 'time.clock' ? f.text : (f.full || f.text);
    const cap = timeSlot.field === 'time.clock' ? spec.clockCap : spec.clockAltCap;
    const w = drawMixedText(ctx, hud, ink, report, pxFont, timeSlot.id, label, spec.textLeft, spec.clockY, cap, 140, 'left', timeSlot.brightness, 'blexmono', 400);
    rec(timeSlot, spec.textLeft, Math.round(spec.clockY - cap / 2), spec.textLeft + Math.max(36, w), Math.round(spec.clockY + cap / 2));
  }
  const dateSlot = byId.get('date');
  if (dateSlot) {
    const f = showVal(dateSlot);
    const txt = (dateSlot.field === 'date' ? f.text : f.full || f.text).toUpperCase();
    const w = drawMixedText(ctx, hud, ink, report, pxFont, dateSlot.id, txt, spec.textLeft, spec.dateY, spec.dateCap, 140, 'left', dateSlot.brightness, 'blexmono', 400);
    rec(dateSlot, spec.textLeft, spec.dateY - 5, spec.textLeft + Math.max(24, w), spec.dateY + 5);
  }
  const wxSlots = [byId.get('wx_temp'), byId.get('wx_cond'), byId.get('wx_hum')].filter((s): s is HudSlot => !!s);
  if (wxSlots.length) {
    let pen = spec.textLeft;
    for (let i = 0; i < wxSlots.length; i++) {
      const s = wxSlots[i];
      if (i > 0 && pen + 10 < spec.wxMaxRight) {
        drawMixedText(ctx, hud, ink, report, pxFont, s.id, '\u00b7', pen + 2, spec.wxY, spec.wxCap, 10, 'left', Math.max(1, s.brightness - 4), 'blexmono', 400);
        pen += 8;
      }
      const f = showVal(s);
      const val = f.type === 'pct' ? (f.full || f.text) : f.text;
      const txt = (s.field.startsWith('weather.') ? (val || '--') : (f.full || f.text || '--')).toUpperCase();
      const w = drawMixedText(ctx, hud, ink, report, pxFont, s.id, txt, pen, spec.wxY, spec.wxCap, Math.max(12, spec.wxMaxRight - pen), 'left', s.brightness, 'blexmono', 400);
      rec(s, pen, spec.wxY - 4, pen + Math.max(12, w), spec.wxY + 5);
      pen += w;
    }
  }

  // 3. Upper-right: focal meeting fog-ribbon + markets cluster
  const { rightX } = spec;
  const mtgTitle = byId.get('mtg_title');
  const mtgIn = byId.get('mtg_in');
  if (mtgTitle || mtgIn) {
    let inW = 0;
    if (mtgIn) {
      const fi = showVal(mtgIn);
      const inTxt = (fi.value === null && fi.text === '--') ? '--' : (mtgIn.field === 'meeting.in' ? fi.text : fi.full || fi.text).toUpperCase();
      inW = drawMixedText(ctx, hud, ink, report, pxFont, mtgIn.id, inTxt, rightX, spec.mtgY, spec.mtgCap, 48, 'right', mtgIn.brightness, 'blexmono', 400);
      rec(mtgIn, rightX - Math.max(14, inW), spec.mtgY - 5, rightX, spec.mtgY + 5);
    }
    if (mtgTitle) {
      const ft = showVal(mtgTitle);
      const titleTxt = (ft.text && ft.text !== '--' ? ft.text : '--').toUpperCase();
      const sepGap = mtgIn ? inW + 10 : 0;
      if (mtgIn) {
        drawMixedText(ctx, hud, ink, report, pxFont, mtgTitle.id, '\u00b7', rightX - inW - 5, spec.mtgY, spec.mtgCap, 8, 'center', Math.max(2, mtgTitle.brightness - 4), 'blexmono', 400);
      }
      const avail = Math.max(40, spec.mtgMaxW - sepGap);
      const tw = drawMixedText(ctx, hud, ink, report, pxFont, mtgTitle.id, titleTxt, rightX - sepGap, spec.mtgY, spec.mtgCap, avail, 'right', mtgTitle.brightness, 'blexmono', 400);
      rec(mtgTitle, rightX - sepGap - Math.max(18, tw), spec.mtgY - 5, rightX - sepGap, spec.mtgY + 5);
    }
  }

  const mktOpen = byId.get('mkt');
  if (mktOpen) {
    const f = showVal(mktOpen);
    const txt = `${f.short} ${f.text}`.trim().toUpperCase();
    const w = drawMixedText(ctx, hud, ink, report, pxFont, mktOpen.id, txt, rightX, spec.mktOpenY, spec.mktOpenCap, 140, 'right', mktOpen.brightness, 'blexmono', 400);
    rec(mktOpen, rightX - Math.max(26, w), spec.mktOpenY - 5, rightX, spec.mktOpenY + 5);
  }

  const mktIds = ['idx1', 'idx2', 'tkr1'] as const;
  for (let i = 0; i < mktIds.length; i++) {
    const s = byId.get(mktIds[i]);
    if (!s) continue;
    const y = spec.mktRowsY[i];
    const f = showVal(s);
    let valTxt = f.text;
    if (s.field === 'ticker.price' && f.value !== null) {
      const tickers = data.tickers as Record<string, { price?: number; chg?: number }> | undefined;
      const tk = tickers?.[s.params.ticker];
      const pTxt = f.value >= 100 ? f.value.toFixed(1) : f.value.toFixed(2);
      valTxt = typeof tk?.chg === 'number' && Number.isFinite(tk.chg) ? `${pTxt} ${fmtSignedPct(tk.chg)}` : pTxt;
    } else if (s.field === 'index.move' && f.value !== null) {
      valTxt = fmtSignedPct(f.value);
    }
    const valW = drawMixedText(ctx, hud, ink, report, pxFont, s.id, valTxt, rightX, y, spec.mktRowCap, 98, 'right', s.brightness, 'blexmono', 400);
    const lbl = (f.short || '').toUpperCase();
    const lblMax = Math.max(18, 140 - valW - 4);
    const lblW = drawMixedText(ctx, hud, ink, report, pxFont, s.id, lbl, rightX - valW - 4, y, spec.mktRowCap, lblMax, 'right', Math.max(2, s.brightness - 2), 'blexmono', 400);
    rec(s, rightX - valW - 4 - lblW, y - 4, rightX, y + 4);
  }

  // 4. Lower-left: 5 dot-matrix usage bars (any numeric complication works seamlessly)
  const barIds = ['u1', 'u2', 'u3', 'u4', 'u5'] as const;
  for (let i = 0; i < barIds.length; i++) {
    const s = byId.get(barIds[i]);
    if (!s) continue;
    const y = spec.barYs[i];
    const f = showVal(s);
    const ratio = fieldRatio(s, f, hud);
    const warn = f.value !== null && /^(claude|codex|cursor|agy)\./.test(s.field) && f.value >= 80;
    const lbl = (USAGE_SHORT[s.field] ?? f.short ?? '').toUpperCase();
    const lv = warn ? 15 : s.brightness;
    const valTxt = f.type === 'pct' ? (f.full || f.text) : f.text;
    drawMixedText(ctx, hud, ink, report, pxFont, s.id, lbl, spec.textLeft, y, spec.barCap, spec.barX - spec.textLeft - 3, 'left', Math.max(2, lv - 2), 'blexmono', 400);
    drawDotMatrixBar(ctx, ink, spec, spec.barX, y, ratio, lv);
    drawMixedText(ctx, hud, ink, report, pxFont, s.id, valTxt, spec.barValX, y, spec.barCap, 36, 'right', lv, 'blexmono', 400);
    rec(s, spec.textLeft, y - 4, spec.barValX, y + 4);
  }

  // 5. Bottom-left: borderless 3-line rolling Messages (smooth 4.5 px cap Blex Mono + bundled CJK pixel fallback)
  const msgsSlot = byId.get('msgs');
  if (msgsSlot) {
    const lines = Math.max(1, Math.min(4, Number(msgsSlot.lines ?? 3)));
    const rows = resolveListRows(msgsSlot.field, data).slice(0, lines);
    if (!rows.length) {
      drawMixedText(ctx, hud, ink, report, pxFont, msgsSlot.id, '--', spec.textLeft, spec.msgsY, spec.msgsCap, spec.msgsMaxRight - spec.textLeft, 'left', Math.max(2, msgsSlot.brightness - 7), 'blexmono', 400);
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = spec.msgsY + i * spec.msgsPitch;
        const row = rows[i];
        let x = spec.textLeft;
        if (row.mark) {
          drawCodingMark(ctx, ink, row.mark, x + 2, y, row.mark === 'waiting' ? 15 : Math.max(3, msgsSlot.brightness - 3));
          x += 9;
        }
        if (row.head) {
          const hw = drawMixedText(ctx, hud, ink, report, pxFont, msgsSlot.id, row.head, x, y, spec.msgsCap, Math.max(20, (spec.msgsMaxRight - x) * 0.48), 'left', msgsSlot.brightness, 'blexmono', 400);
          x += hw + 3;
        }
        if (row.body && x < spec.msgsMaxRight - 8) {
          drawMixedText(ctx, hud, ink, report, pxFont, msgsSlot.id, row.body, x, y, spec.msgsCap, spec.msgsMaxRight - x, 'left', Math.max(2, msgsSlot.brightness - 3), 'blexmono', 400);
        }
      }
    }
    rec(msgsSlot, spec.textLeft, spec.msgsY - 5, spec.msgsMaxRight, spec.msgsY + (lines - 1) * spec.msgsPitch + 5);
  }

  // 6. Bottom-right: borderless 2-line Coding notifications (crisp pixel diamond/check + smooth 4.5 px Blex Mono / CJK)
  if (codingSlot) {
    const lines = Math.max(1, Math.min(3, Number(codingSlot.lines ?? 2)));
    const rows = codingRows.slice(0, lines);
    if (!rows.length) {
      drawMixedText(ctx, hud, ink, report, pxFont, codingSlot.id, '--', rightX, spec.codingY, spec.codingCap, rightX - spec.codingMinLeft, 'right', Math.max(2, codingSlot.brightness - 7), 'blexmono', 400);
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = spec.codingY + i * spec.codingPitch;
        const row = rows[i];
        let lineTxt = row.head ? `${row.head} ${row.body}`.trim() : row.body;
        const markGap = row.mark ? 12 : 0;
        const avail = rightX - spec.codingMinLeft - markGap;
        // Keep the action text readable when a workspace name alone would fill the whole line.
        if (row.head && row.body && measureMixed(lineTxt, spec.codingCap, 'blexmono', hud, pxFont) > avail + 0.5) {
          const headMax = Math.max(24, Math.floor(avail * 0.44));
          const fitHead = clipMixed(row.head.replace(/:$/, ''), headMax - 4, spec.codingCap, 'blexmono', hud, pxFont).text;
          lineTxt = `${fitHead}: ${row.body}`;
        }
        const lv = row.mark === 'waiting' ? codingSlot.brightness : Math.max(2, codingSlot.brightness - 3);
        const tw = drawMixedText(ctx, hud, ink, report, pxFont, codingSlot.id, lineTxt, rightX, y, spec.codingCap, avail, 'right', lv, 'blexmono', 400);
        if (row.mark) {
          drawCodingMark(ctx, ink, row.mark, rightX - tw - (row.mark === 'done' ? 8 : 7), y, row.mark === 'waiting' ? 15 : Math.max(3, codingSlot.brightness - 3));
        }
      }
    }
    rec(codingSlot, spec.codingMinLeft, spec.codingY - 5, rightX, spec.codingY + (lines - 1) * spec.codingPitch + 5);
  }

  // 7. Bottom-centre: module whisper rail labels above the dotted line and glowing raindrop orb
  const modSlot = byId.get('modules');
  if (modSlot) {
    for (let i = 0; i < modules.length; i++) {
      const isBall = i === ball;
      const isActive = i === active;
      const lv = isBall ? 15 : isActive ? 10 : 7;
      drawMixedText(ctx, hud, ink, report, pxFont, modSlot.id, modules[i], xs[i], spec.railY, spec.railCap, spec.railStep, 'center', lv, 'robotomono', isBall ? 600 : 400);
    }
    rec(modSlot, Math.max(166, (xs[0] ?? 208) - 16), spec.railY - 6, Math.min(410, (xs[xs.length - 1] ?? 368) + 16), 282);
  }

  // Geometry validation matching Track 1 warnings (canvas bounds + keep-clear guard)
  const kc = design.global.keepClear;
  const kx0 = W / 2 - kc.w / 2, kx1 = W / 2 + kc.w / 2;
  const ky0 = H / 2 - kc.h / 2, ky1 = H / 2 + kc.h / 2;
  for (const t of report.texts) {
    if (t.x0 < 0 || t.y0 < 0 || t.x1 > W || t.y1 > H) report.warnings.push(`${t.slot}: off canvas (${t.text})`);
  }
  for (const s of report.slots) {
    const [x0, y0, x1, y1] = s.box;
    if (x0 < kx1 && x1 > kx0 && y0 < ky1 && y1 > ky0) report.warnings.push(`${s.id}: enters keep-clear box`);
  }

  return report;
}

// Post-pass: tight stroke-hugging blooms matching Veil Meridian's clock bloom (r=3, peak <= L3 at 1-2 px,
// L1 at 3-5 px) for the clock, and Veil+1 (Bayer-dithered, peak <= L4 at 1-2 px, L1 by 6-8 px, zero flat
// ovals or stepped rings) for the upper-right focal meeting row and bottom selected module label.
function parseHexInk(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x4dff7a;
  return [n >> 16, (n >> 8) & 255, n & 255];
}

function postRainArchive(rgba: Uint8ClampedArray, w: number, h: number, frame: HudStyleFrame): void {
  const ink = parseHexInk(frame.design.global.ink);
  const ch = ink[1] >= ink[0] && ink[1] >= ink[2] ? 1 : ink[0] >= ink[2] ? 0 : 2;
  const full = Math.max(1, ink[ch]);
  const kc = frame.design.global.keepClear ?? { w: 180, h: 110 };
  const kcX0 = Math.floor(w / 2 - kc.w / 2), kcX1 = Math.ceil(w / 2 + kc.w / 2);
  const kcY0 = Math.floor(h / 2 - kc.h / 2), kcY1 = Math.ceil(h / 2 + kc.h / 2);

  const bloomRect = (x0: number, y0: number, x1: number, y1: number, r: number, gain: number, capV: number, dither = false) => {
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
      for (let xx = 0; xx < bw; xx++) {
        src[yy * bw + xx] = rgba[((ay0 + yy) * w + (ax0 + xx)) * 4 + ch] / full;
      }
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
        const rawLv = Math.min(capV, (sum / span) * gain) * 15;
        const gx = ax0 + xx, gy = ay0 + yy;
        const dLv = dither ? (rawLv <= 0.12 ? 0 : rawLv + bayerOffset(gx, gy) * 0.42) : rawLv;
        if (dLv < 0.5) continue;
        if (gx >= kcX0 && gx < kcX1 && gy >= kcY0 && gy < kcY1) continue;
        const v = Math.min(capV, dLv / 15);
        const i = gy * w + gx;
        if (v > rgba[i * 4 + ch] / full) {
          rgba[i * 4] = Math.round(ink[0] * v);
          rgba[i * 4 + 1] = Math.round(ink[1] * v);
          rgba[i * 4 + 2] = Math.round(ink[2] * v);
          rgba[i * 4 + 3] = 255;
        }
      }
    }
  };

  // 1. Clock: exact Veil Meridian tight stroke bloom (r=3, gain=0.36, cap=0.22 -> peak <= L3 at 1-2 px, L1 at 3-5 px).
  const timeSlot = frame.design.slots.find(s => s.show && s.id === 'time');
  if (timeSlot) {
    bloomRect(
      LAYOUT.textLeft - 5,
      LAYOUT.clockY - LAYOUT.clockCap / 2 - 5,
      LAYOUT.textLeft + 106,
      LAYOUT.clockY + LAYOUT.clockCap / 2 + 2,
      CLOCK_BLOOM_RADIUS,
      CLOCK_BLOOM_GAIN,
      CLOCK_BLOOM_CAP,
      false,
    );
  }

  // 2. Upper-right focal meeting row: tight Bayer-dithered Veil+1 stroke bloom (no flat pill).
  const hasMeeting = frame.design.slots.some(s => s.show && (s.id === 'mtg_title' || s.id === 'mtg_in'));
  if (hasMeeting) {
    bloomRect(
      LAYOUT.mtgRibbonX0,
      LAYOUT.mtgY - 9,
      LAYOUT.rightX + 4,
      LAYOUT.mtgY + 9,
      ACCENT_BLOOM_RADIUS,
      ACCENT_BLOOM_GAIN,
      ACCENT_BLOOM_CAP,
      true,
    );
  }

  // 3. Bottom selected-module label: tight Bayer-dithered Veil+1 stroke bloom matching the orb halo below it.
  const modSlot = frame.design.slots.find(s => s.show && s.id === 'modules');
  const modules = frame.rail.modules.filter(Boolean);
  if (modSlot && modules.length) {
    const ball = clamp(Math.round(frame.rail.ball), 0, modules.length - 1);
    const xs = railPositions(modules, LAYOUT);
    const bx = xs[ball] ?? W / 2;
    bloomRect(
      bx - 18,
      LAYOUT.railY - 8,
      bx + 18,
      LAYOUT.railY + 7,
      ACCENT_BLOOM_RADIUS,
      ACCENT_BLOOM_GAIN,
      ACCENT_BLOOM_CAP,
      true,
    );
  }
}

export function rainArchive(_hud?: HudRenderer): HudStyle {
  return {
    id: 'rain-archive',
    name: 'Rain Archive',
    track: 2,
    design: RAIN_ARCHIVE_DESIGN,
    resetLabel: 'Rain Archive',
    draw: drawRainArchive,
    post: postRainArchive,
  };
}
