// Markets (2026-12-10; bridge/markets.mjs, bridge/markets-bloomberg.mjs, docs/markets.md). Fixtures only: invented
// companies and numbers, a fake provider for the routes and a fake worker process for the Bloomberg provider's
// JSON-lines protocol (tests/fixtures/markets-fake-worker.mjs). Nothing here talks to a Bloomberg Terminal.
import assert from 'node:assert/strict';
import { spawn as nodeSpawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCompanyModules } from './markets-company-load.mjs';
import { createBridge } from '../bridge/server.mjs';
import { createMarkets, MarketsError } from '../bridge/markets.mjs';
import { CAPITAL_IQ_MOCK, createCapitalIqMockProvider } from '../bridge/markets-capital-iq-mock.mjs';
import { mapCapitalIqCompany } from '../bridge/markets-capital-iq-company.mjs';
import { anrHistoryRequest, bloombergSecurity, createBloombergProvider, estimateCurrency, fiscalCoveredCalendarYear, fiscalNtmOverlapMs,
  fiscalPeriod, mapBloombergRatingBucket, mapFiscalAnalystCounts, parseAnalystBrokers, parseAnalystSummary, parseAnrHistory,
  priceCompany, toEstimates, toQuote, tradeTime } from '../bridge/markets-bloomberg.mjs';

const FAKE_WORKER = fileURLToPath(new URL('./fixtures/markets-fake-worker.mjs', import.meta.url));
const TOKEN = 'markets-fixture';

function call(port, method, path, body, token = TOKEN, host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method,
      headers: { host, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } }, async response => {
      let raw = '';
      for await (const chunk of response) raw += chunk;
      resolve({ status: response.statusCode, data: raw ? JSON.parse(raw) : null });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

// A provider with invented data; `fail` makes the next calls throw that code; calls counts each method.
function fakeProvider(clock) {
  const state = { fail: null, calls: { quote: 0, detail: 0 } };
  const quote = (symbol, asOf) => symbol.startsWith('BAD')
    ? { symbol, error: 'unknown symbol', asOf }
    : { symbol, name: `Sample ${symbol}`, last: 10.5, change: 0.25, changePct: 2.44, currency: 'USD', time: '2026-12-09T21:00:00Z', marketCap: 5e9, asOf };
  return {
    state,
    provider: {
      id: 'sample', name: 'Sample feed', source: 'Sample', delayNote: 'Sample data, 15 minutes delayed.', where: 'bridge',
      normalize: text => typeof text === 'string' && /^[A-Za-z]{1,8}$/.test(text.trim()) ? text.trim().toUpperCase() : null,
      available: async () => true,
      async quote(symbols) {
        state.calls.quote++;
        if (state.fail) throw new MarketsError(state.fail, 503);
        const asOf = new Date(clock.now).toISOString();
        return symbols.map(symbol => quote(symbol, asOf));
      },
      async detail(symbol) {
        state.calls.detail++;
        if (state.fail) throw new MarketsError(state.fail, 503);
        return { quote: quote(symbol, new Date(clock.now).toISOString()),
          estimates: { currency: 'USD', years: [{ label: 'FY1', period: '2026-12', eps: 1.2 }, { label: 'FY2', eps: 1.4 }], targetPrice: 12 } };
      },
      close() {},
    },
  };
}

async function bridgeWith(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'markets-test-'));
  const clock = { now: Date.UTC(2026, 11, 10, 8, 0, 0) };
  const fake = fakeProvider(clock);
  if (options.company) options.company(fake, clock);
  if (options.intraday) options.intraday(fake, clock);
  const server = createBridge({ token: TOKEN, mailConfig: null, beeperConfig: {}, privateHosts: ['127.0.0.1'],
    marketsConfig: options.config ?? {}, marketsOptions: { ...(options.realProviders ? {} : { providers: [fake.provider] }),
      dir, now: () => clock.now, log: () => {} } }).listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  await once(server, 'listening');
  return { port: server.address().port, clock, fake, dir };
}

test('Capital IQ mock is off by default and accepts only an explicit true opt-in', async t => {
  for (const config of [
    { bloomberg: { enabled: false } },
    { bloomberg: { enabled: false }, capitalIqMock: { enabled: 'true' } },
    { enabled: false, bloomberg: { enabled: false }, capitalIqMock: { enabled: true } },
  ]) {
    assert.equal(createMarkets({ config }), null);
  }
  const defaultMarkets = createMarkets({ config: { enabled: true } });
  assert.deepEqual((await defaultMarkets.capabilities()).providers.map(provider => provider.id), ['bloomberg']);
  defaultMarkets.close();
  const { port } = await bridgeWith(t, { config: { bloomberg: { enabled: false } }, realProviders: true });
  assert.equal((await call(port, 'GET', '/api/capabilities')).data.markets, undefined);
  assert.equal((await call(port, 'GET', `/api/markets/quotes?provider=${CAPITAL_IQ_MOCK}`)).status, 404);
});

test('Capital IQ mock uses the normal bridge watchlist, quote detail, and chart routes', async t => {
  const { port } = await bridgeWith(t, { config: { bloomberg: { enabled: false }, capitalIqMock: { enabled: true } },
    realProviders: true });
  const caps = (await call(port, 'GET', '/api/capabilities')).data;
  assert.ok(caps.modules.includes('markets'));
  const [provider] = caps.markets.providers;
  assert.equal(provider.id, CAPITAL_IQ_MOCK);
  assert.equal(provider.name, 'Capital IQ Mock');
  assert.equal(provider.company, true);
  assert.equal(provider.intraday, true);
  const get = path => call(port, 'GET', `/api/markets/${path}`);
  const settings = (await get('settings')).data;
  assert.deepEqual(settings.watchlist, ['MOCKNW', 'MOCKFB', 'MOCKCT']);
  const mixed = await get('quotes?symbols=mockfb,missing,mocknw,mockct');
  assert.equal(mixed.status, 200);
  const { items, source, delayNote, asOf } = mixed.data;
  assert.equal(source, 'Capital IQ Mock');
  assert.match(delayNote, /Invented.*synthetic/);
  assert.deepEqual(items.map(row => [row.symbol, row.last, row.change, row.error]), [
    ['MOCKFB', 81.11, -1.49, undefined], ['MISSING', undefined, undefined, 'unknown symbol'],
    ['MOCKNW', 49.24, 1.14, undefined], ['MOCKCT', 27.35, 0, undefined],
  ]);
  const detail = await get('detail?symbol=MOCKNW');
  assert.equal(detail.status, 200);
  assert.deepEqual(detail.data.quote, items[2]);
  assert.equal(detail.data.source, source);
  assert.equal(detail.data.estimates, undefined);
  assert.equal(detail.data.quote.changePct, 1.14 / 48.1 * 100);
  const chart = await get('intraday?symbol=MOCKNW');
  assert.equal(chart.status, 200);
  const { intraday } = chart.data;
  assert.equal(intraday.source, source);
  assert.equal(intraday.asOf, asOf);
  assert.equal(intraday.asOf, '2026-01-15T21:00:00.000Z');
  assert.equal(intraday.live, false);
  assert.equal(intraday.intervalMin, 5);
  assert.equal(intraday.points.length, 79);
  assert.equal(intraday.last, detail.data.quote.last);
  assert.equal(intraday.previousClose, detail.data.quote.previousClose);
  assert.equal(intraday.open, intraday.points[0].close);
  assert.notEqual(intraday.open, intraday.previousClose);
  assert.equal(intraday.high, Math.max(...intraday.points.map(point => point.close)));
  assert.equal(intraday.low, Math.min(...intraday.points.map(point => point.close)));
  assert.deepEqual(intraday.points.at(-1), { t: asOf, close: intraday.last });
  for (let i = 1; i < intraday.points.length; i++) {
    assert.equal(Date.parse(intraday.points[i].t) - Date.parse(intraday.points[i - 1].t), 300_000);
  }
  for (const path of ['detail', 'intraday']) {
    assert.deepEqual(await get(`${path}?symbol=MISSING`), { status: 404, data: { ok: false, error: 'unknown symbol' } });
  }
});

