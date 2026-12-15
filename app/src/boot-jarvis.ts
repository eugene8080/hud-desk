// Jarvis opening animation when HUD Desk starts on the G2 glasses (2026-12-14).
//
// Keeps the SDK's CreateStartUpPageContainer bootstrap page strictly unchanged (2 native
// text containers). Once accepted, optionally rebuilds once into a 3-container boot screen
// (one 144x96 image box <= 192x96 for ~8 fps / ~120-125 ms per write on physical G2, placed
// left of the native heading + connecting line) and runs a ~14-frame (~1.75 s) original
// Jarvis emergence animation while the app connects, with one SDK image write in flight.
//
// Three original AI / futurism animations (zero OcuClaw octahedron/orbit reuse), all
// resolving seamlessly into HUD Desk's 6-blade hexagonal Frosted Iris language:
//   - 'wireframe' (default): Wireframe Resolve (Hex-Prism Genesis) — 3D hexagonal prism
//     plots edge-by-edge with a vector cursor, tumbles with helical blade shear, and
//     depth-collapses directly into the 3D Frosted Iris.
//   - 'aperture': Aperture Assembly (Optical Forge) — core ignition, 6 shutter vanes
//     gliding radially pair-by-pair into the bezel, shutter dilation + 3D tilt wake.
//   - 'signal': Signal Fold (Harmonic Collapse) — 128 px AI voice carrier waveform
//     curling smoothly into a closed 6-lobe harmonic ring, scan convergence -> Frosted Iris.
import { INK_MAX, inkByte, scaleGlassPixel } from './fine-text';
import { HUD_CRISP_START, hudMaskInk } from './hud-home/hud-crisp';
import { FROSTED_IRIS_IDLE_STEP_DEG } from './hud-home/styles/frosted-iris';
import type { PageLike } from './page-limits';

export const BOOT_ANIM_KEY = 'boot-anim';
export const bootAnimEnabled = (saved: string | null | undefined): boolean => saved !== 'off';

export const BOOT_ANIM_STYLES = ['wireframe', 'aperture', 'signal'] as const;
export type BootAnimStyle = typeof BOOT_ANIM_STYLES[number];
export const DEFAULT_BOOT_ANIM_STYLE: BootAnimStyle = 'wireframe';

// <= 192x96 image box (~120-125 ms / ~8 fps measured on physical G2, docs/g2-animation.md).
export const BOOT_IMAGE_W = 144;
export const BOOT_IMAGE_H = 96;
export const BOOT_IMAGE_BYTES = BOOT_IMAGE_W * BOOT_IMAGE_H;
export const BOOT_FRAME_MS = 125;
export const BOOT_VISIBLE_MS = 1200;
export const BOOT_HANDOFF_MS = 1350;
export const BOOT_OPENING_FRAMES = 14;
export const BOOT_MAX_FRAMES = 64;

// Centered horizontal lockup on the 576x288 G2 canvas:
//   [boot-jarvis 144x96 at (96, 96)]  16px gap  [HUD Desk + Connecting text at (252, 112..184)]
// Zero container overlap; 308 px text width fits all 9 languages on one clean line.
export const BOOT_HEAD = {
  containerID: 1,
  containerName: 'head',
  xPosition: 252,
  yPosition: 112,
  width: 308,
  height: 32,
} as const;

export const BOOT_BODY = {
  containerID: 2,
  containerName: 'body',
  xPosition: 252,
  yPosition: 148,
  width: 308,
  height: 36,
} as const;

export const BOOT_IMAGE = {
  containerID: 3,
  containerName: 'boot-jarvis',
  xPosition: 96,
  yPosition: 96,
  width: BOOT_IMAGE_W,
  height: BOOT_IMAGE_H,
} as const;

export function bootAnimationPageSpec(heading: string, status: string): PageLike {
  return {
    containerTotalNum: 3,
    textObject: [
      { ...BOOT_HEAD, content: heading, isEventCapture: 0, paddingLength: 0, zOrderIndex: 1 },
      { ...BOOT_BODY, content: status, isEventCapture: 1, paddingLength: 0, zOrderIndex: 2 },
    ],
    imageObject: [
      { ...BOOT_IMAGE, zOrderIndex: 0 },
    ],
  };
}

// ---- Pure 1 px integer optical rasterizer (zero canvas dependency) ---------------------------
const CX = BOOT_IMAGE_W / 2; // 72
const CY = BOOT_IMAGE_H / 2; // 48
const HERO_R = 28; // 56 px diameter Frosted Iris inside 144x96 viewport
const PROJ_DIST = 125;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOutCubic = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const easeInOutCubic = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
};

