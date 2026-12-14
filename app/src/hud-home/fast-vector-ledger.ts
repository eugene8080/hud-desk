// Fast Vector Ledger (trial, 2026-12-14): an opt-in container-retiled HUD rendering path for Vector Ledger.
//
// Why: today's HUD paints all 576x288 pixels into four 288x144 image quadrants (165,888 raw bytes per full paint,
// 41,472–82,944 bytes for a single clock tick or rail swipe). This trial splits Vector Ledger into:
//   - 3 small static artwork image containers placed only where chrome actually exists (left wing, right wing,
//     bottom arc — leaving the 180x110 centre and list bodies uncovered: 64,440 static bytes, sent once on mount),
//   - 1 tiny animated image container (hud-rail, 248x26 = 6,448 bytes) that smoothly glides the slanted rail ball
//     at ~4–5 fps on ring swipes,
//   - 7 visible native G2 text containers (+ 1 blank full-screen event-capture container = 8 text containers, 12 total)
//     for every frequently changing value (clock, exchange countdown, index moves, prices, % changes, message/code
//     lists, and bottom usage/battery readout).
//
// Trade-off: native text uses the G2 stock firmware font (fixed ~15–16 px cap height, 27 px line pitch), so HUD
// text size (Normal/Large/Larger) does not scale native text; Night mode dims static chrome and keeps 0 fills/0 glow.
import { inkByte, INK_MAX, nativeTextColor, SCREEN } from '../fine-text';
import { glassTextWidth } from '../text';
import type { HudData, HudDesign, HudPixelFont, HudRenderer, HudSlot } from './hud-pure.mjs';
import { drawnDesign, emptyListText } from './hud-data';
import { panelPixels, type HudCanvas } from './hud-render';

export const HUD_FAST_TRIAL_KEY = 'hud-fast-trial';
export const parseHudFastTrial = (saved: string | null | undefined): boolean => saved === 'on';

// Vector Ledger's sacred 180x110 clear centre (centered on 576x288).
export const FAST_HUD_KEEP_CLEAR = { x: 198, y: 89, w: 180, h: 110 } as const;

// ~4.7 fps ease-out rail ball slide (matches OcuClaw's ~4–5 fps small-box pacing on physical G2).
export const FAST_RAIL_ANIM_FRACTIONS = [0.28, 0.62, 0.88, 1.0] as const;
export const FAST_RAIL_FRAME_MS = 210;

export type FastImageId = 'hud-art-l' | 'hud-art-r' | 'hud-art-b' | 'hud-rail';
export type FastTextId = 'hud-clock' | 'hud-top-r' | 'hud-mkt-l' | 'hud-mkt-r' | 'hud-list-l' | 'hud-list-r' | 'hud-arc-val';

export type FastImageSpec = {
  readonly id: number;
  readonly name: FastImageId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly z: number;
  readonly role: 'static' | 'animated';
};

export type FastTextSpec = {
  readonly id: number;
  readonly name: 'hud-events' | FastTextId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly z: number;
  readonly eventCapture: 0 | 1;
  readonly lines: number;
  readonly align: 'left' | 'right' | 'center';
};

// 4 image containers (SDK max = 4). None overlaps FAST_HUD_KEEP_CLEAR [198..378, 89..199].
export const FAST_HUD_IMAGES: readonly FastImageSpec[] = [
  { id: 2, name: 'hud-art-l', x: 4, y: 36, w: 190, h: 144, z: 1, role: 'static' },
  { id: 3, name: 'hud-art-r', x: 382, y: 36, w: 190, h: 144, z: 2, role: 'static' },
  { id: 4, name: 'hud-art-b', x: 198, y: 232, w: 180, h: 54, z: 3, role: 'static' },
  { id: 5, name: 'hud-rail', x: 164, y: 2, w: 248, h: 26, z: 4, role: 'animated' },
] as const;

