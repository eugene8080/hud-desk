// Markets (2026-12-10; docs/markets.md): the glasses' watchlist and detail pages, and the phone's Markets card.
//
// Pure helpers only (no screen code; main.ts draws the glasses pages, phone-markets.ts the card):
// - the shapes the bridge answers (bridge/markets.mjs) and any phone-side provider must answer too;
// - MarketsSource, the seam between the pages and where the data comes from: the bridge (api.markets, Bloomberg on
//   the PC) and the phone-side Twelve Data provider share the same four calls;
// - the watchlist row, the row 0 label, the detail page's lines and the error words.
//
// Every page that shows data shows its source, the data time and the delay note (Even's Finance track rules).
// Numbers are written in the interface language's style (Intl), with ASCII K/M/B/T for large amounts: the glasses'
// native font and every pixel font draw those, and finance readers know them in every language.
import { intlLocale, t, type Key } from './i18n';
import type { SessionColumns } from './session-list';
import { TWELVE_DATA, TWELVE_DATA_DELAY, TWELVE_DATA_SOURCE } from './markets-twelve-data';
import { FMP, FMP_DELAY, FMP_SOURCE } from './markets-fmp';
import { COMBINED, COMBINED_DELAY, COMBINED_NAME, COMBINED_SOURCE } from './markets-combined';
import { indexDisplayName, isMarketIndex } from './markets-intraday';
import { assetClassOf, listedClass, priceDigits } from './markets-asset-class';
import { marketMarker } from './markets-read';

// ---- Shapes: app/src/markets-contract.ts (shared with HUD Markets, app/src/markets-entry.ts) ----
import type { CompanyRead, DailySeriesView, IndexStandIn, IntradayView, MarketDetail, MarketQuote, MarketQuotes, MarketsChange, MarketsEnvelope, MarketsSettings, MarketYear, StandInIntraday } from './markets-contract';
export type { AnalystBroker, AnalystHistoryPoint, AnalystPeriod, AnalystRatingBucket, AnalystSummary, CompanyAnalysts, CompanyRead, CompanyView, DailySeriesView, IndexStandIn, MarketDetail, MarketEstimates, MarketQuote, MarketQuotes, MarketRatings, MarketsChange, MarketsEnvelope, MarketsProviderInfo,
  MarketsSettings, MarketYear, SegmentSeries, StandInIntraday } from './markets-contract';

// Where the Markets pages read from. Errors are Error objects whose message is the code ('terminal-offline', ...).
export type MarketReadOptions = { refresh?: boolean };
export type MarketQuotaInfo = { provider: string; used: number; limit: number | null; resetAt: string; dailyLimited?: boolean };
export type MarketsSource = {
  settings(): Promise<MarketsSettings>;
  saveSettings(change: MarketsChange): Promise<MarketsSettings>;
  quotes(provider?: string, options?: MarketReadOptions): Promise<MarketQuotes>;
  detail(symbol: string, provider?: string, options?: MarketReadOptions): Promise<MarketDetail>;
  lookup?(request: import('./markets-lookup').MarketLookup, provider?: string): Promise<import('./markets-lookup').MarketMatch[]>;
  lookupQuote?(symbol: string, provider: string): Promise<MarketQuote | undefined>;
  // The company view (app/src/markets-company.ts): only sources whose provider says company: true answer it (Bloomberg,
  // Demo data); the others throw. Optional so a source without it (an older build's) still fits.
  company?(symbol: string, provider?: string, options?: MarketReadOptions): Promise<CompanyRead>;
  intraday?(symbol: string, provider?: string, options?: MarketReadOptions): Promise<IntradayView>;
  daily?(symbol: string, provider?: string, options?: MarketReadOptions): Promise<DailySeriesView>;
  // The PC bridge's Markets cache (bridge/markets-watchlist-cache.mjs; docs/markets.md 'Markets cache'): bridge source only.
  cacheStats?(): Promise<{ ok: boolean; securities: number; bytes: number }>;
  clearCache?(): Promise<{ ok: boolean; securities: number; bytes: number }>;
};

