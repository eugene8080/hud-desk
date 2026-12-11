import type { MarketsSource } from './markets';
import type { MarketQuote, MarketsProviderInfo, MarketsSettings } from './markets-contract';
import { createTwelveDataReader, TWELVE_DATA, TWELVE_DATA_DELAY, TWELVE_DATA_MAX, twelveDataSymbol } from './markets-twelve-data';
import { createFmpReader, FMP, FMP_DEFAULT_WATCHLIST, FMP_DELAY, FMP_MAX, FMP_NAME, FMP_SOURCE, fmpSymbol } from './markets-fmp';
import { COMBINED, COMBINED_MAX, combinedSymbol, createCombinedReader } from './markets-combined';

type Storage = { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
const SOURCE = 'markets-source';
const TWELVE_LIST = 'markets-twelve-list', TWELVE_KEY = 'markets-twelve-key', TWELVE_RATE = 'markets-twelve-rate';
const FMP_LIST = 'markets-fmp-list', FMP_KEY = 'markets-fmp-key', FMP_RATE = 'markets-fmp-rate';
const COMBINED_LIST = 'markets-combined-list';
const BLOOMBERG = 'bloomberg';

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
  request: typeof fetch = fetch, now = Date.now) {
  const twelveReader = createTwelveDataReader(request, now, { load: () => storage.get(TWELVE_RATE), save: value => storage.set(TWELVE_RATE, value) });
  const fmpReader = createFmpReader(request, now, { load: () => storage.get(FMP_RATE), save: value => storage.set(FMP_RATE, value) });
  const combinedReader = createCombinedReader(twelveReader, fmpReader, now);
  let provider: string = COMBINED;
  let twelveKey = '';
  let fmpKey = '';
  let twelveList = ['AAPL', 'MSFT'];
  let fmpList = [...FMP_DEFAULT_WATCHLIST];
  let combinedList = ['AAPL', 'MSFT'];
  let combinedListSaved = false;

  const bothKeysSaved = () => !!twelveKey && !!fmpKey;
  const activeCombinedList = () => (combinedListSaved ? combinedList : twelveList);

  function parseSymbols(entries: unknown[], check: (text: string) => string | null, max: number): string[] {
    const result = entries.map(value => typeof value === 'string' ? check(value) : null);
    if (result.some(value => value === null)) throw new Error('bad symbol');
    return [...new Set(result as string[])].slice(0, max);
  }

  async function init() {
    const [saved, savedTwelveKey, savedTwelveList, savedFmpKey, savedFmpList, savedCombinedList] = await Promise.all([
      storage.get(SOURCE).catch(() => ''),
      storage.get(TWELVE_KEY).catch(() => ''),
      storage.get(TWELVE_LIST).catch(() => ''),
      storage.get(FMP_KEY).catch(() => ''),
      storage.get(FMP_LIST).catch(() => ''),
      storage.get(COMBINED_LIST).catch(() => ''),
      twelveReader.load(),
      fmpReader.load(),
    ]);
    provider = savedMarketProvider(saved);
    if (saved && saved !== provider) {
      try { await storage.set(SOURCE, provider); } catch { /* The next launch maps the old value again. */ }
    }
    twelveKey = savedTwelveKey;
    fmpKey = savedFmpKey;
    try {
      const entries: unknown = JSON.parse(savedTwelveList);
      if (Array.isArray(entries)) twelveList = parseSymbols(entries, twelveDataSymbol, TWELVE_DATA_MAX);
    } catch { /* Use the initial watchlist if storage is unreadable. */ }
    try {
      const entries: unknown = JSON.parse(savedFmpList);
      if (Array.isArray(entries)) fmpList = parseSymbols(entries, fmpSymbol, FMP_MAX);
    } catch { /* Use the initial watchlist if storage is unreadable. */ }
    try {
      if (savedCombinedList) {
        const entries: unknown = JSON.parse(savedCombinedList);
        if (Array.isArray(entries)) {
          combinedList = parseSymbols(entries, combinedSymbol, COMBINED_MAX);
          combinedListSaved = true;
        }
      }
    } catch { /* Start combined list from Twelve Data when storage is unreadable. */ }
    if (!combinedListSaved) combinedList = [...twelveList];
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
    if (!isPhoneMarketsProvider(provider) && provider !== BLOOMBERG) provider = COMBINED;
    if (provider === BLOOMBERG && remote && !offered.some(item => item.id === BLOOMBERG)) provider = COMBINED;
    const active = offered.some(item => item.id === provider);
    const watchlist = provider === TWELVE_DATA ? [...twelveList]
      : provider === FMP ? [...fmpList]
      : provider === COMBINED ? [...activeCombinedList()]
      : remote?.watchlists?.[provider] ?? (remote?.provider === provider ? remote.watchlist : []);
    return {
      ok: true, provider, watchlist,
      watchlists: { ...remote?.watchlists, [TWELVE_DATA]: [...twelveList], [FMP]: [...fmpList], [COMBINED]: [...activeCombinedList()] },
      providers: [...offered, twelveInfo, fmpInfo],
      max: provider === TWELVE_DATA ? TWELVE_DATA_MAX : provider === FMP ? FMP_MAX : provider === COMBINED ? COMBINED_MAX : active ? remote?.max ?? 0 : 0,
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
    async saveSettings(change) {
      const next = change.provider ?? provider;
      if (next !== provider && !isPhoneMarketsProvider(next) && !(await settings()).providers.some(item => item.id === next)) {
        throw new Error('unknown provider');
      }
      if (change.watchlist) {
        if (next === TWELVE_DATA) {
          const nextList = parseSymbols(change.watchlist, twelveDataSymbol, TWELVE_DATA_MAX);
          await write(TWELVE_LIST, JSON.stringify(nextList), TWELVE_DATA);
          twelveList = nextList;
        } else if (next === FMP) {
          const nextList = parseSymbols(change.watchlist, fmpSymbol, FMP_MAX);
          await write(FMP_LIST, JSON.stringify(nextList), FMP);
          fmpList = nextList;
        } else if (next === COMBINED) {
          const nextList = parseSymbols(change.watchlist, combinedSymbol, COMBINED_MAX);
          await write(COMBINED_LIST, JSON.stringify(nextList), COMBINED);
          combinedList = nextList;
          combinedListSaved = true;
        } else await needBridge().saveSettings({ provider: next, watchlist: change.watchlist });
      } else if (next === COMBINED && next !== provider) {
        // Switching on the second phone source keeps the watchlist that was showing.
        const kept = provider === FMP ? fmpList : provider === TWELVE_DATA ? twelveList : activeCombinedList();
        const nextList = parseSymbols(kept, combinedSymbol, COMBINED_MAX);
        await write(COMBINED_LIST, JSON.stringify(nextList), COMBINED);
        combinedList = nextList;
        combinedListSaved = true;
      }
      if (next !== provider) {
        await write(SOURCE, next, next);
        provider = next;
      }
      return settings();
    },
    async quotes(selected = provider) {
      if (selected === TWELVE_DATA) {
        const items = await twelveReader.quotes(twelveList, twelveKey);
        return { ...envelope(twelveInfo, items), items };
      }
      if (selected === FMP) {
        const items = await fmpReader.quotes(fmpList, fmpKey);
        return { ...envelope(fmpInfo, items), items };
      }
      if (selected === COMBINED) {
        return combinedReader.quotes(activeCombinedList(), twelveKey, fmpKey);
      }
      return needBridge().quotes(selected);
    },
    // Company support comes from FMP / Twelve Data + FMP (phone) or Bloomberg on the bridge.
    async company(symbol, selected = provider) {
      if (selected === FMP) return fmpReader.company(symbol, fmpKey);
      if (selected === COMBINED) return combinedReader.company(symbol, twelveKey, fmpKey);
      if (selected === TWELVE_DATA) throw new Error('company-needs-bloomberg');
      const remote = needBridge();
      if (!remote.company) throw new Error('company-needs-bloomberg');
      return remote.company(symbol, selected);
    },
    async detail(symbol, selected = provider) {
      if (selected === TWELVE_DATA) {
        if (twelveDataSymbol(symbol) !== symbol) throw new Error('bad symbol');
        const [quote] = await twelveReader.quotes([symbol], twelveKey);
        return { ...envelope(twelveInfo, [quote]), symbol, quote };
      }
      if (selected === FMP) return fmpReader.detail(symbol, fmpKey);
      if (selected === COMBINED) return combinedReader.detail(symbol, twelveKey, fmpKey);
      return needBridge().detail(symbol, selected);
    },
    async intraday(symbol, selected = provider) {
      if (selected === TWELVE_DATA) return twelveReader.intraday(symbol, twelveKey);
      if (selected === FMP) return fmpReader.intraday(symbol, fmpKey);
      if (selected === COMBINED) return combinedReader.intraday(symbol, twelveKey, fmpKey);
      const remote = needBridge();
      if (!remote.intraday) throw new Error('not-supported');
      return remote.intraday(symbol, selected);
    },
    async daily(symbol, selected = provider) {
      if (selected === TWELVE_DATA) return twelveReader.daily(symbol, twelveKey);
      if (selected === FMP) return fmpReader.daily(symbol, fmpKey);
      if (selected === COMBINED) return combinedReader.daily(symbol, twelveKey, fmpKey);
      const remote = needBridge();
      if (!remote.daily) throw new Error('not-supported');
      return remote.daily(symbol, selected);
    },
  };

  return {
    init,
    source,
    selectedProvider: () => provider,
    // A phone source counts once any phone key is saved. Twelve Data + FMP is every new user's choice, so without
    // this a phone with no keys would offer (and start on) an empty Markets module even with no PC. With one key saved
    // the module is offered and names the key the chosen radio still needs.
    phoneSelected: () => isPhoneMarketsProvider(provider) && !!(twelveKey || fmpKey),
    keySaved: (id = provider) => (id === COMBINED ? bothKeysSaved() : id === FMP ? !!fmpKey : !!twelveKey),
    creditsToday: (id = provider) => (id === FMP ? fmpReader.callsToday() : twelveReader.creditsToday()),
    async saveKey(value: string, id = provider) {
      const clean = value.trim();
      if (id === FMP) {
        await write(FMP_KEY, clean, FMP);
        fmpKey = clean;
        fmpReader.clear();
        combinedReader.clear();
      } else {
        await write(TWELVE_KEY, clean, TWELVE_DATA);
        twelveKey = clean;
        twelveReader.clear();
        combinedReader.clear();
      }
    },
  };
}
