// Index charts on free keys (2026-12-11; docs/markets.md 'Index charts on free plans'):
// - 3-month daily close chart (page 1 when an index lacks free intraday bars),
// - 'Today' ETF stand-in page right after it for major US indices (^GSPC/SPX -> SPY, ^NDX/NDX -> QQQ,
//   ^IXIC -> QQQ labelled Nasdaq 100 ETF, ^DJI/INDU -> DIA; none for HSI),
// - unchanged behaviour when real index intraday exists (Bloomberg, FMP paid, Demo) or for stocks,
// - index quote page hides non-applicable fields (never 'Mkt cap 0'),
// - daily history caching for the UTC day and credit/call counting,
// - nine-language fit on the glasses at every font setting and phone SVG rendering.
// Invented fixtures only: no real market prices, keys or paths.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadCompanyModules } from './markets-company-load.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const mods = loadCompanyModules({ URL, AbortSignal });
const { i18n, markets, axes, intraday, company, glasses, phoneCompany, twelve, fmp, combined, fine } = mods;
const plain = v => JSON.parse(JSON.stringify(v));

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const loadDesk = () => {
  const exports = {};
  const map = {
    './markets-twelve-data': twelve,
    './markets-fmp': fmp,
    './markets-combined': combined,
    './markets-lookup': mods.imports['./markets-lookup'],
    './markets-voice-directory': mods.imports['./markets-voice-directory'],
    './phone-key-field': mods.imports['./phone-key-field'],
    './share': mods.imports['./share'],
  };
  vm.runInNewContext(transpile('markets-desk.ts'), {
    exports, Intl, URL, AbortSignal, require: name => {
      if (!(name in map)) throw new Error(`unexpected require ${name}`);
      return map[name];
    },
  });
  return exports;
};

const loadPhoneMarkets = () => {
  const exports = {};
  const map = {
    './i18n': i18n,
    './markets': markets,
    './markets-company': company,
    './markets-twelve-data': twelve,
    './markets-fmp': fmp,
    './markets-combined': combined,
    './phone-company': phoneCompany,
    './phone-key-field': mods.imports['./phone-key-field'],
    './share': mods.imports['./share'],
    './markets-read': mods.imports['./markets-read'],
    './markets-lookup': mods.imports['./markets-lookup'],
    './markets-asset-class': mods.imports['./markets-asset-class'],
  };
  vm.runInNewContext(transpile('phone-markets.ts'), {
    exports, Intl, URL, AbortSignal, require: name => {
      if (!(name in map)) throw new Error(`unexpected require ${name}`);
      return map[name];
    },
  });
  return exports;
};

const deskMod = loadDesk();
const phoneMarketsMod = loadPhoneMarkets();

const NOW = Date.parse('2026-12-11T16:30:00Z');

// Generate ~63 invented trading days (weekdays over 3 months ending 2026-12-10).
function inventedDailyRows(base = 5100, step = 4.2, count = 63, fmpShape = true) {
  const rows = [];
  const d = new Date('2026-12-10T12:00:00Z');
  while (rows.length < count) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      const idx = count - 1 - rows.length;
      const wave = Math.sin(idx * 0.27) * 35 + Math.cos(idx * 0.13) * 18;
      const price = Math.round((base + idx * step + wave) * 100) / 100;
      const date = d.toISOString().slice(0, 10);
      rows.push(fmpShape
        ? { symbol: '^GSPC', date, price, volume: 0 }
        : { datetime: date, open: String(price - 5), high: String(price + 12), low: String(price - 14), close: String(price), volume: '0' });
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return rows; // newest first, matching FMP and Twelve Data responses
}

// Invented 5-minute intraday bars for an ETF stand-in (e.g. SPY) or stock/index.
function inventedIntradayTd(symbol, base = 512, count = 24) {
  const start = Date.parse('2026-12-11T14:30:00Z');
  const values = [];
  for (let i = count - 1; i >= 0; i--) {
    const t = new Date(start + i * 5 * 60_000).toISOString().slice(0, 19).replace('T', ' ');
    const close = Math.round((base + i * 0.18 + Math.sin(i * 0.45) * 0.9) * 100) / 100;
    values.push({ datetime: t, open: String(close - 0.2), high: String(close + 0.35), low: String(close - 0.3), close: String(close) });
  }
  values.push({ datetime: '2026-12-10 20:55:00', open: String(base - 1), high: String(base), low: String(base - 2), close: String(base - 1.2) });
  return { meta: { symbol, currency: 'USD', exchange_timezone: 'America/New_York' }, values };
}

