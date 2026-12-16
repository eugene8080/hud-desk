// Power level 200,000,000: overload, explosion, static (docs/power-explosion.md; Eugene, 2026-12-16).
//
// "detect power level should go from 1 to 200,000,000. and if it hits 200 million, it should flash overload and then
// jarvis explodes (with an explode sound) with the explosion lasting another 10 seconds (10 sec build up, 10 second
// explosion animation) after which a static screen fills two middle rectangles (like the sodium visor dimensions).
// and user can say exit or stop or back to cancel out of the long animation."
//
// This module holds everything that does not need the app: the takeover layouts, the three renderers (a build-up for
// surfaces without the HUD power readout, the explosion, the static), the cancel words, and the controller that runs
// the sequence against injected writes and a clock. main.ts supplies the glasses writes (through the screen-timeout
// cover in screen-timeout.ts, which keeps the page underneath and puts it back exactly), the sounds and the wake word.
//
// Pixels: Gray8, one byte per pixel, on the 16 G2 levels (n * 17). main.ts applies the user's brightness.

import { buildPowerLevelTimeline, POWER_LEVEL_MAX, POWER_LEVEL_TOTAL_FRAMES, type PowerLevelFrame } from './wake-word';
import { seededRandom } from './power-level-explosion-sound';

export const SCREEN_W = 576;
export const SCREEN_H = 288;
export const TILE_W = 288;
export const TILE_H = 144;
// The build-up runs at the HUD's power frame pace (POWER_LEVEL_SOUND_FRAME_MS, 145 ms): 69 frames = 10.0 s.
export const POWER_BUILDUP_FRAME_MS = 145;
export const POWER_BUILDUP_MS = POWER_LEVEL_TOTAL_FRAMES * POWER_BUILDUP_FRAME_MS;
export const POWER_EXPLOSION_MS = 10_000;
export const POWER_STATIC_MS = 5_000;
// If the HUD's own build-up never reports its end (a dropped animator), the explosion starts anyway after this.
export const POWER_EXTERNAL_BUILDUP_GRACE_MS = 4_000;
// The shortest time between two write passes. One 288 x 144 tile write takes about 145-150 ms on the G2 (measured,
// SODIUM_BAND_JARVIS_FRAME_MS and docs/jarvis-display notes), so a pass over two band tiles is about 300 ms and over
// four full-screen tiles about 600 ms; this floor only matters when writes are faster (the simulator, a covered page).
export const POWER_MIN_PASS_MS = 120;

// The Sodium Visor band (app/src/hud-home/styles/private/sodium-band.ts, BAND_Y0 72 .. BAND_Y1 216): two 288 x 144
// rectangles side by side in the middle of the screen. Copied as numbers: private style modules are absent in public
// builds.
export const SODIUM_BAND_Y0 = 72;
export const SODIUM_BAND_H = 144;

export type TakeoverTile = { containerID: number; containerName: string; xPosition: number; yPosition: number; width: number; height: number };
export type TakeoverLayout = 'band' | 'full';
// Container 1 is a full-screen, borderless, empty text that takes the ring events (as the screen-timeout blank page
// does), so the app, its event route and the microphone stay mounted. The images sit above it.
export const TAKEOVER_CAPTURE = { containerID: 1, containerName: 'boom-input', xPosition: 0, yPosition: 0, width: SCREEN_W, height: SCREEN_H };
export const TAKEOVER_TILES: Record<TakeoverLayout, readonly TakeoverTile[]> = {
  full: [
    { containerID: 2, containerName: 'boom-0', xPosition: 0, yPosition: 0, width: TILE_W, height: TILE_H },
    { containerID: 3, containerName: 'boom-1', xPosition: TILE_W, yPosition: 0, width: TILE_W, height: TILE_H },
    { containerID: 4, containerName: 'boom-2', xPosition: 0, yPosition: TILE_H, width: TILE_W, height: TILE_H },
    { containerID: 5, containerName: 'boom-3', xPosition: TILE_W, yPosition: TILE_H, width: TILE_W, height: TILE_H },
  ],
  band: [
    { containerID: 2, containerName: 'band-0', xPosition: 0, yPosition: SODIUM_BAND_Y0, width: TILE_W, height: SODIUM_BAND_H },
    { containerID: 3, containerName: 'band-1', xPosition: TILE_W, yPosition: SODIUM_BAND_Y0, width: TILE_W, height: SODIUM_BAND_H },
  ],
};

