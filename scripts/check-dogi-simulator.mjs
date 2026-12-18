// Dogi and Dogi Pixel on the official G2 simulator (2026-12-18): native 576x288 captures of the HUD home, the font page
// opened with Ctrl+Shift+F, a Messaging list, a chat and a Reader page, each in Dogi (8x8 monospace) and Dogi Pixel.
// Demo mode only (app/src/demo.ts): invented data, no bridge, no chat, no provider.
//
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5231 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9341'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5231/?code=demo' --automation-port 9931
// then: node scripts/check-dogi-simulator.mjs   (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_DOGI_OUT)
// The keys go through the WebView's DevTools protocol (Input.dispatchKeyEvent), as a Bluetooth keyboard gives the page.
// The font page is driven with the simulator's swipes ('down'/'up') and 'click'.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9931}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9341;
const out = process.env.ORCA_GLASS_DOGI_OUT || '.local/dogi-render';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
// Compare fonts: Native first, then the fonts largest first (app/src/fine-text.ts FONTS_BY_SIZE).
const FONTS = ['native', 'galmuri14', 'helv17', 'mssans20', 'cronyx17', 'roboto14', 'ark16', 'galmuri11', 'helv14', 'blex14',
  'ttyp15', 'fixed14', 'departure', 'fixed', 'terminus', 'gohu', 'dogi', 'dogipixel', 'scientifica'];
assert.equal(FONTS.indexOf('dogi'), 16);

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
const cdp = (method, params = {}) => new Promise(resolve => { const id = ++nextId; pending.set(id, resolve); socket.send(JSON.stringify({ id, method, params })); });
// Modifier bits of Input.dispatchKeyEvent: Alt 1, Ctrl 2, Meta 4, Shift 8.
async function key(name, { ctrl = false, shift = false } = {}) {
  const modifiers = (ctrl ? 2 : 0) | (shift ? 8 : 0);
  const code = name.length === 1 && /[a-z]/i.test(name) ? `Key${name.toUpperCase()}` : /^\d$/.test(name) ? `Digit${name}` : name === ',' ? 'Comma' : name;
  const vk = name === 'Escape' ? 27 : name === 'Enter' ? 13 : name === ',' ? 188 : name.length === 1 ? name.toUpperCase().charCodeAt(0) : 0;
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(200);
}
const input = async (action, pause = 300) => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok, `${action}: ${r.status}`);
  await wait(pause);
};
const saved = [];
async function shot(name) {
  await wait(1200);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  saved.push(file);
  console.log(file, png.length);
}

// Where the '>' marker is: Compare fonts draws it at x 4-11 on the row in use, and every label starts at x 14 or later, so
// ink in that column is the marker alone. True while it stands on the Native row (the top row, y < 30).
async function markerOnNative() {
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let top = 0, below = 0;
  for (let y = 2; y < info.height - 30; y++) for (let x = 4; x < 12; x++) if (data[(y * info.width + x) * info.channels + 3] > 0 && data[(y * info.width + x) * info.channels + 1] > 0) { if (y < 30) top++; else below++; }
  return top > 0 && below === 0;
}
// Ctrl+Shift+F opens the font page of the screen in front, with the '>' on the font in use. The simulator keeps the
// saved choice between runs, so the script does not guess it: it swipes up until the '>' is on Native (the list wraps),
// then down to `font`, then clicks; the screen it came from is drawn again in the new font.
async function chooseFont(font, label) {
  await key('F', { ctrl: true, shift: true });
  await shot(`${label}-font-page-opened-by-ctrl-shift-f.png`);
  let guard = 0;
  while (!(await markerOnNative())) { await input('up', 250); assert.ok(++guard < 25, 'the > never reached Native'); }
  for (let i = 0; i < FONTS.indexOf(font); i++) await input('down', 250);
  await wait(500);
  await shot(`${label}-font-page-on-${font}.png`);
  await input('click', 2500);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');

for (const [font, tag] of [['dogi', 'dogi'], ['dogipixel', 'dogipixel']]) {
  // HUD home: the menu font picked on its font page (Ctrl+Shift+F), then the HUD's own action list in that font.
  await key('0', { ctrl: true });
  await wait(2500);
  await shot(`${tag}-1-hud-home.png`);
  await chooseFont(font, `${tag}-1b-hud`);
  await shot(`${tag}-1c-hud-home-after-choice.png`);
  await key(',', { ctrl: true });
  await shot(`${tag}-2-hud-actions-list.png`);
  await key('Escape');
  // Messaging: the list in the menu font, then a chat (the reader font is picked from inside it).
  await key('3', { ctrl: true });
  await wait(2500);
  await shot(`${tag}-3-messaging-list.png`);
  // Row 0 is the module strip's row; Search, Filter, then the chats: three swipes down open the first chat.
  await input('down', 400); await input('down', 400); await input('down', 400);
  await input('click', 3000);
  await shot(`${tag}-4-chat-before-reader-font.png`);
  await chooseFont(font, `${tag}-4b-chat`);
  await shot(`${tag}-5-chat.png`);
  await input('double_click', 2000);
  // Reader module: the first article or document the demo has, in the reader font.
  await key('4', { ctrl: true });
  await wait(2500);
  await shot(`${tag}-6-reader-list.png`);
  // The cursor keeps its row between runs: back to the top, then two down is 'Trail maintenance handbook', the longest text.
  for (let i = 0; i < 6; i++) await input('up', 250);
  await input('down', 400); await input('down', 400);
  await input('click', 3500);
  await shot(`${tag}-7-reader-page.png`);
  await input('double_click', 2000);
}
socket.close();
console.log(JSON.stringify({ saved: saved.length, out }));
