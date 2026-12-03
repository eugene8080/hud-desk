// Find in a list and content search on the official simulator (2026-12-02): renders of the Email list with a Find
// query in row 0, the 'Search:' results list with the snippet in its status row, a result opened on the page with
// the query, and the find marks on a reader page (native markers; Terminus under Dim replies, Lines 1/6, Frame and
// Underline). Demo data only (app/src/demo.ts): no bridge, no mail, no chat.
//
// The simulator's automation API has no keyboard input, so the keys go through the WebView's DevTools protocol
// (CDP Input.dispatchKeyEvent: real keydown events, as a Bluetooth keyboard gives the page). Start, in named Orca
// terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5199 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9334'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5199/?code=demo' --automation-port 9904
// then: node scripts/check-list-find-simulator.mjs   (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_LIST_FIND_OUT)
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9904}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9334;
const out = process.env.ORCA_GLASS_LIST_FIND_OUT || '.local/list-find';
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

// One key: keydown and keyup with the fields a keyboard sends. ctrl/shift: modifiers 2/8.
const CODES = { ',': ['Comma', 188], Enter: ['Enter', 13], Escape: ['Escape', 27], ArrowDown: ['ArrowDown', 40], ArrowUp: ['ArrowUp', 38], F3: ['F3', 114], Backspace: ['Backspace', 8] };
async function key(name, { ctrl = false, shift = false } = {}) {
  const modifiers = (ctrl ? 2 : 0) | (shift ? 8 : 0);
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
  await wait(900);
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  const file = join(out, name);
  await writeFile(file, png);
  console.log(file);
}

await mkdir(out, { recursive: true });
await cdp('Page.bringToFront');
// Email (Ctrl+2), from the top of its list.
await key('2', { ctrl: true });
await wait(2000);
await shot('1-email-list.png');
await key('f', { ctrl: true });
await type('survey');
await shot('2-email-find-survey.png');
await key('F3');
await shot('3-email-find-f3.png');
// Enter: the content search, results under 'Search: survey', the snippet of the row under the cursor at the foot.
await key('Enter');
await shot('4-search-results.png');
await key('ArrowDown');
await shot('5-search-results-second.png');
await key('ArrowUp');
// A result opens on its first page with the query; F3 goes on.
await key('Enter');
await wait(1200);
await shot('6-result-opened.png');
await key('F3');
await shot('7-result-f3.png');
await key('Escape');
await shot('8-back-to-results.png');
await key('Escape');
await shot('9-back-to-list.png');
// Messaging (Ctrl+3): a full page of results ('schedule' is in every sample chat), the status row at the foot.
await key('3', { ctrl: true });
await wait(2000);
await key('f', { ctrl: true });
await type('schedule');
await key('Enter');
await shot('10-messaging-search-full-page.png');
await key('Escape');

// The same in a pixel menu font (Terminus 6x12): the Find label and the status row are drawn in the tiles. The
// font is chosen as a user does (the list's long-press menu, 'Font:', then Compare fonts), and put back after.
const input = async (action, pause = 400) => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok, `${action}: ${r.status}`);
  await wait(pause);
};
const TERMINUS = 15; // app/src/fine-text.ts FONTS_BY_SIZE: 'terminus' is the 15th; Compare fonts lists Native first
async function listFont(steps) {
  await input('context_menu', 800);
  await input('down'); // Email's menu: Refresh, then Font: <menu font>
  await input('click', 1500);
  for (let i = 0; i < Math.abs(steps); i++) await input(steps > 0 ? 'down' : 'up', 250);
  await input('click', 2500);
}
await key('2', { ctrl: true });
await wait(2000);
await listFont(TERMINUS);
await key('f', { ctrl: true });
await type('survey');
await shot('11-terminus-find.png');
await key('Enter');
await shot('12-terminus-search-results.png');
await key('ArrowDown');
await shot('13-terminus-search-second.png');
await key('Escape');
await wait(1500);
await listFont(-TERMINUS);
await shot('14-native-again.png');

// Find marks on a reader page (2026-12-02): the sample session 'Refactor auth middleware' (its question and its
// reply both say 'session'), found with Find in the Coding list and opened with Enter. Native text first (the
// markers), then the reader font Terminus 6x12 under Dim replies (the default), Lines 1/6, Frame and Underline;
// the reader font and background are put back after. Ctrl+, opens the reader's menu: Font, Background, ...
await key('1', { ctrl: true });
await wait(2000);
await key('f', { ctrl: true });
await type('refactor');
await wait(600);
await key('Escape');
await key('Enter');
await wait(2500);
await key('f', { ctrl: true });
await type('session');
await key('Enter');
await shot('15-marks-native.png');
await key('Escape');
const BACKGROUNDS = ['none', 'dimreplies', 'ink58', 'ink12', 'ink14', 'lines3', 'lines4', 'dots3', 'dots14', 'dots18', 'tubedim', 'tubexdim', 'tube',
  'frame', 'bar', 'underline']; // app/src/fine-text.ts TURN_BACKGROUNDS; Compare backgrounds has the Halo row first
let background = 'dimreplies';
async function readerMenu(row, steps) {
  await key(',', { ctrl: true });
  await wait(800);
  for (let i = 0; i < row; i++) await key('ArrowDown');
  await key('Enter');
  await wait(1500);
  for (let i = 0; i < Math.abs(steps); i++) await key(steps > 0 ? 'ArrowDown' : 'ArrowUp');
  await key('Enter');
  await wait(2500);
}
async function useBackground(next) {
  await readerMenu(1, (BACKGROUNDS.indexOf(next) - BACKGROUNDS.indexOf(background) + BACKGROUNDS.length + 1) % (BACKGROUNDS.length + 1));
  background = next;
  await key('F3'); // Find again with the last query: the marks on this page
}
await readerMenu(0, TERMINUS);
await key('F3');
await shot('16-marks-terminus-dimreplies.png');
for (const [next, name] of [['lines3', '17-marks-terminus-lines.png'], ['frame', '18-marks-terminus-frame.png'], ['underline', '19-marks-terminus-underline.png']]) {
  await useBackground(next);
  await shot(name);
}
await useBackground('dimreplies');
await readerMenu(0, -TERMINUS);
await shot('20-native-reader-marks.png');
// Esc: the marks go and the page stays (F3 turned them on, so Esc ends them before it goes back).
await key('Escape');
await shot('21-native-reader-marks-cleared.png');
await key('Escape');
socket.close();
