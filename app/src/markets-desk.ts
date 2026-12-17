import type { MarketQuotaInfo, MarketReadOptions, MarketsSource } from './markets';
import type { MarketQuote, MarketsProviderInfo, MarketsSettings } from './markets-contract';
import type { MarketsCache } from './markets-cache';
import { createTwelveDataReader, TWELVE_DATA, TWELVE_DATA_DELAY, twelveDataSymbol } from './markets-twelve-data';
import { createFmpReader, FMP, FMP_DEFAULT_WATCHLIST, FMP_DELAY, FMP_NAME, FMP_SOURCE } from './markets-fmp';
import { COMBINED, COMBINED_MAX, combinedSymbol, createCombinedReader } from './markets-combined';
import { maskApiKey } from './phone-key-field';
import type { sampleMarkets } from './markets-demo';
import { rankedMarketMatches, resolveMarketLookup, type MarketLookup, type MarketLookupTrace, type MarketMatch } from './markets-lookup';
import { createVoiceMarketDirectory, phoneticMarketLookups } from './markets-voice-directory';

type Storage = { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
const SOURCE = 'markets-source';
const PHONE_LIST = 'markets-phone-list';
const TWELVE_LIST = 'markets-twelve-list', TWELVE_KEY = 'markets-twelve-key', TWELVE_RATE = 'markets-twelve-rate';
const FMP_LIST = 'markets-fmp-list', FMP_KEY = 'markets-fmp-key', FMP_RATE = 'markets-fmp-rate';
const COMBINED_LIST = 'markets-combined-list';
const BRIDGE_PROVIDERS = ['bloomberg', 'capital-iq-mock'];

const twelveInfo: MarketsProviderInfo = {
  id: TWELVE_DATA, name: 'Twelve Data', source: 'Twelve Data', delayNote: TWELVE_DATA_DELAY, where: 'phone', intraday: true,
};
const fmpInfo: MarketsProviderInfo = {
  id: FMP, name: FMP_NAME, source: FMP_SOURCE, delayNote: FMP_DELAY, where: 'phone', company: true, intraday: true,
};

export const isPhoneMarketsProvider = (id: string | undefined): boolean => id === TWELVE_DATA || id === FMP || id === COMBINED;

export const activePhoneProviders = (id: string | undefined) => ({
  twelve: id === TWELVE_DATA || id === COMBINED,
  fmp: id === FMP || id === COMBINED,
});

export const phoneProviderFrom = (twelve: boolean, fmp: boolean): string | null =>
  twelve && fmp ? COMBINED : twelve ? TWELVE_DATA : fmp ? FMP : null;

// A new user, and a saved Yahoo or Demo choice, load as Twelve Data + FMP.
export function savedMarketProvider(saved: string | undefined): string {
  if (!saved || saved === 'yahoo' || saved === 'demo') return COMBINED;
  return saved;
}

export const phoneMarketsModules = <T extends string>(modules: T[], phoneSelected: boolean): (T | 'markets')[] =>
  phoneSelected && !modules.some(module => module === 'markets') ? [...modules, 'markets'] : modules;

export function createDeskMarkets(storage: Storage, bridge: MarketsSource, bridgeOffersMarkets: () => boolean,
  request: typeof fetch = fetch, now = Date.now, initialCache?: MarketsCache) {
  let cache = initialCache;
  const twelveReader = createTwelveDataReader(request, now, { load: () => storage.get(TWELVE_RATE), save: value => storage.set(TWELVE_RATE, value) }, cache);
  const fmpReader = createFmpReader(request, now, { load: () => storage.get(FMP_RATE), save: value => storage.set(FMP_RATE, value) }, cache);
  const combinedReader = createCombinedReader(twelveReader, fmpReader, now);
  let provider: string = COMBINED;
  let chosen = false;
  let sample: typeof sampleMarkets | undefined;
  let bridgeProviders: (() => MarketsProviderInfo[]) | undefined;
  let twelveKey = '';
  let fmpKey = '';
  let voiceDirectory: ReturnType<typeof createVoiceMarketDirectory> | undefined;
  // Keep the saved choice while its source is usable. The fallback follows the keys on this phone.
  const selectedProvider = () => {
    if (!sample) return provider;
    const auto = phoneProviderFrom(!!twelveKey, !!fmpKey);
    if (chosen && (provider === auto || provider === TWELVE_DATA && twelveKey || provider === FMP && fmpKey)) return provider;
    if (chosen && BRIDGE_PROVIDERS.includes(provider) && bridgeOffersMarkets() && bridgeProviders?.().some(p => p.id === provider)) return provider;
    return auto ?? 'demo';
  };
  // All three phone radios share a watchlist. Each bridge provider keeps its own.
  let phoneList = [...FMP_DEFAULT_WATCHLIST];

  const bothKeysSaved = () => !!twelveKey && !!fmpKey;

  function parseSymbols(entries: unknown[], check: (text: string) => string | null, max: number): string[] {
    const result = entries.map(value => typeof value === 'string' ? check(value) : null);
    if (result.some(value => value === null)) throw new Error('bad symbol');
    return [...new Set(result as string[])].slice(0, max);
  }

  function parseLenient(raw: string): string[] {
    if (!raw) return [];
    try {
      const entries: unknown = JSON.parse(raw);
      if (!Array.isArray(entries)) return [];
      return entries.map(v => typeof v === 'string' ? combinedSymbol(v) : null).filter((v): v is string => !!v);
    } catch { return []; }
  }

  async function init(nextCache?: MarketsCache) {
    if (nextCache) {
      cache = nextCache;
      twelveReader.attachCache(nextCache);
      fmpReader.attachCache(nextCache);
    }
    if (cache) voiceDirectory = createVoiceMarketDirectory(cache, request, now);
    const [saved, savedTwelveKey, savedFmpKey, savedPhoneList, savedTwelveList, savedFmpList, savedCombinedList] = await Promise.all([
      storage.get(SOURCE).catch(() => ''),
      storage.get(TWELVE_KEY).catch(() => ''),
      storage.get(FMP_KEY).catch(() => ''),
      storage.get(PHONE_LIST).catch(() => ''),
      storage.get(TWELVE_LIST).catch(() => ''),
      storage.get(FMP_LIST).catch(() => ''),
      storage.get(COMBINED_LIST).catch(() => ''),
      twelveReader.load(),
      fmpReader.load(),
    ]);
    provider = savedMarketProvider(saved);
    chosen = !!saved && saved === provider;
    if (saved && saved !== provider) {
      try { await storage.set(SOURCE, provider); } catch { /* The next launch maps the old value again. */ }
    }
    twelveKey = savedTwelveKey;
    fmpKey = savedFmpKey;
    if (savedPhoneList) {
      try {
        const entries: unknown = JSON.parse(savedPhoneList);
        if (Array.isArray(entries)) phoneList = parseSymbols(entries, combinedSymbol, COMBINED_MAX);
      } catch { /* Use defaults if storage is unreadable. */ }
    } else {
      // Migrate legacy separate phone watchlists into one union, in Twelve Data list order first.
      const legacy = [
        ...parseLenient(savedTwelveList),
        ...parseLenient(savedCombinedList),
        ...parseLenient(savedFmpList),
      ];
      if (legacy.length) {
        phoneList = [...new Set(legacy)].slice(0, COMBINED_MAX);
        try { await storage.set(PHONE_LIST, JSON.stringify(phoneList)); } catch { /* Migrate again next launch. */ }
      }
    }
    // The phone sources' watchlist is known now; a bridge source's list arrives with the first settings() read.
    cache?.setWatchlists({ [TWELVE_DATA]: [...phoneList], [FMP]: [...phoneList], [COMBINED]: [...phoneList] });
  }

  async function write(name: string, value: string, target = provider) {
    try { await storage.set(name, value); }
    catch { throw new Error(target === FMP ? 'fmp-storage' : 'twelve-storage'); }
  }

  function needBridge() {
    if (!bridgeOffersMarkets()) throw new Error('markets-needs-bridge');
    return bridge;
  }

  async function settings(): Promise<MarketsSettings> {
    const remote = bridgeOffersMarkets() ? await bridge.settings().catch(() => undefined) : undefined;
    const offered = (remote?.providers ?? []).filter(item => item.id !== 'yahoo' && item.id !== 'demo');
    const active = offered.some(item => item.id === provider);
    if (!sample && !isPhoneMarketsProvider(provider) && (!BRIDGE_PROVIDERS.includes(provider) || (remote && !active))) provider = COMBINED;
    const selected = selectedProvider();
    const watchlist = selected === 'demo' && sample ? sample.watchlist() : isPhoneMarketsProvider(selected) ? [...phoneList]
      : remote?.watchlists?.[selected] ?? (remote?.provider === selected ? remote.watchlist : []);
    const watchlists = { ...remote?.watchlists, [TWELVE_DATA]: [...phoneList], [FMP]: [...phoneList], [COMBINED]: [...phoneList] };
    // The phone's Markets cache keeps watchlist securities only (docs/markets.md 'Markets cache').
    cache?.setWatchlists(watchlists);
    return {
      ok: true, provider: selected, watchlist,
      watchlists,
      providers: [...offered, twelveInfo, fmpInfo],
      max: isPhoneMarketsProvider(selected) ? COMBINED_MAX : active ? remote?.max ?? 0 : 0,
    };
  }

  function envelope(info: MarketsProviderInfo, items: MarketQuote[]) {
    const times = items.filter(item => item.last !== undefined && item.asOf).map(item => item.asOf!);
    const error = items.find(item => item.cached && item.error)?.error;
    const dailyLimitReset = items.find(item => item.dailyLimitReset)?.dailyLimitReset;
    return {
      ok: true as const, provider: info.id, source: info.source, delayNote: info.delayNote,
      asOf: times.sort()[0] ?? '', ...(error && { stale: { error } }), ...(dailyLimitReset && { dailyLimitReset }),
    };
  }

  const source: MarketsSource = {
    settings,
    async lookup(request, selected = selectedProvider()) {
      if (selected === 'demo' && sample) return sample.lookup();
      if (selected === FMP) return fmpReader.lookup(request, fmpKey);
      if (selected === TWELVE_DATA) return twelveReader.lookup(request, twelveKey);
      if (selected === COMBINED) {
        // Prefer FMP's symbols when both phone providers are enabled, since FMP
        // serves this source's company pages. Only try Twelve Data if needed.
        const matches = fmpKey ? await fmpReader.lookup(request, fmpKey).catch(error => {
          if (!twelveKey) throw error;
          return [];
        }) : [];
        if (!twelveKey || rankedMarketMatches(request, matches).length) return matches;
        return twelveReader.lookup(request, twelveKey);
      }
      const remote = needBridge();
      if (!remote.lookup) throw new Error('not-supported');
      return remote.lookup(request, selected);
    },
    async saveSettings(change) {
      const next = change.provider ?? selectedProvider();
      if (next !== provider && !isPhoneMarketsProvider(next) && !(await settings()).providers.some(item => item.id === next)) {
        throw new Error('unknown provider');
      }
      if (change.watchlist) {
        if (next === 'demo' && sample) throw new Error('markets-needs-bridge');
        if (isPhoneMarketsProvider(next)) {
          const nextList = parseSymbols(change.watchlist, combinedSymbol, COMBINED_MAX);
          await write(PHONE_LIST, JSON.stringify(nextList), next);
          phoneList = nextList;
        } else await needBridge().saveSettings({ provider: next, watchlist: change.watchlist });
      }
      if (change.provider && (next !== provider || !chosen)) {
        await write(SOURCE, next, next);
        provider = next;
        chosen = true;
      }
      return settings();
    },
    async quotes(selected = selectedProvider(), options?: MarketReadOptions) {
      if (selected === 'demo' && sample) return sample.quotes();
      if (selected === TWELVE_DATA) {
        const items = await twelveReader.quotes(phoneList, twelveKey, options);
        return { ...envelope(twelveInfo, items), items };
      }
      if (selected === FMP) {
        const items = await fmpReader.quotes(phoneList, fmpKey, options);
        return { ...envelope(fmpInfo, items), items };
      }
      if (selected === COMBINED) {
        return combinedReader.quotes(phoneList, twelveKey, fmpKey, options);
      }
      return needBridge().quotes(selected, options);
    },
    // Company support comes from FMP / Twelve Data + FMP (phone) or Bloomberg on the bridge.
    async company(symbol, selected = selectedProvider(), options?: MarketReadOptions) {
      if (selected === 'demo' && sample) {
        const company = sample.company(symbol);
        if (company) return company;
        throw new Error('no data');
      }
      if (selected === FMP) return fmpReader.company(symbol, fmpKey, options);
      if (selected === COMBINED) return combinedReader.company(symbol, twelveKey, fmpKey, options);
      if (selected === TWELVE_DATA) throw new Error('company-needs-bloomberg');
      const remote = needBridge();
      if (!remote.company) throw new Error('company-needs-bloomberg');
      return remote.company(symbol, selected, options);
    },
    async detail(symbol, selected = selectedProvider(), options?: MarketReadOptions) {
      if (selected === 'demo' && sample) return sample.detail(symbol);
      if (selected === TWELVE_DATA) {
        if (twelveDataSymbol(symbol) !== symbol) throw new Error('bad symbol');
        const [quote] = await twelveReader.quotes([symbol], twelveKey, options);
        return { ...envelope(twelveInfo, [quote]), symbol, quote };
      }
      if (selected === FMP) return fmpReader.detail(symbol, fmpKey, options);
      if (selected === COMBINED) return combinedReader.detail(symbol, twelveKey, fmpKey, options);
      return needBridge().detail(symbol, selected, options);
    },
    async intraday(symbol, selected = selectedProvider(), options?: MarketReadOptions) {
      if (selected === 'demo' && sample) {
        const intraday = sample.intraday(symbol);
        if (intraday) return intraday;
        throw new Error('not-supported');
      }
      if (selected === TWELVE_DATA) return twelveReader.intraday(symbol, twelveKey, options);
      if (selected === FMP) return fmpReader.intraday(symbol, fmpKey, options);
      if (selected === COMBINED) return combinedReader.intraday(symbol, twelveKey, fmpKey, options);
      const remote = needBridge();
      if (!remote.intraday) throw new Error('not-supported');
      return remote.intraday(symbol, selected, options);
    },
    async daily(symbol, selected = selectedProvider(), options?: MarketReadOptions) {
      if (selected === 'demo' && sample) {
        const daily = sample.daily(symbol);
        if (daily) return daily;
        throw new Error('not-supported');
      }
      if (selected === TWELVE_DATA) return twelveReader.daily(symbol, twelveKey, options);
      if (selected === FMP) return fmpReader.daily(symbol, fmpKey, options);
      if (selected === COMBINED) return combinedReader.daily(symbol, twelveKey, fmpKey, options);
      const remote = needBridge();
      if (!remote.daily) throw new Error('not-supported');
      return remote.daily(symbol, selected, options);
    },
  };

  function stockProviders(selected: string) {
    if (selected === 'demo') return ['demo'];
    return [...new Set([selected, ...(fmpKey ? [FMP] : []), ...(twelveKey ? [TWELVE_DATA] : []),
      ...(bridgeOffersMarkets() && bridgeProviders?.().some(item => item.id === 'bloomberg') ? ['bloomberg'] : [])])]
      .filter(id => selected !== COMBINED || id !== FMP && id !== TWELVE_DATA);
  }

  const recentKey = (id: string) => 'voice-recent:' + id;
  const recent = (id: string) => cache?.getJson<MarketMatch[]>(recentKey(id)) ?? [];
  const watchlist = (id: string) => {
    if (id === 'demo') return [];
    const quotes = cache?.getWatchlist(id)?.items ?? [];
    const rows = isPhoneMarketsProvider(id) ? phoneList.map(symbol => quotes.find(row => row.symbol === symbol) ?? { symbol }) : quotes;
    return rows.map(({ symbol, name }) => ({ symbol, name: name ?? symbol }));
  };

  return {
    init,
    source,
    spokenPreferredProvider: () => chosen ? provider : selectedProvider(),
    stockProviders,
    stockSourceConfigured(id: string) {
      if (id === FMP) return !!fmpKey;
      if (id === TWELVE_DATA) return !!twelveKey;
      return bridgeOffersMarkets() && !!bridgeProviders?.().some(item => item.id === id);
    },
    stockVocabulary(id: string) {
      return [...watchlist(id), ...recent(id)];
    },
    recordStockOpen(id: string, match: MarketMatch) {
      if (id === 'demo') return;
      cache?.setJson(recentKey(id), [match, ...recent(id).filter(item => item.symbol !== match.symbol)].slice(0, 30));
    },
    async lookupSpoken(lookup: MarketLookup, selected: string, active: () => boolean, trace: (event: MarketLookupTrace) => void,
      visible: readonly MarketMatch[] = []) {
      const ids = stockProviders(selected);
      const remote = ids.includes('bloomberg') ? await bridge.settings?.().catch(() => undefined) : undefined;
      const lists = (id: string) => remote?.watchlists?.[id]?.map(symbol => ({ symbol,
        name: [...visible, ...watchlist(id)].find(row => row.symbol === symbol)?.name ?? symbol })) ?? watchlist(id);
      let downloaded: Promise<unknown> | undefined;
      return resolveMarketLookup(lookup, ids.map(id => ({
        id,
        search: request => source.lookup!(request, id),
        verify: async symbol => {
          const row = id === FMP ? (await fmpReader.quotes([symbol], fmpKey))[0]
            : id === TWELVE_DATA ? (await twelveReader.quotes([symbol], twelveKey))[0]
            : id === COMBINED ? (await combinedReader.quotes([symbol], twelveKey, fmpKey)).items[0]
            : id === 'bloomberg' ? await needBridge().lookupQuote?.(symbol, id) : undefined;
          if (row?.error) throw new Error(row.error);
          if (row?.symbol === symbol && (row.name || Number.isFinite(row.last))) return { symbol, name: row.name ?? symbol };
        },
      })), trace, active, {
        preferences: id => ({ watchlist: [...lists(id), ...(id === selected ? visible : [])].map(item => item.symbol),
          recent: recent(id).map(item => item.symbol) }),
        phonetic: async (request, hasLiteral) => {
          if (!active() || selected === 'demo') return [];
          const context = [...visible, ...lists(selected), ...recent(selected)];
          const local = phoneticMarketLookups(request, hasLiteral ? [] : voiceDirectory?.rows() ?? [], context);
          if (hasLiteral) return local;
          downloaded ??= voiceDirectory?.warm(request.exchange);
          // Cached results are usable while the monthly refresh runs.
          if (local.length || !downloaded) return local;
          await downloaded;
          return active() ? phoneticMarketLookups(request, voiceDirectory?.rows() ?? [], context) : [];
        },
      });
    },
    selectedProvider,
    automaticSource: () => !chosen || selectedProvider() !== provider,
    useAutomaticSource(demo: typeof sampleMarkets, offered: () => MarketsProviderInfo[]) {
      sample = demo;
      bridgeProviders = offered;
    },
    // The HUD home (2026-12-11, app/src/hud-home/hud-feed.ts): quotes for symbols the user did not put on a watchlist
    // (its index dials and ticker boxes), through the selected source's own readers, so the HUD shares their caches,
    // rate limits and credit counters. A phone source without its key gives nothing; a bridge source (Bloomberg) is
    // read one symbol at a time through its detail route. A symbol that fails comes back with its error.
    async quotesFor(symbols: string[], selected = selectedProvider()): Promise<MarketQuote[]> {
      if (!symbols.length) return [];
      if (selected === 'demo' && sample) return [];
      if (selected === TWELVE_DATA) return twelveKey ? twelveReader.quotes(symbols, twelveKey) : [];
      if (selected === FMP) return fmpKey ? fmpReader.quotes(symbols, fmpKey) : [];
      if (selected === COMBINED) return twelveKey || fmpKey ? (await combinedReader.quotes(symbols, twelveKey, fmpKey)).items : [];
      const remote = needBridge();
      return Promise.all(symbols.map(symbol => remote.detail(symbol, selected).then(answer => answer.quote,
        error => ({ symbol, error: (error as Error)?.message || 'failed' }) as MarketQuote)));
    },
    phoneSelected: () => isPhoneMarketsProvider(selectedProvider()) && !!(twelveKey || fmpKey),
    keySaved: (id = provider) => (id === COMBINED ? bothKeysSaved() : id === FMP ? !!fmpKey : !!twelveKey),
    keyHint: (id = provider) => maskApiKey(id === FMP ? fmpKey : twelveKey),
    creditsToday: (id = provider) => (id === FMP ? fmpReader.callsToday() : twelveReader.creditsToday()),
    quota(id = selectedProvider()): MarketQuotaInfo[] {
      if (id === FMP) return fmpKey ? [fmpReader.quotaInfo()] : [];
      if (id === TWELVE_DATA) return twelveKey ? [twelveReader.quotaInfo()] : [];
      if (id === COMBINED) {
        const list: MarketQuotaInfo[] = [];
        if (twelveKey) list.push(twelveReader.quotaInfo());
        if (fmpKey) list.push(fmpReader.quotaInfo());
        return list;
      }
      return [];
    },
    async saveKey(value: string, id = provider) {
      const clean = value.trim();
      if (id === FMP) {
        await write(FMP_KEY, clean, FMP);
        fmpKey = clean;
        fmpReader.clear();
        combinedReader.clear();
        cache?.clearProviderViews(COMBINED);
      } else {
        await write(TWELVE_KEY, clean, TWELVE_DATA);
        twelveKey = clean;
        twelveReader.clear();
        combinedReader.clear();
        cache?.clearProviderViews(COMBINED);
      }
    },
  };
}
