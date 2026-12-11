// The Markets company view (2026-12-10; docs/markets.md 'Company view'): the screens Eugene keeps in his company
// workbooks (valuation, forward multiples, quarterly EPS, fiscal years, EPS and EBIT bars, revenue and EBIT by segment),
// for the glasses (app/src/markets-company-glasses.ts draws them as pictures) and the phone (app/src/phone-company.ts
// draws them in HTML and SVG).
//
// Shared between the two screens:
// - parseCompanyView: the bridge's answer checked field by field. A wrong type, a non-finite number or an over-long
//   label is dropped, never shown; only a missing symbol, source, time or unit makes the whole answer unusable.
// - the number style of his workbooks: amounts in millions with thousands separators, negatives in brackets
//   '(3,505)', EPS with the currency's mark '$4.90', multiples '13.5x', a miss in brackets.
// - the page models both screens draw: tables of cells and chart series, in the interface language.
import { intlLocale, t } from './i18n';
import { dailySource, dateText, displaySymbol, fixed, formatPrice, intradayMissingLine, intradaySource, marketReadError, sourceLine, standInHeader, type IntradayRead, type MarketReadOptions, type MarketSecurity, type MarketsSource } from './markets';
import type { CompanyPlanSection, CompanyRead, CompanyView, DailySeriesView, IntradayView, SegmentSeries, StandInIntraday } from './markets-contract';
import { indexStandIn, isMarketIndex } from './markets-intraday';
import { TWELVE_DATA } from './markets-twelve-data';

const NO_INDEX_FALLBACK_ERRORS = new Set([
  'twelve-key-required', 'fmp-key-required', 'twelve-key-access', 'fmp-key-access',
  'terminal-offline', 'not-logged-in', 'no-python', 'no-blpapi', 'markets-needs-bridge',
]);

async function readMarketCharts(
  source: MarketsSource, symbol: string, provider: string | undefined, previous?: MarketSecurity, options?: MarketReadOptions,
): Promise<IntradayRead> {
  let intradayError: string | undefined;
  if (source.intraday) {
    try {
      const intraday = await source.intraday(symbol, provider, options);
      return { intraday };
    } catch (error) {
      intradayError = marketReadError(error);
    }
  }
  if (!isMarketIndex(symbol)) {
    if (!source.intraday || intradayError === 'not-supported' || intradayError === 'not found') return {};
    return { intraday: previous?.intraday, intradayError };
  }
  if (intradayError && NO_INDEX_FALLBACK_ERRORS.has(intradayError)) {
    return {
      intraday: previous?.intraday,
      ...(previous?.daily && { daily: previous.daily }),
      ...(previous?.standIn && { standIn: previous.standIn }),
      intradayError,
    };
  }
  // Index without real intraday: fetch 3-month daily closes and, for major US indices, an ETF intraday stand-in.
  const dailyTask: Promise<{ daily?: DailySeriesView; dailyError?: string }> = source.daily
    ? source.daily(symbol, provider, options).then(daily => ({ daily }), error => {
      const code = marketReadError(error);
      if (code === 'not-supported' || code === 'not found') return {};
      return { daily: previous?.daily, dailyError: code };
    })
    : Promise.resolve({});

  const standInInfo = indexStandIn(symbol);
  const canStandIn = !!standInInfo && !!source.intraday && provider !== 'bloomberg' && provider !== 'demo'
    && intradayError !== 'not-supported' && intradayError !== 'not found';
  const standInTask: Promise<{ standIn?: StandInIntraday; standInError?: string }> = canStandIn
    ? source.intraday!(standInInfo.etf, provider, options).then(
      series => ({ standIn: { standIn: standInInfo, series } }),
      error => (previous?.standIn ? { standIn: previous.standIn, standInError: marketReadError(error) } : {}),
    )
    : Promise.resolve({});

  const [dailyRes, standInRes] = await Promise.all([dailyTask, standInTask]);
  if (dailyRes.daily || standInRes.standIn) {
    return {
      ...(dailyRes.daily && { daily: dailyRes.daily }),
      ...(dailyRes.daily && dailyRes.dailyError && { dailyError: dailyRes.dailyError }),
      ...(standInRes.standIn && { standIn: standInRes.standIn }),
      ...(standInRes.standIn && standInRes.standInError && { standInError: standInRes.standInError }),
    };
  }
  if (!source.intraday && !dailyRes.dailyError) return {};
  if ((intradayError === 'not-supported' || intradayError === 'not found') && !dailyRes.dailyError) return {};
  return { intraday: previous?.intraday, intradayError: intradayError ?? dailyRes.dailyError };
}

