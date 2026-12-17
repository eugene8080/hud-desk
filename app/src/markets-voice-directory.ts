import { marketMatchExchange, marketTicker, type MarketLookup, type MarketMatch } from './markets-lookup';
import type { MarketsCache } from './markets-cache';

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;
const feeds = {
  NASDAQ: 'US', NYSE: 'US', HKEX: 'HK', LSE: 'LN', JPX: 'JP', TSX: 'CN',
  XETR: 'GR', XPAR: 'FP', XAMS: 'NA', SIX: 'SW', ASX: 'AU', SSE: 'CH',
};
type Entry = [symbol: string, name: string, exchange: string];
type Snapshot = { refreshed: number; rows: Entry[] };
// Minimal local entries for common aliases and difficult names when offline
// or before the first directory refresh completes.
const initial: Entry[] = [
  ['AVAV', 'AeroVironment', 'US'], ['GOOG', 'Alphabet', 'US'], ['GOOGL', 'Alphabet', 'US'],
  ['ORCL', 'Oracle', 'US'], ['0700', 'Tencent', 'HK'], ['AAPL', 'Apple', 'US'],
];

export function createVoiceMarketDirectory(cache: MarketsCache, request: typeof fetch = fetch, now = Date.now) {
  const pending = new Map<string, Promise<Entry[]>>();
  let retryAt = 0;
  const read = (venue: string) => cache.getJson<Snapshot>('voice-directory:' + venue);
  const refresh = (venue: string, exchange: string): Promise<Entry[]> => {
    const saved = read(venue);
    if ((saved && now() - saved.refreshed < MONTH_MS) || now() < retryAt) return Promise.resolve(saved?.rows ?? []);
    let task = pending.get(venue);
    if (!task) {
      const query = new URLSearchParams({ exchange: venue, type: 'Common Stock' });
      task = (async () => {
        const response = await request('https://api.twelvedata.com/stocks?' + query, { signal: AbortSignal.timeout(6000) });
        if (!response.ok) throw new Error('directory unavailable');
        const payload = await response.json() as { data?: { symbol?: unknown; name?: unknown; type?: unknown }[] };
        if (!Array.isArray(payload.data)) throw new Error('invalid directory');
        const rows = payload.data.flatMap(({ symbol, name, type }): Entry[] =>
          typeof symbol === 'string' && /^[\w./-]{1,16}$/.test(symbol) && typeof name === 'string'
          && name.length > 0 && name.length <= 120 && (!type || type === 'Common Stock') ? [[symbol, name, exchange]] : []);
        if (!rows.length) return saved?.rows ?? [];
        cache.setJson('voice-directory:' + venue, { refreshed: now(), rows });
        return rows;
      })().catch(() => {
        retryAt = now() + 60 * 60 * 1000;
        return saved?.rows ?? [];
      }).finally(() => pending.delete(venue));
      pending.set(venue, task);
    }
    return task;
  };
  return {
    warm(exchange?: string) {
      return Promise.all(Object.entries(feeds).filter(([, code]) => !exchange || code === exchange).map(([venue, code]) => refresh(venue, code)));
    },
    rows(): Entry[] { return Object.keys(feeds).flatMap(venue => read(venue)?.rows ?? []); },
  };
}

const letters = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const shortName = (text: string) => text.replace(/\s*\([^()]+\)$/, '').replace(/[,\s]+(?:class [a-z]|ordinary shares|common stock).*$/i, '')
  .replace(/(?:[,\s]+(?:inc\.?|corp\.?|corporation|company|holdings?|ltd\.?|limited|plc|group))+$/i, '');
const sounds = (text: string) => letters(text).replace(/^(?:arrowenvironment|airon?vironment|aeroenvironment)$/, 'aerovironment')
  .replace(/ph/g, 'f').replace(/(?:ght|gh)/g, 't').replace(/(?:ck|qu)/g, 'k').replace(/c([iey])/g, 's$1')
  .replace(/c/g, 'k').replace(/([a-z])\1+/g, '$1').replace(/(?!^)[aeiouy]/g, '');

function editDistance(left: string, right: string) {
  let row = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 0; i < left.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < right.length; j++) {
      next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(left[i] !== right[j])));
    }
    row = next;
  }
  return row[right.length];
}

export function phoneticMarketLookups(lookup: MarketLookup, rows: readonly Entry[], context: readonly MarketMatch[] = []) {
  const wanted = letters(lookup.query), sound = sounds(lookup.query);
  if (!wanted || wanted.length < 3 || /^\d+$/.test(wanted)) return [];
  const watched = context.map((match): Entry => [marketTicker(match.symbol), match.name, marketMatchExchange(match) ?? '']);
  const candidates = new Map<string, { request: MarketLookup; score: number }>();
  const score = (symbol: string, name: string, exchange: string, preferred: boolean) => {
    if (lookup.exchange && exchange && exchange !== lookup.exchange) return;
    const ticker = letters(symbol), company = letters(shortName(name)), companySound = sounds(shortName(name));
    const tickerEdit = lookup.ticker && Math.abs(wanted.length - ticker.length) <= 1 ? editDistance(wanted, ticker) : Infinity;
    const nameEdit = wanted.length >= 5 && Math.abs(wanted.length - company.length) <= 3 ? editDistance(wanted, company) : Infinity;
    const soundEdit = sound.length >= 4 && Math.abs(sound.length - companySound.length) <= 1 ? editDistance(sound, companySound) : Infinity;
    // Very short tickers have many one-letter neighbors. Only suggest those from
    // the user's own context, plus the known clipped AVAV pronunciation.
    const tickerScore = tickerEdit <= 1 && (preferred || wanted.length >= 4 || wanted === 'ava' && ticker === 'avav') ? 23 - 7 * tickerEdit : 0;
    const nameScore = nameEdit <= (wanted.length >= 9 ? 2 : 1) ? 32 - 5 * nameEdit : 0;
    const phoneticScore = soundEdit <= (sound.length >= 6 ? 1 : 0) ? 25 - 6 * soundEdit : 0;
    const rank = Math.max(ticker !== wanted ? tickerScore : 0, nameScore, phoneticScore);
    if (!rank) return;
    const market = lookup.exchange || exchange || undefined;
    const key = [ticker, market].join(' ');
    const total = rank + (preferred ? 6 : 0) + (market === 'US' ? 1 : 0);
    const prior = candidates.get(key);
    if (!prior || total > prior.score) candidates.set(key, { request: { ...lookup, query: symbol, ticker: true, exchange: market }, score: total });
  };
  for (const [symbol, name, exchange] of watched) score(symbol, name, exchange, true);
  for (const [symbol, name, exchange] of [...initial, ...rows]) score(symbol, name, exchange, false);
  const ranked = [...candidates.values()].sort((a, b) => b.score - a.score);
  return ranked.filter(item => item.score >= ranked[0].score - 6).slice(0, 3).map(item => item.request);
}
