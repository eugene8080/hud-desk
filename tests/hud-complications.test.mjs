// HUD home complications (2026-12-11, worker hud-complications; app/src/hud-home/hud-catalog.ts, hud-weather.ts,
// phone-hud.ts): phone overrides over the bundled design, the field / kind fit, exchanges and indices, the standard
// complications (weather, batteries, usage, counts), the CJK fallback and the phone card. Invented data and fakes for
// geolocation, Open-Meteo and the battery; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { appLoader, registeredHudStyleIds } from './app-loader.mjs';
import * as pure from '../app/src/hud-home/hud-pure.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function load(path, imports = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(transpile(path), { exports, Intl, Date, URLSearchParams, setTimeout, clearTimeout, ...globals,
    require: name => { if (!(name in imports)) throw new Error(`${path} requires ${name}`); return imports[name]; } });
  return exports;
}
const { exports: i18n } = loadI18n();
const text = load('text.ts', { './i18n': i18n }, { TextEncoder });
const glyphs = load('fonts/glyphs.ts');
const prop = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': prop });
const metrics = load('hud-home/vector-metrics.ts');
const fonts = load('hud-home/hud-fonts.ts', { '../fonts/glyphs': glyphs, '../fonts/proportional': prop, './vector-metrics': metrics });
const exchanges = load('hud-home/exchanges.ts');
const catalog = load('hud-home/hud-catalog.ts', { './exchanges': exchanges });
const data = load('hud-home/hud-data.ts', { './exchanges': exchanges, './hud-catalog': catalog });
const crisp = load('hud-home/hud-crisp.ts', { '../fine-text': fine });
const render = load('hud-home/hud-render.ts', { '../fine-text': fine, './hud-pure.mjs': pure, './hud-fonts': fonts,
  './hud-data': data, './hud-crisp': crisp, './hud-catalog': catalog, './hud-weather-cluster': load('hud-home/hud-weather-cluster.ts') });
const feed = load('hud-home/hud-feed.ts', { './exchanges': exchanges, './hud-catalog': catalog });
const design = load('hud-home/hud-design.ts');
const track1Scaled = load('hud-home/styles/track1-scaled.ts');
const vectorLedger = load('hud-home/styles/vector-ledger.ts', { '../hud-design': design, './track1-scaled': track1Scaled });
const rainArchiveMod = load('hud-home/styles/rain-archive.ts', { '../hud-data': data });
// The style registry with every registered style, through the shared loader (tests/app-loader.mjs).
const sharedLoader = appLoader();
const stylesMod = sharedLoader('hud-home/styles/index.ts');
const jarvisPanelMod = sharedLoader('hud-home/styles/jarvis-panel.ts');
const smokedTwinMod = sharedLoader('hud-home/styles/smoked-twin.ts');
const home = load('hud-home/hud-home.ts', { './hud-feed': feed, './hud-data': data, './hud-render': render, './hud-design': design,
  './hud-fonts': fonts, './hud-catalog': catalog, './styles': stylesMod, './styles/jarvis-panel': jarvisPanelMod, './styles/smoked-twin': smokedTwinMod });
const weather = load('hud-home/hud-weather.ts');
const phoneHudMod = load('hud-home/phone-hud.ts', { '../i18n': i18n, './hud-catalog': catalog, './exchanges': exchanges, './hud-design': design, './styles': stylesMod });

const plain = v => JSON.parse(JSON.stringify(v));
const UTC = s => Date.parse(s);
const MIN = 60_000;
const NOW = UTC('2026-12-11T06:32:00Z');
function controller(over = {}) {
  const asked = [];
  const deps = {
    now: () => NOW, offsetMinutes: () => 480, modules: () => ['coding', 'email', 'chat'], active: () => 'coding',
    bridge: () => true, demo: () => false, inkLevel: () => 15, canvas: () => null,
    readers: { provider: () => 'bloomberg', quotas: () => [],
      quotesFor: async symbols => { asked.push(...symbols); return symbols.map(symbol => ({ symbol, last: 100, changePct: 1.5 })); },
      readMessages: async () => ({ items: [], unread: 0 }), readAgenda: async () => [], readUsage: async () => ({}),
      readCodingMessages: async () => [], readMailUnread: async () => null, readCoding: async () => null, readWeather: async () => null, readBatteries: async () => ({}) },
    changed: () => {}, setTimer: () => 0, clearTimer: () => {},
    ...over,
  };
  return { hud: home.createHudHome(deps, registeredHudStyleIds(sharedLoader)), asked };
}

test('overrides: only field and params change; bad entries are dropped; mirror pairs keep layout but own fields', () => {
  const { hud } = controller();
  const base = hud.base, H = hud.hud;
  const raw = JSON.stringify({
    nvda: { field: 'ticker.price', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } },
    nyse: { field: 'market.open', params: { exchange: 'TSE' } },
    spx: { field: 'weather.temp', params: {} },
    msgs: { field: 'ticker.price', params: { ticker: 'X' } },          // a list cannot show a price
    hkex: { field: 'market.close', params: { exchange: 'MOON' } },      // unknown exchange
    nope: { field: 'time.clock', params: {} },                          // unknown slot
    modules: { field: 'time.clock', params: {} },                       // the rail is not editable
    time: { field: 'claude.5h', params: { injected: '<x>' } },          // extra params are dropped
  });
  const o = plain(catalog.parseOverrides(raw, base, H));
  assert.deepEqual(Object.keys(o).sort(), ['nvda', 'nyse', 'spx', 'time']);
  assert.deepEqual(o.time, { field: 'claude.5h', params: {} });
  assert.deepEqual(plain(catalog.parseOverrides('not json', base, H)), {});
  const applied = catalog.applyOverrides(base, o);
  const a = applied.slots.find(s => s.id === 'nvda'), b = applied.slots.find(s => s.id === 'tcnt');
  const before = base.slots.find(s => s.id === 'nvda');
  for (const k of ['x', 'y', 'w', 'scale', 'brightness', 'style', 'mirror']) assert.deepEqual(a[k], before[k], k);
  assert.equal(a.params.ticker, 'AAPL US');
  assert.equal(b.params.ticker, '0700.HK', 'the mirror partner keeps its own field');
  assert.equal(a.x, 576 - b.x, 'and the mirrored position');
  // The base design is untouched.
  assert.equal(base.slots.find(s => s.id === 'nvda').params.ticker, 'NVDA');
});

test('every standard complication is offered where the slot kind can draw it, the same for every design', () => {
  const { hud } = controller();
  const H = hud.hud;
  const ids = kind => catalog.fieldsForKind(H, kind).map(f => f.field);
  const dial = ids('dial'), readout = ids('readout'), list = ids('list'), arc = ids('arc'), bar = ids('bar');
  for (const f of ['claude.5h', 'codex.week', 'agy.other.week', 'weather.temp', 'weather.cond', 'battery.glasses', 'battery.phone', 'market.open',
    'index.move', 'ticker.change', 'messages.unread', 'mail.unread', 'coding.waiting']) assert.ok(dial.includes(f), `dial: ${f}`);
  assert.ok(readout.includes('meeting.title') && readout.includes('date') && readout.includes('weather.cond'));
  assert.deepEqual(plain(list).sort(), ['feed.agenda', 'feed.coding', 'feed.codingMessages', 'feed.messages']);
  assert.ok(arc.includes('day.rose') && !dial.includes('day.rose'));
  assert.ok(!bar.includes('weather.cond') && !bar.includes('date'), 'a bar draws numbers only');
  for (const kind of ['dial', 'readout', 'bar', 'list', 'arc']) for (const f of catalog.fieldsForKind(H, kind)) assert.ok(H.FIELD[f.field], f.field);
  const greyed = catalog.fieldsForKind(H, 'dial', new Set(['battery.phone'])).find(f => f.field === 'battery.phone');
  assert.equal(greyed.available, false, 'a phone without a battery API greys the phone battery');
  // Every field the phone lists has a name in every language.
  for (const lang of i18n.LANGS) for (const f of catalog.FILLABLE_FIELDS) assert.ok(i18n.dictionaryFor(lang)[phoneHudMod.fieldKey(f)], `${lang} ${f}`);
});