type Vec3 = [number, number, number];
type Projected = { x: number; y: number; z: number };
type Seg = { a: Projected; b: Projected; zMid: number; kind: 'outer' | 'blade' | 'inner' };

function project3D(
  pt: Vec3,
  cx: number,
  cy: number,
  spinRad: number,
  tiltRad: number,
  precRad: number,
): Projected {
  const cs = Math.cos(spinRad), sn = Math.sin(spinRad);
  const x1 = pt[0] * cs - pt[1] * sn;
  const y1 = pt[0] * sn + pt[1] * cs;
  const z1 = pt[2];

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
  const scale = PROJ_DIST / Math.max(20, PROJ_DIST - z3);
  return { x: cx + x3 * scale, y: cy + y3 * scale, z: z3 };
}

function plotPx(grid: Uint8Array, x: number, y: number, level: number, maxWrite = false): void {
  const ix = Math.round(x), iy = Math.round(y);
  if (ix < 0 || ix >= BOOT_IMAGE_W || iy < 0 || iy >= BOOT_IMAGE_H || level <= 0) return;
  const idx = iy * BOOT_IMAGE_W + ix;
  grid[idx] = maxWrite ? Math.max(grid[idx], level) : level;
}

function drawLine(
  grid: Uint8Array,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  level: number,
  maxWrite = false,
): void {
  let ix0 = Math.round(x0), iy0 = Math.round(y0);
  const ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    plotPx(grid, ix0, iy0, level, maxWrite);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) { err -= dy; ix0 += sx; }
    if (e2 < dx) { err += dx; iy0 += sy; }
  }
}

function drawDot2x2(grid: Uint8Array, x: number, y: number, level: number): void {
  const px = Math.round(x), py = Math.round(y);
  plotPx(grid, px, py, level);
  plotPx(grid, px - 1, py, level);
  plotPx(grid, px, py - 1, level);
  plotPx(grid, px - 1, py - 1, level);
}

function drawCross(grid: Uint8Array, x: number, y: number, arm: number, gap: number, level: number): void {
  const px = Math.round(x), py = Math.round(y);
  drawLine(grid, px - gap - arm, py, px - gap, py, level);
  drawLine(grid, px + gap, py, px + gap + arm, py, level);
  drawLine(grid, px, py - gap - arm, px, py - gap, level);
  drawLine(grid, px, py + gap, px, py + gap + arm, level);
}

function drawHexRing(
  grid: Uint8Array,
  r: number,
  spinRad: number,
  tiltRad: number,
  precRad: number,
  z: number,
  level: number,
  dashed = false,
): void {
  const pts: Projected[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    pts.push(project3D([Math.cos(a) * r, Math.sin(a) * r, z], CX, CY, spinRad, tiltRad, precRad));
  }
  for (let i = 0; i < 6; i++) {
    const a = pts[i], b = pts[(i + 1) % 6];
    if (dashed) {
      drawLine(grid, lerp(a.x, b.x, 0.2), lerp(a.y, b.y, 0.2), lerp(a.x, b.x, 0.8), lerp(a.y, b.y, 0.8), level, true);
    } else {
      drawLine(grid, a.x, a.y, b.x, b.y, level, true);
    }
  }
}

function drawBrackets(grid: Uint8Array, halfW: number, halfH: number, arm: number, level: number): void {
  const x0 = CX - halfW, x1 = CX + halfW;
  const y0 = CY - halfH, y1 = CY + halfH;
  drawLine(grid, x0, y0, x0 + arm, y0, level, true);
  drawLine(grid, x0, y0, x0, y0 + arm, level, true);
  drawLine(grid, x1, y0, x1 - arm, y0, level, true);
  drawLine(grid, x1, y0, x1, y0 + arm, level, true);
  drawLine(grid, x0, y1, x0 + arm, y1, level, true);
  drawLine(grid, x0, y1, x0, y1 - arm, level, true);
  drawLine(grid, x1, y1, x1 - arm, y1, level, true);
  drawLine(grid, x1, y1, x1, y1 - arm, level, true);
}

type HeroIrisOpts = {
  radius?: number;
  spinDeg: number;
  tiltDeg: number;
  precDeg: number;
  innerRatio: number;
  bladeTwistDeg: number;
  zDome: number;
  pupil: 'none' | 'dot' | 'lock';
  bladeMask?: readonly number[];
  outerMask?: readonly number[];
  showInner?: boolean;
  crisp: boolean;
};

