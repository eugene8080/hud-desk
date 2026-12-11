// Track 2 Direction 05 — Rain Archive (2026-12-11, docs/hud-home/track-2.md):
// Borderless archival monospace HUD with fading outer micro-dot rain coordinate veils, thin vertical datum
// threads with anchor nodes, soft L1-L3 ambient bloom strictly behind large focal anchors (clock, meeting
// highlight ribbon, raindrop orb — never blurring small body text on the G2), 3-row dot-matrix usage bars,
// crisp CJK-safe feeds, and a dotted bottom whisper rail with a glowing raindrop orb + phosphor trail.
//
// Supports two size presets via one renderer so Eugene can test real-world G2 legibility directly:
// - 'compact': concept-art proportions with body text pinned to the Scientifica floor (7 px cap height;
//   never smaller than Scientifica) and delicate micro-dot bars + wider breathing room.
// - 'large':   scaled-up typography (25 px clock, 7.5-9 px body/rail) and bolder 2x2 dot-matrix bars.
//
// Pure: no DOM, clock, or network. Every slot is a standard HudSlot from the same complication catalogue so
// Settings > HUD home can swap any field or parameter on the phone.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from './hud-pure.mjs';

const W = 576;
const H = 288;

export type RainArchiveSize = 'compact' | 'large';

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
    fontSize: 7,
    weight: 400,
    labelFont: 'blexmono',
    labelSize: 7,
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
    { id: 'mkt_open', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, x: 492, y: 56, w: 124, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 14, style: 'label-left', show: true, label: true },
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
    { id: 'msgs', kind: 'list', field: 'feed.messages', params: {}, x: 116, y: 252, w: 142, scale: 1, line: 0, font: 'scientifica', labelFont: 'scientifica', weight: 0, mirror: 'coding', brightness: 15, style: 'left', show: true, lines: 3, title: false },
    { id: 'coding', kind: 'list', field: 'feed.coding', params: {}, x: 460, y: 252, w: 142, scale: 1, line: 0, font: 'scientifica', labelFont: 'scientifica', weight: 0, mirror: 'msgs', brightness: 15, style: 'right', show: true, lines: 2, title: false },

    // Bottom-centre whisper rail
    { id: 'modules', kind: 'modules', field: 'modules', params: {}, x: 288, y: 266, w: 184, scale: 1, line: 0, font: 'robotomono', labelFont: 'robotomono', weight: 500, mirror: '', brightness: 15, style: 'tube', show: true },
  ],
};

// Large-scale design variant: identical 19 editable slots so overrides carry cleanly between both sizes.
export const RAIN_ARCHIVE_LARGE_DESIGN: HudDesign = {
  ...RAIN_ARCHIVE_DESIGN,
  name: 'Rain Archive (L)',
  global: { ...RAIN_ARCHIVE_DESIGN.global, fontSize: 9, labelSize: 8 },
};

// Size-specific typography & layout metrics. Compact never drops below Scientifica's 7 px cap height.
type LayoutSpec = {
  lx: number; rx: number; textLeft: number; rightX: number;
  clockCap: number; clockAltCap: number; clockY: number; clockBloom: [number, number, number, number, number];
  dateCap: number; dateY: number; wxCap: number; wxY: number; wxMaxRight: number;
  mtgCap: number; mtgY: number; mtgRibbonX0: number; mtgRibbonY0: number; mtgRibbonY1: number; mtgMaxW: number;
  mktOpenCap: number; mktOpenY: number; mktRowCap: number; mktRowsY: [number, number, number];
  barYs: [number, number, number, number, number]; barCap: number; barX: number; barValX: number;
  barCols: number; barPitchX: number; barPitchY: number; barDotW: number; barDotH: number;
  msgsY: number; msgsPitch: number; msgsMaxRight: number; msgsCap: number; msgsPixel: boolean;
  codingY: number; codingPitch: number; codingMinLeft: number; codingCap: number; codingPixel: boolean;
  railY: number; railCap: number; railSpan: number; railStep: number;
  veilPeak: number; veilCols: number[];
};

