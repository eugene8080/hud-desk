// The HUD home on the official G2 simulator (2026-12-11; docs/hud-home/README.md 'Glasses build v1'): Demo mode
// (invented data, no bridge, no provider), the start screen, the rail's ball, opening a module and coming back.
// Each step is saved as the simulator's glasses picture in .local/hud-home-v1/ (ORCA_GLASS_HUD_OUT).
//
// Start, in named Orca terminals (CLAUDE.md, Terminal policy):
//   npm --prefix app run dev -- --host 127.0.0.1 --port 5207 --strictPort
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:5207/?code=demo' --automation-port 9907
// then: ORCA_GLASS_SIMULATOR_PORT=9907 node scripts/check-hud-home-simulator.mjs
// The simulator keeps its Demo preferences between runs: the ball starts on the module open last, and with
// 'Settings > HUD home' off it opens on the module list (turn it on first).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9907}`;
const out = process.env.ORCA_GLASS_HUD_OUT || '.local/hud-home-v1';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const input = async (action, pause = 900) => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok, `${action}: ${r.status}`);
  await wait(pause);
};
async function shot(name) {
  const png = Buffer.from(await (await fetch(`${sim}/api/screenshot/glasses`)).arrayBuffer());
  await writeFile(`${out}/${name}.png`, png);
  const hash = createHash('sha1').update(png).digest('hex').slice(0, 12);
  console.log(`${name}.png ${png.length} B ${hash}`);
  return hash;
}
let seen = 0;
async function consoleLines() {
  const { entries } = await (await fetch(`${sim}/api/console?since_id=${seen}`)).json();
  if (entries.length) seen = entries.at(-1).id;
  return entries.map(entry => entry.message);
}

await mkdir(out, { recursive: true });
await wait(2500);
await consoleLines();
const hud = await shot('01-hud-start');
await input('down');
const email = await shot('02-ball-one-right');
assert.notEqual(email, hud, 'a swipe moves the ball');
await input('down');
await input('down');
await shot('03-ball-three-right');
await input('up');
await input('up');
await input('click', 2500);
const list = await shot('04-module-list-opened');
assert.notEqual(list, email, 'a click opens the module under the ball');
await input('double_click', 2500);
const back = await shot('05-back-on-hud');
assert.notEqual(back, list, 'a double-click on the list comes back to the HUD');
// The HUD's own double-click is the app's exit (bridge.shutDownPageContainer(1)): the simulator shows its exit
// screen. Leaves the simulator at the exit: restart it (or reload the page) before the next run.
await input('double_click', 2500);
const exit = await shot('06-hud-double-click-exit');
assert.notEqual(exit, back, "the HUD's double-click shows the exit");
const lines = (await consoleLines()).filter(line => /HUD|rejected/i.test(line));
console.log(lines.slice(-12).join('\n'));
