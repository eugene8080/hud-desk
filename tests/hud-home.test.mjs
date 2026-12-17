// The HUD home page on the glasses (2026-12-11; app/src/hud-home/, docs/hud-home/README.md 'Glasses build v1'):
// the lifted renderer on the v1 design with invented data, the panel pixels and tiles, the exchange countdowns,
// the read limits, the rail's ball and the bridge's agenda route. Invented data only (public repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
import * as pure from '../app/src/hud-home/hud-pure.mjs';
import { createHud as createBridgeHud, latestCodingMessage } from '../bridge/hud.mjs';
import { createHudChanges } from '../bridge/hud-changes.mjs';
import { createBridge } from '../bridge/server.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function load(path, imports = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(transpile(path), { exports, Intl, Date, TextEncoder, setTimeout, clearTimeout, ...globals,
    require: name => { if (!(name in imports)) throw new Error(`${path} requires ${name}`); return imports[name]; } });
  return exports;
}
const { exports: i18n } = loadI18n();
const text = load('text.ts', { './i18n': i18n });
const glyphs = load('fonts/glyphs.ts');
const prop = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': prop });
const metrics = load('hud-home/vector-metrics.ts');
const fonts = load('hud-home/hud-fonts.ts', { '../fonts/glyphs': glyphs, '../fonts/proportional': prop, './vector-metrics': metrics });
const exchanges = load('hud-home/exchanges.ts');
const privateRegistry = appLoader()('hud-home/styles/private-registry.ts');
const catalog = load('hud-home/hud-catalog.ts', { './exchanges': exchanges, './styles/private-registry': privateRegistry });
const data = load('hud-home/hud-data.ts', { './exchanges': exchanges, './hud-catalog': catalog });
const crisp = load('hud-home/hud-crisp.ts', { '../fine-text': fine });
const render = load('hud-home/hud-render.ts', { '../fine-text': fine, './hud-pure.mjs': pure, './hud-fonts': fonts,
  './hud-data': data, './hud-crisp': crisp, './hud-catalog': catalog, './styles/private-registry': privateRegistry, './hud-weather-cluster': load('hud-home/hud-weather-cluster.ts') });
const feed = load('hud-home/hud-feed.ts', { './exchanges': exchanges, './hud-catalog': catalog }, { AbortController });
const design = load('hud-home/hud-design.ts');
const track1Scaled = load('hud-home/styles/track1-scaled.ts');
const vectorLedger = load('hud-home/styles/vector-ledger.ts', { '../hud-design': design, './track1-scaled': track1Scaled });
const rainArchiveMod = load('hud-home/styles/rain-archive.ts', { '../hud-data': data });
// The style registry with every registered style, through the shared loader (tests/app-loader.mjs).
const sharedLoader = appLoader();
const stylesMod = sharedLoader('hud-home/styles/index.ts');
const jarvisPanelMod = sharedLoader('hud-home/styles/jarvis-panel.ts');
const home = load('hud-home/hud-home.ts', { './hud-feed': feed, './hud-data': data, './hud-render': render, './hud-design': design,
  './hud-fonts': fonts, './hud-catalog': catalog, './styles': stylesMod, './styles/jarvis-panel': jarvisPanelMod, './styles/private-registry': privateRegistry });
const weatherMod = load('hud-home/hud-weather.ts', {}, { URLSearchParams });

const UTC = (s) => Date.parse(s);
// Objects made in the VM have its Object prototype: compare their JSON.
const plain = (value) => JSON.parse(JSON.stringify(value));
const MIN = 60_000;
// Friday 2026-12-11 14:32 in Hong Kong (UTC+8): NYSE closed (opens 14:30 UTC), HKEX in its afternoon session.
const NOW = UTC('2026-12-11T06:32:00Z');
const HK = 8 * 60;

function controller(over = {}) {
  const calls = [];
  const deps = {
    now: () => NOW, offsetMinutes: () => HK, modules: () => ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], active: () => 'chat',
    bridge: () => true, demo: () => true, inkLevel: () => 15, canvas: () => null,
    readers: { provider: () => 'twelve-data', quotas: () => [], quotesFor: async () => [], readMessages: async () => ({ items: [], unread: 0 }),
      readCodingMessages: async () => [], readAgenda: async () => [], readUsage: async () => ({}), readMailUnread: async () => null, readCoding: async () => null,
      readWeather: async () => null, readBatteries: async () => ({}) },
    changed: () => calls.push('changed'), setTimer: () => 0, clearTimer: () => {},
    ...over,
  };
  return { hud: home.createHudHome(deps, registeredHudStyleIds(sharedLoader)), calls };
}

// Feed deps with every reader stubbed; a test overrides the ones it watches.
const ALL_NEEDS = { messages: true, codingMessages: true, agenda: true, usage: true, mail: true, coding: true, weather: true, battery: true };
const feedDeps = over => ({
  now: () => NOW, bridge: () => true, provider: () => 'twelve-data', quotas: () => [], markets: () => [], needs: () => ALL_NEEDS,
  readQuotes: async () => ({}), readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [], readAgenda: async () => [], readUsage: async () => ({}),
  readMailUnread: async () => null, readCoding: async () => null, readWeather: async () => null, readBatteries: async () => ({}),
  changed: () => {}, ...over,
});
const hits = (a, b, gap = 0) => a[0] < b[2] + gap && a[2] + gap > b[0] && a[1] < b[3] + gap && a[3] + gap > b[1];