function drawHeroFrostedIris(grid: Uint8Array, opts: HeroIrisOpts): void {
  const radius = opts.radius ?? HERO_R;
  const spinRad = (opts.spinDeg * Math.PI) / 180;
  const tiltRad = (opts.tiltDeg * Math.PI) / 180;
  const precRad = (opts.precDeg * Math.PI) / 180;
  const twistRad = (opts.bladeTwistDeg * Math.PI) / 180;
  const rOut = radius;
  const rIn = radius * opts.innerRatio;
  const bladeMask = opts.bladeMask ?? [1, 1, 1, 1, 1, 1];
  const outerMask = opts.outerMask ?? [1, 1, 1, 1, 1, 1];
  const showInner = opts.showInner ?? true;

  const outer: Projected[] = [];
  const inner: Projected[] = [];
  for (let i = 0; i < 6; i++) {
    const aOut = (i * Math.PI) / 3;
    const aIn = aOut + twistRad;
    outer.push(project3D([Math.cos(aOut) * rOut, Math.sin(aOut) * rOut, 0], CX, CY, spinRad, tiltRad, precRad));
    inner.push(project3D([Math.cos(aIn) * rIn, Math.sin(aIn) * rIn, opts.zDome], CX, CY, spinRad, tiltRad, precRad));
  }

  const segs: Seg[] = [];
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    if (outerMask[i] > 0) {
      const t = clamp(outerMask[i], 0, 1);
      const bx = lerp(outer[i].x, outer[next].x, t);
      const by = lerp(outer[i].y, outer[next].y, t);
      const bz = lerp(outer[i].z, outer[next].z, t);
      segs.push({ a: outer[i], b: { x: bx, y: by, z: bz }, zMid: (outer[i].z + bz) * 0.5, kind: 'outer' });
    }
    if (bladeMask[i] > 0) {
      const startFrac = opts.crisp ? 0.14 : 0;
      const endFrac = opts.crisp ? 0.88 : 1;
      segs.push({
        a: { x: lerp(outer[i].x, inner[i].x, startFrac), y: lerp(outer[i].y, inner[i].y, startFrac), z: outer[i].z },
        b: { x: lerp(outer[i].x, inner[i].x, endFrac), y: lerp(outer[i].y, inner[i].y, endFrac), z: inner[i].z },
        zMid: (outer[i].z + inner[i].z) * 0.5,
        kind: 'blade',
      });
    }
    if (showInner) {
      segs.push({ a: inner[i], b: inner[next], zMid: (inner[i].z + inner[next].z) * 0.5, kind: 'inner' });
    }
  }

  segs.sort((u, v) => u.zMid - v.zMid);
  for (const seg of segs) {
    let lv: number;
    if (opts.crisp) {
      lv = INK_MAX;
    } else if (seg.kind === 'blade') {
      lv = seg.zMid >= 2 ? 12 : 8;
    } else if (seg.kind === 'inner') {
      lv = seg.zMid >= 3 ? 15 : 12;
    } else {
      lv = seg.zMid >= 3 ? 15 : seg.zMid >= -3 ? 11 : 7;
    }
    drawLine(grid, seg.a.x, seg.a.y, seg.b.x, seg.b.y, lv);
  }

  if (!opts.crisp && outerMask.every(v => v >= 1)) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const p0 = project3D([Math.cos(a) * (rOut + 2.5), Math.sin(a) * (rOut + 2.5), 0], CX, CY, spinRad, tiltRad, precRad);
      const p1 = project3D([Math.cos(a) * (rOut + 5.0), Math.sin(a) * (rOut + 5.0), 0], CX, CY, spinRad, tiltRad, precRad);
      drawLine(grid, p0.x, p0.y, p1.x, p1.y, 5, true);
    }
  }

  const center = project3D([0, 0, opts.zDome], CX, CY, spinRad, tiltRad, precRad);
  if (opts.pupil === 'lock') drawDot2x2(grid, center.x, center.y, INK_MAX);
  else if (opts.pupil === 'dot') plotPx(grid, center.x, center.y, INK_MAX);
}

