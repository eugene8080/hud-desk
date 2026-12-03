// The keyboard follows the glasses, one reply draft in two views, the '/' slash-command picker and two phone fixes
// (2026-12-03), on the official simulator. Demo data only (app/src/demo.ts: invented sessions, chats and commands; no
// bridge, nothing is sent anywhere). Renders:
//   phone-01  Coding page: Usage's refresh button left of its fold chevron
//   phone-02  Settings > Bluetooth keyboard without the Black screen button
//   glasses-01..05  the '/' picker in a Coding session: native text ('/', '/co', Down), the filled draft, and the
//                   picker in the pixel menu font Terminus 6x12
//   phone-03 + glasses-06  Coding: the phone's reply box tapped and typed in, the glasses' reply page with the same text
//   phone-04 + glasses-07  Messaging: the same
//   phone-05 + glasses-08  a key from Settings: the module page comes back with the draft's box and the key in it
// The page is the simulator's own WebView (Edge WebView2) at 360 x 760 CSS px (CDP Emulation.setDeviceMetricsOverride,
// 2x, mobile, dark). Keys are CDP key events (as a Bluetooth keyboard gives them), taps CDP touch events, the phone's
// own keyboard CDP Input.insertText. Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5204 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9337'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5204/?code=demo' --automation-port 9907
// then: node scripts/check-keys-follow-simulator.mjs   (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_KEYS_OUT)
// The run leaves the app as it found it: menu font Native, drafts closed (the demo keeps them in memory only).
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9907}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9337;
const out = process.env.ORCA_GLASS_KEYS_OUT || '.local/keys-follow';
const WIDTH = 360;
const HEIGHT = 760;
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
  if (result.exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  return result.result.value;
}
// A finger tap at the centre of an element (scrolled into view first).
async function tap(selector) {
  const box = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  assert.ok(box, `no ${selector}`);
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(600);
}
// One key: keydown (with its text for a printable key) and keyup, as a keyboard sends them. ctrl/shift: modifiers 2/8.
const CODES = { Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38], Tab: ['Tab', 9],
  Backspace: ['Backspace', 8], '/': ['Slash', 191], ' ': ['Space', 32] };