export type MarketWatchlist = { answer?: MarketQuotes; error?: string; reading?: boolean; failed?: boolean };
export type IntradayRead = {
  intraday?: IntradayView;
  intradayError?: string;
  daily?: DailySeriesView;
  dailyError?: string;
  standIn?: StandInIntraday;
  standInError?: string;
};
export type MarketSecurity = IntradayRead & ({ view: CompanyRead } | { detail: MarketDetail } | { error: string });

export const marketReadError = (error: unknown): string =>
  ((error as Error)?.message || String(error)).replace(/\s+/g, ' ').trim() || 'failed';

// ---- Numbers ----
// Intl's group separator in some languages is a narrow or no-break space the glasses' fonts lack (session-list.ts
// formatCount); Intl's minus in some locales is U+2212. Both become ASCII.
const plain = (text: string) => text.replace(/[\u00a0\u202f\u2009\u2007]/g, ' ').replace(/\u2212/g, '-');
// Exported for the company view (app/src/markets-company.ts), which writes its amounts in the same style.
export function fixed(value: number, digits: number, sign = false): string {
  try {
    return plain(new Intl.NumberFormat(intlLocale('en-GB'), { minimumFractionDigits: digits, maximumFractionDigits: digits,
      ...(sign && { signDisplay: 'exceptZero' as const }) }).format(value));
  } catch {
    const text = value.toFixed(digits);
    return sign && value > 0 ? `+${text}` : text;
  }
}
const ok = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
// A price: two decimals, four below 1 (a currency pair, a penny stock).
export const formatPrice = (value: number) => fixed(value, Math.abs(value) < 1 && value !== 0 ? 4 : 2);
// A change with its sign: '+0.85', '-0.40'.
export const formatChange = (value: number) => fixed(value, value !== 0 && Math.abs(value) < 0.01 ? 4 : 2, true);
// Earnings per share: two decimals.
export const formatEps = (value: number) => fixed(value, 2);
// A percentage change with its sign: '+2.04%', '-2.17%', '0.00%'.
export const formatPct = (value: number) => `${fixed(value, 2, true)}%`;
// A ratio (P/E, EV/EBITDA, a rating): one decimal.
export const formatRatio = (value: number) => fixed(value, 1);
// A large amount: '12.3B', '980M', '1.2T'; below a thousand as is.
export function formatBig(value: number): string {
  const size = Math.abs(value);
  for (const [unit, scale] of [['T', 1e12], ['B', 1e9], ['M', 1e6], ['K', 1e3]] as const) {
    if (size >= scale) return `${fixed(value / scale, size / scale >= 100 ? 0 : 1)}${unit}`;
  }
  return fixed(value, 0);
}

// ---- Symbols and the watchlist row ----
// 'NWTR US Equity' -> 'NWTR US': an equity's yellow key is the default and takes room; other keys stay ('SPX Index').
export const displaySymbol = (symbol: string) => symbol.replace(/ Equity$/, '');
// One watchlist row: the symbol and the name as the title, the price and the day's % change on the right.
export function marketColumns(quote: MarketQuote, marker = marketMarker(quote), busy = false, provider?: string): SessionColumns {
  const state = { marker, ...(busy && { busy }) };
  const owner = quote.provider ?? provider;
  if (quote.dailyLimitReset || quote.retrySeconds !== undefined || quote.cached || quote.error?.startsWith('twelve-') || quote.error?.startsWith('fmp-')) {
    const title = `${displaySymbol(quote.symbol)} · ${marketQuoteStatus(quote, owner)}`;
    return { ...state, title, right: ok(quote.last) ? instrumentPrice(quote.symbol, quote.last) : '' };
  }
  const title = quote.name ? `${displaySymbol(quote.symbol)}  ${quote.name}` : displaySymbol(quote.symbol);
  if (quote.error || !ok(quote.last)) {
    const right = quote.error || quote.asOf !== undefined ? marketsErrorText(quote.error ?? 'no price') : '';
    return { ...state, title, right };
  }
  const pct = ok(quote.changePct) ? ` ${formatPct(quote.changePct)}` : '';
  return { ...state, title, right: `${instrumentPrice(quote.symbol, quote.last)}${pct}` };
}