// ---- Concept 02 (DEFAULT): Wireframe Resolve (Hex-Prism Genesis) -----------------------------
function renderWireframeResolve(grid: Uint8Array, frame: number, crisp: boolean): void {
  const f = Math.max(0, Math.floor(frame));
  if (f >= 11) {
    // Living resolved 3D Frosted Iris (smooth idle spin cadence matching frosted-iris.ts)
    const k = f - 11;
    drawHeroFrostedIris(grid, {
      spinDeg: 138 + k * FROSTED_IRIS_IDLE_STEP_DEG,
      tiltDeg: 20,
      precDeg: 115 + k * (FROSTED_IRIS_IDLE_STEP_DEG * 0.5),
      innerRatio: 0.46 + Math.sin(k * 0.7) * 0.015,
      bladeTwistDeg: 46,
      zDome: HERO_R * 0.24,
      pupil: 'lock',
      crisp,
    });
    return;
  }

  let edgeCount = 18;
  let spinDeg = 0;
  let tiltDeg = 56;
  let precDeg = 28;
  let zFront = -14;
  let zRear = 14;
  const rFront = HERO_R;
  let rRear = HERO_R;
  let twistDeg = 0;
  let showCursor = false;
  let pupil: 'none' | 'dot' | 'lock' = 'none';

  if (f <= 3) {
    edgeCount = [4, 8, 13, 18][f];
    spinDeg = f * 8;
    tiltDeg = 56;
    precDeg = 28 + f * 5;
    showCursor = f < 3;
    drawBrackets(grid, 44, 34, 6, crisp ? INK_MAX : 6);
    if (!crisp) drawCross(grid, CX, CY, 3, 2, 5);
  } else if (f <= 7) {
    const t = easeInOutCubic((f - 3) / 4);
    spinDeg = 24 + (f - 3) * 18;
    tiltDeg = lerp(56, 36, t);
    precDeg = 43 + (f - 3) * 12;
    zFront = lerp(-14, -7, t);
    zRear = lerp(14, 10, t);
    rRear = lerp(HERO_R, HERO_R * 0.72, t);
    twistDeg = lerp(0, 48, t);
    if (f <= 5) {
      drawBrackets(grid, lerp(44, 36, (f - 3) / 3), lerp(34, 29, (f - 3) / 3), 5, crisp ? INK_MAX : 5);
    }
  } else {
    const t = easeOutCubic((f - 7) / 3);
    spinDeg = 96 + (f - 7) * 14;
    tiltDeg = lerp(36, 20, t);
    precDeg = 91 + (f - 7) * 8;
    zFront = lerp(-7, 0, t);
    zRear = lerp(10, HERO_R * 0.24, t);
    rRear = lerp(HERO_R * 0.72, HERO_R * 0.46, t);
    twistDeg = lerp(48, 46, t);
    pupil = f >= 9 ? 'lock' : 'dot';
  }

  const spinRad = (spinDeg * Math.PI) / 180;
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const precRad = (precDeg * Math.PI) / 180;
  const twistRad = (twistDeg * Math.PI) / 180;

  const front: Projected[] = [];
  const rear: Projected[] = [];
  for (let i = 0; i < 6; i++) {
    const aF = (i * Math.PI) / 3;
    const aR = aF + twistRad;
    front.push(project3D([Math.cos(aF) * rFront, Math.sin(aF) * rFront, zFront], CX, CY, spinRad, tiltRad, precRad));
    rear.push(project3D([Math.cos(aR) * rRear, Math.sin(aR) * rRear, zRear], CX, CY, spinRad, tiltRad, precRad));
  }

  const allEdges: Omit<Seg, 'zMid'>[] = [];
  for (let i = 0; i < 6; i++) allEdges.push({ a: front[i], b: front[(i + 1) % 6], kind: 'outer' });
  for (let i = 0; i < 6; i++) {
    const startFrac = crisp && f >= 8 ? 0.14 : 0;
    const endFrac = crisp && f >= 8 ? 0.88 : 1;
    allEdges.push({
      a: { x: lerp(front[i].x, rear[i].x, startFrac), y: lerp(front[i].y, rear[i].y, startFrac), z: front[i].z },
      b: { x: lerp(front[i].x, rear[i].x, endFrac), y: lerp(front[i].y, rear[i].y, endFrac), z: rear[i].z },
      kind: 'blade',
    });
  }
  for (let i = 0; i < 6; i++) allEdges.push({ a: rear[i], b: rear[(i + 1) % 6], kind: 'inner' });

  const drawn: Seg[] = allEdges.slice(0, edgeCount).map(e => ({ ...e, zMid: (e.a.z + e.b.z) * 0.5 }));
  const lead = drawn[drawn.length - 1];
  drawn.sort((u, v) => u.zMid - v.zMid);

  for (const seg of drawn) {
    let lv: number;
    if (crisp) lv = INK_MAX;
    else if (seg.kind === 'blade') lv = seg.zMid >= 2 ? 12 : 7;
    else if (seg.kind === 'inner') lv = seg.zMid >= 2 ? 15 : 10;
    else lv = seg.zMid >= 2 ? 15 : seg.zMid >= -6 ? 11 : 7;
    drawLine(grid, seg.a.x, seg.a.y, seg.b.x, seg.b.y, lv);
  }

  if (showCursor && lead) {
    drawDot2x2(grid, lead.b.x, lead.b.y, INK_MAX);
    if (!crisp) drawCross(grid, lead.b.x, lead.b.y, 2, 2, 11);
  }

  if (pupil !== 'none') {
    const center = project3D([0, 0, zRear], CX, CY, spinRad, tiltRad, precRad);
    if (pupil === 'lock') drawDot2x2(grid, center.x, center.y, INK_MAX);
    else plotPx(grid, center.x, center.y, INK_MAX);
  }
}

