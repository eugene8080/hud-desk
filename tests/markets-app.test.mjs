// Markets in the app (2026-12-10; app/src/markets.ts, app/src/phone-markets.ts, app/src/markets-demo.ts, docs/markets.md):
// the glasses' watchlist rows and detail page in the nine languages, the Demo data, and the phone's Markets card on the real
// app/index.html in linkedom. Invented companies and numbers only; the data source is a stub.
import test from 'node:test';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n, sharedAssistant } from './load-i18n.mjs';
import { hdMonoChars, monoWidth } from './hd-mono-font.mjs';
import { createCapitalIqMockProvider } from '../bridge/markets-capital-iq-mock.mjs';
import * as synthetic from '../app/src/markets-synthetic.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, Intl, ...context }); return exports; };
const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
  (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.240', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
const axes = load('markets-chart-axes.ts', { require: name => (name === './i18n' ? i18n : undefined) });
const intraday = load('markets-intraday.ts', { require: () => axes });
const twelve = load('markets-twelve-data.ts', { URL, AbortSignal, require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const fmp = load('markets-fmp.ts', { URL, AbortSignal, require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const imports = { './assistant-name': sharedAssistant, './markets-asset-class': load('markets-asset-class.ts', {}), './i18n': i18n, './markets-chart-axes': axes, './markets-twelve-data': twelve, './markets-fmp': fmp, './markets-intraday': intraday };
imports['./markets-lookup'] = load('markets-lookup.ts', { require: name => imports[name] });
imports['./markets-combined'] = load('markets-combined.ts', { URL, AbortSignal, require: name => imports[name] });
imports['./coding-read'] = load('coding-read.ts');
const marks = imports['./markets-read'] = load('markets-read.ts', { require: name => imports[name] });
const markets = load('markets.ts', { require: name => imports[name] });
imports['./markets'] = markets;
imports['./phone-key-field'] = load('phone-key-field.ts', {});
imports['./share'] = load('share.ts', { require: name => (name === './i18n' ? i18n : {}) });
const desk = load('markets-desk.ts', { require: name => imports[name] });
// The company view (2026-12-10): the phone card imports its models and the panel.
imports['./markets-company'] = load('markets-company.ts', { require: name => imports[name] });
imports['./phone-company'] = load('phone-company.ts', { require: name => imports[name] });
const demo = load('markets-demo.ts', { require: () => synthetic });
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
// The same for an async body: the language stays set until it has finished.
const inLangAsync = async (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return await fn(); } finally { i18n.setLang(before); } };
const plain = value => JSON.parse(JSON.stringify(value));
// The phone's clock as the helpers read it (app/src/markets.ts uses the WebView's time zone).
const hm = ms => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);

const NOW = Date.UTC(2026, 11, 10, 8, 30);
const ASOF = new Date(Date.UTC(2026, 11, 10, 8, 0)).toISOString();
const QUOTE = { symbol: 'NWTR US Equity', name: 'Northwind Trails Inc', last: 42.5, change: 0.85, changePct: 2.04, currency: 'USD',
  time: '2026-12-09T21:00:00Z', marketCap: 12.3e9, asOf: ASOF };
const DETAIL = { ok: true, provider: 'bloomberg', source: 'Bloomberg', delayNote: 'Bloomberg Terminal (Desktop API) on the PC.', asOf: ASOF,
  symbol: 'NWTR US Equity', quote: QUOTE, estimates: { currency: 'USD', targetPrice: 50, nextEarnings: '2027-02-03',
    ratings: { buy: 9, hold: 5, sell: 1, average: 4.2 },
    years: [{ label: 'FY1', period: '2026-12', eps: 2.1, revenue: 5.4e9, ebitda: 1.2e9, pe: 20.2, evEbitda: 11.4 },
      { label: 'FY2', period: '2027-12', eps: 2.45, revenue: 5.9e9, ebitda: 1.35e9, pe: 17.3, evEbitda: 10.1 }] } };

test('numbers: prices, signed changes and percentages in the interface language, large amounts with K/M/B/T', () => {
  inLang('en', () => {
    assert.deepEqual([markets.formatPrice(42.5), markets.formatPrice(5123.4), markets.formatPrice(0.7812), markets.formatPrice(0)],
      ['42.50', '5,123.40', '0.7812', '0.00']);
    assert.deepEqual([markets.formatChange(0.85), markets.formatChange(-0.4), markets.formatChange(0)], ['+0.85', '-0.40', '0.00']);
    assert.deepEqual([markets.formatPct(2.04), markets.formatPct(-2.17), markets.formatPct(0)], ['+2.04%', '-2.17%', '0.00%']);
    assert.deepEqual([markets.formatBig(12.3e9), markets.formatBig(980e6), markets.formatBig(1.2e12), markets.formatBig(512e9), markets.formatBig(640)],
      ['12.3B', '980M', '1.2T', '512B', '640']);
  });
  inLang('de', () => {
    assert.equal(markets.formatPrice(5123.4), '5.123,40');
    assert.equal(markets.formatPct(-2.17), '-2,17%');
  });
  // Every language: plain ASCII digits, separators and signs the glasses' fonts draw (no U+2212, no narrow spaces).
  for (const lang of LANGS) inLang(lang, () => {
    for (const value of [markets.formatPrice(-1234567.891), markets.formatPct(-12.5), markets.formatBig(-3.4e9), markets.formatChange(-0.004)]) {
      assert.ok(/^[-+0-9.,' KMBT%]+$/.test(value), `${lang}: '${value}'`);
    }
  });
});

test('watchlist rows: the read mark, price and signed % on the right, and error text fit', () => {
  inLang('en', () => {
    assert.deepEqual(plain(markets.marketColumns(QUOTE)), { marker: '-', title: 'NWTR US  Northwind Trails Inc', right: '42.50 +2.04%' });
    assert.equal(markets.marketColumns({ ...QUOTE, change: -0.4, changePct: -2.17 }).marker, '-');
    assert.equal(markets.marketColumns({ ...QUOTE, change: 0, changePct: 0 }).marker, '-');
    assert.deepEqual(plain(markets.marketColumns({ symbol: 'SPX Index', last: 5123.4 })), { marker: '-', title: 'SPX Index', right: '5,123.40' });
    assert.deepEqual(plain(markets.marketColumns({ symbol: 'NOPE US Equity', error: 'unknown symbol' })), { marker: '?', title: 'NOPE US', right: 'unknown ticker' });
    assert.deepEqual(plain(markets.marketColumns({ symbol: 'NEWX' })), { marker: '?', title: 'NEWX', right: '' });
    assert.deepEqual(plain(markets.marketColumns({ symbol: 'NEWX', error: 'no price' })), { marker: '?', title: 'NEWX', right: 'no price' });
  });
  for (const lang of LANGS) inLang(lang, () => {
    for (const quote of [{ ...QUOTE, last: 98765.43, changePct: -12.34 }, { symbol: 'X US Equity', error: 'unknown symbol' }, { symbol: 'X US Equity', error: 'no price' }]) {
      const { right } = markets.marketColumns(quote);
      assert.ok(list.glassWidth(right) <= list.RIGHT_ROOM, `${lang}: '${right}' ${list.glassWidth(right)} px > ${list.RIGHT_ROOM}`);
    }
    // Row 0's right label: the source and data time, also when old, with the page.
    const head = markets.marketsHead({ source: 'Bloomberg', asOf: ASOF, stale: { error: 'terminal-offline' } }, 1, 3, NOW);
    assert.ok(list.glassWidth(head) <= list.MENU_COUNT.width - 6, `${lang}: '${head}' ${list.glassWidth(head)} px`);
  });
});

const markStore = (values = new Map()) => ({
  values,
  get: async key => values.get(key) ?? '',
  set: async (key, value) => { values.set(key, value); },
});
const listed = (provider, ...items) => ({ ok: true, provider, items });

test('Markets baselines the first valid read and marks a move at the threshold in either direction', async () => {
  const store = markStore();
  const state = marks.createMarketMarks(store);
  const item = last => ({ symbol: 'NWTQ', last });
  const read = last => state.marker('demo', item(last));
  await state.baseline(listed('demo', item(0.3)));
  assert.equal(read(0.3), '-');
  assert.equal(read(0.3029), '-');
  assert.equal(read(0.303), '/');
  assert.equal(read(0.297), '/');
  await state.markSeen('demo', 'NWTQ', 0.303);
  assert.equal(read(0.303), '-');
  assert.equal(read(0.306), '-');
  assert.equal(read(0.30603), '/');
});

test('Markets reads show working dots above kept prices and use ? for missing, failed and limited quotes', () => {
  const row = markets.marketColumns(QUOTE, marks.marketMarker(QUOTE, 40, 1, true), true);
  assert.deepEqual(plain(row), { marker: '', busy: true, title: 'NWTR US  Northwind Trails Inc', right: '42.50 +2.04%' });
  for (const fields of [{ last: undefined }, { error: 'unknown symbol' }, { retrySeconds: 20 },
    { dailyLimitReset: ASOF }, { error: 'twelve-rate', cached: true }]) {
    assert.equal(marks.marketMarker({ ...QUOTE, ...fields }, 42.5), '?');
  }
  assert.equal(marks.marketMarker(QUOTE, 42.5, 1, false, true), '?');
});

test('Markets reloads per-provider baselines, forgets removed symbols and bounds stored prices oldest first', async () => {
  const store = markStore();
  const state = marks.createMarketMarks(store);
  const quote = { symbol: 'NWTQ', last: 100 };
  await state.baseline(listed('demo', quote));
  await state.baseline(listed('bloomberg', { ...quote, last: 106 }));
  await state.baseline(listed('twelve-data', { ...quote, last: 110, retrySeconds: 5 }));
  const reloaded = marks.createMarketMarks(store);
  await reloaded.init();
  assert.equal(reloaded.marker('demo', { ...quote, last: 106 }), '/');
  assert.equal(reloaded.marker('bloomberg', { ...quote, last: 106 }), '-');
  assert.equal(reloaded.marker('twelve-data', { ...quote, last: 106 }), '-');
  await reloaded.retain('demo', []);
  await reloaded.baseline(listed('demo', { ...quote, last: 106 }));
  assert.equal(reloaded.marker('demo', { ...quote, last: 106 }), '-');
  assert.equal(reloaded.marker('bloomberg', quote), '/');
  const limit = imports['./coding-read'].SEEN_LIMIT;
  await reloaded.baseline(listed('demo', ...Array.from({ length: limit + 1 }, (_, i) => ({ symbol: `NWTQ${i}`, last: i }))));
  const saved = JSON.parse(store.values.get('markets-seen-prices'));
  assert.equal(saved.length, limit);
  assert.deepEqual(saved[0], ['demo', 'NWTQ1', 1]);
});

test('Markets remembers the configured 0.5%, 2% and 5% thresholds after reload', async () => {
  const store = markStore();
  const state = marks.createMarketMarks(store);
  const quote = { symbol: 'NWTQ', last: 100 };
  assert.equal(state.threshold(), 1);
  await state.baseline(listed('demo', quote));
  for (const threshold of [0.5, 2, 5]) {
    await state.setThreshold(threshold);
    const reloaded = marks.createMarketMarks(store);
    await reloaded.init();
    assert.equal(reloaded.threshold(), threshold);
    assert.equal(reloaded.marker('demo', { ...quote, last: 100 + threshold - 0.01 }), '-');
    assert.equal(reloaded.marker('demo', { ...quote, last: 100 + threshold }), '/');
  }
});

test('row 0: source and data time, (old) while the provider is down, the page when there are more', () => {
  inLang('en', () => {
    assert.equal(markets.marketsHead({ source: 'Bloomberg', asOf: ASOF }, 0, 1, NOW), `Bloomberg ${hm(Date.parse(ASOF))}`);
    assert.equal(markets.marketsHead({ source: 'Bloomberg', asOf: ASOF, stale: { error: 'terminal-offline' } }, 0, 1, NOW), `Bloomberg ${hm(Date.parse(ASOF))} (old)`);
    assert.equal(markets.marketsHead({ source: 'Demo data', asOf: ASOF }, 1, 2, NOW), `Demo data ${hm(Date.parse(ASOF))} 2/2`);
  });
});

test('detail page: price block, consensus by fiscal year, target with upside, analysts, next earnings, then source, time and delay', () => {
  inLang('en', () => {
    const lines = markets.detailLines(DETAIL, NOW);
    assert.deepEqual(plain(lines.slice(0, 3)), ['NWTR US · Northwind Trails Inc', '42.50 USD  +0.85  +2.04%', `Last trade 9 Dec ${hm(Date.parse('2026-12-09T21:00:00Z'))} · Mkt cap 12.3B`]);
    assert.deepEqual(plain(lines.slice(3, 12)), [
      'Consensus (USD)',
      'FY26: EPS 2.10 · P/E 20.2', '  Rev 5.4B · EBITDA 1.2B · EV/EBITDA 11.4',
      'FY27: EPS 2.45 · P/E 17.3', '  Rev 5.9B · EBITDA 1.4B · EV/EBITDA 10.1',
      'Target 50.00 (+17.65%)', '9 buy · 5 hold · 1 sell · avg 4.2/5', 'Next earnings 3 Feb 2027',
      `Source Bloomberg · data ${hm(Date.parse(ASOF))} · delay per Terminal entitlement`,
    ]);
    assert.equal(lines.length, 12);
    // An index: no estimates block at all; a symbol the provider does not know: why, then the source line.
    const index = markets.detailLines({ ...DETAIL, symbol: 'SPX Index', quote: { symbol: 'SPX Index', last: 5123.4, asOf: ASOF }, estimates: undefined }, NOW);
    assert.deepEqual(plain(index.slice(0, 2)), ['SPX Index', '5,123.40']);
    assert.equal(index.length, 3);
    const unknown = markets.detailLines({ ...DETAIL, quote: { symbol: 'NWTR US Equity', error: 'unknown symbol' }, estimates: undefined }, NOW);
    assert.deepEqual(plain(unknown.slice(0, 2)), ['NWTR US', 'unknown ticker']);
    // Estimates present but empty: said so. A March year end reads FY3/27; no period: the provider's label.
    assert.ok(markets.detailLines({ ...DETAIL, estimates: { years: [{ label: 'FY1' }] } }, NOW).includes('No consensus estimates'));
    assert.deepEqual([markets.yearLabel({ label: 'FY1', period: '2027-03' }), markets.yearLabel({ label: 'FY2' })], ['FY3/27', 'FY2']);
    // Kept values while the Terminal is closed: the source line names why they are old; the bottom row says (old).
    const stale = { ...DETAIL, stale: { error: 'terminal-offline' } };
    assert.match(markets.detailLines(stale, NOW).at(-1), /old: Bloomberg Terminal not running$/);
    assert.equal(markets.detailHint(stale, NOW), `Bloomberg ${hm(Date.parse(ASOF))} (old)`);
    // Another provider's delay note is shown as it came (English from the provider).
    assert.match(markets.sourceLine({ ...DETAIL, provider: 'demo', source: 'Demo data', delayNote: 'Invented sample prices.' }, NOW), /Invented sample prices\.$/);
  });
  // Every language: each line fits one native row (548 px), so the page reads as a table of facts; the source line, the
  // longest, may wrap to a second row.
  for (const lang of LANGS) inLang(lang, () => {
    const lines = markets.detailLines(DETAIL, NOW);
    for (const line of lines.slice(0, -1)) assert.ok(list.glassWidth(line) <= 548, `${lang}: '${line}' ${list.glassWidth(line)} px`);
    assert.ok(list.glassWidth(lines.at(-1)) <= 2 * 548, `${lang}: '${lines.at(-1)}'`);
  });
});

test('error words: each failure code has its own words in every language; an unknown code keeps its reason', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const codes = ['terminal-offline', 'not-logged-in', 'not-entitled', 'no-python', 'timeout', 'unknown symbol', 'bad symbol', 'no price'];
    const words = codes.map(markets.marketsErrorText);
    assert.equal(new Set(words.slice(0, 5)).size, 5, `${lang}: ${words}`);
    assert.ok(markets.marketsErrorText('weird-code').includes('weird-code'));
  });
});

test('Demo data: invented companies, the source is Demo data, a change of watchlist is kept and validated', () => {
  const settings = demo.demoMarkets('GET', '/api/markets/settings', new URLSearchParams(), {});
  assert.equal(settings.provider, 'demo');
  assert.deepEqual(plain(settings.providers.map(p => p.source)), ['Demo data']);
  const quotes = demo.demoMarkets('GET', '/api/markets/quotes', new URLSearchParams(), {});
  assert.equal(quotes.source, 'Demo data');
  assert.match(quotes.delayNote, /not market data/);
  assert.ok(quotes.items.length >= 5 && quotes.items.every(item => typeof item.last === 'number'));
  const detail = demo.demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol: 'nwtr us' }), {});
  assert.equal(detail.symbol, 'NWTR US Equity');
  assert.equal(detail.estimates.years.length, 2);
  assert.equal(demo.demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol: 'nope' }), {}).quote.error, 'unknown symbol');
  const saved = demo.demoMarkets('POST', '/api/markets/settings', new URLSearchParams(), { watchlist: ['nwtr us', 'spx index'] });
  assert.deepEqual(plain(saved.watchlist), ['NWTR US Equity', 'SPX Index']);
  assert.throws(() => demo.demoMarkets('POST', '/api/markets/settings', new URLSearchParams(), { watchlist: ['<x>'] }), /bad symbol/);
  demo.demoMarkets('POST', '/api/markets/settings', new URLSearchParams(), { watchlist: settings.watchlist });
});

