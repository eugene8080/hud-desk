// Provider bodies can echo prompts or credentials. Persist only bounded numbers and known labels.
const SCOPES = new Map([
  ['webSearch', 'web search quota'], ['requestsDay', 'requests per day'], ['requestsMinute', 'requests per minute'],
  ['tokensDay', 'tokens per day'], ['tokensMinute', 'tokens per minute'], ['spending', 'spending budget'],
]);
const TIERS = new Map([['free', 'free tier'], ['paid', 'paid tier']]);
const GEMINI_MODEL = /^gemini-(?:\d{1,2}(?:\.\d{1,2})?-)?(?:flash(?:-lite)?|pro)(?:-(?:latest|preview(?:-\d{2}(?:-\d{2})?)?|00[1-9]))?$/;

function whole(value) {
  if (typeof value === 'string' && /^\d{1,16}$/.test(value)) value = Number(value);
  return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function retrySeconds(seconds) {
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 7 * 86400 ? Math.ceil(seconds) : undefined;
}

export function safeQuota(quota) {
  const safe = {};
  if (TIERS.has(quota?.tier)) safe.tier = quota.tier;
  if (SCOPES.has(quota?.scope)) safe.scope = quota.scope;
  if (typeof quota?.model === 'string' && GEMINI_MODEL.test(quota.model)) safe.model = quota.model;
  const limit = whole(quota?.limit);
  if (limit !== undefined) safe.limit = limit;
  if (quota?.webSearch === true && safe.scope !== 'webSearch') safe.webSearch = true;
  const retry = retrySeconds(quota?.retryAfter);
  if (retry !== undefined) safe.retryAfter = retry;
  return Object.keys(safe).length ? safe : undefined;
}

function retryHeader(headers, now) {
  const value = headers['retry-after'];
  if (typeof value !== 'string') return undefined;
  const seconds = whole(value);
  if (seconds !== undefined) return retrySeconds(seconds);
  // Only parse a standard HTTP date, not free-form numbers or provider prose.
  if (!/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d GMT$/.test(value)) return undefined;
  return retrySeconds((Date.parse(value) - now) / 1000);
}

export function googleQuota(error, headers = {}, now = Date.now()) {
  const items = Array.isArray(error?.details) ? error.details : [];
  const reportedLimits = new Map();
  // Some Gemini responses omit quotaValue for a zero quota but report it in the standard metric line.
  // Match the exact structured metric and keep only the number, never the provider message itself.
  if (typeof error?.message === 'string') {
    for (const line of error.message.split('\n')) {
      const match = /^\s*\*?\s*Quota exceeded for metric: (generativelanguage\.googleapis\.com\/[a-z0-9_]+), limit: (\d{1,16})(?:,|\s*$)/.exec(line);
      if (!match) continue;
      const [, metric, raw] = match;
      const limit = whole(raw);
      reportedLimits.set(metric, reportedLimits.has(metric) && reportedLimits.get(metric) !== limit ? undefined : limit);
    }
  }
  const violations = items.flatMap(item => item?.['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure' &&
    Array.isArray(item.violations) ? item.violations : []);
  let main;
  let best = -1;
  let webSearch = false;
  for (const violation of violations) {
    const names = [violation?.quotaMetric, violation?.quotaId].filter(value => typeof value === 'string').join(' ')
      .toLowerCase().replace(/[^a-z0-9]/g, '');
    const limit = whole(violation?.quotaValue) ?? reportedLimits.get(violation?.quotaMetric);
    const tier = names.includes('freetier') ? 'free' : names.includes('paidtier') ? 'paid' : undefined;
    let scope;
    if (/grounding|websearch|googlesearch/.test(names)) {
      scope = 'webSearch';
      webSearch = true;
    } else if (/perday|daily/.test(names)) scope = names.includes('token') ? 'tokensDay' : 'requestsDay';
    else if (/perminute/.test(names)) scope = names.includes('token') ? 'tokensMinute' : 'requestsMinute';
    // Keep the most actionable violation. A secondary grounding violation still gets its own label.
    const rank = (limit === 0 ? 8 : 0) + (scope === 'webSearch' ? 4 : scope === 'requestsDay' ? 3 : scope ? 2 : 0) +
      Number(tier !== undefined || limit !== undefined);
    if (rank > best) {
      best = rank;
      main = { tier, scope, limit, model: violation?.quotaDimensions?.model };
    }
  }
  const delay = items.find(item => item?.['@type'] === 'type.googleapis.com/google.rpc.RetryInfo')?.retryDelay;
  const parsedDelay = typeof delay === 'string' && /^\d{1,7}(?:\.\d{1,9})?s$/.test(delay)
    ? retrySeconds(Number(delay.slice(0, -1))) : undefined;
  return safeQuota({ ...main, webSearch, retryAfter: main?.limit === 0 ? undefined : parsedDelay ?? retryHeader(headers, now) });
}

export function routerQuota(headers = {}, { spending = false, now = Date.now() } = {}) {
  const expires = whole(headers['x-ratelimit-reset']);
  const retryAfter = retryHeader(headers, now) ?? (expires !== undefined ? retrySeconds((expires - now) / 1000) : undefined);
  return safeQuota({ scope: spending ? 'spending' : undefined, limit: whole(headers['x-ratelimit-limit']), retryAfter });
}

export function quotaLog(quota, engine) {
  const safe = safeQuota(quota);
  if (!safe) return '';
  const scope = SCOPES.get(safe.scope);
  return [TIERS.get(safe.tier), scope && (safe.model ? scope + ' for ' + safe.model : scope),
    !scope && safe.model, safe.webSearch && SCOPES.get('webSearch'),
    safe.limit !== undefined && 'limit ' + safe.limit,
    engine === 'gemini' && safe.limit === 0 && 'billing needed for this model',
    safe.retryAfter !== undefined && 'retry after ' + safe.retryAfter + ' s'].filter(Boolean).join(', ');
}
