// The Jarvis popup and HUD panel on the official G2 simulator (phase 3 of docs/jarvis-navigation.md, 2026-12-16).
// Against the wake-word fixture (scripts/simulator-fixture.mjs: demo data, no bridge, a fake wake word and transcriber,
// nothing sent anywhere). On each surface: a capture before the wake, one while the newest heard words show, one with
// the result (Not a navigation command), and one after the popup closed. The closed capture is compared with the one
// before: 0.00 means the page came back exactly (pixel pages resend their tiles; native pages are rebuilt at the same
// position). Captures go to ORCA_GLASS_JARVIS_OUT (default .local/jarvis-display/sim), flattened on black.
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   $env:ORCA_GLASS_SIM_SCENARIO='wake-word'; $env:ORCA_GLASS_SIM_PORT='8831'; node scripts/simulator-fixture.mjs
//   $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path (Get-Location) '.local/jarvis-display-webview'
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9351'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8831/?code=demo' --automation-port 9931 --no-glow
// then: node scripts/check-jarvis-display-simulator.mjs  (ORCA_GLASS_SIM_PORT, ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT)
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';

const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8831}`;
const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9931}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9351;
const out = process.env.ORCA_GLASS_JARVIS_OUT || '.local/jarvis-display/sim';
const only = process.env.ORCA_GLASS_JARVIS_ONLY?.split(',');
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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
async function logs(from = -1) {
  const response = await fetch(`${sim}/api/console`);
  assert.ok(response.ok, 'simulator console');
  return (await response.json()).entries.filter(entry => entry.id > from);
}
const lastLog = async () => (await logs()).at(-1)?.id ?? -1;
async function until(check, label, tries = 200) {
  for (let i = 0; i < tries; i++) {
    const result = await check();
    if (result) return result;
    await wait(75);
  }
  assert.fail(`the simulator did not show ${label}`);
}
async function shot(name) {
  const response = await fetch(`${sim}/api/screenshot/glasses`);
  assert.ok(response.ok, 'glasses capture');
  const png = await sharp(Buffer.from(await response.arrayBuffer())).flatten({ background: '#000' }).png().toBuffer();
  await writeFile(join(out, `${name}.png`), png);
  return png;
}
// Mean absolute difference of two captures, 0 to 255 per channel.
async function difference(a, b) {
  const [x, y] = await Promise.all([a, b].map(png => sharp(png).removeAlpha().raw().toBuffer()));
  assert.equal(x.length, y.length);
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
  return sum / x.length;
}
const timingLine = since => until(async () => (await logs(since)).find(entry => entry.message.startsWith('Hey Jarvis ')
  && entry.message.includes(' total=')), 'the command timing line');
async function say(phrase) {
  const since = await lastLog();
  const response = await fetch(`${fixture}/__fixture/wake?${new URLSearchParams({ command: phrase })}`, { method: 'POST' });
  assert.equal(response.status, 204);
  const line = await timingLine(since);
  await wait(2600); // Page writes, then any result or popup closes.
  return line.message;
}
async function key(name, code = name, vk = 13) {
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk });
  await wait(2500);
}
// Open the row downs rows below the module button (row 0).
async function open(downs) {
  for (let i = 0; i < downs; i++) {
    await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
    await wait(300);
  }
  await key('Enter');
}
async function choose(selector, value) {
  await evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(selector)});
    select.value = ${JSON.stringify(value)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait(2500);
}

const SENTENCE = 'please take me to the place where I keep all of my unread email messages from this morning';
const report = [];
// One wake on the surface on screen: words while speaking, the result, then the closed popup.
async function cycle(surface) {
  if (only && !only.some(name => surface.startsWith(name))) return;
  const before = await shot(`${surface}-0-before`);
  const since = await lastLog();
  const response = await fetch(`${fixture}/__fixture/wake?${new URLSearchParams({ command: `${SENTENCE} thanks`, preview: SENTENCE })}`,
    { method: 'POST' });
  assert.equal(response.status, 204);
  await wait(1700); // The preview arrives after about one second of capture.
  const words = await shot(`${surface}-1-words`);
  const line = await timingLine(since);
  await wait(250);
  const result = await shot(`${surface}-2-result`);
  await wait(3000); // The result shows for 1.5 s, then the popup closes.
  const closed = await shot(`${surface}-3-closed`);
  const entry = { surface, words: (await difference(words, before)).toFixed(2), result: (await difference(result, before)).toFixed(2),
    closed: (await difference(closed, before)).toFixed(2), line: line.message.slice(0, 60) };
  report.push(entry);
  console.log(JSON.stringify(entry));
}

await mkdir(out, { recursive: true });
const start = `${fixture}/?code=demo`;
if (page.url === start) await cdp('Page.reload'); else await cdp('Page.navigate', { url: start });
await until(() => evaluate(`/^Standby/.test(document.getElementById('wake-status')?.textContent ?? '')`), 'Standby');
await wait(1500);

try {
  // Native lists and readers.
  await say('open coding');
  await cycle('coding-list-native');
  await open(4);
  await cycle('coding-reader-native');
  await say('email');
  await cycle('email-list-native');
  await say('open reader');
  await cycle('reader-list-native');
  await open(2);
  await cycle('reader-page-native');
  await say('voice commands');
  await cycle('voice-help');
  await say('markets');
  await cycle('markets-list-native');
  await open(2);
  await cycle('markets-detail');
  // Pixel lists and readers (Terminus).
  await choose('#menu-font', 'terminus');
  await choose('#reader-font', 'terminus');
  await say('open coding');
  await cycle('coding-list-terminus');
  await open(4);
  await cycle('coding-reader-terminus');
  await choose('#menu-font', 'native');
  await choose('#reader-font', 'native');
  // The HUD keeps each style's panel in place.
  await say('go home');
  const styles = await evaluate(`(() => {
    document.getElementById('tab-settings').click();
    const fold = document.getElementById('set-hud-fold');
    if (fold.hidden) document.getElementById('set-hud-toggle').click();
    return [...document.querySelector('#hud-style select[aria-label="HUD style"]').options].map(option => option.value);
  })()`);
  for (const style of styles) {
    await choose('#hud-style select[aria-label="HUD style"]', style);
    await cycle(`hud-${style}`);
  }
} finally {
  console.log(JSON.stringify(report, null, 2));
  console.log(`Captures in ${out}.`);
  socket.close();
}