// ---- Cancel words ---------------------------------------------------------------------------------------------------

// Only these words act during the sequence, with no wake word (Eugene: "exit or stop or back"; the coordinator added
// "cancel"). The utterance may carry the wake word and up to two other words ("stop it", "go back", "Hey Jarvis, stop"),
// so a sentence or the explosion's own noise transcribed as words never cancels.
export const POWER_EXPLOSION_CANCEL_WORDS = ['exit', 'stop', 'back', 'cancel'] as const;

export function isPowerExplosionCancel(heard: string | undefined | null): boolean {
  if (!heard) return false;
  const words = heard.toLowerCase().replace(/[^a-z' ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  while (words[0] === 'hey' || words[0] === 'hi' || words[0] === 'jarvis') words.shift();
  if (!words.length || words.length > 3) return false;
  return words.some(word => (POWER_EXPLOSION_CANCEL_WORDS as readonly string[]).includes(word));
}

// ---- Drawing --------------------------------------------------------------------------------------------------------

export type Gray = { w: number; h: number; px: Uint8Array };
const gray = (w: number, h: number): Gray => ({ w, h, px: new Uint8Array(w * h) });

// Brightest-wins plot: overlapping parts never darken each other.
function plot(g: Gray, x: number, y: number, v: number) {
  const xi = x | 0, yi = y | 0;
  if (xi < 0 || yi < 0 || xi >= g.w || yi >= g.h) return;
  const i = yi * g.w + xi;
  const c = v > 255 ? 255 : v < 0 ? 0 : v;
  if (c > g.px[i]) g.px[i] = c;
}
function fillRect(g: Gray, x: number, y: number, w: number, h: number, v: number, replace = false) {
  for (let yy = Math.max(0, y | 0); yy < Math.min(g.h, (y + h) | 0); yy++) {
    for (let xx = Math.max(0, x | 0); xx < Math.min(g.w, (x + w) | 0); xx++) {
      if (replace) g.px[yy * g.w + xx] = v; else plot(g, xx, yy, v);
    }
  }
}
// A ring of the given thickness, anti-aliased on its two edges.
function ring(g: Gray, cx: number, cy: number, r: number, thick: number, v: number) {
  const outer = r + thick / 2, inner = Math.max(0, r - thick / 2);
  const x0 = Math.max(0, Math.floor(cx - outer - 1)), x1 = Math.min(g.w - 1, Math.ceil(cx + outer + 1));
  const y0 = Math.max(0, Math.floor(cy - outer - 1)), y1 = Math.min(g.h - 1, Math.ceil(cy + outer + 1));
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const d = Math.sqrt(dx * dx + dy * dy);
      const cover = Math.min(1, Math.max(0, outer - d + 0.5)) * Math.min(1, Math.max(0, d - inner + 0.5));
      if (cover > 0) plot(g, x, y, v * cover);
    }
  }
}
function line(g: Gray, x0: number, y0: number, x1: number, y1: number, v: number, width = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let s = 0; s <= steps; s++) {
    const x = x0 + (x1 - x0) * s / steps, y = y0 + (y1 - y0) * s / steps;
    fillRect(g, x - width / 2, y - width / 2, width, width, v);
  }
}

// A 5 x 7 bitmap font for the few strings the takeover draws (digits, comma, '!' and the letters of POWER LEVEL,
// SCANNING, OVERLOAD, LOCKED). Each row is five bits, left pixel first. Original, drawn for this module.
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
};
export const textWidth = (text: string, scale: number) => text.length ? (text.length * 6 - 1) * scale : 0;
function text(g: Gray, s: string, x: number, y: number, scale: number, v: number, replace = false) {
  let cx = x;
  for (const ch of s) {
    const glyph = GLYPHS[ch] ?? GLYPHS[' '];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === '1') fillRect(g, cx + col * scale, y + row * scale, scale, scale, v, replace);
      }
    }
    cx += 6 * scale;
  }
}