test('every style defaults to Coding messages and restores a saved Coding alerts choice', () => {
  const { hud } = controller();
  const demo = plain(home.hudDemoInputs(NOW).codingMessages);
  assert.deepEqual(demo.map(item => item.from), ['atlas', 'beacon', 'tandem', 'quartz']);
  for (const style of hud.styles()) {
    hud.setStyle(style.id);
    if (!style.design.slots.some(item => item.kind === 'list')) {
      assert.ok(style.design.slots.some(item => item.show && item.field === 'coding.waiting'), `${style.id} defaults to coding unread icon`);
      continue;
    }
    const slot = style.design.slots.find(item => item.field === 'feed.codingMessages');
    assert.ok(slot?.show, style.id);
    assert.equal(style.design.slots.some(item => item.field === 'feed.coding'), false, style.id);
    const rendered = () => hud.frame().report.texts.filter(item => item.slot === slot.id).map(item => item.text).join(' ');
    assert.match(rendered(), /atlas:.*Import skips.*beacon:/, style.id);
    const saved = JSON.stringify({ [slot.id]: { field: 'feed.coding', params: {} } });
    const restored = catalog.parseOverrides(saved, style.design, hud.hud);
    hud.setOverrides(restored);
    assert.equal(hud.design().slots.find(item => item.id === slot.id).field, 'feed.coding', style.id);
    assert.equal(data.designNeeds(hud.design()).codingMessages, false);
    assert.equal(data.designNeeds(hud.design()).coding, true);
    assert.match(rendered(), /Approve.*Tests pass/, style.id);
  }
});

test('Coding preview uses the last assistant message and cleans reader text', () => {
  assert.equal(latestCodingMessage([
    '/ Write the parser', '> An obsolete reply.', '> \x1b[32m已修正匯入\x1b[0m',
    '  <tool_result>private command output', '  more tool noise</tool_result>', '  [Image 2]',
    '  ', '  All   tests\tpass.', '', '/ What about retrying?',
    '> <tool_call>run tests</tool_call>', '> Conversation-only text is unavailable for this terminal format.',
  ].join('\r\n')), '已修正匯入 All tests pass.');
  assert.equal(latestCodingMessage('/ only a user prompt'), '');
  assert.equal(latestCodingMessage('> Retries pass.\n> ? Which next?\n  1. Build\n> Hold to answer by voice.', 'hermes-transcript'), 'Retries pass.');
  assert.equal(latestCodingMessage('> ' + '測'.repeat(300)), '測'.repeat(279) + '…');
});

test('Coding previews share concurrent refreshes and reread only changed sessions after expiry', async () => {
  let now = NOW, listings = 0;
  const reads = [];
  const rows = [{ handle: 'older', workspaceName: 'Beacon', lastOutputAt: 1 },
    { handle: 'newer', worktreeName: 'Atlas', lastOutputAt: 2 }];
  const hud = createBridgeHud({ now: () => now, coding: {
    listThreads: async () => { listings++; return rows; },
    readHistory: async handle => { reads.push(handle); return { text: `> Reply from ${handle}` }; },
  } });
  const route = hud.routes['GET /api/hud/coding-messages'];
  const first = { ok: true, items: [{ from: 'Atlas', text: 'Reply from newer' }, { from: 'Beacon', text: 'Reply from older' }] };
  assert.deepEqual(await Promise.all([route(), route()]), [first, first]);
  assert.deepEqual(await route(), first);
  assert.equal(listings, 1);
  assert.deepEqual(reads, ['newer', 'older']);
  rows[0].lastOutputAt = 3;
  now += MIN;
  assert.deepEqual((await route()).items.map(item => item.from), ['Beacon', 'Atlas']);
  assert.equal(listings, 2);
  assert.deepEqual(reads, ['newer', 'older', 'older']);
});

test('HUD initials handle punctuation, camel case, CJK, emoji and single words', () => {
  for (const [name, expected] of [
    ['Ella Wren', 'EW'], ['Robin Marsh', 'RM'], ['Lake Circuit', 'LC'], ['orca-glass', 'OG'],
    ['overlay-flow', 'OF'], ['overlay_flow', 'OF'], ['overlay.flow', 'OF'], ['overlayFlow', 'OF'],
    ['HTTPServer', 'HS'], ['Claude', 'CL'], ['Élodie', 'ÉL'], ['金 小梅', '金小'], ['山田太郎', '山田'],
    ['김민준', '김민'], ['☀️ Robin 🚀 Marsh', 'RM'], ['ℹ️ Ella Wren', 'EW'], ['✨', ''], ['Q', 'Q'],
  ]) assert.equal(data.hudInitials(name), expected, name);
});

test('the bridge gives the HUD both labels, skips duplicate handles and leaves distinct sessions available', async () => {
  const rows = [
    { handle: 'one', worktreeName: 'overlay-flow', title: 'Verify first', lastOutputAt: 5 },
    { handle: 'one', worktreeName: 'overlay-flow', title: 'Duplicate handle', lastOutputAt: 4 },
    { handle: 'two', worktreeName: 'overlay-flow', title: 'Verify second', lastOutputAt: 3 },
    { handle: 'three', worktreeName: 'overlay-flow', title: 'Review layout', lastOutputAt: 2 },
    { handle: 'local:codex:fixture', workspaceName: 'local-project', title: 'Read the notes', lastOutputAt: 1 },
  ];
  const reads = [];
  const bridge = createBridgeHud({ coding: {
    listThreads: async () => rows,
    readHistory: async handle => { reads.push(handle); return { text: handle === 'three' ? '> Layout fixed.' : '> Verification passed.' }; },
  } });
  const route = bridge.routes['GET /api/hud/coding-messages'];
  const result = await route(new URLSearchParams({ labels: '1' }));
  assert.deepEqual(reads, ['one', 'two', 'three', 'local:codex:fixture']);
  assert.deepEqual((await route()).items.map(row => row.from), ['overlay-flow', 'overlay-flow', 'local-project']);
  const { hud } = controller({ demo: () => false });
  hud.feed.state.codingMessages = result.items;
  const incoming = [{ from: 'Ella Wren', text: 'Same text.' }];
  hud.feed.state.messages = incoming;
  assert.deepEqual(plain(hud.data().codingFeed.map(row => row.from)), ['overlay-flow', '2 overlay-flow', 'local-project']);
  hud.setCodeLabel('session');
  assert.deepEqual(plain(hud.data().codingFeed.map(row => row.from)), ['Verify first', 'Verify second', 'Review layout', 'Read the notes']);
  hud.setNames('initials');
  assert.deepEqual(plain(hud.data().codingFeed.map(row => row.from)), ['VF', 'VS', 'RL', 'RT']);
  assert.deepEqual(plain(hud.data().feed), [{ from: 'EW', text: 'Same text.' }]);
  assert.equal(incoming[0].from, 'Ella Wren');
  assert.equal(result.items[0].workspace, 'overlay-flow');
});

