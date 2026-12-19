// Run against the official G2 simulator and the isolated simulator-fixture.mjs.
// Use a dedicated WEBVIEW2_USER_DATA_FOLDER and WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9356.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9826}`;
const cdp = `http://127.0.0.1:${process.env.ORCA_GLASS_CDP_PORT || 9356}`;
const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8826}/`;
const out = process.env.ORCA_GLASS_SCREEN_TIMEOUT_OUT || 'docs/screen-timeout';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const targets = await (await fetch(cdp + '/json/list')).json();
const page = targets.find(target => target.type === 'page' && target.url.startsWith(fixture));
assert.ok(page, 'isolated fixture page');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

async function until(check, message, limitMs = 5_000) {
  const end = Date.now() + limitMs;
  do {
    const result = await check();
    if (result) return result;
    await wait(200);
  } while (Date.now() < end);
  assert.fail(message);
}

let request = 0;
function evaluate(expression) {
  const id = ++request;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener('message', receive);
      reject(new Error('DevTools did not answer'));
    }, 5_000);
    function receive(event) {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      socket.removeEventListener('message', receive);
      clearTimeout(timer);
      const error = message.error ?? message.result.exceptionDetails;
      if (error) reject(new Error(JSON.stringify(error)));
      else resolve(message.result.result.value);
    }
    socket.addEventListener('message', receive);
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  });
}

async function shot() {
  const response = await fetch(sim + '/api/screenshot/glasses');
  assert.ok(response.ok);
  // Normalize transparency so the captured black screen is visible in documents too.
  return sharp(Buffer.from(await response.arrayBuffer())).flatten({ background: '#000' }).png().toBuffer();
}
const pixels = image => sharp(image).removeAlpha().raw().toBuffer();
async function setTimeoutChoice(value) {
  await evaluate(`(() => {
    const control = document.getElementById('glasses-screen-timeout');
    control.value = '${value}';
    control.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
}
async function input(action) {
  const response = await fetch(sim + '/api/input', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action }) });
  assert.ok(response.ok, action);
}

try {
  await until(() => evaluate("Boolean(document.getElementById('glasses-screen-timeout'))"), 'timeout selector');
  await setTimeoutChoice('never');
  await until(async () => (await pixels(await shot())).some(Boolean), 'the display is on');
  await setTimeoutChoice('30s');
  await evaluate(`(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: '?' }));
  })()`);
  await wait(1500);
  const keys1 = await pixels(await shot());
  await input('down');
  await until(async () => {
    const frame = await shot();
    const current = await pixels(frame);
    return current.some(Boolean) && !current.equals(keys1) && frame;
  }, 'Keys page 2 draws');
  await wait(500); // The four tiles complete before comparing whole frames.
  const settled = await shot();
  const expected = await pixels(settled);
  assert.ok(expected.some(Boolean) && !expected.equals(keys1));
  const blank = await until(async () => {
    const frame = await shot();
    return !(await pixels(frame)).some(Boolean) && frame;
  }, 'the 30-second timeout blanks every pixel', 36_000);
  await input('double_click');
  const restored = await until(async () => {
    const frame = await shot();
    return (await pixels(frame)).equals(expected) && frame;
  }, 'the first double click restores the exact page');
  await input('double_click');
  await until(async () => !(await pixels(await shot())).equals(expected), 'the next double click leaves the page');
  await mkdir(out, { recursive: true });
  for (const [name, png] of [['before', settled], ['blank', blank], ['restored', restored]]) {
    await writeFile(join(out, name + '.png'), png);
  }
  console.log('The 30-second timeout produced a black frame, restored the exact pixels on wake, and swallowed only the wake input.');

  // The wake-word fixture injects synthetic microphone packets and a fixed transcription.
  if (process.env.ORCA_GLASS_SCREEN_TIMEOUT_JARVIS === '1') {
    const consoleEntries = async () => (await (await fetch(sim + '/api/console')).json()).entries;
    const since = (await consoleEntries()).at(-1)?.id ?? -1;
    await until(() => evaluate('/standby/i.test(document.getElementById("wake-status")?.textContent)'), 'Jarvis is on standby');
    await until(async () => !(await pixels(await shot())).some(Boolean), 'the display blanks again', 36_000);
    const wake = await fetch(fixture + '__fixture/wake?command=voice+commands', { method: 'POST' });
    assert.equal(wake.status, 204);
    await until(async () => (await consoleEntries()).find(entry => entry.id > since && /^Okay Krakora voice-commands .*total=/.test(entry.message)),
      'the command spoken immediately after the wake word runs', 12_000);
    assert.ok((await pixels(await shot())).some(Boolean), 'the display has woken');
    console.log('Okay Krakora woke the blank display and opened Voice commands.');
  }
} finally {
  socket.close();
}
