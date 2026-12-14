// Per-style themed Hey Jarvis HUD caption (576 x 288, 16-level monochrome green G2).
// Vector Ledger uses its bottom-left message rows. The other styles draw their own upper-half
// caption, keeping the clear center dark. Captions follow the HUD's text sizes and Night palettes.
import { FINE_TILES, inkByte, INK_MAX, scaleGlassPixel, SCREEN, Surface } from '../../fine-text';
import { SCIENTIFICA } from '../../fonts/glyphs';
import type { HudBandOrder, HudJarvisLook, HudNightMode, HudTextSize, TextPerspective } from '../hud-catalog';
import type { HudContext, HudDesign } from '../hud-pure.mjs';
import { crispHudContext, HUD_CRISP_START, hudMaskInk, writeHudMask } from '../hud-crisp';
import {
  drawFrostedIris, FROSTED_IRIS_BOX_W, FROSTED_IRIS_RADIUS, FROSTED_IRIS_TEXT_GAP,
  frostedIrisListeningDots, frostedIrisPose, rasterizeFrostedIris,
} from './frosted-iris';
import { PRISM_NIGHT_OUTLINE_LEVEL, prismHomography } from './prism-chassis';
import { DEFAULT_SMOKED_TWIN_BAND_ORDER, DEFAULT_SMOKED_TWIN_JARVIS_LOOK, drawSmokedTwinJarvis, smokedTwinLayout } from './smoked-twin-jarvis';
import type { HudStyleId } from './types';

export type HudJarvisMode = 'listening' | 'live' | 'final' | 'followup';
export type HudJarvisState = {
  mode: HudJarvisMode;
  text?: string;
  right?: string;
  dim?: boolean;
};
export type HudJarvisOptions = {
  night?: boolean;
  nightMode?: HudNightMode;
  textSize?: HudTextSize;
  perspective?: TextPerspective;
  bandOrder?: HudBandOrder;
  jarvisLook?: HudJarvisLook;
  userLevel?: number;
  crisp?: boolean;
  design?: HudDesign;
  // Opening/closing animation progress (0 = listening, 1 = open).
  progress?: number;
  phase?: number;
  // Spinning 3D Frosted Iris frame index (Vector Ledger only; advances ~10 deg/frame idle, ~18 deg/frame active).
  irisFrame?: number;
  // Whether idle listening animates the trailing dots ('.'..'.....'). Defaults to true when irisFrame is provided.
  idleAnimated?: boolean;
};

// Normal Vector Ledger single-quadrant (fine-2) Jarvis activation pacing:
// Physical G2 beta 1.0.337 measured ~145–150 ms (~6.7–6.9 fps) per 288×144 quadrant.
export const VECTOR_LEDGER_JARVIS_FRAME_MS = 145;
export const VECTOR_LEDGER_JARVIS_OPEN_STEPS = [0.25, 0.55, 0.82, 1.0] as const;
export const VECTOR_LEDGER_JARVIS_CLOSE_STEPS = [0.45, 0.0] as const;

const W = SCREEN.width;
const H = SCREEN.height;

// Default (Full perspective, Normal text size) per-style caption bounds (all strictly outside keepClear).
// Vector Ledger integrates into the last two rows of the bottom-left MSG list (x=10..188, y=262..286, fine-2 only).
// The other six styles stay strictly in the top half (y < 84, fine-0/fine-1 only).
export const HUD_JARVIS_RECTS: Record<HudStyleId, { x: number; y: number; w: number; h: number }> = {
  'vector-ledger':   { x: 10, y: 262, w: 178, h: 24 },
  'capital-maven':   { x: 184, y: 38, w: 208, h: 30 },
  'rain-archive':    { x: 164, y: 21, w: 248, h: 20 },
  'smoked-optics':   { x: 184, y: 13, w: 208, h: 18 },
  'phosphor-strata': { x: 184, y: 16, w: 208, h: 20 },
  'veil-meridian':   { x: 186, y: 42, w: 204, h: 22 },
  'prism-chassis':   { x: 173, y: 31, w: 230, h: 20 },
  'smoked-twin':     smokedTwinLayout('fast-top').jarvisRect,
};

// Exact Vector Ledger MSG list row geometry across Normal / Large / Larger (matches hud-pure.mjs & track1-scaled.ts).
// List slot 'msgs': x=99, y=240, w=178 (x0=10..188), lines=7, top=196, bottom=285.
export function vectorLedgerMsgJarvisLayout(textSize: HudTextSize = 'normal') {
  const x0 = 10;
  const w = 178;
  if (textSize === 'larger') {
    // 4 rows starting at y=209, rowH=16 -> last two rows are rows 3 & 4 (y=241..256, y=257..272)
    return { x0, w, rowH: 16, r1Top: 240, r1Cy: 244.4, r1RuleY: 245, r2Top: 256, r2Cy: 260.4, rect: { x: x0, y: 240, w, h: 34 }, row2Rect: { x: x0, y: 256, w, h: 18 } };
  }
  if (textSize === 'large') {
    // 5 rows starting at y=208, rowH=14 -> last two rows are rows 4 & 5 (y=250..263, y=264..277)
    return { x0, w, rowH: 14, r1Top: 249, r1Cy: 253, r1RuleY: 253, r2Top: 263, r2Cy: 267, rect: { x: x0, y: 249, w, h: 30 }, row2Rect: { x: x0, y: 263, w, h: 16 } };
  }
  // Normal: 7 rows starting at y=208, rowH=11 -> last two rows are rows 6 & 7 (y=263..273, y=274..285)
  return { x0, w, rowH: 11, r1Top: 262, r1Cy: 266.5, r1RuleY: 267, r2Top: 273, r2Cy: 277.5, rect: { x: x0, y: 262, w, h: 24 }, row2Rect: { x: x0, y: 273, w, h: 13 } };
}