test('Capital IQ mock company route covers only its three invented issuers and reconciles financials and consensus', async t => {
  const { port } = await bridgeWith(t, { config: { bloomberg: { enabled: false }, capitalIqMock: { enabled: true } },
    realProviders: true });
  const symbolPath = (route, symbol) => `/api/markets/${route}?provider=${CAPITAL_IQ_MOCK}&symbol=${symbol}`;
  for (const [symbol, name] of [['MOCKNW', 'Northwind Robotics'], ['MOCKFB', 'Fabrikam Materials'], ['MOCKCT', 'Contoso Power']]) {
    const result = await call(port, 'GET', symbolPath('company', symbol.toLowerCase()));
    assert.equal(result.status, 200);
    const { company } = result.data;
    const quote = (await call(port, 'GET', symbolPath('detail', symbol))).data.quote;
    assert.deepEqual([company.symbol, company.name, company.source, company.asOf, company.currency, company.units],
      [symbol, name, 'Capital IQ Mock', quote.asOf, 'USD', 'millions']);
    const { price, sharesM, marketCapM, netDebtM, tevM } = company.valuation;
    assert.equal(price, quote.last);
    assert.equal(marketCapM, sharesM * price);
    assert.equal(tevM, marketCapM + netDebtM);
    assert.deepEqual([company.fiscalYearEndMonth, company.lastFiscalYear, company.lastReportedPeriod, company.nextEarnings],
      [12, 2025, '2025-12-31', '2026-04-22']);
    assert.deepEqual(company.forward.map(row => row.label), ['NTM', 'CY2026', 'CY2027', 'CY2028', 'CY2029', 'CY2030', 'CY2031']);
    for (const row of company.forward) {
      assert.equal(row.pe, price / row.eps);
      assert.ok(row.analysts > 0);
    }
    assert.equal(company.quarters.length, 8);
    for (const row of company.quarters.slice(0, 4)) assert.equal(row.surprise, row.actual - row.estimate);
    assert.ok(company.quarters.slice(4).every(row => row.estimate > 0 && row.actual === undefined));
    assert.deepEqual(company.annual.map(row => row.kind), [...Array(5).fill('actual'), ...Array(5).fill('estimate')]);
    const { revenueM, ebitM, eps } = company.annual[4];
    assert.deepEqual(company.ltm, { revenueM, ebitM, eps });
    assert.ok(Math.abs(company.quarters.slice(0, 4).reduce((sum, row) => sum + row.actual, 0) - eps) < 0.0001);
    const earningsM = (ebitM - Math.max(0, netDebtM) * 0.045) * 0.76;
    assert.ok(Math.abs(eps * sharesM - earningsM) < 0.02);
    for (const [section, metric] of [['revenue', 'revenueM'], ['ebit', 'ebitM']]) {
      const { periods, series } = company.segments[section];
      assert.deepEqual(periods, company.annual.slice(0, 5).map(row => row.label));
      assert.deepEqual(periods.map((_, i) => series.reduce((sum, row) => sum + row.values[i], 0)), company.annual.slice(0, 5).map(row => row[metric]));
    }
    const { summary, brokers, brokerCount, history, historyMonthly } = company.analysts;
    assert.equal(brokerCount, brokers.length);
    assert.equal(brokerCount, 30);
    assert.equal(new Set(brokers.map(row => row.firm)).size, brokerCount);
    assert.ok(brokers.every((row, i) => row.analyst && row.rating && row.target > 0 && row.date && (i === 0 || row.date < brokers[i - 1].date)));
    for (const bucket of ['buy', 'hold', 'sell']) assert.equal(summary[bucket], brokers.filter(row => row.bucket === bucket).length);
    assert.equal(summary.total, brokerCount);
    assert.equal(summary.targetCount, brokerCount);
    assert.equal(summary.targetAnalysts, brokerCount);
    const targets = brokers.map(row => row.target).sort((a, b) => a - b);
    assert.equal(summary.targetHigh, targets.at(-1));
    assert.equal(summary.targetLow, targets[0]);
    assert.ok(Math.abs(summary.targetMean - targets.reduce((a, b) => a + b, 0) / targets.length) < 0.005);
    assert.ok(Math.abs(summary.targetMedian - (targets[14] + targets[15]) / 2) < 0.0051);
    assert.equal(summary.upsidePct, (summary.targetMean - price) / price * 100);
    assert.deepEqual([history.length, historyMonthly.length], [105, 60]);
    assert.deepEqual(history.at(-1), historyMonthly.at(-1));
    assert.deepEqual([history.at(-1).price, history.at(-1).target, history.at(-1).consensus], [price, summary.targetMean, summary.consensus]);
  }
  for (const symbol of ['MISSING', 'AAPL', 'MSFT', 'NVDA']) {
    assert.deepEqual(await call(port, 'GET', symbolPath('company', symbol)),
      { status: 404, data: { ok: false, error: 'unknown symbol' } });
  }
  assert.equal((await call(port, 'GET', symbolPath('company', 'MOCKNW'), undefined, '')).status, 401);
});

test('Capital IQ company mapper reads named columns and ignores records for other identifiers and failed fields', () => {
  const reply = (Function, Mnemonic, Headers, rows, other = {}) =>
    ({ Function, Identifier: 'EXAMPLE:', Mnemonic, Headers, ErrMsg: '', Rows: rows.map(Row => ({ Row })), ...other });
  const records = [
    reply('GDSP', 'IQ_EPS_EST', ['Value', 'Period'], [['2', 'CY2026'], ['0.4', '2025Q4']]),
    reply('GDSHE', 'IQ_DILUT_EPS_EXCL', ['Period', 'Value'], [['2025Q4', '0.45']]),
    reply('GDSP', 'MOCK_SHARES_OUT', ['Value'], [['100']]),
    reply('GDSP', 'MOCK_SHARES_OUT', ['Value'], [['1']], { Identifier: 'OTHER:' }),
    reply('GDSP', 'MOCK_NET_DEBT', ['Value'], [['0']]),
    reply('GDSP', 'IQ_EPS_NUM_EST', ['Period', 'Value'], [['CY2026', '7']]),
    reply('GDSHE', 'IQ_TOTAL_REV', ['Period', 'Value'], [['FY2025', '600']]),
    reply('GDSHE', 'IQ_EBIT', ['Period', 'Value'], [['FY2025', '80']], { ErrMsg: 'Unavailable' }),
    reply('GDSP', 'MOCK_COMPANY', ['Currency', 'FiscalMonth', 'Name', 'NextEarnings', 'AsOf', 'LastReported'],
      [['USD', '12', 'Example Works', '2026-04-22', '2026-01-15T21:00:00Z', '2025-12-31']]),
  ];
  const opts = { symbol: 'EXAMPLE', source: 'Capital IQ Mock', quote: { last: 25, currency: 'USD' } };
  const company = mapCapitalIqCompany(records, opts);
  assert.equal(company.name, 'Example Works');
  assert.deepEqual(company.valuation, { price: 25, sharesM: 100, netDebtM: 0, marketCapM: 2500, tevM: 2500 });
  assert.deepEqual(company.forward, [{ label: 'CY2026', period: '1CY', eps: 2, analysts: 7, pe: 12.5 }]);
  assert.deepEqual(company.quarters, [{ label: '2025Q4', actual: 0.45, estimate: 0.4, surprise: 0.45 - 0.4, basis: 'adjusted' }]);
  assert.deepEqual(company.annual, [{ label: 'FY2025', fiscalYear: 2025, kind: 'actual', revenueM: 600, ebitM: undefined, eps: undefined }]);
  assert.throws(() => mapCapitalIqCompany(records.slice(0, -1), opts), { code: 'no data', status: 502 });
});