// 8 text containers (SDK max = 8; 1 blank event-capture + 7 visible native text containers = 12 total).
// Native text renders at 27 px line pitch (+7 px top ink offset, ~16 px cap height, transparent background).
export const FAST_HUD_TEXTS: readonly FastTextSpec[] = [
  { id: 1, name: 'hud-events', x: 0, y: 0, w: SCREEN.width, h: SCREEN.height, z: 0, eventCapture: 1, lines: 1, align: 'left' },
  { id: 6, name: 'hud-clock', x: 8, y: 2, w: 150, h: 28, z: 5, eventCapture: 0, lines: 1, align: 'left' },
  { id: 7, name: 'hud-top-r', x: 418, y: 2, w: 150, h: 28, z: 6, eventCapture: 0, lines: 1, align: 'right' },
  { id: 8, name: 'hud-mkt-l', x: 96, y: 36, w: 88, h: 112, z: 7, eventCapture: 0, lines: 4, align: 'right' },
  { id: 9, name: 'hud-mkt-r', x: 392, y: 36, w: 88, h: 112, z: 8, eventCapture: 0, lines: 4, align: 'left' },
  { id: 10, name: 'hud-list-l', x: 6, y: 178, w: 188, h: 110, z: 9, eventCapture: 0, lines: 4, align: 'left' },
  { id: 11, name: 'hud-list-r', x: 382, y: 178, w: 188, h: 110, z: 10, eventCapture: 0, lines: 4, align: 'right' },
  { id: 12, name: 'hud-arc-val', x: 248, y: 253, w: 80, h: 30, z: 11, eventCapture: 0, lines: 1, align: 'center' },
] as const;

export const FAST_HUD_VISIBLE_TEXTS = FAST_HUD_TEXTS.filter(
  (spec): spec is FastTextSpec & { name: FastTextId } => spec.eventCapture === 0,
);

export type FastTextEntry = {
  readonly id: number;
  readonly name: FastTextId;
  readonly content: string;
  readonly textColor: number;
};

export type FastImageEntry = {
  readonly id: number;
  readonly name: FastImageId;
  readonly data: number[];
};

export type FastHudFrame = {
  readonly images: Record<FastImageId, FastImageEntry>;
  readonly texts: Record<FastTextId, FastTextEntry>;
  readonly ms: number;
};

export type FastHudDiff = {
  readonly images: FastImageEntry[];
  readonly texts: FastTextEntry[];
};

// ---- Native text fitting & alignment (calibrated for G2 firmware font) ----

const SPACE_W = glassTextWidth(' ');
const ELLIPSIS = '…';
const ELLIPSIS_W = glassTextWidth('...');

function clipNative(text: string, maxW: number): string {
  const clean = text.replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (glassTextWidth(clean) <= maxW) return clean;
  const chars = Array.from(clean);
  while (chars.length > 0 && glassTextWidth(chars.join('').trimEnd()) + ELLIPSIS_W > maxW) chars.pop();
  return chars.length ? chars.join('').trimEnd() + ELLIPSIS : '';
}

function alignNative(text: string, width: number, align: 'left' | 'right' | 'center'): string {
  const safeW = Math.max(20, width - 2);
  const clipped = clipNative(text, safeW);
  if (!clipped) return ' ';
  if (align === 'left') return clipped;
  const tw = glassTextWidth(clipped.replace(/…/g, '...'));
  const slack = Math.max(0, safeW - tw);
  if (align === 'right') {
    const spaces = Math.max(0, Math.floor(slack / SPACE_W));
    return ' '.repeat(spaces) + clipped;
  }
  const spaces = Math.max(0, Math.round(slack / (2 * SPACE_W)));
  return ' '.repeat(spaces) + clipped;
}

// ---- Minimal pixel-font + vector primitives for the 4 small artwork containers ----

type PixelGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[]; bits: number };
type PixelTable = { f: HudPixelFont; map: Map<number, PixelGlyph>; capTop: number; capH: number; adv0: number };
const pixelCache = new WeakMap<HudPixelFont, PixelTable>();

function getPixelTable(f: HudPixelFont): PixelTable {
  const hit = pixelCache.get(f);
  if (hit) return hit;
  const map = new Map<number, PixelGlyph>();
  for (const entry of f.glyphs.split(';')) {
    const [hex, rest] = entry.split(':');
    if (!rest) continue;
    const p = rest.split(',');
    const g: PixelGlyph = { adv: +p[0], w: +p[1], h: +p[2], xo: +p[3], yo: +p[4], rows: [], bits: 8 * Math.ceil(+p[1] / 8) };
    const digits = g.bits / 4;
    for (let i = 0; i < g.h; i++) g.rows.push(parseInt(p[5].slice(i * digits, i * digits + digits), 16) || 0);
    map.set(parseInt(hex, 16), g);
  }
  const Hg = map.get(0x48) ?? map.get(0x30)!;
  const inked = Hg.rows.map((r, i) => (r ? i : -1)).filter(i => i >= 0);
  const glyphTop = f.ascent - Hg.yo - Hg.h;
  const capTop = glyphTop + (inked.length ? inked[0] : 0);
  const capH = inked.length ? inked[inked.length - 1] - inked[0] + 1 : Hg.h;
  const tbl: PixelTable = { f, map, capTop, capH, adv0: map.get(0x30)?.adv ?? 5 };
  pixelCache.set(f, tbl);
  return tbl;
}