test('exchanges: each in its own zone with its lunch break; holidays only where covered; short labels', () => {
  const st = (iso, id) => plain(exchanges.marketState(UTC(iso), id));
  assert.equal(exchanges.EXCHANGE_IDS.length, 15);
  // Tokyo: 09:00-11:30, 12:30-15:30 JST (UTC+9).
  assert.deepEqual(st('2026-12-11T02:45:00Z', 'TSE'), { open: false, toOpen: 45 }); // 11:45 JST: lunch
  assert.deepEqual(st('2026-12-11T06:00:00Z', 'TSE'), { open: true, toClose: 30 });
  // Singapore: 09:00-12:00, 13:00-17:00 SGT (UTC+8).
  assert.deepEqual(st('2026-12-11T04:30:00Z', 'SGX'), { open: false, toOpen: 30 });
  assert.deepEqual(st('2026-12-11T08:30:00Z', 'SGX'), { open: true, toClose: 30 });
  // Shenzhen like Shanghai: 09:30-11:30, 13:00-15:00 CST.
  assert.deepEqual(st('2026-12-11T03:45:00Z', 'SZSE'), { open: false, toOpen: 75 });
  // India 09:15-15:30 IST (UTC+5:30); Korea 09:00-15:30 KST; Taiwan 09:00-13:30.
  assert.deepEqual(st('2026-12-11T03:30:00Z', 'NSE'), { open: false, toOpen: 15 });
  assert.deepEqual(st('2026-12-11T04:00:00Z', 'NSE'), { open: true, toClose: 360 });
  assert.deepEqual(st('2026-12-10T23:50:00Z', 'KRX'), { open: false, toOpen: 10 });
  assert.deepEqual(st('2026-12-11T05:00:00Z', 'TWSE'), { open: true, toClose: 30 });
  // Euronext Paris in summer (CEST) and Xetra; London in BST.
  assert.deepEqual(st('2026-07-06T06:30:00Z', 'EURONEXT'), { open: false, toOpen: 30 });
  assert.deepEqual(st('2026-07-06T06:30:00Z', 'LSE'), { open: false, toOpen: 30 }); // 07:30 BST
  // Holidays: NYSE and HKEX only.
  assert.equal(exchanges.holidaysCovered('NYSE'), true);
  assert.equal(exchanges.holidaysCovered('HKEX'), true);
  assert.equal(exchanges.holidaysCovered('LSE'), false);
  const { hud } = controller();
  const d = data.hudData(hud.base, { ...hud.inputs(), now: UTC('2026-12-11T06:00:00Z') });
  assert.equal(hud.hud.resolveField('market.open', { exchange: 'EURONEXT' }, { ...d, markets: { EURONEXT: { open: false, toOpen: 10 } } }).short, 'PARIS');
  assert.equal(hud.hud.resolveField('market.close', { exchange: 'TSE' }, d).short, 'TSE');
});

test('indices: per-source symbols; one the source cannot give dims on the glasses', () => {
  assert.equal(catalog.indexSymbol('RTY', 'bloomberg'), 'RTY Index');
  assert.equal(catalog.indexSymbol('DAX', 'fmp'), '^GDAXI');
  assert.equal(catalog.indexSymbol('DAX', 'twelve-data'), null);
  assert.equal(catalog.indexSymbol('HSTECH', 'fmp'), null);
  assert.equal(catalog.indexSymbol('KOSPI', 'twelve-fmp'), '^KS11');
  for (const id of ['SPX', 'NDX', 'DJI', 'RTY', 'VIX', 'UKX', 'DAX', 'CAC', 'N225', 'HSI', 'HSTECH', 'CSI300', 'SHCOMP', 'KOSPI', 'AS51', 'TSX']) {
    assert.ok(catalog.indexInfo(id), id);
    assert.ok(catalog.indexSymbol(id, 'bloomberg'), `${id} on Bloomberg`);
  }
  assert.equal(feed.symbolExchange('N225'), 'TSE');
  assert.equal(feed.symbolExchange('DAX'), 'XETRA');
});

