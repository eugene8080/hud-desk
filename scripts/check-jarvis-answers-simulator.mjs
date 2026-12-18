// Hey Jarvis personal answers on the official G2 simulator (2026-12-18; docs/voice-commands.md, "Personal answers").
// Against the wake-word fixture (scripts/simulator-fixture.mjs: demo data, no bridge, nothing sent anywhere), each answer
// is asked by voice and captured: catch me up, Claude usage, email from a demo sender, latest from a name that needs a
// numbered choice (picked with the number key), and latest from a spelled name. Captures go to
// ORCA_GLASS_JARVIS_ANSWERS_OUT (default .local/jarvis-answers).
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   $env:ORCA_GLASS_SIM_SCENARIO='wake-word'; $env:ORCA_GLASS_SIM_PORT='8817'; node scripts/simulator-fixture.mjs
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9347'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8817/?code=demo&lang=en' --automation-port 9927
// then: node scripts/check-jarvis-answers-simulator.mjs  (ORCA_GLASS_SIM_PORT, ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT)
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import WebSocket from 'ws';

const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8817}`;
const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9927}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9347;
const out = process.env.ORCA_GLASS_JARVIS_ANSWERS_OUT || '.local/jarvis-answers';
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
  const file = join(out, `${name}.png`);
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
  console.log(file);
}
// One spoken command through the fixture's fake wake word and transcriber; waits for its timing line and the page.
async function say(phrase, settle = 2500) {
  const since = (await logs()).at(-1)?.id ?? -1;
  const response = await fetch(`${fixture}/__fixture/wake?${new URLSearchParams({ command: phrase })}`, { method: 'POST' });
  assert.equal(response.status, 204);
  await until(async () => (await logs(since)).find(entry => entry.message.startsWith('Hey Jarvis ') && entry.message.includes(' total=')),
    `the timing line for '${phrase}'`);
  await wait(settle); // The answer page's writes after the command.
}
async function key(name) {
  const code = /^\d$/.test(name) ? `Digit${name}` : name;
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode: name.charCodeAt(0), text: name, unmodifiedText: name });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: name.charCodeAt(0) });
  await wait(2500);
}

await mkdir(out, { recursive: true });
const start = `${fixture}/?code=demo&lang=en`;
if (page.url === start) await cdp('Page.reload'); else await cdp('Page.navigate', { url: start });
await until(() => evaluate(`/^(?:Listening|\\[Hey Jarvis\\] to wake|Standby)/.test(document.getElementById('wake-status')?.textContent ?? '')`), 'Listening');
await cdp('Page.bringToFront');

await say('open coding');
await say('claude usage');
await shot('2-claude-usage');
await say('catch me up');
await shot('1-catch-me-up');
await say('email from workshop desk');
await shot('3-email-from-workshop-desk');
await say('latest from group');
await shot('4-latest-from-group-choice');
await key('2');
await shot('5-latest-from-choice-2');
await say('latest from sample group 7');
await shot('6-latest-from-sample-group-7');
// Ask AI by voice: the demo data has no AI Chat module, so on a chat page and on the Coding list Jarvis answers
// 'Ask AI is not available here' (the prompt page itself is checked in tests/ui.test.mjs, 'Jarvis ask AI').
await say('number 1');
await shot('7-chat-opened');
await say('ask AI to summarise this chat in two lines', 900);
await shot('8-ask-ai-demo-without-ai-chat');
await say('back');
await say('open coding');
await say('ask AI', 300);
await shot('9-ask-ai-not-here');
console.log(`Captures in ${out}.`);
socket.close();
