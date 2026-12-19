import { FINE_TILES, INK_MAX, Surface, fineCells, fineLayout, fineListLayout, isProportional, scaleGlassPixel, type FineFont } from './fine-text';
import { LANGS, dictionaryFor } from './i18n';
import { DEFAULT_ASSISTANT_NAME, fitWithName } from './assistant-name';

export type WakeMark = { number: number; x: number; y: number };

// Fixed Jarvis home rectangles (576 x 288 G2 canvas).
export const WAKE_HOME_LIST_NATIVE = { x: 185, y: 0, width: 280, height: 28 } as const;
export const WAKE_HOME_TEXT_NATIVE = { x: 16, y: 254, width: 464, height: 28 } as const;
// Fixed steady Jarvis slot in the bottom middle of Native text pages (centered on x=288).
// Left status (VOICE) clips before x - 8; right hint/page (HINT) fits right of x + width + 8.
// 160 px holds the short standby label (wakeStandbyShort) with the default name in every language: "Krakora en
// espera" is 157 px (2026-12-18; 144 px held "Jarvis en espera", 142 px). A longer custom name ends with '…' in it.
// Same centre, x 288.
export const WAKE_HOME_TEXT_SLOT_NATIVE = { x: 208, width: 160 } as const;
// Cells of the pixel-font slot: the longest short standby label with the default name, "Krakora en espera" in a
// monospace font (17 cells; "Jarvis 대기 중" set it at 17 before 2026-12-18).
export const WAKE_STANDBY_SLOT_CELLS = 17;

// Idle Jarvis reads as standby and names the wake word (Eugene, 2026-12-16): the full label ("Standby · say Hey
// Jarvis") where it fits, else the short one ("Jarvis standby"); never "[wake-word]" or "Jarvis" alone, which read
// as listening and made people say a navigation word without the wake word.
// A long custom name shortens with '…' inside the short label, which keeps its other words (assistant-name.ts).
export function standbyForRoom(full: string, short: string, maxPx: number, measure: (s: string) => number): string {
  return measure(full) <= maxPx ? full : fitWithName(short, maxPx, measure);
}
export const WAKE_HOME_LIST_PIXEL = { x: 168, width: 260 } as const;
export const WAKE_HOME_MARKET_BAR = { x: 4, y: 271, width: 568, height: 14 } as const;

export type PixelTextWakeSlot = {
  x: number;
  width: number;
  textX: number;
  startCol: number;
  slotCells: number;
  leftMaxCells: number;
  rightMaxCells: number;
  unit: number;
  statusY: number;
  line: number;
};

// Fixed steady Jarvis slot in the bottom status bar of pixel-font text pages.
// Depends only on the font's grid (never on left status text, spinner, model, or page counter),
// so Jarvis never shifts horizontally when Coding's working/thinking text or page counter changes.
// A proportional font counts in pixels (unit 1), so the 17-cell constant would be a 17 px slot and clip 'Jarvis
// standby' to 'J…' (Eugene's screenshot, 2026-12-18, Blex and every larger font). Their slot is the widest short
// standby label of any language, measured in that font.
const proportionalSlotCells = new Map<FineFont, number>();
export function standbySlotCells(font: FineFont): number {
  if (!isProportional(font)) return WAKE_STANDBY_SLOT_CELLS;
  let cells = proportionalSlotCells.get(font);
  if (cells === undefined) {
    // Sized for the default name, so the slot never moves with a setting; a longer name ends with '…' in it.
    cells = Math.max(...LANGS.map(lang => fineCells(dictionaryFor(lang).wakeStandbyShort.replace('{name}', DEFAULT_ASSISTANT_NAME), font)));
    proportionalSlotCells.set(font, cells);
  }
  return cells;
}

export function pixelTextWakeSlot(font: FineFont): PixelTextWakeSlot {
  const { line, columns, textX, textWidth, statusY } = fineLayout(font);
  const unit = Math.round(textWidth / columns);
  const jarvisCells = standbySlotCells(font);
  const padCells = Math.max(1, Math.ceil(4 / unit));
  const gapCells = Math.max(1, Math.ceil(6 / unit));
  const slotCells = jarvisCells + 2 * padCells;
  const startCol = Math.floor((columns - slotCells) / 2);
  const x = textX + startCol * unit;
  const width = slotCells * unit;
  const textXPos = x + padCells * unit;
  const leftMaxCells = Math.max(0, startCol - gapCells);
  const rightMaxCells = Math.max(0, columns - (startCol + slotCells) - gapCells);
  return { x, width, textX: textXPos, startCol, slotCells, leftMaxCells, rightMaxCells, unit, statusY, line };
}

function copyTiles(surface: Surface, base: readonly (readonly number[])[]) {
  for (const [i, tile] of FINE_TILES.entries()) {
    const src = base[i];
    if (!src) continue;
    for (let y = 0; y < tile.height; y++) {
      surface.pixels.set(src.slice(y * tile.width, (y + 1) * tile.width), (tile.yPosition + y) * 576 + tile.xPosition);
    }
  }
}

function clipFine(text: string, maxPx: number, font: FineFont): string {
  const unit = fineCells('a', font) ? Math.round(fineLayout(font).textWidth / fineLayout(font).columns) : 6;
  const maxCells = Math.max(1, Math.floor(maxPx / unit));
  // Cells: a monospace font's character count, a proportional font's pixels (unit 1). A label holding the assistant's
  // name shortens the name and keeps its other words ("Bartholo… standby").
  return fitWithName(text, maxCells, s => fineCells(s, font));
}

