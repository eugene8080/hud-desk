// Shared Track 1 (Vector Ledger & Capital Maven) fixed-geometry scaled text renderer for Large (+15%) and
// Larger (+30%). Keeps every box, dial, bar, arc, rail line, and list footprint at exact Normal geometry and
// brightness while growing only the small text inside (switching Scientifica pixel text to smooth Blex Mono 400
// with bundled CJK bitmap fallback, dropping list rows to fit, and shortening single lines with '…').
import type { HudContext, HudDesign, HudPixelFont, HudRenderer, HudReport, HudSlot } from '../hud-pure.mjs';
import type { HudStyleFrame, HudTextSize, ResolvedSlot } from './types';

const W = 576;
const H = 288;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lvl = (b: number, d: number) => clamp(Math.round(b + d), 0, 15);
const dim = (b: number) => clamp(Math.round(b * 0.4), 1, 15);
const up = (s: string) => String(s).toUpperCase();
const frac = (v: number, min: number, max: number) => clamp((v - min) / (max - min), 0, 1);

type CjkGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
const cjkCache = new WeakMap<HudRenderer, Map<number, CjkGlyph>>();

export function getTrack1CjkTable(hud: HudRenderer): Map<number, CjkGlyph> {
  const cached = cjkCache.get(hud);
  if (cached) return cached;
  const map = new Map<number, CjkGlyph>();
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
  cjkCache.set(hud, map);
  return map;
}

// Pixel-exact drawing primitives matching hud-pure.mjs makeG(..., smooth=false) so every non-text chrome pixel
// (dial ticks, bar segments, chamfered box frames, arc ticks, rail line & ball) matches Normal exactly.
function makePixelG(ctx: HudContext, frame: HudStyleFrame) {
  let w = 1;
  const stamp = (x: number, y: number) => {
    const o = (w - 1) >> 1;
    ctx.fillRect(x - o, y - o, w, w);
  };
  const G = {
    set(level: number, width = 1) {
      const c = frame.ink(clamp(Math.round(level), 0, 15));
      ctx.fillStyle = c;
      ctx.strokeStyle = c;
      w = Math.max(1, Math.round(width));
      ctx.lineWidth = w;
    },
    line(x1: number, y1: number, x2: number, y2: number) {
      let ax = Math.round(x1), ay = Math.round(y1);
      const bx = Math.round(x2), by = Math.round(y2), o = (w - 1) >> 1;
      if (ay === by) { ctx.fillRect(Math.min(ax, bx) - o, ay - o, Math.abs(bx - ax) + w, w); return; }
      if (ax === bx) { ctx.fillRect(ax - o, Math.min(ay, by) - o, w, Math.abs(by - ay) + w); return; }
      const dx = Math.abs(bx - ax), sx = ax < bx ? 1 : -1;
      const dy = -Math.abs(by - ay), sy = ay < by ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        stamp(ax, ay);
        if (ax === bx && ay === by) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; ax += sx; }
        if (e2 <= dx) { err += dx; ay += sy; }
      }
    },
    arc(cx: number, cy: number, r: number, a0: number, a1: number) {
      if (a1 < a0) [a0, a1] = [a1, a0];
      const n = Math.max(2, Math.ceil((a1 - a0) * r * 2));
      const pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * i / n;
        const p: [number, number] = [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)];
        const q = pts[pts.length - 1];
        if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p);
      }
      let out = pts;
      if (w === 1 && pts.length > 2) {
        out = [pts[0]];
        for (let i = 1; i < pts.length - 1; i++) {
          const a = out[out.length - 1], c = pts[i + 1];
          if (Math.abs(a[0] - c[0]) === 1 && Math.abs(a[1] - c[1]) === 1) continue;
          out.push(pts[i]);
        }
        out.push(pts[pts.length - 1]);
      }
      for (const p of out) stamp(p[0], p[1]);
    },
    fillPoly(pts: [number, number][]) {
      let y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      for (let j = Math.ceil(y0); j <= Math.floor(y1); j++) {
        const xs: number[] = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= j && b[1] > j) || (b[1] <= j && a[1] > j)) {
            xs.push(a[0] + (j - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
          }
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const i0 = Math.ceil(xs[k] - 1e-9), i1 = Math.floor(xs[k + 1] + 1e-9);
          if (i1 >= i0) ctx.fillRect(i0, j, i1 - i0 + 1, 1);
        }
      }
    },
    poly(pts: [number, number][], close: boolean) {
      for (let i = 0; i + 1 < pts.length; i++) G.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (close) G.line(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]);
    },
    clear(pts: [number, number][]) {
      const f = ctx.fillStyle;
      ctx.fillStyle = '#000';
      G.fillPoly(pts);
      ctx.fillStyle = f;
    },
  };
  return G;
}

function chamfer(x0: number, y0: number, x1: number, y1: number, c: number): [number, number][] {
  return [[x0 + c, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1], [x0, y1], [x0, y0 + c]];
}

type OutFont = { id: 'blexmono' | 'robotomono'; cap: number; wt: number; shrink?: boolean };