test('Capital IQ mock transport joins REST responses across reordered symbols and headers', async () => {
  const mock = createCapitalIqMockProvider({ request({ inputRequests }) {
    assert.deepEqual(inputRequests, ['MOCKNW', 'MOCKFB', 'MISSING'].map(symbol =>
      ({ function: 'GDSP', identifier: `${symbol}:`, mnemonic: 'IQ_CLOSEPRICE' })));
    const result = { Function: 'GDSP', Mnemonic: 'IQ_CLOSEPRICE' };
    return { GDSSDKResponse: [
      { ...result, Identifier: 'MISSING:', ErrMsg: 'Invalid Identifier' },
      { ...result, Identifier: 'MOCKFB:', ErrMsg: '', Headers: ['IQ_CLOSEPRICE'], Rows: [{ Row: ['0'] }] },
      { ...result, Identifier: 'MOCKNW:', ErrMsg: '',
        Headers: ['MOCK_AS_OF', 'MOCK_NAME', 'IQ_CLOSEPRICE', 'MOCK_CURRENCY', 'MOCK_PREVIOUS_CLOSE'],
        Rows: [{ Row: ['2026-01-15T21:00:00Z', 'Northwind Robotics', '49.50', 'USD', '49.25'] }] },
    ] };
  } });
  const rows = await mock.quote(['MOCKNW', 'MOCKFB', 'MISSING']);
  assert.deepEqual(rows.map(row => [row.symbol, row.last, row.change, row.error]), [
    ['MOCKNW', 49.5, 0.25, undefined], ['MOCKFB', undefined, undefined, 'no data'],
    ['MISSING', undefined, undefined, 'unknown symbol'],
  ]);
});

test('bloombergSecurity writes a watchlist entry as a Bloomberg security string or refuses it', () => {
  assert.equal(bloombergSecurity('ibm us'), 'IBM US Equity');
  assert.equal(bloombergSecurity('  700   hk  equity '), '700 HK Equity');
  assert.equal(bloombergSecurity('spx index'), 'SPX Index');
  assert.equal(bloombergSecurity('EURUSD CURNCY'), 'EURUSD Curncy');
  assert.equal(bloombergSecurity('CL1 comdty'), 'CL1 Comdty');
  assert.equal(bloombergSecurity('/isin/US0000000001'), '/isin/US0000000001');
  assert.equal(bloombergSecurity('IBM\nUS'), 'IBM US Equity');
  for (const bad of ['', '   ', 'Equity', 'IBM"US', 'IBM\u0000US','a'.repeat(60), '<script>', '/isin/', null, 42]) {
    assert.equal(bloombergSecurity(bad), null, String(bad));
  }
});

test('Bloomberg rows map to the provider-neutral shapes: UTC trade time, fiscal periods, millions to units', () => {
  assert.equal(tradeTime({ LAST_UPDATE_DT: '2026-12-09', TIME: '21:00:00' }, true), '2026-12-09T21:00:00Z');
  assert.equal(tradeTime({ LAST_UPDATE_DT: '2026-12-09', TIME: '21:00:00' }, false), '2026-12-09');
  assert.equal(tradeTime({ TIME: '21:00:00' }, true), undefined);
  assert.equal(fiscalPeriod('12/26 Y'), '2026-12');
  assert.equal(fiscalPeriod('6/27 Y'), '2027-06');
  assert.equal(fiscalPeriod('Incorrect Override Value'), undefined);
  assert.equal(fiscalPeriod('3/26 Q'), undefined);
  assert.equal(estimateCurrency('HKD'), 'HKD');
  assert.equal(estimateCurrency(' usd '), 'USD');
  assert.equal(estimateCurrency('GBp'), 'GBp');
  assert.equal(estimateCurrency('ZAr'), 'ZAr');
  assert.equal(estimateCurrency('ILs'), 'ILs');
  assert.equal(estimateCurrency('US$'), undefined);
  assert.equal(estimateCurrency('GB'), undefined);
  assert.equal(estimateCurrency(''), undefined);
  assert.equal(estimateCurrency(undefined), undefined);
  const asOf = '2026-12-10T08:00:00.000Z';
  assert.deepEqual(toQuote('NWTR US Equity', { NAME: 'NORTHWIND', LONG_COMP_NAME: 'Northwind Trails Inc', PX_LAST: 42.5, CHG_NET_1D: 0.85,
    CHG_PCT_1D: 2.04, CRNCY: 'USD', LAST_UPDATE_DT: '2026-12-09', TIME: '21:00:00', CUR_MKT_CAP: 1.23e10 }, true, asOf), {
    symbol: 'NWTR US Equity', name: 'Northwind Trails Inc', last: 42.5, change: 0.85, changePct: 2.04, currency: 'USD',
    time: '2026-12-09T21:00:00Z', marketCap: 1.23e10, asOf });
  assert.deepEqual(toQuote('X US Equity', { _error: 'unknown security' }, true, asOf), { symbol: 'X US Equity', error: 'unknown symbol', asOf });
  assert.equal(toQuote('X US Equity', { NAME: 'X', PX_LAST: null }, true, asOf).error, 'no price');
  const estimates = toEstimates(
    { BEST_EPS: 2.1, BEST_SALES: 5400, BEST_EBITDA: 1200, BEST_PE_RATIO: 20.2, BEST_EV_TO_BEST_EBITDA: 11.4, BEST_FISCAL_PERIOD_DT: '12/26 Y',
      BEST_TARGET_PRICE: 50, TOT_BUY_REC: 9, TOT_HOLD_REC: 5, TOT_SELL_REC: 1, EQY_REC_CONS: 4.2, EXPECTED_REPORT_DT: '2027-02-03' },
    { BEST_EPS: 2.45, BEST_SALES: null, BEST_FISCAL_PERIOD_DT: '12/27 Y' }, 'USD');
  assert.deepEqual(estimates, { currency: 'USD', targetPrice: 50, nextEarnings: '2027-02-03',
    ratings: { buy: 9, hold: 5, sell: 1, average: 4.2 },
    years: [{ label: 'FY1', period: '2026-12', eps: 2.1, revenue: 5.4e9, ebitda: 1.2e9, pe: 20.2, evEbitda: 11.4 },
      { label: 'FY2', period: '2027-12', eps: 2.45 }] });
});

test('Markets is offered in capabilities with its providers, and its routes need the token and a private host', async t => {
  const { port } = await bridgeWith(t);
  const caps = await call(port, 'GET', '/api/capabilities');
  assert.equal(caps.status, 200);
  assert.ok(caps.data.modules.includes('markets'));
  assert.deepEqual(caps.data.markets, { providers: [{ id: 'sample', name: 'Sample feed', source: 'Sample', delayNote: 'Sample data, 15 minutes delayed.', where: 'bridge' }] });
  assert.equal((await call(port, 'GET', '/api/markets/settings', undefined, '')).status, 401);
  const outside = await call(port, 'GET', '/api/markets/settings', undefined, TOKEN, 'example.org');
  assert.equal(outside.status, 403);
  assert.deepEqual(outside.data, { ok: false, error: 'private-route' });
  assert.equal((await call(port, 'GET', '/api/markets/nothing')).status, 404);
});