// The phone card on the real page, with a stub source that keeps a list in memory.
function phoneCard({ fail = null, mirrored = false, reveal, threshold = false } = {}) {
  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  const card = load('phone-markets.ts', { document, require: name => imports[name], setTimeout, clearTimeout, setInterval, clearInterval });
  let watchlist = ['NWTR US Equity', 'CTSO HK Equity', 'BAD US Equity'];
  const calls = { saves: [], changed: 0, quotes: 0 };
  let quoteError = '';
  const provider = { id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: 'x', where: 'bridge' };
  const settings = () => ({ ok: true, provider: 'bloomberg', watchlist: [...watchlist], watchlists: { bloomberg: [...watchlist] }, providers: [provider], max: 4 });
  const source = {
    settings: async () => { if (fail) throw new Error(fail); return settings(); },
    saveSettings: async change => {
      calls.saves.push(plain(change));
      if (change.watchlist?.some(entry => /!/.test(entry))) throw new Error('bad symbol');
      watchlist = change.watchlist.map(entry => /\s/.test(entry.trim()) ? entry.trim().toUpperCase().replace(/ EQUITY$/, '') + ' Equity' : entry);
      return settings();
    },
    quotes: async () => {
      calls.quotes++;
      if (quoteError) throw new Error(quoteError);
      // The phone card formats the time against the real clock (no injected now): a fixed ASOF read as 'today' only
      // on 2026-12-10 and failed from the next local midnight (2026-12-11). Now is always today.
      return { ok: true, provider: 'bloomberg', source: 'Bloomberg', delayNote: 'Bloomberg Terminal.', asOf: new Date().toISOString(),
        items: watchlist.map(symbol => symbol.startsWith('BAD') ? { symbol, error: 'unknown symbol' } : { ...QUOTE, symbol, changePct: symbol.startsWith('CTSO') ? -1.5 : 2.04 }) };
    },
    detail: async () => DETAIL,
  };
  const readWatchlist = async () => ({ answer: await source.quotes() });
  const phone = card.createPhoneMarkets({ offered: () => true, source: () => source, changed: () => { calls.changed++; },
    ...(mirrored && { readWatchlist }), ...(reveal && { reveal }),
    ...(threshold && { threshold: () => 1, setThreshold: async () => {} }) }, document);
  return { document, phone, calls, readWatchlist, failQuotes: error => { quoteError = error; }, rows: () => [...document.querySelectorAll('#markets-list .mkt-row')] };
}
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };

