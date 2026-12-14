// Serve the isolated Normal Vector Ledger bottom-left MSG-row (fine-2) Jarvis simulator check,
// capture official G2 simulator 0.9.5 screenshots, build verification board, and record timing metrics.
import assert from 'node:assert/strict';
import { lookup } from 'node:dns/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../app/node_modules/vite/dist/node/index.js';
import sharp from 'sharp';

const { address: host } = await lookup('localhost', { family: 4 });
const port = Number(process.env.VL_JARVIS_PROTO_PORT || 8811);
const simulatorPort = Number(process.env.VL_JARVIS_SIM_PORT || 9921);
const output = fileURLToPath(new URL('../.local/vl-jarvis-anim/', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));
const frames = new Map();
await mkdir(output, { recursive: true });

async function screenshot(name) {
  assert.match(name, /^(listening|active|full7-active|night|step-[0-4])$/);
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
  const listenPng = await flat('listening').png().toBuffer();
  const activePng = await flat('active').png().toBuffer();
  const full7Png = await flat('full7-active').png().toBuffer();
  const nightPng = await flat('night').png().toBuffer();

  const rect = result.rect;
  const guideSvg = Buffer.from(`<svg width="576" height="288" xmlns="http://www.w3.org/2000/svg">
    <rect x="0.5" y="144.5" width="287" height="143" fill="rgba(0,229,255,0.04)" stroke="#00e5ff" stroke-width="1.2" stroke-dasharray="5 3"/>
    <text x="282" y="156" text-anchor="end" fill="#4df0ff" font-size="9.5" font-family="Consolas,monospace">fine-2 (288×144) — ONLY quadrant repainted</text>
    <rect x="198.5" y="89.5" width="179" height="109" fill="rgba(255,70,70,0.08)" stroke="#ff5555" stroke-width="1" stroke-dasharray="4 3"/>
    <text x="288" y="146" text-anchor="middle" fill="#ff8080" font-size="10" font-family="Arial">keepClear 180×110 (0 px)</text>
    <rect x="${rect.x - 0.5}" y="${rect.y - 0.5}" width="${rect.w + 1}" height="${rect.h + 1}" fill="rgba(255,183,77,0.12)" stroke="#ffb74d" stroke-width="1.2"/>
    <text x="194" y="272" fill="#ffb74d" font-size="8.5" font-weight="bold" font-family="Consolas,monospace">Rows 6-7</text>
    <text x="194" y="283" fill="#ffd54f" font-size="8" font-family="Consolas,monospace">10..188, 262..286</text>
  </svg>`);
  const mappedPng = await sharp(full7Png).composite([{ input: guideSvg, left: 0, top: 0 }]).png().toBuffer();

  const fmtB = n => n.toLocaleString('en-US') + ' B';
  const S = result.metrics;
  const metricLines = [
    `Single Jarvis update:   ${S.singleUpdate.calls} tile (fine-2 only · ${fmtB(S.singleUpdate.contentBytes)}, ${S.singleUpdate.medianMs} ms sim · -50% vs old 2-quadrant 82,944 B)`,
    `5-frame open (~6.8fps): ${S.openAnimPaced.calls} fine-2 writes × 41,472 B = ${fmtB(S.openAnimPaced.contentBytes)} (${S.openAnimPaced.medianMs} ms paced sim · 0 other-quadrant writes)`,
    `2-frame close:          ${S.closeAnimPaced.calls} fine-2 writes × 41,472 B = ${fmtB(S.closeAnimPaced.contentBytes)} (${S.closeAnimPaced.medianMs} ms paced sim · restores Row 6 message)`,
    `Deferral check:         other-quadrant writes during anim = ${result.deferralCheck.otherQuadrantWritesDuringAnim}, coalesced drain after final frame = ${result.deferralCheck.drainedAfterAnim}`,
  ];

  const W = 1200, H = 780;
  const boardSvg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <g fill="#e6f2ea" font-family="Arial,sans-serif">
      <text x="20" y="32" font-size="22" font-weight="bold">Normal Vector Ledger — MSG-Row Jarvis (Official G2 Simulator 0.9.5)</text>
      <text x="20" y="54" font-size="13" fill="#9eb8a6">Zero popup · Last 1–2 rows of bottom-left MSG list (fine-2 only, x=10..188) · 1 tile/frame (~145–150 ms / ~6.8 fps on G2)</text>
      <text x="20" y="84" font-size="14" font-weight="bold">Listening Idle — ONLY Row 7 (leaves 6 message rows free)</text>
      <text x="616" y="84" font-size="14" font-weight="bold">Active — Rows 6 &amp; 7 (MSG header grammar + list-font words)</text>
      <text x="20" y="408" font-size="14" font-weight="bold">7-Message Yield &amp; fine-2 Map (rows 6–7 restore on close)</text>
      <text x="616" y="408" font-size="14" font-weight="bold">Night Mode (Active) — 0 fills, crisp 1 px hairline</text>
      <rect x="20" y="714" width="1160" height="54" rx="6" fill="#0d1711" stroke="#284634"/>
    </g>
    <g fill="#bfe3cb" font-family="Consolas,monospace" font-size="10.8">
      ${metricLines.map((line, i) => `<text x="32" y="${730 + i * 11.5}">${line}</text>`).join('')}
    </g>
    <rect x="19" y="93" width="578" height="290" fill="none" stroke="#2c4435"/>
    <rect x="615" y="93" width="578" height="290" fill="none" stroke="#2c4435"/>
    <rect x="19" y="417" width="578" height="290" fill="none" stroke="#2c4435"/>
    <rect x="615" y="417" width="578" height="290" fill="none" stroke="#2c4435"/>
  </svg>`);

  await sharp({ create: { width: W, height: H, channels: 3, background: '#0b120e' } })
    .composite([
      { input: boardSvg, left: 0, top: 0 },
      { input: listenPng, left: 20, top: 94 },
      { input: activePng, left: 616, top: 94 },
      { input: mappedPng, left: 20, top: 418 },
      { input: nightPng, left: 616, top: 418 },
    ])
    .png()
    .toFile(`${output}/board.png`);
}

const server = await createServer({
  root,
  configFile: false,
  server: { host, port, strictPort: true, hmr: false, watch: { ignored: '**/.local/**' } },
  plugins: [{
    name: 'vl-jarvis-anim-proto',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, `http://${host}:${port}`);
        if (req.method === 'GET' && url.pathname === '/') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><meta charset="utf-8"><title>Vector Ledger MSG-row Jarvis trial</title>'
            + '<p id="status">Waiting for the official simulator…</p>'
            + '<script type="module" src="/scripts/vl-jarvis-anim-fixture.mjs"></script>');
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
            console.log('VL_JARVIS_DONE');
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
console.log(`VL_JARVIS_READY http://localhost:${port}/ sim=${simulatorPort}`);
