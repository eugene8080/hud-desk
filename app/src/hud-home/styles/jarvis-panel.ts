// Per-style themed Hey Jarvis HUD caption (576 x 288, 16-level monochrome green G2).
// Track 1 styles use their bottom-left message rows. The other styles draw their own
// caption, keeping the clear center dark. Captions follow the HUD's text sizes and Night palettes.
import { FINE_TILES, inkByte, INK_MAX, scaleGlassPixel, SCREEN, Surface } from '../../fine-text';
import { SCIENTIFICA } from '../../fonts/glyphs';
import type { HudBandOrder, HudJarvisLook, HudNightMode, HudTextSize, TextPerspective } from '../hud-catalog';
import type { HudContext, HudDesign } from '../hud-pure.mjs';
import { crispHudContext, HUD_CRISP_START, hudMaskInk, writeHudMask } from '../hud-crisp';
import { CAPITAL_MAVEN_LIST, capitalMavenListMetrics } from './capital-maven';
import {
  drawFrostedIris, FROSTED_IRIS_BOX_W, FROSTED_IRIS_RADIUS, FROSTED_IRIS_TEXT_GAP,
  frostedIrisListeningDots, frostedIrisPose, rasterizeFrostedIris,
} from './frosted-iris';
import { phosphorMessageRows } from './phosphor-strata';
import { PRISM_JARVIS_BOUNDS } from './prism-chassis';
import { DEFAULT_SMOKED_TWIN_BAND_ORDER, DEFAULT_SMOKED_TWIN_JARVIS_LOOK, drawSmokedTwinJarvis, smokedTwinLayout } from './smoked-twin-jarvis';
import { drawWarpedRun, type TextWarpSpec } from './text-warp';
import { leftArcX, veilMessageRows, veilSideWarp } from './veil-meridian';
import { archivalMessageRows } from './rain-archive';
import { smokedOpticsMessagePaneContains, smokedOpticsMessagePaneWash, smokedOpticsMessageRows } from './smoked-optics';
import { sodiumHazeJarvisContains, sodiumHazeJarvisDayFill, sodiumHazeJarvisMetrics } from './sodium-haze';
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
  // Spinning 3D Frosted Iris frame index (~10 deg/frame idle, ~18 deg/frame active).
  irisFrame?: number;
  // Whether idle listening animates the trailing dots ('.'..'.....'). Defaults to true when irisFrame is provided.
  idleAnimated?: boolean;
};

// Bottom-left single-quadrant (fine-2) Jarvis activation pacing:
// Physical G2 beta 1.0.337 measured ~145–150 ms (~6.7–6.9 fps) per 288×144 quadrant.
export const VECTOR_LEDGER_JARVIS_FRAME_MS = 145;
export const VECTOR_LEDGER_JARVIS_OPEN_STEPS = [0.25, 0.55, 0.82, 1.0] as const;
export const VECTOR_LEDGER_JARVIS_CLOSE_STEPS = [0.45, 0.0] as const;

const W = SCREEN.width;
const H = SCREEN.height;

