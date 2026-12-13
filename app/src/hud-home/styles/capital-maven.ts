// Capital Maven (track 1; Eugene, 2026-12-12): Vector Ledger's crisp monochrome aviation-vector
// aesthetic extended with a 24-hour global stock market opening-hours clock (upper left), a compact
// 6-row LLM usage bar stack (lower left), 6 stacked chamfered stock price boxes (right), and wide
// 6-row mirrored bottom message and coding lists around the bottom arc and clear 180x110 centre.
// Zero glow on open glass; Rain Archive Blex Mono 400 small-text floor (>= 4.5 px cap, open counters).
import type { HudContext, HudData, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import { emptyListText, hasCalendar } from '../hud-data';
import { EXCHANGES, isExchange, marketState, sessionsOn, wallClock, wallToUtc, type ExchangeId } from '../exchanges';
import type { HudStyle, HudStyleFrame, HudTextSize, ResolvedSlot } from './types';

export const CAPITAL_MAVEN_ID = 'capital-maven';
export const CAPITAL_MAVEN_NAME = 'Capital Maven';

const W = 576;
const H = 288;
const KEEP_W = 180;
const KEEP_H = 110;

// Default 8 exchanges for the 24-hour market-hours clock, ordered outer ring -> inner ring
// (Asia/Pacific outer, Europe middle, Americas inner).
const DEFAULT_CLOCK_EXCHANGES: ExchangeId[] = ['ASX', 'TSE', 'HKEX', 'SSE', 'XETRA', 'LSE', 'NYSE', 'NASDAQ'];
const CLOCK_SHORT: Partial<Record<ExchangeId, string>> = { NASDAQ: 'NSDQ', EURONEXT: 'PARIS' };
const CLOCK_CITY: Partial<Record<ExchangeId, string>> = {
  ASX: 'Sydney',
  TSE: 'Tokyo',
  HKEX: 'HKEX',
  SSE: 'Shanghai',
  XETRA: 'XETRA',
  LSE: 'LSE',
  NYSE: 'NYSE',
  NASDAQ: 'NSDQ',
  EURONEXT: 'Paris',
};

const BAR_SHORT: Record<string, string> = {
  'claude.5h': 'CL 5H',
  'claude.week': 'CL 1W',
  'claude.fable': 'CL FA',
  'codex.5h': 'CX 5H',
  'codex.week': 'CX 1W',
  'cursor.plan': 'CR PL',
  'cursor.auto': 'CR AU',
  'cursor.api': 'CR AP',
  'agy.gemini.5h': 'AG 5H',
  'agy.gemini.week': 'AG 1W',
  'agy.other.week': 'AG OT',
};

const BAR_IDS = ['use_1', 'use_2', 'use_3', 'use_4', 'use_5', 'use_6'] as const;
const BOX_IDS = ['stk_1', 'stk_2', 'stk_3', 'stk_4', 'stk_5', 'stk_6'] as const;
const HEADER_IDS = new Set(['modules', 'time', 'nyse', 'spxarc']);

// ---- Font metrics & CJK bitmap fallback --------------------------------------------------
type FontMetrics = { family: string; upm: number; cap: number; desc: number; adv: Map<number, number>; wt: number };

const MONO_ADV: Record<string, number> = {};
for (let c = 0x20; c <= 0x7e; c++) MONO_ADV[c.toString(16)] = 600;
MONO_ADV['b0'] = 600;
MONO_ADV['b7'] = 600;
MONO_ADV['2026'] = 600;

function makeMetrics(family: string, upm: number, cap: number, desc: number, advObj: Record<string, number>, wt: number): FontMetrics {
  const adv = new Map<number, number>();
  for (const [hex, u] of Object.entries(advObj)) adv.set(parseInt(hex, 16), u);
  return { family, upm, cap, desc, adv, wt };
}

const BLEX_FALLBACK = makeMetrics('HUDF-blexmono", "HUDF-robotomono", monospace', 1000, 698, -275, MONO_ADV, 400);

function blexMetrics(frame: HudStyleFrame): FontMetrics {
  const vf = frame.hud.VFONTS?.blexmono;
  if (!vf) return BLEX_FALLBACK;
  return makeMetrics(`${vf.family}", "HUDF-robotomono", monospace`, vf.upm, vf.cap, vf.desc, vf.adv, 400);
}

type BitmapGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
type CjkTable = { map: Map<number, BitmapGlyph> };
const cjkCache = new WeakMap<HudRenderer, CjkTable>();

function getCjkTable(hud: HudRenderer): CjkTable {
  const cached = cjkCache.get(hud);
  if (cached) return cached;
  const map = new Map<number, BitmapGlyph>();
  const fonts: HudPixelFont[] = hud.FONTS ? Object.values(hud.FONTS) : [];
  const ordered = [...fonts].sort((a, b) => (a.id === 'terminus' ? -1 : b.id === 'terminus' ? 1 : 0));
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
    if (map.size > 0) break;
  }
  const tbl: CjkTable = { map };
  cjkCache.set(hud, tbl);
  return tbl;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clampLevel = (l: number) => clamp(Math.round(l), 0, 15);
const scaleBright = (slotB: number, target: number, ref = 15) => clampLevel(Math.max(1, (slotB / ref) * target));

function sanitize(str: string, m: FontMetrics, cjk: CjkTable): string {
  let out = '';
  for (const ch of Array.from(String(str ?? ''))) {
    const cp = ch.codePointAt(0)!;
    if (m.adv.has(cp) || cjk.map.has(cp)) out += ch;
  }
  return out;
}

function measureMixed(str: string, m: FontMetrics, cap: number, cjk: CjkTable): number {
  const em = (cap * m.upm) / m.cap;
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
  cap: number,
  align: 'left' | 'center' | 'right',
  maxW: number,
  level: number,
): { width: number; x0: number; x1: number; text: string } {
  const m = blexMetrics(frame);
  const fit = fitMixed(raw, m, cap, maxW, cjk);
  const s = fit.text;
  if (!s) return { width: 0, x0: x, x1: x, text: '' };
  const w = measureMixed(s, m, cap, cjk);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const base = Math.round(y + cap / 2);
  const em = (cap * m.upm) / m.cap;

  ctx.fillStyle = frame.ink(clampLevel(level));
  ctx.font = `400 ${em.toFixed(2)}px "${m.family}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fontKerning = 'none';

  let pen = x0;
  let run = '';
  let runX = pen;
  let hasCjk = false;
  const flush = () => {
    if (!run) return;
    ctx.fillText(run, Math.round(runX), base);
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
  const topY = hasCjk ? Math.min(base - cap, Math.round(y - 6)) : base - cap;
  const botY = hasCjk ? Math.max(base + desc, Math.round(y + 6)) : base + desc;
  report.texts.push({ slot: slotId, text: s, x0, y0: topY, x1: x0 + w, y1: botY, clipped: fit.clipped });
  return { width: w, x0, x1: x0 + w, text: s };
}

// ---- Formatting & time helpers -----------------------------------------------------------
function fmtOpenIn(min: number): string {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) {
    const rem = m % 60;
    return rem >= 15 && h < 10 ? `${h}h${String(rem).padStart(2, '0')}m` : `${h}h`;
  }
  return `${Math.round(h / 24)}d`;
}

function fmtPrice(v: number): string {
  if (Math.abs(v) >= 1000) return v.toFixed(1);
  return v.toFixed(2);
}

function fmtChg(v: number): string {
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function slotFrac(slot: HudSlot, f: ResolvedSlot): number | null {
  if (f.value === null) return null;
  const min = typeof slot.min === 'number' ? slot.min : f.min;
  const max = typeof slot.max === 'number' ? slot.max : f.max;
  if (max <= min) return 0;
  return clamp((f.value - min) / (max - min), 0, 1);
}

function resolveClockTime(frame: HudStyleFrame): { nowMs: number; offsetMin: number; localMin: number } {
  const rawOff = Number(frame.data.utcOffset);
  const offsetMin = Number.isFinite(rawOff) ? Math.round(rawOff * 60) : 0;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(String(frame.data.time ?? ''));
  let localMin = tm ? ((+tm[1] % 24) * 60 + (+tm[2] % 60)) : 0;
  let nowMs = frame.now;
  if (!(nowMs > 1e11)) {
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(frame.data.date ?? ''));
    if (dm) {
      nowMs = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], 0, localMin - offsetMin);
    } else {
      nowMs = Date.UTC(2026, 11, 11, 13, 32) - offsetMin * 60_000;
    }
  }
  if (!tm) {
    const d = new Date(nowMs + offsetMin * 60_000);
    localMin = d.getUTCHours() * 60 + d.getUTCMinutes();
  }
  return { nowMs, offsetMin, localMin };
}

// ---- Default design-v2 layout ------------------------------------------------------------
// Built from Vector Ledger: keeps top rail/clock/NYSE and bottom arc; replaces all 4 dials,
// lower-left box and lower-right bar with one big upper-left market-hours clock, 6 compact
// lower-left LLM usage bars (grouped 1..6), 6 stacked right-side stock boxes (grouped 1..6),
// and wide 6-row mirrored bottom lists.
function rawCapitalMavenDesign(): unknown {
  return {
    version: 2,
    name: CAPITAL_MAVEN_NAME,
    canvas: { w: W, h: H },
    global: {
      ink: '#4dff7a',
      render: 'pixel',
      line: 1,
      font: 'scientifica',
      fontSize: 5.5,
      weight: 900,
      labelFont: 'scientifica',
      labelSize: 6,
      labelWeight: 500,
      glow: false,
      glowSize: 0,
      safe: 3,
      keepClear: { w: KEEP_W, h: KEEP_H },
    },
    slots: [
      // Top bar (digital clock tucked into top-left corner, Vector Ledger rail & NYSE countdown)
      { id: 'modules', kind: 'modules', field: 'modules', params: {}, group: ':rail', x: 288, y: 10, w: 240, scale: 1, line: 0, font: 'robotomono', labelFont: '', weight: 0, mirror: '', brightness: 15, style: 'rail', show: true },
      { id: 'time', kind: 'readout', field: 'time.clock', params: {}, group: 'upperLeft:clock', x: 42, y: 10, w: 72, scale: 2.25, line: 0, font: 'blexmono', labelFont: '', weight: 0, mirror: '', brightness: 14, style: 'plain', show: true, label: false },
      { id: 'nyse', kind: 'readout', field: 'market.open', params: { exchange: 'NYSE' }, group: 'upperRight:readout', x: 522, y: 10, w: 88, scale: 1, line: 0, font: '', labelFont: '', weight: 0, mirror: '', brightness: 13, style: 'label-left', show: true, label: true },

      // Upper-left: compact 24-hour stock market opening-hours clock + single status line below it
      { id: 'mkt_clock', kind: 'dial', field: 'market.open', params: { exchange: 'NYSE' }, group: 'upperLeft:dial', x: 58, y: 74, r: 36, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },

      // Middle-left: compact group of 6 single-row LLM usage bars
      { id: 'use_1', kind: 'bar', field: 'claude.5h', params: {}, group: 'middleLeft:bars', x: 64, y: 144, w: 108, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },
      { id: 'use_2', kind: 'bar', field: 'claude.week', params: {}, group: 'middleLeft:bars', x: 64, y: 153, w: 108, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },
      { id: 'use_3', kind: 'bar', field: 'codex.week', params: {}, group: 'middleLeft:bars', x: 64, y: 162, w: 108, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },
      { id: 'use_4', kind: 'bar', field: 'cursor.plan', params: {}, group: 'middleLeft:bars', x: 64, y: 171, w: 108, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },
      { id: 'use_5', kind: 'bar', field: 'agy.gemini.5h', params: {}, group: 'middleLeft:bars', x: 64, y: 180, w: 108, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },
      { id: 'use_6', kind: 'bar', field: 'agy.gemini.week', params: {}, group: 'middleLeft:bars', x: 64, y: 189, w: 108, h: 3, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'segments', show: true },

      // Middle-right: 6 narrower stacked chamfered stock price boxes
      { id: 'stk_1', kind: 'readout', field: 'ticker.price', params: { ticker: 'NVDA' }, group: 'middleRight:boxes', x: 532, y: 76, w: 68, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'box', show: true, label: true },
      { id: 'stk_2', kind: 'readout', field: 'ticker.price', params: { ticker: '0700.HK' }, group: 'middleRight:boxes', x: 532, y: 86, w: 68, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'box', show: true, label: true },
      { id: 'stk_3', kind: 'readout', field: 'ticker.price', params: { ticker: 'AAPL' }, group: 'middleRight:boxes', x: 532, y: 96, w: 68, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'box', show: true, label: true },
      { id: 'stk_4', kind: 'readout', field: 'ticker.price', params: { ticker: 'MSFT' }, group: 'middleRight:boxes', x: 532, y: 106, w: 68, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'box', show: true, label: true },
      { id: 'stk_5', kind: 'readout', field: 'ticker.price', params: { ticker: 'AMZN' }, group: 'middleRight:boxes', x: 532, y: 116, w: 68, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'box', show: true, label: true },
      { id: 'stk_6', kind: 'readout', field: 'ticker.price', params: { ticker: 'GOOGL' }, group: 'middleRight:boxes', x: 532, y: 126, w: 68, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: '', brightness: 15, style: 'box', show: true, label: true },

      // Lower-left & lower-right wide mirrored lists (6 rows x 178 px each)
      { id: 'msgs', kind: 'list', field: 'feed.messages', params: {}, group: 'lowerLeft:list', x: 99, y: 246, w: 178, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: 'coding', brightness: 15, style: 'left', show: true, lines: 6, title: true },
      { id: 'coding', kind: 'list', field: 'feed.codingMessages', params: {}, group: 'lowerRight:list', x: 477, y: 246, w: 178, scale: 1, line: 0, font: 'blexmono', labelFont: 'blexmono', weight: 400, mirror: 'msgs', brightness: 15, style: 'right', show: true, lines: 6, title: true },

      // Lower-centre Claude 5h arc (exact Vector Ledger arc)
      { id: 'spxarc', kind: 'arc', field: 'claude.5h', params: {}, group: 'lower:arc', x: 288, y: 259, r: 220, scale: 1, line: 0, font: '', labelFont: '', weight: 0, mirror: '', brightness: 11, style: 'segments', show: true, span: 40 },
    ],
  };
}

// ---- 24-hour Vector Market-Hours Clock ---------------------------------------------------
function clockExchangesFor(slot: HudSlot): ExchangeId[] {
  const chosen = slot.params?.exchange;
  if (isExchange(chosen) && !DEFAULT_CLOCK_EXCHANGES.includes(chosen)) {
    return [...DEFAULT_CLOCK_EXCHANGES.slice(0, 7), chosen];
  }
  return DEFAULT_CLOCK_EXCHANGES;
}

function drawMarketHoursClock(
  ctx: HudContext,
  report: HudReport,
  frame: HudStyleFrame,
  cjk: CjkTable,
  slot: HudSlot,
): void {
  const b = clampLevel(slot.brightness);
  const size = frame.textSize ?? 'normal';
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const cx = 58;
  const cy = 72;
  const rOuter = 36;
  const { nowMs, offsetMin, localMin } = resolveClockTime(frame);
  const exchanges = clockExchangesFor(slot);
  const angleOf = (mins: number) => (mins / 1440) * Math.PI * 2 - Math.PI / 2;

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  // Outer 24-hour bezel ring + 24 radial hour ticks (major at 0/6/12/18, medium at 3/9/15/21).
  ctx.strokeStyle = frame.ink(scaleBright(b, 5));
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  for (let h = 0; h < 24; h++) {
    const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
    const major = h % 6 === 0;
    const mid = h % 3 === 0;
    const r0 = major ? rOuter - 3.5 : mid ? rOuter - 2.2 : rOuter - 1.4;
    const r1 = major ? rOuter + 1.4 : rOuter;
    ctx.strokeStyle = frame.ink(scaleBright(b, major ? 10 : mid ? 6 : 4));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Subtle cardinal crosshair inside the dial (aviation vector instrument touch).
  ctx.strokeStyle = frame.ink(scaleBright(b, 2));
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - rOuter + 4, cy);
  ctx.lineTo(cx + rOuter - 4, cy);
  ctx.moveTo(cx, cy - rOuter + 4);
  ctx.lineTo(cx, cy + rOuter - 4);
  ctx.stroke();

  // Four 24-hour cardinal numerals (24 top, 06 right, 12 bottom, 18 left) outside the bezel.
  const numLvl = scaleBright(b, 14);
  const numCap = +(4.6 * k).toFixed(2);
  const numOffY = size === 'normal' ? 6.5 : size === 'large' ? 7.2 : 7.8;
  const numOffX = size === 'normal' ? 4 : 4.5;
  const numMaxW = size === 'normal' ? 14 : 20;
  drawMixedText(ctx, report, frame, cjk, slot.id, '24', cx, cy - rOuter - numOffY, numCap, 'center', numMaxW, numLvl);
  drawMixedText(ctx, report, frame, cjk, slot.id, '06', cx + rOuter + numOffX, cy, numCap, 'left', numMaxW, numLvl);
  drawMixedText(ctx, report, frame, cjk, slot.id, '12', cx, cy + rOuter + numOffY, numCap, 'center', numMaxW, numLvl);
  drawMixedText(ctx, report, frame, cjk, slot.id, '18', cx - rOuter - numOffX, cy, numCap, 'right', numMaxW, numLvl);

  // Concentric trading-session arcs for all 8 exchanges (outer -> inner); track open/next for single status line.
  const radii = [31.5, 28.5, 25.5, 22.5, 19.5, 16.5, 13.5, 10.5];
  const openNames: string[] = [];
  let nextClosed: { id: ExchangeId; toOpen: number } | null = null;

  for (let i = 0; i < exchanges.length; i++) {
    const id = exchanges[i];
    const ex = EXCHANGES[id];
    const state = marketState(nowMs, id);
    const r = radii[i];
    const w = wallClock(nowMs, ex.zone);
    const todaySessions = sessionsOn(id, w.y, w.mo, w.d);
    const spans = todaySessions.length ? todaySessions : ex.sessions;

    if (state.open) {
      openNames.push(CLOCK_SHORT[id] ?? ex.short);
    } else if (!nextClosed || state.toOpen < nextClosed.toOpen) {
      nextClosed = { id, toOpen: state.toOpen };
    }

    for (const [openM, closeM] of spans) {
      const startUtc = wallToUtc(w.y, w.mo, w.d, openM, ex.zone);
      const endUtc = wallToUtc(w.y, w.mo, w.d, closeM, ex.zone);
      const localStart = (((Math.floor(startUtc / 60_000) + offsetMin) % 1440) + 1440) % 1440;
      const localEnd = (((Math.floor(endUtc / 60_000) + offsetMin) % 1440) + 1440) % 1440;
      const a0 = angleOf(localStart);
      let a1 = angleOf(localEnd);
      if (a1 <= a0) a1 += Math.PI * 2;

      ctx.strokeStyle = frame.ink(scaleBright(b, state.open ? 15 : 4));
      ctx.lineWidth = state.open ? 2.0 : 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1);
      ctx.stroke();

      if (!state.open) {
        ctx.strokeStyle = frame.ink(scaleBright(b, 6));
        ctx.lineWidth = 1;
        for (const a of [a0, a1]) {
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * (r - 1.0), cy + Math.sin(a) * (r - 1.0));
          ctx.lineTo(cx + Math.cos(a) * (r + 1.0), cy + Math.sin(a) * (r + 1.0));
          ctx.stroke();
        }
      }
    }
  }

  // Current 24-hour local time hand (bright L15 radial pointer from open centre hub to outer bezel).
  const handA = angleOf(localMin);
  ctx.strokeStyle = frame.ink(scaleBright(b, 15));
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(handA) * 3.0, cy + Math.sin(handA) * 3.0);
  ctx.lineTo(cx + Math.cos(handA) * (rOuter + 0.5), cy + Math.sin(handA) * (rOuter + 0.5));
  ctx.stroke();

  const tipX = cx + Math.cos(handA) * (rOuter + 1.4);
  const tipY = cy + Math.sin(handA) * (rOuter + 1.4);
  const perpX = -Math.sin(handA);
  const perpY = Math.cos(handA);
  ctx.fillStyle = frame.ink(scaleBright(b, 15));
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - Math.cos(handA) * 3.8 + perpX * 1.9, tipY - Math.sin(handA) * 3.8 + perpY * 1.9);
  ctx.lineTo(tipX - Math.cos(handA) * 3.8 - perpX * 1.9, tipY - Math.sin(handA) * 3.8 - perpY * 1.9);
  ctx.closePath();
  ctx.fill();

  // Hollow precision centre hub.
  ctx.fillStyle = frame.ink(0);
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = frame.ink(scaleBright(b, 15));
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Single concise status line right beneath the dial (e.g. "Open: XETRA, LSE · NYSE opens 58m" or "All closed · Sydney opens 3h").
  const statusCap = +(4.8 * k).toFixed(2);
  const statusMaxW = size === 'normal' ? 178 : 186;
  const statusX = size === 'normal' ? 10 : 8;
  const m = blexMetrics(frame);
  let statusLine: string;
  if (openNames.length > 0) {
    const openStr = `Open: ${openNames.join(', ')}`;
    if (nextClosed) {
      const nextName = CLOCK_SHORT[nextClosed.id] ?? EXCHANGES[nextClosed.id].short;
      const dur = fmtOpenIn(nextClosed.toOpen);
      const verbose = `${openStr} \u00b7 ${nextName} opens ${dur}`;
      const compact = `${openStr} \u00b7 ${nextName} ${dur}`;
      statusLine = measureMixed(verbose, m, statusCap, cjk) <= statusMaxW ? verbose : compact;
    } else {
      statusLine = openStr;
    }
  } else if (nextClosed) {
    const nextName = CLOCK_CITY[nextClosed.id] ?? EXCHANGES[nextClosed.id].short;
    statusLine = `All closed \u00b7 ${nextName} opens ${fmtOpenIn(nextClosed.toOpen)}`;
  } else {
    statusLine = 'All closed';
  }
  const statusY = size === 'larger' ? 127 : 128;
  const sRes = drawMixedText(ctx, report, frame, cjk, slot.id, statusLine, statusX, statusY, statusCap, 'left', statusMaxW, scaleBright(b, openNames.length ? 15 : 14));

  report.slots.push({ id: slot.id, kind: slot.kind, box: [statusX, 27, Math.max(108, sRes.x1), statusY + 4] });
}

// Fallback single-value vector dial if the user overrides mkt_clock to a non-market field.
function drawFallbackDial(ctx: HudContext, report: HudReport, frame: HudStyleFrame, cjk: CjkTable, slot: HudSlot): void {
  const f = frame.resolve(slot);
  const b = clampLevel(slot.brightness);
  const cx = 64, cy = 87, r = 34;
  const frac = slotFrac(slot, f);
  const a0 = Math.PI * 0.75, sw = Math.PI * 1.5;
  ctx.save();
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + sw * t;
    const lit = frac !== null && t <= frac + 1e-6;
    ctx.strokeStyle = frame.ink(scaleBright(b, lit ? 15 : 4));
    ctx.lineWidth = lit ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
  drawMixedText(ctx, report, frame, cjk, slot.id, f.full, cx, cy - 2, 10, 'center', 54, b);
  drawMixedText(ctx, report, frame, cjk, slot.id, f.short.toUpperCase(), cx, cy + 20, 5.0, 'center', 54, scaleBright(b, 11));
  report.slots.push({ id: slot.id, kind: slot.kind, box: [cx - r, cy - r, cx + r, cy + r] });
}

// ---- Compact single-row segmented vector bar (Lower left 1..6) ---------------------------
function drawCompactRowBar(
  ctx: HudContext,
  report: HudReport,
  frame: HudStyleFrame,
  cjk: CjkTable,
  slot: HudSlot,
  rowY: number,
): void {
  const f = frame.resolve(slot);
  const b = clampLevel(slot.brightness);
  const size = frame.textSize ?? 'normal';
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const cap = +(4.6 * k).toFixed(2);
  const x0 = size === 'larger' ? 6 : size === 'large' ? 8 : 10;
  const trackX = size === 'larger' ? 42 : size === 'large' ? 38 : 36;
  const trackW = size === 'larger' ? 52 : size === 'large' ? 55 : 58;
  const trackH = 3.5;
  const valRight = size === 'larger' ? 128 : size === 'large' ? 124 : 118;
  const lbl = BAR_SHORT[slot.field] ?? f.short.toUpperCase();

  drawMixedText(ctx, report, frame, cjk, slot.id, lbl, x0, rowY, cap, 'left', trackX - x0 - 2, b);

  // Crisp 10-segment compact Vector Ledger slanted aviation meter.
  const frac = slotFrac(slot, f);
  const segs = 10;
  const gap = 1.6;
  const sw = (trackW - (segs - 1) * gap) / segs;
  const yTop = Math.round(rowY - trackH / 2);
  const litN = frac === null ? 0 : Math.round(frac * segs);
  const isBipolar = f.type === 'chg';
  const midSeg = Math.floor(segs / 2);

  ctx.save();
  for (let i = 0; i < segs; i++) {
    const sx = trackX + i * (sw + gap);
    let lit = false;
    if (frac !== null) {
      if (isBipolar) {
        const cur = Math.round(frac * segs);
        lit = cur >= midSeg ? (i >= midSeg && i < cur) : (i >= cur && i < midSeg);
      } else {
        lit = i < litN;
      }
    }
    ctx.fillStyle = frame.ink(scaleBright(b, lit ? (f.warn ? 15 : 14) : 3));
    ctx.beginPath();
    ctx.moveTo(sx + 0.8, yTop);
    ctx.lineTo(sx + sw + 0.8, yTop);
    ctx.lineTo(sx + sw, yTop + trackH);
    ctx.lineTo(sx, yTop + trackH);
    ctx.closePath();
    ctx.fill();
  }
  const tickX = Math.round(trackX + trackW * (isBipolar ? 0.5 : 0.8));
  ctx.fillStyle = frame.ink(scaleBright(b, 6));
  ctx.fillRect(tickX, yTop + Math.ceil(trackH) + 1, 1, 1);
  ctx.restore();

  const valStr = f.value === null ? '--' : f.full;
  const valLvl = f.value === null ? scaleBright(b, 6) : b;
  drawMixedText(ctx, report, frame, cjk, slot.id, valStr, valRight, rowY, cap, 'right', Math.max(22, valRight - (trackX + trackW) - 2), valLvl);
  report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, rowY - 3.5, valRight, rowY + 3.5] });
}

// ---- Narrow stacked chamfered Vector Ledger stock price box (Right 1..6) -----------------
function drawStockBox(
  ctx: HudContext,
  report: HudReport,
  frame: HudStyleFrame,
  cjk: CjkTable,
  slot: HudSlot,
  y0: number,
  boxH: number,
): void {
  const f = frame.resolve(slot);
  const b = clampLevel(slot.brightness);
  const size = frame.textSize ?? 'normal';
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const lblCap = +(4.6 * k).toFixed(2);
  const priceCap = +(5.4 * k).toFixed(2);
  const chgCap = +(4.8 * k).toFixed(2);
  const x0 = size === 'larger' ? 464 : size === 'large' ? 480 : 496;
  const x1 = size === 'larger' ? 569 : size === 'large' ? 567 : 566;
  const y1 = y0 + boxH;
  const c = 4.5;
  const boxW = x1 - x0;
  const lblMaxW = size === 'normal' ? 46 : boxW - 16;
  const label = (f.short || slot.params?.ticker || '').toUpperCase();
  const m = blexMetrics(frame);
  const lblFit = fitMixed(label, m, lblCap, lblMaxW, cjk).text;
  const lblW = lblFit ? measureMixed(lblFit, m, lblCap, cjk) : 0;
  const notchX0 = x0 + 5;
  const notchX1 = notchX0 + lblW + 3;

  // Narrow chamfered Vector Ledger readout frame with top-left notched label gap.
  ctx.save();
  ctx.strokeStyle = frame.ink(scaleBright(b, f.value === null ? 4 : 8));
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (lblW > 0) {
    ctx.moveTo(notchX1, y0 + 0.5);
    ctx.lineTo(x1 - c, y0 + 0.5);
    ctx.lineTo(x1 - 0.5, y0 + c);
    ctx.lineTo(x1 - 0.5, y1 - 0.5);
    ctx.lineTo(x0 + c, y1 - 0.5);
    ctx.lineTo(x0 + 0.5, y1 - c);
    ctx.lineTo(x0 + 0.5, y0 + 0.5);
    ctx.lineTo(notchX0, y0 + 0.5);
  } else {
    ctx.moveTo(x0 + 0.5, y0 + 0.5);
    ctx.lineTo(x1 - c, y0 + 0.5);
    ctx.lineTo(x1 - 0.5, y0 + c);
    ctx.lineTo(x1 - 0.5, y1 - 0.5);
    ctx.lineTo(x0 + c, y1 - 0.5);
    ctx.lineTo(x0 + 0.5, y1 - c);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.restore();

  if (lblFit) {
    drawMixedText(ctx, report, frame, cjk, slot.id, lblFit, notchX0 + 1.5, y0 + 0.5, lblCap, 'left', lblMaxW, b);
  }

  const tickers = (frame.data.tickers as Record<string, { price?: number; chg?: number }> | undefined) ?? {};
  const valY = y0 + boxH * 0.6;
  if (slot.field === 'ticker.price' && f.value !== null) {
    const tInfo = tickers[slot.params?.ticker ?? ''] ?? tickers[f.short];
    const chg = typeof tInfo?.chg === 'number' && Number.isFinite(tInfo.chg) ? fmtChg(tInfo.chg) : '';
    const priceStr = fmtPrice(f.value);
    const priceMax = size === 'normal' ? (chg ? 35 : 60) : (chg ? Math.round(boxW * 0.52) : boxW - 10);
    const chgMax = size === 'normal' ? 28 : Math.round(boxW * 0.42);
    drawMixedText(ctx, report, frame, cjk, slot.id, priceStr, x0 + 4.5, valY, priceCap, 'left', priceMax, b);
    if (chg) {
      drawMixedText(ctx, report, frame, cjk, slot.id, chg, x1 - 3.5, valY + 0.3, chgCap, 'right', chgMax, b);
    }
  } else {
    const valStr = f.value === null && f.text === '--' ? '--' : f.full;
    const lvl = f.value === null && f.text === '--' ? scaleBright(b, 6) : b;
    drawMixedText(ctx, report, frame, cjk, slot.id, valStr, (x0 + x1) / 2, valY, priceCap, 'center', boxW - 10, lvl);
  }

  report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, y0 - 2.5, x1, y1] });
}

// ---- Wide 6-row mirrored bottom lists (Blex Mono 400 + CJK fallback) ---------------------
type ListItem = { mark?: 'wait' | 'done'; head: string; body: string };

function extractListItems(field: string, data: HudData): ListItem[] {
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = ((field === 'feed.messages' ? data.feed : data.codingFeed) as { from?: string; text?: string }[] | undefined) ?? [];
    return feed.map(m => ({ head: m.from ? `${String(m.from)}:` : '', body: String(m.text ?? '') }));
  }
  if (field === 'feed.coding') {
    const coding = Array.isArray(data.coding) ? (data.coding as { state?: string; ws?: string; text?: string }[]) : [];
    const named = coding.filter(c => (c.ws && c.ws.trim()) || (c.text && c.text.trim()));
    if (!named.length && coding.length > 0) {
      const nWait = coding.filter(c => c.state === 'waiting').length;
      const nDone = coding.length - nWait;
      const out: ListItem[] = [];
      if (nWait > 0) out.push({ mark: 'wait', head: '', body: `${nWait} ${nWait === 1 ? 'session' : 'sessions'} waiting` });
      if (nDone > 0) out.push({ mark: 'done', head: '', body: `${nDone} ${nDone === 1 ? 'session' : 'sessions'} finished` });
      return out;
    }
    return named.map(c => ({ mark: c.state === 'waiting' ? 'wait' : 'done', head: c.ws ? `${String(c.ws)}:` : '', body: String(c.text ?? '') }));
  }
  if (field === 'feed.agenda') {
    const meetings = Array.isArray(data.meetings) ? (data.meetings as { title?: string; inMin?: number }[]) : [];
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(data.time ?? ''));
    const nowMin = tm ? (+tm[1] * 60 + +tm[2]) : 0;
    return meetings.map(m => {
      const mins = ((Math.round(nowMin + (Number(m.inMin) || 0)) % 1440) + 1440) % 1440;
      return { head: `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`, body: String(m.title ?? '') };
    });
  }
  return [];
}

function listCount(field: string, data: HudData, items: ListItem[]): number {
  const counts = data.counts as { messages?: number } | undefined;
  if (field === 'feed.messages' && typeof counts?.messages === 'number' && Number.isFinite(counts.messages)) return counts.messages;
  return items.length;
}

function drawExpandedList(
  ctx: HudContext,
  report: HudReport,
  frame: HudStyleFrame,
  cjk: CjkTable,
  slot: HudSlot,
  x0: number,
  yTop: number,
  w: number,
  rightAlign: boolean,
): void {
  const f = frame.resolve(slot);
  const b = clampLevel(slot.brightness);
  const m = blexMetrics(frame);
  const size = frame.textSize ?? 'normal';
  const k = size === 'larger' ? 1.3 : size === 'large' ? 1.15 : 1;
  const cap = +(4.8 * k).toFixed(2);
  const titleH = size === 'larger' ? 13 : size === 'large' ? 12 : 11;
  const rowH = size === 'larger' ? 14 : size === 'large' ? 12.5 : 11;
  const capLines = size === 'larger' ? 4 : size === 'large' ? 5 : 6;
  const maxLines = clamp(Math.round(typeof slot.lines === 'number' ? slot.lines : 6), 1, capLines);
  const all = extractListItems(slot.field, frame.data);
  const items = all.slice(0, maxLines);

  // Title rule (exact Vector Ledger layout: "MSG ─────── 5" on left, "4 ─────── CODE" on right).
  const titleY = yTop + 3.5;
  const label = f.short.toUpperCase();
  const cnt = slot.field === 'feed.agenda' && !hasCalendar(frame.data) ? '--' : String(listCount(slot.field, frame.data, all));
  const tRes = drawMixedText(ctx, report, frame, cjk, slot.id, label, rightAlign ? x0 + w : x0, titleY, cap, rightAlign ? 'right' : 'left', w * 0.55, b);
  const cRes = drawMixedText(ctx, report, frame, cjk, slot.id, cnt, rightAlign ? x0 : x0 + w, titleY, cap, rightAlign ? 'left' : 'right', w * 0.25, scaleBright(b, 14));
  ctx.save();
  ctx.strokeStyle = frame.ink(scaleBright(b, 5));
  ctx.lineWidth = 1;
  ctx.beginPath();
  const ruleY = Math.round(titleY) + 0.5;
  if (rightAlign) {
    ctx.moveTo(Math.ceil(cRes.x1) + 4, ruleY);
    ctx.lineTo(Math.floor(tRes.x0) - 4, ruleY);
  } else {
    ctx.moveTo(Math.ceil(tRes.x1) + 4, ruleY);
    ctx.lineTo(Math.floor(cRes.x0) - 4, ruleY);
  }
  ctx.stroke();
  ctx.restore();

  const firstY = yTop + titleH + 3.5;
  if (!items.length) {
    drawMixedText(ctx, report, frame, cjk, slot.id, emptyListText(slot.field, frame.data), rightAlign ? x0 + w : x0, firstY, cap, rightAlign ? 'right' : 'left', w, scaleBright(b, 6));
  } else {
    const sp = measureMixed(' ', m, cap, cjk);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const y = firstY + i * rowH;
      const markW = it.mark ? 8 : 0;
      const headFit = it.head ? fitMixed(it.head, m, cap, (w - markW) * 0.45, cjk).text : '';
      const headW = headFit ? measureMixed(headFit, m, cap, cjk) + sp : 0;
      const bodyAvail = Math.max(0, w - markW - headW);
      const bodyFit = it.body && bodyAvail > 6 ? fitMixed(it.body, m, cap, bodyAvail, cjk).text : '';
      const totalW = markW + headW + (bodyFit ? measureMixed(bodyFit, m, cap, cjk) : 0);
      let pen = rightAlign ? x0 + w - totalW : x0;

      if (it.mark) {
        const mx = Math.round(pen + 3);
        ctx.save();
        if (it.mark === 'wait') {
          ctx.fillStyle = frame.ink(b);
          ctx.beginPath();
          ctx.moveTo(mx, y - 2.3);
          ctx.lineTo(mx + 2.3, y);
          ctx.lineTo(mx, y + 2.3);
          ctx.lineTo(mx - 2.3, y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.strokeStyle = frame.ink(scaleBright(b, 13));
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(mx - 2, y);
          ctx.lineTo(mx - 0.5, y + 1.8);
          ctx.lineTo(mx + 2.2, y - 1.8);
          ctx.stroke();
        }
        ctx.restore();
        pen += markW;
      }

      if (headFit) {
        const hRes = drawMixedText(ctx, report, frame, cjk, slot.id, it.head, pen, y, cap, 'left', (w - markW) * 0.45, b);
        pen = hRes.x1 + sp;
      }
      if (it.body && bodyAvail > 6) {
        drawMixedText(ctx, report, frame, cjk, slot.id, it.body, pen, y, cap, 'left', bodyAvail, scaleBright(b, 14));
      }
    }
  }

  report.slots.push({ id: slot.id, kind: slot.kind, box: [x0, yTop, x0 + w, yTop + titleH + maxLines * rowH] });
}

// ---- Main draw() pass --------------------------------------------------------------------
function scaledHeaderDesign(design: HudDesign, headerSlots: HudSlot[], size: HudTextSize): HudDesign {
  if (size === 'normal') return { ...design, slots: headerSlots };
  const isLarger = size === 'larger';
  const k = isLarger ? 1.3 : 1.15;
  const valCap = isLarger ? 6.6 : 5.9;
  const lblCap = isLarger ? 6.0 : 5.5;
  const baseFontSize = design.global.fontSize || 5.5;
  const clockCap = baseFontSize * 2.25;
  return {
    ...design,
    global: { ...design.global, font: 'blexmono', fontSize: valCap, weight: 400, labelFont: 'blexmono', labelSize: lblCap, labelWeight: 400 },
    slots: headerSlots.map(s => {
      const next: HudSlot = { ...s };
      if (s.id === 'time') {
        next.font = s.font || 'blexmono';
        next.scale = clockCap / valCap;
        next.weight = s.weight || design.global.weight;
        return next;
      }
      if (s.id === 'modules') {
        next.font = s.font || 'robotomono';
        next.scale = (baseFontSize * s.scale * k) / valCap;
        next.weight = s.weight || design.global.weight;
        next.y = isLarger ? 11 : 10;
        return next;
      }
      if (s.id === 'nyse') {
        next.font = 'blexmono';
        next.labelFont = 'blexmono';
        next.w = isLarger ? 124 : 108;
        next.x = isLarger ? 506 : 514;
        next.brightness = s.brightness <= 6 ? s.brightness : 14;
        return next;
      }
      if (s.id === 'spxarc') {
        next.font = 'blexmono';
        next.labelFont = 'blexmono';
        next.y = isLarger ? 257 : 258;
        next.brightness = s.brightness <= 6 ? s.brightness : 14;
        if (isLarger && typeof s.span === 'number') next.span = Math.min(s.span, 34);
        return next;
      }
      return next;
    }),
  };
}

function drawCapitalMaven(ctx: HudContext, frame: HudStyleFrame): HudReport {
  const cjk = getCjkTable(frame.hud);
  const size = frame.textSize ?? 'normal';
  const shown = frame.design.slots.filter(s => s.show);
  const byId = new Map<string, HudSlot>(shown.map(s => [s.id, s]));

  // 1. Delegate top bar (modules, time, nyse) and bottom arc (spxarc) to Vector Ledger's exact drawHud().
  const headerDesign = scaledHeaderDesign(frame.design, shown.filter(s => HEADER_IDS.has(s.id)), size);
  const report: HudReport = frame.hud.drawHud(ctx, frame.data, headerDesign);

  // 2. Upper-left: 24-hour stock market opening-hours clock (or vector dial if swapped to a numeric field).
  const clockSlot = byId.get('mkt_clock');
  if (clockSlot) {
    if (clockSlot.field === 'market.open' || clockSlot.field === 'market.close') {
      drawMarketHoursClock(ctx, report, frame, cjk, clockSlot);
    } else {
      drawFallbackDial(ctx, report, frame, cjk, clockSlot);
    }
  }

  // 3. Lower-left: 6 compact single-row LLM usage bars.
  const barYs = size === 'larger'
    ? [140, 151, 162, 173, 184, 195]
    : size === 'large'
    ? [141, 151, 161, 171, 181, 191]
    : [144, 153, 162, 171, 180, 189];
  for (let i = 0; i < BAR_IDS.length; i++) {
    const slot = byId.get(BAR_IDS[i]);
    if (slot) drawCompactRowBar(ctx, report, frame, cjk, slot, barYs[i]);
  }

  // 4. Right side: 6 narrower stacked chamfered stock price boxes.
  const boxH = size === 'larger' ? 25 : size === 'large' ? 24 : 23;
  const boxStep = 29;
  const boxStartY = size === 'larger' ? 27 : size === 'large' ? 28 : 29;
  for (let i = 0; i < BOX_IDS.length; i++) {
    const slot = byId.get(BOX_IDS[i]);
    if (slot) drawStockBox(ctx, report, frame, cjk, slot, boxStartY + i * boxStep, boxH);
  }

  // 5. Bottom-left & bottom-right wide mirrored lists.
  const listW = size === 'larger' ? 192 : size === 'large' ? 190 : 178;
  const listLeftX = size === 'larger' ? 4 : size === 'large' ? 6 : 10;
  const listRightX = size === 'normal' ? 388 : (576 - listLeftX - listW);
  const listY = size === 'larger' ? 207 : 208;
  const msgsSlot = byId.get('msgs');
  if (msgsSlot) drawExpandedList(ctx, report, frame, cjk, msgsSlot, listLeftX, listY, listW, false);
  const codingSlot = byId.get('coding');
  if (codingSlot) drawExpandedList(ctx, report, frame, cjk, codingSlot, listRightX, listY, listW, true);

  // Boundary checks (preserve any warnings from headerDesign too).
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

export function capitalMaven(hud: HudRenderer): HudStyle {
  const design: HudDesign = hud.validateDesign(rawCapitalMavenDesign());
  return {
    id: CAPITAL_MAVEN_ID,
    name: CAPITAL_MAVEN_NAME,
    track: 1,
    design,
    resetLabel: CAPITAL_MAVEN_NAME,
    draw: drawCapitalMaven,
  };
}