test('phone card: the watchlist with prices as on the glasses, Up / Down / Remove, Add, the source line', async () => {
  await inLangAsync('en', async () => {
    const { document, phone, calls, rows } = phoneCard();
    assert.equal(document.getElementById('markets-card').hidden, true);
    phone.render(true);
    await settle();
    assert.equal(document.getElementById('markets-card').hidden, false);
    assert.deepEqual(rows().map(row => row.querySelector('strong').textContent), ['NWTR US', 'CTSO HK', 'BAD US']);
    assert.deepEqual(rows().map(row => row.querySelector('.mkt-px').textContent), ['42.50+2.04%', '42.50-1.50%', 'unknown ticker']);
    assert.ok(rows()[0].querySelector('.mkt-chg.up') && rows()[1].querySelector('.mkt-chg.down'));
    assert.match(document.getElementById('markets-source').textContent, /^Source Bloomberg · data (?:\d{1,2} [A-Za-z]{3,}\.? )?\d\d:\d\d · delay per Terminal entitlement$/);
    assert.equal(document.getElementById('markets-ticker-note').hidden, false);
    // The first row's Up and the last row's Down are disabled; Down on the first swaps the first two.
    // The row's Up / Down / Remove (its first button is the ticker, which opens the security: tests/markets-company.test.mjs).
    const buttons = row => [...row.querySelectorAll('.mkt-actions button')];
    assert.equal(buttons(rows()[0])[0].disabled, true);
    assert.equal(buttons(rows()[2])[1].disabled, true);
    buttons(rows()[0])[1].dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    assert.deepEqual(calls.saves.at(-1), { watchlist: ['CTSO HK Equity', 'NWTR US Equity', 'BAD US Equity'] });
    assert.equal(calls.changed, 1);
    // Remove.
    buttons(rows()[2])[2].dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    assert.deepEqual(calls.saves.at(-1), { watchlist: ['CTSO HK Equity', 'NWTR US Equity'] });
    assert.equal(document.getElementById('markets-status').textContent, 'Removed BAD US');
    // Add: the source writes it in its own form; a refusal says why and keeps the text.
    const input = document.getElementById('markets-input');
    input.value = 'fbkm us';
    document.getElementById('markets-form').dispatchEvent(new document.defaultView.Event('submit'));
    await settle();
    assert.deepEqual(rows().map(row => row.querySelector('strong').textContent), ['CTSO HK', 'NWTR US', 'FBKM US']);
    assert.equal(input.value, '');
    input.value = 'oops!';
    document.getElementById('markets-form').dispatchEvent(new document.defaultView.Event('submit'));
    await settle();
    assert.equal(document.getElementById('markets-status').textContent, 'not a valid ticker');
    assert.equal(input.value, 'oops!');
    // A full list (max 4 here): Add is off and says so.
    input.value = 'tlsp us';
    document.getElementById('markets-form').dispatchEvent(new document.defaultView.Event('submit'));
    await settle();
    assert.equal(document.getElementById('markets-add').disabled, true);
    assert.equal(input.placeholder, 'At most 4 tickers');
    // The watchlist page has no source picker, key or threshold. Those live in Settings.
    assert.equal(document.querySelector('#markets-card input[type="password"], #markets-card input[type="radio"], #markets-card input[type="checkbox"], #markets-card select, #markets-card #markets-providers'), null);
    assert.equal(document.getElementById('markets-settings-card').hidden, true);
    assert.equal(document.getElementById('markets-change-settings').textContent, 'Change in Settings');
    assert.match(document.getElementById('markets-active-source').textContent, /Bloomberg/);
    assert.equal(calls.quotes, 1, 'editing the watchlist does not read prices');
  });
});