test('company requires a pairing token and a private host and rejects unsupported providers', async t => {
  const path = '/api/markets/company?provider=sample&symbol=abc';
  const { port } = await bridgeWith(t);
  assert.equal((await call(port, 'GET', path, undefined, '')).status, 401);
  assert.deepEqual(await call(port, 'GET', path, undefined, TOKEN, 'example.org'), { status: 403, data: { ok: false, error: 'private-route' } });
  assert.deepEqual(await call(port, 'GET', path), { status: 404, data: { ok: false, error: 'not-supported' } });
  assert.equal((await call(port, 'GET', '/api/markets/company?symbol=%40')).status, 400);
});

test('Yahoo Finance is not a Markets provider, including when a local flag asks for it', async t => {
  const { port: on } = await bridgeWith(t, { realProviders: true, config: { enabled: true, yahoo: { enabled: true } } });
  const caps = await call(on, 'GET', '/api/capabilities');
  assert.deepEqual(caps.data.markets.providers.map(provider => provider.id), ['bloomberg']);
  const unknown = { status: 400, data: { ok: false, error: 'unknown provider' } };
  for (const route of ['quotes', 'detail', 'company', 'intraday']) {
    assert.deepEqual(await call(on, 'GET', `/api/markets/${route}?provider=yahoo&symbol=NWTQ&symbols=NWTQ`), unknown);
  }
  assert.deepEqual(await call(on, 'POST', '/api/markets/settings', { provider: 'yahoo' }), unknown);
  const { port: none } = await bridgeWith(t, { realProviders: true, config: { bloomberg: { enabled: false }, yahoo: { enabled: true } } });
  assert.equal((await call(none, 'GET', '/api/capabilities')).data.markets, undefined);
  assert.deepEqual(await call(none, 'GET', '/api/markets/quotes?provider=yahoo&symbols=NWTQ'), { status: 404, data: { ok: false, error: 'not found' } });
});

test('company shares concurrent requests, reuses and refreshes quotes, answers a stored view at once and refreshes it in the background', async t => {
  let reads = 0, quotePrice = 12, failCompany = false;
  const { port, clock, fake } = await bridgeWith(t, { company: ({ provider }) => {
    const baseQuote = provider.quote;
    provider.quote = async symbols => (await baseQuote(symbols)).map(row => ({ ...row, last: quotePrice }));
    provider.company = async (symbol, quote) => {
      reads++;
      assert.equal(quote.last, quotePrice);
      if (failCompany) throw new MarketsError('timeout', 504);
      return { symbol, units: 'millions', source: 'Sample', currency: 'USD', asOf: quote.asOf,
        valuation: { sharesM: 100, netDebtM: -150 }, forward: [{ label: 'NTM', period: '1BF', eps: 2 }] };
    };
  } });
  const caps = await call(port, 'GET', '/api/capabilities');
  assert.equal(caps.data.markets.providers[0].company, true);
  const path = '/api/markets/company?symbol=abc';
  await call(port, 'GET', '/api/markets/quotes?symbols=abc');
  const [one, two] = await Promise.all([call(port, 'GET', path), call(port, 'GET', '/api/markets/company?symbol=ABC')]);
  assert.deepEqual(one, two);
  assert.equal(one.status, 200);
  assert.deepEqual(Object.keys(one.data), ['company']);
  assert.deepEqual(one.data.company.valuation, { price: 12, sharesM: 100, marketCapM: 1200, netDebtM: -150, tevM: 1050 });
  assert.equal(one.data.company.forward[0].pe, 6);
  assert.equal(reads, 1);
  assert.equal(fake.state.calls.quote, 1);
  quotePrice = 20;
  clock.now += 899_999;
  const warm = (await call(port, 'GET', path)).data.company;
  assert.equal(warm.valuation.marketCapM, 2000);
  assert.equal(warm.forward[0].pe, 10);
  assert.equal(warm.asOf, one.data.company.asOf);
  assert.equal(reads, 1);
  assert.equal(fake.state.calls.quote, 2);
  fake.state.fail = 'terminal-offline';
  clock.now += 10_000;
  assert.deepEqual(await call(port, 'GET', path), { status: 200, data: { company: warm, stale: { error: 'terminal-offline' } } });
  assert.equal(reads, 1);
  fake.state.fail = null;
  failCompany = true;
  // After 12 hours the stored view is answered at once with `refreshing`, and a background read starts. A failed
  // background read marks the next answers stale for two minutes without asking the provider again.
  clock.now = Date.UTC(2026, 11, 11, 8, 0, 0);
  const swr = await call(port, 'GET', path);
  assert.equal(swr.status, 200);
  assert.deepEqual(swr.data, { company: warm, refreshing: true });
  for (let i = 0; i < 50 && reads < 2; i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(reads, 2);
  await new Promise(resolve => setTimeout(resolve, 5));
  clock.now += 11_000;
  assert.deepEqual((await call(port, 'GET', path)).data, { company: warm, stale: { error: 'timeout' } });
  assert.equal(reads, 2);
  // Two minutes later the background read is tried again; when it succeeds the next answer is the new view.
  failCompany = false;
  clock.now += 120_000;
  assert.equal((await call(port, 'GET', path)).data.refreshing, true);
  for (let i = 0; i < 50 && reads < 3; i++) await new Promise(resolve => setTimeout(resolve, 5));
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(reads, 3);
  const after = (await call(port, 'GET', path)).data;
  assert.equal(after.refreshing, undefined);
  assert.ok(after.company.asOf > warm.asOf, 'the refreshed view replaced the stored one');
  assert.equal(reads, 3);
});

test('intraday requires a pairing token and a private host and rejects a provider without it', async t => {
  const path = '/api/markets/intraday?provider=sample&symbol=abc';
  const { port } = await bridgeWith(t);
  assert.equal((await call(port, 'GET', path, undefined, '')).status, 401);
  assert.deepEqual(await call(port, 'GET', path, undefined, TOKEN, 'example.org'), { status: 403, data: { ok: false, error: 'private-route' } });
  assert.deepEqual(await call(port, 'GET', path), { status: 404, data: { ok: false, error: 'not-supported' } });
  assert.equal((await call(port, 'GET', '/api/markets/intraday?symbol=%40')).status, 400);
});

test('intraday caches a live session for a minute and a closed one for 15 minutes, shares one read, and keeps a stale chart', async t => {
  let reads = 0, live = true, fail = false;
  const { port, clock, fake } = await bridgeWith(t, { intraday: ({ provider }) => {
    provider.intraday = async (symbol, quote) => {
      reads++;
      assert.equal(quote.currency, 'USD');
      if (fail) throw new MarketsError('timeout', 504);
      const at = new Date(clock.now).toISOString();
      return {
        symbol, source: 'Sample', asOf: at, delayNote: provider.delayNote, currency: quote.currency,
        session: live ? '2026-12-10' : '2026-12-09', live, intervalMin: 5,
        points: [{ t: '2026-12-10T14:30:00.000Z', close: 10 }, { t: '2026-12-10T14:35:00.000Z', close: 11 }],
        previousClose: 9, open: 10, high: 11, low: 9.5, last: 11,
        eventType: 'TRADE', zone: 'mic', previousFrom: 'PX_YEST_CLOSE', barCount: 2, tried: ['TRADE'],
      };
    };
  } });
  assert.equal((await call(port, 'GET', '/api/capabilities')).data.markets.providers[0].intraday, true);
  const path = '/api/markets/intraday?symbol=abc';
  const [one, two] = await Promise.all([call(port, 'GET', path), call(port, 'GET', '/api/markets/intraday?symbol=ABC')]);
  assert.deepEqual(one, two);
  assert.equal(one.status, 200);
  assert.equal(reads, 1);
  assert.equal(fake.state.calls.quote, 1);
  assert.deepEqual(Object.keys(one.data), ['intraday']);
  assert.equal(one.data.intraday.eventType, undefined);
  assert.equal(one.data.intraday.live, true);
  assert.equal(one.data.intraday.previousClose, 9);
  assert.deepEqual(one.data.intraday.points, [{ t: '2026-12-10T14:30:00.000Z', close: 10 }, { t: '2026-12-10T14:35:00.000Z', close: 11 }]);
  clock.now += 59_000;
  await call(port, 'GET', path);
  assert.equal(reads, 1);
  assert.equal(fake.state.calls.quote, 1, 'a cached chart does not read the quote again');
  clock.now += 2_000;
  assert.equal((await call(port, 'GET', path)).data.intraday.asOf, '2026-12-10T08:01:01.000Z');
  assert.equal(reads, 2);
  live = false;
  const closed = await call(port, 'GET', '/api/markets/intraday?symbol=shut');
  assert.equal(closed.data.intraday.live, false);
  assert.equal(closed.data.intraday.session, '2026-12-09');
  const closedReads = reads;
  clock.now += 15 * 60_000 - 1_000;
  await call(port, 'GET', '/api/markets/intraday?symbol=shut');
  assert.equal(reads, closedReads);
  clock.now += 1_000;
  await call(port, 'GET', '/api/markets/intraday?symbol=shut');
  assert.equal(reads, closedReads + 1);
  fail = true;
  clock.now += 15 * 60_000;
  const stale = await call(port, 'GET', '/api/markets/intraday?symbol=shut');
  assert.equal(stale.status, 200);
  assert.deepEqual(stale.data.stale, { error: 'timeout' });
  assert.equal(stale.data.intraday.session, '2026-12-09');
  clock.now += 8 * 86_400_000;
  assert.deepEqual(await call(port, 'GET', '/api/markets/intraday?symbol=shut'), { status: 504, data: { ok: false, error: 'timeout' } });
  fail = false;
  const before = reads;
  assert.deepEqual(await call(port, 'GET', '/api/markets/intraday?symbol=bad'), { status: 404, data: { ok: false, error: 'unknown symbol' } });
  assert.equal(reads, before);
});

test('a bridge without a markets config offers no Markets module', async t => {
  const server = createBridge({ token: TOKEN, mailConfig: null, beeperConfig: {}, privateHosts: ['127.0.0.1'] }).listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const caps = await call(server.address().port, 'GET', '/api/capabilities');
  assert.ok(!caps.data.modules.includes('markets'));
  assert.equal(caps.data.markets, undefined);
  assert.equal((await call(server.address().port, 'GET', '/api/markets/settings')).status, 404);
});

test('settings keep one watchlist per provider, normalised, and refuse bad input', async t => {
  const { port, dir } = await bridgeWith(t);
  const first = await call(port, 'GET', '/api/markets/settings');
  assert.deepEqual(first.data, { ok: true, provider: 'sample', watchlist: [], watchlists: { sample: [] },
    providers: [{ id: 'sample', name: 'Sample feed', source: 'Sample', delayNote: 'Sample data, 15 minutes delayed.', where: 'bridge' }], max: 30 });
  const saved = await call(port, 'POST', '/api/markets/settings', { watchlist: [' abc ', 'def', 'ABC'] });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data.watchlist, ['ABC', 'DEF']);
  const file = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'));
  assert.deepEqual(file, { version: 1, provider: 'sample', watchlists: { sample: ['ABC', 'DEF'] } });
  for (const [body, error] of [
    [{ watchlist: ['ok', 'not ok!'] }, 'bad symbol'], [{ watchlist: 'ABC' }, 'bad watchlist'],
    [{ watchlist: Array.from({ length: 31 }, () => 'A') }, 'bad watchlist'], [{ provider: 'other' }, 'unknown provider'],
    [{ trade: 'buy' }, 'bad request'], [{}, 'bad request'], [[], 'bad request'],
  ]) {
    const refused = await call(port, 'POST', '/api/markets/settings', body);
    assert.equal(refused.status, 400, JSON.stringify(body));
    assert.deepEqual(refused.data, { ok: false, error }, JSON.stringify(body));
  }
  assert.deepEqual((await call(port, 'GET', '/api/markets/settings')).data.watchlist, ['ABC', 'DEF']);
});

