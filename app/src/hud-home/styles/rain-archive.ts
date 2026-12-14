// Track 2 Direction 05 — Archival Index (formerly Rain Archive; 2026-12-11, docs/hud-home/track-2.md):
// Borderless archival monospace HUD on clear glass (background dot matrix removed): broken 1 px L1 vertical
// archival margin hairlines strictly beside the data blocks (wide open middle sightline), small crisp 3 px
// section index ticks (L2-L3), whisper L1 outer corner L-marks, compact 9.75 px clock tucked neatly above date
// and weather, ZERO glow/bloom/halo passes anywhere (crisp G2 elements only), 3x15 dot-matrix usage bars, crisp
// smooth Blex Mono feeds (4.5 px cap height anti-aliased into 16 levels, with bundled CJK pixel fallback), and
// an archival index module rail (faint L1 vertical slot ticks, underline, and "— 01 —"..06 counter under the
// selected module; no orb or trail dots).
//
// Concept-art proportions with all small text sized by cap height in smooth Blex Mono / Roboto Mono
// (4.5 px feeds/meters/market rows/index counter, 5.0 px weather/rail, 5.5 px date/meeting, 6.0 px exchange,
// 9.75 px clock), delicate 2x1 micro-dot bars, and ~97.1% clear glass (100% clear 180x110 centre).
//
// Pure: no DOM, clock, or network. Every slot is a standard HudSlot from the same complication catalogue so
// Settings > HUD home can swap any field or parameter on the phone.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import { emptyListText } from '../hud-data';
import type { HudStyle, HudStyleFrame, HudTextSize, ResolvedSlot } from './types';

const W = 576;
const H = 288;

