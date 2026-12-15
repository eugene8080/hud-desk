// 3D Frosted Iris mark for Vector Ledger's bottom-left Jarvis home (2026-12-14).
//
// Option 1 geometry: a 6-blade hexagonal optical aperture lens (outer hexagonal bezel,
// six tangential diaphragm blades, proud 3D domed inner aperture ring, and settled optical
// pupil) drawn in Vector Ledger's crisp 1 px line language.
//
// Symmetry & frame rate: a 6-blade hexagon has 60-degree rotational symmetry, so per-frame
// rotation steps MUST stay well under 30 degrees (Nyquist limit) at ~6.7-6.9 fps (~145 ms/frame
// on physical G2 for a 288x144 quadrant):
//   - Idle listening: 10 deg/frame (36 frames / ~5.2 s per full revolution)
//   - Wake / active live: 18 deg/frame (20 frames / ~2.9 s per full revolution)
//   - Settled (command landed): 0 deg tilt, locked concentric aperture + center pupil
// A gentle 3D tilt + precession breaks the 60-degree visual symmetry and gives depth parallax
// between the outer bezel (z = 0) and the proud inner optical ring (z > 0).
import type { HudJarvisMode } from './jarvis-panel';
import type { HudContext } from '../hud-pure.mjs';

export const FROSTED_IRIS_IDLE_STEP_DEG = 10;
export const FROSTED_IRIS_ACTIVE_STEP_DEG = 18;
export const FROSTED_IRIS_FOLLOWUP_STEP_DEG = 10;
export const FROSTED_IRIS_RADIUS = 8.8; // ~18-19 px diameter (within 14-20 px target)
export const FROSTED_IRIS_BOX_W = 20;
export const FROSTED_IRIS_TEXT_GAP = 5;

export type FrostedIrisPalette = {
  label: number;
  body: number;
  rule: number;
  mark: number;
};

export type FrostedIrisPose = {
  readonly spinDeg: number;
  readonly stepDeg: number;
  readonly tiltDeg: number;
  readonly precessionDeg: number;
  readonly innerRatio: number;
  readonly bladeTwistDeg: number;
  readonly pupil: 'none' | 'dot' | 'lock';
};

export type FrostedIrisClip = {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
};

// Pure pose function so unit tests can assert rotation step (< 30 deg), faster active spin,
// 3D tilt/precession, and calm settled lock on command landing.
export function frostedIrisPose(
  mode: HudJarvisMode,
  frame = 0,
  progress?: number,
): FrostedIrisPose {
  const f = Math.max(0, Number.isFinite(frame) ? frame : 0);
  if (mode === 'final') {
    return {
      spinDeg: 0,
      stepDeg: 0,
      tiltDeg: 0,
      precessionDeg: 0,
      innerRatio: 0.46,
      bladeTwistDeg: 42,
      pupil: 'lock',
    };
  }
  const p = progress === undefined ? (mode === 'listening' ? 0 : 1) : Math.max(0, Math.min(1, progress));
  if (mode === 'listening' && p <= 0.01) {
    const spinDeg = (f * FROSTED_IRIS_IDLE_STEP_DEG) % 360;
    return {
      spinDeg,
      stepDeg: FROSTED_IRIS_IDLE_STEP_DEG,
      tiltDeg: 20,
      precessionDeg: (f * FROSTED_IRIS_IDLE_STEP_DEG * 0.5) % 360,
      innerRatio: 0.45,
      bladeTwistDeg: 48,
      pupil: 'none',
    };
  }
  if (mode === 'followup') {
    const spinDeg = (f * FROSTED_IRIS_FOLLOWUP_STEP_DEG) % 360;
    return {
      spinDeg,
      stepDeg: FROSTED_IRIS_FOLLOWUP_STEP_DEG,
      tiltDeg: 18,
      precessionDeg: (f * FROSTED_IRIS_FOLLOWUP_STEP_DEG * 0.5) % 360,
      innerRatio: 0.48,
      bladeTwistDeg: 48,
      pupil: 'dot',
    };
  }
  // Wake opening (0 < p < 1) or active live listening: faster spin + wider optical aperture.
  const spinDeg = (f * FROSTED_IRIS_ACTIVE_STEP_DEG) % 360;
  const breath = Math.sin((f * Math.PI) / 4) * 0.03;
  const innerRatio = 0.45 + 0.10 * p + (p >= 0.95 ? breath : 0);
  return {
    spinDeg,
    stepDeg: FROSTED_IRIS_ACTIVE_STEP_DEG,
    tiltDeg: 24,
    precessionDeg: (f * FROSTED_IRIS_ACTIVE_STEP_DEG * 0.45) % 360,
    innerRatio,
    bladeTwistDeg: 52,
    pupil: p >= 0.7 ? 'dot' : 'none',
  };
}