// Perspective & text-size aware caption clear rect (Vector Ledger tracks MSG's last two rows; Prism Chassis tracks blade nose).
export function hudJarvisRect(
  styleId: HudStyleId,
  perspective: TextPerspective = 'full',
  textSize: HudTextSize = 'normal',
  bandOrder: HudBandOrder = DEFAULT_SMOKED_TWIN_BAND_ORDER,
): { x: number; y: number; w: number; h: number } {
  if (styleId === 'vector-ledger') return vectorLedgerMsgJarvisLayout(textSize).rect;
  if (styleId === 'smoked-twin') return smokedTwinLayout(bandOrder).jarvisRect;
  if (styleId === 'prism-chassis') {
    const lh = prismHomography('left', perspective);
    const [innerLeftX, yMidRaw] = lh.forward(186, 21.5);
    const x = Math.ceil(innerLeftX) + 3;
    const w = W - x * 2;
    const y = Math.floor(yMidRaw) - 10;
    return { x, y, w, h: 20 };
  }
  return HUD_JARVIS_RECTS[styleId] ?? HUD_JARVIS_RECTS['vector-ledger'];
}

type JarvisPalette = { label: number; body: number; rule: number; mark: number };

export function hudJarvisPalette(style: HudStyleId, night: boolean, design?: HudDesign): JarvisPalette {
  const slotInk = (id: string, fallback: number) => design?.slots.find(slot => slot.id === id)?.brightness ?? fallback;
  switch (style) {
    case 'vector-ledger': {
      // MSG rows use the same sender, body, header rule and marker steps as drawList in hud-pure.
      const messages = slotInk('msgs', 15);
      const rule = Math.max(1, Math.round(messages * 0.4));
      return { label: Math.max(1, messages - 3), body: rule + 3, rule, mark: Math.max(1, messages - 4) };
    }
    case 'capital-maven': {
      const small = Math.round(slotInk('mkt_clock', 15) * 11 / 15);
      return { label: small, body: small, rule: 6, mark: 8 };
    }
    case 'rain-archive': {
      const title = slotInk('mtg_title', 14);
      return { label: title, body: title, rule: Math.max(2, title - 4), mark: Math.max(2, title - 4) };
    }
    case 'smoked-optics': {
      const label = slotInk('mtg_in', 15);
      return { label, body: slotInk('mtg_title', 15), rule: Math.round(label * 6 / 15), mark: Math.round(label * 6 / 15) };
    }
    case 'phosphor-strata':
      // The countdown pill uses L15 in day and an L13 outline at night.
      return { label: 15, body: slotInk('meeting-title', 15), rule: night ? 13 : 4, mark: 7 };
    case 'veil-meridian':
      return { label: slotInk('date', 15), body: slotInk('date', 15), rule: 8, mark: 9 };
    case 'prism-chassis':
      return { label: slotInk('mtg1', 15), body: slotInk('mtg2', 15), rule: night ? PRISM_NIGHT_OUTLINE_LEVEL : 7, mark: 8 };
    case 'smoked-twin':
      return { label: 15, body: 15, rule: night ? 10 : 6, mark: 15 };
    default:
      return { label: 12, body: 12, rule: 6, mark: 8 };
  }
}

// Convert cap height (px) to CSS font size (em) matching each bundled font's exact cap/upm ratio.
const CAP_RATIO = {
  blexmono: 698 / 1000,
  robotomono: 714 / 1000,
  chakra: 700 / 1000,
  chivo: 686 / 1000,
} as const;

function fontCss(familyId: keyof typeof CAP_RATIO, capPx: number, weight = 400): string {
  const em = capPx / CAP_RATIO[familyId];
  const fam = familyId === 'chakra' ? '"HUDF-chakra", "HUDF-robotomono", sans-serif'
    : familyId === 'chivo' ? '"HUDF-chivo", "HUDF-blexmono", monospace'
    : familyId === 'robotomono' ? '"HUDF-robotomono", monospace'
    : '"HUDF-blexmono", "HUDF-robotomono", monospace';
  return `${weight} ${em.toFixed(2)}px ${fam}`;
}

function sizeScale(textSize: HudTextSize = 'normal'): number {
  return textSize === 'larger' ? 1.30 : textSize === 'large' ? 1.15 : 1.0;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (maxW <= 0) return '';
  if (ctx.measureText(text).width <= maxW) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > maxW) chars.pop();
  return chars.join('').trimEnd() + '…';
}

function drawRoundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCurvedBaselineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  baseMid: number,
  baseEdge: number,
  halfSpan: number,
  font: string,
  color: string,
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  const chars = Array.from(text);
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  let cursor = -total / 2;
  for (let i = 0; i < chars.length; i++) {
    const xOff = cursor + widths[i] / 2;
    cursor += widths[i];
    const u = Math.max(-1, Math.min(1, xOff / halfSpan));
    const y = baseMid - (baseMid - baseEdge) * (u * u);
    const dyDx = -2 * (baseMid - baseEdge) * u / halfSpan;
    ctx.save();
    ctx.translate(cx + xOff, y);
    ctx.rotate(Math.atan(dyDx));
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

// Shared Vector Ledger / Capital Maven open caliper bracket (Eugene's Round 1 pick: zero fill, Day & Night).
function drawCaliperJarvis(
  ctx: CanvasRenderingContext2D,
  y: number,
  state: HudJarvisState,
  opts: { k: number; ink: (n: number) => string; palette: JarvisPalette; isListen: boolean; dim: boolean; text: string; right: string },
): void {
  const { k, ink, palette, isListen, dim, text, right } = opts;
  const x = 188, w = 200, h = 22, cx = x + w / 2; // centered on rail axis x=288
  const tag = isListen ? 'JARVIS' : (right ? `JARVIS · ${right}` : 'JARVIS · LIVE');
  ctx.font = '500 7px "HUDF-robotomono", monospace';
  const gap = Math.ceil(ctx.measureText(tag).width) + 10;

  ctx.strokeStyle = ink(palette.rule);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, y + (isListen ? 7 : h));
  ctx.lineTo(x + 0.5, y + 0.5);
  ctx.lineTo(cx - gap / 2, y + 0.5);
  ctx.moveTo(cx + gap / 2, y + 0.5);
  ctx.lineTo(x + w - 0.5, y + 0.5);
  ctx.lineTo(x + w - 0.5, y + (isListen ? 7 : h));
  if (!isListen) {
    ctx.moveTo(x + 0.5, y + h - 0.5); ctx.lineTo(x + 26, y + h - 0.5);
    ctx.moveTo(x + w - 26, y + h - 0.5); ctx.lineTo(x + w - 0.5, y + h - 0.5);
  }
  ctx.stroke();

  // Registration ticks on caliper shoulders
  ctx.fillStyle = ink(palette.mark);
  ctx.fillRect(x + 6, y - 2, 1, 5);
  ctx.fillRect(x + w - 7, y - 2, 1, 5);

  ctx.fillStyle = ink(palette.label);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, cx, y + 1);

  if (isListen) {
    // 5-dot quiet listening indicator centered under JARVIS
    ctx.fillStyle = ink(palette.mark);
    for (let i = -2; i <= 2; i++) ctx.fillRect(cx + i * 7 - 1, y + 11, 2, 2);
  } else {
    const px = Math.min(12.2, Math.round(9.2 * k * 10) / 10);
    ctx.font = `400 ${px}px "HUDF-blexmono", monospace`;
    ctx.fillStyle = ink(dim ? palette.mark : palette.body);
    ctx.fillText(fitText(ctx, text || 'Speak…', w - 16), cx, y + 13.5);
  }
}

// Parsed Scientifica 5x11 bitmap font (matching Vector Ledger's Normal MSG list font pixel-for-pixel).
type SciGlyph = { adv: number; w: number; h: number; rows: number[] };
let sciMap: Map<number, SciGlyph> | undefined;
function getSciMap(): Map<number, SciGlyph> {
  if (sciMap) return sciMap;
  const map = new Map<number, SciGlyph>();
  const bytesPerRow = Math.ceil(SCIENTIFICA.width / 8);
  const digits = bytesPerRow * 2;
  for (const entry of SCIENTIFICA.glyphs.split(';')) {
    if (!entry) continue;
    const [hex, bits] = entry.split(':');
    if (!bits) continue;
    const rows: number[] = [];
    for (let i = 0; i < SCIENTIFICA.height; i++) {
      rows.push(parseInt(bits.slice(i * digits, i * digits + digits), 16) || 0);
    }
    map.set(parseInt(hex, 16), { adv: SCIENTIFICA.width, w: SCIENTIFICA.width, h: SCIENTIFICA.height, rows });
  }
  sciMap = map;
  return map;
}

function sciWidth(text: string): number {
  return Array.from(text).length * SCIENTIFICA.width;
}

function fitSci(text: string, maxW: number): string {
  if (maxW <= 0 || sciWidth(text) <= maxW) return text;
  const chars = Array.from(text);
  const ell = getSciMap().has(0x2026) ? '…' : '...';
  while (chars.length > 0 && sciWidth(chars.join('').trimEnd() + ell) > maxW) chars.pop();
  return chars.length ? chars.join('').trimEnd() + ell : '';
}

function drawSciText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  yCenter: number,
  align: 'left' | 'right',
  maxW: number,
): number {
  const map = getSciMap();
  const s = fitSci(text, maxW);
  const w = sciWidth(s);
  const x0 = Math.round(align === 'right' ? x - w : x);
  // Scientifica 'H' cap ink occupies rows 2..8 of the 11 px cell -> capTop=2, capH=7 -> center at 5.5
  const top = Math.round(yCenter - 5.5);
  const shift = 8 * Math.ceil(SCIENTIFICA.width / 8) - 1;
  let pen = x0;
  for (const ch of Array.from(s)) {
    const g = map.get(ch.codePointAt(0)!);
    if (!g) { pen += SCIENTIFICA.width; continue; }
    for (let r = 0; r < g.h; r++) {
      const row = g.rows[r];
      if (!row) continue;
      for (let c = 0; c < g.w; c++) {
        if (!((row >>> (shift - c)) & 1)) continue;
        let e = c;
        while (e + 1 < g.w && ((row >>> (shift - 1 - e)) & 1)) e++;
        ctx.fillRect(pen + c, top + r, e - c + 1, 1);
        c = e;
      }
    }
    pen += g.adv;
  }
  return w;
}

