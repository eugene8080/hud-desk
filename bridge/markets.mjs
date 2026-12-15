// Markets (2026-12-10; docs/markets.md): watchlist quotes and consensus estimates for the glasses' Markets module.
//
// A provider is one data source behind one shape:
//   { id, name, source, delayNote, where: 'bridge',
//     normalize(text) -> symbol | null,     // a watchlist entry in the provider's own form, or null when invalid
//     available() -> boolean | Promise<boolean>, // local readiness (Bloomberg needs Python with blpapi)
//     quote(symbols) -> Promise<Quote[]>,   // one per symbol, in order; a bad symbol is a row with `error`
//     detail(symbol) -> Promise<{ quote, estimates? }>,
//     company?(symbol, quote) -> Promise<CompanyView>,
//     intraday?(symbol, quote) -> Promise<IntradayView>,
//     close() }
// Providers can opt into the route's shared quote for detail with detailUsesQuote, skip it for an independent
// chart with intradayUsesQuote: false, or supply priceCompany for their own cached-company repricing rules.
// Errors are MarketsError(code, status) (bridge/markets-bloomberg.mjs). Bloomberg runs here, and phone
// sources return the same shapes (docs/markets.md 'Providers').
//
// Routes (behind the pairing token and the private-host gate, like Mail and the Reader; server.mjs handlePrivate):
//   GET  /api/markets/settings                     -> Settings
//   POST /api/markets/settings { provider?, watchlist? } -> Settings (watchlist: the chosen provider's list, whole)
//   GET  /api/markets/quotes?provider=&symbols=    -> Quotes (symbols: comma-separated; default the watchlist)
//   GET  /api/markets/detail?provider=&symbol=     -> Detail
//   GET  /api/markets/company?provider=&symbol=    -> { company, stale? }
//   GET  /api/markets/intraday?provider=&symbol=   -> { intraday, stale? }
// Every answer that carries data names its source, the time the bridge read it (asOf) and the provider's delay note
// (Even's Finance track rules: source, timestamps, delay).
//
// Cache (so the glasses can refresh often without hammering the Terminal):
// - quotes: memory-only, quoteTtlMs (10 s), stale fallback 30 min;
// - company/fundamentals & detail/estimates: memory in front of disk cache (.local/markets-cache/), valid for the
//   UTC day (and repriced with the 10 s quote), bypassed on ?refresh=1;
// - intraday: memory in front of disk cache, live session 60 s (incremental append from last saved bar), closed
//   session final for its own exchange day (15 min check on a newer day before open), bypassed on ?refresh=1.
// Concurrent asks for the same data share one request. When the provider fails, kept entries come back with `stale`
// naming the failure, so the glasses keep the last view with a mark instead of a blank screen.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBloombergProvider, estimateCurrency, exchangeDate, MarketsError, priceCompany } from './markets-bloomberg.mjs';
import { createBridgeMarketsCache, DEFAULT_MARKETS_CACHE_DIR } from './markets-cache.mjs';
import { CAPITAL_IQ_MOCK, CAPITAL_IQ_MOCK_WATCHLIST, createCapitalIqMockProvider } from './markets-capital-iq-mock.mjs';

export { MarketsError };

const DEFAULT_DIR = fileURLToPath(new URL('../.local/markets/', import.meta.url));
export const MAX_WATCHLIST = 30;
// A first watchlist for a provider with none saved.
const DEFAULT_WATCHLISTS = {
  bloomberg: ['SPX Index', 'NDX Index', 'HSI Index'],
  [CAPITAL_IQ_MOCK]: CAPITAL_IQ_MOCK_WATCHLIST,
};

