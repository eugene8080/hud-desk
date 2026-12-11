// HUD styles on the official G2 simulator (2026-12-11): Demo mode, Settings > HUD home's 'HUD style' picker driven
// through the simulator WebView's DevTools port, one glasses picture per registered style, then back to the first.
// Start the dev server and the simulator as in scripts/check-hud-complications-simulator.mjs, then:
//   node scripts/check-hud-styles-simulator.mjs   (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_HUD_OUT)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9907}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9337;
const out = process.env.ORCA_GLASS_HUD_OUT || '.local/hud-home-v1';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
const page = targets.find(t => t.type === 'page' && !t.url.startsWith('http://tauri.localhost'));
assert.ok(page, 'the app page in the simulator WebView');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
let nextId = 0;
const pending = new Map();
socket.on('message', raw => { const m = JSON.parse(String(raw)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, m => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
await mkdir(out, { recursive: true });
const ids = await evaluate(`[...document.querySelectorAll('#hud-style select option')].map(o => o.value)`);
assert.ok(ids.length >= 2, `styles offered: ${ids.join(', ')}`);
const hashes = [];
for (const id of ids) {
  await evaluate(`(() => { const s = document.querySelector('#hud-style select'); s.value = ${JSON.stringify(id)}; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
  await wait(2500);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  await writeFile(`${out}/style-${id}.png`, png);
  hashes.push(createHash('sha1').update(png).digest('hex').slice(0, 12));
  console.log(`style-${id}.png ${png.length} B ${hashes.at(-1)}`, await evaluate(`document.getElementById('hud-reset').textContent`));
}
assert.equal(new Set(hashes).size, ids.length, 'each style draws its own picture');
await evaluate(`(() => { const s = document.querySelector('#hud-style select'); s.value = ${JSON.stringify(ids[0])}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
socket.close();