// Default (Full perspective, Normal text size) per-style caption bounds (all strictly outside keepClear).
// The list styles use fine-2. The two-band style uses its fast band.
export const HUD_JARVIS_RECTS: Record<HudStyleId, { x: number; y: number; w: number; h: number }> = {
  'vector-ledger':   { x: 10, y: 262, w: 178, h: 24 },
  'capital-maven':   capitalMavenJarvisLayout('normal', false).rect,
  'rain-archive':    archivalJarvisLayout('normal', false).rect,
  'smoked-optics':   smokedOpticsJarvisLayout('normal', false).rect,
  'phosphor-strata': phosphorJarvisLayout('normal', false).rect,
  'veil-meridian':   veilJarvisLayout('normal', false, 'full').rect,
  'prism-chassis':   PRISM_JARVIS_BOUNDS,
  'smoked-twin':     smokedTwinLayout('fast-top').jarvisRect,
  'sodium-haze':     sodiumHazeJarvisLayout('normal').rect,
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

function capitalMavenJarvisLayout(textSize: HudTextSize, idle: boolean) {
  const { x: x0, w } = CAPITAL_MAVEN_LIST;
  const { cap, rowH, yTop, titleH, capLines } = capitalMavenListMetrics(textSize);
  return blexMsgJarvisLayout(x0, w, yTop + titleH + 3.5, rowH, capLines, cap, idle);
}

function archivalJarvisLayout(textSize: HudTextSize, idle: boolean) {
  const { x, w, firstY, rowH, rows, cap } = archivalMessageRows(textSize);
  return blexMsgJarvisLayout(x, w, firstY, rowH, rows, cap, idle);
}

function phosphorJarvisLayout(textSize: HudTextSize, idle: boolean) {
  const { x, w, firstY, rowH, rows, cap } = phosphorMessageRows(textSize);
  return { ...blexMsgJarvisLayout(x, w, firstY, rowH, rows, cap, idle), dayFill: 1 };
}

function smokedOpticsJarvisLayout(textSize: HudTextSize, idle: boolean): MsgJarvisLayout {
  const { x, w, firstY, rowH, rows, cap } = smokedOpticsMessageRows(textSize);
  const layout = blexMsgJarvisLayout(x, w, firstY, rowH, rows, cap, idle);
  const irisCy = 261;
  const top = Math.min(layout.rect.y, irisCy - 9);
  return {
    ...layout, irisCy, rect: { x, y: top, w, h: 271 - top },
    dayFill: smokedOpticsMessagePaneWash, replaceAt: smokedOpticsMessagePaneContains,
  };
}

function sodiumHazeJarvisLayout(textSize: HudTextSize): MsgJarvisLayout {
  return {
    ...sodiumHazeJarvisMetrics(textSize),
    dayFill: sodiumHazeJarvisDayFill,
    replaceAt: sodiumHazeJarvisContains,
  };
}

function veilJarvisLayout(textSize: HudTextSize, idle: boolean, perspective: TextPerspective): MsgJarvisLayout {
  const { firstY, rowH, rows, cap } = veilMessageRows(textSize);
  const r1Cy = Math.round(firstY + (rows - 2) * rowH);
  const r2Cy = Math.round(firstY + (rows - 1) * rowH);
  const markX = Math.round(leftArcX(r2Cy) + 8);
  const boundaryRow = idle ? r2Cy : r1Cy;
  const x0 = Math.round(leftArcX(boundaryRow) + 8) - 1;
  const right = 191;
  const w = right - x0;
  const textWarp = (y: number) => {
    const x = Math.round(leftArcX(y) + 8);
    return veilSideWarp(perspective, 'left', x, y, 0, right - x);
  };
  const boundaryWarp = textWarp(boundaryRow);
  const startY = (x: number) => Math.ceil(boundaryWarp?.forward(x - x0 - 1, -rowH / 2)[1] ?? boundaryRow - rowH / 2);
  const top = Math.min(startY(x0), startY(right));
  const irisCy = r2Cy + 5;
  return {
    x0, w, r1Cy, r1RuleY: r1Cy, r2Cy, cap, irisCy, markX,
    rect: { x: x0, y: top, w, h: irisCy + 10 - top },
    // The list lies inside the arc. Keep the arc itself behind the unwarped iris.
    textWarp, replaceAt: (x, y) => y >= startY(x) && x >= Math.ceil(leftArcX(y) + 2),
  };
}

function blexMsgJarvisLayout(x0: number, w: number, firstY: number, rowH: number, rows: number, cap: number, idle: boolean) {
  const r1Cy = firstY + (rows - 2) * rowH;
  const r2Cy = r1Cy + rowH;
  // The iris extends below the list. In idle the clear starts after the penultimate row.
  const top = Math.ceil((idle ? r2Cy : r1Cy) - rowH / 2 + 0.5);
  const irisCy = Math.ceil(r2Cy + 4.5);
  return {
    x0, w, r1Cy, r1RuleY: Math.round(r1Cy), r2Cy, cap, irisCy,
    rect: { x: x0, y: top, w, h: irisCy + 10 - top },
  };
}

type MsgJarvisLayout = {
  x0: number; w: number; r1Cy: number; r1RuleY: number; r2Cy: number; cap: number; irisCy?: number;
  dayFill?: number | ((x: number, y: number) => number);
  markX?: number;
  textWarp?: (y: number) => TextWarpSpec | undefined;
  replaceAt?: (x: number, y: number) => boolean;
  rect: { x: number; y: number; w: number; h: number };
};

// A list layout opts the style into the shared Frosted Iris renderer and fine-2 animator.
const msgJarvisLayouts = new Map<HudStyleId, (size: HudTextSize, idle: boolean, perspective: TextPerspective) => MsgJarvisLayout>([
  ['vector-ledger', (size: HudTextSize) => {
    const list = vectorLedgerMsgJarvisLayout(size);
    const anchor = HUD_JARVIS_RECTS['vector-ledger'];
    if (size === 'normal') return { ...list, cap: 0 };
    // Scaled lists end higher. Clear their original last rows and keep Jarvis at the Normal anchor.
    const r2Cy = vectorLedgerMsgJarvisLayout().r2Cy;
    const r1Cy = r2Cy - list.rowH;
    return {
      ...list, cap: size === 'larger' ? 6.8 : 6, r1Cy, r1RuleY: Math.round(r1Cy), r2Cy,
      irisCy: anchor.y + anchor.h / 2,
      rect: { ...list.rect, h: anchor.y + anchor.h - list.rect.y },
    };
  }],
  ['capital-maven', capitalMavenJarvisLayout],
  ['rain-archive', archivalJarvisLayout],
  ['phosphor-strata', phosphorJarvisLayout],
  ['veil-meridian', veilJarvisLayout],
  ['smoked-optics', smokedOpticsJarvisLayout],
  ['sodium-haze', sodiumHazeJarvisLayout],
]);

export const hasBottomLeftJarvis = (styleId: HudStyleId): boolean => msgJarvisLayouts.has(styleId);

// Perspective and text size determine the caption's clear rectangle.
export function hudJarvisRect(
  styleId: HudStyleId,
  perspective: TextPerspective = 'full',
  textSize: HudTextSize = 'normal',
  bandOrder: HudBandOrder = DEFAULT_SMOKED_TWIN_BAND_ORDER,
): { x: number; y: number; w: number; h: number } {
  const msgLayout = msgJarvisLayouts.get(styleId);
  if (msgLayout) return msgLayout(textSize, false, perspective).rect;
  if (styleId === 'smoked-twin') return smokedTwinLayout(bandOrder).jarvisRect;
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
      const messages = slotInk('msgs', 15);
      const scale = (level: number) => Math.max(1, Math.round(messages * level / 15));
      return { label: scale(15), body: scale(14), rule: scale(5), mark: scale(11) };
    }
    case 'rain-archive': {
      const messages = slotInk('msgs', 13);
      return {
        label: messages, body: Math.max(2, messages - 3),
        rule: Math.max(2, messages - 8), mark: Math.max(2, messages - 2),
      };
    }
    case 'smoked-optics': {
      const messages = slotInk('msgs', 15);
      return { label: messages, body: messages, rule: Math.round(messages * 6 / 15), mark: Math.round(messages * 11 / 15) };
    }
    case 'phosphor-strata':
      return { label: 15, body: 15, rule: 7, mark: 11 };
    case 'veil-meridian':
      return { label: slotInk('msgs', 15), body: slotInk('msgs', 15), rule: 8, mark: 11 };
    case 'prism-chassis':
      return { label: 15, body: 14, rule: 8, mark: 12 };
    case 'smoked-twin':
      return { label: 15, body: 15, rule: night ? 10 : 6, mark: 15 };
    case 'sodium-haze':
      return { label: 15, body: 14, rule: 6, mark: 12 };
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

// Bottom-left MSG-row Jarvis (strictly inside fine-2, matches the list's geometry and font).
// - Left: 18 px 3D spinning Frosted Iris (6-blade hexagonal optical aperture, crisp 1 px VL line language).
// - Right:
//   * Listening idle (progress <= 0.01): "Jarvis: listening" + animated dots ('.' to '.....') centered beside the iris.
//   * Active / opening: MSG's hairline header grammar ("JARVIS ─── LIVE") + list-font words beside the iris
//     (iris spins faster on wake/live, settles into a locked concentric aperture when the command lands).
function drawMsgJarvis(
  ctx: CanvasRenderingContext2D,
  state: HudJarvisState,
  layout: MsgJarvisLayout,
  opts: {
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
  const { ink, palette, isListen, dim, crisp, text, right } = opts;
  const p = Math.max(0, Math.min(1, opts.progress ?? (isListen ? 0 : 1)));
  const { x0, w, r1Cy, r1RuleY, r2Cy, rect, cap } = layout;
  const x1 = x0 + w;
  const useSci = cap === 0;
  const scaledFont = fontCss('blexmono', cap, 400);

  // Left: 3D Frosted Iris mark (~18-19 px diameter, centered vertically in the 2-row Jarvis home).
  const markX = layout.markX ?? x0;
  const irisCx = markX + 9.5;
  const irisCy = layout.irisCy ?? Math.round(rect.y + rect.h / 2);
  const irisClip = { x0: markX, y0: rect.y, x1: markX + FROSTED_IRIS_BOX_W, y1: rect.y + rect.h };
  const irisMode: HudJarvisMode = p <= 0.01 && isListen ? 'listening' : state.mode;
  const pose = frostedIrisPose(irisMode, opts.irisFrame ?? 0, p);
  drawFrostedIris(ctx, irisCx, irisCy, FROSTED_IRIS_RADIUS, pose, palette, ink, crisp, irisClip);

  // Right: text area beside the Frosted Iris (x=34..188, w=154 px).
  const tx0 = markX + FROSTED_IRIS_BOX_W + FROSTED_IRIS_TEXT_GAP;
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
    const warp = layout.textWarp?.(yCenter);
    if (warp) {
      const u0 = warp.inverse(tx, yCenter)[0];
      drawWarpedRun({
        ctx: ctx as unknown as HudContext, canvasW: W, canvasH: H,
        u0, u1: u0 + measured, v0: -cap / 2, v1: cap / 2 + 2,
        warp, rgb: [0, inkByte(level), 0],
        renderAt4x(target) {
          target.fillStyle = '#ffffff';
          target.font = scaledFont;
          target.fillText(fitted, u0, cap / 2);
        },
        fallbackDraw() {
          const [px, py] = warp.forward(u0, cap / 2);
          ctx.fillText(fitted, px, py);
        },
      });
      return measured;
    }
    const base = Math.round(yCenter + cap / 2);
    ctx.fillText(fitted, tx, base);
    return measured;
  };

  const rowRect = (x: number, y: number, w: number, h: number, center: number) => {
    const warp = layout.textWarp?.(center);
    if (!warp) {
      ctx.fillRect(x, y, w, h);
      return;
    }
    for (let px = x; px < x + w; px++) {
      const u = warp.inverse(px, center)[0];
      ctx.fillRect(px, Math.round(warp.forward(u, y - center)[1]), 1, h);
    }
  };

  // Idle listening (progress 0): spinning Frosted Iris + "Jarvis: listening" + animated dots ('.' to '.....').
  if (p <= 0.01) {
    const lineCy = layout.textWarp ? r2Cy : irisCy;
    const hw = drawRowText('Jarvis:', tx0, lineCy, 'left', tw, palette.label);
    const lw = drawRowText(' listening', tx0 + hw, lineCy, 'left', tw - hw, palette.body);
    const dotX0 = Math.round(tx0 + hw + lw + 4);
    const animated = opts.idleAnimated ?? (opts.irisFrame !== undefined);
    const dotCount = frostedIrisListeningDots(opts.irisFrame ?? 0, animated);
    ctx.fillStyle = ink(palette.mark);
    for (let i = 0; i < dotCount; i++) {
      if (dotX0 + i * 5 + 2 <= x1) rowRect(dotX0 + i * 5, Math.round(lineCy) + 1, 2, 2, lineCy);
    }
    return;
  }

  // Opening Step 1 (progress ~0.25): "JA" + leading hairline sweeping rightward; Row 2 bright cursor |
  if (p < 0.40) {
    const lw = drawRowText('JA', tx0, r1Cy, 'left', tw, palette.label);
    const rx = Math.round(tx0 + lw + 4);
    const ruleW = Math.max(10, Math.min(x1 - rx - 4, Math.round((tw - lw - 12) * 0.32)));
    ctx.fillStyle = ink(palette.rule);
    rowRect(rx, r1RuleY, ruleW, 1, r1Cy);
    ctx.fillStyle = ink(palette.mark);
    rowRect(rx + ruleW, r1RuleY, 4, 1, r1Cy);
    rowRect(tx0, Math.round(r2Cy) - 3, 2, 7, r2Cy);
    return;
  }

  // Opening Step 2 (progress ~0.55): "JARVIS" + rule extending across list width; Row 2 scan pips
  if (p < 0.70) {
    const lw = drawRowText('JARVIS', tx0, r1Cy, 'left', tw * 0.58, palette.label);
    const rx = Math.round(tx0 + lw + 4);
    const ruleW = Math.max(16, Math.min(x1 - rx - 4, Math.round((tw - lw - 12) * 0.72)));
    ctx.fillStyle = ink(palette.rule);
    rowRect(rx, r1RuleY, ruleW, 1, r1Cy);
    ctx.fillStyle = ink(palette.mark);
    rowRect(rx + ruleW, r1RuleY, 4, 1, r1Cy);
    rowRect(tx0, Math.round(r2Cy), 2, 2, r2Cy);
    rowRect(tx0 + 6, Math.round(r2Cy), 2, 2, r2Cy);
    rowRect(tx0 + 12, Math.round(r2Cy), 2, 2, r2Cy);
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
    rowRect(rStart, r1RuleY, rEnd - rStart, 1, r1Cy);
  }
  const bodyLevel = isReveal || dim ? Math.max(palette.rule, palette.body - 1) : palette.body;
  drawRowText(text || 'Speak…', tx0, r2Cy, 'left', tw, bodyLevel);
}

// Draw a style's approved Jarvis element onto a 576 x 288 2D Canvas context.
function drawHudJarvisPanel(ctx: CanvasRenderingContext2D, styleId: HudStyleId, state: HudJarvisState,
  opts: HudJarvisOptions, msgLayout?: MsgJarvisLayout): void {
  const { night = false, crisp = false, textSize = 'normal', progress } = opts;
  const isListen = state.mode === 'listening';
  const dim = !!state.dim;
  const text = (state.text ?? '').trim();
  const right = (state.right ?? '').trim();
  const ink = (n: number) => `rgb(0,${inkByte(n)},0)`;
  const palette = hudJarvisPalette(styleId, night, opts.design);

  ctx.save();
  if (msgLayout) {
    // Bottom-left MSG list last two rows with spinning 3D Frosted Iris at left (fine-2 only).
    drawMsgJarvis(ctx, state, msgLayout, {
      ink, palette, isListen, dim, crisp, text, right, progress,
      irisFrame: opts.irisFrame, idleAnimated: opts.idleAnimated,
    });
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

// Only the iris patch is rasterized for a spin frame. The rest of fine-2 already contains the current message list
// and the left part of the caption, and the spin loop never touches fine-3.
export function spinPrismJarvisTile(
  tile: readonly number[], state: HudJarvisState, opts: HudJarvisOptions,
): number[] {
  const { x, y, h } = PRISM_JARVIS_BOUNDS;
  const markWidth = FROSTED_IRIS_BOX_W;
  const fine = FINE_TILES[2];
  const out = tile.slice();
  const userLevel = opts.userLevel ?? INK_MAX;
  const crisp = opts.crisp || opts.night || userLevel <= HUD_CRISP_START;
  const palette = hudJarvisPalette('prism-chassis', !!opts.night, opts.design);
  const offset = (px: number, py: number) => (py - fine.yPosition) * fine.width + px - fine.xPosition;
  for (let py = y; py < y + h; py++) out.fill(0, offset(x, py), offset(x + markWidth, py));
  const pose = frostedIrisPose(state.mode, opts.irisFrame ?? 0, opts.progress);
  rasterizeFrostedIris(x + markWidth / 2, y + h / 2, FROSTED_IRIS_RADIUS, pose, palette, !!crisp,
    { x0: x, y0: y, x1: x + markWidth, y1: y + h }, (px, py, level) => {
      out[offset(px, py)] = crisp ? hudMaskInk(userLevel, !!opts.night) : scaleGlassPixel(inkByte(level), userLevel);
    });
  return out;
}

function paintPrismJarvisTiles(
  baseTiles: readonly (readonly number[])[], ctx: HudContext | null | undefined,
  state: HudJarvisState, opts: HudJarvisOptions,
): number[][] {
  const full = tilesToFull(baseTiles);
  const { x, y, w, h } = PRISM_JARVIS_BOUNDS;
  const textX = x + 32;
  const textW = x + w - textX;
  const label = state.mode === 'listening' ? 'Jarvis: listening' : `Jarvis: ${state.text?.trim() || 'Speak…'}`;
  const tag = state.mode === 'listening' ? '' : state.right?.trim().toUpperCase() ?? '';
  const userLevel = opts.userLevel ?? INK_MAX;
  const crisp = opts.crisp || opts.night || userLevel <= HUD_CRISP_START;
  const maskInk = hudMaskInk(userLevel, !!opts.night);
  const c2d = ctx as CanvasRenderingContext2D | null | undefined;
  if (c2d && typeof c2d.getImageData === 'function' && typeof c2d.measureText === 'function') {
    c2d.save();
    c2d.fillStyle = '#000';
    c2d.fillRect(textX, y, textW, h);
    const draw = crisp ? crispHudContext(c2d) : c2d;
    const cap = Math.min(8, 6.5 * sizeScale(opts.textSize));
    draw.font = fontCss('blexmono', cap, 400);
    draw.textBaseline = 'alphabetic';
    draw.textAlign = 'left';
    const tagText = fitText(draw, tag, 38);
    const tagW = tagText ? Math.ceil(draw.measureText(tagText).width) : 0;
    const body = fitText(draw, label, textW - (tagW ? tagW + 6 : 0));
    const baseline = Math.round(y + h / 2 + cap / 2);
    draw.fillStyle = state.dim ? 'rgb(0,153,0)' : 'rgb(0,255,0)';
    draw.fillText(body, textX, baseline);
    if (tagText) draw.fillText(tagText, x + w - tagW, baseline);
    c2d.restore();
    const { data } = c2d.getImageData(textX, y, textW, h);
    if (crisp) writeHudMask(data, maskInk, full, textW, h, W, y * W + textX);
    else for (let row = 0; row < h; row++) for (let col = 0; col < textW; col++) {
      const level = Math.round(data[(row * textW + col) * 4 + 1] / 17);
      full[(y + row) * W + textX + col] = scaleGlassPixel(inkByte(level), userLevel);
    }
  } else {
    const surface = new Surface('scientifica', crisp ? maskInk : scaleGlassPixel(inkByte(15), userLevel));
    surface.pixels.set(full);
    surface.rect(textX, y, textW, h, 0);
    const cols = Math.floor(textW / 5);
    surface.text(fitSci(tag ? `${label} ${tag}` : label, textW), textX, y + 4, cols);
    full.set(surface.pixels);
  }
  const tiles = fullToTiles(full);
  tiles[2] = spinPrismJarvisTile(tiles[2], state, opts);
  return tiles;
}

// Composite the style's themed Jarvis element onto baseTiles strictly within its caption rect.
// The bottom-left list captions change only fine-2.
export function paintHudJarvisTiles(
  baseTiles: readonly (readonly number[])[],
  ctx: HudContext | null | undefined,
  styleId: HudStyleId,
  state: HudJarvisState,
  opts: HudJarvisOptions = {},
): number[][] {
  if (styleId === 'prism-chassis') return paintPrismJarvisTiles(baseTiles, ctx, state, opts);
  const full = tilesToFull(baseTiles);
  const userLevel = opts.userLevel ?? INK_MAX;
  const crisp = opts.crisp || opts.night || userLevel <= HUD_CRISP_START;
  const textSize = opts.textSize ?? 'normal';
  const idle = state.mode === 'listening' && (opts.progress === undefined || opts.progress <= 0.01);
  const msgLayout = msgJarvisLayouts.get(styleId)?.(textSize, idle, opts.perspective ?? 'full');
  const rect = msgLayout?.rect ?? hudJarvisRect(styleId, opts.perspective, textSize, opts.bandOrder);
  const fill = msgLayout?.dayFill ?? 0;
  const dayFill = typeof fill === 'number' ? inkByte(fill) : 0;
  const c2d = ctx as CanvasRenderingContext2D | null | undefined;
  if (c2d && typeof c2d.getImageData === 'function' && typeof c2d.beginPath === 'function' && typeof c2d.measureText === 'function') {
    c2d.save();
    c2d.fillStyle = '#000000';
    c2d.fillRect(rect.x, rect.y, rect.w, rect.h);
    // The base tiles already carry their output levels. Dim only the newly rasterized caption.
    drawHudJarvisPanel(crisp ? crispHudContext(c2d) : c2d, styleId, state, { ...opts, crisp, night: crisp }, msgLayout);
    c2d.restore();
    const rgba = c2d.getImageData(rect.x, rect.y, rect.w, rect.h).data;
    if (crisp && !msgLayout?.replaceAt) {
      writeHudMask(rgba, hudMaskInk(userLevel, !!opts.night), full, rect.w, rect.h, W, rect.y * W + rect.x);
      return fullToTiles(full);
    }
    let lit = 0;
    for (let y = 0; y < rect.h; y++) {
      for (let x = 0; x < rect.w; x++) {
        const px = rect.x + x, py = rect.y + y;
        if (msgLayout?.replaceAt && !msgLayout.replaceAt(px, py)) continue;
        const g = rgba[(y * rect.w + x) * 4 + 1];
        const wash = !crisp && typeof fill === 'function' ? inkByte(fill(px, py)) : dayFill;
        const level = crisp ? (g >= 128 ? hudMaskInk(userLevel, !!opts.night) : 0)
          : scaleGlassPixel(Math.max(Math.round(g / 17) * 17, wash), userLevel);
        if (g >= (crisp ? 128 : 9)) lit++;
        full[py * W + px] = level;
      }
    }
    if (lit > 0) return fullToTiles(full);
  }
  // Software fallback for headless unit-test stubs without a real 2D canvas rasterizer.
  const palette = hudJarvisPalette(styleId, opts.night ?? false, opts.design);
  const ink = crisp ? hudMaskInk(userLevel, !!opts.night) : scaleGlassPixel(inkByte(palette.label), userLevel);
  const surface = new Surface('scientifica', ink);
  surface.pixels.set(full);
  surface.rect(rect.x, rect.y, rect.w, rect.h, crisp ? 0 : scaleGlassPixel(dayFill, userLevel));
  if (!crisp && typeof fill === 'function') {
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) surface.pixels[y * W + x] = scaleGlassPixel(inkByte(fill(x, y)), userLevel);
    }
  }
  const p = opts.progress;
  const markX = msgLayout?.markX ?? rect.x;
  const textX = msgLayout ? markX + FROSTED_IRIS_BOX_W + FROSTED_IRIS_TEXT_GAP : rect.x;
  const textW = Math.max(20, rect.x + rect.w - textX);
  if (msgLayout) {
    const pose = frostedIrisPose(state.mode, opts.irisFrame ?? 0, p);
    const irisClip = { x0: markX, y0: rect.y, x1: markX + FROSTED_IRIS_BOX_W, y1: rect.y + rect.h };
    rasterizeFrostedIris(
      markX + 9.5,
      msgLayout.irisCy ?? Math.round(rect.y + rect.h / 2),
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
  const label = msgLayout && idle
    ? `Jarvis: listening ${dots}`
    : state.right ? `JARVIS ${state.text ?? ''} ${state.right}`.trim() : `JARVIS ${state.text ?? ''}`.trim();
  const cols = Math.max(1, Math.floor((textW - 4) / 5));
  const textTop = msgLayout?.irisCy !== undefined && idle ? msgLayout.irisCy - 5 : rect.y + Math.max(0, Math.floor((rect.h - 11) / 2));
  surface.text(label.slice(0, cols), textX, textTop, cols, ink);
  if (typeof p === 'number' && msgLayout && !idle) {
    const span = Math.max(12, Math.round((textW - 8) * Math.max(0.1, Math.min(1, p))));
    surface.rect(textX, rect.y + 4, span, 1, ink);
  }
  if (msgLayout?.replaceAt) {
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        if (!msgLayout.replaceAt(x, y)) surface.pixels[y * W + x] = full[y * W + x];
      }
    }
  }
  return surface.tiles();
}