function textWidth(str: string, F: OutFont, hud: HudRenderer, cjk: Map<number, CjkGlyph>): number {
  const vf = hud.VFONTS[F.id];
  const em = F.cap * vf.upm / vf.cap;
  const adv0 = vf.adv['30'] ?? vf.upm * 0.6;
  let w = 0;
  for (const ch of Array.from(String(str))) {
    const cp = ch.codePointAt(0)!;
    const u = vf.adv[cp.toString(16)];
    if (typeof u === 'number') { w += (u / vf.upm) * em; continue; }
    const g = cjk.get(cp);
    if (g) { w += g.adv; continue; }
    w += (cp >= 0x1100 ? vf.upm : adv0) / vf.upm * em;
  }
  return w;
}

function fitStr(raw: string, F: OutFont, maxW: number, hud: HudRenderer, cjk: Map<number, CjkGlyph>): { s: string; clipped: boolean } {
  const s = String(raw);
  if (!(maxW > 0) || textWidth(s, F, hud, cjk) <= maxW) return { s, clipped: false };
  const weather = hud.fitWeatherSummary(s, maxW, text => textWidth(text, F, hud, cjk));
  if (weather) return weather;
  const ell = '\u2026';
  const cs = Array.from(s);
  while (cs.length && textWidth(cs.join('').trimEnd() + ell, F, hud, cjk) > maxW) cs.pop();
  return { s: cs.length ? cs.join('').trimEnd() + ell : '', clipped: true };
}

function inkRgba(hex: string, level: number, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x4dff7a;
  const k = clamp(Math.round(level), 0, 15) / 15;
  return `rgba(${Math.round(((n >> 16) & 255) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)},${alpha})`;
}

function drawOutText(
  ctx: HudContext,
  frame: HudStyleFrame,
  report: HudReport,
  cjk: Map<number, CjkGlyph>,
  slotId: string,
  raw: string,
  x: number,
  y: number,
  F: OutFont,
  level: number,
  align: 'left' | 'center' | 'right' = 'center',
  maxW = 0,
): number {
  const hud = frame.hud;
  let Fs = F;
  if (F.shrink && maxW > 0) {
    const tw = textWidth(raw, F, hud, cjk);
    if (tw > maxW) Fs = { ...F, cap: Math.max(F.cap * 0.7, F.cap * maxW / tw) };
  }
  const weather = hud.fitWeatherSummary(raw, maxW, text => textWidth(text, Fs, hud, cjk));
  if (weather && weather.scale < 1) Fs = { ...Fs, cap: Fs.cap * weather.scale };
  const fit = weather ?? fitStr(raw, Fs, maxW, hud, cjk);
  const s = fit.s;
  if (!s) return 0;
  const vf = hud.VFONTS[Fs.id];
  const em = Fs.cap * vf.upm / vf.cap;
  const w = textWidth(s, Fs, hud, cjk);
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const base = Math.round(y + Fs.cap / 2);
  const clampedLvl = clamp(Math.round(level), 0, 15);
  const solidInk = frame.ink(clampedLvl);
  const boostInk = clampedLvl >= 12 ? inkRgba(frame.design.global.ink, clampedLvl, 0.55) : '';

  ctx.fillStyle = solidInk;
  ctx.font = `${Math.round(Fs.wt)} ${em.toFixed(2)}px "${vf.family}"`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fontKerning = 'none';

  let pen = x0;
  let buf = '';
  let bufX = pen;
  let hasCjk = false;
  const flush = () => {
    if (!buf) return;
    ctx.fillStyle = solidInk;
    ctx.fillText(buf, bufX, base);
    if (boostInk) {
      ctx.fillStyle = boostInk;
      ctx.fillText(buf, bufX, base);
      ctx.fillStyle = solidInk;
    }
    buf = '';
  };
  for (const ch of Array.from(s)) {
    const cp = ch.codePointAt(0)!;
    const u = vf.adv[cp.toString(16)];
    if (typeof u === 'number') {
      if (!buf) bufX = pen;
      buf += ch;
      pen += (u / vf.upm) * em;
    } else {
      flush();
      const g = cjk.get(cp);
      if (g) {
        hasCjk = true;
        const gx = Math.round(pen + g.xo);
        const gy = Math.round(y - g.h / 2);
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
        pen += g.adv;
      }
    }
  }
  flush();

  const desc = /[gjpqy,;]/.test(s) ? Math.abs(vf.desc) / vf.upm * em : 0;
  const y0 = hasCjk ? Math.min(base - Fs.cap, Math.round(y - 6)) : base - Fs.cap;
  const y1 = hasCjk ? Math.max(base + desc, Math.round(y + 6)) : base + desc;
  report.texts.push({ slot: slotId, text: s, x0, y0, x1: x0 + w, y1, clipped: fit.clipped });
  return w;
}

function rangeOf(s: HudSlot, f: ResolvedSlot): [number, number] {
  const min = typeof s.min === 'number' && Number.isFinite(s.min) ? s.min : f.min;
  const max = typeof s.max === 'number' && Number.isFinite(s.max) ? s.max : f.max;
  return max > min ? [min, max] : [min, min + 1];
}

type SlotZones = { hi?: [number, number]; lo?: [number, number] };
function fieldZones(f: ResolvedSlot): SlotZones | null {
  return (f as ResolvedSlot & { zones?: SlotZones | null }).zones ?? null;
}

function zoneOf(f: ResolvedSlot, min: number, max: number): [number, number] | null {
  const fz = fieldZones(f);
  const z = fz && (fz.hi || fz.lo);
  return z ? [frac(z[0], min, max), frac(z[1], min, max)] : null;
}

