import { SEEN_LIMIT } from './coding-read';
import type { MarketQuote, MarketQuotes } from './markets-contract';

export const MARKET_THRESHOLDS = [0.5, 1, 2, 5] as const;
export type MarketThreshold = typeof MARKET_THRESHOLDS[number];
export const DEFAULT_MARKET_THRESHOLD: MarketThreshold = 1;

type SeenPrice = [provider: string, symbol: string, price: number];
type Storage = { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
const SEEN = 'markets-seen-prices', THRESHOLD = 'markets-new-threshold';
const keyOf = (provider: string, symbol: string) => JSON.stringify([provider, symbol]);
export const knownPrice = (price: unknown): price is number => typeof price === 'number' && Number.isFinite(price);

export function usableMarketPrice(quote: MarketQuote): quote is MarketQuote & { last: number } {
  return knownPrice(quote.last) && !quote.error && !quote.cached && !quote.dailyLimitReset && quote.retrySeconds === undefined;
}

export function marketMarker(quote: MarketQuote, seen?: number, threshold: MarketThreshold = DEFAULT_MARKET_THRESHOLD,
  reading = false, failed = false): string {
  if (reading) return '';
  if (failed || !usableMarketPrice(quote)) return '?';
  if (seen === undefined || quote.last === seen) return '-';
  const limit = Math.abs(seen) * threshold / 100;
  // Decimal quotes may lose a few ulps in subtraction, including at the exact threshold.
  const rounding = Number.EPSILON * Math.max(Math.abs(seen), Math.abs(quote.last));
  return Math.abs(quote.last - seen) + rounding >= limit ? '/' : '-';
}

export function createMarketMarks(storage: Storage) {
  const seen = new Map<string, SeenPrice>();
  let threshold = DEFAULT_MARKET_THRESHOLD;
  let writes = Promise.resolve();

  function trim() {
    for (const key of seen.keys()) {
      if (seen.size <= SEEN_LIMIT) break;
      seen.delete(key);
    }
  }

  async function init() {
    const [saved, savedThreshold] = await Promise.all([
      storage.get(SEEN).catch(() => ''), storage.get(THRESHOLD).catch(() => ''),
    ]);
    const amount = Number(savedThreshold) as MarketThreshold;
    if (MARKET_THRESHOLDS.includes(amount)) threshold = amount;
    try {
      const entries: unknown = JSON.parse(saved);
      if (!Array.isArray(entries)) return;
      for (const entry of entries) {
        if (!Array.isArray(entry)) continue;
        const [provider, symbol, price] = entry;
        if (typeof provider === 'string' && provider && typeof symbol === 'string' && symbol && knownPrice(price)) {
          const key = keyOf(provider, symbol);
          seen.delete(key);
          seen.set(key, [provider, symbol, price]);
        }
      }
      trim();
    } catch { /* Keep an empty baseline if storage is unreadable. */ }
  }

  function saveSeen() {
    trim();
    const raw = JSON.stringify([...seen.values()]);
    writes = writes.then(() => storage.set(SEEN, raw)).catch(() => {});
    return writes;
  }

  function removeMissing(provider: string, symbols: readonly string[]) {
    const keep = new Set(symbols);
    let changed = false;
    for (const [key, [source, symbol]] of seen) {
      if (source === provider && !keep.has(symbol)) {
        seen.delete(key);
        changed = true;
      }
    }
    return changed;
  }

  return {
    init,
    threshold: () => threshold,
    async setThreshold(value: MarketThreshold) {
      if (!MARKET_THRESHOLDS.includes(value)) return;
      await storage.set(THRESHOLD, String(value));
      threshold = value;
    },
    marker(provider: string, quote: MarketQuote, reading = false, failed = false) {
      return marketMarker(quote, seen.get(keyOf(provider, quote.symbol))?.[2], threshold, reading, failed);
    },
    baseline(answer: MarketQuotes, failed = !!answer.stale) {
      if (failed) return;
      let changed = removeMissing(answer.provider, answer.items.map(item => item.symbol));
      for (const quote of answer.items) {
        const key = keyOf(answer.provider, quote.symbol);
        if (seen.has(key) || !usableMarketPrice(quote)) continue;
        seen.set(key, [answer.provider, quote.symbol, quote.last]);
        changed = true;
      }
      if (changed) return saveSeen();
    },
    markSeen(provider: string, symbol: string, price: number) {
      if (!knownPrice(price)) return;
      const key = keyOf(provider, symbol);
      seen.delete(key);
      seen.set(key, [provider, symbol, price]);
      return saveSeen();
    },
    retain(provider: string, symbols: readonly string[]) {
      if (removeMissing(provider, symbols)) return saveSeen();
    },
  };
}