// Vector Ledger bottom-left MSG-row Jarvis (strictly inside fine-2, zero popup/frame, matches MSG list geometry & font).
// - Left: 18 px 3D spinning Frosted Iris (6-blade hexagonal optical aperture, crisp 1 px VL line language).
// - Right:
//   * Listening idle (progress <= 0.01): "Jarvis: listening" + animated dots ('.' to '.....') centered beside the iris.
//   * Active / opening: MSG's hairline header grammar ("JARVIS ─── LIVE") + list-font words beside the iris
//     (iris spins faster on wake/live, settles into a locked concentric aperture when the command lands).
function drawVectorLedgerMsgJarvis(
  ctx: CanvasRenderingContext2D,
  state: HudJarvisState,
  opts: {
    textSize: HudTextSize;
    ink: (n: number) => string;
    palette: JarvisPalette;
    isListen: boolean;
    dim: boolean;
    crisp: boolean;
    text: string;
    right: string;
    progress?: number;
    irisFrame?: number;
    idleAnimated?: boolean;
  },
): void {
  const { textSize, ink, palette, isListen, dim, crisp, text, right } = opts;
  const p = Math.max(0, Math.min(1, opts.progress ?? (isListen ? 0 : 1)));
  const L = vectorLedgerMsgJarvisLayout(textSize);
  const { x0, w, r1Cy, r1RuleY, r2Cy, rect } = L;
  const x1 = x0 + w;
  const useSci = textSize === 'normal';
  const scaledCap = textSize === 'larger' ? 6.8 : 6.0;
  const scaledFont = fontCss('blexmono', scaledCap, 400);

  // Left: 3D Frosted Iris mark (~18-19 px diameter, centered vertically in the 2-row Jarvis home).
  const irisCx = x0 + 9.5;
  const irisCy = Math.round(rect.y + rect.h / 2);
  const irisClip = { x0, y0: rect.y, x1: x0 + FROSTED_IRIS_BOX_W, y1: rect.y + rect.h };
  const irisMode: HudJarvisMode = p <= 0.01 && isListen ? 'listening' : state.mode;
  const pose = frostedIrisPose(irisMode, opts.irisFrame ?? 0, p);
  drawFrostedIris(ctx, irisCx, irisCy, FROSTED_IRIS_RADIUS, pose, palette, ink, crisp, irisClip);

  // Right: text area beside the Frosted Iris (x=34..188, w=154 px).
  const tx0 = x0 + FROSTED_IRIS_BOX_W + FROSTED_IRIS_TEXT_GAP;
  const tw = Math.max(40, x1 - tx0);

  const drawRowText = (str: string, x: number, yCenter: number, align: 'left' | 'right', maxW: number, level: number): number => {
    ctx.fillStyle = ink(level);
    if (useSci) return drawSciText(ctx, str, x, yCenter, align, maxW);
    ctx.font = scaledFont;
    const fitted = fitText(ctx, str, maxW);
    const measured = ctx.measureText(fitted).width;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const tx = align === 'right' ? x - measured : x;
    const base = Math.round(yCenter + scaledCap / 2);
    ctx.fillText(fitted, tx, base);
    return measured;
  };

  // Idle listening (progress 0): spinning Frosted Iris + "Jarvis: listening" + animated dots ('.' to '.....').
  if (p <= 0.01) {
    const lineCy = irisCy;
    const hw = drawRowText('Jarvis:', tx0, lineCy, 'left', tw, palette.label);
    const lw = drawRowText(' listening', tx0 + hw, lineCy, 'left', tw - hw, palette.body);
    const dotX0 = Math.round(tx0 + hw + lw + 4);
    const animated = opts.idleAnimated ?? (opts.irisFrame !== undefined);
    const dotCount = frostedIrisListeningDots(opts.irisFrame ?? 0, animated);
    ctx.fillStyle = ink(palette.mark);
    for (let i = 0; i < dotCount; i++) {
      if (dotX0 + i * 5 + 2 <= x1) ctx.fillRect(dotX0 + i * 5, Math.round(lineCy) + 1, 2, 2);
    }
    return;
  }

  // Opening Step 1 (progress ~0.25): "JA" + leading hairline sweeping rightward; Row 2 bright cursor |
  if (p < 0.40) {
    const lw = drawRowText('JA', tx0, r1Cy, 'left', tw, palette.label);
    const rx = Math.round(tx0 + lw + 4);
    const ruleW = Math.max(10, Math.min(x1 - rx - 4, Math.round((tw - lw - 12) * 0.32)));
    ctx.fillStyle = ink(palette.rule);
    ctx.fillRect(rx, r1RuleY, ruleW, 1);
    ctx.fillStyle = ink(palette.mark);
    ctx.fillRect(rx + ruleW, r1RuleY, 4, 1);
    ctx.fillRect(tx0, Math.round(r2Cy) - 3, 2, 7);
    return;
  }

  // Opening Step 2 (progress ~0.55): "JARVIS" + rule extending across list width; Row 2 scan pips
  if (p < 0.70) {
    const lw = drawRowText('JARVIS', tx0, r1Cy, 'left', tw * 0.58, palette.label);
    const rx = Math.round(tx0 + lw + 4);
    const ruleW = Math.max(16, Math.min(x1 - rx - 4, Math.round((tw - lw - 12) * 0.72)));
    ctx.fillStyle = ink(palette.rule);
    ctx.fillRect(rx, r1RuleY, ruleW, 1);
    ctx.fillStyle = ink(palette.mark);
    ctx.fillRect(rx + ruleW, r1RuleY, 4, 1);
    ctx.fillRect(tx0, Math.round(r2Cy), 2, 2);
    ctx.fillRect(tx0 + 6, Math.round(r2Cy), 2, 2);
    ctx.fillRect(tx0 + 12, Math.round(r2Cy), 2, 2);
    return;
  }

  // Opening Step 3 (progress ~0.82) & Locked Open (1.0): full MSG-grammar header + list-font words!
  const isReveal = p < 0.96;
  const tag = right ? right.toUpperCase() : (state.mode === 'live' ? 'LIVE' : '');
  const lw = drawRowText('JARVIS', tx0, r1Cy, 'left', tw * 0.58, palette.label);
  const rw = tag ? drawRowText(tag, x1, r1Cy, 'right', tw * 0.36, palette.body) : 0;
  const rStart = Math.round(tx0 + lw + 4);
  const rEnd = Math.round(rw ? x1 - rw - 4 : x1);
  if (rEnd > rStart) {
    ctx.fillStyle = ink(palette.rule);
    ctx.fillRect(rStart, r1RuleY, rEnd - rStart, 1);
  }
  const bodyLevel = isReveal || dim ? Math.max(palette.rule, palette.body - 1) : palette.body;
  drawRowText(text || 'Speak…', tx0, r2Cy, 'left', tw, bodyLevel);
}

