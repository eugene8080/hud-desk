// Fix three website captures: Settings connection card, '/' slash picker, calendar review (no add).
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
assert.ok(page, 'app page');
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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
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
const CODES = { Enter: ['Enter', 13], Escape: ['Escape', 27], '/': ['Slash', 191] };
async function key(name, { ctrl = false } = {}) {
  const modifiers = ctrl ? 2 : 0;
  const [code, vk] = CODES[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
    : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
  const printable = name.length === 1 && !ctrl;
  await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
    ...(printable && { text: name, unmodifiedText: name }) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(150);
}
const type = async text => { for (const ch of text) await key(ch); };
const bar = module => `#module-switch > button[data-module="${module}"]`;
const scrollTo = y => evaluate(`window.scrollTo(0, ${y}), true`);
const py = code => {
  const r = spawnSync('python', ['-c', code], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'python failed');
  return r.stdout.trim();
};
async function phoneShot(name) {
  await wait(700);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(join(out, name), Buffer.from(data, 'base64'));
  console.log(name);
}
async function glassesShot(name) {
  await wait(900);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  await writeFile(join(out, name), png);
  console.log(name);
}
function opaqueOnBlack(src, dest) {
  py(`
from PIL import Image
im = Image.open(r'''${src}''').convert('RGBA')
bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
bg.alpha_composite(im)
bg.convert('RGB').save(r'''${dest}''')
`);
}
function quantizePhone(src, dest) {
  console.log(dest, py(`
from PIL import Image
im = Image.open(r'''${src}''').convert('RGB')
w, h = im.size
if w != 360: im = im.resize((360, max(1, round(h * 360 / w))), Image.Resampling.LANCZOS)
im.quantize(colors=256, method=Image.Quantize.MEDIANCUT).save(r'''${dest}''', optimize=True)
print(im.size[0], im.size[1])
`));
}

await mkdir(out, { recursive: true });
await mkdir(join(out, 'opaque'), { recursive: true });
await cdp('Page.bringToFront');

// Settings connection / Demo at top (store preview).
await cdp('Page.navigate', { url: 'http://127.0.0.1:8792/?code=demo&lang=en' });
await wait(4500);
await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await wait(500);
await tap('#tab-settings');
await scrollTo(0);
await phoneShot('phone-setup-raw.png');
quantizePhone(join(out, 'phone-setup-raw.png'), 'site/img/phone/phone-setup.png');

// Calendar review: open dentist chat on glasses; do not tap Add.
await tap(bar('ai'));
await wait(1500);
await key('5', { ctrl: true });
await wait(2000);
// Open the first AI chat row (dentist is near the top of store preview).
await key('Enter');
await wait(2000);
let label = await evaluate(`document.body?.innerText?.slice(0,200) || ''`);
console.log('after open:', JSON.stringify(label).slice(0, 120));
// If not on review, try find.
if (!/Add to your calendar|Dentist/i.test(label)) {
  await key('Escape');
  await wait(400);
  await key('f', { ctrl: true });
  await type('dentist');
  await key('Enter');
  await wait(1500);
}
await glassesShot('37-calendar-review-raw.png');

// Slash picker from the demo app.
await cdp('Page.navigate', { url: 'http://127.0.0.1:5205/?code=demo&lang=en' });
await wait(4500);
await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
await wait(500);
await key('1', { ctrl: true });
await wait(2000);
// Open first session (waiting Claude Code).
await key('Enter');
await wait(2000);
await key('/');
await wait(1200);
label = await evaluate(`document.getElementById('reply-text')?.value || document.querySelector('#composer textarea')?.value || ''`);
console.log('reply after slash:', JSON.stringify(label));
await glassesShot('36-slash-picker-raw.png');

for (const [raw, name] of [
  ['36-slash-picker-raw.png', '36-slash-picker.png'],
  ['37-calendar-review-raw.png', '37-calendar-review.png'],
]) {
  const opaque = join(out, 'opaque', name);
  opaqueOnBlack(join(out, raw), opaque);
  await copyFile(opaque, join('store/screenshots', name));
  await copyFile(opaque, join('site/img/glasses', name));
  console.log('wrote', name);
}
socket.close();