function fmtDur(m: number): string {
  if (!Number.isFinite(m) || m < 0) return '--';
  m = Math.round(m);
  if (m < 60) return `${m}M`;
  if (m < 1440) return `${Math.floor(m / 60)}H${String(m % 60).padStart(2, '0')}`;
  return `${Math.floor(m / 1440)}D${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}`;
}

function fmtHM(min: number): string {
  min = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

function endLabel(f: ResolvedSlot, v: number): string {
  if (f.type === 'dur') return fmtDur(v);
  if (f.type === 'clock') return fmtHM(v);
  if (f.type === 'chg') return `${v > 0 ? '+' : ''}${v}`;
  return String(Math.round(v * 100) / 100);
}

// Measure text width in Normal Scientifica (5 px/char) for matching Normal box widths.
function normalPixelW(str: string): number {
  return Array.from(String(str)).length * 5;
}

type ListItem = { mark?: 'wait' | 'done'; head: string; body: string };
function extractListItems(field: string, d: Record<string, unknown>): ListItem[] {
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = (field === 'feed.messages' ? d.feed : d.codingFeed) as { from?: string; text?: string }[] | undefined;
    return (feed ?? []).map(m => ({ head: `${String(m.from ?? '')}:`, body: String(m.text ?? '') }));
  }
  if (field === 'feed.coding') {
    return ((d.coding as { state?: string; ws?: string; text?: string }[] | undefined) ?? []).map(c => ({
      mark: c.state === 'waiting' ? 'wait' : 'done',
      head: String(c.ws ?? ''),
      body: String(c.text ?? ''),
    }));
  }
  if (field === 'feed.agenda') {
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(d.time ?? ''));
    const now = tm ? (+tm[1] * 60 + +tm[2]) : 0;
    return ((d.meetings as { title?: string; inMin?: number }[] | undefined) ?? []).map(m => ({
      head: fmtHM(now + (Number(m.inMin) || 0)),
      body: String(m.title ?? ''),
    }));
  }
  return [];
}

function listCount(field: string, d: Record<string, unknown>, items: ListItem[]): number {
  const counts = d.counts as { messages?: number } | undefined;
  if (field === 'feed.messages' && typeof counts?.messages === 'number' && Number.isFinite(counts.messages)) return counts.messages;
  return items.length;
}