function pixelWidth(tbl: PixelTable, text: string): number {
  let w = 0;
  for (const ch of Array.from(text)) w += tbl.map.get(ch.codePointAt(0)!)?.adv ?? tbl.adv0;
  return w;
}

function fitPixel(tbl: PixelTable, text: string, maxW: number): string {
  if (pixelWidth(tbl, text) <= maxW) return text;
  const chars = Array.from(text);
  while (chars.length > 0 && pixelWidth(tbl, chars.join('').trimEnd() + '…') > maxW) chars.pop();
  return chars.length ? chars.join('').trimEnd() + '…' : '';
}

function drawPixelText(
  ctx: HudCanvas['ctx'],
  tbl: PixelTable,
  text: string,
  x: number,
  yCenter: number,
  align: 'left' | 'right' | 'center',
  maxW: number,
): number {
  const s = maxW > 0 ? fitPixel(tbl, text, maxW) : text;
  const w = pixelWidth(tbl, s);
  const x0 = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const top = Math.round(yCenter - (tbl.capTop + tbl.capH / 2));
  const base = top + tbl.f.ascent;
  let pen = x0;
  for (const ch of Array.from(s)) {
    const g = tbl.map.get(ch.codePointAt(0)!);
    if (!g) { pen += tbl.adv0; continue; }
    const gy = base - (g.yo + g.h);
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
  }
  return w;
}

function drawPixelLine(ctx: HudCanvas['ctx'], x1: number, y1: number, x2: number, y2: number): void {
  let ax = Math.round(x1), ay = Math.round(y1);
  const bx = Math.round(x2), by = Math.round(y2);
  if (ay === by) { ctx.fillRect(Math.min(ax, bx), ay, Math.abs(bx - ax) + 1, 1); return; }
  if (ax === bx) { ctx.fillRect(ax, Math.min(ay, by), 1, Math.abs(by - ay) + 1); return; }
  const dx = Math.abs(bx - ax), sx = ax < bx ? 1 : -1;
  const dy = -Math.abs(by - ay), sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    ctx.fillRect(ax, ay, 1, 1);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; ax += sx; }
    if (e2 <= dx) { err += dx; ay += sy; }
  }
}

function drawPixelPoly(ctx: HudCanvas['ctx'], pts: readonly [number, number][], close = false): void {
  for (let i = 0; i + 1 < pts.length; i++) drawPixelLine(ctx, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  if (close && pts.length > 1) drawPixelLine(ctx, pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]);
}

function fillPixelPoly(ctx: HudCanvas['ctx'], pts: readonly [number, number][]): void {
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  for (let j = Math.ceil(y0); j <= Math.floor(y1); j++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= j && b[1] > j) || (b[1] <= j && a[1] > j)) xs.push(a[0] + (j - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.ceil(xs[k] - 1e-9), i1 = Math.floor(xs[k + 1] + 1e-9);
      if (i1 >= i0) ctx.fillRect(i0, j, i1 - i0 + 1, 1);
    }
  }
}

// ---- Static artwork painters (0 fills, crisp 1 px Vector Ledger chrome) ----

function drawStaticDial(ctx: HudCanvas['ctx'], cx: number, cy: number, r: number, color: string, tickColor: string): void {
  const a0 = 135 * Math.PI / 180;
  const sw = 270 * Math.PI / 180;
  const n = 16;
  const lt = 3;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + sw * t;
    const major = i === 0 || i === n / 2 || i === n;
    ctx.fillStyle = major ? color : tickColor;
    const x1 = cx + Math.cos(a) * (r - lt - (major ? 1 : 0));
    const y1 = cy + Math.sin(a) * (r - lt - (major ? 1 : 0));
    const x2 = cx + Math.cos(a) * r;
    const y2 = cy + Math.sin(a) * r;
    drawPixelLine(ctx, x1, y1, x2, y2);
  }
}

function drawStaticChamferBox(
  ctx: HudCanvas['ctx'],
  tbl: PixelTable,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  label: string,
  frameColor: string,
  labelColor: string,
  rightSide: boolean,
): void {
  const c = 4;
  const maxLabelW = Math.max(24, x1 - x0 - 2 * c - 16);
  const lab = fitPixel(tbl, label.toUpperCase(), maxLabelW);
  const lw = lab ? pixelWidth(tbl, lab) : 0;
  ctx.fillStyle = frameColor;
  if (lab) {
    const gx0 = rightSide ? x1 - c - 6 - lw : x0 + c + 2;
    const gx1 = gx0 + lw + 4;
    drawPixelPoly(ctx, [
      [gx1, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1],
      [x0, y1], [x0, y0 + c], [x0 + c, y0], [gx0, y0],
    ], false);
    ctx.fillStyle = labelColor;
    drawPixelText(ctx, tbl, lab, gx0 + 2, y0, 'left', lw + 2);
  } else {
    drawPixelPoly(ctx, [
      [x0 + c, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1], [x0, y1], [x0, y0 + c],
    ], true);
  }
}

