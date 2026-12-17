// Phone persistence and background top-up for Markets (2026-12-11; docs/markets.md).
//
// Two pieces live here, both pure and storage-injected so Node tests drive them with fake IndexedDB and fake timers:
// 1. MarketsCache: IndexedDB-backed key-value cache ('hud-desk-markets-cache') with a synchronous in-memory mirror
//    hydrated on open(). The shared Markets cache policy applies (app/src/markets-cache-policy.mjs; docs/markets.md
//    'Markets cache', 2026-12-18), the same as the PC bridge's cache for Bloomberg:
//    - security data (keys `fmp:`, `twelve:`, `view:sec:`) reaches IndexedDB only for watchlist securities
//      (setWatchlists); any other security stays in memory for the session;
//    - a security removed from the watchlist has its stored entries deleted at once;
//    - dated rows older than CACHE_HISTORY_YEARS (5) are dropped on write and at open;
//    - no age- or size-based eviction of watchlist data. MARKETS_CACHE_LIMIT_BYTES is only a guard against the
//      WebView storage quota: over it, a new entry is kept in memory instead of evicting a watchlist entry;
//    - provider data survives app releases (MARKETS_CACHE_SCHEMA); view snapshots stay tied to the app version.
//    Holds both:
//    - provider caches for FMP and Twelve Data (quotes with their time, profiles, UTC-day fundamentals/estimates,
//      index daily history, and unthinned intraday bars for incremental appends);
//    - saved view snapshots per provider and symbol (watchlist quotes and ticker company/detail/chart views) so every
//      Markets screen opens at once from saved data with its data time while a fresh read runs in the background.
// 2. createMarketPrefetcher: modest background top-up after the watchlist opens — fetches company data for watchlist
//    tickers not yet saved today, one at a time, spaced at least 20 s apart (at most 3/min), only while Markets is open,
//    stopping immediately on rate-limit, key, or offline errors.
import type { MarketQuotes, MarketSecurity } from './markets';
import { CACHE_HISTORY_YEARS, historyCutoff, pruneRows } from './markets-cache-policy.mjs';

declare const __APP_VERSION__: string;

export const MARKETS_CACHE_DB = 'hud-desk-markets-cache';
export const MARKETS_CACHE_STORE = 'kv';
// A guard against the WebView quota, not an eviction size: 30 watchlist securities with five years of data measure
// about 4 MB (tests/markets-phone-cache.test.mjs), and phone WebViews allow hundreds of MB to an origin.
export const MARKETS_CACHE_LIMIT_BYTES = 50 * 1024 * 1024;
// The format of provider data entries (fmp:, twelve:). Bump it when a stored provider shape changes; unlike view
// snapshots, provider data is not discarded by an app release.
export const MARKETS_CACHE_SCHEMA = 1;
export const MARKETS_PREFETCH_INITIAL_MS = 3_000;
export const MARKETS_PREFETCH_INTERVAL_MS = 20_000; // at most 3 tickers per minute

const INDEX_KEY = '__index__';
const utf8Bytes = (text: string) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).length : text.length * 2);

export interface MarketsCacheBackend {
  readonly name: 'indexeddb' | 'memory';
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

const idbReq = <T>(r: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
});

const idbDone = (tx: IDBTransaction): Promise<void> => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
});

export async function createMarketsIndexedDbBackend(factory: IDBFactory, name = MARKETS_CACHE_DB): Promise<MarketsCacheBackend> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = factory.open(name, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(MARKETS_CACHE_STORE)) {
        open.result.createObjectStore(MARKETS_CACHE_STORE);
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error('IndexedDB did not open'));
    open.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });
  const store = (mode: IDBTransactionMode) => {
    const tx = db.transaction(MARKETS_CACHE_STORE, mode);
    return { tx, store: tx.objectStore(MARKETS_CACHE_STORE) };
  };
  return {
    name: 'indexeddb',
    async get(key) {
      const { store: s } = store('readonly');
      const value = await idbReq(s.get(key));
      return typeof value === 'string' ? value : null;
    },
    async set(key, value) {
      const { tx, store: s } = store('readwrite');
      s.put(value, key);
      await idbDone(tx);
    },
    async remove(key) {
      const { tx, store: s } = store('readwrite');
      s.delete(key);
      await idbDone(tx);
    },
    async keys() {
      const { store: s } = store('readonly');
      return (await idbReq(s.getAllKeys())).filter((k): k is string => typeof k === 'string');
    },
  };
}