test('quotes carry source, data time and delay note, come from a short cache, and fall back to kept prices', async t => {
  const { port, clock, fake } = await bridgeWith(t);
  await call(port, 'POST', '/api/markets/settings', { watchlist: ['abc', 'badx'] });
  const one = await call(port, 'GET', '/api/markets/quotes');
  assert.equal(one.status, 200);
  assert.deepEqual(one.data, { ok: true, provider: 'sample', source: 'Sample', delayNote: 'Sample data, 15 minutes delayed.',
    asOf: '2026-12-10T08:00:00.000Z', items: [
      { symbol: 'ABC', name: 'Sample ABC', last: 10.5, change: 0.25, changePct: 2.44, currency: 'USD', time: '2026-12-09T21:00:00Z', marketCap: 5e9, asOf: '2026-12-10T08:00:00.000Z' },
      { symbol: 'BADX', error: 'unknown symbol', asOf: '2026-12-10T08:00:00.000Z' }] });
  // Within the 10 s cache: no new provider call, the same data time.
  clock.now += 5_000;
  assert.equal((await call(port, 'GET', '/api/markets/quotes')).data.asOf, '2026-12-10T08:00:00.000Z');
  assert.equal(fake.state.calls.quote, 1);
  // After it: read again.
  clock.now += 6_000;
  assert.equal((await call(port, 'GET', '/api/markets/quotes')).data.asOf, '2026-12-10T08:00:11.000Z');
  assert.equal(fake.state.calls.quote, 2);
  // Explicit symbols (a seam for per-ticker views): normalised, deduplicated, validated.
  assert.deepEqual((await call(port, 'GET', '/api/markets/quotes?symbols=abc,ABC')).data.items.map(item => item.symbol), ['ABC']);
  assert.equal((await call(port, 'GET', '/api/markets/quotes?symbols=a%20b')).status, 400);
  // The provider fails: the kept prices come back marked stale, with their own (older) data time.
  fake.state.fail = 'terminal-offline';
  clock.now += 60_000;
  const stale = await call(port, 'GET', '/api/markets/quotes');
  assert.equal(stale.status, 200);
  assert.deepEqual(stale.data.stale, { error: 'terminal-offline' });
  assert.equal(stale.data.asOf, '2026-12-10T08:00:11.000Z');
  assert.equal(stale.data.items[0].last, 10.5);
  // Past 30 minutes nothing is kept: the failure itself is the answer.
  clock.now += 31 * 60_000;
  const down = await call(port, 'GET', '/api/markets/quotes');
  assert.equal(down.status, 503);
  assert.deepEqual(down.data, { ok: false, error: 'terminal-offline' });
});

test('an empty watchlist answers no rows without calling the provider', async t => {
  const { port, fake } = await bridgeWith(t);
  const answer = await call(port, 'GET', '/api/markets/quotes');
  assert.deepEqual(answer.data.items, []);
  assert.equal(answer.data.source, 'Sample');
  assert.equal(fake.state.calls.quote, 0);
});