function drawStaticBarTrack(
  ctx: HudCanvas['ctx'],
  x0: number,
  y0: number,
  w: number,
  h: number,
  trackColor: string,
  markColor: string,
): void {
  const n = 18;
  const gap = 2;
  const cw = (w - gap * (n - 1)) / n;
  const sk = Math.min(h * 0.6, cw * 0.45);
  ctx.fillStyle = trackColor;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * (cw + gap);
    drawPixelPoly(ctx, [
      [a + sk, y0], [a + cw - 1, y0], [a + cw - 1 - sk, y0 + h - 1], [a, y0 + h - 1],
    ], true);
  }
  ctx.fillStyle = markColor;
  const mid = Math.round(x0 + w / 2);
  drawPixelLine(ctx, mid, y0 + h + 2, mid, y0 + h + 4);
}

function drawStaticWing(
  ctx: HudCanvas['ctx'],
  hud: HudRenderer,
  tbl: PixelTable,
  design: HudDesign,
  side: 'left' | 'right',
  labels: { dial1: string; dial2: string; box: string; bar: string; list: string },
  night: boolean,
): void {
  const right = side === 'right';
  const hi = hud.inkAt(design, night ? 10 : 12);
  const mid = hud.inkAt(design, night ? 8 : 10);
  const dim = hud.inkAt(design, night ? 4 : 5);
  const dialCx = right ? 557 : 19;
  const labelX = right ? 539 : 36;
  const labelAlign = right ? 'right' : 'left';
  const boxX0 = right ? 386 : 6;
  const boxX1 = right ? 570 : 190;

  // Row 0 (spx / hkex): static segmented dial ring + micro label aligned with native line 0 (ink y=43..58)
  drawStaticDial(ctx, dialCx, 50, 11, mid, dim);
  ctx.fillStyle = hi;
  drawPixelText(ctx, tbl, labels.dial1.toUpperCase(), labelX, 50, labelAlign, 54);

  // Row 1 (ndx / hsi): static segmented dial ring + micro label aligned with native line 1 (ink y=69..85)
  drawStaticDial(ctx, dialCx, 77, 11, mid, dim);
  ctx.fillStyle = hi;
  drawPixelText(ctx, tbl, labels.dial2.toUpperCase(), labelX, 77, labelAlign, 54);

  // Row 2 (nvda / tcnt): signature chamfered box around native line 2 (ink y=96..112)
  drawStaticChamferBox(ctx, tbl, boxX0, 92, boxX1, 117, labels.box, mid, hi, right);

  // Row 3 (nvdac / tcntc): micro label aligned with native line 3 (ink y=123..139) + slanted segment track below
  ctx.fillStyle = hi;
  drawPixelText(ctx, tbl, labels.bar.toUpperCase(), right ? boxX1 : boxX0, 131, labelAlign, 84);
  drawStaticBarTrack(ctx, right ? 410 : 6, 146, 160, 6, dim, mid);

  // Bottom list header rule (MSG ────── / ────── CODE) cleanly above native hud-list-* (y=178..288)
  const headerY = 171;
  ctx.fillStyle = hi;
  const tw = drawPixelText(ctx, tbl, labels.list.toUpperCase(), right ? boxX1 : boxX0, headerY, labelAlign, 70);
  ctx.fillStyle = dim;
  if (right) drawPixelLine(ctx, boxX0, headerY, boxX1 - tw - 5, headerY);
  else drawPixelLine(ctx, boxX0 + tw + 5, headerY, boxX1, headerY);
}

