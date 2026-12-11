import type { MarketsSource } from './markets';
import type { MarketQuote, MarketsProviderInfo, MarketsSettings } from './markets-contract';
import { createTwelveDataReader, TWELVE_DATA, TWELVE_DATA_DELAY, TWELVE_DATA_MAX, twelveDataSymbol } from './markets-twelve-data';

type Storage = { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
const SOURCE = 'markets-source', LIST = 'markets-twelve-list', KEY = 'markets-twelve-key', RATE = 'markets-twelve-rate';
const BLOOMBERG = 'bloomberg';
const phone: MarketsProviderInfo = { id: TWELVE_DATA, name: 'Twelve Data', source: 'Twelve Data', delayNote: TWELVE_DATA_DELAY, where: 'phone', intraday: true };
const pc: MarketsProviderInfo = { id: BLOOMBERG, name: 'Bloomberg', source: 'Bloomberg', delayNote: '', where: 'bridge' };

export const phoneMarketsModules = <T extends string>(modules: T[], phoneSelected: boolean): (T | 'markets')[] =>
  phoneSelected && !modules.some(module => module === 'markets') ? [...modules, 'markets'] : modules;

export function createDeskMarkets(storage: Storage, bridge: MarketsSource, bridgeOffersMarkets: () => boolean,
  request: typeof fetch = fetch, now = Date.now) {
  const reader = createTwelveDataReader(request, now, { load: () => storage.get(RATE), save: value => storage.set(RATE, value) });
  let provider: string = BLOOMBERG;
  let key = '';
  let list = ['AAPL', 'MSFT'];

  function symbols(entries: unknown[]): string[] {
    const result = entries.map(value => typeof value === 'string' ? twelveDataSymbol(value) : null);
    if (result.some(value => value === null)) throw new Error('bad symbol');
    return [...new Set(result as string[])].slice(0, TWELVE_DATA_MAX);
  }

  async function init() {
    const [saved, savedKey, savedList] = await Promise.all([
      storage.get(SOURCE).catch(() => ''),
      storage.get(KEY).catch(() => ''),
      storage.get(LIST).catch(() => ''),
      reader.load(),
    ]);
    provider = saved || BLOOMBERG;
    key = savedKey;
    try {
      const entries: unknown = JSON.parse(savedList);
      if (Array.isArray(entries)) list = symbols(entries);
    } catch { /* Use the initial watchlist if storage is unreadable. */ }
  }

  async function write(name: string, value: string) {
    try { await storage.set(name, value); }
    catch { throw new Error('twelve-storage'); }
  }

  function needBridge() {
    if (!bridgeOffersMarkets()) throw new Error('markets-needs-bridge');
    return bridge;
  }

  async function settings(): Promise<MarketsSettings> {
    const remote = bridgeOffersMarkets() ? await bridge.settings().catch(() => undefined) : undefined;
    const offered = remote?.providers?.length ? remote.providers : [pc];
    if (remote && provider !== TWELVE_DATA && !offered.some(item => item.id === provider)) provider = BLOOMBERG;
    const active = offered.some(item => item.id === provider);
    const watchlist = provider === TWELVE_DATA ? [...list]
      : remote?.watchlists?.[provider] ?? (remote?.provider === provider ? remote.watchlist : []);
    return {
      ok: true, provider, watchlist, watchlists: { ...remote?.watchlists, [TWELVE_DATA]: [...list] },
      providers: [...offered, phone],
      max: provider === TWELVE_DATA ? TWELVE_DATA_MAX : active ? remote?.max ?? 0 : 0,
    };
  }

  function envelope(items: MarketQuote[]) {
    const times = items.filter(item => item.last !== undefined && item.asOf).map(item => item.asOf!);
    const error = items.find(item => item.cached && item.error)?.error;
    const dailyLimitReset = items.find(item => item.dailyLimitReset)?.dailyLimitReset;
    return { ok: true as const, provider: TWELVE_DATA, source: phone.source, delayNote: phone.delayNote,
      asOf: times.sort()[0] ?? '', ...(error && { stale: { error } }), ...(dailyLimitReset && { dailyLimitReset }) };
  }

  const source: MarketsSource = {
    settings,
    async saveSettings(change) {
      const next = change.provider ?? provider;
      if (next !== provider && next !== TWELVE_DATA && !(await settings()).providers.some(item => item.id === next)) {
        throw new Error('unknown provider');
      }
      if (change.watchlist) {
        if (next === TWELVE_DATA) {
          const nextList = symbols(change.watchlist);
          await write(LIST, JSON.stringify(nextList));
          list = nextList;
        } else await needBridge().saveSettings({ provider: next, watchlist: change.watchlist });
      }
      if (next !== provider) {
        await write(SOURCE, next);
        provider = next;
      }
      return settings();
    },
    async quotes(selected = provider) {
      if (selected !== TWELVE_DATA) return needBridge().quotes(selected);
      const items = await reader.quotes(list, key);
      return { ...envelope(items), items };
    },
    // Company support comes from the selected bridge provider.
    async company(symbol, selected = provider) {
      if (selected === TWELVE_DATA) throw new Error('company-needs-bloomberg');
      const remote = needBridge();
      if (!remote.company) throw new Error('company-needs-bloomberg');
      return remote.company(symbol, selected);
    },
    async detail(symbol, selected = provider) {
      if (selected !== TWELVE_DATA) return needBridge().detail(symbol, selected);
      if (twelveDataSymbol(symbol) !== symbol) throw new Error('bad symbol');
      const [quote] = await reader.quotes([symbol], key);
      return { ...envelope([quote]), symbol, quote };
    },
    async intraday(symbol, selected = provider) {
      if (selected === TWELVE_DATA) return reader.intraday(symbol, key);
      const remote = needBridge();
      if (!remote.intraday) throw new Error('not-supported');
      return remote.intraday(symbol, selected);
    },
  };

  return {
    init,
    source,
    selectedProvider: () => provider,
    phoneSelected: () => provider === TWELVE_DATA,
    keySaved: () => !!key,
    creditsToday: () => reader.creditsToday(),
    async saveKey(value: string) {
      const clean = value.trim();
      await write(KEY, clean);
      key = clean;
      reader.clear();
    },
  };
}
