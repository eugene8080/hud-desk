import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createMarkets } from '../bridge/markets.mjs';
import { createYahooProvider, yahooSymbol } from '../bridge/markets-yahoo.mjs';

const NOW = Date.parse('2026-09-08T14:35:00Z');
const AS_OF = new Date(NOW).toISOString();
const secs = iso => Date.parse(iso) / 1000;
const raw = value => ({ raw: value });
const equity = { symbol: 'NWTQ', quoteType: 'EQUITY', shortName: 'Northwind Test Equity', currency: 'USD',
  regularMarketPrice: 40, regularMarketChange: 2, regularMarketChangePercent: 5, regularMarketPreviousClose: 38,
  regularMarketOpen: 37, regularMarketDayHigh: 41, regularMarketDayLow: 36, regularMarketVolume: 10_000,
  fiftyTwoWeekLow: 22, fiftyTwoWeekHigh: 45, marketCap: 320e6, regularMarketTime: NOW / 1000 };
const index = { symbol: '^NWTQ', quoteType: 'INDEX', currency: 'USD', regularMarketPrice: 50 };
const modules = {
  financialData: { financialCurrency: 'USD', totalDebt: raw(70e6), totalCash: raw(20e6), totalRevenue: raw(58e6),
    recommendationMean: raw(1.5), targetMeanPrice: raw(52) },
  defaultKeyStatistics: { sharesOutstanding: raw(8e6), enterpriseValue: raw(390e6),
    lastFiscalYearEnd: raw(secs('2026-03-31')), mostRecentQuarter: raw(secs('2026-06-30')), trailingEps: raw(2.5) },
  earningsTrend: { trend: [
    { period: '+1q', earningsEstimate: { avg: raw(950) } },
    { period: '+0y', endDate: '2027-03-31', earningsEstimate: { avg: raw(4), numberOfAnalysts: raw(8) },
      revenueEstimate: { avg: raw(68e6), numberOfAnalysts: raw(7) } },
    { period: '+1y', endDate: '2028-03-31', earningsEstimate: { avg: raw(5), numberOfAnalysts: raw(6) },
      revenueEstimate: { avg: raw(82e6), numberOfAnalysts: raw(5) } },
  ] },
  earningsHistory: { history: [{ quarter: raw(secs('2026-06-30')), epsActual: raw(2), epsEstimate: raw(1.5) },
    { quarter: raw(secs('2026-03-31')), epsActual: raw(1), epsEstimate: raw(1.25) }] },
  recommendationTrend: { trend: [{ period: '0m', strongBuy: 2, buy: 3, hold: 1, sell: 2, strongSell: 1 }] },
  calendarEvents: { earnings: { earningsDate: [raw(secs('2026-10-28')), raw(secs('2026-10-27'))] } },
  incomeStatementHistory: { incomeStatementHistory: [{ endDate: raw(secs('2025-03-31')), totalRevenue: raw(42e6) },
    { endDate: raw(secs('2026-03-31')), totalRevenue: raw(999e6) }] },
};
const metric = (type, value, asOfDate = '2026-03-31', currencyCode = 'USD') => ({
  meta: { type: [type] }, [type]: [{ asOfDate, currencyCode, reportedValue: raw(value) }],
});
const series = [
  metric('annualTotalRevenue', 50e6), metric('annualOperatingIncome', 9e6), metric('annualDilutedEPS', 2),
  metric('trailingOperatingIncome', 11e6, '2026-06-30'), metric('trailingDilutedEPS', 3, '2026-06-30'),
];
const answer = (root, result) => Response.json({ [root]: { result, error: null } });

function harness(overrides = {}, now = () => NOW) {
  const calls = [];
  let cookies = 0;
  const provider = createYahooProvider({ now, fetch: async (input, options) => {
    const url = new URL(input);
    const path = url.pathname;
    calls.push({ url, path, headers: options.headers });
    if (path in overrides) return overrides[path](url, options);
    if (url.hostname === 'fc.yahoo.com') return new Response(null, { status: 404, headers: { 'Set-Cookie': `A1=invented-${++cookies}; Secure` } });
    if (path === '/v1/test/getcrumb') return new Response(`fictional-${cookies}`);
    if (path === '/v7/finance/quote') return answer('quoteResponse', [equity, index].filter(row => url.searchParams.get('symbols').split(',').includes(row.symbol)));
    if (path.startsWith('/v10/')) return answer('quoteSummary', [modules]);
    if (path.startsWith('/ws/')) return answer('timeseries', series);
    throw new Error('Unexpected fake endpoint');
  } });
  return { provider, calls };
}