export function createMemoryMarketsCacheBackend(map = new Map<string, string>()): MarketsCacheBackend {
  return {
    name: 'memory',
    async get(key) { return map.get(key) ?? null; },
    async set(key, value) { map.set(key, value); },
    async remove(key) { map.delete(key); },
    async keys() { return [...map.keys()]; },
  };
}

async function checkMarketsBackend(backend: MarketsCacheBackend): Promise<boolean> {
  const key = '__check__';
  const sample = 'ok-markets-cache';
  try {
    await backend.set(key, sample);
    const same = (await backend.get(key)) === sample;
    await backend.remove(key);
    return same && (await backend.get(key)) === null;
  } catch {
    return false;
  }
}

export async function selectMarketsCacheBackend(env: { indexedDB?: IDBFactory | null } = {}): Promise<MarketsCacheBackend> {
  if (env.indexedDB) {
    try {
      const idb = await createMarketsIndexedDbBackend(env.indexedDB);
      if (await checkMarketsBackend(idb)) return idb;
    } catch { /* fall back to memory */ }
  }
  return createMemoryMarketsCacheBackend();
}

type IndexMeta = { bytes: number; updatedAt: number; accessedAt: number };
type StoredEntry = { appVersion?: string; schema?: number; value: unknown };
export type StoredIntradayBar = { t: string; close: number; open?: number; high?: number; low?: number };

// Provider data (fmp:, twelve:) carries the cache schema and survives app releases; everything else (view snapshots,
// recent lookups, the voice directory) stays tied to the app version that wrote it.
const providerKey = (key: string) => key.startsWith('fmp:') || key.startsWith('twelve:');
function stamp(key: string, value: unknown): StoredEntry {
  return providerKey(key) ? { schema: MARKETS_CACHE_SCHEMA, value } : { appVersion: __APP_VERSION__, value };
}
function readEntry(raw: string, key = ''): StoredEntry | undefined {
  try {
    const entry = JSON.parse(raw) as StoredEntry | null;
    // hasOwnProperty.call, not Object.hasOwn: older phone WebViews lack Object.hasOwn (AI Chat broke on it, 2026-12-07).
    if (!entry || !Object.prototype.hasOwnProperty.call(entry, 'value')) return undefined;
    if (providerKey(key) ? entry.schema === MARKETS_CACHE_SCHEMA : entry.appVersion === __APP_VERSION__) return entry;
  } catch { /* treat unreadable records as cache misses */ }
  return undefined;
}

// The security a key belongs to, or null for keys that are not per security. Keys end in the symbol:
// fmp:quote:AAPL, fmp:ep:inc-a:AAPL, twelve:daily:AAPL, view:sec:<provider>:company:AAPL.
export function securityOfKey(key: string): { provider: string | null; symbol: string } | null {
  if (key.startsWith('view:sec:')) {
    const parts = key.split(':');
    return parts.length >= 5 ? { provider: parts[2], symbol: parts.slice(4).join(':') } : null;
  }
  if (!providerKey(key)) return null;
  const symbol = key.slice(key.lastIndexOf(':') + 1);
  return symbol ? { provider: null, symbol } : null;
}

// A stored value without dated rows older than the cutoff: the value itself or its `data` (an FMP endpoint payload).
export function pruneStoredValue(value: unknown, cutoff: string): unknown {
  if (Array.isArray(value)) return pruneRows(value, cutoff);
  if (value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)) {
    const data = (value as { data: unknown[] }).data;
    const kept = pruneRows(data, cutoff);
    return kept.length === data.length ? value : { ...(value as object), data: kept };
  }
  return value;
}

