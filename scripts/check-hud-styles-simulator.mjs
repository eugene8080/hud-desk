// Check the store HUD on the official G2 simulator with ?code=demo&lang=en.
// Start a fresh simulator on the worktree's Vite server with the automation and WebView2 debug ports below.
// Captures go under .local; the raw cold-start PNG preserves the simulator alpha for the portal.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import WebSocket from 'ws';
import { analyzeAndGuardCapture } from './proto-vl-iris.mjs';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9907}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9337;
const out = process.env.ORCA_GLASS_HUD_OUT || '.local/hud-store-simulator';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const page = targets.find(t => t.type === 'page' && new URL(t.url).searchParams.get('code') === 'demo');
assert.ok(page, 'the app WebView is running Demo mode');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
let nextId = 0;
const pending = new Map();
socket.on('message', raw => {
  const m = JSON.parse(String(raw));
  const resolve = pending.get(m.id);
  if (resolve) {
    pending.delete(m.id);
    resolve(m);
  }
});
async function cdp(method, params = {}) {
  const id = ++nextId;
  const reply = new Promise(resolve => pending.set(id, resolve));
  socket.send(JSON.stringify({ id, method, params }));
  const result = await reply;
  assert.ok(!result.error, `${method}: ${JSON.stringify(result.error)}`);
  return result.result;
}
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description ?? r.exceptionDetails?.text);
  return r.result.value;
}
async function captureGlasses(name) {
  const response = await fetch(`${sim}/api/screenshot/glasses`);
  assert.ok(response.ok, `${name} screenshot: ${response.status}`);
  const raw = Buffer.from(await response.arrayBuffer());
  const flat = await sharp(raw).flatten({ background: '#000' }).png().toBuffer();
  // The ordinary startup view may have Jarvis off. Check the entire framebuffer for the blank guard.
  const { stats } = await analyzeAndGuardCapture(name, flat, null);
  console.log(name, stats);
  await writeFile(`${out}/${name}-flat.png`, flat);
  return raw;
}
async function input(action) {
  const response = await fetch(`${sim}/api/input`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }),
  });
  assert.ok(response.ok, `${action}: ${response.status}`);
  await wait(600);
}
try {
  await mkdir(out, { recursive: true });
  await wait(2000);
  const hud = await captureGlasses('vector-ledger');
  assert.equal((await sharp(hud).metadata()).hasAlpha, true);
  await writeFile(`${out}/vector-ledger.png`, hud);

  // The simulator exposes the G2 tap-then-hold context menu through this action.
  await input('context_menu');
  const menu = await captureGlasses('hud-long-press-menu');
  assert.notDeepEqual(menu, hud, 'the context menu changes the displayed frame');
  await input('double_click');

  const settings = await evaluate(`(() => {
    document.getElementById('tab-settings').click();
    const fold = document.getElementById('set-hud-fold');
    if (fold.hidden) document.getElementById('set-hud-toggle').click();
    const style = document.getElementById('hud-style');
    const controls = [...style.querySelectorAll('select')].map(select => select.getAttribute('aria-label'));
    const motionVisible = ['hud-motion-switch', 'imu-run'].map(id => document.getElementById(id).getClientRects().length > 0);
    const card = document.getElementById('hud-card');
    const r = card.getBoundingClientRect();
    return { controls, motionVisible, reset: document.getElementById('hud-reset').textContent,
      version: document.querySelector('#app-heading .ver').textContent,
      clip: { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height, scale: 1 } };
  })()`);
  assert.deepEqual(settings.controls, ['HUD text size', 'Night mode']);
  assert.deepEqual(settings.motionVisible, [false, false]);
  assert.match(settings.reset, /Reset to v1\.2/);
  console.log('Settings', settings.version, settings.controls, 'motion controls hidden');
  const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: settings.clip });
  await writeFile(`${out}/hud-settings.png`, Buffer.from(screenshot.data, 'base64'));
} finally {
  socket.close();
}
