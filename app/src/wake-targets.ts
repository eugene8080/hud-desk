import { FINE_TILES, Surface } from './fine-text';

export type WakeMark = { number: number; x: number; y: number };

export function markWakeTiles(base: number[][], marks: readonly WakeMark[], ink: number): number[][] {
  const surface = new Surface('terminus', ink);
  for (const [i, tile] of FINE_TILES.entries()) {
    for (let y = 0; y < tile.height; y++) {
      surface.pixels.set(base[i].slice(y * tile.width, (y + 1) * tile.width), (tile.yPosition + y) * 576 + tile.xPosition);
    }
  }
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