// ---- Concept 01: Aperture Assembly (Optical Forge) -------------------------------------------
function renderApertureAssembly(grid: Uint8Array, frame: number, crisp: boolean): void {
  const f = Math.max(0, Math.floor(frame));
  if (f === 0) {
    drawDot2x2(grid, CX, CY, INK_MAX);
    drawCross(grid, CX, CY, 5, 4, crisp ? INK_MAX : 10);
    drawBrackets(grid, 44, 34, 6, crisp ? INK_MAX : 6);
    return;
  }
  if (f === 1) {
    drawDot2x2(grid, CX, CY, INK_MAX);
    drawHexRing(grid, HERO_R, 0, 0, 0, 0, crisp ? INK_MAX : 5, true);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      drawLine(grid, CX + Math.cos(a) * (HERO_R + 10), CY + Math.sin(a) * (HERO_R + 10),
        CX + Math.cos(a) * (HERO_R + 19), CY + Math.sin(a) * (HERO_R + 19), crisp ? INK_MAX : 9);
    }
    drawBrackets(grid, 40, 32, 6, crisp ? INK_MAX : 7);
    return;
  }
  if (f <= 6) {
    const rInClosed = HERO_R * 0.15;
    const twistRad = (64 * Math.PI) / 180;
    const outerMask = [0, 0, 0, 0, 0, 0];
    const bladeMask = [0, 0, 0, 0, 0, 0];
    if (!crisp) drawHexRing(grid, HERO_R, 0, 0, 0, 0, 4, true);

    const arrivalStart = [2.0, 3.0, 4.0, 2.0, 3.0, 4.0];
    for (let i = 0; i < 6; i++) {
      const prog = clamp((f - arrivalStart[i] + 0.55) / 1.85, 0, 1);
      if (prog <= 0) continue;
      if (prog >= 1) {
        bladeMask[i] = 1;
        outerMask[i] = 1;
      } else {
        const offset = (1 - easeOutCubic(prog)) * 16;
        const aOut = (i * Math.PI) / 3;
        const aNext = (((i + 1) % 6) * Math.PI) / 3;
        const aIn = aOut + twistRad;
        const dirA = aOut + Math.PI / 6;
        const dx = Math.cos(dirA) * offset, dy = Math.sin(dirA) * offset;
        const ox = CX + Math.cos(aOut) * HERO_R + dx;
        const oy = CY + Math.sin(aOut) * HERO_R + dy;
        const nx = CX + Math.cos(aNext) * HERO_R + dx;
        const ny = CY + Math.sin(aNext) * HERO_R + dy;
        const ix = CX + Math.cos(aIn) * rInClosed + dx;
        const iy = CY + Math.sin(aIn) * rInClosed + dy;
        drawLine(grid, ox, oy, nx, ny, crisp ? INK_MAX : 13);
        drawLine(grid, ox, oy, ix, iy, INK_MAX);
        if (!crisp && offset > 3) {
          const mx = (ox + nx) * 0.5, my = (oy + ny) * 0.5;
          drawLine(grid, mx + Math.cos(dirA) * 2, my + Math.sin(dirA) * 2, mx + Math.cos(dirA) * 7, my + Math.sin(dirA) * 7, 6);
        }
      }
    }

    drawHeroFrostedIris(grid, {
      spinDeg: 0,
      tiltDeg: 0,
      precDeg: 0,
      innerRatio: 0.15,
      bladeTwistDeg: 64,
      zDome: 0,
      pupil: 'dot',
      bladeMask,
      outerMask,
      showInner: f >= 5,
      crisp,
    });
    const br = lerp(40, 35, (f - 2) / 4);
    drawBrackets(grid, br, br * 0.78, 5, crisp ? INK_MAX : 6);
    return;
  }
  if (f <= 9) {
    const t = easeInOutCubic((f - 6.6) / 2.6);
    const spinDeg = lerp(0, 28, t);
    const tiltDeg = lerp(0, 22, t);
    const precDeg = lerp(0, 18, t);
    drawHeroFrostedIris(grid, {
      spinDeg,
      tiltDeg,
      precDeg,
      innerRatio: lerp(0.15, 0.56, t),
      bladeTwistDeg: lerp(64, 42, t),
      zDome: HERO_R * 0.24 * t,
      pupil: f >= 8 ? 'lock' : 'dot',
      crisp,
    });
    if (!crisp || f === 8) {
      drawHexRing(grid, HERO_R + lerp(3, 13, t), (spinDeg * Math.PI) / 180, (tiltDeg * Math.PI) / 180,
        (precDeg * Math.PI) / 180, 0, crisp ? INK_MAX : Math.round(lerp(10, 4, t)), true);
    }
    return;
  }
  const k = f - 10;
  drawHeroFrostedIris(grid, {
    spinDeg: 38 + k * FROSTED_IRIS_IDLE_STEP_DEG,
    tiltDeg: 20,
    precDeg: 24 + k * (FROSTED_IRIS_IDLE_STEP_DEG * 0.5),
    innerRatio: 0.46 + Math.sin(k * 0.8) * 0.02,
    bladeTwistDeg: 46,
    zDome: HERO_R * 0.24,
    pupil: 'lock',
    crisp,
  });
}

