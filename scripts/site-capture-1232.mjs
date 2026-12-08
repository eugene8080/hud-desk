// Website and store captures for 1.0.232: the phone's Reader card (Clipped / Feed / PC Library tabs mirrored from the
// glasses). Same method as scripts/site-capture-165.mjs: the official G2 simulator WebView over CDP at 360 CSS px,
// dark, 2x DPR, invented store-preview data (scripts/store-preview.mjs), resized to 360 px wide and 256 colours.
//
// Start (named Orca terminals; CLAUDE.md Terminal policy):
//   node scripts/store-preview.mjs                      (port 8792; needs ffmpeg on PATH, see docs/website.md)
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9338'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8792/?code=demo&lang=en' --automation-port 9899
// then: ORCA_GLASS_SIMULATOR_PORT=9899 node scripts/site-capture-1232.mjs
// Writes store/screenshots/phone-reader.png and site/img/phone/phone-reader.png (+ the shot of the Feed tab).
import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9338;
const out = process.env.ORCA_GLASS_SITE_OUT || '.local/site-1232';
const WIDTH = 360;
const HEIGHT = 760;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const page = targets.find(target => target.type === 'page' && !target.url.startsWith('http://tauri.localhost'));
assert.ok(page, 'the app page in the simulator WebView');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
let nextId = 0;
const pending = new Map();
socket.on('message', raw => {
  const message = JSON.parse(String(raw));
  if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, message => (message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result)));
  socket.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) {
    throw new Error(`${expression.slice(0, 80)}: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  }
  return result.result.value;
}
async function tap(selector) {
  const box = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  assert.ok(box, `no ${selector}`);
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(500);
}
const scrollTo = y => evaluate(`window.scrollTo(0, ${y === 'end' ? 'document.documentElement.scrollHeight' : y}), true`);
const scrollToCard = (id, block = 'start') => evaluate(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({ block: '${block}' }), true`);
const setFold = (name, open) => evaluate(`(() => { const t = document.getElementById('${name}-toggle');
  if (t && (t.getAttribute('aria-expanded') === 'true') !== ${open}) t.click(); return t ? t.getAttribute('aria-expanded') : null; })()`);
const bar = module => `#module-switch > button[data-module="${module}"]`;
const py = code => {
  const r = spawnSync('python', ['-c', code], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'python failed');
  return r.stdout.trim();
};

async function phoneShot(name) {
  await wait(700);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(out, name);
  await writeFile(file, Buffer.from(data, 'base64'));
  console.log(file);
  return file;
}
function quantizePhone(src, dest) {
  const size = py(`
from PIL import Image
im = Image.open(r'''${src}''').convert('RGB')
w, h = im.size
if w != 360:
  im = im.resize((360, max(1, round(h * 360 / w))), Image.Resampling.LANCZOS)
im = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
im.save(r'''${dest}''', optimize=True)
print(im.size[0], im.size[1])
`);
  console.log(dest, size);
  return size.split(/\s+/).map(Number);
}
async function goto(url) {
  await cdp('Page.navigate', { url });
  await wait(4500);
  await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await wait(500);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
await goto('http://127.0.0.1:8792/?code=demo&lang=en');
for (const name of ['filters', 'mailbox', 'docs-add']) await setFold(name, false);

// Reader on the phone: the module bar's Reader button, then the card that draws the glasses' list.
// A fresh load can show 'Reader unavailable' until the module is entered again: Ctrl+1, then Ctrl+4.
for (const digit of ['1', '4']) {
  await fetch('http://127.0.0.1:8792/__store/keys', { method: 'POST', body: JSON.stringify({ key: digit, ctrl: true }) });
  await wait(2500);
}
// The glasses' tab row: down to it, one click moves PC Library -> Clipped (the saved tab on a fresh load is PC Library).
for (const action of ['down', 'click']) {
  await fetch(`http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9899}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  await wait(700);
}
await tap(bar('reader'));
await wait(2500);
await scrollTo(0);
await phoneShot('phone-reader-raw.png');
// Pick the Feed tab on the phone (a tap on the tab moves the glasses too), then put the card's heading near the top.
await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(el => /^Feed\b/.test((el.textContent || '').trim())); if (b) b.click(); return !!b; })()`);
await wait(2500);
await scrollTo(650);
await wait(500);
await phoneShot('phone-reader-docs-raw.png');
quantizePhone(join(out, 'phone-reader-docs-raw.png'), 'site/img/phone/phone-reader.png');
await copyFile('site/img/phone/phone-reader.png', 'store/screenshots/phone-reader.png');
socket.close();
