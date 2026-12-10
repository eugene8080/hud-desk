/** Wire shapes shared by the bridge and phone providers. Times are UTC when a clock is supplied. */
// docs/markets.md 'Shapes'. The bridge's routes (bridge/markets.mjs) answer these; a phone-side provider (HUD Markets:
// app/src/markets-entry.ts, app/src/markets-twelve-data.ts) returns the same quote and detail fields.
// MarketQuote, MarketEstimates and MarketDetail came first (worker markets-phone, 2026-12-10). Worker markets-core added
// the rest the same day: the watchlist answer (MarketQuotes) and the settings and provider shapes, because the HUD Desk
// Markets module reads its watchlist and its data source from the bridge, and one file of wire shapes keeps the two apps
// on the same contract.
export type MarketQuote = {
  symbol: string;
  name?: string;
  last?: number;
  change?: number;
  changePct?: number;
  currency?: string;
  // The last trade: ISO date-time in UTC ('2026-12-09T21:00:00Z'), or a date ('2026-12-09') when no time is known.
  time?: string;
  // When the provider read this row (ISO, UTC).
  asOf?: string;
  // In currency units (not millions).
  marketCap?: number;
  previousClose?: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
  yearLow?: number;
  yearHigh?: number;
  retrySeconds?: number;
  cached?: boolean;
  // 'unknown symbol' | 'no price' | 'no data'
  error?: string;
};

// One fiscal year of consensus. label: 'FY1' (current fiscal year) or 'FY2' (the next); period: the year's last month
// ('2026-12') when the provider names it. Amounts in currency units; eps per share; pe and evEbitda as ratios.
export type MarketYear = { label: string; period?: string; eps?: number; revenue?: number; ebitda?: number; pe?: number; evEbitda?: number };
// Analyst recommendation counts and the average rating (1 sell .. 5 buy).
export type MarketRatings = { buy?: number; hold?: number; sell?: number; average?: number };

export type MarketEstimates = {
  currency?: string;
  years?: MarketYear[];
  targetPrice?: number;
  ratings?: MarketRatings;
  // 'YYYY-MM-DD'
  nextEarnings?: string;
};

// What every answer that carries data names (Even's Finance track rules: source, timestamps, delay). stale: the
// provider failed just now and these are kept values; error is its code ('terminal-offline', ...).
export type MarketsEnvelope = {
  ok: true;
  provider: string;
  source: string;
  delayNote: string;
  // When the data was read (ISO, UTC): for a list, the oldest row's.
  asOf: string;
  stale?: { error: string };
};

export type MarketDetail = MarketsEnvelope & {
  symbol: string;
  quote: MarketQuote;
  estimates?: MarketEstimates;
};

// GET /api/markets/quotes: one row per watchlist symbol, in the watchlist's order.
export type MarketQuotes = MarketsEnvelope & { items: MarketQuote[] };

// A data source as the bridge describes it (capabilities.markets.providers, the settings answer).
export type MarketsProviderInfo = { id: string; name: string; source: string; delayNote: string; where: 'bridge' | 'phone' };

// GET/POST /api/markets/settings: the chosen provider, its watchlist, every provider's list (symbols are
// provider-specific: 'IBM US Equity' for Bloomberg), the providers and the most symbols one list may hold.
export type MarketsSettings = {
  ok: true;
  provider: string;
  watchlist: string[];
  watchlists: Record<string, string[]>;
  providers: MarketsProviderInfo[];
  max: number;
};
// POST /api/markets/settings body: either or both; watchlist is the chosen provider's whole list.
export type MarketsChange = { provider?: string; watchlist?: string[] };
