import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader } from './app-loader.mjs';

const load = appLoader({
  // The perspective renderer uses scratch canvases for supersampled outlines.
  globals: { document: { createElement: () => createCanvas(1, 1) } },
});
const { createHudHome } = load('hud-home/hud-home');
const { SCREEN, FINE_TILES, INK_MAX } = load('fine-text');
const { width, height } = SCREEN;
const now = Date.parse('2026-12-11T13:32:00Z');
const target = new URL('./golden/hud/', import.meta.url);
const diagnostics = new URL('../.local/golden-diff/', import.meta.url);
const update = process.argv.includes('--update');

const home = createHudHome({
  now: () => now,
  offsetMinutes: () => 60,
  modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
  active: () => 'coding',
  demo: () => true,
  bridge: () => false,
  inkLevel: () => INK_MAX,
  canvas: () => ({ ctx: createCanvas(width, height).getContext('2d') }),
  readers: {},
  changed() {},
});
for (const { id, family } of Object.values(home.hud.VFONTS)) {
  const font = new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url);
  assert.ok(GlobalFonts.registerFromPath(fileURLToPath(font), family), `Failed to register HUD font ${id}`);
}

function renderPixels(id) {
  home.setStyle(id);
  const { tiles } = home.frame();
  const pixels = Buffer.alloc(width * height);
  // Reassemble the same 16-level pixels that the app sends to the glasses.
  for (const [i, tile] of FINE_TILES.entries()) {
    const bytes = Buffer.from(tiles[i]);
    for (let y = 0; y < tile.height; y++) {
      const row = y * tile.width;
      const offset = (tile.yPosition + y) * width + tile.xPosition;
      bytes.copy(pixels, offset, row, row + tile.width);
    }
  }
  return pixels;
}

function panelPng(pixels) {
  return sharp(pixels, { raw: { width, height, channels: 1 } }).toColourspace('b-w').png();
}

for (const { id } of home.styles()) {
  test(`Demo HUD golden image: ${id}`, async () => {
    const actual = renderPixels(id);
    const reference = new URL(`${id}.png`, target);
    if (update) {
      await mkdir(target, { recursive: true });
      await panelPng(actual).toFile(fileURLToPath(reference));
      return;
    }

    const png = await readFile(reference).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      assert.fail(`Missing tests/golden/hud/${id}.png. Run npm run golden:update to create it.`);
    });
    const { data: expected, info } = await sharp(png).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height, info.channels], [width, height, 1], `Invalid golden dimensions for ${id}`);
    if (actual.equals(expected)) return;

    let changed = 0;
    const diff = Buffer.alloc(actual.length * 3);
    for (let i = 0; i < actual.length; i++) {
      const rgb = i * 3;
      if (actual[i] !== expected[i]) {
        changed++;
        diff[rgb] = 255;
      } else {
        diff.fill(actual[i] >> 2, rgb, rgb + 3);
      }
    }
    await mkdir(diagnostics, { recursive: true });
    await Promise.all([
      panelPng(actual).toFile(fileURLToPath(new URL(`${id}-actual.png`, diagnostics))),
      sharp(diff, { raw: { width, height, channels: 3 } }).png().toFile(fileURLToPath(new URL(`${id}-diff.png`, diagnostics))),
    ]);
    assert.fail(`${id}: ${changed} changed pixels out of ${actual.length}. See .local/golden-diff/${id}-{actual,diff}.png`);
  });
}