// Default Archival Index design (version 2; style id kept as 'rain-archive' so saved choices keep working):
// 19 standard editable slots arranged along the left, right, and bottom perimeter with a wide 100%-clear centre window (keepClear 180x110).
export const RAIN_ARCHIVE_DESIGN: HudDesign = {
  version: 2,
  name: 'Archival Index',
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
    glow: false,       // Zero glow/bloom/halo anywhere on Archival Index — crisp elements only on 16-level G2.
    glowSize: 0,
    safe: 4,
    keepClear: { w: 180, h: 110 },
  },
  slots: [
    // Upper-left cluster: compact glow-free clock, date, weather strip
    { id: 'time', kind: 'readout', field: 'time.clock', params: {}, group: 'upperLeft:clock', x: 78, y: 28, w: 68, scale: 1.2, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
    { id: 'date', kind: 'readout', field: 'date', params: {}, group: 'upperLeft:clock', x: 96, y: 41, w: 120, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'plain', show: true, label: false },
    { id: 'wx_temp', kind: 'readout', field: 'weather.temp', params: {}, group: 'upperLeft:clock', x: 60, y: 51, w: 42, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },
    { id: 'wx_cond', kind: 'readout', field: 'weather.cond', params: {}, group: 'upperLeft:clock', x: 108, y: 51, w: 50, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },
    { id: 'wx_hum', kind: 'readout', field: 'weather.humidity', params: {}, group: 'upperLeft:clock', x: 156, y: 51, w: 42, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 11, style: 'plain', show: true, label: false },

    // Upper-right cluster: meeting ribbon + markets glance (one continuous archival block)
    { id: 'mtg_title', kind: 'readout', field: 'meeting.title', params: {}, group: 'upperRight:block', x: 444, y: 30, w: 106, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'plain', show: true, label: false },
    { id: 'mtg_in', kind: 'readout', field: 'meeting.in', params: {}, group: 'upperRight:block', x: 516, y: 30, w: 36, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'plain', show: true, label: false },
    { id: 'mkt', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, group: 'upperRight:block', x: 492, y: 56, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'label-left', show: true, label: true },
    { id: 'idx1', kind: 'readout', field: 'index.move', params: { index: 'SPX' }, group: 'upperRight:block', x: 492, y: 74, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'label-left', show: true, label: true },
    { id: 'idx2', kind: 'readout', field: 'index.move', params: { index: 'NDX' }, group: 'upperRight:block', x: 492, y: 88, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'label-left', show: true, label: true },
    { id: 'tkr1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, group: 'upperRight:block', x: 492, y: 102, w: 144, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 12, style: 'label-left', show: true, label: true },

    // Middle-left cluster: 5 dot-matrix usage bars
    { id: 'u1', kind: 'bar', field: 'claude.5h', params: {}, group: 'middleLeft:bars', x: 116, y: 158, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u2', kind: 'bar', field: 'claude.week', params: {}, group: 'middleLeft:bars', x: 116, y: 171, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u3', kind: 'bar', field: 'codex.week', params: {}, group: 'middleLeft:bars', x: 116, y: 184, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u4', kind: 'bar', field: 'cursor.plan', params: {}, group: 'middleLeft:bars', x: 116, y: 197, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },
    { id: 'u5', kind: 'bar', field: 'agy.gemini.5h', params: {}, group: 'middleLeft:bars', x: 116, y: 210, w: 142, h: 8, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 13, style: 'cells', show: true },

    // Lower-left & lower-right borderless feeds
    { id: 'msgs', kind: 'list', field: 'feed.messages', params: {}, group: 'lowerLeft:list', x: 116, y: 252, w: 142, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: 'coding', brightness: 13, style: 'left', show: true, lines: 3, title: false },
    { id: 'coding', kind: 'list', field: 'feed.codingMessages', params: {}, group: 'lowerRight:list', x: 460, y: 252, w: 142, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: 'msgs', brightness: 14, style: 'right', show: true, lines: 2, title: false },

    // Module bar
    { id: 'modules', kind: 'modules', field: 'modules', params: {}, group: ':rail', x: 288, y: 266, w: 184, scale: 1, line: 0, font: 'robotomono', labelFont: 'robotomono', weight: 500, mirror: '', brightness: 15, style: 'tube', show: true },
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
  railY: number; railCap: number; railIdxCap: number; railSpan: number; railStep: number;
};

const LAYOUT: LayoutSpec = {
  lx: 38, rx: 538, textLeft: 46, rightX: 531,
  clockCap: 9.75, clockAltCap: 8.5, clockY: 28, clockBloom: [0, 0, 0, 0, 0],
  dateCap: 5.5, dateY: 41, wxCap: 5.0, wxY: 51, wxMaxRight: 184,
  mtgCap: 5.5, mtgY: 29, mtgRibbonX0: 394, mtgRibbonY0: 21, mtgRibbonY1: 37, mtgMaxW: 128,
  mktOpenCap: 6.0, mktOpenY: 50, mktRowCap: 4.5, mktRowsY: [61, 70, 79],
  barYs: [168, 178, 188, 198, 208], barCap: 4.5, barX: 70, barValX: 135,
  barCols: 15, barPitchX: 3, barPitchY: 2, barDotW: 2, barDotH: 1,
  msgsY: 236, msgsPitch: 11, msgsMaxRight: 188, msgsCap: 4.5,
  codingY: 242, codingPitch: 13, codingMinLeft: 392, codingCap: 4.5,
  railY: 262, railCap: 5.0, railIdxCap: 4.5, railSpan: 170, railStep: 34,
};

// Scaled typography for Large (+15%) and Larger (+30%): clock (9.75 px) and date (5.5 px) stay fixed;
// every bar, margin hairline, rail tick, and horizontal span stays at exact Normal LAYOUT geometry, while
// small text grows inside its fixed area and lists drop rows to fit.
function layoutFor(size: HudTextSize | undefined): LayoutSpec {
  if (!size || size === 'normal') return LAYOUT;
  const k = size === 'larger' ? 1.3 : 1.15;
  const isLarger = size === 'larger';
  return {
    ...LAYOUT,
    wxCap: +(LAYOUT.wxCap * k).toFixed(2),
    mtgCap: +(LAYOUT.mtgCap * k).toFixed(2),
    mktOpenCap: +(LAYOUT.mktOpenCap * k).toFixed(2),
    mktRowCap: +(LAYOUT.mktRowCap * k).toFixed(2),
    barCap: +(LAYOUT.barCap * k).toFixed(2),
    msgsPitch: isLarger ? 15 : 14,
    msgsCap: +(LAYOUT.msgsCap * k).toFixed(2),
    codingPitch: isLarger ? 13.5 : 13,
    codingCap: +(LAYOUT.codingCap * k).toFixed(2),
    railCap: +(LAYOUT.railCap * k).toFixed(2),
    railIdxCap: +(LAYOUT.railIdxCap * k).toFixed(2),
  };
}

export function archivalMessageRows(size: HudTextSize = 'normal') {
  const spec = layoutFor(size);
  const rows = size === 'normal' ? 3 : 2;
  const lastY = LAYOUT.msgsY + 2 * LAYOUT.msgsPitch;
  return {
    x: spec.textLeft, w: spec.msgsMaxRight - spec.textLeft,
    firstY: lastY - (rows - 1) * spec.msgsPitch, rowH: spec.msgsPitch, cap: spec.msgsCap, rows,
  };
}

// Exported calibration constants (all glow/bloom/halo and dot-matrix values are 0 — crisp elements only):
// - Clock: compact 9.75 px cap (50% of 19.5 px), zero glow.
// - Option D structure: dot matrix removed (SIDE_VEIL_PEAK = 0, DATUM_THREAD_PEAK = 0); broken 1 px L1 vertical
//   archival margin hairlines beside data blocks only (open middle), small 3 px L2-L3 section ticks, and L1 corner L-marks.
// - Module selector: archival index number (faint L1 slot ticks, crisp L15 1 px underline, and "— 01 —" counter; no orb or trail dots).
export const CLOCK_CAP_PX = LAYOUT.clockCap;
export const CLOCK_BLOOM_RADIUS = 0;
export const CLOCK_BLOOM_GAIN = 0;
export const CLOCK_BLOOM_CAP = 0;
export const ACCENT_BLOOM_RADIUS = 0;
export const ACCENT_BLOOM_GAIN = 0;
export const ACCENT_BLOOM_CAP = 0;
export const SIDE_VEIL_PEAK = 0;         // Background dot matrix removed completely
export const DATUM_THREAD_PEAK = 0;      // Full-height dotted datum threads removed
export const MARGIN_LINE_LEVEL = 1;      // Broken 1 px L1 archival margin hairlines beside data blocks only
export const CORNER_MARK_LEVEL = 1;      // Whisper 7x7 L1 optical corner L-marks
export const ANCHOR_HALO_PEAK = 0;
export const ANCHOR_HALO_RADIUS = 0;
export const ORB_GLOW_PEAK = 0;
export const ORB_GLOW_CORE_R = 0;
export const ORB_GLOW_FALLOFF = 0;
export const RAIL_SELECTOR = 'archival-index' as const;

// Exported zero-glow profiles (kept for test compatibility — always 0 everywhere).
export function orbGlowLevel(_x: number, _y: number, _orbX: number, _orbY: number): number {
  return 0;
}

export function anchorHaloLevel(_x: number, _y: number, _cx: number, _cy: number, _peak = ANCHOR_HALO_PEAK): number {
  return 0;
}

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
  boostInk = '',
): number {
  const s = raw.trim();
  if (!s || maxW <= 0) return 0;
  const weather = hud.fitWeatherSummary(s, maxW, text => measureMixed(text, cap, fontId, hud, pxFont));
  if (weather && weather.scale < 1) cap *= weather.scale;
  const fit = weather ? { text: weather.s, width: measureMixed(weather.s, cap, fontId, hud, pxFont), clipped: weather.clipped }
    : clipMixed(s, maxW, cap, fontId, hud, pxFont);
  const vf = hud.VFONTS[fontId];
  const em = vf ? cap * vf.upm / vf.cap : cap * 1.4;
  const x0 = align === 'center' ? x - fit.width / 2 : align === 'right' ? x - fit.width : x;
  const base = Math.round(yCenter + cap / 2);
  const solidInk = ink(level);
  ctx.fillStyle = solidInk;

  if (!hasNonAscii(fit.text) || !pxFont) {
    ctx.font = `${weight} ${em.toFixed(2)}px "${vf ? vf.family : 'monospace'}"`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fontKerning = 'none';
    ctx.fillText(fit.text, x0, base);
    if (boostInk) {
      ctx.fillStyle = boostInk;
      ctx.fillText(fit.text, x0, base);
      ctx.fillStyle = solidInk;
    }
  } else {
    const monoAdv = vf ? (vf.adv['30'] ?? vf.upm * 0.6) / vf.upm * em : cap * 0.65;
    let pen = Math.round(x0);
    let asciiBuf = '';
    let asciiStart = pen;
    const flushAscii = () => {
      if (!asciiBuf) return;
      ctx.fillStyle = solidInk;
      ctx.font = `${weight} ${em.toFixed(2)}px "${vf ? vf.family : 'monospace'}"`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fontKerning = 'none';
      ctx.fillText(asciiBuf, asciiStart, base);
      if (boostInk) {
        ctx.fillStyle = boostInk;
        ctx.fillText(asciiBuf, asciiStart, base);
        ctx.fillStyle = solidInk;
      }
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

// ---- Crisp Pixel Backdrop Buffer (exact 0..15 G2 integer levels, zero glow/halo/dither, run-length fillRect) ----
function createBackdropBuffer() {
  const buf = new Uint8Array(W * H);
  const putMax = (x: number, y: number, v: number) => {
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const lv = clamp(Math.round(v), 0, 15);
    const i = iy * W + ix;
    if (lv > buf[i]) buf[i] = lv;
  };
  const vLine = (x: number, y0: number, y1: number, lv: number) => {
    for (let y = y0; y <= y1; y++) putMax(x, y, lv);
  };
  const hTick = (x: number, y: number, dir: 1 | -1, lv: number) => {
    putMax(x, y, lv);
    putMax(x + dir, y, lv);
    putMax(x + dir * 2, y, Math.max(1, lv - 1));
  };
  const cornerMark = (cx: number, cy: number, dx: 1 | -1, dy: 1 | -1, len = 7, lv = CORNER_MARK_LEVEL) => {
    for (let i = 0; i <= len; i++) {
      putMax(cx + dx * i, cy, lv);
      putMax(cx, cy + dy * i, lv);
    }
  };
  const flush = (ctx: HudContext, ink: (level: number) => string, design: HudDesign) => {
    const kc = design.global.keepClear;
    const kx0 = Math.round(W / 2 - kc.w / 2), kx1 = Math.round(W / 2 + kc.w / 2);
    const ky0 = Math.round(H / 2 - kc.h / 2), ky1 = Math.round(H / 2 + kc.h / 2);
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) buf[y * W + x] = 0;

    for (let y = 0; y < H; y++) {
      let x = 0;
      while (x < W) {
        const lv = buf[y * W + x];
        if (lv === 0) { x++; continue; }
        let e = x + 1;
        while (e < W && buf[y * W + e] === lv) e++;
        ctx.fillStyle = ink(lv);
        ctx.fillRect(x, y, e - x, 1);
        x = e;
      }
    }
  };
  return { buf, putMax, vLine, hTick, cornerMark, flush };
}

function paintBackdrop(
  ctx: HudContext,
  ink: (level: number) => string,
  design: HudDesign,
  spec: LayoutSpec,
  opts: {
    hasClock: boolean; hasDate: boolean; hasWx: boolean;
    hasMeeting: boolean; hasMkt: boolean; hasBars: boolean;
    hasMsgs: boolean; hasCoding: boolean;
  },
) {
  const g = createBackdropBuffer();
  const { lx, rx } = spec;

  // 1. Whisper L1 optical corner L-marks (7 px arms at the four corners; frames the glass without boxing anything)
  g.cornerMark(10, 10, 1, 1);
  g.cornerMark(W - 11, 10, -1, 1);
  g.cornerMark(10, H - 11, 1, -1);
  g.cornerMark(W - 11, H - 11, -1, -1);

  // 2. Broken 1 px L1 vertical archival margin hairlines ONLY beside the data blocks (open middle sightline)
  //    plus small crisp 3 px horizontal section index ticks (L2-L3). Zero background dot matrix, zero glow.
  if (opts.hasClock || opts.hasDate || opts.hasWx) {
    const y0 = opts.hasClock ? 22 : opts.hasDate ? 37 : Math.round(spec.wxY - 4);
    const y1 = opts.hasWx ? Math.round(spec.wxY + 4) : opts.hasDate ? 45 : 34;
    g.vLine(lx, y0, y1, MARGIN_LINE_LEVEL);
    if (opts.hasClock) g.hTick(lx, spec.clockY, 1, 3);
  }
  if (opts.hasBars) {
    g.vLine(lx, spec.barYs[0] - 3, spec.barYs[4] + 3, MARGIN_LINE_LEVEL);
    g.hTick(lx, spec.barYs[0], 1, 2);
  }
  if (opts.hasMsgs) {
    g.vLine(lx, LAYOUT.msgsY - 4, LAYOUT.msgsY + LAYOUT.msgsPitch * 2 + 3, MARGIN_LINE_LEVEL);
    g.hTick(lx, LAYOUT.msgsY, 1, 2);
  }
  if (opts.hasMeeting || opts.hasMkt) {
    const y0 = opts.hasMeeting ? 25 : LAYOUT.mktOpenY - 4;
    const y1 = opts.hasMkt ? LAYOUT.mktRowsY[2] + 4 : 33;
    g.vLine(rx, y0, y1, MARGIN_LINE_LEVEL);
    if (opts.hasMeeting) g.hTick(rx, LAYOUT.mtgY, -1, 3);
    if (opts.hasMkt) g.hTick(rx, LAYOUT.mktOpenY, -1, 2);
  }
  if (opts.hasCoding) {
    g.vLine(rx, LAYOUT.codingY - 4, LAYOUT.codingY + LAYOUT.codingPitch + 4, MARGIN_LINE_LEVEL);
    g.hTick(rx, LAYOUT.codingY, -1, 3);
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
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = ((field === 'feed.messages' ? data.feed : data.codingFeed) as { from?: string; text?: string }[] | undefined) ?? [];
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
  const spec = layoutFor(frame.textSize);
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const byId = new Map(design.slots.filter(s => s.show).map(s => [s.id, s]));
  const pxFont = hud.FONTS.scientifica ? parsePixel(hud.FONTS.scientifica) : null;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const modules = frame.rail.modules.filter(Boolean);
  const ball = modules.length ? clamp(Math.round(frame.rail.ball), 0, modules.length - 1) : 0;
  const active = modules.length ? clamp(Math.round(frame.rail.module), 0, modules.length - 1) : 0;
  const xs = railPositions(modules, spec);

  const codingSlot = byId.get('coding');
  const codingRows = codingSlot ? resolveListRows(codingSlot.field, data) : [];

  // 1. Crisp Option D backdrop layer (L1 corner L-marks, broken L1 vertical margins + 3 px section ticks)
  paintBackdrop(ctx, ink, design, spec, {
    hasClock: byId.has('time'),
    hasDate: byId.has('date'),
    hasWx: byId.has('wx_temp') || byId.has('wx_cond') || byId.has('wx_hum'),
    hasMeeting: byId.has('mtg_title') || byId.has('mtg_in'),
    hasMkt: byId.has('mkt') || byId.has('idx1') || byId.has('idx2') || byId.has('tkr1'),
    hasBars: byId.has('u1') || byId.has('u2') || byId.has('u3') || byId.has('u4') || byId.has('u5'),
    hasMsgs: byId.has('msgs'),
    hasCoding: !!codingSlot,
  });

  const rec = (s: HudSlot, x0: number, y0: number, x1: number, y1: number) => {
    report.slots.push({ id: s.id, kind: s.kind, box: [x0, y0, x1, y1] });
  };
  const showVal = (s: HudSlot) => frame.resolve(s);
  const isScaled = spec !== LAYOUT;
  const scaledBoost = (lv: number, full = false) => {
    if (!isScaled || lv < 12) return '';
    const hex = /^#?([0-9a-f]{6})$/i.exec(design.global.ink || '');
    const n = hex ? parseInt(hex[1], 16) : 0x4dff7a;
    const k = clamp(Math.round(lv), 0, 15) / 15;
    return `rgba(${Math.round(((n >> 16) & 255) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)},${full ? 1 : 0.8})`;
  };
  const scaledLvl = (normalLvl: number, slotB: number) => (isScaled && slotB > 6 ? 15 : normalLvl);

  // 2. Upper-left: hero time, date, combined crisp weather/sub-readout line
  const timeSlot = byId.get('time');
  if (timeSlot) {
    const f = showVal(timeSlot);
    const label = timeSlot.field === 'time.clock' ? f.text : (f.full || f.text);
    const cap = timeSlot.field === 'time.clock' ? spec.clockCap : spec.clockAltCap;
    const lv = scaledLvl(timeSlot.brightness, timeSlot.brightness);
    const w = drawMixedText(ctx, hud, ink, report, pxFont, timeSlot.id, label, spec.textLeft, spec.clockY, cap, 140, 'left', lv, 'blexmono', 400, scaledBoost(lv));
    rec(timeSlot, spec.textLeft, Math.round(spec.clockY - cap / 2), spec.textLeft + Math.max(36, w), Math.round(spec.clockY + cap / 2));
  }
  const dateSlot = byId.get('date');
  if (dateSlot) {
    const f = showVal(dateSlot);
    const txt = (dateSlot.field === 'date' ? f.text : f.full || f.text).toUpperCase();
    const lv = scaledLvl(dateSlot.brightness, dateSlot.brightness);
    const w = drawMixedText(ctx, hud, ink, report, pxFont, dateSlot.id, txt, spec.textLeft, spec.dateY, spec.dateCap, 140, 'left', lv, 'blexmono', 400, scaledBoost(lv));
    rec(dateSlot, spec.textLeft, spec.dateY - 5, spec.textLeft + Math.max(24, w), spec.dateY + 5);
  }
  const wxSlots = [byId.get('wx_temp'), byId.get('wx_cond'), byId.get('wx_hum')].filter((s): s is HudSlot => !!s);
  if (wxSlots.length) {
    let pen = spec.textLeft;
    for (let i = 0; i < wxSlots.length; i++) {
      const s = wxSlots[i];
      if (i > 0 && pen + 10 < spec.wxMaxRight) {
        if (isScaled) {
          ctx.fillStyle = ink(scaledLvl(Math.max(1, s.brightness - 4), s.brightness));
          ctx.fillRect(Math.round(pen + 3), Math.round(spec.wxY - 1), 2, 2);
        } else {
          drawMixedText(ctx, hud, ink, report, pxFont, s.id, '\u00b7', pen + 2, spec.wxY, spec.wxCap, 10, 'left', Math.max(1, s.brightness - 4), 'blexmono', 400);
        }
        pen += 8;
      }
      const f = showVal(s);
      const val = f.type === 'pct' ? (f.full || f.text) : f.text;
      const txt = (s.field.startsWith('weather.') ? (val || '--') : (f.full || f.text || '--')).toUpperCase();
      const wxLvl = scaledLvl(s.brightness, s.brightness);
      const w = drawMixedText(ctx, hud, ink, report, pxFont, s.id, txt, pen, spec.wxY, spec.wxCap, Math.max(12, spec.wxMaxRight - pen), 'left', wxLvl, 'blexmono', 400, scaledBoost(wxLvl));
      rec(s, pen, spec.wxY - 4, pen + Math.max(12, w), spec.wxY + 5);
      pen += w;
    }
  }

  // 3. Upper-right: focal meeting row + markets cluster (zero glow)
  const { rightX } = spec;
  const mtgTitle = byId.get('mtg_title');
  const mtgIn = byId.get('mtg_in');
  if (mtgTitle || mtgIn) {
    let inW = 0;
    if (mtgIn) {
      const fi = showVal(mtgIn);
      const inTxt = (fi.value === null && fi.text === '--') ? '--' : (mtgIn.field === 'meeting.in' ? fi.text : fi.full || fi.text).toUpperCase();
      const lv = scaledLvl(mtgIn.brightness, mtgIn.brightness);
      inW = drawMixedText(ctx, hud, ink, report, pxFont, mtgIn.id, inTxt, rightX, spec.mtgY, spec.mtgCap, 48, 'right', lv, 'blexmono', 400, scaledBoost(lv));
      rec(mtgIn, rightX - Math.max(14, inW), spec.mtgY - 5, rightX, spec.mtgY + 5);
    }
    if (mtgTitle) {
      const ft = showVal(mtgTitle);
      const titleTxt = (ft.text && ft.text !== '--' ? ft.text : '--').toUpperCase();
      const sepGap = mtgIn ? inW + 10 : 0;
      if (mtgIn) {
        if (isScaled) {
          ctx.fillStyle = ink(scaledLvl(Math.max(2, mtgTitle.brightness - 4), mtgTitle.brightness));
          ctx.fillRect(Math.round(rightX - inW - 6), Math.round(spec.mtgY - 1), 2, 2);
        } else {
          drawMixedText(ctx, hud, ink, report, pxFont, mtgTitle.id, '\u00b7', rightX - inW - 5, spec.mtgY, spec.mtgCap, 8, 'center', Math.max(2, mtgTitle.brightness - 4), 'blexmono', 400);
        }
      }
      const avail = Math.max(40, spec.mtgMaxW - sepGap);
      const lv = scaledLvl(mtgTitle.brightness, mtgTitle.brightness);
      const tw = drawMixedText(ctx, hud, ink, report, pxFont, mtgTitle.id, titleTxt, rightX - sepGap, spec.mtgY, spec.mtgCap, avail, 'right', lv, 'blexmono', 400, scaledBoost(lv));
      rec(mtgTitle, rightX - sepGap - Math.max(18, tw), spec.mtgY - 5, rightX - sepGap, spec.mtgY + 5);
    }
  }

  const mktOpen = byId.get('mkt');
  if (mktOpen) {
    const f = showVal(mktOpen);
    const txt = `${f.short} ${f.text}`.trim().toUpperCase();
    const lv = scaledLvl(mktOpen.brightness, mktOpen.brightness);
    const w = drawMixedText(ctx, hud, ink, report, pxFont, mktOpen.id, txt, rightX, spec.mktOpenY, spec.mktOpenCap, 140, 'right', lv, 'blexmono', 400, scaledBoost(lv));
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
    const mktMaxW = 140;
    let lbl = (f.short || '').toUpperCase();
    if (isScaled && measureMixed(`${lbl} ${valTxt}`, spec.mktRowCap, 'blexmono', hud, pxFont) > mktMaxW) {
      if (lbl.includes(' ')) lbl = lbl.split(' ')[0];
      if (valTxt.endsWith('%') && measureMixed(`${lbl} ${valTxt}`, spec.mktRowCap, 'blexmono', hud, pxFont) > mktMaxW) {
        valTxt = valTxt.slice(0, -1);
      }
    }
    const valLvl = scaledLvl(s.brightness, s.brightness);
    const valW = drawMixedText(ctx, hud, ink, report, pxFont, s.id, valTxt, rightX, y, spec.mktRowCap, 98, 'right', valLvl, 'blexmono', 400, scaledBoost(valLvl));
    const lblMax = Math.max(18, mktMaxW - valW - 4);
    const lblLvl = scaledLvl(Math.max(2, s.brightness - 2), s.brightness);
    const lblW = drawMixedText(ctx, hud, ink, report, pxFont, s.id, lbl, rightX - valW - 4, y, spec.mktRowCap, lblMax, 'right', lblLvl, 'blexmono', 400, scaledBoost(lblLvl));
    rec(s, rightX - valW - 4 - lblW, y - 4, rightX, y + 4);
  }

  // 4. Lower-left: 5 dot-matrix usage bars (any numeric complication works seamlessly)
  const barIds = ['u1', 'u2', 'u3', 'u4', 'u5'] as const;
  const barRightEdge = spec.barX + (spec.barCols - 1) * spec.barPitchX + spec.barDotW;
  for (let i = 0; i < barIds.length; i++) {
    const s = byId.get(barIds[i]);
    if (!s) continue;
    const y = spec.barYs[i];
    const f = showVal(s);
    const ratio = fieldRatio(s, f, hud);
    const usage = hud.FIELD[s.field]?.group === 'LLM usage';
    const warn = f.value !== null && usage && f.value >= 80;
    let lbl = f.short.toUpperCase();
    const lv = warn ? 15 : s.brightness;
    let valTxt = f.type === 'pct' ? (f.full || f.text) : f.text;
    const barLblMax = spec.barX - spec.textLeft - 3;
    if ((usage || isScaled) && measureMixed(lbl, spec.barCap, 'blexmono', hud, pxFont) > barLblMax) {
      lbl = lbl.replace(/\s+/g, '');
    }
    const labelWidth = measureMixed(lbl, spec.barCap, 'blexmono', hud, pxFont);
    const labelCap = usage && labelWidth > barLblMax ? spec.barCap * (barLblMax - 0.25) / labelWidth : spec.barCap;
    const barValMax = isScaled ? Math.max(16, spec.barValX - barRightEdge - 2) : 42;
    if (isScaled && valTxt.endsWith('%') && measureMixed(valTxt, spec.barCap, 'blexmono', hud, pxFont) > barValMax) {
      valTxt = valTxt.slice(0, -1);
    }
    const barLblLvl = scaledLvl(Math.max(2, lv - 2), lv);
    const barValLvl = scaledLvl(lv, lv);
    drawMixedText(ctx, hud, ink, report, pxFont, s.id, lbl, spec.textLeft, y, labelCap, barLblMax, 'left', barLblLvl, 'blexmono', 400, scaledBoost(barLblLvl));
    drawDotMatrixBar(ctx, ink, spec, spec.barX, y, ratio, lv);
    drawMixedText(ctx, hud, ink, report, pxFont, s.id, valTxt, spec.barValX, y, spec.barCap, barValMax, 'right', barValLvl, 'blexmono', 400, scaledBoost(barValLvl));
    rec(s, spec.textLeft, y - 4, spec.barValX, y + 4);
  }

  // 5. Bottom-left: borderless rolling Messages (Normal 3 rows; Large/Larger 2 rows inside Normal vertical band)
  const msgsSlot = byId.get('msgs');
  if (msgsSlot) {
    const list = archivalMessageRows(frame.textSize);
    const lines = Math.max(1, Math.min(list.rows, Number(msgsSlot.lines ?? list.rows)));
    const rows = resolveListRows(msgsSlot.field, data).slice(0, lines);
    const msgsStartY = list.firstY;
    if (!rows.length) {
      drawMixedText(ctx, hud, ink, report, pxFont, msgsSlot.id, emptyListText(msgsSlot.field, data), spec.textLeft, msgsStartY, spec.msgsCap, spec.msgsMaxRight - spec.textLeft, 'left', Math.max(2, msgsSlot.brightness - 7), 'blexmono', 400);
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = msgsStartY + i * spec.msgsPitch;
        const row = rows[i];
        let x = spec.textLeft;
        if (row.mark) {
          drawCodingMark(ctx, ink, row.mark, x + 2, y, row.mark === 'waiting' ? 15 : Math.max(3, msgsSlot.brightness - 3));
          x += 9;
        }
        if (row.head) {
          const headLvl = scaledLvl(msgsSlot.brightness, msgsSlot.brightness);
          const hw = drawMixedText(ctx, hud, ink, report, pxFont, msgsSlot.id, row.head, x, y, spec.msgsCap, Math.max(20, (spec.msgsMaxRight - x) * 0.48), 'left', headLvl, 'blexmono', 400, scaledBoost(headLvl));
          x += hw + 3;
        }
        if (row.body && x < spec.msgsMaxRight - 8) {
          const bodyLvl = scaledLvl(Math.max(2, msgsSlot.brightness - 3), msgsSlot.brightness);
          drawMixedText(ctx, hud, ink, report, pxFont, msgsSlot.id, row.body, x, y, spec.msgsCap, spec.msgsMaxRight - x, 'left', bodyLvl, 'blexmono', 400, scaledBoost(bodyLvl));
        }
      }
    }
    rec(msgsSlot, spec.textLeft, LAYOUT.msgsY - 5, spec.msgsMaxRight, LAYOUT.msgsY + 2 * LAYOUT.msgsPitch + 5);
  }

  // 6. Bottom-right: borderless two-line list, with status marks when showing Coding alerts.
  if (codingSlot) {
    const lines = Math.max(1, Math.min(3, Number(codingSlot.lines ?? 2)));
    const rows = codingRows.slice(0, lines);
    if (!rows.length) {
      drawMixedText(ctx, hud, ink, report, pxFont, codingSlot.id, emptyListText(codingSlot.field, data), rightX, spec.codingY, spec.codingCap, rightX - spec.codingMinLeft, 'right', Math.max(2, codingSlot.brightness - 7), 'blexmono', 400);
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
        const lv = scaledLvl(row.mark === 'waiting' ? codingSlot.brightness : Math.max(2, codingSlot.brightness - 3), codingSlot.brightness);
        const tw = drawMixedText(ctx, hud, ink, report, pxFont, codingSlot.id, lineTxt, rightX, y, spec.codingCap, avail, 'right', lv, 'blexmono', 400, scaledBoost(lv));
        if (row.mark) {
          drawCodingMark(ctx, ink, row.mark, rightX - tw - (row.mark === 'done' ? 8 : 7), y, row.mark === 'waiting' ? 15 : Math.max(3, codingSlot.brightness - 3));
        }
      }
    }
    rec(codingSlot, spec.codingMinLeft, LAYOUT.codingY - 5, rightX, LAYOUT.codingY + LAYOUT.codingPitch + 5);
  }

  // 7. Bottom-centre: Archival Index Number rail (faint L1 slot ticks, underline, and "— 01 —"..06 counter under selected module; no orb or trail dots)
  const modSlot = byId.get('modules');
  if (modSlot && modules.length) {
    // Faint 1 px L1 vertical divider ticks halfway between adjacent module slots
    ctx.fillStyle = ink(1);
    for (let i = 0; i < modules.length - 1; i++) {
      const mx = Math.round((xs[i] + xs[i + 1]) / 2);
      ctx.fillRect(mx, spec.railY - 3, 1, 7);
    }
    for (let i = 0; i < modules.length; i++) {
      const isBall = i === ball;
      const isActive = i === active;
      const lv = isBall ? 15 : isScaled ? 14 : isActive ? 10 : 6;
      const tw = drawMixedText(ctx, hud, ink, report, pxFont, modSlot.id, modules[i], xs[i], spec.railY, spec.railCap, spec.railStep - 2, 'center', lv, 'robotomono', isBall ? 600 : 400, scaledBoost(lv));
      if (isBall) {
        // Crisp 1 px L15 underline + "— 01 —" archival index counter directly beneath the selected module
        const ux = Math.round(xs[i] - tw / 2);
        const uw = Math.max(8, Math.round(tw));
        ctx.fillStyle = ink(15);
        ctx.fillRect(ux, spec.railY + 6, uw, 1);
        const idxTxt = String(i + 1).padStart(2, '0');
        const idxY = LAYOUT.railY + Math.round(LAYOUT.railCap / 2 + 9.5);
        const idxLvl = isScaled ? 15 : 11;
        const iw = drawMixedText(ctx, hud, ink, report, pxFont, modSlot.id, idxTxt, xs[i], idxY, spec.railIdxCap, 28, 'center', idxLvl, 'blexmono', 400, scaledBoost(idxLvl));
        ctx.fillStyle = ink(3);
        ctx.fillRect(Math.round(xs[i] - iw / 2) - 5, idxY, 3, 1);
        ctx.fillRect(Math.round(xs[i] + iw / 2) + 2, idxY, 3, 1);
      } else {
        // Quiet 3 px L1 micro-dash beneath each unselected module
        ctx.fillStyle = ink(1);
        ctx.fillRect(xs[i] - 1, spec.railY + 6, 3, 1);
      }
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

// Archival Index has NO post() glow/bloom pass (0 lit pixels from glow passes; crisp elements only).
// Style id stays 'rain-archive' so saved user choices and per-style overrides carry over seamlessly.
export function rainArchive(_hud?: HudRenderer): HudStyle {
  return {
    id: 'rain-archive',
    name: 'Archival Index',
    track: 2,
    design: RAIN_ARCHIVE_DESIGN,
    resetLabel: 'Archival Index',
    draw: drawRainArchive,
  };
}
