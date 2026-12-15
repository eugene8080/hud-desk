// Check the store HUD on the official G2 simulator with ?code=demo&lang=en.
// Start a fresh simulator on the worktree's Vite server with the automation and WebView2 debug ports below.
// Captures go under .local; raw HUD PNGs preserve simulator alpha for the portal.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import WebSocket from 'ws';
import { analyzeAndGuardCapture } from './proto-vl-iris.mjs';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9907}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9337;
const out = process.env.ORCA_GLASS_HUD_OUT || '.local/hud-store-simulator';
const released = [
  ['vector-ledger', 'Vector Ledger'], ['capital-maven', 'Capital Maven'], ['rain-archive', 'Archival Index'],
  ['smoked-optics', 'Smoked Optics'], ['phosphor-strata', 'Phosphor Strata'], ['veil-meridian', 'Veil Meridian'],
  ['prism-chassis', 'Prism Chassis'],
];
const unreleased = [['smoked-twin', 'Smoked Twin (Unreleased)'], ['sodium-haze', 'Sodium Haze (Unreleased)']];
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
  await input('down'); // Extra dimming is first, HUD style is second.
  await input('click');
  const picker = await captureGlasses('glasses-style-picker');
  assert.notDeepEqual(picker, menu, 'the style menu opens its picker');
  await input('down');
  await input('click');
  const capital = await captureGlasses('capital-maven');
  assert.notDeepEqual(capital, hud, 'Capital Maven renders a different HUD');
  assert.equal((await sharp(capital).metadata()).hasAlpha, true);
  await writeFile(`${out}/capital-maven.png`, capital);

  const settings = await evaluate(`(() => {
    document.getElementById('tab-settings').click();
    const fold = document.getElementById('set-hud-fold');
    if (fold.hidden) document.getElementById('set-hud-toggle').click();
    const style = document.getElementById('hud-style');
    const controls = [...style.querySelectorAll('select')].map(select => select.getAttribute('aria-label'));
    const picker = style.querySelector('select[aria-label="HUD style"]');
    const motionVisible = ['hud-motion-switch', 'imu-run'].map(id => document.getElementById(id).getClientRects().length > 0);
    const card = document.getElementById('hud-card');
    const r = card.getBoundingClientRect();
    return { controls, motionVisible,
      options: [...picker.options].map(option => [option.value, option.textContent]), selected: picker.value,
      version: document.querySelector('#app-heading .ver').textContent,
      clip: { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height, scale: 1 } };
  })()`);
  assert.deepEqual(settings.controls, ['HUD style', 'HUD text size', 'Night mode']);
  assert.deepEqual(settings.options, released);
  assert.equal(settings.selected, 'capital-maven', 'glasses selection updates phone Settings');
  assert.deepEqual(settings.motionVisible, [false, false]);
  console.log('Settings', settings.version, settings.options, 'selected', settings.selected, 'motion controls hidden');
  const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: settings.clip });
  await writeFile(`${out}/hud-settings.png`, Buffer.from(screenshot.data, 'base64'));
  await evaluate(`(() => {
    const picker = document.querySelector('#hud-style select[aria-label="HUD style"]');
    picker.value = 'vector-ledger';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait(1200);
  const restored = await captureGlasses('vector-ledger-restored');
  assert.notDeepEqual(restored, capital, 'the phone picker restores the Vector Ledger HUD');

  const readHudSettings = () => evaluate(`(() => {
    const picker = document.querySelector('#hud-style select[aria-label="HUD style"]');
    return { options: [...picker.options].map(option => [option.value, option.textContent]), selected: picker.value,
      motionVisible: ['hud-motion-switch', 'imu-run'].map(id => document.getElementById(id).getClientRects().length > 0) };
  })()`);
  const setUnreleased = on => evaluate(`(async () => {
    const help = document.getElementById('set-help-fold');
    if (help.hidden) document.getElementById('set-help-toggle').click();
    help.querySelector('details.settings-advanced').open = true;
    const toggle = document.getElementById('show-unreleased-hud-styles');
    toggle.checked = ${on};
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; toggle.disabled && i < 60; i++) await new Promise(resolve => setTimeout(resolve, 100));
    return !toggle.disabled;
  })()`);
  assert.equal(await setUnreleased(true), true, 'developer switch finished saving');
  assert.deepEqual((await readHudSettings()).options, [...released, ...unreleased]);
  await input('context_menu');
  await input('down');
  await input('click');
  await captureGlasses('glasses-style-picker-unreleased');
  await input('double_click');
  await evaluate(`(() => {
    const picker = document.querySelector('#hud-style select[aria-label="HUD style"]');
    picker.value = 'sodium-haze';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait(1200);
  assert.deepEqual(await readHudSettings(), { options: [...released, ...unreleased], selected: 'sodium-haze', motionVisible: [true, true] });
  assert.equal(await setUnreleased(false), true, 'developer switch finished saving');
  assert.deepEqual(await readHudSettings(), { options: released, selected: 'vector-ledger', motionVisible: [false, false] });
  console.log('Developer switch adds two labelled styles, then restores the seven-style picker and hides motion controls.');
} finally {
  socket.close();
}