test('tickers: a phone pick reads its own source symbol; another source maps the name', async () => {
  assert.equal(catalog.tickerSymbol({ ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' }, 'bloomberg'), 'AAPL US Equity');
  assert.equal(catalog.tickerSymbol({ ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' }, 'fmp'), 'AAPL');
  assert.equal(catalog.tickerSymbol({ ticker: '700 HK' }, 'fmp'), '0700.HK');
  assert.equal(catalog.tickerName('NVDA US Equity'), 'NVDA US');
  assert.equal(catalog.tickerName('700:HKEX'), '700 HK');
  assert.equal(catalog.tickerExchange('SAP GY'), 'XETRA');
  const { hud, asked } = controller();
  hud.setOverrides(plain(catalog.parseOverrides(JSON.stringify({
    nvda: { field: 'ticker.price', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } },
    nvdac: { field: 'ticker.change', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } },
    spx: { field: 'index.move', params: { index: 'DAX' } },
  }), hud.base, hud.hud)));
  await hud.feed.tick();
  assert.ok(asked.includes('AAPL US Equity') && asked.includes('DAX Index'), asked.join(', '));
  const d = hud.data();
  assert.equal(hud.hud.resolveField('ticker.price', { ticker: 'AAPL US' }, d).text, '100.00');
  assert.equal(hud.hud.resolveField('index.move', { index: 'DAX' }, d).short, 'DAX');
});

test('the standard complications: usage meters, counts, batteries and weather reach the slots', () => {
  const meters = plain(data.usageMeters({
    claude: { session: { usedPercent: 42 }, weekly: { usedPercent: 61 }, fable: { usedPercent: 18 } },
    codex: { session: { usedPercent: 12 }, weekly: { usedPercent: 35 } },
    cursor: { monthly: { usedPercent: 54 }, groups: { cursorModels: { monthly: { usedPercent: 20 } }, otherModels: { monthly: { usedPercent: 8 } } } },
    antigravity: { groups: { gemini: { session: { usedPercent: 15 }, weekly: { usedPercent: 30 } }, claudeGpt: { weekly: { usedPercent: 22 } } } },
  }));
  assert.deepEqual(meters, { claude5h: 42, claudeWeek: 61, claudeFable: 18, codex5h: 12, codexWeek: 35, cursorPlan: 54, cursorAuto: 20, cursorApi: 8,
    agyGemini5h: 15, agyGeminiWeek: 30, agyOtherWeek: 22 });
  const { hud } = controller();
  const d = data.hudData(hud.base, { ...hud.inputs(), usage: meters, mailUnread: 12, unread: 5, codingWaiting: 2,
    batteries: { glasses: 76, phone: 58 }, weather: { temp: 21, cond: 'rain', wind: 14, rain: 60, humidity: 70, feels: 19, sunrise: '06:52', sunset: '17:41' } });
  const v = (field, params = {}) => hud.hud.resolveField(field, params, d);
  assert.equal(v('codex.week').value, 35);
  assert.equal(v('mail.unread').value, 12);
  assert.equal(v('messages.unread').value, 5);
  assert.equal(v('coding.waiting').value, 2);
  assert.equal(v('battery.glasses').value, 76);
  assert.equal(v('battery.phone').value, 58);
  assert.equal(v('weather.temp').text, '21°');
  assert.equal(v('weather.cond').text, 'RAIN');
  assert.equal(v('sun.next').short, 'SET');
  // A missing value dims its slot.
  const empty = data.hudData(hud.base, hud.inputs());
  const swapped = catalog.applyOverrides(hud.base, { spx: { field: 'battery.phone', params: {} }, hsi: { field: 'weather.temp', params: {} } });
  const drawn = data.drawnDesign(swapped, empty, hud.hud, true);
  assert.ok(drawn.slots.find(s => s.id === 'spx').brightness < swapped.slots.find(s => s.id === 'spx').brightness);
  assert.ok(drawn.slots.find(s => s.id === 'hsi').brightness < swapped.slots.find(s => s.id === 'hsi').brightness);
  // The design's needs follow the overrides: weather and battery reads only when shown.
  assert.deepEqual(plain(data.designNeeds(swapped)), { messages: true, codingMessages: true, agenda: false, usage: true, mail: false, coding: false, weather: true, battery: true });
  assert.equal(data.designNeeds(hud.base).weather, false);
  // Fahrenheit: the temperature slots get a Fahrenheit range.
  assert.deepEqual([data.withTempUnit(swapped, 'f').slots.find(s => s.id === 'hsi').min, data.withTempUnit(swapped, 'f').slots.find(s => s.id === 'hsi').max], [14, 104]);
});

test('weather: Open-Meteo with a rounded location, cached 30 minutes; GPS asked once, a refusal falls back to a typed place', async () => {
  const calls = [];
  const stored = new Map();
  let now = NOW, geoAsks = 0, geoAnswer = 'ok';
  const answer = { current: { time: '2026-12-11T06:45', temperature_2m: 18.4, apparent_temperature: 17.1,
    relative_humidity_2m: 81, weather_code: 61, is_day: 0, wind_speed_10m: 12.3 },
    hourly: { time: ['2026-12-11T05:00', '2026-12-11T06:00', '2026-12-11T07:00'], precipitation_probability: [45, 70, 54] },
    daily: { sunrise: ['2026-12-11T06:52'], sunset: ['2026-12-11T17:41'] } };
  const w = weather.createHudWeather({
    fetch: async url => { calls.push(String(url)); return { ok: true, json: async () => (String(url).includes('geocoding') ? { results: [{ name: 'Example Town', country: 'Exampleland', latitude: 51.50721, longitude: -0.12758 }] } : answer) }; },
    now: () => now,
    geolocation: () => ({ getCurrentPosition: (ok, fail) => { geoAsks++; if (geoAnswer === 'ok') ok({ coords: { latitude: 22.284567, longitude: 114.158912 } }); else fail({ code: 1 }); } }),
    load: async key => stored.get(key) ?? '', save: async (key, value) => { stored.set(key, value); }, locale: () => 'en-US',
  });
  await w.load();
  assert.equal(w.unit(), 'f', 'en-US defaults to Fahrenheit');
  assert.equal(await w.read(), null, 'no place: no request');
  assert.equal(calls.length, 0);
  const place = plain(await w.useGps());
  assert.deepEqual([place.lat, place.lon], [22.28, 114.16]);
  assert.match(stored.get('hud-weather-place'), /"lat":22.28,"lon":114.16/);
  const got = plain(await w.read());
  assert.deepEqual(got, { temp: 18.4, unit: 'f', feels: 17.1, humidity: 81, wind: 12.3, rain: 70, cond: 'rain', code: 61, isDay: false, sunrise: '06:52', sunset: '17:41' });
  assert.match(calls[0], /latitude=22\.28&longitude=114\.16/);
  assert.doesNotMatch(calls[0], /22\.2845|114\.1589/, 'only the rounded location leaves the phone');
  assert.match(calls[0], /temperature_unit=fahrenheit/);
  assert.equal(new URL(calls[0]).searchParams.get('hourly'), 'precipitation_probability');
  await w.read(); now += 29 * MIN; await w.read();
  assert.equal(calls.length, 1, 'kept 30 minutes');
  now += 2 * MIN; await w.read();
  assert.equal(calls.length, 2);
  // A refused GPS: one ask, the reason kept, no retry; a typed place works.
  geoAnswer = 'denied';
  await assert.rejects(w.useGps(), /denied/);
  assert.equal(w.error(), 'denied');
  assert.equal(geoAsks, 2);
  const typed = plain(await w.findPlace('Example Town'));
  assert.equal(typed.name, 'Example Town, Exampleland');
  assert.deepEqual([typed.lat, typed.lon], [51.51, -0.13]);
  // No geolocation in the WebView at all.
  const noGeo = weather.createHudWeather({ fetch: async () => ({ ok: false }), now: () => now, geolocation: () => undefined,
    load: async () => '', save: async () => {}, locale: () => 'de-DE' });
  await noGeo.load();
  assert.equal(noGeo.unit(), 'c');
  await assert.rejects(noGeo.useGps(), /unavailable/);
  assert.equal(weather.conditionOf(95), 'storm');
  assert.equal(weather.conditionOf(45), 'fog');
  assert.equal(weather.conditionOf(73), 'snow');
  assert.equal(weather.conditionOf(2), 'cloud');
  assert.equal(weather.parseForecast({ nothing: true }), null);
});

test('weather summary joins the existing rounded temperature and English conditions with partial data', () => {
  const { hud } = controller();
  const summary = { field: 'weather.summary', params: {} };
  const slot = { ...hud.base.slots.find(s => s.id === 'nyse'), ...summary };
  for (const [reading, expected] of [
    [{ temp: 15.5, cond: 'cloud', code: 2 }, '16°C Partly cloudy'],
    [{ temp: 2.4, cond: 'snow', code: 73 }, '2°C Snow'],
    [{ temp: -3.2, unit: 'f', cond: 'sun', code: 0 }, '-3°F Clear'],
    [{ temp: 0, unit: 'f' }, '0°F'],
    [{ cond: 'rain' }, 'Rain'],
    [null, '--'],
  ]) {
    const input = data.hudData(hud.base, { ...hud.inputs(), weather: reading });
    assert.equal(hud.hud.resolveField(summary.field, {}, input).full, expected);
    const drawn = data.drawnDesign({ ...hud.base, slots: [slot] }, input, hud.hud, false).slots[0];
    assert.equal(drawn.brightness, expected === '--' ? data.dimLevel(slot.brightness) : slot.brightness);
  }
  const measure = text => [...text].length;
  const fit = (text, width) => hud.hud.fitWeatherSummary(text, width, measure);
  assert.equal(fit('16°C Partly cloudy', 25), null);
  assert.equal(fit('16°C Partly cloudy', 10).s, '16°C Cloud');
  assert.equal(fit('2°C Snow', 6).s, '2°C S…');
  assert.equal(fit('-3°F Clear', 4).s, '-3°F');
  assert.equal(fit('-3°F Clear', 3).scale, 0.75);
  const demo = controller({ demo: () => true, tempUnit: () => 'f' }).hud;
  assert.equal(demo.hud.resolveField(summary.field, {}, demo.data()).full, '70°F Partly cloudy');
});

test('every style accepts the weather summary in its readouts and gates the two-row cluster on available space', () => {
  const { hud } = controller();
  assert.equal(i18n.LANGS.length, 9);
  for (const lang of i18n.LANGS) for (const field of ['weather.summary', 'weather.cluster']) {
    const label = i18n.dictionaryFor(lang)[phoneHudMod.fieldKey(field)];
    assert.ok(label && [...label].length <= 26, `${lang} ${field}`);
  }
  for (const style of hud.styles()) for (const slot of style.design.slots) {
    const accepts = field => !!catalog.checkOverride(style.design, hud.hud, slot.id, { field });
    assert.equal(accepts('weather.summary'), slot.kind === 'readout', `${style.id} ${slot.id}`);
    const area = catalog.weatherClusterArea(style.design, slot);
    assert.equal(accepts('weather.cluster'), !!area, `${style.id} ${slot.id}`);
    if (area) {
      const [x0, y0, x1, y1] = area;
      assert.ok(x1 - x0 >= 52 && y1 - y0 >= 17);
    }
  }
});

test('text the fonts lack: Chinese draws from the shared CJK table, emoji are dropped, never a box', () => {
  const { hud } = controller();
  const f = fonts.hudTextFilter(Object.values(hud.hud.FONTS));
  assert.equal(f('今天開會 OK 😀👍'), '今天開會 OK ');
  assert.equal(f('café'), 'café', 'the app font has Latin-1');
  assert.ok(hud.hud.FONTS.scientifica.glyphs.includes(';4eca:'), 'the CJK table is in the HUD font');
  // A CJK and an emoji message through the renderer: the text reaches the slot, nothing is drawn as a box.
  const d = data.hudData(hud.base, { ...hud.inputs(), messages: [{ from: '陳', text: '明天見 🙂' }, { from: 'Ops', text: '✅ done' }], unread: 2,
    textFilter: f });
  assert.deepEqual(plain(d.feed), [{ from: '陳', text: '明天見' }, { from: 'Ops', text: 'done' }]);
  const canvas = render.softCanvas();
  const frames = [];
  const ctx = new Proxy(canvas.ctx, { get: (t, k) => (k === 'fillRect' ? (...a) => { frames.push(a); return t.fillRect(...a); } : t[k]) });
  const report = hud.hud.drawHud(ctx, d, hud.base);
  assert.ok(report.texts.some(t => t.text.includes('明天見')));
  assert.deepEqual(report.warnings, []);
});

test('Demo mode: a changed ticker and exchange draw invented values at once', () => {
  const { hud } = controller({ demo: () => true });
  hud.setOverrides({ nvda: { field: 'ticker.price', params: { ticker: 'FBKM US' } }, nyse: { field: 'market.open', params: { exchange: 'TSE' } } });
  const d = hud.data();
  assert.notEqual(hud.hud.resolveField('ticker.price', { ticker: 'FBKM US' }, d).value, null);
  assert.equal(hud.hud.resolveField('market.open', { exchange: 'TSE' }, d).short, 'TSE');
  const frame = hud.frame();
  assert.equal(frame.tiles.length, 4);
});

// Choose an option as a user does (the stub DOM's select has no value setter) and fire change.
function choose(document, select, value) {
  for (const o of select.options) o.selected = o.value === value;
  Object.defineProperty(select, 'value', { configurable: true, get: () => value });
  select.dispatchEvent(new document.defaultView.Event('change'));
}
test('the phone card: one row per slot, partners side by side, a typed symbol is checked once, reset clears', async () => {
  const { document } = parseHTML('<html><body><div id="hud-style"></div><div id="hud-slots"></div><button id="hud-reset">Reset</button></body></html>');
  const { hud } = controller();
  let overrides = {};
  let styleNow = 'vector-ledger';
  const checked = [];
  const w = weather.createHudWeather({ fetch: async () => ({ ok: false }), now: () => NOW, geolocation: () => undefined, load: async () => '', save: async () => {}, locale: () => 'en-GB' });
  await w.load();
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => hud.base, hud: () => hud.hud, overrides: () => overrides,
    save: async next => { overrides = plain(next); card.render(); },
    provider: () => 'bloomberg', providerName: () => 'Bloomberg',
    watchlist: async () => ['NVDA US Equity', 'AAPL US Equity'],
    checkTicker: async symbol => { checked.push(symbol); return symbol === 'MSFT US Equity'; },
    unavailable: () => new Set(['battery.phone']), weather: w, weatherChanged: () => {},
    styles: () => [{ id: 'vector-ledger', name: 'Vector Ledger', resetLabel: 'v1.2' }, { id: 'rain-archive', name: 'Archival Index', resetLabel: 'Archival Index' }],
    style: () => styleNow, setStyle: async id => { styleNow = id; card.render(); },
  });
  await card.refreshWatchlist();
  const host = document.getElementById('hud-slots');
  // The style's proper name, the words around it in the language (Eugene, 2026-12-11: track 1 is 'Vector Ledger').
  assert.equal(design.HUD_DESIGN_STYLE, 'Vector Ledger');
  const styleSel = document.getElementById('hud-style').querySelector('select');
  assert.deepEqual([...styleSel.options].map(o => o.textContent), ['Vector Ledger', 'Archival Index']);
  assert.equal([...styleSel.options].find(o => o.selected).value, 'vector-ledger');
  assert.match(document.getElementById('hud-style').textContent, /^HUD style/);
  assert.equal(document.getElementById('hud-reset').textContent, 'Reset to v1.2');
  assert.equal(host.querySelectorAll('.hud-slot').length, hud.base.slots.length);
  assert.equal(host.querySelectorAll('.hud-pair').length, 5, 'five mirror pairs side by side');
  const nvda = () => host.querySelector('[data-slot="nvda"]');
  assert.match(nvda().querySelector('.hud-slot-t').textContent, /^Middle left box$/);
  assert.match(host.querySelector('[data-slot="spx"] .hud-slot-t').textContent, /^Upper left dial$/);
  assert.match(host.querySelector('[data-slot="ndx"] .hud-slot-t').textContent, /^Middle left dial$/);
  // Every slot label is distinct and never repeats the field name already shown in the picker.
  const titles = [...host.querySelectorAll('.hud-slot-t')].map(n => n.textContent);
  assert.equal(new Set(titles).size, titles.length, titles.join(' | '));
  for (const t of titles) assert.ok(!t.includes(':'), `slot label does not repeat field name: ${t}`);
  // The battery of a phone without the API is listed but cannot be picked.
  const phoneOpt = [...host.querySelector('[data-slot="spx"] select').options].find(o => o.value === 'battery.phone');
  assert.equal(phoneOpt.disabled, true);
  // A watchlist pick.
  const tickerSelect = () => nvda().querySelectorAll('select')[1];
  choose(document, tickerSelect(), 'AAPL US Equity');
  await new Promise(r => setImmediate(r));
  assert.deepEqual(overrides.nvda, { field: 'ticker.price', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } });
  // A typed symbol the source does not know: refused with the reason, nothing saved.
  choose(document, tickerSelect(), '*type*');
  nvda().querySelector('input').value = 'NOPE US Equity';
  nvda().querySelector('button').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  assert.deepEqual(checked, ['NOPE US Equity']);
  assert.match(nvda().textContent, /Bloomberg has no price for NOPE US Equity/);
  assert.equal(overrides.nvda.params.ticker, 'AAPL US');
  nvda().querySelector('input').value = 'MSFT US Equity';
  nvda().querySelector('button').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  assert.equal(overrides.nvda.params.symbol, 'MSFT US Equity');
  // The exchange of a countdown.
  const ex = host.querySelector('[data-slot="nyse"]').querySelectorAll('select')[1];
  choose(document, ex, 'SGX');
  await new Promise(r => setImmediate(r));
  assert.deepEqual(overrides.nyse, { field: 'market.open', params: { exchange: 'SGX' } });
  // Reset to v1.2 (the bundled design).
  assert.equal(document.getElementById('hud-reset').disabled, false);
  document.getElementById('hud-reset').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(overrides, {});
  assert.equal(document.getElementById('hud-reset').disabled, true);
  // The weather part says how to set a place.
  assert.match(host.textContent, /Set a place for the weather complications/);
});

test('app.json asks for location (weather) and keeps the network whitelist empty', () => {
  const app = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8'));
  assert.deepEqual(app.permissions.map(p => p.name), ['network', 'location', 'g2-microphone']);
  assert.match(app.permissions.find(p => p.name === 'location').desc, /rounded to about 1 km.*Open-Meteo/);
  assert.deepEqual(app.permissions.find(p => p.name === 'network').whitelist, []);
});

test('v1.2 is bundled (no Lower right list, glow off, mirrored 7-line bottom lists at 15): full lists with CJK/emoji stay on screen and removed-slot overrides drop quietly', () => {
  assert.equal(design.HUD_DESIGN_FILE, 'v1.2-investor.json');
  assert.equal(design.HUD_DESIGN.global.glow, false);
  assert.equal(design.HUD_DESIGN.slots.find(s => s.id === 'coding'), undefined, 'Lower right list slot removed');
  for (const id of ['msgs', 'agenda']) {
    const slot = design.HUD_DESIGN.slots.find(s => s.id === id);
    assert.equal(slot.brightness, 15, id);
    assert.equal(slot.y, 240, id);
    assert.equal(slot.lines, 7, id);
  }
  assert.equal(design.HUD_DESIGN.slots.find(s => s.id === 'agenda').field, 'feed.codingMessages');
  const { hud } = controller();
  // Settings rows have no Lower right list; Bottom left and Bottom right lists are paired.
  const rows = catalog.slotRows(hud.base);
  assert.equal(rows.some(r => r.layout === 'single' && r.slot.kind === 'list'), false, 'no solo Lower right list in Settings');
  assert.ok(rows.some(r => r.layout === 'pair' && r.slots.map(s => s.id).join(',') === 'msgs,agenda'), 'bottom lists paired in Settings');
  // A saved override for the removed coding slot is dropped quietly while valid overrides stay.
  const parsed = catalog.parseOverrides(JSON.stringify({
    coding: { field: 'feed.agenda', params: {} },
    agenda: { field: 'feed.coding', params: {} },
  }), hud.base, hud.hud);
  assert.deepEqual(plain(parsed), { agenda: { field: 'feed.coding', params: {} } });

  const f = fonts.hudTextFilter(Object.values(hud.hud.FONTS));
  const d = data.hudData(hud.base, { ...hud.inputs(), textFilter: f, unread: 9,
    messages: [
      { from: '陳大文', text: '明天下午三點開會，記得帶文件' },
      { from: 'Mina', text: '좋아요 👍 see you 🙂' },
      { from: 'Ken', text: '了解しました 🎉🎉' },
      { from: 'Ops', text: 'A long line that runs past the end of the list width for sure' },
      { from: 'Sam', text: 'Fifth message line checks vertical clearance' },
      { from: 'Nora', text: 'Sixth message line stays above bottom edge' },
      { from: 'Leo', text: 'Seventh message line stays inside safe margin' },
    ],
    codingMessages: [
      { from: 'atlas', text: 'Import skips dupes.' },
      { from: 'beacon', text: '季度預算會議 🚀' },
      { from: 'tandem', text: '팀 회의 ✅' },
      { from: 'quartz', text: 'Chart fits mobile.' },
      { from: 'harbor', text: 'Cache TTL tuned.' },
      { from: 'meridian', text: 'Quote tests pass.' },
      { from: 'solstice', text: 'BLE diff halved.' },
    ] });
  assert.equal(d.feed.length, 7);
  assert.equal(d.codingFeed.length, 7);
  assert.ok(!JSON.stringify(d.feed).match(/[\u{1F300}-\u{1FAFF}]/u), 'emoji dropped');
  assert.ok(!JSON.stringify(d.codingFeed).match(/[\u{1F300}-\u{1FAFF}]/u), 'emoji dropped from coding messages');
  for (const lang of ['en', 'ja']) {
    i18n.setLang(lang);
    const report = hud.hud.drawHud(render.softCanvas().ctx, d, hud.base);
    assert.deepEqual(report.warnings, []);
    const lines = report.texts.filter(t => t.slot === 'msgs' || t.slot === 'agenda');
    assert.ok(lines.filter(t => t.slot === 'msgs').length >= 15, 'title, count and seven lines of head and text');
    assert.ok(lines.filter(t => t.slot === 'agenda').length >= 15, 'title, count and seven coding lines of head and text');
    for (const t of lines) assert.ok(t.y1 <= 288 && t.y0 >= 0, `${t.slot} "${t.text}" ${t.y0}-${t.y1}`);
    assert.ok(lines.some(t => t.text.includes('陳大文')) && lines.some(t => t.text.includes('좋아요')));
    assert.ok(lines.some(t => t.text.includes('solstice:')));
  }
  i18n.setLang('en');
});

test('Demo mode never draws a real ticker or index: every market slot shows a Demo security from markets-demo', () => {
  const { hud } = controller({ demo: () => true });
  // Even with the phone's overrides naming real securities.
  hud.setOverrides({ nvda: { field: 'ticker.price', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } },
    nvdac: { field: 'ticker.change', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } },
    tcnt: { field: 'ticker.price', params: { ticker: 'MSFT' } }, spx: { field: 'index.move', params: { index: 'DAX' } },
    nyse: { field: 'market.open', params: { exchange: 'TSE' } } });
  const real = [...catalog.INDICES.flatMap(i => [i.id, i.name, i.bloomberg]), 'NVDA', '0700', 'AAPL', 'MSFT', 'TENCENT'];
  const report = hud.hud.drawHud(render.softCanvas().ctx, hud.data(), home.demoDesign(hud.design()));
  const texts = report.texts.map(t => t.text);
  for (const t of texts) for (const r of real) assert.ok(!t.toUpperCase().includes(r.toUpperCase()), `"${t}" names the real ${r}`);
  for (const name of ['DEMO500', 'DEMOTECH', 'DEMOASIA', 'FBKM US', 'CTSO HK']) assert.ok(texts.includes(name), `${name} is drawn (${texts.join(' | ')})`);
  assert.ok(texts.includes('TSE'), 'exchange countdowns keep their real exchange');
  // The same frame the glasses get uses the Demo design.
  assert.equal(hud.frame().tiles.length, 4);
  // Outside Demo mode nothing is mapped.
  const live = controller().hud;
  live.setOverrides({ nvda: { field: 'ticker.price', params: { ticker: 'AAPL US', symbol: 'AAPL US Equity', provider: 'bloomberg' } } });
  assert.equal(live.data().tickers['AAPL US'] !== undefined, true);
  // The Demo values are markets-demo's own.
  const demoSrc = readFileSync(new URL('../app/src/markets-demo.ts', import.meta.url), 'utf8');
  for (const [name, last, change] of [...home.HUD_DEMO_TICKERS.map(([n, l, c]) => [`${n} Equity`, l, c]), ...home.HUD_DEMO_INDICES.map(([n, l, c]) => [`${n} Index`, l, c])]) {
    const m = new RegExp(`'${name}': \\{ name: '[^']+', last: ([\\d.]+), change: (-?[\\d.]+)`).exec(demoSrc);
    assert.ok(m, `${name} is in markets-demo.ts`);
    assert.deepEqual([Number(m[1]), Number(m[2])], [last, change], name);
  }
});

