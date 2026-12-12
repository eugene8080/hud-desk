// The phone page's layout on the official simulator (2026-12-03): the bottom bar (five modules and Settings), the
// connection card first on Settings, the collapsible Filters, Mailbox and Add to Reader cards, Black screen in the
// header, the red dot on Settings while not paired, German (the longest labels), and the 'Tap anywhere to reconnect
// the keyboard' banner after a simulated lock and its first tap. Demo data only (app/src/demo.ts): no bridge.
//
// The page is the simulator's own WebView (Edge WebView2) at a 360 x 760 CSS px viewport (CDP
// Emulation.setDeviceMetricsOverride, 2x, mobile, dark): the bar is position: fixed, so it sits at the foot of
// that viewport as on a phone. Taps are CDP touch events (Input.dispatchTouchEvent), keys CDP key events, as a
// finger and a Bluetooth keyboard give them. A phone lock cannot be made on the simulator: the window blur and the
// page's visibility are simulated in the page (visibilityState overridden, the events dispatched), so the banner
// test shows the page's side only. Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5203 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9336'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5203/?code=demo' --automation-port 9906
// then: node scripts/check-phone-layout-simulator.mjs   (ORCA_GLASS_CDP_PORT, ORCA_GLASS_PHONE_LAYOUT_OUT)
// The run leaves the app as it found it: demo on, language Automatic, every card it opened closed again.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';
import { checkHudPickerScroll } from './check-hud-picker-scroll.mjs';

const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9336;
const out = process.env.ORCA_GLASS_PHONE_LAYOUT_OUT || '.local/phone-layout';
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
// An expression in the page; its value back (JSON-able), or the page's exception as an error.
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  return result.result.value;
}
// A finger tap at the centre of an element (scrolled into view first), as the phone gives it.
async function tap(selector) {
  const box = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  assert.ok(box, `no ${selector}`);
  await tapAt(box.x, box.y);
}
async function tapAt(x, y) {
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(500);
}
async function key(name, code, vk) {
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode: vk, text: name, unmodifiedText: name });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk });
  await wait(300);
}
const scrollTo = y => evaluate(`window.scrollTo(0, ${y === 'end' ? 'document.documentElement.scrollHeight' : y}), true`);
const scrollToCard = (id, block = 'start') => evaluate(`document.getElementById(${JSON.stringify(id)}).scrollIntoView({ block: '${block}' }), true`);
async function shot(name) {
  await wait(700);
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(out, name);
  await writeFile(file, Buffer.from(data, 'base64'));
  console.log(file);
}
// The page's state for the checks below.
const state = () => evaluate(`({
  page: document.getElementById('page-settings').hidden ? 'home' : 'settings',
  bar: [...document.querySelectorAll('#module-switch > button')].map(b => (b.getAttribute('aria-label') || '') + (b.classList.contains('on') ? '*' : '')),
  barBottom: Math.round(document.getElementById('module-switch').getBoundingClientRect().bottom),
  barHeight: Math.round(document.getElementById('module-switch').getBoundingClientRect().height),
  barScroll: document.getElementById('module-switch').scrollWidth - document.getElementById('module-switch').clientWidth,
  dot: !document.getElementById('settings-dot').hidden,
  black: !document.getElementById('black-screen').hidden,
  banner: !document.getElementById('key-reconnect').hidden,
  header: document.getElementById('app-header').dataset.word + '/' + document.getElementById('app-header').dataset.blackWord,
  headerOverflow: document.getElementById('app-header').scrollWidth - document.getElementById('app-header').clientWidth,
  keyTitle: document.getElementById('key-focus').title,
  lang: document.documentElement.lang,
})`);
const bar = module => `#module-switch > button[data-module="${module}"]`;
// An AI Chat button cloned from Reader's, before Settings: the demo offers no AI Chat, so this is the
// seven-button bar (Markets is already there). Icons only: the name is the accessible name, not a span.
const sixth = label => evaluate(`(() => { const reader = document.querySelector(${JSON.stringify(bar('reader'))});
  const ai = reader.cloneNode(true); ai.dataset.module = 'ai'; ai.classList.remove('on'); ai.setAttribute('aria-pressed', 'false');
  ai.setAttribute('aria-label', ${JSON.stringify(label)}); ai.title = ${JSON.stringify(label)};
  ai.querySelector('svg').innerHTML = '<path d="M11 3.5 12.6 8.4 17.5 10 12.6 11.6 11 16.5 9.4 11.6 4.5 10 9.4 8.4z"/><path d="M18 14v4M16 16h4"/>';
  reader.parentElement.insertBefore(ai, document.getElementById('tab-settings')); return true; })()`);
// Settings > Language: the phone's own picker cannot be driven, so the value is set and 'change' sent, as it does.
const language = value => evaluate(`(() => { const s = document.getElementById('lang'); s.value = ${JSON.stringify(value)};
  s.dispatchEvent(new Event('change')); return true; })()`);