function drawStaticBottomArc(
  ctx: HudCanvas['ctx'],
  hud: HudRenderer,
  tbl: PixelTable,
  design: HudDesign,
  label: string,
  rangeMin: string,
  rangeMax: string,
  night: boolean,
): void {
  const cx = 288;
  const apexY = 238;
  const r = 220;
  const cy = apexY + r;
  const half = 20; // 40 deg span matching Vector Ledger
  const rad = (deg: number) => (deg - 90) * Math.PI / 180;
  const pt = (deg: number, rr: number): [number, number] => [cx + Math.cos(rad(deg)) * rr, cy + Math.sin(rad(deg)) * rr];

  const hi = hud.inkAt(design, night ? 10 : 12);
  const mid = hud.inkAt(design, night ? 8 : 10);
  const dim = hud.inkAt(design, night ? 4 : 5);

  const n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const deg = -half + 2 * half * t;
    const major = i === 0 || i === n / 2 || i === n;
    const len = major ? 7 : 5;
    ctx.fillStyle = major ? mid : dim;
    const [x1, y1] = pt(deg, r);
    const [x2, y2] = pt(deg, r + len);
    drawPixelLine(ctx, x1, y1, x2, y2);
  }

  // Range end labels (0 .. 100) with crisp clearance outside the outermost ticks
  ctx.fillStyle = mid;
  const [lx, ly] = pt(-half, r + 10);
  const [rx, ry] = pt(half, r + 10);
  drawPixelText(ctx, tbl, rangeMin, Math.max(202, lx - 10), Math.min(254, ly + 1), 'center', 24);
  drawPixelText(ctx, tbl, rangeMax, Math.min(368, rx + 11), Math.min(254, ry + 1), 'center', 28);

  // Chamfered readout frame around native hud-arc-val (ink y=260..276)
  drawStaticChamferBox(ctx, tbl, 244, 256, 332, 283, label, mid, hi, false);
}

// ---- Animated module rail painter (ONE small 248x26 image container) ----

export function drawFastRail(
  ctx: HudCanvas['ctx'],
  hud: HudRenderer,
  tbl: PixelTable,
  design: HudDesign,
  data: HudData,
  ballPos: number,
  night: boolean,
): void {
  const rail = FAST_HUD_IMAGES[3]; // hud-rail (164, 2, 248, 26)
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(rail.x, rail.y, rail.w, rail.h);

  const mods = (Array.isArray(data.modules) && data.modules.length ? data.modules : ['CODE']).map(String);
  const n = mods.length;
  const w = 240;
  const x0 = 288 - w / 2; // 168
  const sp = w / n;
  const sel = Math.max(0, Math.min(n - 1, Math.round(typeof data.module === 'number' ? data.module : 0)));
  const clampedBall = Math.max(0, Math.min(n - 1, ballPos));
  const hovered = Math.round(clampedBall);
  const textY = 10;
  const px = (i: number) => x0 + sp * (i + 0.5);

  const bright = hud.inkAt(design, night ? 13 : 15);
  const medium = hud.inkAt(design, night ? 9 : 11);
  const muted = hud.inkAt(design, night ? 6 : 8);
  const track = hud.inkAt(design, night ? 4 : 6);
  const vf = hud.VFONTS?.robotomono;
  const cap = 5.5;
  const em = vf ? cap * vf.upm / vf.cap : cap * 1.4;

  for (let i = 0; i < n; i++) {
    const on = i === sel;
    const underBall = i === hovered;
    ctx.fillStyle = on || underBall ? bright : muted;
    let tw: number;
    if (vf) {
      const fit = hud.fitText(mods[i], { id: 'robotomono', v: true, cap, wt: 700 }, sp - 10);
      tw = hud.textW(fit.s, { id: 'robotomono', v: true, cap, wt: 700 });
      ctx.font = `700 ${em.toFixed(2)}px "${vf.family}"`;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.fontKerning = 'none';
      ctx.fillText(fit.s, px(i) - tw / 2, Math.round(textY + cap / 2));
    } else {
      tw = drawPixelText(ctx, tbl, mods[i], px(i), textY, 'center', sp - 10);
    }
    if (on) {
      const x = Math.round(px(i));
      const e = Math.round(tw / 2 + 4);
      const hh = Math.round(cap / 2 + 2);
      ctx.fillStyle = bright;
      drawPixelPoly(ctx, [[x - e + 3, textY - hh], [x - e, textY - hh + 3], [x - e, textY + hh]], false);
      drawPixelPoly(ctx, [[x + e - 3, textY + hh], [x + e, textY + hh - 3], [x + e, textY - hh]], false);
    }
  }

  // Horizontal rail track + ticks
  const ry = 19;
  ctx.fillStyle = track;
  drawPixelLine(ctx, x0, ry, x0 + w, ry);
  for (let i = 0; i < n; i++) drawPixelLine(ctx, px(i), ry + 1, px(i), ry + 2);

  // Slanted rail ball at continuous position clampedBall (animates smoothly at ~4-5 fps!)
  const bx = x0 + sp * (clampedBall + 0.5);
  const half = Math.max(5, sp * 0.22);
  ctx.fillStyle = night ? medium : bright;
  const blk: [number, number][] = [
    [bx - half + 2, ry - 2], [bx + half + 2, ry - 2],
    [bx + half - 1, ry + 2], [bx - half - 1, ry + 2],
  ];
  fillPixelPoly(ctx, blk);
  drawPixelPoly(ctx, blk, true);
  ctx.restore();
}

