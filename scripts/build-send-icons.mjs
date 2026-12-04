// The icons of the Android share target (bridge/share/icon-*.png) and the desktop extension
// (extension/icons/icon-*.png), made from the app's 24 x 24 pixel icon (store/icon/hud-desk-icon.png) on
// black (the website's favicon look; a transparent icon disappears on a dark launcher). Pixel art: each
// size is a whole-number nearest-neighbour scale-up, padded with black to the exact size, so no pixel blurs;
// only the 16 px toolbar icon is scaled down, with Lanczos (24 does not divide into 16).
// Run after the app icon changes: node scripts/build-send-icons.mjs (sharp is a dev dependency).
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const SOURCE = fileURLToPath(new URL('store/icon/hud-desk-icon.png', root));
const BLACK = { r: 0, g: 0, b: 0, alpha: 1 };
const OUTPUTS = [
  ['bridge/share/icon-192.png', 192],
  ['bridge/share/icon-512.png', 512],
  ['extension/icons/icon-16.png', 16],
  ['extension/icons/icon-32.png', 32],
  ['extension/icons/icon-48.png', 48],
  ['extension/icons/icon-128.png', 128],
];

async function icon(size) {
  const { width } = await sharp(SOURCE).metadata();
  if (width !== 24) throw new Error(`expected a 24 px icon, found ${width} px`);
  const flat = sharp(SOURCE).flatten({ background: BLACK });
  if (size < width) return flat.resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
  const scale = Math.floor(size / width);
  const scaled = await flat.resize(width * scale, width * scale, { kernel: 'nearest' }).png().toBuffer();
  const pad = size - width * scale;
  return sharp(scaled).extend({ top: Math.floor(pad / 2), bottom: Math.ceil(pad / 2), left: Math.floor(pad / 2), right: Math.ceil(pad / 2), background: BLACK })
    .png({ compressionLevel: 9 }).toBuffer();
}

for (const [path, size] of OUTPUTS) {
  const file = fileURLToPath(new URL(path, root));
  await mkdir(fileURLToPath(new URL('.', new URL(path, root))), { recursive: true });
  await sharp(await icon(size)).toFile(file);
  const meta = await sharp(file).metadata();
  if (meta.width !== size || meta.height !== size) throw new Error(`${path}: ${meta.width}x${meta.height}`);
  console.log(`${path} ${size}x${size}`);
}