// Snap to the 16 G2 levels (0, 17 .. 255), the bytes the host turns into four-bit display levels.
function quantize(g: Gray) {
  for (let i = 0; i < g.px.length; i++) g.px[i] = Math.round(g.px[i] / 17) * 17;
}
// Cut a canvas into the tiles of a layout. The band canvas is 576 x 144 (the band rectangles only).
function slice(g: Gray, tiles: readonly TakeoverTile[], originY: number): number[][] {
  return tiles.map(tile => {
    const out = new Array<number>(tile.width * tile.height);
    for (let y = 0; y < tile.height; y++) {
      const row = (tile.yPosition - originY + y) * g.w + tile.xPosition;
      for (let x = 0; x < tile.width; x++) out[y * tile.width + x] = g.px[row + x];
    }
    return out;
  });
}

// ---- Build-up (surfaces without the HUD power readout) --------------------------------------------------------------

// The HUD styles draw the build-up in their own Jarvis panel; every other surface (lists, readers, Markets, HUD styles
// without a power readout) gets this one in the Sodium band: a scanner reticle at the left, the reading at the right,
// OVERLOAD flashing below it.
export function renderBuildupFrame(frame: PowerLevelFrame): number[][] {
  const g = gray(SCREEN_W, SODIUM_BAND_H);
  const cx = 74, cy = 72;
  const hot = frame.phase === 'overload';
  ring(g, cx, cy, 58, 2, 204);
  ring(g, cx, cy, 34, 1.5, 119);
  ring(g, cx, cy, 8, 2, hot && frame.flash ? 255 : 153);
  // Three spokes turn with the timeline's spin; a fading trail behind the leading one is the sweep.
  for (let k = 0; k < 3; k++) {
    const a = frame.spin + k * 2 * Math.PI / 3;
    line(g, cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, k === 0 ? 255 : 136, k === 0 ? 2 : 1);
  }
  for (let s = 1; s <= 8; s++) {
    const a = frame.spin - s * 0.07;
    line(g, cx + Math.cos(a) * 36, cy + Math.sin(a) * 36, cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, 200 - s * 22);
  }
  if (frame.triangles && frame.flash) {
    // Three triangles point in at the reticle when OVERLOAD flashes (the HUD readout's three triangles).
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + k * 2 * Math.PI / 3;
      const tipX = cx + Math.cos(a) * 44, tipY = cy + Math.sin(a) * 44;
      for (let d = 0; d < 12; d++) {
        const half = d * 0.7;
        const px = tipX + Math.cos(a) * d, py = tipY + Math.sin(a) * d;
        line(g, px - Math.sin(a) * half, py + Math.cos(a) * half, px + Math.sin(a) * half, py - Math.cos(a) * half, 255);
      }
    }
  }
  const x0 = 160;
  const label = frame.phase === 'scan' ? 'SCANNING' : hot ? 'POWER LEVEL' : 'LOCKED';
  text(g, label, x0, 10, 2, 170);
  const reading = Math.max(0, Math.round(frame.value)).toLocaleString('en-US');
  text(g, reading, x0, 34, 4, hot && !frame.flash ? 187 : 255);
  // Progress rule under the reading.
  fillRect(g, x0, 72, 400, 2, 68);
  fillRect(g, x0, 72, Math.round(400 * Math.max(0, Math.min(1, frame.progress))), 2, 221);
  if (hot) {
    const word = frame.flash ? '!! OVERLOAD !!' : 'OVERLOAD';
    const w = textWidth(word, 3);
    const bx = x0, by = 88, bw = 400, bh = 40;
    if (frame.flash) {
      fillRect(g, bx, by, bw, bh, 255);
      text(g, word, bx + Math.round((bw - w) / 2), by + 10, 3, 0, true);
    } else {
      fillRect(g, bx, by, bw, 2, 136); fillRect(g, bx, by + bh - 2, bw, 2, 136);
      fillRect(g, bx, by, 2, bh, 136); fillRect(g, bx + bw - 2, by, 2, bh, 136);
      text(g, word, bx + Math.round((bw - w) / 2), by + 10, 3, 153);
    }
  }
  quantize(g);
  return slice(g, TAKEOVER_TILES.band, SODIUM_BAND_Y0);
}

// ---- Explosion ------------------------------------------------------------------------------------------------------

