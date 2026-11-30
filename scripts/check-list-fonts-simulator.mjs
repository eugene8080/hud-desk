// List fonts on the official simulator (2026-11-30): how long a swipe on the Coding list takes to be
// shown, in native text and in two pixel fonts. Synthetic sessions only; no live agent input.
//
// Needs the isolated fixture started with timing logs and a fresh simulator pointed at it, both in
// named Orca terminals (CLAUDE.md, Terminal policy), for example:
//   $env:ORCA_GLASS_SIM_PORT='8794'; $env:ORCA_GLASS_SIM_TIMING='1'; node scripts/simulator-fixture.mjs
//   & app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe 'http://127.0.0.1:8794/?code=demo' --automation-port 9903
// then: ORCA_GLASS_SIM_PORT=8794 ORCA_GLASS_SIMULATOR_PORT=9903 node scripts/check-list-fonts-simulator.mjs
//
// Measured per swipe: from the moment the swipe event reaches the page ('Hub event') to the end of
// the first cursor write that started after it ('Native done': the native cursor text, or the last
// tile of that paint). Both stamps are the page's performance.now(). Slow: one swipe, then 700 ms.
// Fast: 20 swipes 40 ms apart. Burst: 20 swipes sent back to back, faster than a paint, so the app
// draws only the newest cursor (fewer writes than swipes). The simulator draws locally:
// these times show the app's own cost and the number of writes, not the G2's Bluetooth transfer.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT || 9899}`;
const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT || 8791}`;
const out = process.env.ORCA_GLASS_LIST_FONTS_OUT || '.local/list-fonts';
const FONTS_BY_SIZE = ['galmuri14', 'sony16', 'helv17', 'mssans20', 'cronyx17', 'roboto14', 'ark16', 'galmuri11', 'helv14', 'blex14',
  'ttyp15', 'fixed14', 'departure', 'fixed', 'terminus', 'gohu', 'scientifica']; // app/src/fine-text.ts FONTS_BY_SIZE
const compareIndex = font => font === 'native' ? 0 : FONTS_BY_SIZE.indexOf(font) + 1;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let seen = 0;
async function entries() {
  const { entries: list } = await (await fetch(`${sim}/api/console?since_id=${seen}`)).json();
  if (list.length) seen = list.at(-1).id;
  return list;
}
const input = async (action, pause = 0) => {
  const r = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
  assert.ok(r.ok, `${action}: ${r.status}`);
  if (pause) await wait(pause);
};
const parse = (entry, prefix) => entry.message.startsWith(prefix) ? JSON.parse(entry.message.slice(prefix.length)) : null;

// 25 idle sessions (no moving dot: an animation frame would queue behind a swipe).
const threads = Array.from({ length: 25 }, (_, i) => ({ handle: `h${i}`, title: `Session number ${i + 1} with a longer title for width`,
  agent: i % 2 ? 'claude' : 'codex', state: 'idle', workspaceId: `ws${i % 3}`, workspaceName: ['porttracker', 'orca-glass', 'pc-settings'][i % 3],
  workspaceLabel: ['porttracker', 'orca-glass', 'pc-settings'][i % 3] }));
assert.ok((await fetch(`${fixture}/__fixture`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ threads }) })).ok);
await mkdir(out, { recursive: true });

// Long-press menu of the Coding list: Refresh sessions, New Session, Usage, Font. The simulator opens
// it with 'context_menu' and moves through it with up/down.
async function menu(downs) {
  await input('context_menu', 700);
  for (let i = 0; i < downs; i++) await input('down', 300);
  await input('click', 1500);
}
// The list font the simulator shows now (it keeps the saved choice across restarts).
let listFont = process.env.ORCA_GLASS_LIST_FONT_NOW || 'native';
async function chooseListFont(font) {
  await menu(3); // Font: <list font> opens Compare fonts on the list font
  const steps = compareIndex(font) - compareIndex(listFont);
  for (let i = 0; i < Math.abs(steps); i++) await input(steps > 0 ? 'down' : 'up', 250);
  await wait(500);
  await input('click', 2500);
  listFont = font;
}
// Move the list cursor to row 1 (Filter by Agent) from wherever it is: up to row 0, then one down.
async function toRowOne() {
  for (let i = 0; i < 40; i++) await input('up', 120);
  await wait(600);
  await input('down', 800);
}
const isWrite = done => done && ((done.method === 'textContainerUpgrade' && done.name === 'menu-cursor') ||
  (done.method === 'updateImageRawData' && /^fine-\d$/.test(done.name ?? '')));
// Pair each swipe with the paint that showed it: the first write starting after the swipe arrived,
// plus the writes chained right after it (a pixel paint sends its tiles one after the other).
function pair(log) {
  const swipes = log.map(e => parse(e, 'Hub event ')).filter(h => h && [1, 2].includes(h.detail?.textEvent?.eventType ?? h.detail?.sysEvent?.eventType));
  const writes = log.map(e => parse(e, 'Native done ')).filter(isWrite);
  const paints = [];
  for (const w of writes) {
    const last = paints.at(-1);
    if (last && w.start - last.end < 4) { last.end = w.at; last.writes++; last.names.push(w.name); }
    else paints.push({ start: w.start, end: w.at, writes: 1, names: [w.name] });
  }
  return swipes.map(s => {
    const paint = paints.find(p => p.start >= s.at - 0.5);
    return paint ? { ms: paint.end - s.at, appMs: paint.start - s.at, writeMs: paint.end - paint.start, writes: paint.writes, names: paint.names } : null;
  }).filter(Boolean);
}
const medianOf = values => {
  const v = [...values].sort((a, b) => a - b);
  return +(v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2).toFixed(1);
};
// appMs: swipe arrival to the first write's start (the app's own drawing); writeMs: the write(s).
const stats = rows => ({ swipes: rows.length, medianMs: medianOf(rows.map(r => r.ms)), worstMs: +Math.max(...rows.map(r => r.ms)).toFixed(1),
  medianAppMs: medianOf(rows.map(r => r.appMs)), medianWriteMs: medianOf(rows.map(r => r.writeMs)),
  twoTileMoves: rows.filter(r => r.writes === 2).length });
// 20 swipes: a pixel font sweeps rows 1..21 (crossing the middle line once); native text has nine rows
// under row 0, so it goes 1..9 and back.
const pattern = font => font === 'native' ? [...Array(8).fill('down'), ...Array(8).fill('up'), ...Array(4).fill('down')] : Array(20).fill('down');
async function run(font, gap) {
  await toRowOne();
  await entries();
  for (const action of pattern(font)) await input(action, gap);
  await wait(1500);
  const log = await entries();
  const writes = log.map(e => parse(e, 'Native done ')).filter(isWrite);
  if (!gap) {
    // A burst arrives faster than one write, so writes chain back to back and cannot be told apart
    // per swipe: report the writes for the 20 swipes and the time from the last swipe until the last
    // write (the newest cursor shown).
    const swipes = log.map(e => parse(e, 'Hub event ')).filter(h => h && [1, 2].includes(h.detail?.textEvent?.eventType ?? h.detail?.sysEvent?.eventType));
    return { swipes: swipes.length, writes: writes.length, lastSwipeToShownMs: +(writes.at(-1).at - swipes.at(-1).at).toFixed(1),
      firstSwipeToShownMs: +(writes.at(-1).at - swipes[0].at).toFixed(1) };
  }
  return { ...stats(pair(log)), writes: writes.length };
}
// Rows on screen (row 0 included): native 10, Terminus 6x12 22, Scientifica 5x11 24 (fineListLayout).
const ROWS = { native: 10, terminus: 22, scientifica: 24 };
// One swipe past the last row: the next page (pixel fonts keep the mounted tile page and send the
// tiles that changed; native text rebuilds the page).
async function pageTurn(font) {
  await toRowOne();
  for (let i = 1; i < ROWS[font] - 1; i++) await input('down', 150);
  await wait(800);
  await entries();
  await input('down', 2000);
  const log = await entries();
  const hub = log.map(e => parse(e, 'Hub event ')).find(h => h && (h.detail?.textEvent?.eventType ?? h.detail?.sysEvent?.eventType) === 2);
  const done = log.map(e => parse(e, 'Native done ')).filter(d => d && ['rebuildPageContainer', 'updateImageRawData', 'textContainerUpgrade'].includes(d.method));
  const last = done.filter(d => d.method !== 'textContainerUpgrade' || d.name !== 'menu-cursor').at(-1) ?? done.at(-1);
  return { ms: +(last.at - hub.at).toFixed(1), rebuild: done.some(d => d.method === 'rebuildPageContainer'),
    tiles: done.filter(d => d.method === 'updateImageRawData').length };
}

// Refresh sessions picks up the 25 sessions.
await menu(0);
const results = {};
for (const font of ['native', 'terminus', 'scientifica']) {
  if (font !== listFont) await chooseListFont(font);
  await toRowOne();
  const shot = await fetch(`${sim}/api/screenshot/glasses`);
  await writeFile(`${out}/sim-coding-${font}.png`, Buffer.from(await shot.arrayBuffer()));
  results[font] = { slow: await run(font, 700), fast: await run(font, 40), burst: await run(font, 0), pageTurn: await pageTurn(font) };
  console.log(font, JSON.stringify(results[font]));
}
// Leave the simulator's list font as it was found: native text.
await chooseListFont('native');
await writeFile(`${out}/sim-timings.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
