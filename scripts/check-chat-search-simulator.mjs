// Messaging Search on the official simulator (2026-12-18; docs/search.md, "Messaging: the Search row"): renders of the
// Messaging list with the Search row idle, a typed query filtering the list, and a query that matches nothing. Demo data
// only (app/src/demo.ts): no bridge, no chat. Same set-up as scripts/check-list-find-simulator.mjs: start, in named Orca
// terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5199 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9334'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5199/?code=demo' --automation-port 9904
// then: node scripts/check-chat-search-simulator.mjs   (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_CHAT_SEARCH_OUT)
// The keys go through the WebView's DevTools protocol (Input.dispatchKeyEvent), as a Bluetooth keyboard gives the page.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9904}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9334;
const out = process.env.ORCA_GLASS_CHAT_SEARCH_OUT || '.local/chat-search';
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
const cdp = (method, params = {}) => new Promise(resolve => { const id = ++nextId; pending.set(id, resolve); socket.send(JSON.stringify({ id, method, params })); });

const CODES = { Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38], Backspace: ['Backspace', 8] };
// One key: keydown and keyup with the fields a keyboard sends. ctrl: modifier 2.
async function key(name, { ctrl = false } = {}) {
  const modifiers = ctrl ? 2 : 0;
  const [code, vk] = CODES[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
    : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : name === ' ' ? ['Space', 32] : ['', 0]);
  const printable = name.length === 1 && !ctrl;
  await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
    ...(printable && { text: name, unmodifiedText: name }) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(120);
}
const type = async text => { for (const ch of text) await key(ch); };
async function shot(name) {
  await wait(1000);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  console.log(file);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
// Messaging (Ctrl+3): the Search row above Filter, then the chats.
await key('3', { ctrl: true });
await wait(2500);
await shot('1-messaging-search-row.png');
// Ctrl+F: the cursor goes to the row; each key filters the list.
await key('f', { ctrl: true });
await shot('2-search-focused.png');
await type('gro');
await shot('3-search-typed-gro.png');
// Down moves into the filtered list.
await key('Enter');
await shot('4-search-in-list.png');
// Up, Up: the Search row with its two targets (Search box, Clear); Enter offers them, Down moves the bracket to Clear.
await key('ArrowUp'); await key('ArrowUp');
await shot('4b-search-row-active.png');
await key('Enter');
await shot('4c-search-two-targets.png');
await key('ArrowDown');
await shot('4d-search-clear-target.png');
await key('Enter');
await shot('4e-search-cleared-by-clear.png');
await key('Enter'); // offers nothing now: the row is the hint again
await key('Escape');
await key('f', { ctrl: true });
await type('gro');
await key('Enter');
// A query that matches nothing: the sentence and Try again.
await key('f', { ctrl: true });
for (let i = 0; i < 3; i++) await key('Backspace');
await type('qzx');
await shot('5-search-no-match.png');
// Esc clears the search.
await key('Escape');
await shot('6-search-cleared.png');
socket.close();
