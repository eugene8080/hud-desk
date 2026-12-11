// See docs/markets.md for the unofficial endpoints and Yahoo's terms.
import { buildIntradayView, estimateCurrency, exchangeDate, exchangeZone, MarketsError } from './markets-bloomberg.mjs';

const SOURCE = 'Yahoo Finance';
const DELAY = 'Delays vary by exchange';
const QUERY = 'https://query1.finance.yahoo.com';
const SUMMARY = 'https://query2.finance.yahoo.com';
const MODULES = 'earningsTrend,financialData,recommendationTrend,calendarEvents,earningsHistory,defaultKeyStatistics,incomeStatementHistory';
const SERIES = {
  annualTotalRevenue: 'revenueM', annualOperatingIncome: 'ebitM', annualDilutedEPS: 'eps',
  trailingTotalRevenue: 'revenueM', trailingOperatingIncome: 'ebitM', trailingDilutedEPS: 'eps',
};

export function yahooSymbol(text) {
  if (typeof text !== 'string') return null;
  const symbol = text.trim().toUpperCase();
  return /^\^?[A-Z0-9]+(?:[.-][A-Z0-9]+)*(?:=[A-Z]*)?$/.test(symbol) && symbol.length <= 32 ? symbol : null;
}

const compact = record => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
const populated = record => Object.keys(record).length ? record : undefined;
const raw = value => value && typeof value === 'object' ? value.raw : value;
const num = value => Number.isFinite(raw(value)) ? raw(value) : undefined;
const str = value => typeof raw(value) === 'string' && raw(value).trim() ? raw(value).trim() : undefined;
const millions = value => num(value) === undefined ? undefined : num(value) / 1e6;
const stamp = value => {
  const seconds = num(value);
  return seconds > 0 && seconds < 253402300800 ? new Date(seconds * 1000).toISOString() : undefined;
};
const day = value => {
  const text = str(value);
  return text && /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(Date.parse(text)) ? text : stamp(value)?.slice(0, 10);
};
const rows = value => Array.isArray(value) ? value : [];
const missingSymbol = () => new MarketsError('unknown symbol', 404);
const refused = () => new MarketsError('yahoo-refused', 502);
const limited = () => new MarketsError('yahoo-rate-limit', 429);

function quoteRow(symbol, entry, asOf) {
  if (!entry) return { symbol, error: 'unknown symbol' };
  return compact({
    symbol, asOf, name: str(entry.longName) ?? str(entry.shortName), currency: estimateCurrency(entry.currency),
    last: num(entry.regularMarketPrice), change: num(entry.regularMarketChange), changePct: num(entry.regularMarketChangePercent),
    time: stamp(entry.regularMarketTime), previousClose: num(entry.regularMarketPreviousClose), open: num(entry.regularMarketOpen),
    high: num(entry.regularMarketDayHigh), low: num(entry.regularMarketDayLow), volume: num(entry.regularMarketVolume),
    yearLow: num(entry.fiftyTwoWeekLow), yearHigh: num(entry.fiftyTwoWeekHigh), marketCap: num(entry.marketCap),
    error: num(entry.regularMarketPrice) === undefined ? 'no price' : undefined,
  });
}

function estimateRows(summary) {
  const trend = rows(summary.earningsTrend?.trend);
  return ['+0y', '+1y'].flatMap((period, index) => {
    const row = trend.find(item => item?.period === period);
    if (!row) return [];
    return [compact({ label: `FY${index + 1}`, date: day(row.endDate),
      eps: num(row.earningsEstimate?.avg), epsAnalysts: num(row.earningsEstimate?.numberOfAnalysts),
      revenue: num(row.revenueEstimate?.avg), revenueAnalysts: num(row.revenueEstimate?.numberOfAnalysts),
    })];
  });
}

function nextEarnings(summary) {
  return rows(summary.calendarEvents?.earnings?.earningsDate).map(day).filter(Boolean).sort()[0];
}

