// Per-style themed wake-word HUD caption (576 x 288, 16-level monochrome green G2).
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
import { assistantLabel, assistantName, fitWithName, wakePhraseText } from '../../assistant-name';
import { drawWarpedRun, type TextWarpSpec } from './text-warp';
import { leftArcX, veilMessageRows, veilSideWarp } from './veil-meridian';
import { archivalMessageRows } from './rain-archive';
import { smokedOpticsMessagePaneContains, smokedOpticsMessagePaneWash, smokedOpticsMessageRows } from './smoked-optics';
import type { HudStyleId } from './types';
import { privateHudStyle, privateHudStyles, type MsgJarvisLayout, type JarvisPalette } from './private-registry';

export type HudJarvisMode = 'listening' | 'live' | 'final' | 'followup';
export type HudJarvisPower = {
  phase: 'scan' | 'lock' | 'overload';
  value: number;
  progress?: number;
  spin?: number;
  triangles?: boolean;
  flash?: boolean;
};
export type HudJarvisState = {
  mode: HudJarvisMode;
  // Row 2: the newest heard words, a prompt ("Say a command") or the result.
  text?: string;
  // Row 1 after JARVIS: the state ("Understanding…"). Empty draws the header rule (phase 3, 2026-12-16).
  status?: string;
  // Row 2 keeps its end (left ellipsis): a growing sentence always shows its newest words.
  keepEnd?: boolean;
  // A result takes the panel: row 2, and row 1 as well when it does not fit one row.
  result?: boolean;
  right?: string;
  dim?: boolean;
  power?: HudJarvisPower;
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
  // Whether idle standby animates the trailing dots ('.'..'.....'). Defaults to true when irisFrame is provided.
  idleAnimated?: boolean;
  // Localized standby label ('Standby · say wake-word' in 9 languages) shown while waiting for the wake word.
  standbyLabel?: string;
  // The short form where the full one does not fit ('Jarvis standby'); never '[wake-word]' or 'Jarvis' alone, which
  // read as listening (Eugene, 2026-12-16).
  standbyShort?: string;
  // Called for every caption text run (tests: every Jarvis string must fit its panel unclipped).
  onText?: (run: HudJarvisTextRun) => void;
};
// A text run the panel drew, for tests that fail on clipped text: `shown` differs from `text` when it was fitted.
export type HudJarvisTextRun = { row: 1 | 2; text: string; shown: string; width: number; maxW: number };

// Bottom-left single-quadrant (fine-2) Jarvis activation pacing:
// Physical G2 beta 1.0.337 measured ~145–150 ms (~6.7–6.9 fps) per 288×144 quadrant.
export const VECTOR_LEDGER_JARVIS_FRAME_MS = 145;
export const VECTOR_LEDGER_JARVIS_OPEN_STEPS = [0.25, 0.55, 0.82, 1.0] as const;
export const VECTOR_LEDGER_JARVIS_CLOSE_STEPS = [0.45, 0.0] as const;

const W = SCREEN.width;
const H = SCREEN.height;
// English defaults of wakeStandby and wakeStandbyShort, for a caller that passes no label.
// Read at draw time, so a renamed assistant (assistant-name.ts) shows its own name and phrase.
const standbyFull = () => `Standby · say ${wakePhraseText()}`;
const standbyShortDefault = () => `${assistantName()} standby`;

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
]);

for (const { id, jarvis } of privateHudStyles) {
  if (jarvis?.layout) {
    msgJarvisLayouts.set(id, jarvis.layout);
    HUD_JARVIS_RECTS[id] = jarvis.layout('normal', false, 'full').rect;
  } else if (jarvis?.rect) {
    HUD_JARVIS_RECTS[id] = jarvis.rect;
  }
}
for (const { id, bands } of privateHudStyles) {
  if (bands) HUD_JARVIS_RECTS[id] = bands.layout('fast-top').jarvisRect;
}

export const hasBottomLeftJarvis = (styleId: HudStyleId): boolean =>
  msgJarvisLayouts.has(styleId) || !!privateHudStyle(styleId)?.jarvis?.rect;
export const hudJarvisHideWhenIdle = (styleId: HudStyleId): boolean =>
  !!privateHudStyle(styleId)?.jarvis?.hideWhenIdle;