// ---- Crop helper (extracts only the mounted image container's bytes) ----

function cropImage(panel: Uint8ClampedArray, spec: FastImageSpec): number[] {
  const out = new Array<number>(spec.w * spec.h);
  for (let y = 0; y < spec.h; y++) {
    const src = (spec.y + y) * SCREEN.width + spec.x;
    const dst = y * spec.w;
    for (let x = 0; x < spec.w; x++) out[dst + x] = panel[src + x];
  }
  return out;
}

// ---- Slot resolution helpers ----

function slotById(design: HudDesign, id: string): HudSlot | undefined {
  return design.slots.find(s => s.id === id);
}

function resolveSlot(hud: HudRenderer, slot: HudSlot | undefined, data: HudData) {
  if (!slot) return { text: '--', full: '--', short: '', unit: '', value: null, type: 'text', warn: false };
  return hud.resolveField(slot.field, slot.params, data);
}

function formatCompactValue(f: ReturnType<typeof resolveSlot>): string {
  if (f.value == null && f.text === '--') return '--';
  const raw = f.full || f.text || '--';
  return raw;
}

function formatListRows(slot: HudSlot | undefined, data: HudData, maxLines: number, width: number, align: 'left' | 'right'): string {
  if (!slot) return ' ';
  const field = slot.field;
  let rows: string[] = [];
  if (field === 'feed.messages' || field === 'feed.codingMessages') {
    const feed = (field === 'feed.messages' ? data.feed : data.codingFeed) as { from?: string; text?: string }[] | undefined;
    rows = (feed ?? []).slice(0, maxLines).map(m => `${String(m.from ?? '')}: ${String(m.text ?? '')}`.trim());
  } else if (field === 'feed.coding') {
    const coding = data.coding as { state?: string; ws?: string; text?: string }[] | undefined;
    rows = (coding ?? []).slice(0, maxLines).map(c => `${c.state === 'waiting' ? '◆' : '✓'} ${c.ws ?? ''} ${c.text ?? ''}`.trim());
  } else if (field === 'feed.agenda') {
    const meetings = data.meetings as { inMin?: number; title?: string }[] | undefined;
    const nowMin = typeof data.nowMin === 'number' ? data.nowMin : 0;
    const fmt = (m: number) => {
      const t = ((Math.round(m) % 1440) + 1440) % 1440;
      return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    rows = (meetings ?? []).slice(0, maxLines).map(m => `${fmt(nowMin + (Number(m.inMin) || 0))} ${m.title ?? ''}`.trim());
  }
  if (!rows.length) {
    const empty = emptyListText(field, data);
    return alignNative(empty, width, align);
  }
  return rows.map(line => alignNative(line, width, align)).join('\n');
}

function textBrightness(userLevel: number, dimmed: boolean): number {
  const full = nativeTextColor(userLevel);
  if (!dimmed) return full;
  return Math.max(1, Math.round(full * 0.5));
}

function slotDimmed(drawn: HudDesign, base: HudDesign, id: string): boolean {
  const d = slotById(drawn, id);
  const b = slotById(base, id);
  return !!d && !!b && d.brightness < b.brightness;
}

// ---- Public render + page builder + diff API ----

export function fastHudTextValues(
  hud: HudRenderer,
  baseDesign: HudDesign,
  drawn: HudDesign,
  data: HudData,
  userLevel = INK_MAX,
): Record<FastTextId, FastTextEntry> {
  const res = (id: string) => resolveSlot(hud, slotById(drawn, id), data);
  const timeF = res('time');
  const topRF = res('nyse');
  const spxF = res('spx');
  const ndxF = res('ndx');
  const nvdaF = res('nvda');
  const nvdacF = res('nvdac');
  const hkexF = res('hkex');
  const hsiF = res('hsi');
  const tcntF = res('tcnt');
  const tcntcF = res('tcntc');
  const arcF = res('spxarc');

  const topRText = topRF.short ? `${topRF.short.toUpperCase()} ${formatCompactValue(topRF)}` : formatCompactValue(topRF);
  const leftLines = [spxF, ndxF, nvdaF, nvdacF].map(f => alignNative(formatCompactValue(f), 88, 'right')).join('\n');
  const rightLines = [hkexF, hsiF, tcntF, tcntcF].map(f => alignNative(formatCompactValue(f), 88, 'left')).join('\n');

  const entries: Record<FastTextId, FastTextEntry> = {
    'hud-clock': {
      id: 6, name: 'hud-clock',
      content: alignNative(formatCompactValue(timeF), 150, 'left'),
      textColor: textBrightness(userLevel, slotDimmed(drawn, baseDesign, 'time')),
    },
    'hud-top-r': {
      id: 7, name: 'hud-top-r',
      content: alignNative(topRText, 150, 'right'),
      textColor: textBrightness(userLevel, slotDimmed(drawn, baseDesign, 'nyse')),
    },
    'hud-mkt-l': {
      id: 8, name: 'hud-mkt-l',
      content: leftLines,
      textColor: textBrightness(userLevel, ['spx', 'ndx', 'nvda', 'nvdac'].every(id => slotDimmed(drawn, baseDesign, id))),
    },
    'hud-mkt-r': {
      id: 9, name: 'hud-mkt-r',
      content: rightLines,
      textColor: textBrightness(userLevel, ['hkex', 'hsi', 'tcnt', 'tcntc'].every(id => slotDimmed(drawn, baseDesign, id))),
    },
    'hud-list-l': {
      id: 10, name: 'hud-list-l',
      content: formatListRows(slotById(drawn, 'msgs'), data, 4, 188, 'left'),
      textColor: textBrightness(userLevel, slotDimmed(drawn, baseDesign, 'msgs')),
    },
    'hud-list-r': {
      id: 11, name: 'hud-list-r',
      content: formatListRows(slotById(drawn, 'agenda'), data, 4, 188, 'right'),
      textColor: textBrightness(userLevel, slotDimmed(drawn, baseDesign, 'agenda')),
    },
    'hud-arc-val': {
      id: 12, name: 'hud-arc-val',
      content: alignNative(formatCompactValue(arcF), 80, 'center'),
      textColor: textBrightness(userLevel, slotDimmed(drawn, baseDesign, 'spxarc')),
    },
  };
  return entries;
}

export function renderFastRailTile(
  hud: HudRenderer,
  canvas: HudCanvas,
  design: HudDesign,
  data: HudData,
  opts: { ballPos?: number; night?: boolean; userLevel?: number } = {},
): FastImageEntry {
  const tbl = getPixelTable(hud.FONTS.scientifica ?? Object.values(hud.FONTS)[0]);
  const ballPos = typeof opts.ballPos === 'number' ? opts.ballPos : (typeof data.ball === 'number' ? data.ball : 0);
  drawFastRail(canvas.ctx, hud, tbl, design, data, ballPos, !!opts.night);
  const rgba = canvas.ctx.getImageData(0, 0, SCREEN.width, SCREEN.height).data;
  const panel = panelPixels(rgba, design, opts.userLevel ?? INK_MAX);
  const spec = FAST_HUD_IMAGES[3];
  return { id: spec.id, name: spec.name, data: cropImage(panel, spec) };
}

export function renderFastHudFrame(
  hud: HudRenderer,
  canvas: HudCanvas,
  design: HudDesign,
  data: HudData,
  opts: { bridge: boolean; night?: boolean; userLevel?: number; ballPos?: number; now?: () => number },
): FastHudFrame {
  const now = opts.now ?? Date.now;
  const start = now();
  const drawn = drawnDesign(design, data, hud, opts.bridge);
  const userLevel = opts.userLevel ?? INK_MAX;
  const night = !!opts.night;
  const tbl = getPixelTable(hud.FONTS.scientifica ?? Object.values(hud.FONTS)[0]);

  const labelOf = (id: string, fallback: string) => {
    const slot = slotById(design, id);
    if (!slot) return fallback;
    const f = hud.resolveField(slot.field, slot.params, data);
    return String(f.short || fallback);
  };

  canvas.ctx.save();
  canvas.ctx.fillStyle = '#000';
  canvas.ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);

  drawStaticWing(canvas.ctx, hud, tbl, design, 'left', {
    dial1: labelOf('spx', 'SPX'),
    dial2: labelOf('ndx', 'NDX'),
    box: labelOf('nvda', 'NVDA'),
    bar: labelOf('nvdac', 'NVDA'),
    list: labelOf('msgs', 'MSG'),
  }, night);

  drawStaticWing(canvas.ctx, hud, tbl, design, 'right', {
    dial1: labelOf('hkex', 'HKEX'),
    dial2: labelOf('hsi', 'HSI'),
    box: labelOf('tcnt', '0700'),
    bar: labelOf('tcntc', '0700'),
    list: labelOf('agenda', 'CODE'),
  }, night);

  const arcSlot = slotById(design, 'spxarc');
  const arcField = arcSlot ? (hud.FIELD[arcSlot.field] as { range?: [number, number] } | undefined) : undefined;
  const arcRange = arcField?.range ?? [0, 100];
  drawStaticBottomArc(
    canvas.ctx, hud, tbl, design,
    labelOf('spxarc', '5H'),
    String(arcRange[0]),
    String(arcRange[1]),
    night,
  );

  const ballPos = typeof opts.ballPos === 'number' ? opts.ballPos : (typeof data.ball === 'number' ? data.ball : 0);
  drawFastRail(canvas.ctx, hud, tbl, design, data, ballPos, night);
  canvas.ctx.restore();

  const rgba = canvas.ctx.getImageData(0, 0, SCREEN.width, SCREEN.height).data;
  const panel = panelPixels(rgba, design, userLevel);
  const images = Object.fromEntries(
    FAST_HUD_IMAGES.map(spec => [spec.name, { id: spec.id, name: spec.name, data: cropImage(panel, spec) }]),
  ) as Record<FastImageId, FastImageEntry>;

  const texts = fastHudTextValues(hud, design, drawn, data, userLevel);
  return { images, texts, ms: now() - start };
}