test('GET /api/hud/coding-messages is private, paired, read-only and returns previews only', async t => {
  const previews = [];
  const server = createBridge({
    token: 'fixture-bearer', mailConfig: null, beeperConfig: null, readerConfig: { enabled: false },
    localAgentsConfig: { enabled: false }, aiOptions: { calendar: null }, privateHosts: ['device.example.test'],
    orcaClient: {
      listThreads: async () => [
        { handle: 'old', title: 'Beacon', lastOutputAt: 1 },
        { handle: 'user-only', title: 'Unanswered', lastOutputAt: 4 },
        { handle: 'new', worktreeName: 'Atlas', title: 'A private title', lastOutputAt: 3 },
      ],
      readHistory: async handle => {
        previews.push(handle);
        return { text: { old: '> Retries pass.', 'user-only': '/ A draft', new: '/ Import data\n> Import skips dupes.' }[handle] };
      },
    },
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const get = (host, auth = true, method = 'GET', path = '/api/hud/coding-messages') => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: server.address().port, path, method,
      headers: { host, ...(auth && { authorization: 'Bearer fixture-bearer' }) } }, async res => {
      try {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        resolve({ status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString()) });
      } catch (error) { reject(error); }
    });
    req.on('error', reject);
    req.end();
  });
  assert.equal((await get('public.example.test')).status, 403);
  assert.equal((await get('device.example.test', false)).status, 401);
  assert.equal((await get('device.example.test', true, 'POST')).status, 404);
  assert.deepEqual(previews, []);
  assert.equal((await get('device.example.test', true, 'GET', '/api/capabilities')).data.hudCodingMessages, true);
  assert.deepEqual(await get('device.example.test'), { status: 200, data: { ok: true, items: [
    { from: 'Atlas', text: 'Import skips dupes.' }, { from: 'Beacon', text: 'Retries pass.' },
  ] } });
  const labelled = await get('device.example.test', true, 'GET', '/api/hud/coding-messages?labels=1');
  assert.deepEqual(labelled.data.items[0], { from: 'Atlas', workspace: 'Atlas', session: 'A private title', text: 'Import skips dupes.' });
  const changesPath = '/api/hud/changes?coding=';
  assert.equal((await get('public.example.test', true, 'GET', changesPath)).status, 403);
  assert.equal((await get('device.example.test', false, 'GET', changesPath)).status, 401);
  const changes = await get('device.example.test', true, 'GET', changesPath);
  assert.equal(changes.status, 200);
  assert.deepEqual(Object.keys(changes.data.revisions), ['coding']);
  assert.match(changes.data.revisions.coding, /^[0-9a-f]{64}$/);
});

test('the app carries the editor renderer, fonts and the v1 design the build script writes', () => {
  execFileSync(process.execPath, ['scripts/build-hud-home-app.mjs', '--check'], { cwd: root, stdio: 'pipe' });
  const { hud } = controller();
  assert.equal(hud.base.name, 'Investor');
  assert.equal(hud.base.global.render, 'pixel');
  // Every font the design names exists: Scientifica is HUD Desk's own pixel font, the outline fonts are bundled.
  for (const id of fonts.designFontIds(hud.base)) assert.ok(hud.hud.FONTS[id] || hud.hud.VFONTS[id], `${id} is available`);
  assert.ok(hud.hud.VFONTS.blexmono && hud.hud.VFONTS.robotomono);
  // The pixel font conversion equals the editor's embedded table (the generator's own output).
  const html = readFileSync(new URL('../docs/hud-home/hud-home-editor.html', import.meta.url), 'utf8');
  const editor = JSON.parse(/\{"id":"scientifica"[^\n]*\}/.exec(html)[0]);
  assert.equal(fonts.hudPixelFont('scientifica').glyphs, editor.glyphs);
});

test('v1 draws every slot with invented data: nothing off the canvas, the centre clear, slots apart', () => {
  const { hud } = controller();
  // Demo mode draws the Demo securities (hud-home.ts demoDesign): the same slots with invented indices and tickers.
  const base = home.demoDesign(hud.base);
  const d = hud.data();
  const canvas = render.softCanvas();
  const report = hud.hud.drawHud(canvas.ctx, d, base);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.slots.length, base.slots.filter(s => s.show).length);
  assert.deepEqual(report.slots.map(s => s.id).sort(), ['agenda', 'hkex', 'hsi', 'modules', 'msgs', 'ndx', 'nvda', 'nvdac', 'nyse', 'spx', 'spxarc', 'tcnt', 'tcntc', 'time']);
  const kc = base.global.keepClear, keep = [288 - kc.w / 2, 144 - kc.h / 2, 288 + kc.w / 2, 144 + kc.h / 2];
  for (const s of report.slots) assert.equal(hits(s.box, keep), false, `${s.id} enters the keep-clear box`);
  // Each slot's lit pixels (its outline-font texts as their boxes): no two slots share a pixel.
  const masks = new Map();
  for (const slot of base.slots) {
    const one = render.softCanvas();
    const r = hud.hud.drawHud(one.ctx, d, { ...base, slots: [slot] });
    const lit = new Set();
    for (let i = 0; i < 576 * 288; i++) if (one.data[i * 4 + 1] > 0) lit.add(i);
    for (const t of r.texts) for (let y = Math.floor(t.y0); y < Math.ceil(t.y1); y++) for (let x = Math.floor(t.x0); x < Math.ceil(t.x1); x++) lit.add(y * 576 + x);
    assert.ok(lit.size > 0, `${slot.id} draws`);
    masks.set(slot.id, lit);
  }
  const ids = [...masks.keys()];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    let shared = 0;
    for (const p of masks.get(ids[i])) if (masks.get(ids[j]).has(p)) shared++;
    assert.equal(shared, 0, `${ids[i]} and ${ids[j]} overlap`);
  }
  // The values the slots show (the readouts' texts).
  const texts = report.texts.map(t => t.text);
  for (const value of ['14:32', 'NYSE', '7H58', '1H28', 'DEMO500', '+0.4', 'DEMOTECH', '+0.8', 'DEMOASIA', '-0.5', 'FBKM US', '131.40', '+2.07%', 'CTSO HK', '18.02', '-2.17%', 'Alex:', 'MSG', 'CODE', 'atlas:', '42%', 'CHAT']) {
    assert.ok(texts.some(t => t.includes(value)), `"${value}" is drawn (${texts.join(' | ')})`);
  }
});

