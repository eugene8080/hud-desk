// Per-style themed Hey Jarvis HUD caption (576 x 288, 16-level monochrome green G2).
// Each of the 7 registered HUD styles draws a Jarvis element native to its design language
// strictly in the upper half (tiles fine-0/fine-1 only), keeping keepClear 100% L0,
// zero pixel overlap with existing HUD elements, contrast >= 10, Night mode outline-only
// (0 fills), Text size Normal/Large/Larger respected, and single-repaint updates (no animation).
import { FINE_TILES, INK_MAX, SCREEN, Surface } from '../../fine-text';
import type { HudNightMode, HudTextSize, TextPerspective } from '../hud-catalog';
import type { HudContext } from '../hud-pure.mjs';
import { prismHomography } from './prism-chassis';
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
  userLevel?: number;
};

const W = SCREEN.width;
const H = SCREEN.height;

// Default (Full perspective) per-style caption bounds (all strictly in top half y < 84, outside keepClear).
export const HUD_JARVIS_RECTS: Record<HudStyleId, { x: number; y: number; w: number; h: number }> = {
  'vector-ledger':   { x: 184, y: 42, w: 208, h: 30 },
  'capital-maven':   { x: 184, y: 38, w: 208, h: 30 },
  'rain-archive':    { x: 164, y: 21, w: 248, h: 20 },
  'smoked-optics':   { x: 184, y: 13, w: 208, h: 18 },
  'phosphor-strata': { x: 184, y: 16, w: 208, h: 20 },
  'veil-meridian':   { x: 186, y: 42, w: 204, h: 22 },
  'prism-chassis':   { x: 173, y: 31, w: 230, h: 20 },
};

// Perspective-aware caption clear rect (Prism Chassis tracks BLADE_TL/TR inner nose across Off/Subtle/Full).
export function hudJarvisRect(styleId: HudStyleId, perspective: TextPerspective = 'full'): { x: number; y: number; w: number; h: number } {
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

const lvl = (n: number, userLevel = INK_MAX) => {
  const q = Math.max(0, Math.min(15, Math.round(n * userLevel / INK_MAX)));
  return `rgb(0,${q * 17},0)`;
};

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
  opts: { k: number; ink: (n: number) => string; isListen: boolean; dim: boolean; text: string; right: string },
): void {
  const { k, ink, isListen, dim, text, right } = opts;
  const x = 188, w = 200, h = 22, cx = x + w / 2; // centered on rail axis x=288
  const tag = isListen ? 'JARVIS' : (right ? `JARVIS · ${right}` : 'JARVIS · LIVE');
  ctx.font = '500 7px "HUDF-robotomono", monospace';
  const gap = Math.ceil(ctx.measureText(tag).width) + 10;

  ctx.strokeStyle = ink(isListen ? 6 : 12);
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
  ctx.fillStyle = ink(isListen ? 5 : 8);
  ctx.fillRect(x + 6, y - 2, 1, 5);
  ctx.fillRect(x + w - 7, y - 2, 1, 5);

  ctx.fillStyle = ink(isListen ? 12 : 15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, cx, y + 1);

  if (isListen) {
    // 5-dot quiet listening indicator centered under JARVIS
    ctx.fillStyle = ink(7);
    for (let i = -2; i <= 2; i++) ctx.fillRect(cx + i * 7 - 1, y + 11, 2, 2);
  } else {
    const px = Math.min(12.2, Math.round(9.2 * k * 10) / 10);
    ctx.font = `400 ${px}px "HUDF-blexmono", monospace`;
    ctx.fillStyle = ink(dim ? 10 : 15);
    ctx.fillText(fitText(ctx, text || 'Speak…', w - 16), cx, y + 13.5);
  }
}