// ---- HUD styles (2026-12-11): the registry, the per-style overrides and Rain Archive (styles/rain-archive.ts). ----
const keepBoxOf = d => { const kc = d.global.keepClear; return [288 - kc.w / 2, 144 - kc.h / 2, 288 + kc.w / 2, 144 + kc.h / 2]; };
const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

test('styles: the picker switches style; each style keeps its own overrides and its own reset label', () => {
  const { hud } = controller();
  assert.deepEqual(plain(hud.styles().map(s => [s.id, s.name, s.track, s.resetLabel])),
    [['vector-ledger', 'Vector Ledger', 1, 'v1.2'], ['capital-maven', 'Capital Maven', 1, 'Capital Maven'],
      ['rain-archive', 'Archival Index', 2, 'Archival Index'], ['smoked-optics', 'Smoked Optics', 2, 'Smoked Optics'],
      ['phosphor-strata', 'Phosphor Strata', 2, 'Phosphor Strata'], ['veil-meridian', 'Veil Meridian', 2, 'Veil Meridian'],
      ['prism-chassis', 'Prism Chassis', 2, 'Prism Chassis'], ['smoked-twin', 'Smoked Twin', 2, 'Smoked Twin'],
      ['sodium-haze', 'Sodium Haze', 2, 'Sodium Haze']]);
  hud.setOverrides({ nyse: { field: 'market.open', params: { exchange: 'TSE' } } });
  assert.equal(hud.setStyle('rain-archive'), true);
  assert.equal(hud.base.name, 'Archival Index');
  assert.deepEqual(plain(hud.overrides()), {}, 'Archival Index starts with no changes');
  const o = catalog.parseOverrides(JSON.stringify({ mkt: { field: 'market.close', params: { exchange: 'HKEX' } }, nyse: { field: 'time.clock' } }), hud.base, hud.hud);
  assert.deepEqual(Object.keys(plain(o)), ['mkt'], "Vector Ledger's slot ids are not Archival Index's");
  hud.setOverrides(plain(o));
  assert.equal(hud.design().slots.find(s => s.id === 'mkt').params.exchange, 'HKEX');
  hud.setStyle('vector-ledger');
  assert.equal(hud.design().slots.find(s => s.id === 'nyse').params.exchange, 'TSE', 'Vector Ledger kept its own change');
  assert.equal(plain(hud.overridesFor('rain-archive')).mkt.params.exchange, 'HKEX');
  assert.equal(hud.setStyle('nope'), false);
  // Every Rain Archive slot is editable with the standard catalogue: its kinds are catalogue kinds.
  for (const s of rainArchiveMod.RAIN_DESIGN.slots) if (s.kind !== 'modules') assert.ok(catalog.fieldsForKind(hud.hud, s.kind).some(f => f.field === s.field), `${s.id}: ${s.field} fits ${s.kind}`);
});

