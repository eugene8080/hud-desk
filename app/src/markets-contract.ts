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
  // ISO UTC reset time when Twelve Data's daily credit allowance is used up (00:00 UTC on Basic).
  dailyLimitReset?: string;
  cached?: boolean;
  // Optional provider tag set by combined sources so per-row status/reset messages name the right provider.
  provider?: string;
  // 'unknown symbol' | 'no price' | 'no data'
  error?: string;
};

// One fiscal year of consensus. label: 'FY1' (current fiscal year) or 'FY2' (the next); period: the year's last month
// ('2026-12') when the provider names it. Amounts in currency units; eps per share; pe and evEbitda as ratios.
export type MarketYear = { label: string; period?: string; eps?: number; epsAnalysts?: number; revenue?: number; revenueAnalysts?: number;
  ebitda?: number; pe?: number; evEbitda?: number };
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
  // ISO UTC reset time when Twelve Data's daily credit allowance is used up.
  dailyLimitReset?: string;
};

export type MarketDetail = MarketsEnvelope & {
  symbol: string;
  quote: MarketQuote;
  estimates?: MarketEstimates;
  // True when consensus endpoints were refused by the provider's subscription plan (e.g. FMP HTTP 402/403).
  planLimited?: boolean;
};

// GET /api/markets/quotes: one row per watchlist symbol, in the watchlist's order.
export type MarketQuotes = MarketsEnvelope & { items: MarketQuote[] };

// A data source as the bridge describes it (capabilities.markets.providers, the settings answer). company: true when
// the provider answers GET /api/markets/company. False skips the company view. Older capability records omit the flag.
export type MarketsProviderInfo = { id: string; name: string; source: string; delayNote: string; where: 'bridge' | 'phone'; company?: boolean; intraday?: boolean };

/** One session of UTC bar starts, in the price currency and oldest first. */
export type IntradayView = {
  symbol: string;
  source: string;
  asOf: string;
  delayNote?: string;
  currency?: string;
  session: string;
  live: boolean;
  intervalMin: number;
  points: Array<{ t: string; close: number }>;
  previousClose?: number;
  open?: number;
  high?: number;
  low?: number;
  last?: number;
};

/** End-of-day closing series for an index (e.g. 3 months of trading days), oldest first. */
export type DailySeriesView = {
  symbol: string;
  name?: string;
  source: string;
  asOf: string;
  delayNote?: string;
  currency?: string;
  months: number;
  /** Daily closes: `t` is 'YYYY-MM-DD', oldest first. */
  points: Array<{ t: string; close: number }>;
  high?: number;
  low?: number;
  last?: number;
};

/** Major US ETF stand-in used for a 'Today' intraday chart when an index lacks free intraday bars. */
export type IndexStandIn = {
  etf: string;
  indexName: string;
  /** True when the ETF directly tracks the index (^GSPC/SPX -> SPY, ^NDX/NDX -> QQQ, ^DJI/INDU -> DIA); false for ^IXIC -> QQQ (Nasdaq 100 ETF). */
  exact: boolean;
};

export type StandInIntraday = {
  standIn: IndexStandIn;
  series: IntradayView;
};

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

// ---- The company view (2026-12-10; docs/markets.md 'Company view') ----
// GET /api/markets/company?provider=<id>&symbol=<symbol> (behind the pairing token and the private-host gate, like
// /api/markets/detail) -> 200 MarketsCompanyAnswer | the Markets error shape. The screens Eugene keeps in his company
// workbooks: valuation, forward multiples, quarterly and fiscal-year EPS, revenue and EBIT, and both by segment.
// Worker markets-company-bridge (bridge/) produces exactly this JSON; worker markets-company-app (app/) reads it through
// app/src/markets-company.ts parseCompanyView, which drops anything malformed rather than trusting the wire.

// Company sections that a provider's subscription plan refused (e.g. FMP HTTP 402/403).
export type CompanyPlanSection = 'valuation' | 'forward' | 'quarters' | 'annual' | 'ltm' | 'segments';
// Per-section source metadata when a combined source mixes providers across pages.
export type CompanySectionSource = { source: string; asOf: string; delayNote?: string };

// One product-segment series per segment, annual, oldest period first; values[i] belongs to periods[i] (null: none).
export type SegmentSeries = { periods: string[]; series: Array<{ name: string; values: Array<number | null> }> };

// Normalised analyst recommendation bucket.
export type AnalystRatingBucket = 'buy' | 'hold' | 'sell';

// Timeframes for the ANR analyst history chart (5Y uses monthly points; 6M/1Y/2Y use weekly points).
export type AnalystPeriod = '6M' | '1Y' | '2Y' | '5Y';

// One historical point of analyst ratings, consensus target price and stock price (oldest first).
export type AnalystHistoryPoint = {
  // 'YYYY-MM-DD'
  date: string;
  buy?: number;
  hold?: number;
  sell?: number;
  total?: number;
  consensus?: number;
  target?: number;
  price?: number;
};

