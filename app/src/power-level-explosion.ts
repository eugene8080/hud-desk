// Power level 200,000,000: overload, then an explosion (docs/power-explosion.md; Eugene, 2026-12-16).
//
// "detect power level should go from 1 to 200,000,000. and if it hits 200 million, it should flash overload and then
// jarvis explodes (with an explode sound) with the explosion lasting another 10 seconds (10 sec build up, 10 second
// explosion animation) after which a static screen fills two middle rectangles (like the sodium visor dimensions).
// and user can say exit or stop or back to cancel out of the long animation."
// Then, on beta 1.0.396-1.0.398: "The cloud explosion is too cartoon like. ... Also get rid of the last static screen
// and just keep the cloud with static sound. The static screen loads too slowly." So there is no static phase: the
// hiss plays under the dissipating cloud and the page comes back when the cloud has faded.
//
// This module holds everything that does not need the app: the takeover layouts, the two renderers (a build-up for
// surfaces without the HUD power readout, the explosion), the cancel words, and the controller that runs
// the sequence against injected writes and a clock. main.ts supplies the glasses writes (through the screen-timeout
// cover in screen-timeout.ts, which keeps the page underneath and puts it back exactly), the sounds and the wake word.
//
// Pixels: Gray8, one byte per pixel, on the 16 G2 levels (n * 17). main.ts applies the user's brightness.

import { buildPowerLevelTimeline, POWER_LEVEL_MAX, POWER_LEVEL_TOTAL_FRAMES, wakePhrase, type PowerLevelFrame } from './wake-word';
import { POWER_EXPLOSION_HISS_FROM, seededRandom } from './power-level-explosion-sound';

export const SCREEN_W = 576;
export const SCREEN_H = 288;
export const TILE_W = 288;
export const TILE_H = 144;
// The build-up runs at the HUD's power frame pace (POWER_LEVEL_SOUND_FRAME_MS, 145 ms): 69 frames = 10.0 s.
export const POWER_BUILDUP_FRAME_MS = 145;
export const POWER_BUILDUP_MS = POWER_LEVEL_TOTAL_FRAMES * POWER_BUILDUP_FRAME_MS;
export const POWER_EXPLOSION_MS = 10_000;

// The ONE plan for a power level run (Eugene, 2026-12-18: the phone's run must last as long as the glasses'): the frame
// timeline (build-up, count, LOCK, OVERLOAD: wake-word.ts buildPowerLevelTimeline), the pace, and for the maximum reading the
// explosion after it. The glasses' run (main.ts runPowerLevelEasterEgg) and an extra's own run on the phone (phone-extras.ts
// powerRun) both take their frames, pace and durations from here, so they cannot drift apart. frameMs is the active HUD
// style's own pace on the glasses (125-145 ms); the phone uses the same value.
export type PowerLevelRunPlan = {
  value: number; timeline: PowerLevelFrame[]; frameMs: number;
  buildMs: number;     // the build-up, count and LOCK: timeline.length * frameMs
  explodes: boolean;   // the maximum reading
  explosionMs: number; // POWER_EXPLOSION_MS after the build-up for the maximum, else 0
  totalMs: number;
};
export function powerLevelRunPlan(value: number, frameMs: number = POWER_BUILDUP_FRAME_MS, rand?: () => number): PowerLevelRunPlan {
  const pace = Number.isFinite(frameMs) && frameMs > 0 ? frameMs : POWER_BUILDUP_FRAME_MS;
  const timeline = buildPowerLevelTimeline(value, rand ? { rand } : {});
  const explodes = value >= POWER_LEVEL_MAX;
  const buildMs = timeline.length * pace;
  const explosionMs = explodes ? POWER_EXPLOSION_MS : 0;
  return { value, timeline, frameMs: pace, buildMs, explodes, explosionMs, totalMs: buildMs + explosionMs };
}
// If the HUD's own build-up never reports its end (a dropped animator), the explosion starts anyway after this.
export const POWER_EXTERNAL_BUILDUP_GRACE_MS = 4_000;
// The shortest time between two write passes. One 288 x 144 tile write takes about 145-150 ms on the G2 (measured,
// SODIUM_BAND_JARVIS_FRAME_MS and docs/jarvis-display notes), so a pass over two band tiles is about 300 ms and over
// four full-screen tiles about 600 ms; this floor only matters when writes are faster (the simulator, a covered page).
export const POWER_MIN_PASS_MS = 120;
// If no tile write of a phase is acknowledged within this, the phase counts as shown anyway (the boom must not wait
// forever on a glasses connection that drops writes).
export const POWER_FIRST_FRAME_GRACE_MS = 1_500;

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
// "cancel"). The utterance may carry the wake word and up to two other words ("stop it", "go back", "Okay Krakora, stop"),
// so a sentence or the explosion's own noise transcribed as words never cancels.
export const POWER_EXPLOSION_CANCEL_WORDS = ['exit', 'stop', 'back', 'cancel'] as const;

