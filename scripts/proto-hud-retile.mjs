// Serve the isolated Fast Vector Ledger simulator trial, capture screenshots, build comparison + container-map boards,
// and record simulator timing/byte metrics to .local/hud-retile/results.json.
import assert from 'node:assert/strict';
import { lookup } from 'node:dns/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../app/node_modules/vite/dist/node/index.js';
import sharp from 'sharp';

const { address: host } = await lookup('localhost', { family: 4 });
const port = Number(process.env.RETILE_PROTO_PORT || 8809);
const simulatorPort = Number(process.env.RETILE_SIM_PORT || 9919);
const output = fileURLToPath(new URL('../.local/hud-retile/', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));
const frames = new Map();
await mkdir(output, { recursive: true });

async function screenshot(name) {
  assert.match(name, /^(legacy|fast|rail-[0-4])$/);
  const response = await fetch(`http://${host}:${simulatorPort}/api/screenshot/glasses`);
  assert.ok(response.ok, `Simulator screenshot: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const { width, height } = await sharp(bytes).metadata();
  assert.deepEqual([width, height], [576, 288]);
  frames.set(name, bytes);
  await writeFile(`${output}/${name}.png`, bytes);
}

async function buildBoards(result) {
  const flat = name => sharp(frames.get(name)).flatten({ background: '#000000' });
  const legacyPng = await flat('legacy').png().toBuffer();
  const fastPng = await flat('fast').png().toBuffer();

  // Build container-map overlay over a copy of fast.png (576x288)
  const { images, texts, keepClear } = result.containers;
  const mapShapes = [
    // keepClear (red dashed)
    `<rect x="${keepClear.x + 0.5}" y="${keepClear.y + 0.5}" width="${keepClear.w - 1}" height="${keepClear.h - 1}" fill="rgba(255,70,70,0.08)" stroke="#ff5555" stroke-width="1" stroke-dasharray="4 3"/>`,
    `<text x="${keepClear.x + keepClear.w / 2}" y="${keepClear.y + keepClear.h / 2 + 4}" text-anchor="middle" fill="#ff7777" font-size="11" font-family="Arial">keepClear 180×110 (0 containers)</text>`,
    // 4 image containers (static = blue, animated = amber)
    ...images.map(img => {
      const color = img.role === 'animated' ? '#ffb74d' : '#4da6ff';
      const fill = img.role === 'animated' ? 'rgba(255,183,77,0.12)' : 'rgba(77,166,255,0.10)';
      const tagY = img.name === 'hud-rail' ? img.y + img.h + 11 : img.y + 11;
      return `<rect x="${img.x + 0.5}" y="${img.y + 0.5}" width="${img.w - 1}" height="${img.h - 1}" fill="${fill}" stroke="${color}" stroke-width="1.2"/>`
        + `<text x="${img.x + 3}" y="${tagY}" fill="${color}" font-size="9" font-family="Consolas,monospace">${img.name} ${img.w}×${img.h}</text>`;
    }),
    // 7 visible native text containers (cyan)
    ...texts.filter(t => t.eventCapture === 0).map(t => {
      const tagX = t.align === 'right' ? t.x + t.w - 3 : t.x + 3;
      const anchor = t.align === 'right' ? 'end' : 'start';
      const tagY = t.y + t.h - 3;
      return `<rect x="${t.x + 0.5}" y="${t.y + 0.5}" width="${t.w - 1}" height="${t.h - 1}" fill="rgba(0,230,255,0.08)" stroke="#00e5ff" stroke-width="1" stroke-dasharray="2 2"/>`
        + `<text x="${tagX}" y="${tagY}" text-anchor="${anchor}" fill="#4df0ff" font-size="8.5" font-family="Consolas,monospace">${t.name}</text>`;
    }),
  ].join('');
  const overlaySvg = Buffer.from(`<svg width="576" height="288" xmlns="http://www.w3.org/2000/svg">${mapShapes}</svg>`);
  const fastMappedPng = await sharp(fastPng).composite([{ input: overlaySvg, left: 0, top: 0 }]).png().toBuffer();
  await writeFile(`${output}/fast-map.png`, fastMappedPng);

  // Side-by-side comparison board:
  // Top row: Today's Vector Ledger (4 quadrants) | Fast Vector Ledger (static art + native text + animated rail)
  // Bottom row: Fast Vector Ledger + Container Map Overlay | Rail animation strip (5 frames) + Metrics summary
  const W = 1200, H = 740;
  const railCrop = { left: 164, top: 2, width: 248, height: 26 };
  const railLayers = [];
  const railLabels = [];
  for (let i = 0; i <= 4; i++) {
    const crop = await flat(`rail-${i}`).extract(railCrop).png().toBuffer();
    const top = 468 + i * 38;
    railLayers.push({ input: crop, left: 616, top });
    const pct = i === 0 ? 'Start (CODE)' : i === 4 ? 'End (MAIL)' : `Step ${i} (${Math.round([0, 28, 62, 88, 100][i])}%)`;
    railLabels.push(`<text x="876" y="${top + 17}" fill="#cfe3d5" font-size="12">${pct}</text>`);
  }

  const L = result.legacy;
  const F = result.fast;
  const fmtB = n => n.toLocaleString('en-US') + ' B';
  const metricLines = [
    `Full first paint:  ${L.firstPaint.calls} img (${fmtB(L.firstPaint.contentBytes)})  →  ${F.firstPaint.calls} img (${fmtB(F.firstPaint.contentBytes)}, -${Math.round((1 - F.firstPaint.contentBytes / L.firstPaint.contentBytes) * 100)}%)`,
    `Clock tick (+1m):  ${L.clockTick.calls} img (${fmtB(L.clockTick.contentBytes)})  →  ${F.clockTick.textCalls} text (${fmtB(F.clockTick.contentBytes)}, 0 img)`,
    `Price update:      ${L.priceUpdate.calls} img (${fmtB(L.priceUpdate.contentBytes)})  →  ${F.priceUpdate.textCalls} text (${fmtB(F.priceUpdate.contentBytes)}, 0 img)`,
    `List update:       ${L.listUpdate.calls} img (${fmtB(L.listUpdate.contentBytes)})  →  ${F.listUpdate.textCalls} text (${fmtB(F.listUpdate.contentBytes)}, 0 img)`,
    `Rail move (1x):    ${L.railMove.calls} img (${fmtB(L.railMove.contentBytes)})  →  ${F.railMoveSingle.imageCalls} img (${fmtB(F.railMoveSingle.contentBytes)}, -${Math.round((1 - F.railMoveSingle.contentBytes / L.railMove.contentBytes) * 100)}%)`,
    `Rail anim (~4.7fps): 4 frames × 6,448 B = ${fmtB(F.railMoveAnimated4fps.contentBytes)} (still -${Math.round((1 - F.railMoveAnimated4fps.contentBytes / L.railMove.contentBytes) * 100)}% vs 1 legacy swipe)`,
  ];

  const boardSvg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <g fill="#e6f2ea" font-family="Arial,sans-serif">
      <text x="20" y="32" font-size="22" font-weight="bold">Vector Ledger: Today (4 quadrants) vs Fast HUD (trial)</text>
      <text x="20" y="54" font-size="13" fill="#9eb8a6">Official G2 simulator 0.9.5 · Demo data · 16-level green · Trade-off: dynamic values use the fixed G2 firmware font</text>
      <text x="20" y="84" font-size="14" font-weight="bold">Today — 4 × 288×144 quadrants (165,888 B, pixel font)</text>
      <text x="616" y="84" font-size="14" font-weight="bold">Fast HUD (trial) — 3 static art + 1 anim rail + 7 native text</text>
      <text x="20" y="408" font-size="14" font-weight="bold">Container map (12/12: 3 static blue, 1 anim rail amber, 7 native text cyan, keepClear red)</text>
      <text x="616" y="408" font-size="14" font-weight="bold">Animated rail ball (hud-rail 248×26 = 6,448 B · ~4.7 fps)</text>
      <text x="616" y="432" font-size="12" fill="#9eb8a6">Only hud-rail updates on swipe; all other 11 containers stay untouched</text>
      ${railLabels.join('')}
      <rect x="612" y="654" width="568" height="72" rx="6" fill="#0d1711" stroke="#284634"/>
    </g>
    <g fill="#bfe3cb" font-family="Consolas,monospace" font-size="10.5">
      ${metricLines.map((line, i) => `<text x="620" y="${668 + i * 11.5}">${line}</text>`).join('')}
    </g>
    <rect x="19" y="93" width="578" height="290" fill="none" stroke="#2c4435"/>
    <rect x="615" y="93" width="578" height="290" fill="none" stroke="#2c4435"/>
    <rect x="19" y="417" width="578" height="290" fill="none" stroke="#2c4435"/>
  </svg>`);

  await sharp({ create: { width: W, height: H, channels: 3, background: '#0b120e' } })
    .composite([
      { input: boardSvg, left: 0, top: 0 },
      { input: legacyPng, left: 20, top: 94 },
      { input: fastPng, left: 616, top: 94 },
      { input: fastMappedPng, left: 20, top: 418 },
      ...railLayers,
    ])
    .png()
    .toFile(`${output}/side-by-side.png`);
}