test('detail carries the quote and the estimates with source, time and delay, cached for a minute', async t => {
  const { port, clock, fake } = await bridgeWith(t);
  const answer = await call(port, 'GET', '/api/markets/detail?symbol=abc');
  assert.equal(answer.status, 200);
  assert.equal(answer.data.symbol, 'ABC');
  assert.equal(answer.data.source, 'Sample');
  assert.equal(answer.data.delayNote, 'Sample data, 15 minutes delayed.');
  assert.equal(answer.data.asOf, '2026-12-10T08:00:00.000Z');
  assert.equal(answer.data.quote.last, 10.5);
  assert.deepEqual(answer.data.estimates.years[0], { label: 'FY1', period: '2026-12', eps: 1.2 });
  clock.now += 30_000;
  await call(port, 'GET', '/api/markets/detail?symbol=ABC');
  assert.equal(fake.state.calls.detail, 1);
  assert.equal((await call(port, 'GET', '/api/markets/detail?symbol=')).status, 400);
  fake.state.fail = 'not-logged-in';
  clock.now += 61_000;
  const stale = await call(port, 'GET', '/api/markets/detail?symbol=ABC');
  assert.deepEqual(stale.data.stale, { error: 'not-logged-in' });
  const none = await call(port, 'GET', '/api/markets/detail?symbol=XYZ');
  assert.equal(none.status, 503);
  assert.deepEqual(none.data, { ok: false, error: 'not-logged-in' });
});

test('markets.enabled false turns the module off; a config with no usable provider is not offered', async () => {
  assert.equal(createMarkets({ config: { enabled: false } }), null);
  const markets = createMarkets({ config: {}, providers: [{ id: 'x', name: 'X', source: 'X', delayNote: '', normalize: () => null, available: async () => false }], log: () => {} });
  assert.equal(await markets.capabilities(), null);
  const forced = createMarkets({ config: { enabled: true }, providers: [{ id: 'x', name: 'X', source: 'X', delayNote: '', normalize: () => null, available: async () => false }], log: () => {} });
  assert.deepEqual((await forced.capabilities()).providers.map(p => p.id), ['x']);
});

// The Bloomberg provider with a fake worker: spawn(python, args) runs the fake worker in Node instead of Python.
function fakeSpawn(mode, record = []) {
  return (_python, args, options) => {
    record.push(args.includes('-c') ? 'check' : 'worker');
    // The blpapi check ('-c import blpapi') succeeds unless the mode says blpapi is missing.
    if (args.includes('-c')) return nodeSpawn(process.execPath, ['-e', `process.exit(${mode === 'no-blpapi-check' ? 1 : 0})`], options);
    return nodeSpawn(process.execPath, [FAKE_WORKER], { ...options, env: { ...process.env, MARKETS_FAKE_MODE: mode } });
  };
}

test('Capital IQ mock company and Bloomberg answer produce the same glasses pages and mock attribution', async t => {
  const bloomberg = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('ok'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => bloomberg.close());
  const mock = createCapitalIqMockProvider();
  const { company: ui, glasses } = loadCompanyModules();
  const mockView = ui.parseCompanyAnswer({ company: await mock.company('MOCKNW') });
  const bbView = ui.parseCompanyAnswer({ company: await bloomberg.company('CTSO HK Equity') });
  assert.equal(mockView.valuation.price, 49.24);
  const kinds = pages => Array.from(pages, page => page.kind);
  const mockPages = ui.companyPages(mockView);
  assert.deepEqual(kinds(mockPages), kinds(ui.companyPages(bbView)));
  assert.deepEqual(kinds(mockPages), ['overview', 'table', 'table', 'chart', 'chart', 'chart', 'chart', 'anr', 'analysts']);
  const intraday = await mock.intraday('MOCKNW');
  const all = ui.withChartFirst(mockPages, ui.tickerLeadPages({ intraday }, mock.id));
  for (const page of all) {
    const foot = ui.companyPageSource(mockView, page, mock.id, Date.parse(mockView.asOf));
    assert.match(foot, /Capital IQ Mock.*data.*\d\d:\d\d/);
    const font = glasses.companyPageFont(page, 'terminus', foot);
    assert.ok(glasses.companyPageFits(page, font, foot), page.kind);
  }
});

test('the Bloomberg provider names a closed Terminal at once, without starting Python', async t => {
  const record = [];
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('ok', record), probe: async () => false });
  t.after(() => provider.close());
  await assert.rejects(provider.quote(['NWTR US Equity']), error => error instanceof MarketsError && error.code === 'terminal-offline' && error.status === 503);
  assert.deepEqual(record, ['check']);
});

test('the Bloomberg provider reads quotes and a detail through the worker protocol', async t => {
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('ok'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => provider.close());
  assert.equal(await provider.available(), true);
  const rows = await provider.quote(['NWTR US Equity', 'NOPE US Equity']);
  assert.equal(rows[0].name, 'Northwind Trails Inc');
  assert.equal(rows[0].time, '2026-12-09T21:00:00Z');
  assert.equal(rows[0].asOf, '2026-12-10T08:00:00.000Z');
  assert.deepEqual(rows[1], { symbol: 'NOPE US Equity', error: 'unknown symbol', asOf: '2026-12-10T08:00:00.000Z' });
  const detail = await provider.detail('CTSO HK Equity');
  assert.equal(detail.quote.currency, 'HKD');
  assert.equal(detail.quote.changePct, -2.17);
  assert.deepEqual(detail.estimates.years.map(year => [year.label, year.period, year.revenue]), [['FY1', '2026-12', 5.4e9], ['FY2', '2027-12', 5.9e9]]);
  assert.deepEqual(detail.estimates.ratings, { buy: 9, hold: 5, sell: 1, average: 4.2 });
  assert.equal(detail.estimates.nextEarnings, '2027-02-03');
  assert.deepEqual(await provider.detail('NOPE US Equity'), { quote: { symbol: 'NOPE US Equity', error: 'unknown symbol', asOf: '2026-12-10T08:00:00.000Z' } });
});

test('company reads HKD and minor-unit fundamentals, matching fiscal quarters and parsing product segments', async t => {
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('ok'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => provider.close());
  const company = await provider.company('CTSO HK Equity');
  assert.equal(company.units, 'millions');
  assert.equal(company.currency, 'HKD');
  assert.equal(company.fiscalYearEndMonth, 12);
  assert.equal(company.lastFiscalYear, 2025);
  assert.equal(company.lastReportedPeriod, '2026-09-30');
  assert.equal(company.nextEarnings, '2027-02-03');
  assert.deepEqual(company.valuation, { price: 18.02, sharesM: 500, netDebtM: -350, marketCapM: 9010, tevM: 8660 });
  assert.deepEqual(company.forward.slice(0, 3), [
    { label: 'NTM', period: '1BF', eps: 2.25, analysts: 6, pe: 18.02 / 2.25 },
    { label: 'CY2026', period: '1CY', eps: 2.125, analysts: 8, pe: 18.02 / 2.125 },
    { label: 'CY2027', period: '2CY', eps: -2.25, analysts: 7, pe: undefined },
  ]);
  assert.equal(company.forward.length, 7);
  assert.equal(company.quarters.length, 8);
  assert.deepEqual(company.quarters[0], { label: '2025Q1', estimate: 1, actual: 0.875, surprise: -0.125, basis: 'adjusted' });
  assert.deepEqual(company.quarters[4], { label: '2026Q1', estimate: 1.125, actual: 1.375, surprise: 0.25, basis: 'adjusted' });
  assert.deepEqual(company.quarters[5], { label: '2026Q2', estimate: 1.625, actual: 1.75, surprise: undefined, basis: 'gaap' });
  assert.equal(company.quarters[6].estimate, undefined);
  assert.equal(company.quarters[7].actual, undefined);
  assert.equal(company.annual.length, 10);
  assert.deepEqual(company.annual[4], { label: 'FY2025', fiscalYear: 2025, kind: 'actual', revenueM: 1000, ebitM: 80, eps: 4 });
  assert.deepEqual(company.annual[5], { label: 'FY2026', fiscalYear: 2026, kind: 'estimate', revenueM: 5400, ebitM: 125, eps: 2.1 });
  assert.deepEqual(company.ltm, { revenueM: 1300, ebitM: 150, eps: 6.375 });
  assert.deepEqual(company.segments.revenue, { periods: ['FY2021', 'FY2022', 'FY2023', 'FY2024', 'FY2025'],
    series: [{ name: 'Equipment / Services', values: [10, null, 30, null, 50] }, { name: 'Other', values: [null, null, null, null, 0] }] });
  assert.equal(company.segments.ebit.series[0].values.at(-1), -12);
  const gbp = await provider.company('PENCE LN Equity');
  assert.equal(gbp.currency, 'GBp');
  assert.equal(gbp.forward[0].eps, 225);
  assert.equal(gbp.forward[0].pe, 210 / 225);
  assert.equal(gbp.ltm.revenueM, 1300);
  assert.ok(gbp.segments.revenue);
});