const LAYOUTS: Record<RainArchiveSize, LayoutSpec> = {
  // Compact: faithful to the concept art's airy proportions while keeping all text >= Scientifica (7 px cap).
  compact: {
    lx: 34, rx: W - 35, textLeft: 46, rightX: 531,
    clockCap: 19.5, clockAltCap: 15, clockY: 32, clockBloom: [87, 32, 54, 21, 2.5],
    dateCap: 7.0, dateY: 50, wxCap: 7.0, wxY: 61, wxMaxRight: 184,
    mtgCap: 7.0, mtgY: 29, mtgRibbonX0: 392, mtgRibbonY0: 21, mtgRibbonY1: 37, mtgMaxW: 132,
    mktOpenCap: 7.5, mktOpenY: 51, mktRowCap: 7.0, mktRowsY: [64, 75, 86],
    barYs: [164, 175, 186, 197, 208], barCap: 7.0, barX: 79, barValX: 150,
    barCols: 15, barPitchX: 3, barPitchY: 2, barDotW: 2, barDotH: 1,
    msgsY: 236, msgsPitch: 13, msgsMaxRight: 184, msgsCap: 7.0, msgsPixel: true,
    codingY: 242, codingPitch: 14, codingMinLeft: 392, codingCap: 7.0, codingPixel: true,
    railY: 261, railCap: 7.0, railSpan: 170, railStep: 34,
    veilPeak: 3.4, veilCols: [6, 13, 20, 27, 41, 48, 55, 62, 69, 76],
  },
  // Large: bigger, bolder type and 2x2 dot bars for side-by-side G2 legibility testing.
  large: {
    lx: 30, rx: W - 31, textLeft: 44, rightX: 533,
    clockCap: 25, clockAltCap: 18, clockY: 30, clockBloom: [97, 31, 66, 23, 2.3],
    dateCap: 8.5, dateY: 54, wxCap: 8.0, wxY: 69, wxMaxRight: 194,
    mtgCap: 8.5, mtgY: 29, mtgRibbonX0: 382, mtgRibbonY0: 19, mtgRibbonY1: 40, mtgMaxW: 146,
    mktOpenCap: 9.0, mktOpenY: 56, mktRowCap: 8.0, mktRowsY: [73, 87, 101],
    barYs: [154, 167, 180, 193, 206], barCap: 7.5, barX: 82, barValX: 166,
    barCols: 14, barPitchX: 4, barPitchY: 3, barDotW: 2, barDotH: 2,
    msgsY: 234, msgsPitch: 14, msgsMaxRight: 180, msgsCap: 8.0, msgsPixel: false,
    codingY: 237, codingPitch: 16, codingMinLeft: 396, codingCap: 8.0, codingPixel: false,
    railY: 259, railCap: 8.5, railSpan: 164, railStep: 33,
    veilPeak: 3.1, veilCols: [5, 13, 21, 39, 47, 55, 63],
  },
};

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
  const H = map.get(0x48);
  let r0 = 0, r1 = H ? H.h - 1 : f.ascent - 1;
  if (H) {
    while (r0 < H.h && !H.rows[r0]) r0++;
    while (r1 > r0 && !H.rows[r1]) r1--;
  }
  const top = H ? f.ascent - H.h - H.yo + r0 : 0;
  const out = { f, map, capH: H ? r1 - r0 + 1 : f.ascent, capTop: top };
  pixelCache.set(f, out);
  return out;
}

// Measure & draw crisp pixel text using Scientifica (7 px cap height, 5 px ASCII advance, full CJK coverage).
function measurePixel(str: string, pxFont: ParsedPixelFont): number {
  let w = 0;
  for (const ch of Array.from(str)) {
    const g = pxFont.map.get(ch.codePointAt(0)!);
    w += g ? g.adv : 5;
  }
  return w;
}

function clipPixel(str: string, maxW: number, pxFont: ParsedPixelFont): { text: string; width: number; clipped: boolean } {
  const full = measurePixel(str, pxFont);
  if (full <= maxW + 0.5) return { text: str, width: full, clipped: false };
  const ell = pxFont.map.has(0x2026) ? '\u2026' : '...';
  const ellW = measurePixel(ell, pxFont);
  let out = '', w = 0;
  for (const ch of Array.from(str)) {
    const cw = measurePixel(ch, pxFont);
    if (w + cw + ellW > maxW + 0.5) break;
    out += ch;
    w += cw;
  }
  const text = out.trimEnd() + ell;
  return { text, width: measurePixel(text, pxFont), clipped: true };
}

