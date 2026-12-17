// Financial Modeling Prep (FMP) phone-side data source (2026-12-10; docs/markets.md 'Financial Modeling Prep').
//
// Runs directly from the phone WebView against https://financialmodelingprep.com/stable/... with the user's own API key.
// CORS probe (2026-12-10, Origin: https://example.org): OPTIONS with an apikey header returns HTTP 401 (browsers reject
// non-2xx preflights), while simple GET requests with the apikey query parameter need no preflight and return
// Access-Control-Allow-Origin: *. The key is therefore sent in the apikey query parameter and never enters logs,
// Diagnostics, error strings, or stored URLs.
import type {
  AnalystBroker, AnalystHistoryPoint, AnalystRatingBucket, AnalystSummary, CompanyAnalysts, CompanyPlanSection, CompanyRead, CompanyView,
  DailySeriesView, IntradayView, MarketDetail, MarketEstimates, MarketQuote, MarketRatings, MarketYear, SegmentSeries,
} from './markets-contract';
import type { MarketsCache } from './markets-cache';
import { isMarketIndex, thinIntradayPoints } from './markets-intraday';
import { marketSearchTerm, rankedMarketMatches, type MarketLookup, type MarketMatch } from './markets-lookup';
import { fmpClass } from './markets-asset-class';

import { closedFresh, volatileFresh } from './markets-cache-policy.mjs';
// FMP endpoints whose rows are reported periods (docs/markets.md 'Markets cache'), and the longest they are kept
// without a known earnings date (a quarter and a day).
const CLOSED_ENDPOINTS = ['inc-a:', 'inc-q:', 'bs-a:', 'bs-q:', 'seg-p:'];
const CLOSED_MAX_AGE_MS = 92 * 86_400_000;
export const FMP = 'fmp';
export const FMP_NAME = 'Financial Modeling Prep';
export const FMP_SOURCE = 'FMP';
export const FMP_ORIGIN = 'https://financialmodelingprep.com';
// Single constant for the 'Get a free key' link so an affiliate URL can replace it in one place.
export const FMP_SIGNUP_URL = 'https://site.financialmodelingprep.com/register';
// The short address people copy or type (site/fmp/index.html redirects it to FMP_SIGNUP_URL; scripts/build-site-redirects.mjs
// writes that page from the constant above), so a hand-typed address still passes through the affiliate link.
export const FMP_SHORT_URL = 'https://eugene8080.github.io/hud-desk/fmp';
export const FMP_HOME_URL = 'https://site.financialmodelingprep.com/';
export const FMP_TERMS_URL = 'https://site.financialmodelingprep.com/terms-of-service';
export const FMP_DELAY = 'Delay depends on your FMP plan.';
export const FMP_MAX = 30;
export const FMP_DEFAULT_WATCHLIST = ['AAPL', 'MSFT'];
export const FMP_FREE_DAILY_LIMIT = 250;

const MINUTE = 60_000;
const FIFTEEN_MIN = 15 * MINUTE;
const DAY = 86_400_000;
// FMP Basic (free) plan's 250 calls/day limit resets every 24 hours at 3 PM EST (20:00 UTC).
const FMP_RESET_UTC_HOUR = 20;

export function fmpSymbol(text: string): string | null {
  const symbol = text.trim().toUpperCase();
  return /^\^?[A-Z0-9][A-Z0-9.-]{0,23}$/.test(symbol) ? symbol : null;
}

export const isFmpIndex = (symbol: string): boolean => isMarketIndex(symbol);

function numeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function currencyCode(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z]{3}$/.test(value) ? value : undefined;
}

function cleanName(value: unknown, fallback: string, key = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!trimmed || (key && trimmed.includes(key))) return fallback;
  return trimmed;
}

