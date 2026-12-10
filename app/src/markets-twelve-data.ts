import type { MarketDetail, MarketQuote } from './markets-contract';

function numeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export const TWELVE_DATA_DELAY = 'Feed delay unspecified. Coverage and timing vary by instrument and plan.';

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
  return {
    symbol,
    name: typeof quote.name === 'string' ? quote.name : symbol,
    last,
    currency: quote.currency,
    change: numeric(quote.change),
    changePct: numeric(quote.percent_change),
    time: date && Number.isFinite(date.getTime()) ? date.toISOString() : undefined,
    asOf,
  };
}

export async function requestTwelveDataDetail(
  symbol: string, key: string, request: typeof fetch = fetch,
): Promise<MarketDetail> {
  if (!/^[A-Z0-9][A-Z0-9./:-]{0,23}$/.test(symbol)) throw new Error('Enter a valid symbol.');
  // Authorization stays out of URLs, redirects, diagnostics and error strings.
  const url = new URL('https://api.twelvedata.com/quote');
  url.searchParams.set('symbol', symbol);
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
  const error = result as { status?: string; code?: number } | null;
  const code = error?.status === 'error' ? error.code ?? response.status : response.status;
  if (code === 429) throw new Error('Twelve Data credit limit reached. Wait before refreshing.');
  if (code === 401 || code === 403) throw new Error('Check your Twelve Data API key and plan access.');
  if (!response.ok || error?.status === 'error') throw new Error('Twelve Data could not supply this quote. Check the symbol and exchange.');
  const asOf = new Date().toISOString();
  return {
    ok: true, provider: 'twelve-data', source: 'Twelve Data', delayNote: TWELVE_DATA_DELAY, asOf, symbol,
    quote: normalizeTwelveDataQuote(result, symbol, asOf),
  };
}