test('the Markets page names the active source and Change in Settings reveals Settings > Markets', async () => {
  await inLangAsync('en', async () => {
    let revealed = '';
    const { document, phone, calls } = phoneCard({ reveal: id => { revealed = id; }, threshold: true });
    phone.render(true);
    await settle();
    const watch = document.getElementById('markets-card');
    assert.equal(watch.querySelector('input[type="password"], input[type="radio"], input[type="checkbox"], select, #markets-terms, #markets-credits, #markets-new-threshold'), null);
    assert.equal(document.getElementById('markets-change').hidden, false);
    assert.equal(document.getElementById('markets-change-settings').textContent, 'Change in Settings');
    assert.equal(document.getElementById('markets-active-source').textContent, 'Bloomberg');
    document.getElementById('markets-change-settings').dispatchEvent(new document.defaultView.Event('click'));
    assert.equal(revealed, 'markets-provider-label');
    phone.render(false, true);
    await settle();
    assert.equal(watch.hidden, true);
    const settingsCard = document.getElementById('markets-settings-card');
    assert.equal(settingsCard.hidden, false);
    assert.equal(settingsCard.parentElement.id, 'page-settings');
    assert.equal(settingsCard.querySelector('#markets-list, #markets-form, #markets-refresh, #markets-source'), null);
    const threshold = document.getElementById('markets-new-threshold');
    assert.equal(document.getElementById('set-markets-fold').contains(threshold), true);
    assert.equal(threshold.parentElement.hidden, false);
    assert.equal(calls.quotes, 1, 'Settings does not read the watchlist');
  });
});

