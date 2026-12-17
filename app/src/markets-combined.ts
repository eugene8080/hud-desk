// Combined Twelve Data + FMP phone source (2026-12-11; docs/markets.md 'Twelve Data + FMP').
//
// Routes each piece of Markets data to the provider that carries it on the user's plans, with the other as fallback:
// - watchlist quotes and quote page: Twelve Data first (live-ish free tier), FMP when Twelve Data fails or is out of credits;
// - intraday 5-minute chart: Twelve Data first, FMP fallback;
// - company view (valuation, forward multiples, fiscal years, LTM, charts, consensus, target, ratings, next earnings):
//   FMP first; Twelve Data only where it supplies a missing field (price if absent, quarterly EPS via /earnings when on
//   a paid Twelve Data plan and FMP lacks quarters);
// - attribution: every answer names only the provider(s) whose data it actually shows ('Twelve Data', 'FMP', or
//   'Twelve Data, FMP' when mixed), each with its own delay note. Both providers keep their own rate limits and daily
//   counters unchanged.
import type {
  CompanyRead, CompanySectionSource, CompanyView, DailySeriesView, IntradayView, MarketDetail, MarketQuote, MarketQuotes,
  MarketsProviderInfo,
} from './markets-contract';
import { isMarketIndex } from './markets-intraday';
import { assetClassOf, listedClass } from './markets-asset-class';
import {
  TWELVE_DATA, TWELVE_DATA_DELAY, TWELVE_DATA_SOURCE, twelveDataSymbol,
  type createTwelveDataReader, type TwelveDataEarningsRow,
} from './markets-twelve-data';
import {
  FMP, FMP_DELAY, FMP_MAX, FMP_SOURCE, fmpSymbol,
  type createFmpReader,
} from './markets-fmp';

export const COMBINED = 'twelve-fmp';
export const COMBINED_NAME = 'Twelve Data + FMP';
export const COMBINED_SOURCE = 'Twelve Data, FMP';
export const COMBINED_DELAY = 'Twelve Data: delay by venue and plan. FMP: delay depends on your FMP plan.';
export const COMBINED_MAX = FMP_MAX;

const MINUTE = 60_000;
const DAY = 86_400_000;

export function combinedSymbol(text: string): string | null {
  const symbol = text.trim().toUpperCase();
  return twelveDataSymbol(symbol) || fmpSymbol(symbol) ? symbol : null;
}

export const combinedProviderInfo = (): MarketsProviderInfo => ({
  id: COMBINED,
  name: COMBINED_NAME,
  source: COMBINED_SOURCE,
  delayNote: COMBINED_DELAY,
  where: 'phone',
  company: true,
  intraday: true,
});

// Not a listed security: no FMP company or consensus read for it. The class a provider reported for the symbol
// (markets-asset-class.ts; FMP's BTCUSD is crypto), else its symbol form (^GSPC, EURUSD=X, a Bloomberg yellow key).
const isNonEquity = (symbol: string) => isMarketIndex(symbol) || symbol.includes('=') || !listedClass(assetClassOf(symbol));
const errCode = (error: unknown) => ((error as Error)?.message || String(error)).replace(/\s+/g, ' ').trim() || 'failed';

function usableQuote(q: MarketQuote | undefined): q is MarketQuote & { last: number } {
  return !!q && typeof q.last === 'number' && Number.isFinite(q.last)
    && !q.error && !q.dailyLimitReset && q.retrySeconds === undefined && !q.cached;
}

function sourceMeta(hasTwelve: boolean, hasFmp: boolean): { source: string; delayNote: string } {
  if (hasTwelve && hasFmp) return { source: COMBINED_SOURCE, delayNote: COMBINED_DELAY };
  if (hasFmp) return { source: FMP_SOURCE, delayNote: FMP_DELAY };
  return { source: TWELVE_DATA_SOURCE, delayNote: TWELVE_DATA_DELAY };
}

function oldestAsOf(values: Array<string | undefined>): string {
  const valid = values.filter((v): v is string => !!v && Number.isFinite(Date.parse(v))).sort();
  return valid[0] ?? '';
}