// createMarkets({ config, dir, providers, now, log }):
// - config: config.local.json `markets` ({ enabled?, bloomberg?: { enabled?, python?, host?, port?, ... },
//   capitalIqMock?: { enabled? }, quoteTtlMs?, detailTtlMs? }). enabled false turns the module off; true offers it even when no provider is usable
//   yet (the glasses then show why).
// - providers: tests pass fake providers.
export function createMarkets({ config = {}, dir = DEFAULT_DIR, cacheDir = null, providers = null, now = Date.now, log = line => console.log(line) } = {}) {
  const settingsConfig = config && typeof config === 'object' ? config : {};
  if (settingsConfig.enabled === false) return null;
  const bloombergConfig = settingsConfig.bloomberg && typeof settingsConfig.bloomberg === 'object' ? settingsConfig.bloomberg : {};
  const list = providers ?? [
    ...(bloombergConfig.enabled === false ? [] : [createBloombergProvider({ ...bloombergConfig, log, now })]),
    ...(settingsConfig.capitalIqMock?.enabled === true ? [createCapitalIqMockProvider()] : []),
  ];
  if (!list.length) return null;
  const byId = new Map(list.map(provider => [provider.id, provider]));
  const quoteTtlMs = positive(settingsConfig.quoteTtlMs, 10_000);
  const customDetailTtlMs = positive(settingsConfig.detailTtlMs, 0);
  const customCompanyTtlMs = positive(settingsConfig.companyTtlMs, 0);
  const intradayLiveTtlMs = 60_000;
  const intradayClosedTtlMs = 15 * 60_000;
  const staleMs = 30 * 60_000;
  const diskStaleMs = positive(settingsConfig.diskStaleMs, 7 * 86_400_000);
  const file = join(dir, 'settings.json');
  const resolvedCacheDir = cacheDir ?? (dir === DEFAULT_DIR ? DEFAULT_MARKETS_CACHE_DIR : join(dir, 'cache'));
  const disk = createBridgeMarketsCache({ dir: resolvedCacheDir, log });
  const utcDay = ms => new Date(ms).toISOString().slice(0, 10);
  const isRefresh = query => query?.get?.('refresh') === '1' || query?.get?.('refresh') === 'true';

  // ---- Settings: the chosen provider and one watchlist per provider (symbols are provider-specific) ----
  let settings = null, writing = Promise.resolve();
  async function load() {
    if (settings) return settings;
    let saved = {};
    try { saved = JSON.parse(await readFile(file, 'utf8')); }
    catch (error) { if (error?.code !== 'ENOENT') log('[markets] settings unreadable, using defaults'); }
    settings = clean(saved);
    return settings;
  }
  function clean(saved) {
    const provider = typeof saved?.provider === 'string' && byId.has(saved.provider) ? saved.provider
      : list[0]?.id ?? '';
    // Keep saved lists for temporarily disabled sources. Only registered lists are exposed to clients.
    const watchlists = { ...saved?.watchlists };
    for (const each of list) {
      const raw = Array.isArray(saved?.watchlists?.[each.id]) ? saved.watchlists[each.id] : DEFAULT_WATCHLISTS[each.id] ?? [];
      watchlists[each.id] = unique(raw.map(entry => each.normalize(entry)).filter(Boolean)).slice(0, MAX_WATCHLIST);
    }
    return { provider, watchlists };
  }
  async function save(next) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const body = JSON.stringify({ version: 1, ...next }, null, 2);
    const tmp = `${file}.tmp`;
    await writeFile(tmp, body, { mode: 0o600 });
    await renameRetry(tmp, file);
    settings = next;
  }
  const describe = provider => ({ id: provider.id, name: provider.name, source: provider.source, delayNote: provider.delayNote,
    where: provider.where ?? 'bridge',
    ...(typeof provider.company === 'function' ? { company: true } : provider.company === false ? { company: false } : {}),
    ...(typeof provider.intraday === 'function' && { intraday: true }) });
  async function settingsAnswer() {
    const current = await load();
    return { ok: true, provider: current.provider, watchlist: current.watchlists[current.provider] ?? [],
      watchlists: Object.fromEntries(list.map(item => [item.id, current.watchlists[item.id]])),
      providers: list.map(describe), max: MAX_WATCHLIST };
  }
  async function changeSettings(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new MarketsError('bad request', 400);
    const keys = Object.keys(body);
    if (!keys.length || keys.some(key => key !== 'provider' && key !== 'watchlist')) throw new MarketsError('bad request', 400);
    const current = await load();
    let provider = current.provider;
    if ('provider' in body) {
      providerFor(body.provider);
      provider = body.provider;
    }
    const watchlists = { ...current.watchlists };
    if ('watchlist' in body) {
      if (!provider) throw new MarketsError('unknown provider', 400);
      if (!Array.isArray(body.watchlist) || body.watchlist.length > MAX_WATCHLIST) throw new MarketsError('bad watchlist', 400);
      const normalize = byId.get(provider).normalize;
      const symbols = body.watchlist.map(entry => normalize(entry));
      if (symbols.some(symbol => !symbol)) throw new MarketsError('bad symbol', 400);
      watchlists[provider] = unique(symbols);
    }
    await save({ provider, watchlists });
    return settingsAnswer();
  }

  // ---- Quotes and details, cached per provider and symbol (memory in front of disk) ----
  const quotes = new Map(); // `${provider}|${symbol}` -> { at, item }
  const details = new Map(); // `${provider}|${symbol}` -> { at, value }
  const companies = new Map(); // `${provider}|${symbol}` -> { at, value }
  const intradays = new Map(); // `${provider}|${symbol}` -> { at, checkedAt, value, bars?, zone? }
  const inflight = new Map(); // a request key -> its promise
  async function loadCached(map, diskPrefix, key) {
    if (map.has(key)) return map.get(key);
    const saved = await disk.get(`${diskPrefix}:${key}`);
    if (saved && typeof saved === 'object' && Number.isFinite(saved.at) && saved.value && typeof saved.value === 'object') {
      map.set(key, saved);
      if (map.size > 100) map.delete(map.keys().next().value);
      return saved;
    }
    return undefined;
  }
  function saveCached(map, diskPrefix, key, entry) {
    map.delete(key);
    map.set(key, entry);
    if (map.size > 100) map.delete(map.keys().next().value);
    void disk.set(`${diskPrefix}:${key}`, entry);
  }
  function isDayFresh(at, customTtl) {
    const current = now();
    if (customTtl > 0) return current - at < customTtl;
    return utcDay(at) === utcDay(current);
  }
  function shared(key, run) {
    if (inflight.has(key)) return inflight.get(key);
    const promise = Promise.resolve().then(run).finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  }
  function providerFor(id) {
    const provider = byId.get(id);
    if (!provider) throw new MarketsError('unknown provider', 400);
    return provider;
  }
  function chosen(query, current) {
    return providerFor(query.get('provider') || current.provider);
  }
  function symbolsOf(query, provider, current) {
    const raw = query.get('symbols');
    if (raw === null) return current.watchlists[provider.id] ?? [];
    if (raw.length > MAX_WATCHLIST * 64) throw new MarketsError('bad request', 400);
    const symbols = raw.split(',').map(entry => provider.normalize(entry));
    if (!symbols.length || symbols.length > MAX_WATCHLIST || symbols.some(symbol => !symbol)) throw new MarketsError('bad symbol', 400);
    return unique(symbols);
  }
  const envelope = (provider, asOf) => ({ ok: true, provider: provider.id, source: provider.source, delayNote: provider.delayNote, asOf });
  async function readQuotes(query, requireFresh = false) {
    const current = await load();
    const provider = chosen(query, current);
    const symbols = symbolsOf(query, provider, current);
    const refresh = isRefresh(query);
    if (!symbols.length) return { ...envelope(provider, new Date(now()).toISOString()), items: [] };
    const fresh = symbol => {
      if (refresh) return null;
      const kept = quotes.get(`${provider.id}|${symbol}`);
      return kept && now() - kept.at < quoteTtlMs ? kept : null;
    };
    const missing = symbols.filter(symbol => !fresh(symbol));
    let failure = null;
    if (missing.length) {
      try {
        const items = await shared(`q|${provider.id}|${refresh ? 'r|' : ''}${missing.join(',')}`, () => provider.quote(missing));
        const at = now();
        for (const item of Array.isArray(items) ? items : []) {
          if (item && typeof item.symbol === 'string') quotes.set(`${provider.id}|${item.symbol}`, { at, item });
        }
      } catch (error) {
        failure = error instanceof MarketsError ? error : new MarketsError('failed', 502);
        log(`[markets] ${provider.id} quotes failed: ${failure.code}`);
      }
    }
    const items = symbols.map(symbol => {
      const kept = quotes.get(`${provider.id}|${symbol}`);
      return kept && (!failure || now() - kept.at < staleMs || fresh(symbol)) ? kept.item : null;
    });
    if (failure) {
      // Nothing kept to show: the failure is the answer (the glasses name it).
      if (requireFresh || items.every(item => !item)) throw failure;
      return { ...envelope(provider, oldestAsOf(items, now)), stale: { error: failure.code },
        items: items.map((item, i) => item ?? { symbol: symbols[i], error: 'no data' }) };
    }
    return { ...envelope(provider, oldestAsOf(items, now)), items: items.map((item, i) => item ?? { symbol: symbols[i], error: 'no data' }) };
  }
  function repriceDetail(detail, quote) {
    if (!quote || quote.error || typeof quote.last !== 'number') return detail;
    let estimates = detail.estimates;
    if (estimates?.years?.length && quote.last > 0 && (!estimates.currency || !quote.currency || estimateCurrency(quote.currency) === estimates.currency)) {
      estimates = {
        ...estimates,
        years: estimates.years.map(year => (typeof year.eps === 'number' && year.eps > 0 ? { ...year, pe: quote.last / year.eps } : year)),
      };
    }
    return { ...detail, quote, asOf: quote.asOf ?? detail.asOf, ...(estimates && { estimates }) };
  }
  async function readDetail(query) {
    const current = await load();
    const provider = chosen(query, current);
    const symbol = provider.normalize(query.get('symbol') ?? '');
    if (!symbol) throw new MarketsError('bad symbol', 400);
    const key = `${provider.id}|${symbol}`;
    const refresh = isRefresh(query);
    return shared(`d|${key}|${refresh ? 'r' : 'c'}`, async () => {
      const kept = await loadCached(details, 'detail', key);
      if (!refresh && kept && isDayFresh(kept.at, customDetailTtlMs)) {
        const memQuote = quotes.get(key);
        if (now() - kept.at < quoteTtlMs) return kept.value;
        if (memQuote && now() - memQuote.at < quoteTtlMs && !memQuote.item?.error) {
          return repriceDetail(kept.value, memQuote.item);
        }
        try {
          const freshQuote = (await readQuotes(new URLSearchParams({ provider: provider.id, symbols: symbol }), true)).items[0];
          if (freshQuote?.error === 'unknown symbol') throw new MarketsError('unknown symbol', 404);
          return repriceDetail(kept.value, freshQuote);
        } catch (error) {
          const failure = error instanceof MarketsError ? error : new MarketsError('failed', 502);
          log(`[markets] ${provider.id} detail quote refresh failed: ${failure.code}`);
          return { ...kept.value, stale: { error: failure.code } };
        }
      }
      try {
        let result;
        if (!provider.detailUsesQuote) result = await provider.detail(symbol);
        else {
          const qParams = new URLSearchParams({ provider: provider.id, symbols: symbol, ...(refresh && { refresh: '1' }) });
          const quoted = await readQuotes(qParams, true);
          result = await provider.detail(symbol, quoted.items[0]);
        }
        const quote = result?.quote && typeof result.quote === 'object' ? result.quote : { symbol, error: 'no data' };
        const value = { ...envelope(provider, quote.asOf ?? new Date(now()).toISOString()), symbol, quote,
          ...(result?.estimates && { estimates: result.estimates }) };
        const at = now();
        if (!quote.error) {
          saveCached(details, 'detail', key, { at, value });
          if (!provider.detailUsesQuote) quotes.set(key, { at, item: quote });
        }
        return value;
      } catch (error) {
        const failure = error instanceof MarketsError ? error : new MarketsError('failed', 502);
        log(`[markets] ${provider.id} detail failed: ${failure.code}`);
        if (kept && now() - kept.at < diskStaleMs) return { ...kept.value, stale: { error: failure.code } };
        throw failure;
      }
    });
  }

  async function readCompany(query) {
    const provider = chosen(query, await load());
    const symbol = provider.normalize(query.get('symbol') ?? '');
    if (!symbol) throw new MarketsError('bad symbol', 400);
    if (typeof provider.company !== 'function') throw new MarketsError('not-supported', 404);
    const key = `${provider.id}|${symbol}`;
    const refresh = isRefresh(query);
    return shared(`c|${key}|${refresh ? 'r' : 'c'}`, async () => {
      const reprice = provider.priceCompany ?? priceCompany;
      const kept = await loadCached(companies, 'company', key);
      let quote;
      try {
        const qParams = new URLSearchParams({ provider: provider.id, symbols: symbol, ...(refresh && { refresh: '1' }) });
        const result = await readQuotes(qParams, true);
        quote = result.items[0];
        if (quote?.error === 'unknown symbol') throw new MarketsError('unknown symbol', 404);
        const currency = estimateCurrency(quote?.currency);
        if (!refresh && kept && isDayFresh(kept.at, customCompanyTtlMs) && (!currency || currency === kept.value.currency)) {
          return { company: reprice(kept.value, quote) };
        }
        const value = await provider.company(symbol, quote);
        saveCached(companies, 'company', key, { at: now(), value });
        return { company: reprice(value, quote) };
      } catch (error) {
        const failure = error instanceof MarketsError ? error : new MarketsError('failed', 502);
        log(`[markets] ${provider.id} company failed: ${failure.code}`);
        if (kept && now() - kept.at < diskStaleMs) {
          const lastQuote = quotes.get(key);
          const priceQuote = quote ?? (lastQuote && now() - lastQuote.at < staleMs ? lastQuote.item : undefined);
          return { company: priceQuote ? reprice(kept.value, priceQuote) : kept.value, stale: { error: failure.code } };
        }
        throw failure;
      }
    });
  }

  async function readIntraday(query) {
    const provider = chosen(query, await load());
    const symbol = provider.normalize(query.get('symbol') ?? '');
    if (!symbol) throw new MarketsError('bad symbol', 400);
    if (typeof provider.intraday !== 'function') throw new MarketsError('not-supported', 404);
    const key = `${provider.id}|${symbol}`;
    const refresh = isRefresh(query);
    return shared(`i|${key}|${refresh ? 'r' : 'c'}`, async () => {
      const kept = await loadCached(intradays, 'intraday', key);
      const checkedAt = kept?.checkedAt ?? kept?.at ?? 0;
      if (!refresh && kept) {
        if (kept.value.live === true) {
          if (now() - checkedAt < intradayLiveTtlMs) return { intraday: kept.value };
        } else {
          // A closed session from today in its exchange zone is final for today.
          if (kept.zone && kept.value.session === exchangeDate(now(), kept.zone)) return { intraday: kept.value };
          if (now() - checkedAt < intradayClosedTtlMs) return { intraday: kept.value };
        }
      }
      try {
        const sameZoneDay = !refresh && kept?.zone && kept.value.session === exchangeDate(now(), kept.zone);
        const quote = provider.intradayUsesQuote === false
          ? undefined
          : (sameZoneDay && kept?.value?.currency
            ? { symbol, currency: kept.value.currency }
            : (await readQuotes(new URLSearchParams({ provider: provider.id, symbols: symbol, ...(refresh && { refresh: '1' }) }), true)).items[0]);
        if (quote?.error === 'unknown symbol') throw new MarketsError('unknown symbol', 404);
        const raw = await provider.intraday(symbol, quote, { refresh, saved: refresh ? undefined : kept });
        const value = intradayAnswer(raw);
        const bars = Array.isArray(raw?._bars) ? raw._bars
          : value.points.map(p => ({ time: p.t, close: p.close }));
        const zone = raw?._zone && typeof raw._zone === 'object' ? raw._zone : kept?.zone;
        const checked = now();
        const at = Date.parse(value.asOf) || checked;
        saveCached(intradays, 'intraday', key, { at, checkedAt: checked, value, bars, ...(zone && { zone }) });
        return { intraday: value };
      } catch (error) {
        const failure = error instanceof MarketsError ? error : new MarketsError('failed', 502);
        log(`[markets] ${provider.id} intraday failed: ${failure.code}`);
        if (kept && now() - (kept.checkedAt ?? kept.at) < diskStaleMs) {
          return { intraday: kept.value, stale: { error: failure.code } };
        }
        throw failure;
      }
    });
  }

  let offeredAt = -Infinity, offeredValue = null, offeredPending = null;
  async function offered() {
    if (settingsConfig.enabled === true) return true;
    if (offeredValue !== null && now() - offeredAt < 5 * 60_000) return offeredValue;
    offeredPending ??= Promise.all(list.map(provider => Promise.resolve(provider.available?.() ?? true).catch(() => false)))
      .then(all => { offeredValue = all.some(Boolean); offeredAt = now(); return offeredValue; })
      .finally(() => { offeredPending = null; });
    // The first answer waits for the check; later ones answer the kept value while a re-check runs.
    return offeredValue === null ? offeredPending : offeredValue;
  }

  return {
    routes: {
      'GET /api/markets/settings': () => settingsAnswer(),
      'POST /api/markets/settings': (_query, body) => {
        // Serialize the read and the write together so two clients editing different lists keep both edits.
        const change = writing.then(() => changeSettings(body));
        writing = change.catch(() => {});
        return change;
      },
      'GET /api/markets/quotes': query => readQuotes(query),
      'GET /api/markets/detail': query => readDetail(query),
      'GET /api/markets/lookup': async query => {
        const text = query.get('q')?.trim() ?? '';
        if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’/&-]{0,78}$/u.test(text)) throw new MarketsError('bad request', 400);
        const provider = chosen(query, await load());
        try {
          if (typeof provider.lookup !== 'function') throw new MarketsError('not-supported', 404);
          const rows = await provider.lookup(text);
          log('[markets lookup] ' + JSON.stringify({ provider: provider.id, query: text, count: rows.length, error: 'none' }));
          return rows;
        } catch (error) {
          log('[markets lookup] ' + JSON.stringify({ provider: provider.id, query: text, count: 0,
            error: error instanceof MarketsError ? error.code : 'failed' }));
          throw error;
        }
      },
      'GET /api/markets/company': query => readCompany(query),
      'GET /api/markets/intraday': query => readIntraday(query),
    },
    // { providers } for GET /api/capabilities, or null when no provider is usable on this PC.
    async capabilities() {
      return await offered() ? { providers: list.map(describe) } : null;
    },
    warm() { void offered().catch(() => {}); },
    close() { for (const provider of list) provider.close?.(); },
    flushCache: () => disk.flush(),
    cacheDir: disk.dir,
    // The live field check (scripts/markets-fields.mjs): the provider's field metadata, when it has any.
    provider: id => byId.get(id) ?? null,
  };
}