test('Rain Archive: every slot drawn with full lists, nothing off the screen, the centre clear, mostly clear glass', () => {
  const { hud } = controller({ demo: () => true });
  hud.setStyle('rain-archive');
  const d = data.hudData(home.demoDesign(hud.design()), { ...hud.inputs(),
    messages: [{ from: 'A long sender name', text: 'x'.repeat(200) }, { from: '陳大文', text: '明天見 🙂' }, { from: 'Ops', text: 'Build 418 ok' }],
    codingMessages: [{ from: 'a-very-long-workspace-name', text: 'Approve the plan that is long' }, { from: 'atlas', text: 'Tests pass' }],
    textFilter: fonts.hudTextFilter(Object.values(hud.hud.FONTS)) });
  const style = hud.style();
  const canvas = render.softCanvas();
  const shown = home.demoDesign(hud.design());
  const frame = render.styleFrame(hud.hud, shown, d, { bridge: true, demo: true, now: NOW });
  const report = style.draw(canvas.ctx, frame);
  assert.deepEqual(plain(report.warnings), []);
  assert.deepEqual(plain(report.slots.map(s => s.id)).sort(), plain(shown.slots.filter(s => s.show).map(s => s.id)).sort());
  const keep = keepBoxOf(shown);
  for (const s of report.slots) assert.equal(overlaps(s.box, keep), false, `${s.id} enters the clear centre`);
  for (const t of report.texts) assert.equal(overlaps([t.x0, t.y0, t.x1, t.y1], keep), false, `"${t.text}" enters the clear centre`);
  // Lit pixels (dots, meters, marks, rail) plus the text boxes: the concept's ~90 % clear glass, the centre 100 %.
  const lit = new Set();
  for (let i = 0; i < 576 * 288; i++) if (canvas.data[i * 4 + 1] > 0) lit.add(i);
  for (const t of report.texts) for (let y = Math.floor(t.y0); y < Math.ceil(t.y1); y++) for (let x = Math.floor(t.x0); x < Math.ceil(t.x1); x++) lit.add(y * 576 + x);
  assert.ok(1 - lit.size / (576 * 288) >= 0.85, `clear share ${(1 - lit.size / (576 * 288)).toFixed(3)}`);
  for (const p of lit) { const x = p % 576, y = Math.floor(p / 576); assert.ok(!(x >= keep[0] && x < keep[2] && y >= keep[1] && y < keep[3]), `pixel ${x},${y} in the centre`); }
  // The values: Demo securities only, the long message clipped, the CJK kept and the emoji dropped.
  const texts = report.texts.map(t => t.text).join(' | ');
  for (const v of ['DEMO500', 'DEMOTECH', 'FBKM US', 'NYSE', 'CL 5H', '42%', '陳大文', 'Approve']) assert.ok(texts.includes(v), `${v} in ${texts}`);
  assert.ok(!/NVDA|SPX|NDX|🙂/.test(texts), texts);
  assert.ok(report.texts.some(t => t.clipped), 'a long line is clipped');
  // The whole frame through the app's pipeline: four tiles, 16 levels.
  const f2 = hud.frame();
  assert.equal(f2.tiles.length, 4);
  assert.ok(new Set(f2.tiles.flat()).size <= 16);
});