export const hudJarvisFrameMs = (styleId: HudStyleId): number =>
  privateHudStyle(styleId)?.jarvis?.frameMs ?? VECTOR_LEDGER_JARVIS_FRAME_MS;
export const hudJarvisIdleFrameMs = (styleId: HudStyleId): number =>
  privateHudStyle(styleId)?.jarvis?.idleFrameMs ?? hudJarvisFrameMs(styleId);
export const hudJarvisCloseSteps = (styleId: HudStyleId): readonly number[] =>
  privateHudStyle(styleId)?.jarvis?.closeSteps ?? VECTOR_LEDGER_JARVIS_CLOSE_STEPS;
export const hudJarvisSupportsPower = (styleId: HudStyleId): boolean =>
  msgJarvisLayouts.has(styleId) || styleId === 'prism-chassis'
  || !!privateHudStyle(styleId)?.jarvis?.draw || !!privateHudStyle(styleId)?.bands;

// Perspective and text size determine the caption's clear rectangle.
export function hudJarvisRect(
  styleId: HudStyleId,
  perspective: TextPerspective = 'full',
  textSize: HudTextSize = 'normal',
  bandOrder: HudBandOrder = 'fast-top',
): { x: number; y: number; w: number; h: number } {
  const msgLayout = msgJarvisLayouts.get(styleId);
  if (msgLayout) return msgLayout(textSize, false, perspective).rect;
  const customRect = privateHudStyle(styleId)?.jarvis?.rect;
  if (customRect) return customRect;
  const bands = privateHudStyle(styleId)?.bands;
  if (bands) return bands.layout(bandOrder).jarvisRect;
  return HUD_JARVIS_RECTS[styleId] ?? HUD_JARVIS_RECTS['vector-ledger'];
}

