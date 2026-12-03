// Re-capture AI Chat concerts slide on page 1 (Native + bar prefs already in the open simulator).
import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9909}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9339;
const preview = process.env.STORE_PREVIEW_PORT || '8793';
const out = '.local/site-hero-readable';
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
const CODES = { Enter: ['Enter', 13], Escape: ['Escape', 27] };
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

const prefs = 'list-text:blex14,reader-text:native,reader-font:native,reader-turn-bg:bar,reader-halo:off';
await cdp('Page.bringToFront');
await cdp('Page.navigate', { url: `http://127.0.0.1:${preview}/?code=demo&lang=en&prefs=${prefs}` });
await wait(5000);
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await wait(500);
await tap('#module-switch > button[data-module="ai"]');
await wait(1500);
await key('f', { ctrl: true });
await type('concert');
await wait(400);
await key('Escape');
await key('Enter');
await wait(2500);
// Land on page 1 of the answer.
for (let i = 0; i < 6; i++) await input('up', 250);
await wait(600);
const raw = join(out, '16-ai-chat-answer-raw.png');
await writeFile(raw, Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer()));
const opaque = join(out, 'opaque', '16-ai-chat-answer.png');
const r = spawnSync('python', ['-c', `
from PIL import Image
im = Image.open(r'''${raw}''').convert('RGBA')
bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
bg.alpha_composite(im)
bg.convert('RGB').save(r'''${opaque}''')
`], { encoding: 'utf8' });
if (r.status !== 0) throw new Error(r.stderr || r.stdout);
await copyFile(opaque, 'store/screenshots/16-ai-chat-answer.png');
await copyFile(opaque, 'site/img/glasses/16-ai-chat-answer.png');
console.log('wrote 16-ai-chat-answer.png');
socket.close();
