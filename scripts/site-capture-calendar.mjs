import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';

const sim = 'http://127.0.0.1:9908';
const wait = ms => new Promise(r => setTimeout(r, ms));
const targets = await (await fetch('http://127.0.0.1:9338/json/list')).json();
const page = targets.find(t => t.type === 'page' && !t.url.startsWith('http://tauri.localhost'));
assert.ok(page);
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { socket.once('open', res); socket.once('error', rej); });
let nextId = 0;
const pending = new Map();
socket.on('message', raw => {
  const m = JSON.parse(String(raw));
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, m => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
  socket.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function tap(selector) {
  const box = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  assert.ok(box, selector);
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(500);
}

await mkdir('.local/site-165/opaque', { recursive: true });
await cdp('Page.bringToFront');
await cdp('Page.navigate', { url: 'http://127.0.0.1:8792/?code=demo&lang=en' });
await wait(5000);
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await tap('#module-switch > button[data-module="ai"]');
await wait(2000);

const list = await evaluate(`[...document.querySelectorAll('button, [role=button], a')].filter(el => /dentist|calendar|week|concert/i.test(el.textContent||'')).map(el => el.textContent.trim().replace(/\\s+/g,' ').slice(0,100))`);
console.log('candidates', list);

const opened = await evaluate(`(() => {
  const els = [...document.querySelectorAll('button, [role=button], a, li, .row')];
  const hit = els.find(el => /dentist/i.test(el.textContent || ''));
  if (!hit) return null;
  hit.scrollIntoView({ block: 'center' });
  hit.click();
  return hit.textContent.trim().replace(/\\s+/g, ' ').slice(0, 120);
})()`);
console.log('opened', opened);
await wait(3000);

const event = await evaluate(`document.getElementById('ai-event-what')?.textContent
  || document.getElementById('ai-event-body')?.innerText
  || document.getElementById('ai-event-card')?.innerText?.slice(0, 400)
  || ''`);
console.log('event', event);

const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
await writeFile('.local/site-165/37-calendar-review-raw.png', png);
const r = spawnSync('python', ['-c', `
from PIL import Image
im = Image.open(r'.local/site-165/37-calendar-review-raw.png').convert('RGBA')
bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
bg.alpha_composite(im)
bg.convert('RGB').save(r'.local/site-165/opaque/37-calendar-review.png')
`], { encoding: 'utf8' });
if (r.status) throw new Error(r.stderr || r.stdout);
await copyFile('.local/site-165/opaque/37-calendar-review.png', 'store/screenshots/37-calendar-review.png');
await copyFile('.local/site-165/opaque/37-calendar-review.png', 'site/img/glasses/37-calendar-review.png');
console.log('wrote calendar review');
socket.close();
