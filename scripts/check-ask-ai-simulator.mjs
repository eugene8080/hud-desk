// Ask AI and the Claude / Codex engines on the official G2 simulator (2026-12-18; docs/ai-chat.md 'Engines and tool
// switches', 'Ask AI entry'). Captures: the Select models engine picker (Ollama, Claude, Codex), the Messaging list's
// long-press actions with Ask AI, the Ask AI page opened from that list, a question answered there, and Ask AI on a
// Markets company page. Fixture data only: the simulator fixture's demo modules and, with ORCA_GLASS_SIM_AI=1, the
// bridge's own AI Chat routes with a fake provider (scripts/simulator-fixture.mjs aiFixture); nothing leaves the PC.
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   $env:ORCA_GLASS_SIM_AI='1'; $env:ORCA_GLASS_SIM_PORT='8831'; node scripts/simulator-fixture.mjs
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9361'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8831/?code=demo&lang=en' --automation-port 9941
// then: node scripts/check-ask-ai-simulator.mjs   (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_ASK_AI_OUT)
// The keys go through the WebView's DevTools protocol (Input.dispatchKeyEvent), as a Bluetooth keyboard gives the page.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9941}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9361;
const out = process.env.ORCA_GLASS_ASK_AI_OUT || '.local/ask-ai';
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

const CODES = { Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38], Tab: ['Tab', 9], ',': ['Comma', 188] };
// One key: keydown and keyup with the fields a keyboard sends. ctrl: modifier 2.
async function key(name, { ctrl = false } = {}) {
  const modifiers = ctrl ? 2 : 0;
  const [code, vk] = CODES[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
    : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : name === ' ' ? ['Space', 32] : ['', 0]);
  const printable = name.length === 1 && !ctrl && name !== ',';
  await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
    ...(printable && { text: name, unmodifiedText: name }) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(150);
}
const type = async text => { for (const ch of text) await key(ch); };
const shots = [];
async function shot(name, settle = 1200) {
  await wait(settle);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  shots.push(file);
  console.log(file);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
// A fresh start, so the page has the fixture's current API module.
await cdp('Page.reload', { ignoreCache: true });
await wait(9000);
// AI Chat (Ctrl+5): Select models (row 1) opens the engine picker: Ollama, Claude, Codex.
await key('5', { ctrl: true });
await wait(2500);
await key('ArrowUp');
await key('Enter');
await shot('1-engine-picker.png');
await key('Escape');
await wait(800);
// Messaging (Ctrl+3): Ctrl+, lists its long-press actions, Ask AI among them.
await key('3', { ctrl: true });
await wait(2500);
await key(',', { ctrl: true });
await shot('2-messaging-actions.png');
await key('Escape');
await wait(800);
// Ctrl+I on the list: the Ask AI chat page about the rows on screen (a draft until a question).
await key('i', { ctrl: true });
await shot('3-messaging-ask-ai.png');
// A typed question (r opens the reply draft; Enter reviews; Enter sends), then the fixture's answer.
await key('r');
await type('Which chats need a reply?');
await key('Enter');
await wait(600);
await key('Enter');
await shot('4-messaging-ask-ai-answer.png', 3500);
await key('Escape');
await wait(1000);
// Markets: Tab from AI Chat (the module after it), the first stock, then Ctrl+I on its company page.
await key('5', { ctrl: true });
await wait(2000);
await key('Tab');
await wait(2500);
await key('ArrowDown'); await key('ArrowDown');
await key('Enter');
await wait(3500);
await shot('5-markets-company.png');
await key('i', { ctrl: true });
await shot('6-markets-ask-ai.png');
socket.close();
console.log(JSON.stringify(shots));
