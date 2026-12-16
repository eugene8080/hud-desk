// Serves a standalone synthetic Even Hub page. Hardware mode binds only the chosen
// interface and serves the two bundled assets, with no bridge, app state, or capture API.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { build } from '../app/node_modules/vite/dist/node/index.js';

const args = process.argv.slice(2);
const hardware = args[0] === '--hardware';
if (args.length !== (hardware ? 2 : 0) || (hardware && isIP(args[1]) !== 4)) {
  throw new Error('Usage: node scripts/jarvis-popup-spike.mjs [--hardware <LAN IPv4>]');
}
const host = hardware ? args[1] : '127.0.0.1';
const port = Number(process.env.JARVIS_POPUP_PORT ?? 8814);
const simPort = Number(process.env.JARVIS_POPUP_SIM_PORT ?? 9924);
for (const value of [port, simPort]) assert.ok(Number.isInteger(value) && value > 0 && value < 65536, 'Invalid port');
const origin = `http://${host}:${port}`;
const out = new URL('../.local/jarvis-popup-spike/', import.meta.url);
const assets = new Map();
const frameNames = new Set([
  'native-baseline', 'native-empty', 'native-text-0', 'native-text-1', 'native-text-2', 'native-text-3',
  'native-cleared', 'image-unwritten', 'image-black', 'image-bordered', 'image-text', 'image-result',
  'image-text-cleared', 'image-clear-attempt', 'native-rebuilt',
  'pixel-baseline', 'pixel-center', 'pixel-center-restored', 'pixel-one-tile', 'pixel-one-tile-restored',
]);
const frames = new Map();

const bundle = await build({
  configFile: false,
  build: {
    target: 'esnext',
    write: false,
    rollupOptions: {
      input: fileURLToPath(new URL('./jarvis-popup-fixture.mjs', import.meta.url)),
      output: { entryFileNames: 'fixture.js', codeSplitting: false },
    },
  },
});
assert.ok(!Array.isArray(bundle) && 'output' in bundle, 'Expected a single fixture bundle');
for (const output of bundle.output) {
  assert.equal(output.type, 'chunk', 'Expected JavaScript only');
  assets.set(`/${output.fileName}`, output.code);
}
assert.ok(assets.has('/fixture.js'));
if (!hardware) await mkdir(out, { recursive: true });

async function capture(name) {
  assert.ok(frameNames.has(name), 'Unknown frame name');
  const response = await fetch(`http://127.0.0.1:${simPort}/api/screenshot/glasses`);
  assert.ok(response.ok, `Simulator screenshot ${name}: ${response.status}`);
  const flat = await sharp(Buffer.from(await response.arrayBuffer()))
    .flatten({ background: '#000' }).removeAlpha().png().toBuffer();
  const { data, info } = await sharp(flat).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [576, 288, 3]);
  frames.set(name, data);
  await writeFile(new URL(`${name}.png`, out), flat);
}

function compare(a, b, rect) {
  const { xPosition, yPosition, width, height } = rect;
  const before = frames.get(a);
  const after = frames.get(b);
  const stats = { outsideChanged: 0, insideChanged: 0, insideLitBefore: 0, insideLitAfter: 0, insideLitUnchanged: 0 };
  for (let pixel = 0; pixel < 576 * 288; pixel++) {
    const x = pixel % 576;
    const y = Math.floor(pixel / 576);
    const i = pixel * 3;
    const changed = before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2];
    const inside = x >= xPosition && x < xPosition + width && y >= yPosition && y < yPosition + height;
    if (inside) {
      const beforeLit = before[i + 1] > 0;
      const afterLit = after[i + 1] > 0;
      stats.insideLitBefore += Number(beforeLit);
      stats.insideLitAfter += Number(afterLit);
      stats.insideLitUnchanged += Number(beforeLit && afterLit && !changed);
      stats.insideChanged += Number(changed);
    } else {
      stats.outsideChanged += Number(changed);
    }
  }
  return stats;
}