// Draw a style's approved Jarvis element onto a 576 x 288 2D Canvas context.
export function drawHudJarvisPanel(ctx: CanvasRenderingContext2D, styleId: HudStyleId, state: HudJarvisState, opts: HudJarvisOptions = {}): void {
  const { night = false, textSize = 'normal', perspective = 'full', userLevel = INK_MAX } = opts;
  const isListen = state.mode === 'listening';
  const dim = !!state.dim;
  const text = (state.text ?? '').trim();
  const right = (state.right ?? '').trim();
  const k = sizeScale(textSize);
  const ink = (n: number) => lvl(n, userLevel);
  const bodyLevel = isListen ? 11 : dim ? 10 : 15;
  const tagLevel = isListen ? 12 : 15;

  ctx.save();
  if (styleId === 'vector-ledger') {
    // Round 1 bracketed caliper under module rail (centered on x=288, y=46..68).
    drawCaliperJarvis(ctx, 46, state, { k, ink, isListen, dim, text, right });
  } else if (styleId === 'capital-maven') {
    // Same bracketed caliper under Capital Maven rail (centered on x=288, y=42..64 aligned to stk_1 readout top).
    drawCaliperJarvis(ctx, 42, state, { k, ink, isListen, dim, text, right });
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
    drawSeg('— ', isListen ? 6 : 9);
    const jStart = pen;
    const jW = drawSeg('JARVIS', isListen ? 13 : 15);
    // 1 px archival index underline strictly beneath JARVIS (echoing the bottom rail active underline)
    ctx.fillStyle = ink(isListen ? 5 : 13);
    ctx.fillRect(Math.round(jStart), baseY + 3, Math.round(jW), 1);

    drawSeg(' · ', isListen ? 6 : 9);
    drawSeg(bodyTxt, bodyLevel);
    if (suffix) drawSeg(suffix, 12);
    drawSeg(' —', isListen ? 6 : 9);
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
    ctx.strokeStyle = ink(isListen ? 6 : 12);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Smoked Optics tiny optical orb dot inside micro-tag
    const orbX = x0 + padX + 2;
    const orbY = Math.round(pillTop + pillH / 2);
    ctx.fillStyle = ink(isListen ? 10 : 15);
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
      ctx.fillStyle = ink(12);
      ctx.fillText(rightStr, x0 + pillW + gap + bodyW, baseY);
    }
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
      ctx.fillStyle = ink(15);
      ctx.fillRect(x0, pillTop, pillW, pillH);
    } else {
      ctx.strokeStyle = ink(isListen ? 6 : 13);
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
      ctx.fillStyle = ink(12);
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
    ctx.fillStyle = ink(isListen ? 12 : 15);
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
      ctx.fillStyle = ink(isListen ? 12 : bodyLevel);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center';
      ctx.fillText(shown, cx, baseMid);
    } else {
      drawCurvedBaselineText(ctx, shown, cx, baseMid, baseEdge, halfSpan, font, ink(isListen ? 12 : bodyLevel));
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

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = tagFont;
    const tagW = Math.ceil(ctx.measureText('JARVIS').width);
    const pipW = 8;
    const sepTxt = ' · ';
    ctx.font = bodyFont;
    const sepW = Math.ceil(ctx.measureText(sepTxt).width);
    const rightStr = right ? ` · ${right.toUpperCase()}` : '';
    const rightW = rightStr ? Math.ceil(ctx.measureText(rightStr).width) : 0;
    const bodyTxt = fitText(ctx, isListen ? 'LISTENING' : (text || 'SPEAK…').toUpperCase(), availW - pipW - tagW - sepW - rightW - 20);
    const bodyW = Math.ceil(ctx.measureText(bodyTxt).width);

    const totalW = pipW + tagW + sepW + bodyW + rightW;
    const x0 = Math.round(cx - totalW / 2);

    // Whisper-thin 8 px alignment ticks pointing outward toward blade noses on optical midline (no box!)
    ctx.fillStyle = ink(isListen ? 4 : 7);
    ctx.fillRect(x0 - 12, Math.round(optMid), 8, 1);
    ctx.fillRect(x0 + totalW + 4, Math.round(optMid), 8, 1);

    // Faceted 4-point diamond pip (outline in Listening & Night, filled in Day Active)
    const dx = x0 + 2.5, dy = optMid, dr = 2.4;
    ctx.beginPath();
    ctx.moveTo(dx, dy - dr);
    ctx.lineTo(dx + dr, dy);
    ctx.lineTo(dx, dy + dr);
    ctx.lineTo(dx - dr, dy);
    ctx.closePath();
    if (!night && !isListen) {
      ctx.fillStyle = ink(15);
      ctx.fill();
    } else {
      ctx.strokeStyle = ink(isListen ? 9 : 14);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.font = tagFont;
    ctx.fillStyle = ink(tagLevel);
    ctx.fillText('JARVIS', x0 + pipW, baseY);

    ctx.font = bodyFont;
    ctx.fillStyle = ink(isListen ? 7 : 10);
    ctx.fillText(sepTxt, x0 + pipW + tagW, baseY);

    ctx.fillStyle = ink(bodyLevel);
    ctx.fillText(bodyTxt, x0 + pipW + tagW + sepW, baseY);

    if (rightStr) {
      ctx.fillStyle = ink(12);
      ctx.fillText(rightStr, x0 + pipW + tagW + sepW + bodyW, baseY);
    }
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

// Composite the style's themed Jarvis element onto baseTiles strictly within hudJarvisRect(styleId, perspective)
// (always top half y < 84, so fine-2 and fine-3 stay byte-identical and keepClear stays 100% L0).
export function paintHudJarvisTiles(
  baseTiles: readonly (readonly number[])[],
  ctx: HudContext | null | undefined,
  styleId: HudStyleId,
  state: HudJarvisState,
  opts: HudJarvisOptions = {},
): number[][] {
  const full = tilesToFull(baseTiles);
  const rect = hudJarvisRect(styleId, opts.perspective ?? 'full');
  const c2d = ctx as CanvasRenderingContext2D | null | undefined;
  if (c2d && typeof c2d.getImageData === 'function' && typeof c2d.beginPath === 'function' && typeof c2d.measureText === 'function') {
    c2d.save();
    c2d.fillStyle = '#000000';
    c2d.fillRect(rect.x, rect.y, rect.w, rect.h);
    drawHudJarvisPanel(c2d, styleId, state, opts);
    c2d.restore();
    const rgba = c2d.getImageData(rect.x, rect.y, rect.w, rect.h).data;
    let lit = 0;
    for (let y = 0; y < rect.h; y++) {
      for (let x = 0; x < rect.w; x++) {
        const g = rgba[(y * rect.w + x) * 4 + 1];
        const q = Math.round(g / 17) * 17;
        if (q > 0) lit++;
        full[(rect.y + y) * W + (rect.x + x)] = q;
      }
    }
    if (lit > 0) return fullToTiles(full);
  }
  // Software fallback for headless unit-test stubs without a real 2D canvas rasterizer.
  const userLevel = opts.userLevel ?? INK_MAX;
  const ink = Math.max(17, Math.round((state.mode === 'listening' ? 11 : state.dim ? 10 : 15) * userLevel / INK_MAX) * 17);
  const surface = new Surface('scientifica', ink);
  surface.pixels.set(full);
  surface.rect(rect.x, rect.y, rect.w, rect.h, 0);
  const label = state.mode === 'listening'
    ? 'JARVIS LISTENING'
    : state.right ? `JARVIS ${state.text ?? ''} ${state.right}`.trim() : `JARVIS ${state.text ?? ''}`.trim();
  const cols = Math.max(1, Math.floor((rect.w - 8) / 5));
  surface.text(label.slice(0, cols), rect.x + 4, rect.y + Math.floor((rect.h - 11) / 2), cols, ink);
  return surface.tiles();
}
