// Power level 200,000,000 on the official G2 simulator (docs/power-explosion.md, 2026-12-16).
// Against the wake-word fixture (scripts/simulator-fixture.mjs: demo data, no bridge, a fake wake word and transcriber,
// nothing sent anywhere). The reading is random (1 in 10 is 200M), so the script makes Math.random return 0.05 for the
// moment the command runs.
//   1. HUD: a full run (build-up in the HUD's Jarvis panel, then the explosion), captured every ~250 ms; the page after
//      the run is compared with the page before (0.00 = restored exactly).
//   2. Coding list (native): the takeover's own build-up, cancelled by voice ('stop', no wake word) in the explosion.
//   3. HUD: cancelled by a ring double-click during the build-up.
// Writes ORCA_GLASS_POWER_OUT (default .local/power-explosion/sim): the captures, docs-ready strip.png and boom.gif,
// and report.json (phase times, tile write rates from the app's log, restore differences).
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   $env:ORCA_GLASS_SIM_SCENARIO='wake-word'; $env:ORCA_GLASS_SIM_PORT='8841'; node scripts/simulator-fixture.mjs
//   $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path (Get-Location) '.local/power-explosion-webview'
//   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-port=9361'
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8841/?code=demo' --automation-port 9941 --no-glow
// then: node scripts/check-power-explosion-simulator.mjs  (ORCA_GLASS_SIM_PORT, ORCA_GLASS_SIMULATOR_PORT, ORCA_GLASS_CDP_PORT)
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';

const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8841}`;
const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9941}`;
const cdpPort = process.env.ORCA_GLASS_CDP_PORT || 9361;
const out = process.env.ORCA_GLASS_POWER_OUT || '.local/power-explosion/sim';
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
const lastLog = async () => (await logs()).at(-1)?.id ?? -1;
async function until(check, label, tries = 400) {
  for (let i = 0; i < tries; i++) {
    const result = await check();
    if (result) return result;
    await wait(75);
  }
  assert.fail(`the simulator did not show ${label}`);
}
const logLine = (since, text) => until(async () => (await logs(since)).find(entry => entry.message.includes(text)), text);
async function capture() {
  const response = await fetch(`${sim}/api/screenshot/glasses`);
  assert.ok(response.ok, 'glasses capture');
  return sharp(Buffer.from(await response.arrayBuffer())).flatten({ background: '#000' }).png().toBuffer();
}
async function shot(name) {
  const png = await capture();
  await writeFile(join(out, `${name}.png`), png);
  return png;
}
async function difference(a, b) {
  const [x, y] = await Promise.all([a, b].map(png => sharp(png).removeAlpha().raw().toBuffer()));
  assert.equal(x.length, y.length);
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
  return sum / x.length;
}
async function say(phrase, follow = false) {
  const response = await fetch(`${fixture}/__fixture/wake?${new URLSearchParams({ command: phrase, ...(follow && { follow: '1' }) })}`, { method: 'POST' });
  assert.equal(response.status, 204);
}
async function navigate(phrase) {
  const since = await lastLog();
  await say(phrase);
  await until(async () => (await logs(since)).find(entry => entry.message.startsWith('Hey Jarvis ') && entry.message.includes(' total=')), `the ${phrase} timing line`);
  await wait(2600);
}
// Make the next power level reading 200,000,000: randomPowerLevel's first draw under 0.1.
const force200M = () => evaluate(`(() => { window.__realRandom ??= Math.random; Math.random = () => 0.05; })()`);
const restoreRandom = () => evaluate(`(() => { if (window.__realRandom) Math.random = window.__realRandom; })()`);
async function detect200M() {
  const since = await lastLog();
  await force200M();
  await say('detect power level');
  const started = await logLine(since, 'Power level explosion: buildup');
  await restoreRandom();
  return { since, started };
}
const report = { runs: [] };
const phaseTimes = (entries, since) => entries.filter(e => e.id > since && /Power (level )?explosion/.test(e.message))
  .map(e => ({ at: e.timestamp ?? e.time ?? e.id, message: e.message }));

await mkdir(out, { recursive: true });
const start = `${fixture}/?code=demo`;
if (page.url === start) await cdp('Page.reload'); else await cdp('Page.navigate', { url: start });
await until(() => evaluate(`/^Standby/.test(document.getElementById('wake-status')?.textContent ?? '')`), 'Standby');
await wait(1500);

