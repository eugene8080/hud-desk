import type { DailySeriesView, IntradayView, MarketDetail, MarketQuote } from './markets-contract';
import type { MarketsCache } from './markets-cache';
import { thinIntradayPoints } from './markets-intraday';
import { marketSearchTerm, twelveLookupSymbol, type MarketLookup, type MarketMatch } from './markets-lookup';
import { listedClass, twelveClass } from './markets-asset-class';

function numeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

import { volatileFresh } from './markets-cache-policy.mjs';
export const TWELVE_DATA_DELAY = 'Feed delay unspecified. Coverage and timing vary by instrument and plan.';
export const TWELVE_DATA_ORIGIN = 'https://api.twelvedata.com';
// Single constant for the 'Get a free key' link so an affiliate URL can replace it in one place.
export const TWELVE_DATA_SIGNUP_URL = 'https://twelvedata.com/pricing';
// Short address to copy (site/twelve-data/index.html redirects it to the constant above). No affiliate wording until it has one.
export const TWELVE_DATA_SHORT_URL = 'https://eugene8080.github.io/hud-desk/twelve-data';
export const TWELVE_DATA_AFFILIATE = false;
export const TWELVE_DATA = 'twelve-data';
export const TWELVE_DATA_SOURCE = 'Twelve Data';
export const TWELVE_DATA_MAX = 8;
export const TWELVE_DATA_FREE_DAILY_LIMIT = 800;
export const nextTwelveDataDailyReset = (time: number) => (Math.floor(time / 86_400_000) + 1) * 86_400_000;
export const twelveDataSymbol = (text: string) => {
  const symbol = text.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9./:-]{0,23}$/.test(symbol) ? symbol : null;
};

export function normalizeTwelveDataQuote(input: unknown, symbol: string, asOf: string): MarketQuote {
  if (!input || typeof input !== 'object') throw new Error('Twelve Data returned an unreadable quote.');
  const quote = input as Record<string, unknown>;
  const last = numeric(quote.close);
  if (last === undefined || typeof quote.currency !== 'string' || !/^[A-Za-z]{3}$/.test(quote.currency)) {
    throw new Error('Twelve Data did not return a price and currency for this symbol.');
  }
  // "timestamp" is the candle's opening time. It cannot date the quote.
  const reportedTime = numeric(quote.last_quote_at);
  const date = reportedTime !== undefined && reportedTime > 0 ? new Date(reportedTime * 1000) : null;
  const range = quote.fifty_two_week as { low?: unknown; high?: unknown } | undefined;
  const fields = {
    previousClose: numeric(quote.previous_close), open: numeric(quote.open), high: numeric(quote.high),
    low: numeric(quote.low), volume: numeric(quote.volume), yearLow: numeric(range?.low), yearHigh: numeric(range?.high),
  };
  return {
    symbol,
    name: typeof quote.name === 'string' ? quote.name : symbol,
    last,
    currency: quote.currency,
    change: numeric(quote.change),
    changePct: numeric(quote.percent_change),
    time: date && Number.isFinite(date.getTime()) ? date.toISOString() : undefined,
    asOf,
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
  };
}

async function requestData(path: string, query: Record<string, string>, key: string, request: typeof fetch) {
  // Authorization stays out of URLs, redirects, diagnostics and error strings.
  const url = new URL(path, TWELVE_DATA_ORIGIN);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  let response: Response;
  let result: unknown;
  try {
    response = await request(url, {
      headers: { Authorization: `apikey ${key}` },
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(8000) : undefined,
    });
    result = await response.json().catch(() => null);
  } catch {
    throw new Error('Could not reach Twelve Data. Check the phone connection and try again.');
  }
  return { response, result };
}
const requestQuote = (symbols: string[], key: string, request: typeof fetch) =>
  requestData('/quote', { symbol: symbols.join(',') }, key, request);

function providerError(value: unknown) {
  const error = value as { status?: string; code?: unknown; message?: unknown } | null;
  if (error?.status !== 'error') return;
  const message = typeof error.message === 'string' ? error.message : '';
  const limit = Number(error.code) === 429 || /(?:credit|quota).*(?:limit|exceed|run out)|(?:limit|exceed|run out).*credit/i.test(message);
  const plan = !limit && (Number(error.code) === 402 || Number(error.code) === 403 ||
    /\b(?:plan|upgrade|exclusively|subscription|grow|pro|ultra|enterprise)\b/i.test(message));
  return {
    code: limit ? 429 : Number(error.code),
    daily: limit && /\b(?:daily|per day|today|current day|for the day|next day)\b/i.test(message),
    plan,
  };
}

