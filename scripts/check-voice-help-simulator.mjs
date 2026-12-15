// The glasses' '?' page, pages 1 (keys) and 2 (voice commands: Hey Jarvis, and Hey Even where the bridge has the
// pilot), on the official G2 simulator (2026-12-15, app/src/voice-commands.ts). Demo data only (app/src/demo.ts
// advertises evenAgent, so page 2 shows both sections; no bridge, nothing is sent anywhere).
// Captures, each flattened onto black and refused when blank (scripts/proto-vl-iris.mjs analyzeAndGuardCapture):
//   keys-<font>-1.png  page 1, opened with '?'
//   keys-<font>-2.png  page 2, after Right (the same event as a forward swipe)
//   keys-<font>-back.png  page 1 again after Left: must equal page 1 pixel for pixel
//   menu-ctrl-comma*.png, menu-keys-page.png  the long-press actions (as the Ctrl+, list) and their last row,
//                    'Keys and voice commands', opening page 1
// for the reader font Native (the page then draws in the default small font) and one pixel font.
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5231 --strictPort
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9351'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5231/?code=demo' --automation-port 9931
// then: node scripts/check-voice-help-simulator.mjs  (ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT, ORCA_GLASS_VOICE_OUT,
// ORCA_GLASS_VOICE_FONT = the pixel font id to use; default: the first Reader font option other than Native)
// The run restores the Reader font it found.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';
import { analyzeAndGuardCapture } from './proto-vl-iris.mjs';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9931}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9351;
const out = process.env.ORCA_GLASS_VOICE_OUT || '.local/voice-help';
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
// Keys as a Bluetooth keyboard sends them (CDP key events into the WebView).
const CODES = { '?': ['Slash', 191], ',': ['Comma', 188], ArrowRight: ['ArrowRight', 39], ArrowLeft: ['ArrowLeft', 37],
  ArrowDown: ['ArrowDown', 40], Enter: ['Enter', 13], Escape: ['Escape', 27] };
async function key(name, { shift = name === '?', ctrl = false } = {}) {
  const [code, vk] = CODES[name];
  const printable = name.length === 1 && !ctrl;
  const modifiers = (ctrl ? 2 : 0) | (shift ? 8 : 0);
  await cdp('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: vk,
    modifiers, ...(printable && { text: name, unmodifiedText: name }) });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk, modifiers });
  await wait(200);
}
async function glassesShot(name) {
  await wait(1500);
  const response = await fetch(`${sim}/api/screenshot/glasses`);
  assert.ok(response.ok, `${name}: screenshot ${response.status}`);
  const flat = await sharp(Buffer.from(await response.arrayBuffer())).flatten({ background: '#000' }).removeAlpha().png().toBuffer();
  // Throws on a blank or near-blank frame.
  const { stats } = await analyzeAndGuardCapture(name, flat, null);
  const file = join(out, `${name}.png`);
  await writeFile(file, flat);
  console.log(file, JSON.stringify(stats));
  return flat;
}
const readerFont = value => evaluate(`(() => { const s = document.getElementById('reader-font'); s.value = ${JSON.stringify(value)};
  s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);

await mkdir(out, { recursive: true });
const before = await evaluate(`document.getElementById('reader-font').value`);
const options = await evaluate(`[...document.getElementById('reader-font').options].map(o => o.value)`);
const pixel = process.env.ORCA_GLASS_VOICE_FONT || options.find(value => value !== 'native');
assert.ok(options.includes('native') && pixel, `reader font options: ${options.join(', ')}`);
try {
  for (const font of ['native', pixel]) {
    // Native text keeps the last pixel font for the pixel-only pages ('?' among them): pick Terminus (the default
    // small font) first, so the Native round shows what a fresh install shows.
    if (font === 'native') { await readerFont('terminus'); await wait(800); }
    assert.equal(await readerFont(font), font);
    await wait(800);
    await key('?');
    const first = await glassesShot(`keys-${font}-1`);
    await key('ArrowRight');
    const second = await glassesShot(`keys-${font}-2`);
    assert.ok(!first.equals(second), `${font}: page 2 differs from page 1`);
    await key('ArrowLeft');
    const back = await glassesShot(`keys-${font}-back`);
    const [a, b] = await Promise.all([first, back].map(png => sharp(png).raw().toBuffer()));
    assert.ok(a.equals(b), `${font}: Left returns to page 1 exactly`);
    await key('Escape');
    await wait(800);
  }
  // The long-press menu's new row (2026-12-15). The simulator does not draw the firmware's own long-press menu (and
  // its long press is the app's voice hold), so the run uses Ctrl+,: the same actions as a list on the glasses.
  // The last row is 'Keys and voice commands'; Enter on it opens page 1 of '?', pixel for pixel.
  await key(',', { ctrl: true });
  await glassesShot('menu-ctrl-comma');
  for (let i = 0; i < 12; i++) await key('ArrowDown');
  await glassesShot('menu-ctrl-comma-last-row');
  await key('Enter');
  const fromMenu = await glassesShot('menu-keys-page');
  // The reader font is still the pixel round's, so page 1 is that round's capture.
  const pageOne = await sharp(join(out, `keys-${pixel}-1.png`)).raw().toBuffer();
  assert.ok((await sharp(fromMenu).raw().toBuffer()).equals(pageOne), 'the menu row opens page 1 of ?');
  await key('Escape');
} finally {
  await readerFont(before);
  socket.close();
}
console.log(`voice help pages captured in ${out} (fonts: native, ${pixel})`);
