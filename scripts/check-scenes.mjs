import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCENE_DIR = fileURLToPath(new URL('../app/src/scenes/', import.meta.url));
const SCENES = ['office', 'cafe', 'street', 'plain'];
const FORMATS = { svg: 'svg', webp: 'webp', jpg: 'jpeg', jpeg: 'jpeg', png: 'png' };
const WIDTH = 576;
const HEIGHT = 288;
// The CSS cover is composited onto #15171a, then tinted with black in sRGB.
const BASE = { r: 21, g: 23, b: 26 };
const linear = Array.from({ length: 256 }, (_, byte) => {
  const s = byte / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
});
const LIGHT_LIMIT = (0.7152 + 0.05) / 4.5 - 0.05; // Maximum background luminance for #00ff00.

export async function loadSharp() {
  let moduleUrl;
  try {
    moduleUrl = import.meta.resolve('sharp');
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') return undefined;
    throw error;
  }
  // A broken installation should still surface its own error.
  return (await import(moduleUrl)).default;
}

function scrimFor(rgb) {
  // The lab uses the 95th percentile of relative luminance after the scrim.
  // Count the pixels above the threshold to test that rank without sorting on every step.
  const pixels = rgb.length / 3;
  const allowed = pixels - 1 - Math.floor(pixels * 0.95);
  function passes(step) {
    const keep = 1 - step / 255;
    const channel = linear.map((_, byte) => linear[Math.round(byte * keep)]);
    let tooBright = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      const light = 0.2126 * channel[rgb[i]] + 0.7152 * channel[rgb[i + 1]] + 0.0722 * channel[rgb[i + 2]];
      if (light > LIGHT_LIMIT && ++tooBright > allowed) return false;
    }
    return true;
  }

  let low = 0;
  let high = 255;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (passes(mid)) high = mid;
    else low = mid + 1;
  }
  // Choose the first passing 8-bit opacity. Round its CSS value upward to
  // three decimals so a WebView does not fall back to the previous alpha step.
  return Math.ceil(low * 1000 / 255) / 1000;
}

export async function checkScenes(directory = SCENE_DIR, log = console) {
  const sharp = await loadSharp();
  if (!sharp) throw new Error('Run npm install in the repo root first to install sharp, a dev dependency.');
  const names = await readdir(directory);
  const scenes = {};
  for (const scene of SCENES) {
    const files = Object.keys(FORMATS).map(ext => `${scene}.${ext}`).filter(file => names.includes(file));
    if (!files.length && scene === 'plain') {
      scenes[scene] = { file: null, scrim: 0 };
      log.info('Dark: built-in gradient, scrim 0');
      continue;
    }
    if (files.length !== 1) throw new Error(`Expected one image for ${scene}, found ${files.join(', ') || 'none'}`);
    const [file] = files;
    const input = await readFile(join(directory, file));
    const image = sharp(input);
    const meta = await image.metadata();
    if (meta.format !== FORMATS[file.split('.').at(-1)] || (meta.pages ?? 1) > 1) {
      throw new Error(`${file}: expected a static image matching the file extension`);
    }
    const { width, height } = meta.autoOrient;
    const rgb = await image.autoOrient().resize(WIDTH, HEIGHT, { fit: 'cover' })
      .toColourspace('srgb').flatten({ background: BASE }).raw().toBuffer();
    const scrim = scrimFor(rgb);
    const aspect = width === 2 * height ? '2:1' : `${(width / height).toFixed(3)}:1`;
    log.info(`${file}: ${width} × ${height} px, ${aspect}, ${input.length} bytes, ${meta.format.toUpperCase()}, scrim ${scrim.toFixed(3)}`);
    if (width !== 2 * height) log.warn(`${file}: aspect is not 2:1. The preview crops it to fill.`);
    if (width < 1000 || height < 500) log.warn(`${file}: smaller than 1000 × 500 px.`);
    if (input.length > 150_000) log.warn(`${file}: larger than 150 KB.`);
    if (scrim > 0.7) log.warn(`${file}: needs a scrim above 0.7. Use an image with darker highlights.`);
    scenes[scene] = { file, scrim };
  }
  await writeFile(join(directory, 'scrims.json'), JSON.stringify(scenes, null, 2) + '\n');
  return scenes;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await checkScenes();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