test('long text clips inside its slot; missing data draws dim dashes', () => {
  const { hud } = controller({ demo: () => false });
  const base = hud.inputs();
  const long = data.hudData(hud.base, { ...base, messages: [{ from: 'A very long sender name indeed', text: 'x'.repeat(300) }], unread: 1,
    agenda: [{ title: 'A meeting with a very long title that cannot fit', startAt: NOW + 30 * MIN }], quotes: {} });
  const canvas = render.softCanvas();
  const report = hud.hud.drawHud(canvas.ctx, long, hud.base);
  assert.deepEqual(report.warnings, []);
  assert.ok(report.texts.some(t => t.slot === 'msgs' && t.clipped), 'the message is clipped with an ellipsis');
  // No quotes: price boxes, bars and dials show '--' at a dim level.
  const drawn = data.drawnDesign(hud.base, long, hud.hud, true);
  for (const id of ['spx', 'ndx', 'hsi', 'nvda', 'nvdac', 'tcnt', 'tcntc']) {
    const before = hud.base.slots.find(s => s.id === id).brightness, after = drawn.slots.find(s => s.id === id).brightness;
    assert.ok(after < before, `${id} dims without data (${before} -> ${after})`);
  }
  assert.ok(report.texts.some(t => t.slot === 'nvda' && t.text === '--'));
  // No bridge: the messages, agenda and Claude usage dim; the clock and countdowns stay lit.
  const offline = data.drawnDesign(hud.base, long, hud.hud, false);
  for (const id of ['msgs', 'agenda', 'spxarc']) assert.ok(offline.slots.find(s => s.id === id).brightness < hud.base.slots.find(s => s.id === id).brightness, id);
  for (const id of ['time', 'nyse', 'hkex', 'modules']) assert.equal(offline.slots.find(s => s.id === id).brightness, hud.base.slots.find(s => s.id === id).brightness, id);
});

test('the frame is four 288x144 tiles in 16 panel levels, scaled by Extra dimming; only changed tiles are sent', () => {
  const { hud } = controller();
  const frame = hud.frame();
  assert.equal(frame.tiles.length, 4);
  for (const tile of frame.tiles) assert.equal(tile.length, 288 * 144);
  const levels = new Set(frame.tiles.flat());
  assert.ok(levels.size > 3 && levels.size <= 16, `${levels.size} levels`);
  for (const v of levels) assert.equal(v % 17, 0, `${v} is a panel level`);
  assert.ok(frame.tiles.every(tile => tile.some(v => v > 0)), 'every quarter has something lit');
  const dimHome = controller({ inkLevel: () => 5 }).hud;
  const dim = dimHome.frame();
  const dimPixels = dim.tiles.flat();
  const crispPixels = dimHome.frame(15, true).tiles.flat();
  assert.ok(dimPixels.every((v, i) => v === (crispPixels[i] ? 6 * 17 : 0)), 'deep dimming changes only the crisp mask ink');
  // The same frame again sends nothing; the ball one step right (Coding to Email, both left of the centre) only tile 1.
  assert.deepEqual(plain(render.changedTiles(frame.tiles, hud.frame().tiles)), []);
  hud.cycleBall(1);
  assert.deepEqual(plain(render.changedTiles(frame.tiles, hud.frame().tiles)), [0]);
  assert.deepEqual(plain(render.changedTiles(undefined, frame.tiles)), [0, 1, 2, 3]);
});