// ---- Times ----
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
function hm(ms: number): string {
  return new Intl.DateTimeFormat(intlLocale('en-GB'), { timeZone: zone(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
}
// Chart axis clocks use this same zone and the same 24-hour form as dataTime.
export function clockText(ms: number): string {
  return Number.isFinite(ms) ? hm(ms) : '';
}
function dayMonth(ms: number, withYear = false, utc = false): string {
  return plain(new Intl.DateTimeFormat(intlLocale('en-GB'), { timeZone: utc ? 'UTC' : zone(), day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) }).format(ms));
}
const sameDay = (a: number, b: number) => dayMonth(a, true) === dayMonth(b, true);
// A calendar date ('2027-02-03') as '3 Feb 2027' in the interface language (no time zone shift: the date as written).
export const dateText = (ymd: string) => dayMonth(Date.parse(`${ymd}T12:00:00Z`), true, true);
// Short day + month ('11 Sep') in UTC for daily chart X-axis ticks.
export function shortDateText(ms: number): string {
  return Number.isFinite(ms) ? dayMonth(ms, false, true) : '';
}
// The data time in the phone's time zone: '08:00' today, '9 Dec 21:00' on another day.
export function dataTime(iso: string | undefined, now = Date.now()): string {
  const ms = Date.parse(iso ?? '');
  if (!Number.isFinite(ms)) return '';
  return sameDay(ms, now) ? hm(ms) : `${dayMonth(ms)} ${hm(ms)}`;
}
// The last trade: a date-time as dataTime; a bare date ('2026-12-09') as '9 Dec' (no time known).
export function tradeText(time: string | undefined, now = Date.now()): string {
  if (!time) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(time)) return dayMonth(Date.parse(`${time}T12:00:00Z`), false, true);
  return dataTime(time, now);
}

// Reset time in the phone's time zone ('08:00'), using the same clock formatting as dataTime.
function resetTime(iso: string | undefined): string {
  const ms = Date.parse(iso ?? '');
  return Number.isFinite(ms) ? hm(ms) : '';
}
// Full daily-limit sentence for the phone's watchlist banner and detail/intraday errors.
export function dailyLimitText(iso: string | undefined, provider?: string): string {
  const reset = resetTime(iso);
  if (provider === FMP) return reset ? t('marketsFmpDaily', reset) : t('marketsFmpIntradayLimit');
  return reset ? t('marketsTwelveDaily', reset) : t('marketsIntradayCredit');
}

// Minimal daily quota line shown under the phone watchlist only when it matters:
// - free plans: silent below 80%, usage + reset time from 80% to 99%, daily-limit sentence at 100% or after a daily 429;
// - paid plans (limit === null): silent until a daily-limit answer arrives.
export function marketQuotaLine(quotas: readonly MarketQuotaInfo[]): string {
  const parts: string[] = [];
  for (const q of quotas) {
    if (q.dailyLimited || (q.limit !== null && q.limit > 0 && q.used >= q.limit)) {
      parts.push(dailyLimitText(q.resetAt, q.provider));
      continue;
    }
    if (q.limit === null || q.limit <= 0) continue;
    if (q.used < Math.ceil(q.limit * 0.8)) continue;
    const reset = resetTime(q.resetAt);
    if (!reset) continue;
    const key = q.provider === FMP ? 'marketsFmpQuota' : 'marketsTwelveQuota';
    parts.push(t(key, q.used, q.limit, reset));
  }
  return parts.join(' · ');
}

// Row 0's right label: the source and the data time ('Bloomberg 08:00', 'Twelve Data + FMP 08:00' when both phone
// sources are on), '(old)' while the provider failed and the prices are kept ones, or the daily-limit reset when a
// provider's daily credits are used up, and the page ('2/3') when the watchlist has more than one.
export function marketsHead(answer: Pick<MarketsEnvelope, 'source' | 'asOf' | 'stale' | 'dailyLimitReset'> & { provider?: string }, page = 0, pages = 1, now = Date.now()): string {
  const reset = resetTime(answer.dailyLimitReset);
  const time = dataTime(answer.asOf, now);
  const bothOn = answer.provider === COMBINED || answer.source === COMBINED_SOURCE || answer.source === COMBINED_NAME;
  const label = bothOn ? (answer.stale || pages > 1 ? 'TD + FMP' : COMBINED_NAME) : answer.source;
  const head = reset ? t('marketsTwelveDailyHead', reset)
    : answer.stale ? t('marketsHeadStale', label, time) : `${label} ${time}`.trim();
  return pages > 1 ? `${head} ${page + 1}/${pages}` : head;
}

// ---- Errors ----
const ERROR_KEYS: Record<string, Key> = {
  'terminal-offline': 'marketsTerminalOffline', 'not-logged-in': 'marketsNotLoggedIn', 'not-entitled': 'marketsNotEntitled',
  'no-python': 'marketsNoPython', 'no-blpapi': 'marketsNoPython', timeout: 'marketsTimeout',
  'unknown symbol': 'marketsUnknownSymbol', 'bad symbol': 'marketsBadSymbol', 'no price': 'marketsNoPrice', 'no data': 'marketsNoPrice',
  'twelve-key-required': 'marketsKeyRequired', 'twelve-key-access': 'marketsKeyAccess', 'twelve-plan': 'marketsTwelvePlan', 'twelve-unavailable': 'marketsTwelveUnavailable',
  'markets-needs-bridge': 'marketsBridgeRequired', 'twelve-storage': 'marketsStorage',
  'twelve-limit': 'marketsIntradayCredit',
  'fmp-key-required': 'marketsFmpKeyRequired', 'fmp-key-access': 'marketsFmpKeyAccess',
  'fmp-plan': 'marketsFmpPlan', 'fmp-unavailable': 'marketsFmpUnavailable',
  'fmp-storage': 'marketsStorage', 'fmp-limit': 'marketsFmpIntradayLimit',
};
// One choice at a time. Bridge sources appear only when the bridge lists them.
export function marketSourceChoices(providers: { id: string }[]): string[] {
  const choices = [COMBINED, FMP, TWELVE_DATA];
  for (const id of ['bloomberg', 'capital-iq-mock']) {
    if (providers.some(item => item.id === id)) choices.push(id);
  }
  return choices;
}

export function marketChoiceLabel(id: string, providers: { id: string; name: string }[]): string {
  if (id === FMP) return t('marketsFmpRadio');
  if (id === TWELVE_DATA) return t('marketsTwelveRadio');
  if (id === 'bloomberg') return t('marketsBloombergChoice');
  if (id === 'capital-iq-mock') return providers.find(item => item.id === id)?.name ?? 'Capital IQ Mock';
  return t('marketsCombinedRecommended');
}

// The words for a failure code; an unknown code is shown after 'Markets failed' so its reason is never hidden.
export function marketsErrorText(code: string): string {
  if (code.startsWith('twelve-daily:')) return dailyLimitText(code.slice('twelve-daily:'.length), TWELVE_DATA);
  if (code.startsWith('fmp-daily:')) return dailyLimitText(code.slice('fmp-daily:'.length), FMP);
  const key = ERROR_KEYS[code];
  return key ? t(key) : t('marketsFailed', code || '?');
}
// One line for a ticker whose read has no intraday series. A known failure keeps its words; otherwise "no data".
export function intradayMissingLine(error?: string): string {
  return t('marketsNoIntraday', error ? marketsErrorText(error) : t('noInfo'));
}

// Resolve which provider actually produced a combined-source view from its source label.
export function effectiveMarketsProvider(provider: string | undefined, source?: string): string {
  if (provider === COMBINED) {
    if (source === TWELVE_DATA_SOURCE) return TWELVE_DATA;
    if (source === FMP_SOURCE) return FMP;
    return COMBINED;
  }
  return provider ?? '';
}

// The delay note in the interface language for a known provider; the provider's own (English) note otherwise.
export function delayText(provider: string, delayNote: string, source?: string): string {
  const eff = effectiveMarketsProvider(provider, source);
  if (eff === TWELVE_DATA && (!delayNote || delayNote === TWELVE_DATA_DELAY)) return t('marketsTwelveDelay');
  if (eff === FMP && (!delayNote || delayNote === FMP_DELAY)) return t('marketsFmpDelay');
  if (eff === COMBINED && (!delayNote || delayNote === COMBINED_DELAY)) {
    return t('marketsCombinedDelay', t('marketsTwelveDelayShort'), t('marketsFmpDelay'));
  }
  return eff === 'bloomberg' ? t('marketsDelayBloomberg') : delayNote;
}

export function marketQuoteStatus(quote: MarketQuote, provider?: string): string {
  const owner = quote.provider ?? provider;
  const fmp = owner === FMP || quote.error?.startsWith('fmp-');
  if (quote.dailyLimitReset) {
    const reset = resetTime(quote.dailyLimitReset);
    if (fmp) return reset ? t('marketsFmpDailyRow', reset) : t('marketsFmpIntradayLimit');
    return reset ? t('marketsTwelveDailyRow', reset) : t('marketsIntradayCredit');
  }
  if (quote.retrySeconds !== undefined) {
    const seconds = Math.max(1, Math.ceil(quote.retrySeconds));
    if (fmp) return seconds <= 90 ? t('marketsFmpLimit', seconds) : t('marketsFmpLimitMin', Math.ceil(seconds / 60));
    return seconds <= 90 ? t('marketsTwelveLimit', seconds) : t('marketsTwelveLimitMin', Math.ceil(seconds / 60));
  }
  if (quote.cached) return t('marketsCached');
  return quote.error ? marketsErrorText(quote.error) : '';
}

export function quoteTimeText(quote: MarketQuote, now = Date.now()): string {
  const time = tradeText(quote.time, now);
  return time ? t('marketsQuoteTime', time) : t('marketsQuoteTimeUnknown');
}

export function intradayFacts(view: IntradayView): string[] {
  const latest = view.last ?? view.points.at(-1)!.close;
  const baseline = view.previousClose;
  const change = baseline === undefined ? '' : formatChange(latest - baseline);
  const percent = baseline ? formatPct((latest - baseline) / Math.abs(baseline) * 100) : '';
  return [
    [intradayPrice(view, latest), view.currency, change, percent].filter(Boolean).join(' '),
    ([[t('marketsOpen'), view.open], [t('marketsHigh'), view.high], [t('marketsLow'), view.low]] as const)
      .flatMap(([label, value]) => value === undefined ? [] : [`${label} ${intradayPrice(view, value)}`]).join(' · '),
  ].filter(Boolean);
}

// Price digits by asset class (markets-asset-class.ts priceDigits): Bitcoin 44,281.53, EURUSD 1.0842, USDJPY 155.23,
// an index 2 digits. Shares, ETFs and funds keep the watchlist rule (formatPrice). Before asset classes every Curncy
// showed 4 digits (Bitcoin 44281.5300).
export const instrumentPrice = (symbol: string, value: number) => {
  const assetClass = assetClassOf(symbol);
  return listedClass(assetClass) || assetClass === 'other' ? formatPrice(value) : fixed(value, priceDigits(value, assetClass));
};

export const intradayPrice = (view: IntradayView, value: number) => instrumentPrice(view.symbol, value);

export function intradaySource(view: IntradayView, provider: string, error?: string, credit = false): string {
  return sourceLine({ ok: true, provider, source: view.source, asOf: view.asOf, delayNote: view.delayNote ?? '',
    ...(error && { stale: { error } }) }, Date.now(), credit);
}

export function dailyHeader(view: DailySeriesView): string {
  return t('marketsDailyHeader', indexDisplayName(view.symbol, view.name), view.months);
}

export function standInHeader(standIn: IndexStandIn): string {
  return t(standIn.exact ? 'marketsStandInTracks' : 'marketsStandInEtf', standIn.etf, standIn.indexName);
}

export function dailyFacts(view: DailySeriesView): string[] {
  const latest = view.last ?? view.points.at(-1)!.close;
  const first = view.points.length > 1 ? view.points[0].close : undefined;
  const change = first === undefined ? '' : formatChange(latest - first);
  const percent = first ? formatPct((latest - first) / Math.abs(first) * 100) : '';
  return [
    [formatPrice(latest), view.currency, change, percent].filter(Boolean).join(' '),
    ([[t('marketsHigh'), view.high], [t('marketsLow'), view.low]] as const)
      .flatMap(([label, value]) => value === undefined ? [] : [`${label} ${formatPrice(value)}`]).join(' · '),
  ].filter(Boolean);
}

export function dailySource(view: DailySeriesView, provider: string, error?: string, credit = false): string {
  return sourceLine({ ok: true, provider, source: view.source, asOf: view.asOf, delayNote: view.delayNote ?? '',
    ...(error && { stale: { error } }) }, Date.now(), credit);
}

export function twelveDataListNote(rows: MarketQuote[], note: string, provider: string = TWELVE_DATA, source?: string): string {
  const priced = rows.filter(row => ok(row.last));
  const time = priced.length && priced.every(row => row.time) ? priced.map(row => row.time!).sort()[0] : undefined;
  const trade = tradeText(time, Date.now());
  const label = trade ? t('marketsOldestQuote', trade) : t('marketsQuoteTimeUnknown');
  const eff = effectiveMarketsProvider(provider, source);
  const delay = eff === FMP
    ? (!note || note === FMP_DELAY ? t('marketsFmpDelay') : note)
    : eff === COMBINED
      ? (!note || note === COMBINED_DELAY ? t('marketsCombinedListDelay') : note)
      : (!note || note === TWELVE_DATA_DELAY ? t('marketsTwelveDelayShort') : note);
  // The data credit follows the rows' own providers (a combined list tags each row): FMP rows only -> FMP's credit, FMP and
  // Twelve Data rows -> both named, no FMP row -> no credit.
  const rowProviders = new Set(priced.map(row => row.provider ?? (eff === COMBINED ? TWELVE_DATA : eff)));
  const credit = !rowProviders.has(FMP) ? ''
    : rowProviders.has(TWELVE_DATA) ? COMBINED_CREDIT : FMP_CREDIT;
  // The credit takes the place of 'Oldest quote <time>': this is one native row (540 px) and the row 0 label above the
  // list already shows the data time. A list with no FMP row keeps the old wording unchanged.
  return (credit ? [credit, delay] : [priced.length ? label : '', delay]).filter(Boolean).join(' · ');
}

// ---- The detail page ----
// 'FY26' for a December year end, 'FY3/27' otherwise, the provider's 'FY1'/'FY2' when the period is unknown.
export function yearLabel(year: MarketYear): string {
  const match = /^(\d{4})-(\d{2})$/.exec(year.period ?? '');
  if (!match) return year.label;
  const yy = match[1].slice(2), month = Number(match[2]);
  return month === 12 ? `FY${yy}` : `FY${month}/${yy}`;
}
const pairs = (items: [string, number | undefined, (n: number) => string][]) =>
  items.filter(([, value]) => ok(value)).map(([label, value, format]) => `${label} ${format(value as number)}`).join(' · ');

// The detail page's lines: the price block, the consensus block, then source, data time and delay. Missing figures
// are left out (an index has no EPS); a year with nothing is left out; an estimates block with nothing says so.
export function detailLines(detail: MarketDetail, now = Date.now(), credit = false): string[] {
  const { quote, estimates } = detail;
  const eff = effectiveMarketsProvider(detail.provider, detail.source);
  const quoteProvider = quote.provider ?? (eff === COMBINED ? TWELVE_DATA : eff);
  const lines: string[] = [quote.name ? `${displaySymbol(detail.symbol)} · ${quote.name}` : displaySymbol(detail.symbol)];
  const status = quote.dailyLimitReset ? dailyLimitText(quote.dailyLimitReset, quoteProvider) : marketQuoteStatus(quote, quoteProvider);
  if (status) lines.push(status);
  if (!ok(quote.last)) {
    if (!status) lines.push(marketsErrorText('no price'));
  }
  else {
    const change = [ok(quote.change) ? formatChange(quote.change) : '', ok(quote.changePct) ? formatPct(quote.changePct) : ''].filter(Boolean).join('  ');
    lines.push(`${instrumentPrice(detail.symbol, quote.last)}${quote.currency ? ` ${quote.currency}` : ''}${change ? `  ${change}` : ''}`);
    const trade = tradeText(quote.time, now);
    const index = isMarketIndex(detail.symbol);
    const showCap = !index && ok(quote.marketCap) && quote.marketCap > 0;
    const facts = [detail.provider === TWELVE_DATA || detail.provider === FMP || detail.provider === COMBINED ? quoteTimeText(quote, now) : trade ? t('marketsLastTrade', trade) : '',
      showCap ? t('marketsCap', formatBig(quote.marketCap as number)) : ''].filter(Boolean);
    if (facts.length) lines.push(facts.join(' · '));
  }
  if (detail.provider === TWELVE_DATA || detail.provider === FMP || detail.provider === COMBINED) {
    const previous = pairs([[t('marketsPreviousClose'), quote.previousClose, formatPrice]]);
    const session = pairs([[t('marketsOpen'), quote.open, formatPrice], [t('marketsHigh'), quote.high, formatPrice], [t('marketsLow'), quote.low, formatPrice]]);
    const volume = pairs([[t('marketsVolume'), quote.volume, formatBig]]);
    const range = ok(quote.yearLow) && ok(quote.yearHigh) ? t('marketsYearRange', formatPrice(quote.yearLow), formatPrice(quote.yearHigh)) : '';
    // Quotes only for Twelve Data: no line about the consensus it lacks (Eugene, 2026-12-10: "we don't need the
    // consensus data screens when ppl don't have bbg"). FMP and Twelve Data + FMP render consensus below when supplied.
    lines.push(...[previous, session, volume, range,
      detail.provider === TWELVE_DATA && detail.stale ? t('marketsOldBecause', marketsErrorText(detail.stale.error)) : ''].filter(Boolean));
  }
  if (detail.provider !== TWELVE_DATA && estimates && !isMarketIndex(detail.symbol)) {
    lines.push(estimates.currency ? t('marketsConsensusIn', estimates.currency) : t('marketsConsensus'));
    let any = false;
    for (const year of estimates.years ?? []) {
      const count = (analysts?: number) => ok(analysts) ? ` (n=${fixed(analysts, 0)})` : '';
      const first = pairs([['EPS', year.eps, value => formatEps(value) + count(year.epsAnalysts)], ['P/E', year.pe, formatRatio]]);
      const second = pairs([[t('marketsRevenue'), year.revenue, value => formatBig(value) + count(year.revenueAnalysts)],
        ['EBITDA', year.ebitda, formatBig], ['EV/EBITDA', year.evEbitda, formatRatio]]);
      if (!first && !second) continue;
      any = true;
      lines.push(`${yearLabel(year)}: ${first || second}`);
      if (first && second) lines.push(`  ${second}`);
    }
    if (ok(estimates.targetPrice)) {
      const upside = ok(quote.last) && quote.last > 0 ? ` (${formatPct((estimates.targetPrice / quote.last - 1) * 100)})` : '';
      const target = formatPrice(estimates.targetPrice) + (quote.currency && estimates.currency !== quote.currency ? ` ${quote.currency}` : '');
      lines.push(`${t('marketsTarget', target)}${upside}`);
      any = true;
    }
    const r = estimates.ratings;
    if (r && (ok(r.buy) || ok(r.hold) || ok(r.sell))) {
      lines.push(t('marketsAnalysts', r.buy ?? 0, r.hold ?? 0, r.sell ?? 0) + (ok(r.average) ? ` · ${t('marketsRating', formatRatio(r.average))}` : ''));
      any = true;
    } else if (r && ok(r.average)) { lines.push(t('marketsRating', formatRatio(r.average))); any = true; }
    if (estimates.nextEarnings) {
      lines.push(t('marketsNextEarnings', dayMonth(Date.parse(`${estimates.nextEarnings}T12:00:00Z`), true, true)));
      any = true;
    }
    if (!any) lines.push(t('marketsNoEstimates'));
  } else if ((detail.provider === FMP || detail.provider === COMBINED) && detail.planLimited) {
    lines.push(`${t('marketsConsensus')}: ${t('marketsFmpPlan')}`);
  }
  // One source line per glasses page (Eugene's 1.0.244 screenshot, 2026-12-10: the Twelve Data page showed it twice, the
  // body copy cut at the right edge): Twelve Data's footer (detailHint) already names the source, the quote time and the
  // delay, so its page has no body line. Bloomberg, FMP and Twelve Data + FMP keep the sourceLine (quoteTicker puts it in the footer once).
  if (detail.provider !== TWELVE_DATA) lines.push(sourceLine(detail, now, credit));
  return lines;
}
// Data credits on the glasses (Eugene, 2026-12-18; FMP asked for a small 'Data powered by FMP' label). The label shows
// only where FMP supplied the data shown, and each provider is credited for its own data only. `source` is the label the
// data itself carries (a combined read names the providers that answered), so the credit follows the data, never the
// setting. FMP alone: 'Data powered by FMP'. Twelve Data and FMP together on one page: 'Data: Twelve Data, FMP'.
// Bloomberg, Twelve Data alone, Yahoo and Demo data get no credit line. A brand credit stays in English in every
// language (docs/markets.md 'Data credits').
export const FMP_CREDIT = 'Data powered by FMP';
export const COMBINED_CREDIT = `Data: ${COMBINED_SOURCE}`;
export function dataCredit(provider: string | undefined, source?: string): string {
  const eff = effectiveMarketsProvider(provider, source);
  if (eff === FMP) return FMP_CREDIT;
  // A combined read whose source label still names both providers (a page that mixes them).
  if (eff === COMBINED && (source === COMBINED_SOURCE || source === COMBINED_NAME)) return COMBINED_CREDIT;
  return '';
}

// 'Bloomberg · data 08:00 · delay per Terminal licence' (and why the data is old, when it is). `credit` (glasses pages
// only; the phone keeps 'Source: FMP') swaps the source words for the data credit when FMP supplied the data.
export function sourceLine(answer: MarketsEnvelope, now = Date.now(), credit = false): string {
  const time = dataTime(answer.asOf, now);
  const eff = effectiveMarketsProvider(answer.provider, answer.source);
  const linked = eff === TWELVE_DATA || eff === FMP || eff === COMBINED;
  const creditText = credit ? dataCredit(answer.provider, answer.source) : '';
  const parts = [creditText || t(linked ? 'marketsSourceLinked' : 'marketsSource', answer.source),
    time ? t('marketsDataAt', time) : '', delayText(answer.provider, answer.delayNote, answer.source)];
  if (answer.stale) parts.push(t('marketsOldBecause', marketsErrorText(answer.stale.error)));
  return parts.filter(Boolean).join(' · ');
}
// The detail page's bottom row: source and data time, always in view while the page turns.
export function detailHint(answer: MarketDetail, now = Date.now()) {
  const eff = effectiveMarketsProvider(answer.provider, answer.source);
  if (eff === TWELVE_DATA) {
    const trade = tradeText(answer.quote.time, now) || t('marketsQuoteTimeUnknown');
    const head = answer.stale ? t('marketsHeadStale', answer.source, trade) : [answer.source, trade].join(' · ');
    return [head, t('marketsTwelveDelayShort')].join(' · ');
  }
  if (eff === FMP) {
    const trade = tradeText(answer.quote.time, now) || dataTime(answer.asOf, now) || t('marketsQuoteTimeUnknown');
    const head = answer.stale ? t('marketsHeadStale', answer.source, trade) : [t('marketsSourceLinked', answer.source), trade].join(' · ');
    return [head, t('marketsFmpDelay')].join(' · ');
  }
  if (eff === COMBINED) {
    const trade = tradeText(answer.quote.time, now) || dataTime(answer.asOf, now) || t('marketsQuoteTimeUnknown');
    const head = answer.stale ? t('marketsHeadStale', answer.source, trade) : [answer.source, trade].join(' · ');
    return [head, t('marketsCombinedListDelay')].join(' · ');
  }
  return answer.stale ? t('marketsHeadStale', answer.source, dataTime(answer.asOf, now)) : `${answer.source} ${dataTime(answer.asOf, now)}`.trim();
}
