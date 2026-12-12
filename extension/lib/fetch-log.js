import { browserFailure, PAYWALL_OUTCOMES, PLACEHOLDER_OUTCOMES } from './browser-sites.js';

export const FETCH_LOG_STORE = 'hudDeskFetchLog';
export const FETCH_LOG_LIMIT = 200;
const RESULTS = new Set(['full', 'partial', 'paywall', 'failed']);
const VERDICTS = new Set(['article-extracted', 'feed-captured', 'extraction-short', 'declared-word-count',
  'paywall-part-missing', 'paywall-declared', 'capture-rejected', 'try-another-profile',
  'accepted-legacy', 'teaser-legacy', 'unavailable']);
const millis = value => Number.isSafeInteger(value) && value >= 0 && value <= 600_000 ? value : undefined;
const http = value => Number.isInteger(value) && value >= 100 && value <= 599 ? value : undefined;

// Keep the stored and exported formats allow-listed. The article URL supplies the label in place of
// page-derived strings. Remove query and fragment values, including gift-link and login parameters.
function safeEntry(entry) {
  let url;
  try { url = new URL(entry.url); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.href.length > 4096) return null;
  if (!Number.isSafeInteger(entry.at) || entry.at < 0 || entry.at > 8.64e15) return null;
  return {
    at: entry.at, site: url.hostname, url: url.origin + url.pathname,
    result: RESULTS.has(entry.result) ? entry.result : 'failed',
    code: browserFailure(entry.code) || (VERDICTS.has(entry.code) ? entry.code : 'script-failed'),
    profile: typeof entry.profile === 'string' && /^[0-9a-f]{6}$/.test(entry.profile) ? entry.profile : '-',
    verdict: VERDICTS.has(entry.verdict) ? entry.verdict : 'unavailable',
    captureMs: millis(entry.captureMs), postMs: millis(entry.postMs),
    queueMs: millis(entry.queueMs), receiveMs: millis(entry.receiveMs), parseMs: millis(entry.parseMs),
    paywall: PAYWALL_OUTCOMES.includes(entry.paywall) ? entry.paywall : undefined,
    paywallWaitMs: millis(entry.paywallWaitMs),
    placeholder: PLACEHOLDER_OUTCOMES.includes(entry.placeholder) ? entry.placeholder : undefined,
    placeholderWaitMs: millis(entry.placeholderWaitMs),
    httpStatus: http(entry.httpStatus),
  };
}

export async function readFetchLog(storage) {
  const value = (await storage.get(FETCH_LOG_STORE))?.[FETCH_LOG_STORE];
  return Array.isArray(value) ? value.map(safeEntry).filter(Boolean).sort((a, b) => b.at - a.at).slice(0, FETCH_LOG_LIMIT) : [];
}

// The service worker's poller serializes writes. The options page only reads this key.
export async function appendFetchLog(storage, entry) {
  const safe = safeEntry(entry);
  if (!safe) return;
  const previous = await readFetchLog(storage);
  await storage.set({ [FETCH_LOG_STORE]: [safe, ...previous].sort((a, b) => b.at - a.at).slice(0, FETCH_LOG_LIMIT) });
}

export function fetchLogTiming(entry) {
  return [
    ['Queue', entry.queueMs], ['Capture', entry.captureMs], ['POST', entry.postMs],
    ['Claim to upload', entry.receiveMs], ['Bridge parse', entry.parseMs],
    ['Paywall wait', entry.paywallWaitMs], ['Loading wait', entry.placeholderWaitMs],
  ].filter(([, ms]) => ms !== undefined).map(([label, ms]) => `${label} ${ms} ms`).join(' · ');
}

export function fetchLogVerdict(entry) {
  return [entry.verdict, entry.httpStatus && `HTTP ${entry.httpStatus}`,
    entry.paywall && `paywall ${entry.paywall}`, entry.placeholder && `loading ${entry.placeholder}`].filter(Boolean).join(' · ');
}

export function supportReport(entries, version) {
  const build = typeof version === 'string' && /^\d+(?:\.\d+){1,3}$/.test(version) ? version : '-';
  return [`HUD Desk Chrome fetch log • ${build}`, ...entries.map(safeEntry).filter(Boolean).map(entry =>
    [new Date(entry.at).toISOString(), entry.site, entry.url, `${entry.result} (${entry.code})`,
      `profile ${entry.profile}`, fetchLogTiming(entry), fetchLogVerdict(entry)].filter(Boolean).join(' | '))].join('\n');
}