test('company does not roll LTM across a missing quarter', async t => {
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('company-gap'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => provider.close());
  assert.equal((await provider.company('CTSO HK Equity')).ltm, undefined);
});

test('detail asks for BEst figures in the quote currency, keeps a minor unit, and does not guess when the quote has none', async t => {
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('ok'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => provider.close());
  // The fixture returns the normal EPS only when EQY_FUND_CRNCY on the request is the quote currency. HKD is already
  // upper case. GBp must be sent unchanged: the fixture then scales EPS by 100, standing in for pence.
  const hkd = await provider.detail('CTSO HK Equity');
  assert.equal(hkd.estimates.currency, 'HKD');
  assert.deepEqual(hkd.estimates.years.map(year => year.eps), [2.1, 2.45]);
  const pence = await provider.detail('PENCE LN Equity');
  assert.equal(pence.quote.currency, 'GBp');
  assert.equal(pence.estimates.currency, 'GBp');
  assert.deepEqual(pence.estimates.years.map(year => year.eps), [210, 245]);
  // No CRNCY: no override (a sent one would force EPS to 0.01) and the label is the answer's EQY_FUND_CRNCY.
  const bare = await provider.detail('BARE XX Equity');
  assert.equal(bare.quote.currency, undefined);
  assert.equal(bare.estimates.currency, 'EUR');
  assert.deepEqual(bare.estimates.years.map(year => year.eps), [2.1, 2.45]);
});

test('the Bloomberg provider keeps the latest session from intraday bars and the quote currency', async t => {
  const provider = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('ok'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 15, 0, 0) });
  t.after(() => provider.close());
  const view = await provider.intraday('NWTR US Equity');
  assert.equal(view.currency, 'USD');
  assert.equal(view.session, '2026-12-10');
  assert.equal(view.live, true);
  assert.equal(view.zone, 'mic');
  assert.equal(view.eventType, 'TRADE');
  assert.deepEqual(view.tried, ['TRADE']);
  assert.equal(view.previousFrom, 'PX_YEST_CLOSE');
  assert.equal(view.previousClose, 39);
  assert.equal(view.barCount, 6);
  assert.equal(view.intervalMin, 5);
  assert.equal(view.open, 15.5);
  assert.equal(view.high, 16.5);
  assert.equal(view.low, 10);
  assert.equal(view.last, 11);
  assert.equal(view.points[0].t, '2026-12-10T14:30:00.000Z');
  assert.equal(view.points.at(-1).close, 11);
  const pence = await provider.intraday('PENCE LN Equity');
  assert.equal(pence.currency, 'GBp');
  assert.equal(pence.session, '2026-12-10');
  assert.equal(pence.previousClose, 180);
  await assert.rejects(provider.intraday('FLAT US Equity'), { code: 'no data' });
  await assert.rejects(provider.intraday('NOPE US Equity'), { code: 'unknown symbol' });
});

test('the Bloomberg provider names a logged-out Terminal, a missing blpapi and a worker that does not answer', async t => {
  const loggedOut = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('not-logged-in'), probe: async () => true });
  t.after(() => loggedOut.close());
  await assert.rejects(loggedOut.quote(['NWTR US Equity']), { code: 'not-logged-in' });
  const noPython = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('no-blpapi-check'), probe: async () => true });
  t.after(() => noPython.close());
  assert.equal(await noPython.available(), false);
  await assert.rejects(noPython.quote(['NWTR US Equity']), { code: 'no-python' });
  const missing = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('no-blpapi'), probe: async () => true });
  t.after(() => missing.close());
  await assert.rejects(missing.quote(['NWTR US Equity']), { code: 'no-blpapi' });
  const hung = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('hang'), probe: async () => true, requestTimeoutMs: 300 });
  t.after(() => hung.close());
  await assert.rejects(hung.quote(['NWTR US Equity']), { code: 'timeout' });
  // The worker was stopped with the deadline; the next request starts a new one (and times out again here).
  await assert.rejects(hung.quote(['NWTR US Equity']), { code: 'timeout' });
});

test('forward analyst counts map 1FY..6FY BEST_EPS_NUMEST to CY and NTM for Jan, Jun, Sep and Dec year ends', () => {
  const nowDec = Date.UTC(2026, 11, 11); // 2026-12-11
  const forward = [
    { label: 'NTM', period: '1BF', eps: 5 },
    { label: 'CY2026', period: '1CY', eps: 4.5 },
    { label: 'CY2027', period: '2CY', eps: 5.2 },
    { label: 'CY2028', period: '3CY', eps: 6.0 },
    { label: 'CY2029', period: '4CY', eps: 6.8 },
    { label: 'CY2030', period: '5CY', eps: 7.5 },
    { label: 'CY2031', period: '6CY', eps: 8.1 },
  ];

  // Jan year end (FY ending 2027-01 mostly covers CY2026; NTM Dec 2026..Dec 2027 overlaps mostly FY28 ending 2028-01).
  assert.equal(fiscalCoveredCalendarYear('2027-01'), 2026);
  assert.equal(fiscalCoveredCalendarYear('2027-05'), 2026);
  const janRows = [
    { period: '2027-01', analysts: 62 }, { period: '2028-01', analysts: 58 },
    { period: '2029-01', analysts: 44 }, { period: '2030-01', analysts: 22 },
    { period: '2031-01', analysts: 11 }, { period: '2032-01', analysts: 4 },
  ];
  assert.deepEqual(mapFiscalAnalystCounts(forward, janRows, nowDec).map(r => r.analysts), [58, 62, 58, 44, 22, 11, 4]);

  // Jun year end (FY ending Jun-Dec of year Y covers CY Y; NTM Dec 2026..Dec 2027 overlaps 6.6m with 2027-06 vs 5.4m with 2028-06).
  assert.equal(fiscalCoveredCalendarYear('2026-06'), 2026);
  assert.equal(fiscalCoveredCalendarYear('2027-06'), 2027);
  const junRows = [
    { period: '2027-06', analysts: 41 }, { period: '2028-06', analysts: 37 },
    { period: '2029-06', analysts: 28 }, { period: '2030-06', analysts: 15 },
    { period: '2031-06', analysts: 7 }, { period: '2032-06', analysts: 2 },
  ];
  assert.ok(fiscalNtmOverlapMs('2027-06', nowDec) > fiscalNtmOverlapMs('2028-06', nowDec));
  assert.deepEqual(mapFiscalAnalystCounts(forward, junRows, nowDec).map(r => r.analysts), [41, undefined, 41, 37, 28, 15, 7]);

  // Sep year end (FY ending 2027-09 covers CY2027; NTM Dec 2026..Dec 2027 overlaps ~9.6m with 2027-09).
  assert.equal(fiscalCoveredCalendarYear('2027-09'), 2027);
  const sepRows = [
    { period: '2027-09', analysts: 50 }, { period: '2028-09', analysts: 46 },
    { period: '2029-09', analysts: 31 }, { period: '2030-09', analysts: 18 },
    { period: '2031-09', analysts: 8 }, { period: '2032-09', analysts: 3 },
  ];
  assert.deepEqual(mapFiscalAnalystCounts(forward, sepRows, nowDec).map(r => r.analysts), [50, undefined, 50, 46, 31, 18, 8]);

  // Dec year end (FY ending 2026-12 covers CY2026; NTM on Dec 11 2026 overlaps mostly 2027-12, while on May 1 2026 it overlaps mostly 2026-12).
  assert.equal(fiscalCoveredCalendarYear('2026-12'), 2026);
  const decRows = [
    { period: '2026-12', analysts: 35 }, { period: '2027-12', analysts: 33 },
    { period: '2028-12', analysts: 25 }, { period: '2029-12', analysts: 14 },
    { period: '2030-12', analysts: 6 }, { period: '2031-12', analysts: 2 },
  ];
  assert.deepEqual(mapFiscalAnalystCounts(forward, decRows, nowDec).map(r => r.analysts), [33, 35, 33, 25, 14, 6, 2]);
  assert.equal(mapFiscalAnalystCounts(forward, decRows, Date.UTC(2026, 4, 1))[0].analysts, 35);
});

