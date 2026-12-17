// Markets: the 'bloomberg' provider (docs/markets.md; bridge/markets.mjs has the provider interface).
//
// The Bloomberg Terminal on the bridge PC serves its Desktop API on localhost:8194 (bbcomm). Node has no blpapi, so a
// small Python worker (bridge/markets-bloomberg.py) holds one blpapi session and runs reference-data requests (BDP,
// BDS, BDH) and intraday bars for the bridge, as the Chat voice worker does for speech (bridge/chat-voice.mjs): JSON lines over stdin/stdout,
// one request at a time, stopped after a few idle minutes.
//
// Before the worker is used, a TCP probe of the port answers in about a millisecond whether anything listens: with
// the Terminal closed it is refused, and the glasses say 'Bloomberg Terminal not running' at once instead of after
// blpapi's own connect attempts (measured 2026-12-10: three attempts, about 40 s in all).
//
// Python: config.local.json markets.bloomberg.python, else the first `python` / `python3` on PATH whose
// `import blpapi` works (checked once, again after a failure at most every 5 minutes).
//
// Field units (docs/markets.md 'Fields'): BEST_EPS, BEST_SALES and BEST_EBITDA come back in the fundamentals
// currency (EQY_FUND_CRNCY), which is not always the pricing currency. detail() reads the quote's CRNCY, then sets
// EQY_FUND_CRNCY on the 1FY and 2FY requests so those figures are converted into the quote's currency. A minor-unit
// quote keeps Bloomberg's spelling (GBp, ZAr, ILs): upper-casing it to the major currency would leave the price in
// minor units, and price / EPS would miss BEST_PE_RATIO. BEST_SALES and BEST_EBITDA are millions of that currency;
// this provider multiplies them to currency units, so every amount in the shapes is in plain currency units.
import { spawn as nodeSpawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { CACHE_HISTORY_YEARS, historyCutoff } from './markets-watchlist-cache.mjs';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { delimiter, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./markets-bloomberg.py', import.meta.url));

export class MarketsError extends Error {
  constructor(code, status = 500) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// Why the Terminal is not usable, as the glasses and the phone name it (app/src/markets.ts marketsErrorText).
// 503: the provider is not ready now (the Terminal, its login, Python); 504: it did not answer in time.
const WORKER_ERRORS = {
  'terminal-offline': 503, 'not-logged-in': 503, 'not-entitled': 403, 'no-python': 503, 'no-blpapi': 503,
  timeout: 504, 'bad-request': 400, failed: 502,
};
const asError = (code, fallback = 'failed') => new MarketsError(code in WORKER_ERRORS ? code : fallback,
  WORKER_ERRORS[code in WORKER_ERRORS ? code : fallback]);

// The Bloomberg yellow keys a watchlist entry may end with; an entry without one is an equity ('IBM US' -> 'IBM US
// Equity'). Written with Bloomberg's own capitals.
const YELLOW_KEYS = ['Equity', 'Index', 'Curncy', 'Comdty', 'Govt', 'Corp', 'Mtge', 'Muni', 'Pfd', 'M-Mkt'];
const YELLOW = new Map(YELLOW_KEYS.map(key => [key.toUpperCase(), key]));
// What a security string may hold (the worker checks the same set): letters, digits, space and . / = : + & ' -.
// '/isin/US0000000000' and '/ticker/...' forms pass too.
const SECURITY_CHARS = /^[A-Za-z0-9 ./=:+&'-]+$/;
export const MAX_SECURITY_LENGTH = 48;

// A watchlist entry as Bloomberg's security string, or null when it cannot be one: spaces collapsed, the ticker part
// in capitals, the yellow key in Bloomberg's form ('ibm us' -> 'IBM US Equity', 'spx index' -> 'SPX Index').
// '/isin/...' style identifiers keep their case after the prefix.
export function bloombergSecurity(input) {
  if (typeof input !== 'string') return null;
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text || text.length > MAX_SECURITY_LENGTH || !SECURITY_CHARS.test(text)) return null;
  if (text.startsWith('/')) return /^\/[a-z]+\/[A-Za-z0-9.-]+( [A-Za-z-]+)?$/i.test(text) ? text : null;
  const parts = text.split(' ');
  const last = YELLOW.get(parts[parts.length - 1].toUpperCase());
  const ticker = (last ? parts.slice(0, -1) : parts).join(' ').toUpperCase();
  if (!ticker || !/^[A-Z0-9]/.test(ticker)) return null;
  const security = `${ticker} ${last ?? 'Equity'}`;
  return security.length <= MAX_SECURITY_LENGTH ? security : null;
}

// The yellow keys a lookup row may carry besides Equity (the worker searches every asset class since 2026-12-15) and
// the ticker each must have: one or two parts, as instrumentListRequest answers them ('XBTUSD Curncy', 'SPX Index',
// 'CT10 Govt', 'GCA Comdty').
const LOOKUP_OTHER = /^[A-Za-z0-9][A-Za-z0-9./-]*(?: [A-Za-z0-9][A-Za-z0-9./-]*)? (?:Index|Curncy|Comdty|Govt|Corp|Mtge|Muni|Pfd|M-Mkt)$/i;

export function bloombergStockListing(row) {
  // Instruments returns parse keys such as AVAV US<equity>; the worker turns them into AVAV US Equity (an older worker
  // passes the parse key through). Option contracts also carry the equity tag and fail the two-part form.
  const raw = typeof row?.symbol === 'string' ? row.symbol.trim().replace(/\s*<equity>$/i, ' Equity') : '';
  if (!(/^[A-Za-z0-9][A-Za-z0-9./-]* [A-Za-z0-9]{2} Equity$/i.test(raw) || LOOKUP_OTHER.test(raw)) || typeof row?.name !== 'string') return;
  const symbol = bloombergSecurity(raw);
  if (!symbol) return;
  // The worker's description of the row (markets-bloomberg.py LOOKUP_FIELDS). Each field is optional and passed on
  // only in its expected shape, so a stray value cannot reach the glasses or the ranking.
  const listing = { symbol, name: row.name.slice(0, 96) };
  const label = value => typeof value === 'string' && /^[A-Za-z0-9 .&/()-]{1,40}$/.test(value) ? value : undefined;
  const type = label(row.type), group = label(row.group);
  const company = typeof row.company === 'string' && /^\d{1,12}$/.test(row.company) ? row.company : undefined;
  const primary = typeof row.primary === 'string' && /^[A-Za-z0-9./*-]{1,20} [A-Za-z0-9]{2}$/.test(row.primary)
    ? bloombergSecurity(row.primary + ' Equity') : undefined;
  const composite = typeof row.composite === 'string' && /^[A-Za-z0-9]{2}$/.test(row.composite) ? row.composite.toUpperCase() : undefined;
  // CRNCY and BASE_CRNCY: the two sides of a pair (app/src/markets-asset-class.ts bloombergClass).
  const currencyCode = value => typeof value === 'string' && /^[A-Za-z0-9]{2,6}$/.test(value) ? value.toUpperCase() : undefined;
  const currency = currencyCode(row.currency), base = currencyCode(row.base);
  return { ...listing, ...(type && { type }), ...(group && { group }), ...(company && { company }),
    ...(primary && { primary }), ...(composite && { composite }), ...(currency && { currency }), ...(base && { base }) };
}

// Rows the lookup route passes on: the worker asks Bloomberg for 100 (markets-bloomberg.py LOOKUP_RESULTS) and adds
// up to 10 primary listings.
export const BLOOMBERG_LOOKUP_ROWS = 110;

// The fields of a watchlist row (one BDP for the whole list). Checked against the live Terminal with a field search
// (FieldInfoRequest) on the date in docs/markets.md; the time of the last trade comes from LAST_UPDATE_DT + TIME,
// both in UTC through useUTCTime.
export const QUOTE_FIELDS = ['NAME', 'LONG_COMP_NAME', 'PX_LAST', 'CHG_NET_1D', 'CHG_PCT_1D', 'CRNCY', 'LAST_UPDATE_DT', 'TIME', 'CUR_MKT_CAP'];
// Consensus (BEst) for one fiscal year: the request's BEST_FPERIOD_OVERRIDE picks the year ('1FY' the current fiscal
// year, '2FY' the next). Without the override BEST_* fields answer the next fiscal QUARTER, so it is always sent.
// BEST_FISCAL_PERIOD_DT names the period Bloomberg used ('12/26 Y'), so the page can say which year it shows.
export const YEAR_FIELDS = ['BEST_EPS', 'BEST_SALES', 'BEST_EBITDA', 'BEST_PE_RATIO', 'BEST_EV_TO_BEST_EBITDA', 'BEST_FISCAL_PERIOD_DT'];
// Not tied to a fiscal year: 12-month target, analyst counts, the average rating (EQY_REC_CONS, 1 sell .. 5 buy) and
// the next expected report date.
export const DETAIL_FIELDS = ['BEST_TARGET_PRICE', 'TOT_BUY_REC', 'TOT_HOLD_REC', 'TOT_SELL_REC', 'EQY_REC_CONS', 'EXPECTED_REPORT_DT'];
export const FISCAL_YEARS = ['1FY', '2FY'];
export const COMPANY_HEADER_FIELDS = ['NAME', 'EXPECTED_REPORT_DT', 'EQY_FISCAL_YR_END', 'EQY_FUND_CRNCY',
  'LATEST_PERIOD_END_DT_FULL_RECORD', 'BS_SH_OUT', 'NET_DEBT'];
export const COMPANY_HISTORY_FIELDS = ['SALES_REV_TURN', 'EBIT', 'EARN_FOR_COMMON', 'IS_SH_FOR_DILUTED_EPS', 'IS_DILUTED_EPS'];
export const COMPANY_ACTUAL_EPS = 'IS_COMP_EPS_ADJUSTED';
export const COMPANY_FORWARD_FIELDS = ['BEST_EPS', 'BEST_EPS_NUMEST'];
export const COMPANY_ESTIMATE_FIELDS = ['BEST_EPS', 'BEST_SALES', 'BEST_EBIT', 'BEST_EPS_NUMEST', 'BEST_FISCAL_PERIOD_DT'];
export const COMPANY_SEGMENT_FIELDS = ['PG_REVENUE', 'PG_OPERATING_INCOME'];
export const COMPANY_ANALYST_FIELDS = ['TOT_BUY_REC', 'TOT_HOLD_REC', 'TOT_SELL_REC', 'TOT_ANALYST_REC', 'EQY_REC_CONS',
  'BEST_ANALYST_RATING', 'BEST_TARGET_PRICE', 'BEST_TARGET_MEDIAN', 'BEST_TARGET_HI', 'BEST_TARGET_LO'];
export const COMPANY_ANALYST_BULK_FIELD = 'BEST_ANALYST_RECS_BULK';
export const COMPANY_ANR_HISTORY_FIELDS = ['TOT_BUY_REC', 'TOT_HOLD_REC', 'TOT_SELL_REC', 'TOT_ANALYST_REC',
  'BEST_TARGET_PRICE', 'PX_LAST', 'EQY_REC_CONS'];
export const MAX_BROKERS = 40;
export const MAX_ANR_WEEKLY = 130;
export const MAX_ANR_MONTHLY = 72;
// BEST_SALES and BEST_EBITDA are in millions; the shapes carry plain currency units.
const MILLIONS = 1e6;

const num = value => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const text = value => typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : undefined;
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)) ? value.slice(0, 10) : undefined;
const clock = value => typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value) ? value.length === 5 ? `${value}:00` : value : undefined;
const count = value => Number.isInteger(value) && value >= 0 ? value : num(value) !== undefined && value >= 0 ? Math.round(value) : undefined;

function fiscalMonth(value) {
  const match = typeof value === 'string' && /^(\d{1,2})\/\d{4}$/.exec(value.trim());
  const month = match ? Number(match[1]) : undefined;
  return month >= 1 && month <= 12 ? month : undefined;
}

function monthIndex(date) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}

function historyRows(rows, end) {
  return Array.isArray(rows) ? rows.filter(row => day(row.date) && row.date <= end).sort((a, b) => a.date.localeCompare(b.date)) : [];
}

export function fiscalHistoryRequest(period, end, currency) {
  const years = period === 'YEARLY' ? 7 : 4;
  return { period, start: `${Number(end.slice(0, 4)) - years}0101`, end: end.replaceAll('-', ''), currency,
    overrides: { FILING_STATUS: 'MR', ...(currency && { EQY_FUND_CRNCY: currency }) } };
}

export function derivedDilutedEps(row) {
  const earnings = num(row?.EARN_FOR_COMMON);
  const shares = num(row?.IS_SH_FOR_DILUTED_EPS);
  return earnings !== undefined && shares > 0 ? earnings / shares : undefined;
}

// BDS Period 1 is the latest annual period. The first hierarchy level contains the reported
// segments, with deeper levels breaking down their components. Stacking both double-counts them.
function segmentSeries(rows, lastFiscalYear) {
  if (!Array.isArray(rows)) return undefined;
  const periods = Array.from({ length: 5 }, (_, i) => `FY${lastFiscalYear - 4 + i}`);
  const series = rows.filter(row => row['Product Geographic Hierarchy Level'] === 1 &&
      typeof row['Metric Name'] === 'string' && row['Metric Name'].trim())
    .map(row => ({ name: row['Metric Name'], values: periods.map((_, i) => num(row[`Period ${5 - i} Value`]) ?? null) }))
    .filter(row => row.values.some(value => value !== null));
  return series.length ? { periods, series } : undefined;
}

function companyQuarter(label, expectedMonth, row, consensus) {
  const comparable = num(row?.[COMPANY_ACTUAL_EPS]);
  const actual = comparable ?? num(row?.IS_DILUTED_EPS);
  // Reject a response to an explicit override that resolves to a different reporting period.
  const match = typeof consensus?.BEST_FISCAL_PERIOD_DT === 'string' && /^(\d{1,2})\/(\d{2}) Q([1-4])$/.exec(consensus.BEST_FISCAL_PERIOD_DT.trim());
  const estimate = match && match[3] === label.at(-1) && Math.abs((2000 + Number(match[2])) * 12 + Number(match[1]) - 1 - expectedMonth) <= 1
    ? num(consensus.BEST_EPS) : undefined;
  return { label, estimate, actual, basis: comparable !== undefined ? 'adjusted' : actual !== undefined ? 'gaap' : undefined,
    surprise: comparable !== undefined && estimate !== undefined ? comparable - estimate : undefined };
}

function sumQuarters(rows, read) {
  const values = rows.map(read);
  return values.length === 4 && values.every(value => value !== undefined) ? values.reduce((sum, value) => sum + value, 0) : undefined;
}

// Calendar year that a fiscal year ending in 'YYYY-MM' mostly covers:
// FY ending Jun-Dec of year Y covers CY Y; FY ending Jan-May of year Y covers CY (Y-1).
export function fiscalCoveredCalendarYear(period) {
  const match = typeof period === 'string' ? /^(\d{4})-(\d{2})$/.exec(period) : null;
  if (!match) return undefined;
  const year = Number(match[1]), month = Number(match[2]);
  if (month < 1 || month > 12) return undefined;
  return month >= 6 ? year : year - 1;
}

// Overlap in UTC milliseconds between a 12-month fiscal year ending in 'YYYY-MM' and the next 12 months from nowMs.
export function fiscalNtmOverlapMs(period, nowMs) {
  const match = typeof period === 'string' ? /^(\d{4})-(\d{2})$/.exec(period) : null;
  if (!match) return 0;
  const year = Number(match[1]), month = Number(match[2]);
  if (month < 1 || month > 12) return 0;
  const fyStart = Date.UTC(year - 1, month, 1);
  const fyEnd = Date.UTC(year, month, 1);
  const d = new Date(nowMs);
  const ntmStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const ntmEnd = Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate());
  return Math.max(0, Math.min(fyEnd, ntmEnd) - Math.max(fyStart, ntmStart));
}

// Fill missing NTM and CY analyst counts on forward rows from 1FY..6FY BEST_EPS_NUMEST rows ({ period, analysts }).
export function mapFiscalAnalystCounts(forward, fiscalRows, nowMs) {
  if (!Array.isArray(forward) || !Array.isArray(fiscalRows) || !fiscalRows.length) return forward;
  const byCy = new Map();
  let bestNtmOverlap = 0;
  let ntmAnalysts;
  for (const entry of fiscalRows) {
    if (!entry || typeof entry.period !== 'string' || entry.analysts === undefined) continue;
    const cy = fiscalCoveredCalendarYear(entry.period);
    if (cy !== undefined && !byCy.has(cy)) byCy.set(cy, entry.analysts);
    const overlap = fiscalNtmOverlapMs(entry.period, nowMs);
    if (overlap > bestNtmOverlap) {
      bestNtmOverlap = overlap;
      ntmAnalysts = entry.analysts;
    }
  }
  return forward.map(row => {
    if (row.analysts !== undefined) return row;
    if (row.label === 'NTM') return ntmAnalysts !== undefined ? { ...row, analysts: ntmAnalysts } : row;
    const match = /^CY(\d{4})$/.exec(row.label ?? '');
    if (match) {
      const mapped = byCy.get(Number(match[1]));
      if (mapped !== undefined) return { ...row, analysts: mapped };
    }
    return row;
  });
}

// Classify a broker's Recommendation word (and optional 1..5 Rating score) into 'buy' | 'hold' | 'sell'.
export function mapBloombergRatingBucket(recommendation, rating) {
  if (typeof recommendation === 'string') {
    const s = recommendation.trim().toLowerCase().replace(/\s+/g, ' ');
    if (s) {
      if (/\b(?:strong\s*sell|underperform\w*|underweight|reduce|sell|negative|avoid|bearish|unattractive|trim|cautious|below\s+average)\b/.test(s)) return 'sell';
      if (/\b(?:strong\s*buy|outperform\w*|overweight|accumulate|add|buy|positive|top\s*pick|conviction|attractive|bullish|above\s+average)\b/.test(s)) return 'buy';
      if (/\b(?:hold|neutral|equal[-\s]?weight|market\s*perform|sector\s*perform|peer\s*perform|in[-\s]?line|sector\s*weight|market\s*weight|perform|mixed|average|fair\s*value)\b/.test(s)) return 'hold';
    }
  }
  const score = typeof rating === 'number' ? rating : typeof rating === 'string' && rating.trim() ? Number(rating) : NaN;
  if (Number.isFinite(score) && score >= 1 && score <= 5) {
    if (score >= 3.5) return 'buy';
    if (score <= 2.5) return 'sell';
    return 'hold';
  }
  return undefined;
}

export function parseAnalystSummary(row, price) {
  if (!row || typeof row !== 'object') return undefined;
  const buy = count(row.TOT_BUY_REC);
  const hold = count(row.TOT_HOLD_REC);
  const sell = count(row.TOT_SELL_REC);
  const sum = (buy ?? 0) + (hold ?? 0) + (sell ?? 0);
  const hasCounts = buy !== undefined || hold !== undefined || sell !== undefined;
  const total = count(row.TOT_ANALYST_REC) ?? (hasCounts && sum > 0 ? sum : undefined);
  const rawCons = num(row.EQY_REC_CONS) ?? num(row.BEST_ANALYST_RATING);
  const consensus = rawCons !== undefined && rawCons >= 1 && rawCons <= 5 ? rawCons : undefined;
  const pos = value => { const n = num(value); return n !== undefined && n > 0 ? n : undefined; };
  const targetMean = pos(row.BEST_TARGET_PRICE);
  const targetMedian = pos(row.BEST_TARGET_MEDIAN);
  const targetHigh = pos(row.BEST_TARGET_HI);
  const targetLow = pos(row.BEST_TARGET_LO);
  const ref = targetMean ?? targetMedian;
  const upsidePct = num(price) !== undefined && price > 0 && ref !== undefined ? ((ref - price) / price) * 100 : undefined;
  const summary = {
    ...(buy !== undefined && { buy }),
    ...(hold !== undefined && { hold }),
    ...(sell !== undefined && { sell }),
    ...(total !== undefined && { total }),
    ...(consensus !== undefined && { consensus }),
    ...(targetMean !== undefined && { targetMean }),
    ...(targetMedian !== undefined && { targetMedian }),
    ...(targetHigh !== undefined && { targetHigh }),
    ...(targetLow !== undefined && { targetLow }),
    ...(upsidePct !== undefined && { upsidePct }),
  };
  return Object.keys(summary).length ? summary : undefined;
}

export function anrHistoryRequest(period, endDate, currency) {
  const endMs = Date.parse(`${endDate}T12:00:00Z`);
  const lookbackDays = period === 'MONTHLY' ? 5 * 365 + 45 : 2 * 365 + 21;
  const startDate = new Date(endMs - lookbackDays * 86_400_000).toISOString().slice(0, 10);
  return {
    period, adjustment: 'ACTUAL', start: startDate.replaceAll('-', ''), end: endDate.replaceAll('-', ''),
    ...(currency && { currency }),
  };
}

export function parseAnrHistory(rows, max = MAX_ANR_WEEKLY) {
  if (!Array.isArray(rows) || !rows.length) return undefined;
  const byDate = new Map();
  const pos = value => { const n = num(value); return n !== undefined && n > 0 ? n : undefined; };
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const date = day(row.date);
    if (!date) continue;
    const buy = count(row.TOT_BUY_REC);
    const hold = count(row.TOT_HOLD_REC);
    const sell = count(row.TOT_SELL_REC);
    const sum = (buy ?? 0) + (hold ?? 0) + (sell ?? 0);
    const hasCounts = buy !== undefined || hold !== undefined || sell !== undefined;
    const total = count(row.TOT_ANALYST_REC) ?? (hasCounts && sum > 0 ? sum : undefined);
    const rawCons = num(row.EQY_REC_CONS);
    const consensus = rawCons !== undefined && rawCons >= 1 && rawCons <= 5 ? rawCons : undefined;
    const target = pos(row.BEST_TARGET_PRICE);
    const price = pos(row.PX_LAST);
    const pt = {
      date,
      ...(buy !== undefined && { buy }),
      ...(hold !== undefined && { hold }),
      ...(sell !== undefined && { sell }),
      ...(total !== undefined && { total }),
      ...(consensus !== undefined && { consensus }),
      ...(target !== undefined && { target }),
      ...(price !== undefined && { price }),
    };
    if (Object.keys(pt).length > 1) byDate.set(date, pt);
  }
  const ordered = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-max);
  return ordered.length ? ordered : undefined;
}

function historyPointDaysBack(points, daysBack, toleranceDays, pred) {
  if (!Array.isArray(points) || !points.length) return undefined;
  const latestMs = Date.parse(`${points.at(-1).date}T12:00:00Z`);
  if (!Number.isFinite(latestMs)) return undefined;
  const targetMs = latestMs - daysBack * 86_400_000;
  let best, bestDist = Infinity;
  for (const pt of points) {
    if (!pred(pt)) continue;
    const dist = Math.abs(Date.parse(`${pt.date}T12:00:00Z`) - targetMs);
    if (dist <= toleranceDays * 86_400_000 && dist < bestDist) {
      bestDist = dist;
      best = pt;
    }
  }
  return best;
}

// ---- Cached company series (bridge/markets-watchlist-cache.mjs; docs/markets.md 'Markets cache') ----
// Each series names the fields it was read with. A code change that asks Bloomberg for other fields changes the
// version, so that series alone is read again once; a bridge release on its own keeps every cached series.
const seriesVersion = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 12);
export const CACHE_FIELDS = Object.freeze({
  header: seriesVersion('header', COMPANY_HEADER_FIELDS, 'Q'),
  events: seriesVersion('events', 1),
  years: seriesVersion('years', COMPANY_HISTORY_FIELDS, 'MR'),
  quarters: seriesVersion('quarters', COMPANY_HISTORY_FIELDS, COMPANY_ACTUAL_EPS, 'MR'),
  forward: seriesVersion('forward', COMPANY_FORWARD_FIELDS),
  fiscal: seriesVersion('fiscal', COMPANY_ESTIMATE_FIELDS),
  'quarter-consensus': seriesVersion('quarter-consensus', ['BEST_EPS', 'BEST_FISCAL_PERIOD_DT']),
  segments: seriesVersion('segments', COMPANY_SEGMENT_FIELDS, 'P'),
  analyst: seriesVersion('analyst', COMPANY_ANALYST_FIELDS),
  brokers: seriesVersion('brokers', COMPANY_ANALYST_BULK_FIELD, MAX_BROKERS),
  'anr-weekly': seriesVersion('anr-weekly', COMPANY_ANR_HISTORY_FIELDS, 'ACTUAL'),
  'anr-monthly': seriesVersion('anr-monthly', COMPANY_ANR_HISTORY_FIELDS, 'ACTUAL'),
  'anr-tail': seriesVersion('anr-tail', COMPANY_ANR_HISTORY_FIELDS, 'DAILY'),
});
// Forward consensus, the analyst summary and today's ANR point are read again after this long.
export const CACHE_VOLATILE_TTL_MS = 12 * 60 * 60_000;
// After an earnings date, blocks read before it or within this window are read once more when it ends.
export const EARNINGS_SETTLE_MS = 36 * 60 * 60_000;
// Today's ANR point comes from the last ANR_TAIL_DAYS of daily values (a holiday week still has one).
export const ANR_TAIL_DAYS = 10;

// The newest grid anchor after `last` that is not after `today`: last + 7k days (WEEKLY) or last + k months
// (MONTHLY, the day clamped to the month's length), or null when no anchor has passed yet.
export function lastAnchor(last, today, period) {
  const lastMs = Date.parse(`${last}T00:00:00Z`), todayMs = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(lastMs) || !Number.isFinite(todayMs) || todayMs <= lastMs) return null;
  if (period === 'WEEKLY') {
    const weeks = Math.floor((todayMs - lastMs) / (7 * 86_400_000));
    return weeks >= 1 ? new Date(lastMs + weeks * 7 * 86_400_000).toISOString().slice(0, 10) : null;
  }
  const base = new Date(lastMs);
  let found = null;
  for (let months = 1; months <= 120; months++) {
    const year = base.getUTCFullYear(), month = base.getUTCMonth() + months;
    const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const candidate = Date.UTC(year, month, Math.min(base.getUTCDate(), length));
    if (candidate > todayMs) break;
    found = new Date(candidate).toISOString().slice(0, 10);
  }
  return found;
}

// The latest value of each field across dated rows (a field can be blank on the last day): { date, ...fields }.
export function latestValues(rows) {
  if (!Array.isArray(rows)) return null;
  const sorted = rows.filter(row => row && typeof row === 'object' && day(row.date)).sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return null;
  const out = { date: sorted.at(-1).date };
  for (const row of sorted) {
    for (const [field, value] of Object.entries(row)) if (field !== 'date' && value !== null && value !== undefined) out[field] = value;
  }
  return out;
}

export function parseAnalystBrokers(rows, max = MAX_BROKERS) {
  if (!Array.isArray(rows) || !rows.length) return undefined;
  const parsed = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const firm = text(row['Firm Name'])?.slice(0, 80);
    if (!firm) continue;
    const analyst = text(row.Analyst)?.slice(0, 80);
    const rating = text(row.Recommendation)?.slice(0, 40);
    const rawScore = typeof row.Rating === 'number' ? row.Rating : typeof row.Rating === 'string' && row.Rating.trim() ? Number(row.Rating) : NaN;
    const score = Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 5 ? rawScore : undefined;
    const bucket = mapBloombergRatingBucket(rating, score);
    const rawTarget = num(row['Target Price']);
    const target = rawTarget !== undefined && rawTarget > 0 ? rawTarget : undefined;
    const date = day(row.Date);
    const action = text(row['Action Code'])?.slice(0, 32);
    parsed.push({
      firm,
      ...(analyst && { analyst }),
      ...(bucket && { bucket }),
      ...(rating && { rating }),
      ...(score !== undefined && { score }),
      ...(target !== undefined && { target }),
      ...(date && { date }),
      ...(action && { action }),
    });
  }
  if (!parsed.length) return undefined;
  const ordered = parsed
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      if (a.item.date && b.item.date && a.item.date !== b.item.date) return b.item.date.localeCompare(a.item.date);
      if (a.item.date && !b.item.date) return -1;
      if (!a.item.date && b.item.date) return 1;
      return a.idx - b.idx;
    })
    .map(entry => entry.item);
  const targetCount = ordered.filter(row => row.target !== undefined).length;
  return { brokers: ordered.slice(0, max), brokerCount: ordered.length, targetCount };
}

// Refresh the price-derived fields without forcing another fundamentals request. A known quote
// currency must match the company's currency before it can be used for valuation or multiples.
export function priceCompany(company, quote) {
  const price = company.currency && !quote?.error && estimateCurrency(quote?.currency) === company.currency ? num(quote?.last) : undefined;
  const { sharesM, netDebtM } = company.valuation ?? {};
  const marketCapM = price !== undefined && sharesM !== undefined ? price * sharesM : undefined;
  const tevM = marketCapM !== undefined && netDebtM !== undefined ? marketCapM + netDebtM : undefined;
  let analysts = company.analysts;
  if (analysts?.summary) {
    const ref = num(analysts.summary.targetMean) ?? num(analysts.summary.targetMedian);
    const upsidePct = price !== undefined && price > 0 && ref !== undefined ? ((ref - price) / price) * 100 : undefined;
    const p52 = num(analysts.summary.price52w);
    const ltmReturnPct = price !== undefined && price > 0 && p52 !== undefined && p52 > 0 ? ((price - p52) / p52) * 100 : undefined;
    const summary = { ...analysts.summary };
    if (upsidePct !== undefined) summary.upsidePct = upsidePct;
    else delete summary.upsidePct;
    if (ltmReturnPct !== undefined) summary.ltmReturnPct = ltmReturnPct;
    else if (p52 !== undefined) delete summary.ltmReturnPct;
    analysts = { ...analysts, summary };
  }
  return { ...company, valuation: { price, sharesM, marketCapM, netDebtM, tevM },
    ...(company.forward && { forward: company.forward.map(row => ({ ...row, pe: price !== undefined && row.eps > 0 ? price / row.eps : undefined })) }),
    ...(analysts && { analysts }) };
}

// The last trade: 'YYYY-MM-DDTHH:MM:SSZ' when Bloomberg gave the date and the time in UTC, the date alone otherwise.
export function tradeTime(row, utc) {
  const date = day(row.LAST_UPDATE_DT);
  const time = clock(row.TIME);
  if (!date) return undefined;
  return time && utc ? `${date}T${time}Z` : date;
}

// '12/26 Y' -> '2026-12' (the fiscal year's last month). Anything else (an 'Incorrect Override Value' answer, a
// quarter) is not a fiscal year: undefined, and the page says FY1 / FY2 only.
export function fiscalPeriod(value) {
  const match = typeof value === 'string' ? /^(\d{1,2})\/(\d{2}) Y$/.exec(value.trim()) : null;
  if (!match) return undefined;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return undefined;
  return `20${match[2]}-${String(month).padStart(2, '0')}`;
}

// The currency a BEst request should be converted into, or undefined when CRNCY cannot be one.
// Three letters. Already-upper codes are sent in upper case (HKD, USD). A minor-unit quote is the exception:
// Bloomberg spells the last letter in lower case (GBp pence, ZAr cents, ILs agorot) and that is a different
// currency from the major code. Sending GBP for a GBp price puts EPS in pounds while the price stays in pence,
// so price / EPS is 100 times BEST_PE_RATIO. Checked 2026-12-10 (read only, codes and yes/no): the quote's own
// code matched the P/E for VOD, HSBA, SHEL and BARC LN Equity (GBp), NPN SJ Equity (ZAr), TEVA and LUMI IT
// Equity (ILs); the major code matched only after scaling EPS by 100. The label uses this same code.
export function estimateCurrency(value) {
  if (typeof value !== 'string') return undefined;
  const code = value.trim();
  if (/^[A-Z]{2}[a-z]$/.test(code)) return code;
  if (/^[A-Za-z]{3}$/.test(code)) return code.toUpperCase();
  return undefined;
}

// One BDP row as the provider-neutral quote (docs/markets.md 'Quote').
export function toQuote(symbol, row, utc, asOf) {
  if (!row || typeof row !== 'object') return { symbol, error: 'no data', asOf };
  if (row._error) return { symbol, error: 'unknown symbol', asOf };
  const quote = {
    symbol,
    name: text(row.LONG_COMP_NAME) ?? text(row.NAME),
    last: num(row.PX_LAST), change: num(row.CHG_NET_1D), changePct: num(row.CHG_PCT_1D),
    currency: text(row.CRNCY)?.slice(0, 8), time: tradeTime(row, utc), marketCap: num(row.CUR_MKT_CAP), asOf,
  };
  if (quote.last === undefined) quote.error = 'no price';
  return Object.fromEntries(Object.entries(quote).filter(([, value]) => value !== undefined));
}

function toYear(label, row) {
  const year = {
    label, period: fiscalPeriod(row?.BEST_FISCAL_PERIOD_DT),
    eps: num(row?.BEST_EPS), revenue: num(row?.BEST_SALES) === undefined ? undefined : row.BEST_SALES * MILLIONS,
    ebitda: num(row?.BEST_EBITDA) === undefined ? undefined : row.BEST_EBITDA * MILLIONS,
    pe: num(row?.BEST_PE_RATIO), evEbitda: num(row?.BEST_EV_TO_BEST_EBITDA),
  };
  return Object.fromEntries(Object.entries(year).filter(([, value]) => value !== undefined));
}

// The detail answer's estimates block from the two BDP rows (1FY with the detail fields, 2FY).
// `currency` is the quote's CRNCY when those rows were requested with that EQY_FUND_CRNCY override (so BEST_EPS,
// BEST_SALES and BEST_EBITDA are in the quote's currency), or the answer's own EQY_FUND_CRNCY when the quote had
// no three-letter currency. It is never assumed from the price currency in that second case (docs/markets.md 'Currency').
export function toEstimates(first, second, currency) {
  const ratings = { buy: count(first?.TOT_BUY_REC), hold: count(first?.TOT_HOLD_REC), sell: count(first?.TOT_SELL_REC),
    average: num(first?.EQY_REC_CONS) };
  const kept = Object.fromEntries(Object.entries(ratings).filter(([, value]) => value !== undefined));
  const estimates = {
    currency, years: [toYear('FY1', first), toYear('FY2', second)],
    targetPrice: num(first?.BEST_TARGET_PRICE), ratings: Object.keys(kept).length ? kept : undefined,
    nextEarnings: day(first?.EXPECTED_REPORT_DT),
  };
  return Object.fromEntries(Object.entries(estimates).filter(([, value]) => value !== undefined));
}

// Every python / python3 on PATH, in PATH order (Windows: also the .exe names). The Microsoft Store stub
// (WindowsApps\python.exe) is on many PATHs; it fails `import blpapi` and is skipped by the check below.
function pathPythons(env = process.env, exists = existsSync) {
  const names = process.platform === 'win32' ? ['python.exe', 'python3.exe'] : ['python3', 'python'];
  const found = [];
  for (const dir of (env.PATH || env.Path || '').split(delimiter)) {
    const clean = dir.replace(/^"|"$/g, '');
    if (!clean) continue;
    for (const name of names) {
      const file = join(clean, name);
      if (!found.includes(file) && exists(file)) found.push(file);
    }
  }
  return found;
}

// Does `python -I -c "import blpapi"` work? (15 s: a first import can be slow on a cold disk.)
function hasBlpapi(python, spawn = nodeSpawn) {
  return new Promise(resolve => {
    let child;
    try { child = spawn(python, ['-I', '-c', 'import blpapi'], { windowsHide: true, stdio: 'ignore', timeout: 15_000 }); }
    catch { resolve(false); return; }
    child.on('error', () => resolve(false));
    child.on('close', code => resolve(code === 0));
  });
}

// The TCP probe: does anything listen on host:port? Resolves true / false, never rejects.
export function portOpen(host, port, timeoutMs = 1000) {
  return new Promise(resolve => {
    const socket = createConnection({ host, port });
    const done = open => { socket.removeAllListeners(); socket.destroy(); resolve(open); };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

// The JSON-lines worker. One request at a time (the caller queues); a request past its deadline stops the worker
// (its session may be wedged) and the next request starts a new one.
function startWorker({ python, host, port, connectMs, spawn }) {
  const child = spawn(python, ['-I', '-u', SCRIPT, host, String(port), String(connectMs)],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = createInterface({ input: child.stdout });
  let pending = null, stopped = false, nextId = 1;
  let readyResolve;
  const ready = new Promise((resolve, reject) => { readyResolve = { resolve, reject }; });
  // A worker that stops before anyone awaits `ready` must not raise an unhandled rejection (Node exits on one).
  ready.catch(() => {});
  function stop() {
    if (stopped) return;
    stopped = true;
    lines.close();
    try { child.kill(); } catch { /* already gone */ }
    readyResolve.reject(asError('no-blpapi'));
    if (pending) { clearTimeout(pending.timer); pending.reject(asError('failed')); pending = null; }
  }
  child.on('error', stop);
  child.on('exit', stop);
  child.stdin.on('error', stop);
  lines.on('close', stop);
  lines.on('line', line => {
    let value;
    try { value = JSON.parse(line); } catch { stop(); return; }
    if ('ready' in value) {
      if (value.ready === true) readyResolve.resolve();
      else { readyResolve.reject(asError(value.error === 'no-blpapi' ? 'no-blpapi' : 'failed')); stop(); }
      return;
    }
    if (!pending || value.id !== pending.id) return;
    const { resolve, reject, timer } = pending;
    pending = null;
    clearTimeout(timer);
    if (value.ok === true) resolve(value);
    else reject(Object.assign(asError(String(value.error)), { detail: typeof value.message === 'string' ? value.message.slice(0, 160) : '' }));
  });
  return {
    get alive() { return !stopped; },
    ready,
    async request(body, timeoutMs) {
      await ready;
      if (stopped) throw asError('failed');
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const timer = setTimeout(() => { reject(asError('timeout')); pending = null; stop(); }, timeoutMs);
        pending = { id, resolve, reject, timer };
        child.stdin.write(JSON.stringify({ id, ...body }) + '\n');
      });
    },
    stop,
  };
}