// The phone and glasses share one read when they open the same ticker. Keep the original data time on failure.
export async function readMarketSecurity(source: MarketsSource, symbol: string, provider: string | undefined,
  company: boolean, previous?: MarketSecurity, includeIntraday = true, options?: MarketReadOptions): Promise<MarketSecurity> {
  const security = readMarketFacts(source, symbol, provider, company, previous, options);
  if (!includeIntraday || (!source.intraday && !source.daily)) return security;
  const charts = readMarketCharts(source, symbol, provider, previous, options);
  const [facts, chart] = await Promise.all([security, charts]);
  if (chart.daily && 'detail' in facts) {
    const q = facts.detail.quote;
    const name = chart.daily.name ?? (q.name && q.name !== q.symbol ? q.name : undefined);
    const currency = chart.daily.currency ?? q.currency;
    if (name !== chart.daily.name || currency !== chart.daily.currency) {
      chart.daily = { ...chart.daily, ...(name && { name }), ...(currency && { currency }) };
    }
  }
  return { ...facts, ...chart };
}

async function readMarketFacts(source: MarketsSource, symbol: string, provider: string | undefined,
  company: boolean, previous?: MarketSecurity, options?: MarketReadOptions): Promise<MarketSecurity> {
  if (company && source.company) {
    try { return { view: await source.company(symbol, provider, options) }; }
    catch (error) {
      const companyError = marketReadError(error);
      // Older bridges omit the route. A transport or provider error leaves the company page available to retry.
      if (!['not-supported', 'not found', 'company-needs-bloomberg'].includes(companyError)) {
        if (previous && 'view' in previous) return { view: { ...previous.view, stale: { error: companyError } } };
        return { error: companyError };
      }
    }
  }
  try {
    return { detail: await source.detail(symbol, provider, options) };
  } catch (error) {
    const code = marketReadError(error);
    if (previous && 'detail' in previous) return { detail: { ...previous.detail, stale: { error: code } } };
    return { error: code };
  }
}

