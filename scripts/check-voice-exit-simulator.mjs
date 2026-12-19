// Leaving the voice commands page by voice (2026-12-16, Eugene: "when i enter the voice commands menu with jarvis,
// there doesn't seem to be a way to exit from there with a voice command?"). On the official G2 simulator against the
// wake-word fixture (scripts/simulator-fixture.mjs, demo data, no bridge, nothing sent anywhere):
//   1. "open coding": the Coding list;  2. "voice commands": the '?' page 2;  3. "exit": back on the Coding list.
// Repeated with "close" and "go back". Each step waits for the command's timing line ("Okay Krakora <command> total=...",
// app/src/wake-word.ts wakeTimingLine) and saves a glasses capture to ORCA_GLASS_VOICE_EXIT_OUT
// (default .local/voice-exit). The exit must leave the commands page and match the list it came from.
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   $env:ORCA_GLASS_SIM_SCENARIO='wake-word'; $env:ORCA_GLASS_SIM_PORT='8811'; node scripts/simulator-fixture.mjs
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9341'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8811/?code=demo' --automation-port 9921
// then: node scripts/check-voice-exit-simulator.mjs  (ORCA_GLASS_SIM_PORT, ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT)
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';

const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8811}`;
const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9921}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9341;
const out = process.env.ORCA_GLASS_VOICE_EXIT_OUT || '.local/voice-exit';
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
  const png = Buffer.from(await response.arrayBuffer());
  await writeFile(join(out, `${name}.png`), png);
  return png;
}
// Mean absolute difference of two captures, 0 to 255 per channel.
async function difference(a, b) {
  const [x, y] = await Promise.all([a, b].map(png => sharp(png).flatten({ background: '#000' }).removeAlpha().raw().toBuffer()));
  assert.equal(x.length, y.length);
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
  return sum / x.length;
}

// One spoken command through the fixture's fake wake word and transcriber; returns its timing line.
async function say(phrase) {
  const since = (await logs()).at(-1)?.id ?? -1;
  const response = await fetch(`${fixture}/__fixture/wake?${new URLSearchParams({ command: phrase })}`, { method: 'POST' });
  assert.equal(response.status, 204);
  const line = await until(async () => (await logs(since)).find(entry => entry.message.startsWith('Wake ')
    && entry.message.includes(' total=')), `the timing line for '${phrase}'`);
  await wait(1200); // Page writes after the command.
  return line.message;
}

await mkdir(out, { recursive: true });
const start = `${fixture}/?code=demo`;
if (page.url === start) await cdp('Page.reload'); else await cdp('Page.navigate', { url: start });
// The phone's status line while Jarvis listens: 'Listening', '[wake-word] to wake...', or since 1.0.389 the standby label.
await until(() => evaluate(`/^(?:Listening|\\[Okay Krakora\\] to wake|Standby)/.test(document.getElementById('wake-status')?.textContent ?? '')`), 'Listening');

const report = [];
for (const exit of ['exit', 'close', 'go back']) {
  const opened = await say('open coding');
  assert.match(opened, /^Okay Krakora coding /, opened);
  await wait(2500); // The result caption clears.
  const list = await shot(`list-before-${exit.replace(' ', '-')}`);
  const help = await say('voice commands');
  assert.match(help, /^Okay Krakora voice-commands /, help);
  const commands = await shot(`commands-before-${exit.replace(' ', '-')}`);
  const left = await say(exit);
  assert.match(left, /^Okay Krakora back /, left);
  await wait(2500);
  const after = await shot(`after-${exit.replace(' ', '-')}`);
  const fromCommands = await difference(after, commands), fromList = await difference(after, list);
  report.push({ exit, line: left, fromCommands: fromCommands.toFixed(2), fromList: fromList.toFixed(2) });
  assert.ok(fromList < fromCommands, `'${exit}' left the commands page for the list (${fromList} < ${fromCommands})`);
}
console.log(JSON.stringify(report, null, 2));
console.log(`Captures in ${out}.`);
socket.close();
