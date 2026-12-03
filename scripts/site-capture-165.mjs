// Website 1.0.165 captures from the official G2 simulator WebView.
// Phone: 360 CSS px, dark, 2x DPR, resized to 360 px wide / 256 colours for site/img/phone.
// Glasses: opaque 576x288 on black for store/screenshots + site/img/glasses.
//
// Start (named Orca terminals; CLAUDE.md Terminal policy):
//   $env:STORE_PREVIEW_PORT='8792'; node scripts/store-preview.mjs
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5205 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9338'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8792/?code=demo&lang=en' --automation-port 9908
// then: node scripts/site-capture-165.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9908}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9338;
const out = process.env.ORCA_GLASS_SITE_OUT || '.local/site-165';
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
const CODES = {
  Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], Tab: ['Tab', 9],
  F3: ['F3', 114], Backspace: ['Backspace', 8], '/': ['Slash', 191],
};
async function key(name, { ctrl = false, shift = false } = {}) {
  const modifiers = (ctrl ? 2 : 0) | (shift ? 8 : 0);
  const [code, vk] = CODES[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
    : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
  const printable = name.length === 1 && !ctrl;
  await cdp('Input.dispatchKeyEvent', {
    type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
    ...(printable && { text: name, unmodifiedText: name }),
  });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(120);
}
const type = async text => { for (const ch of text) await key(ch); };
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
async function glassesShot(name) {
  await wait(900);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  console.log(file);
  return file;
}
function opaqueOnBlack(src, dest) {
  py(`
from PIL import Image
im = Image.open(r'''${src}''').convert('RGBA')
bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
bg.alpha_composite(im)
bg.convert('RGB').save(r'''${dest}''')
print(bg.size[0], bg.size[1])
`);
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
await mkdir(join(out, 'opaque'), { recursive: true });
await cdp('Page.bringToFront');

// ---- Store preview: phone redesign + calendar review ---------------------------------
await goto('http://127.0.0.1:8792/?code=demo&lang=en');
for (const name of ['filters', 'mailbox', 'docs-add']) await setFold(name, false);

await tap(bar('coding'));
await scrollTo(0);
await phoneShot('phone-companion-raw.png');

await tap('#tab-settings');
await scrollTo(0);
await phoneShot('phone-setup-raw.png');

// AI Chat settings card: open the first engine (Ollama / local).
const aiId = await evaluate(`(['ai-engines','ai-card','settings-ai'].find(id => document.getElementById(id)) || '')`);
console.log('ai card id:', aiId || '(none)');
if (aiId) {
  await scrollToCard(aiId, 'start');
  await evaluate(`(() => {
    const root = document.getElementById(${JSON.stringify(aiId)});
    const details = root && root.querySelector('details');
    if (details && !details.open) { details.open = true; details.dispatchEvent(new Event('toggle')); }
    const btn = root && root.querySelector('button[aria-expanded="false"]');
    if (btn) btn.click();
    return true;
  })()`);
  await wait(500);
  await phoneShot('phone-ai-chat-raw.png');
} else {
  throw new Error('store preview has no AI Chat settings card');
}

// Calendar review: open the dentist chat (proposed event opens the review page).
await tap(bar('ai'));
await wait(1500);
await evaluate(`(() => {
  const rows = [...document.querySelectorAll('#ai-list button, #ai-chats button, [data-id], .row')];
  const hit = rows.find(el => /dentist/i.test(el.textContent || ''));
  if (hit) { hit.click(); return hit.textContent.trim().slice(0, 80); }
  // Glasses-side: click first AI Chat list row via keyboard later.
  return null;
})()`);
await wait(800);
// Drive the glasses list: AI Chat module, open dentist.
await key('5', { ctrl: true });
await wait(2000);
// Prefer opening by typing find if available; else arrow to dentist and Enter.
await key('f', { ctrl: true });
await type('dentist');
await wait(400);
await key('Enter');
await wait(1500);
await glassesShot('37-calendar-review-raw.png');

const dims = {
  companion: quantizePhone(join(out, 'phone-companion-raw.png'), 'site/img/phone/phone-companion.png'),
  setup: quantizePhone(join(out, 'phone-setup-raw.png'), 'site/img/phone/phone-setup.png'),
  ai: quantizePhone(join(out, 'phone-ai-chat-raw.png'), 'site/img/phone/phone-ai-chat.png'),
};

// ---- Demo app: search results + '/' picker --------------------------------------------
await goto('http://127.0.0.1:5205/?code=demo&lang=en');

await key('2', { ctrl: true });
await wait(2000);
await key('f', { ctrl: true });
await type('survey');
await key('Enter');
await wait(800);
await glassesShot('35-search-results-raw.png');
await key('Escape');
await key('Escape');

await key('1', { ctrl: true });
await wait(1500);
await key('Enter');
await wait(1500);
await key('/');
await wait(800);
await glassesShot('36-slash-picker-raw.png');
await key('Escape');

for (const [raw, name] of [
  ['35-search-results-raw.png', '35-search-results.png'],
  ['36-slash-picker-raw.png', '36-slash-picker.png'],
  ['37-calendar-review-raw.png', '37-calendar-review.png'],
]) {
  const opaque = join(out, 'opaque', name);
  opaqueOnBlack(join(out, raw), opaque);
  await copyFile(opaque, join('store/screenshots', name));
  await copyFile(opaque, join('site/img/glasses', name));
  console.log('glasses', name);
}

await writeFile(join(out, 'dims.json'), JSON.stringify(dims, null, 2));
console.log('done', dims);
socket.close();