function quarterLabelFromReportDate(reportDate: string, fyEndMonth = 12): string {
  const ms = Date.parse(`${reportDate}T12:00:00Z`) - 35 * DAY;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const offset = ((month - fyEndMonth - 1 + 12) % 12) + 1;
  const quarter = Math.ceil(offset / 3);
  const fy = fyEndMonth === 12 ? year : (month > fyEndMonth ? year + 1 : year);
  return `${fy}Q${quarter}`;
}

function mapTwelveDataQuarters(
  rows: TwelveDataEarningsRow[], fyEndMonth: number, nowMs: number,
): { quarters?: CompanyView['quarters']; nextEarnings?: string } {
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const nextEarnings = rows.find(r => r.date >= today && r.epsActual === undefined)?.date;
  const reported = rows.filter(r => r.epsActual !== undefined);
  const upcoming = rows.filter(r => r.epsActual === undefined && r.date >= today).slice(0, 2);
  const picked = [...reported.slice(-(8 - upcoming.length)), ...upcoming];
  if (!picked.length) return { nextEarnings };
  const seen = new Set<string>();
  const quarters: NonNullable<CompanyView['quarters']> = picked.map(r => {
    let label = quarterLabelFromReportDate(r.date, fyEndMonth);
    if (seen.has(label)) label = r.date.slice(0, 7);
    seen.add(label);
    const surprise = r.surprise ?? (r.epsActual !== undefined && r.epsEstimated !== undefined ? r.epsActual - r.epsEstimated : undefined);
    return {
      label,
      ...(r.epsEstimated !== undefined && { estimate: r.epsEstimated }),
      ...(r.epsActual !== undefined && { actual: r.epsActual }),
      ...(surprise !== undefined && { surprise }),
      basis: 'adjusted' as const,
    };
  });
  return { quarters, nextEarnings };
}

type TwelveReader = ReturnType<typeof createTwelveDataReader>;
type FmpReader = ReturnType<typeof createFmpReader>;

