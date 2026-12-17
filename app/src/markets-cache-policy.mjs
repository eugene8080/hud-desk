// The Markets cache policy (2026-12-18; docs/markets.md 'Markets cache'), shared by the PC bridge
// (bridge/markets-watchlist-cache.mjs, bridge/markets-bloomberg.mjs) and the phone (app/src/markets-cache.ts,
// app/src/markets-fmp.ts), so a PC source (Bloomberg) and a phone-key source (FMP, Twelve Data) cache the same way:
// - only watchlist securities are kept on disk (PC) or in IndexedDB (phone); others stay in memory for the session;
// - a security removed from the watchlist has its cached data deleted at once;
// - dated rows older than CACHE_HISTORY_YEARS (5; PC config markets.cacheYears) are dropped;
// - nothing else expires or is evicted for its age or size: data stays while the security is on the watchlist;
// - what is read again: closed periods (reported years and quarters, segments, ANR points before today) only once after
//   an earnings date (restatements); current values (estimates, targets, ratings, analysts) after CACHE_VOLATILE_TTL_MS.
// It is a local cache of data the user's own subscription or key already returned; it is never sent anywhere else.

export const CACHE_HISTORY_YEARS = 5;
// Current values (forward estimates, targets, ratings, the analyst summary, today's ANR point) are read again after this.
export const CACHE_VOLATILE_TTL_MS = 12 * 60 * 60_000;
// After an earnings date, a block read before it, or within this window after it, is read once more when it ends
// (the report and the estimate revisions land across time zones).
export const EARNINGS_SETTLE_MS = 36 * 60 * 60_000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}/;

// A history-years setting in range (1..20), else the default.
export function cacheYears(value) {
  return Number.isInteger(value) && value >= 1 && value <= 20 ? value : CACHE_HISTORY_YEARS;
}

// The first day still kept: today minus `years` calendar years ('YYYY-MM-DD').
export function historyCutoff(nowMs, years = CACHE_HISTORY_YEARS) {
  const at = new Date(nowMs);
  return new Date(Date.UTC(at.getUTCFullYear() - years, at.getUTCMonth(), at.getUTCDate())).toISOString().slice(0, 10);
}

// Drops dated rows before `cutoff`. Only an array whose rows all carry a `date` string is a dated series; anything else
// (a header row, a consensus table, a list of current values) is returned as it is.
export function pruneRows(data, cutoff) {
  if (!Array.isArray(data) || !data.length) return data;
  if (!data.every(row => row && typeof row === 'object' && typeof row.date === 'string' && DATE_RE.test(row.date))) return data;
  return data.filter(row => row.date.slice(0, 10) >= cutoff);
}

// Was a block read at `fetchedAt` taken before (or while settling after) the latest passed earnings date, so that it
// must be read once more now? `earningsDate` is 'YYYY-MM-DD' or undefined.
export function afterEarnings(fetchedAt, nowMs, earningsDate) {
  const ms = typeof earningsDate === 'string' ? Date.parse(`${earningsDate.slice(0, 10)}T00:00:00Z`) : NaN;
  if (!Number.isFinite(ms) || nowMs < ms || !Number.isFinite(fetchedAt)) return false;
  return fetchedAt < ms || (fetchedAt < ms + EARNINGS_SETTLE_MS && nowMs >= ms + EARNINGS_SETTLE_MS);
}

// A current-value block is still good: younger than the TTL and not from before an earnings date that has passed.
export function volatileFresh(fetchedAt, nowMs, earningsDate, ttlMs = CACHE_VOLATILE_TTL_MS) {
  return Number.isFinite(fetchedAt) && fetchedAt <= nowMs && nowMs - fetchedAt < ttlMs && !afterEarnings(fetchedAt, nowMs, earningsDate);
}

// A closed-period block is still good until an earnings date passes after it was read.
export function closedFresh(fetchedAt, nowMs, earningsDate) {
  return Number.isFinite(fetchedAt) && fetchedAt <= nowMs && !afterEarnings(fetchedAt, nowMs, earningsDate);
}