// ---- Concept 03: Signal Fold (Harmonic Collapse) ---------------------------------------------
function renderSignalFold(grid: Uint8Array, frame: number, crisp: boolean): void {
  const f = Math.max(0, Math.floor(frame));
  if (f <= 3) {
    const wake = easeOutCubic((f + 0.5) / 3.5);
    const halfW = lerp(18, 62, wake);
    const amp = lerp(4, 21, wake);
    const phase = f * 1.15;
    const steps = 64;
    if (!crisp) {
      drawLine(grid, CX - halfW - 3, CY, CX + halfW + 3, CY, 4);
      drawLine(grid, CX - halfW - 3, CY - 3, CX - halfW - 3, CY + 3, 7);
      drawLine(grid, CX + halfW + 3, CY - 3, CX + halfW + 3, CY + 3, 7);
    }
    if (!crisp && f >= 1) {
      let px = 0, py = 0;
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * 2 - 1;
        const env = Math.cos(u * Math.PI * 0.5) ** 1.4;
        const x = CX + u * halfW;
        const y = CY + Math.sin(u * Math.PI * 3 - phase * 0.9) * amp * 0.58 * env;
        if (i > 0) drawLine(grid, px, py, x, y, 7);
        px = x; py = y;
      }
    }
    let px = 0, py = 0;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1;
      const env = Math.cos(u * Math.PI * 0.5) ** 1.25;
      const wave = Math.sin(u * Math.PI * 3 + phase) * 0.72 + Math.sin(u * Math.PI * 6 - phase * 1.4) * 0.28;
      const x = CX + u * halfW;
      const y = CY - wave * amp * env;
      if (i > 0) drawLine(grid, px, py, x, y, INK_MAX);
      px = x; py = y;
    }
    if (f >= 2) drawDot2x2(grid, CX, CY, INK_MAX);
    return;
  }
  if (f <= 7) {
    const t = easeInOutCubic((f - 3.35) / 3.9);
    const bend = clamp(lerp(0.18, 1.0, t), 0.01, 1.0);
    const halfArcLen = lerp(62, Math.PI * HERO_R, t);
    const arcR = halfArcLen / (Math.PI * bend);
    const phase = f * 0.9;
    const steps = 72;
    const centerY = CY + HERO_R - arcR;
    const liftY = lerp(-HERO_R * (1 - bend) * 0.75, 0, bend);

    if (f >= 6) {
      drawHexRing(grid, lerp(HERO_R * 1.48, HERO_R * 1.24, f - 6), t * 0.35, 0, 0, 0, crisp ? INK_MAX : 6, true);
    }

    let px = 0, py = 0;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1;
      const phi = u * Math.PI * bend;
      const env = lerp(Math.cos(u * Math.PI * 0.5) ** 1.15, 1.0, bend ** 1.6);
      const amp = lerp(14, 3.2, t);
      const disp = (Math.sin(u * Math.PI * 3 + phase) * 0.55 + Math.cos(6 * phi - phase * 0.5) * 0.45) * amp * env;
      const rad = arcR - disp;
      const x = CX + Math.sin(phi) * rad;
      const y = centerY + Math.cos(phi) * rad + liftY;
      if (i > 0) drawLine(grid, px, py, x, y, INK_MAX);
      px = x; py = y;
    }
    if (f >= 5) {
      const inT = clamp((f - 4.5) / 2.5, 0, 1);
      drawHexRing(grid, lerp(5, HERO_R * 0.34, inT), -t * 0.8, 0, 0, 0, crisp ? INK_MAX : Math.round(lerp(7, 13, inT)), false);
    }
    drawDot2x2(grid, CX, CY, INK_MAX);
    return;
  }
  if (f <= 10) {
    const t = easeOutCubic((f - 7.5) / 2.8);
    const spinDeg = lerp(18, 48, t);
    const tiltDeg = lerp(4, 20, t);
    const precDeg = lerp(0, 24, t);
    if (f <= 9) {
      drawHexRing(grid, lerp(HERO_R * 1.24, HERO_R * 1.05, (f - 8) / 1.1),
        (spinDeg * Math.PI) / 180, (tiltDeg * Math.PI) / 180, (precDeg * Math.PI) / 180, 0, crisp ? INK_MAX : 8, true);
    }
    drawHeroFrostedIris(grid, {
      spinDeg,
      tiltDeg,
      precDeg,
      innerRatio: lerp(0.32, 0.48, t),
      bladeTwistDeg: lerp(58, 46, t),
      zDome: HERO_R * 0.24 * t,
      pupil: 'lock',
      crisp,
    });
    return;
  }
  const k = f - 11;
  drawHeroFrostedIris(grid, {
    spinDeg: 60 + k * FROSTED_IRIS_IDLE_STEP_DEG,
    tiltDeg: 20,
    precDeg: 30 + k * (FROSTED_IRIS_IDLE_STEP_DEG * 0.5),
    innerRatio: 0.46,
    bladeTwistDeg: 46,
    zDome: HERO_R * 0.24,
    pupil: 'lock',
    crisp,
  });
}