export function drawTrack1Scaled(
  ctx: HudContext,
  frame: HudStyleFrame,
  design: HudDesign,
  size: HudTextSize,
): HudReport {
  const isLarger = size === 'larger';
  const k = isLarger ? 1.3 : 1.15;
  const valCap = isLarger ? 7.0 : 6.2;
  const lblCap = isLarger ? 6.0 : 5.5;
  const baseFontSize = design.global.fontSize || 5.5;
  const cjk = getTrack1CjkTable(frame.hud);
  const G = makePixelG(ctx, frame);
  const R: HudReport = { slots: [], texts: [], warnings: [] };

  const textLvl = (b: number, _boost = 0) => (b <= 6 ? b : 15);
  const valFont = (cap = valCap, shrink = false): OutFont => ({ id: 'blexmono', cap, wt: 400, shrink });
  const lblFont = (cap = lblCap): OutFont => ({ id: 'blexmono', cap, wt: 400 });

  // Clear once up front; never let a delegated drawHud() call wipe previously drawn slots.
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);
  const noClearCtx: HudContext = {
    get fillStyle() { return ctx.fillStyle; },
    set fillStyle(v) { ctx.fillStyle = v; },
    get strokeStyle() { return ctx.strokeStyle; },
    set strokeStyle(v) { ctx.strokeStyle = v; },
    get lineWidth() { return ctx.lineWidth; },
    set lineWidth(v) { ctx.lineWidth = v; },
    get font() { return ctx.font; },
    set font(v) { ctx.font = v; },
    get textBaseline() { return ctx.textBaseline; },
    set textBaseline(v) { ctx.textBaseline = v; },
    get textAlign() { return ctx.textAlign; },
    set textAlign(v) { ctx.textAlign = v; },
    get fontKerning() { return ctx.fontKerning; },
    set fontKerning(v) { ctx.fontKerning = v; },
    get lineCap() { return ctx.lineCap; },
    set lineCap(v) { ctx.lineCap = v; },
    get lineJoin() { return ctx.lineJoin; },
    set lineJoin(v) { ctx.lineJoin = v; },
    save() { ctx.save(); },
    restore() { ctx.restore(); },
    fillRect(x, y, w, h) {
      if (x === 0 && y === 0 && w === W && h === H) return;
      ctx.fillRect(x, y, w, h);
    },
    beginPath() { ctx.beginPath(); },
    moveTo(x, y) { ctx.moveTo(x, y); },
    lineTo(x, y) { ctx.lineTo(x, y); },
    arc(x, y, r, s0, e0) { ctx.arc(x, y, r, s0, e0); },
    closePath() { ctx.closePath(); },
    stroke() { ctx.stroke(); },
    fill() { ctx.fill(); },
    fillText(str, x, y) { ctx.fillText(str, x, y); },
  };

  for (const s of design.slots) {
    if (!s.show) continue;

    // 1. Hero clock stays fixed size & position (crisp L15 contrast at Large/Larger).
    if (s.id === 'time') {
      const fTime = frame.resolve(s);
      const clockCap = baseFontSize * s.scale;
      drawOutText(ctx, frame, R, cjk, s.id, fTime.full, s.x, s.y, { id: 'blexmono', cap: clockCap, wt: 400 }, textLvl(s.brightness), 'center', Number(s.w ?? 84));
      R.slots.push({ id: s.id, kind: s.kind, box: [s.x - Number(s.w ?? 84) / 2, s.y - clockCap / 2, s.x + Number(s.w ?? 84) / 2, s.y + clockCap / 2 + 3] });
      continue;
    }

    // 2. Module tape: exact Normal rail line, ticks, ball position & width; scaled Roboto Mono labels.
    if (s.kind === 'modules') {
      const line = s.line || design.global.line;
      const w = Number(s.w ?? 240);
      const b = s.brightness;
      const mods = (frame.rail.modules.length ? frame.rail.modules : ['CODE']).map(String);
      const n = mods.length;
      const sp = w / n;
      const x0 = Math.round(s.x - w / 2);
      const normalVh = baseFontSize * s.scale;
      const railCap = +(normalVh * k).toFixed(2);
      const V: OutFont = { id: 'robotomono', cap: railCap, wt: 600 };
      const sel = clamp(Math.round(frame.rail.module), 0, n - 1);
      const ball = clamp(Math.round(frame.rail.ball), 0, n - 1);
      const px = (i: number) => x0 + sp * (i + 0.5);
      const textY = isLarger ? s.y - 0.5 : s.y;

      for (let i = 0; i < n; i++) {
        const on = i === sel;
        const tLvl = on ? 15 : 14;
        const tw = drawOutText(ctx, frame, R, cjk, s.id, mods[i], px(i), textY, V, tLvl, 'center', sp - 8);
        if (on) {
          const x = Math.round(px(i));
          const e = Math.round(tw / 2 + 4);
          const hh = Math.round(normalVh / 2 + 2);
          G.set(lvl(b, 2), line);
          G.poly([[x - e + 3, s.y - hh], [x - e, s.y - hh + 3], [x - e, s.y + hh]], false);
          G.poly([[x + e - 3, s.y + hh], [x + e, s.y + hh - 3], [x + e, s.y - hh]], false);
        }
      }
      // Exact Normal rail line, ticks, and slanted ball block.
      const ry = Math.round(s.y + normalVh / 2 + 6);
      const bx = x0 + sp * (ball + 0.5);
      if (s.style === 'caret') {
        G.set(lvl(b, 2), 1);
        const tri: [number, number][] = [[bx, ry - 1], [bx - 4, ry + 5], [bx + 4, ry + 5]];
        G.fillPoly(tri);
        G.poly(tri, true);
        R.slots.push({ id: s.id, kind: s.kind, box: [x0, s.y - normalVh / 2 - 3, x0 + w, ry + 5] });
      } else {
        G.set(dim(b), line);
        G.line(x0, ry, x0 + w, ry);
        for (let i = 0; i < n; i++) G.line(px(i), ry + 1, px(i), ry + 2);
        const half = Math.max(5, sp * 0.22);
        G.set(lvl(b, 2), 1);
        const blk: [number, number][] = [[bx - half + 2, ry - 2], [bx + half + 2, ry - 2], [bx + half - 1, ry + 2], [bx - half - 1, ry + 2]];
        G.fillPoly(blk);
        G.poly(blk, true);
        R.slots.push({ id: s.id, kind: s.kind, box: [x0, s.y - normalVh / 2 - 3, x0 + w, ry + 3] });
      }
      continue;
    }

    const f = frame.resolve(s);
    const line = s.line || design.global.line;
    const b = s.brightness;

    // 3. Dial: exact Normal ring segments/arc/needle at (s.x, s.y, s.r); scaled smooth Blex Mono text inside.
    if (s.kind === 'dial' && f.type !== 'cond') {
      const r = Number(s.r ?? 18), cx = s.x, cy = s.y;
      const [min, max] = rangeOf(s, f);
      const A0 = Math.PI * 0.75, SW = Math.PI * 1.5, ang = (t: number) => A0 + SW * t;
      const tv = f.value === null ? null : frac(f.value, min, max);
      const z = zoneOf(f, min, max);
      const t0 = f.type === 'chg' && min < 0 && max > 0 ? frac(0, min, max) : 0;
      const lo = tv === null ? 0 : Math.min(t0, tv), hi = tv === null ? -1 : Math.max(t0, tv);
      const hot = lvl(b, f.warn ? 4 : 2);
      const P = (a: number, rad: number): [number, number] => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
      let outer = r;
      if (s.style === 'segments') {
        const n = clamp(Math.round(r * 1.1), 12, 48), Lt = Math.max(3, Math.round(r * 0.22));
        for (let i = 0; i <= n; i++) {
          const t = i / n, a = ang(t);
          const lit = tv !== null && t >= lo - 1e-9 && t <= hi + 1e-9 && (hi > lo || t0 === 0);
          const long = (z && t >= z[0] - 1e-9 && t <= z[1] - 1e-9 ? 2 : 0) + (t0 && Math.abs(t - t0) < 0.5 / n ? 2 : 0);
          G.set(lit ? hot : dim(b), lit ? line : 1);
          const [x1, y1] = P(a, r - Lt - long), [x2, y2] = P(a, r);
          G.line(x1, y1, x2, y2);
        }
      } else {
        G.set(dim(b), 1); G.arc(cx, cy, r, A0, A0 + SW);
        for (const tm of [0, 0.25, 0.5, 0.75, 1]) {
          const [x1, y1] = P(ang(tm), r), [x2, y2] = P(ang(tm), r - (tm === t0 ? 5 : 3));
          G.line(x1, y1, x2, y2);
        }
        if (z && z[1] > z[0]) { G.set(b, line); G.arc(cx, cy, r + 2 + line, ang(z[0]), ang(z[1])); outer = r + 2 + line * 2; }
        if (tv !== null) {
          if (s.style === 'arc') { if (hi > lo) { G.set(hot, line + 1); G.arc(cx, cy, r - 2 - line, ang(lo), ang(hi)); } }
          else { G.set(hot, line); const [x1, y1] = P(ang(tv), r * 0.45), [x2, y2] = P(ang(tv), r - 2); G.line(x1, y1, x2, y2); }
        }
      }
      const dialValCap = isLarger ? 6.4 : 5.8;
      const dialLblCap = isLarger ? 5.8 : 5.4;
      drawOutText(ctx, frame, R, cjk, s.id, f.text, cx, cy, valFont(dialValCap, true), textLvl(b, 3), 'center', 2 * (r - 4));
      const ly = Math.round(cy + r * 0.71 + 2 + 3.5);
      const maxLblW = Math.min(r * 2.6, Math.min(cx, W - cx) * 2 - 2);
      drawOutText(ctx, frame, R, cjk, s.id, up(f.short), cx, ly, lblFont(dialLblCap), textLvl(b, 2), 'center', maxLblW);
      R.slots.push({ id: s.id, kind: s.kind, box: [cx - outer, cy - outer, cx + outer, Math.max(cy + outer, ly + 4.5)] });
      continue;
    }

    // 4. Readout (label-left, plain, box): exact Normal box dimensions (bw, bh) and position; scaled smooth text inside.
    if (s.kind === 'readout' && s.style !== 'icon') {
      const maxW = Number(s.w ?? 120);
      if (s.style === 'label-left') {
        const L = lblFont();
        const V = valFont();
        const lab = up(f.short);
        const lw = s.label ? textWidth(lab, L, frame.hud, cjk) + 4 : 0;
        const valRoom = Math.max(16, maxW - lw);
        const vs = fitStr(f.full, V, valRoom, frame.hud, cjk).s;
        const total = lw + textWidth(vs, V, frame.hud, cjk);
        const x0 = Math.round(s.x - total / 2);
        if (s.label) drawOutText(ctx, frame, R, cjk, s.id, lab, x0, s.y, L, textLvl(b, 1), 'left', maxW * 0.55);
        drawOutText(ctx, frame, R, cjk, s.id, f.full, x0 + lw, s.y, V, textLvl(b, 3), 'left', valRoom);
        R.slots.push({ id: s.id, kind: s.kind, box: [s.x - maxW / 2, s.y - 5, s.x + maxW / 2, s.y + 6] });
        continue;
      }
      if (s.style === 'plain') {
        const L = lblFont();
        const V = valFont();
        if (s.label) drawOutText(ctx, frame, R, cjk, s.id, up(f.short), s.x, s.y - 3.5 - 3 - L.cap / 2, L, textLvl(b, 2), 'center', maxW);
        drawOutText(ctx, frame, R, cjk, s.id, f.full, s.x, s.y, V, textLvl(b, 3), 'center', maxW);
        R.slots.push({ id: s.id, kind: s.kind, box: [s.x - maxW / 2, s.y - 4, s.x + maxW / 2, s.y + 6] });
        continue;
      }
      // box: exact Normal Scientifica frame dimensions (bw = max(s.w, normalLabelW + 16), bh = 21 with label, 16 without).
      const pad = 5, c = 4;
      const normalLab = s.label ? up(f.short) : '';
      const normalLw = normalLab ? normalPixelW(normalLab) : 0;
      const tp = normalLab ? 5 : 0; // Math.ceil(7 / 2) + 1 in Normal Scientifica
      const bw = Math.round(Math.max(maxW, normalLab ? normalLw + 2 * c + 8 : 0));
      const bh = Math.round(7 + 2 * pad - 1 + tp); // exact Normal 21 px (or 16 px without label)
      const x0 = Math.round(s.x - bw / 2), y0 = Math.round(s.y - bh / 2), x1 = x0 + bw, y1 = y0 + bh;
      const lit = lvl(b, f.warn ? 4 : 0);
      const L = lblFont(isLarger ? 5.8 : 5.4);
      const V = valFont(valCap);
      let lab = normalLab;
      const labMaxW = Math.max(16, bw - c - 12);
      if (lab && textWidth(lab, L, frame.hud, cjk) > labMaxW && lab.includes(' ')) {
        lab = lab.split(' ')[0];
      }
      const labFit = lab ? fitStr(lab, L, labMaxW, frame.hud, cjk).s : '';
      const lw = labFit ? textWidth(labFit, L, frame.hud, cjk) : 0;

      G.set(lit, f.warn ? line + 1 : line);
      if (labFit) {
        const gx0 = x0 + c + 2;
        const gx1 = Math.min(x1 - 2, Math.round(gx0 + lw + 4));
        G.poly([[gx1, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1], [x0, y1], [x0, y0 + c], [x0 + c, y0], [gx0, y0]], false);
        drawOutText(ctx, frame, R, cjk, s.id, labFit, gx0 + 2, y0, L, textLvl(b, 2), 'left', labMaxW);
      } else {
        G.poly(chamfer(x0, y0, x1, y1, c), true);
      }
      let valStr = f.full;
      const valMaxW = bw - 8;
      if (valStr.endsWith('%') && textWidth(valStr, V, frame.hud, cjk) > valMaxW) valStr = valStr.slice(0, -1);
      drawOutText(ctx, frame, R, cjk, s.id, valStr, s.x, y0 + tp + pad + 3, V, textLvl(b, 3), 'center', valMaxW);
      R.slots.push({ id: s.id, kind: s.kind, box: [x0, y0 - (labFit ? L.cap / 2 : 0), x1, y1] });
      continue;
    }

    // 5. Bar: exact Normal bar segments/cells/solid/ticks at (s.x, s.y, s.w, s.h); scaled text above.
    if (s.kind === 'bar') {
      const w = Number(s.w ?? 120), h = Math.max(2, Number(s.h ?? 6));
      const x0 = Math.round(s.x - w / 2), y0 = Math.round(s.y - h / 2);
      const [min, max] = rangeOf(s, f);
      const t = f.value === null ? null : frac(f.value, min, max);
      const t0 = f.type === 'chg' && min < 0 && max > 0 ? frac(0, min, max) : 0;
      const lo = t === null ? 0 : Math.min(t0, t), hi = t === null ? 0 : Math.max(t0, t);
      const hot = lvl(b, f.warn ? 4 : 2);
      const L = lblFont();
      const V = valFont();
      const th = Math.max(L.cap, V.cap);
      const ly = y0 - 4 - th / 2;
      let lbl = up(f.short);
      let val = f.full;
      if (textWidth(lbl, L, frame.hud, cjk) > w * 0.48 && lbl.includes(' ')) {
        lbl = frame.hud.FIELD[s.field]?.group === 'LLM usage' ? lbl.replace(/ /g, '') : lbl.split(' ')[0];
      }
      if (val.endsWith('%') && textWidth(val, V, frame.hud, cjk) > w * 0.50) val = val.slice(0, -1);
      drawOutText(ctx, frame, R, cjk, s.id, lbl, x0, ly, L, textLvl(b, 2), 'left', w * 0.48);
      drawOutText(ctx, frame, R, cjk, s.id, val, x0 + w, ly, V, textLvl(b, 3), 'right', w * 0.50);

      if (s.style === 'segments') {
        const n = clamp(Math.round(w / 7), 4, 40), gap = 2, cw = (w - gap * (n - 1)) / n, sk = Math.min(h * 0.6, cw * 0.45);
        for (let i = 0; i < n; i++) {
          const a = x0 + i * (cw + gap), c0 = i / n, c1 = (i + 1) / n;
          const lit = t !== null && hi > lo && c1 > lo + 1e-9 && c0 < hi - 1e-9;
          const pts: [number, number][] = [[a + sk, y0], [a + cw - 1, y0], [a + cw - 1 - sk, y0 + h - 1], [a, y0 + h - 1]];
          if (lit) { G.set(hot); G.fillPoly(pts); G.poly(pts, true); } else { G.set(dim(b), 1); G.poly(pts, true); }
        }
      } else if (s.style === 'cells') {
        const gap = 2, cw = (w - gap * 9) / 10;
        for (let i = 0; i < 10; i++) {
          const a = Math.round(x0 + i * (cw + gap)), fill = t === null ? 0 : clamp(t * 10 - i, 0, 1);
          G.set(fill > 0 ? b : dim(b), 1); G.poly([[a, y0], [a + cw - 1, y0], [a + cw - 1, y0 + h - 1], [a, y0 + h - 1]], true);
          if (fill > 0) { G.set(hot); G.fillPoly([[a + 1, y0 + 1], [a + 1 + (cw - 3) * fill, y0 + 1], [a + 1 + (cw - 3) * fill, y0 + h - 2], [a + 1, y0 + h - 2]]); }
        }
      } else {
        G.set(b, line); G.poly([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], true);
        if (s.style === 'ticks') { G.set(dim(b), 1); for (let i = 1; i < 10; i++) G.line(x0 + w * i / 10, y0 + h, x0 + w * i / 10, y0 + h - (i % 5 === 0 ? h * 0.7 : h * 0.35)); }
        if (hi > lo) {
          if (s.style === 'ticks') { G.set(hot, line + 1); G.line(x0 + 2 + (w - 4) * lo, y0 + 2, x0 + 2 + (w - 4) * hi, y0 + 2); }
          else { G.set(hot); G.fillPoly([[x0 + 2 + (w - 4) * lo, y0 + 2], [x0 + 2 + (w - 4) * hi, y0 + 2], [x0 + 2 + (w - 4) * hi, y0 + h - 2], [x0 + 2 + (w - 4) * lo, y0 + h - 2]]); }
        }
      }
      const z = zoneOf(f, min, max);
      if (z) { G.set(b, line); const xz = x0 + w * (fieldZones(f)?.hi ? z[0] : z[1]); G.line(xz, y0 + h + 2 + line, xz, y0 + h + 4 + line); }
      if (t0) { G.set(b, line); G.line(x0 + w * t0, y0 + h + 2 + line, x0 + w * t0, y0 + h + 4 + line); }
      R.slots.push({ id: s.id, kind: s.kind, box: [x0, ly - th / 2, x0 + w, y0 + h + 4 + line] });
      continue;
    }

    // 6. List: exact Normal width (s.w = 178) & vertical box (top = 196..285); drops rows to fit scaled text.
    if (s.kind === 'list') {
      const w = Number(s.w ?? 150);
      const normalLines = Number(s.lines ?? 7);
      const normalTitleH = s.title ? 12 : 0; // capH(7) + 5
      const normalTotal = normalTitleH + normalLines * 11; // 89 px for 7 lines
      const x0 = Math.round(s.x - w / 2);
      const top = Math.round(s.y - normalTotal / 2);
      const bottom = top + normalTotal;
      const right = s.style === 'right';
      const L = lblFont();
      const V = valFont(isLarger ? 6.8 : 6.0);
      const rowH = isLarger ? 16 : 14;
      const all = extractListItems(s.field, frame.data as Record<string, unknown>);
      let y = top;

      if (s.title) {
        const cy = top + 3.5; // exact Normal title centre (y=199.5 -> row 200)
        const cnt = s.field === 'feed.agenda' && !Array.isArray(frame.data.meetings)
          ? '--'
          : String(listCount(s.field, frame.data as Record<string, unknown>, all));
        const tw = drawOutText(ctx, frame, R, cjk, s.id, up(f.short), right ? x0 + w : x0, cy, L, textLvl(b, 0), right ? 'right' : 'left', w * 0.6);
        const cw = drawOutText(ctx, frame, R, cjk, s.id, cnt, right ? x0 : x0 + w, cy, L, textLvl(b, 2), right ? 'left' : 'right', w * 0.3);
        G.set(dim(b), line);
        if (right) G.line(x0 + cw + 4, cy, x0 + w - tw - 4, cy);
        else G.line(x0 + tw + 4, cy, x0 + w - cw - 4, cy);
        y = top + (isLarger ? 13 : 12);
      }

      const maxLines = Math.max(1, Math.min(normalLines, Math.floor((bottom - y) / rowH)));
      const items = all.slice(0, maxLines);
      if (!items.length) {
        const emptyTxt = s.field === 'feed.agenda' && Array.isArray(frame.data.meetings) ? 'NO MEETINGS' : '--';
        drawOutText(ctx, frame, R, cjk, s.id, emptyTxt, right ? x0 + w : x0, y + V.cap / 2, V, dim(b), right ? 'right' : 'left', w);
      }
      for (const it of items) {
        const cy = y + V.cap / 2;
        const mw = it.mark ? V.cap + 3 : 0;
        const headFit = fitStr(it.head, V, (w - mw) * 0.55, frame.hud, cjk).s;
        const hw = headFit ? textWidth(headFit, V, frame.hud, cjk) + textWidth(' ', V, frame.hud, cjk) : 0;
        const bodyFit = fitStr(it.body, V, Math.max(0, w - mw - hw), frame.hud, cjk).s;
        const tot = mw + hw + textWidth(bodyFit, V, frame.hud, cjk);
        let x = right ? x0 + w - tot : x0;
        if (it.mark) {
          const mx = Math.round(x + V.cap / 2), q = Math.round(V.cap / 2) - 1, my = Math.round(cy);
          G.set(lvl(b, 4), line);
          if (it.mark === 'wait') {
            const pts: [number, number][] = [[mx, my - q], [mx + q, my], [mx, my + q], [mx - q, my]];
            G.fillPoly(pts);
            G.poly(pts, true);
          } else {
            G.poly([[mx - q, my], [mx - q / 3, my + q * 0.7], [mx + q, my - q * 0.7]], false);
          }
          x += mw;
        }
        if (headFit) drawOutText(ctx, frame, R, cjk, s.id, it.head, x, cy, V, textLvl(b, 3), 'left', (w - mw) * 0.55);
        if (it.body && w - mw - hw > 6) drawOutText(ctx, frame, R, cjk, s.id, it.body, x + hw, cy, V, textLvl(b, 0), 'left', w - mw - hw);
        y += rowH;
      }
      R.slots.push({ id: s.id, kind: s.kind, box: [x0, top, x0 + w, bottom] });
      continue;
    }

    // 7. Arc meter: exact Normal arc ticks & exact Normal apex readout box; scaled text inside.
    if (s.kind === 'arc' && f.type !== 'rose') {
      const r = Number(s.r ?? 220), half = clamp(Number(s.span ?? 40), 10, 180) / 2;
      const cx = s.x, cy = s.y + r;
      const rad = (deg: number) => (deg - 90) * Math.PI / 180;
      const P = (deg: number, rr: number): [number, number] => [cx + Math.cos(rad(deg)) * rr, cy + Math.sin(rad(deg)) * rr];
      const [min, max] = rangeOf(s, f);
      const tv = f.value === null ? null : frac(f.value, min, max);
      const t0 = f.type === 'chg' && min < 0 && max > 0 ? frac(0, min, max) : 0;
      const z = zoneOf(f, min, max);
      const hot = lvl(b, f.warn ? 4 : 2);
      const lo = tv === null ? 0 : Math.min(t0, tv), hi = tv === null ? -1 : Math.max(t0, tv);
      const degOf = (t: number) => -half + 2 * half * t;
      const Lm = 5;

      if (s.style === 'line') {
        G.set(dim(b), 1); G.arc(cx, cy, r, rad(-half), rad(half));
        for (const tm of [0, 0.25, 0.5, 0.75, 1]) {
          const [x1, y1] = P(degOf(tm), r), [x2, y2] = P(degOf(tm), r + (tm === t0 ? Lm + 2 : 3));
          G.line(x1, y1, x2, y2);
        }
        if (z && z[1] > z[0]) { G.set(b, 1); G.arc(cx, cy, r + 3, rad(degOf(z[0])), rad(degOf(z[1]))); }
        if (hi > lo) { G.set(hot, line + 1); G.arc(cx, cy, r, rad(degOf(lo)), rad(degOf(hi))); }
      } else {
        const n = clamp(Math.round(r * half * 2 * Math.PI / 180 / 6), 8, 90);
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const lit = tv !== null && t >= lo - 1e-9 && t <= hi + 1e-9 && (hi > lo || t0 === 0);
          const long = (z && t >= z[0] - 1e-9 && t <= z[1] - 1e-9 ? 2 : 0) + (t0 && Math.abs(t - t0) < 0.5 / n ? 3 : 0);
          G.set(lit ? hot : dim(b), lit ? line : 1);
          const [x1, y1] = P(degOf(t), r), [x2, y2] = P(degOf(t), r + Lm + long);
          G.line(x1, y1, x2, y2);
        }
      }

      const endL = lblFont(isLarger ? 5.8 : 5.4);
      const out = r + Lm + 6 + 3.5;
      const [lx, lyy] = P(-half, out), [rx, ryy] = P(half, out);
      drawOutText(ctx, frame, R, cjk, s.id, endLabel(f, min), lx, lyy, endL, textLvl(b, 1), 'center');
      drawOutText(ctx, frame, R, cjk, s.id, endLabel(f, max), rx, ryy, endL, textLvl(b, 1), 'center');

      // Exact Normal apex readout box geometry (bw, bh, by0, by1 from Normal Scientifica 5x7).
      const lab = up(f.short), pad = 4, c = 4, tp = 5;
      const bw = Math.round(Math.max(normalPixelW(f.full) + 2 * pad, normalPixelW(lab) + 2 * c + 8));
      const bh = Math.round(7 + 2 * pad - 1 + tp); // 19 px
      const by0 = Math.round(s.y + 4 + 3.5); // 267
      const bx0 = Math.round(cx - bw / 2), bx1 = bx0 + bw, by1 = by0 + bh;
      const boxL = lblFont(isLarger ? 5.6 : 5.2);
      const boxV = valFont(isLarger ? 6.6 : 6.0);
      const labMaxW = Math.max(8, bw - c - 10);
      const labFit = fitStr(lab, boxL, labMaxW, frame.hud, cjk).s;
      const lw = textWidth(labFit, boxL, frame.hud, cjk);

      G.clear([[bx0 - 1, by0 - 1], [bx1 + 1, by0 - 1], [bx1 + 1, by1 + 1], [bx0 - 1, by1 + 1]]);
      G.set(hot, f.warn ? line + 1 : line);
      const gx0 = bx0 + c + 2, gx1 = Math.min(bx1 - 2, Math.round(gx0 + lw + 4));
      G.poly([[gx1, by0], [bx1, by0], [bx1, by1 - c], [bx1 - c, by1], [bx0, by1], [bx0, by0 + c], [bx0 + c, by0], [gx0, by0]], false);
      drawOutText(ctx, frame, R, cjk, s.id, labFit, gx0 + 2, by0, boxL, textLvl(b, 2), 'left', labMaxW);
      let valStr = f.full;
      const valMaxW = bw - 4;
      if (valStr.endsWith('%') && textWidth(valStr, boxV, frame.hud, cjk) > valMaxW) valStr = valStr.slice(0, -1);
      drawOutText(ctx, frame, R, cjk, s.id, valStr, cx, by0 + tp + pad + 3, boxV, textLvl(b, 4), 'center', valMaxW);

      const ex = Math.max(Math.abs(lx - cx), Math.abs(rx - cx)) + 12;
      R.slots.push({ id: s.id, kind: s.kind, box: [cx - ex, s.y - Lm - 5, cx + ex, Math.min(H, Math.max(by1, lyy + 4, cy - r * Math.cos(half * Math.PI / 180)))] });
      continue;
    }

    // Fallback for any rare overridden kind (tape, day.rose, readout:icon): exact Normal slot geometry.
    const sub = frame.hud.drawHud(noClearCtx, frame.data, { ...design, slots: [s] });
    R.slots.push(...sub.slots);
    R.texts.push(...sub.texts);
    R.warnings.push(...sub.warnings);
  }

  for (const t of R.texts) {
    if (t.x0 < 0 || t.y0 < 0 || t.x1 > W || t.y1 > H) R.warnings.push(`${t.slot}: text "${t.text}" leaves the canvas`);
  }
  for (const sl of R.slots) {
    if (sl.box[0] < -0.5 || sl.box[1] < -0.5 || sl.box[2] > W + 0.5 || sl.box[3] > H + 0.5) R.warnings.push(`${sl.id}: crosses the screen edge`);
  }
  return R;
}
