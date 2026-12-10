/** Wire shapes shared by the bridge and phone providers. Times are UTC when a clock is supplied. */
export type MarketQuote = {
  symbol: string;
  name?: string;
  last?: number;
  change?: number;
  changePct?: number;
  currency?: string;
  time?: string;
  asOf?: string;
  marketCap?: number;
  error?: string;
};

export type MarketEstimates = {
  currency?: string;
  years?: { label: string; period?: string; eps?: number; revenue?: number; ebitda?: number; pe?: number; evEbitda?: number }[];
  targetPrice?: number;
  ratings?: { buy?: number; hold?: number; sell?: number; average?: number };
  nextEarnings?: string;
};

export type MarketDetail = {
  ok: true;
  provider: string;
  source: string;
  delayNote: string;
  asOf: string;
  symbol: string;
  quote: MarketQuote;
  estimates?: MarketEstimates;
  stale?: { error: string };
};