// Draw a style's approved Jarvis element onto a 576 x 288 2D Canvas context.
function drawHudJarvisPanel(ctx: CanvasRenderingContext2D, styleId: HudStyleId, state: HudJarvisState, opts: HudJarvisOptions): void {
  const { night = false, crisp = false, textSize = 'normal', perspective = 'full', progress } = opts;
  const isListen = state.mode === 'listening';
  const dim = !!state.dim;
  const text = (state.text ?? '').trim();
  const right = (state.right ?? '').trim();
  const k = sizeScale(textSize);
  const ink = (n: number) => `rgb(0,${inkByte(n)},0)`;
  const palette = hudJarvisPalette(styleId, night, opts.design);
  const tagLevel = palette.label;
  const bodyLevel = dim ? Math.max(palette.rule, palette.body - 3) : palette.body;

  ctx.save();
  if (styleId === 'vector-ledger') {
    // Bottom-left MSG list last two rows with spinning 3D Frosted Iris at left (fine-2 only).
    drawVectorLedgerMsgJarvis(ctx, state, {
      textSize, ink, palette, isListen, dim, crisp, text, right, progress,
      irisFrame: opts.irisFrame, idleAnimated: opts.idleAnimated,
    });
  } else if (styleId === 'capital-maven') {
    // Same bracketed caliper under Capital Maven rail (centered on x=288, y=42..64 aligned to stk_1 readout top).
    drawCaliperJarvis(ctx, 42, state, { k, ink, palette, isListen, dim, text, right });
  } else if (styleId === 'rain-archive') {
    // Round 2 Archival Index: borderless single line on baseline y=32 locked to DESIGN REVIEW · 28M (y=27..32) & clock 14:32 (y=33).
    const cx = 288;
    const baseY = 32;
    const maxW = 240;
    const cap = +(5.5 * k).toFixed(2);
    ctx.font = fontCss('blexmono', cap, 400);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    const suffix = right ? ` · ${right.toUpperCase()}` : '';
    const prefix = '— JARVIS · ';
    const endDash = ' —';
    const fixedW = ctx.measureText(prefix + suffix + endDash).width;
    const bodyTxt = fitText(ctx, isListen ? 'LISTENING' : (text || 'SPEAK…').toUpperCase(), maxW - fixedW);
    const fullW = ctx.measureText(`${prefix}${bodyTxt}${suffix}${endDash}`).width;
    let pen = Math.round(cx - fullW / 2);

    const drawSeg = (s: string, lv: number) => {
      ctx.fillStyle = ink(lv);
      ctx.fillText(s, pen, baseY);
      const w = ctx.measureText(s).width;
      pen += w;
      return w;
    };
    drawSeg('— ', palette.rule);
    const jStart = pen;
    const jW = drawSeg('JARVIS', tagLevel);
    // 1 px archival index underline strictly beneath JARVIS (echoing the bottom rail active underline)
    ctx.fillStyle = ink(palette.rule);
    ctx.fillRect(Math.round(jStart), baseY + 3, Math.round(jW), 1);

    drawSeg(' · ', palette.mark);
    drawSeg(bodyTxt, bodyLevel);
    if (suffix) drawSeg(suffix, bodyLevel);
    drawSeg(' —', palette.rule);
  } else if (styleId === 'smoked-optics') {
    // Round 2 Smoked Optics: text-first on baseline y=23 (DESIGN REVIEW / IN 28M / date); IN 28M-matched micro-pill y=15..26 around JARVIS only.
    const cx = 288;
    const baseY = 23;
    const pillTop = 15;
    const pillH = 11;
    const maxTotalW = 204;
    const tagCap = +(5.2 * Math.min(k, 1.08)).toFixed(2);
    const bodyCap = +(5.0 * k).toFixed(2);
    const tagFont = fontCss('chakra', tagCap, 600);
    const bodyFont = fontCss('blexmono', bodyCap, 400);

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = tagFont;
    const tagW = Math.ceil(ctx.measureText('JARVIS').width);
    const orbSpace = 8;
    const padX = 4;
    const pillW = Math.ceil(padX + orbSpace + tagW + padX);

    const gap = 6;
    const rightStr = right ? ` · ${right}` : '';
    ctx.font = bodyFont;
    const rightW = rightStr ? Math.ceil(ctx.measureText(rightStr).width) : 0;
    const bodyTxt = fitText(ctx, isListen ? 'LISTENING' : (text || 'Speak…'), maxTotalW - pillW - gap - rightW);
    const bodyW = Math.ceil(ctx.measureText(bodyTxt).width);
    const totalW = pillW + gap + bodyW + rightW;
    const x0 = Math.round(cx - totalW / 2);

    // Small IN 28M-matched micro-pill strictly around JARVIS (0 fill in Night & Listening; subtle L1 fill in Day Active)
    drawRoundedRectPath(ctx, x0 + 0.5, pillTop + 0.5, pillW - 1, pillH - 1, 2.5);
    if (!night && !isListen) {
      ctx.fillStyle = ink(1);
      ctx.fill();
    }
    ctx.strokeStyle = ink(palette.rule);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Smoked Optics tiny optical orb dot inside micro-tag
    const orbX = x0 + padX + 2;
    const orbY = Math.round(pillTop + pillH / 2);
    ctx.fillStyle = ink(palette.mark);
    ctx.beginPath();
    ctx.arc(orbX, orbY, isListen ? 1.5 : 2.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = tagFont;
    ctx.fillStyle = ink(tagLevel);
    ctx.fillText('JARVIS', x0 + padX + orbSpace, baseY);

    ctx.font = bodyFont;
    ctx.fillStyle = ink(bodyLevel);
    ctx.fillText(bodyTxt, x0 + pillW + gap, baseY);

    if (rightStr) {
      ctx.fillStyle = ink(bodyLevel);
      ctx.fillText(rightStr, x0 + pillW + gap + bodyW, baseY);
    }
  } else if (styleId === 'smoked-twin') {
    const layout = smokedTwinLayout(opts.bandOrder ?? DEFAULT_SMOKED_TWIN_BAND_ORDER);
    const look = opts.jarvisLook ?? DEFAULT_SMOKED_TWIN_JARVIS_LOOK;
    const rect = layout.jarvisRect;
    if (!night) {
      ctx.fillStyle = ink(1);
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    const mode = state.mode === 'listening' && (progress === undefined || progress <= 0.01)
      ? 'listening'
      : progress !== undefined && progress < 0.85
        ? 'wake'
        : state.mode;
    drawSmokedTwinJarvis(ctx as unknown as HudContext, {
      layout,
      state: { look, mode, text: state.text, right: state.right, dim: state.dim, progress, phase: opts.phase },
      night,
      textSize,
      ink,
    });
  } else if (styleId === 'phosphor-strata') {
    // Round 2 Phosphor Strata: baseline y=28 (28M / DESIGN REVIEW); 28M-twin JARVIS micro-pill y=18..32 (h=14, 6.2px Roboto Mono 700).
    const cx = 288;
    const baseY = 28;
    const pillTop = 18;
    const pillH = 14;
    const maxTotalW = 204;
    const tagCap = +(6.2 * Math.min(k, 1.12)).toFixed(2);
    const bodyCap = +(5.2 * k).toFixed(2);
    const tagFont = fontCss('robotomono', tagCap, 700);
    const bodyFont = fontCss('blexmono', bodyCap, 400);

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = tagFont;
    const tagW = Math.ceil(ctx.measureText('JARVIS').width);
    const padX = 5;
    const pillW = tagW + padX * 2;

    const gap = 7;
    const rightStr = right ? ` · ${right}` : '';
    ctx.font = bodyFont;
    const rightW = rightStr ? Math.ceil(ctx.measureText(rightStr).width) : 0;
    const bodyTxt = fitText(ctx, isListen ? 'LISTENING' : (text || 'SPEAK…').toUpperCase(), maxTotalW - pillW - gap - rightW);
    const bodyW = Math.ceil(ctx.measureText(bodyTxt).width);
    const totalW = pillW + gap + bodyW + rightW;
    const x0 = Math.round(cx - totalW / 2);

    const knockout = !night && !isListen;
    if (knockout) {
      ctx.fillStyle = ink(tagLevel);
      ctx.fillRect(x0, pillTop, pillW, pillH);
    } else {
      ctx.strokeStyle = ink(palette.rule);
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.5, pillTop + 0.5, pillW - 1, pillH - 1);
    }

    ctx.font = tagFont;
    ctx.fillStyle = knockout ? 'rgb(0,0,0)' : ink(tagLevel);
    ctx.fillText('JARVIS', x0 + padX, baseY);
    if (knockout) ctx.fillText('JARVIS', x0 + padX, baseY);

    ctx.font = bodyFont;
    ctx.fillStyle = ink(bodyLevel);
    ctx.fillText(bodyTxt, x0 + pillW + gap, baseY);

    if (rightStr) {
      ctx.fillStyle = ink(bodyLevel);
      ctx.fillText(rightStr, x0 + pillW + gap + bodyW, baseY);
    }
  } else if (styleId === 'veil-meridian') {
    // Round 1 text-only curved look shifted UP for a clearer center (28px above keepClear y=84) + visible JARVIS · LISTENING.
    const cx = 288;
    const baseMid = 56;
    const fullDrop = 5.6; // matches topCanopyY curvature 0.00062/px over halfSpan=95
    const curveDrop = perspective === 'off' ? 0 : perspective === 'subtle' ? fullDrop * 0.52 : fullDrop;
    const baseEdge = baseMid - curveDrop;
    const halfSpan = 95;
    const cap = +(5.0 * k).toFixed(2);
    const font = fontCss('blexmono', cap, 400);

    // Solid pearl bead on apex symmetry axis x=288, y=45 (5px below date baseline y=40)
    ctx.fillStyle = ink(palette.mark);
    ctx.beginPath();
    ctx.arc(cx, 45, isListen ? 1.8 : 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = font;
    const maxW = 192;
    let shown: string;
    if (isListen) {
      shown = 'JARVIS · LISTENING';
    } else {
      const suffix = ` · ${right || 'LIVE'}`;
      const prefix = 'JARVIS · ';
      const bodyTxt = fitText(ctx, text || 'Speak…', maxW - ctx.measureText(prefix + suffix).width);
      shown = `${prefix}${bodyTxt}${suffix}`;
    }

    if (curveDrop === 0) {
      ctx.fillStyle = ink(bodyLevel);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center';
      ctx.fillText(shown, cx, baseMid);
    } else {
      drawCurvedBaselineText(ctx, shown, cx, baseMid, baseEdge, halfSpan, font, ink(bodyLevel));
    }
  } else {
    // Round 2 Prism Chassis: centered on dock axis x=288; yMid tracks projected BLADE_TL/TR inner nose center (Off 21.5 / Subtle 32.5 / Full 41.0).
    const cx = 288;
    const leftH = prismHomography('left', perspective);
    const [innerLeftX, yMidRaw] = leftH.forward(186, 21.5);
    const yMid = Math.round(yMidRaw * 2) / 2;
    const availW = Math.max(140, Math.floor((cx - innerLeftX - 12) * 2));

    const tagCap = +(5.2 * Math.min(k, 1.18)).toFixed(2);
    const bodyCap = +(4.9 * k).toFixed(2);
    const tagFont = fontCss('chakra', tagCap, 600);
    const bodyFont = fontCss('chivo', bodyCap, 500);
    const baseY = Math.round(yMid + bodyCap / 2);
    const optMid = baseY - bodyCap / 2;
    const words = isListen ? 'LISTENING' : (text || 'SPEAK…').toUpperCase();
    const rightStr = right ? ` · ${right.toUpperCase()}` : '';
    // Small projected outline text loses thin stems after quantization. Use the existing integer-pixel
    // glyphs here at the deepest settings, keeping the outline font for characters outside that bitmap.
    const bitmapText = crisp && Array.from(`${words}${right}`).every(ch => getSciMap().has(ch.codePointAt(0)!));
    const measure = (string: string) => bitmapText ? sciWidth(string) : Math.ceil(ctx.measureText(string).width);
    const print = (string: string, x: number, level: number) => {
      ctx.fillStyle = ink(level);
      if (bitmapText) drawSciText(ctx, string, x, optMid, 'left', availW);
      else ctx.fillText(string, x, baseY);
    };

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = tagFont;
    const tagW = measure('JARVIS');
    const pipW = 8;
    const sepTxt = ' · ';
    ctx.font = bodyFont;
    const sepW = measure(sepTxt);
    const rightW = measure(rightStr);
    const bodyWidth = availW - pipW - tagW - sepW - rightW - 20;
    const bodyTxt = bitmapText ? fitSci(words, bodyWidth) : fitText(ctx, words, bodyWidth);
    const bodyW = measure(bodyTxt);

    const totalW = pipW + tagW + sepW + bodyW + rightW;
    const x0 = Math.round(cx - totalW / 2);

    // Whisper-thin 8 px alignment ticks pointing outward toward blade noses on optical midline (no box!)
    ctx.fillStyle = ink(palette.rule);
    ctx.fillRect(x0 - 12, Math.round(optMid), 8, 1);
    ctx.fillRect(x0 + totalW + 4, Math.round(optMid), 8, 1);

    // Faceted 4-point diamond pip (outline in Listening & Night, filled in Day Active)
    const dx = x0 + 2.5, dy = optMid, dr = 2.4;
    if (crisp) {
      const dotX = Math.round(dx), dotY = Math.round(dy);
      ctx.fillStyle = ink(palette.mark);
      for (let row = -2; row <= 2; row++) {
        const half = 2 - Math.abs(row);
        if (!night && !isListen) ctx.fillRect(dotX - half, dotY + row, 2 * half + 1, 1);
        else {
          ctx.fillRect(dotX - half, dotY + row, 1, 1);
          ctx.fillRect(dotX + half, dotY + row, 1, 1);
        }
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(dx, dy - dr);
      ctx.lineTo(dx + dr, dy);
      ctx.lineTo(dx, dy + dr);
      ctx.lineTo(dx - dr, dy);
      ctx.closePath();
      if (!night && !isListen) {
        ctx.fillStyle = ink(palette.mark);
        ctx.fill();
      } else {
        ctx.strokeStyle = ink(palette.mark);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    ctx.font = tagFont;
    print('JARVIS', x0 + pipW, tagLevel);

    ctx.font = bodyFont;
    print(sepTxt, x0 + pipW + tagW, palette.rule);
    print(bodyTxt, x0 + pipW + tagW + sepW, bodyLevel);
    if (rightStr) print(rightStr, x0 + pipW + tagW + sepW + bodyW, bodyLevel);
  }
  ctx.restore();
}

function tilesToFull(tiles: readonly (readonly number[])[]): Uint8Array {
  const full = new Uint8Array(W * H);
  for (const [i, tile] of FINE_TILES.entries()) {
    const src = tiles[i];
    if (!src) continue;
    for (let y = 0; y < tile.height; y++) {
      const row = y * tile.width;
      const off = (tile.yPosition + y) * W + tile.xPosition;
      for (let x = 0; x < tile.width; x++) full[off + x] = src[row + x];
    }
  }
  return full;
}

function fullToTiles(full: Uint8Array): number[][] {
  return FINE_TILES.map(tile => {
    const out = new Array<number>(tile.width * tile.height);
    for (let y = 0; y < tile.height; y++) {
      const off = (tile.yPosition + y) * W + tile.xPosition;
      const row = y * tile.width;
      for (let x = 0; x < tile.width; x++) out[row + x] = full[off + x];
    }
    return out;
  });
}

// Composite the style's themed Jarvis element onto baseTiles strictly within its caption rect.
// Vector Ledger uses the last 1–2 rows of the bottom-left MSG list (fine-2 only: fine-0, fine-1, fine-3 stay
// byte-identical); all other six styles stay in the top half (y < 84, fine-2 and fine-3 byte-identical).
export function paintHudJarvisTiles(
  baseTiles: readonly (readonly number[])[],
  ctx: HudContext | null | undefined,
  styleId: HudStyleId,
  state: HudJarvisState,
  opts: HudJarvisOptions = {},
): number[][] {
  const full = tilesToFull(baseTiles);
  const userLevel = opts.userLevel ?? INK_MAX;
  const crisp = opts.crisp || opts.night || userLevel <= HUD_CRISP_START;
  const textSize = opts.textSize ?? 'normal';
  const rect = hudJarvisRect(styleId, opts.perspective ?? 'full', textSize, opts.bandOrder ?? DEFAULT_SMOKED_TWIN_BAND_ORDER);
  const isVlIdle = styleId === 'vector-ledger'
    && state.mode === 'listening'
    && (opts.progress === undefined || opts.progress <= 0.01);
  const c2d = ctx as CanvasRenderingContext2D | null | undefined;
  if (c2d && typeof c2d.getImageData === 'function' && typeof c2d.beginPath === 'function' && typeof c2d.measureText === 'function') {
    c2d.save();
    c2d.fillStyle = '#000000';
    c2d.fillRect(rect.x, rect.y, rect.w, rect.h);
    // The base tiles already carry their output levels. Dim only the newly rasterized caption.
    drawHudJarvisPanel(crisp ? crispHudContext(c2d) : c2d, styleId, state, { ...opts, crisp, night: crisp });
    c2d.restore();
    const rgba = c2d.getImageData(rect.x, rect.y, rect.w, rect.h).data;
    if (crisp) {
      writeHudMask(rgba, hudMaskInk(userLevel, !!opts.night), full, rect.w, rect.h, W, rect.y * W + rect.x);
      return fullToTiles(full);
    }
    let lit = 0;
    for (let y = 0; y < rect.h; y++) {
      for (let x = 0; x < rect.w; x++) {
        const g = rgba[(y * rect.w + x) * 4 + 1];
        const q = Math.round(g / 17) * 17;
        if (q > 0) lit++;
        full[(rect.y + y) * W + (rect.x + x)] = scaleGlassPixel(q, userLevel);
      }
    }
    if (lit > 0) return fullToTiles(full);
  }
  // Software fallback for headless unit-test stubs without a real 2D canvas rasterizer.
  const palette = hudJarvisPalette(styleId, opts.night ?? false, opts.design);
  const ink = crisp ? hudMaskInk(userLevel, !!opts.night) : scaleGlassPixel(inkByte(palette.label), userLevel);
  const surface = new Surface('scientifica', ink);
  surface.pixels.set(full);
  surface.rect(rect.x, rect.y, rect.w, rect.h, 0);
  const p = opts.progress;
  const textX = styleId === 'vector-ledger' ? rect.x + FROSTED_IRIS_BOX_W + FROSTED_IRIS_TEXT_GAP : rect.x;
  const textW = Math.max(20, rect.x + rect.w - textX);
  if (styleId === 'vector-ledger') {
    const pose = frostedIrisPose(isVlIdle ? 'listening' : state.mode, opts.irisFrame ?? 0, p);
    const irisClip = { x0: rect.x, y0: rect.y, x1: rect.x + FROSTED_IRIS_BOX_W, y1: rect.y + rect.h };
    rasterizeFrostedIris(
      rect.x + 9.5,
      Math.round(rect.y + rect.h / 2),
      FROSTED_IRIS_RADIUS,
      pose,
      palette,
      crisp,
      irisClip,
      (x, y, lv) => {
        surface.pixels[y * W + x] = crisp ? ink : scaleGlassPixel(inkByte(lv), userLevel);
      },
    );
  }
  const dots = '.'.repeat(frostedIrisListeningDots(opts.irisFrame ?? 0, opts.idleAnimated ?? (opts.irisFrame !== undefined)));
  const label = isVlIdle
    ? `Jarvis: listening ${dots}`
    : state.right ? `JARVIS ${state.text ?? ''} ${state.right}`.trim() : `JARVIS ${state.text ?? ''}`.trim();
  const cols = Math.max(1, Math.floor((textW - 4) / 5));
  surface.text(label.slice(0, cols), textX, rect.y + Math.max(0, Math.floor((rect.h - 11) / 2)), cols, ink);
  if (typeof p === 'number' && styleId === 'vector-ledger' && !isVlIdle) {
    const span = Math.max(12, Math.round((textW - 8) * Math.max(0.1, Math.min(1, p))));
    surface.rect(textX, rect.y + 4, span, 1, ink);
  }
  return surface.tiles();
}