// Build a plain G2 page payload (ready for SDK RebuildPageContainer / CreateStartUpPageContainer and checkPage()).
export function fastHudPageSpec(texts?: Partial<Record<FastTextId, FastTextEntry>>, userLevel = INK_MAX) {
  const defaultColor = nativeTextColor(userLevel);
  const textObject = FAST_HUD_TEXTS.map(spec => {
    const entry = spec.eventCapture === 0 ? texts?.[spec.name as FastTextId] : undefined;
    return {
      containerID: spec.id,
      containerName: spec.name,
      xPosition: spec.x,
      yPosition: spec.y,
      width: spec.w,
      height: spec.h,
      content: entry?.content ?? ' ',
      isEventCapture: spec.eventCapture,
      paddingLength: 0,
      zOrderIndex: spec.z,
      ...(spec.eventCapture === 0 ? { textColor: entry?.textColor ?? defaultColor } : {}),
    };
  });
  const imageObject = FAST_HUD_IMAGES.map(spec => ({
    containerID: spec.id,
    containerName: spec.name,
    xPosition: spec.x,
    yPosition: spec.y,
    width: spec.w,
    height: spec.h,
    zOrderIndex: spec.z,
  }));
  return {
    containerTotalNum: textObject.length + imageObject.length,
    textObject,
    imageObject,
  };
}

