// Serve the isolated browser fixture, then collect frames from the official simulator.
import assert from 'node:assert/strict';
import { lookup } from 'node:dns/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from '../app/node_modules/vite/dist/node/index.js';
import sharp from 'sharp';

const { address: host } = await lookup('localhost', { family: 4 });
const port = Number(process.env.JARVIS_PROTO_PORT || 8807);
const simulatorPort = Number(process.env.JARVIS_SIM_PORT || 9917);
const output = fileURLToPath(new URL('../.local/jarvis-open/', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));
const frames = new Map();
await mkdir(output, { recursive: true });

async function screenshot(name) {
  assert.match(name, /^(hud|text|tile|hybrid)-[0-6]$/);
  const response = await fetch(`http://${host}:${simulatorPort}/api/screenshot/glasses`);
  assert.ok(response.ok, `Simulator screenshot: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const { width, height } = await sharp(bytes).metadata();
  assert.deepEqual([width, height], [576, 288]);
  frames.set(name, bytes);
  await writeFile(`${output}/${name}.png`, bytes);
}

async function frameStrip(result) {
  const { xPosition, yPosition, width, height } = result.caption;
  const groups = [['text', 'Native text', 5], ['tile', 'Small image', 3], ['hybrid', 'Text + image', 6]];
  const layers = [];
  const labels = [
    '<text x="24" y="34" font-size="24">Jarvis opens on Veil Meridian</text>',
    '<text x="24" y="60">Official G2 simulator · full HUD at left · caption crops in frame order</text>',
    '<text x="24" y="381">Full HUD · native caption open</text>',
    '<text x="634" y="381">Small-image trial uses three background quadrants and a dedicated tile</text>',
  ];
  const flat = name => sharp(frames.get(name)).flatten({ background: '#000000' });
  const last = await flat('text-5').raw().toBuffer();
  assert.ok(last.equals(await flat('hud-1').raw().toBuffer()), 'Paced and unpaced final frames differ');
  layers.push({ input: await flat('hud-1').png().toBuffer(), left: 24, top: 76 });
  layers.push({ input: await flat('tile-3').png().toBuffer(), left: 634, top: 76 });
  for (const [row, [name, label, count]] of groups.entries()) {
    const top = 426 + row * 85;
    labels.push(`<text x="24" y="${top - 10}">${label}</text>`);
    const background = await flat(`${name}-0`).raw().toBuffer();
    let previous;
    for (let index = 0; index <= count; index++) {
      const pixels = await flat(`${name}-${index}`).raw().toBuffer();
      for (let y = 0; y < 288; y++) {
        const line = y * 576 * 3;
        const [start, end] = y >= yPosition && y < yPosition + height
          ? [line + xPosition * 3, line + (xPosition + width) * 3] : [line, line];
        assert.ok(pixels.subarray(line, start).equals(background.subarray(line, start))
          && pixels.subarray(end, line + 576 * 3).equals(background.subarray(end, line + 576 * 3)),
        `${name} frame ${index} changed pixels outside the caption crop`);
      }
      const frame = await flat(`${name}-${index}`)
        .extract({ left: xPosition, top: yPosition, width, height }).png().toBuffer();
      assert.ok(!previous?.equals(frame), `${name} frame ${index} did not visibly change`);
      previous = frame;
      layers.push({ input: frame, left: 24 + (width + 8) * index, top });
      labels.push(`<text x="${24 + (width + 8) * index}" y="${top + height + 17}">${index ? `Frame ${index}` : 'Listening'}</text>`);
    }
  }
  const stripWidth = 1280;
  const stripHeight = 660;
  layers.push({ input: Buffer.from(
    `<svg width="${stripWidth}" height="${stripHeight}" xmlns="http://www.w3.org/2000/svg"><g fill="#dfece3" font-family="Arial" font-size="14">${labels.join('')}</g></svg>`),
  });
  await sharp({ create: { width: stripWidth, height: stripHeight, channels: 3, background: '#101814' } })
    .composite(layers).png().toFile(`${output}/frames.png`);
}

const server = await createServer({
  root,
  configFile: false,
  server: { host, port, strictPort: true, hmr: false, watch: { ignored: '**/.local/**' } },
  plugins: [{
    name: 'jarvis-open-prototype',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, `http://${host}:${port}`);
        if (req.method === 'GET' && url.pathname === '/') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><meta charset="utf-8"><title>Jarvis G2 trial</title>'
            + '<p id="status">Waiting for the official simulator…</p>'
            + '<script type="module" src="/scripts/jarvis-open-fixture.mjs"></script>');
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
            await frameStrip(result);
            console.log('Jarvis trial passed. Results and simulator frame strip are in .local/jarvis-open/.');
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
console.log(`Jarvis trial ready at http://localhost:${port}/ with simulator automation port ${simulatorPort}.`);