type Debris = { angle: number; speed: number; launch: number; life: number; size: number; drag: number; spark: boolean };
// A puff is one round lobe of the fireball and, later, of the smoke cloud: the cloud is the union of the puffs.
type Puff = { angle: number; reach: number; size: number; drift: number; phase: number };
export type ExplosionScene = { seed: number; debris: Debris[]; puffs: Puff[];
  ember: Array<{ x: number; y: number; at: number; life: number; fall: number }> };

// The random parts of one explosion, fixed by the seed so a frame is a pure function of (scene, time).
export function explosionScene(seed = 7): ExplosionScene {
  const rand = seededRandom(seed);
  const debris: Debris[] = Array.from({ length: 140 }, () => ({
    angle: rand() * Math.PI * 2,
    speed: 90 + rand() * 280,
    launch: rand() * 0.35,
    life: 2.5 + rand() * 5,
    size: rand() < 0.2 ? 3 : 2,
    drag: 0.35 + rand() * 0.5,
    spark: rand() < 0.4,
  }));
  const puffs: Puff[] = Array.from({ length: 16 }, (_, i) => ({
    angle: (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.5,
    reach: 0.25 + rand() * 0.45,
    size: 0.42 + rand() * 0.25,
    drift: 0.6 + rand() * 0.8,
    phase: rand() * Math.PI * 2,
  }));
  const ember = Array.from({ length: 260 }, () => ({
    x: rand() * SCREEN_W, y: rand() * SCREEN_H, at: 1.5 + rand() * 7.5, life: 0.5 + rand() * 1.6, fall: 6 + rand() * 20,
  }));
  return { seed, debris, puffs, ember };
}

const smooth = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// One explosion frame at `ms` (0 .. POWER_EXPLOSION_MS), full screen, 576 x 288, cut into the four 'full' tiles.
// White flash -> a billowing fireball -> three shockwave rings and debris -> the fireball cools into a rising, thinning
// smoke cloud with falling embers -> black.
export function renderExplosionFrame(scene: ExplosionScene, ms: number): number[][] {
  const g = gray(SCREEN_W, SCREEN_H);
  const t = Math.max(0, Math.min(POWER_EXPLOSION_MS, ms)) / 1000;
  const cx = SCREEN_W / 2, cy = SCREEN_H / 2;
  // Each frame's grain comes from (seed, frame time), so the same time draws the same frame.
  const grain = seededRandom(scene.seed * 7919 + Math.round(ms));

  // 1. Flash: the whole screen white for 0.4 s, then gone by 1.1 s. It holds long enough for all four tiles to be
  // written on the G2 (about 150 ms each), so the whole screen flashes, not one tile after another.
  const flash = t < 0.4 ? 255 : t < 1.1 ? 255 * (1 - (t - 0.4) / 0.7) ** 2 : 0;
  if (flash > 0) g.px.fill(Math.round(flash));

  // 2. Fireball, then smoke: puffs around a swelling core. Hot (bright, solid) for the first second or two, then it
  // cools (dimmer, dithered like smoke), rises and spreads, and thins out by 9.5 s.
  const radius = 24 + 92 * (1 - Math.exp(-t / 0.55)) + 4 * Math.max(0, t - 2);
  const hot = 255 * Math.exp(-t / 1.3);
  const smoke = 85 * smooth(0.8, 2.5, t) * (1 - smooth(5.5, 9.5, t));
  const lift = 9 * Math.max(0, t - 1.5) ** 1.15; // the cloud rises
  const level = Math.max(hot, smoke);
  if (level > 8) {
    const centres = scene.puffs.map(puff => {
      const wob = 1 + 0.08 * Math.sin(t * puff.drift * 3 + puff.phase);
      const reach = radius * puff.reach * (1 + 0.15 * Math.min(1, t / 3) * puff.drift);
      return { x: cx + Math.cos(puff.angle) * reach * 1.25, y: cy - lift + Math.sin(puff.angle) * reach * 0.8,
        r: radius * puff.size * wob, r2: (radius * puff.size * wob) ** 2 };
    });
    centres.push({ x: cx, y: cy - lift, r: radius * 0.62, r2: (radius * 0.62) ** 2 });
    const x0 = Math.max(0, Math.floor(Math.min(...centres.map(c => c.x - c.r)))), x1 = Math.min(SCREEN_W - 1, Math.ceil(Math.max(...centres.map(c => c.x + c.r))));
    const y0 = Math.max(0, Math.floor(Math.min(...centres.map(c => c.y - c.r)))), y1 = Math.min(SCREEN_H - 1, Math.ceil(Math.max(...centres.map(c => c.y + c.r))));
    const smoky = smooth(1.2, 3, t); // 0 = solid fire, 1 = dithered smoke
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        // Depth into the cloud: 1 at a puff's centre, 0 at its edge; the brightest puff wins.
        let depth = 0;
        for (const c of centres) {
          const dx = x - c.x, dy = y - c.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < c.r2) depth = Math.max(depth, 1 - d2 / c.r2);
        }
        if (depth <= 0) continue;
        // Hot: a bright core and rim with a darker boiling band; smoke: shaded by depth and broken up by grain.
        const fire = depth > 0.55 ? 1 : depth < 0.08 ? 0.9 : 0.5 + 0.35 * Math.sin(x * 0.09 + y * 0.07 + t * 5) ** 2;
        const puffy = 0.35 + 0.65 * depth;
        const v = hot * fire + smoke * puffy * (grain() < 0.15 + 0.7 * depth ? 1 : 0.15) * smoky;
        plot(g, x, y, v);
      }
    }
  }

  // 3. Shockwave rings: three launches, each racing out past the screen edge and thinning as it goes.
  for (const [launch, speed, level] of [[0.04, 360, 255], [0.5, 300, 204], [1.25, 250, 153]] as const) {
    const age = t - launch;
    if (age <= 0) continue;
    const r = speed * age;
    if (r > 360) continue;
    const fade = Math.max(0, 1 - r / 360);
    ring(g, cx, cy, r, 2 + 5 * fade, level * fade);
    if (r > 20) ring(g, cx, cy, r * 0.93, 1, level * fade * 0.45); // a faint inner echo
  }

  // 4. Debris: streaks flying out, slowing with drag, falling a little, flickering if they are sparks.
  for (const d of scene.debris) {
    const age = t - d.launch;
    if (age <= 0 || age > d.life) continue;
    const travel = d.speed * (1 - Math.exp(-age * d.drag * 2)) / (d.drag * 2);
    const x = cx + Math.cos(d.angle) * travel;
    const y = cy + Math.sin(d.angle) * travel * 0.85 + 22 * age * age;
    const fade = 1 - age / d.life;
    if (d.spark && grain() < 0.35) continue;
    const v = 255 * fade;
    const vx = Math.cos(d.angle) * d.speed * Math.exp(-age * d.drag * 2);
    const vy = Math.sin(d.angle) * d.speed * 0.85 * Math.exp(-age * d.drag * 2) + 44 * age;
    const len = Math.min(14, Math.hypot(vx, vy) * 0.05);
    const n = Math.hypot(vx, vy) || 1;
    line(g, x - vx / n * len, y - vy / n * len, x, y, v * 0.55, 1);
    fillRect(g, x - d.size / 2, y - d.size / 2, d.size, d.size, v);
  }

  // 5. Embers: specks that glow and fall as the smoke clears, none after 9.6 s.
  for (const e of scene.ember) {
    const age = t - e.at;
    if (age < 0 || age > e.life) continue;
    const v = 187 * Math.sin(Math.PI * age / e.life) * Math.max(0, 1 - t / 9.6);
    fillRect(g, e.x, e.y + e.fall * age, 2, 2, v);
  }

  // The last 1.2 s fade to black.
  const tail = Math.min(1, (POWER_EXPLOSION_MS / 1000 - t) / 1.2);
  if (tail < 1) for (let i = 0; i < g.px.length; i++) g.px[i] = g.px[i] * tail;
  quantize(g);
  return slice(g, TAKEOVER_TILES.full, 0);
}