export const utcDayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export class MarketsCache {
  private readonly mem = new Map<string, string>();
  private readonly index = new Map<string, IndexMeta>();
  // Entries kept for this session only: securities not on a watchlist, and entries over the quota guard.
  private readonly session = new Map<string, string>();
  // Watchlists by provider (setWatchlists); null until the first call: security data then waits in `session`.
  private lists: Map<string, Set<string>> | null = null;
  private allListed = new Set<string>();
  private backend: MarketsCacheBackend;
  private chain: Promise<unknown> = Promise.resolve();
  private usedBytesValue = 0;
  private initPromise: Promise<void> | null = null;
  private hydrated = false;

  constructor(
    backend: MarketsCacheBackend = createMemoryMarketsCacheBackend(),
    private readonly options: { limitBytes?: number; now?: () => number } = {},
  ) {
    this.backend = backend;
  }

  get limitBytes(): number {
    return this.options.limitBytes && this.options.limitBytes > 0 ? this.options.limitBytes : MARKETS_CACHE_LIMIT_BYTES;
  }

  get usedBytes(): number {
    return this.usedBytesValue;
  }

  get backendName(): 'indexeddb' | 'memory' {
    return this.backend.name;
  }

  get isReady(): boolean {
    return this.hydrated;
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  // Hydrate all persisted entries into the synchronous memory mirror. Safe to call multiple times.
  init(backendFactory?: () => Promise<MarketsCacheBackend>): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.enqueue(async () => {
      if (backendFactory) {
        try { this.backend = await backendFactory(); } catch { /* keep current backend */ }
      }
      const rawIndex = await this.backend.get(INDEX_KEY).catch(() => null);
      const parsed: Record<string, IndexMeta> = {};
      if (rawIndex) {
        try {
          const obj = JSON.parse(rawIndex) as Record<string, Partial<IndexMeta>>;
          if (obj && typeof obj === 'object') {
            for (const [key, meta] of Object.entries(obj)) {
              if (meta && Number.isFinite(meta.bytes) && (meta.bytes as number) >= 0) {
                parsed[key] = {
                  bytes: meta.bytes as number,
                  updatedAt: Number.isFinite(meta.updatedAt) ? meta.updatedAt as number : 0,
                  accessedAt: Number.isFinite(meta.accessedAt) ? meta.accessedAt as number : 0,
                };
              }
            }
          }
        } catch { /* rebuild empty index */ }
      }
      let total = 0;
      const keys = Object.keys(parsed);
      const values = await Promise.all(keys.map(key => this.backend.get(key).catch(() => null)));
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const value = values[i];
        if (typeof value !== 'string' || !readEntry(value, key)) continue;
        // Do not overwrite entries written synchronously before hydration completed.
        if (!this.mem.has(key)) {
          const bytes = utf8Bytes(value);
          this.mem.set(key, value);
          this.index.set(key, { ...parsed[key], bytes });
        }
      }
      // Recount exact bytes across all entries in memory.
      total = 0;
      for (const meta of this.index.values()) total += meta.bytes;
      this.usedBytesValue = total;
      this.hydrated = true;
      // The history window: rewrite entries holding rows that have aged past it since they were written.
      const cutoff = historyCutoff(this.now(), CACHE_HISTORY_YEARS);
      for (const key of [...this.mem.keys()]) {
        const entry = readEntry(this.mem.get(key)!, key);
        if (entry && pruneStoredValue(entry.value, cutoff) !== entry.value) this.rewrite(key, pruneStoredValue(entry.value, cutoff), entry);
      }
    });
    return this.initPromise;
  }

  // Replaces a stored entry's value in place (the prune at open), keeping its stamp and its place in the index.
  private rewrite(key: string, value: unknown, entry: StoredEntry): void {
    const raw = JSON.stringify({ ...entry, value });
    const bytes = utf8Bytes(raw);
    const meta = this.index.get(key);
    this.usedBytesValue += bytes - (meta?.bytes ?? 0);
    this.mem.set(key, raw);
    if (meta) meta.bytes = bytes;
    const indexSnapshot = JSON.stringify(Object.fromEntries(this.index.entries()));
    // Already inside the init chain: write directly (enqueue would wait for this very step).
    void this.backend.set(key, raw).then(() => this.backend.set(INDEX_KEY, indexSnapshot)).catch(() => undefined);
  }

  ready(): Promise<void> {
    return this.initPromise ?? Promise.resolve();
  }

  flush(): Promise<void> {
    return this.chain.then(() => undefined, () => undefined);
  }

  getJson<T>(key: string): T | undefined {
    const raw = this.mem.get(key) ?? this.session.get(key);
    if (raw === undefined) return undefined;
    const meta = this.index.get(key);
    if (meta) meta.accessedAt = this.now();
    return readEntry(raw, key)?.value as T | undefined;
  }

  // Is this key's security on a watchlist? null: not a per-security key (always kept); undefined: lists not known yet.
  private listed(key: string): boolean | null | undefined {
    const owner = securityOfKey(key);
    if (!owner) return null;
    if (!this.lists) return undefined;
    // A provider whose list is not known yet (the bridge is offline): its snapshots are neither written nor deleted.
    if (owner.provider !== null) return this.lists.has(owner.provider) ? this.lists.get(owner.provider)!.has(owner.symbol) : undefined;
    return this.allListed.has(owner.symbol);
  }

  // The watchlists by provider (app/src/markets-desk.ts settings()). Security data of a symbol that left every list is
  // deleted from IndexedDB at once; session entries of a symbol now listed are written.
  setWatchlists(watchlists: Record<string, readonly string[] | undefined>): void {
    const next = new Map<string, Set<string>>();
    for (const [provider, symbols] of Object.entries(watchlists ?? {})) {
      if (Array.isArray(symbols)) next.set(provider, new Set(symbols.filter((s): s is string => typeof s === 'string' && !!s)));
    }
    this.lists = next;
    this.allListed = new Set([...next.values()].flatMap(set => [...set]));
    for (const key of [...this.mem.keys()]) if (this.listed(key) === false) this.remove(key);
    for (const [key, raw] of [...this.session.entries()]) {
      if (this.listed(key) !== true) continue;
      const entry = readEntry(raw, key);
      this.session.delete(key);
      if (entry) this.setJson(key, entry.value);
    }
  }

  // Settings > Markets 'Cached on your phone: N securities, X MB': stored watchlist securities and IndexedDB bytes.
  stats(): { securities: number; bytes: number } {
    const symbols = new Set<string>();
    for (const key of this.mem.keys()) {
      const owner = securityOfKey(key);
      if (owner) symbols.add(owner.symbol);
    }
    return { securities: symbols.size, bytes: this.usedBytesValue };
  }

  setJson(key: string, value: unknown): boolean {
    if (key === INDEX_KEY) return false;
    let raw: string;
    const kept = pruneStoredValue(value, historyCutoff(this.now(), CACHE_HISTORY_YEARS));
    try { raw = JSON.stringify(stamp(key, kept)); } catch { return false; }
    // Not on a watchlist (or the lists are not known yet): this session only, and nothing of it in IndexedDB.
    if (this.listed(key) === false || this.listed(key) === undefined) {
      this.session.set(key, raw);
      if (this.index.has(key)) this.remove(key);
      return true;
    }
    const bytes = utf8Bytes(raw);
    const cap = this.limitBytes;
    const prev = this.index.get(key);
    const prevBytes = prev?.bytes ?? 0;
    const at = this.now();

    // The quota guard: only entries that are not watchlist security data (recent lookups, the voice directory) may
    // make room, oldest first. Watchlist data is never evicted; a write that still does not fit stays in memory.
    const evicted: string[] = [];
    let nextUsed = this.usedBytesValue - prevBytes + bytes;
    if (nextUsed > cap) {
      const candidates = [...this.index.entries()]
        .filter(([k]) => k !== key && this.listed(k) === null)
        .sort((a, b) => (a[1].accessedAt - b[1].accessedAt) || (a[1].updatedAt - b[1].updatedAt));
      let freed = 0;
      for (const [victim, meta] of candidates) {
        if (nextUsed <= cap) break;
        evicted.push(victim);
        this.mem.delete(victim);
        this.index.delete(victim);
        nextUsed -= meta.bytes;
        freed += meta.bytes;
      }
      if (nextUsed > cap) {
        // Still no room: the new value lives in memory, and an older stored copy of it is dropped so a reload never
        // shows the older one as current.
        if (prev) { evicted.push(key); this.mem.delete(key); this.index.delete(key); }
        this.usedBytesValue = Math.max(0, this.usedBytesValue - freed - prevBytes);
        this.session.set(key, raw);
        const snapshot = JSON.stringify(Object.fromEntries(this.index.entries()));
        void this.enqueue(async () => {
          for (const victim of evicted) await this.backend.remove(victim).catch(() => undefined);
          await this.backend.set(INDEX_KEY, snapshot).catch(() => undefined);
        });
        return true;
      }
    }
    this.session.delete(key);

    this.mem.set(key, raw);
    this.index.set(key, { bytes, updatedAt: at, accessedAt: at });
    this.usedBytesValue = nextUsed;

    const indexSnapshot = JSON.stringify(Object.fromEntries(this.index.entries()));
    void this.enqueue(async () => {
      try {
        await this.backend.set(key, raw);
        for (const victim of evicted) await this.backend.remove(victim).catch(() => undefined);
        await this.backend.set(INDEX_KEY, indexSnapshot);
      } catch { /* ignore storage quota/write errors; memory cache stays consistent */ }
    });
    return true;
  }

  remove(key: string): void {
    this.session.delete(key);
    const prev = this.index.get(key);
    if (!prev && !this.mem.has(key)) return;
    this.mem.delete(key);
    this.index.delete(key);
    this.usedBytesValue = Math.max(0, this.usedBytesValue - (prev?.bytes ?? 0));
    const indexSnapshot = JSON.stringify(Object.fromEntries(this.index.entries()));
    void this.enqueue(async () => {
      await this.backend.remove(key).catch(() => undefined);
      await this.backend.set(INDEX_KEY, indexSnapshot).catch(() => undefined);
    });
  }

  clearPrefix(prefix: string): void {
    const removed: string[] = [];
    for (const key of [...this.mem.keys()]) {
      if (key.startsWith(prefix)) {
        this.session.delete(key);
        const meta = this.index.get(key);
        this.mem.delete(key);
        this.index.delete(key);
        this.usedBytesValue = Math.max(0, this.usedBytesValue - (meta?.bytes ?? 0));
        removed.push(key);
      }
    }
    if (!removed.length) return;
    const indexSnapshot = JSON.stringify(Object.fromEntries(this.index.entries()));
    void this.enqueue(async () => {
      for (const key of removed) await this.backend.remove(key).catch(() => undefined);
      await this.backend.set(INDEX_KEY, indexSnapshot).catch(() => undefined);
    });
  }

  clearAll(): void {
    const removed = [...this.mem.keys()];
    this.session.clear();
    this.mem.clear();
    this.index.clear();
    this.usedBytesValue = 0;
    void this.enqueue(async () => {
      for (const key of removed) await this.backend.remove(key).catch(() => undefined);
      await this.backend.remove(INDEX_KEY).catch(() => undefined);
    });
  }

  entriesWithPrefix<T>(prefix: string): Array<{ key: string; value: T }> {
    const out: Array<{ key: string; value: T }> = [];
    for (const key of new Set([...this.mem.keys(), ...this.session.keys()])) {
      if (!key.startsWith(prefix)) continue;
      const value = this.getJson<T>(key);
      if (value !== undefined) out.push({ key, value });
    }
    return out;
  }

  // ---- View snapshots (saved-first UI across every provider) ----
  getWatchlist(provider: string): MarketQuotes | undefined {
    const saved = this.getJson<MarketQuotes>(`view:watchlist:${provider}`);
    if (!saved || !Array.isArray(saved.items) || !saved.items.length) return undefined;
    return saved;
  }

  setWatchlist(provider: string, answer: MarketQuotes): void {
    if (!provider || !answer || !Array.isArray(answer.items)) return;
    // Never overwrite good saved prices with an all-empty or stale-only failure snapshot.
    if (!answer.items.some(item => typeof item.last === 'number')) return;
    const clean: MarketQuotes = { ...answer, stale: undefined };
    this.setJson(`view:watchlist:${provider}`, clean);
  }

  getSecurity(provider: string, kind: 'company' | 'detail', symbol: string): MarketSecurity | undefined {
    const saved = this.getJson<MarketSecurity>(`view:sec:${provider}:${kind}:${symbol}`);
    if (!saved || 'error' in saved) return undefined;
    return saved;
  }

  setSecurity(provider: string, kind: 'company' | 'detail', symbol: string, result: MarketSecurity): void {
    if (!provider || !symbol || !result || 'error' in result) return;
    const clean: MarketSecurity = 'view' in result
      ? { ...result, view: { ...result.view, stale: undefined }, intradayError: undefined, dailyError: undefined, standInError: undefined }
      : { ...result, detail: { ...result.detail, stale: undefined }, intradayError: undefined, dailyError: undefined, standInError: undefined };
    this.setJson(`view:sec:${provider}:${kind}:${symbol}`, clean);
  }

  isCompanySavedToday(provider: string, symbol: string, time = this.now()): boolean {
    const saved = this.getSecurity(provider, 'company', symbol);
    if (!saved || !('view' in saved)) return false;
    const ms = Date.parse(saved.view.asOf);
    return Number.isFinite(ms) && utcDayOf(ms) === utcDayOf(time);
  }

  clearProviderViews(provider: string): void {
    this.remove(`view:watchlist:${provider}`);
    this.clearPrefix(`view:sec:${provider}:`);
  }
}