function drawPixelText(
  ctx: HudContext,
  hud: HudRenderer,
  design: HudDesign,
  report: HudReport,
  pxFont: ParsedPixelFont,
  slotId: string,
  raw: string,
  x: number,
  yCenter: number,
  maxW: number,
  align: 'left' | 'center' | 'right',
  level: number,
): number {
  const s = raw.trim();
  if (!s || maxW <= 0) return 0;
  const fit = clipPixel(s, maxW, pxFont);
  const x0 = Math.round(align === 'center' ? x - fit.width / 2 : align === 'right' ? x - fit.width : x);
  const topPx = Math.round(yCenter - pxFont.capH / 2) - pxFont.capTop;
  const basePx = topPx + pxFont.f.ascent;
  ctx.fillStyle = hud.inkAt(design, level);
  let pen = x0;
  for (const ch of Array.from(fit.text)) {
    const g = pxFont.map.get(ch.codePointAt(0)!);
    if (g) {
      const gy = basePx - g.h - g.yo;
      for (let r = 0; r < g.h; r++) {
        const row = g.rows[r];
        if (!row) continue;
        for (let c = 0; c < g.w; c++) {
          if (!((row >>> (g.bits - 1 - c)) & 1)) continue;
          let e = c;
          while (e + 1 < g.w && ((row >>> (g.bits - 2 - e)) & 1)) e++;
          ctx.fillRect(pen + g.xo + c, gy + r, e - c + 1, 1);
          c = e;
        }
      }
      pen += g.adv;
    } else {
      pen += 5;
    }
  }
  const desc = /[gjpqy,;]/.test(fit.text) ? pxFont.f.height - pxFont.f.ascent : 0;
  report.texts.push({ slot: slotId, text: fit.text, x0, y0: topPx + pxFont.capTop, x1: x0 + fit.width, y1: basePx + desc, clipped: fit.clipped });
  return fit.width;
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
  design: HudDesign,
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
  ctx.fillStyle = hud.inkAt(design, level);

  if (!hasNonAscii(fit.text) || !pxFont) {
    ctx.font = `${weight} ${em.toFixed(2)}px "${vf ? vf.family : 'monospace'}"`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fontKerning = 'none';
    ctx.fillText(fit.text, Math.round(x0), base);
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

// ---- Atmospheric Backdrop Buffer (exact 0..15 G2 levels, run-length emitted via fillRect) ----
function createGlowBuffer() {
  const buf = new Float32Array(W * H);
  const putMax = (x: number, y: number, v: number) => {
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    const i = iy * W + ix;
    if (v > buf[i]) buf[i] = v;
  };
  const addSoftEllipse = (cx: number, cy: number, rx: number, ry: number, peak: number) => {
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / ry;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const v = peak * Math.pow(1 - d2, 1.85);
        const i = y * W + x;
        if (v > buf[i]) buf[i] = v;
      }
    }
  };
  const addAnchorNode = (cx: number, cy: number, core = 12, halo = 3.2) => {
    addSoftEllipse(cx, cy, 5.5, 5.5, halo);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        putMax(cx + dx, cy + dy, dx === 0 && dy === 0 ? core : Math.round(core * 0.55));
      }
    }
  };
  const flush = (ctx: HudContext, hud: HudRenderer, design: HudDesign) => {
    const kc = design.global.keepClear;
    const kx0 = Math.round(W / 2 - kc.w / 2), kx1 = Math.round(W / 2 + kc.w / 2);
    const ky0 = Math.round(H / 2 - kc.h / 2), ky1 = Math.round(H / 2 + kc.h / 2);
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) buf[y * W + x] = 0;

    for (let y = 0; y < H; y++) {
      const row = y * W;
      let x = 0;
      while (x < W) {
        const lv = clamp(Math.round(buf[row + x]), 0, 15);
        if (lv === 0) { x++; continue; }
        let e = x + 1;
        while (e < W && clamp(Math.round(buf[row + e]), 0, 15) === lv) e++;
        ctx.fillStyle = hud.inkAt(design, lv);
        ctx.fillRect(x, y, e - x, 1);
        x = e;
      }
    }
  };
  return { buf, putMax, addSoftEllipse, addAnchorNode, flush };
}