export function createCombinedReader(twelveReader: TwelveReader, fmpReader: FmpReader, now = Date.now) {
  // Remember short-lived FMP plan refusals from a company() call so the immediate detail() fallback
  // shows 'Consensus: Not in your FMP plan' without burning a second FMP request.
  const fmpPlanRefused = new Map<string, number>();

  async function quotes(symbols: string[], twelveKey: string, fmpKey: string, options?: { refresh?: boolean }): Promise<MarketQuotes> {
    if (!symbols.length) {
      return { ok: true, provider: COMBINED, source: TWELVE_DATA_SOURCE, delayNote: TWELVE_DATA_DELAY, asOf: '', items: [] };
    }
    const tdEligible = twelveKey ? symbols.filter(s => twelveDataSymbol(s) === s) : [];
    const tdBySymbol = new Map<string, MarketQuote>();
    if (tdEligible.length) {
      const tdRows = await twelveReader.quotes(tdEligible, twelveKey, options);
      for (const row of tdRows) tdBySymbol.set(row.symbol, row);
    }

    const needFmp = fmpKey
      ? symbols.filter(s => fmpSymbol(s) === s && !usableQuote(tdBySymbol.get(s)))
      : [];
    const fmpBySymbol = new Map<string, MarketQuote>();
    if (needFmp.length) {
      const fmpRows = await fmpReader.quotes(needFmp, fmpKey, options);
      for (const row of fmpRows) fmpBySymbol.set(row.symbol, row);
    }

    const items: MarketQuote[] = symbols.map(symbol => {
      const td = tdBySymbol.get(symbol);
      const fm = fmpBySymbol.get(symbol);
      if (usableQuote(td)) return { ...td, provider: TWELVE_DATA };
      if (usableQuote(fm)) return { ...fm, provider: FMP };
      if (td && typeof td.last === 'number') return { ...td, provider: TWELVE_DATA };
      if (fm && typeof fm.last === 'number') return { ...fm, provider: FMP };
      if (!td && fm) return { ...fm, provider: FMP };
      if (td && (td.dailyLimitReset || td.retrySeconds !== undefined || td.error === 'twelve-key-access' || td.error === 'twelve-key-required')) {
        return { ...td, provider: TWELVE_DATA };
      }
      if (fm && (fm.dailyLimitReset || fm.retrySeconds !== undefined || fm.error === 'fmp-plan' || fm.error === 'fmp-key-access' || fm.error === 'fmp-key-required')) {
        return { ...fm, provider: FMP };
      }
      if (td) return { ...td, provider: TWELVE_DATA };
      if (fm) return { ...fm, provider: FMP };
      return { symbol, error: !twelveKey ? 'twelve-key-required' : !fmpKey ? 'fmp-key-required' : 'twelve-unavailable', provider: !twelveKey ? TWELVE_DATA : FMP };
    });

    const priced = items.filter(item => typeof item.last === 'number');
    const basis = priced.length ? priced : items;
    const hasTwelve = basis.some(item => item.provider === TWELVE_DATA);
    const hasFmp = basis.some(item => item.provider === FMP);
    const { source, delayNote } = sourceMeta(hasTwelve, hasFmp);
    const asOf = oldestAsOf(priced.map(item => item.asOf));
    const staleError = items.find(item => item.cached && item.error)?.error;
    const dailyLimitReset = items.find(item => item.dailyLimitReset)?.dailyLimitReset;
    return {
      ok: true,
      provider: COMBINED,
      source,
      delayNote,
      asOf,
      ...(staleError && { stale: { error: staleError } }),
      ...(dailyLimitReset && { dailyLimitReset }),
      items,
    };
  }

  async function intraday(symbol: string, twelveKey: string, fmpKey: string, options?: { refresh?: boolean }): Promise<IntradayView> {
    if (combinedSymbol(symbol) !== symbol) throw new Error('bad symbol');
    let tdError: string | undefined;
    if (twelveKey && twelveDataSymbol(symbol) === symbol) {
      try { return await twelveReader.intraday(symbol, twelveKey, options); }
      catch (e) { tdError = errCode(e); }
    }
    let fmpError: string | undefined;
    if (fmpKey && fmpSymbol(symbol) === symbol) {
      try { return await fmpReader.intraday(symbol, fmpKey, options); }
      catch (e) { fmpError = errCode(e); }
    }
    if (!tdError && fmpError) throw new Error(fmpError);
    if (tdError && (tdError.startsWith('twelve-daily:') || tdError === 'twelve-limit' || tdError === 'twelve-key-access' || tdError === 'twelve-key-required')) {
      throw new Error(tdError);
    }
    if (tdError && (tdError === 'no data' || tdError === 'unknown symbol') && fmpError) {
      throw new Error(fmpError);
    }
    throw new Error(tdError ?? fmpError ?? (!twelveKey ? 'twelve-key-required' : 'fmp-key-required'));
  }

  // Daily index history: FMP first (FMP's free plan serves index EOD history; Twelve Data Basic has 0 indices),
  // falling back to Twelve Data 1day when FMP lacks the symbol or key.
  async function daily(symbol: string, twelveKey: string, fmpKey: string, options?: { refresh?: boolean }): Promise<DailySeriesView> {
    if (combinedSymbol(symbol) !== symbol) throw new Error('bad symbol');
    let fmpError: string | undefined;
    if (fmpKey && fmpSymbol(symbol) === symbol) {
      try { return await fmpReader.daily(symbol, fmpKey, options); }
      catch (e) { fmpError = errCode(e); }
    }
    let tdError: string | undefined;
    if (twelveKey && twelveDataSymbol(symbol) === symbol) {
      try { return await twelveReader.daily(symbol, twelveKey, options); }
      catch (e) { tdError = errCode(e); }
    }
    throw new Error(fmpError ?? tdError ?? (!fmpKey ? 'fmp-key-required' : 'twelve-key-required'));
  }

  async function detail(symbol: string, twelveKey: string, fmpKey: string, options?: { refresh?: boolean }): Promise<MarketDetail> {
    if (combinedSymbol(symbol) !== symbol) throw new Error('bad symbol');
    if (options?.refresh) fmpPlanRefused.delete(symbol);
    let tdQuote: MarketQuote | undefined;
    if (twelveKey && twelveDataSymbol(symbol) === symbol) {
      [tdQuote] = await twelveReader.quotes([symbol], twelveKey, options);
    }
    const equity = !isNonEquity(symbol);
    const fmpEligible = !!fmpKey && fmpSymbol(symbol) === symbol;

    if (usableQuote(tdQuote)) {
      const taggedQuote: MarketQuote = { ...tdQuote, provider: TWELVE_DATA };
      const tdAsOf = tdQuote.asOf ?? new Date(now()).toISOString();
      if (!equity || !fmpEligible) {
        return { ok: true, provider: COMBINED, source: TWELVE_DATA_SOURCE, delayNote: TWELVE_DATA_DELAY, asOf: tdAsOf, symbol, quote: taggedQuote };
      }
      const recentPlan = fmpPlanRefused.get(symbol);
      if (recentPlan !== undefined && now() - recentPlan < MINUTE) {
        return {
          ok: true, provider: COMBINED, source: TWELVE_DATA_SOURCE, delayNote: TWELVE_DATA_DELAY,
          asOf: tdAsOf, symbol, quote: taggedQuote, planLimited: true,
        };
      }
      try {
        const fmpDetail = await fmpReader.detail(symbol, fmpKey, { ...options, quote: tdQuote });
        const sameCurrency = !tdQuote.currency || !fmpDetail.quote.currency || tdQuote.currency === fmpDetail.quote.currency;
        const usedMarketCap = taggedQuote.marketCap === undefined && sameCurrency && fmpDetail.quote.marketCap !== undefined;
        const mergedQuote: MarketQuote = usedMarketCap ? { ...taggedQuote, marketCap: fmpDetail.quote.marketCap } : taggedQuote;
        let estimates = fmpDetail.estimates;
        if (estimates?.years?.length && tdQuote.last > 0 && (!estimates.currency || !tdQuote.currency || estimates.currency === tdQuote.currency)) {
          estimates = {
            ...estimates,
            years: estimates.years.map(y => (y.eps !== undefined && y.eps > 0 ? { ...y, pe: tdQuote.last / y.eps } : y)),
          };
        }
        const fmpContributed = !!estimates || usedMarketCap;
        const { source, delayNote } = sourceMeta(true, fmpContributed);
        const asOf = fmpContributed ? oldestAsOf([tdAsOf, fmpDetail.asOf]) || tdAsOf : tdAsOf;
        return {
          ok: true,
          provider: COMBINED,
          source,
          delayNote,
          asOf,
          symbol,
          quote: mergedQuote,
          ...(estimates && { estimates }),
          ...(!estimates && (fmpDetail.planLimited || fmpDetail.quote.error === 'fmp-plan') && { planLimited: true }),
        };
      } catch (e) {
        const code = errCode(e);
        return {
          ok: true, provider: COMBINED, source: TWELVE_DATA_SOURCE, delayNote: TWELVE_DATA_DELAY,
          asOf: tdAsOf, symbol, quote: taggedQuote,
          ...(code === 'fmp-plan' && { planLimited: true }),
        };
      }
    }

    // Twelve Data failed, was rate/daily-limited, or does not support this symbol (e.g. ^GSPC): fall back to FMP.
    if (fmpEligible) {
      try {
        const fmpDetail = await fmpReader.detail(symbol, fmpKey, { ...options, quote: tdQuote });
        if (usableQuote(fmpDetail.quote) || (!tdQuote && fmpDetail.quote)) {
          return { ...fmpDetail, provider: COMBINED, quote: { ...fmpDetail.quote, provider: FMP } };
        }
        if (tdQuote && typeof tdQuote.last === 'number') {
          const estimates = fmpDetail.estimates;
          const { source, delayNote } = sourceMeta(true, !!estimates);
          const asOf = estimates ? oldestAsOf([tdQuote.asOf, fmpDetail.asOf]) : (tdQuote.asOf ?? new Date(now()).toISOString());
          return {
            ok: true, provider: COMBINED, source, delayNote, asOf, symbol,
            quote: { ...tdQuote, provider: TWELVE_DATA },
            ...(tdQuote.cached && tdQuote.error && { stale: { error: tdQuote.error } }),
            ...(tdQuote.dailyLimitReset && { dailyLimitReset: tdQuote.dailyLimitReset }),
            ...(estimates && { estimates }),
            ...(!estimates && (fmpDetail.planLimited || fmpDetail.quote.error === 'fmp-plan') && { planLimited: true }),
          };
        }
        if (typeof fmpDetail.quote.last === 'number') {
          return { ...fmpDetail, provider: COMBINED, quote: { ...fmpDetail.quote, provider: FMP } };
        }
        if (!tdQuote || (fmpDetail.quote.error === 'fmp-plan' && !tdQuote.dailyLimitReset && tdQuote.retrySeconds === undefined)) {
          return { ...fmpDetail, provider: COMBINED, quote: { ...fmpDetail.quote, provider: FMP } };
        }
      } catch {
        // Fall through to Twelve Data's result below.
      }
    }

    const fallback: MarketQuote = tdQuote
      ? { ...tdQuote, provider: TWELVE_DATA }
      : { symbol, error: !twelveKey ? 'twelve-key-required' : !fmpKey ? 'fmp-key-required' : 'twelve-unavailable', provider: TWELVE_DATA };
    return {
      ok: true,
      provider: COMBINED,
      source: fallback.provider === FMP ? FMP_SOURCE : TWELVE_DATA_SOURCE,
      delayNote: fallback.provider === FMP ? FMP_DELAY : TWELVE_DATA_DELAY,
      asOf: fallback.asOf ?? new Date(now()).toISOString(),
      ...(fallback.cached && fallback.error && { stale: { error: fallback.error } }),
      ...(fallback.dailyLimitReset && { dailyLimitReset: fallback.dailyLimitReset }),
      symbol,
      quote: fallback,
    };
  }

  async function company(symbol: string, twelveKey: string, fmpKey: string, options?: { refresh?: boolean }): Promise<CompanyRead> {
    if (combinedSymbol(symbol) !== symbol) throw new Error('bad symbol');
    if (options?.refresh) fmpPlanRefused.delete(symbol);
    // In the combined radio, quotes come from Twelve Data, never FMP, unless Twelve Data fails.
    let tdQuote: MarketQuote | undefined;
    if (twelveKey && twelveDataSymbol(symbol) === symbol) {
      try {
        [tdQuote] = await twelveReader.quotes([symbol], twelveKey, options);
      } catch { /* fall back to FMP quote if Twelve Data fails */ }
    }
    const tdUsable = usableQuote(tdQuote);
    let fmpView: CompanyRead | undefined;
    let fmpError: string | undefined;
    if (fmpKey && fmpSymbol(symbol) === symbol) {
      try {
        fmpView = await fmpReader.company(symbol, fmpKey, { ...options, ...(tdUsable ? { quote: tdQuote } : {}) });
      } catch (e) { fmpError = errCode(e); }
    } else {
      fmpError = fmpKey ? 'bad symbol' : 'fmp-key-required';
    }

    if (!fmpView) {
      // If FMP cannot supply company fundamentals (e.g. out-of-plan international ticker or FMP rate limit)
      // while Twelve Data has a quote, fall back cleanly to the quote detail page instead of a blank error.
      if (tdUsable || typeof tdQuote?.last === 'number') {
        if (fmpError === 'fmp-plan') fmpPlanRefused.set(symbol, now());
        throw new Error('not-supported');
      }
      throw new Error(fmpError ?? 'fmp-unavailable');
    }

    const view: CompanyRead = {
      ...fmpView,
      ...(fmpView.valuation && { valuation: { ...fmpView.valuation } }),
      ...(fmpView.forward && { forward: fmpView.forward.map(row => ({ ...row })) }),
      ...(fmpView.analysts && { analysts: { ...fmpView.analysts, ...(fmpView.analysts.summary && { summary: { ...fmpView.analysts.summary } }) } }),
      ...(fmpView.planLimited && { planLimited: [...fmpView.planLimited] }),
    };

    const tdPrice = tdUsable ? tdQuote!.last : undefined;
    let usedTwelveOverview = tdPrice !== undefined && view.valuation?.price !== undefined && (!view.currency || !tdQuote!.currency || view.currency === tdQuote!.currency);
    let tdPriceAsOf: string | undefined = usedTwelveOverview ? tdQuote!.asOf : undefined;
    // Twelve Data also fills price/valuation if FMP returned fundamentals without price.
    if (view.valuation?.price === undefined && tdPrice !== undefined) {
      if (!view.currency || !tdQuote!.currency || view.currency === tdQuote!.currency) {
        const val = view.valuation ?? {};
        val.price = tdPrice;
        if (val.marketCapM === undefined && val.sharesM !== undefined) val.marketCapM = val.sharesM * tdPrice;
        if (val.tevM === undefined && val.marketCapM !== undefined && val.netDebtM !== undefined) val.tevM = val.marketCapM + val.netDebtM;
        view.valuation = val;
        if (view.forward) {
          view.forward = view.forward.map(row =>
            row.pe === undefined && row.eps !== undefined && row.eps > 0 ? { ...row, pe: tdPrice / row.eps } : row);
        }
        if (view.analysts?.summary) {
          const ref = view.analysts.summary.targetMean ?? view.analysts.summary.targetMedian;
          if (ref !== undefined && tdPrice > 0) view.analysts.summary.upsidePct = ((ref - tdPrice) / tdPrice) * 100;
          const p52 = view.analysts.summary.price52w;
          if (p52 !== undefined && p52 > 0 && tdPrice > 0) view.analysts.summary.ltmReturnPct = ((tdPrice - p52) / p52) * 100;
        }
        if (!view.currency && tdQuote!.currency) view.currency = tdQuote!.currency;
        tdPriceAsOf = tdQuote!.asOf;
        usedTwelveOverview = true;
      }
    }

    let usedTwelveQuarters = false;
    let tdEarnAsOf: string | undefined;
    // Quarterly EPS beats: FMP first; if missing (e.g. FMP Free plan), try Twelve Data /earnings where available.
    if (!view.quarters?.length && twelveKey && twelveDataSymbol(symbol) === symbol) {
      try {
        const tdEarn = await twelveReader.earnings(symbol, twelveKey, options);
        if (!view.currency || !tdEarn.currency || view.currency === tdEarn.currency) {
          const mapped = mapTwelveDataQuarters(tdEarn.rows, view.fiscalYearEndMonth ?? 12, now());
          if (mapped.quarters?.length) {
            view.quarters = mapped.quarters;
            if (!view.nextEarnings && mapped.nextEarnings) view.nextEarnings = mapped.nextEarnings;
            if (view.planLimited?.length) {
              const remaining = view.planLimited.filter(section => section !== 'quarters');
              if (remaining.length) view.planLimited = remaining;
              else delete view.planLimited;
            }
            tdEarnAsOf = tdEarn.asOf;
            usedTwelveQuarters = true;
          }
        }
      } catch {
        // Keep FMP's planLimited ('quarters': Not in your FMP plan) unchanged when Twelve Data also lacks /earnings.
      }
    }

    if (usedTwelveOverview || usedTwelveQuarters) {
      const fmpSrc: CompanySectionSource = { source: FMP_SOURCE, asOf: fmpView.asOf, delayNote: FMP_DELAY };
      const overviewSrc: CompanySectionSource = usedTwelveOverview
        ? { source: COMBINED_SOURCE, asOf: oldestAsOf([fmpView.asOf, tdPriceAsOf]) || fmpView.asOf, delayNote: COMBINED_DELAY }
        : fmpSrc;
      const quartersSrc: CompanySectionSource = usedTwelveQuarters
        ? { source: TWELVE_DATA_SOURCE, asOf: tdEarnAsOf ?? fmpView.asOf, delayNote: TWELVE_DATA_DELAY }
        : fmpSrc;
      view.source = COMBINED_SOURCE;
      view.delayNote = COMBINED_DELAY;
      view.asOf = oldestAsOf([fmpView.asOf, tdPriceAsOf, tdEarnAsOf]) || fmpView.asOf;
      view.sectionSources = { overview: overviewSrc, quarters: quartersSrc, fundamentals: fmpSrc };
    }
    return view;
  }

  return {
    quotes,
    intraday,
    daily,
    detail,
    company,
    clear() {
      fmpPlanRefused.clear();
    },
  };
}