test('every registered style: Demo frame with full lists draws every slot, no warnings, the centre clear; overrides and reset per style', () => {
  const { hud } = controller({ demo: () => true });
  const filter = fonts.hudTextFilter(Object.values(hud.hud.FONTS));
  for (const style of hud.styles()) {
    hud.setStyle(style.id);
    // A change on this style only (the first editable readout or dial slot gets the clock), then reset.
    const target = hud.base.slots.find(s => s.kind === 'readout' || s.kind === 'dial');
    hud.setOverrides({ [target.id]: { field: target.field === 'time.clock' ? 'date' : 'time.clock', params: {} } });
    assert.notEqual(hud.design().slots.find(s => s.id === target.id).field, target.field, `${style.id}: override applied`);
    hud.setOverrides({});
    assert.equal(hud.design().slots.find(s => s.id === target.id).field, target.field, `${style.id}: reset`);
    const shown = home.demoDesign(hud.design());
    const d = data.hudData(shown, { ...hud.inputs(), textFilter: filter, messages: [{ from: 'A long sender name', text: 'x'.repeat(200) }, { from: '陳大文', text: '明天見 🙂' },
      { from: 'Ops', text: 'Build 418 ok' }, { from: 'Sam', text: 'Lunch 12:30?' }] });
    const frame = render.styleFrame(hud.hud, data.drawnDesign(shown, d, hud.hud, true), d, { bridge: true, demo: true, now: NOW });
    const report = style.draw(render.softCanvas().ctx, frame);
    assert.deepEqual(plain(report.warnings), [], style.id);
    const ids = new Set(report.slots.map(s => s.id));
    for (const s of shown.slots.filter(s => s.show)) assert.ok(ids.has(s.id), `${style.id}: ${s.id} drawn`);
    const keep = keepBoxOf(shown);
    for (const t of report.texts) assert.equal(overlaps([t.x0, t.y0, t.x1, t.y1], keep), false, `${style.id}: "${t.text}" in the clear centre`);
    const texts = report.texts.map(t => t.text).join(' | ');
    assert.ok(!/NVDA|0700|SPX|NDX|🙂/.test(texts), `${style.id}: ${texts}`);
    assert.equal(hud.frame().tiles.length, 4, style.id);
    // Wide 24h clock strings like 00:00 (no narrow '1') must never truncate on any style.
    const wideNow = new Date('2026-12-12T00:00:00Z');
    const wideData = data.hudData(shown, { ...hud.inputs(), now: wideNow, tz: 'UTC', textFilter: filter });
    const wideFrame = render.styleFrame(hud.hud, data.drawnDesign(shown, wideData, hud.hud, true), wideData, { bridge: true, demo: true, now: wideNow });
    const wideReport = style.draw(render.softCanvas().ctx, wideFrame);
    const clockSlot = shown.slots.find(s => s.show && s.field === 'time.clock');
    const clockRun = wideReport.texts.find(t => t.slot === clockSlot.id);
    assert.equal(clockRun?.text, '00:00', `${style.id}: wide clock 00:00 not truncated (got ${clockRun?.text})`);
    assert.equal(clockRun?.clipped, false, `${style.id}: wide clock 00:00 not clipped`);
  }
  assert.equal(hud.setStyle('vector-ledger'), true);
});

test('retired Smoked Strata selection on a phone falls back to Vector Ledger without error and drops its overrides', async () => {
  const { hud } = controller({ demo: () => true });
  const store = new Map([
    [stylesMod.HUD_STYLE_KEY, 'smoked-strata-hybrid'],
    [stylesMod.overridesKey('smoked-strata-hybrid'), JSON.stringify({ clock: { field: 'date', params: {} } })],
    [stylesMod.overridesKey('vector-ledger'), JSON.stringify({ nyse: { field: 'market.open', params: { exchange: 'TSE' } } })],
  ]);
  const prefs = {
    get: async k => store.get(k) ?? '',
    set: async (k, v) => { store.set(k, v); },
  };
  const errors = [];
  const chosen = await stylesMod.restoreHudStylePrefs(prefs, hud.styles(), {
    setOverridesFor: (id, raw, style) => hud.setOverridesFor(id, catalog.parseOverrides(raw, style.design, hud.hud)),
    setStyle: id => { hud.setStyle(id); },
  }, e => errors.push(e));
  assert.deepEqual(errors, []);
  assert.equal(chosen, 'vector-ledger');
  assert.equal(hud.style().id, 'vector-ledger');
  assert.equal(hud.setStyle('smoked-strata-hybrid'), false);
  assert.equal(store.get(stylesMod.HUD_STYLE_KEY), 'vector-ledger', 'saved selection updated to Vector Ledger');
  assert.equal(store.get(stylesMod.overridesKey('smoked-strata-hybrid')), '', 'retired Smoked Strata overrides dropped');
  assert.equal(hud.design().slots.find(s => s.id === 'nyse').params.exchange, 'TSE', 'Vector Ledger overrides preserved');
  assert.equal(hud.frame().tiles.length, 4, 'fallback frame renders cleanly');
});