function wakeTone(ink: number, dim: boolean, userLevel: number): number {
  return scaleGlassPixel(dim ? Math.max(17, Math.round(ink * 0.55)) : ink, userLevel);
}

// Pixel-font module/paper list home: Row 0 middle (x168..428, y=L.top), replacing HUD Desk version.
// Only top tiles (fine-0, fine-1) can change; bottom tiles and all list rows remain untouched.
export function paintPixelListWakeHome(base: readonly (readonly number[])[], font: FineFont, text: string, ink: number, dim = false,
  userLevel = INK_MAX): number[][] {
  const surface = new Surface(font, scaleGlassPixel(ink, userLevel));
  copyTiles(surface, base);
  const L = fineListLayout(font);
  const { x, width } = WAKE_HOME_LIST_PIXEL;
  surface.rect(x, L.top, width, L.line, 0);
  if (text.trim()) {
    const shown = clipFine(text.trim(), width - 4, font);
    const unit = Math.round(fineLayout(font).textWidth / fineLayout(font).columns);
    const textW = fineCells(shown, font) * unit;
    const tx = x + Math.max(2, Math.floor((width - textW) / 2));
    surface.text(shown, tx, L.top, Math.floor(width / unit), wakeTone(ink, dim, userLevel));
    surface.applyFallback();
  }
  return surface.tiles();
}

// Pixel-font text page home: bottom status bar (below dividerY, keeping rightKeep e.g. Pg1/3 intact).
// In steady listening mode (steadySlot=true), paints Jarvis at the font's fixed bottom-middle slot
// (pixelTextWakeSlot(font)), completely independent of left status text and right page counter.
// Only bottom tiles (fine-2, fine-3) can change; all body lines above dividerY remain untouched.
export function paintPixelTextWakeHome(base: readonly (readonly number[])[], font: FineFont, text: string, rightKeep: string, ink: number, dim = false,
  steadySlot = false, userLevel = INK_MAX): number[][] {
  const surface = new Surface(font, scaleGlassPixel(ink, userLevel));
  copyTiles(surface, base);
  const { line, columns, textX, textWidth, statusY } = fineLayout(font);
  const unit = Math.round(textWidth / columns);
  const tone = wakeTone(ink, dim, userLevel);
  if (steadySlot) {
    const slot = pixelTextWakeSlot(font);
    const label = text.trim();
    surface.rect(slot.x, slot.statusY, slot.width, slot.line, 0);
    if (label) {
      const labelCells = fineCells(label, font);
      const maxCells = Math.max(1, Math.floor(slot.width / slot.unit));
      const shown = labelCells <= maxCells ? label : clipFine(label, slot.width - 2, font);
      const shownCells = fineCells(shown, font);
      const tx = slot.x + Math.max(0, Math.floor((slot.width - shownCells * slot.unit) / 2));
      surface.text(shown, tx, slot.statusY, maxCells, tone);
    }
    surface.applyFallback();
    return surface.tiles();
  }
  const rightCells = Math.min(fineCells(rightKeep, font), columns);
  const rightX = textX + (columns - rightCells) * unit;
  surface.rect(textX, statusY, textWidth, line, 0);
  if (rightKeep) surface.text(rightKeep, rightX, statusY, rightCells);
  const availPx = Math.max(0, rightX - textX - (rightKeep ? unit : 0));
  if (text.trim() && availPx > unit) {
    const shown = clipFine(text.trim(), availPx, font);
    surface.text(shown, textX, statusY, Math.floor(availPx / unit), tone);
  }
  surface.applyFallback();
  return surface.tiles();
}

// Markets detail home: bottom footer bar (y271..285 inside frame). Chart, axes and header stay 100% untouched.
export function paintMarketWakeHome(base: readonly (readonly number[])[], text: string, ink: number, dim = false, rightAligned = false,
  userLevel = INK_MAX): number[][] {
  const surface = new Surface('terminus', scaleGlassPixel(ink, userLevel));
  copyTiles(surface, base);
  const { x, y, width, height } = WAKE_HOME_MARKET_BAR;
  const tone = wakeTone(ink, dim, userLevel);
  if (rightAligned && text.trim()) {
    const shown = text.trim();
    const tw = shown.length * 6;
    const rx = x + width - tw - 4;
    surface.rect(rx - 4, y, tw + 8, height, 0);
    surface.text(shown, rx, y + 1, shown.length, tone);
    surface.applyFallback();
    return surface.tiles();
  }
  surface.rect(x, y, width, height, 0);
  if (text.trim()) {
    const cols = Math.floor((width - 8) / 6);
    const shown = Array.from(text.trim()).length > cols
      ? Array.from(text.trim()).slice(0, cols - 1).join('').trimEnd() + '…' : text.trim();
    surface.text(shown, x + 4, y + 1, cols, tone);
    surface.applyFallback();
  }
  return surface.tiles();
}

export function markWakeTiles(base: number[][], marks: readonly WakeMark[], ink: number): number[][] {
  const surface = new Surface('terminus', ink);
  copyTiles(surface, base);
  for (const mark of marks) {
    const digits = String(mark.number);
    const width = 6 * digits.length + 4;
    const x = Math.max(0, Math.min(576 - width, Math.round(mark.x - width / 2)));
    const y = Math.max(0, Math.min(274, Math.round(mark.y)));
    surface.rect(x, y, width, 14);
    surface.rect(x + 1, y + 1, width - 2, 12, 0);
    surface.text(digits, x + 2, y + 1, 2);
  }
  return surface.tiles();
}