export async function requestTwelveDataDetail(
  symbol: string, key: string, request: typeof fetch = fetch,
): Promise<MarketDetail> {
  if (twelveDataSymbol(symbol) !== symbol) throw new Error('Enter a valid symbol.');
  const { response, result } = await requestQuote([symbol], key, request);
  const error = providerError(result);
  const code = response.ok ? error?.code : response.status;
  if (code === 429) throw new Error('Twelve Data credit limit reached. Wait before refreshing.');
  if (code === 401 || code === 403) throw new Error('Check your Twelve Data API key and plan access.');
  if (!response.ok || error) throw new Error('Twelve Data could not supply this quote. Check the symbol and exchange.');
  const asOf = new Date().toISOString();
  return {
    ok: true, provider: 'twelve-data', source: 'Twelve Data', delayNote: TWELVE_DATA_DELAY, asOf, symbol,
    quote: normalizeTwelveDataQuote(result, symbol, asOf),
  };
}

const MINUTE = 60_000;
const FIFTEEN_MIN = 15 * MINUTE;
const DAY = 86_400_000;

type TwelveParsedBar = { t: string; close: number; time: number; open?: number; high?: number; low?: number };

function dayFormatterFor(zone: string): Intl.DateTimeFormat {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
  try { return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: zone }); }
  catch { return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' }); }
}

function zoneDayOf(ms: number, fmt: Intl.DateTimeFormat): string {
  const parts = fmt.formatToParts(ms);
  return ['year', 'month', 'day'].map(kind => parts.find(part => part.type === kind)?.value).join('-');
}

function parseTwelveDataBars(values: unknown, now: number): TwelveParsedBar[] {
  if (!Array.isArray(values)) return [];
  const valid = new Map<string, TwelveParsedBar>();
  for (const bar of values) {
    const date = bar?.datetime, close = numeric(bar?.close);
    if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(date) || close === undefined) continue;
    const time = Date.parse(date.replace(' ', 'T') + 'Z');
    if (!Number.isFinite(time) || time > now) continue;
    const t = new Date(time).toISOString();
    valid.set(t, { t, close, time, open: numeric(bar.open), high: numeric(bar.high), low: numeric(bar.low) });
  }
  return [...valid.values()].sort((a, b) => a.time - b.time);
}

function buildTwelveIntradayFromBars(
  bars: TwelveParsedBar[], symbol: string, now: number, zone: string,
  meta: { currency?: string; fallbackPreviousClose?: number; asOfOverride?: string } = {},
): { view: IntradayView; bars: TwelveParsedBar[] } {
  const last = bars.at(-1);
  if (!last) throw new Error('no data');
  const dayFormat = dayFormatterFor(zone);
  const dayOf = (ms: number) => zoneDayOf(ms, dayFormat);
  const session = dayOf(last.time);
  const first = bars.findIndex(bar => dayOf(bar.time) === session);
  const current = bars.slice(first);
  const previousClose = bars[first - 1]?.close ?? meta.fallbackPreviousClose;
  const view: IntradayView = {
    symbol, source: 'Twelve Data', asOf: meta.asOfOverride || new Date(now).toISOString(), delayNote: TWELVE_DATA_DELAY,
    currency: meta.currency,
    session, live: session === dayOf(now) && now - last.time < 30 * MINUTE, intervalMin: 5,
    points: thinIntradayPoints(current.map(({ t, close }) => ({ t, close }))),
    previousClose, open: current[0].open,
    high: Math.max(...current.map(bar => bar.high ?? bar.close)), low: Math.min(...current.map(bar => bar.low ?? bar.close)), last: last.close,
  };
  return { view, bars: current };
}

export function normalizeTwelveDataIntraday(input: unknown, symbol: string, now: number): IntradayView {
  const payload = input as { meta?: { currency?: unknown; exchange_timezone?: unknown }; values?: unknown } | null;
  if (!Array.isArray(payload?.values)) throw new Error('no data');
  const zone = typeof payload.meta?.exchange_timezone === 'string' ? payload.meta.exchange_timezone : 'UTC';
  const currency = typeof payload.meta?.currency === 'string' && /^[A-Za-z]{3}$/.test(payload.meta.currency) ? payload.meta.currency : undefined;
  const bars = parseTwelveDataBars(payload.values, now);
  return buildTwelveIntradayFromBars(bars, symbol, now, zone, { currency }).view;
}