function ymd(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const date = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T12:00:00Z`)) ? date : undefined;
}

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Next FMP daily quota reset: 20:00 UTC (3 PM EST), per FMP's FAQ. */
export function nextFmpDailyReset(time: number): number {
  const dayStart = Math.floor(time / DAY) * DAY;
  const todayReset = dayStart + FMP_RESET_UTC_HOUR * 3_600_000;
  return time < todayReset ? todayReset : todayReset + DAY;
}

function retryAt(response: Response, time: number, daily: boolean): number {
  const header = response.headers.get('Retry-After');
  const retry = header && /^\d+$/.test(header) ? time + Number(header) * 1000 : Date.parse(header ?? '');
  if (daily) {
    const fallback = nextFmpDailyReset(time);
    return Number.isFinite(retry) && retry > time ? Math.max(retry, fallback) : fallback;
  }
  return Number.isFinite(retry) && retry > time ? retry : time + MINUTE;
}

type FmpErrorKind = 'key' | 'plan' | 'limit' | 'daily' | 'unavailable';
type FmpError = { kind: FmpErrorKind };

function extractErrorMessage(payload: unknown): string {
  if (typeof payload === 'string') return payload.trim();
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '';
  const record = payload as Record<string, unknown>;
  for (const field of ['Error Message', 'error', 'message', 'Message']) {
    if (typeof record[field] === 'string' && record[field].trim()) return record[field].trim();
  }
  return '';
}

export function classifyFmpError(status: number, payload: unknown): FmpError | undefined {
  const message = extractErrorMessage(payload);
  const invalidKey = /invalid\s+api\s*key|missing\s+api\s*key|api\s*key\s+is\s+required/i.test(message);
  if (status === 401 || invalidKey) return { kind: 'key' };
  const isLimit = status === 429 || /limit\s+reach(?:ed)?|rate\s+limit|too\s+many\s+requests|bandwidth\s+limit|quota\s+exceeded/i.test(message);
  if (isLimit) {
    const perMinute = /\bper\s+minute\b|\bminute\s+limit\b|\bcalls\s+per\s+minute\b|\bper\s+second\b/i.test(message)
      && !/\b(?:daily|per\s+day|250|day)\b/i.test(message);
    const daily = !perMinute && /\b(?:daily|per\s+day|250|today|quota)\b|\blimit\s+reach(?:ed)?\b/i.test(message);
    return { kind: daily ? 'daily' : 'limit' };
  }
  const isPlan = status === 402 || status === 403 ||
    /not\s+available\s+under\s+your\s+current\s+subscription|restricted\s+endpoint|special\s+endpoint|premium\s+(?:endpoint|query|plan)|upgrade\s+your\s+plan|legacy\s+endpoint|exclusive\s+endpoint|subscription\s+plan/i.test(message);
  if (isPlan) return { kind: 'plan' };
  if (status < 200 || status >= 300 || message) return { kind: 'unavailable' };
  return undefined;
}

// Exchange/suffix -> IANA timezone for FMP's exchange-local intraday timestamps.
const EXCHANGE_ZONES: Record<string, string> = {
  NASDAQ: 'America/New_York', NYSE: 'America/New_York', AMEX: 'America/New_York',
  'NYSE ARCA': 'America/New_York', CBOE: 'America/New_York', BATS: 'America/New_York',
  OTC: 'America/New_York', INDEX: 'America/New_York', TSX: 'America/New_York', TSXV: 'America/New_York',
  HKSE: 'Asia/Hong_Kong', LSE: 'Europe/London', JPX: 'Asia/Tokyo', TSE: 'Asia/Tokyo',
  XETRA: 'Europe/Berlin', FRA: 'Europe/Berlin', EURONEXT: 'Europe/Paris', PAR: 'Europe/Paris',
  AMS: 'Europe/Amsterdam', MIL: 'Europe/Rome', MCE: 'Europe/Madrid', SIX: 'Europe/Zurich',
  ASX: 'Australia/Sydney', SGX: 'Asia/Singapore', KSC: 'Asia/Seoul', KOE: 'Asia/Seoul',
  SHH: 'Asia/Shanghai', SHZ: 'Asia/Shanghai', TAI: 'Asia/Taipei', TWO: 'Asia/Taipei',
  NSE: 'Asia/Kolkata', BSE: 'Asia/Kolkata',
};
const SUFFIX_ZONES: Record<string, string> = {
  '.HK': 'Asia/Hong_Kong', '.L': 'Europe/London', '.T': 'Asia/Tokyo',
  '.TO': 'America/New_York', '.V': 'America/New_York',
  '.DE': 'Europe/Berlin', '.F': 'Europe/Berlin', '.PA': 'Europe/Paris',
  '.AS': 'Europe/Amsterdam', '.MI': 'Europe/Rome', '.MC': 'Europe/Madrid',
  '.SW': 'Europe/Zurich', '.AX': 'Australia/Sydney', '.SI': 'Asia/Singapore',
  '.KS': 'Asia/Seoul', '.KQ': 'Asia/Seoul', '.SS': 'Asia/Shanghai', '.SZ': 'Asia/Shanghai',
  '.TW': 'Asia/Taipei', '.TWO': 'Asia/Taipei', '.NS': 'Asia/Kolkata', '.BO': 'Asia/Kolkata',
};

export function fmpExchangeZone(symbol: string, exchange?: string): string {
  const code = exchange?.trim().toUpperCase();
  if (code && EXCHANGE_ZONES[code]) return EXCHANGE_ZONES[code];
  const dot = symbol.lastIndexOf('.');
  if (dot >= 0) {
    const suffix = symbol.slice(dot).toUpperCase();
    if (SUFFIX_ZONES[suffix]) return SUFFIX_ZONES[suffix];
  }
  return 'America/New_York';
}

function zoneDateParts(ms: number, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(ms);
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = get('year'), m = get('month'), d = get('day'), hh = get('hour') % 24, mm = get('minute'), ss = get('second');
  return { ymd: `${y}-${pad(m)}-${pad(d)}`, utcEquivalent: Date.UTC(y, m - 1, d, hh, mm, ss) };
}

/** Convert an exchange-local 'YYYY-MM-DD HH:MM:SS' timestamp to UTC epoch milliseconds. */
function localBarToUtcMs(dateText: string, timeZone: string): number {
  const match = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(dateText);
  if (!match) return NaN;
  const [, y, m, d, hh, mm, ss] = match.map(Number);
  const target = Date.UTC(y, m - 1, d, hh, mm, ss);
  // Two-pass fixed-point adjustment handles DST boundaries cleanly.
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const shown = zoneDateParts(guess, timeZone).utcEquivalent;
    const diff = target - shown;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

export function normalizeFmpQuote(
  input: unknown, symbol: string, asOf: string, profile?: FmpProfile, key = '',
): MarketQuote {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('no price');
  const q = input as Record<string, unknown>;
  const last = numeric(q.price);
  if (last === undefined) throw new Error('no price');
  const rawTime = numeric(q.timestamp);
  const ms = rawTime !== undefined && rawTime > 0 ? (rawTime > 1e11 ? rawTime : rawTime * 1000) : NaN;
  const time = Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  const currency = currencyCode(q.currency) ?? profile?.currency;
  const rawCap = numeric(q.marketCap ?? q.mktCap) ?? profile?.marketCap;
  const marketCap = !isFmpIndex(symbol) && rawCap !== undefined && rawCap > 0 ? rawCap : undefined;
  const fields = {
    currency,
    change: numeric(q.change),
    changePct: numeric(q.changePercentage ?? q.changesPercentage),
    time,
    marketCap,
    previousClose: numeric(q.previousClose),
    open: numeric(q.open),
    high: numeric(q.dayHigh),
    low: numeric(q.dayLow),
    volume: numeric(q.volume),
    yearLow: numeric(q.yearLow) ?? profile?.yearLow,
    yearHigh: numeric(q.yearHigh) ?? profile?.yearHigh,
  };
  return {
    symbol,
    name: cleanName(q.name, profile?.companyName ?? symbol, key),
    last,
    asOf,
    ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
  };
}

export type FmpProfile = {
  symbol: string;
  companyName?: string;
  currency?: string;
  exchange?: string;
  marketCap?: number;
  price?: number;
  yearLow?: number;
  yearHigh?: number;
  asOf: number;
  planLimited?: boolean;
};

function parseProfile(input: unknown, symbol: string, now: number, key = ''): FmpProfile {
  const row = Array.isArray(input) ? input[0] : input;
  if (!row || typeof row !== 'object') return { symbol, asOf: now };
  const p = row as Record<string, unknown>;
  let yearLow: number | undefined;
  let yearHigh: number | undefined;
  if (typeof p.range === 'string') {
    const match = /^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/.exec(p.range);
    if (match) {
      yearLow = numeric(match[1]);
      yearHigh = numeric(match[2]);
    }
  }
  return {
    symbol,
    companyName: cleanName(p.companyName ?? p.name, '', key) || undefined,
    currency: currencyCode(p.currency),
    exchange: typeof p.exchange === 'string' && p.exchange.trim() ? p.exchange.trim() :
      typeof p.exchangeShortName === 'string' && p.exchangeShortName.trim() ? p.exchangeShortName.trim() : undefined,
    marketCap: numeric(p.marketCap ?? p.mktCap),
    price: numeric(p.price),
    yearLow,
    yearHigh,
    asOf: now,
  };
}

type FmpParsedBar = { t: string; day: string; time: number; close: number; open?: number; high?: number; low?: number };

function parseFmpIntradayBars(input: unknown, zone: string, now: number): FmpParsedBar[] {
  if (!Array.isArray(input) || !input.length) return [];
  const valid = new Map<string, FmpParsedBar>();
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const bar = item as Record<string, unknown>;
    const date = bar.date;
    const close = numeric(bar.close);
    if (typeof date !== 'string' || close === undefined) continue;
    const time = localBarToUtcMs(date, zone);
    if (!Number.isFinite(time) || time > now + MINUTE) continue;
    const t = new Date(time).toISOString();
    valid.set(t, {
      t, day: date.slice(0, 10), time, close,
      open: numeric(bar.open), high: numeric(bar.high), low: numeric(bar.low),
    });
  }
  return [...valid.values()].sort((a, b) => a.time - b.time);
}

function buildFmpIntradayFromBars(
  bars: FmpParsedBar[], symbol: string, now: number, zone: string,
  meta: { currency?: string; previousClose?: number; fallbackPreviousClose?: number; asOfOverride?: string } = {},
): { view: IntradayView; bars: FmpParsedBar[] } {
  const last = bars.at(-1);
  if (!last) throw new Error('no data');
  let todayInZone: string;
  try { todayInZone = zoneDateParts(now, zone).ymd; }
  catch { todayInZone = utcDay(now); }
  const session = last.day;
  const first = bars.findIndex(bar => bar.day === session);
  const current = bars.slice(first);
  const priorClose = bars[first - 1]?.close;
  const previousClose = session === todayInZone && meta.previousClose !== undefined
    ? meta.previousClose
    : priorClose ?? meta.fallbackPreviousClose;
  const view: IntradayView = {
    symbol,
    source: FMP_SOURCE,
    asOf: meta.asOfOverride || new Date(now).toISOString(),
    delayNote: FMP_DELAY,
    ...(meta.currency && { currency: meta.currency }),
    session,
    live: session === todayInZone && now - last.time < 30 * MINUTE,
    intervalMin: 5,
    points: thinIntradayPoints(current.map(({ t, close }) => ({ t, close }))),
    ...(previousClose !== undefined && { previousClose }),
    ...(current[0].open !== undefined && { open: current[0].open }),
    high: Math.max(...current.map(bar => bar.high ?? bar.close)),
    low: Math.min(...current.map(bar => bar.low ?? bar.close)),
    last: last.close,
  };
  return { view, bars: current };
}

export function normalizeFmpIntraday(
  input: unknown, symbol: string, now: number,
  meta: { exchange?: string; currency?: string; previousClose?: number } = {},
): IntradayView {
  const zone = fmpExchangeZone(symbol, meta.exchange);
  const bars = parseFmpIntradayBars(input, zone, now);
  if (!bars.length) throw new Error('no data');
  return buildFmpIntradayFromBars(bars, symbol, now, zone, meta).view;
}

export function normalizeFmpDaily(
  input: unknown, symbol: string, now: number,
  meta: { name?: string; currency?: string; months?: number } = {},
): DailySeriesView {
  const rows = Array.isArray(input)
    ? input
    : input && typeof input === 'object' && Array.isArray((input as { historical?: unknown }).historical)
      ? (input as { historical: unknown[] }).historical
      : [];
  if (!rows.length) throw new Error('no data');
  const today = utcDay(now + DAY);
  const valid = new Map<string, { t: string; close: number; high?: number; low?: number }>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const bar = item as Record<string, unknown>;
    const date = ymd(bar.date);
    const close = numeric(bar.close ?? bar.price);
    if (!date || date > today || close === undefined) continue;
    valid.set(date, { t: date, close, high: numeric(bar.high), low: numeric(bar.low) });
  }
  const bars = [...valid.values()].sort((a, b) => a.t.localeCompare(b.t));
  const last = bars.at(-1);
  if (!last) throw new Error('no data');
  return {
    symbol,
    ...(meta.name && { name: meta.name }),
    source: FMP_SOURCE,
    asOf: new Date(now).toISOString(),
    delayNote: FMP_DELAY,
    ...(meta.currency && { currency: meta.currency }),
    months: meta.months ?? 3,
    points: thinIntradayPoints(bars.map(({ t, close }) => ({ t, close }))),
    high: Math.max(...bars.map(bar => bar.high ?? bar.close)),
    low: Math.min(...bars.map(bar => bar.low ?? bar.close)),
    last: last.close,
  };
}

// ---- Fundamentals & CompanyView mapping ----
type IncomeRow = {
  date: string;
  fiscalYear: number;
  currency?: string;
  revenue?: number;
  ebit?: number;
  eps?: number;
  shares?: number;
};

function parseIncomeRows(input: unknown): IncomeRow[] {
  if (!Array.isArray(input)) return [];
  const out: IncomeRow[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const date = ymd(r.date);
    if (!date) continue;
    const rawFy = r.fiscalYear ?? r.calendarYear ?? date.slice(0, 4);
    const fy = Number.parseInt(String(rawFy), 10);
    if (!Number.isInteger(fy) || fy < 1900 || fy > 2200) continue;
    out.push({
      date,
      fiscalYear: fy,
      currency: currencyCode(r.reportedCurrency),
      revenue: numeric(r.revenue),
      ebit: numeric(r.operatingIncome ?? r.ebit),
      eps: numeric(r.epsDiluted ?? r.epsdiluted ?? r.eps),
      shares: numeric(r.weightedAverageShsOutDil ?? r.weightedAverageShsOut),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

type BalanceRow = { date: string; currency?: string; netDebt?: number };

function parseBalanceRow(input: unknown): BalanceRow | undefined {
  if (!Array.isArray(input) || !input.length) return undefined;
  const r = input[0] as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return undefined;
  const date = ymd(r.date);
  if (!date) return undefined;
  let netDebt = numeric(r.netDebt);
  if (netDebt === undefined) {
    const debt = numeric(r.totalDebt);
    const cash = numeric(r.cashAndShortTermInvestments ?? r.cashAndCashEquivalents);
    if (debt !== undefined && cash !== undefined) netDebt = debt - cash;
  }
  return { date, currency: currencyCode(r.reportedCurrency), netDebt };
}

type EstimateRow = {
  date: string;
  fiscalYear: number;
  revenueAvg?: number;
  ebitAvg?: number;
  ebitdaAvg?: number;
  epsAvg?: number;
  numAnalystsEps?: number;
};

function parseEstimateRows(input: unknown): EstimateRow[] {
  if (!Array.isArray(input)) return [];
  const out: EstimateRow[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const date = ymd(r.date);
    if (!date) continue;
    const fy = Number.parseInt(date.slice(0, 4), 10);
    if (!Number.isInteger(fy)) continue;
    out.push({
      date,
      fiscalYear: fy,
      revenueAvg: numeric(r.revenueAvg ?? r.estimatedRevenueAvg),
      ebitAvg: numeric(r.ebitAvg ?? r.estimatedEbitAvg),
      ebitdaAvg: numeric(r.ebitdaAvg ?? r.estimatedEbitdaAvg),
      epsAvg: numeric(r.epsAvg ?? r.estimatedEpsAvg),
      numAnalystsEps: numeric(r.numAnalystsEps ?? r.numberAnalystEstimatedEps),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

type EarningsRow = { date: string; epsActual?: number; epsEstimated?: number };

function parseEarningsRows(input: unknown): EarningsRow[] {
  if (!Array.isArray(input)) return [];
  const out: EarningsRow[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const date = ymd(r.date);
    if (!date) continue;
    out.push({
      date,
      epsActual: numeric(r.epsActual ?? r.eps),
      epsEstimated: numeric(r.epsEstimated),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function parseSegments(input: unknown): SegmentSeries | undefined {
  if (!Array.isArray(input) || !input.length) return undefined;
  const rows: Array<{ period: string; sortKey: string; data: Record<string, number> }> = [];
  for (const item of input) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    // Documented /stable/revenue-product-segmentation?structure=flat shape: { date, fiscalYear, data: { ... } }
    if (r.data && typeof r.data === 'object' && !Array.isArray(r.data)) {
      const date = ymd(r.date) ?? '';
      const fy = Number.parseInt(String(r.fiscalYear ?? date.slice(0, 4)), 10);
      if (!Number.isInteger(fy)) continue;
      const data: Record<string, number> = {};
      for (const [name, value] of Object.entries(r.data as Record<string, unknown>)) {
        const n = numeric(value);
        if (n !== undefined && name.trim()) data[name.trim()] = n / 1e6;
      }
      if (Object.keys(data).length) rows.push({ period: `FY${fy}`, sortKey: date || String(fy), data });
      continue;
    }
    // Alternate keyed-by-date shape: { "2026-09-26": { "iPhone": ... } }
    for (const [key, value] of Object.entries(r)) {
      const date = ymd(key);
      if (!date || !value || typeof value !== 'object' || Array.isArray(value)) continue;
      const fy = Number.parseInt(date.slice(0, 4), 10);
      const data: Record<string, number> = {};
      for (const [name, amount] of Object.entries(value as Record<string, unknown>)) {
        const n = numeric(amount);
        if (n !== undefined && name.trim()) data[name.trim()] = n / 1e6;
      }
      if (Object.keys(data).length) rows.push({ period: `FY${fy}`, sortKey: date, data });
    }
  }
  if (!rows.length) return undefined;
  // Deduplicate by period (keep latest sortKey per period), keep 5 most recent, oldest first.
  const byPeriod = new Map<string, { period: string; sortKey: string; data: Record<string, number> }>();
  for (const row of rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey))) byPeriod.set(row.period, row);
  const kept = [...byPeriod.values()].slice(-5);
  const periods = kept.map(r => r.period);
  const names = new Set<string>();
  for (const row of kept) for (const name of Object.keys(row.data)) names.add(name);
  const latest = kept.at(-1)!.data;
  const series = [...names]
    .sort((a, b) => (latest[b] ?? -Infinity) - (latest[a] ?? -Infinity) || a.localeCompare(b))
    .map(name => ({ name, values: kept.map(row => row.data[name] ?? null) }))
    .filter(s => s.values.some(v => v !== null));
  return series.length ? { periods, series } : undefined;
}

function quarterLabelFromReportDate(reportDate: string, fyEndMonth = 12): string {
  // Earnings announcements typically land ~25-45 days after quarter end; shift back 35 days to land inside the quarter's end month.
  const ms = Date.parse(`${reportDate}T12:00:00Z`) - 35 * DAY;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  // Months elapsed since the previous fiscal year end (1..12).
  const offset = ((month - fyEndMonth - 1 + 12) % 12) + 1;
  const quarter = Math.ceil(offset / 3);
  const fy = fyEndMonth === 12 ? year : (month > fyEndMonth ? year + 1 : year);
  return `${fy}Q${quarter}`;
}

function fmpRatingBucket(rating?: string): AnalystRatingBucket | undefined {
  if (typeof rating !== 'string') return undefined;
  const s = rating.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return undefined;
  if (/\b(?:strong\s*sell|underperform\w*|underweight|reduce|sell|negative|avoid|bearish|unattractive|trim|cautious|below\s+average)\b/.test(s)) return 'sell';
  if (/\b(?:strong\s*buy|outperform\w*|overweight|accumulate|add|buy|positive|top\s*pick|conviction|attractive|bullish|above\s+average)\b/.test(s)) return 'buy';
  if (/\b(?:hold|neutral|equal[-\s]?weight|market\s*perform|sector\s*perform|peer\s*perform|in[-\s]?line|sector\s*weight|market\s*weight|perform|mixed|average|fair\s*value)\b/.test(s)) return 'hold';
  return undefined;
}

function parseFmpGradesHistory(input: unknown): AnalystHistoryPoint[] | undefined {
  if (!Array.isArray(input) || !input.length) return undefined;
  const byDate = new Map<string, AnalystHistoryPoint>();
  for (const item of input) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const date = ymd(r.date);
    if (!date) continue;
    const sb = numeric(r.analystRatingsStrongBuy ?? r.strongBuy) ?? 0;
    const b = numeric(r.analystRatingsBuy ?? r.buy) ?? 0;
    const h = numeric(r.analystRatingsHold ?? r.hold) ?? 0;
    const s = numeric(r.analystRatingsSell ?? r.sell) ?? 0;
    const ss = numeric(r.analystRatingsStrongSell ?? r.strongSell) ?? 0;
    const total = sb + b + h + s + ss;
    if (total <= 0) continue;
    byDate.set(date, {
      date,
      buy: Math.round(sb + b),
      hold: Math.round(h),
      sell: Math.round(s + ss),
      total: Math.round(total),
      consensus: (5 * sb + 4 * b + 3 * h + 2 * s + 1 * ss) / total,
    });
  }
  const ordered = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-72);
  return ordered.length ? ordered : undefined;
}

function parseFmpAnalysts(
  priceTarget: unknown, grades: unknown, brokerGrades: unknown, gradesHistory: unknown, price: number | undefined, sameCurrency: boolean,
): CompanyAnalysts | undefined {
  const targetRow = (Array.isArray(priceTarget) ? priceTarget[0] : priceTarget) as Record<string, unknown> | undefined;
  const gradeRow = (Array.isArray(grades) ? grades[0] : grades) as Record<string, unknown> | undefined;
  const summary: AnalystSummary = {};
  if (gradeRow && typeof gradeRow === 'object' && !Array.isArray(gradeRow)) {
    const sb = numeric(gradeRow.strongBuy) ?? 0;
    const b = numeric(gradeRow.buy) ?? 0;
    const h = numeric(gradeRow.hold) ?? 0;
    const s = numeric(gradeRow.sell) ?? 0;
    const ss = numeric(gradeRow.strongSell) ?? 0;
    const total = sb + b + h + s + ss;
    if (total > 0) {
      summary.buy = Math.round(sb + b);
      summary.hold = Math.round(h);
      summary.sell = Math.round(s + ss);
      summary.total = Math.round(total);
      summary.consensus = (5 * sb + 4 * b + 3 * h + 2 * s + 1 * ss) / total;
    }
  }
  if (targetRow && typeof targetRow === 'object' && !Array.isArray(targetRow)) {
    const pos = (v: unknown) => { const n = numeric(v); return n !== undefined && n > 0 ? n : undefined; };
    const mean = pos(targetRow.targetConsensus);
    const median = pos(targetRow.targetMedian);
    const high = pos(targetRow.targetHigh);
    const low = pos(targetRow.targetLow);
    if (mean !== undefined) summary.targetMean = mean;
    if (median !== undefined) summary.targetMedian = median;
    if (high !== undefined) summary.targetHigh = high;
    if (low !== undefined) summary.targetLow = low;
    const ref = mean ?? median;
    if (sameCurrency && price !== undefined && price > 0 && ref !== undefined) {
      summary.upsidePct = ((ref - price) / price) * 100;
    }
  }
  let brokers: AnalystBroker[] | undefined;
  let brokerCount: number | undefined;
  if (Array.isArray(brokerGrades) && brokerGrades.length) {
    const parsed: AnalystBroker[] = [];
    for (const item of brokerGrades) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      const firm = cleanName(r.gradingCompany ?? r.company ?? r.firm, '').slice(0, 80);
      if (!firm) continue;
      const analyst = cleanName(r.analystName ?? r.analyst, '').slice(0, 80) || undefined;
      const rating = cleanName(r.newGrade ?? r.grade ?? r.rating, '').slice(0, 40) || undefined;
      const bucket = fmpRatingBucket(rating);
      const rawTarget = numeric(r.priceTarget ?? r.target);
      const target = rawTarget !== undefined && rawTarget > 0 ? rawTarget : undefined;
      const date = ymd(r.date ?? r.publishedDate);
      const rawAction = cleanName(r.action, '').slice(0, 32);
      const action = rawAction ? rawAction.charAt(0).toUpperCase() + rawAction.slice(1) : undefined;
      parsed.push({
        firm,
        ...(analyst && { analyst }),
        ...(bucket && { bucket }),
        ...(rating && { rating }),
        ...(target !== undefined && { target }),
        ...(date && { date }),
        ...(action && { action }),
      });
    }
    if (parsed.length) {
      const ordered = parsed
        .map((item, idx) => ({ item, idx }))
        .sort((a, b) => {
          if (a.item.date && b.item.date && a.item.date !== b.item.date) return b.item.date.localeCompare(a.item.date);
          if (a.item.date && !b.item.date) return -1;
          if (!a.item.date && b.item.date) return 1;
          return a.idx - b.idx;
        })
        .map(entry => entry.item);
      brokerCount = ordered.length;
      brokers = ordered.slice(0, 40);
    }
  }
  const historyMonthly = parseFmpGradesHistory(gradesHistory);
  const hasSummary = Object.keys(summary).length > 0;
  if (!hasSummary && !brokers && !historyMonthly) return undefined;
  return {
    ...(hasSummary && { summary }),
    ...(brokers && { brokers, brokerCount }),
    ...(historyMonthly && { historyMonthly }),
  };
}

export type FmpCompanyInputs = {
  symbol: string;
  now: number;
  quote?: MarketQuote;
  profile?: FmpProfile;
  annualIncome?: unknown;
  quarterIncome?: unknown;
  balanceSheet?: unknown;
  estimates?: unknown;
  earnings?: unknown;
  segments?: unknown;
  priceTarget?: unknown;
  grades?: unknown;
  brokerGrades?: unknown;
  gradesHistory?: unknown;
  planLimited?: CompanyPlanSection[];
};

export function buildFmpCompanyView(inputs: FmpCompanyInputs): CompanyView {
  const { symbol, now, quote, profile } = inputs;
  const annualRows = parseIncomeRows(inputs.annualIncome);
  const quarterRows = parseIncomeRows(inputs.quarterIncome);
  const balance = parseBalanceRow(inputs.balanceSheet);
  const estimateRows = parseEstimateRows(inputs.estimates);
  const earningsRows = parseEarningsRows(inputs.earnings);
  const revenueSegments = parseSegments(inputs.segments);

  const latestAnnual = annualRows[0];
  const latestQuarter = quarterRows[0];
  const reportingCurrency = latestAnnual?.currency ?? latestQuarter?.currency ?? balance?.currency;
  const quoteCurrency = quote?.currency ?? profile?.currency;
  const currency = reportingCurrency ?? quoteCurrency;
  const sameCurrency = !reportingCurrency || !quoteCurrency || reportingCurrency === quoteCurrency;

  const fiscalYearEndMonth = latestAnnual ? Number.parseInt(latestAnnual.date.slice(5, 7), 10) : undefined;
  const lastFiscalYear = latestAnnual?.fiscalYear;
  const periodDates = [latestAnnual?.date, latestQuarter?.date, balance?.date].filter((d): d is string => !!d).sort();
  const lastReportedPeriod = periodDates.at(-1);

  const today = utcDay(now);
  const nextEarnings = earningsRows.find(e => e.date >= today && e.epsActual === undefined)?.date;

  // Valuation (in reporting currency; never mix quote and reporting currencies without conversion).
  const price = quote?.last ?? profile?.price;
  const rawMarketCap = quote?.marketCap ?? profile?.marketCap;
  const sharesFromCap = rawMarketCap !== undefined && price !== undefined && price > 0 ? rawMarketCap / price / 1e6 : undefined;
  const sharesFromStmt = (latestQuarter?.shares ?? latestAnnual?.shares) !== undefined
    ? (latestQuarter?.shares ?? latestAnnual!.shares!) / 1e6 : undefined;
  const sharesM = sharesFromCap ?? sharesFromStmt;
  const netDebtM = balance?.netDebt !== undefined && (!balance.currency || !currency || balance.currency === currency)
    ? balance.netDebt / 1e6 : undefined;
  const valuation: CompanyView['valuation'] = {};
  if (sharesM !== undefined) valuation.sharesM = sharesM;
  if (sameCurrency) {
    if (price !== undefined) valuation.price = price;
    const marketCapM = rawMarketCap !== undefined ? rawMarketCap / 1e6 : (sharesM !== undefined && price !== undefined ? sharesM * price : undefined);
    if (marketCapM !== undefined) valuation.marketCapM = marketCapM;
    if (netDebtM !== undefined) valuation.netDebtM = netDebtM;
    if (marketCapM !== undefined && netDebtM !== undefined) valuation.tevM = marketCapM + netDebtM;
  } else if (netDebtM !== undefined) {
    valuation.netDebtM = netDebtM;
  }

  // Forward estimates (future fiscal years, up to 5).
  const currentYear = Number.parseInt(today.slice(0, 4), 10);
  const futureEstimates = estimateRows
    .filter(row => lastFiscalYear !== undefined ? row.fiscalYear > lastFiscalYear : row.date >= today || row.fiscalYear >= currentYear)
    .slice(0, 5);
  const forward: CompanyView['forward'] = futureEstimates.length
    ? futureEstimates.map((row, i) => ({
      label: `FY${row.fiscalYear}`,
      period: `${i + 1}FY`,
      ...(row.epsAvg !== undefined && { eps: row.epsAvg }),
      ...(sameCurrency && price !== undefined && row.epsAvg !== undefined && row.epsAvg > 0 && { pe: price / row.epsAvg }),
      ...(row.numAnalystsEps !== undefined && { analysts: row.numAnalystsEps }),
    }))
    : undefined;

  // Quarterly EPS actual vs estimate (up to 8 quarters, oldest first).
  const usableEarnings = earningsRows.filter(e => e.epsActual !== undefined || e.epsEstimated !== undefined);
  const reported = usableEarnings.filter(e => e.epsActual !== undefined);
  const upcoming = usableEarnings.filter(e => e.epsActual === undefined && e.date >= today).slice(0, 2);
  const pickedQuarters = [...reported.slice(-(8 - upcoming.length)), ...upcoming];
  const seenLabels = new Set<string>();
  const quarters: CompanyView['quarters'] = pickedQuarters.length
    ? pickedQuarters.map(e => {
      let label = quarterLabelFromReportDate(e.date, fiscalYearEndMonth ?? 12);
      if (seenLabels.has(label)) label = e.date.slice(0, 7);
      seenLabels.add(label);
      const surprise = e.epsActual !== undefined && e.epsEstimated !== undefined ? e.epsActual - e.epsEstimated : undefined;
      return {
        label,
        ...(e.epsEstimated !== undefined && { estimate: e.epsEstimated }),
        ...(e.epsActual !== undefined && { actual: e.epsActual }),
        ...(surprise !== undefined && { surprise }),
        basis: 'adjusted' as const,
      };
    })
    : undefined;

  // Annual history (5 reported years, oldest first) + up to 5 estimate years.
  const actualAnnual = annualRows.slice(0, 5).reverse().map(row => ({
    label: `FY${row.fiscalYear}`,
    fiscalYear: row.fiscalYear,
    kind: 'actual' as const,
    ...(row.revenue !== undefined && { revenueM: row.revenue / 1e6 }),
    ...(row.ebit !== undefined && { ebitM: row.ebit / 1e6 }),
    ...(row.eps !== undefined && { eps: row.eps }),
  }));
  const estimateAnnual = futureEstimates.map(row => ({
    label: `FY${row.fiscalYear}`,
    fiscalYear: row.fiscalYear,
    kind: 'estimate' as const,
    ...(row.revenueAvg !== undefined && { revenueM: row.revenueAvg / 1e6 }),
    ...(row.ebitAvg !== undefined && { ebitM: row.ebitAvg / 1e6 }),
    ...(row.epsAvg !== undefined && { eps: row.epsAvg }),
  }));
  const annual = [...actualAnnual, ...estimateAnnual];

  // LTM: sum of the last 4 consecutive quarterly income statements in the same currency.
  let ltm: CompanyView['ltm'];
  const sameCurrencyQuarters = quarterRows.filter(q => !currency || !q.currency || q.currency === currency).slice(0, 4);
  if (sameCurrencyQuarters.length === 4) {
    const newestMs = Date.parse(`${sameCurrencyQuarters[0].date}T12:00:00Z`);
    const oldestMs = Date.parse(`${sameCurrencyQuarters[3].date}T12:00:00Z`);
    if (newestMs - oldestMs <= 430 * DAY) {
      const sum = (pick: (r: IncomeRow) => number | undefined, scale = 1) =>
        sameCurrencyQuarters.every(r => pick(r) !== undefined)
          ? sameCurrencyQuarters.reduce((acc, r) => acc + pick(r)!, 0) / scale
          : undefined;
      const revenueM = sum(r => r.revenue, 1e6);
      const ebitM = sum(r => r.ebit, 1e6);
      const eps = sum(r => r.eps, 1);
      if (revenueM !== undefined || ebitM !== undefined || eps !== undefined) {
        ltm = { ...(revenueM !== undefined && { revenueM }), ...(ebitM !== undefined && { ebitM }), ...(eps !== undefined && { eps }) };
      }
    }
  }

  const planLimited = inputs.planLimited?.length ? [...new Set(inputs.planLimited)] : undefined;
  const analysts = parseFmpAnalysts(inputs.priceTarget, inputs.grades, inputs.brokerGrades, inputs.gradesHistory, price, sameCurrency);
  return {
    symbol,
    ...(quote?.name || profile?.companyName ? { name: quote?.name ?? profile?.companyName } : {}),
    source: FMP_SOURCE,
    asOf: new Date(now).toISOString(),
    delayNote: FMP_DELAY,
    ...(currency && { currency }),
    units: 'millions',
    ...(fiscalYearEndMonth && { fiscalYearEndMonth }),
    ...(lastFiscalYear && { lastFiscalYear }),
    ...(lastReportedPeriod && { lastReportedPeriod }),
    ...(nextEarnings && { nextEarnings }),
    ...(Object.keys(valuation).length && { valuation }),
    ...(forward && { forward }),
    ...(quarters && { quarters }),
    ...(annual.length && { annual }),
    ...(ltm && { ltm }),
    ...(revenueSegments && { segments: { revenue: revenueSegments } }),
    ...(analysts && { analysts }),
    ...(planLimited && { planLimited }),
  };
}

export function buildFmpEstimates(inputs: {
  now: number;
  quote?: MarketQuote;
  profile?: FmpProfile;
  annualIncome?: unknown;
  balanceSheet?: unknown;
  estimates?: unknown;
  earnings?: unknown;
  priceTarget?: unknown;
  grades?: unknown;
}): MarketEstimates | undefined {
  const annualRows = parseIncomeRows(inputs.annualIncome);
  const balance = parseBalanceRow(inputs.balanceSheet);
  const estimateRows = parseEstimateRows(inputs.estimates);
  const earningsRows = parseEarningsRows(inputs.earnings);

  const reportingCurrency = annualRows[0]?.currency ?? balance?.currency;
  const quoteCurrency = inputs.quote?.currency ?? inputs.profile?.currency;
  const currency = reportingCurrency ?? quoteCurrency;
  const sameCurrency = !reportingCurrency || !quoteCurrency || reportingCurrency === quoteCurrency;
  const lastFiscalYear = annualRows[0]?.fiscalYear;
  const today = utcDay(inputs.now);
  const currentYear = Number.parseInt(today.slice(0, 4), 10);
  const price = inputs.quote?.last ?? inputs.profile?.price;
  const marketCap = inputs.quote?.marketCap ?? inputs.profile?.marketCap;
  const ev = sameCurrency && marketCap !== undefined && balance?.netDebt !== undefined ? marketCap + balance.netDebt : undefined;

  const future = estimateRows
    .filter(row => lastFiscalYear !== undefined ? row.fiscalYear > lastFiscalYear : row.date >= today || row.fiscalYear >= currentYear)
    .slice(0, 2);
  const years: MarketYear[] = future.map((row, i) => ({
    label: `FY${i + 1}`,
    period: row.date.slice(0, 7),
    ...(row.epsAvg !== undefined && { eps: row.epsAvg }),
    ...(row.revenueAvg !== undefined && { revenue: row.revenueAvg }),
    ...(row.ebitdaAvg !== undefined && { ebitda: row.ebitdaAvg }),
    ...(sameCurrency && price !== undefined && row.epsAvg !== undefined && row.epsAvg > 0 && { pe: price / row.epsAvg }),
    ...(ev !== undefined && row.ebitdaAvg !== undefined && row.ebitdaAvg > 0 && { evEbitda: ev / row.ebitdaAvg }),
  })).filter(y => y.eps !== undefined || y.revenue !== undefined || y.ebitda !== undefined);

  const targetRow = (Array.isArray(inputs.priceTarget) ? inputs.priceTarget[0] : inputs.priceTarget) as Record<string, unknown> | undefined;
  const targetPrice = targetRow && typeof targetRow === 'object'
    ? numeric(targetRow.targetConsensus ?? targetRow.targetMedian) : undefined;

  const gradeRow = (Array.isArray(inputs.grades) ? inputs.grades[0] : inputs.grades) as Record<string, unknown> | undefined;
  let ratings: MarketRatings | undefined;
  if (gradeRow && typeof gradeRow === 'object') {
    const sb = numeric(gradeRow.strongBuy) ?? 0;
    const b = numeric(gradeRow.buy) ?? 0;
    const h = numeric(gradeRow.hold) ?? 0;
    const s = numeric(gradeRow.sell) ?? 0;
    const ss = numeric(gradeRow.strongSell) ?? 0;
    const total = sb + b + h + s + ss;
    if (total > 0) {
      ratings = {
        buy: sb + b,
        hold: h,
        sell: s + ss,
        average: (5 * sb + 4 * b + 3 * h + 2 * s + 1 * ss) / total,
      };
    }
  }

  const nextEarnings = earningsRows.find(e => e.date >= today && e.epsActual === undefined)?.date;
  if (!years.length && targetPrice === undefined && !ratings && !nextEarnings) return undefined;
  return {
    ...(currency && { currency }),
    ...(years.length && { years }),
    ...(targetPrice !== undefined && { targetPrice }),
    ...(ratings && { ratings }),
    ...(nextEarnings && { nextEarnings }),
  };
}

// ---- Reader: caching, daily UTC call counter, cooldown, plan-limit handling ----
type RateState = { cooldown: number; dailyReset?: number; day?: string; dayUsed?: number; paid?: boolean };
type RateStorage = { load(): Promise<string>; save(value: string): Promise<void> };
type CachedPayload = { data?: unknown; planLimited?: boolean; asOf: number };
type CachedIntraday = { view: IntradayView; bars: FmpParsedBar[]; exchange?: string; previousClose?: number; checkedAt: number };
type FmpReadOptions = { refresh?: boolean; quote?: MarketQuote };

export function createFmpReader(request: typeof fetch = fetch, now = Date.now, storage?: RateStorage, initialCache?: MarketsCache) {
  let cache = initialCache;
  const quoteCache = new Map<string, MarketQuote & { exchange?: string }>();
  const profileCache = new Map<string, FmpProfile>();
  const endpointCache = new Map<string, CachedPayload>();
  const intradayCache = new Map<string, CachedIntraday>();
  const intradayPlanBlocked = new Map<string, number>();
  const dailyCache = new Map<string, { day: string; view: DailySeriesView }>();
  let batchQuoteBlocked = false;
  let paidPlan = false;
  let cooldown = 0;
  let dailyReset = 0;
  let day = '';
  let dayUsed = 0;
  let revision = 0;
  let loaded = false;
  let pending = Promise.resolve<unknown>(undefined);

  function hydrateCache() {
    if (!cache) return;
    for (const { key, value } of cache.entriesWithPrefix<MarketQuote & { exchange?: string }>('fmp:quote:')) {
      const sym = key.slice('fmp:quote:'.length);
      if (sym && value && typeof value.last === 'number' && !quoteCache.has(sym)) quoteCache.set(sym, value);
    }
    for (const { key, value } of cache.entriesWithPrefix<FmpProfile>('fmp:profile:')) {
      const sym = key.slice('fmp:profile:'.length);
      if (sym && value && Number.isFinite(value.asOf) && !profileCache.has(sym)) profileCache.set(sym, value);
    }
    for (const { key, value } of cache.entriesWithPrefix<CachedPayload>('fmp:ep:')) {
      const ck = key.slice('fmp:ep:'.length);
      if (ck && value && Number.isFinite(value.asOf) && !endpointCache.has(ck)) endpointCache.set(ck, value);
    }
    for (const { key, value } of cache.entriesWithPrefix<CachedIntraday>('fmp:intraday:')) {
      const sym = key.slice('fmp:intraday:'.length);
      if (sym && value?.view && Array.isArray(value.bars) && !intradayCache.has(sym)) intradayCache.set(sym, value);
    }
    for (const { key, value } of cache.entriesWithPrefix<number>('fmp:intraday-plan:')) {
      const sym = key.slice('fmp:intraday-plan:'.length);
      if (sym && typeof value === 'number' && Number.isFinite(value) && !intradayPlanBlocked.has(sym)) intradayPlanBlocked.set(sym, value);
    }
    for (const { key, value } of cache.entriesWithPrefix<{ day: string; view: DailySeriesView }>('fmp:daily:')) {
      const sym = key.slice('fmp:daily:'.length);
      if (sym && value?.day && value?.view && !dailyCache.has(sym)) dailyCache.set(sym, value);
    }
  }

  function syncDay(time: number) {
    const today = utcDay(time);
    if (day !== today) {
      day = today;
      dayUsed = 0;
    }
    if (dailyReset && dailyReset <= time) dailyReset = 0;
    if (cooldown && cooldown <= time) cooldown = 0;
  }

  async function loadRate() {
    if (loaded) return;
    await cache?.ready().catch(() => undefined);
    hydrateCache();
    try {
      const state = JSON.parse(await storage?.load() || '{}') as Partial<RateState>;
      if (typeof state.cooldown === 'number' && Number.isFinite(state.cooldown)) cooldown = state.cooldown;
      if (typeof state.dailyReset === 'number' && Number.isFinite(state.dailyReset)) dailyReset = state.dailyReset;
      if (typeof state.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(state.day)
        && typeof state.dayUsed === 'number' && Number.isFinite(state.dayUsed) && state.dayUsed >= 0) {
        day = state.day;
        dayUsed = Math.floor(state.dayUsed);
      }
      if (state.paid === true) paidPlan = true;
    } catch { /* An empty or unreadable record has no state. */ }
    syncDay(now());
    loaded = true;
  }

  const saveRate = () => storage?.save(JSON.stringify({ cooldown, dailyReset, day, dayUsed, ...(paidPlan && { paid: true }) }));

  async function countCall(time: number) {
    const prevDay = day, prevUsed = dayUsed, prevDailyReset = dailyReset;
    syncDay(time);
    dayUsed += 1;
    try { await saveRate(); }
    catch {
      day = prevDay;
      dayUsed = prevUsed;
      dailyReset = prevDailyReset;
      throw new Error('fmp-storage');
    }
  }

  function enqueue<T>(run: (generation: number) => Promise<T>) {
    const generation = revision;
    const next = pending.then(() => run(generation));
    pending = next.catch(() => undefined);
    return next;
  }

  type FetchOutcome =
    | { ok: true; data: unknown }
    | { ok: false; kind: FmpErrorKind; retryUntil?: number };

  // Never store, log, or surface the URL (which holds the apikey query param) or raw error text.
  async function callApi(path: string, query: Record<string, string>, key: string, generation: number): Promise<FetchOutcome> {
    const start = now();
    syncDay(start);
    if (generation !== revision || !key) return { ok: false, kind: 'key' };
    if (cooldown > start) return { ok: false, kind: dailyReset > start ? 'daily' : 'limit', retryUntil: cooldown };
    await countCall(start);
    if (generation !== revision) return { ok: false, kind: 'key' };
    const url = new URL(path, FMP_ORIGIN);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    url.searchParams.set('apikey', key);
    let response: Response;
    let payload: unknown = null;
    try {
      response = await request(url, {
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined,
      });
      const text = await response.text().catch(() => '');
      try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
    } catch {
      return { ok: false, kind: 'unavailable' };
    }
    if (generation !== revision) return { ok: false, kind: 'key' };
    const err = classifyFmpError(response.status, payload);
    if (err) {
      if (err.kind === 'daily' || err.kind === 'limit') {
        const received = now();
        const until = retryAt(response, received, err.kind === 'daily');
        cooldown = Math.max(cooldown, until);
        if (err.kind === 'daily') dailyReset = Math.max(dailyReset, until);
        await saveRate()?.catch(() => {});
        return { ok: false, kind: err.kind, retryUntil: until };
      }
      return { ok: false, kind: err.kind };
    }
    // Starter+ endpoints succeeding, or succeeding past 250 calls/day without a daily limit, indicates a paid plan.
    if (!paidPlan && (path === '/stable/batch-quote' || path === '/stable/historical-chart/5min' || dayUsed > FMP_FREE_DAILY_LIMIT)) {
      paidPlan = true;
      await saveRate()?.catch(() => {});
    }
    return { ok: true, data: payload };
  }

  function outcomeErrorCode(outcome: Extract<FetchOutcome, { ok: false }>): string {
    if (outcome.kind === 'key') return 'fmp-key-access';
    if (outcome.kind === 'plan') return 'fmp-plan';
    if (outcome.kind === 'daily') return `fmp-daily:${new Date(dailyReset || nextFmpDailyReset(now())).toISOString()}`;
    if (outcome.kind === 'limit') return 'fmp-limit';
    return 'fmp-unavailable';
  }

  // The shared Markets cache policy (app/src/markets-cache-policy.mjs; docs/markets.md 'Markets cache'): statements
  // and segments are closed periods, read again only once after an earnings date has passed (or after
  // CLOSED_MAX_AGE_MS when the plan gives no earnings dates); estimates, earnings dates, targets and grades are current
  // values, read again after the 12-hour TTL. Before 2026-12-18 every endpoint was read again each UTC day.
  function passedEarnings(symbol: string, at: number): string | undefined {
    const rows = endpointCache.get(`earn:${symbol}`)?.data;
    if (!Array.isArray(rows)) return undefined;
    const today = utcDay(at);
    return rows.map(row => (row && typeof row === 'object' ? (row as { date?: unknown }).date : undefined))
      .filter((date): date is string => typeof date === 'string' && date.slice(0, 10) <= today)
      .map(date => date.slice(0, 10)).sort().at(-1);
  }
  function endpointFresh(cacheKey: string, fetchedAt: number, at: number): boolean {
    const symbol = cacheKey.slice(cacheKey.lastIndexOf(':') + 1);
    const earnings = passedEarnings(symbol, at);
    if (CLOSED_ENDPOINTS.some(prefix => cacheKey.startsWith(prefix))) {
      return closedFresh(fetchedAt, at, earnings) && (earnings !== undefined || at - fetchedAt < CLOSED_MAX_AGE_MS);
    }
    return volatileFresh(fetchedAt, at, earnings);
  }

  async function getCachedEndpoint(
    cacheKey: string, path: string, query: Record<string, string>, key: string, generation: number, refresh = false,
  ): Promise<FetchOutcome & { cached?: boolean }> {
    const start = now();
    const hit = endpointCache.get(cacheKey);
    if (!refresh && hit && endpointFresh(cacheKey, hit.asOf, start)) {
      if (hit.planLimited) return { ok: false, kind: 'plan', cached: true };
      return { ok: true, data: hit.data, cached: true };
    }
    const res = await callApi(path, query, key, generation);
    if (res.ok) {
      const entry: CachedPayload = { data: res.data, asOf: now() };
      endpointCache.set(cacheKey, entry);
      cache?.setJson(`fmp:ep:${cacheKey}`, entry);
    } else if (res.kind === 'plan') {
      const entry: CachedPayload = { planLimited: true, asOf: now() };
      endpointCache.set(cacheKey, entry);
      cache?.setJson(`fmp:ep:${cacheKey}`, entry);
    } else if (hit && !hit.planLimited) {
      // Keep previously saved data when a forced or next-day refresh fails.
      return { ok: true, data: hit.data, cached: true };
    }
    return res;
  }

  async function ensureProfile(symbol: string, key: string, generation: number, refresh = false): Promise<FmpProfile | undefined> {
    if (isFmpIndex(symbol)) return undefined;
    const hit = profileCache.get(symbol);
    if (!refresh && hit && utcDay(hit.asOf) === utcDay(now())) return hit;
    const res = await callApi('/stable/profile', { symbol }, key, generation);
    if (res.ok) {
      const profile = parseProfile(res.data, symbol, now(), key);
      profileCache.set(symbol, profile);
      cache?.setJson(`fmp:profile:${symbol}`, profile);
      return profile;
    }
    if (res.kind === 'plan') {
      const limited: FmpProfile = { symbol, asOf: now(), planLimited: true };
      profileCache.set(symbol, limited);
      cache?.setJson(`fmp:profile:${symbol}`, limited);
      return limited;
    }
    return hit;
  }

  async function readQuotes(symbols: string[], key: string, generation: number, options?: FmpReadOptions): Promise<MarketQuote[]> {
    const errorRow = (symbol: string, error: string): MarketQuote => ({ symbol, error });
    await loadRate();
    const start = now();
    const refresh = !!options?.refresh;
    syncDay(start);
    if (generation !== revision || !key) return symbols.map(s => errorRow(s, 'fmp-key-required'));

    const unique = [...new Set(symbols)];
    const failed = new Map<string, MarketQuote>();
    const valid = unique.filter(symbol => {
      if (fmpSymbol(symbol) === symbol) return true;
      failed.set(symbol, errorRow(symbol, 'unknown symbol'));
      return false;
    });
    const eligible = refresh ? valid : valid.filter(symbol => {
      const cached = quoteCache.get(symbol);
      return !cached?.asOf || start - Date.parse(cached.asOf) >= MINUTE;
    });
    const throttled = new Set<string>();

    const storeQuoteRows = (rows: unknown[], requested: string[], received: number) => {
      const asOf = new Date(received).toISOString();
      const bySymbol = new Map<string, Record<string, unknown>>();
      for (const item of rows) {
        if (!item || typeof item !== 'object') continue;
        const sym = String((item as Record<string, unknown>).symbol ?? '').trim().toUpperCase();
        if (sym) bySymbol.set(sym, item as Record<string, unknown>);
      }
      const missing: string[] = [];
      for (const symbol of requested) {
        const raw = bySymbol.get(symbol);
        if (!raw) { missing.push(symbol); continue; }
        try {
          const profile = profileCache.get(symbol);
          const row = normalizeFmpQuote(raw, symbol, asOf, profile, key);
          const exchange = typeof raw.exchange === 'string' ? raw.exchange : undefined;
          const stored = { ...row, exchange };
          quoteCache.set(symbol, stored);
          cache?.setJson(`fmp:quote:${symbol}`, stored);
        } catch {
          failed.set(symbol, errorRow(symbol, 'no price'));
        }
      }
      return missing;
    };

    const fetchSingle = async (symbol: string) => {
      const res = await callApi('/stable/quote', { symbol }, key, generation);
      if (!res.ok) {
        if (res.kind === 'daily' || res.kind === 'limit') throttled.add(symbol);
        else failed.set(symbol, errorRow(symbol, outcomeErrorCode(res)));
        return;
      }
      const rows = Array.isArray(res.data) ? res.data : [];
      const missing = storeQuoteRows(rows, [symbol], now());
      for (const sym of missing) failed.set(sym, errorRow(sym, 'unknown symbol'));
    };

    if (eligible.length && start >= cooldown) {
      try {
        if (eligible.length > 1 && !batchQuoteBlocked) {
          const res = await callApi('/stable/batch-quote', { symbols: eligible.join(',') }, key, generation);
          if (res.ok) {
            const rows = Array.isArray(res.data) ? res.data : [];
            const missing = storeQuoteRows(rows, eligible, now());
            // Probe omitted symbols individually (distinguishes out-of-plan 402 vs unknown ticker).
            for (const sym of missing) {
              if (cooldown > now()) { throttled.add(sym); continue; }
              await fetchSingle(sym);
            }
          } else if (res.kind === 'plan') {
            // Free plan restricts batch-quote; fall back to single /stable/quote per symbol.
            batchQuoteBlocked = true;
            for (const sym of eligible) {
              if (cooldown > now()) { throttled.add(sym); continue; }
              await fetchSingle(sym);
            }
          } else if (res.kind === 'daily' || res.kind === 'limit') {
            for (const sym of eligible) throttled.add(sym);
          } else {
            const code = outcomeErrorCode(res);
            for (const sym of eligible) failed.set(sym, errorRow(sym, code));
          }
        } else {
          for (const sym of eligible) {
            if (cooldown > now()) { throttled.add(sym); continue; }
            await fetchSingle(sym);
          }
        }
        // Populate currency from cached/fetched profile when the quote lacks it (cached for the UTC day).
        for (const sym of eligible) {
          const row = quoteCache.get(sym);
          if (!row || row.currency || isFmpIndex(sym) || cooldown > now()) continue;
          const profile = await ensureProfile(sym, key, generation);
          if (profile?.currency) {
            const updated = { ...row, currency: profile.currency };
            quoteCache.set(sym, updated);
            cache?.setJson(`fmp:quote:${sym}`, updated);
          }
        }
      } catch (e) {
        if ((e as Error)?.message === 'fmp-storage') return symbols.map(s => errorRow(s, 'fmp-storage'));
        for (const sym of eligible) failed.set(sym, errorRow(sym, 'fmp-unavailable'));
      }
    } else if (eligible.length && start < cooldown) {
      for (const sym of eligible) throttled.add(sym);
    }

    return symbols.map(symbol => {
      const cached = quoteCache.get(symbol);
      const current = now();
      syncDay(current);
      if (cooldown > current && throttled.has(symbol)) {
        const base = cached?.last !== undefined ? { ...cached, cached: true } : { symbol };
        if (dailyReset > current) return { ...base, dailyLimitReset: new Date(dailyReset).toISOString() };
        return { ...base, retrySeconds: Math.ceil((cooldown - current) / 1000) };
      }
      const failure = failed.get(symbol);
      if (failure && cached?.last !== undefined) return { ...cached, cached: true, error: failure.error };
      if (failure) return failure;
      if (cached) {
        const { exchange: _exchange, ...clean } = cached;
        return clean;
      }
      return errorRow(symbol, 'fmp-unavailable');
    });
  }

  function hasSameDayCompany(symbol: string, time: number): boolean {
    const today = utcDay(time);
    const prof = profileCache.get(symbol);
    if (!prof || utcDay(prof.asOf) !== today) return false;
    const keys = [`inc-a:${symbol}`, `inc-q:${symbol}`, `est-a:${symbol}`, `earn:${symbol}`, `seg-p:${symbol}`,
      `pt:${symbol}`, `grades:${symbol}`, `grades-list:${symbol}`, `grades-hist:${symbol}`];
    if (!keys.every(k => { const h = endpointCache.get(k); return !!h && utcDay(h.asOf) === today; })) return false;
    const bsQ = endpointCache.get(`bs-q:${symbol}`);
    const bsA = endpointCache.get(`bs-a:${symbol}`);
    return (!!bsQ && utcDay(bsQ.asOf) === today) || (!!bsA && utcDay(bsA.asOf) === today);
  }

  async function readCompany(symbol: string, key: string, generation: number, options?: FmpReadOptions): Promise<CompanyRead> {
    if (fmpSymbol(symbol) !== symbol) throw new Error('bad symbol');
    await loadRate();
    if (!key || generation !== revision) throw new Error('fmp-key-required');
    const refresh = !!options?.refresh;
    const start = now();
    let quote: MarketQuote;
    if (options?.quote && typeof options.quote.last === 'number' && !options.quote.error) {
      // Combined source supplied a Twelve Data quote: never burn an FMP quote call.
      quote = options.quote;
    } else if (!refresh) {
      const cached = quoteCache.get(symbol);
      if (cached && typeof cached.last === 'number' && cached.asOf && utcDay(Date.parse(cached.asOf)) === utcDay(start) && hasSameDayCompany(symbol, start)) {
        // Re-opening a company page on the same UTC day costs 0 FMP calls.
        const { exchange: _exchange, ...clean } = cached;
        quote = clean;
      } else {
        [quote] = await readQuotes([symbol], key, generation, options);
      }
    } else {
      [quote] = await readQuotes([symbol], key, generation, options);
    }
    if (quote.error === 'fmp-key-required' || quote.error === 'fmp-key-access' || quote.error === 'fmp-storage') {
      throw new Error(quote.error);
    }
    if (quote.error === 'fmp-plan' && quote.last === undefined) throw new Error('fmp-plan');
    if (quote.error === 'unknown symbol' && quote.last === undefined) throw new Error('unknown symbol');
    if (quote.dailyLimitReset && quote.last === undefined) throw new Error(`fmp-daily:${quote.dailyLimitReset}`);
    if (quote.retrySeconds !== undefined && quote.last === undefined) throw new Error('fmp-limit');

    const profile = await ensureProfile(symbol, key, generation, refresh);
    if (profile?.planLimited) throw new Error('fmp-plan');
    const planLimited: CompanyPlanSection[] = [];
    let stoppedByRate: string | undefined;

    const fetchPart = async (
      cacheKey: string, path: string, query: Record<string, string>, section?: CompanyPlanSection,
    ): Promise<unknown> => {
      if (stoppedByRate) return undefined;
      const res = await getCachedEndpoint(cacheKey, path, query, key, generation, refresh);
      if (res.ok) return res.data;
      if (res.kind === 'plan') {
        if (section) planLimited.push(section);
        return undefined;
      }
      if (res.kind === 'daily' || res.kind === 'limit') {
        stoppedByRate = outcomeErrorCode(res);
        return undefined;
      }
      return undefined;
    };

    const annualIncome = await fetchPart(`inc-a:${symbol}`, '/stable/income-statement', { symbol, period: 'annual', limit: '5' }, 'annual');
    const quarterIncome = await fetchPart(`inc-q:${symbol}`, '/stable/income-statement', { symbol, period: 'quarter', limit: '4' }, 'ltm');
    let balanceSheet = await fetchPart(`bs-q:${symbol}`, '/stable/balance-sheet-statement', { symbol, period: 'quarter', limit: '1' });
    if ((!Array.isArray(balanceSheet) || !balanceSheet.length) && !stoppedByRate) {
      // Fallback to annual balance sheet if quarterly is outside the plan or empty.
      balanceSheet = await fetchPart(`bs-a:${symbol}`, '/stable/balance-sheet-statement', { symbol, period: 'annual', limit: '1' }, 'valuation');
    }
    const estimates = await fetchPart(`est-a:${symbol}`, '/stable/analyst-estimates', { symbol, period: 'annual', limit: '10' }, 'forward');
    const earnings = await fetchPart(`earn:${symbol}`, '/stable/earnings', { symbol, limit: '12' }, 'quarters');
    const segments = await fetchPart(`seg-p:${symbol}`, '/stable/revenue-product-segmentation', { symbol, period: 'annual', structure: 'flat' }, 'segments');
    // Analyst consensus and targets share the detail cache keys (0 extra calls when already cached).
    // Per-firm /stable/grades and /stable/grades-historical are fetched only if the user's plan allows them (402 = quiet).
    const priceTarget = await fetchPart(`pt:${symbol}`, '/stable/price-target-consensus', { symbol });
    const grades = await fetchPart(`grades:${symbol}`, '/stable/grades-consensus', { symbol });
    const brokerGrades = await fetchPart(`grades-list:${symbol}`, '/stable/grades', { symbol, limit: '40' });
    const gradesHistory = await fetchPart(`grades-hist:${symbol}`, '/stable/grades-historical', { symbol, limit: '60' });

    // If FMP returned no fundamentals (and when quote was supplied by Twelve Data, FMP itself answered nothing),
    // surface the FMP error so combined mode can fall back cleanly to Twelve Data quote detail.
    const hasFundamentals =
      (Array.isArray(annualIncome) && annualIncome.length > 0) ||
      (Array.isArray(estimates) && estimates.length > 0) ||
      (Array.isArray(earnings) && earnings.length > 0) ||
      (Array.isArray(segments) && segments.length > 0) ||
      (profile !== undefined && !profile.planLimited);
    const hasAnyData = (options?.quote ? false : quote.last !== undefined) || hasFundamentals;
    if (!hasAnyData) {
      if (stoppedByRate) throw new Error(stoppedByRate);
      if (planLimited.length) throw new Error('fmp-plan');
      throw new Error(quote.error ?? 'fmp-unavailable');
    }

    const view = buildFmpCompanyView({
      symbol, now: now(), quote: quote.last !== undefined ? quote : undefined, profile,
      annualIncome, quarterIncome, balanceSheet, estimates, earnings, segments, priceTarget, grades, brokerGrades, gradesHistory, planLimited,
    });
    const staleError = quote.cached && quote.error ? quote.error : stoppedByRate;
    return staleError ? { ...view, stale: { error: staleError } } : view;
  }

  async function readDetail(symbol: string, key: string, generation: number, options?: FmpReadOptions): Promise<MarketDetail> {
    if (fmpSymbol(symbol) !== symbol) throw new Error('bad symbol');
    await loadRate();
    if (!key || generation !== revision) throw new Error('fmp-key-required');
    const refresh = !!options?.refresh;
    const start = now();
    let quote: MarketQuote;
    if (options?.quote && typeof options.quote.last === 'number' && !options.quote.error) {
      quote = options.quote;
    } else if (!refresh) {
      const cached = quoteCache.get(symbol);
      const today = utcDay(start);
      const hasDetailToday = !isFmpIndex(symbol) && ['pt:', 'grades:'].every(p => {
        const h = endpointCache.get(`${p}${symbol}`);
        return !!h && utcDay(h.asOf) === today;
      });
      if (cached && typeof cached.last === 'number' && cached.asOf && utcDay(Date.parse(cached.asOf)) === today && hasDetailToday) {
        const { exchange: _exchange, ...clean } = cached;
        quote = clean;
      } else {
        [quote] = await readQuotes([symbol], key, generation, options);
      }
    } else {
      [quote] = await readQuotes([symbol], key, generation, options);
    }
    const asOf = quote.asOf ?? new Date(now()).toISOString();
    const stale = quote.cached && quote.error ? { error: quote.error } : undefined;
    const envelope = {
      ok: true as const, provider: FMP, source: FMP_SOURCE, delayNote: FMP_DELAY, asOf,
      ...(stale && { stale }),
      ...(quote.dailyLimitReset && { dailyLimitReset: quote.dailyLimitReset }),
    };
    // Indices (^GSPC, ^IXIC, ^DJI): quote + intraday only, no consensus endpoints.
    if (isFmpIndex(symbol) || (quote.error && quote.last === undefined)) {
      return { ...envelope, symbol, quote };
    }
    const profile = await ensureProfile(symbol, key, generation, refresh);
    let planBlocked = 0;
    const readCached = async (cacheKey: string, path: string, query: Record<string, string>) => {
      const res = await getCachedEndpoint(cacheKey, path, query, key, generation, refresh);
      if (res.ok) return res.data;
      if (res.kind === 'plan') planBlocked++;
      return undefined;
    };
    const annualIncome = await readCached(`inc-a:${symbol}`, '/stable/income-statement', { symbol, period: 'annual', limit: '5' });
    const balanceSheet = (await readCached(`bs-q:${symbol}`, '/stable/balance-sheet-statement', { symbol, period: 'quarter', limit: '1' }))
      ?? (await readCached(`bs-a:${symbol}`, '/stable/balance-sheet-statement', { symbol, period: 'annual', limit: '1' }));
    const estData = await readCached(`est-a:${symbol}`, '/stable/analyst-estimates', { symbol, period: 'annual', limit: '10' });
    const earnData = await readCached(`earn:${symbol}`, '/stable/earnings', { symbol, limit: '12' });
    const priceTarget = await readCached(`pt:${symbol}`, '/stable/price-target-consensus', { symbol });
    const grades = await readCached(`grades:${symbol}`, '/stable/grades-consensus', { symbol });
    const estimates = buildFmpEstimates({
      now: now(), quote, profile, annualIncome, balanceSheet,
      estimates: estData, earnings: earnData, priceTarget, grades,
    });
    return {
      ...envelope, symbol, quote,
      ...(estimates && { estimates }),
      ...(!estimates && planBlocked > 0 && { planLimited: true }),
    };
  }

  async function readIntraday(symbol: string, key: string, generation: number, options?: FmpReadOptions): Promise<IntradayView> {
    if (fmpSymbol(symbol) !== symbol) throw new Error('bad symbol');
    await loadRate();
    if (!key || generation !== revision) throw new Error('fmp-key-required');
    const start = now();
    const refresh = !!options?.refresh;
    syncDay(start);
    const q = quoteCache.get(symbol);
    const p = profileCache.get(symbol);
    const saved = intradayCache.get(symbol);
    const exchange = q?.exchange ?? p?.exchange ?? saved?.exchange;
    const zone = fmpExchangeZone(symbol, exchange);
    let todayInZone: string;
    try { todayInZone = zoneDateParts(start, zone).ymd; }
    catch { todayInZone = utcDay(start); }

    if (!refresh && saved) {
      if (saved.view.live) {
        if (start - saved.checkedAt < MINUTE) return saved.view;
      } else {
        // A closed session for today in the exchange zone is final for today.
        if (saved.view.session === todayInZone) return saved.view;
        if (start - saved.checkedAt < FIFTEEN_MIN) return saved.view;
      }
    }
    const planAt = intradayPlanBlocked.get(symbol);
    if (!refresh && planAt !== undefined && utcDay(planAt) === utcDay(start)) throw new Error('fmp-plan');
    if (cooldown > start) {
      throw new Error(dailyReset > start ? `fmp-daily:${new Date(dailyReset).toISOString()}` : 'fmp-limit');
    }
    const incremental = !refresh && !!saved && saved.bars.length > 0;
    const from = incremental ? saved.view.session : utcDay(start - 5 * DAY);
    const to = utcDay(start + DAY);
    const res = await callApi('/stable/historical-chart/5min', { symbol, from, to }, key, generation);
    if (!res.ok) {
      if (res.kind === 'plan') {
        const at = now();
        intradayPlanBlocked.set(symbol, at);
        cache?.setJson(`fmp:intraday-plan:${symbol}`, at);
      }
      throw new Error(outcomeErrorCode(res));
    }
    const received = now();
    const parsed = parseFmpIntradayBars(res.data, zone, received);
    let mergedBars: FmpParsedBar[];
    let noNewBars = false;
    if (incremental) {
      const lastSavedTime = saved.bars.at(-1)!.time;
      const newer = parsed.filter(bar => bar.time >= lastSavedTime);
      noNewBars = newer.length === 0 || (newer.length === 1 && newer[0].time === lastSavedTime && newer[0].close === saved.bars.at(-1)!.close);
      const byTime = new Map<string, FmpParsedBar>();
      for (const bar of saved.bars) byTime.set(bar.t, bar);
      for (const bar of newer) byTime.set(bar.t, bar);
      mergedBars = [...byTime.values()].sort((a, b) => a.time - b.time);
    } else {
      mergedBars = parsed;
    }
    if (!mergedBars.length) throw new Error('no data');
    const built = buildFmpIntradayFromBars(mergedBars, symbol, received, zone, {
      currency: q?.currency ?? p?.currency ?? saved?.view.currency,
      previousClose: q?.previousClose,
      fallbackPreviousClose: saved?.previousClose ?? saved?.view.previousClose,
      asOfOverride: noNewBars ? saved?.view.asOf : undefined,
    });
    const stored: CachedIntraday = {
      view: built.view,
      bars: built.bars,
      ...(exchange && { exchange }),
      ...(built.view.previousClose !== undefined && { previousClose: built.view.previousClose }),
      checkedAt: received,
    };
    intradayCache.set(symbol, stored);
    cache?.setJson(`fmp:intraday:${symbol}`, stored);
    return built.view;
  }

  async function readDaily(symbol: string, key: string, generation: number, options?: FmpReadOptions): Promise<DailySeriesView> {
    if (fmpSymbol(symbol) !== symbol) throw new Error('bad symbol');
    await loadRate();
    if (!key || generation !== revision) throw new Error('fmp-key-required');
    const start = now();
    const refresh = !!options?.refresh;
    syncDay(start);
    const today = utcDay(start);
    const cached = dailyCache.get(symbol);
    if (!refresh && cached && cached.day === today) return cached.view;
    if (cooldown > start) {
      throw new Error(dailyReset > start ? `fmp-daily:${new Date(dailyReset).toISOString()}` : 'fmp-limit');
    }
    const fromDate = new Date(start);
    fromDate.setUTCMonth(fromDate.getUTCMonth() - 3);
    const from = utcDay(fromDate.getTime());
    const to = utcDay(start + DAY);
    const res = await callApi('/stable/historical-price-eod/light', { symbol, from, to }, key, generation);
    if (!res.ok) throw new Error(outcomeErrorCode(res));
    const q = quoteCache.get(symbol);
    const p = profileCache.get(symbol);
    const view = normalizeFmpDaily(res.data, symbol, now(), {
      name: q?.name && q.name !== symbol ? q.name : p?.companyName,
      currency: q?.currency ?? p?.currency,
      months: 3,
    });
    const entry = { day: today, view };
    dailyCache.set(symbol, entry);
    cache?.setJson(`fmp:daily:${symbol}`, entry);
    return view;
  }

  return {
    attachCache(next: MarketsCache) {
      cache = next;
      if (loaded) hydrateCache();
    },
    load: () => enqueue(() => loadRate()),
    callsToday() {
      return day === utcDay(now()) ? dayUsed : 0;
    },
    quotaInfo() {
      const t = now();
      syncDay(t);
      const used = day === utcDay(t) ? dayUsed : 0;
      const dailyLimited = dailyReset > t;
      const resetAt = new Date(dailyLimited ? dailyReset : nextFmpDailyReset(t)).toISOString();
      return { provider: FMP, used, limit: paidPlan ? null : FMP_FREE_DAILY_LIMIT, resetAt, dailyLimited };
    },
    quotes(symbols: string[], key: string, options?: FmpReadOptions) {
      return enqueue(generation => readQuotes(symbols, key, generation, options));
    },
    lookup(lookup: MarketLookup, key: string) {
      return enqueue(async generation => {
        await loadRate();
        const term = marketSearchTerm(lookup, 'fmp');
        const search = async (by: 'symbol' | 'name', query: string) => {
          const result = await callApi('/stable/search-' + by, { query, limit: '12' }, key, generation);
          if (!result.ok) throw new Error(outcomeErrorCode(result));
          if (!Array.isArray(result.data)) return [];
          return result.data.flatMap((row): MarketMatch[] => {
            const symbol = typeof row?.symbol === 'string' ? fmpSymbol(row.symbol) : null;
            const name = cleanName(row?.name, '', key);
            const exchange = cleanName(row?.exchangeShortName, '', key) || cleanName(row?.exchange, '', key)
              || cleanName(row?.exchangeFullName, '', key);
            if (!symbol || !name) return [];
            // The class from FMP's own venue field (CRYPTO, FOREX, COMMODITY, INDEX; markets-asset-class.ts fmpClass).
            const facts = fmpClass(exchange, symbol, row?.currency);
            return [{ symbol, name, exchange, assetClass: facts.assetClass,
              ...(facts.base && { pairBase: facts.base }), ...(facts.quote && { pairQuote: facts.quote }) }];
          });
        };
        if (!lookup.ticker) return search('name', term);
        const result = await search('symbol', term);
        // A guessed ticker ("gold") also searches names (GCUSD "Gold Futures"), one more call: both lists, symbols first.
        if (lookup.guessed && !lookup.exchange) {
          const named = await search('name', lookup.query);
          return [...result, ...named.filter(row => !result.some(item => item.symbol === row.symbol))];
        }
        return lookup.exchange || /^[0-9]/.test(term) || rankedMarketMatches(lookup, result).length
          ? result : search('name', term);
      });
    },
    company(symbol: string, key: string, options?: FmpReadOptions) {
      return enqueue(generation => readCompany(symbol, key, generation, options));
    },
    detail(symbol: string, key: string, options?: FmpReadOptions) {
      return enqueue(generation => readDetail(symbol, key, generation, options));
    },
    intraday(symbol: string, key: string, options?: FmpReadOptions) {
      return enqueue(generation => readIntraday(symbol, key, generation, options));
    },
    daily(symbol: string, key: string, options?: FmpReadOptions) {
      return enqueue(generation => readDaily(symbol, key, generation, options));
    },
    clear() {
      revision++;
      batchQuoteBlocked = false;
      paidPlan = false;
      quoteCache.clear();
      profileCache.clear();
      endpointCache.clear();
      intradayCache.clear();
      intradayPlanBlocked.clear();
      dailyCache.clear();
      cache?.clearPrefix('fmp:');
      cache?.clearProviderViews(FMP);
      // Keep daily call count and cooldown across key changes, matching Twelve Data.
    },
  };
}