function paintAtmosphere(
  ctx: HudContext,
  hud: HudRenderer,
  design: HudDesign,
  spec: LayoutSpec,
  orbX: number,
  orbTrailDir: 1 | -1,
  opts: { hasClock: boolean; hasMeeting: boolean; hasMkt: boolean; hasMsgs: boolean; hasCoding: boolean; hasWaiting: boolean; hasRail: boolean },
) {
  const g = createGlowBuffer();
  const { lx, rx } = spec;

  // 1. Vertical outer datum threads (fading softly at top & bottom tips)
  for (let y = 10; y <= 274; y++) {
    const fadeTop = clamp((y - 10) / 20, 0, 1);
    const fadeBot = clamp((274 - y) / 20, 0, 1);
    const v = 3.8 * Math.min(fadeTop, fadeBot);
    g.putMax(lx, y, v);
    g.putMax(rx, y, v);
  }

  // 2. Fading outer micro-dot rain coordinate veils (levels 1-3 along the far edges; masked off text blocks)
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

  // 3. Soft localized Gaussian bloom behind hero clock (NEVER on small body text!)
  if (opts.hasClock) {
    const [bx, by, brx, bry, bpk] = spec.clockBloom;
    g.addSoftEllipse(bx, by, brx, bry, bpk);
    g.addAnchorNode(lx, spec.clockY, 12, 3.0);
  }

  // 4. Soft horizontal L1-L2.5 fog highlight ribbon behind the upper-right focal meeting row
  if (opts.hasMeeting) {
    const cy = (spec.mtgRibbonY0 + spec.mtgRibbonY1) / 2;
    const halfH = (spec.mtgRibbonY1 - spec.mtgRibbonY0) / 2 + 0.5;
    for (let y = spec.mtgRibbonY0; y <= spec.mtgRibbonY1; y++) {
      const vy = 1 - Math.pow(Math.abs(y - cy) / halfH, 2);
      if (vy <= 0) continue;
      for (let x = spec.mtgRibbonX0; x <= rx - 2; x++) {
        const vxLeft = x < spec.mtgRibbonX0 + 30 ? (x - spec.mtgRibbonX0) / 30 : 1;
        const vxRight = x > rx - 8 ? clamp((rx - x) / 8, 0.35, 1) : 1;
        g.putMax(x, y, 2.2 * vxLeft * vxRight * Math.pow(vy, 0.75));
      }
    }
    g.addAnchorNode(rx, spec.mtgY, 12, 3.2);
  }

  // 5. Quiet datum anchor nodes for markets, messages, and coding alerts
  if (opts.hasMkt) g.addAnchorNode(rx, spec.mktOpenY, 11, 2.6);
  if (opts.hasMsgs) {
    g.addAnchorNode(lx, spec.msgsY, 10, 2.2);
    g.addAnchorNode(lx, spec.msgsY + spec.msgsPitch, 8, 1.8);
  }
  if (opts.hasCoding) {
    g.addAnchorNode(rx, spec.codingY, opts.hasWaiting ? 13 : 10, opts.hasWaiting ? 3.4 : 2.2);
    g.addAnchorNode(rx, spec.codingY + spec.codingPitch, 9, 2.0);
  }

  // 6. Bottom whisper dotted horizon rail + glowing raindrop orb + 3 fading phosphor trail droplets
  if (opts.hasRail) {
    const ry = 275;
    for (let x = 166; x <= 410; x += 5) {
      const rel = (x - orbX) * orbTrailDir;
      if (Math.abs(x - orbX) <= 7 || (rel > 0 && rel <= 30)) continue;
      const edge = Math.min(clamp((x - 166) / 34, 0, 1), clamp((410 - x) / 34, 0, 1));
      const lv = Math.max(1, Math.round(edge * 4.5));
      g.putMax(x, ry, lv);
    }
    g.addSoftEllipse(orbX, ry, 13, 10, 4.2);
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
        g.addSoftEllipse(tx, ry, 3.5, 3.5, Math.max(1.2, lv * 0.28));
        g.putMax(tx, ry, lv);
        g.putMax(tx + 1, ry, lv);
        g.putMax(tx, ry - 1, Math.max(2, Math.round(lv * 0.85)));
        g.putMax(tx + 1, ry - 1, Math.max(2, Math.round(lv * 0.85)));
      }
    }
  }

  g.flush(ctx, hud, design);
}

// Draw a crisp 3-row dot-matrix progress bar sized per layout preset.
function drawDotMatrixBar(
  ctx: HudContext,
  hud: HudRenderer,
  design: HudDesign,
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
    ctx.fillStyle = hud.inkAt(design, lv);
    const x = x0 + c * px;
    for (let r = 0; r < rows; r++) {
      ctx.fillRect(x, top + r * py, dw, dh);
    }
  }
}