export function hudJarvisPalette(style: HudStyleId, night: boolean, design?: HudDesign): JarvisPalette {
  const palette = privateHudStyle(style)?.jarvis?.palette;
  if (palette) return palette(night, design);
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
    : familyId === 'chivo' ? '"HUDF-chivo", "HUDF-blexmono", monospace, sans-serif'
    : familyId === 'robotomono' ? '"HUDF-robotomono", monospace, sans-serif'
    : '"HUDF-blexmono", "HUDF-robotomono", monospace, sans-serif';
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

// The end of the text within maxW, a leading ellipsis when words were dropped (newest words of a sentence).
function fitTextEnd(measure: (s: string) => number, text: string, maxW: number): string {
  if (maxW <= 0) return '';
  if (measure(text) <= maxW) return text;
  const words = text.split(' ');
  while (words.length > 1) {
    words.shift();
    if (measure('…' + words.join(' ')) <= maxW) return '…' + words.join(' ');
  }
  const chars = Array.from(words[0] ?? '');
  while (chars.length > 1 && measure('…' + chars.join('')) > maxW) chars.shift();
  return '…' + chars.join('');
}

// A result split over two rows at a word boundary when it does not fit one: [row 1, row 2], or undefined if one row
// holds it. Both parts are measured; the caller still fits each to its row.
function splitResult(measure: (s: string) => number, text: string, maxW: number): [string, string] | undefined {
  if (measure(text) <= maxW) return undefined;
  const words = text.split(' ');
  if (words.length < 2) {
    const chars = Array.from(text);
    let cut = chars.length;
    while (cut > 1 && measure(chars.slice(0, cut).join('')) > maxW) cut--;
    return [chars.slice(0, cut).join(''), chars.slice(cut).join('')];
  }
  let cut = words.length - 1;
  while (cut > 1 && measure(words.slice(0, cut).join(' ')) > maxW) cut--;
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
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

function canDrawSci(text: string): boolean {
  const map = getSciMap();
  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0)!;
    if (cp !== 0x20 && !map.has(cp)) return false;
  }
  return true;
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
    standbyLabel?: string;
    standbyShort?: string;
    onText?: HudJarvisOptions['onText'];
  },
): void {
  const { ink, palette, isListen, dim, crisp, text, right } = opts;
  const p = Math.max(0, Math.min(1, opts.progress ?? (isListen ? 0 : 1)));
  const { x0, w, r1Cy, r1RuleY, r2Cy, rect, cap } = layout;
  const x1 = x0 + w;
  const useSci = cap === 0;
  const fallbackCap = useSci ? 6 : cap;
  const scaledFont = fontCss('blexmono', fallbackCap, 400);

  // Left: 3D Frosted Iris mark (~18-19 px diameter, centered vertically in the 2-row Jarvis home).
  const markX = layout.markX ?? x0;
  const irisCx = markX + 9.5;
  const irisCy = layout.irisCy ?? Math.round(rect.y + rect.h / 2);
  const irisClip = { x0: markX, y0: rect.y, x1: markX + FROSTED_IRIS_BOX_W, y1: rect.y + rect.h };
  const irisMode: HudJarvisMode = state.power
    ? (state.power.phase === 'lock' ? 'final' : 'live')
    : (p <= 0.01 && isListen ? 'listening' : state.mode);
  const pose = frostedIrisPose(irisMode, opts.irisFrame ?? 0, state.power ? 1 : p);
  drawFrostedIris(ctx, irisCx, irisCy, FROSTED_IRIS_RADIUS, pose, palette, ink, crisp, irisClip);

  // Right: text area beside the Frosted Iris (x=34..188, w=154 px).
  const tx0 = markX + FROSTED_IRIS_BOX_W + FROSTED_IRIS_TEXT_GAP;
  const tw = Math.max(40, x1 - tx0);

  // How a row measures a string: Scientifica cells when the list font can draw it, else the scaled BLEX font.
  const measureRow = (str: string, capOverride?: number): number => {
    if (useSci && capOverride === undefined && canDrawSci(str)) return sciWidth(str);
    ctx.font = capOverride !== undefined ? fontCss('blexmono', capOverride, 400) : scaledFont;
    return ctx.measureText(str).width;
  };
  const drawRowText = (str: string, x: number, yCenter: number, align: 'left' | 'right', maxW: number, level: number,
    capOverride?: number, extra: { end?: boolean; row?: 1 | 2 } = {}): number => {
    ctx.fillStyle = ink(level);
    // A row that keeps its end is pre-fitted with a leading ellipsis; the plain fitters below then keep it whole.
    const source = extra.end ? fitTextEnd(s => measureRow(s, capOverride), str, maxW) : str;
    if (useSci && capOverride === undefined && canDrawSci(source)) {
      const drawn = drawSciText(ctx, source, x, yCenter, align, maxW);
      if (extra.row) opts.onText?.({ row: extra.row, text: str, shown: fitSci(source, maxW), width: drawn, maxW });
      return drawn;
    }
    const useCap = capOverride ?? fallbackCap;
    const rowFont = capOverride !== undefined ? fontCss('blexmono', useCap, 400) : scaledFont;
    ctx.font = rowFont;
    const fitted = fitText(ctx, source, maxW);
    const measured = ctx.measureText(fitted).width;
    if (extra.row) opts.onText?.({ row: extra.row, text: str, shown: fitted, width: measured, maxW });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const tx = align === 'right' ? x - measured : x;
    const warp = layout.textWarp?.(yCenter);
    if (warp) {
      const u0 = warp.inverse(tx, yCenter)[0];
      drawWarpedRun({
        ctx: ctx as unknown as HudContext, canvasW: W, canvasH: H,
        u0, u1: u0 + measured, v0: -useCap / 2, v1: useCap / 2 + 2,
        warp, rgb: [0, inkByte(level), 0],
        renderAt4x(target) {
          target.fillStyle = '#ffffff';
          target.font = rowFont;
          target.fillText(fitted, u0, useCap / 2);
        },
        fallbackDraw() {
          const [px, py] = warp.forward(u0, useCap / 2);
          ctx.fillText(fitted, px, py);
        },
      });
      return measured;
    }
    const base = Math.round(yCenter + useCap / 2);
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

  // Power-level readout inside the 2-row Jarvis area (scan build-up, lock, or flashing overload).
  if (state.power) {
    const { phase, value, flash } = state.power;
    const prog = Math.max(0, Math.min(1, state.power.progress ?? (phase === 'scan' ? 0.5 : 1)));
    const formatted = Math.max(0, Math.round(value)).toLocaleString('en-US');
    if (phase === 'scan') {
      const chev = '>'.repeat(((opts.irisFrame ?? 0) % 3) + 1);
      const lw = drawRowText(`SCANNING ${chev}`, tx0, r1Cy, 'left', tw * 0.72, palette.label);
      const rStart = Math.round(tx0 + lw + 4);
      if (x1 > rStart + 4) {
        ctx.fillStyle = ink(palette.rule);
        rowRect(rStart, r1RuleY, x1 - rStart, 1, r1Cy);
      }
      const nw = drawRowText(formatted, tx0, r2Cy, 'left', tw * 0.62, palette.body);
      const barX = Math.round(tx0 + nw + 6);
      const barW = x1 - barX;
      if (barW >= 22) {
        const segs = 6;
        const segW = Math.max(2, Math.floor((barW - (segs - 1) * 2) / segs));
        const lit = Math.max(1, Math.round(segs * Math.max(0.1, prog)));
        for (let i = 0; i < segs; i++) {
          if (i >= lit && crisp) continue;
          ctx.fillStyle = ink(i < lit ? (i === lit - 1 ? palette.label : palette.mark) : palette.rule);
          rowRect(barX + i * (segW + 2), Math.round(r2Cy) - 1, segW, 3, r2Cy);
        }
      }
      return;
    }
    if (phase === 'overload') {
      const hdr = flash ? '!! OVERLOAD !!' : 'OVERLOAD';
      drawRowText(hdr, tx0, r1Cy, 'left', tw, flash ? palette.label : palette.mark);
      const nw = drawRowText(formatted, tx0, r2Cy, 'left', tw - 26, palette.label);
      if (!useSci) drawRowText(formatted, tx0, r2Cy, 'left', tw - 26, palette.label);
      if (flash && x1 - (tx0 + nw) >= 24) {
        ctx.fillStyle = ink(palette.label);
        for (let i = 0; i < 3; i++) {
          const cx = x1 - 4 - (2 - i) * 7;
          const cy = Math.round(r2Cy);
          ctx.beginPath();
          ctx.moveTo(cx, cy - 3);
          ctx.lineTo(cx + 3, cy + 3);
          ctx.lineTo(cx - 3, cy + 3);
          ctx.closePath();
          ctx.fill();
        }
      }
      return;
    }
    const lw = drawRowText('POWER LEVEL', tx0, r1Cy, 'left', tw * 0.66, palette.label);
    const rw = drawRowText('LOCK', x1, r1Cy, 'right', tw * 0.28, palette.mark);
    const rStart = Math.round(tx0 + lw + 4);
    const rEnd = Math.round(x1 - rw - 4);
    if (rEnd > rStart) {
      ctx.fillStyle = ink(palette.rule);
      rowRect(rStart, r1RuleY, rEnd - rStart, 1, r1Cy);
    }
    drawRowText(formatted, tx0, r2Cy, 'left', tw, palette.label);
    if (!useSci) drawRowText(formatted, tx0, r2Cy, 'left', tw, palette.label);
    return;
  }

  // Idle standby (progress 0): spinning Frosted Iris + localized "Standby · say wake-word" + animated/static dots.
  if (p <= 0.01) {
    const lineCy = layout.textWarp ? r2Cy : irisCy;
    const short = opts.standbyShort?.trim() || standbyShortDefault();
    const raw = (opts.standbyLabel ?? standbyFull()).trim() || standbyFull();
    const baseText = raw.replace(/(?:\.{2,}|…)$/, '').trimEnd() || short;
    const dotReserve = 14;
    const maxTextW = Math.max(40, tw - dotReserve);
    let shown = baseText;
    let capOverride: number | undefined;
    if (useSci && canDrawSci(baseText) && sciWidth(baseText) <= maxTextW) {
      capOverride = undefined; // fits cleanly in pixel-perfect Scientifica 5x11
    } else {
      ctx.font = fontCss('blexmono', fallbackCap, 400);
      const fullW = ctx.measureText(baseText).width;
      if (fullW <= maxTextW) {
        capOverride = useSci ? fallbackCap : undefined;
      } else {
        const shrunk = Math.max(4.4, fallbackCap * (maxTextW / fullW));
        ctx.font = fontCss('blexmono', shrunk, 400);
        if (ctx.measureText(baseText).width <= maxTextW) {
          capOverride = shrunk;
        } else {
          // A long custom name shortens with '…' before the font shrinks, so 'standby' stays readable.
          ctx.font = fontCss('blexmono', fallbackCap, 400);
          shown = fitWithName(short, maxTextW, str => ctx.measureText(str).width);
          capOverride = ctx.measureText(shown).width <= maxTextW
            ? (useSci ? fallbackCap : undefined)
            : Math.max(4.4, fallbackCap * (maxTextW / ctx.measureText(shown).width));
        }
      }
    }
    let textW = 0;
    const closeBracket = shown.startsWith('[') ? shown.indexOf(']') : -1;
    if (closeBracket > 0 && closeBracket < shown.length - 1) {
      const head = shown.slice(0, closeBracket + 1);
      const tail = shown.slice(closeBracket + 1);
      const hw = drawRowText(head, tx0, lineCy, 'left', maxTextW, palette.label, capOverride);
      const lw = drawRowText(tail, tx0 + hw, lineCy, 'left', Math.max(12, maxTextW - hw), palette.body, capOverride);
      textW = hw + lw;
    } else {
      textW = drawRowText(shown, tx0, lineCy, 'left', maxTextW, palette.label, capOverride);
    }
    const dotX0 = Math.round(tx0 + textW + 3);
    const animated = opts.idleAnimated ?? (opts.irisFrame !== undefined);
    const dotCount = frostedIrisListeningDots(opts.irisFrame ?? 0, animated);
    ctx.fillStyle = ink(palette.mark);
    for (let i = 0; i < dotCount; i++) {
      if (dotX0 + i * 4 + 2 <= x1) rowRect(dotX0 + i * 4, Math.round(lineCy) + 1, 2, 2, lineCy);
    }
    return;
  }

  // Opening Step 1 (progress ~0.25): "JA" + leading hairline sweeping rightward; Row 2 bright cursor |
  if (p < 0.40) {
    const lw = drawRowText(Array.from(assistantLabel()).slice(0, 2).join(''), tx0, r1Cy, 'left', tw, palette.label);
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
    const lw = drawRowText(fitWithName(assistantLabel(), tw * 0.58, str => measureRow(str)), tx0, r1Cy, 'left', tw * 0.58, palette.label);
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

  // Opening Step 3 (progress ~0.82) & Locked Open (1.0): row 1 JARVIS and the state, row 2 the newest words.
  // Phase 3 (2026-12-16): row 1 carries the state ("Understanding…") instead of a suffix that a long sentence clipped
  // away; row 2 keeps its end so the newest words stay visible; a result takes the panel.
  const isReveal = p < 0.96;
  const status = (state.status ?? '').trim();
  const body = text || 'Speak…';
  const bodyLevel = isReveal || dim ? Math.max(palette.rule, palette.body - 1) : palette.body;
  if (state.result && !isReveal) {
    const split = splitResult(s => measureRow(s), body, tw);
    if (split) {
      drawRowText(split[0], tx0, r1Cy, 'left', tw, palette.label, undefined, { row: 1 });
      drawRowText(split[1], tx0, r2Cy, 'left', tw, palette.label, undefined, { row: 2 });
      return;
    }
  }
  const tag = right ? right.toUpperCase() : (state.mode === 'live' && !status ? 'LIVE' : '');
  const lw = drawRowText(fitWithName(assistantLabel(), tw * 0.58, str => measureRow(str)), tx0, r1Cy, 'left', tw * 0.58, palette.label);
  const rw = tag ? drawRowText(tag, x1, r1Cy, 'right', tw * 0.36, palette.body, undefined, { row: 1 }) : 0;
  let rStart = Math.round(tx0 + lw + 4);
  const rEnd = Math.round(rw ? x1 - rw - 4 : x1);
  if (status) {
    const sw = drawRowText(status, rStart + 1, r1Cy, 'left', Math.max(8, rEnd - rStart - 1), palette.body, undefined, { row: 1 });
    rStart = Math.round(rStart + 1 + sw + 4);
  }
  if (rEnd > rStart) {
    ctx.fillStyle = ink(palette.rule);
    rowRect(rStart, r1RuleY, rEnd - rStart, 1, r1Cy);
  }
  drawRowText(body, tx0, r2Cy, 'left', tw, state.result ? palette.label : bodyLevel, undefined, { row: 2, end: !!state.keepEnd });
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
      irisFrame: opts.irisFrame, idleAnimated: opts.idleAnimated, standbyLabel: opts.standbyLabel, standbyShort: opts.standbyShort,
      onText: opts.onText,
    });
  } else {
    privateHudStyle(styleId)?.jarvis?.draw?.(ctx as unknown as HudContext, state, opts, ink);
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
  const standby = (opts.standbyLabel ?? standbyFull()).trim() || standbyFull();
  const power = state.power;
  const formattedPower = power ? Math.max(0, Math.round(power.value)).toLocaleString('en-US') : '';
  const chev = '>'.repeat(((opts.irisFrame ?? 0) % 3) + 1);
  const label = power
    ? power.phase === 'overload'
      ? `${power.flash ? '!! OVERLOAD !!' : 'OVERLOAD'} ${formattedPower}`
      : power.phase === 'scan'
        ? `SCAN ${chev} ${formattedPower}`
        : `POWER ${formattedPower}`
    : state.mode === 'listening' ? standby : state.text?.trim() || 'Speak…';
  // The dock is one line: the state (or "Jarvis:") then the newest words; a result takes the line (phase 3).
  const prefix = power || state.mode === 'listening' ? '' : state.status?.trim() ? `${state.status.trim()} ` : `${assistantName()}: `;
  const dockLine = (measure: (s: string) => number, maxW: number): string => {
    if (!prefix) return label;
    // A result or a prompt that fits only without the prefix drops it rather than losing its end.
    if (!state.keepEnd) return measure(prefix + label) <= maxW ? prefix + label : label;
    const room = maxW - measure(prefix);
    return prefix + (state.keepEnd ? fitTextEnd(measure, label, room) : label);
  };
  const idleStandby = !power && state.mode === 'listening';
  const tag = power
    ? (power.phase === 'overload' ? 'OVERLOAD' : power.phase === 'lock' ? 'LOCK' : 'POWER')
    : state.mode === 'listening' ? '' : state.right?.trim().toUpperCase() ?? '';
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
    const tagText = fitText(draw, tag, 76);
    const tagW = tagText ? Math.ceil(draw.measureText(tagText).width) : 0;
    const maxBodyW = power ? Math.min(286 - textX, textW - (tagW ? tagW + 6 : 0)) : textW - (tagW ? tagW + 6 : 0);
    const line = dockLine(s => draw.measureText(s).width, maxBodyW);
    // A result or prompt wider than the one-line dock ("Impossible d’exécuter la commande", 2026-12-16) is drawn in a
    // smaller cap rather than losing its end; words keep their end instead (keepEnd).
    if (!idleStandby && !power && !state.keepEnd) {
      const lineW = draw.measureText(line).width;
      if (lineW > maxBodyW) draw.font = fontCss('blexmono', Math.max(4.4, cap * maxBodyW / lineW * 0.98), 400);
    }
    const idleShort = idleStandby && draw.measureText(line).width > maxBodyW
      ? fitWithName(opts.standbyShort?.trim() || standbyShortDefault(), maxBodyW, str => draw.measureText(str).width) : line;
    const body = fitText(draw, idleShort, maxBodyW);
    if (!idleStandby && !power) opts.onText?.({ row: 2, text: idleShort, shown: body, width: draw.measureText(body).width, maxW: maxBodyW });
    const baseline = Math.round(y + h / 2 + cap / 2);
    draw.fillStyle = state.dim || (power?.phase === 'overload' && !power.flash) ? 'rgb(0,153,0)' : 'rgb(0,255,0)';
    draw.fillText(body, textX, baseline);
    if (power && power.phase !== 'scan') draw.fillText(body, textX, baseline);
    if (tagText) draw.fillText(tagText, x + w - tagW, baseline);
    if (power?.phase === 'overload' && power.flash) {
      draw.fillStyle = 'rgb(0,255,0)';
      const triRight = x + w - tagW - 8;
      for (let i = 0; i < 3; i++) {
        const cx = triRight - (2 - i) * 10;
        const cy = Math.round(y + h / 2);
        draw.beginPath();
        draw.moveTo(cx, cy - 4);
        draw.lineTo(cx + 4, cy + 4);
        draw.lineTo(cx - 4, cy + 4);
        draw.closePath();
        draw.fill();
      }
    }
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
    const sciLine = dockLine(sciWidth, textW - (tag ? sciWidth(tag) + 5 : 0));
    const sciLabel = idleStandby && sciWidth(sciLine) > textW
      ? fitWithName(opts.standbyShort?.trim() || standbyShortDefault(), textW - (tag ? sciWidth(tag) + 5 : 0), sciWidth) : sciLine;
    surface.text(fitSci(tag ? `${sciLabel} ${tag}` : sciLabel, textW), textX, y + 4, cols);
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
  const idle = state.mode === 'listening' && (opts.progress === undefined || opts.progress <= 0.01);
  if (idle && hudJarvisHideWhenIdle(styleId)) return baseTiles.map(tile => tile.slice());
  const full = tilesToFull(baseTiles);
  const userLevel = opts.userLevel ?? INK_MAX;
  const crisp = opts.crisp || opts.night || userLevel <= HUD_CRISP_START;
  const textSize = opts.textSize ?? 'normal';
  const msgLayout = msgJarvisLayouts.get(styleId)?.(textSize, idle, opts.perspective ?? 'full');
  const rect = msgLayout?.rect ?? hudJarvisRect(styleId, opts.perspective, textSize, opts.bandOrder);
  const replaceAt = msgLayout?.replaceAt ?? privateHudStyle(styleId)?.jarvis?.replaceAt;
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
    if (crisp && !replaceAt) {
      writeHudMask(rgba, hudMaskInk(userLevel, !!opts.night), full, rect.w, rect.h, W, rect.y * W + rect.x);
      return fullToTiles(full);
    }
    let lit = 0;
    for (let y = 0; y < rect.h; y++) {
      for (let x = 0; x < rect.w; x++) {
        const px = rect.x + x, py = rect.y + y;
        if (replaceAt && !replaceAt(px, py)) continue;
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
  const idleAnimated = opts.idleAnimated ?? (opts.irisFrame !== undefined);
  const dotCount = msgLayout
    ? frostedIrisListeningDots(opts.irisFrame ?? 0, idleAnimated)
    : (idleAnimated ? ((opts.irisFrame ?? 0) % 3) + 1 : 3);
  const dots = '.'.repeat(dotCount);
  const standbyShort = opts.standbyShort?.trim() || standbyShortDefault();
  const rawStandby = (opts.standbyLabel ?? standbyFull()).trim() || standbyFull();
  const standbyBase = rawStandby.replace(/(?:\.{2,}|…)$/, '').trimEnd() || standbyShort;
  const label = state.power
    ? state.power.phase === 'overload'
      ? `OVERLOAD ${state.power.value.toLocaleString('en-US')}`
      : state.power.phase === 'scan'
        ? `SCANNING ${state.power.value.toLocaleString('en-US')}`
        : `POWER LEVEL ${state.power.value.toLocaleString('en-US')}`
    : idle
      ? (standbyBase.length + dots.length <= Math.max(1, Math.floor((textW - 4) / 5)) ? `${standbyBase}${dots}`
        // Five-pixel cells: the short label with the name cut to leave room for the dots.
        : `${fitWithName(standbyShort, (Math.max(1, Math.floor((textW - 4) / 5)) - dots.length) * 5, str => Array.from(str).length * 5)}${dots}`)
      : [assistantLabel(), state.status, state.text, state.right].filter(Boolean).join(' ').trim();
  const cols = Math.max(1, Math.floor((textW - 4) / 5));
  const fallbackLine = !idle && !state.power && state.keepEnd ? fitTextEnd(s => Array.from(s).length * 5, label, cols * 5) : label;
  const textTop = msgLayout?.irisCy !== undefined && idle
    ? msgLayout.irisCy - 5
    : idle && !msgLayout
      ? rect.y + Math.max(0, rect.h - 18)
      : rect.y + Math.max(0, Math.floor((rect.h - 11) / 2));
  const fallbackX = idle && !msgLayout ? rect.x + Math.min(34, Math.floor(rect.w / 4)) : textX;
  surface.text(Array.from(fallbackLine).slice(0, cols).join(''), fallbackX, textTop, cols, ink);
  if (typeof p === 'number' && msgLayout && !idle) {
    const span = Math.max(12, Math.round((textW - 8) * Math.max(0.1, Math.min(1, p))));
    surface.rect(textX, rect.y + 4, span, 1, ink);
  }
  if (replaceAt) {
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        if (!replaceAt(x, y)) surface.pixels[y * W + x] = full[y * W + x];
      }
    }
  }
  return surface.tiles();
}
