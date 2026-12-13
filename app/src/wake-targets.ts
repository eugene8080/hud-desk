import { FINE_TILES, Surface } from './fine-text';

export type WakeMark = { number: number; x: number; y: number };

export function wakeCaptionTile(base: number[], tileIndex: number, heard: string, status: string, ink: number): number[] {
  const tile = FINE_TILES[tileIndex];
  const surface = new Surface('terminus', ink);
  const left = tile.xPosition + 5, top = tile.yPosition + 109;
  const width = tile.width - 10, height = 29, columns = Math.floor((width - 12) / 6);
  for (let row = 0; row < tile.height; row++) {
    surface.pixels.set(base.slice(row * tile.width, (row + 1) * tile.width), (tile.yPosition + row) * 576 + tile.xPosition);
  }
  surface.rect(left, top, width, height);
  surface.rect(left + 1, top + 1, width - 2, height - 2, 0);
  surface.text('Jarvis', left + 6, top + 1, columns);
  surface.rect(left + 5, top + 14, width - 10, 1);
  const rest = status && heard ? ` · ${status}` : '';
  const room = Math.max(1, columns - rest.length);
  const phrase = Array.from(heard);
  const shown = phrase.length > room ? `${phrase.slice(0, room - 1).join('')}…` : heard;
  surface.text(shown ? shown + rest : status, left + 6, top + 16, columns);
  return surface.tiles()[tileIndex];
}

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