export function isPowerExplosionCancel(heard: string | undefined | null): boolean {
  if (!heard) return false;
  const words = heard.toLowerCase().replace(/[^a-z' ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  // The wake words in front ("okay krakora stop"): stripped by the shared matcher, which follows the name setting.
  const stripped = wakePhrase(words.join(' ')).split(' ').filter(Boolean);
  words.splice(0, words.length, ...stripped);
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

// Eugene (2026-12-16, on beta 1.0.396-1.0.398): "The cloud explosion is too cartoon like. Especially the first cloud
// which has edges that are too sharp." So the cloud is no longer a union of round puffs with stepped rims. It is a
// density field: an elliptical falloff from the centre, bitten into by fractal value noise (four octaves that drift
// upward at different speeds, so the cloud boils and rises), shaded by the same noise, and written through a
// stochastic dither whose low end is all-or-nothing, so a thin edge breaks up into specks instead of a hard line.

// A 256 x 256 lattice of seeded random values; value noise interpolates it. A table (rather than hashing each lattice
// corner) keeps a 576 x 288 frame of four-octave noise to a few tens of milliseconds on a phone.
const LATTICE = 256;
type Spark = { angle: number; speed: number; life: number; level: number };
// A mote is a particle that leaves the cloud while it dissipates: a point of the cloud (in cloud units) that drifts up
// and sideways from its birth time.
type Mote = { ux: number; uy: number; born: number; life: number; rise: number; sway: number; phase: number; level: number };
export type ExplosionScene = { seed: number; lattice: Float32Array; sparks: Spark[]; motes: Mote[] };

// The random parts of one explosion, fixed by the seed so a frame is a pure function of (scene, time).
export function explosionScene(seed = 7): ExplosionScene {
  const rand = seededRandom(seed);
  const lattice = new Float32Array(LATTICE * LATTICE);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rand();
  // A few dim sparks thrown out by the blast; Eugene's strip showed the old 140 bright streaks as clutter.
  const sparks: Spark[] = Array.from({ length: 48 }, () => ({
    angle: rand() * Math.PI * 2, speed: 140 + rand() * 260, life: 0.6 + rand() * 1.6, level: 90 + rand() * 80,
  }));
  const motes: Mote[] = Array.from({ length: 320 }, () => {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 1.05;
    return { ux: Math.cos(a) * r, uy: Math.sin(a) * r, born: 3.2 + rand() * 5.6, life: 1.2 + rand() * 2.2,
      rise: 10 + rand() * 26, sway: 4 + rand() * 10, phase: rand() * Math.PI * 2, level: 110 + rand() * 120 };
  });
  return { seed, lattice, sparks, motes };
}

// Value noise in 0..1: bilinear over the lattice with a smoothstep fade, so there are no grid creases.
function valueNoise(lattice: Float32Array, x: number, y: number): number {
  const xf = Math.floor(x), yf = Math.floor(y);
  const fx = x - xf, fy = y - yf;
  // `& 255` wraps the lattice (LATTICE is a power of two); the period, 256 cells, is far wider than the screen.
  const x0 = xf & 255, y0 = yf & 255, x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255;
  const a = lattice[y0 * LATTICE + x0], b = lattice[y0 * LATTICE + x1];
  const c = lattice[y1 * LATTICE + x0], d = lattice[y1 * LATTICE + x1];
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// The two parts of the cloud's fractal noise at a pixel, both 0..1: `n`, all four octaves (shape and shading), and
// `high`, the two fine octaves alone (grain inside the billows). Each octave is rotated by its own angle, which hides
// the lattice's horizontal and vertical grain, and samples further down the lattice as time goes on (y + t * speed),
// so its features move up the screen; the finer octaves move faster and sideways too, which reads as turbulence
// inside a rising cloud. The offsets (17.3, 31.7, ...) only decorrelate the octaves.
const OCTAVES = [
  { scale: 1 / 60, cos: Math.cos(0.4), sin: Math.sin(0.4), vx: 0.10, vy: 0.28, ox: 0, oy: 0, amp: 0.5 },
  { scale: 1 / 30, cos: Math.cos(1.3), sin: Math.sin(1.3), vx: -0.22, vy: 0.55, ox: 17.3, oy: 31.7, amp: 0.25 },
  { scale: 1 / 15, cos: Math.cos(2.1), sin: Math.sin(2.1), vx: 0.45, vy: 1.1, ox: 53.1, oy: 7.9, amp: 0.125 },
  { scale: 1 / 7.5, cos: Math.cos(2.9), sin: Math.sin(2.9), vx: -0.9, vy: 2.0, ox: 91.7, oy: 63.3, amp: 0.0625 },
] as const;
function cloudNoise(lattice: Float32Array, x: number, y: number, t: number): [number, number] {
  let all = 0, fine = 0;
  for (let o = 0; o < OCTAVES.length; o++) {
    const q = OCTAVES[o];
    const u = (x * q.cos - y * q.sin) * q.scale + q.ox + t * q.vx;
    const v = (x * q.sin + y * q.cos) * q.scale + q.oy + t * q.vy;
    const value = valueNoise(lattice, u, v) * q.amp;
    all += value;
    if (o >= 2) fine += value;
  }
  return [all / 0.9375, fine / 0.1875];
}
// Bilinear read of a grid at cell k (row width w) with fractions fx, fy in 0..1.
function lerp2(grid: Float32Array, k: number, w: number, fx: number, fy: number): number {
  const a = grid[k], b = grid[k + 1], c = grid[k + w], d = grid[k + w + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// How bright each G2 level looks, 0..1, measured from the simulator's glasses captures (2026-12-16: levels 1-8 show as
// green 96, 131, 157, 179, 197, 214, 230, 244 of 255; 9 and up as 255). PERCEIVED_LEVEL is the level for each entry; the
// last entry uses level 15 so the top stays at full brightness on a display that does separate 9..15.
const PERCEIVED = [0, 96 / 255, 131 / 255, 157 / 255, 179 / 255, 197 / 255, 214 / 255, 230 / 255, 244 / 255, 1] as const;
const PERCEIVED_LEVEL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 15] as const;

const smooth = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// The explosion's own timeline in seconds (0 .. 10), shared with the sound (power-level-explosion-sound.ts) so the hiss
// comes in as the cloud breaks up.
export const EXPLOSION_DISSIPATE_FROM = POWER_EXPLOSION_HISS_FROM; // the cloud thins and sheds particles; the hiss comes in
export const EXPLOSION_FADED_AT = 9.7;       // nothing left on screen

// One explosion frame at `ms` (0 .. POWER_EXPLOSION_MS), full screen, 576 x 288, cut into the four 'full' tiles.
// A glow blooms from the centre -> a hot, boiling fireball swells and rises -> it cools into a turbulent cloud ->
// the cloud thins, breaks into drifting particles and dims to black.
export function renderExplosionFrame(scene: ExplosionScene, ms: number): number[][] {
  return slice(renderExplosionGray(scene, ms), TAKEOVER_TILES.full, 0);
}

// The same frame as one 576 x 288 grey picture (0..255 per pixel, before it is cut into glasses tiles): the phone draws it
// full screen (phone-extras.ts explosion, 2026-12-18).
export function renderExplosionGray(scene: ExplosionScene, ms: number): Gray {
  const g = gray(SCREEN_W, SCREEN_H);
  const W = SCREEN_W, H = SCREEN_H;
  const t = Math.max(0, Math.min(POWER_EXPLOSION_MS, ms)) / 1000;
  const field = new Float32Array(W * H); // brightness 0..255 before the dither, summed (light adds up)
  const ox = W / 2, oy = H / 2 + 16;     // the blast point, below the middle so the cloud has room to rise

  // 1. Bloom: a Gaussian glow from the blast point whose radius races out while its brightness falls, so the screen
  // lights from the centre outward and fades, with no flat white rectangle. The core stays at full brightness for
  // the first 0.25 s; on the G2 (about 0.6 s per full-screen pass) the first pass shows the core, the second the wide
  // dim glow around the young fireball.
  const bloom = t < 0.25 ? 1 : Math.exp(-(t - 0.25) / 0.35);
  if (bloom > 0.02) {
    const reach = 46 + 520 * t;
    const k = 1 / (reach * reach);
    for (let y = 0; y < H; y++) {
      const dy = y + 0.5 - oy;
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - ox;
        field[y * W + x] += 280 * bloom * Math.exp(-(dx * dx + dy * dy * 2.2) * k);
      }
    }
  }

  // 2. Shock ring: one faint, soft ring that the noise breaks into arcs, off the screen within a second.
  if (t > 0.05 && t < 1.0) {
    const r = 30 + 360 * (t - 0.05);
    const level = 55 * (1 - smooth(0.4, 1.0, t));
    const x0 = Math.max(0, Math.floor(ox - r - 12)), x1 = Math.min(W - 1, Math.ceil(ox + r + 12));
    const y0 = Math.max(0, Math.floor(oy - r * 0.8 - 12)), y1 = Math.min(H - 1, Math.ceil(oy + r * 0.8 + 12));
    for (let y = y0; y <= y1; y++) {
      const dy = (y + 0.5 - oy) / 0.8;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - ox;
        const off = (Math.sqrt(dx * dx + dy * dy) - r) / 7;
        if (off > 3 || off < -3) continue;
        const broken = smooth(0.25, 0.75, valueNoise(scene.lattice, x / 22 + 40, y / 22 + 40));
        field[y * W + x] += level * Math.exp(-off * off) * broken;
      }
    }
  }

  // 3. The cloud. Its size eases out from a small fireball; it rises and keeps spreading slowly. `bite` is how far the
  // noise cuts into the round falloff: little at first (a glowing ball), a lot once it billows. `erode` eats it away
  // from the thin parts inward while it dissipates. `heat` is the white-hot core, cooling to an even, dimmer cloud.
  const grow = 1 - Math.exp(-t / 0.65);
  const R = 16 + 88 * grow + 4 * t;
  const cx = ox, cy = oy - (10 * grow + 4.5 * t);
  const sx = 1 / (R * 1.35), sy = 1 / (R * 0.92);
  const bite = 0.2 + 0.55 * smooth(0, 1.6, t);
  const erode = 1.05 * smooth(EXPLOSION_DISSIPATE_FROM, EXPLOSION_FADED_AT - 0.4, t);
  const heat = Math.exp(-t / 1.4);
  const fade = 1 - smooth(EXPLOSION_DISSIPATE_FROM + 1.5, EXPLOSION_FADED_AT, t);
  const smokeLevel = (165 + 90 * heat) * fade;
  const reachD = 1 + bite; // no pixel beyond this (cloud units) can be inside
  const bx0 = Math.max(0, Math.floor(cx - reachD / sx)), bx1 = Math.min(W - 1, Math.ceil(cx + reachD / sx));
  const by0 = Math.max(0, Math.floor(cy - reachD / sy)), by1 = Math.min(H - 1, Math.ceil(cy + reachD / sy));
  if (smokeLevel > 2 && bx1 >= bx0 && by1 >= by0) {
    // The noise is computed on a 2-pixel grid over the cloud's box and interpolated (bilinear) between grid points: a
    // quarter of the noise work, with no visible cost, because the finest octave's cells are 8 pixels wide.
    const gw = ((bx1 - bx0) >> 1) + 2, gh = ((by1 - by0) >> 1) + 2;
    const gridN = new Float32Array(gw * gh), gridHigh = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        const [n, high] = cloudNoise(scene.lattice, bx0 + i * 2, by0 + j * 2, t);
        gridN[j * gw + i] = n; gridHigh[j * gw + i] = high;
      }
    }
    for (let y = by0; y <= by1; y++) {
      const dy = (y + 0.5 - cy) * sy;
      const gj = (y - by0) >> 1, fy = ((y - by0) & 1) * 0.5;
      for (let x = bx0; x <= bx1; x++) {
        const dx = (x + 0.5 - cx) * sx;
        // The lower half is a little flatter and the top more domed, as a rising cloud is.
        const d = Math.sqrt(dx * dx + (dy > 0 ? dy * 1.25 : dy) ** 2);
        if (d > reachD) continue;
        const gi = (x - bx0) >> 1, fx = ((x - bx0) & 1) * 0.5;
        const k = gj * gw + gi;
        const n = lerp2(gridN, k, gw, fx, fy), high = lerp2(gridHigh, k, gw, fx, fy);
        const s = 1 - d + bite * (2 * n - 1) - erode;
        if (s <= 0) continue;
        // Density rises softly over the outer band of the cloud: the dither below turns that band into specks.
        const density = smooth(0, 0.42, s);
        // Shading: billows (the noise) are much brighter than the gaps between them, and the fine octaves add grain
        // inside the billows; the core is white-hot early on.
        const lit = Math.max(0.08, Math.min(1.5, 0.1 + 2.4 * (n - 0.3) + 1.1 * (high - 0.5)));
        const core = heat * Math.max(0, 1 - d / 0.8) ** 1.6;
        field[y * W + x] += density * (smokeLevel * lit + 300 * core);
      }
    }
  }

  // 4. Sparks: a few dim points thrown out in the first two seconds, slowing and falling a little.
  for (const sp of scene.sparks) {
    if (t <= 0.05 || t - 0.05 > sp.life) continue;
    const age = t - 0.05;
    const travel = sp.speed * (1 - Math.exp(-age * 1.6)) / 1.6;
    const x = ox + Math.cos(sp.angle) * travel, y = oy + Math.sin(sp.angle) * travel * 0.8 + 18 * age * age;
    const v = sp.level * (1 - age / sp.life);
    const xi = x | 0, yi = y | 0;
    if (xi >= 0 && yi >= 0 && xi < W && yi < H) field[yi * W + xi] += v;
  }

  // 5. Motes: particles shed by the cloud as it thins, drifting up and swaying, each glowing and dimming over its life.
  for (const m of scene.motes) {
    const age = t - m.born;
    if (age < 0 || age > m.life) continue;
    const x = cx + m.ux / sx + m.sway * Math.sin(m.phase + age * 1.7);
    const y = cy + m.uy / sy - m.rise * age;
    const v = m.level * Math.sin(Math.PI * age / m.life) * (1 - smooth(EXPLOSION_FADED_AT - 1.2, EXPLOSION_FADED_AT, t));
    const xi = x | 0, yi = y | 0;
    if (xi >= 0 && yi >= 0 && xi < W && yi < H) field[yi * W + xi] += v;
    // The brighter motes are two pixels wide, so they read as particles rather than as the dither's specks.
    if (m.level > 140 && xi + 1 >= 0 && yi >= 0 && xi + 1 < W && yi < H) field[yi * W + xi + 1] += v;
  }

  // 6. Dither to the G2 levels by PERCEIVED brightness. The display does not show the 16 levels evenly: in the
  // simulator captures (2026-12-16) level 1 shows at about 38% of full green, level 4 at 70%, and every level from 9
  // up at 100% (PERCEIVED below; real G2 glasses are assumed to be similar). So a soft falloff cannot come from gray
  // steps, which all look bright; it comes from how many pixels are lit. Each pixel's wanted brightness (0..1, after a
  // soft shoulder so added light never clips into a flat plateau) is placed between the two levels around it and
  // rounded up or down at random in proportion; below level 1 the pixel is off or at level 1, on with probability
  // brightness / 0.38. Faint parts of the cloud become sparse, dim specks: the particle edge Eugene asked for, rather
  // than a hard-edged fill. The random draws come from (seed, frame time), so a time draws one frame.
  const rand = seededRandom(scene.seed * 7919 + Math.round(ms));
  const top = PERCEIVED.length - 1;
  for (let i = 0; i < field.length; i++) {
    const raw = field[i];
    if (raw < 1) continue;
    const p = 1.06 * (1 - Math.exp(-raw / 230));
    if (p >= 1) { g.px[i] = 255; continue; }
    let k = 0;
    while (k < top && PERCEIVED[k + 1] <= p) k++;
    const frac = (p - PERCEIVED[k]) / (PERCEIVED[k + 1] - PERCEIVED[k]);
    g.px[i] = (rand() < frac ? PERCEIVED_LEVEL[k + 1] : PERCEIVED_LEVEL[k]) * 17;
  }
  return g;
}

// ---- Sequence -------------------------------------------------------------------------------------------------------

export type PowerExplosionPhase = 'buildup' | 'explosion';
export type PowerExplosionEnd = 'done' | 'cancelled' | 'failed';

// The sequence as offsets from its start. With the HUD's own build-up (ownBuildup false) the build-up here is the
// nominal 10 s; the explosion really starts when the HUD animator reports its end (explode()).
export function powerExplosionTimeline(ownBuildup = true) {
  const phases: { phase: PowerExplosionPhase; start: number; end: number }[] = [];
  let at = 0;
  phases.push({ phase: 'buildup', start: at, end: at += POWER_BUILDUP_MS });
  phases.push({ phase: 'explosion', start: at, end: at += POWER_EXPLOSION_MS });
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
  // The build-up frame index on screen (0 .. POWER_LEVEL_TOTAL_FRAMES - 1), for the build-up sound: called when the
  // frame's first tile write is acknowledged, so the sound follows what the glasses show, not the nominal clock.
  buildupFrame?(index: number): void;
  // The first frame of a phase is on the glasses (its first tile write acknowledged, or POWER_FIRST_FRAME_GRACE_MS
  // passed without one). For 'explosion' this starts the boom; the explosion's 10 s are counted from this moment, so
  // the cloud, the cross-fade into hiss and the end stay in step with the sound however slowly the glasses write.
  shown?(phase: PowerExplosionPhase): void;
  // Stop the HUD's own build-up (animator and sound) when cancelled before the explosion.
  cancelExternal?(): void;
  log?(line: string): void;
};

export function createPowerExplosion(deps: PowerExplosionDeps) {
  type Run = { own: boolean; ended: boolean; phase: PowerExplosionPhase; covered: boolean; explode: () => void;
    exploded: Promise<void>; done: Promise<PowerExplosionEnd>; finish: (end: PowerExplosionEnd, restore: boolean) => Promise<void> };
  let run: Run | undefined;

  // Write frames of one phase until `duration` has passed. Each pass renders the frame for the current time and writes
  // the tiles that changed. `onShown(ms)` reports, once a pass, the time of the frame the glasses now show (after the
  // pass's first acknowledged write, or at once when nothing changed). With `fromFirstShown` the phase's clock starts
  // when its first frame is shown, not when the first write was sent (see deps.shown).
  async function pump(own: Run, layout: TakeoverLayout, duration: number, render: (ms: number) => number[][],
    opts: { onShown?: (ms: number) => void; fromFirstShown?: PowerExplosionPhase } = {}) {
    let start = deps.now();
    const sent: (number[] | undefined)[] = [];
    let first = 0, passes = 0, writes = 0;
    let firstShown = false;
    const markFirstShown = () => {
      if (firstShown || own.ended || !opts.fromFirstShown) return;
      firstShown = true;
      start = deps.now();
      deps.shown?.(opts.fromFirstShown);
    };
    if (opts.fromFirstShown) void deps.sleep(POWER_FIRST_FRAME_GRACE_MS).then(markFirstShown);
    while (!own.ended) {
      const passStart = deps.now();
      const elapsed = passStart - start;
      if (elapsed >= duration) break;
      const tiles = render(elapsed);
      // Coalesce: only tiles that changed since their last accepted write; start each pass at the next tile so no
      // tile waits behind the others for long when every tile changes.
      let reported = false;
      for (let k = 0; k < tiles.length && !own.ended; k++) {
        const i = (first + k) % tiles.length;
        const prev = sent[i];
        if (prev && sameTile(prev, tiles[i])) continue;
        // Time is up: do not start another tile of this pass (with slow writes a full pass is 1-3 s, which would
        // hold the faded screen and silence that long after the sound has ended).
        if (k > 0 && deps.now() - start >= duration) break;
        let ok = false;
        try { ok = await deps.write(layout, i, tiles[i]); } catch (error) { deps.log?.(`Power explosion write: ${(error as Error).message}`); }
        writes++;
        if (ok) {
          sent[i] = tiles[i];
          if (!reported && !own.ended) { reported = true; markFirstShown(); opts.onShown?.(elapsed); }
        }
      }
      if (!reported && !own.ended && tiles.every((tile, i) => sent[i] && sameTile(sent[i]!, tile))) opts.onShown?.(elapsed);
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
        const indexAt = (ms: number) => Math.min(timeline.length - 1, Math.floor(ms / POWER_BUILDUP_FRAME_MS));
        let shown = -1;
        await pump(own, 'band', POWER_BUILDUP_MS, ms => renderBuildupFrame(timeline[indexAt(ms)]), {
          onShown: ms => { const index = indexAt(ms); if (index > shown) { shown = index; deps.buildupFrame?.(index); } },
        });
        // The build-up's last frame is OVERLOAD at 200,000,000: report it even when the pump ended before reaching it,
        // so the sound has entered its held lock tone (it holds until the explosion's first frame is shown).
        if (!own.ended && shown < timeline.length - 1) deps.buildupFrame?.(timeline.length - 1);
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
      // The explosion ends with the cloud faded to black; the page underneath comes straight back (no static screen).
      await pump(own, 'full', POWER_EXPLOSION_MS, ms => renderExplosionFrame(scene, ms), { fromFirstShown: 'explosion' });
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