// ---- Static ---------------------------------------------------------------------------------------------------------

// TV snow in the two Sodium band rectangles: random grain on every pixel, dark scanlines, and a brighter bar rolling
// down, as an analogue set shows with no signal. A new pattern each frame (seeded by the frame time).
export function renderStaticFrame(ms: number, seed = 11): number[][] {
  const g = gray(SCREEN_W, SODIUM_BAND_H);
  const rand = seededRandom(seed * 104729 + Math.round(ms));
  const t = ms / 1000;
  const bar = ((t * 0.9) % 1.4) * SODIUM_BAND_H - 20; // the rolling bar's top row
  for (let y = 0; y < SODIUM_BAND_H; y++) {
    const scan = y % 2 === 0 ? 1 : 0.6;
    const inBar = y >= bar && y < bar + 26 ? 1.35 : 1;
    // Each line jitters its grain a little, like a weak horizontal hold.
    const lineGain = 0.75 + rand() * 0.25;
    for (let x = 0; x < SCREEN_W; x++) {
      const r = rand();
      // Mostly mid-grey snow with black gaps and a few white specks.
      const v = r < 0.22 ? 0 : r > 0.97 ? 255 : 40 + r * 150;
      g.px[y * SCREEN_W + x] = Math.min(255, v * scan * inBar * lineGain);
    }
  }
  // Fade in over 150 ms and out over the last 250 ms, so the page comes back from black.
  const env = Math.min(1, ms / 150, (POWER_STATIC_MS - ms) / 250);
  if (env < 1) for (let i = 0; i < g.px.length; i++) g.px[i] = g.px[i] * Math.max(0, env);
  quantize(g);
  return slice(g, TAKEOVER_TILES.band, SODIUM_BAND_Y0);
}