test('exchange countdowns: own time zone and daylight saving, weekends, holidays, half days and lunch', () => {
  const state = (iso, id) => plain(exchanges.marketState(UTC(iso), id));
  // NYSE in winter (EST) and summer (EDT): 09:00 local is 30 minutes before the open.
  assert.deepEqual(state('2026-12-11T14:00:00Z', 'NYSE'), { open: false, toOpen: 30 });
  assert.deepEqual(state('2026-07-06T13:00:00Z', 'NYSE'), { open: false, toOpen: 30 });
  assert.deepEqual(state('2026-12-11T20:00:00Z', 'NYSE'), { open: true, toClose: 60 });
  // Saturday: Monday's open (2 days less 30 minutes); Christmas Friday: Monday 28 Dec.
  assert.deepEqual(state('2026-12-12T15:00:00Z', 'NYSE'), { open: false, toOpen: 2 * 1440 - 30 });
  assert.deepEqual(state('2026-12-25T15:00:00Z', 'NYSE'), { open: false, toOpen: 3 * 1440 - 30 });
  // The day after Thanksgiving closes at 13:00 New York time.
  assert.deepEqual(state('2026-11-27T17:30:00Z', 'NYSE'), { open: true, toClose: 30 });
  assert.equal(state('2026-11-27T18:30:00Z', 'NYSE').open, false);
  // HKEX: the morning session counts to the 12:00 lunch close, lunch to the 13:00 open, the afternoon to 16:00.
  assert.deepEqual(state('2026-12-11T02:00:00Z', 'HKEX'), { open: true, toClose: 120 });
  assert.deepEqual(state('2026-12-11T04:30:00Z', 'HKEX'), { open: false, toOpen: 30 });
  assert.deepEqual(state('2026-12-11T07:00:00Z', 'HKEX'), { open: true, toClose: 60 });
  // Lunar New Year eve 2026 is a half day; 17-19 Feb are holidays; the next open is Friday 20 Feb 09:30 HKT.
  assert.deepEqual(state('2026-02-16T03:00:00Z', 'HKEX'), { open: true, toClose: 60 });
  assert.deepEqual(state('2026-02-16T05:00:00Z', 'HKEX'), { open: false, toOpen: (UTC('2026-02-20T01:30:00Z') - UTC('2026-02-16T05:00:00Z')) / MIN });
  // A countdown rounds up: 30 seconds before the open still shows 1 minute.
  assert.deepEqual(state('2026-12-11T14:29:30Z', 'NYSE'), { open: false, toOpen: 1 });
  // The fields use it: OPEN while open, SHUT while closed.
  const { hud } = controller();
  const at = iso => data.hudData(hud.base, { ...hud.inputs(), now: UTC(iso) });
  assert.equal(hud.hud.resolveField('market.open', { exchange: 'NYSE' }, at('2026-12-11T15:00:00Z')).text, 'OPEN');
  assert.equal(hud.hud.resolveField('market.open', { exchange: 'NYSE' }, at('2026-12-11T14:00:00Z')).text, '30M');
  assert.equal(hud.hud.resolveField('market.close', { exchange: 'HKEX' }, at('2026-12-11T09:00:00Z')).text, 'SHUT');
  assert.equal(hud.hud.resolveField('market.close', { exchange: 'HKEX' }, at('2026-12-11T07:00:00Z')).text, '1H00');
});

test('the clock is the phone clock in its zone', () => {
  const d = data.hudData(controller().hud.base, { now: UTC('2026-12-11T23:05:00Z'), offsetMinutes: -300, modules: ['coding'], ball: 0 });
  assert.equal(d.time, '18:05');
  assert.equal(d.date, '2026-12-11');
  assert.equal(controller().hud.hud.resolveField('time.clock', {}, d).text, '18:05');
});

test('market reads: at most every 5 minutes while open (FMP 15), once after the close, never past 80 % of the credits', () => {
  const open = UTC('2026-12-11T15:00:00Z'); // NYSE open
  assert.equal(feed.marketDue('NYSE', open, undefined, 'twelve-data', []), true);
  assert.equal(feed.marketDue('NYSE', open, open - 4 * MIN, 'twelve-data', []), false);
  assert.equal(feed.marketDue('NYSE', open, open - 5 * MIN, 'twelve-data', []), true);
  assert.equal(feed.marketDue('NYSE', open, open - 10 * MIN, 'fmp', []), false);
  assert.equal(feed.marketDue('NYSE', open, open - 15 * MIN, 'fmp', []), true);
  assert.equal(feed.marketDue('NYSE', open, open - 60 * MIN, 'twelve-data', [{ used: 640, limit: 800 }]), false);
  assert.equal(feed.marketDue('NYSE', open, open - 60 * MIN, 'twelve-data', [{ used: 10, limit: 800, dailyLimited: true }]), false);
  assert.equal(feed.marketDue('NYSE', open, undefined, 'fmp', [{ used: 200, limit: 250 }]), false);
  const closed = UTC('2026-12-11T22:00:00Z'); // after the 21:00 UTC close
  assert.equal(feed.marketDue('NYSE', closed, UTC('2026-12-11T20:58:00Z'), 'twelve-data', []), true, 'one read after the close');
  assert.equal(feed.marketDue('NYSE', closed, UTC('2026-12-11T21:10:00Z'), 'twelve-data', []), false, 'then none');
  assert.equal(feed.symbolExchange('0700.HK'), 'HKEX');
  assert.equal(feed.symbolExchange('HSI'), 'HKEX');
  assert.equal(feed.symbolExchange('SPX'), 'NYSE');
  // Provider forms.
  assert.equal(feed.providerSymbol('SPX', 'bloomberg', true), 'SPX Index');
  assert.equal(feed.providerSymbol('0700.HK', 'bloomberg', false), '700 HK Equity');
  assert.equal(feed.providerSymbol('NVDA', 'bloomberg', false), 'NVDA US Equity');
  assert.equal(feed.providerSymbol('SPX', 'fmp', true), '^GSPC');
  assert.equal(feed.providerSymbol('0700.HK', 'twelve-fmp', false), '0700.HK');
  assert.equal(feed.providerSymbol('0700.HK', 'twelve-data', false), '700:HKEX');
  assert.equal(feed.providerSymbol('SPX', 'demo', true), null);
});

test('a day of minute ticks reads each symbol within the limits; no bridge, no bridge reads', async () => {
  let now = UTC('2026-12-10T16:00:00Z'); // Thursday 00:00 in Hong Kong
  const reads = new Map(), other = [];
  const markets = [['NVDA', false], ['0700.HK', false], ['SPX', true], ['HSI', true]]
    .map(([name, index]) => ({ name, index, params: {}, exchange: feed.symbolExchange(name) }));
  const f = feed.createHudFeed(feedDeps({
    now: () => now, bridge: () => false, markets: () => markets,
    readQuotes: async names => { for (const n of names) reads.set(n.name, (reads.get(n.name) ?? 0) + 1); return {}; },
    readMessages: async () => { other.push('m'); return { items: [], unread: 0 }; },
    readAgenda: async () => { other.push('a'); return []; }, readUsage: async () => { other.push('u'); return {}; },
  }));
  for (let i = 0; i < 24 * 60; i++) { await f.tick(); now += MIN; }
  // NYSE: 390 open minutes -> 78 reads at 5-minute steps, plus the first read and one after the close.
  assert.ok(reads.get('NVDA') <= 390 / 5 + 2, `NVDA ${reads.get('NVDA')}`);
  assert.ok(reads.get('SPX') <= 390 / 5 + 2, `SPX ${reads.get('SPX')}`);
  // HKEX: 330 open minutes in two sessions -> at most 66 reads plus one per close and the first.
  assert.ok(reads.get('0700.HK') <= 330 / 5 + 3, `0700.HK ${reads.get('0700.HK')}`);
  assert.ok(reads.get('NVDA') >= 70 && reads.get('0700.HK') >= 60, 'it does read while open');
  assert.deepEqual(other, []);
});