function detailEstimates(summary, quote, reportingCurrency) {
  const data = summary.financialData ?? {};
  const currency = estimateCurrency(data.financialCurrency) ?? reportingCurrency ?? quote.currency;
  const years = estimateRows(summary).map(({ date, eps, ...row }) => compact({ ...row, eps, period: date?.slice(0, 7),
    pe: currency === quote.currency && quote.last !== undefined && eps > 0 ? quote.last / eps : undefined,
  })).filter(row => row.eps !== undefined || row.revenue !== undefined);
  const recommendation = rows(summary.recommendationTrend?.trend).find(row => row?.period === '0m');
  const sum = (one, two) => one === undefined && two === undefined ? undefined : (one ?? 0) + (two ?? 0);
  const mean = num(data.recommendationMean);
  const ratings = populated(compact({
    buy: sum(num(recommendation?.strongBuy), num(recommendation?.buy)),
    hold: num(recommendation?.hold), sell: sum(num(recommendation?.sell), num(recommendation?.strongSell)),
    average: mean >= 1 && mean <= 5 ? 6 - mean : undefined,
  }));
  // Targets are in the listing currency, independent of the issuer's reporting currency.
  const targetPrice = num(data.targetMeanPrice);
  const earnings = nextEarnings(summary);
  if (!years.length && !ratings && targetPrice === undefined && !earnings) return undefined;
  return compact({ currency, years: years.length ? years : undefined, ratings, targetPrice, nextEarnings: earnings });
}