test('every registered HUD style groups repeated slots under one heading, numbers 1..N, never repeats field names, and keeps unique slot names', () => {
  const { hud } = controller({ demo: true });
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const k of [
      'hudKindDials', 'hudKindReadouts', 'hudKindBars', 'hudKindLists', 'hudKindArcs', 'hudSlotGroup',
      'hudBandUpperLeft', 'hudBandUpperRight', 'hudBandMiddleLeft', 'hudBandMiddleRight',
      'hudBandLowerLeft', 'hudBandLowerRight', 'hudBandLower', 'hudBandCentre',
      'hudElBoxes', 'hudElClock', 'hudElReadout', 'hudElBlock', 'hudElHeader', 'hudElLadder', 'hudElPills', 'hudElGauge', 'hudElPointer', 'hudElModuleBar',
    ]) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim().length > 0, `${lang}.${k}`);
    }
  }
  // Exact 1-to-1 map from every Settings heading (group or solo/pair) to one visible drawn element on each style.
  const EXPECTED_ELEMENTS = {
    'vector-ledger': [
      ['Module bar', ['modules']],
      ['Upper left clock', ['time']],
      ['Upper right readout', ['nyse']],
      ['Upper left dial', ['spx']],
      ['Upper right dial', ['hkex']],
      ['Middle left dial', ['ndx']],
      ['Middle right dial', ['hsi']],
      ['Middle left box', ['nvda']],
      ['Middle right box', ['tcnt']],
      ['Middle left bar', ['nvdac']],
      ['Middle right bar', ['tcntc']],
      ['Lower left list', ['msgs']],
      ['Lower right list', ['agenda']],
      ['Lower arc', ['spxarc']],
    ],
    'capital-maven': [
      ['Module bar', ['modules']],
      ['Upper left clock', ['time']],
      ['Upper right readout', ['nyse']],
      ['Upper left dial', ['mkt_clock']],
      ['Middle left bars', ['use_1', 'use_2', 'use_3', 'use_4', 'use_5', 'use_6']],
      ['Middle right boxes', ['stk_1', 'stk_2', 'stk_3', 'stk_4', 'stk_5', 'stk_6']],
      ['Lower left list', ['msgs']],
      ['Lower right list', ['coding']],
      ['Lower arc', ['spxarc']],
    ],
    'rain-archive': [
      ['Upper left clock', ['time', 'date', 'wx_temp', 'wx_cond', 'wx_hum']],
      ['Upper right block', ['mtg_title', 'mtg_in', 'mkt', 'idx1', 'idx2', 'tkr1']],
      ['Middle left bars', ['u1', 'u2', 'u3', 'u4', 'u5']],
      ['Lower left list', ['msgs']],
      ['Lower right list', ['coding']],
      ['Module bar', ['modules']],
    ],
    'smoked-optics': [
      ['Upper left box', ['clock', 'date', 'wx_temp', 'wx_cond', 'wx_hum']],
      ['Upper right box', ['mtg_title', 'mtg_in', 'mkt_ex', 'mkt_idx1', 'mkt_idx2', 'mkt_tkr']],
      ['Lower left bars', ['use_cl5h', 'use_cl1w', 'use_cx', 'use_cr', 'use_ag']],
      ['Lower left list', ['msgs']],
      ['Lower right list', ['coding']],
      ['Module bar', ['modules']],
    ],
    'phosphor-strata': [
      ['Upper left box', ['clock', 'date', 'temperature', 'conditions', 'humidity']],
      ['Upper right box', ['meeting-in', 'meeting-title', 'exchange']],
      ['Middle left bars', ['claude-5h', 'claude-week', 'codex', 'cursor', 'antigravity']],
      ['Middle right bars', ['market-bar-1', 'market-bar-2', 'market-bar-3', 'market-bar-4', 'market-bar-5']],
      ['Lower left list', ['messages']],
      ['Lower right list', ['coding']],
      ['Module bar', ['rail']],
    ],
    'veil-meridian': [
      ['Centre clock', ['time', 'date']],
      ['Upper left header', ['wx1', 'wx2', 'wx3']],
      ['Upper right header', ['mtg1', 'mtg2']],
      ['Middle left bars', ['u1', 'u2', 'u3', 'u4', 'u5']],
      ['Lower left list', ['msgs']],
      ['Middle right block', ['mkt', 'ix1', 'ix2', 'tk1', 'tk2']],
      ['Lower right list', ['code']],
      ['Module bar', ['modules']],
    ],
    'prism-chassis': [
      ['Upper left box', ['time', 'date', 'wx1', 'wx2', 'wx3']],
      ['Upper right box', ['mtg1', 'mtg2', 'mkt']],
      ['Middle left box', ['u1', 'u2', 'u3', 'u4', 'u5']],
      ['Middle right box', ['mr1', 'mr2', 'mr3', 'mr4', 'mr5']],
      ['Lower left box', ['msgs']],
      ['Lower right box', ['code']],
      ['Module bar', ['modules']],
    ],
    'smoked-twin': [
      ['Module bar', ['modules']],
      ['Centre header', ['clock', 'date', 'wx_temp', 'wx_cond', 'msg_cnt', 'code_cnt']],
      ['Centre bars', ['bar_1', 'bar_2', 'bar_3', 'bar_4', 'bar_5', 'bar_6']],
    ],
    'sodium-haze': [
      ['Centre clock', ['clock', 'date']],
      ['Centre gauge', ['gauge']],
      ['Centre pointer', ['pointer']],
      ['Upper left bars', ['tl_1', 'tl_2', 'tl_3']],
      ['Upper left box', ['wx_temp', 'wx_cond', 'wx_hum']],
      ['Upper right pills', ['mtg_title', 'mtg_in', 'alert', 'mkt_ex', 'code_wait']],
      ['Middle left ladder', ['tape_l']],
      ['Middle right ladder', ['tape_r']],
      ['Lower right bars', ['br_1', 'br_2', 'br_3']],
      ['Module bar', ['modules']],
    ],
  };

  for (const style of hud.styles()) {
    const shown = style.design.slots.filter(s => s.show);
    const nums = catalog.slotNumbers(style.design);
    const names = shown.map(s => phoneHudMod.slotName(s, nums.get(s.id)));
    assert.equal(new Set(names).size, shown.length, `${style.id} has duplicate slot names: ${names.join(', ')}`);

    // Verify rendered Settings > HUD home DOM carries unique [data-slot-name], grouped 1..N numbers, and no repeated field names.
    const { document } = parseHTML('<div id="hud-style"></div><div id="hud-slots"></div><button id="hud-reset"></button>');
    const card = phoneHudMod.createPhoneHud(document, {
      design: () => style.design, hud: () => hud.hud, overrides: () => ({}), save: async () => {},
      styles: () => hud.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective })),
      style: () => style.id, setStyle: async () => {}, provider: () => 'demo', providerName: () => 'Demo',
      watchlist: async () => [], checkTicker: async () => true, unavailable: () => new Set(),
      weather: { place: () => null, error: () => null, unit: () => 'c', useGps: async () => {}, findPlace: async () => {}, setUnit: async () => {} },
      weatherChanged: () => {},
    });
    card.render();
    const slotEls = [...document.querySelectorAll('#hud-slots .hud-slot')];
    const domNames = slotEls.map(el => el.dataset.slotName);
    assert.equal(domNames.length, shown.length, `${style.id} renders every slot`);
    assert.equal(new Set(domNames).size, shown.length, `${style.id} DOM slot names are unique: ${domNames.join(', ')}`);
    // No visible heading or label repeats a field name (no ': <field>').
    const visibleHeadings = [...document.querySelectorAll('#hud-slots .hud-group-h, #hud-slots .hud-slot .hud-slot-t')].map(el => el.textContent);
    for (const text of visibleHeadings) {
      assert.ok(!text.includes(':'), `${style.id} label must not repeat field name: ${text}`);
    }
    // No style ever mixes overlapping vertical words (Top vs Upper, or Lower vs Bottom).
    const hasTop = visibleHeadings.some(h => /\bTop\b/.test(h));
    const hasUpper = visibleHeadings.some(h => /\bUpper\b/.test(h));
    const hasLower = visibleHeadings.some(h => /\bLower\b/.test(h));
    const hasBottom = visibleHeadings.some(h => /\bBottom\b/.test(h));
    assert.equal(hasTop && hasUpper, false, `${style.id} must not mix Top and Upper: ${visibleHeadings.join(', ')}`);
    assert.equal(hasLower && hasBottom, false, `${style.id} must not mix Lower and Bottom: ${visibleHeadings.join(', ')}`);

    // Every multi-slot group has one heading and 1..N numbered children (no repeated .hud-slot-t inside).
    for (const grp of document.querySelectorAll('#hud-slots .hud-group')) {
      const heading = grp.querySelector('.hud-group-h');
      assert.ok(heading && heading.textContent.trim().length > 0, `${style.id} group has heading`);
      const numsInGrp = [...grp.querySelectorAll('.hud-slot-n')].map(n => n.textContent);
      assert.deepEqual(numsInGrp, numsInGrp.map((_, i) => String(i + 1)), `${style.id} "${heading.textContent}" numbers 1..N`);
      assert.equal(grp.querySelectorAll('.hud-slot-t').length, 0, `${style.id} group does not repeat heading on each picker`);
    }

    // Per-style 1-to-1 check: each Settings heading maps to exactly one visible drawn element and its exact slots.
    const actualElements = [];
    for (const child of document.getElementById('hud-slots').children) {
      if (child.classList.contains('hud-group')) {
        actualElements.push([
          child.querySelector('.hud-group-h').textContent,
          [...child.querySelectorAll('.hud-slot')].map(el => el.dataset.slot),
        ]);
      } else if (child.classList.contains('hud-pair') || child.classList.contains('hud-single')) {
        for (const el of child.querySelectorAll('.hud-slot')) {
          actualElements.push([el.querySelector('.hud-slot-t').textContent, [el.dataset.slot]]);
        }
      }
    }
    assert.deepEqual(actualElements, EXPECTED_ELEMENTS[style.id], `${style.id} Settings headings match its visible drawn elements`);

    if (style.id === 'prism-chassis') {
      const grp = [...document.querySelectorAll('#hud-slots .hud-group')].find(g => g.querySelector('.hud-group-h')?.textContent === 'Middle right box');
      assert.ok(grp, 'Prism Chassis renders one "Middle right box" Settings group');
      const rowsInGrp = [...grp.querySelectorAll('.hud-slot')];
      assert.equal(rowsInGrp.length, 5, 'Middle right box has 5 rows');
      for (const row of rowsInGrp) {
        const selects = [...row.querySelectorAll('select')];
        assert.equal(selects.length, 2, 'each Middle right box row has field picker + ticker picker');
        assert.equal([...selects[0].options].find(o => o.selected)?.value, 'ticker.quote');
      }
    }
  }
});