try {
  // 1. HUD, full run, frames every ~250 ms.
  await navigate('go home');
  const before = await shot('hud-0-before');
  const { since } = await detect200M();
  const t0 = Date.now();
  const frames = [];
  let ended;
  // Each capture is tagged with the last phase line logged before it.
  let phase = 'buildup';
  while (Date.now() - t0 < 40_000) {
    const png = await capture();
    frames.push({ ms: Date.now() - t0, png, phase });
    const seen = await logs(since);
    ended = seen.find(entry => entry.message.startsWith('Power level explosion ended'));
    if (ended) break;
    phase = seen.some(e => e.message === 'Power level explosion: explosion') ? 'explosion' : 'buildup';
    await wait(150);
  }
  assert.ok(ended, 'the run ended');
  await wait(2500);
  const after = await shot('hud-9-after');
  const entries = await logs(since);
  report.runs.push({ surface: 'hud', frames: frames.length, restoreDifference: Number((await difference(before, after)).toFixed(2)),
    log: phaseTimes(entries, since) });
  for (const [i, f] of frames.entries()) await writeFile(join(out, `hud-run-${String(i).padStart(3, '0')}-${f.ms}.png`), f.png);

  // The strip: build-up and explosion moments from the HUD run, two columns at half size.
  const explodeLine = entries.find(e => e.message === 'Power level explosion: explosion');
  // A frame a given time after the first capture of a phase (the build-up starts at the first capture).
  const phaseFrame = (phase, ms) => {
    const first = frames.find(f => f.phase === phase) ?? frames[0];
    const pool = frames.filter(f => f.phase === phase);
    return pool.reduce((best, f) => Math.abs(f.ms - first.ms - ms) < Math.abs(best.ms - first.ms - ms) ? f : best, pool[0] ?? first);
  };
  // A capture is tagged with the phase seen in the log BEFORE it was taken, so the first 'explosion' capture is up to one
  // capture late: the bloom is picked as the brightest of the first four explosion captures (the most lit pixels).
  const lit = async png => { const raw = await sharp(png).removeAlpha().raw().toBuffer(); let n = 0; for (let i = 1; i < raw.length; i += 3) if (raw[i] > 40) n++; return n; };
  const early = [...frames.filter(f => f.phase === 'buildup').slice(-1), ...frames.filter(f => f.phase === 'explosion').slice(0, 4)];
  const litCounts = await Promise.all(early.map(f => lit(f.png)));
  const bloom = early[litCounts.indexOf(Math.max(...litCounts))];
  const at = ms => frames.filter(f => f.phase !== 'buildup').reduce((best, f) => Math.abs(f.ms - bloom.ms - ms) < Math.abs(best.ms - bloom.ms - ms) ? f : best, bloom);
  const picks = [phaseFrame('buildup', 3_000), phaseFrame('buildup', 9_000), bloom, at(1_000),
    at(3_000), at(5_500), at(7_000), at(8_300)];
  report.strip = picks.map(f => `${f.phase} ${f.ms} ms (${f.ms - bloom.ms} ms after the bloom capture)`);
  const half = await Promise.all(picks.map(f => sharp(f.png).resize(288, 144, { kernel: 'nearest' }).png().toBuffer()));
  const meta = await sharp(half[0]).metadata();
  const strip = await sharp({ create: { width: meta.width * 2 + 8, height: (meta.height + 8) * 4, channels: 3, background: '#111' } })
    .composite(half.map((input, i) => ({ input, left: (i % 2) * (meta.width + 8), top: Math.floor(i / 2) * (meta.height + 8) })))
    .png({ palette: true, colors: 16 }).toBuffer();
  await writeFile(join(out, 'strip.png'), strip);
  // The GIF: every other capture at half size, about 4 frames a second.
  const gifFrames = await Promise.all(frames.filter((_, i) => i % 2 === 0)
    .map(f => sharp(f.png).resize(288, 144, { kernel: 'nearest' }).removeAlpha().raw().toBuffer()));
  const gif = await sharp(Buffer.concat(gifFrames), { raw: { width: 288, height: 144 * gifFrames.length, channels: 3, pageHeight: 144 } })
    .gif({ delay: Array(gifFrames.length).fill(500), loop: 0, colours: 16, effort: 10 }).toBuffer();
  await writeFile(join(out, 'boom.gif'), gif);
  report.explodeLogged = !!explodeLine;
  // Frames a second on the glasses during the explosion, from the controller's own log line ("N passes, M tile writes
  // in T ms"): a pass is one render plus writing every tile that changed.
  const pumpLine = entries.find(e => /^Power explosion explosion: \d+ passes/.test(e.message));
  if (pumpLine) {
    const [, passes, writes, ms] = pumpLine.message.match(/(\d+) passes, (\d+) tile writes in (\d+) ms/).map(Number);
    report.explosionRate = { passes, writes, ms, passesPerSecond: Number((passes / ms * 1000).toFixed(2)), tileWritesPerSecond: Number((writes / ms * 1000).toFixed(1)) };
  }

  // 2. Coding list: the takeover's own build-up, cancelled by voice in the explosion.
  await navigate('open coding');
  const listBefore = await shot('list-0-before');
  const run2 = await detect200M();
  await wait(4000);
  await shot('list-1-buildup');
  await logLine(run2.since, 'Power level explosion: explosion');
  await wait(1500);
  await shot('list-2-explosion');
  await say('stop', true);
  await logLine(run2.since, 'Power level explosion ended: cancelled');
  await wait(2500);
  const listAfter = await shot('list-3-after');
  report.runs.push({ surface: 'coding-list', cancel: 'voice stop in the explosion', restoreDifference: Number((await difference(listBefore, listAfter)).toFixed(2)),
    log: phaseTimes(await logs(run2.since), run2.since) });

  // 3. HUD: a ring double-click during the build-up.
  await navigate('go home');
  const hudBefore = await shot('hud2-0-before');
  const run3 = await detect200M();
  await wait(3000);
  await shot('hud2-1-buildup');
  await evaluate(`window.dispatchEvent(new CustomEvent('evenHubEvent', { detail: { textEvent: { eventType: 3 } } }))`);
  await logLine(run3.since, 'Power level explosion ended: cancelled');
  await wait(3500);
  const hudAfter = await shot('hud2-2-after');
  report.runs.push({ surface: 'hud', cancel: 'double-click in the build-up', restoreDifference: Number((await difference(hudBefore, hudAfter)).toFixed(2)),
    log: phaseTimes(await logs(run3.since), run3.since) });
} finally {
  await restoreRandom().catch(() => {});
  await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log(`Captures in ${out}.`);
  socket.close();
}