function companyView(symbol, quote, summary, series, listing, now) {
  const statistics = summary.defaultKeyStatistics ?? {};
  const financial = summary.financialData ?? {};
  const reportCurrency = estimateCurrency(financial.financialCurrency) ?? estimateCurrency(listing?.financialCurrency);
  const currency = quote.currency ?? reportCurrency;
  const matchingCurrency = !reportCurrency || reportCurrency === currency;
  const annual = new Map(), ltm = {};
  let lastAnnualDate;
  for (const entry of series) {
    const type = entry?.meta?.type?.[0];
    if (!Object.hasOwn(SERIES, type)) continue;
    const field = SERIES[type];
    const trailing = type.startsWith('trailing');
    const figures = rows(entry[type]).filter(point => day(point?.asOfDate)).sort((a, b) => a.asOfDate.localeCompare(b.asOfDate));
    for (const point of trailing ? figures.slice(-1) : figures) {
      const date = point.asOfDate;
      if (!trailing && (!lastAnnualDate || date > lastAnnualDate)) lastAnnualDate = date;
      const pointCurrency = estimateCurrency(point.currencyCode);
      if (pointCurrency ? pointCurrency !== currency : !matchingCurrency) continue;
      const value = field === 'eps' ? num(point.reportedValue) : millions(point.reportedValue);
      if (value === undefined) continue;
      if (trailing) ltm[field] = value;
      else {
        const fiscalYear = Number(date.slice(0, 4));
        const row = annual.get(fiscalYear) ?? { label: `FY${fiscalYear}`, fiscalYear, kind: 'actual' };
        row[field] = value;
        annual.set(fiscalYear, row);
      }
    }
  }
  if (matchingCurrency) {
    // Some series contain only metadata. Fill holes from dated statements when that module has the figure.
    for (const statement of rows(summary.incomeStatementHistory?.incomeStatementHistory)) {
      const date = day(statement?.endDate);
      if (!date) continue;
      if (!lastAnnualDate || date > lastAnnualDate) lastAnnualDate = date;
      const fiscalYear = Number(date.slice(0, 4));
      const fallback = compact({ revenueM: millions(statement.totalRevenue), ebitM: millions(statement.operatingIncome),
        eps: num(statement.dilutedEPS) });
      if (populated(fallback)) annual.set(fiscalYear, { label: `FY${fiscalYear}`, fiscalYear, kind: 'actual', ...fallback, ...annual.get(fiscalYear) });
    }
    ltm.revenueM ??= millions(financial.totalRevenue);
    ltm.eps ??= num(statistics.trailingEps) ?? num(listing?.epsTrailingTwelveMonths);
  }
  const fiscalEnd = day(statistics.lastFiscalYearEnd) ?? lastAnnualDate;
  const fiscalYearEndMonth = fiscalEnd ? Number(fiscalEnd.slice(5, 7)) : undefined;
  const lastFiscalYear = fiscalEnd ? Number(fiscalEnd.slice(0, 4)) : undefined;
  const lastReportedPeriod = day(statistics.mostRecentQuarter) ?? fiscalEnd;
  const forward = [];
  for (const row of matchingCurrency ? estimateRows(summary) : []) {
    const offset = Number(row.label.slice(-1));
    const fiscalYear = row.date ? Number(row.date.slice(0, 4)) : lastFiscalYear && lastFiscalYear + offset;
    if (row.eps !== undefined) forward.push(compact({ label: row.label, period: row.label, eps: row.eps,
      pe: quote.last !== undefined && row.eps > 0 ? quote.last / row.eps : undefined, analysts: row.epsAnalysts }));
    if (fiscalYear && !annual.has(fiscalYear) && (row.eps !== undefined || row.revenue !== undefined)) {
      annual.set(fiscalYear, compact({ label: `FY${fiscalYear}`, fiscalYear, kind: 'estimate', eps: row.eps, revenueM: millions(row.revenue) }));
    }
  }
  const quarters = matchingCurrency && fiscalYearEndMonth ? rows(summary.earningsHistory?.history).flatMap(row => {
    const date = day(row?.quarter);
    const actual = num(row?.epsActual), estimate = num(row?.epsEstimate);
    if (!date || (actual === undefined && estimate === undefined)) return [];
    const month = Number(date.slice(5, 7));
    const year = Number(date.slice(0, 4)) + Number(month > fiscalYearEndMonth);
    const quarter = 4 - Math.round(((fiscalYearEndMonth - month + 12) % 12) / 3);
    if (quarter < 1) return [];
    return [compact({ label: `${year}Q${quarter}`, actual, estimate,
      surprise: actual !== undefined && estimate !== undefined ? actual - estimate : undefined })];
  }).sort((a, b) => a.label.localeCompare(b.label)) : [];
  const sharesM = millions(statistics.sharesOutstanding) ?? millions(listing?.sharesOutstanding);
  const marketCapM = millions(quote.marketCap) ?? (quote.last !== undefined && sharesM !== undefined ? quote.last * sharesM : undefined);
  const debt = num(financial.totalDebt), cash = num(financial.totalCash);
  const netDebtM = matchingCurrency && debt !== undefined && cash !== undefined ? (debt - cash) / 1e6 : undefined;
  const tevM = millions(statistics.enterpriseValue) ?? (marketCapM !== undefined && netDebtM !== undefined ? marketCapM + netDebtM : undefined);
  return compact({
    symbol, source: SOURCE, delayNote: DELAY, asOf: new Date(now).toISOString(), units: 'millions', currency,
    name: quote.name, fiscalYearEndMonth, lastFiscalYear, lastReportedPeriod, nextEarnings: nextEarnings(summary),
    valuation: populated(compact({ price: quote.last, sharesM, marketCapM, netDebtM, tevM })),
    forward: forward.length ? forward : undefined, quarters: quarters.length ? quarters : undefined,
    annual: annual.size ? [...annual.values()].sort((a, b) => a.fiscalYear - b.fiscalYear) : undefined,
    ltm: populated(compact(ltm)),
  });
}