export const BLOOMBERG_DELAY_NOTE = 'Bloomberg Terminal (Desktop API) on the PC: real-time or delayed by exchange, as the Terminal\'s exchange entitlements allow.';

// Intraday chart (docs/markets.md 'Intraday chart'). Five-minute bars, the last four days (96 hours), at most 120
// points of the latest exchange date. The bar request can try three event types, each with the worker's own 9 s
// deadline, so this one call waits longer than a quote.
export const INTRADAY_INTERVAL_MIN = 5;
export const INTRADAY_LOOKBACK_MS = 4 * 24 * 60 * 60 * 1000;
export const MAX_INTRADAY_POINTS = 120;
const INTRADAY_TIMEOUT_MS = 30_000;
const LIVE_BAR_MS = 30 * 60_000;
// Primary-exchange MIC (ID_MIC_PRIM_EXCH) to an IANA zone, so the session date follows daylight saving. An unmapped
// or empty MIC uses TIME_ZONE_NUM (hours from GMT, a fixed offset) and then UTC.
const MIC_ZONE = Object.assign(Object.create(null), {
  XNYS: 'America/New_York', XNAS: 'America/New_York', XASE: 'America/New_York', ARCX: 'America/New_York',
  BATS: 'America/New_York', XNMS: 'America/New_York', XNGS: 'America/New_York', XNIM: 'America/New_York',
  XCBO: 'America/Chicago', XCME: 'America/Chicago', XCBT: 'America/Chicago', XNYM: 'America/New_York', XCEC: 'America/New_York',
  XTSE: 'America/Toronto', XTSX: 'America/Toronto',
  XLON: 'Europe/London', XDUB: 'Europe/Dublin', XPAR: 'Europe/Paris', XAMS: 'Europe/Amsterdam', XBRU: 'Europe/Brussels',
  XLIS: 'Europe/Lisbon', XMAD: 'Europe/Madrid', XMIL: 'Europe/Rome', XETR: 'Europe/Berlin', XFRA: 'Europe/Berlin',
  XSWX: 'Europe/Zurich', XSTO: 'Europe/Stockholm', XHEL: 'Europe/Helsinki', XCSE: 'Europe/Copenhagen', XOSL: 'Europe/Oslo',
  XWBO: 'Europe/Vienna', XWAR: 'Europe/Warsaw', XPRA: 'Europe/Prague', XBUD: 'Europe/Budapest', XATH: 'Europe/Athens',
  XIST: 'Europe/Istanbul', XJSE: 'Africa/Johannesburg', XTAE: 'Asia/Jerusalem', XHKG: 'Asia/Hong_Kong',
  XSHG: 'Asia/Shanghai', XSHE: 'Asia/Shanghai', XTKS: 'Asia/Tokyo', XOSE: 'Asia/Tokyo', XSES: 'Asia/Singapore',
  XKRX: 'Asia/Seoul', XKOS: 'Asia/Seoul', XTAI: 'Asia/Taipei', XBOM: 'Asia/Kolkata', XNSE: 'Asia/Kolkata',
  XASX: 'Australia/Sydney', XNZE: 'Pacific/Auckland',
});