function inventedIntradayFmp(base = 5120, count = 20) {
  const rows = [];
  for (let i = count - 1; i >= 0; i--) {
    const hh = 9 + Math.floor((30 + i * 5) / 60);
    const mm = (30 + i * 5) % 60;
    const date = `2026-12-11 ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;
    const close = Math.round((base + i * 1.5 + Math.sin(i * 0.4) * 6) * 100) / 100;
    rows.push({ date, open: close - 2, high: close + 4, low: close - 3, close });
  }
  rows.push({ date: '2026-12-10 15:55:00', open: base - 15, high: base - 8, low: base - 20, close: base - 12 });
  return rows;
}

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get: async k => map.get(k) ?? '',
    set: async (k, v) => { map.set(k, v); },
    dump: () => Object.fromEntries(map),
  };
}

function makeDesk({ provider = 'twelve-fmp', fmpFree = true, tdFree = true, clock = () => NOW, fmpDailySymbols = ['^GSPC', '^IXIC', '^DJI', '^NDX', '^HSI'], tdDailySymbols = [] } = {}) {
  const calls = [];
  const fmpDaily = inventedDailyRows(5050, 4.5, 63, true);
  const tdDaily = inventedDailyRows(5050, 4.5, 63, false);

  const fakeFetch = async url => {
    const u = new URL(String(url));
    calls.push({ host: u.host, path: u.pathname, params: Object.fromEntries(u.searchParams) });

    if (u.host === 'api.twelvedata.com') {
      const sym = u.searchParams.get('symbol') ?? '';
      const interval = u.searchParams.get('interval') ?? '';
      if (u.pathname === '/quote') {
        if (sym === 'NWTQ') {
          return Response.json({ symbol: 'NWTQ', name: 'Northwind Quest', close: '84.50', currency: 'USD', change: '1.20', percent_change: '1.44', previous_close: '83.30', open: '83.80', high: '85.10', low: '83.40', last_quote_at: Math.floor(clock() / 1000) });
        }
        return Response.json({ status: 'error', code: 403, message: 'This symbol is exclusively available with Pro plan.' });
      }
      if (u.pathname === '/time_series') {
        if (interval === '5min') {
          if (['SPY', 'QQQ', 'DIA', 'NWTQ'].includes(sym)) {
            return Response.json(inventedIntradayTd(sym, sym === 'SPY' ? 512 : sym === 'QQQ' ? 430 : sym === 'DIA' ? 395 : 84));
          }
          if (!tdFree) return Response.json(inventedIntradayTd(sym, 5120));
          return Response.json({ status: 'error', code: 403, message: 'This symbol is exclusively available with Pro plan.' });
        }
        if (interval === '1day') {
          if (tdDailySymbols.includes(sym) || !tdFree) {
            return Response.json({ meta: { symbol: sym, currency: 'USD' }, values: tdDaily });
          }
          return Response.json({ status: 'error', code: 403, message: 'This symbol is exclusively available with Pro plan.' });
        }
      }
      return Response.json({ status: 'error', code: 404, message: 'not found' }, { status: 404 });
    }

    if (u.host === 'financialmodelingprep.com') {
      const sym = u.searchParams.get('symbol') ?? '';
      if (u.pathname === '/stable/quote') {
        const names = { '^GSPC': 'S&P 500', '^IXIC': 'NASDAQ Composite', '^NDX': 'NASDAQ 100', '^DJI': 'Dow Jones Industrial Average', '^HSI': 'Hang Seng Index', NWTQ: 'Northwind Quest Inc' };
        const prices = { '^GSPC': 5340.25, '^IXIC': 16820.1, '^NDX': 18940.5, '^DJI': 40210.8, '^HSI': 19450.0, NWTQ: 84.5 };
        if (sym in names) {
          return Response.json([{
            symbol: sym,
            name: names[sym],
            price: prices[sym],
            change: 24.5,
            changePercentage: 0.46,
            previousClose: prices[sym] - 24.5,
            open: prices[sym] - 10,
            dayHigh: prices[sym] + 15,
            dayLow: prices[sym] - 22,
            volume: 0,
            marketCap: sym.startsWith('^') ? 0 : 12_300_000_000,
            timestamp: Math.floor(clock() / 1000),
            exchange: sym === '^HSI' ? 'HKSE' : 'INDEX',
            currency: sym === '^HSI' ? 'HKD' : 'USD',
          }]);
        }
        return Response.json([]);
      }
      if (u.pathname === '/stable/historical-chart/5min') {
        if (fmpFree) return new Response('Restricted Endpoint: not available under your current subscription', { status: 402 });
        return Response.json(inventedIntradayFmp(5340));
      }
      if (u.pathname === '/stable/historical-price-eod/light') {
        if (fmpDailySymbols.includes(sym)) {
          return Response.json(fmpDaily.map(r => ({ ...r, symbol: sym })));
        }
        return new Response('Restricted Endpoint: not available under your current subscription', { status: 402 });
      }
      return Response.json([]);
    }

    throw new Error(`unexpected host ${u.host}`);
  };

  const storage = makeMemoryStorage({
    'markets-source': provider,
    'markets-twelve-key': provider === 'fmp' ? '' : 'invented-td-key',
    'markets-fmp-key': provider === 'twelve-data' ? '' : 'invented-fmp-key',
  });
  const stubBridge = {
    settings: async () => ({ ok: true, provider: 'bloomberg', watchlist: [], watchlists: {}, providers: [], max: 30 }),
    saveSettings: async () => ({ ok: true, provider: 'bloomberg', watchlist: [], watchlists: {}, providers: [], max: 30 }),
    quotes: async () => { throw new Error('markets-needs-bridge'); },
    detail: async () => { throw new Error('markets-needs-bridge'); },
  };
  const desk = deskMod.createDeskMarkets(storage, stubBridge, () => false, fakeFetch, clock);
  return { desk, calls, storage };
}

test('stand-in mapping covers major US indices accurately and skips HSI and stocks', () => {
  i18n.setLang('en');
  for (const sym of ['^GSPC', 'SPX', 'SPX Index', '^SPX']) {
    const s = intraday.indexStandIn(sym);
    assert.deepEqual(plain(s), { etf: 'SPY', indexName: 'S&P 500', exact: true }, sym);
    assert.equal(markets.standInHeader(s), 'Today via SPY (tracks the S&P 500)');
  }
  for (const sym of ['^NDX', 'NDX', 'NDX Index']) {
    const s = intraday.indexStandIn(sym);
    assert.deepEqual(plain(s), { etf: 'QQQ', indexName: 'Nasdaq 100', exact: true }, sym);
    assert.equal(markets.standInHeader(s), 'Today via QQQ (tracks the Nasdaq 100)');
  }
  for (const sym of ['^IXIC', 'IXIC', 'CCMP Index']) {
    const s = intraday.indexStandIn(sym);
    assert.deepEqual(plain(s), { etf: 'QQQ', indexName: 'Nasdaq 100', exact: false }, sym);
    // ^IXIC must be labelled as Nasdaq 100 ETF, never Nasdaq Composite.
    const header = markets.standInHeader(s);
    assert.equal(header, 'Today via QQQ (Nasdaq 100 ETF)');
    assert.ok(!/Composite/i.test(header));
  }
  for (const sym of ['^DJI', 'DJI', 'INDU', 'INDU Index']) {
    const s = intraday.indexStandIn(sym);
    assert.deepEqual(plain(s), { etf: 'DIA', indexName: 'Dow Jones', exact: true }, sym);
    assert.equal(markets.standInHeader(s), 'Today via DIA (tracks the Dow Jones)');
  }
  for (const noStandIn of ['^HSI', 'HSI', 'HSI Index', '^FTSE', '^N225', 'DEMO500 Index', 'AAPL', 'MSFT', '0700.HK', 'IBM US Equity']) {
    assert.equal(intraday.indexStandIn(noStandIn), null, noStandIn);
  }
  assert.equal(intraday.isMarketIndex('^HSI'), true);
  assert.equal(intraday.isMarketIndex('HSI'), true);
  assert.equal(intraday.isMarketIndex('SPX'), true);
  assert.equal(intraday.isMarketIndex('AAPL'), false);
  assert.equal(company.companyCandidate('SPX'), false);
  assert.equal(company.companyCandidate('HSI'), false);
  assert.equal(company.companyCandidate('AAPL'), true);
});

test('index on free plans (Combined FMP + Twelve Data): page 1 daily 3-month chart + page 2 ETF stand-in + clean quote page', async () => {
  i18n.setLang('en');
  const { desk, calls } = makeDesk({ provider: 'twelve-fmp', fmpFree: true, tdFree: true });
  await desk.init();

  const sec = await company.readMarketSecurity(desk.source, '^GSPC', 'twelve-fmp', false);
  assert.equal(sec.intraday, undefined, 'no real index intraday on free keys');
  assert.ok(sec.daily, 'daily 3-month chart fetched from FMP free EOD');
  assert.equal(sec.daily.source, 'FMP');
  assert.equal(sec.daily.months, 3);
  assert.equal(sec.daily.points.length, 63);
  assert.equal(markets.dailyHeader(sec.daily), 'S&P 500 · daily, 3 months');

  assert.ok(sec.standIn, 'ETF stand-in fetched from Twelve Data free intraday');
  assert.equal(sec.standIn.standIn.etf, 'SPY');
  assert.equal(sec.standIn.series.symbol, 'SPY');
  assert.equal(sec.standIn.series.source, 'Twelve Data');

  // Glasses lead pages: page 1 daily chart, page 2 'Today via SPY (tracks the S&P 500)'.
  const lead = company.tickerLeadPages(sec, 'twelve-fmp');
  assert.equal(lead.length, 2);
  assert.equal(lead[0].kind, 'daily');
  assert.match(lead[0].footer, /^Data powered by FMP · /);
  assert.equal(lead[1].kind, 'intraday');
  assert.equal(lead[1].heading, 'Today via SPY (tracks the S&P 500)');
  assert.match(lead[1].footer, /^Source: Twelve Data · /);

  // Index quote page: never prints 'Mkt cap 0'.
  const quoteLines = markets.detailLines(sec.detail, NOW);
  assert.ok(quoteLines.every(line => !/Mkt cap/i.test(line)), `unexpected Mkt cap in: ${quoteLines.join(' | ')}`);
  assert.ok(quoteLines.every(line => !/P\/E|Shares/i.test(line)));

  // Credits counted in both providers' daily counters.
  assert.ok(desk.creditsToday('fmp') >= 3, 'FMP quote + intraday 402 + daily EOD counted');
  assert.equal(desk.creditsToday('twelve-data'), 1, 'Twelve Data SPY intraday counted');
  assert.ok(calls.some(c => c.path === '/stable/historical-price-eod/light' && c.params.symbol === '^GSPC'));
  assert.ok(calls.some(c => c.path === '/time_series' && c.params.symbol === 'SPY' && c.params.interval === '5min'));
});

test('^IXIC stand-in labels QQQ as Nasdaq 100 ETF, not Composite', async () => {
  i18n.setLang('en');
  const { desk } = makeDesk({ provider: 'twelve-fmp', fmpFree: true, tdFree: true });
  await desk.init();

  const sec = await company.readMarketSecurity(desk.source, '^IXIC', 'twelve-fmp', false);
  assert.ok(sec.daily);
  assert.ok(sec.standIn);
  assert.equal(sec.standIn.standIn.etf, 'QQQ');
  const lead = company.tickerLeadPages(sec, 'twelve-fmp');
  assert.equal(lead.length, 2);
  assert.equal(lead[1].heading, 'Today via QQQ (Nasdaq 100 ETF)');
  assert.ok(!/Composite/i.test(lead[1].heading));
});

test('HSI (^HSI) gets daily chart and skips stand-in page without requesting or mentioning an ETF', async () => {
  i18n.setLang('en');
  const { desk, calls } = makeDesk({ provider: 'twelve-fmp', fmpFree: true, tdFree: true });
  await desk.init();

  const sec = await company.readMarketSecurity(desk.source, '^HSI', 'twelve-fmp', false);
  assert.equal(sec.intraday, undefined);
  assert.ok(sec.daily, 'daily chart served for ^HSI');
  assert.equal(sec.standIn, undefined, 'no stand-in for HSI');
  assert.equal(sec.standInError, undefined);
  const lead = company.tickerLeadPages(sec, 'twelve-fmp');
  assert.equal(lead.length, 1);
  assert.equal(lead[0].kind, 'daily');
  // Twelve Data was never called for any ETF stand-in.
  assert.equal(calls.filter(c => c.host === 'api.twelvedata.com').length, 0);
});

test('index with real intraday (FMP paid or Bloomberg bridge) is unchanged: intraday page 1, no daily, no stand-in', async () => {
  i18n.setLang('en');
  // 1. FMP Starter/paid serving ^GSPC intraday directly:
  const { desk, calls } = makeDesk({ provider: 'fmp', fmpFree: false });
  await desk.init();
  const paid = await company.readMarketSecurity(desk.source, '^GSPC', 'fmp', false);
  assert.ok(paid.intraday, 'real index intraday returned');
  assert.equal(paid.daily, undefined, 'no daily chart fetched');
  assert.equal(paid.standIn, undefined, 'no stand-in fetched');
  assert.equal(calls.some(c => c.path.includes('historical-price-eod')), false);
  assert.equal(calls.some(c => c.params.symbol === 'SPY'), false);
  const lead = company.tickerLeadPages(paid, 'fmp');
  assert.equal(lead.length, 1);
  assert.equal(lead[0].kind, 'intraday');
  assert.equal(lead[0].heading, undefined);

  // 2. Bloomberg bridge serving SPX Index intraday directly:
  let dailyCalled = 0;
  const intradaySymbols = [];
  const bbgSource = {
    settings: async () => ({ ok: true, provider: 'bloomberg', watchlist: ['SPX Index'], watchlists: {}, providers: [], max: 30 }),
    saveSettings: async () => ({ ok: true, provider: 'bloomberg', watchlist: ['SPX Index'], watchlists: {}, providers: [], max: 30 }),
    quotes: async () => ({ ok: true, provider: 'bloomberg', source: 'Bloomberg', delayNote: '', asOf: new Date(NOW).toISOString(), items: [] }),
    detail: async () => ({
      ok: true, provider: 'bloomberg', source: 'Bloomberg', delayNote: '', asOf: new Date(NOW).toISOString(),
      symbol: 'SPX Index', quote: { symbol: 'SPX Index', name: 'S&P 500 Index', last: 5340.25, currency: 'USD', marketCap: 0 },
    }),
    intraday: async sym => {
      intradaySymbols.push(sym);
      return {
        symbol: sym, source: 'Bloomberg', asOf: new Date(NOW).toISOString(), session: '2026-12-11',
        live: true, intervalMin: 5, points: [{ t: '2026-12-11T14:30:00Z', close: 5330 }, { t: '2026-12-11T16:00:00Z', close: 5340.25 }],
        previousClose: 5315, last: 5340.25,
      };
    },
    daily: async () => { dailyCalled++; throw new Error('should not be called'); },
  };
  const bbg = await company.readMarketSecurity(bbgSource, 'SPX Index', 'bloomberg', false);
  assert.ok(bbg.intraday);
  assert.equal(bbg.daily, undefined);
  assert.equal(bbg.standIn, undefined);
  assert.equal(dailyCalled, 0);
  assert.deepEqual(intradaySymbols, ['SPX Index']);
});

test('stocks are unchanged: never fetch daily history or ETF stand-ins, keep positive market cap', async () => {
  i18n.setLang('en');
  const { desk, calls } = makeDesk({ provider: 'fmp', fmpFree: true });
  await desk.init();

  const stock = await company.readMarketSecurity(desk.source, 'NWTQ', 'fmp', false);
  assert.equal(stock.daily, undefined, 'stock does not fall back to daily');
  assert.equal(stock.standIn, undefined, 'stock has no stand-in');
  assert.equal(stock.intradayError, 'fmp-plan');
  assert.equal(calls.some(c => c.path.includes('historical-price-eod')), false);
  const lines = markets.detailLines(stock.detail, NOW);
  assert.ok(lines.some(line => /Mkt cap 12\.3B/.test(line)), 'positive stock market cap stays visible');
});

test('index quote page hides marketCap 0, positive index marketCap, shares and P/E', () => {
  i18n.setLang('en');
  const baseDetail = {
    ok: true, provider: 'fmp', source: 'FMP', delayNote: 'Delay depends on your FMP plan.',
    asOf: new Date(NOW).toISOString(),
    symbol: '^GSPC',
    quote: {
      symbol: '^GSPC', name: 'S&P 500', last: 5340.25, change: 24.5, changePct: 0.46,
      currency: 'USD', time: new Date(NOW).toISOString(), marketCap: 0, previousClose: 5315.75,
      open: 5320, high: 5355, low: 5310,
    },
    estimates: {
      currency: 'USD',
      years: [{ label: 'FY1', eps: 250, pe: 21.3 }],
    },
  };
  const lines = markets.detailLines(baseDetail, NOW);
  assert.ok(lines.every(line => !/Mkt cap/i.test(line)), lines.join('\n'));
  assert.ok(lines.every(line => !/P\/E|EPS|Consensus|Shares/i.test(line)), lines.join('\n'));

  // Even a stock with marketCap: 0 never prints 'Mkt cap 0'.
  const zeroCapStock = {
    ...baseDetail,
    symbol: 'NWTQ',
    quote: { ...baseDetail.quote, symbol: 'NWTQ', name: 'Northwind Quest', marketCap: 0 },
    estimates: undefined,
  };
  const stockLines = markets.detailLines(zeroCapStock, NOW);
  assert.ok(stockLines.every(line => !/Mkt cap 0/i.test(line)), stockLines.join('\n'));

  // FMP normalizeFmpQuote strips marketCap on indices and zero marketCap.
  const normIdx = fmp.normalizeFmpQuote({ price: 5340, marketCap: 0, name: 'S&P 500' }, '^GSPC', new Date(NOW).toISOString());
  assert.equal(normIdx.marketCap, undefined);
  const normZero = fmp.normalizeFmpQuote({ price: 10, marketCap: 0, name: 'Zero Cap' }, 'ZERO', new Date(NOW).toISOString());
  assert.equal(normZero.marketCap, undefined);
});

test('daily history caches for the UTC day (reopened index costs 0 calls) and refreshes next UTC day', async () => {
  let clockMs = Date.parse('2026-12-11T16:30:00Z');
  const { desk, calls } = makeDesk({ provider: 'fmp', fmpFree: true, clock: () => clockMs });
  await desk.init();

  // First open: quote + intraday 402 + daily EOD + SPY intraday 402.
  const first = await company.readMarketSecurity(desk.source, '^GSPC', 'fmp', false);
  assert.ok(first.daily);
  assert.equal(first.standIn, undefined, 'FMP free has no SPY intraday, so stand-in is skipped quietly');
  const eodCalls1 = calls.filter(c => c.path === '/stable/historical-price-eod/light').length;
  assert.equal(eodCalls1, 1);
  const callsAfterFirst = desk.creditsToday('fmp');

  // Reopen 3 hours later on the same UTC day: daily AND intraday plan-block are cached!
  clockMs += 3 * 3_600_000;
  const secondDaily = await desk.source.daily('^GSPC');
  assert.equal(secondDaily, first.daily, 'same-day daily cache hit');
  assert.equal(calls.filter(c => c.path === '/stable/historical-price-eod/light').length, 1);
  assert.equal(desk.creditsToday('fmp'), callsAfterFirst, '0 extra FMP calls on cached daily reopen');

  // Reopening full security same day: only quote refreshes after 1 min, 0 extra daily or blocked intraday calls.
  const beforeReopen = calls.length;
  const reopened = await company.readMarketSecurity(desk.source, '^GSPC', 'fmp', false);
  assert.ok(reopened.daily);
  const newCalls = calls.slice(beforeReopen);
  assert.equal(newCalls.filter(c => c.path === '/stable/historical-price-eod/light').length, 0);
  assert.equal(newCalls.filter(c => c.path === '/stable/historical-chart/5min').length, 0);

  // Next UTC day: cache expires, fetches fresh daily history and counts in new day's counter.
  clockMs = Date.parse('2026-12-12T15:00:00Z');
  const nextDay = await desk.source.daily('^GSPC');
  assert.notEqual(nextDay, first.daily);
  assert.equal(calls.filter(c => c.path === '/stable/historical-price-eod/light').length, 2);
  assert.equal(desk.creditsToday('fmp'), 1, 'new UTC day counter starts at 1');

  // Twelve Data daily caching + credit counting too (when a plan serves 1day):
  let tdClock = Date.parse('2026-12-11T16:30:00Z');
  const tdSetup = makeDesk({ provider: 'twelve-data', tdFree: true, tdDailySymbols: ['HSI'], clock: () => tdClock });
  await tdSetup.desk.init();
  const td1 = await tdSetup.desk.source.daily('HSI');
  assert.equal(td1.source, 'Twelve Data');
  assert.equal(tdSetup.desk.creditsToday('twelve-data'), 1);
  const td2 = await tdSetup.desk.source.daily('HSI');
  assert.equal(td2, td1, 'Twelve Data daily cached for the UTC day');
  assert.equal(tdSetup.desk.creditsToday('twelve-data'), 1, '0 extra Twelve Data credits on cached reopen');
  tdClock = Date.parse('2026-12-12T14:00:00Z');
  await tdSetup.desk.source.daily('HSI');
  assert.equal(tdSetup.desk.creditsToday('twelve-data'), 1, 'Twelve Data next-day refresh resets daily counter to 1');
});

test('Twelve Data free-only SPX falls back to SPY stand-in as page 1, and dailyDateTicks picks month starts', async () => {
  i18n.setLang('en');
  const { desk } = makeDesk({ provider: 'twelve-data', tdFree: true, tdDailySymbols: [] });
  await desk.init();
  const sec = await company.readMarketSecurity(desk.source, 'SPX', 'twelve-data', false);
  assert.equal(sec.daily, undefined);
  assert.ok(sec.standIn);
  assert.equal(sec.standIn.standIn.etf, 'SPY');
  const lead = company.tickerLeadPages(sec, 'twelve-data');
  assert.equal(lead.length, 1);
  assert.equal(lead[0].kind, 'intraday');
  assert.equal(lead[0].heading, 'Today via SPY (tracks the S&P 500)');

  // dailyDateTicks over 3 months picks first, 1 Oct, 1 Nov, 1 Dec, last.
  const first = Date.parse('2026-09-11T12:00:00Z');
  const last = Date.parse('2026-12-10T12:00:00Z');
  const ticks = axes.dailyDateTicks(first, last);
  assert.equal(ticks[0], first);
  assert.equal(ticks.at(-1), last);
  assert.deepEqual([...ticks].map(ms => new Date(ms).toISOString().slice(0, 10)), [
    '2026-09-11', '2026-10-01', '2026-11-01', '2026-12-01', '2026-12-10',
  ]);
  assert.deepEqual([...axes.dailyDateTicks(first, first)], [first]);
});

test('phone renders daily 3-month chart + stand-in intraday chart with non-overlapping axes and no Mkt cap 0', async () => {
  i18n.setLang('en');
  const { desk } = makeDesk({ provider: 'twelve-fmp', fmpFree: true, tdFree: true });
  await desk.init();
  const sec = await company.readMarketSecurity(desk.source, '^GSPC', 'twelve-fmp', false);

  const doc = parseHTML('<html><body></body></html>').document;
  const dailyEl = phoneCompany.renderDailyPanel(doc, sec.daily, 'twelve-fmp', 340);
  assert.equal(dailyEl.querySelector('figcaption').textContent, 'S&P 500 · daily, 3 months');
  assert.ok(dailyEl.querySelector('polyline.cv-intraday-line'));
  assert.equal(dailyEl.querySelector('line.cv-intraday-baseline'), null, 'no previous-close line on daily chart');
  const dailyX = [...dailyEl.querySelectorAll('text.cv-tick')].map(n => n.textContent);
  assert.ok(dailyX.length >= 2 && dailyX.length <= 5, `date ticks: ${dailyX.join(', ')}`);
  const dailyY = [...dailyEl.querySelectorAll('text.cv-y')].map(n => n.textContent);
  assert.ok(dailyY.length >= 3 && dailyY.length <= 5);
  assert.match(dailyEl.querySelector('.cv-source').textContent, /^Source: FMP · /);

  const standInEl = phoneCompany.renderIntradayPanel(
    doc, sec.standIn.series, 'twelve-fmp', 340, undefined, markets.standInHeader(sec.standIn.standIn),
  );
  assert.equal(standInEl.querySelector('figcaption').textContent, 'Today via SPY (tracks the S&P 500)');
  assert.ok(standInEl.querySelector('polyline.cv-intraday-line'));
  assert.ok(standInEl.querySelector('line.cv-intraday-baseline'), 'previous-close dashed line kept on Today stand-in');
  assert.match(standInEl.querySelector('.cv-source').textContent, /^Source: Twelve Data · /);

  // End-to-end phone Markets card panel opens both charts before quote lines and hides Mkt cap 0.
  // The app's own page: the Markets card and Settings > Markets (worker markets-settings-finish, 2026-12-11) need its ids.
  const cardDoc = parseHTML(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8')).document;
  await desk.source.saveSettings({ watchlist: ['^GSPC'] });
  const card = phoneMarketsMod.createPhoneMarkets({
    offered: () => true,
    source: () => desk.source,
    changed: () => {},
    keySaved: () => true,
    creditsToday: id => desk.creditsToday(id),
  }, cardDoc);
  card.render(true, false, true);
  await new Promise(r => setTimeout(r, 20));
  card.showSecurity('^GSPC', Promise.resolve(sec));
  await new Promise(r => setTimeout(r, 20));
  const panel = cardDoc.getElementById('mkt-co--gspc');
  assert.ok(panel, 'phone panel mounted for ^GSPC');
  const captions = [...panel.querySelectorAll('figcaption')].map(n => n.textContent);
  assert.deepEqual(captions, ['S&P 500 · daily, 3 months', 'Today via SPY (tracks the S&P 500)']);
  assert.ok(!/Mkt cap 0/i.test(panel.textContent));
});

test('nine languages fit the glasses rows at every font setting for daily and stand-in pages', () => {
  const dailySeries = fmp.normalizeFmpDaily(inventedDailyRows(5050, 4.5, 63, true), '^GSPC', NOW, { name: 'S&P 500', currency: 'USD' });
  const spySeries = twelve.normalizeTwelveDataIntraday(inventedIntradayTd('SPY', 512), 'SPY', NOW);
  const qqqSeries = twelve.normalizeTwelveDataIntraday(inventedIntradayTd('QQQ', 430), 'QQQ', NOW);
  const diaSeries = twelve.normalizeTwelveDataIntraday(inventedIntradayTd('DIA', 395), 'DIA', NOW);

  const standIns = [
    { standIn: intraday.indexStandIn('^GSPC'), series: spySeries },
    { standIn: intraday.indexStandIn('^NDX'), series: qqqSeries },
    { standIn: intraday.indexStandIn('^IXIC'), series: qqqSeries },
    { standIn: intraday.indexStandIn('^DJI'), series: diaSeries },
  ];

  for (const lang of i18n.LANGS) {
    i18n.setLang(lang);
    const dailyFooter = markets.dailySource(dailySeries, 'twelve-fmp');
    const dailyPage = { kind: 'daily', series: dailySeries, footer: dailyFooter };
    const dailyHeading = '^GSPC · S&P 500';
    for (const font of fine.FINE_FONTS) {
      const picked = glasses.companyPageFont(dailyPage, font, dailyFooter);
      assert.equal(glasses.companyPageFits(dailyPage, picked, dailyFooter), true, `${lang} daily ${font} -> ${picked}`);
      const tiles = glasses.renderCompanyPage(dailyPage, font, 15, 0, 3, dailyFooter, dailyHeading);
      assert.equal(tiles.length, 4);
      assert.ok(tiles.every(tile => tile.length === 288 * 144));
    }
    for (const { standIn, series } of standIns) {
      const footer = markets.intradaySource(series, 'twelve-fmp');
      const heading = markets.standInHeader(standIn);
      assert.ok(heading.includes(standIn.etf), `${lang} standIn header includes ${standIn.etf}: ${heading}`);
      const page = { kind: 'intraday', series, heading, footer };
      for (const font of fine.FINE_FONTS) {
        const picked = glasses.companyPageFont(page, font, footer);
        assert.equal(glasses.companyPageFits(page, picked, footer), true, `${lang} standIn ${standIn.etf} ${font} -> ${picked}`);
        const tiles = glasses.renderCompanyPage(page, font, 15, 1, 3, footer, '^GSPC · S&P 500');
        assert.equal(tiles.length, 4);
        assert.ok(tiles.every(tile => tile.length === 288 * 144));
      }
    }
  }
  i18n.setLang('en');
});