// The chart contract (docs/markets.md 'Intraday chart'). Provider notes used by the live check stay off the wire.
const INTRADAY_KEYS = ['symbol', 'source', 'asOf', 'delayNote', 'currency', 'session', 'live', 'intervalMin', 'points',
  'previousClose', 'open', 'high', 'low', 'last'];
function intradayAnswer(value) {
  if (!value || typeof value !== 'object' || typeof value.symbol !== 'string' || typeof value.session !== 'string'
    || typeof value.live !== 'boolean' || !Array.isArray(value.points)) throw new MarketsError('failed', 502);
  const view = {};
  for (const key of INTRADAY_KEYS) if (value[key] !== undefined) view[key] = value[key];
  return view;
}
function positive(value, fallback) {
  return Number.isInteger(value) && value > 0 && value <= 30 * 86_400_000 ? value : fallback;
}
function unique(values) {
  return [...new Set(values)];
}
// The answer's data time: the oldest asOf among the rows shown (a cached row is older than a fresh one).
function oldestAsOf(items, now) {
  const times = items.map(item => Date.parse(item?.asOf ?? '')).filter(Number.isFinite);
  return new Date(times.length ? Math.min(...times) : now()).toISOString();
}
// Windows can refuse a rename for a moment while another process (an indexer, an antivirus scan) has the file open.
async function renameRetry(from, to) {
  for (let attempt = 0; ; attempt++) {
    try { await rename(from, to); return; }
    catch (error) {
      if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error?.code)) throw error;
      await new Promise(resolve => setTimeout(resolve, 50 * (attempt + 1)));
    }
  }
}
