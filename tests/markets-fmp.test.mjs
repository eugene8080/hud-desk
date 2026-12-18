// Financial Modeling Prep (FMP) phone-side source tests (2026-12-10; app/src/markets-fmp.ts, app/src/markets-desk.ts,
// app/src/markets.ts, app/src/markets-company.ts, app/src/phone-markets.ts, docs/markets.md).
// Synthetic FMP /stable/ answers with invented companies, tickers and numbers only (no real market values).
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
const list = load('session-list.ts', { __APP_VERSION__: '1.0.252', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });

const axes = load('markets-chart-axes.ts', { require: name => (name === './i18n' ? i18n : undefined) });
const intraday = load('markets-intraday.ts', { require: () => axes });
const twelve = load('markets-twelve-data.ts', { require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const fmp = load('markets-fmp.ts', { require: name => (name === './markets-cache-policy.mjs' ? cachePolicy : intraday) });
const imports = { './markets-asset-class': load('markets-asset-class.ts', {}), './i18n': i18n, './markets-chart-axes': axes, './markets-twelve-data': twelve, './markets-fmp': fmp, './markets-intraday': intraday };
imports['./markets-combined'] = load('markets-combined.ts', { require: name => imports[name] });
imports['./coding-read'] = load('coding-read.ts');
imports['./markets-read'] = load('markets-read.ts', { require: name => imports[name] });
const markets = load('markets.ts', { require: name => imports[name] });
imports['./markets'] = markets;
imports['./phone-key-field'] = load('phone-key-field.ts', {});
imports['./share'] = load('share.ts', { require: name => (name === './i18n' ? i18n : {}) });
const desk = load('markets-desk.ts', { require: name => imports[name] });
const companyMod = imports['./markets-company'] = load('markets-company.ts', { require: name => imports[name] });
imports['./phone-company'] = load('phone-company.ts', { require: name => imports[name] });

const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const inLang = (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return fn(); } finally { i18n.setLang(before); } };
const inLangAsync = async (lang, fn) => { const before = i18n.getLang(); i18n.setLang(lang); try { return await fn(); } finally { i18n.setLang(before); } };
const hm = ms => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const plain = value => JSON.parse(JSON.stringify(value));

const NOW = Date.UTC(2026, 11, 10, 15, 30); // 2026-12-10 15:30 UTC (10:30 EST)

// ---- Synthetic FMP /stable/ fixture payloads (invented numbers only) ----
const QUOTE_NWTQ = {
  symbol: 'NWTQ', name: 'Northwind Devices Inc.', price: 120.5, change: 2.5, changePercentage: 2.12,
  previousClose: 118.0, open: 119.0, dayHigh: 121.4, dayLow: 118.6, volume: 4_250_000,
  yearLow: 82.0, yearHigh: 134.0, marketCap: 120_500_000_000, exchange: 'NASDAQ', timestamp: 1796916300,
};
const QUOTE_INDEX = {
  symbol: '^INX1', name: 'Broad Composite Index', price: 4210.5, change: -15.25, changePercentage: -0.36,
  previousClose: 4225.75, open: 4220.0, dayHigh: 4232.0, dayLow: 4198.0, volume: 0,
  yearLow: 3650.0, yearHigh: 4310.0, exchange: 'INDEX', timestamp: 1796916300,
};
const PROFILE_NWTQ = [{
  symbol: 'NWTQ', companyName: 'Northwind Devices Inc.', currency: 'USD', exchange: 'NASDAQ',
  marketCap: 120_500_000_000, price: 120.5, range: '82.00-134.00',
}];
const ANNUAL_INCOME = [
  { date: '2026-09-26', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'FY', revenue: 48_000_000_000, operatingIncome: 14_400_000_000, epsDiluted: 11.2, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2025-09-27', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2025', period: 'FY', revenue: 43_000_000_000, operatingIncome: 12_500_000_000, epsDiluted: 9.75, weightedAverageShsOutDil: 1_010_000_000 },
  { date: '2024-09-28', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2024', period: 'FY', revenue: 39_000_000_000, operatingIncome: 11_000_000_000, epsDiluted: 8.4, weightedAverageShsOutDil: 1_020_000_000 },
  { date: '2023-09-30', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2023', period: 'FY', revenue: 35_000_000_000, operatingIncome: 9_600_000_000, epsDiluted: 7.2, weightedAverageShsOutDil: 1_030_000_000 },
  { date: '2022-09-24', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2022', period: 'FY', revenue: 31_000_000_000, operatingIncome: 8_200_000_000, epsDiluted: 6.1, weightedAverageShsOutDil: 1_040_000_000 },
];
const QUARTER_INCOME = [
  { date: '2026-09-26', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q4', revenue: 13_000_000_000, operatingIncome: 4_000_000_000, epsDiluted: 3.1, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2026-06-27', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q3', revenue: 12_200_000_000, operatingIncome: 3_700_000_000, epsDiluted: 2.9, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2026-03-28', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q2', revenue: 11_800_000_000, operatingIncome: 3_500_000_000, epsDiluted: 2.7, weightedAverageShsOutDil: 1_000_000_000 },
  { date: '2025-12-27', symbol: 'NWTQ', reportedCurrency: 'USD', fiscalYear: '2026', period: 'Q1', revenue: 11_000_000_000, operatingIncome: 3_200_000_000, epsDiluted: 2.5, weightedAverageShsOutDil: 1_000_000_000 },
];
const BALANCE_SHEET = [{
  date: '2026-09-26', symbol: 'NWTQ', reportedCurrency: 'USD',
  cashAndCashEquivalents: 18_000_000_000, totalDebt: 10_000_000_000, netDebt: -8_000_000_000,
}];
const ANALYST_ESTIMATES = [
  { symbol: 'NWTQ', date: '2029-09-29', revenueAvg: 63_000_000_000, ebitdaAvg: 21_500_000_000, ebitAvg: 19_200_000_000, epsAvg: 15.1, numAnalystsEps: 18 },
  { symbol: 'NWTQ', date: '2028-09-30', revenueAvg: 58_000_000_000, ebitdaAvg: 19_600_000_000, ebitAvg: 17_400_000_000, epsAvg: 13.7, numAnalystsEps: 26 },
  { symbol: 'NWTQ', date: '2027-09-25', revenueAvg: 53_000_000_000, ebitdaAvg: 17_800_000_000, ebitAvg: 15_900_000_000, epsAvg: 12.4, numAnalystsEps: 32 },
  { symbol: 'NWTQ', date: '2026-09-26', revenueAvg: 47_500_000_000, ebitdaAvg: 16_000_000_000, ebitAvg: 14_200_000_000, epsAvg: 11.0, numAnalystsEps: 35 },
];
const EARNINGS = [
  { symbol: 'NWTQ', date: '2027-01-28', epsActual: null, epsEstimated: 3.25 },
  { symbol: 'NWTQ', date: '2026-10-29', epsActual: 3.15, epsEstimated: 3.05 },
  { symbol: 'NWTQ', date: '2026-07-30', epsActual: 2.95, epsEstimated: 2.88 },
  { symbol: 'NWTQ', date: '2026-04-30', epsActual: 2.68, epsEstimated: 2.75 },
  { symbol: 'NWTQ', date: '2026-01-29', epsActual: 2.55, epsEstimated: 2.48 },
  { symbol: 'NWTQ', date: '2025-10-30', epsActual: 2.62, epsEstimated: 2.55 },
  { symbol: 'NWTQ', date: '2025-07-31', epsActual: 2.45, epsEstimated: 2.40 },
  { symbol: 'NWTQ', date: '2025-05-01', epsActual: 2.38, epsEstimated: 2.35 },
  { symbol: 'NWTQ', date: '2025-01-30', epsActual: 2.30, epsEstimated: 2.25 },
];
const SEGMENTS = [
  { symbol: 'NWTQ', date: '2026-09-26', fiscalYear: 2026, period: 'FY', reportedCurrency: 'USD', data: { Hardware: 26_000_000_000, Cloud: 15_000_000_000, Optics: 7_000_000_000 } },
  { symbol: 'NWTQ', date: '2025-09-27', fiscalYear: 2025, period: 'FY', reportedCurrency: 'USD', data: { Hardware: 24_000_000_000, Cloud: 12_800_000_000, Optics: 6_200_000_000 } },
  { symbol: 'NWTQ', date: '2024-09-28', fiscalYear: 2024, period: 'FY', reportedCurrency: 'USD', data: { Hardware: 22_000_000_000, Cloud: 11_400_000_000, Optics: 5_600_000_000 } },
];
const PRICE_TARGET = [{ symbol: 'NWTQ', targetHigh: 155, targetLow: 105, targetConsensus: 138.0, targetMedian: 140.0 }];
const GRADES = [{ symbol: 'NWTQ', strongBuy: 10, buy: 14, hold: 6, sell: 2, strongSell: 0, consensus: 'Buy' }];

function makeStarterFetch(calls = []) {
  return async (url, options) => {
    assert.equal(url.origin, fmp.FMP_ORIGIN);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers, undefined, 'simple GET with no custom headers avoids CORS preflight');
    const path = url.pathname;
    const sym = url.searchParams.get('symbol') ?? url.searchParams.get('symbols');
    calls.push(`${path}?${sym}${url.searchParams.get('period') ? '&' + url.searchParams.get('period') : ''}`);
    if (path === '/stable/batch-quote') {
      const requested = sym.split(',');
      const pool = [QUOTE_NWTQ, QUOTE_INDEX];
      return Response.json(pool.filter(q => requested.includes(q.symbol)));
    }
    if (path === '/stable/quote') {
      if (sym === 'NWTQ') return Response.json([QUOTE_NWTQ]);
      if (sym === '^INX1') return Response.json([QUOTE_INDEX]);
      if (sym === '0001.XF') return Response.json({ 'Error Message': 'This symbol is not available under your current subscription.' }, { status: 402 });
      return Response.json([]);
    }
    if (path === '/stable/profile') return Response.json(sym === 'NWTQ' ? PROFILE_NWTQ : []);
    if (path === '/stable/income-statement') {
      return Response.json(url.searchParams.get('period') === 'quarter' ? QUARTER_INCOME : ANNUAL_INCOME);
    }
    if (path === '/stable/balance-sheet-statement') return Response.json(BALANCE_SHEET);
    if (path === '/stable/analyst-estimates') return Response.json(ANALYST_ESTIMATES);
    if (path === '/stable/earnings') return Response.json(EARNINGS);
    if (path === '/stable/revenue-product-segmentation') return Response.json(SEGMENTS);
    if (path === '/stable/price-target-consensus') return Response.json(PRICE_TARGET);
    if (path === '/stable/grades-consensus') return Response.json(GRADES);
    if (path === '/stable/historical-chart/5min') {
      const base = sym === '^INX1' ? 4200 : 119;
      return Response.json([
        { date: '2026-12-10 10:25:00', open: base + 1.2, high: base + 1.8, low: base + 1.0, close: base + 1.5, volume: 12000 },
        { date: '2026-12-10 10:20:00', open: base + 0.5, high: base + 1.4, low: base + 0.4, close: base + 1.2, volume: 11000 },
        { date: '2026-12-10 09:30:00', open: base, high: base + 0.8, low: base - 0.3, close: base + 0.5, volume: 22000 },
        { date: '2026-12-09 15:55:00', open: base - 1.5, high: base - 0.8, low: base - 1.6, close: base - 1.0, volume: 30000 },
      ]);
    }
    return Response.json([], { status: 404 });
  };
}

test('FMP batch quote maps all fields, fills currency from cached profile, and distinguishes plan-blocked vs unknown tickers', async () => {
  let clock = NOW;
  const calls = [];
  const reader = fmp.createFmpReader(makeStarterFetch(calls), () => clock);
  const rows = await reader.quotes(['NWTQ', '^INX1', '0001.XF', 'NOPE'], 'invented-fmp-key');
  assert.equal(rows.length, 4);
  const [eq, idx, blocked, missing] = rows;
  assert.equal(eq.last, 120.5);
  assert.equal(eq.change, 2.5);
  assert.equal(eq.changePct, 2.12);
  assert.equal(eq.previousClose, 118.0);
  assert.deepEqual([eq.open, eq.high, eq.low, eq.volume], [119.0, 121.4, 118.6, 4_250_000]);
  assert.deepEqual([eq.yearLow, eq.yearHigh, eq.marketCap], [82.0, 134.0, 120_500_000_000]);
  assert.equal(eq.currency, 'USD', 'currency filled from /stable/profile');
  assert.equal(eq.time, new Date(1796916300 * 1000).toISOString());

  assert.equal(idx.last, 4210.5);
  assert.equal(idx.changePct, -0.36);
  assert.equal(blocked.error, 'fmp-plan');
  assert.equal(missing.error, 'unknown symbol');

  // Refresh after 60 s: profile is still cached for 24 h, so /stable/profile is NOT called again.
  const callsBefore = calls.length;
  clock += 65_000;
  const refreshed = await reader.quotes(['NWTQ', '^INX1'], 'invented-fmp-key');
  assert.equal(refreshed[0].currency, 'USD');
  assert.deepEqual(calls.slice(callsBefore), ['/stable/batch-quote?NWTQ,^INX1']);
});

test('FMP falls back from 402 batch-quote to single /stable/quote on Free plan without failing the watchlist', async () => {
  const calls = [];
  const reader = fmp.createFmpReader(async url => {
    calls.push(url.pathname);
    if (url.pathname === '/stable/batch-quote') {
      return Response.json({ 'Error Message': 'Restricted Endpoint: batch-quote is not available under your current subscription.' }, { status: 402 });
    }
    if (url.pathname === '/stable/quote') {
      const sym = url.searchParams.get('symbol');
      if (sym === 'NWTQ') return Response.json([QUOTE_NWTQ]);
      return Response.json({ 'Error Message': 'Premium symbol' }, { status: 402 });
    }
    if (url.pathname === '/stable/profile') return Response.json(PROFILE_NWTQ);
    return Response.json([]);
  }, () => NOW);
  const [ok, plan] = await reader.quotes(['NWTQ', '0001.XF'], 'invented-key');
  assert.equal(ok.last, 120.5);
  assert.equal(ok.currency, 'USD');
  assert.equal(plan.error, 'fmp-plan');
  assert.equal(calls.filter(p => p === '/stable/batch-quote').length, 1);
  // Second call skips batch-quote once known blocked.
  const callsBefore = calls.length;
  await reader.quotes(['NWTQ', '0001.XF'], 'invented-key');
  assert.equal(calls.slice(callsBefore).includes('/stable/batch-quote'), false);
});

test('FMP maps a full large-cap company view, detail consensus, and fits glasses and phone in all 9 languages', async () => {
  const calls = [];
  const reader = fmp.createFmpReader(makeStarterFetch(calls), () => NOW);
  const view = await reader.company('NWTQ', 'invented-key');
  // Validate through the app's strict parser.
  const parsed = companyMod.parseCompanyView(view);
  assert.equal(parsed.symbol, 'NWTQ');
  assert.equal(parsed.source, 'FMP');
  assert.equal(parsed.currency, 'USD');
  assert.equal(parsed.units, 'millions');
  assert.equal(parsed.fiscalYearEndMonth, 9);
  assert.equal(parsed.lastFiscalYear, 2026);
  assert.equal(parsed.lastReportedPeriod, '2026-09-26');
  assert.equal(parsed.nextEarnings, '2027-01-28');
  assert.equal(parsed.valuation.price, 120.5);
  assert.equal(parsed.valuation.sharesM, 1000);
  assert.equal(parsed.valuation.marketCapM, 120500);
  assert.equal(parsed.valuation.netDebtM, -8000);
  assert.equal(parsed.valuation.tevM, 112500);
  assert.equal(parsed.forward.length, 3);
  assert.equal(parsed.forward[0].label, 'FY2027');
  assert.equal(parsed.forward[0].eps, 12.4);
  assert.equal(parsed.forward[0].analysts, 32);
  assert.ok(Math.abs(parsed.forward[0].pe - 120.5 / 12.4) < 0.001);
  assert.equal(parsed.quarters.length, 8);
  assert.equal(parsed.quarters.at(-1).actual, undefined, 'upcoming quarter has estimate only');
  assert.equal(parsed.quarters.at(-1).estimate, 3.25);
  assert.ok(Math.abs(parsed.quarters.at(-2).surprise - 0.1) < 0.001);
  assert.equal(parsed.annual.length, 8, '5 actual years + 3 estimate years');
  assert.equal(parsed.annual[0].fiscalYear, 2022);
  assert.equal(parsed.annual[4].kind, 'actual');
  assert.equal(parsed.annual[5].kind, 'estimate');
  assert.deepEqual(plain(parsed.ltm), { revenueM: 48000, ebitM: 14400, eps: 11.2 });
  assert.deepEqual(plain(parsed.segments.revenue.periods), ['FY2024', 'FY2025', 'FY2026']);
  assert.equal(parsed.segments.revenue.series.length, 3);
  assert.equal(parsed.segments.ebit, undefined, 'FMP has no segment EBIT; omitted with no placeholder');
  assert.equal(parsed.planLimited, undefined);
  // Cold company open: quote + profile + 6 fundamentals + 4 analyst endpoints (target, grades-consensus, grades, grades-historical) = 12 calls.
  assert.equal(calls.length, 12);
  assert.equal(parsed.analysts.summary.buy, 24);
  assert.equal(parsed.analysts.summary.hold, 6);
  assert.equal(parsed.analysts.summary.sell, 2);
  assert.equal(parsed.analysts.summary.total, 32);
  assert.equal(parsed.analysts.summary.targetMean, 138.0);
  assert.equal(parsed.analysts.summary.targetMedian, 140.0);
  assert.equal(parsed.analysts.summary.targetHigh, 155);
  assert.equal(parsed.analysts.summary.targetLow, 105);
  assert.ok(Math.abs(parsed.analysts.summary.upsidePct - ((138.0 - 120.5) / 120.5) * 100) < 0.01);
  assert.equal(parsed.analysts.brokers, undefined, 'no /stable/grades rows means no brokers and no last page');

  // Price & consensus detail reuses cached quote/profile/statements/estimates/earnings/target/grades -> 0 extra calls!
  const beforeDetail = calls.length;
  const detail = await reader.detail('NWTQ', 'invented-key');
  assert.equal(calls.length - beforeDetail, 0);
  assert.equal(detail.estimates.years.length, 2);
  assert.equal(detail.estimates.years[0].label, 'FY1');
  assert.equal(detail.estimates.years[0].period, '2027-09');
  assert.equal(detail.estimates.targetPrice, 138.0);
  assert.deepEqual(plain(detail.estimates.ratings), { buy: 24, hold: 6, sell: 2, average: (5 * 10 + 4 * 14 + 3 * 6 + 2 * 2) / 32 });
  assert.equal(detail.estimates.nextEarnings, '2027-01-28');

  // Verify glasses company pages fit in all 9 languages and phone panel renders with Source: FMP.
  const mods = loadCompanyModules();
  const { document } = parseHTML('<!doctype html><html><body></body></html>');
  for (const lang of LANGS) {
    mods.i18n.setLang(lang);
    const pages = mods.company.companyPages(parsed);
    assert.equal(pages.length, 7, 'overview, quarters, years, eps, ebit, revenue segments, ANR (no segment EBIT, no brokers)');
    const footer = mods.company.companySource(parsed, 'fmp', NOW);
    assert.ok(footer.includes('FMP'), `${lang}: footer names FMP`);
    assert.ok(footer.includes(mods.i18n.t('marketsFmpDelay')), `${lang}: footer names delay`);
    for (const page of pages) {
      const font = mods.glasses.companyPageFont(page, 'ttyp0', footer);
      assert.ok(mods.glasses.companyPageFits(page, font, footer), `${lang}: ${page.kind} fits in ${font}`);
    }
    const panel = mods.phoneCompany.renderCompanyPanel(document, parsed, 'fmp', 320, NOW);
    assert.ok(panel.textContent.includes('FMP'));
  }
  mods.i18n.setLang('en');
});

test('FMP free-plan refusal shows Not in your FMP plan for refused sections while rendering the rest', async () => {
  const reader = fmp.createFmpReader(async url => {
    const p = url.pathname;
    if (p === '/stable/quote') return Response.json([QUOTE_NWTQ]);
    if (p === '/stable/profile') return Response.json(PROFILE_NWTQ);
    if (p === '/stable/income-statement' && url.searchParams.get('period') === 'annual') return Response.json(ANNUAL_INCOME);
    if (p === '/stable/balance-sheet-statement' && url.searchParams.get('period') === 'annual') return Response.json(BALANCE_SHEET);
    // Free plan refuses quarterly statements, estimates, earnings surprises, segments and intraday with HTTP 402/403.
    return Response.json({ 'Error Message': 'Special Endpoint: not available under your current subscription.' }, { status: p === '/stable/earnings' ? 403 : 402 });
  }, () => NOW);

  const view = await reader.company('NWTQ', 'invented-key');
  assert.equal(view.valuation.price, 120.5);
  assert.equal(view.valuation.netDebtM, -8000, 'annual balance sheet fallback populates net debt');
  assert.equal(view.annual.length, 5, '5 reported annual years still render');
  assert.deepEqual(plain(view.planLimited), ['ltm', 'forward', 'quarters', 'segments']);
  await assert.rejects(reader.intraday('NWTQ', 'invented-key'), /fmp-plan/);

  inLang('en', () => {
    const pages = companyMod.companyPages(view);
    assert.equal(pages[0].kind, 'overview');
    const overviewFacts = pages[0].facts.join(' · ');
    assert.match(overviewFacts, /Not in your FMP plan/);
    assert.match(overviewFacts, /Quarterly EPS/);
    assert.doesNotMatch(overviewFacts, /EBIT by segment/, 'no placeholder for data FMP does not offer');
    // Phone panel shows the plan note and still renders Valuation + Fiscal years.
    const { document } = parseHTML('<!doctype html><html><body></body></html>');
    const panel = imports['./phone-company'].renderCompanyPanel(document, view, 'fmp', 320, NOW, { intradayError: 'fmp-plan' });
    assert.match(panel.textContent, /Not in your FMP plan/);
    assert.match(panel.textContent, /Intraday unavailable: Not in your FMP plan/);
    assert.match(panel.textContent, /Valuation/);
    assert.match(panel.textContent, /Fiscal years/);
  });
});

test('FMP indices (^GSPC / ^INX1) open quote and intraday only, with exchange timezone and 120-point thinning', async () => {
  const calls = [];
  // Build 180 5-min bars in a single session to test thinning to 120.
  const manyBars = [];
  for (let i = 0; i < 180; i++) {
    const minutes = i * 5;
    const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    manyBars.push({ date: `2026-12-10 ${hh}:${mm}:00`, open: 4200 + i * 0.1, high: 4201 + i * 0.1, low: 4199 + i * 0.1, close: 4200.5 + i * 0.1, volume: 100 });
  }
  const reader = fmp.createFmpReader(async url => {
    calls.push(url.pathname);
    if (url.pathname === '/stable/quote') return Response.json([QUOTE_INDEX]);
    if (url.pathname === '/stable/historical-chart/5min') return Response.json(manyBars);
    throw new Error(`Unexpected endpoint for index: ${url.pathname}`);
  }, () => Date.UTC(2026, 11, 10, 20, 10)); // 15:10 EST

  assert.equal(companyMod.companyCandidate('^GSPC'), false);
  assert.equal(companyMod.companyCandidate('^IXIC'), false);
  assert.equal(companyMod.companyCandidate('^DJI'), false);
  assert.equal(companyMod.companyCandidate('AAPL'), true);
  assert.equal(companyMod.companyCandidate('0700.HK'), true);

  const detail = await reader.detail('^INX1', 'invented-key');
  assert.equal(detail.quote.last, 4210.5);
  assert.equal(detail.estimates, undefined, 'indices never fetch consensus');
  const series = await reader.intraday('^INX1', 'invented-key');
  assert.equal(series.session, '2026-12-10');
  assert.equal(series.source, 'FMP');
  assert.equal(series.previousClose, 4225.75);
  assert.equal(series.points.length, 120, 'thinned to MAX_INTRADAY_POINTS');
  assert.deepEqual(calls, ['/stable/quote', '/stable/historical-chart/5min']);
});

test('FMP daily limit (3 PM EST / 20:00 UTC reset), per-minute 429, and call counter across UTC midnight and reload', async () => {
  const stored = new Map();
  const storage = { load: async () => stored.get('rate') ?? '', save: async v => { stored.set('rate', v); } };
  let clock = Date.UTC(2026, 11, 10, 15, 0); // 15:00 UTC -> next 20:00 UTC is 2026-12-10T20:00:00Z
  let mode = 'ok';
  const secret = 'invented-secret-fmp-key-999';
  const reader = fmp.createFmpReader(async url => {
    if (mode === 'ok') {
      if (url.pathname === '/stable/quote') return Response.json([QUOTE_NWTQ]);
      if (url.pathname === '/stable/profile') return Response.json(PROFILE_NWTQ);
    }
    if (mode === 'minute') {
      return Response.json({ 'Error Message': `Rate limit exceeded per minute (${secret})` }, { status: 429, headers: { 'Retry-After': '45' } });
    }
    return Response.json({ 'Error Message': `Limit Reach . Please upgrade your plan (${secret})` }, { status: 429 });
  }, () => clock, storage);

  await reader.quotes(['NWTQ'], secret);
  assert.equal(reader.callsToday(), 2, '1 quote + 1 profile');

  // Reload preserves call count before any fetch.
  const reloaded = fmp.createFmpReader(async () => Response.json([]), () => clock, storage);
  await reloaded.load();
  assert.equal(reloaded.callsToday(), 2);

  // Per-minute 429: retrySeconds <= 90 s, key never surfaced.
  clock += 65_000;
  mode = 'minute';
  const [minLimited] = await reader.quotes(['NWTQ'], secret);
  assert.equal(minLimited.cached, true);
  assert.equal(minLimited.last, 120.5);
  assert.equal(minLimited.retrySeconds, 45, 'uses Retry-After for per-minute 429');
  assert.ok(!JSON.stringify(minLimited).includes(secret));
  assert.equal(reader.callsToday(), 3);

  // Daily 429 after cooldown expires: sets dailyLimitReset to 20:00 UTC (3 PM EST).
  clock += 65_000;
  mode = 'daily';
  const [dailyLimited] = await reader.quotes(['NWTQ'], secret);
  assert.equal(dailyLimited.cached, true);
  assert.equal(dailyLimited.dailyLimitReset, '2026-12-10T20:00:00.000Z');
  assert.ok(!JSON.stringify(dailyLimited).includes(secret));
  assert.ok(!JSON.stringify([...stored]).includes(secret), 'key never persisted in rate storage');
  assert.equal(reader.callsToday(), 4);

  // Intraday while daily-limited throws fmp-daily:<iso> without burning another call or leaking key.
  await assert.rejects(reader.intraday('NWTQ', secret), err =>
    err.message === 'fmp-daily:2026-12-10T20:00:00.000Z' && !err.message.includes(secret));
  assert.equal(reader.callsToday(), 4);

  // Cross UTC midnight: callsToday drops to 0 and dailyReset has passed.
  clock = Date.UTC(2026, 11, 11, 0, 5);
  assert.equal(reader.callsToday(), 0);
  mode = 'ok';
  await reader.quotes(['NWTQ'], secret);
  assert.equal(reader.callsToday(), 1, 'profile still cached (< 24 h), only quote fetched');
});

test('FMP bare 429 (no message or generic text) is treated as per-minute limit, not daily lockout', async () => {
  // Direct classification checks.
  assert.deepEqual(plain(fmp.classifyFmpError(429, null)), { kind: 'limit' });
  assert.deepEqual(plain(fmp.classifyFmpError(429, '')), { kind: 'limit' });
  assert.deepEqual(plain(fmp.classifyFmpError(429, {})), { kind: 'limit' });
  assert.deepEqual(plain(fmp.classifyFmpError(429, { 'Error Message': 'Too many requests' })), { kind: 'limit' });
  assert.deepEqual(plain(fmp.classifyFmpError(429, { 'Error Message': 'Limit Reach . Please upgrade your plan.' })), { kind: 'daily' });
  assert.deepEqual(plain(fmp.classifyFmpError(429, { 'Error Message': 'Daily 250 call quota exceeded' })), { kind: 'daily' });

  let clock = Date.UTC(2026, 11, 10, 15, 0);
  let reply = () => new Response('', { status: 429 });
  const reader = fmp.createFmpReader(async () => reply(), () => clock);

  // Bare 429 with no Retry-After -> 1-minute cooldown, no dailyLimitReset.
  const [bare] = await reader.quotes(['NWTQ'], 'invented-key');
  assert.equal(bare.dailyLimitReset, undefined);
  assert.equal(bare.retrySeconds, 60);

  // After 1 minute, bare 429 with Retry-After: 25 -> 25 s cooldown, no dailyLimitReset.
  clock += 61_000;
  reply = () => new Response('', { status: 429, headers: { 'Retry-After': '25' } });
  const [withHeader] = await reader.quotes(['NWTQ'], 'invented-key');
  assert.equal(withHeader.dailyLimitReset, undefined);
  assert.equal(withHeader.retrySeconds, 25);

  // After 25 s, a generic 429 message naming neither day nor 'Limit Reach' -> 1-minute cooldown, no daily lockout.
  clock += 26_000;
  reply = () => Response.json({ 'Error Message': 'Too many requests' }, { status: 429 });
  const [generic] = await reader.quotes(['NWTQ'], 'invented-key');
  assert.equal(generic.dailyLimitReset, undefined);
  assert.equal(generic.retrySeconds, 60);
});

test('FMP limit, plan and attribution strings exist and fit glasses rows in all nine languages', () => {
  const dailyIso = '2026-12-10T20:00:00.000Z';
  const localReset = hm(Date.parse(dailyIso));
  const detail = {
    ok: true, provider: 'fmp', source: 'FMP', delayNote: fmp.FMP_DELAY, asOf: new Date(NOW).toISOString(),
    symbol: 'NWTQ', quote: { symbol: 'NWTQ', name: 'Northwind', last: 120.5, currency: 'USD', previousClose: 118, open: 119, high: 121, low: 118.5, volume: 4_250_000, yearLow: 82, yearHigh: 134, time: new Date(NOW).toISOString(), asOf: new Date(NOW).toISOString() },
    planLimited: true,
  };
  const keys = [
    'marketsFmpChoice', 'marketsFmpApiKey', 'marketsFmpGetKey', 'marketsFmpLimits', 'marketsFmpSymbols',
    'marketsFmpKeyRequired', 'marketsFmpKeyAccess', 'marketsFmpPlan', 'marketsFmpUnavailable', 'marketsFmpDelay',
    'marketsFmpLimit', 'marketsFmpLimitMin', 'marketsFmpDaily', 'marketsFmpDailyRow', 'marketsFmpCallsToday',
    'marketsFmpIntradayLimit', 'marketsFmpTerms', 'marketsFmpTermsLink', 'marketsCoAnnual', 'marketsCoSegments',
  ];
  for (const lang of LANGS) inLang(lang, () => {
    const dict = readFileSync(new URL(`../app/src/i18n/${lang}.ts`, import.meta.url), 'utf8');
    for (const key of keys) {
      assert.ok(dict.includes(`  ${key}:`), `${lang}: missing ${key}`);
      assert.ok(i18n.t(key, 45).trim(), `${lang}: empty ${key}`);
    }
    const planRow = markets.marketColumns({ symbol: '0001.XF', error: 'fmp-plan' }, '?', false, 'fmp');
    assert.ok(planRow.title.includes(i18n.t('marketsFmpPlan')));
    assert.ok(list.glassWidth(list.menuNativeText([planRow])) < 540, `${lang}: plan row fits`);
    const dailyRow = markets.marketColumns({ symbol: 'NWTQ', dailyLimitReset: dailyIso, cached: true, last: 120.5 }, '?', false, 'fmp');
    const rendered = list.menuNativeText([dailyRow]);
    assert.ok(rendered.includes('NWTQ') && rendered.includes(localReset));
    assert.ok(list.glassWidth(rendered + dailyRow.right) < 540, `${lang}: daily row fits`);
    assert.equal(markets.marketsErrorText(`fmp-daily:${dailyIso}`), i18n.t('marketsFmpDaily', localReset));
    assert.ok(list.glassWidth(i18n.t('marketsFmpDaily', localReset)) <= 548, `${lang}: daily banner fits`);
    const lines = markets.detailLines(detail, NOW);
    assert.ok(lines.some(l => l.includes(i18n.t('marketsFmpPlan'))), `${lang}: detail notes plan-limited consensus`);
    assert.ok(lines.some(l => l.includes('FMP') && l.includes(i18n.t('marketsFmpDelay'))), `${lang}: source line`);
    assert.ok(list.glassWidth(markets.detailHint(detail, NOW)) < 538, `${lang}: detailHint fits`);
    const listFooter = markets.twelveDataListNote([detail.quote], fmp.FMP_DELAY, 'fmp');
    assert.ok(listFooter.includes(i18n.t('marketsFmpDelay')));
    assert.ok(list.glassWidth(listFooter) < 540, `${lang}: list footer fits`);
  });
});

test('source switching shares ONE phone watchlist across phone radios while keeping Bloomberg separate; Settings card wires FMP controls', async () => {
  await inLangAsync('en', async () => {
    const stored = new Map();
    const storage = { get: async name => stored.get(name) ?? '', set: async (name, value) => { stored.set(name, value); } };
    let remote = ['NWTQ US Equity'];
    const bridge = {
      settings: async () => ({ provider: 'bloomberg', watchlist: remote, watchlists: { bloomberg: remote }, max: 30,
        providers: [{ id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' }] }),
      saveSettings: async change => { remote = change.watchlist; return bridge.settings(); },
    };
    const fmpKey = 'invented-fmp-key-secret';
    const twelveKey = 'invented-td-key-secret';
    const fakeFetch = makeStarterFetch();
    const dm = desk.createDeskMarkets(storage, bridge, () => true, fakeFetch, () => NOW);
    await dm.init();

    // Configure Twelve Data key & watchlist.
    await dm.saveKey(twelveKey, 'twelve-data');
    await dm.source.saveSettings({ provider: 'twelve-data', watchlist: ['FNDX'] });

    // Save FMP key, switch to FMP, and set the unified phone watchlist (including international & index).
    await dm.saveKey(fmpKey, 'fmp');
    const fmpSettings = await dm.source.saveSettings({ provider: 'fmp', watchlist: [' nwtq ', '0001.hk', '^gspc'] });
    assert.deepEqual(plain(fmpSettings.watchlist), ['NWTQ', '0001.HK', '^GSPC']);
    await assert.rejects(dm.source.saveSettings({ watchlist: ['BAD TICKER'] }), /bad symbol/);
    assert.equal(dm.keySaved('fmp'), true);
    assert.equal(dm.keySaved('twelve-data'), true);

    // All three phone radios share ONE watchlist; Bloomberg keeps its own separate watchlist.
    await dm.source.saveSettings({ provider: 'twelve-data' });
    assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ', '0001.HK', '^GSPC']);
    await dm.source.saveSettings({ provider: 'twelve-fmp' });
    assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ', '0001.HK', '^GSPC']);
    await dm.source.saveSettings({ provider: 'bloomberg' });
    assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ US Equity']);
    await dm.source.saveSettings({ provider: 'fmp' });
    assert.deepEqual(plain((await dm.source.settings()).watchlist), ['NWTQ', '0001.HK', '^GSPC']);

    // Render Settings > Markets card with FMP selected.
    const { document } = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'));
    const card = load('phone-markets.ts', { document, require: name => imports[name] });
    const phone = card.createPhoneMarkets({
      offered: () => true, source: () => dm.source, changed() {},
      keySaved: dm.keySaved, saveKey: dm.saveKey, creditsToday: dm.creditsToday, enterDemo: async () => {},
    }, document);
    phone.render(true, true);
    await settle();

    const radios = [...document.querySelectorAll('#markets-providers input[type="radio"]')];
    assert.deepEqual(radios.map(i => i.value), ['twelve-fmp', 'fmp', 'twelve-data', 'bloomberg']);
    assert.equal(radios.find(i => i.value === 'fmp').checked, true);
    assert.equal(document.querySelector('#markets-providers input[type="checkbox"]'), null);
    assert.equal(document.getElementById('markets-key'), null, 'Twelve Data key stays hidden while FMP is selected');
    const links = [...document.querySelectorAll('#markets-settings-card button[data-external-url]')];
    const signup = links.find(a => a.textContent === 'Get a free key');
    assert.equal(signup.dataset.externalUrl, fmp.FMP_SIGNUP_URL, 'uses single exported FMP_SIGNUP_URL constant');
    // Sign-up paths that keep the affiliate credit (2026-12-18): the in-place button above is unchanged; the hint, the
    // Chrome row with its short address, and the support line sit under it; Copy puts the short address on the clipboard.
    const fmpForm = document.getElementById('markets-fmp-form');
    assert.equal(fmpForm.querySelector('.key-signup-hint').textContent,
      "Sign up with email and password here; Google sign-in doesn't work inside the Even app.");
    assert.equal(fmpForm.querySelector('.key-other-browser .note').textContent, 'Prefer Chrome or Google sign-in?');
    assert.equal(fmpForm.querySelector('.key-short-url').textContent, fmp.FMP_SHORT_URL);
    assert.equal(fmp.FMP_SHORT_URL, 'https://eugene8080.github.io/hud-desk/fmp');
    assert.equal(fmpForm.querySelector('.key-support-note').hidden, false);
    assert.equal(fmpForm.querySelector('.key-support-note').textContent, 'Please support HUD Desk by using this link.');
    assert.equal(fmpForm.querySelectorAll('button[data-external-url]').length, 1, 'the only link button stays the in-place sign-up');
    const copied = [];
    // linkedom has no clipboard, so Copy takes its fallback: a hidden text box and the copy command (share.ts copyText).
    const makeElement = document.createElement.bind(document);
    document.createElement = tag => { const element = makeElement(tag); if (tag === 'textarea') element.select = () => {}; return element; };
    document.execCommand = command => { if (command === 'copy') copied.push(document.body.querySelector('textarea[aria-hidden]').value); return true; };
    const copyLink = fmpForm.querySelector('.key-copy-link');
    assert.equal(copyLink.textContent, 'Copy link');
    copyLink.dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    assert.deepEqual(copied, [fmp.FMP_SHORT_URL]);
    assert.match(fmpForm.querySelector('.key-copy-status').textContent, /^Copied/);
    assert.match(document.getElementById('markets-card').textContent, /AAPL, 0700\.HK or \^GSPC/);
    assert.equal(document.getElementById('markets-fmp-credits'), null);
    assert.doesNotMatch(document.getElementById('markets-settings-card').textContent, /calls today|250 calls/);
    assert.ok(!document.body.textContent.includes(fmpKey), 'key never shown in DOM');
    const sourceLink = document.querySelector('#markets-source button[data-external-url]');
    assert.equal(sourceLink.dataset.externalUrl, fmp.FMP_HOME_URL);
    assert.match(sourceLink.parentElement.textContent, /^Source: FMP.*delay depends on your FMP plan/);

    // Remove key clears FMP key but keeps Twelve Data key.
    const remove = [...document.querySelectorAll('#markets-fmp-form button')].find(b => b.textContent === 'Remove key');
    remove.dispatchEvent(new document.defaultView.Event('click'));
    await settle();
    assert.equal(dm.keySaved('fmp'), false);
    assert.equal(dm.keySaved('twelve-data'), true);
    assert.ok(!JSON.stringify([...stored]).includes(fmpKey));
  });
});

test('FMP keeps the reporting currency as given without converting when quote and reporting currencies differ', () => {
  const view = fmp.buildFmpCompanyView({
    symbol: '0001.HK', now: NOW,
    quote: { symbol: '0001.HK', name: 'Harbor Holdings', last: 320, currency: 'HKD', marketCap: 320_000_000_000 },
    profile: { symbol: '0001.HK', companyName: 'Harbor Holdings', currency: 'HKD', exchange: 'HKSE', asOf: NOW },
    annualIncome: [{ date: '2025-12-31', symbol: '0001.HK', reportedCurrency: 'CNY', fiscalYear: '2025', revenue: 60_000_000_000, operatingIncome: 18_000_000_000, epsDiluted: 15.0, weightedAverageShsOutDil: 1_000_000_000 }],
    balanceSheet: [{ date: '2025-12-31', symbol: '0001.HK', reportedCurrency: 'CNY', netDebt: -12_000_000_000 }],
    estimates: [{ symbol: '0001.HK', date: '2026-12-31', revenueAvg: 66_000_000_000, ebitAvg: 20_000_000_000, epsAvg: 16.5, numAnalystsEps: 20 }],
  });
  assert.equal(view.currency, 'CNY');
  assert.equal(view.valuation.netDebtM, -12000);
  assert.equal(view.valuation.price, undefined, 'HKD price not mixed into CNY valuation');
  assert.equal(view.valuation.tevM, undefined, 'HKD market cap not added to CNY net debt');
  assert.equal(view.forward[0].eps, 16.5);
  assert.equal(view.forward[0].pe, undefined, 'HKD price not divided by CNY EPS');
});

test('FMP company handles 402 on /stable/grades and /stable/grades-historical quietly and parses paid responses', async () => {
  // 1. Free/Starter plan where /stable/grades and /stable/grades-historical return 402: ANR left column only, no chart, no broker page.
  const calls402 = [];
  const fetch402 = async (url, options) => {
    if (url.pathname === '/stable/grades' || url.pathname === '/stable/grades-historical') {
      calls402.push(url.pathname);
      return Response.json({ 'Error Message': 'Restricted Endpoint: not available under your current subscription.' }, { status: 402 });
    }
    return makeStarterFetch(calls402)(url, options);
  };
  const rFree = fmp.createFmpReader(fetch402, () => NOW);
  const freeView = companyMod.parseCompanyView(await rFree.company('NWTQ', 'invented-key'));
  assert.equal(freeView.planLimited, undefined, '402 on /stable/grades and /stable/grades-historical stays quiet');
  assert.equal(freeView.analysts.summary.buy, 24);
  assert.equal(freeView.analysts.summary.targetMean, 138.0);
  assert.equal(freeView.analysts.brokers, undefined);
  assert.equal(freeView.analysts.historyMonthly, undefined);
  const freePages = companyMod.companyPages(freeView);
  assert.ok(!freePages.some(p => p.kind === 'analysts'), 'without broker rows, no Analysts broker page');
  const anrPage = freePages.find(p => p.kind === 'anr');
  assert.ok(anrPage && !anrPage.history && !anrPage.historyMonthly, 'ANR page shows left column without chart');

  // Reopen on same UTC day costs 0 calls (cached 402 is respected).
  const beforeReopen = calls402.length;
  await rFree.company('NWTQ', 'invented-key');
  assert.equal(calls402.length, beforeReopen, '0 FMP calls on same-day reopen even with 402 /stable/grades');

  // 2. Paid plan where /stable/grades and /stable/grades-historical answer: bars and brokers parsed.
  const fetchPaid = async (url, options) => {
    if (url.pathname === '/stable/grades') {
      return Response.json([
        { symbol: 'NWTQ', date: '2026-12-01', gradingCompany: 'Harborview Research', previousGrade: 'Hold', newGrade: 'Neutral', action: 'maintain' },
        { symbol: 'NWTQ', date: '2026-12-08', gradingCompany: 'Northstar Securities', previousGrade: 'Hold', newGrade: 'Overweight', action: 'upgrade', priceTarget: 152 },
      ]);
    }
    if (url.pathname === '/stable/grades-historical') {
      return Response.json([
        { symbol: 'NWTQ', date: '2026-11-01', analystRatingsStrongBuy: 9, analystRatingsBuy: 12, analystRatingsHold: 7, analystRatingsSell: 2, analystRatingsStrongSell: 0 },
        { symbol: 'NWTQ', date: '2026-12-01', analystRatingsStrongBuy: 10, analystRatingsBuy: 14, analystRatingsHold: 6, analystRatingsSell: 2, analystRatingsStrongSell: 0 },
      ]);
    }
    return makeStarterFetch()(url, options);
  };
  const rPaid = fmp.createFmpReader(fetchPaid, () => NOW);
  const paidView = companyMod.parseCompanyView(await rPaid.company('NWTQ', 'invented-key'));
  assert.equal(paidView.analysts.brokers.length, 2);
  assert.equal(paidView.analysts.brokers[0].firm, 'Northstar Securities', 'newest first');
  assert.equal(paidView.analysts.brokers[0].bucket, 'buy');
  assert.equal(paidView.analysts.brokers[0].rating, 'Overweight');
  assert.equal(paidView.analysts.brokers[0].action, 'Upgrade');
  assert.equal(paidView.analysts.brokers[0].target, 152);
  assert.equal(paidView.analysts.historyMonthly.length, 2, 'historical Buy/Hold/Sell bars parsed');
  assert.equal(paidView.analysts.historyMonthly[0].target, undefined, 'FMP has no target-line history');
  const paidPages = companyMod.companyPages(paidView);
  assert.equal(paidPages.at(-2).kind, 'anr', 'ANR is second-to-last page');
  assert.equal(paidPages.at(-1).kind, 'analysts', 'per-broker list is the last page');
});