// Animated standby dot count: 1..3 ('.' to '...'), advancing every 2 iris frames (~290 ms)
// when spinning, or steady 3 dots ('...') when idle animation is off.
export function frostedIrisListeningDots(frame = 0, animated = true): number {
  if (!animated) return 3;
  const f = Math.max(0, Math.floor(Number.isFinite(frame) ? frame : 0));
  return (Math.floor(f / 2) % 3) + 1;
}

type Vec3 = [number, number, number];
type Projected = { x: number; y: number; z: number };
type Segment = { a: Projected; b: Projected; zMid: number; kind: 'outer' | 'blade' | 'inner' };

function projectPoint(
  pt: Vec3,
  cx: number,
  cy: number,
  spinRad: number,
  tiltRad: number,
  precRad: number,
): Projected {
  // 1. Spin around local optical axis Z
  const cs = Math.cos(spinRad), sn = Math.sin(spinRad);
  const x1 = pt[0] * cs - pt[1] * sn;
  const y1 = pt[0] * sn + pt[1] * cs;
  const z1 = pt[2];

  // 2. Tilt by tiltRad around a precessing axis in the XY plane
  let x3 = x1, y3 = y1, z3 = z1;
  if (tiltRad !== 0) {
    const cp = Math.cos(precRad), sp = Math.sin(precRad);
    const rx = x1 * cp + y1 * sp;
    const ry = -x1 * sp + y1 * cp;
    const ct = Math.cos(tiltRad), st = Math.sin(tiltRad);
    const ty = ry * ct - z1 * st;
    const tz = ry * st + z1 * ct;
    x3 = rx * cp - ty * sp;
    y3 = rx * sp + ty * cp;
    z3 = tz;
  }

  // 3. Mild perspective projection for true 3D foreshortening
  const d = 40;
  const scale = d / (d - z3);
  return { x: cx + x3 * scale, y: cy + y3 * scale, z: z3 };
}

function bresenhamLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  plot: (x: number, y: number) => void,
): void {
  let ix0 = Math.round(x0), iy0 = Math.round(y0);
  const ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    plot(ix0, iy0);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) { err -= dy; ix0 += sx; }
    if (e2 < dx) { err += dx; iy0 += sy; }
  }
}