function sameBytes(a: readonly number[] | undefined, b: readonly number[]): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Minimal set of SDK writes required to transition from `before` to `next`.
export function diffFastHudFrames(before: FastHudFrame | undefined, next: FastHudFrame): FastHudDiff {
  const images: FastImageEntry[] = [];
  for (const spec of FAST_HUD_IMAGES) {
    const prev = before?.images[spec.name];
    const curr = next.images[spec.name];
    if (!sameBytes(prev?.data, curr.data)) images.push(curr);
  }
  const texts: FastTextEntry[] = [];
  for (const spec of FAST_HUD_VISIBLE_TEXTS) {
    const prev = before?.texts[spec.name];
    const curr = next.texts[spec.name];
    if (!prev || prev.content !== curr.content || prev.textColor !== curr.textColor) texts.push(curr);
  }
  return { images, texts };
}

// Scale a FastHudFrame's image containers by the user's Extra dimming level (mirrors glassTiles() in main.ts).
export function scaleFastHudFrame(frame: FastHudFrame, userLevel: number): FastHudFrame {
  if (userLevel >= INK_MAX) return frame;
  const scale = Math.max(1, Math.min(INK_MAX, Math.round(userLevel))) / INK_MAX;
  const scalePx = (pixels: number[]) => pixels.map(v => {
    if (!v) return 0;
    const lvl = Math.round(v / 17);
    return inkByte(Math.max(1, Math.round(lvl * scale)));
  });
  const images = Object.fromEntries(
    FAST_HUD_IMAGES.map(spec => [spec.name, { ...frame.images[spec.name], data: scalePx(frame.images[spec.name].data) }]),
  ) as Record<FastImageId, FastImageEntry>;
  const texts = Object.fromEntries(
    FAST_HUD_VISIBLE_TEXTS.map(spec => {
      const t = frame.texts[spec.name];
      const scaledColor = Math.max(1, Math.round(t.textColor * scale));
      return [spec.name, { ...t, textColor: Math.min(nativeTextColor(userLevel), scaledColor) }];
    }),
  ) as Record<FastTextId, FastTextEntry>;
  return { ...frame, images, texts };
}

// Total raw image bytes in the 4 containers (70,888 vs 165,888 for 4 quadrants).
export const FAST_HUD_TOTAL_IMAGE_BYTES = FAST_HUD_IMAGES.reduce((sum, spec) => sum + spec.w * spec.h, 0);
export const FAST_HUD_RAIL_BYTES = FAST_HUD_IMAGES[3].w * FAST_HUD_IMAGES[3].h;