export function renderBootJarvisGrid(
  frame: number,
  opts: { style?: BootAnimStyle; crisp?: boolean } = {},
): Uint8Array {
  const style = opts.style ?? DEFAULT_BOOT_ANIM_STYLE;
  const crisp = !!opts.crisp;
  const grid = new Uint8Array(BOOT_IMAGE_BYTES);
  if (style === 'aperture') renderApertureAssembly(grid, frame, crisp);
  else if (style === 'signal') renderSignalFold(grid, frame, crisp);
  else renderWireframeResolve(grid, frame, crisp);
  return grid;
}

export type BootRenderOpts = {
  style?: BootAnimStyle;
  inkLevel?: number;
  night?: boolean;
};

// Render one 144x96 Gray8 frame (0..255 per pixel), respecting Extra dimming and Night mode:
//   - Night mode or Extra dimming 10-14 (inkLevel <= HUD_CRISP_START): crisp solid mask at
//     hudMaskInk(inkLevel, night) — exact L2 at dimming 14 (0 L1 pixels), solid L12 in Night.
//   - Day mode (inkLevel > HUD_CRISP_START): depth-shaded 4-bit optical strokes scaled by inkLevel.
export function renderBootJarvisFrame(frame: number, opts: BootRenderOpts = {}): number[] {
  const inkLevel = opts.inkLevel ?? INK_MAX;
  const night = !!opts.night;
  const crisp = night || inkLevel <= HUD_CRISP_START;
  const grid = renderBootJarvisGrid(frame, { style: opts.style, crisp });
  const out = new Array<number>(BOOT_IMAGE_BYTES);
  if (crisp) {
    const maskByte = hudMaskInk(inkLevel, night);
    for (let i = 0; i < BOOT_IMAGE_BYTES; i++) out[i] = grid[i] > 0 ? maskByte : 0;
  } else {
    for (let i = 0; i < BOOT_IMAGE_BYTES; i++) {
      const lv = grid[i];
      out[i] = lv > 0 ? scaleGlassPixel(inkByte(lv), inkLevel) : 0;
    }
  }
  return out;
}

// ---- Cancellation-safe single-in-flight boot animation runner --------------------------------
export type BootJarvisRunnerDeps = {
  ensureBootstrap(): Promise<void>;
  mountBootPage(): Promise<boolean>;
  isBootPageMounted(): boolean;
  sendFrame(pixels: number[]): Promise<string | undefined>;
  renderFrame(frame: number): number[];
  frameMs?: number;
  maxFrames?: number;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  onStop?: (summary: string) => void;
};

export type BootJarvisRunner = {
  start(): void;
  stop(reason: string): void;
  handoff(): Promise<void>;
  isActive(): boolean;
  isCancelled(): boolean;
  framesAcknowledged(): number;
  done(): Promise<void>;
};