test('Bloomberg analyst summary, BEST_ANALYST_RECS_BULK parsing, 40-row cap, and priceCompany upside repricing', async t => {
  assert.equal(mapBloombergRatingBucket('Overweight', 5), 'buy');
  assert.equal(mapBloombergRatingBucket('Market Outperform', 4), 'buy');
  assert.equal(mapBloombergRatingBucket('Equal-Weight', 3), 'hold');
  assert.equal(mapBloombergRatingBucket('Underperform', 2), 'sell');
  assert.equal(mapBloombergRatingBucket('Unusual Word', 5), 'buy');
  assert.equal(mapBloombergRatingBucket('Unusual Word', 2), 'sell');
  assert.equal(mapBloombergRatingBucket('Unusual Word', 3), 'hold');

  const summary = parseAnalystSummary({
    TOT_BUY_REC: 30, TOT_HOLD_REC: 8, TOT_SELL_REC: 2, TOT_ANALYST_REC: 40,
    EQY_REC_CONS: 4.5, BEST_TARGET_PRICE: 150, BEST_TARGET_MEDIAN: 152, BEST_TARGET_HI: 180, BEST_TARGET_LO: 110,
  }, 125);
  assert.deepEqual(summary, {
    buy: 30, hold: 8, sell: 2, total: 40, consensus: 4.5,
    targetMean: 150, targetMedian: 152, targetHigh: 180, targetLow: 110, upsidePct: 20,
  });

  // Bulk parsing: newest first, drops blank firm, keeps provider word and mapped bucket.
  const bulk = parseAnalystBrokers([
    { 'Firm Name': 'Older Firm', Analyst: 'A. One', Recommendation: 'Hold', Rating: 3, 'Target Price': 120, Date: '2026-10-01', 'Action Code': 'Maintain' },
    { 'Firm Name': '', Recommendation: 'Buy', Date: '2026-12-09' },
    { 'Firm Name': 'Newest Firm', Analyst: 'B. Two', Recommendation: 'Overweight', Rating: 5, 'Target Price': 160, Date: '2026-12-08', 'Action Code': 'Upgrade' },
  ]);
  assert.equal(bulk.brokerCount, 2);
  assert.equal(bulk.brokers[0].firm, 'Newest Firm');
  assert.equal(bulk.brokers[0].bucket, 'buy');
  assert.equal(bulk.brokers[0].rating, 'Overweight');
  assert.equal(bulk.brokers[1].firm, 'Older Firm');

  // End-to-end with blank CY counts filled from 1FY..6FY and > 40 brokers capped at 40.
  const blankCy = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('blank-cy-counts'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => blankCy.close());
  const company = await blankCy.company('CTSO HK Equity');
  assert.deepEqual(company.forward.map(r => r.analysts), [16, 18, 16, 12, 9, 5, 3], 'NTM and CY2026..CY2031 counts filled from 1FY..6FY');
  assert.equal(company.analysts.summary.buy, 9);
  assert.equal(company.analysts.summary.targetMean, 50);
  assert.equal(company.analysts.summary.targetMedian, 51);
  assert.equal(company.analysts.summary.targetHigh, 60);
  assert.equal(company.analysts.summary.targetLow, 40);
  assert.ok(Math.abs(company.analysts.summary.upsidePct - ((50 - 18.02) / 18.02) * 100) < 0.01);
  assert.equal(company.analysts.brokers.length, 4);
  assert.equal(company.analysts.brokers[0].firm, 'Cedar & Pine Capital', 'newest date first');
  assert.equal(company.analysts.brokers[0].bucket, 'sell');
  assert.equal(company.analysts.brokers[0].rating, 'Underperform');
  assert.equal(company.analysts.summary.targetCount, 4);
  assert.equal(company.analysts.summary.targetAnalysts, 4);
  assert.equal(company.analysts.summary.consensus4w, 4.1);
  assert.ok(Number.isFinite(company.analysts.summary.ltmReturnPct), 'LTM return computed from 52w history');
  assert.equal(company.analysts.history.length, 105, '2Y weekly BDH history');
  assert.equal(company.analysts.historyMonthly.length, 60, '5Y monthly BDH history');

  // anrHistoryRequest uses ACTUAL adjustment for WEEKLY and MONTHLY.
  assert.equal(anrHistoryRequest('WEEKLY', '2026-12-11', 'USD').adjustment, 'ACTUAL');
  assert.equal(anrHistoryRequest('MONTHLY', '2026-12-11', 'USD').period, 'MONTHLY');
  assert.equal(parseAnrHistory([{ date: '2026-12-01', TOT_BUY_REC: 10, TOT_HOLD_REC: 3, TOT_SELL_REC: 1, BEST_TARGET_PRICE: 50, PX_LAST: 40, EQY_REC_CONS: 4.3 }])[0].target, 50);

  // priceCompany recomputes upsidePct and ltmReturnPct when a fresher quote arrives.
  const repriced = priceCompany(company, { symbol: 'CTSO HK Equity', last: 25, currency: 'HKD' });
  assert.equal(repriced.analysts.summary.upsidePct, 100);
  assert.ok(repriced.analysts.summary.ltmReturnPct > company.analysts.summary.ltmReturnPct, 'LTM return updates on fresh price');

  // Over 40 broker rows are capped at 40 while brokerCount records the provider total.
  const many = createBloombergProvider({ findPython: async () => ['python-fixture'], spawn: fakeSpawn('many-brokers'), probe: async () => true,
    now: () => Date.UTC(2026, 11, 10, 8, 0, 0) });
  t.after(() => many.close());
  const capped = await many.company('CTSO HK Equity');
  assert.equal(capped.analysts.brokers.length, 40);
  assert.equal(capped.analysts.brokerCount, 55);
  assert.equal(capped.analysts.brokers[0].date, '2026-12-10');
});
