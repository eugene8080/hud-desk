// The phone's 'On your glasses' preview as the ring (2026-12-10) on the official simulator: finger gestures on the
// preview canvas (CDP touch events, as a phone gives them) drive the glasses, and each step is saved as a picture of
// the preview. Demo data only (app/src/demo.ts): no bridge, no real provider.
//
// The page is the simulator's own WebView (Edge WebView2) at a 360 x 760 CSS px viewport, 2x, mobile, touch, dark,
// as scripts/check-phone-layout-simulator.mjs sets it. Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5203 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9336'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5203/?code=demo' --automation-port 9906
// then: node scripts/check-preview-gestures-simulator.mjs   (ORCA_GLASS_CDP_PORT, ORCA_GLASS_PREVIEW_GESTURES_OUT)
// Each step checks that the preview changed (or stayed) as the gesture should make it, and saves NN-name.png: the
// 'On your glasses' card, with the touch feedback where it shows. The run ends on the Coding list in native text.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';

const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9336;
const out = process.env.ORCA_GLASS_PREVIEW_GESTURES_OUT || '.local/preview-gestures';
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
  if (result.exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  return result.result.value;
}

// The preview canvas's drawn rectangle; a glasses point (576 x 288) to the page's CSS pixels.
const canvasRect = () => evaluate(`(() => { const r = document.getElementById('glasses-canvas').getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
let rect;
const at = (gx, gy) => ({ x: rect.left + gx * rect.width / 576, y: rect.top + gy * rect.height / 288 });
// What the preview shows now: a hash of the canvas's pixels (it is redrawn at most every 300 ms; STRIP_REDRAW_MS),
// without x 9-39: there a busy session's dot moves every 500 ms (MENU_DOTS), next to the cursor '>' at x 0-8.
// rowsOnly: the rows' text alone (x 40 on), without the cursor: the same page with the cursor elsewhere matches.
const preview = async (rowsOnly = false) => {
  await wait(800);
  const pixels = await evaluate(`(() => { const ctx = document.getElementById('glasses-canvas').getContext('2d');
    return [...(${rowsOnly} ? [] : ctx.getImageData(0, 0, 9, 288).data), ...ctx.getImageData(40, 0, 536, 288).data].join(','); })()`);
  return createHash('sha1').update(pixels).digest('hex').slice(0, 12);
};
const touch = (type, points) => cdp('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: p.x, y: p.y })) });
async function tap(gx, gy) {
  const p = at(gx, gy);
  await touch('touchStart', [p]);
  await wait(50);
  await touch('touchEnd', []);
}
async function doubleTap(gx, gy) {
  await tap(gx, gy);
  await wait(110);
  await tap(gx, gy);
}
async function swipe(gx, gy, dx, dy) {
  const from = at(gx, gy);
  await touch('touchStart', [from]);
  for (let i = 1; i <= 4; i++) { await wait(25); await touch('touchMove', [{ x: from.x + dx * i / 4, y: from.y + dy * i / 4 }]); }
  await touch('touchEnd', []);
}
// The 'On your glasses' card at 2x, with the touch feedback while it shows (shoot soon after the gesture).
async function shot(name, settle = 0) {
  if (settle) await wait(settle);
  const box = await evaluate(`(() => { const r = document.getElementById('glasses-strip').getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 }, captureBeyondViewport: false });
  const file = join(out, name);
  await writeFile(file, Buffer.from(data, 'base64'));
  console.log(file);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await cdp('Page.reload');
await wait(4000);
// Coding, the preview on, the page at its top.
await evaluate(`(() => { document.querySelector('#module-switch > button[data-module="coding"]').click(); window.scrollTo(0, 0); return true; })()`);
await wait(1500);
rect = await canvasRect();
console.log(JSON.stringify({ rect, hint: await evaluate("document.getElementById('glasses-swipe-hint').textContent"),
  touchAction: await evaluate("getComputedStyle(document.getElementById('glasses-canvas')).touchAction") }));
assert.equal(await evaluate("getComputedStyle(document.getElementById('glasses-canvas')).touchAction"), 'none');
const rows = { first: 28 + 13, row: n => 28 + (n - 1) * 27 + 13 }; // native text: row 0 is 28 px, then 27 px rows
const scrollY = () => evaluate('window.scrollY');

// 1. The Coding list.
const list = await preview();
await shot('01-coding-list.png');
// 2. Swipe down twice: the cursor moves two rows; the page does not scroll.
await swipe(300, 120, 0, 60);
await wait(300);
await swipe(300, 120, 0, 60);
await shot('02-swipe-down-twice.png', 150);
const moved = await preview();
assert.notEqual(moved, list, 'the cursor moved');
assert.equal(await scrollY(), 0, 'the page did not scroll');
// 3. Swipe up once: the cursor one row back.
await swipe(300, 160, 0, -60);
await shot('03-swipe-up.png', 150);
// 4. A tap on row 4: the cursor moves there, the session opens (the flash shows the row; shot during it).
await tap(300, rows.row(4));
await shot('04a-tap-row-4-flash.png', 330);
const opened = await preview();
assert.notEqual(opened, moved, 'a page opened');
await shot('04b-row-4-opened.png');
// 5. Double-tap: back to the list.
await doubleTap(288, 150);
await shot('05a-double-tap-ripple.png', 60);
const back = await preview();
assert.notEqual(back, opened, 'back on the list');
await shot('05b-back-on-list.png');
// 6. Hold: the long-press actions as a list on the glasses (shot while the finger is down: the held ring).
const p = at(288, 150);
await touch('touchStart', [p]);
await wait(900);
await shot('06a-hold-ring.png', 300);
await touch('touchEnd', []);
const menu = await preview();
assert.notEqual(menu, back, 'the menu list');
await shot('06b-hold-menu.png');
// 7. Double-tap leaves the menu.
await doubleTap(288, 150);
const afterMenu = await preview();
assert.equal(afterMenu, back, 'the list as it was');
const afterMenuRows = await preview(true);
// 8. A tap on row 0: the module strip; a left swipe moves along it; a double-tap closes it.
await tap(100, 14);
await wait(400);
const strip = await preview();
assert.notEqual(strip, afterMenu, 'the strip on row 0');
await shot('07-row-0-strip.png');
await swipe(300, 150, -80, 0);
const stripMoved = await preview();
assert.notEqual(stripMoved, strip, 'moved along the strip');
await shot('08-strip-swipe-left.png');
await doubleTap(288, 150);
// Row 0 as before (the cursor stays on row 0: the tap put it there, as the ring's click on row 0 needs).
const closed = await preview();
assert.notEqual(closed, stripMoved, 'the strip closed');
assert.equal(await preview(true), await (async () => afterMenuRows)(), 'the rows as before');
await shot('09-strip-closed.png');
// 9. A left swipe on the list: the demo's Coding list is one page ('1-3 of 3'), so nothing turns and no arrow shows.
await swipe(300, 150, -90, 0);
await shot('10-swipe-left-one-page.png', 120);
assert.equal(await preview(true), afterMenuRows, 'one page: nothing turned');
assert.equal(await scrollY(), 0, 'the page never scrolled');
console.log('preview gestures: all steps passed');
socket.close();