// Aggregate analyst consensus: Buy / Hold / Sell counts, 1..5 consensus rating, 12-month targets, return potential and LTM return.
export type AnalystSummary = {
  buy?: number;
  hold?: number;
  sell?: number;
  total?: number;
  // Consensus rating on a 1 (sell) .. 5 (buy) scale (Bloomberg EQY_REC_CONS, FMP weighted average).
  consensus?: number;
  // Consensus rating 4 weeks earlier (for the ANR up/down mark).
  consensus4w?: number;
  // 12-month price targets in the company's currency.
  targetMean?: number;
  targetMedian?: number;
  targetHigh?: number;
  targetLow?: number;
  // Number of analysts providing a target price and total covering analysts (e.g. 61/91 from BEST_ANALYST_RECS_BULK).
  targetCount?: number;
  targetAnalysts?: number;
  // Return potential vs valuation.price: (targetMean - price) / price * 100.
  upsidePct?: number;
  // 52-week price return: (price - price52w) / price52w * 100.
  ltmReturnPct?: number;
  // Price 52 weeks earlier (used to recompute ltmReturnPct when repricing cached company data).
  price52w?: number;
};

// One broker's latest recommendation row (Bloomberg BEST_ANALYST_RECS_BULK, FMP paid /stable/grades, Demo).
export type AnalystBroker = {
  firm: string;
  analyst?: string;
  // Normalised Buy / Hold / Sell bucket when recognised from rating text or score.
  bucket?: AnalystRatingBucket;
  // Provider's own recommendation word (e.g. 'Overweight', 'Outperform', 'Neutral').
  rating?: string;
  // Optional numeric rating (1..5).
  score?: number;
  // 12-month price target in the company's currency.
  target?: number;
  // 'YYYY-MM-DD'
  date?: string;
  // Action code / label (e.g. 'Maintain', 'Upgrade', 'Downgrade').
  action?: string;
};

// Analyst ratings section of CompanyView. brokers are newest first, at most 40 kept; brokerCount is the provider's
// total before capping (so the glasses footer can report 'N of M, newest first'). history is 2Y weekly (~105 pts)
// and historyMonthly is 5Y monthly (~60 pts), both oldest first, for the ANR screen.
export type CompanyAnalysts = {
  summary?: AnalystSummary;
  brokers?: AnalystBroker[];
  brokerCount?: number;
  history?: AnalystHistoryPoint[];
  historyMonthly?: AnalystHistoryPoint[];
};

export type CompanyView = {
  symbol: string;
  name?: string;
  source: string;
  // When the provider read it (ISO, UTC).
  asOf: string;
  delayNote?: string;
  // Every amount below is in this currency (Bloomberg: EQY_FUND_CRNCY overridden to the quote's CRNCY, as detail does).
  currency?: string;
  // Revenue, EBIT, net debt, market cap, TEV and segment values are in millions; EPS per share; P/E a ratio.
  units: 'millions';
  // 1-12 (EQY_FISCAL_YR_END).
  fiscalYearEndMonth?: number;
  // The last reported fiscal year, e.g. 2026.
  lastFiscalYear?: number;
  // 'YYYY-MM-DD' (LATEST_PERIOD_END_DT_FULL_RECORD).
  lastReportedPeriod?: string;
  // 'YYYY-MM-DD' (EXPECTED_REPORT_DT).
  nextEarnings?: string;
  // sharesM BS_SH_OUT (FUND_PER=Q); netDebtM NET_DEBT (FUND_PER=Q; negative = net cash); marketCapM = sharesM * price;
  // tevM = marketCapM + netDebtM.
  valuation?: { price?: number; sharesM?: number; marketCapM?: number; netDebtM?: number; tevM?: number };
  // label 'NTM' | 'CY2026' ...; period '1BF' | '1CY'..'6CY'; pe = price / eps when eps > 0; analysts BEST_EPS_NUMEST.
  forward?: Array<{ label: string; period: string; eps?: number; pe?: number; analysts?: number }>;
  // 8 fiscal quarters: Q1 of lastFiscalYear .. Q4 of lastFiscalYear + 1; label '2026Q1'; surprise = actual - estimate.
  quarters?: Array<{ label: string; estimate?: number; actual?: number; surprise?: number; basis?: 'adjusted' | 'gaap' }>;
  // Actuals: the last 5 fiscal years; estimates: lastFiscalYear + 1 .. + 5 (BEST_EPS 1FY..5FY, BEST_SALES / BEST_EBIT
  // when available). label 'FY2022'.
  annual?: Array<{ label: string; fiscalYear: number; kind: 'actual' | 'estimate'; revenueM?: number; ebitM?: number; eps?: number }>;
  ltm?: { revenueM?: number; ebitM?: number; eps?: number };
  // Annual, product segments.
  segments?: { revenue?: SegmentSeries; ebit?: SegmentSeries };
  // Optional analyst ratings summary and per-broker rows.
  analysts?: CompanyAnalysts;
  // Sections explicitly refused by the user's provider plan (never placeholders for data a source does not offer).
  planLimited?: CompanyPlanSection[];
  // Per-section attribution when a combined source mixes providers across pages (e.g. FMP fundamentals + Twelve Data quarters).
  sectionSources?: Partial<Record<'overview' | 'quarters' | 'fundamentals', CompanySectionSource>>;
};

// The route's answer. stale: the provider failed just now and this is a view read in the last 30 minutes (the bridge's
// readCompany, docs/markets.md 'Company view'); error is its code, as on the other Markets answers.
// refreshing (2026-12-18, docs/markets.md 'Markets cache'): the bridge answered its cached view and is reading the changed
// blocks in the background; ask again shortly for the fresh view.
export type MarketsCompanyAnswer = { company: CompanyView; stale?: { error: string }; refreshing?: boolean };
// What the app keeps of one read: the view, and whether it is a kept one.
export type CompanyRead = CompanyView & { stale?: { error: string }; refreshing?: boolean };