// ---- Parsing ----
// Limits: generous for real data (Bloomberg gives 7 forward rows, 8 quarters, 10 years), small enough that a bad answer
// cannot make a page draw thousands of rows.
const MAX_FORWARD = 12, MAX_QUARTERS = 16, MAX_YEARS = 20, MAX_PERIODS = 20, MAX_SEGMENTS = 24, MAX_LABEL = 40;
const isNum = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
// A label as text the screens can draw: control characters out, spaces collapsed, at most MAX_LABEL characters.
const cleanText = (value: unknown, max = MAX_LABEL): string | undefined => {
  if (typeof value !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
  return text && [...text].length <= max ? text : undefined;
};
const ymd = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`)) ? value : undefined;
const obj = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
// Only the numeric fields that are finite numbers are kept.
function numbers<K extends string>(source: Record<string, unknown> | undefined, keys: readonly K[]): Partial<Record<K, number>> | undefined {
  if (!source) return undefined;
  const out: Partial<Record<K, number>> = {};
  for (const key of keys) if (isNum(source[key])) out[key] = source[key] as number;
  return Object.keys(out).length ? out : undefined;
}
function segmentSeries(raw: unknown): SegmentSeries | undefined {
  const source = obj(raw);
  if (!source || !Array.isArray(source.periods) || !Array.isArray(source.series)) return undefined;
  const periods = source.periods.slice(0, MAX_PERIODS).map(p => cleanText(p, 16));
  if (!periods.length || periods.some(p => !p)) return undefined;
  const series = source.series.slice(0, MAX_SEGMENTS).flatMap(entry => {
    const s = obj(entry);
    const name = cleanText(s?.name);
    if (!s || !name || !Array.isArray(s.values)) return [];
    // One value per period: missing or malformed values are null (no bar), extra values are dropped.
    const values = periods.map((_, i) => isNum((s.values as unknown[])[i]) ? (s.values as number[])[i] : null);
    return values.some(v => v !== null) ? [{ name, values }] : [];
  });
  return series.length ? { periods: periods as string[], series } : undefined;
}

// The bridge's company answer as the screens may trust it. Throws 'bad data' when it has no symbol, source, time or a
// unit other than millions: every amount would then be misread.
export function parseCompanyView(raw: unknown): CompanyView {
  const source = obj(raw);
  const symbol = cleanText(source?.symbol, 48), name = cleanText(source?.name, 80), from = cleanText(source?.source, 60);
  const asOf = typeof source?.asOf === 'string' && Number.isFinite(Date.parse(source.asOf)) ? source.asOf : undefined;
  if (!source || !symbol || !from || !asOf || source.units !== 'millions') throw new Error('bad data');
  const view: CompanyView = { symbol, source: from, asOf, units: 'millions' };
  if (name) view.name = name;
  const delay = cleanText(source.delayNote, 160);
  if (delay) view.delayNote = delay;
  // Three letters, or Bloomberg's minor-unit spelling ('GBp'): docs/markets.md 'Currency'.
  if (typeof source.currency === 'string' && /^[A-Z]{2}[A-Za-z]$/.test(source.currency)) view.currency = source.currency;
  if (Number.isInteger(source.fiscalYearEndMonth) && (source.fiscalYearEndMonth as number) >= 1 && (source.fiscalYearEndMonth as number) <= 12) view.fiscalYearEndMonth = source.fiscalYearEndMonth as number;
  if (Number.isInteger(source.lastFiscalYear) && (source.lastFiscalYear as number) >= 1900 && (source.lastFiscalYear as number) <= 2200) view.lastFiscalYear = source.lastFiscalYear as number;
  const last = ymd(source.lastReportedPeriod), next = ymd(source.nextEarnings);
  if (last) view.lastReportedPeriod = last;
  if (next) view.nextEarnings = next;
  const valuation = numbers(obj(source.valuation), ['price', 'sharesM', 'marketCapM', 'netDebtM', 'tevM'] as const);
  if (valuation) view.valuation = valuation;
  if (Array.isArray(source.forward)) {
    const rows = source.forward.slice(0, MAX_FORWARD).flatMap(entry => {
      const row = obj(entry), label = cleanText(row?.label, 12), period = cleanText(row?.period, 8);
      if (!row || !label || !period) return [];
      return [{ label, period, ...numbers(row, ['eps', 'pe', 'analysts'] as const) }];
    });
    if (rows.length) view.forward = rows;
  }
  if (Array.isArray(source.quarters)) {
    const rows = source.quarters.slice(0, MAX_QUARTERS).flatMap(entry => {
      const row = obj(entry), label = cleanText(row?.label, 12);
      if (!row || !label) return [];
      const basis = row.basis === 'adjusted' || row.basis === 'gaap' ? { basis: row.basis as 'adjusted' | 'gaap' } : {};
      return [{ label, ...numbers(row, ['estimate', 'actual', 'surprise'] as const), ...basis }];
    });
    if (rows.length) view.quarters = rows;
  }
  if (Array.isArray(source.annual)) {
    const rows = source.annual.slice(0, MAX_YEARS).flatMap(entry => {
      const row = obj(entry), label = cleanText(row?.label, 12);
      if (!row || !label || !Number.isInteger(row.fiscalYear) || (row.kind !== 'actual' && row.kind !== 'estimate')) return [];
      return [{ label, fiscalYear: row.fiscalYear as number, kind: row.kind as 'actual' | 'estimate', ...numbers(row, ['revenueM', 'ebitM', 'eps'] as const) }];
    });
    // Oldest first, as the tables and charts read left to right.
    if (rows.length) view.annual = rows.sort((a, b) => a.fiscalYear - b.fiscalYear);
  }
  const ltm = numbers(obj(source.ltm), ['revenueM', 'ebitM', 'eps'] as const);
  if (ltm) view.ltm = ltm;
  const segments = obj(source.segments);
  if (segments) {
    const revenue = segmentSeries(segments.revenue), ebit = segmentSeries(segments.ebit);
    if (revenue || ebit) view.segments = { ...(revenue && { revenue }), ...(ebit && { ebit }) };
  }
  const PLAN_SECTIONS: readonly CompanyPlanSection[] = ['valuation', 'forward', 'quarters', 'annual', 'ltm', 'segments'];
  if (Array.isArray(source.planLimited)) {
    const limited = [...new Set(source.planLimited.filter((s): s is CompanyPlanSection =>
      typeof s === 'string' && PLAN_SECTIONS.includes(s as CompanyPlanSection)))];
    if (limited.length) view.planLimited = limited;
  }
  return view;
}
// GET /api/markets/company's answer: { company: CompanyView, stale? }. A kept view (the provider failed just now) keeps
// its stale code, so its pages say the data is old and why.
export function parseCompanyAnswer(raw: unknown): CompanyRead {
  const answer = obj(raw);
  const view: CompanyRead = parseCompanyView(answer?.company);
  const error = cleanText(obj(answer?.stale)?.error, 60);
  if (error) view.stale = { error };
  return view;
}

// ---- Numbers in his workbooks' style ----
// Negatives in brackets: '(3,505)'. The digits are in the interface language's style (Intl, as the rest of Markets).
const bracket = (value: number, text: string) => value < 0 && /[1-9]/.test(text) ? `(${text})` : text;
// An amount in millions: whole millions, thousands separated; a value under 10 keeps one decimal ('4.2').
export function amountM(value: number | undefined): string {
  if (!isNum(value)) return '-';
  const size = Math.abs(value);
  return bracket(value, fixed(size, size < 10 && size !== 0 && Math.round(size) !== size ? 1 : 0));
}
// Shares in millions: whole millions from 100, else two decimals.
export const sharesM = (value: number | undefined) => isNum(value) ? fixed(value, Math.abs(value) >= 100 ? 0 : 2) : '-';
// The mark written before an amount per share. ASCII where a symbol would be ambiguous ('HK$', not '$', for HKD).
const MARKS: Record<string, string> = { USD: '$', HKD: 'HK$', CAD: 'C$', AUD: 'A$', NZD: 'NZ$', SGD: 'S$', TWD: 'NT$', GBP: '£', EUR: '€', JPY: '¥', CNY: 'CN¥' };
export const currencyMark = (currency: string | undefined) => !currency ? '' : MARKS[currency] ?? `${currency} `;
// EPS: '$4.90', a loss '($0.38)'.
export function epsText(value: number | undefined, currency?: string): string {
  if (!isNum(value)) return '-';
  return bracket(value, `${currencyMark(currency)}${fixed(Math.abs(value), 2)}`);
}
// A multiple: '13.5x'. Not meaningful (a loss, zero, or 1,000x and over) is 'n.m.', as analysts write it; `eps` tells
// a missing P/E on a loss (n.m.) from one that is simply not there ('-').
export function multipleText(value: number | undefined, eps?: number): string {
  if (!isNum(value)) return isNum(eps) && eps <= 0 ? 'n.m.' : '-';
  return value <= 0 || value >= 1000 ? 'n.m.' : `${fixed(value, 1)}x`;
}
export const countText = (value: number | undefined) => isNum(value) ? fixed(Math.round(value), 0) : '-';
// The fiscal year-end month in the interface language ('Jan', '1月').
export function monthName(month: number): string {
  try {
    return new Intl.DateTimeFormat(intlLocale('en-GB'), { month: 'short', timeZone: 'UTC' }).format(Date.UTC(2001, month - 1, 15)).replace(/\.$/, '');
  } catch { return String(month); }
}
// 'FY2022' -> 'FY22', '2026Q1' -> '26Q1': the chart's period labels, where room is narrow.
export const shortPeriod = (label: string) => label.replace(/^FY(\d{2})(\d{2})$/, 'FY$2').replace(/^(\d{2})(\d{2})(Q[1-4])$/, '$2$3');

// ---- Page models ----
// One cell of a table. tone: an estimate is drawn dimmer (his workbooks print estimates in red), a beat and a miss
// in the phone's state colours (a miss is also in brackets, so the colour is never the only sign).
export type CompanyTone = 'estimate' | 'beat' | 'miss';
export type CompanyCell = { text: string; tone?: CompanyTone };
export type CompanyRow = { cells: CompanyCell[]; estimate?: boolean; total?: boolean; rule?: boolean };
export type CompanyTable = { title: string; columns: Array<{ label: string; align: 'left' | 'right' }>; rows: CompanyRow[] };

// The header lines: symbol and name, then the facts (next earnings, fiscal year end, last fiscal year, units).
export const companyTitle = (view: CompanyView) => view.name ? `${displaySymbol(view.symbol)} · ${view.name}` : displaySymbol(view.symbol);
// Sections explicitly refused by the user's FMP subscription plan (never placeholders for data a source lacks).
export function companyPlanNote(view: CompanyView): string {
  if (!view.planLimited?.length) return '';
  const names: Record<CompanyPlanSection, () => string> = {
    valuation: () => t('marketsCoNetDebt'),
    forward: () => t('marketsCoForward'),
    quarters: () => t('marketsCoQuarters'),
    annual: () => t('marketsCoAnnual'),
    ltm: () => 'LTM',
    segments: () => t('marketsCoSegments'),
  };
  const labels = view.planLimited.map(section => names[section]());
  return `${labels.join(', ')}: ${t('marketsFmpPlan')}`;
}

export function companyFacts(view: CompanyView): string[] {
  return [
    view.nextEarnings ? t('marketsNextEarnings', dateText(view.nextEarnings)) : '',
    view.fiscalYearEndMonth ? t('marketsCoFyEnd', monthName(view.fiscalYearEndMonth)) : '',
    view.lastFiscalYear ? t('marketsCoLastFy', `FY${view.lastFiscalYear}`) : '',
    t('marketsCoUnits', view.currency ?? '-'),
  ].filter(Boolean);
}

// Shares x Price = Mkt cap, (-) Net cash or (+) Net debt, = TEV, as his sheet adds them up. Missing totals are worked
// out from the parts (marketCapM = sharesM * price; tevM = marketCapM + netDebtM), as the contract defines them.
export function valuationTable(view: CompanyView): CompanyTable | null {
  const v = view.valuation;
  if (!v) return null;
  const cap = v.marketCapM ?? (isNum(v.sharesM) && isNum(v.price) ? v.sharesM * v.price : undefined);
  const tev = v.tevM ?? (isNum(cap) && isNum(v.netDebtM) ? cap + v.netDebtM : undefined);
  const rows: CompanyRow[] = [];
  const add = (label: string, text: string, total = false) => rows.push({ cells: [{ text: label }, { text }], total, rule: total });
  if (isNum(v.sharesM)) add(t('marketsCoShares'), sharesM(v.sharesM));
  if (isNum(v.price)) add(`x ${t('marketsCoPrice')}`, formatPrice(v.price));
  if (isNum(cap)) add(`= ${t('marketsCoMktCap')}`, amountM(cap), rows.length > 0);
  if (isNum(v.netDebtM)) add(v.netDebtM < 0 ? `(-) ${t('marketsCoNetCash')}` : `(+) ${t('marketsCoNetDebt')}`, amountM(v.netDebtM));
  if (isNum(tev)) add('= TEV', amountM(tev), rows.length > 0);
  return rows.length ? { title: t('marketsCoValuation', view.currency ?? '-'), columns: [{ label: '', align: 'left' }, { label: '', align: 'right' }], rows } : null;
}

// Forward multiples: NTM and CY rows, EPS, P/E ('9.5x') and the number of analysts. The analysts column only when a
// row has a count: Bloomberg leaves BEST_EPS_NUMEST blank under the 1BF and CY overrides (worker
// markets-company-bridge's Terminal check, 2026-12-10).
export function forwardTable(view: CompanyView): CompanyTable | null {
  if (!view.forward?.length) return null;
  const price = view.valuation?.price;
  const counts = view.forward.some(row => isNum(row.analysts));
  return {
    title: t('marketsCoForward'),
    columns: [{ label: '', align: 'left' as const }, { label: 'EPS', align: 'right' as const }, { label: 'P/E', align: 'right' as const },
      ...(counts ? [{ label: t('marketsCoAnalysts'), align: 'right' as const }] : [])],
    rows: view.forward.map(row => ({ cells: [{ text: row.label }, { text: epsText(row.eps, view.currency) },
      { text: multipleText(row.pe ?? (isNum(price) && isNum(row.eps) && row.eps > 0 ? price / row.eps : undefined), row.eps) },
      ...(counts ? [{ text: countText(row.analysts) }] : [])] })),
  };
}

// Quarterly EPS: estimate, actual, beat/(miss). A quarter not yet reported is an estimate row.
export function quarterTable(view: CompanyView): CompanyTable | null {
  if (!view.quarters?.length) return null;
  const basis = view.quarters.find(q => q.basis)?.basis;
  return {
    title: basis ? `${t('marketsCoQuarters')} (${basis === 'gaap' ? 'GAAP' : t('marketsCoAdjusted')})` : t('marketsCoQuarters'),
    columns: [{ label: '', align: 'left' }, { label: t('marketsCoEst'), align: 'right' }, { label: t('marketsCoAct'), align: 'right' },
      { label: t('marketsCoSurprise'), align: 'right' }],
    rows: view.quarters.map(q => {
      // Worked out only on an adjusted basis: a GAAP actual against an adjusted estimate is no beat or miss (the bridge
      // leaves the surprise out then).
      const surprise = q.surprise ?? (q.basis !== 'gaap' && isNum(q.actual) && isNum(q.estimate) ? q.actual - q.estimate : undefined);
      // Half a cent either way is in line: no colour.
      const tone: CompanyTone | undefined = !isNum(q.actual) || !isNum(surprise) ? undefined : surprise >= 0.005 ? 'beat' : surprise <= -0.005 ? 'miss' : undefined;
      const estimate = !isNum(q.actual);
      return { estimate, cells: [{ text: q.label, ...(estimate && { tone: 'estimate' as const }) },
        { text: epsText(q.estimate, view.currency), ...(estimate && { tone: 'estimate' as const }) },
        { text: epsText(q.actual, view.currency) },
        { text: isNum(q.actual) ? epsText(surprise, view.currency) : '-', ...(tone && { tone }) }] };
    }),
  };
}

// Fiscal years: revenue, EBIT and EPS per year, actual (A) or estimate (E), then the last twelve months.
export function yearTable(view: CompanyView): CompanyTable | null {
  const years = view.annual ?? [];
  if (!years.length && !view.ltm) return null;
  const rows: CompanyRow[] = years.map(y => {
    const tone = y.kind === 'estimate' ? { tone: 'estimate' as const } : {};
    return { estimate: y.kind === 'estimate', cells: [{ text: y.label, ...tone }, { text: y.kind === 'estimate' ? 'E' : 'A', ...tone },
      { text: amountM(y.revenueM), ...tone }, { text: amountM(y.ebitM), ...tone }, { text: epsText(y.eps, view.currency), ...tone }] };
  });
  if (view.ltm) rows.push({ rule: true, cells: [{ text: 'LTM' }, { text: '' }, { text: amountM(view.ltm.revenueM) }, { text: amountM(view.ltm.ebitM) },
    { text: epsText(view.ltm.eps, view.currency) }] });
  return {
    title: t('marketsCoYears', view.currency ?? '-'),
    columns: [{ label: '', align: 'left' }, { label: 'A/E', align: 'right' }, { label: t('marketsCoRevenue'), align: 'right' },
      { label: 'EBIT', align: 'right' }, { label: 'EPS', align: 'right' }],
    rows,
  };
}

// ---- Charts ----
// A bar per period from zero: actuals filled, estimates hollow, LTM set apart. text: the label on the bar; bare: the
// same without the currency's mark, for a narrow bar (the chart's title names the currency).
export type BarPoint = { label: string; short: string; value: number; kind: 'actual' | 'estimate' | 'ltm'; text: string; bare: string };
export type BarChartModel = { kind: 'bars'; id: 'eps' | 'ebit'; title: string; points: BarPoint[] };
// Stacked columns: positive segments stack up from zero, negative ones down, in the segment order the data gives (the
// order of the legend). total: the net sum per period, labelled at the end of the column.
export type StackSeries = { name: string; values: Array<number | null> };
// latest: the last period with a value; latestText: each series' value there, as the legend writes it.
export type StackChartModel = { kind: 'stack'; id: 'revenue' | 'ebit'; title: string; periods: string[]; short: string[]; series: StackSeries[];
  totals: Array<number | null>; totalText: string[]; latest: number; latestText: string[] };
export type CompanyChart = BarChartModel | StackChartModel;

export function epsChart(view: CompanyView): BarChartModel | null {
  const points = (view.annual ?? []).filter(y => isNum(y.eps)).map(y => ({ label: y.label, short: shortPeriod(y.label), value: y.eps!,
    kind: y.kind, text: epsText(y.eps, view.currency), bare: epsText(y.eps) }));
  return points.length ? { kind: 'bars', id: 'eps', title: t('marketsCoEpsChart', view.currency ?? '-'), points } : null;
}
// GAAP EBIT: the reported years and the last twelve months (his chart: FY and LTM, no estimates).
export function ebitChart(view: CompanyView): BarChartModel | null {
  const points: BarPoint[] = (view.annual ?? []).filter(y => y.kind === 'actual' && isNum(y.ebitM))
    .map(y => ({ label: y.label, short: shortPeriod(y.label), value: y.ebitM!, kind: 'actual', text: amountM(y.ebitM), bare: amountM(y.ebitM) }));
  if (isNum(view.ltm?.ebitM)) points.push({ label: 'LTM', short: 'LTM', value: view.ltm!.ebitM!, kind: 'ltm', text: amountM(view.ltm!.ebitM), bare: amountM(view.ltm!.ebitM) });
  return points.length ? { kind: 'bars', id: 'ebit', title: t('marketsCoEbitChart', view.currency ?? '-'), points } : null;
}

// At most six segments keep their own fill (six fills stay apart in greyscale on the glasses and in the validated
// phone palette); past six, the fifth on become 'Other', added up.
export const MAX_SHOWN_SEGMENTS = 6;
export function foldSegments(data: SegmentSeries): StackSeries[] {
  if (data.series.length <= MAX_SHOWN_SEGMENTS) return data.series.map(s => ({ name: s.name, values: [...s.values] }));
  const kept = data.series.slice(0, MAX_SHOWN_SEGMENTS - 1).map(s => ({ name: s.name, values: [...s.values] }));
  const rest = data.series.slice(MAX_SHOWN_SEGMENTS - 1);
  const values = data.periods.map((_, i) => {
    const parts = rest.map(s => s.values[i]).filter(isNum);
    return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  });
  return [...kept, { name: t('marketsCoOther'), values }];
}
export function segmentChart(view: CompanyView, id: 'revenue' | 'ebit'): StackChartModel | null {
  const data = view.segments?.[id];
  if (!data) return null;
  const series = foldSegments(data);
  const totals = data.periods.map((_, i) => {
    const parts = series.map(s => s.values[i]).filter(isNum);
    return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  });
  // The latest period with any value: the legend lists each segment's value there.
  let latest = data.periods.length - 1;
  while (latest > 0 && totals[latest] === null) latest--;
  return { kind: 'stack', id, title: t(id === 'revenue' ? 'marketsCoRevenueSegments' : 'marketsCoEbitSegments', view.currency ?? '-'),
    periods: [...data.periods], short: data.periods.map(shortPeriod), series, totals, totalText: totals.map(v => v === null ? '' : amountM(v)), latest,
    latestText: series.map(s => amountM(s.values[latest] ?? undefined)) };
}

// Each period's column as stacked pieces: [from, to] in data units, positives up from zero, negatives down.
export type StackPiece = { series: number; from: number; to: number; value: number };
export function stackColumns(chart: StackChartModel): Array<{ pieces: StackPiece[]; top: number; bottom: number }> {
  return chart.periods.map((_, i) => {
    let up = 0, down = 0;
    const pieces: StackPiece[] = [];
    chart.series.forEach((s, index) => {
      const v = s.values[i];
      if (!isNum(v) || v === 0) return;
      if (v > 0) { pieces.push({ series: index, from: up, to: up + v, value: v }); up += v; }
      else { pieces.push({ series: index, from: down, to: down + v, value: v }); down += v; }
    });
    return { pieces, top: up, bottom: down };
  });
}
// The value range a chart's axis spans: always including zero, so every bar grows from the baseline.
export function chartDomain(chart: CompanyChart): [number, number] {
  const values = chart.kind === 'bars' ? chart.points.map(p => p.value) : stackColumns(chart).flatMap(c => [c.top, c.bottom]);
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  return low === high ? [0, 1] : [low, high];
}

// ---- Pages ----
// The glasses' pages in order; a page whose data the provider did not give is left out.
export type CompanyPage =
  | { kind: 'overview'; title: string; facts: string[]; valuation: CompanyTable | null; forward: CompanyTable | null; footer?: string }
  | { kind: 'table'; table: CompanyTable; section?: 'quarters' | 'years'; footer?: string }
  | { kind: 'chart'; chart: CompanyChart; footer?: string }
  | { kind: 'intraday'; series: IntradayView; footer: string; heading?: string }
  | { kind: 'daily'; series: DailySeriesView; footer: string }
  | { kind: 'quote'; lines: string[]; footer?: string };
// Page 1 of every ticker is the intraday chart, or one line when that chart has no series. For an index without
// intraday on free plans, page 1 is the 3-month daily chart followed by an ETF stand-in 'Today' page when available.
export function chartLead(series: IntradayView | undefined, missingLine: string, footer = ''): CompanyPage {
  return series ? { kind: 'intraday', series, footer } : { kind: 'quote', lines: [missingLine] };
}
export function tickerLeadPages(result: IntradayRead, provider: string): CompanyPage[] {
  if (result.intraday) {
    return [{ kind: 'intraday', series: result.intraday, footer: intradaySource(result.intraday, provider, result.intradayError) }];
  }
  const pages: CompanyPage[] = [];
  if (result.daily) {
    pages.push({ kind: 'daily', series: result.daily, footer: dailySource(result.daily, provider, result.dailyError) });
  }
  if (result.standIn) {
    pages.push({
      kind: 'intraday',
      series: result.standIn.series,
      heading: standInHeader(result.standIn.standIn),
      footer: intradaySource(result.standIn.series, provider, result.standInError),
    });
  }
  return pages.length ? pages : [chartLead(undefined, intradayMissingLine(result.intradayError))];
}
export function withChartFirst(pages: CompanyPage[], lead?: CompanyPage | CompanyPage[]): CompanyPage[] {
  if (!lead) return pages;
  return Array.isArray(lead) ? [...lead, ...pages] : [lead, ...pages];
}
export function companyPages(view: CompanyView): CompanyPage[] {
  const facts = companyFacts(view);
  const planNote = companyPlanNote(view);
  if (planNote) facts.push(planNote);
  const pages: CompanyPage[] = [{ kind: 'overview', title: companyTitle(view), facts, valuation: valuationTable(view), forward: forwardTable(view) }];
  const quarters = quarterTable(view);
  if (quarters) pages.push({ kind: 'table', table: quarters, section: 'quarters' });
  const years = yearTable(view);
  if (years) pages.push({ kind: 'table', table: years, section: 'years' });
  for (const chart of [epsChart(view), ebitChart(view), segmentChart(view, 'revenue'), segmentChart(view, 'ebit')]) if (chart) pages.push({ kind: 'chart', chart });
  return pages;
}

// Source, data time and delay (Even's Finance track rules), as every Markets page writes them.
// A kept view adds 'old: <reason>' (sourceLine's stale wording).
export const companySource = (view: CompanyRead, provider: string, now = Date.now()) =>
  sourceLine({ ok: true, provider, source: view.source, delayNote: view.delayNote ?? '', asOf: view.asOf, ...(view.stale && { stale: view.stale }) }, now);

// Per-page attribution for the glasses when a combined source mixes providers across pages.
export function companyPageSource(view: CompanyRead, page: CompanyPage, provider: string, now = Date.now()): string {
  if (page.kind === 'intraday' || page.kind === 'daily') return page.footer;
  const sections = view.sectionSources;
  if (sections) {
    const picked = page.kind === 'overview' ? sections.overview
      : page.kind === 'table' && page.section === 'quarters' ? sections.quarters
      : sections.fundamentals;
    if (picked) {
      return sourceLine({
        ok: true, provider, source: picked.source, delayNote: picked.delayNote ?? '', asOf: picked.asOf,
        ...(view.stale && { stale: view.stale }),
      }, now);
    }
  }
  return companySource(view, provider, now);
}

// Which watchlist entries can have a company view: not an index (^GSPC, SPX, SPX Index), currency/future (=X/=F),
// or Bloomberg non-equity yellow key; a provider without yellow keys sends plain tickers, which can.
export const companyCandidate = (symbol: string) => !isMarketIndex(symbol) && !/=| (Index|Curncy|Comdty|Corp|Govt|Mtge|Muni|Pfd|M-Mkt)$/i.test(symbol);
// The older capability records could omit the flag. Only a definite no skips the route probe.
export const mayOfferCompany = (provider: string, providers: ReadonlyArray<{ id: string; company?: boolean }>) =>
  provider === 'twelve-fmp' || (provider !== TWELVE_DATA && providers.find(item => item.id === provider)?.company !== false);