async function key(name, { ctrl = false, shift = false } = {}) {
  const modifiers = (ctrl ? 2 : 0) | (shift ? 8 : 0);
  const [code, vk] = CODES[name] ?? (/^[a-z]$/i.test(name) ? [`Key${name.toUpperCase()}`, name.toUpperCase().charCodeAt(0)]
    : /^\d$/.test(name) ? [`Digit${name}`, name.charCodeAt(0)] : ['', 0]);
  const printable = name.length === 1 && !ctrl;
  await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk, modifiers,
    ...(printable && { text: name, unmodifiedText: name }) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(150);
}
const type = async text => { for (const ch of text) await key(ch); };
async function phoneShot(name) {
  await wait(700);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(out, name);
  await writeFile(file, Buffer.from(data, 'base64'));
  console.log(file);
}
async function glassesShot(name) {
  await wait(1000);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  console.log(file);
}
const state = () => evaluate(`({
  page: document.getElementById('page-settings').hidden ? 'home' : 'settings',
  focused: document.activeElement?.id || document.activeElement?.tagName,
  reply: document.getElementById('reply-text').value,
  composer: !document.getElementById('composer').hidden,
})`);
const scrollToCard = (id, block = 'start') => evaluate(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({ block: '${block}' }), true`);
const bar = module => `#module-switch > button[data-module="${module}"]`;
// Settings > Glasses display > Menu font: the phone's own picker cannot be driven; the value is set and 'change' sent.
const menuFont = value => evaluate(`(() => { const s = document.getElementById('menu-font'); s.value = ${JSON.stringify(value)};
  s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
// The sample session 'Refactor auth middleware' (Claude Code in the demo) opened from the Coding list: Find, Esc, Enter.
// The reply emptied in its box (select all, delete) and closed with Esc, so the next one starts empty: a closed reply
// keeps its text (the demo keeps it in memory only).
async function discardReply() {
  await key('a', { ctrl: true });
  await key('Backspace');
  await key('Escape');
  assert.equal((await state()).reply, '');
}
async function openRefactorSession() {
  await key('1', { ctrl: true });
  await wait(1500);
  await key('f', { ctrl: true });
  await type('refactor');
  await wait(500);
  await key('Escape');
  await key('Enter');
  await wait(2500);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await cdp('Page.reload');
await wait(4000);

// phone-01: Coding's Usage card, the refresh button left of the chevron (both measured).
await tap(bar('coding'));
await scrollToCard('usage-card', 'center');
const usage = await evaluate(`(() => { const r = el => el.getBoundingClientRect(); const refresh = r(document.getElementById('usage-refresh'));
  const chev = r(document.querySelector('#usage-toggle .chev')); const title = r(document.getElementById('usage-title'));
  return { refreshRight: refresh.right, chevLeft: chev.left, titleRight: title.right, refreshLeft: refresh.left,
    sameRow: Math.abs((refresh.top + refresh.bottom) / 2 - (chev.top + chev.bottom) / 2) < 2 }; })()`);
console.log(JSON.stringify(usage));
assert.ok(usage.refreshRight <= usage.chevLeft, 'refresh left of the chevron');
assert.ok(usage.titleRight <= usage.refreshLeft, 'title left of the refresh button');
assert.ok(usage.sameRow, 'one row');
await phoneShot('phone-01-coding-usage-refresh.png');
// phone-02: Settings > Bluetooth keyboard: the switch and its note, no Black screen button.
await tap('#tab-settings');
await scrollToCard('keyboard-card', 'center');
assert.equal(await evaluate(`document.querySelectorAll('#keyboard-card button').length`), 0);
await phoneShot('phone-02-settings-keyboard.png');
await tap(bar('coding'));

// glasses-01..04: '/' in the sample Claude Code session.
await openRefactorSession();
await key('/');
await glassesShot('glasses-01-slash-native.png');
let s = await state();
console.log(JSON.stringify(s));
assert.equal(s.reply, '/');
assert.equal(s.focused, 'reply-text');
await type('co');
await glassesShot('glasses-02-slash-native-co.png');
await key('ArrowDown');
await glassesShot('glasses-03-slash-native-down.png');
await key('Tab');
await glassesShot('glasses-04-slash-filled.png');
s = await state();
console.log(JSON.stringify(s));
assert.equal(s.reply, '/config ', 'Down from /compact is /config');
await discardReply();
// glasses-05: the same picker in the pixel menu font Terminus 6x12, then Native again.
await tap('#tab-settings');
await menuFont('terminus');
await wait(1500);
await tap(bar('coding'));
await openRefactorSession();
await key('/');
await type('c');
await glassesShot('glasses-05-slash-terminus-c.png');
await discardReply();
await tap('#tab-settings');
await menuFont('native');
await wait(1500);
await tap(bar('coding'));

// phone-03 + glasses-06: Coding, the phone's reply box tapped and typed in with the phone's keyboard.
await openRefactorSession();
await tap('#reply-text');
await cdp('Input.insertText', { text: 'Yes, commit it and show me the diff' });
await wait(600);
s = await state();
console.log(JSON.stringify(s));
assert.equal(s.focused, 'reply-text');
await glassesShot('glasses-06-coding-reply-from-phone.png');
await evaluate(`document.getElementById('composer').scrollIntoView({ block: 'center' }), true`);
await phoneShot('phone-03-coding-reply-box.png');
await discardReply();

// phone-04 + glasses-07: Messaging, the same with a sample chat.
await key('3', { ctrl: true });
await wait(2000);
// The sample chat 'Trail work': Find puts the cursor on it (Enter on row 0 would switch the module).
await key('f', { ctrl: true });
await type('trail');
await wait(500);
await key('Escape');
await key('Enter');
await wait(2500);
assert.equal((await state()).composer, true, 'a chat is open: its reply card shows');
await tap('#reply-text');
await cdp('Input.insertText', { text: 'See you at the field station at 8:30' });
await wait(600);
await glassesShot('glasses-07-messaging-reply-from-phone.png');
await evaluate(`document.getElementById('composer').scrollIntoView({ block: 'center' }), true`);
await phoneShot('phone-04-messaging-reply-box.png');
await discardReply();

// phone-05 + glasses-08: a reply typed with the keyboard, the phone moved to Settings, then a key: the module page
// comes back with the box, the key in it once.
await openRefactorSession();
await key('r');
await type('Looks good');
await tap('#tab-settings');
s = await state();
console.log(JSON.stringify(s));
assert.equal(s.page, 'settings');
await type(', ship');
s = await state();
console.log(JSON.stringify(s));
assert.equal(s.page, 'home', 'the module page is back');
assert.equal(s.focused, 'reply-text');
assert.equal(s.reply, 'Looks good, ship', 'every key once, in order');
await glassesShot('glasses-08-keys-from-settings.png');
await evaluate(`document.getElementById('composer').scrollIntoView({ block: 'center' }), true`);
await phoneShot('phone-05-keys-from-settings.png');
await discardReply();
await key('Escape');
await cdp('Emulation.clearDeviceMetricsOverride');
socket.close();
