// Offline mockups over the real Demo renderer. These images do not change app layouts.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { appLoader } from '../tests/app-loader.mjs';

const load = appLoader({ globals: { document: { createElement: () => createCanvas(1, 1) } } });
const { FINE_TILES, SCREEN } = load('fine-text');
const { HUD_DESIGN } = load('hud-home/hud-design');
const { demoDesign, hudDemoInputs } = load('hud-home/hud-home');
const { hudData } = load('hud-home/hud-data');
const { hudRenderer, renderStyleFrame } = load('hud-home/hud-render');
const { hudMaskInk } = load('hud-home/hud-crisp');
const { drawFrostedIris, frostedIrisPose } = load('hud-home/styles/frosted-iris');
const { prismChassis, prismDockBounds, prismHomography, LOCAL_BLADE_BL } = load('hud-home/styles/prism-chassis');
const { smokedOptics } = load('hud-home/styles/smoked-optics');
const { drawWarpedRun, homographyTextWarp } = load('hud-home/styles/text-warp');

const { width: W, height: H } = SCREEN;
const home = hudRenderer(HUD_DESIGN);
for (const { id, family } of Object.values(home.VFONTS)) {
  const url = new URL(`../app/src/hud-home/fonts/${id}.ttf`, import.meta.url);
  assert.ok(GlobalFonts.registerFromPath(fileURLToPath(url), family), `Missing HUD font ${id}`);
}

const now = Date.UTC(2026, 11, 11, 13, 32);
const modes = [
  { label: 'Day', night: false, userLevel: 15 },
  { label: 'Night', night: true, userLevel: 15 },
  { label: 'Dimming 14', night: false, userLevel: 1 },
];

function renderDemo(style, { night, userLevel, perspective }, hidden) {
  const demo = demoDesign(style.design);
  const design = { ...demo, slots: demo.slots.map(slot => hidden.includes(slot.id) ? { ...slot, show: false } : slot) };
  const data = hudData(design, {
    ...hudDemoInputs(now), now, offsetMinutes: 60, modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    active: 0, ball: 0,
  });
  const ctx = createCanvas(W, H).getContext('2d');
  const { tiles } = renderStyleFrame(style, home, { ctx }, design, data, {
    demo: true, bridge: true, now: () => now, night, userLevel, perspective,
  });
  const base = new Uint8Array(W * H);
  for (const [i, tile] of FINE_TILES.entries()) {
    for (let y = 0; y < tile.height; y++) {
      const offset = (tile.yPosition + y) * W + tile.xPosition;
      base.set(tiles[i].slice(y * tile.width, (y + 1) * tile.width), offset);
    }
  }
  return base;
}

function text(ctx, value, x, y, cap) {
  ctx.font = `400 ${(cap / 0.698).toFixed(2)}px "HUDF-blexmono"`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y + cap / 2);
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  }
  return inside;
}

async function panelPng(base, layer, mode, crop, withinPanel) {
  const rgba = layer.getImageData(0, 0, W, H).data;
  const rgb = Buffer.alloc(W * H * 3);
  const crisp = mode.night || mode.userLevel === 1;
  let overlayPixels = 0;
  for (let p = 0; p < base.length; p++) {
    const alpha = rgba[p * 4 + 3];
    const coverage = rgba[p * 4 + 1] * alpha / 255;
    const ink = crisp ? (coverage >= 97 ? hudMaskInk(mode.userLevel, mode.night) : 0) : Math.round(coverage / 17) * 17;
    if (ink) {
      const x = p % W, y = Math.floor(p / W);
      assert.ok(withinPanel(x + 0.5, y + 0.5), `Jarvis left the panel at (${x}, ${y})`);
      overlayPixels++;
    }
    const value = Math.max(ink, base[p]);
    // Display-only boost for low ink, applied equally to the HUD and mock caption.
    rgb[p * 3 + 1] = crisp ? Math.min(255, value * (mode.userLevel === 1 ? 4 : 2)) : value;
  }
  assert.ok(overlayPixels >= 100, `Jarvis mockup is blank (${overlayPixels} lit caption pixels)`);
  return sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).extract(crop)
    .resize(crop.width * 2, crop.height * 2, { kernel: 'nearest' }).png().toBuffer();
}