test('phone card reads on open and Refresh, keeps timed data on failure, and then waits', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  await inLangAsync('en', async () => {
    const { document, phone, calls, rows, failQuotes } = phoneCard();
    const readout = document.getElementById('markets-source');
    const refresh = async () => {
      document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
      await settle();
    };
    phone.render(true);
    await settle();
    assert.equal(calls.quotes, 1);
    const timed = readout.textContent;
    t.mock.timers.tick(300_000);
    phone.render(true);
    await settle();
    assert.equal(calls.quotes, 1);
    failQuotes('terminal-offline');
    await refresh();
    assert.equal(calls.quotes, 2);
    assert.ok(readout.textContent.startsWith(timed));
    assert.match(readout.textContent, /old: Bloomberg Terminal not running/);
    assert.match(rows()[0].querySelector('.mkt-px').textContent, /42.50/);
    t.mock.timers.tick(300_000);
    await settle();
    assert.equal(calls.quotes, 2, 'failure schedules no retry');
    failQuotes('');
    await refresh();
    assert.equal(calls.quotes, 3);
    assert.equal(readout.textContent, timed);
    phone.render(false);
    phone.render(true);
    await settle();
    assert.equal(calls.quotes, 4);
  });
});

test('the phone card shares the glasses watchlist read on open, including when Settings is showing', async () => {
  const { document, phone, calls, readWatchlist, rows } = phoneCard({ mirrored: true });
  phone.render(true, true, true);
  await settle();
  assert.equal(calls.quotes, 0, 'the glasses own the opening read');
  phone.showQuotes(await readWatchlist());
  assert.equal(calls.quotes, 1);
  assert.match(rows()[0].querySelector('.mkt-px').textContent, /42.50/);
  document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
  await settle();
  assert.equal(calls.quotes, 2, 'Refresh asks for one shared read');
});

test('Twelve Data returns the same timed quote when a later explicit read fails', async () => {
  let now = NOW, status = 200, calls = 0;
  const data = desk.createDeskMarkets({ get: async () => '', set: async () => {} }, {}, () => false, async () => {
    calls++;
    return Response.json(status === 200 ? { close: '42.5', currency: 'USD', last_quote_at: 1768509900 } : {}, { status });
  }, () => now);
  await data.saveKey('invented-key', 'twelve-data');
  await data.source.saveSettings({ provider: 'twelve-data', watchlist: ['NWTQ'] });
  const first = await data.source.quotes();
  status = 503;
  now += 60_000;
  const kept = await data.source.detail('NWTQ');
  assert.equal(kept.quote.last, first.items[0].last);
  assert.equal(kept.quote.time, first.items[0].time);
  assert.equal(kept.asOf, first.asOf);
  assert.equal(kept.stale.error, 'twelve-unavailable');
  assert.match(markets.detailHint(kept, NOW), /\(old\)/);
  assert.equal(calls, 2);
});

test('phone card: a bridge failure is named, in the card language', async () => {
  await inLangAsync('de', async () => {
    const { document, phone } = phoneCard({ fail: 'terminal-offline' });
    phone.render(true);
    await settle();
    assert.equal(document.querySelector('#markets-list p').textContent, 'Bloomberg Terminal läuft nicht');
  });
});

