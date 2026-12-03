// Re-capture the website hero (and other dense) glasses slides with larger text:
// Menu font Blex 8x19, Reader font Native, Background bar (no Tube scanline band), Halo off.
// Start store-preview + simulator first (see docs/website.md); this script only drives captures.
//
//   $env:STORE_PREVIEW_PORT='8793'; node scripts/store-preview.mjs
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9339'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe `
//     'http://127.0.0.1:8793/?code=demo&lang=en&prefs=list-text:blex14,reader-text:native,reader-font:native,reader-turn-bg:bar,reader-halo:off' `
//     --automation-port 9909
//   $env:ORCA_GLASS_SIMULATOR_PORT='9909'; $env:ORCA_GLASS_CDP_PORT='9339'; node scripts/site-capture-hero-readable.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9909}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9339;
const preview = process.env.STORE_PREVIEW_PORT || '8793';
const out = process.env.ORCA_GLASS_SITE_OUT || '.local/site-hero-readable';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const page = targets.find(target => target.type === 'page' && !target.url.startsWith('http://tauri.localhost'));
assert.ok(page, 'app page in the simulator WebView');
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
  Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40],
  Backspace: ['Backspace', 8],
};
async function key(name, { ctrl = false } = {}) {
  const modifiers = ctrl ? 2 : 0;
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
const bar = module => `#module-switch > button[data-module="${module}"]`;
const input = async (action, pause = 400) => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok, `${action}: ${r.status}`);
  await wait(pause);
};
async function glassesShot(name) {
  await wait(900);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  console.log(file, png.length);
  return file;
}
function opaqueOnBlack(src, dest) {
  const r = spawnSync('python', ['-c', `
from PIL import Image
im = Image.open(r'''${src}''').convert('RGBA')
bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
bg.alpha_composite(im)
bg.convert('RGB').save(r'''${dest}''')
print(bg.size[0], bg.size[1])
`], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'python failed');
  return r.stdout.trim();
}

await mkdir(out, { recursive: true });
await mkdir(join(out, 'opaque'), { recursive: true });
await cdp('Page.bringToFront');

const prefs = 'list-text:blex14,reader-text:native,reader-font:native,reader-turn-bg:bar,reader-halo:off';
const url = `http://127.0.0.1:${preview}/?code=demo&lang=en&prefs=${prefs}`;
await cdp('Page.navigate', { url });
await wait(5000);
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await wait(500);

// ---- Coding list (Blex menu; hero slide 1) ---------------------------------------------
await tap(bar('coding'));
await wait(1500);
await glassesShot('01-coding-list-raw.png');

// ---- Claude choices (hero slide 2) ----------------------------------------------------
await key('f', { ctrl: true });
await type('nightly');
await wait(400);
await key('Escape');
await key('Enter');
await wait(2000);
await input('click', 1200); // open the numbered choices list
await glassesShot('28-coding-choices-raw.png');
await input('double_click', 800);
await input('double_click', 800);

// ---- Email list (hero slide 3) --------------------------------------------------------
await tap(bar('email'));
await wait(1500);
await glassesShot('07-email-raw.png');

// ---- Messaging: Jo (hero slide 4) -----------------------------------------------------
await tap(bar('chat'));
await wait(1500);
await key('f', { ctrl: true });
await type('Jo');
await wait(400);
await key('Escape');
await key('Enter');
await wait(2000);
// Native text paginates: land on page 1 so the opening lines are in frame.
for (let i = 0; i < 4; i++) await input('up', 250);
await glassesShot('29-messaging-friends-raw.png');
await input('double_click', 800);

// ---- Messaging translate (feature rotator) --------------------------------------------
await key('f', { ctrl: true });
await type('Renovation');
await wait(400);
await key('Escape');
await key('Enter');
await wait(2000);
await glassesShot('11-messaging-translate-raw.png');
await input('double_click', 800);

// ---- Reader article (hero slide 5) ----------------------------------------------------
await tap(bar('reader'));
await wait(1500);
await key('f', { ctrl: true });
await type('quiet craft');
await wait(400);
await key('Escape');
await key('Enter');
await wait(2000);
await glassesShot('30-reader-article-raw.png');
await input('double_click', 800);

// ---- AI Chat concerts (hero slide 6) --------------------------------------------------
await tap(bar('ai'));
await wait(1500);
await key('f', { ctrl: true });
await type('concert');
await wait(400);
await key('Escape');
await key('Enter');
await wait(2500);
await glassesShot('16-ai-chat-answer-raw.png');
await input('double_click', 800);

// ---- Voice review (hero slide 8): open a coding session and long-press ----------------
await tap(bar('coding'));
await wait(1200);
await key('f', { ctrl: true });
await type('Architecture');
await wait(400);
await key('Escape');
await key('Enter');
await wait(1500);
await input('long_press', 600);
await wait(400);
await input('long_press_release', 2000);
await glassesShot('06-voice-raw.png');
await input('double_click', 700);
await input('double_click', 800);

// ---- Infographic AI Labels (hero slide 7): open from Reading group chat picture -------
await tap(bar('chat'));
await wait(1200);
await key('f', { ctrl: true });
await type('Reading');
await wait(400);
await key('Escape');
await key('Enter');
await wait(1500);
await input('click', 1200); // open the picture
await wait(800);
// Cycle to AI Labels (4th view): Original, Zoom, Readout, Labels.
for (let i = 0; i < 3; i++) await input('click', 700);
await glassesShot('34-infographic-labels-raw.png');

const names = [
  '01-coding-list.png',
  '28-coding-choices.png',
  '07-email.png',
  '29-messaging-friends.png',
  '11-messaging-translate.png',
  '30-reader-article.png',
  '16-ai-chat-answer.png',
  '06-voice.png',
  '34-infographic-labels.png',
];
for (const name of names) {
  const raw = name.replace(/\.png$/, '-raw.png');
  const opaque = join(out, 'opaque', name);
  opaqueOnBlack(join(out, raw), opaque);
  await copyFile(opaque, join('store/screenshots', name));
  await copyFile(opaque, join('site/img/glasses', name));
  console.log('wrote', name);
}
socket.close();
console.log('done');