async function prismPanel(mode, perspective, active) {
  const base = renderDemo(prismChassis(home), { ...mode, perspective }, ['msgs']);
  const layer = createCanvas(W, H).getContext('2d');
  const hom = prismHomography('left', perspective);
  const yAnchor = 258.5;
  const warp = homographyTextWarp(hom, 0, yAnchor, 1, 10, 158);
  const crisp = mode.night || mode.userLevel === 1;
  const captionCap = 6.1;
  assert.ok(warp.minScaleY * captionCap >= 4.5, `${perspective}: keep post-warp caption cap legible`);
  drawWarpedRun({
    ctx: layer, canvasW: W, canvasH: H, u0: 10, u1: 158, v0: -17, v1: 17, warp,
    rgb: [0, 255, 0],
    renderAt4x(target) {
      drawFrostedIris(target, 27, 0, 16, frostedIrisPose(active ? 'live' : 'listening', 4),
        { label: 15, body: 15, rule: 9, mark: 13 },
        level => `rgba(255,255,255,${crisp ? 1 : level / 15})`, crisp, { x0: 10, y0: -17, x1: 45, y1: 17 });
      target.fillStyle = '#fff';
      text(target, active ? 'JARVIS' : 'Jarvis: listening', 49, -5, captionCap);
      text(target, active ? 'Open Markets' : '.....', 49, 6, captionCap);
    },
    fallbackDraw: () => assert.fail('Prism mockup requires canvas warping'),
  });
  const within = (x, y) => insidePolygon(...hom.inverse(x, y), LOCAL_BLADE_BL);
  return panelPng(base, layer, mode, { left: 8, top: 210, width: 184, height: 78 }, within);
}

async function prismBelowDock(mode, perspective, active) {
  const base = renderDemo(prismChassis(home), { ...mode, perspective }, []);
  const dock = prismDockBounds(perspective);
  const tabBottom = 267;
  const rise = Math.max(0, dock.bot - tabBottom);
  if (rise) {
    // The production dock occupies its own horizontal span. Move its complete rendered image in the mockup.
    const left = 187, right = 390, top = dock.top - 1, bottom = dock.bot + 2;
    const source = base.slice();
    for (let y = top; y < bottom; y++) base.fill(0, y * W + left, y * W + right);
    for (let y = top; y < bottom; y++) {
      base.set(source.subarray(y * W + left, y * W + right), (y - rise) * W + left);
    }
  }
  const layer = createCanvas(W, H).getContext('2d');
  const crisp = mode.night || mode.userLevel === 1;
  const ink = level => `rgb(0,${level * 17},0)`;
  const markCy = 278;
  drawFrostedIris(layer, 206, markCy, 8.8, frostedIrisPose(active ? 'live' : 'listening', 4),
    { label: 15, body: 15, rule: 9, mark: 13 }, ink, crisp, { x0: 196, y0: 268, x1: 216, y1: 288 });
  layer.fillStyle = ink(15);
  text(layer, active ? 'Jarvis: Open Markets' : 'Jarvis: listening', 228, markCy, 6.5);
  if (active) text(layer, 'LIVE', 351, markCy, 5.6);
  const screen = layer.getImageData(0, 0, W, H).data;
  let inRightQuadrant = 0;
  for (let y = 268; y < H; y++) for (let x = 288; x < 388; x++) inRightQuadrant += Number(screen[(y * W + x) * 4 + 3] !== 0);
  assert.ok(inRightQuadrant > 0, 'the steady caption should extend into fine-3');
  return panelPng(base, layer, mode, { left: 184, top: 236, width: 208, height: 52 },
    (x, y) => x >= 196 && x < 388 && y >= 268 && y < 288);
}