// Crisp pixel waiting diamond (5x5) and finished checkmark (6x5) for coding notifications.
function drawCodingMark(ctx: HudContext, hud: HudRenderer, design: HudDesign, kind: 'waiting' | 'done', cx: number, cy: number, level: number) {
  ctx.fillStyle = hud.inkAt(design, level);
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

function fieldRatio(slot: HudSlot, f: ReturnType<HudRenderer['resolveField']>, hud: HudRenderer): number | null {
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

// Main Track 2 Rain Archive renderer (matches HudRenderer#drawHud report contract).
export function drawRainArchive(
  ctx: HudContext,
  data: HudData,
  design: HudDesign,
  hud: HudRenderer,
  size: RainArchiveSize = 'compact',
): HudReport {
  const spec = LAYOUTS[size];
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const byId = new Map(design.slots.filter(s => s.show).map(s => [s.id, s]));
  const pxFont = hud.FONTS.scientifica ? parsePixel(hud.FONTS.scientifica) : null;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const modules = ((data.modules as string[] | undefined) ?? []).filter(Boolean);
  const ball = modules.length ? clamp(Math.round(Number(data.ball ?? 0)), 0, modules.length - 1) : 0;
  const active = modules.length ? clamp(Math.round(Number(data.module ?? ball)), 0, modules.length - 1) : 0;
  const xs = railPositions(modules, spec);
  const orbX = xs[ball] ?? W / 2;
  const orbTrailDir: 1 | -1 = ball >= modules.length - 1 && modules.length > 1 ? -1 : 1;

  const codingSlot = byId.get('coding');
  const codingRows = codingSlot ? resolveListRows(codingSlot.field, data) : [];
  const hasWaiting = codingRows.some(r => r.mark === 'waiting');

  // 1. Atmospheric layer (datum threads, outer micro-dot rain veil, localized focal bloom, whisper rail + raindrop orb)
  paintAtmosphere(ctx, hud, design, spec, orbX, orbTrailDir, {
    hasClock: byId.has('time'),
    hasMeeting: byId.has('mtg_title') || byId.has('mtg_in'),
    hasMkt: byId.has('mkt_open') || byId.has('idx1') || byId.has('idx2') || byId.has('tkr1'),
    hasMsgs: byId.has('msgs'),
    hasCoding: !!codingSlot,
    hasWaiting,
    hasRail: byId.has('modules') && modules.length > 0,
  });

  const rec = (s: HudSlot, x0: number, y0: number, x1: number, y1: number) => {
    report.slots.push({ id: s.id, kind: s.kind, box: [x0, y0, x1, y1] });
  };
  const showVal = (s: HudSlot) => hud.resolveField(s.field, s.params, data);
  const drawBody = (
    usePixel: boolean,
    slotId: string,
    raw: string,
    x: number,
    y: number,
    cap: number,
    maxW: number,
    align: 'left' | 'center' | 'right',
    level: number,
  ) => (usePixel && pxFont
    ? drawPixelText(ctx, hud, design, report, pxFont, slotId, raw, x, y, maxW, align, level)
    : drawMixedText(ctx, hud, design, report, pxFont, slotId, raw, x, y, cap, maxW, align, level, 'blexmono', 400));

  // 2. Upper-left: hero time, date, combined crisp weather/sub-readout line
  const timeSlot = byId.get('time');
  if (timeSlot) {
    const f = showVal(timeSlot);
    const label = timeSlot.field === 'time.clock' ? f.text : (f.full || f.text);
    const cap = timeSlot.field === 'time.clock' ? spec.clockCap : spec.clockAltCap;
    const w = drawMixedText(ctx, hud, design, report, pxFont, timeSlot.id, label, spec.textLeft, spec.clockY, cap, 140, 'left', timeSlot.brightness, 'blexmono', 400);
    rec(timeSlot, spec.textLeft, Math.round(spec.clockY - cap / 2), spec.textLeft + Math.max(36, w), Math.round(spec.clockY + cap / 2));
  }
  const dateSlot = byId.get('date');
  if (dateSlot) {
    const f = showVal(dateSlot);
    const txt = (dateSlot.field === 'date' ? f.text : f.full || f.text).toUpperCase();
    const w = drawMixedText(ctx, hud, design, report, pxFont, dateSlot.id, txt, spec.textLeft, spec.dateY, spec.dateCap, 140, 'left', dateSlot.brightness, 'blexmono', 400);
    rec(dateSlot, spec.textLeft, spec.dateY - 5, spec.textLeft + Math.max(24, w), spec.dateY + 5);
  }
  const wxSlots = [byId.get('wx_temp'), byId.get('wx_cond'), byId.get('wx_hum')].filter((s): s is HudSlot => !!s);
  if (wxSlots.length) {
    let pen = spec.textLeft;
    for (let i = 0; i < wxSlots.length; i++) {
      const s = wxSlots[i];
      if (i > 0 && pen + 12 < spec.wxMaxRight) {
        drawMixedText(ctx, hud, design, report, pxFont, s.id, '\u00b7', pen + 3, spec.wxY, spec.wxCap, 10, 'left', Math.max(4, s.brightness - 4), 'blexmono', 400);
        pen += 11;
      }
      const f = showVal(s);
      const val = f.type === 'pct' ? (f.full || f.text) : f.text;
      const txt = (s.field.startsWith('weather.') ? (val || '--') : (f.full || f.text || '--')).toUpperCase();
      const w = drawMixedText(ctx, hud, design, report, pxFont, s.id, txt, pen, spec.wxY, spec.wxCap, Math.max(12, spec.wxMaxRight - pen), 'left', s.brightness, 'blexmono', 400);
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
      inW = drawMixedText(ctx, hud, design, report, pxFont, mtgIn.id, inTxt, rightX, spec.mtgY, spec.mtgCap, 48, 'right', mtgIn.brightness, 'blexmono', 400);
      rec(mtgIn, rightX - Math.max(14, inW), spec.mtgY - 5, rightX, spec.mtgY + 5);
    }
    if (mtgTitle) {
      const ft = showVal(mtgTitle);
      const titleTxt = (ft.text && ft.text !== '--' ? ft.text : '--').toUpperCase();
      const sepGap = mtgIn ? inW + 12 : 0;
      if (mtgIn) {
        drawMixedText(ctx, hud, design, report, pxFont, mtgTitle.id, '\u00b7', rightX - inW - 6, spec.mtgY, spec.mtgCap, 8, 'center', Math.max(5, mtgTitle.brightness - 4), 'blexmono', 400);
      }
      const avail = Math.max(40, spec.mtgMaxW - sepGap);
      const tw = drawMixedText(ctx, hud, design, report, pxFont, mtgTitle.id, titleTxt, rightX - sepGap, spec.mtgY, spec.mtgCap, avail, 'right', mtgTitle.brightness, 'blexmono', 400);
      rec(mtgTitle, rightX - sepGap - Math.max(18, tw), spec.mtgY - 5, rightX - sepGap, spec.mtgY + 5);
    }
  }

  const mktOpen = byId.get('mkt_open');
  if (mktOpen) {
    const f = showVal(mktOpen);
    const txt = `${f.short} ${f.text}`.trim().toUpperCase();
    const w = drawMixedText(ctx, hud, design, report, pxFont, mktOpen.id, txt, rightX, spec.mktOpenY, spec.mktOpenCap, 140, 'right', mktOpen.brightness, 'blexmono', 400);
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
    const valW = drawMixedText(ctx, hud, design, report, pxFont, s.id, valTxt, rightX, y, spec.mktRowCap, 98, 'right', s.brightness, 'blexmono', 400);
    const lbl = (f.short || '').toUpperCase();
    const lblMax = Math.max(18, 140 - valW - 5);
    const lblW = drawMixedText(ctx, hud, design, report, pxFont, s.id, lbl, rightX - valW - 5, y, spec.mktRowCap, lblMax, 'right', Math.max(5, s.brightness - 3), 'blexmono', 400);
    rec(s, rightX - valW - 5 - lblW, y - 4, rightX, y + 4);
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
    drawMixedText(ctx, hud, design, report, pxFont, s.id, lbl, spec.textLeft, y, spec.barCap, spec.barX - spec.textLeft - 3, 'left', Math.max(4, lv - 2), 'blexmono', 400);
    drawDotMatrixBar(ctx, hud, design, spec, spec.barX, y, ratio, lv);
    drawMixedText(ctx, hud, design, report, pxFont, s.id, valTxt, spec.barValX, y, spec.barCap, 36, 'right', lv, 'blexmono', 400);
    rec(s, spec.textLeft, y - 4, spec.barValX, y + 4);
  }

  // 5. Bottom-left: borderless 3-line rolling Messages (compact uses crisp 7px Scientifica; large uses 8px IBM Plex Mono)
  const msgsSlot = byId.get('msgs');
  if (msgsSlot) {
    const lines = Math.max(1, Math.min(4, Number(msgsSlot.lines ?? 3)));
    const rows = resolveListRows(msgsSlot.field, data).slice(0, lines);
    if (!rows.length) {
      drawBody(spec.msgsPixel, msgsSlot.id, '--', spec.textLeft, spec.msgsY, spec.msgsCap, spec.msgsMaxRight - spec.textLeft, 'left', Math.max(4, msgsSlot.brightness - 8));
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = spec.msgsY + i * spec.msgsPitch;
        const row = rows[i];
        let x = spec.textLeft;
        if (row.mark) {
          drawCodingMark(ctx, hud, design, row.mark, x + 2, y, row.mark === 'waiting' ? 15 : 11);
          x += 9;
        }
        if (row.head) {
          const hw = drawBody(spec.msgsPixel, msgsSlot.id, row.head, x, y, spec.msgsCap, Math.max(20, (spec.msgsMaxRight - x) * 0.48), 'left', msgsSlot.brightness);
          x += hw + 4;
        }
        if (row.body && x < spec.msgsMaxRight - 8) {
          drawBody(spec.msgsPixel, msgsSlot.id, row.body, x, y, spec.msgsCap, spec.msgsMaxRight - x, 'left', Math.max(6, msgsSlot.brightness - 3));
        }
      }
    }
    rec(msgsSlot, spec.textLeft, spec.msgsY - 5, spec.msgsMaxRight, spec.msgsY + (lines - 1) * spec.msgsPitch + 5);
  }

  // 6. Bottom-right: borderless 2-line Coding notifications (crisp pixel diamond/check + CJK-safe text)
  if (codingSlot) {
    const lines = Math.max(1, Math.min(3, Number(codingSlot.lines ?? 2)));
    const rows = codingRows.slice(0, lines);
    if (!rows.length) {
      drawBody(spec.codingPixel, codingSlot.id, '--', rightX, spec.codingY, spec.codingCap, rightX - spec.codingMinLeft, 'right', Math.max(4, codingSlot.brightness - 8));
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = spec.codingY + i * spec.codingPitch;
        const row = rows[i];
        const lineTxt = row.head ? `${row.head} ${row.body}`.trim() : row.body;
        const markGap = row.mark ? 12 : 0;
        const avail = rightX - spec.codingMinLeft - markGap;
        const lv = row.mark === 'waiting' ? codingSlot.brightness : Math.max(6, codingSlot.brightness - 3);
        const tw = drawBody(spec.codingPixel, codingSlot.id, lineTxt, rightX, y, spec.codingCap, avail, 'right', lv);
        if (row.mark) {
          drawCodingMark(ctx, hud, design, row.mark, rightX - tw - (row.mark === 'done' ? 8 : 7), y, row.mark === 'waiting' ? 15 : 11);
        }
      }
    }
    rec(codingSlot, spec.codingMinLeft, spec.codingY - 5, rightX, spec.codingY + (lines - 1) * spec.codingPitch + 5);
  }

  // 7. Bottom-centre: module whisper rail labels above the dotted line and glowing raindrop orb
  const modSlot = byId.get('modules');
  if (modSlot && modules.length) {
    for (let i = 0; i < modules.length; i++) {
      const isBall = i === ball;
      const isActive = i === active;
      const lv = isBall ? 15 : isActive ? 10 : 7;
      drawMixedText(ctx, hud, design, report, pxFont, modSlot.id, modules[i], xs[i], spec.railY, spec.railCap, spec.railStep, 'center', lv, 'robotomono', isBall ? 600 : 400);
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

export const drawRainArchiveCompact = (ctx: HudContext, data: HudData, design: HudDesign, hud: HudRenderer) =>
  drawRainArchive(ctx, data, design, hud, 'compact');
export const drawRainArchiveLarge = (ctx: HudContext, data: HudData, design: HudDesign, hud: HudRenderer) =>
  drawRainArchive(ctx, data, design, hud, 'large');
