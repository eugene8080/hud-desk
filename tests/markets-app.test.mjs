// Markets in the app (2026-12-10; app/src/markets.ts, app/src/phone-markets.ts, app/src/markets-demo.ts, docs/markets.md):
// the glasses' watchlist rows and detail page in the nine languages, the Demo data, and the phone's Markets card on the real
// app/index.html in linkedom. Invented companies and numbers only; the data source is a stub.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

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
const markets = load('markets.ts', { require: name => ({ './i18n': i18n })[name] });
const demo = load('markets-demo.ts', { require: () => ({}) });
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

test('watchlist rows: the move as + / - / =, the price and % on the right, a failed row says why; every right label fits', () => {
  inLang('en', () => {
    assert.deepEqual(plain(markets.marketColumns(QUOTE)), { marker: '+', title: 'NWTR US  Northwind Trails Inc', right: '42.50 +2.04%' });
    assert.equal(markets.marketColumns({ ...QUOTE, change: -0.4, changePct: -2.17 }).marker, '-');
    assert.equal(markets.marketColumns({ ...QUOTE, change: 0, changePct: 0 }).marker, '=');
    assert.deepEqual(plain(markets.marketColumns({ symbol: 'SPX Index', last: 5123.4 })), { marker: '?', title: 'SPX Index', right: '5,123.40' });
    assert.deepEqual(plain(markets.marketColumns({ symbol: 'NOPE US Equity', error: 'unknown symbol' })), { marker: '?', title: 'NOPE US', right: 'unknown ticker' });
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
function phoneCard({ fail = null } = {}) {
  const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
  const card = load('phone-markets.ts', { document, require: name => ({ './i18n': i18n, './markets': markets })[name] });
  let watchlist = ['NWTR US Equity', 'CTSO HK Equity', 'BAD US Equity'];
  const calls = { saves: [], changed: 0 };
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
    quotes: async () => ({ ok: true, provider: 'bloomberg', source: 'Bloomberg', delayNote: 'Bloomberg Terminal.', asOf: ASOF,
      items: watchlist.map(symbol => symbol.startsWith('BAD') ? { symbol, error: 'unknown symbol' } : { ...QUOTE, symbol, changePct: symbol.startsWith('CTSO') ? -1.5 : 2.04 }) }),
    detail: async () => DETAIL,
  };
  const phone = card.createPhoneMarkets({ offered: () => true, source: () => source, changed: () => { calls.changed++; } }, document);
  return { document, phone, calls, rows: () => [...document.querySelectorAll('#markets-list .mkt-row')] };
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
    assert.match(document.getElementById('markets-source').textContent, /^Source Bloomberg · data \d\d:\d\d · delay per Terminal entitlement$/);
    assert.equal(document.getElementById('markets-ticker-note').hidden, false);
    // The first row's Up and the last row's Down are disabled; Down on the first swaps the first two.
    const buttons = row => [...row.querySelectorAll('button')];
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
    // One data source: no choice shown.
    assert.equal(document.getElementById('markets-provider-box').hidden, true);
  });
});

test('phone card: a bridge failure is named, in the card language', async () => {
  await inLangAsync('de', async () => {
    const { document, phone } = phoneCard({ fail: 'terminal-offline' });
    phone.render(true);
    await settle();
    assert.equal(document.querySelector('#markets-list p').textContent, 'Bloomberg Terminal läuft nicht');
  });
});
