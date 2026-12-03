// Re-capture slash picker (demo) and calendar review (store preview) for the website.
import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9908}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9338;
const out = '.local/site-165';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const page = targets.find(target => target.type === 'page' && !target.url.startsWith('http://tauri.localhost'));
assert.ok(page);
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
  assert.ok(box, selector);
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(500);
}
const CODES = { Enter: ['Enter', 13], Escape: ['Escape', 27], '/': ['Slash', 191], Backspace: ['Backspace', 8] };
async function key(name, { ctrl = false } = {}) {
  const modifiers = ctrl ? 2 : 0;
  const [code, vk] = CODES[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
    : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
  const printable = name.length === 1 && !ctrl;
  await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
    ...(printable && { text: name, unmodifiedText: name }) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(120);
}
const type = async text => { for (const ch of text) await key(ch); };
const input = async (action, pause = 400) => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok, `${action}: ${r.status}`);
  await wait(pause);
};
async function glassesShot(name) {
  await wait(900);
  await writeFile(join(out, name), Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer()));
  console.log(name);
}
const opaqueOnBlack = (src, dest) => {
  const r = spawnSync('python', ['-c', `
from PIL import Image
im = Image.open(r'''${src}''').convert('RGBA')
bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
bg.alpha_composite(im)
bg.convert('RGB').save(r'''${dest}''')
`], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
};
const bar = module => `#module-switch > button[data-module="${module}"]`;

await mkdir(out, { recursive: true });
await mkdir(join(out, 'opaque'), { recursive: true });
await cdp('Page.bringToFront');

// ---- Slash picker (demo app) ----------------------------------------------------------
await cdp('Page.navigate', { url: 'http://127.0.0.1:5205/?code=demo&lang=en' });
await wait(5000);
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await wait(500);
await tap(bar('coding'));
await wait(1500);
// Find the Claude Code session that has slash commands, then open it.
await key('f', { ctrl: true });
await type('refactor');
await wait(500);
await key('Escape');
await key('Enter');
await wait(2500);
await key('/');
await wait(1200);
const reply = await evaluate(`document.getElementById('reply-text')?.value ?? ''`);
console.log('slash reply:', JSON.stringify(reply));
await glassesShot('36-slash-picker-raw.png');
await key('Escape');

// ---- Calendar review (store preview) --------------------------------------------------
await cdp('Page.navigate', { url: 'http://127.0.0.1:8792/?code=demo&lang=en' });
await wait(5000);
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await wait(500);
await tap(bar('ai'));
await wait(2000);
// Glasses: open AI Chat list (already), move to Dentist, click.
// Store preview puts dentist near the top. Use touchpad input on glasses.
await input('click', 1500); // open first/focused chat
await wait(2000);
let shotNote = await evaluate(`document.getElementById('ai-event-what')?.textContent || document.getElementById('ai-event-card')?.innerText?.slice(0,120) || ''`);
console.log('phone event card:', JSON.stringify(shotNote));
if (!/Dentist|calendar/i.test(shotNote)) {
  // Walk the AI list with glasses down+click a few times looking for dentist.
  await input('double_click', 800);
  await wait(800);
  for (let i = 0; i < 6; i++) {
    await input('down', 250);
  }
  await key('f', { ctrl: true });
  await type('dentist');
  await wait(400);
  await key('Escape');
  await key('Enter');
  await wait(2000);
  shotNote = await evaluate(`document.getElementById('ai-event-what')?.textContent || ''`);
  console.log('phone event after find:', JSON.stringify(shotNote));
}
await glassesShot('37-calendar-review-raw.png');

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