test('with the bridge, chat and coding messages every minute, agenda every 5 minutes, usage every 2', async () => {
  let now = UTC('2026-12-12T03:00:00Z'), changed = 0, n = 0;
  const counts = { m: 0, c: 0, a: 0, u: 0 };
  const f = feed.createHudFeed(feedDeps({
    now: () => now, bridge: () => true,
    readMessages: async () => { counts.m++; return { items: [{ from: 'Sam', text: `note ${Math.floor(n / 3)}` }], unread: 1 }; },
    readCodingMessages: async () => { counts.c++; return [{ from: 'atlas', text: 'Import fixed.' }]; },
    readAgenda: async () => { counts.a++; return []; }, readUsage: async () => { counts.u++; return { claude5h: 40 }; },
    changed: () => { changed++; },
  }));
  for (let i = 0; i < 10; i++) { await f.tick(); n++; now += MIN; }
  assert.deepEqual(counts, { m: 10, c: 10, a: 2, u: 5 });
  assert.ok(changed >= 4 && changed <= 6, `${changed} redraws for 4 new message texts and the first reads`);
  assert.deepEqual(plain(f.state.messages), [{ from: 'Sam', text: 'note 3' }]);
});

function hudTestClock() {
  let time = NOW, sequence = 0;
  const timers = new Map();
  const setTimer = (fn, ms) => { timers.set(++sequence, { fn, at: time + ms }); return sequence; };
  const clearTimer = id => timers.delete(id);
  const flush = () => new Promise(setImmediate);
  return {
    now: () => time, setTimer, clearTimer,
    sleep: (ms, _value, { signal } = {}) => new Promise(resolve => {
      const finish = () => { clearTimer(id); signal?.removeEventListener('abort', finish); resolve(); };
      const id = setTimer(finish, ms);
      signal?.addEventListener('abort', finish, { once: true });
    }),
    async advance(ms) {
      const end = time + ms;
      await flush();
      for (;;) {
        const next = [...timers].sort(([, a], [, b]) => a.at - b.at)[0];
        if (!next || next[1].at > end) break;
        const [id, { at, fn }] = next;
        time = at;
        clearTimer(id);
        fn();
        await flush();
      }
      time = end;
    },
  };
}

async function measureHud({ live, arrivals }) {
  const clock = hudTestClock();
  let serial = 0, waits = 0, lists = 0, writes = 0, acknowledged;
  const changed = [], seenAt = new Map();
  const arrivalsAt = new Map();
  const route = createHudChanges({ messages: () => serial }, clock);
  const { hud } = controller({ now: clock.now, demo: () => false });
  // Measure one mounted Messaging slot and the ordinary clock. The other readers stay static.
  const measured = feed.createHudFeed(feedDeps({
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, foreground: () => live,
    canWait: () => live, waitForChanges: async (known, signal) => {
      waits++;
      return (await route(new URLSearchParams(known), undefined, { signal })).revisions;
    },
    needs: () => ({ messages: true }),
    readMessages: async () => { lists++; return { items: [{ from: 'Sam', text: `note ${serial}` }], unread: 1 }; },
    changed: () => {
      Object.assign(hud.feed.state, measured.state);
      const frame = hud.frame();
      const dirty = render.changedTiles(acknowledged, frame.tiles);
      writes += dirty.length;
      acknowledged = frame.tiles;
      const text = measured.state.messages?.[0]?.text;
      if (text && !seenAt.has(text)) {
        seenAt.set(text, clock.now());
        if (text !== 'note 0') changed.push(plain(dirty));
      }
    },
  }));
  for (const at of arrivals) clock.setTimer(() => { arrivalsAt.set(`note ${++serial}`, clock.now()); }, at);
  measured.start();
  await clock.advance(1000);
  waits = lists = writes = 0;
  changed.length = 0;
  await clock.advance(2 * MIN);
  measured.stop();
  const latencies = [...arrivalsAt].flatMap(([text, at]) => seenAt.has(text) ? [seenAt.get(text) - at] : []);
  return { waits, lists, writes, latencies, changed };
}

test('two minutes of chat traffic and idle count bridge requests and acknowledged HUD tiles', async t => {
  const arrivals = Array.from({ length: 24 }, (_, i) => 2000 + i * 5000);
  const before = await measureHud({ live: false, arrivals });
  const after = await measureHud({ live: true, arrivals });
  const idleBefore = await measureHud({ live: false, arrivals: [] });
  const idleAfter = await measureHud({ live: true, arrivals: [] });
  for (const [label, { waits, lists, writes, latencies }] of Object.entries({ before, after, idleBefore, idleAfter })) {
    t.diagnostic(`${label}: ${(waits + lists) / 2} bridge requests/min (${waits} waits, ${lists} lists), ${writes / 2} tile writes/min, ${latencies.length} arrivals displayed, max ${Math.max(0, ...latencies)} ms latency`);
  }
  assert.equal(after.latencies.length, arrivals.length);
  assert.ok(Math.max(...after.latencies) <= 5000, `${after.latencies}`);
  assert.equal(after.changed.filter(tiles => tiles.length === 2).length, 2, 'only the two minute changes also send the clock tile');
  assert.ok(after.changed.every(tiles => tiles.includes(2) && tiles.length <= 2), `${after.changed}`);
  assert.ok(idleAfter.waits + idleAfter.lists <= idleBefore.lists);
  assert.equal(idleAfter.lists, 0);
  assert.equal(idleAfter.writes, idleBefore.writes);
});