const server = await createServer({
  root,
  configFile: false,
  server: { host, port, strictPort: true, hmr: false, watch: { ignored: '**/.local/**' } },
  plugins: [{
    name: 'hud-retile-prototype',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, `http://${host}:${port}`);
        if (req.method === 'GET' && url.pathname === '/') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><meta charset="utf-8"><title>HUD retile G2 trial</title>'
            + '<p id="status">Waiting for the official simulator…</p>'
            + '<script type="module" src="/scripts/hud-retile-fixture.mjs"></script>');
          return;
        }
        if (req.method !== 'POST' || !['/capture', '/results'].includes(url.pathname)) {
          next();
          return;
        }
        try {
          if (url.pathname === '/capture') {
            await screenshot(url.searchParams.get('name'));
          } else {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const result = JSON.parse(Buffer.concat(chunks).toString());
            await writeFile(`${output}/results.json`, JSON.stringify(result, null, 2) + '\n');
            await buildBoards(result);
            console.log('HUD_RETILE_DONE');
          }
          res.end('OK');
        } catch (error) {
          console.error(error);
          res.statusCode = 500;
          res.end(error.message);
        }
      });
    },
  }],
});
await server.listen();
console.log(`HUD_RETILE_READY http://localhost:${port}/ sim=${simulatorPort}`);
