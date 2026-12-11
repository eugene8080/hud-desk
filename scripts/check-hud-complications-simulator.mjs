// HUD home complications on the official G2 simulator (2026-12-11, worker hud-complications): Demo mode (invented
// data). The phone's Settings > HUD home card is driven through the simulator WebView's DevTools port (the same
// selects a user changes), then the glasses picture is saved: a changed ticker (from the Demo watchlist) and exchange,
// a weather slot, a battery slot, and 'Reset to v1.2'. It also reports, for this WebView only, whether
// navigator.geolocation and navigator.getBattery exist and whether a request to Open-Meteo is allowed.
//
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5207 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9337'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5207/?code=demo' --automation-port 9907
// then: node scripts/check-hud-complications-simulator.mjs  (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_HUD_OUT)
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
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function shot(name) {
  await wait(1500);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  await writeFile(`${out}/${name}.png`, png);
  const hash = createHash('sha1').update(png).digest('hex').slice(0, 12);
  console.log(`${name}.png ${png.length} B ${hash}`);
  return hash;
}
// Pick an option in a slot's n-th select (0: the field, 1: its choice), as a user does.
const pick = (slot, n, value) => evaluate(`(() => {
  const sel = document.querySelectorAll('#hud-slots [data-slot="${slot}"] select')[${n}];
  if (!sel) throw new Error('no select ${slot}/${n}');
  sel.value = ${JSON.stringify(value)};
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return sel.value;
})()`);

await mkdir(out, { recursive: true });
await wait(2000);
// Start from the design itself.
await evaluate(`document.getElementById('hud-reset')?.click(), true`);
const v1 = await shot('11-complications-v1');
const options = await evaluate(`[...document.querySelectorAll('#hud-slots [data-slot="nvda"] select')[1].options].map(o => o.value)`);
const pickTicker = options.find(v => v && v !== '*type*' && !/NVDA/.test(v));
assert.ok(pickTicker, `a Demo watchlist symbol (${options.join(', ')})`);
await pick('nvda', 1, pickTicker);
await pick('nvdac', 1, pickTicker);
await pick('nyse', 1, 'TSE');
const changed = await shot('12-ticker-and-exchange');
assert.notEqual(changed, v1, 'the ticker and exchange changed on the glasses');
await pick('spx', 0, 'weather.temp');
await pick('ndx', 0, 'battery.glasses');
await pick('hsi', 0, 'weather.cond');
await pick('hkex', 0, 'battery.phone').catch(() => null);
await shot('13-weather-and-battery');
const card = await evaluate(`[...document.querySelectorAll('#hud-slots .hud-slot-t')].map(n => n.textContent)`);
console.log(card.join('\n'));
// What this WebView offers (the simulator's, not the Even app's on a phone).
const env = await evaluate(`(async () => ({
  geolocation: !!navigator.geolocation, battery: typeof navigator.getBattery === 'function',
  openMeteo: await fetch('https://api.open-meteo.com/v1/forecast?latitude=51.51&longitude=-0.13&current=temperature_2m').then(r => r.status, e => 'refused: ' + e.message),
}))()`);
console.log('WebView:', JSON.stringify(env));
await evaluate(`document.getElementById('hud-reset')?.click(), true`);
const back = await shot('14-reset-to-v1');
assert.equal(back, v1, 'Reset to v1.2 draws the design again');
socket.close();