test('messages arriving together produce one tile write with the latest content', async () => {
  const after = await measureHud({ live: true, arrivals: [2000, 2300, 2700] });
  assert.deepEqual(after.changed, [[2]]);
  assert.equal(after.latencies.length, 1);
  assert.ok(after.latencies[0] <= 5000);
});

test('a mounted HUD uses the 10-second fallback only in foreground', async () => {
  const clock = hudTestClock();
  let foreground = true;
  const reads = [];
  const f = feed.createHudFeed(feedDeps({
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, foreground: () => foreground,
    needs: () => ({ messages: true }),
    readMessages: async fresh => { reads.push([clock.now() - NOW, fresh]); return { items: [], unread: 0 }; },
  }));
  f.start();
  await clock.advance(20_000);
  assert.deepEqual(reads, [[0, true], [10_000, true], [20_000, true]]);
  foreground = false;
  f.syncLive();
  await clock.advance(110_000);
  assert.deepEqual(reads.slice(3), [[120_050, false]]);
  f.stop();
  await clock.advance(MIN);
  assert.equal(reads.length, 4);
});

test('the rail ball starts on the module last open and wraps in both directions', () => {
  const { hud } = controller();
  hud.resetBall();
  assert.equal(hud.ballModule(), 'chat');
  assert.equal(hud.cycleBall(-1), true); assert.equal(hud.ballModule(), 'email');
  hud.cycleBall(-1);
  assert.equal(hud.ballModule(), 'coding');
  assert.equal(hud.cycleBall(-1), true);
  assert.equal(hud.ballModule(), 'markets');
  assert.equal(hud.cycleBall(1), true);
  assert.equal(hud.ballModule(), 'coding');
  const d = hud.data();
  assert.deepEqual(plain(d.modules), ['CODE', 'MAIL', 'CHAT', 'READ', 'AI', 'MKTS']);
  assert.equal(d.ball, 0);
  assert.equal(d.module, 2, 'the module last open stays bracketed');
});

test('all released HUD styles draw both ends of the rail after a wrap', () => {
  for (const modules of [['coding', 'email', 'chat', 'reader', 'ai', 'markets'], ['reader', 'ai', 'markets']]) {
    const { hud } = controller({ modules: () => modules, active: () => modules[0] });
    const styles = hud.styles();
    assert.equal(styles.length, 7);
    for (const style of styles) {
      hud.setStyle(style.id);
      hud.resetBall();
      const first = hud.frame().tiles;
      for (let i = 1; i < modules.length; i++) hud.cycleBall(1);
      const last = hud.frame().tiles;
      assert.ok(render.changedTiles(first, last).length, `${style.id} draws distinct endpoints`);
      assert.equal(hud.cycleBall(1), true);
      assert.equal(hud.data().ball, 0);
      assert.deepEqual(plain(render.changedTiles(first, hud.frame().tiles)), [], `${style.id} wraps to first`);
      assert.equal(hud.cycleBall(-1), true);
      assert.equal(hud.data().ball, modules.length - 1);
      assert.deepEqual(plain(render.changedTiles(last, hud.frame().tiles)), [], `${style.id} wraps to last`);
    }
  }
});

test('quotes: price and percent change, worked out from the change when needed; errors give nothing', () => {
  assert.deepEqual(plain(home.hudQuote({ last: 110, change: 10 })), { price: 110, changePct: 10 });
  assert.deepEqual(plain(home.hudQuote({ last: 5, changePct: -1.5 })), { price: 5, changePct: -1.5 });
  assert.equal(home.hudQuote({ last: 5, error: 'plan' }), undefined);
  assert.equal(home.hudQuote({ symbol: 'X' }), undefined);
  assert.equal(home.hudStartOn(''), true);
  assert.equal(home.hudStartOn('off'), false);
});

test('GET /api/hud/agenda: today in the phone zone, titles and times only, never an error', async () => {
  const at = UTC('2026-12-11T02:00:00Z'); // 10:00 in Hong Kong
  const events = [
    { title: 'Design\nreview', startAt: at + 30 * MIN, endAt: at + 60 * MIN, tentative: false, location: 'Room 4' },
    { title: 'Late call', startAt: UTC('2026-12-11T15:30:00Z'), endAt: UTC('2026-12-11T16:00:00Z') }, // 23:30 HKT: today
    { title: 'Tomorrow', startAt: UTC('2026-12-11T16:30:00Z') }, // 00:30 HKT on the 12th
  ];
  let asked;
  const hud = createBridgeHud({ calendar: { upcoming: async opts => { asked = opts; return events; } }, now: () => at, log: () => {} });
  const answer = await hud.routes['GET /api/hud/agenda'](new URLSearchParams({ zone: 'Asia/Hong_Kong', count: '4' }));
  assert.equal(asked.zone, 'Asia/Hong_Kong');
  assert.deepEqual(answer.events.map(e => e.title), ['Design review', 'Late call']);
  assert.deepEqual(Object.keys(answer.events[0]).sort(), ['endAt', 'startAt', 'title']);
  const ny = await hud.routes['GET /api/hud/agenda'](new URLSearchParams({ zone: 'America/New_York' }));
  assert.deepEqual(ny.events.map(e => e.title), ['Design review'], 'in New York it is still the 10th: only the 21:30 event');
  const bad = await hud.routes['GET /api/hud/agenda'](new URLSearchParams({ zone: '../etc', count: '99' }));
  assert.ok(bad.ok && bad.zone);
  const failing = createBridgeHud({ calendar: { upcoming: async () => { throw new Error('calendar not connected'); } }, log: () => {} });
  assert.deepEqual(await failing.routes['GET /api/hud/agenda'](new URLSearchParams({ zone: 'UTC' })), { ok: true, zone: 'UTC', events: [], error: 'not-connected' });
  assert.equal(createBridgeHud({ calendar: null }), null, 'no calendar: no route');
});