test('Yahoo symbols preserve exchange, FX, index and futures notation', () => {
  assert.deepEqual([' nwtq ', '0700.hk', '^gspc', '^hsi', 'eurusd=x', 'cl=f', 'brk-b', 'NWTQ US Equity', '../x', 'a,b'].map(yahooSymbol),
    ['NWTQ', '0700.HK', '^GSPC', '^HSI', 'EURUSD=X', 'CL=F', 'BRK-B', null, null, null]);
});

test('Yahoo gets one cookie and crumb, then refreshes once on 401 and reuses the new session', async () => {
  let quotes = 0;
  const { provider, calls } = harness({
    '/v7/finance/quote': (_url, options) => ++quotes === 1
      ? Response.json({ finance: { error: { code: 'Unauthorized', description: 'Invalid Crumb' } } }, { status: 401 })
      : answer('quoteResponse', [equity]),
  });
  await provider.quote(['NWTQ']);
  await provider.quote(['NWTQ']);
  assert.deepEqual(calls.map(call => call.path), ['/', '/v1/test/getcrumb', '/v7/finance/quote',
    '/', '/v1/test/getcrumb', '/v7/finance/quote', '/v7/finance/quote']);
  const quoted = calls.filter(call => call.path.includes('/quote'));
  assert.deepEqual(quoted.map(call => call.url.searchParams.get('crumb')), ['fictional-1', 'fictional-2', 'fictional-2']);
  assert.deepEqual(quoted.map(call => call.headers.cookie), ['A1=invented-1', 'A1=invented-2', 'A1=invented-2']);
});

test('Yahoo refuses after one refresh on an Invalid Crumb payload', async () => {
  const { provider, calls } = harness({
    '/v7/finance/quote': () => Response.json({ quoteResponse: { error: { description: 'Invalid Crumb' } } }),
  });
  await assert.rejects(provider.quote(['NWTQ']), { code: 'yahoo-refused', status: 502 });
  assert.equal(calls.length, 6);
});

test('Yahoo batches quotes in watchlist order and maps index quotes and unknown symbols', async () => {
  const { provider, calls } = harness();
  const batch = await provider.quote(['^NWTQ', 'FAKEX', 'NWTQ']);
  assert.deepEqual(batch, [{ symbol: '^NWTQ', asOf: AS_OF, currency: 'USD', last: 50 },
    { symbol: 'FAKEX', error: 'unknown symbol' },
    { symbol: 'NWTQ', name: equity.shortName, asOf: AS_OF, currency: 'USD', last: 40, change: 2, changePct: 5,
      time: AS_OF, previousClose: 38, open: 37, high: 41, low: 36, volume: 10_000, yearLow: 22, yearHigh: 45, marketCap: 320e6 }]);
  assert.equal(calls.at(-1).url.searchParams.get('symbols'), '^NWTQ,FAKEX,NWTQ');
  assert.deepEqual(await provider.detail('^NWTQ', batch[0]), { quote: batch[0] });
  assert.equal(calls.length, 3);
  await assert.rejects(provider.company('FAKEX', batch[1]), { code: 'unknown symbol', status: 404 });
});