// ---- Sequence -------------------------------------------------------------------------------------------------------

export type PowerExplosionPhase = 'buildup' | 'explosion' | 'static';
export type PowerExplosionEnd = 'done' | 'cancelled' | 'failed';

// The sequence as offsets from its start. With the HUD's own build-up (ownBuildup false) the build-up here is the
// nominal 10 s; the explosion really starts when the HUD animator reports its end (explode()).
export function powerExplosionTimeline(ownBuildup = true) {
  const phases: { phase: PowerExplosionPhase; start: number; end: number }[] = [];
  let at = 0;
  phases.push({ phase: 'buildup', start: at, end: at += POWER_BUILDUP_MS });
  phases.push({ phase: 'explosion', start: at, end: at += POWER_EXPLOSION_MS });
  phases.push({ phase: 'static', start: at, end: at += POWER_STATIC_MS });
  return { phases, total: at, ownBuildup };
}

export type PowerExplosionDeps = {
  now(): number;
  sleep(ms: number): Promise<void>;
  // Show the takeover page with this layout; false when the glasses refused it.
  cover(layout: TakeoverLayout): Promise<boolean>;
  // Write one tile of the current layout; false (or a throw) when the write failed or was superseded.
  write(layout: TakeoverLayout, index: number, pixels: number[]): Promise<boolean>;
  // Put the page underneath back (restore true) or only drop the cover (false: the app is leaving the glasses).
  uncover(restore: boolean): Promise<void>;
  // Phase changes for sounds, the wake window and the HUD caption. 'end' comes once, before uncover.
  phase(phase: PowerExplosionPhase | 'end', detail: { own: boolean; end?: PowerExplosionEnd }): void;
  // The build-up frame index on screen (0 .. POWER_LEVEL_TOTAL_FRAMES - 1), for the build-up sound.
  buildupFrame?(index: number): void;
  // Stop the HUD's own build-up (animator and sound) when cancelled before the explosion.
  cancelExternal?(): void;
  log?(line: string): void;
};