async function record(results) {
  assert.ok([...frameNames].every(name => frames.has(name)), 'Capture is incomplete');
  const { center, pixels } = results;
  const interior = {
    xPosition: center.xPosition + 2, yPosition: center.yPosition + 2,
    width: center.width - 4, height: center.height - 4,
  };
  results.native = {
    empty: compare('native-baseline', 'native-empty', center),
    emptyInterior: compare('native-baseline', 'native-empty', interior),
    textUpdates: Array.from({ length: 4 }, (_, i) =>
      compare(i === 0 ? 'native-empty' : `native-text-${i - 1}`, `native-text-${i}`, center)),
    cleared: compare('native-empty', 'native-cleared', center),
    imageUnwritten: compare('native-baseline', 'image-unwritten', center),
    blackImage: compare('native-baseline', 'image-black', center),
    imageText: compare('image-bordered', 'image-text', center),
    imageResult: compare('image-text', 'image-result', center),
    imageTextCleared: compare('image-bordered', 'image-text-cleared', center),
    imageClearAttempt: compare('native-baseline', 'image-clear-attempt', center),
    rebuilt: compare('native-baseline', 'native-rebuilt', center),
  };
  assert.ok(results.native.empty.insideLitBefore > 100, 'Native body lacks pixels behind the popup');
  assert.ok(results.native.textUpdates.every(frame => frame.insideChanged > 0), 'Native text frame did not change');
  assert.ok(results.native.imageText.insideChanged > 0 && results.native.imageResult.insideChanged > 0,
    'Text above backing did not change');
  assert.equal(results.native.rebuilt.insideChanged + results.native.rebuilt.outsideChanged, 0,
    'Rebuilt native baseline differs');
  for (const [name, trial] of Object.entries(pixels)) {
    assert.equal(trial.tiles.length, name === 'center' ? 4 : 1);
    trial.activeDiff = compare('pixel-baseline', `pixel-${name}`, trial.rect);
    trial.restoredDiff = compare('pixel-baseline', `pixel-${name}-restored`, trial.rect);
    assert.ok(trial.activeDiff.insideChanged > 0 && trial.activeDiff.outsideChanged === 0, `${name} repaint bounds`);
    assert.equal(trial.restoredDiff.insideChanged + trial.restoredDiff.outsideChanged, 0, `${name} restore`);
  }
  await writeFile(new URL('results.json', out), JSON.stringify(results, null, 2) + '\n');
  console.log('G2 simulator capture complete. See .local/jarvis-popup-spike/.');
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, origin);
    if (request.method === 'GET' && url.pathname === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><html lang="en"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Jarvis popup test</title><body data-mode="${hardware ? 'hardware' : 'simulator'}">
        <h1>Jarvis popup test</h1><p id="status">Waiting for the Even Hub bridge…</p>
        <button id="next" hidden></button><script type="module" src="/fixture.js"></script></body></html>`);
    } else if (request.method === 'GET' && assets.has(url.pathname)) {
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      response.end(assets.get(url.pathname));
    } else if (!hardware && request.method === 'POST' && url.pathname === '/capture') {
      await capture(url.searchParams.get('name'));
      response.end('OK');
    } else if (!hardware && request.method === 'POST' && url.pathname === '/results') {
      const chunks = [];
      let total = 0;
      for await (const chunk of request) {
        total += chunk.length;
        assert.ok(total <= 16_384, 'Timing result is too large');
        chunks.push(chunk);
      }
      await record(JSON.parse(Buffer.concat(chunks).toString()));
      response.end('OK');
    } else {
      response.writeHead(404).end();
    }
  } catch (error) {
    console.error(error);
    response.writeHead(500).end(error.message);
  }
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, host, resolve);
});
console.log(`Jarvis popup test ready at ${origin}/`);
if (hardware) {
  const cli = fileURLToPath(new URL('../app/node_modules/@evenrealities/evenhub-cli/main.js', import.meta.url));
  execFile(process.execPath, [cli, 'qr', '--url', `${origin}/`], (error, stdout, stderr) => {
    if (error) console.error(stderr || error.message);
    else console.log(stdout);
  });
}