test('Yahoo maps a full detail and company and shares quoteSummary across the two', async () => {
  const { provider, calls } = harness();
  const { quote, estimates } = await provider.detail('NWTQ');
  assert.deepEqual(estimates, { currency: 'USD', years: [
    { label: 'FY1', period: '2027-03', eps: 4, epsAnalysts: 8, revenue: 68e6, revenueAnalysts: 7, pe: 10 },
    { label: 'FY2', period: '2028-03', eps: 5, epsAnalysts: 6, revenue: 82e6, revenueAnalysts: 5, pe: 8 },
  ], ratings: { buy: 5, hold: 1, sell: 3, average: 4.5 }, targetPrice: 52, nextEarnings: '2026-10-27' });
  const view = await provider.company('NWTQ', quote);
  assert.deepEqual(view, {
    symbol: 'NWTQ', name: equity.shortName, source: 'Yahoo Finance', asOf: AS_OF, delayNote: 'Delays vary by exchange',
    units: 'millions', currency: 'USD', fiscalYearEndMonth: 3, lastFiscalYear: 2026, lastReportedPeriod: '2026-06-30', nextEarnings: '2026-10-27',
    valuation: { price: 40, sharesM: 8, marketCapM: 320, netDebtM: 50, tevM: 390 },
    forward: [{ label: 'FY1', period: 'FY1', eps: 4, pe: 10, analysts: 8 }, { label: 'FY2', period: 'FY2', eps: 5, pe: 8, analysts: 6 }],
    quarters: [{ label: '2026Q4', actual: 1, estimate: 1.25, surprise: -0.25 }, { label: '2027Q1', actual: 2, estimate: 1.5, surprise: 0.5 }],
    annual: [{ label: 'FY2025', fiscalYear: 2025, kind: 'actual', revenueM: 42 },
      { label: 'FY2026', fiscalYear: 2026, kind: 'actual', revenueM: 50, ebitM: 9, eps: 2 },
      { label: 'FY2027', fiscalYear: 2027, kind: 'estimate', revenueM: 68, eps: 4 },
      { label: 'FY2028', fiscalYear: 2028, kind: 'estimate', revenueM: 82, eps: 5 }],
    ltm: { revenueM: 58, ebitM: 11, eps: 3 },
  });
  assert.ok(calls.find(call => call.path.startsWith('/v10/')).url.searchParams.get('modules').includes('earningsHistory'));
  assert.equal(calls.filter(call => call.path.startsWith('/v10/')).length, 1);
  assert.equal(calls.at(-1).url.searchParams.has('crumb'), false);
  assert.equal(provider.priceCompany(view, {}).valuation.tevM, 390);
});

test('Yahoo leaves missing modules and unmatched company currencies out', async () => {
  const { provider } = harness({
    '/v10/finance/quoteSummary/NWTQ': () => answer('quoteSummary', [{}]),
    '/ws/fundamentals-timeseries/v1/finance/timeseries/NWTQ': () => answer('timeseries', [metric('annualTotalRevenue', 100e6, '2026-03-31', 'CAD')]),
  });
  const { quote, estimates } = await provider.detail('NWTQ');
  assert.equal(estimates, undefined);
  const view = await provider.company('NWTQ', quote);
  assert.deepEqual(view.valuation, { price: 40, marketCapM: 320 });
  for (const key of ['segments', 'annual', 'forward', 'ltm', 'quarters', 'nextEarnings']) assert.ok(!(key in view), key);
});

test('Yahoo chart picks the latest exchange-local session and uses the chart previous close on a one-day response', async () => {
  let chart = {
    meta: { currency: 'USD', exchangeTimezoneName: 'America/New_York', chartPreviousClose: 29 },
    timestamp: [secs('2026-09-07T19:55Z'), secs('2026-09-08T13:30Z'), secs('2026-09-08T14:30Z'), secs('2026-09-08T14:35Z')],
    indicators: { quote: [{ close: [34, 35, 38, null], open: [33, 34, 36], high: [35, 36, 40], low: [32, 33, 35] }] },
  };
  const { provider, calls } = harness({ '/v8/finance/chart/%5ENWTQ': () => answer('chart', [chart]) });
  const intraday = await provider.intraday('^NWTQ');
  assert.equal(calls[0].url.searchParams.get('interval'), '5m');
  assert.equal(calls.length, 1);
  assert.deepEqual(intraday.points.map(point => point.close), [35, 38]);
  assert.equal(intraday.session, '2026-09-08');
  assert.equal(intraday.previousClose, 34);
  assert.equal(intraday.live, true);
  chart = { ...chart, timestamp: [chart.timestamp[0]], meta: { ...chart.meta, currentTradingPeriod: { regular: { end: NOW / 1000 - 50 } } } };
  const closed = await provider.intraday('^NWTQ');
  assert.equal(closed.previousClose, 29);
  assert.equal(closed.live, false);
});