const setFold = (name, open) => evaluate(`(() => { const t = document.getElementById('${name}-toggle');
  if ((t.getAttribute('aria-expanded') === 'true') !== ${open}) t.click(); return t.getAttribute('aria-expanded'); })()`);

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
await cdp('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await cdp('Page.reload');
await wait(4000);
for (const name of ['filters', 'mailbox', 'docs-add']) await setFold(name, false);

// 1-2. Coding: the bar at the foot with Coding marked, Filters closed; scrolled to the end, the last row above the bar.
await tap(bar('coding'));
await scrollTo(0);
let s = await state();
console.log(JSON.stringify(s));
assert.equal(s.page, 'home');
// The demo offers five modules (app/src/demo.ts: Markets, no AI Chat), so its bar has six icon buttons.
assert.deepEqual(s.bar, ['Coding*', 'Email', 'Messaging', 'Reader', 'Markets', 'Settings']);
assert.equal(s.barBottom, HEIGHT, 'the bar sits at the foot of the viewport');
assert.equal(s.barScroll, 0, 'the icon buttons fit');
assert.equal(s.headerOverflow, 0);
await shot('01-coding-top.png');
await sixth('AI Chat');
s = await state();
assert.deepEqual(s.bar, ['Coding*', 'Email', 'Messaging', 'Reader', 'Markets', 'AI Chat', 'Settings']);
assert.equal(s.barScroll, 0, 'seven icon buttons fit');
await shot('01b-coding-six-buttons-forced.png');
await tap(bar('email'));
await tap(bar('coding'));
await scrollTo(0);
await scrollTo('end');
await shot('02-coding-end-filters-closed.png');
// 3. Coding's Filters opened (an open card).
await tap('#filters-toggle');
await scrollToCard('filters-card');
await shot('03-coding-filters-open.png');
await setFold('filters', false);
// 4-5. Email: the Mailbox card closed, then open.
await tap(bar('email'));
s = await state();
assert.deepEqual(s.bar, ['Coding', 'Email*', 'Messaging', 'Reader', 'Markets', 'Settings']);
await shot('04-email-top.png');
await scrollToCard('mailbox-card', 'center');
await shot('05-email-mailbox-closed.png');
await tap('#mailbox-toggle');
await scrollToCard('mailbox-card', 'center');
await shot('06-email-mailbox-open.png');
await setFold('mailbox', false);
// 7-8. Reader: Documents, then Add to Reader below it (closed, then open), at the end of the page above the bar.
await tap(bar('reader'));
await wait(1500);
await scrollTo('end');
await shot('07-reader-end-add-closed.png');
await tap('#docs-add-toggle');
await scrollTo('end');
await shot('08-reader-end-add-open.png');
await setFold('docs-add', false);
// 9. Settings: the connection card first; the bar marks Settings and the glasses keep their module (Reader).
await tap('#tab-settings');
s = await state();
assert.equal(s.page, 'settings');
assert.deepEqual(s.bar, ['Coding', 'Email', 'Messaging', 'Reader', 'Markets', 'Settings*']);
await scrollTo(0);
await shot('09-settings-top.png');
await scrollTo('end');
await shot('10-settings-end.png');
const hudPickerChecks = await checkHudPickerScroll(evaluate);
console.log(`HUD picker position, scroll and focus verified for ${hudPickerChecks.length} changes`);
// 11-13. German (the longest labels): Coding, the header with Black screen (a key turns the keyboard on), Settings.
await language('de');
await wait(800);
await tap(bar('coding'));
await scrollTo(0);
s = await state();
assert.deepEqual(s.bar, ['Coding*', 'E-Mail', 'Nachrichten', 'Lesen', 'Märkte', 'Optionen']);
await shot('11-de-coding.png');
// Seven buttons (AI Chat, which the demo does not offer, cloned in before Settings): a width check only.
// Not the app's own drawing; the next redraw removes it. Names are accessible names; the icons do not grow.
await sixth('KI-Chat');
s = await state();
assert.deepEqual(s.bar, ['Coding*', 'E-Mail', 'Nachrichten', 'Lesen', 'Märkte', 'KI-Chat', 'Optionen']);
assert.equal(s.barScroll, 0, 'German: seven icon buttons fit');
await shot('11b-de-six-buttons-forced.png');
// Another module and back: the app draws its own bar again (the clone goes).
await tap(bar('email'));
await tap(bar('coding'));
await scrollTo(0);
await key('j', 'KeyJ', 74);
s = await state();
console.log(JSON.stringify(s));
assert.ok(s.black, 'Black screen shows in the header while keys arrive');
assert.equal(s.headerOverflow, 0, 'German header with Black screen fits');
await shot('12-de-coding-keys-black-screen.png');
await tap('#tab-settings');
await scrollTo(0);
await shot('13-de-settings.png');
await language('auto');
await wait(800);
// 14-16. The reconnect banner: keys in use, the window blurs and the page is hidden (the lock), shown again (the
// unlock); then the first tap anywhere (on a card's text) does what the keyboard button does.
await tap(bar('coding'));
await key('j', 'KeyJ', 74);
await evaluate(`(() => {
  window.__visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__visibility });
  window.dispatchEvent(new Event('blur'));
  window.__visibility = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
  window.__visibility = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
  return true; })()`);
await wait(500);
s = await state();
console.log(JSON.stringify(s));
assert.ok(s.banner, 'the banner shows after the simulated unlock');
await scrollTo(0);
await shot('14-reconnect-banner.png');
await tapAt(WIDTH / 2, 300);
s = await state();
console.log(JSON.stringify(s));
assert.ok(!s.banner, 'the first tap took the banner away');
assert.equal(s.keyTitle, 'BT keyboard on: press any key', 'the tap armed the keyboard, as its button does');
await shot('15-reconnect-tapped-armed.png');
await evaluate(`delete document.visibilityState, true`);
// 16. Not paired: the demo switch off with no kept pairing leaves the phone unpaired: the app shows Settings and the
// Settings button carries the red dot. The demo is turned on again after.
await tap('#tab-settings');
await tap('#conn-toggle');
const kept = await evaluate(`document.getElementById('demo-note').textContent`);
console.log(`demo note: ${kept}`);
await tap('#demo-mode');
await wait(2500);
s = await state();
console.log(JSON.stringify(s));
await scrollTo(0);
await shot('16-unpaired-settings-red-dot.png');
await tap('#demo-mode');
await wait(3000);
s = await state();
console.log(JSON.stringify(s));
await cdp('Emulation.clearDeviceMetricsOverride');
socket.close();