export function formatMarketTiming(view: string, savedMs: number | null, freshMs: number): string {
  const saved = savedMs === null ? '-' : `${Math.max(0, Math.round(savedMs))}ms`;
  const fresh = `${Math.max(0, Math.round(freshMs))}ms`;
  return `Markets ${view}: saved ${saved} / fresh ${fresh}`;
}

// ---- Modest background top-up (Requirement 4) ----
// Prefetches company data for watchlist tickers not yet saved today, one at a time, spaced at least
// intervalMs (default 20 s = at most 3/min), only while Markets is open.
const STOP_PREFETCH_ERRORS = new Set([
  'terminal-offline', 'not-logged-in', 'not-entitled', 'no-python', 'no-blpapi', 'markets-needs-bridge',
  'fmp-key-required', 'fmp-key-access', 'fmp-limit', 'fmp-storage',
  'twelve-key-required', 'twelve-key-access', 'twelve-limit', 'twelve-storage',
]);

export function shouldStopPrefetch(errorCode: string): boolean {
  return STOP_PREFETCH_ERRORS.has(errorCode)
    || errorCode.startsWith('fmp-daily:')
    || errorCode.startsWith('twelve-daily:');
}

export type MarketPrefetchTimers = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
};

export type MarketPrefetcherDeps = {
  isActive(): boolean;
  isBusy?(): boolean;
  isSavedToday(provider: string, symbol: string): boolean;
  isCandidate(symbol: string): boolean;
  fetchCompany(provider: string, symbol: string): Promise<void>;
  initialDelayMs?: number;
  intervalMs?: number;
  timers?: MarketPrefetchTimers;
};

