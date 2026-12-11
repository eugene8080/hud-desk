// Track 2 Direction 05 — Rain Archive (2026-12-11, docs/hud-home/track-2.md):
// Borderless archival monospace HUD with fading outer micro-dot rain coordinate veils, thin vertical datum
// threads with anchor nodes, soft L1-L3 ambient bloom strictly behind large focal anchors (clock, meeting
// highlight ribbon, raindrop orb — never blurring small body text on the G2), 3-row dot-matrix usage bars,
// crisp CJK-safe feeds, and a dotted bottom whisper rail with a glowing raindrop orb + phosphor trail.
//
// Pure: no DOM, clock, or network. Every slot is a standard HudSlot from the same complication catalogue so
// Settings > HUD home can swap any field or parameter on the phone.
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from './hud-pure.mjs';

const W = 576;
const H = 288;

// Default Rain Archive design (version 2): 19 standard editable slots arranged along the left, right, and
// bottom perimeter with a wide 100%-clear centre window (keepClear 180x110; actual clear corridor ~196x150).
export const RAIN_ARCHIVE_DESIGN: HudDesign = {
  version: 2,
  name: 'Rain Archive',
  canvas: { w: W, h: H },
  global: {
    ink: '#4dff7a',
    render: 'smooth',
    line: 1,
    font: 'blexmono',
    fontSize: 9,
    weight: 400,
    labelFont: 'blexmono',
    labelSize: 8,
    labelWeight: 400,
    glow: false,       // Localized optical bloom is painted in the backdrop; small body text stays razor-crisp.
    glowSize: 0,
    safe: 4,
    keepClear: { w: 180, h: 110 },
  },
  slots: [
    // Upper-left cluster: clock, date, weather strip
    { id: 'time', kind: 'readout', field: 'time.clock', params: {}, x: 96, y: 30, w: 118, scale: 2.8, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'plain', show: true, label: false },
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
    // Segment ASCII runs for crisp vector fillText and stamp CJK/non-ASCII glyphs cleanly from the pixel table.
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
        // Smooth quadratic-Gaussian falloff for silky low-level G2 halos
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
    // Keep-clear centre guard: guarantee 100% level-0 transparent pixels in the central 180x110 box.
    const kc = design.global.keepClear;
    const kx0 = Math.round(W / 2 - kc.w / 2), kx1 = Math.round(W / 2 + kc.w / 2);
    const ky0 = Math.round(H / 2 - kc.h / 2), ky1 = Math.round(H / 2 + kc.h / 2);
    for (let y = ky0; y < ky1; y++) for (let x = kx0; x < kx1; x++) buf[y * W + x] = 0;

    // Emit horizontal run-length spans per integer G2 level (fast in both Canvas 2D and Node softCanvas).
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

// Paint Rain Archive's signature borderless atmosphere: datum threads, outer micro-dot rain veil,
// localized soft bloom pillows behind focal anchors, dotted whisper rail, and glowing raindrop orb.
function paintAtmosphere(
  ctx: HudContext,
  hud: HudRenderer,
  design: HudDesign,
  orbX: number,
  orbTrailDir: 1 | -1,
  opts: { hasClock: boolean; hasMeeting: boolean; hasMkt: boolean; hasMsgs: boolean; hasCoding: boolean; hasWaiting: boolean; hasRail: boolean },
) {
  const g = createGlowBuffer();
  const lx = 30;
  const rx = W - 31; // 545

  // 1. Vertical outer datum threads (fading softly at top & bottom tips)
  for (let y = 10; y <= 274; y++) {
    const fadeTop = clamp((y - 10) / 20, 0, 1);
    const fadeBot = clamp((274 - y) / 20, 0, 1);
    const v = 3.8 * Math.min(fadeTop, fadeBot);
    g.putMax(lx, y, v);
    g.putMax(rx, y, v);
  }

  // 2. Fading outer micro-dot rain coordinate veils (levels 1-3 strictly along the far edges; masked off text blocks)
  const leftCols = [5, 13, 21, 39, 47, 55, 63];
  for (let ci = 0; ci < leftCols.length; ci++) {
    const x = leftCols[ci];
    const rxDist = Math.abs(x - 24) / 42; // peaks around x=21..30, fades cleanly toward x=63
    const colWeight = Math.max(0, 1 - rxDist * rxDist);
    for (let y = 36; y <= 246; y += 8) {
      const yDist = Math.abs(y - 134) / 118;
      const env = colWeight * Math.max(0, 1 - yDist * yDist);
      if (env < 0.22) continue;
      // Subtle deterministic raindrop ripple so vertical columns feel organic without flickering
      const pulse = 0.72 + 0.28 * (((ci * 7 + Math.floor(y / 8) * 3) % 5) / 4);
      const lv = Math.min(3.0, env * 3.1 * pulse);
      if (lv < 0.75) continue;
      // Left side: keep dots completely off the upper-left clock/weather and lower-left usage/messages text blocks
      const clearLeftText = x >= 39 && (y < 82 || y > 144);
      if (!clearLeftText) g.putMax(x, y, lv);
      // Right mirror: keep dots off the upper-right meeting/markets and bottom-right coding blocks
      const mx = W - 1 - x;
      const clearRightText = mx <= 537 && (y < 114 || y > 224);
      if (!clearRightText) g.putMax(mx, y, lv);
    }
  }

  // 3. Soft localized Gaussian bloom behind hero clock (NEVER on small body text!)
  if (opts.hasClock) {
    g.addSoftEllipse(98, 30, 62, 21, 2.4);
    g.addAnchorNode(lx, 30, 12, 3.0);
  }

  // 4. Soft horizontal L1-L2.5 fog highlight ribbon behind the upper-right focal meeting row
  if (opts.hasMeeting) {
    for (let y = 19; y <= 40; y++) {
      const vy = 1 - Math.pow(Math.abs(y - 29.5) / 11, 2);
      if (vy <= 0) continue;
      for (let x = 386; x <= 541; x++) {
        const vx = x < 416 ? (x - 386) / 30 : 1;
        g.putMax(x, y, 2.3 * vx * Math.pow(vy, 0.7));
      }
    }
    g.addAnchorNode(rx, 29, 12, 3.2);
  }

  // 5. Quiet datum anchor nodes for markets, messages, and coding alerts
  if (opts.hasMkt) g.addAnchorNode(rx, 56, 11, 2.6);
  if (opts.hasMsgs) {
    g.addAnchorNode(lx, 236, 10, 2.2);
    g.addAnchorNode(lx, 250, 8, 1.8);
  }
  if (opts.hasCoding) {
    g.addAnchorNode(rx, 237, opts.hasWaiting ? 13 : 10, opts.hasWaiting ? 3.4 : 2.2);
    g.addAnchorNode(rx, 253, 9, 2.0);
  }

  // 6. Bottom whisper dotted horizon rail + glowing raindrop orb + 3 fading phosphor trail dots
  if (opts.hasRail) {
    const ry = 275;
    for (let x = 166; x <= 410; x += 5) {
      // Leave clean breathing space immediately around the raindrop and its 3 phosphor trail droplets
      const rel = (x - orbX) * orbTrailDir;
      if (Math.abs(x - orbX) <= 7 || (rel > 0 && rel <= 30)) continue;
      const edge = Math.min(clamp((x - 166) / 34, 0, 1), clamp((410 - x) / 34, 0, 1));
      const lv = Math.max(1, Math.round(edge * 4.5));
      g.putMax(x, ry, lv);
    }
    // Ambient circular glow strictly beneath the raindrop orb
    g.addSoftEllipse(orbX, ry, 13, 10, 4.2);
    // Pixel-sculpted glowing raindrop silhouette (pointed tip up at y=270, rounded luminous drop down to y=279)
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
    // Three distinct fading 2x2 phosphor trail droplets along the dotted rail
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

// Draw a crisp 3-row x 14-column dot-matrix progress bar (2x2 dots on 4px x 3px pitch = 54x8 px).
function drawDotMatrixBar(
  ctx: HudContext,
  hud: HudRenderer,
  design: HudDesign,
  x0: number,
  yCenter: number,
  ratio: number | null,
  litLevel: number,
) {
  const cols = 14, rows = 3;
  const top = Math.round(yCenter - 4);
  const litCols = ratio === null ? 0 : clamp(Math.round(clamp(ratio, 0, 1) * cols), 0, cols);
  const dimLevel = ratio === null ? 1 : 2;
  for (let c = 0; c < cols; c++) {
    const lv = c < litCols ? litLevel : dimLevel;
    ctx.fillStyle = hud.inkAt(design, lv);
    const x = x0 + c * 4;
    for (let r = 0; r < rows; r++) {
      ctx.fillRect(x, top + r * 3, 2, 2);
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

// Format a numeric bar's normalized fill ratio 0..1 from any field type cleanly.
function fieldRatio(slot: HudSlot, f: ReturnType<HudRenderer['resolveField']>, hud: HudRenderer): number | null {
  if (f.value === null || !Number.isFinite(f.value)) return null;
  const def = hud.FIELD[slot.field] as { range?: [number, number] } | undefined;
  const min = typeof slot.min === 'number' ? slot.min : def?.range?.[0] ?? 0;
  const max = typeof slot.max === 'number' ? slot.max : def?.range?.[1] ?? 100;
  if (max === min) return 0;
  return clamp((f.value - min) / (max - min), 0, 1);
}

// Format a list slot's rows for feed.messages, feed.coding, or feed.agenda.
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

// Compute x-positions for the bottom module whisper rail (leaves >= 14px air gap to left/right feeds).
function railPositions(modules: string[]): number[] {
  const n = modules.length;
  if (!n) return [];
  if (n === 1) return [W / 2];
  const span = Math.min(160, (n - 1) * 32);
  const start = W / 2 - span / 2;
  return modules.map((_, i) => Math.round(start + (span * i) / (n - 1)));
}

// Main Track 2 Rain Archive renderer (matches HudRenderer#drawHud report contract).
export function drawRainArchive(ctx: HudContext, data: HudData, design: HudDesign, hud: HudRenderer): HudReport {
  const report: HudReport = { slots: [], texts: [], warnings: [] };
  const byId = new Map(design.slots.filter(s => s.show).map(s => [s.id, s]));
  const pxFont = hud.FONTS.scientifica ? parsePixel(hud.FONTS.scientifica) : null;

  // Clear entire 576x288 canvas to pure transparent black (#000000).
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  // Resolve rail state before painting atmosphere so the raindrop orb + trail sit under the selected module.
  const modules = ((data.modules as string[] | undefined) ?? []).filter(Boolean);
  const ball = modules.length ? clamp(Math.round(Number(data.ball ?? 0)), 0, modules.length - 1) : 0;
  const active = modules.length ? clamp(Math.round(Number(data.module ?? ball)), 0, modules.length - 1) : 0;
  const xs = railPositions(modules);
  const orbX = xs[ball] ?? W / 2;
  const orbTrailDir: 1 | -1 = ball >= modules.length - 1 && modules.length > 1 ? -1 : 1;

  const codingSlot = byId.get('coding');
  const codingRows = codingSlot ? resolveListRows(codingSlot.field, data) : [];
  const hasWaiting = codingRows.some(r => r.mark === 'waiting');

  // 1. Atmospheric layer (datum threads, outer micro-dot rain veil, localized focal bloom, whisper rail + raindrop orb)
  paintAtmosphere(ctx, hud, design, orbX, orbTrailDir, {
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

  // 2. Upper-left: hero time, date, combined crisp weather/sub-readout line
  const timeSlot = byId.get('time');
  if (timeSlot) {
    const f = showVal(timeSlot);
    const label = timeSlot.field === 'time.clock' ? f.text : (f.full || f.text);
    const cap = timeSlot.field === 'time.clock' ? 25 : 18;
    const w = drawMixedText(ctx, hud, design, report, pxFont, timeSlot.id, label, 44, 30, cap, 140, 'left', timeSlot.brightness, 'blexmono', 400);
    rec(timeSlot, 44, 16, 44 + Math.max(40, w), 44);
  }
  const dateSlot = byId.get('date');
  if (dateSlot) {
    const f = showVal(dateSlot);
    const txt = (dateSlot.field === 'date' ? f.text : f.full || f.text).toUpperCase();
    const w = drawMixedText(ctx, hud, design, report, pxFont, dateSlot.id, txt, 44, 54, 8.5, 144, 'left', dateSlot.brightness, 'blexmono', 400);
    rec(dateSlot, 44, 49, 44 + Math.max(24, w), 60);
  }
  const wxSlots = [byId.get('wx_temp'), byId.get('wx_cond'), byId.get('wx_hum')].filter((s): s is HudSlot => !!s);
  if (wxSlots.length) {
    let pen = 44;
    const maxRight = 194;
    for (let i = 0; i < wxSlots.length; i++) {
      const s = wxSlots[i];
      if (i > 0 && pen + 14 < maxRight) {
        drawMixedText(ctx, hud, design, report, pxFont, s.id, '\u00b7', pen + 4, 69, 8, 10, 'left', Math.max(4, s.brightness - 4), 'blexmono', 400);
        pen += 13;
      }
      const f = showVal(s);
      const val = f.type === 'pct' ? (f.full || f.text) : f.text;
      const txt = (s.field.startsWith('weather.') ? (val || '--') : (f.full || f.text || '--')).toUpperCase();
      const w = drawMixedText(ctx, hud, design, report, pxFont, s.id, txt, pen, 69, 8, Math.max(12, maxRight - pen), 'left', s.brightness, 'blexmono', 400);
      rec(s, pen, 64, pen + Math.max(12, w), 74);
      pen += w;
    }
  }

  // 3. Upper-right: focal meeting fog-ribbon + markets cluster (right-aligned to x = 533)
  const rightX = 533;
  const mtgTitle = byId.get('mtg_title');
  const mtgIn = byId.get('mtg_in');
  if (mtgTitle || mtgIn) {
    let inW = 0;
    if (mtgIn) {
      const fi = showVal(mtgIn);
      const inTxt = (fi.value === null && fi.text === '--') ? '--' : (mtgIn.field === 'meeting.in' ? fi.text : fi.full || fi.text).toUpperCase();
      inW = drawMixedText(ctx, hud, design, report, pxFont, mtgIn.id, inTxt, rightX, 29, 8.5, 50, 'right', mtgIn.brightness, 'blexmono', 400);
      rec(mtgIn, rightX - Math.max(16, inW), 24, rightX, 35);
    }
    if (mtgTitle) {
      const ft = showVal(mtgTitle);
      const titleTxt = (ft.text && ft.text !== '--' ? ft.text : '--').toUpperCase();
      const sepGap = mtgIn ? inW + 14 : 0;
      if (mtgIn) {
        drawMixedText(ctx, hud, design, report, pxFont, mtgTitle.id, '\u00b7', rightX - inW - 7, 29, 8.5, 8, 'center', Math.max(5, mtgTitle.brightness - 4), 'blexmono', 400);
      }
      const avail = Math.max(40, 146 - sepGap);
      const tw = drawMixedText(ctx, hud, design, report, pxFont, mtgTitle.id, titleTxt, rightX - sepGap, 29, 8.5, avail, 'right', mtgTitle.brightness, 'blexmono', 400);
      rec(mtgTitle, rightX - sepGap - Math.max(20, tw), 24, rightX - sepGap, 35);
    }
  }

  const mktOpen = byId.get('mkt_open');
  if (mktOpen) {
    const f = showVal(mktOpen);
    const txt = `${f.short} ${f.text}`.trim().toUpperCase();
    const w = drawMixedText(ctx, hud, design, report, pxFont, mktOpen.id, txt, rightX, 56, 9, 144, 'right', mktOpen.brightness, 'blexmono', 400);
    rec(mktOpen, rightX - Math.max(30, w), 50, rightX, 62);
  }

  const mktRows: [string, number][] = [['idx1', 73], ['idx2', 87], ['tkr1', 101]];
  for (const [id, y] of mktRows) {
    const s = byId.get(id);
    if (!s) continue;
    const f = showVal(s);
    // For ticker.price, also append the signed % change from data.tickers when available (matching the concept art).
    let valTxt = f.text;
    if (s.field === 'ticker.price' && f.value !== null) {
      const tickers = data.tickers as Record<string, { price?: number; chg?: number }> | undefined;
      const tk = tickers?.[s.params.ticker];
      const pTxt = f.value >= 100 ? f.value.toFixed(1) : f.value.toFixed(2);
      valTxt = typeof tk?.chg === 'number' && Number.isFinite(tk.chg) ? `${pTxt} ${fmtSignedPct(tk.chg)}` : pTxt;
    } else if (s.field === 'index.move' && f.value !== null) {
      valTxt = fmtSignedPct(f.value);
    }
    const valW = drawMixedText(ctx, hud, design, report, pxFont, s.id, valTxt, rightX, y, 8, 102, 'right', s.brightness, 'blexmono', 400);
    const lbl = (f.short || '').toUpperCase();
    const lblMax = Math.max(18, 144 - valW - 6);
    const lblW = drawMixedText(ctx, hud, design, report, pxFont, s.id, lbl, rightX - valW - 6, y, 8, lblMax, 'right', Math.max(5, s.brightness - 3), 'blexmono', 400);
    rec(s, rightX - valW - 6 - lblW, y - 5, rightX, y + 5);
  }

  // 4. Lower-left: 5 dot-matrix usage bars (any numeric complication works seamlessly)
  const barSlots: [string, number][] = [['u1', 154], ['u2', 167], ['u3', 180], ['u4', 193], ['u5', 206]];
  for (const [id, y] of barSlots) {
    const s = byId.get(id);
    if (!s) continue;
    const f = showVal(s);
    const ratio = fieldRatio(s, f, hud);
    const warn = f.value !== null && /^(claude|codex|cursor|agy)\./.test(s.field) && f.value >= 80;
    const lbl = (USAGE_SHORT[s.field] ?? f.short ?? '').toUpperCase();
    const lv = warn ? 15 : s.brightness;
    const valTxt = f.type === 'pct' ? (f.full || f.text) : f.text;
    drawMixedText(ctx, hud, design, report, pxFont, s.id, lbl, 44, y, 7.5, 34, 'left', Math.max(4, lv - 2), 'blexmono', 400);
    drawDotMatrixBar(ctx, hud, design, 82, y, ratio, lv);
    drawMixedText(ctx, hud, design, report, pxFont, s.id, valTxt, 174, y, 7.5, 34, 'right', lv, 'blexmono', 400);
    rec(s, 44, y - 5, 174, y + 5);
  }

  // 5. Bottom-left: borderless 3-line rolling Messages (crisp, bright, CJK-safe, zero text blur)
  const msgsSlot = byId.get('msgs');
  if (msgsSlot) {
    const lines = Math.max(1, Math.min(4, Number(msgsSlot.lines ?? 3)));
    const rows = resolveListRows(msgsSlot.field, data).slice(0, lines);
    const yStart = 234;
    const pitch = 14;
    if (!rows.length) {
      drawMixedText(ctx, hud, design, report, pxFont, msgsSlot.id, '--', 44, yStart, 8, 136, 'left', Math.max(4, msgsSlot.brightness - 8), 'blexmono', 400);
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = yStart + i * pitch;
        const row = rows[i];
        let x = 44;
        const maxRight = 180;
        if (row.mark) {
          drawCodingMark(ctx, hud, design, row.mark, x + 2, y, row.mark === 'waiting' ? 15 : 11);
          x += 9;
        }
        if (row.head) {
          const hw = drawMixedText(ctx, hud, design, report, pxFont, msgsSlot.id, row.head, x, y, 8, Math.max(20, (maxRight - x) * 0.48), 'left', msgsSlot.brightness, 'blexmono', 400);
          x += hw + 4;
        }
        if (row.body && x < maxRight - 8) {
          drawMixedText(ctx, hud, design, report, pxFont, msgsSlot.id, row.body, x, y, 8, maxRight - x, 'left', Math.max(6, msgsSlot.brightness - 3), 'blexmono', 400);
        }
      }
    }
    rec(msgsSlot, 44, yStart - 5, 180, yStart + (lines - 1) * pitch + 6);
  }

  // 6. Bottom-right: borderless 2-line Coding notifications (crisp pixel diamond/check + CJK-safe text)
  if (codingSlot) {
    const lines = Math.max(1, Math.min(3, Number(codingSlot.lines ?? 2)));
    const rows = codingRows.slice(0, lines);
    const yStart = 237;
    const pitch = 16;
    const minLeft = 396;
    if (!rows.length) {
      drawMixedText(ctx, hud, design, report, pxFont, codingSlot.id, '--', rightX, yStart, 8, 136, 'right', Math.max(4, codingSlot.brightness - 8), 'blexmono', 400);
    } else {
      for (let i = 0; i < rows.length; i++) {
        const y = yStart + i * pitch;
        const row = rows[i];
        const lineTxt = row.head ? `${row.head} ${row.body}`.trim() : row.body;
        const markGap = row.mark ? 10 : 0;
        const avail = rightX - minLeft - markGap;
        const lv = row.mark === 'waiting' ? codingSlot.brightness : Math.max(6, codingSlot.brightness - 3);
        const tw = drawMixedText(ctx, hud, design, report, pxFont, codingSlot.id, lineTxt, rightX, y, 8, avail, 'right', lv, 'blexmono', 400);
        if (row.mark) {
          drawCodingMark(ctx, hud, design, row.mark, rightX - tw - 6, y, row.mark === 'waiting' ? 15 : 11);
        }
      }
    }
    rec(codingSlot, minLeft, yStart - 5, rightX, yStart + (lines - 1) * pitch + 6);
  }

  // 7. Bottom-centre: module whisper rail labels above the dotted line and glowing raindrop orb
  const modSlot = byId.get('modules');
  if (modSlot && modules.length) {
    for (let i = 0; i < modules.length; i++) {
      const isBall = i === ball;
      const isActive = i === active;
      const lv = isBall ? 15 : isActive ? 10 : 7;
      drawMixedText(ctx, hud, design, report, pxFont, modSlot.id, modules[i], xs[i], 259, 8.5, 30, 'center', lv, 'robotomono', isBall ? 600 : 400);
    }
    rec(modSlot, Math.max(166, (xs[0] ?? 208) - 16), 253, Math.min(410, (xs[xs.length - 1] ?? 368) + 16), 282);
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