export function normalizeTwelveDataDaily(input: unknown, symbol: string, now: number): DailySeriesView {
  const payload = input as { meta?: { currency?: unknown }; values?: unknown } | null;
  if (!Array.isArray(payload?.values)) throw new Error('no data');
  const today = new Date(now + DAY).toISOString().slice(0, 10);
  const valid = new Map<string, { t: string; close: number; high?: number; low?: number }>();
  for (const bar of payload.values) {
    if (!bar || typeof bar !== 'object') continue;
    const rawDate = (bar as Record<string, unknown>).datetime;
    const date = typeof rawDate === 'string' ? rawDate.slice(0, 10) : '';
    const close = numeric((bar as Record<string, unknown>).close);
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`)) || date > today || close === undefined) continue;
    valid.set(date, { t: date, close, high: numeric((bar as Record<string, unknown>).high), low: numeric((bar as Record<string, unknown>).low) });
  }
  const bars = [...valid.values()].sort((a, b) => a.t.localeCompare(b.t));
  const last = bars.at(-1);
  if (!last) throw new Error('no data');
  const currency = typeof payload.meta?.currency === 'string' && /^[A-Za-z]{3}$/.test(payload.meta.currency) ? payload.meta.currency : undefined;
  return {
    symbol,
    source: TWELVE_DATA_SOURCE,
    asOf: new Date(now).toISOString(),
    delayNote: TWELVE_DATA_DELAY,
    ...(currency && { currency }),
    months: 3,
    points: thinIntradayPoints(bars.map(({ t, close }) => ({ t, close }))),
    high: Math.max(...bars.map(bar => bar.high ?? bar.close)),
    low: Math.min(...bars.map(bar => bar.low ?? bar.close)),
    last: last.close,
  };
}

export type TwelveDataEarningsRow = {
  date: string;
  epsActual?: number;
  epsEstimated?: number;
  surprise?: number;
};

export type TwelveDataEarnings = {
  symbol: string;
  currency?: string;
  asOf: string;
  rows: TwelveDataEarningsRow[];
};

export function normalizeTwelveDataEarnings(input: unknown, symbol: string, now: number): TwelveDataEarnings {
  const payload = input as { meta?: { currency?: unknown }; earnings?: unknown } | null;
  if (!Array.isArray(payload?.earnings)) throw new Error('no data');
  const currency = typeof payload.meta?.currency === 'string' && /^[A-Za-z]{3}$/.test(payload.meta.currency)
    ? payload.meta.currency : undefined;
  const rows: TwelveDataEarningsRow[] = [];
  for (const item of payload.earnings) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const date = typeof r.date === 'string' ? r.date.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`))) continue;
    const epsActual = numeric(r.eps_actual);
    const epsEstimated = numeric(r.eps_estimate);
    const diff = numeric(r.difference);
    if (epsActual === undefined && epsEstimated === undefined) continue;
    const surprise = diff ?? (epsActual !== undefined && epsEstimated !== undefined ? epsActual - epsEstimated : undefined);
    rows.push({
      date,
      ...(epsActual !== undefined && { epsActual }),
      ...(epsEstimated !== undefined && { epsEstimated }),
      ...(surprise !== undefined && { surprise }),
    });
  }
  if (!rows.length) throw new Error('no data');
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return { symbol, ...(currency && { currency }), asOf: new Date(now).toISOString(), rows };
}

function retryAt(response: Response, time: number, daily: boolean) {
  const header = response.headers.get('Retry-After');
  const retry = header && /^\d+$/.test(header) ? time + Number(header) * 1000 : Date.parse(header ?? '');
  const fallback = daily ? (Math.floor(time / DAY) + 1) * DAY : time + MINUTE;
  return Number.isFinite(retry) ? Math.max(retry, fallback) : fallback;
}

type RateState = { credits: number[]; cooldown: number; dailyReset?: number; day?: string; dayUsed?: number; paid?: boolean };
type RateStorage = { load(): Promise<string>; save(value: string): Promise<void> };
type CachedTwelveIntraday = { view: IntradayView; bars: TwelveParsedBar[]; zone: string; previousClose?: number; checkedAt: number };
type TwelveReadOptions = { refresh?: boolean };

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const toTwelveStartDate = (iso: string) => iso.slice(0, 19).replace('T', ' ');

