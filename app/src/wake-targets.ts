import { FINE_TILES, Surface, fineCells, fineLayout, fineListLayout, type FineFont } from './fine-text';

export type WakeMark = { number: number; x: number; y: number };

// Fixed Jarvis home rectangles (576 x 288 G2 canvas).
export const WAKE_HOME_LIST_NATIVE = { x: 185, y: 0, width: 280, height: 28 } as const;
export const WAKE_HOME_TEXT_NATIVE = { x: 16, y: 254, width: 464, height: 28 } as const;
export const WAKE_HOME_LIST_PIXEL = { x: 168, width: 260 } as const;
export const WAKE_HOME_MARKET_BAR = { x: 4, y: 271, width: 568, height: 14 } as const;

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
  if (fineCells(text, font) <= maxCells) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && fineCells(chars.join('') + '…', font) > maxCells) chars.pop();
  return chars.join('').trimEnd() + '…';
}

function wakeTone(ink: number, dim: boolean): number {
  return dim ? Math.max(17, Math.round(ink * 0.55)) : ink;
}

// Pixel-font module/paper list home: Row 0 middle (x168..428, y=L.top), replacing HUD Desk version.
// Only top tiles (fine-0, fine-1) can change; bottom tiles and all list rows remain untouched.
export function paintPixelListWakeHome(base: readonly (readonly number[])[], font: FineFont, text: string, ink: number, dim = false): number[][] {
  const surface = new Surface(font, ink);
  copyTiles(surface, base);
  const L = fineListLayout(font);
  const { x, width } = WAKE_HOME_LIST_PIXEL;
  surface.rect(x, L.top, width, L.line, 0);
  if (text.trim()) {
    const shown = clipFine(text.trim(), width - 4, font);
    const unit = Math.round(fineLayout(font).textWidth / fineLayout(font).columns);
    const textW = fineCells(shown, font) * unit;
    const tx = x + Math.max(2, Math.floor((width - textW) / 2));
    surface.text(shown, tx, L.top, Math.floor(width / unit), wakeTone(ink, dim));
    surface.applyFallback();
  }
  return surface.tiles();
}

// Pixel-font text page home: bottom status bar (below dividerY, keeping rightKeep e.g. Pg1/3 intact).
// Only bottom tiles (fine-2, fine-3) can change; all body lines above dividerY remain untouched.
export function paintPixelTextWakeHome(base: readonly (readonly number[])[], font: FineFont, text: string, rightKeep: string, ink: number, dim = false,
  leftKeep = ''): number[][] {
  const surface = new Surface(font, ink);
  copyTiles(surface, base);
  const { line, columns, textX, textWidth, statusY } = fineLayout(font);
  const unit = Math.round(textWidth / columns);
  const tone = wakeTone(ink, dim);
  const rightCells = Math.min(fineCells(rightKeep, font), columns);
  const rightX = textX + (columns - rightCells) * unit;
  if (leftKeep) {
    // Listening mode with existing left status: place quiet Jarvis in the blank space between leftKeep and rightKeep.
    const leftCells = fineCells(leftKeep, font);
    const gapStart = textX + (leftCells + 1) * unit;
    const gapWidth = rightX - gapStart - unit;
    const textW = fineCells(text.trim(), font) * unit;
    if (text.trim() && gapWidth >= textW) {
      const tx = gapStart + Math.floor((gapWidth - textW) / 2);
      surface.rect(tx - 2, statusY, textW + 4, line, 0);
      surface.text(text.trim(), tx, statusY, Math.ceil(textW / unit), tone);
      surface.applyFallback();
      return surface.tiles();
    }
  }
  surface.rect(textX, statusY, textWidth, line, 0);
  if (rightKeep) surface.text(rightKeep, rightX, statusY, rightCells, ink);
  const availPx = Math.max(0, rightX - textX - (rightKeep ? unit : 0));
  if (text.trim() && availPx > unit) {
    const shown = clipFine(text.trim(), availPx, font);
    surface.text(shown, textX, statusY, Math.floor(availPx / unit), tone);
  }
  surface.applyFallback();
  return surface.tiles();
}

// Markets detail home: bottom footer bar (y271..285 inside frame). Chart, axes and header stay 100% untouched.
export function paintMarketWakeHome(base: readonly (readonly number[])[], text: string, ink: number, dim = false, rightAligned = false): number[][] {
  const surface = new Surface('terminus', ink);
  copyTiles(surface, base);
  const { x, y, width, height } = WAKE_HOME_MARKET_BAR;
  const tone = wakeTone(ink, dim);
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