test('HUD styles: the registry builds every style to the contract; Vector Ledger draws through it', () => {
  const { hud } = controller();
  const list = stylesMod.hudStyles(hud.hud);
  assert.deepEqual(list.map(s => s.id), stylesMod.HUD_STYLE_FACTORIES.map(f => f.id));
  for (const s of list) {
    assert.ok(s.name && (s.track === 1 || s.track === 2) && typeof s.draw === 'function' && s.resetLabel, s.id);
    for (const slot of s.design.slots) assert.ok(['dial', 'readout', 'bar', 'list', 'arc', 'modules'].includes(slot.kind), `${s.id}/${slot.id}: ${slot.kind}`);
    assert.equal(s.design.slots.filter(slot => slot.kind === 'modules').length, 1, `${s.id} has one module rail`);
  }
  const vl = list.find(s => s.id === 'vector-ledger');
  assert.equal(vl.name, 'Vector Ledger');
  assert.equal(vl.resetLabel, 'v1.2');
  assert.equal(stylesMod.parseHudStyle('nope', list), 'vector-ledger');
  assert.equal(stylesMod.overridesKey('vector-ledger'), 'hud-overrides');
  assert.equal(stylesMod.overridesKey('rain-archive'), 'hud-overrides-rain-archive');
  // The frame a style gets: resolve, rail, measure, ink.
  const f = render.styleFrame(hud.hud, hud.base, hud.data(), { bridge: true, demo: true, now: NOW });
  assert.equal(f.resolve(hud.base.slots.find(s => s.id === 'time')).text, '14:32');
  assert.deepEqual(plain(f.rail), { modules: ['CODE', 'MAIL', 'CHAT', 'READ', 'AI', 'MKTS'], module: 2, ball: 0 });
  assert.ok(f.measure('14:32', { id: 'blexmono', cap: 13 }) > 30);
  assert.match(f.css({ id: 'robotomono', cap: 8 }), /px "HUDF-robotomono"$/);
  assert.equal(f.ink(0), 'rgb(0,0,0)');
});

test('custom 2-container middle-band HUD tile slicing and composition preserve pixels and keep outside rows black', () => {
  const bandRects = [
    { xPosition: 0, yPosition: 72, width: 288, height: 144 },
    { xPosition: 288, yPosition: 72, width: 288, height: 144 },
  ];
  const full = new Uint8ClampedArray(576 * 288);
  // Stamp sentinel pixels in both left (x<288) and right (x>=288) halves of the y=72..216 middle band,
  // spanning both the upper half (y<144) and lower half (y>=144) of the 4 FINE_TILES grid.
  const pts = [
    [12, 72, 255], [287, 143, 170], [0, 144, 119], [200, 215, 238],
    [288, 72, 204], [575, 143, 153], [288, 144, 85], [560, 215, 255],
  ];
  for (const [x, y, v] of pts) full[y * 576 + x] = v;
  const fine4 = render.panelTiles(full);
  const sliced = render.sliceHudTiles(fine4, bandRects);
  assert.equal(sliced.length, 2);
  assert.equal(sliced[0].length, 288 * 144);
  assert.equal(sliced[1].length, 288 * 144);
  assert.equal(sliced[0][0 * 288 + 12], 255);
  assert.equal(sliced[0][71 * 288 + 287], 170);
  assert.equal(sliced[0][72 * 288 + 0], 119);
  assert.equal(sliced[0][143 * 288 + 200], 238);
  assert.equal(sliced[1][0 * 288 + 0], 204);
  assert.equal(sliced[1][71 * 288 + 287], 153);
  assert.equal(sliced[1][72 * 288 + 0], 85);
  assert.equal(sliced[1][143 * 288 + 272], 255);

  const recomposed = render.composeHudTiles(sliced, bandRects);
  assert.deepEqual(recomposed, fine4, 'sliceHudTiles -> composeHudTiles round-trip is exact for middle-band frames');
});

test('custom 1-container and 3-container non-overlapping HUD tile layouts slice and compose cleanly', () => {
  // Single left-middle 288x144 container leaves right half (x >= 288) pure black when recomposed.
  const oneRect = [{ xPosition: 0, yPosition: 72, width: 288, height: 144 }];
  const full1 = new Uint8ClampedArray(576 * 288);
  full1[72 * 576 + 0] = 255;
  full1[144 * 576 + 150] = 204;
  full1[215 * 576 + 287] = 170;
  full1[144 * 576 + 400] = 255; // outside container -> clipped out
  const sliced1 = render.sliceHudTiles(render.panelTiles(full1), oneRect);
  assert.equal(sliced1.length, 1);
  assert.equal(sliced1[0].length, 288 * 144);
  const comp1 = render.composeHudTiles(sliced1, oneRect);
  assert.equal(comp1[0][72 * 288 + 0], 255);
  assert.equal(comp1[2][0 * 288 + 150], 204);
  assert.equal(comp1[2][71 * 288 + 287], 170);
  assert.equal(comp1[3][0 * 288 + 112], 0, 'right half outside 1-container stays black');

  // 3 non-overlapping containers (left 156x144 + dedicated 192x96 pop-up + right 156x144).
  const threeRects = [
    { xPosition: 0, yPosition: 72, width: 156, height: 144 },
    { xPosition: 156, yPosition: 96, width: 192, height: 96 },
    { xPosition: 420, yPosition: 72, width: 156, height: 144 },
  ];
  const full3 = new Uint8ClampedArray(576 * 288);
  full3[90 * 576 + 22] = 255;
  full3[144 * 576 + 192] = 238;
  full3[144 * 576 + 340] = 187;
  full3[180 * 576 + 520] = 221;
  const fine3 = render.panelTiles(full3);
  const sliced3 = render.sliceHudTiles(fine3, threeRects);
  assert.deepEqual(sliced3.map(t => t.length), [156 * 144, 192 * 96, 156 * 144]);
  assert.deepEqual(render.composeHudTiles(sliced3, threeRects), fine3, '3-container round-trip is exact');
});