test('Yahoo 429 honours Retry-After without retrying and 404 charts say unknown symbol', async () => {
  let clock = NOW;
  const { provider, calls } = harness({
    '/v7/finance/quote': () => new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
    '/v8/finance/chart/FAKEX': () => new Response(null, { status: 404 }),
  }, () => clock);
  await assert.rejects(provider.quote(['NWTQ']), { code: 'yahoo-rate-limit', status: 429 });
  await assert.rejects(provider.quote(['NWTQ']), { code: 'yahoo-rate-limit', status: 429 });
  assert.equal(calls.length, 3);
  await assert.rejects(provider.intraday('FAKEX'), { code: 'unknown symbol', status: 404 });
  clock += 120_000;
  await assert.rejects(provider.quote(['NWTQ']), { code: 'yahoo-rate-limit', status: 429 });
  assert.equal(calls.length, 5);
});

test('bridge advertises Yahoo with no Python and waits for an explicit selection', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'markets-yahoo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bridge = createMarkets({ config: { bloomberg: { enabled: false }, yahoo: { enabled: true } }, dir, log: () => {} });
  assert.deepEqual((await bridge.capabilities()).providers, [{ id: 'yahoo', name: 'Yahoo Finance', source: 'Yahoo Finance',
    delayNote: 'Delays vary by exchange', where: 'bridge', company: true, intraday: true }]);
  const initial = await bridge.routes['GET /api/markets/settings']();
  assert.equal(initial.provider, '');
  assert.deepEqual(initial.watchlist, []);
  await assert.rejects(bridge.routes['GET /api/markets/quotes'](new URLSearchParams()), { code: 'unknown provider' });
  await assert.rejects(bridge.routes['POST /api/markets/settings'](null, { watchlist: ['NWTQ'] }), { code: 'unknown provider' });
  const selected = await bridge.routes['POST /api/markets/settings'](null, { provider: 'yahoo', watchlist: [' nwtq '] });
  assert.equal(selected.provider, 'yahoo');
  assert.deepEqual(selected.watchlist, ['NWTQ']);
  const disabled = createMarkets({ dir, log: () => {} });
  assert.equal((await disabled.routes['GET /api/markets/settings']()).watchlists.yahoo, undefined);
  await disabled.routes['POST /api/markets/settings'](null, { watchlist: ['NWTQ US Equity'] });
  const reenabled = createMarkets({ config: { yahoo: { enabled: true } }, dir, log: () => {} });
  assert.deepEqual((await reenabled.routes['GET /api/markets/settings']()).watchlists.yahoo, ['NWTQ']);
});

test('Yahoo bridge shares a watchlist quote with company and detail, and keeps stale company on failure', async () => {
  let clock = NOW, fail = false;
  const { provider, calls } = harness({
    '/v7/finance/quote': () => fail ? new Response(null, { status: 429 }) : answer('quoteResponse', [equity]),
  }, () => clock);
  const bridge = createMarkets({ config: { yahoo: { enabled: true } }, providers: [provider], now: () => clock, log: () => {} });
  const query = new URLSearchParams({ provider: 'yahoo', symbols: 'NWTQ', symbol: 'NWTQ' });
  await bridge.routes['GET /api/markets/quotes'](query);
  const fresh = await bridge.routes['GET /api/markets/company'](query);
  await bridge.routes['GET /api/markets/detail'](query);
  assert.equal(calls.filter(call => call.path === '/v7/finance/quote').length, 1);
  assert.equal(calls.filter(call => call.path.startsWith('/v10/')).length, 1);
  clock += 61_000;
  fail = true;
  const stale = await bridge.routes['GET /api/markets/company'](query);
  assert.deepEqual(stale, { ...fresh, stale: { error: 'yahoo-rate-limit' } });
  assert.equal((await bridge.routes['GET /api/markets/detail'](query)).stale.error, 'yahoo-rate-limit');
});