export function createPowerExplosion(deps: PowerExplosionDeps) {
  type Run = { own: boolean; ended: boolean; phase: PowerExplosionPhase; covered: boolean; explode: () => void;
    exploded: Promise<void>; done: Promise<PowerExplosionEnd>; finish: (end: PowerExplosionEnd, restore: boolean) => Promise<void> };
  let run: Run | undefined;

  async function pump(own: Run, layout: TakeoverLayout, duration: number, render: (ms: number) => number[][]) {
    const start = deps.now();
    const sent: (number[] | undefined)[] = [];
    let first = 0, passes = 0, writes = 0;
    while (!own.ended) {
      const passStart = deps.now();
      const elapsed = passStart - start;
      if (elapsed >= duration) break;
      const tiles = render(elapsed);
      // Coalesce: only tiles that changed since their last accepted write; start each pass at the next tile so no
      // tile waits behind the others for long when every tile changes.
      for (let k = 0; k < tiles.length && !own.ended; k++) {
        const i = (first + k) % tiles.length;
        const prev = sent[i];
        if (prev && sameTile(prev, tiles[i])) continue;
        let ok = false;
        try { ok = await deps.write(layout, i, tiles[i]); } catch (error) { deps.log?.(`Power explosion write: ${(error as Error).message}`); }
        writes++;
        if (ok) sent[i] = tiles[i];
      }
      first = (first + 1) % Math.max(1, tiles.length);
      passes++;
      const spent = deps.now() - passStart;
      if (!own.ended && spent < POWER_MIN_PASS_MS) await deps.sleep(POWER_MIN_PASS_MS - spent);
    }
    deps.log?.(`Power explosion ${own.phase}: ${passes} passes, ${writes} tile writes in ${Math.round(deps.now() - start)} ms`);
  }

  async function sequence(own: Run) {
    try {
      if (own.own) {
        if (!await deps.cover('band')) return own.finish('failed', true);
        own.covered = true;
        if (own.ended) return;
        deps.phase('buildup', { own: true });
        const timeline = buildPowerLevelTimeline(POWER_LEVEL_MAX);
        let shown = -1;
        await pump(own, 'band', POWER_BUILDUP_MS, ms => {
          const index = Math.min(timeline.length - 1, Math.floor(ms / POWER_BUILDUP_FRAME_MS));
          if (index !== shown) { shown = index; deps.buildupFrame?.(index); }
          return renderBuildupFrame(timeline[index]);
        });
      } else {
        deps.phase('buildup', { own: false });
        await Promise.race([own.exploded, deps.sleep(POWER_BUILDUP_MS + POWER_EXTERNAL_BUILDUP_GRACE_MS)]);
      }
      if (own.ended) return;
      own.phase = 'explosion';
      if (!await deps.cover('full')) return own.finish('failed', true);
      own.covered = true;
      if (own.ended) return;
      deps.phase('explosion', { own: own.own });
      const scene = explosionScene();
      await pump(own, 'full', POWER_EXPLOSION_MS, ms => renderExplosionFrame(scene, ms));
      if (own.ended) return;
      own.phase = 'static';
      if (!await deps.cover('band')) return own.finish('failed', true);
      if (own.ended) return;
      deps.phase('static', { own: own.own });
      await pump(own, 'band', POWER_STATIC_MS, ms => renderStaticFrame(ms));
      if (own.ended) return;
      await own.finish('done', true);
    } catch (error) {
      deps.log?.(`Power explosion failed: ${(error as Error).message}`);
      await own.finish('failed', true);
    }
  }

  return {
    active: () => !!run && !run.ended,
    phase: () => (run && !run.ended ? run.phase : undefined),
    // Start the sequence. ownBuildup: draw the build-up here (surfaces without the HUD power readout); otherwise the
    // HUD animates it and calls explode() at its end. A second begin while one runs is ignored.
    begin(ownBuildup: boolean): Promise<PowerExplosionEnd> | undefined {
      if (run && !run.ended) return;
      let explode!: () => void;
      let settle!: (end: PowerExplosionEnd) => void;
      const exploded = new Promise<void>(resolve => { explode = resolve; });
      const done = new Promise<PowerExplosionEnd>(resolve => { settle = resolve; });
      const own: Run = { own: ownBuildup, ended: false, phase: 'buildup', covered: false, explode, exploded, done,
        async finish(end, restore) {
          if (own.ended) return;
          own.ended = true;
          own.explode();
          if (end !== 'done' && own.phase === 'buildup' && !own.own) deps.cancelExternal?.();
          deps.phase('end', { own: own.own, end });
          try { await deps.uncover(restore); } catch (error) { deps.log?.(`Power explosion restore: ${(error as Error).message}`); }
          settle(end);
        } };
      run = own;
      void sequence(own);
      return done;
    },
    explode() { run?.explode(); },
    // Stop at once: sounds and animation end, the page underneath comes back (restore false only when the app is
    // leaving the glasses and the page will be rebuilt anyway).
    cancel(restore = true): Promise<void> {
      const own = run;
      if (!own || own.ended) return Promise.resolve();
      return own.finish('cancelled', restore);
    },
  };
}

function sameTile(a: readonly number[], b: readonly number[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