async function prismPair(mode, perspective, active) {
  const a = await prismPanel(mode, perspective, active);
  const b = await prismBelowDock(mode, perspective, active);
  const labels = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="416" height="306">
    <g fill="#c1d3c4" font-size="13" font-family="Arial,sans-serif">
      <text x="6" y="19">A · Entire messages blade</text>
      <text x="6" y="187">B · Below dock · spinning iris in fine-2, steady text in fine-3</text>
    </g>
  </svg>`);
  return sharp({ create: { width: 416, height: 306, channels: 3, background: '#090e0b' } })
    .composite([{ input: a, top: 20, left: 0 }, { input: b, top: 194, left: 0 }, { input: labels, top: 0, left: 0 }])
    .png().toBuffer();
}

const smokedCrop = { left: 20, top: 173, width: 170, height: 103 };
const smokedOptions = [
  { id: 'last', label: 'A · Last message row', cy: 261, hidden: ['msgs'], firstY: 235, count: 2 },
  { id: 'between', label: 'B · Between bars and messages', cy: 237, hidden: ['msgs'], firstY: 250, count: 2 },
  { id: 'bar', label: 'C · Replace the fifth usage bar', cy: 226, hidden: ['msgs', 'use_ag'], firstY: 239, count: 3 },
];

async function smokedPanel(mode, id, active) {
  const { cy, hidden, firstY, count } = smokedOptions.find(option => option.id === id);
  const base = renderDemo(smokedOptics(home), mode, hidden);
  const layer = createCanvas(W, H).getContext('2d');
  const crisp = mode.night || mode.userLevel === 1;
  const ink = level => `rgb(0,${level * 17},0)`;
  drawFrostedIris(layer, 42, cy, 8.8, frostedIrisPose(active ? 'live' : 'listening', 4),
    { label: 15, body: 15, rule: 9, mark: 13 }, ink, crisp, { x0: 32, y0: cy - 9, x1: 52, y1: cy + 10 });
  layer.fillStyle = ink(15);
  if (active) {
    text(layer, 'JARVIS', 56, cy - 4.5, 4.8);
    text(layer, 'Open Markets', 56, cy + 4.5, 5);
    text(layer, 'LIVE', 154, cy - 4.5, 4.8);
  } else {
    text(layer, 'Jarvis: listening .....', 56, cy, 5.2);
  }
  const rows = hudDemoInputs(now).messages.slice(0, id === 'last' && active ? 1 : count);
  layer.fillStyle = ink(14);
  for (const [i, message] of rows.entries()) {
    let line = `${message.from}: ${message.text}`;
    layer.font = '400 7.16px "HUDF-blexmono"';
    if (layer.measureText(line).width > 145) {
      while (layer.measureText(`${line}…`).width > 145) line = line.slice(0, -1);
      line += '…';
    }
    text(layer, line, 32, firstY + i * 12, 5);
  }
  // All options sit in the rectangular interior below the pane's upper chamfer.
  return panelPng(base, layer, mode, smokedCrop, (x, y) => x >= 31 && x < 179 && y >= 216 && y < 271);
}

async function writeSheet({ title, note, columns, crop, render, file }) {
  const pad = 20, gap = 16, firstY = 92;
  const panelW = crop.width * 2, panelH = crop.height * 2;
  const rowStep = panelH + 30;
  const width = pad * 2 + columns.length * panelW + (columns.length - 1) * gap;
  const height = firstY + modes.length * 2 * rowStep + 6;
  const captions = [];
  const tiles = [];
  for (const [col, { id, label }] of columns.entries()) {
    const x = pad + col * (panelW + gap);
    captions.push(`<text x="${x}" y="68" font-size="16" font-weight="bold">${label}</text>`);
    for (const [i, mode] of modes.entries()) {
      for (const active of [false, true]) {
        const y = firstY + (i * 2 + Number(active)) * rowStep;
        captions.push(`<text x="${x}" y="${y - 4}" font-size="12">${mode.label} · ${active ? 'Active' : 'Idle'}</text>`);
        tiles.push({ input: await render(mode, id, active), left: x, top: y });
      }
    }
  }
  const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="${width}" height="${height}" fill="#101612"/>
    <g font-family="Arial,sans-serif" fill="#e6efe7">
      <text x="20" y="29" font-size="22" font-weight="bold">${title}</text>
      <text x="20" y="49" font-size="12" fill="#c1d3c4">${note}</text>
      ${captions.join('')}
    </g>
  </svg>`);
  const folder = new URL('../.local/jarvis-mockups/', import.meta.url);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL(file, folder), await sharp(backdrop).composite(tiles).png().toBuffer());
}

const which = process.argv[2] ?? 'all';
assert.ok(['prism', 'smoked', 'all'].includes(which), 'Choose prism, smoked or all');
if (which !== 'smoked') {
  await writeSheet({
    title: 'Prism Chassis Jarvis mockups A and B',
    note: 'A: 32 px projected iris in the drawer · B: 18 px iris below the minimally raised dock · 2× crops · low ink boosted',
    columns: ['off', 'subtle', 'full'].map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
    crop: { width: 208, height: 153 }, render: prismPair, file: 'prism-chassis-jarvis-a-b.png',
  });
}
if (which !== 'prism') {
  await writeSheet({
    title: 'Smoked Optics Jarvis options',
    note: 'A keeps all five bars · B keeps five bars and two messages · C keeps three messages · low ink boosted for preview',
    columns: smokedOptions, crop: smokedCrop, render: smokedPanel, file: 'smoked-optics-jarvis.png',
  });
}