export function createMarketPrefetcher(deps: MarketPrefetcherDeps) {
  const timers: MarketPrefetchTimers = deps.timers ?? {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: id => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
  };
  const initialDelayMs = deps.initialDelayMs ?? MARKETS_PREFETCH_INITIAL_MS;
  const intervalMs = deps.intervalMs ?? MARKETS_PREFETCH_INTERVAL_MS;
  let timer: unknown = null;
  let runId = 0;
  let running = false;
  let queue: string[] = [];
  let activeProvider = '';

  function clearTimer() {
    if (timer !== null) {
      timers.clearTimeout(timer);
      timer = null;
    }
  }

  function stop() {
    runId++;
    running = false;
    queue = [];
    activeProvider = '';
    clearTimer();
  }

  function scheduleNext(id: number, delay: number) {
    clearTimer();
    if (id !== runId || !queue.length || !deps.isActive()) return;
    timer = timers.setTimeout(() => {
      timer = null;
      void step(id);
    }, delay);
  }

  async function step(id: number) {
    if (id !== runId || running) return;
    if (!deps.isActive()) { stop(); return; }
    if (deps.isBusy?.()) {
      scheduleNext(id, intervalMs);
      return;
    }
    while (queue.length) {
      const symbol = queue.shift()!;
      if (!deps.isCandidate(symbol) || deps.isSavedToday(activeProvider, symbol)) continue;
      running = true;
      try {
        await deps.fetchCompany(activeProvider, symbol);
      } catch (error) {
        const code = ((error as Error)?.message || String(error)).trim();
        if (shouldStopPrefetch(code)) {
          running = false;
          stop();
          return;
        }
        // Single-symbol errors (e.g. fmp-plan / unknown symbol / not-supported) skip this ticker and continue pacing.
      } finally {
        running = false;
      }
      if (id !== runId) return;
      if (queue.length && deps.isActive()) scheduleNext(id, intervalMs);
      return;
    }
  }

  return {
    start(provider: string, symbols: readonly string[]) {
      stop();
      if (!provider || !symbols.length || !deps.isActive()) return;
      const pending = [...new Set(symbols)].filter(s => deps.isCandidate(s) && !deps.isSavedToday(provider, s));
      if (!pending.length) return;
      activeProvider = provider;
      queue = pending;
      const id = runId;
      scheduleNext(id, initialDelayMs);
    },
    stop,
    active: () => timer !== null || running,
  };
}