export function exchangeZone(mic, offsetHours) {
  const code = typeof mic === 'string' ? mic.trim().toUpperCase() : '';
  if (code in MIC_ZONE) return { source: 'mic', timeZone: MIC_ZONE[code] };
  if (typeof offsetHours === 'number' && Number.isFinite(offsetHours) && offsetHours >= -12 && offsetHours <= 14) {
    return { source: 'offset', offsetMinutes: Math.round(offsetHours * 60) };
  }
  return { source: 'utc' };
}

// The exchange-local calendar date of a UTC instant: YYYY-MM-DD.
export function exchangeDate(utcMs, zone) {
  if (zone?.timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date(utcMs));
    const value = type => parts.find(part => part.type === type)?.value ?? '';
    return `${value('year')}-${value('month')}-${value('day')}`;
  }
  return new Date(utcMs + (zone?.offsetMinutes || 0) * 60_000).toISOString().slice(0, 10);
}

// Evenly spaced, always keeping the first and the last. More than 120 bars cannot collide: the step is above one index.
export function thinPoints(points, max = MAX_INTRADAY_POINTS) {
  if (points.length <= max) return points.slice();
  const last = points.length - 1;
  const chosen = [];
  const seen = new Set();
  for (let i = 0; i < max; i++) {
    const index = i === max - 1 ? last : Math.round((i * last) / (max - 1));
    if (seen.has(index)) continue;
    seen.add(index);
    chosen.push(points[index]);
  }
  return chosen;
}

const barStamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) ? value : undefined;

// The latest exchange date's bars, plus the fields the chart needs. Null when nothing usable came back.
// previousFrom is PX_YEST_CLOSE when the session is today and that field is present (it is the close before today);
// otherwise the last bar of an earlier date in the window (PX_YEST_CLOSE would be this session's own close). The route
// does not send previousFrom, eventType, zone, tried or barCount.
export function buildIntradayView({
  symbol, bars, now, zone, previousCloseField, fallbackPreviousClose, currency, eventType, tried,
  source = 'Bloomberg', delayNote = BLOOMBERG_DELAY_NOTE, asOfOverride,
} = {}) {
  const where = zone && typeof zone === 'object' ? zone : { source: 'utc' };
  const parsed = [];
  for (const bar of Array.isArray(bars) ? bars : []) {
    const time = barStamp(bar?.time);
    const ms = time ? Date.parse(time) : NaN;
    const close = num(bar?.close);
    if (!Number.isFinite(ms) || close === undefined) continue;
    parsed.push({ ms, time, open: num(bar?.open), high: num(bar?.high), low: num(bar?.low), close });
  }
  const ordered = [...new Map(parsed.map(bar => [bar.ms, bar])).values()].sort((a, b) => a.ms - b.ms);
  if (!ordered.length) return null;
  const session = exchangeDate(ordered.at(-1).ms, where);
  const rows = ordered.filter(bar => exchangeDate(bar.ms, where) === session);
  if (!rows.length) return null;
  const today = exchangeDate(now, where);
  const latest = rows.at(-1);
  const live = session === today && latest.ms - now <= 60_000 && now - latest.ms <= LIVE_BAR_MS;
  const prior = ordered.findLast(bar => exchangeDate(bar.ms, where) < session);
  const field = num(previousCloseField);
  const savedPrev = num(fallbackPreviousClose);
  const previousFrom = session === today && field !== undefined ? 'PX_YEST_CLOSE'
    : prior ? 'prior-session'
    : savedPrev !== undefined ? 'saved' : undefined;
  const highs = rows.map(bar => bar.high).filter(value => value !== undefined);
  const lows = rows.map(bar => bar.low).filter(value => value !== undefined);
  const view = {
    symbol, source, asOf: typeof asOfOverride === 'string' && asOfOverride ? asOfOverride : new Date(now).toISOString(), delayNote,
    currency: text(currency)?.slice(0, 8), session, live, intervalMin: INTRADAY_INTERVAL_MIN,
    points: thinPoints(rows.map(bar => ({ t: bar.time, close: bar.close }))),
    previousClose: previousFrom === 'PX_YEST_CLOSE' ? field : previousFrom === 'prior-session' ? prior?.close : savedPrev,
    open: rows[0].open, high: highs.length ? Math.max(...highs) : undefined,
    low: lows.length ? Math.min(...lows) : undefined, last: latest.close,
    eventType: typeof eventType === 'string' ? eventType : undefined,
    zone: where.source, previousFrom, barCount: rows.length,
    tried: Array.isArray(tried) ? tried.filter(item => typeof item === 'string') : undefined,
    _zone: where,
    _bars: rows.map(({ time, open, high, low, close }) => Object.fromEntries(
      Object.entries({ time, open, high, low, close }).filter(([, v]) => v !== undefined),
    )),
  };
  return Object.fromEntries(Object.entries(view).filter(([, value]) => value !== undefined));
}

