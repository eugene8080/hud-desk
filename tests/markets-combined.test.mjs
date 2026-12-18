// Simultaneous Twelve Data + FMP phone source tests (2026-12-11; app/src/markets-combined.ts, app/src/markets-desk.ts,
// app/src/markets-twelve-data.ts, app/src/markets-fmp.ts, app/src/markets.ts, app/src/markets-company.ts,
// app/src/phone-markets.ts, app/src/share.ts, docs/markets.md).
// Invented tickers, companies and prices only (no real market data or live API calls).
import assert from 'node:assert/strict';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { loadCompanyModules } from './markets-company-load.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const transpile = file => ts.transpileModule(readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (file, context = {}) => {
  const exports = {};
  vm.runInNewContext(transpile(file), { exports, Intl, URL, AbortSignal, ...context });
  return exports;
};

const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
  (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const list = load('session-list.ts', { __APP_VERSION__: '1.0.263', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });

const axes = load('markets-chart-axes.ts', { require: name => (name === './i18n' ? i18n : undefined) });
const intraday = load('markets-intraday.ts', { require: () => axes });
const twelve = load('markets-twelve-data.ts', { require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const fmp = load('markets-fmp.ts', { require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const imports = {
  './markets-asset-class': load('markets-asset-class.ts', {}), './i18n': i18n, './markets-chart-axes': axes, './markets-intraday': intraday,
  './markets-twelve-data': twelve, './markets-fmp': fmp,
};
imports['./markets-combined'] = load('markets-combined.ts', { require: name => imports[name] });
imports['./coding-read'] = load('coding-read.ts');
imports['./markets-read'] = load('markets-read.ts', { require: name => imports[name] });
const markets = imports['./markets'] = load('markets.ts', { require: name => imports[name] });
imports['./phone-key-field'] = load('phone-key-field.ts', {});
const desk = load('markets-desk.ts', { require: name => imports[name] });
const companyMod = imports['./markets-company'] = load('markets-company.ts', { require: name => imports[name] });
imports['./phone-company'] = load('phone-company.ts', { require: name => imports[name] });
const share = load('share.ts', { require: name => (name === './i18n' ? i18n : {}) });
imports['./share'] = share;

const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
const inLangAsync = async (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return await fn(); } finally { i18n.setLang(before); } };
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const plain = value => JSON.parse(JSON.stringify(value));
const hm = ms => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);

const NOW = Date.UTC(2026, 11, 11, 15, 30); // 2026-12-11 15:30 UTC (10:30 EST)
const TD_KEY = 'invented-td-key-xyz';
const FMP_KEY = 'invented-fmp-key-xyz';

// ---- Synthetic provider fixtures (invented symbols and figures only) ----
const TD_QUOTES = {
  NWTQ: {
    name: 'Northwind Devices', close: '122.40', currency: 'USD', change: '4.40', percent_change: '3.73',
    previous_close: '118.00', open: '119.50', high: '123.10', low: '119.10', volume: '5120000',
    fifty_two_week: { low: '82.00', high: '134.00' }, last_quote_at: Math.floor(NOW / 1000) - 60,
  },
  FNDX: {
    name: 'Foundry Instruments', close: '48.20', currency: 'USD', change: '-0.80', percent_change: '-1.63',
    previous_close: '49.00', open: '48.90', high: '49.20', low: '47.80', volume: '1920000',
    last_quote_at: Math.floor(NOW / 1000) - 60,
  },
  '0001.HK': {
    name: 'Harbor Holdings', close: '320.50', currency: 'HKD', change: '5.50', percent_change: '1.75',
    previous_close: '315.00', open: '317.00', high: '322.00', low: '316.00', volume: '3400000',
    last_quote_at: Math.floor(NOW / 1000) - 120,
  },
};

const TD_INTRADAY = {
  meta: { currency: 'USD', exchange_timezone: 'America/New_York' },
  values: [
    { datetime: '2026-12-11 15:25:00', open: '121.8', high: '122.6', low: '121.6', close: '122.4' },
    { datetime: '2026-12-11 15:20:00', open: '120.8', high: '122.0', low: '120.7', close: '121.8' },
    { datetime: '2026-12-11 14:30:00', open: '119.5', high: '121.0', low: '119.1', close: '120.8' },
    { datetime: '2026-12-10 20:55:00', open: '117.5', high: '118.2', low: '117.4', close: '118.0' },
  ],
};

const TD_EARNINGS = {
  meta: { symbol: 'NWTQ', currency: 'USD' },
  earnings: [
    { date: '2027-01-28', eps_estimate: 3.30, eps_actual: null, difference: null },
    { date: '2026-10-29', eps_estimate: 3.05, eps_actual: 3.18, difference: 0.13 },
    { date: '2026-07-30', eps_estimate: 2.88, eps_actual: 2.96, difference: 0.08 },
    { date: '2026-04-30', eps_estimate: 2.75, eps_actual: 2.70, difference: -0.05 },
    { date: '2026-01-29', eps_estimate: 2.48, eps_actual: 2.55, difference: 0.07 },
  ],
};

const FMP_QUOTES = {
  NWTQ: {
    symbol: 'NWTQ', name: 'Northwind Devices Inc.', price: 120.5, change: 2.5, changePercentage: 2.12,
    previousClose: 118.0, open: 119.0, dayHigh: 121.4, dayLow: 118.6, volume: 4_250_000,
    yearLow: 82.0, yearHigh: 134.0, marketCap: 120_500_000_000, exchange: 'NASDAQ', timestamp: Math.floor(NOW / 1000) - 300,
  },
  FNDX: {
    symbol: 'FNDX', name: 'Foundry Instruments', price: 47.9, change: -1.1, changePercentage: -2.24,
    previousClose: 49.0, open: 48.5, dayHigh: 48.8, dayLow: 47.5, volume: 1_800_000,
    marketCap: 24_000_000_000, exchange: 'NYSE', timestamp: Math.floor(NOW / 1000) - 300,
  },
  '^INX1': {
    symbol: '^INX1', name: 'Broad Composite Index', price: 4210.5, change: -15.25, changePercentage: -0.36,
    previousClose: 4225.75, open: 4220.0, dayHigh: 4232.0, dayLow: 4198.0, volume: 0,
    yearLow: 3650.0, yearHigh: 4310.0, exchange: 'INDEX', timestamp: Math.floor(NOW / 1000) - 300,
  },
};

const FMP_PROFILE = [{
  symbol: 'NWTQ', companyName: 'Northwind Devices Inc.', currency: 'USD', exchange: 'NASDAQ',
  marketCap: 120_500_000_000, price: 120.5, range: '82.00-134.00',
}];
const FMP_ANNUAL = [
  { date: '2026-09-26', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'FY', revenue: 48_000_000_000, operatingIncome: 14_400_000_000, epsDiluted: 11.2, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2025-09-27', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2025', period: 'FY', revenue: 43_000_000_000, operatingIncome: 12_500_000_000, epsDiluted: 9.75, weightedAverageShsOutDil: 1_010_000_000 },
  { date: '2024-09-28', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2024', period: 'FY', revenue: 39_000_000_000, operatingIncome: 11_000_000_000, epsDiluted: 8.4, weightedAverageShsOutDil: 1_020_000_000 },
  { date: '2023-09-30', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2023', period: 'FY', revenue: 35_000_000_000, operatingIncome: 9_600_000_000, epsDiluted: 7.2, weightedAverageShsOutDil: 1_030_000_000 },
  { date: '2022-09-24', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2022', period: 'FY', revenue: 31_000_000_000, operatingIncome: 8_200_000_000, epsDiluted: 6.1, weightedAverageShsOutDil: 1_040_000_000 },
];
const FMP_QUARTER = [
  { date: '2026-09-26', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q4', revenue: 13_000_000_000, operatingIncome: 4_000_000_000, epsDiluted: 3.1, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2026-06-27', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q3', revenue: 12_200_000_000, operatingIncome: 3_700_000_000, epsDiluted: 2.9, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2026-03-28', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q2', revenue: 11_800_000_000, operatingIncome: 3_500_000_000, epsDiluted: 2.7, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2025-12-27', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q1', revenue: 11_000_000_000, operatingIncome: 3_200_000_000, epsDiluted: 2.5, weightedAverageShsOutDil: 1_000_000_000 },
];
const FMP_BALANCE = [{ date: '2026-09-26', symbol: 'NWTQ', reportedCurrency: 'USD', netDebt: -8_000_000_000 }];
const FMP_ESTIMATES = [
  { symbol: 'NWTQ', date: '2028-09-30', revenueAvg: 58_000_000_000, ebitdaAvg: 19_600_000_000, ebitAvg: 17_400_000_000, epsAvg: 13.7, numAnalystsEps: 26 },
  { symbol: 'NWTQ', date: '2027-09-25', revenueAvg: 53_000_000_000, ebitdaAvg: 17_800_000_000, ebitAvg: 15_900_000_000, epsAvg: 12.4, numAnalystsEps: 32 },
];
const FMP_EARNINGS = [
  { symbol: 'NWTQ', date: '2027-01-28', epsActual: null, epsEstimated: 3.25 },
  { symbol: 'NWTQ', date: '2026-10-29', epsActual: 3.15, epsEstimated: 3.05 },
  { symbol: 'NWTQ', date: '2026-07-30', epsActual: 2.95, epsEstimated: 2.88 },
  { symbol: 'NWTQ', date: '2026-04-30', epsActual: 2.68, epsEstimated: 2.75 },
];
const FMP_SEGMENTS = [
  { symbol: 'NWTQ', date: '2026-09-26', fiscalYear: 2026, period: 'FY', reportedCurrency: 'USD', data: { Hardware: 26_000_000_000, Cloud: 15_000_000_000, Optics: 7_000_000_000 } },
  { symbol: 'NWTQ', date: '2025-09-27', fiscalYear: 2025, period: 'FY', reportedCurrency: 'USD', data: { Hardware: 24_000_000_000, Cloud: 12_800_000_000, Optics: 6_200_000_000 } },
];
const FMP_TARGET = [{ symbol: 'NWTQ', targetConsensus: 140.0 }];
const FMP_GRADES = [{ symbol: 'NWTQ', strongBuy: 10, buy: 12, hold: 5, sell: 1, strongSell: 0 }];
const FMP_INTRADAY = [
  { date: '2026-12-11 10:25:00', open: 120.1, high: 120.9, low: 120.0, close: 120.5, volume: 12000 },
  { date: '2026-12-11 09:30:00', open: 119.0, high: 120.2, low: 118.8, close: 120.1, volume: 22000 },
  { date: '2026-12-10 15:55:00', open: 117.6, high: 118.1, low: 117.5, close: 118.0, volume: 30000 },
];

function makeFakeFetch(opts = {}) {
  const calls = [];
  const fn = async (url, options) => {
    const u = url instanceof URL ? url : new URL(String(url));
    calls.push(`${u.hostname}${u.pathname}?${u.searchParams.get('symbol') ?? u.searchParams.get('symbols') ?? ''}`);
    if (u.origin === twelve.TWELVE_DATA_ORIGIN) {
      assert.equal(options.headers.Authorization, `apikey ${TD_KEY}`);
      if (opts.tdMode === 'daily') {
        return Response.json({ status: 'error', code: 429, message: 'You have run out of API credits for the current day.' }, { status: 429 });
      }
      if (opts.tdMode === 'limit') {
        return Response.json({ status: 'error', code: 429, message: 'You have run out of API credits for the current minute.' }, { status: 429, headers: { 'Retry-After': '45' } });
      }
      if (opts.tdMode === 'error') return new Response('', { status: 503 });
      if (u.pathname === '/quote') {
        const syms = u.searchParams.get('symbol').split(',');
        if (syms.length === 1) {
          const hit = opts.tdFailSymbol === syms[0] ? { status: 'error', code: 404, message: 'not found' } : TD_QUOTES[syms[0]];
          return Response.json(hit ?? { status: 'error', code: 404, message: 'not found' });
        }
        return Response.json(Object.fromEntries(syms.map(s => [
          s,
          opts.tdFailSymbol === s ? { status: 'error', code: 404, message: 'not found' }
            : (TD_QUOTES[s] ?? { status: 'error', code: 404, message: 'not found' }),
        ])));
      }
      if (u.pathname === '/time_series') {
        if (opts.tdIntradayError === 'daily') {
          return Response.json({ status: 'error', code: 429, message: 'You have run out of API credits for the current day.' }, { status: 429 });
        }
        if (opts.tdIntradayError === 'error') return new Response('', { status: 503 });
        return Response.json(TD_INTRADAY);
      }
      if (u.pathname === '/earnings') {
        if (opts.tdEarnings === 'ok') return Response.json(TD_EARNINGS);
        return Response.json({ status: 'error', code: 403, message: '/earnings is available exclusively with grow or pro plans.' }, { status: 403 });
      }
    }
    if (u.origin === fmp.FMP_ORIGIN) {
      assert.equal(u.searchParams.get('apikey'), FMP_KEY);
      if (opts.fmpMode === 'daily') {
        return Response.json({ 'Error Message': 'Limit Reach . Please upgrade your plan.' }, { status: 429 });
      }
      if (opts.fmpMode === 'error') return new Response('', { status: 503 });
      const sym = u.searchParams.get('symbol') ?? u.searchParams.get('symbols');
      if (u.pathname === '/stable/batch-quote') {
        if (opts.fmpFree) return Response.json({ 'Error Message': 'Restricted Endpoint: not available under your current subscription.' }, { status: 402 });
        return Response.json(sym.split(',').map(s => FMP_QUOTES[s]).filter(Boolean));
      }
      if (u.pathname === '/stable/quote') {
        if (sym === '0001.HK') return Response.json({ 'Error Message': 'Not available under your current subscription.' }, { status: 402 });
        if (opts.fmpNoPrice) return Response.json([]);
        return Response.json(FMP_QUOTES[sym] ? [FMP_QUOTES[sym]] : []);
      }
      if (u.pathname === '/stable/profile') {
        if (sym === '0001.HK') return Response.json({ 'Error Message': 'Not available under your current subscription.' }, { status: 402 });
        return Response.json(sym === 'NWTQ' ? FMP_PROFILE : []);
      }
      if (u.pathname === '/stable/income-statement') {
        return Response.json(u.searchParams.get('period') === 'quarter' ? FMP_QUARTER : FMP_ANNUAL);
      }
      if (u.pathname === '/stable/balance-sheet-statement') return Response.json(FMP_BALANCE);
      if (u.pathname === '/stable/analyst-estimates') return Response.json(FMP_ESTIMATES);
      if (u.pathname === '/stable/earnings') {
        if (opts.fmpFree || opts.fmpQuartersPlan) {
          return Response.json({ 'Error Message': 'Special Endpoint: not available under your current subscription.' }, { status: 402 });
        }
        return Response.json(FMP_EARNINGS);
      }
      if (u.pathname === '/stable/revenue-product-segmentation') return Response.json(FMP_SEGMENTS);
      if (u.pathname === '/stable/price-target-consensus') return Response.json(FMP_TARGET);
      if (u.pathname === '/stable/grades-consensus') return Response.json(FMP_GRADES);
      if (u.pathname === '/stable/historical-chart/5min') {
        if (opts.fmpFree || opts.fmpIntradayPlan) {
          return Response.json({ 'Error Message': 'Restricted Endpoint: not available under your current subscription.' }, { status: 402 });
        }
        return Response.json(FMP_INTRADAY);
      }
    }
    return Response.json([], { status: 404 });
  };
  return { fetch: fn, calls };
}

function makeDesk(opts = {}) {
  const stored = new Map(opts.stored ?? []);
  const storage = { get: async k => stored.get(k) ?? '', set: async (k, v) => { stored.set(k, v); } };
  let clock = opts.now ?? NOW;
  const { fetch: fakeFetch, calls } = makeFakeFetch(opts);
  const bridge = {
    settings: async () => ({ ok: true, provider: 'bloomberg', watchlist: ['NWTQ US Equity'], watchlists: { bloomberg: ['NWTQ US Equity'] }, providers: [{ id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' }], max: 30 }),
    saveSettings: async () => bridge.settings(),
  };
  const dm = desk.createDeskMarkets(storage, bridge, () => opts.bridge ?? false, fakeFetch, () => clock);
  return { dm, stored, calls, advance: ms => { clock += ms; }, setClock: ms => { clock = ms; } };
}

test('combined routing (free keys on both): Twelve Data quotes & intraday, FMP company data, per-page attribution, counters unchanged', async () => {
  const { dm, calls } = makeDesk({ fmpFree: true });
  await dm.init();
  await dm.saveKey(TD_KEY, 'twelve-data');
  await dm.saveKey(FMP_KEY, 'fmp');
  await dm.source.saveSettings({ provider: 'twelve-data', watchlist: ['NWTQ', 'FNDX'] });
  // Turn FMP on alongside Twelve Data -> keeps the list that was showing.
  const combined = await dm.source.saveSettings({ provider: 'twelve-fmp' });
  assert.equal(combined.provider, 'twelve-fmp');
  assert.deepEqual(plain(combined.watchlist), ['NWTQ', 'FNDX']);
  // No third entry in providers list, and no Bloomberg without a bridge that offers it.
  assert.deepEqual(plain(combined.providers.map(p => p.id)), ['twelve-data', 'fmp']);

  // Watchlist: Twelve Data answers both -> FMP is NOT called; source is 'Twelve Data'.
  const listAns = await dm.source.quotes();
  assert.equal(listAns.provider, 'twelve-fmp');
  assert.equal(listAns.source, 'Twelve Data');
  assert.equal(listAns.items[0].last, 122.4);
  assert.equal(listAns.items[1].last, 48.2);
  assert.equal(dm.creditsToday('twelve-data'), 2);
  assert.equal(dm.creditsToday('fmp'), 0);

  // Security read (company + intraday): Page 1 intraday from Twelve Data, overview price from Twelve Data (0 FMP quote calls), fundamentals from FMP.
  const sec = await companyMod.readMarketSecurity(dm.source, 'NWTQ', 'twelve-fmp', true);
  assert.equal(sec.intraday.source, 'Twelve Data');
  assert.equal(sec.view.source, 'Twelve Data, FMP');
  assert.equal(sec.view.valuation.price, 122.4);
  assert.equal(calls.some(c => c.includes('/stable/quote') || c.includes('/stable/batch-quote')), false, 'combined mode never calls FMP quote when Twelve Data succeeds');
  assert.equal(sec.view.forward[0].analysts, 32);
  assert.equal(sec.view.annual.length, 7);
  assert.deepEqual(plain(sec.view.planLimited), ['quarters']);
  assert.equal(sec.view.quarters, undefined);
  // Attribution per page.
  inLang('en', () => {
    assert.match(markets.intradaySource(sec.intraday, 'twelve-fmp'), /^Source: Twelve Data · .*delay depends on the exchange and your plan$/);
    assert.match(companyMod.companySource(sec.view, 'twelve-fmp', NOW), /^Source: Twelve Data, FMP · /);
    const pages = companyMod.companyPages(sec.view);
    const years = pages.find(p => p.kind === 'table' && p.section === 'years');
    assert.match(companyMod.companyPageSource(sec.view, years, 'twelve-fmp', NOW), /^Data powered by FMP · .*delay depends on your FMP plan$/);
    assert.match(pages[0].facts.join(' · '), /Quarterly EPS: Not in your FMP plan/);
  });
  // Twelve Data probed /earnings once (1 credit) and cached earningsPlanBlocked; second ticker spends 0 TD credits on /earnings.
  const tdCreditsAfterFirst = dm.creditsToday('twelve-data');
  assert.equal(tdCreditsAfterFirst, 4, '2 watchlist quotes + 1 intraday + 1 /earnings probe');
  assert.ok(dm.creditsToday('fmp') > 0, 'FMP counter tracks FMP calls independently');
  const earningsCallsBefore = calls.filter(c => c.includes('/earnings')).length;
  assert.equal(earningsCallsBefore, 2, '1 FMP /stable/earnings + 1 Twelve Data /earnings probe');
  await dm.source.company('FNDX');
  const tdEarningsCallsAfter = calls.filter(c => c.includes('api.twelvedata.com/earnings')).length;
  assert.equal(tdEarningsCallsAfter, 1, 'Twelve Data /earnings is not re-probed once plan-blocked');
});

test('watchlist & intraday fallbacks: FMP takes over when Twelve Data is out of credits, fails, or lacks an index', async () => {
  // 1. Mixed watchlist: NWTQ from Twelve Data + ^INX1 from FMP -> 'Twelve Data, FMP' with both delay notes.
  {
    const { dm } = makeDesk();
    await dm.init();
    await dm.saveKey(TD_KEY, 'twelve-data');
    await dm.saveKey(FMP_KEY, 'fmp');
    await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ', '^INX1'] });
    const q = await dm.source.quotes();
    assert.equal(q.source, 'Twelve Data, FMP');
    assert.equal(q.items[0].last, 122.4);
    assert.equal(q.items[0].provider, 'twelve-data');
    assert.equal(q.items[1].last, 4210.5);
    assert.equal(q.items[1].provider, 'fmp');
    inLang('en', () => {
      const line = markets.sourceLine(q, NOW);
      assert.match(line, /^Source: Twelve Data, FMP/);
      assert.match(line, /Twelve Data: delay by venue and plan/);
      assert.match(line, /FMP: delay depends on your FMP plan/);
    });
    // Index intraday falls back to FMP cleanly.
    const idxIntraday = await dm.source.intraday('^INX1');
    assert.equal(idxIntraday.source, 'FMP');
  }

  // 2. Twelve Data daily-limited -> watchlist and intraday fall back to FMP cleanly (source = 'FMP', no daily banner).
  for (const tdMode of ['daily', 'limit', 'error']) {
    const { dm } = makeDesk({ tdMode, tdIntradayError: tdMode === 'daily' ? 'daily' : 'error' });
    await dm.init();
    await dm.saveKey(TD_KEY, 'twelve-data');
    await dm.saveKey(FMP_KEY, 'fmp');
    await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ'] });
    const q = await dm.source.quotes();
    assert.equal(q.source, 'FMP', `${tdMode}: falls back to FMP`);
    assert.equal(q.dailyLimitReset, undefined, `${tdMode}: no false daily banner when FMP answered`);
    assert.equal(q.items[0].last, 120.5);
    const chart = await dm.source.intraday('NWTQ');
    assert.equal(chart.source, 'FMP', `${tdMode}: intraday falls back to FMP`);
    inLang('en', () => {
      assert.match(markets.intradaySource(chart, 'twelve-fmp'), /^Source: FMP · .*delay depends on your FMP plan$/);
    });
  }

  // 3. Both Twelve Data (daily-limited) and FMP (daily-limited) fail -> preserves Twelve Data daily reset message.
  {
    const { dm } = makeDesk({ tdMode: 'daily', fmpMode: 'daily', tdIntradayError: 'daily', fmpIntradayPlan: true });
    await dm.init();
    await dm.saveKey(TD_KEY, 'twelve-data');
    await dm.saveKey(FMP_KEY, 'fmp');
    await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ'] });
    const q = await dm.source.quotes();
    assert.ok(q.dailyLimitReset);
    assert.equal(q.items[0].provider, 'twelve-data');
    await assert.rejects(dm.source.intraday('NWTQ'), /twelve-daily:/);
  }
});

test('quarterly EPS beats: FMP Starter+ skips Twelve Data /earnings; Twelve Data Grow+ fills quarters with per-page attribution', async () => {
  // 1. FMP Starter+ supplies quarters -> Twelve Data /earnings is never called.
  {
    const { dm, calls } = makeDesk({ fmpFree: false, tdEarnings: 'ok' });
    await dm.init();
    await dm.saveKey(TD_KEY, 'twelve-data');
    await dm.saveKey(FMP_KEY, 'fmp');
    await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ'] });
    const view = await dm.source.company('NWTQ');
    assert.equal(view.source, 'Twelve Data, FMP');
    assert.equal(view.quarters.length, 4);
    assert.equal(calls.some(c => c.includes('api.twelvedata.com/earnings')), false);
    assert.equal(calls.some(c => c.includes('/stable/quote') || c.includes('/stable/batch-quote')), false);
  }

  // 2. FMP Free refuses quarters (402) + Twelve Data Grow+ supplies /earnings -> per-page attribution separates them!
  {
    const { dm } = makeDesk({ fmpQuartersPlan: true, tdEarnings: 'ok' });
    await dm.init();
    await dm.saveKey(TD_KEY, 'twelve-data');
    await dm.saveKey(FMP_KEY, 'fmp');
    await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ'] });
    const view = await dm.source.company('NWTQ');
    assert.equal(view.source, 'Twelve Data, FMP');
    assert.equal(view.planLimited, undefined, 'quarters removed from planLimited once Twelve Data filled them');
    assert.equal(view.quarters.length, 5);
    assert.equal(view.quarters.at(-1).actual, undefined, 'upcoming quarter');
    assert.ok(Math.abs(view.quarters.at(-2).surprise - 0.13) < 0.001);
    inLang('en', () => {
      const pages = companyMod.companyPages(view);
      const overview = pages.find(p => p.kind === 'overview');
      const quarters = pages.find(p => p.kind === 'table' && p.section === 'quarters');
      const years = pages.find(p => p.kind === 'table' && p.section === 'years');
      assert.match(companyMod.companyPageSource(view, overview, 'twelve-fmp', NOW), /^Data: Twelve Data, FMP/);
      assert.match(companyMod.companyPageSource(view, quarters, 'twelve-fmp', NOW), /^Source: Twelve Data/);
      assert.match(companyMod.companyPageSource(view, years, 'twelve-fmp', NOW), /^Data powered by FMP/);
      assert.match(companyMod.companySource(view, 'twelve-fmp', NOW), /^Source: Twelve Data, FMP/);
    });
  }
});

test('detail page mixes Twelve Data quote + FMP consensus, and out-of-plan FMP ticker falls back cleanly to Twelve Data detail', async () => {
  const { dm } = makeDesk({ fmpFree: false });
  await dm.init();
  await dm.saveKey(TD_KEY, 'twelve-data');
  await dm.saveKey(FMP_KEY, 'fmp');
  await dm.source.saveSettings({ provider: 'twelve-fmp', watchlist: ['NWTQ', '0001.HK'] });

  // Price & consensus: Twelve Data live price (122.40) + FMP consensus -> 'Twelve Data, FMP' with P/E on 122.40.
  const detail = await dm.source.detail('NWTQ');
  assert.equal(detail.source, 'Twelve Data, FMP');
  assert.equal(detail.quote.last, 122.4);
  assert.equal(detail.estimates.targetPrice, 140.0);
  assert.ok(Math.abs(detail.estimates.years[0].pe - 122.4 / 12.4) < 0.001);

  // Out-of-plan FMP symbol (0001.HK returns 402 from FMP, valid on Twelve Data): readMarketSecurity falls back to detail!
  const hk = await companyMod.readMarketSecurity(dm.source, '0001.HK', 'twelve-fmp', true);
  assert.ok('detail' in hk, 'falls back to Twelve Data quote detail instead of blank error');
  assert.equal(hk.detail.source, 'Twelve Data');
  assert.equal(hk.detail.quote.last, 320.5);
  assert.equal(hk.detail.planLimited, true);
  assert.equal(hk.intraday.source, 'Twelve Data');
  inLang('en', () => {
    const lines = markets.detailLines(hk.detail, NOW);
    assert.ok(lines.some(l => l.includes('Consensus: Not in your FMP plan')));
    assert.match(lines.at(-1), /^Source: Twelve Data/);
  });
});

test('source radios: one choice, keys for that choice, a missing key stays on the radio, old saves load as that choice', async () => {
  await inLangAsync('en', async () => {
    const { dm, stored } = makeDesk({ bridge: true });
    await dm.init();

    // A radio can be selected before its key exists. The read then names the missing key.
    const missing = await dm.source.saveSettings({ provider: 'twelve-data' });
    assert.equal(missing.provider, 'twelve-data');
    assert.equal((await dm.source.quotes()).items[0].error, 'twelve-key-required');
    await dm.source.saveSettings({ provider: 'twelve-fmp' });

    const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
    const card = load('phone-markets.ts', { document, require: name => imports[name] });
    const phone = card.createPhoneMarkets({
      offered: () => true, source: () => dm.source, changed() {},
      keySaved: dm.keySaved, saveKey: dm.saveKey, creditsToday: dm.creditsToday, enterDemo: async () => {},
    }, document);
    phone.render(true, true);
    await settle();

    // Three radios, Twelve Data + FMP first and selected for a new user. Both key fields, no counters.
    const radios = () => [...document.querySelectorAll('#markets-providers input[type="radio"]')];
    assert.deepEqual(radios().map(input => input.value), ['twelve-fmp', 'fmp', 'twelve-data', 'bloomberg']);
    assert.equal(radios()[0].checked, true);
    assert.equal(document.querySelector('#markets-providers input[type="checkbox"]'), null);
    // Inside Settings an empty field only says so; the 'in Settings' wording is for the Markets page.
    assert.equal(document.querySelector('#markets-twelve-form .note').textContent, 'No key saved yet');
    assert.equal(document.querySelector('#markets-fmp-form .note').textContent, 'No key saved yet');
    // 'Get a free key' sits under each field, one sign-up constant per provider.
    assert.deepEqual([...document.querySelectorAll('.mkt-key-links button')].map(button => [button.textContent, button.dataset.externalUrl]),
      [['Get a free key', twelve.TWELVE_DATA_SIGNUP_URL], ['Get a free key', fmp.FMP_SIGNUP_URL]]);
    assert.equal(document.getElementById('markets-credits'), null);
    assert.equal(document.getElementById('markets-fmp-credits'), null);

    const pick = async value => {
      const radio = radios().find(input => input.value === value);
      radio.checked = true;
      radio.dispatchEvent(new document.defaultView.Event('change'));
      await settle();
    };
    await pick('twelve-data');
    assert.equal(dm.selectedProvider(), 'twelve-data');
    assert.equal(document.getElementById('markets-fmp-key'), null);
    const tdInput = document.getElementById('markets-key');
    tdInput.value = TD_KEY;
    tdInput.closest('form').dispatchEvent(new document.defaultView.Event('submit'));
    await settle();
    await dm.source.saveSettings({ watchlist: ['NWTQ', 'FNDX'] });
    await dm.saveKey(FMP_KEY, 'fmp');
    await pick('twelve-fmp');
    assert.equal(dm.selectedProvider(), 'twelve-fmp');
    assert.equal(radios()[0].checked, true);
    assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ', 'FNDX']);

    // Mixed source links both Twelve Data and FMP on the phone card.
    await dm.source.saveSettings({ watchlist: ['NWTQ', '^INX1'] });
    document.getElementById('markets-refresh').dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    const sourceLinks = [...document.querySelectorAll('#markets-source button[data-external-url]')];
    assert.deepEqual(sourceLinks.map(a => a.textContent), ['Twelve Data', 'FMP']);
    assert.deepEqual(sourceLinks.map(button => button.dataset.externalUrl), ['https://twelvedata.com/', fmp.FMP_HOME_URL]);

    // Removing the FMP key leaves the combined radio selected and names the missing key.
    const removeFmp = [...document.querySelectorAll('#markets-fmp-form button')].find(b => b.textContent === 'Remove key');
    removeFmp.dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    assert.equal(dm.selectedProvider(), 'twelve-fmp');
    assert.equal(radios()[0].checked, true);
    assert.equal(document.querySelector('#markets-fmp-form .note').hidden, false);
    assert.equal(document.querySelector('#markets-twelve-form .note').hidden, true);

    await pick('bloomberg');
    assert.equal(dm.selectedProvider(), 'bloomberg');
    assert.equal(document.getElementById('markets-key'), null);
    assert.equal(document.getElementById('markets-fmp-key'), null);

    // Old saved single-provider setting loads as that single choice.
    stored.set('markets-source', 'fmp');
    stored.set('markets-fmp-key', FMP_KEY);
    const reloaded = makeDesk({ stored });
    await reloaded.dm.init();
    assert.equal(reloaded.dm.selectedProvider(), 'fmp');
  });
});

test('regression: saving FMP key clears stale fmp-key-required watchlist rows and refreshes quotes immediately', async () => {
  await inLangAsync('en', async () => {
    // Reproduces Eugene's 1.0.262 bug: FMP was selected before the key was saved, so the watchlist cached
    // [{ symbol: 'NWTQ', error: 'fmp-key-required' }]. Saving the FMP key previously passed the OLD settings
    // object to marketsChanged(settings), causing switched=false and copying the stale fmp-key-required row back.
    const stored = new Map([['markets-source', 'fmp'], ['markets-fmp-list', '["NWTQ"]']]);
    const { dm } = makeDesk({ stored });
    await dm.init();

    const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
    const card = load('phone-markets.ts', { document, require: name => imports[name] });

    // Mirror main.ts's marketsChanged + readMarketsWatchlist behavior.
    let marketsWatchlist = {};
    let changedCalls = [];
    const readWatchlist = async () => {
      const answer = await dm.source.quotes();
      marketsWatchlist = { answer };
      phone.showQuotes(marketsWatchlist);
      return marketsWatchlist;
    };
    const phone = card.createPhoneMarkets({
      offered: () => true,
      source: () => dm.source,
      readWatchlist,
      changed(nextSettings) {
        changedCalls.push(nextSettings);
        const switched = !nextSettings || marketsWatchlist.answer?.provider !== nextSettings.provider;
        if (switched) void readWatchlist();
      },
      keySaved: dm.keySaved,
      saveKey: dm.saveKey,
      creditsToday: dm.creditsToday,
    }, document);

    // 1. The module page shares the glasses' read (Settings does not load the watchlist). The row shows the stale key error.
    phone.render(true, true);
    await settle();
    await readWatchlist();
    // The missing key is named above the list (a link to Settings) and on every unpriced row (never blank).
    assert.match(document.getElementById('markets-key-needed').textContent, /Add your FMP key in Settings/);
    assert.equal(document.getElementById('markets-key-needed').hidden, false);
    assert.match(document.getElementById('markets-list').textContent, /\?NWTQ.*Add your FMP key in Settings/);

    // 2. Save FMP key -> changed(undefined) triggers fresh readWatchlist; stale fmp-key-required row is replaced with real price!
    const fmpInput = document.getElementById('markets-fmp-key');
    fmpInput.value = FMP_KEY;
    fmpInput.closest('form').dispatchEvent(new document.defaultView.Event('submit'));
    await settle();
    assert.equal(changedCalls.at(-1), undefined, 'key save notifies changed(undefined) so stale key-error rows are never kept');
    assert.doesNotMatch(document.getElementById('markets-list').textContent, /Add your FMP key/);
    assert.match(document.getElementById('markets-list').textContent, /120\.50/);
    assert.equal(document.getElementById('markets-key-needed').hidden, true);
  });
});

test('glasses picture licence line applies to combined Twelve Data + FMP source', () => {
  assert.equal(share.sharePictureNote('markets', 'twelve-fmp'), 'shotMarketsLicence');
  assert.equal(share.sharePictureNote('markets', 'demo'), null);
});

test('nine languages: combined labels, attribution, picker rows and company pages fit glasses at every font setting', () => {
  const mods = loadCompanyModules();
  const keys = ['marketsCombinedChoice', 'marketsCombinedNote', 'marketsCombinedDelay', 'marketsCombinedListDelay', 'marketsTwelvePlan', 'marketsNoKeyTag'];
  const allFonts = ['galmuri14', 'helvetica17', 'cronyx17', 'sony', 'ms20', 'roboto19', 'ark16', 'galmuri11', 'helvetica14', 'blex19',
    'ttyp0', 'fixed7x14', 'departure', 'fixed6x13', 'terminus', 'gohu', 'scientifica'];
  const prevDayQuote = {
    symbol: 'NWTQ', name: 'Northwind Devices', last: 122.4, change: 4.4, changePct: 3.73, currency: 'USD',
    previousClose: 118, open: 119.5, high: 123.1, low: 119.1, volume: 5_120_000, yearLow: 82, yearHigh: 134,
    time: new Date(NOW - 86_400_000).toISOString(), asOf: new Date(NOW).toISOString(), provider: 'twelve-data',
  };
  const mixedDetail = {
    ok: true, provider: 'twelve-fmp', source: 'Twelve Data, FMP', delayNote: imports['./markets-combined'].COMBINED_DELAY,
    asOf: new Date(NOW).toISOString(), symbol: 'NWTQ', quote: prevDayQuote,
  };
  const companyView = fmp.buildFmpCompanyView({
    symbol: 'NWTQ', now: NOW, quote: FMP_QUOTES.NWTQ, profile: FMP_PROFILE[0],
    annualIncome: FMP_ANNUAL, quarterIncome: FMP_QUARTER, balanceSheet: FMP_BALANCE,
    estimates: FMP_ESTIMATES, earnings: FMP_EARNINGS, segments: FMP_SEGMENTS,
  });
  companyView.source = 'Twelve Data, FMP';
  companyView.delayNote = imports['./markets-combined'].COMBINED_DELAY;
  const tdSeries = twelve.normalizeTwelveDataIntraday(TD_INTRADAY, 'NWTQ', NOW);

  for (const lang of LANGS) inLang(lang, () => {
    const dict = readFileSync(new URL(`../app/src/i18n/${lang}.ts`, import.meta.url), 'utf8');
    for (const key of keys) {
      assert.ok(dict.includes(`  ${key}:`), `${lang}: missing ${key}`);
      assert.ok(i18n.t(key, 'a', 'b').trim(), `${lang}: empty ${key}`);
    }
    // Row 0 head: normal, stale, multi-page.
    for (const [stale, page, pages] of [[undefined, 0, 1], [{ error: 'twelve-unavailable' }, 0, 1], [{ error: 'twelve-unavailable' }, 1, 3]]) {
      const head = markets.marketsHead({ provider: 'twelve-fmp', source: 'Twelve Data, FMP', asOf: new Date(NOW).toISOString(), stale }, page, pages, NOW);
      assert.ok(list.glassWidth(head) <= list.MENU_COUNT.width - 6, `${lang}: row 0 '${head}' ${list.glassWidth(head)} px`);
    }
    // Watchlist bottom note (with previous-day date!) and detailHint fit native row.
    const listFooter = markets.twelveDataListNote([prevDayQuote], imports['./markets-combined'].COMBINED_DELAY, 'twelve-fmp', 'Twelve Data, FMP');
    assert.ok(list.glassWidth(listFooter) < 540, `${lang}: combined list footer '${listFooter}' ${list.glassWidth(listFooter)} px`);
    const hint = markets.detailHint(mixedDetail, NOW);
    assert.ok(list.glassWidth(hint) < 538, `${lang}: combined detailHint '${hint}' ${list.glassWidth(hint)} px`);
    // Glasses picker rows with missing-key tag fit native row.
    for (const row of [`[ ] Twelve Data (${i18n.t('marketsNoKeyTag')})`, `[ ] FMP (${i18n.t('marketsNoKeyTag')})`, '[x] Twelve Data', '[x] FMP']) {
      assert.ok(list.glassWidth(row) < 540, `${lang}: picker row '${row}' ${list.glassWidth(row)} px`);
    }
    // All company + intraday pages fit EVERY font setting in all 9 languages.
    mods.i18n.setLang(lang);
    const intradayFooter = mods.markets.intradaySource(tdSeries, 'twelve-fmp');
    const mixedFooter = mods.company.companySource(companyView, 'twelve-fmp', NOW);
    const pages = mods.company.withChartFirst(mods.company.companyPages(companyView), { kind: 'intraday', series: tdSeries, footer: intradayFooter });
    for (const readerFont of allFonts) {
      for (const page of pages) {
        const footer = page.kind === 'intraday' ? page.footer : mixedFooter;
        const chosen = mods.glasses.companyPageFont(page, readerFont, footer);
        assert.ok(mods.glasses.companyPageFits(page, chosen, footer), `${lang}/${readerFont}: ${page.kind} fits in ${chosen}`);
      }
    }
  });
  mods.i18n.setLang('en');
});