// Phone and glasses share one reader. Reserve credits before fetch and serialize batches so a
// 429 can stop all callers. Quota timestamps, daily reset and this phone's UTC-day credit count
// survive a WebView reload. Twelve Data's /api_usage endpoint costs 1 credit per request, so we
// never call it.
export function createTwelveDataReader(request: typeof fetch = fetch, now = Date.now, storage?: RateStorage, initialStore?: MarketsCache) {
  let store = initialStore;
  const cache = new Map<string, MarketQuote>();
  const series = new Map<string, CachedTwelveIntraday>();
  const dailyCache = new Map<string, { day: string; view: DailySeriesView }>();
  const earningsCache = new Map<string, TwelveDataEarnings>();
  let earningsPlanBlocked = false;
  let paidPlan = false;
  let credits: number[] = [];
  let cooldown = 0;
  let dailyReset = 0;
  let day = '';
  let dayUsed = 0;
  let revision = 0;
  let pending = Promise.resolve<unknown>(undefined);
  let loaded = false;

  function hydrateCache() {
    if (!store) return;
    for (const { key, value } of store.entriesWithPrefix<MarketQuote>('twelve:quote:')) {
      const sym = key.slice('twelve:quote:'.length);
      if (sym && value && typeof value.last === 'number' && !cache.has(sym)) cache.set(sym, value);
    }
    for (const { key, value } of store.entriesWithPrefix<CachedTwelveIntraday>('twelve:intraday:')) {
      const sym = key.slice('twelve:intraday:'.length);
      if (sym && value?.view && Array.isArray(value.bars) && !series.has(sym)) series.set(sym, value);
    }
    for (const { key, value } of store.entriesWithPrefix<{ day: string; view: DailySeriesView }>('twelve:daily:')) {
      const sym = key.slice('twelve:daily:'.length);
      if (sym && value?.day && value?.view && !dailyCache.has(sym)) dailyCache.set(sym, value);
    }
    for (const { key, value } of store.entriesWithPrefix<TwelveDataEarnings>('twelve:earnings:')) {
      const sym = key.slice('twelve:earnings:'.length);
      if (sym && value?.asOf && Array.isArray(value.rows) && !earningsCache.has(sym)) earningsCache.set(sym, value);
    }
  }

  function syncDay(time: number) {
    const today = utcDay(time);
    if (day !== today) {
      day = today;
      dayUsed = 0;
    }
    if (dailyReset && dailyReset <= time) dailyReset = 0;
  }

  async function loadRate() {
    if (loaded) return;
    await store?.ready().catch(() => undefined);
    hydrateCache();
    try {
      const state = JSON.parse(await storage?.load() || '{}') as Partial<RateState>;
      if (Array.isArray(state.credits)) credits = state.credits.filter(Number.isFinite).sort((a, b) => a - b).slice(-TWELVE_DATA_MAX);
      if (typeof state.cooldown === 'number' && Number.isFinite(state.cooldown)) cooldown = state.cooldown;
      if (typeof state.dailyReset === 'number' && Number.isFinite(state.dailyReset)) dailyReset = state.dailyReset;
      if (typeof state.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(state.day)
          && typeof state.dayUsed === 'number' && Number.isFinite(state.dayUsed) && state.dayUsed >= 0) {
        day = state.day;
        dayUsed = Math.floor(state.dayUsed);
      }
      if (state.paid === true) paidPlan = true;
    } catch { /* An empty or unreadable record has no reservations. */ }
    syncDay(now());
    loaded = true;
  }
  const saveRate = () => storage?.save(JSON.stringify({ credits, cooldown, dailyReset, day, dayUsed, ...(paidPlan && { paid: true }) }));
  async function reserve(size: number, start: number) {
    const prevCredits = credits.length, prevDay = day, prevUsed = dayUsed, prevDailyReset = dailyReset;
    syncDay(start);
    credits.push(...Array<number>(size).fill(start));
    dayUsed += size;
    try { await saveRate(); }
    catch {
      credits.length = prevCredits;
      day = prevDay;
      dayUsed = prevUsed;
      dailyReset = prevDailyReset;
      throw new Error('twelve-storage');
    }
  }
  function enqueue<T>(run: (generation: number) => Promise<T>) {
    const generation = revision;
    const next = pending.then(() => run(generation));
    pending = next.catch(() => undefined);
    return next;
  }

  async function read(symbols: string[], key: string, generation: number, options?: TwelveReadOptions): Promise<MarketQuote[]> {
    const errorRow = (symbol: string, error: string) => ({ symbol, error });
    await loadRate();
    const start = now();
    const refresh = !!options?.refresh;
    syncDay(start);
    if (generation !== revision || !key) return symbols.map(symbol => errorRow(symbol, 'twelve-key-required'));
    credits = credits.filter(credit => start - credit < MINUTE);
    const unique = [...new Set(symbols)];
    const failed = new Map<string, MarketQuote>();
    const valid = unique.filter(symbol => {
      if (twelveDataSymbol(symbol) === symbol) return true;
      failed.set(symbol, errorRow(symbol, 'unknown symbol'));
      return false;
    });
    const eligible = refresh ? valid : valid.filter(symbol => {
      const cached = cache.get(symbol);
      return !cached?.asOf || start - Date.parse(cached.asOf) >= MINUTE;
    });
    const batch = start < cooldown ? [] : eligible.slice(0, TWELVE_DATA_MAX - credits.length);
    const throttled = new Set<string>();
    if (batch.length) {
      try { await reserve(batch.length, start); }
      catch { return symbols.map(symbol => errorRow(symbol, 'twelve-storage')); }
      if (generation !== revision) return symbols.map(symbol => errorRow(symbol, 'twelve-key-required'));
      try {
        const { response, result } = await requestQuote(batch, key, request);
        if (generation !== revision) return symbols.map(symbol => errorRow(symbol, 'twelve-key-required'));
        const received = now();
        const asOf = new Date(received).toISOString();
        const top = providerError(result);
        for (const symbol of batch) {
          const value = batch.length === 1 ? result : (result as Record<string, unknown> | null)?.[symbol];
          const error = top ?? providerError(value);
          const code = response.ok ? error?.code : response.status;
          if (code === 429 || error?.code === 429) {
            const until = retryAt(response, received, !!error?.daily);
            cooldown = Math.max(cooldown, until);
            if (error?.daily) dailyReset = Math.max(dailyReset, until);
            throttled.add(symbol);
            continue;
          }
          try {
            const row = code === 401 || code === 403 ? errorRow(symbol, 'twelve-key-access')
              : code === 400 || code === 404 ? errorRow(symbol, 'unknown symbol')
              : code !== undefined || !value ? errorRow(symbol, 'twelve-unavailable')
              : normalizeTwelveDataQuote(value, symbol, asOf);
            if ('name' in row && row.name?.includes(key)) row.name = symbol;
            // Never cache error rows: a transient 'no price' or unavailable row should retry on the next Refresh.
            if (row.error) failed.set(symbol, row);
            else {
              const stored = { ...row, asOf };
              cache.set(symbol, stored);
              store?.setJson(`twelve:quote:${symbol}`, stored);
            }
          } catch {
            failed.set(symbol, errorRow(symbol, 'no price'));
          }
        }
        if (throttled.size) await saveRate();
        else if (!paidPlan && dayUsed > TWELVE_DATA_FREE_DAILY_LIMIT && batch.some(s => cache.has(s))) {
          paidPlan = true;
          await saveRate();
        }
      } catch {
        for (const symbol of batch) failed.set(symbol, errorRow(symbol, 'twelve-unavailable'));
      }
    }
    return symbols.map(symbol => {
      const cached = cache.get(symbol);
      const current = now();
      if (dailyReset && dailyReset <= current) dailyReset = 0;
      const waiting = Math.max(cooldown, credits.length >= TWELVE_DATA_MAX ? credits[0] + MINUTE : 0);
      if (waiting > current && (throttled.has(symbol) || (eligible.includes(symbol) && !batch.includes(symbol)))) {
        const base = cached?.last !== undefined ? { ...cached, cached: true } : { symbol };
        if (dailyReset > current) return { ...base, dailyLimitReset: new Date(dailyReset).toISOString() };
        return { ...base, retrySeconds: Math.ceil((waiting - current) / 1000) };
      }
      const failure = failed.get(symbol);
      if (failure && cached?.last !== undefined) return { ...cached, cached: true, error: failure.error };
      return failure ?? cached ?? errorRow(symbol, 'twelve-unavailable');
    });
  }

  return {
    attachCache(next: MarketsCache) {
      store = next;
      if (loaded) hydrateCache();
    },
    load: () => enqueue(() => loadRate()),
    creditsToday() {
      return day === utcDay(now()) ? dayUsed : 0;
    },
    quotaInfo() {
      const t = now();
      syncDay(t);
      const used = day === utcDay(t) ? dayUsed : 0;
      const dailyLimited = dailyReset > t;
      const resetAt = new Date(dailyLimited ? dailyReset : nextTwelveDataDailyReset(t)).toISOString();
      return { provider: TWELVE_DATA, used, limit: paidPlan ? null : TWELVE_DATA_FREE_DAILY_LIMIT, resetAt, dailyLimited };
    },
    quotes(symbols: string[], key: string, options?: TwelveReadOptions) {
      return enqueue(generation => read(symbols, key, generation, options));
    },
    lookup(lookup: MarketLookup, key: string) {
      return enqueue(async generation => {
        await loadRate();
        if (!key || generation !== revision) throw new Error('twelve-key-required');
        const start = now();
        syncDay(start);
        credits = credits.filter(credit => start - credit < MINUTE);
        if (Math.max(cooldown, credits.length >= TWELVE_DATA_MAX ? credits[0] + MINUTE : 0) > start) {
          throw new Error(dailyReset > start ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        await reserve(1, start);
        if (generation !== revision) throw new Error('twelve-key-required');
        const { response, result } = await requestData('/symbol_search', { symbol: marketSearchTerm(lookup, 'twelve'), outputsize: '12' }, key, request);
        if (generation !== revision) throw new Error('twelve-key-required');
        const error = providerError(result), code = response.ok ? error?.code : response.status;
        if (code === 429 || error?.code === 429) {
          const until = retryAt(response, now(), !!error?.daily);
          cooldown = Math.max(cooldown, until);
          if (error?.daily) dailyReset = Math.max(dailyReset, until);
          await saveRate();
          throw new Error(error?.daily ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        if (code === 401 || code === 403) throw new Error('twelve-key-access');
        if (code === 402 || error?.plan) throw new Error('twelve-plan');
        if (!response.ok || error) throw new Error('twelve-unavailable');
        const data = (result as { data?: unknown } | null)?.data;
        if (!Array.isArray(data)) return [];
        // Every instrument type the search returns (asset classes, 2026-12-16): its instrument_type gives the class
        // (markets-asset-class.ts twelveClass). A listed security keeps its venue suffix (0700:HKEX); a pair, a
        // cryptocurrency or an index is quoted by its plain symbol (BTC/USD), which Twelve Data prices from its
        // default source, so the same pair from several crypto exchanges becomes one row.
        return data.flatMap((row): MarketMatch[] => {
          if (typeof row?.symbol !== 'string' || typeof row?.instrument_name !== 'string') return [];
          const exchange = typeof row.exchange === 'string' ? row.exchange : '';
          const mic = typeof row.mic_code === 'string' ? row.mic_code : '';
          const country = typeof row.country === 'string' ? row.country : '';
          const facts = twelveClass(row.instrument_type, row.symbol);
          if (!facts) return [];
          const listed = listedClass(facts.assetClass) || facts.assetClass === 'other';
          const symbol = twelveDataSymbol(listed ? twelveLookupSymbol(row.symbol, exchange, mic, country) : row.symbol);
          return symbol ? [{ symbol, name: row.instrument_name.slice(0, 96), exchange: listed ? exchange || mic || country : '',
            assetClass: facts.assetClass, ...(facts.derivative && { derivative: true }),
            ...(facts.base && { pairBase: facts.base }), ...(facts.quote && { pairQuote: facts.quote }),
            ...(/adr|depositary/i.test(row.instrument_type) && { depositary: true }) }] : [];
        });
      });
    },
    intraday(symbol: string, key: string, options?: TwelveReadOptions) {
      return enqueue(async generation => {
        if (twelveDataSymbol(symbol) !== symbol) throw new Error('bad symbol');
        await loadRate();
        if (!key || generation !== revision) throw new Error('twelve-key-required');
        const start = now(), saved = series.get(symbol), refresh = !!options?.refresh;
        syncDay(start);
        credits = credits.filter(credit => start - credit < MINUTE);
        if (!refresh && saved) {
          const todayInZone = zoneDayOf(start, dayFormatterFor(saved.zone));
          if (saved.view.live) {
            if (start - saved.checkedAt < MINUTE) return saved.view;
          } else {
            // A closed session for today in the exchange zone is final for today.
            if (saved.view.session === todayInZone) return saved.view;
            if (start - saved.checkedAt < FIFTEEN_MIN) return saved.view;
          }
        }
        const wait = Math.max(cooldown, credits.length >= TWELVE_DATA_MAX ? credits[0] + MINUTE : 0);
        if (wait > start) {
          throw new Error(dailyReset > start ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        await reserve(1, start);
        if (generation !== revision) throw new Error('twelve-key-required');
        const incremental = !refresh && !!saved && saved.bars.length > 0;
        const query: Record<string, string> = { symbol, interval: '5min', outputsize: '300', timezone: 'UTC' };
        if (incremental) query.start_date = toTwelveStartDate(saved.bars.at(-1)!.t);
        const { response, result } = await requestData('/time_series', query, key, request);
        if (generation !== revision) throw new Error('twelve-key-required');
        const error = providerError(result), code = response.ok ? error?.code : response.status;
        if (code === 429 || error?.code === 429) {
          const until = retryAt(response, now(), !!error?.daily);
          cooldown = Math.max(cooldown, until);
          if (error?.daily) dailyReset = Math.max(dailyReset, until);
          await saveRate();
          throw new Error(error?.daily ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        if (code === 402 || error?.plan) throw new Error('twelve-plan');
        if (code === 401 || code === 403) throw new Error('twelve-key-access');
        // Incremental start_date past the latest available bar returns 400/empty on closed sessions: keep saved bars.
        const payload = result as { meta?: { currency?: unknown; exchange_timezone?: unknown }; values?: unknown } | null;
        if (incremental && (code === 400 || !Array.isArray(payload?.values) || !payload.values.length)) {
          const received = now();
          const built = buildTwelveIntradayFromBars(saved.bars, symbol, received, saved.zone, {
            currency: saved.view.currency,
            fallbackPreviousClose: saved.previousClose ?? saved.view.previousClose,
            asOfOverride: saved.view.asOf,
          });
          const updated: CachedTwelveIntraday = { ...saved, view: built.view, checkedAt: received };
          series.set(symbol, updated);
          store?.setJson(`twelve:intraday:${symbol}`, updated);
          return built.view;
        }
        if (code === 400 || code === 404) throw new Error('unknown symbol');
        if (!response.ok || error) throw new Error('twelve-unavailable');
        const received = now();
        const zone = typeof payload?.meta?.exchange_timezone === 'string' ? payload.meta.exchange_timezone : (saved?.zone ?? 'UTC');
        const currency = typeof payload?.meta?.currency === 'string' && /^[A-Za-z]{3}$/.test(payload.meta.currency)
          ? payload.meta.currency : saved?.view.currency;
        const parsed = parseTwelveDataBars(payload?.values, received);
        let mergedBars: TwelveParsedBar[];
        let noNewBars = false;
        if (incremental) {
          const lastSaved = saved.bars.at(-1)!;
          const newer = parsed.filter(bar => bar.time >= lastSaved.time);
          noNewBars = newer.length === 0 || (newer.length === 1 && newer[0].time === lastSaved.time && newer[0].close === lastSaved.close);
          const byTime = new Map<string, TwelveParsedBar>();
          for (const bar of saved.bars) byTime.set(bar.t, bar);
          for (const bar of newer) byTime.set(bar.t, bar);
          mergedBars = [...byTime.values()].sort((a, b) => a.time - b.time);
        } else {
          mergedBars = parsed;
        }
        const built = buildTwelveIntradayFromBars(mergedBars, symbol, received, zone, {
          currency,
          fallbackPreviousClose: saved?.previousClose ?? saved?.view.previousClose,
          asOfOverride: noNewBars ? saved?.view.asOf : undefined,
        });
        const stored: CachedTwelveIntraday = {
          view: built.view,
          bars: built.bars,
          zone,
          ...(built.view.previousClose !== undefined && { previousClose: built.view.previousClose }),
          checkedAt: received,
        };
        series.set(symbol, stored);
        store?.setJson(`twelve:intraday:${symbol}`, stored);
        return built.view;
      });
    },
    daily(symbol: string, key: string, options?: TwelveReadOptions) {
      return enqueue(async generation => {
        if (twelveDataSymbol(symbol) !== symbol) throw new Error('bad symbol');
        await loadRate();
        if (!key || generation !== revision) throw new Error('twelve-key-required');
        const start = now(), today = utcDay(start), refresh = !!options?.refresh;
        syncDay(start);
        credits = credits.filter(credit => start - credit < MINUTE);
        const cached = dailyCache.get(symbol);
        if (!refresh && cached && cached.day === today) return cached.view;
        const wait = Math.max(cooldown, credits.length >= TWELVE_DATA_MAX ? credits[0] + MINUTE : 0);
        if (wait > start) {
          throw new Error(dailyReset > start ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        await reserve(1, start);
        if (generation !== revision) throw new Error('twelve-key-required');
        const { response, result } = await requestData('/time_series',
          { symbol, interval: '1day', outputsize: '65', timezone: 'UTC' }, key, request);
        if (generation !== revision) throw new Error('twelve-key-required');
        const error = providerError(result), code = response.ok ? error?.code : response.status;
        if (code === 429 || error?.code === 429) {
          const until = retryAt(response, now(), !!error?.daily);
          cooldown = Math.max(cooldown, until);
          if (error?.daily) dailyReset = Math.max(dailyReset, until);
          await saveRate();
          throw new Error(error?.daily ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        if (code === 402 || error?.plan) throw new Error('twelve-plan');
        if (code === 401 || code === 403) throw new Error('twelve-key-access');
        if (code === 400 || code === 404) throw new Error('unknown symbol');
        if (!response.ok || error) throw new Error('twelve-unavailable');
        const view = normalizeTwelveDataDaily(result, symbol, now());
        const entry = { day: today, view };
        dailyCache.set(symbol, entry);
        store?.setJson(`twelve:daily:${symbol}`, entry);
        return view;
      });
    },
    earnings(symbol: string, key: string, options?: TwelveReadOptions) {
      return enqueue(async generation => {
        if (twelveDataSymbol(symbol) !== symbol) throw new Error('bad symbol');
        await loadRate();
        if (!key || generation !== revision) throw new Error('twelve-key-required');
        const refresh = !!options?.refresh;
        if (!refresh && earningsPlanBlocked) throw new Error('twelve-plan');
        const start = now(), cached = earningsCache.get(symbol);
        syncDay(start);
        credits = credits.filter(credit => start - credit < MINUTE);
        // Earnings mix reported quarters with the next estimate: current values under the shared 12-hour TTL
        // (app/src/markets-cache-policy.mjs; docs/markets.md 'Markets cache').
        if (!refresh && cached && volatileFresh(Date.parse(cached.asOf), start)) return cached;
        const wait = Math.max(cooldown, credits.length >= TWELVE_DATA_MAX ? credits[0] + MINUTE : 0);
        if (wait > start) {
          throw new Error(dailyReset > start ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        await reserve(1, start);
        if (generation !== revision) throw new Error('twelve-key-required');
        const { response, result } = await requestData('/earnings', { symbol }, key, request);
        if (generation !== revision) throw new Error('twelve-key-required');
        const error = providerError(result), code = response.ok ? error?.code : response.status;
        if (code === 429 || error?.code === 429) {
          const until = retryAt(response, now(), !!error?.daily);
          cooldown = Math.max(cooldown, until);
          if (error?.daily) dailyReset = Math.max(dailyReset, until);
          await saveRate();
          throw new Error(error?.daily ? `twelve-daily:${new Date(dailyReset).toISOString()}` : 'twelve-limit');
        }
        if (code === 402 || code === 403 || error?.plan) {
          earningsPlanBlocked = true;
          throw new Error('twelve-plan');
        }
        if (code === 401) throw new Error('twelve-key-access');
        if (!response.ok || error) throw new Error('twelve-unavailable');
        const view = normalizeTwelveDataEarnings(result, symbol, now());
        if (!paidPlan) {
          paidPlan = true;
          await saveRate()?.catch(() => {});
        }
        earningsCache.set(symbol, view);
        store?.setJson(`twelve:earnings:${symbol}`, view);
        return view;
      });
    },
    clear() {
      revision++;
      earningsPlanBlocked = false;
      paidPlan = false;
      cache.clear();
      series.clear();
      dailyCache.clear();
      earningsCache.clear();
      store?.clearPrefix('twelve:');
      store?.clearProviderViews(TWELVE_DATA);
      // Keep reservations, daily count and cooldown even when a key is removed and re-entered.
    },
  };
}