// createBloombergProvider(options): the provider object of bridge/markets.mjs. Options (config.local.json
// markets.bloomberg; tests pass fakes): python, host ('127.0.0.1'), port (8194), connectMs (3000), requestTimeoutMs
// (12000), idleMs (10 min), and for tests spawn, probe (port check), findPython, env, log.
export function createBloombergProvider({
  python = null, host = '127.0.0.1', port = 8194, connectMs = 3000, requestTimeoutMs = 12_000, idleMs = 10 * 60_000,
  spawn = nodeSpawn, probe = portOpen, findPython = null, env = process.env, exists = existsSync, log = () => {}, now = Date.now,
} = {}) {
  if (typeof host !== 'string' || !/^[A-Za-z0-9.:-]{1,64}$/.test(host)) host = '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) port = 8194;
  let worker = null, idle, queue = Promise.resolve(), closed = false;
  // The Python check: { python, at } once found; a miss is remembered for 5 minutes.
  let found = null, missedAt = -Infinity;
  async function locate() {
    if (found) return found;
    if (now() - missedAt < 5 * 60_000) return null;
    const configured = typeof python === 'string' && python.trim() ? python.trim() : null;
    const candidates = findPython ? await findPython() : configured ? (exists(configured) ? [configured] : []) : pathPythons(env, exists);
    for (const candidate of candidates) {
      if (await hasBlpapi(candidate, spawn)) { found = candidate; return found; }
    }
    missedAt = now();
    log(`[markets] no Python with blpapi (${configured ? 'configured path' : `${candidates.length} on PATH`})`);
    return null;
  }
  function stopWorker() { clearTimeout(idle); worker?.stop(); worker = null; }
  // One worker request, queued behind the last one. Checks the port first so a closed Terminal answers at once.
  function run(body, timeoutMs = requestTimeoutMs) {
    const work = queue.then(async () => {
      if (closed) throw asError('failed');
      const executable = await locate();
      if (!executable) throw asError('no-python');
      if (!await probe(host, port)) { stopWorker(); throw asError('terminal-offline'); }
      clearTimeout(idle);
      if (!worker?.alive) worker = startWorker({ python: executable, host, port, connectMs, spawn });
      try {
        return await worker.request(body, timeoutMs);
      } catch (error) {
        // no-blpapi: the found Python lost blpapi (or another took its place on PATH): look again next time.
        if (error?.code === 'no-blpapi') found = null;
        throw error;
      } finally {
        if (worker && !closed) { idle = setTimeout(stopWorker, idleMs); idle.unref?.(); }
      }
    });
    queue = work.catch(() => {});
    return work;
  }
  async function bdp(securities, fields, overrides) {
    const answer = await run({ op: 'bdp', securities, fields, ...(overrides && { overrides }) });
    return { data: answer.data && typeof answer.data === 'object' ? answer.data : {}, utc: answer.utc === true };
  }
  async function historical(securities, fields, options) {
    return (await run({ op: 'bdh', securities, fields, ...options })).data ?? {};
  }
  // company(symbol, quote, options): the company view. options.cache (bridge/markets-watchlist-cache.mjs security handle,
  // watchlist securities only) keeps each block between opens; options.force (the user's Refresh) reads every block again. Without a cache every block
  // is read, as before 2026-12-18. What is read again, and when (docs/markets.md 'Markets cache'):
  // - closed periods (fiscal years, reported quarters and their consensus, segments of a closed year, ANR weekly and
  //   monthly points before today): never, except the last two periods once after a new report or earnings date
  //   (restatements);
  // - forward consensus, open-quarter consensus, the analyst summary, the broker list, the header (shares, net debt,
  //   next earnings) and today's ANR point: after volatileTtlMs (12 h), and once after an earnings date;
  // - the price is the route's quote, never stored here.
  async function company(symbol, quote, options = {}) {
    const cache = options?.cache && typeof options.cache.read === 'function' ? options.cache : null;
    const force = options?.force === true;
    const volatileTtlMs = Number.isFinite(options?.volatileTtlMs) && options.volatileTtlMs > 0 ? options.volatileTtlMs : CACHE_VOLATILE_TTL_MS;
    // The cache's history window (markets.cacheYears, default 5): with a cache, dated rows before it are not kept or
    // shown, so the first view and every later one show the same years.
    const historyYears = !cache ? null
      : Number.isInteger(options?.historyYears) && options.historyYears > 0 ? options.historyYears : CACHE_HISTORY_YEARS;
    if (!quote) {
      const { data, utc } = await bdp([symbol], QUOTE_FIELDS);
      quote = toQuote(symbol, data[symbol], utc, nowIso());
    }
    if (quote.error === 'unknown symbol') throw new MarketsError('unknown symbol', 404);
    const at = now();
    const today = new Date(at).toISOString().slice(0, 10);
    const quoteCurrency = estimateCurrency(quote.currency);
    const currencyOverride = quoteCurrency ? { EQY_FUND_CRNCY: quoteCurrency } : {};
    const ref = async (fields, overrides = {}) => (await bdp([symbol], fields, { ...currencyOverride, ...overrides })).data[symbol];

    // ---- The cache: one series per block, each tagged with its field version and the currency it was read in ----
    const currencyKey = quoteCurrency ?? '';
    let oldestVolatile = at; // the view's asOf: the oldest still-changing block on it
    const stored = async name => {
      if (!cache || force) return null;
      const kept = await cache.read(name).catch(() => null);
      return kept && kept.meta?.version === CACHE_FIELDS[name] && kept.meta?.currency === currencyKey
        && Number.isFinite(kept.meta?.fetchedAt) && kept.meta.fetchedAt <= at ? kept : null;
    };
    const save = (name, data, meta = {}) => {
      if (cache) void cache.write(name, data, { ...meta, version: CACHE_FIELDS[name], currency: currencyKey, fetchedAt: at });
    };
    // Earnings: the latest expected report date already reached. The header moves on to the next date after a report,
    // so the passed one is kept in its own small series.
    const events = await stored('events');
    const previousHeader = await stored('header');
    let recentEarnings = [events?.data?.recentEarnings, day(previousHeader?.data?.EXPECTED_REPORT_DT)]
      .filter(date => typeof date === 'string' && date <= today).sort().at(-1);
    const earningsMs = () => (recentEarnings ? Date.parse(`${recentEarnings}T00:00:00Z`) : NaN);
    // A block read before the earnings date, or in the 36 h after it (the report and the estimate revisions land
    // across time zones), is read once more after that window.
    const afterEarnings = fetchedAt => {
      const ms = earningsMs();
      if (!Number.isFinite(ms) || at < ms) return false;
      return fetchedAt < ms || (fetchedAt < ms + EARNINGS_SETTLE_MS && at >= ms + EARNINGS_SETTLE_MS);
    };
    const fresh = kept => !!kept && at - kept.meta.fetchedAt < volatileTtlMs && !afterEarnings(kept.meta.fetchedAt);
    const volatile = async (name, read, valid = () => true) => {
      const kept = await stored(name);
      if (fresh(kept) && valid(kept.meta)) {
        oldestVolatile = Math.min(oldestVolatile, kept.meta.fetchedAt);
        return kept.data;
      }
      const value = await read();
      return value;
    };

    const headerKept = await stored('header');
    let header;
    if (fresh(headerKept)) {
      header = headerKept.data;
      oldestVolatile = Math.min(oldestVolatile, headerKept.meta.fetchedAt);
    } else {
      header = await ref(COMPANY_HEADER_FIELDS, { FUND_PER: 'Q' });
      if (header?._error) throw new MarketsError('unknown symbol', 404);
      save('header', header ?? null);
    }
    if (header?._error) throw new MarketsError('unknown symbol', 404);
    const passed = day(header?.EXPECTED_REPORT_DT);
    if (passed && passed <= today && (!recentEarnings || passed > recentEarnings)) recentEarnings = passed;
    if (cache && recentEarnings && recentEarnings !== events?.data?.recentEarnings) save('events', { recentEarnings });

    const currency = quoteCurrency ?? estimateCurrency(header?.EQY_FUND_CRNCY);
    const fiscalYearEndMonth = fiscalMonth(header?.EQY_FISCAL_YR_END);
    const lastReportedPeriod = day(header?.LATEST_PERIOD_END_DT_FULL_RECORD);
    const end = lastReportedPeriod ?? today;
    const keepFrom = historyYears ? historyCutoff(at, historyYears) : '0000-00-00';

    // Fiscal history (closed periods). Stored rows stay until a newer period is reported; then the last two stored
    // periods and everything after them are read again (one short request) and replace the stored ones.
    const readHistory = async (name, period, fields) => {
      const request = fiscalHistoryRequest(period, end, currency);
      const requested = `${request.start.slice(0, 4)}-${request.start.slice(4, 6)}-${request.start.slice(6, 8)}`;
      const windowStart = requested > keepFrom ? requested : keepFrom;
      const kept = await stored(name);
      const rows = kept && Array.isArray(kept.data) ? kept.data : null;
      const settled = rows && (lastReportedPeriod
        ? kept.meta.checkedPeriod === lastReportedPeriod
        : at - kept.meta.fetchedAt < volatileTtlMs);
      if (settled && !afterEarnings(kept.meta.fetchedAt)) return historyRows(rows, end);
      let merged;
      if (rows && rows.length >= 2) {
        const from = rows.at(-2).date;
        const fetched = historyRows((await historical([symbol], fields, { ...request, start: from.replaceAll('-', '') }))[symbol], end);
        merged = [...rows.filter(row => row.date < from), ...fetched];
      } else {
        merged = historyRows((await historical([symbol], fields, request))[symbol], end);
      }
      merged = merged.filter(row => row.date >= windowStart);
      save(name, merged, { checkedPeriod: lastReportedPeriod ?? null, lastDate: merged.at(-1)?.date ?? null });
      return merged;
    };
    const years = await readHistory('years', 'YEARLY', COMPANY_HISTORY_FIELDS);
    if (!years.length && !fiscalYearEndMonth && !lastReportedPeriod) throw new MarketsError('not-supported', 404);

    const consensus = (period, fields) => ref(fields, { BEST_FPERIOD_OVERRIDE: period });
    const firstYear = years.at(-1);
    const actualMonth = firstYear && monthIndex(firstYear.date);
    // A 52/53-week year can end a few days across the nominal month boundary.
    const endMonth = firstYear && (fiscalYearEndMonth
      ? actualMonth + ((fiscalYearEndMonth - 1 - actualMonth % 12 + 18) % 12 - 6)
      : actualMonth);
    const lastFiscalYear = firstYear ? Math.floor(endMonth / 12) : undefined;
    const periods = ['1BF', ...Array.from({ length: 6 }, (_, i) => `${i + 1}CY`)];
    const calendarYear = new Date(at).getUTCFullYear();
    // The worker already runs one request at a time. Queue one company read at a time so a watchlist
    // refresh can run between reads and a Terminal failure stops the rest of this company's requests.
    const forwardRows = await volatile('forward', async () => {
      const rows = [];
      for (const period of periods) {
        const row = await consensus(period, COMPANY_FORWARD_FIELDS);
        rows.push({ period, eps: num(row?.BEST_EPS), analysts: count(row?.BEST_EPS_NUMEST) });
      }
      save('forward', rows, { calendarYear });
      return rows;
    }, meta => meta.calendarYear === calendarYear);
    const forward = periods.map((period, i) => {
      const row = Array.isArray(forwardRows) ? forwardRows.find(each => each?.period === period) : undefined;
      return { label: i === 0 ? 'NTM' : `CY${calendarYear + i - 1}`, period, eps: num(row?.eps), analysts: count(row?.analysts) };
    });
    const recent = await readHistory('quarters', 'QUARTERLY', [...COMPANY_HISTORY_FIELDS, COMPANY_ACTUAL_EPS]);
    const quarterlyHistory = firstYear ? new Map(recent.map(row => [Math.round((monthIndex(row.date) - endMonth) / 3), row])) : null;
    const quarters = firstYear ? [] : undefined;
    const forecasts = new Map();
    const fiscalCounts = [];
    let segments;
    // Fiscal-year consensus 1FY..6FY (relative periods: they shift when a new fiscal year is reported).
    const fiscalMode = firstYear ? 'full' : 'counts';
    const fiscalRows = await volatile('fiscal', async () => {
      const rows = [];
      for (let i = 1; i <= 6; i++) {
        const fields = firstYear && i <= 5 ? COMPANY_ESTIMATE_FIELDS : ['BEST_EPS_NUMEST', 'BEST_FISCAL_PERIOD_DT'];
        rows.push((await consensus(`${i}FY`, fields)) ?? null);
      }
      save('fiscal', rows, { lastFiscalYear: lastFiscalYear ?? null, mode: fiscalMode });
      return rows;
    }, meta => meta.lastFiscalYear === (lastFiscalYear ?? null) && meta.mode === fiscalMode);
    for (const [i, row] of (Array.isArray(fiscalRows) ? fiscalRows : []).entries()) {
      const period = fiscalPeriod(row?.BEST_FISCAL_PERIOD_DT);
      const analysts = count(row?.BEST_EPS_NUMEST);
      if (firstYear && i < 5 && period) forecasts.set(Number(period.slice(0, 4)), row);
      // One extra request for 6FY so CY2031 (6th calendar year) also gets its fiscal-year analyst count.
      if (period && analysts !== undefined) fiscalCounts.push({ period, analysts });
    }
    if (firstYear) {
      // Quarter consensus: a reported quarter's consensus is final and kept; an open quarter's is volatile.
      const reportedMonth = lastReportedPeriod ? monthIndex(lastReportedPeriod) : -Infinity;
      const keptQuarters = await stored('quarter-consensus');
      const keptRows = keptQuarters?.data && typeof keptQuarters.data === 'object' ? keptQuarters.data : {};
      const nextRows = {};
      let readAny = false;
      for (let i = 0; i < 8; i++) {
        const label = `${lastFiscalYear + Math.floor(i / 4)}Q${i % 4 + 1}`;
        const expectedMonth = endMonth + (i - 3) * 3;
        const closed = expectedMonth <= reportedMonth + 1;
        const kept = keptRows[label];
        let row;
        if (kept && Number.isFinite(kept.at) && kept.at <= at
            && (closed || (at - kept.at < volatileTtlMs && !afterEarnings(kept.at)))) {
          row = kept.row;
          nextRows[label] = kept;
          if (!closed) oldestVolatile = Math.min(oldestVolatile, kept.at);
        } else {
          row = await consensus(label, ['BEST_EPS', 'BEST_FISCAL_PERIOD_DT']);
          nextRows[label] = { at, row: row ?? null };
          readAny = true;
        }
        quarters.push(companyQuarter(label, expectedMonth, quarterlyHistory.get(i - 3), row));
      }
      if (readAny || Object.keys(keptRows).length !== Object.keys(nextRows).length) save('quarter-consensus', nextRows);
      // Segments of the last closed fiscal year: kept until a newer year is reported (or once after earnings).
      const keptSegments = await stored('segments');
      if (keptSegments && keptSegments.meta.fiscalYear === lastFiscalYear && !afterEarnings(keptSegments.meta.fetchedAt)) {
        segments = keptSegments.data ?? undefined;
      } else {
        const bulk = await run({ op: 'bds', securities: [symbol], fields: COMPANY_SEGMENT_FIELDS,
          overrides: { ...currencyOverride, FUND_PER: 'Y', PRODUCT_GEO_OVERRIDE: 'P', EQY_FUND_YEAR: String(lastFiscalYear) } });
        segments = bulk?.data?.[symbol];
        save('segments', segments ?? null, { fiscalYear: lastFiscalYear });
      }
    }
    const forwardWithCounts = mapFiscalAnalystCounts(forward, fiscalCounts, at);
    const analystRow = await volatile('analyst', async () => {
      const row = await ref(COMPANY_ANALYST_FIELDS);
      save('analyst', row ?? null);
      return row;
    });
    const currentPrice = quoteCurrency && currency === quoteCurrency ? num(quote?.last) : undefined;
    const analystSummary = parseAnalystSummary(analystRow ?? undefined, currentPrice);
    const brokerStored = await volatile('brokers', async () => {
      let value = null;
      try {
        const bulkAnalysts = await run({ op: 'bds', securities: [symbol], fields: [COMPANY_ANALYST_BULK_FIELD] });
        value = parseAnalystBrokers(bulkAnalysts?.data?.[symbol]?.[COMPANY_ANALYST_BULK_FIELD]) ?? null;
      } catch (error) {
        if (error?.code !== 'not-entitled' && error?.code !== 'bad-request') throw error;
      }
      // A refusal is kept too (as null), so a security without broker rights is not asked again on every open.
      save('brokers', value);
      return value;
    });
    const brokerData = brokerStored ?? undefined;
    let anrWeekly, anrMonthly;
    try {
      const weeklyRows = await anrGrid('anr-weekly', 'WEEKLY');
      const monthlyRows = await anrGrid('anr-monthly', 'MONTHLY');
      // Today's point: a grid that does not end today gets the latest daily values appended (not stored in the grid).
      let tail;
      if ((weeklyRows?.length && weeklyRows.at(-1).date < today) || (monthlyRows?.length && monthlyRows.at(-1).date < today)) {
        tail = await volatile('anr-tail', async () => {
          const start = new Date(at - ANR_TAIL_DAYS * 86_400_000).toISOString().slice(0, 10);
          const rows = (await historical([symbol], COMPANY_ANR_HISTORY_FIELDS,
            { ...anrHistoryRequest('DAILY', today, currency), start: start.replaceAll('-', '') }))?.[symbol];
          const value = latestValues(rows);
          save('anr-tail', value);
          return value;
        });
      }
      const withTail = rows => (rows?.length && tail?.date && tail.date > rows.at(-1).date ? [...rows, tail] : rows);
      anrWeekly = parseAnrHistory(withTail(weeklyRows), MAX_ANR_WEEKLY);
      anrMonthly = parseAnrHistory(withTail(monthlyRows), MAX_ANR_MONTHLY);
    } catch (error) {
      if (error?.code !== 'not-entitled' && error?.code !== 'bad-request') throw error;
    }
    if (analystSummary) {
      if (brokerData) {
        analystSummary.targetCount = brokerData.targetCount;
        analystSummary.targetAnalysts = brokerData.brokerCount;
      }
      const pt4w = historyPointDaysBack(anrWeekly ?? anrMonthly, 28, 16, p => p.consensus !== undefined);
      if (pt4w?.consensus !== undefined) analystSummary.consensus4w = pt4w.consensus;
      const pt52w = historyPointDaysBack(anrWeekly ?? anrMonthly, 364, 21, p => p.price !== undefined && p.price > 0);
      if (pt52w?.price !== undefined) {
        analystSummary.price52w = pt52w.price;
        if (currentPrice !== undefined && currentPrice > 0) {
          analystSummary.ltmReturnPct = ((currentPrice - pt52w.price) / pt52w.price) * 100;
        }
      }
    }
    const analysts = analystSummary || brokerData || anrWeekly || anrMonthly
      ? {
        ...(analystSummary && { summary: analystSummary }),
        ...(brokerData && { brokers: brokerData.brokers, brokerCount: brokerData.brokerCount }),
        ...(anrWeekly && { history: anrWeekly }),
        ...(anrMonthly && { historyMonthly: anrMonthly }),
      }
      : undefined;
    const annualActuals = years.slice(-5).map(row => {
      const fiscalYear = lastFiscalYear + Math.round((monthIndex(row.date) - endMonth) / 12);
      return { label: `FY${fiscalYear}`, fiscalYear, kind: 'actual', revenueM: num(row.SALES_REV_TURN),
        ebitM: num(row.EBIT), eps: derivedDilutedEps(row) };
    });
    const annual = firstYear ? [...annualActuals, ...Array.from({ length: 5 }, (_, i) => {
      const fiscalYear = lastFiscalYear + i + 1;
      const row = forecasts.get(fiscalYear);
      return { label: `FY${fiscalYear}`, fiscalYear, kind: 'estimate', revenueM: num(row?.BEST_SALES), ebitM: num(row?.BEST_EBIT), eps: num(row?.BEST_EPS) };
    })] : undefined;
    const latestFour = recent.slice(-4);
    const latest = latestFour.at(-1);
    const contiguous = latestFour.length === 4 && latest?.date === lastReportedPeriod &&
      latestFour.every((row, i) => Math.round((monthIndex(latest.date) - monthIndex(row.date)) / 3) === 3 - i);
    const ltm = contiguous ? {
      revenueM: sumQuarters(latestFour, row => num(row.SALES_REV_TURN)),
      ebitM: sumQuarters(latestFour, row => num(row.EBIT)),
      eps: sumQuarters(latestFour, row => derivedDilutedEps(row)),
    } : undefined;
    const revenue = segmentSeries(segments?.PG_REVENUE, lastFiscalYear);
    const ebit = segmentSeries(segments?.PG_OPERATING_INCOME, lastFiscalYear);
    return priceCompany({ symbol, name: text(header?.NAME) ?? quote.name, source: 'Bloomberg', asOf: new Date(oldestVolatile).toISOString(),
      delayNote: BLOOMBERG_DELAY_NOTE,
      currency, units: 'millions', fiscalYearEndMonth, lastFiscalYear, lastReportedPeriod, nextEarnings: day(header?.EXPECTED_REPORT_DT),
      valuation: { sharesM: num(header?.BS_SH_OUT), netDebtM: num(header?.NET_DEBT) }, forward: forwardWithCounts, quarters, annual, ltm,
      segments: revenue || ebit ? { revenue, ebit } : undefined,
      ...(analysts && { analysts }) }, quote);

    // ANR weekly / monthly grid. Bloomberg's ACTUAL periodicity anchors its points on the request's end date, so a
    // grid read once keeps its anchor: later reads ask only for the anchor dates that have passed since the last
    // stored point (none on most days) and append them. The first read covers the whole window ending today.
    async function anrGrid(name, period) {
      const request = anrHistoryRequest(period, today, currency);
      const requested = `${request.start.slice(0, 4)}-${request.start.slice(4, 6)}-${request.start.slice(6, 8)}`;
      const windowStart = requested > keepFrom ? requested : keepFrom;
      const kept = await stored(name);
      const rows = kept && Array.isArray(kept.data) ? kept.data.filter(row => day(row?.date)) : null;
      if (kept && kept.data === null && kept.meta.denied && fresh(kept)) return undefined;
      let merged;
      if (rows?.length) {
        const last = rows.at(-1).date;
        const anchor = lastAnchor(last, today, period);
        if (!anchor) return rows.filter(row => row.date >= windowStart);
        const startDay = new Date(Date.parse(`${last}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        const fetched = await historical([symbol], COMPANY_ANR_HISTORY_FIELDS,
          { ...request, start: startDay.replaceAll('-', ''), end: anchor.replaceAll('-', '') }).catch(error => {
          if (error?.code === 'not-entitled' || error?.code === 'bad-request') save(name, null, { denied: true });
          throw error;
        });
        const added = (Array.isArray(fetched?.[symbol]) ? fetched[symbol] : [])
          .filter(row => day(row?.date) && row.date > last && row.date <= anchor).sort((a, b) => a.date.localeCompare(b.date));
        merged = [...rows, ...added];
      } else {
        let fetched;
        try { fetched = await historical([symbol], COMPANY_ANR_HISTORY_FIELDS, request); }
        catch (error) {
          if (error?.code === 'not-entitled' || error?.code === 'bad-request') save(name, null, { denied: true });
          throw error;
        }
        merged = (Array.isArray(fetched?.[symbol]) ? fetched[symbol] : [])
          .filter(row => day(row?.date) && row.date <= today).sort((a, b) => a.date.localeCompare(b.date));
      }
      merged = merged.filter(row => row.date >= windowStart);
      save(name, merged, { lastDate: merged.at(-1)?.date ?? null });
      return merged;
    }
  }
  const nowIso = () => new Date(now()).toISOString();
  return {
    id: 'bloomberg', name: 'Bloomberg', source: 'Bloomberg', delayNote: BLOOMBERG_DELAY_NOTE, where: 'bridge',
    normalize: bloombergSecurity,
    // The watchlist warm-up (bridge/markets.mjs) keeps company views for equities only: indices, currencies and
    // commodities have no fundamentals.
    companyCandidate: symbol => / Equity$/.test(symbol),
    // Usable on this PC at all: a Python with blpapi exists (the Terminal may still be closed).
    available: async () => !!await locate(),
    async lookup(query) {
      const { results } = await run({ op: 'lookup', query });
      return (Array.isArray(results) ? results : []).slice(0, BLOOMBERG_LOOKUP_ROWS).map(bloombergStockListing).filter(Boolean);
    },
    async quote(symbols) {
      const { data, utc } = await bdp(symbols, QUOTE_FIELDS);
      const asOf = nowIso();
      return symbols.map(symbol => toQuote(symbol, data[symbol], utc, asOf));
    },
    // Quote first, for CRNCY. This provider does not keep a quote cache (the route cache is above it and does not
    // pass the row in), so the quote request always runs. The two fiscal years are then started together; the
    // worker still runs one request at a time. EQY_FUND_CRNCY converts BEST_EPS, BEST_SALES and BEST_EBITDA into
    // the quote currency. With no three-letter CRNCY the override is omitted and the 1FY request asks for
    // EQY_FUND_CRNCY so the label is that answer.
    async detail(symbol) {
      const quoted = await bdp([symbol], QUOTE_FIELDS);
      const asOf = nowIso();
      const row = quoted.data[symbol];
      const quote = toQuote(symbol, row, quoted.utc, asOf);
      if (quote.error === 'unknown symbol') return { quote };
      const currency = estimateCurrency(row?.CRNCY);
      const yearOverrides = year => (currency
        ? { BEST_FPERIOD_OVERRIDE: year, EQY_FUND_CRNCY: currency }
        : { BEST_FPERIOD_OVERRIDE: year });
      const firstFields = [...YEAR_FIELDS, ...DETAIL_FIELDS, ...(currency ? [] : ['EQY_FUND_CRNCY'])];
      const [first, second] = await Promise.all([
        bdp([symbol], firstFields, yearOverrides(FISCAL_YEARS[0])),
        bdp([symbol], YEAR_FIELDS, yearOverrides(FISCAL_YEARS[1])),
      ]);
      const label = currency ?? estimateCurrency(first.data[symbol]?.EQY_FUND_CRNCY);
      return { quote, estimates: toEstimates(first.data[symbol], second.data[symbol], label) };
    },
    // One reference-data read for the live field check (scripts/markets-fields.mjs). Not a route.
    async reference(securities, fields, overrides) { return bdp(securities, fields, overrides); },
    historical, company,
    // The live field check (scripts/markets-fields.mjs, docs/markets.md): FLDS metadata for each mnemonic.
    async fieldInfo(fields) { return (await run({ op: 'fieldinfo', fields })).data ?? {}; },
    // Today's session, or the last one when today's has not started. Quote currency keeps Bloomberg's spelling
    // (GBp). Cold reads cover the last four days; incremental reads (options.saved) ask only for bars from the
    // last saved bar onward and append into the saved session (docs/markets.md 'Intraday chart').
    async intraday(symbol, quote, options = {}) {
      if (quote?.error === 'unknown symbol') throw new MarketsError('unknown symbol', 404);
      const at = now();
      const end = new Date(at);
      const saved = !options?.refresh && options?.saved && typeof options.saved === 'object' ? options.saved : null;
      const savedBars = Array.isArray(saved?.bars) && saved.bars.length ? saved.bars : null;
      const lastBarMs = savedBars ? Math.max(...savedBars.map(bar => Date.parse(bar?.time ?? '')).filter(Number.isFinite)) : NaN;
      const incremental = Number.isFinite(lastBarMs) && lastBarMs <= at && at - lastBarMs <= INTRADAY_LOOKBACK_MS;
      const savedZone = saved?.zone && typeof saved.zone === 'object' ? saved.zone : null;
      const sameSavedDay = incremental && savedZone && saved?.value?.session === exchangeDate(at, savedZone);

      let zone = savedZone;
      let previousCloseField = sameSavedDay ? saved?.value?.previousClose : undefined;
      let currency = quote?.currency ?? (sameSavedDay ? saved?.value?.currency : undefined);
      if (!sameSavedDay || !zone) {
        const fields = ['PX_YEST_CLOSE', 'TIME_ZONE_NUM', 'ID_MIC_PRIM_EXCH', ...(currency ? [] : ['CRNCY'])];
        const { data } = await bdp([symbol], fields);
        const row = data[symbol];
        if (!row || typeof row !== 'object') throw new MarketsError('failed', 502);
        if (row._error) throw new MarketsError('unknown symbol', 404);
        zone = exchangeZone(row.ID_MIC_PRIM_EXCH, num(row.TIME_ZONE_NUM));
        previousCloseField = row.PX_YEST_CLOSE;
        currency = currency ?? row.CRNCY;
      }

      const start = new Date(incremental ? Math.max(at - INTRADAY_LOOKBACK_MS, lastBarMs) : at - INTRADAY_LOOKBACK_MS);
      const answer = await run({
        op: 'intraday', security: symbol, interval: INTRADAY_INTERVAL_MIN,
        start: start.toISOString(), end: end.toISOString(),
      }, Math.max(requestTimeoutMs, INTRADAY_TIMEOUT_MS));
      const payload = answer.data && typeof answer.data === 'object' ? answer.data : {};
      if (payload._error) throw new MarketsError('unknown symbol', 404);
      const incoming = Array.isArray(payload.bars) ? payload.bars : [];
      const mergedBars = incremental && savedBars ? [...savedBars, ...incoming] : incoming;
      const noNewBars = incremental && !incoming.length;
      const view = buildIntradayView({
        symbol, bars: mergedBars, now: at, zone,
        previousCloseField,
        fallbackPreviousClose: saved?.value?.previousClose,
        currency,
        eventType: payload.eventType, tried: payload.tried,
        asOfOverride: noNewBars ? saved?.value?.asOf : undefined,
      });
      if (!view) throw new MarketsError('no data', 502);
      return view;
    },
    close() { closed = true; stopWorker(); },
  };
}