export function createYahooProvider({ fetch: request = globalThis.fetch, now = Date.now, timeoutMs = 3500 } = {}) {
  let session, queue = Promise.resolve();
  const listings = new Map(), summaries = new Map(), rateLimits = new Map();

  // Run each provider operation in order. The shared bridge routes supply per-view TTLs and stale answers.
  function sequential(run) {
    const next = queue.then(run);
    queue = next.catch(() => {});
    return next;
  }

  async function send(url, cookie, bucket = 'fundamentals') {
    if (now() < (rateLimits.get(bucket) ?? 0)) throw limited();
    try {
      const response = await request(url, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
        ...(cookie && { headers: { cookie } }) });
      if (response.status === 429) {
        const wait = response.headers.get('retry-after');
        const until = wait && /^\d+$/.test(wait) ? now() + Number(wait) * 1000 : Date.parse(wait ?? '');
        rateLimits.set(bucket, Math.max(now() + 60_000, Number.isFinite(until) ? until : 0));
        await response.body?.cancel();
        throw limited();
      }
      return response;
    } catch (error) {
      if (error instanceof MarketsError) throw error;
      if (error?.name === 'TimeoutError') throw new MarketsError('timeout', 504);
      throw new MarketsError('failed', 502);
    }
  }

  async function credentials() {
    // fc.yahoo.com normally sets the anonymous cookie on a 404 response. Neither secrets nor response bodies are logged.
    const seed = await send('https://fc.yahoo.com/');
    const cookie = seed.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; ');
    await seed.body?.cancel();
    if (!cookie) throw refused();
    const token = await send(new URL('/v1/test/getcrumb', QUERY), cookie);
    let crumb;
    try { crumb = (await token.text()).trim(); }
    catch (error) {
      if (error?.name === 'TimeoutError') throw new MarketsError('timeout', 504);
      throw new MarketsError('failed', 502);
    }
    if (!token.ok || !/^[\x21-\x7e]{1,128}$/.test(crumb) || /[<>{}]/.test(crumb)) throw refused();
    return { cookie, crumb };
  }

  async function json(host, path, params, root, authenticated = false) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = new URL(path, host);
      url.search = new URLSearchParams(params);
      if (authenticated) {
        session ??= await credentials();
        url.searchParams.set('crumb', session.crumb);
      }
      const response = await send(url, authenticated ? session.cookie : undefined, root === 'chart' ? 'chart' : 'fundamentals');
      let payload;
      try { payload = await response.json(); }
      catch (error) {
        if (error?.name === 'TimeoutError') throw new MarketsError('timeout', 504);
        if (!(error instanceof SyntaxError)) throw new MarketsError('failed', 502);
      }
      const result = payload?.[root];
      const error = result?.error ?? payload?.finance?.error;
      const description = [error?.code, error?.description].filter(Boolean).join(' ');
      if (response.status === 401 || /invalid crumb/i.test(description)) {
        if (!authenticated) throw refused();
        session = undefined;
        if (attempt === 0) continue;
        throw refused();
      }
      if (response.status === 403) throw refused();
      if (response.status === 404 || /not found|no data found|delisted/i.test(description)) throw missingSymbol();
      if (!response.ok || error || !Array.isArray(result?.result)) throw new MarketsError('failed', 502);
      return result.result;
    }
  }

  async function quote(symbols) {
    const result = await json(QUERY, '/v7/finance/quote', { symbols: symbols.join(',') }, 'quoteResponse', true);
    const bySymbol = new Map(result.map(entry => [yahooSymbol(entry?.symbol), entry]));
    const at = new Date(now()).toISOString();
    return symbols.map(symbol => {
      const entry = bySymbol.get(symbol);
      listings.delete(symbol);
      if (entry) listings.set(symbol, entry);
      if (listings.size > 100) listings.delete(listings.keys().next().value);
      return quoteRow(symbol, entry, at);
    });
  }

  async function summary(symbol) {
    const kept = summaries.get(symbol);
    if (kept && now() - kept.at < 60_000) return kept.value;
    let value;
    try {
      [value] = await json(SUMMARY, `/v10/finance/quoteSummary/${encodeURIComponent(symbol)}`, { modules: MODULES }, 'quoteSummary', true);
    } catch (error) {
      // A valid quote can exist for a symbol without fundamentals coverage.
      if (error?.code !== 'unknown symbol') throw error;
    }
    summaries.delete(symbol);
    summaries.set(symbol, { at: now(), value: value ?? {} });
    if (summaries.size > 100) summaries.delete(summaries.keys().next().value);
    return value ?? {};
  }

  const companyInstrument = symbol => {
    const type = listings.get(symbol)?.quoteType;
    return type ? type === 'EQUITY' : !symbol.startsWith('^') && !symbol.includes('=');
  };

  return {
    id: 'yahoo', name: SOURCE, source: SOURCE, delayNote: DELAY, where: 'bridge', normalize: yahooSymbol,
    available: () => true,
    detailUsesQuote: true, intradayUsesQuote: false,
    quote: symbols => sequential(() => quote(symbols)),
    detail: (symbol, current) => sequential(async () => {
      const [item] = current ? [current] : await quote([symbol]);
      if (item.error || !companyInstrument(symbol)) return { quote: item };
      const data = await summary(symbol);
      const reportingCurrency = estimateCurrency(listings.get(symbol)?.financialCurrency);
      return { quote: item, estimates: detailEstimates(data, item, reportingCurrency) };
    }),
    company: (symbol, item) => sequential(async () => {
      if (!item) [item] = await quote([symbol]);
      if (item.error === 'unknown symbol') throw missingSymbol();
      if (!companyInstrument(symbol)) throw new MarketsError('not-supported', 404);
      const data = await summary(symbol);
      const end = Math.floor(now() / 1000);
      let series;
      try {
        series = await json(SUMMARY, `/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}`, {
          symbol, type: Object.keys(SERIES).join(','), period1: String(end - 8 * 366 * 86400), period2: String(end),
        }, 'timeseries');
      } catch (error) {
        if (error?.code !== 'unknown symbol') throw error;
        series = [];
      }
      return companyView(symbol, item, data, series, listings.get(symbol), now());
    }),
    priceCompany(company, quote) {
      if (!quote || quote.error || quote.currency !== company.currency || quote.last === undefined) return company;
      const valuation = { ...company.valuation, price: quote.last };
      valuation.marketCapM = millions(quote.marketCap) ?? (valuation.sharesM !== undefined ? quote.last * valuation.sharesM : valuation.marketCapM);
      return { ...company, valuation: compact(valuation),
        ...(company.forward && { forward: company.forward.map(row => compact({ ...row, pe: row.eps > 0 ? quote.last / row.eps : undefined })) }),
      };
    },
    intraday: symbol => sequential(async () => {
      const [chart] = await json(QUERY, `/v8/finance/chart/${encodeURIComponent(symbol)}`, { range: '1d', interval: '5m' }, 'chart');
      if (!chart) throw new MarketsError('no data', 502);
      const meta = chart.meta ?? {};
      let zone = exchangeZone(undefined, num(meta.gmtoffset) / 3600);
      if (str(meta.exchangeTimezoneName)) {
        const reported = { source: 'exchange', timeZone: str(meta.exchangeTimezoneName) };
        try { exchangeDate(now(), reported); zone = reported; } catch (error) { if (!(error instanceof RangeError)) throw error; }
      }
      const ohlc = chart.indicators?.quote?.[0];
      const bars = rows(chart.timestamp).map((time, i) => ({
        time: stamp(time), close: ohlc?.close?.[i], open: ohlc?.open?.[i], high: ohlc?.high?.[i], low: ohlc?.low?.[i],
      }));
      const at = now();
      const view = buildIntradayView({ symbol, bars, now: at, zone, currency: meta.currency, source: SOURCE, delayNote: DELAY });
      if (!view) throw new MarketsError('no data', 502);
      // With a one-day response the chart's baseline is the close before that session, even over a weekend.
      view.previousClose ??= num(meta.chartPreviousClose) ?? num(meta.previousClose);
      const end = num(meta.currentTradingPeriod?.regular?.end);
      if (end !== undefined && at >= end * 1000) view.live = false;
      return view;
    }),
    close() { session = undefined; listings.clear(); summaries.clear(); },
  };
}
