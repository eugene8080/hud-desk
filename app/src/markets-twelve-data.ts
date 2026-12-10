import type { MarketDetail, MarketQuote } from './markets-contract';

function numeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export const TWELVE_DATA_DELAY = 'Feed delay unspecified. Coverage and timing vary by instrument and plan.';
export const TWELVE_DATA_ORIGIN = 'https://api.twelvedata.com';
export const TWELVE_DATA = 'twelve-data';
export const TWELVE_DATA_MAX = 8;
export const twelveDataSymbol = (text: string) => {
  const symbol = text.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9./:-]{0,23}$/.test(symbol) ? symbol : null;
};

export function normalizeTwelveDataQuote(input: unknown, symbol: string, asOf: string): MarketQuote {
  if (!input || typeof input !== 'object') throw new Error('Twelve Data returned an unreadable quote.');
  const quote = input as Record<string, unknown>;
  const last = numeric(quote.close);
  if (last === undefined || typeof quote.currency !== 'string' || !/^[A-Z]{3}$/.test(quote.currency)) {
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

async function requestQuote(symbols: string[], key: string, request: typeof fetch) {
  // Authorization stays out of URLs, redirects, diagnostics and error strings.
  const url = new URL('/quote', TWELVE_DATA_ORIGIN);
  url.searchParams.set('symbol', symbols.join(','));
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

function providerError(value: unknown) {
  const error = value as { status?: string; code?: unknown; message?: unknown } | null;
  if (error?.status !== 'error') return;
  const message = typeof error.message === 'string' ? error.message : '';
  const limit = Number(error.code) === 429 || /(?:credit|quota).*(?:limit|exceed|run out)|(?:limit|exceed|run out).*credit/i.test(message);
  return { code: limit ? 429 : Number(error.code), daily: limit && /daily|per day|today/i.test(message) };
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
const DAY = 86_400_000;

function retryAt(response: Response, time: number, daily: boolean) {
  const header = response.headers.get('Retry-After');
  const retry = header && /^\d+$/.test(header) ? time + Number(header) * 1000 : Date.parse(header ?? '');
  const fallback = daily ? (Math.floor(time / DAY) + 1) * DAY : time + MINUTE;
  return Number.isFinite(retry) ? Math.max(retry, fallback) : fallback;
}

type RateState = { credits: number[]; cooldown: number };
type RateStorage = { load(): Promise<string>; save(value: string): Promise<void> };

// Phone and glasses share one reader. Reserve credits before fetch and serialize batches so a
// 429 can stop all callers. Only the quota timestamps survive a WebView reload.
export function createTwelveDataReader(request: typeof fetch = fetch, now = Date.now, storage?: RateStorage) {
  const cache = new Map<string, MarketQuote>();
  let credits: number[] = [];
  let cooldown = 0;
  let revision = 0;
  let pending = Promise.resolve<unknown>(undefined);
  let loaded = false;

  async function loadRate() {
    if (loaded) return;
    try {
      const state = JSON.parse(await storage?.load() || '{}') as Partial<RateState>;
      if (Array.isArray(state.credits)) credits = state.credits.filter(Number.isFinite).sort((a, b) => a - b).slice(-TWELVE_DATA_MAX);
      if (typeof state.cooldown === 'number' && Number.isFinite(state.cooldown)) cooldown = state.cooldown;
    } catch { /* An empty or unreadable record has no reservations. */ }
    loaded = true;
  }
  const saveRate = () => storage?.save(JSON.stringify({ credits, cooldown }));

  async function read(symbols: string[], key: string, generation: number): Promise<MarketQuote[]> {
    const errorRow = (symbol: string, error: string) => ({ symbol, error });
    await loadRate();
    const start = now();
    if (generation !== revision || !key) return symbols.map(symbol => errorRow(symbol, 'twelve-key-required'));
    credits = credits.filter(credit => start - credit < MINUTE);
    const eligible = [...new Set(symbols)].filter(symbol => {
      const cached = cache.get(symbol);
      return !cached?.asOf || start - Date.parse(cached.asOf) >= MINUTE;
    });
    const batch = start < cooldown ? [] : eligible.slice(0, TWELVE_DATA_MAX - credits.length);
    const failed = new Map<string, MarketQuote>();
    const throttled = new Set<string>();
    if (batch.length) {
      credits.push(...batch.map(() => start));
      try { await saveRate(); }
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
            cooldown = Math.max(cooldown, retryAt(response, received, !!error?.daily));
            throttled.add(symbol);
            continue;
          }
          try {
            const row = code === 401 || code === 403 ? errorRow(symbol, 'twelve-key-access')
              : code === 400 || code === 404 ? errorRow(symbol, 'unknown symbol')
              : code !== undefined || !value ? errorRow(symbol, 'twelve-unavailable')
              : normalizeTwelveDataQuote(value, symbol, asOf);
            if ('name' in row && row.name?.includes(key)) row.name = symbol;
            if (row.error && cache.get(symbol)?.last !== undefined) failed.set(symbol, row);
            else cache.set(symbol, { ...row, asOf });
          } catch {
            const row = errorRow(symbol, 'no price');
            if (cache.get(symbol)?.last !== undefined) failed.set(symbol, row);
            else cache.set(symbol, { ...row, asOf });
          }
        }
        if (throttled.size) await saveRate();
      } catch {
        for (const symbol of batch) failed.set(symbol, errorRow(symbol, 'twelve-unavailable'));
      }
    }
    return symbols.map(symbol => {
      const cached = cache.get(symbol);
      const waiting = Math.max(cooldown, credits.length >= TWELVE_DATA_MAX ? credits[0] + MINUTE : 0);
      if (waiting > now() && (throttled.has(symbol) || (eligible.includes(symbol) && !batch.includes(symbol)))) {
        return { ...(cached?.last !== undefined ? { ...cached, cached: true } : { symbol }),
          retrySeconds: Math.ceil((waiting - now()) / 1000) };
      }
      const failure = failed.get(symbol);
      if (failure && cached?.last !== undefined) return { ...cached, cached: true, error: failure.error };
      return failure ?? cached ?? errorRow(symbol, 'twelve-unavailable');
    });
  }

  return {
    quotes(symbols: string[], key: string) {
      const generation = revision;
      const next = pending.then(() => read(symbols, key, generation));
      pending = next.catch(() => undefined);
      return next;
    },
    clear() {
      revision++;
      cache.clear();
      // Keep reservations and cooldown even when a key is removed and re-entered.
    },
  };
}