test('combined Price and change (%) field (ticker.quote) works in all styles, maps Demo tickers, fetches quotes, and localizes in all nine languages', () => {
  const { hud } = controller({ demo: () => false });
  const H = hud.hud;
  assert.ok(catalog.FILLABLE_FIELDS.includes('ticker.quote'));
  assert.ok(catalog.fieldsForKind(H, 'readout').some(f => f.field === 'ticker.quote'), 'offered on readout slots');
  assert.equal(catalog.fieldsForKind(H, 'bar').some(f => f.field === 'ticker.quote'), false, 'not offered on single-number bars');
  assert.equal(catalog.fieldsForKind(H, 'dial').some(f => f.field === 'ticker.quote'), false, 'not offered on dials');

  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    assert.ok(typeof dict.hudF_ticker_quote === 'string' && dict.hudF_ticker_quote.trim().length > 0, `${lang}.hudF_ticker_quote`);
  }

  // Apply ticker.quote to a Vector Ledger readout slot: designMarkets collects it, Demo maps it, missing dims it, draw renders price + % change.
  const vl = hud.styles().find(s => s.id === 'vector-ledger');
  const ov = catalog.parseOverrides(JSON.stringify({ nvda: { field: 'ticker.quote', params: { ticker: 'AAPL' } } }), vl.design, H);
  assert.equal(ov.nvda.field, 'ticker.quote');
  assert.equal(ov.nvda.params.ticker, 'AAPL');
  const applied = catalog.applyOverrides(vl.design, ov);
  assert.ok(data.designMarkets(applied).some(m => !m.index && m.name === 'AAPL'), 'designMarkets collects ticker.quote');
  const demo = home.demoDesign(applied);
  const demoSlot = demo.slots.find(s => s.id === 'nvda');
  assert.notEqual(demoSlot.params.ticker, 'AAPL', 'Demo maps ticker.quote to an invented security');
  const dDemo = data.hudData(demo, { now: NOW, offsetMinutes: 480, modules: ['coding'], ball: 0, ...home.hudDemoInputs(NOW, data.designMarkets(demo)) });
  const resolved = H.resolveField('ticker.quote', demoSlot.params, dDemo);
  assert.match(resolved.full, /^\d+\.\d+\s+[+-]?\d+\.\d+%$/, `combined readout format: ${resolved.full}`);
  assert.equal(typeof resolved.value, 'number', 'value set so drawnDesign does not dim valid quote');
  assert.equal(data.drawnDesign(demo, dDemo, H, true).slots.find(s => s.id === 'nvda').brightness, demoSlot.brightness);
  const dEmpty = data.hudData(demo, { now: NOW, offsetMinutes: 480, modules: ['coding'], ball: 0 });
  assert.ok(data.drawnDesign(demo, dEmpty, H, true).slots.find(s => s.id === 'nvda').brightness < demoSlot.brightness, 'dims when quote missing');
});

test('Settings > HUD home card order puts HUD style first and compact Start on the HUD select after Text perspective (or end of style rows) before Advanced', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const { document } = parseHTML(html);
  const { hud } = controller();
  let activeId = 'veil-meridian';
  let calibration;
  const card = phoneHudMod.createPhoneHud(document, {
    design: () => hud.styles().find(s => s.id === activeId).design,
    hud: () => hud.hud,
    overrides: () => ({}),
    save: async () => {},
    styles: () => hud.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective })),
    style: () => activeId,
    setStyle: async id => { activeId = id; card.render(); },
    setHeadMotion() {},
    headMotionCalibration: () => calibration,
    provider: () => 'demo', providerName: () => 'Demo', watchlist: async () => [],
    checkTicker: async () => true, unavailable: () => new Set(),
    weather: { place: () => null, error: () => null, unit: () => 'c', useGps: async () => {}, findPlace: async () => {}, setUnit: async () => {} },
    weatherChanged: () => {},
  });

  // Style with Text perspective (Veil Meridian): HUD style first, Start on the HUD directly below Text perspective, before Advanced.
  card.render();
  const fold = document.getElementById('set-hud-fold');
  assert.equal(fold.children[0].id, 'hud-style', 'HUD style container is the first child under HUD home title');
  assert.equal(fold.children[1].id, 'imu-test', 'Calibration lives beside the motion switch in HUD home');
  assert.equal(fold.children[2].id, 'hud-start-row');
  assert.equal(fold.children[3].tagName, 'DETAILS', 'Advanced disclosure sits directly after Start on the HUD');
  assert.equal(document.getElementById('hud-start-hint'), null, 'Start on the HUD hint text is removed');

  const topSelects = () => [...fold.querySelectorAll('#hud-style select, #hud-start')].map(s => s.getAttribute('aria-label'));
  assert.deepEqual(topSelects(), ['HUD style', 'HUD text size', 'Night mode', 'Text perspective', 'Start on the HUD']);

  const startSelect = document.getElementById('hud-start');
  assert.equal(startSelect.tagName, 'SELECT');
  assert.deepEqual([...startSelect.options].map(o => o.value), ['on', 'off']);
  assert.equal(startSelect.closest('label')?.className, 'row hud-pick', 'uses the same compact select row class');

  // Style without Text perspective (Vector Ledger): Start on the HUD sits at the end of the style rows, before Advanced.
  activeId = 'vector-ledger';
  card.render();
  assert.deepEqual(topSelects(), ['HUD style', 'HUD text size', 'Night mode', 'Start on the HUD']);
  assert.equal(fold.children[1].hidden, true, 'calibration stays hidden outside Sodium Haze');
  assert.equal(fold.children[2].id, 'hud-start-row');
  assert.equal(fold.children[3].tagName, 'DETAILS');

  activeId = 'sodium-haze';
  card.render();
  assert.equal(fold.children[1].hidden, false);
  assert.ok(document.getElementById('hud-motion-row').querySelector('#hud-motion-switch'));
  assert.ok(document.getElementById('hud-motion-row').querySelector('#imu-run'));
  assert.equal(document.getElementById('phone-diagnostics').querySelector('#imu-run'), null);
  assert.equal(document.getElementById('hud-motion-calibration').textContent, 'Default for G2');
  calibration = { calibratedAt: Date.parse('2026-12-15T12:00:00Z') };
  card.render();
  assert.match(document.getElementById('hud-motion-calibration').textContent, /^Calibrated .*2026/);

  // All 9 languages translate Start on the HUD label and On/Off choices, and drop hudStartHint.
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    assert.ok(dict.hudStartLabel?.trim(), `${lang}.hudStartLabel`);
    assert.ok(dict.hudStartOn?.trim(), `${lang}.hudStartOn`);
    assert.ok(dict.hudStartOff?.trim(), `${lang}.hudStartOff`);
    assert.equal(Object.hasOwn(dict, 'hudStartHint'), false, `${lang}.hudStartHint removed`);
  }
});