export function createBootJarvisRunner(deps: BootJarvisRunnerDeps): BootJarvisRunner {
  const frameMs = deps.frameMs ?? BOOT_FRAME_MS;
  const maxFrames = deps.maxFrames ?? BOOT_MAX_FRAMES;
  const now = deps.now ?? (() => Date.now());
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? (id => clearTimeout(id as ReturnType<typeof setTimeout>));

  let active = false;
  let cancelled = false;
  let began = 0;
  let phase = 'bootstrap';
  let bootstrapAt: number | undefined;
  let rebuildAt: number | undefined;
  let firstAck: number | undefined;
  let frameResult = 'none';
  let sent = 0;
  let acknowledged = 0;
  let readyAt: number | undefined;
  let handoffTimer: unknown = null;
  let releaseHandoff: (() => void) | undefined;
  let handoffPromise: Promise<void> | undefined;
  let sleepId: unknown = null;
  let wakeSleep: (() => void) | null = null;
  let loopPromise: Promise<void> = Promise.resolve();

  function cancelSleep() {
    if (sleepId !== null) {
      clearTimer(sleepId);
      sleepId = null;
    }
    const wake = wakeSleep;
    wakeSleep = null;
    wake?.();
  }

  function sleepCancellable(ms: number): Promise<void> {
    if (cancelled || ms <= 0) return Promise.resolve();
    return new Promise<void>(resolve => {
      wakeSleep = resolve;
      sleepId = setTimer(() => {
        sleepId = null;
        wakeSleep = null;
        resolve();
      }, ms);
    });
  }

  const elapsed = (at: number | undefined) => at === undefined ? '-' : Math.round(at - began) + 'ms';

  function stop(reason: string) {
    if (cancelled) return;
    cancelled = true;
    cancelSleep();
    if (handoffTimer !== null) clearTimer(handoffTimer);
    handoffTimer = null;
    releaseHandoff?.();
    releaseHandoff = undefined;
    deps.onStop?.(`bootstrap=${elapsed(bootstrapAt)} rebuild=${rebuildAt === undefined ? phase : elapsed(rebuildAt)} `
      + `sent=${sent} ack=${acknowledged} firstAck=${elapsed(firstAck)} lastImage=${frameResult} `
      + `ready=${elapsed(readyAt)} stop=${reason} at=${elapsed(now())}`);
  }

  function handoffDeadline() {
    if (readyAt === undefined) return Infinity;
    return Math.min(readyAt + BOOT_HANDOFF_MS, firstAck === undefined ? Infinity : firstAck + BOOT_VISIBLE_MS);
  }

  function scheduleHandoff() {
    if (readyAt === undefined) return;
    if (handoffTimer !== null) clearTimer(handoffTimer);
    const remaining = handoffDeadline() - now();
    if (remaining <= 0) stop('first-screen');
    else handoffTimer = setTimer(() => stop(firstAck === undefined ? 'first-screen-no-ack' : 'first-screen'), remaining);
  }

  function handoff() {
    if (cancelled) return Promise.resolve();
    if (handoffPromise) return handoffPromise;
    readyAt = now();
    handoffPromise = new Promise<void>(resolve => { releaseHandoff = resolve; });
    scheduleHandoff();
    return handoffPromise;
  }

  function start() {
    if (active || cancelled) return;
    active = true;
    began = now();
    loopPromise = (async () => {
      try {
        await deps.ensureBootstrap();
        if (cancelled) return;
        bootstrapAt = now();
        phase = 'mounting';
        const mounted = await deps.mountBootPage();
        if (cancelled) return;
        if (!mounted) { stop('rebuild-rejected'); return; }
        rebuildAt = now();
        phase = 'image';
        for (let frame = 0; frame < maxFrames; frame++) {
          if (cancelled) break;
          if (!deps.isBootPageMounted()) { stop('page-replaced'); break; }
          const t0 = now();
          // Leave one frame interval for the final serialized write to settle before handoff.
          if (t0 + frameMs > handoffDeadline()) break;
          const pixels = deps.renderFrame(frame);
          frameResult = 'pending';
          sent++;
          const result = await deps.sendFrame(pixels);
          if (cancelled) break;
          frameResult = result ?? 'skipped';
          if (result !== 'success') { stop('image-rejected'); break; }
          acknowledged++;
          if (firstAck === undefined) {
            firstAck = now();
            scheduleHandoff();
          }
          const wait = frameMs - (now() - t0);
          if (wait > 0 && frame + 1 < maxFrames) {
            await sleepCancellable(wait);
          }
        }
      } catch {
        stop(`${phase}-error`);
      } finally {
        cancelSleep();
        active = false;
      }
    })();
  }

  return {
    start,
    stop,
    handoff,
    isActive: () => active,
    isCancelled: () => cancelled,
    framesAcknowledged: () => acknowledged,
    done: () => loopPromise,
  };
}