test('phone source selection keeps separate Twelve Data and Bloomberg watchlists in their original stores', async () => {
  const stored = new Map();
  const storage = { get: async name => stored.get(name) ?? '', set: async (name, value) => { stored.set(name, value); } };
  const twelveKey = 'invented-private-key';
  let available = true;
  let remote = ['NWTQ US Equity'];
  const bridgeSaves = [];
  const bridge = {
    settings: async () => ({ provider: 'bloomberg', watchlist: remote, watchlists: { bloomberg: remote }, max: 30,
      providers: [{ id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' }] }),
    saveSettings: async change => { bridgeSaves.push(plain(change)); remote = change.watchlist; return bridge.settings(); },
  };
  function create() {
    return desk.createDeskMarkets(storage, bridge, () => available, async (url, options) => {
      assert.equal(url.origin, twelve.TWELVE_DATA_ORIGIN);
      assert.ok(!url.href.includes(twelveKey));
      assert.equal(options.headers.Authorization, `apikey ${twelveKey}`);
      return Response.json({ close: '12.34', currency: 'USD' });
    }, () => NOW);
  }
  const first = create();
  await first.init();
  // Nothing saved: every new phone starts on Twelve Data + FMP, not on the bridge's Bloomberg.
  assert.equal((await first.source.settings()).provider, 'twelve-fmp');
  assert.equal(first.phoneSelected(), false, 'no key yet: Markets is not offered for the phone source');
  await first.source.saveSettings({ provider: 'bloomberg' });
  assert.deepEqual(plain((await first.source.settings()).watchlist), ['NWTQ US Equity']);
  await first.saveKey(twelveKey, 'twelve-data');
  const settings = await first.source.saveSettings({ provider: 'twelve-data', watchlist: [' fndx ', '0001.XF'] });
  assert.deepEqual(plain(settings.watchlist), ['FNDX', '0001.XF']);
  await assert.rejects(first.source.saveSettings({ watchlist: ['BAD,TICKER'] }), /bad symbol/);
  assert.deepEqual(bridgeSaves, []);
  await first.source.saveSettings({ provider: 'bloomberg' });
  assert.deepEqual(plain((await first.source.settings()).watchlist), ['NWTQ US Equity']);
  await first.source.saveSettings({ watchlist: ['NWTQ Index'] });
  assert.deepEqual(bridgeSaves, [{ provider: 'bloomberg', watchlist: ['NWTQ Index'] }]);
  await first.source.saveSettings({ provider: 'twelve-data', watchlist: ['FNDX'] });

  available = false;
  const restarted = create();
  await restarted.init();
  assert.equal(restarted.phoneSelected(), true);
  assert.equal(restarted.keySaved(), true);
  assert.deepEqual(plain((await restarted.source.settings()).watchlist), ['FNDX']);
  assert.equal((await restarted.source.quotes()).items[0].last, 12.34);
  await restarted.saveKey('');
  assert.equal(restarted.keySaved(), false);
  assert.equal((await restarted.source.quotes()).items[0].error, 'twelve-key-required');
  assert.ok(!JSON.stringify([...stored]).includes(twelveKey));
});

test('a saved Yahoo or Demo source loads as Twelve Data + FMP, and Settings has no Yahoo or Demo radio', async () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const { document } = parseHTML(html);
  const card = load('phone-markets.ts', { document, require: name => imports[name] });
  const remote = { provider: 'bloomberg', watchlist: ['NWTQ US Equity'], watchlists: { bloomberg: ['NWTQ US Equity'], yahoo: ['NWTQ'] }, max: 30,
    providers: [{ id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' },
      { id: 'yahoo', name: 'Yahoo Finance', source: 'Yahoo Finance', delayNote: 'Delays vary by exchange', where: 'bridge' }] };
  const stored = new Map([['markets-source', 'yahoo']]);
  const storage = { get: async name => stored.get(name) ?? '', set: async (name, value) => { stored.set(name, value); } };
  const bridge = { settings: async () => remote, saveSettings: async () => remote };
  const open = () => desk.createDeskMarkets(storage, bridge, () => true, async () => assert.fail('the phone does not call Yahoo'), () => NOW);
  const yahooSaved = open();
  await yahooSaved.init();
  assert.equal(yahooSaved.selectedProvider(), 'twelve-fmp');
  assert.equal(stored.get('markets-source'), 'twelve-fmp');
  stored.set('markets-source', 'demo');
  const demoSaved = open();
  await demoSaved.init();
  assert.equal(demoSaved.selectedProvider(), 'twelve-fmp');
  assert.equal(stored.get('markets-source'), 'twelve-fmp');
  const panel = card.createPhoneMarkets({ offered: () => true, source: () => demoSaved.source, changed() {},
    keySaved: demoSaved.keySaved }, document);
  panel.render(true, true);
  await settle();
  assert.equal(document.querySelector('#markets-providers input[value="yahoo"]'), null);
  assert.equal(document.querySelector('#markets-providers input[value="demo"]'), null);
  assert.equal(document.getElementById('markets-yahoo-note'), null);
  const radios = [...document.querySelectorAll('#markets-providers input[type="radio"]')];
  assert.deepEqual(radios.map(input => input.value), ['twelve-fmp', 'fmp', 'twelve-data', 'bloomberg']);
  assert.equal(radios[0].checked, true);
  assert.equal(radios[0].closest('label').textContent, 'Twelve Data + FMP (Recommended)');
  const chars = hdMonoChars();
  const labelWidth = 360 - 2 * 12 - 2 * 12 - 34;
  for (const lang of LANGS) inLang(lang, () => {
    for (const key of ['marketsCombinedRecommended', 'marketsFmpRadio', 'marketsTwelveRadio', 'marketsBloombergChoice']) {
      assert.ok(i18n.t(key).split(/\s+/).every(part => monoWidth(part, 14.5, chars) <= labelWidth), `${lang} ${key}`);
    }
  });
});

test('the phone offers Capital IQ Mock only when listed by the bridge and opens its company view without phone keys', async () => {
  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  const card = load('phone-markets.ts', { document, require: name => imports[name] });
  const provider = createCapitalIqMockProvider();
  const { id, name, source, delayNote, where, company } = provider;
  const symbol = 'MOCKNW';
  const items = await provider.quote([symbol, 'MISSING']);
  const [quote] = items;
  const envelope = { ok: true, provider: id, source, delayNote, asOf: quote.asOf };
  const remote = {
    settings: async () => ({ ...envelope, watchlist: [symbol, 'MISSING'], max: 30,
      providers: [{ id, name, source, delayNote, where, company: typeof company === 'function', intraday: true }] }),
    quotes: async () => ({ ...envelope, items }),
    detail: async () => ({ ...envelope, symbol, quote }),
    company: async () => imports['./markets-company'].parseCompanyAnswer({ company: await provider.company(symbol, quote) }),
    intraday: async () => intraday.parseIntradayAnswer({ intraday: await provider.intraday(symbol, quote) }),
  };
  const stored = new Map();
  let offered = false;
  const dm = desk.createDeskMarkets({ get: async key => stored.get(key) ?? '', set: async (key, value) => { stored.set(key, value); } },
    remote, () => offered, async () => assert.fail('Unexpected phone provider request'));
  await dm.init();
  const panel = card.createPhoneMarkets({ offered: () => true, source: () => dm.source, keySaved: dm.keySaved, changed() {} }, document);
  const radio = () => document.querySelector(`#markets-providers input[value="${id}"]`);
  panel.render(false, true);
  await settle();
  assert.equal(radio(), null);
  offered = true;
  panel.reload();
  await settle();
  assert.equal(radio().closest('label').textContent, 'Capital IQ Mock');
  radio().checked = true;
  radio().dispatchEvent(new document.defaultView.Event('change'));
  await settle();
  assert.equal(stored.get('markets-source'), id);
  assert.equal(document.querySelector('#markets-providers input[type="password"]'), null);
  panel.render(true);
  await settle();
  assert.match(document.querySelector('#markets-source').textContent, /Capital IQ Mock.*Invented snapshot/);
  assert.match(document.querySelector('#markets-list').textContent, /MOCKNW.*49\.24.*MISSING.*unknown ticker/i);
  const first = document.querySelector('#markets-list .mkt-open');
  first.dispatchEvent(new document.defaultView.Event('click'));
  await settle();
  const ticker = document.getElementById(first.getAttribute('aria-controls'));
  assert.ok(ticker.querySelector('svg'));
  assert.match(ticker.textContent, /Capital IQ Mock.*synthetic/);
  assert.ok(ticker.querySelector('.cv-intraday'));
  assert.ok(ticker.querySelector('.cv-anr-svg'));
  assert.equal(ticker.querySelectorAll('.cv-brokers-table tbody tr').length, 30);
  assert.ok([...ticker.querySelectorAll('.cv-source')].every(line => /Capital IQ Mock.*data/.test(line.textContent)));
});

test('the Settings Markets card offers the source radios, the keys they need, and a terms line', async () => {
  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  const card = load('phone-markets.ts', { document, require: name => imports[name] });
  const stored = new Map([['markets-twelve-list', '["FNDX"]']]);
  const withoutPC = desk.createDeskMarkets({ get: async name => stored.get(name) ?? '',
    set: async (name, value) => { stored.set(name, value); } }, {}, () => false,
  async () => Response.json({ close: '42.5', currency: 'USD', last_quote_at: 1768509900 }), () => NOW);
  await withoutPC.init();
  const marketsCard = card.createPhoneMarkets({ offered: () => true, source: () => withoutPC.source, changed() {},
    keySaved: withoutPC.keySaved, saveKey: withoutPC.saveKey, enterDemo: async () => {} }, document);
  marketsCard.render(true, true);
  await settle();
  assert.ok(document.querySelector('#page-settings #markets-settings-card'));
  assert.equal(document.querySelector('#markets-settings-card #markets-list, #markets-settings-card #markets-form'), null, 'Settings does not show the watchlist');
  assert.equal(document.querySelector('#markets-title').textContent, 'Watchlist');
  assert.equal(document.querySelector('#markets-card input[type="password"]'), null);
  const radios = [...document.querySelectorAll('#markets-providers input[type="radio"]')];
  assert.deepEqual(radios.map(input => input.value), ['twelve-fmp', 'fmp', 'twelve-data']);
  assert.equal(document.querySelector('#markets-providers input[type="checkbox"]'), null);
  assert.equal(radios[0].checked, true);
  assert.doesNotMatch(document.getElementById('markets-settings-card').textContent, /8 requests per minute|credits today|calls today/);
  assert.match(document.getElementById('markets-own-keys').textContent, /Your own keys; Twelve Data's terms and FMP's terms apply/);
  const password = document.getElementById('markets-key');
  assert.equal(password.type, 'password');
  assert.equal(password.closest('form').querySelector('button[data-external-url]').textContent, 'Get a free key');
  assert.equal(password.closest('form').querySelector('button[data-external-url]').dataset.externalUrl, twelve.TWELVE_DATA_SIGNUP_URL);
  radios[2].checked = true;
  radios[2].dispatchEvent(new document.defaultView.Event('change'));
  await settle();
  assert.equal(withoutPC.selectedProvider(), 'twelve-data');
  assert.equal(document.getElementById('markets-fmp-key'), null);
  password.value = 'invented-key';
  password.closest('form').dispatchEvent(new document.defaultView.Event('submit'));
  await settle();
  assert.equal(document.getElementById('markets-key'), null, 'saved state renders no password input');
  assert.match(document.getElementById('markets-twelve-form').textContent, /Key saved/);
  document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
  await settle();
  assert.match(document.querySelector('#markets-list').textContent, /42\.50.*Quote time/);
  const attribution = document.querySelector('#markets-source button[data-external-url]');
  assert.equal(attribution.dataset.externalUrl, 'https://twelvedata.com/');
  assert.match(attribution.parentElement.textContent, /^Source: Twelve Data.*delay depends on the exchange and your plan/);
  const remove = [...document.querySelectorAll('#markets-twelve-form button')].find(button => button.textContent === 'Remove key');
  remove.dispatchEvent(new document.defaultView.Event('click'));
  await settle();
  document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
  await settle();
  assert.match(document.getElementById('markets-key-needed').textContent, /Add your Twelve Data key in Settings/);
  document.getElementById('markets-key-needed-settings').dispatchEvent(new document.defaultView.Event('click'));
});

test('Twelve Data details and limit rows display localized time, provenance and fields in all nine languages', () => {
  const additions = readFileSync(new URL('../app/src/i18n/en.ts', import.meta.url), 'utf8').split('  marketsPhoneChoice:')[1];
  const keys = ['marketsPhoneChoice', ...[...additions.matchAll(/^  (markets\w+):/gm)].map(match => match[1])];
  const quote = { ...QUOTE, symbol: 'NWTQ', previousClose: 41.65, open: 41, high: 43, low: 40, volume: 1050, yearLow: 15, yearHigh: 50 };
  const detail = { ...DETAIL, provider: 'twelve-data', source: 'Twelve Data', delayNote: twelve.TWELVE_DATA_DELAY,
    symbol: quote.symbol, quote, estimates: undefined };
  for (const lang of LANGS) inLang(lang, () => {
    const dictionary = readFileSync(new URL(`../app/src/i18n/${lang}.ts`, import.meta.url), 'utf8');
    for (const key of keys) {
      assert.ok(dictionary.includes(`  ${key}:`), `${lang}: ${key}`);
      assert.ok(i18n.t(key, 47, 99).trim(), `${lang}: ${key} is empty`);
    }
    const lines = markets.detailLines(detail, NOW).join('\n');
    // Quotes only (Eugene, 2026-12-10: no consensus screens without Bloomberg): no line about the estimates it lacks.
    assert.doesNotMatch(lines, /Bloomberg/, `${lang}: no placeholder for missing estimates`);
    assert.ok(lines.includes(i18n.t('marketsPreviousClose')));
    // One source line per page: the footer (source, quote time, delay); no body copy of it (1.0.244 showed both).
    assert.ok(!lines.includes(i18n.t('marketsTwelveDelay')) && !lines.includes(i18n.t('marketsSourceLinked', 'Twelve Data')), `${lang}: no body source line`);
    assert.ok(markets.detailHint(detail, NOW).includes(i18n.t('marketsTwelveDelayShort')), `${lang}: the footer names the delay`);
    assert.ok(lines.includes(markets.quoteTimeText(quote, NOW)));
    assert.ok(!lines.includes(i18n.t('marketsConsensus')));
    const atLimit = markets.marketColumns({ symbol: 'NWTQ', retrySeconds: 47 });
    assert.ok(atLimit.title.includes(i18n.t('marketsTwelveLimit', 47)));
    assert.match(atLimit.title, /47/);
    assert.ok(markets.marketQuoteStatus({ symbol: 'NWTQ', retrySeconds: 90 }).includes(i18n.t('marketsTwelveLimit', 90)));
    assert.ok(markets.marketQuoteStatus({ symbol: 'NWTQ', retrySeconds: 91 }).includes(i18n.t('marketsTwelveLimitMin', 2)));
    const cached = markets.marketColumns({ symbol: 'NWTQLONGTICKER:DEMO', retrySeconds: 900, cached: true, last: 42.5 });
    const rendered = list.menuNativeText([cached]);
    assert.ok(rendered.includes(i18n.t('marketsTwelveLimitMin', 15)), `${lang}: the minute retry countdown survives ticker shortening`);
    assert.ok(list.glassWidth(rendered + cached.right) < 540, `${lang}: the cached price and retry countdown fit`);
    const dailyIso = '2026-12-11T00:00:00.000Z';
    const localReset = hm(Date.parse(dailyIso));
    const dailyHead = markets.marketsHead({ source: 'Twelve Data', asOf: ASOF, dailyLimitReset: dailyIso }, 1, 2, NOW);
    assert.ok(dailyHead.includes(localReset), `${lang}: daily head includes local reset time`);
    assert.ok(list.glassWidth(dailyHead) <= list.MENU_COUNT.width - 6, `${lang}: '${dailyHead}' ${list.glassWidth(dailyHead)} px > ${list.MENU_COUNT.width - 6}`);
    const dailyRow = markets.marketColumns({ symbol: 'NWTQ', dailyLimitReset: dailyIso, cached: true, last: 42.5 });
    const dailyRendered = list.menuNativeText([dailyRow]);
    assert.ok(dailyRendered.includes('NWTQ') && dailyRendered.includes(localReset), `${lang}: daily row keeps ticker and reset time`);
    assert.ok(list.glassWidth(dailyRendered + dailyRow.right) < 540, `${lang}: daily row fits`);
    const dailyDetail = markets.detailLines({ ...detail, quote: { ...quote, dailyLimitReset: dailyIso } }, NOW);
    assert.ok(dailyDetail.includes(i18n.t('marketsTwelveDaily', localReset)), `${lang}: detail shows full daily message`);
    assert.ok(list.glassWidth(i18n.t('marketsTwelveDaily', localReset)) <= 548, `${lang}: detail daily line fits`);
    assert.equal(markets.marketsErrorText(`twelve-daily:${dailyIso}`), i18n.t('marketsTwelveDaily', localReset));
    assert.ok(list.glassWidth(markets.detailHint(detail, NOW)) < 538, `${lang}: detail footer fits`);
    const note = markets.twelveDataListNote([quote], twelve.TWELVE_DATA_DELAY);
    assert.ok(note.includes(i18n.t('marketsTwelveDelayShort')));
    assert.ok(list.glassWidth(note) < 540, `${lang}: list footer fits`);
  });
  const english = markets.detailLines(detail, NOW).join('\n');
  assert.match(english, /Previous close 41\.65.*\nOpen 41\.00 · High 43\.00 · Low 40\.00\nVolume 1\.1K\n52-week range 15\.00–50\.00/);
});

test('phone Markets card shows daily limit once at the top of the watchlist and tracks this phone\'s Twelve Data credits today', async () => {
  await inLangAsync('en', async () => {
    const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
    const card = load('phone-markets.ts', { document, require: name => imports[name] });
    const stored = new Map([['markets-source', 'twelve-data'], ['markets-twelve-list', '["NWTQ","FNDX","BADX"]'], ['markets-twelve-key', 'invented-key']]);
    const storage = { get: async name => stored.get(name) ?? '', set: async (name, value) => { stored.set(name, value); } };
    let clock = Date.UTC(2026, 11, 10, 14, 0);
    let step = 0;
    const fakeFetch = async url => {
      assert.notEqual(url.pathname, '/api_usage');
      step++;
      if (step === 1) {
        return Response.json({
          NWTQ: { name: 'Northwind', close: '42.50', currency: 'USD', percent_change: '1.20', last_quote_at: 1768509900 },
          FNDX: { name: 'Foundry', close: '18.25', currency: 'USD', percent_change: '-0.50', last_quote_at: 1768509900 },
          BADX: { status: 'error', code: 404, message: 'not found' },
        });
      }
      return Response.json({
        status: 'error', code: 429,
        message: 'You have run out of API credits for the current day. 800 API credits were used, with the current limit being 800.',
      }, { status: 429 });
    };
    const withoutPC = desk.createDeskMarkets(storage, {}, () => false, fakeFetch, () => clock);
    await withoutPC.init();
    const marketsCard = card.createPhoneMarkets({
      offered: () => true, source: () => withoutPC.source, changed() {},
      keySaved: withoutPC.keySaved, saveKey: withoutPC.saveKey, creditsToday: withoutPC.creditsToday,
    }, document);
    marketsCard.render(true, true);
    await settle();
    assert.equal(document.getElementById('markets-daily-limit').hidden, true);
    assert.equal(document.getElementById('markets-credits'), null, 'the daily counter is not on the Settings card');
    assert.equal(withoutPC.creditsToday(), 3);
    // Next minute: daily 429 hits. Banner shows once at top of watchlist, NOT repeated on every row.
    clock += 60_000;
    document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    const reset = hm(Date.UTC(2026, 11, 11, 0, 0));
    const banner = document.getElementById('markets-daily-limit');
    assert.equal(banner.hidden, false);
    assert.equal(banner.textContent, `Twelve Data: today's credits used up, resets ${reset}`);
    const rows = [...document.querySelectorAll('#markets-list .mkt-row')].map(r => r.textContent);
    assert.match(rows[0], /42\.50.*Cached quote/);
    assert.doesNotMatch(rows[0], /credits used up/i, 'cached-price rows do not repeat the daily limit banner');
    assert.match(rows[1], /18\.25.*Cached quote/);
    assert.doesNotMatch(rows[1], /credits used up/i, 'cached-price rows do not repeat the daily limit banner');
    // Unpriced row (BADX) MUST say why it has no price (never blank).
    assert.match(rows[2], /\?BADX.*credits used up/i);
    assert.equal(withoutPC.creditsToday(), 6);
    // Reload keeps the persisted daily credit count before any new fetch.
    const reloaded = desk.createDeskMarkets(storage, {}, () => false, fakeFetch, () => clock);
    await reloaded.init();
    assert.equal(reloaded.creditsToday(), 6);
  });
});