// Rasterize the 3D Frosted Iris onto a pixel callback (x, y, level) — shared by real 2D Canvas
// (via crisp integer fillRect) and the headless Surface software fallback.
export function rasterizeFrostedIris(
  cx: number,
  cy: number,
  radius: number,
  pose: FrostedIrisPose,
  palette: FrostedIrisPalette,
  crisp: boolean,
  clip: FrostedIrisClip,
  plot: (x: number, y: number, level: number) => void,
): void {
  const spinRad = (pose.spinDeg * Math.PI) / 180;
  const tiltRad = (pose.tiltDeg * Math.PI) / 180;
  const precRad = (pose.precessionDeg * Math.PI) / 180;
  const rOut = radius;
  const rIn = radius * pose.innerRatio;
  const zDome = pose.tiltDeg > 0 ? radius * 0.22 : 0;
  const twistRad = (pose.bladeTwistDeg * Math.PI) / 180;

  const outer: Projected[] = [];
  const inner: Projected[] = [];
  for (let i = 0; i < 6; i++) {
    const aOut = (i * Math.PI) / 3;
    const aIn = aOut + twistRad;
    outer.push(projectPoint([Math.cos(aOut) * rOut, Math.sin(aOut) * rOut, 0], cx, cy, spinRad, tiltRad, precRad));
    inner.push(projectPoint([Math.cos(aIn) * rIn, Math.sin(aIn) * rIn, zDome], cx, cy, spinRad, tiltRad, precRad));
  }

  const segments: Segment[] = [];
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    // Outer hexagonal bezel
    segments.push({
      a: outer[i],
      b: outer[next],
      zMid: (outer[i].z + outer[next].z) * 0.5,
      kind: 'outer',
    });
    // Tangential aperture blade from outer vertex to inner vertex
    // In crisp/Night mode (uniform 1-bit L2), pull each blade endpoint slightly inward so
    // clean black negative space separates every blade from the bezel and inner ring.
    if (crisp) {
      const ax = outer[i].x + (inner[i].x - outer[i].x) * 0.24;
      const ay = outer[i].y + (inner[i].y - outer[i].y) * 0.24;
      const bx = outer[i].x + (inner[i].x - outer[i].x) * 0.84;
      const by = outer[i].y + (inner[i].y - outer[i].y) * 0.84;
      segments.push({
        a: { x: ax, y: ay, z: outer[i].z },
        b: { x: bx, y: by, z: inner[i].z },
        zMid: (outer[i].z + inner[i].z) * 0.5,
        kind: 'blade',
      });
    } else {
      segments.push({
        a: outer[i],
        b: inner[i],
        zMid: (outer[i].z + inner[i].z) * 0.5,
        kind: 'blade',
      });
    }
    // Inner domed optical aperture hexagon
    segments.push({
      a: inner[i],
      b: inner[next],
      zMid: (inner[i].z + inner[next].z) * 0.5,
      kind: 'inner',
    });
  }

  // Painter's order: draw deeper segments first so front optical rim always wins on overlap.
  segments.sort((u, v) => u.zMid - v.zMid);

  const safePlot = (x: number, y: number, level: number) => {
    if (x < clip.x0 || x >= clip.x1 || y < clip.y0 || y >= clip.y1) return;
    plot(x, y, level);
  };

  for (const seg of segments) {
    let level: number;
    if (crisp) {
      // Uniform bright mask level -> crispHudContext turns it to solid L2 at Dim-14 with 0 L1 pixels.
      level = palette.label;
    } else if (seg.kind === 'blade') {
      level = seg.zMid >= 0.8 ? palette.body : palette.rule;
    } else if (seg.kind === 'inner') {
      level = seg.zMid >= 1.2 ? palette.label : palette.mark;
    } else {
      // Outer hexagonal bezel: depth-shaded for 3D smoked-glass feel (strictly <= palette.label, >= palette.rule)
      level = seg.zMid >= 1.2 ? palette.label : seg.zMid >= -1.0 ? palette.mark : palette.rule;
    }
    bresenhamLine(seg.a.x, seg.a.y, seg.b.x, seg.b.y, (x, y) => safePlot(x, y, level));
  }

  // Crisp 3D optical center pupil (settled lock = 2x2 solid core; active live = 1x1 center glint)
  const center = projectPoint([0, 0, zDome], cx, cy, spinRad, tiltRad, precRad);
  const px = Math.round(center.x);
  const py = Math.round(center.y);
  if (pose.pupil === 'lock') {
    safePlot(px, py, palette.label);
    safePlot(px - 1, py, palette.label);
    safePlot(px, py - 1, palette.label);
    safePlot(px - 1, py - 1, palette.label);
  } else if (pose.pupil === 'dot') {
    safePlot(px, py, palette.label);
  }
}

export function drawFrostedIris(
  ctx: Pick<HudContext, 'fillStyle' | 'fillRect'>,
  cx: number,
  cy: number,
  radius: number,
  pose: FrostedIrisPose,
  palette: FrostedIrisPalette,
  ink: (n: number) => string,
  crisp: boolean,
  clip: FrostedIrisClip,
): void {
  // Batch pixels by level into a small flat grid so each pixel is written once (frontmost wins).
  const w = Math.max(0, clip.x1 - clip.x0);
  const h = Math.max(0, clip.y1 - clip.y0);
  if (!w || !h) return;
  const grid = new Uint8Array(w * h);
  rasterizeFrostedIris(cx, cy, radius, pose, palette, crisp, clip, (x, y, level) => {
    grid[(y - clip.y0) * w + (x - clip.x0)] = level;
  });
  let lastLevel = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const lv = grid[row + x];
      if (!lv) continue;
      let run = x + 1;
      while (run < w && grid[row + run] === lv) run++;
      if (lv !== lastLevel) {
        ctx.fillStyle = ink(lv);
        lastLevel = lv;
      }
      ctx.fillRect(clip.x0 + x, clip.y0 + y, run - x, 1);
      x = run - 1;
    }
  }
}
