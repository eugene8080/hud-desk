// Reading without the PC (2026-12-07, worker reader-offline; docs/reader.md 'Reading without the PC').
// Eugene: "for my reading module in particular I want to be able to access these to read say while I'm on a plane or a
// subway where I have no internet access and no connection to my desktop ... basically they need to be saved to the phone".
//
// This module is the phone-side store: Reader documents (text, structure, place, bookmarks; never images), the News
// feeds' saved headlines, and the queue of places and bookmarks made while the bridge was away. It has no UI and makes no
// call to the bridge (offline-sync.ts does that), so a test can drive it with a fake IndexedDB and a fake SDK storage.
//
// Backends (one small interface, so the backend can change):
//  - IndexedDB of the Even app's WebView: asked to persist (navigator.storage.persist()), its quota read with
//    navigator.storage.estimate(). It is used only after a write / read / delete check of its own passes.
//  - The SDK's bridge.setLocalStorage(key, value): string values, stored by the Even app. The SDK documents no size limit,
//    so a value is cut into chunks; the chunk size is found by a test on the phone (probeChunkChars) and kept, and the
//    default below is the safe size until that test has run. Used when IndexedDB is missing or fails its check.
// Documents on the phone are in the Even app's storage on the phone: nothing leaves it (docs/reader.md 'Privacy').

import type { NewsFeed, NewsHeadline, ReaderBookmark, ReaderDocument, ReaderEngine, ReaderItem, ReaderKind, ReaderMatch, ReaderStructure } from './api';

// ---- Constants (documented in docs/reader.md; the limit is a Settings control) ----
// The space limit of the phone copy (Settings > Reader > Offline reading).
export const OFFLINE_DEFAULT_LIMIT_MB = 100;
export const OFFLINE_LIMIT_CHOICES_MB: readonly number[] = [25, 50, 100, 250, 500, 1000];
// A document the user opened stays this long after its last open (pinned ones: never evicted automatically).
export const OFFLINE_KEEP_OPENED_DAYS = 30;
// A News article saved ahead that has left its feed and was never opened stays this long after it was saved.
export const OFFLINE_KEEP_NEWS_DAYS = 7;
// SDK storage: the chunk size used until probeChunkChars has run, and the sizes the probe tries, largest first.
export const SDK_CHUNK_CHARS_DEFAULT = 8 * 1024;
export const SDK_CHUNK_PROBE_SIZES: readonly number[] = [256 * 1024, 64 * 1024, 16 * 1024, 4 * 1024];
// A key of the SDK backend: everything it writes starts with this, so it never touches the app's own preferences.
export const SDK_PREFIX = 'offline.';

const DAY_MS = 86_400_000;
const MB = 1024 * 1024;

// ---- Backends ----
export interface OfflineBackend {
  readonly name: 'indexeddb' | 'sdk';
  // The chunk size in use (SDK only).
  readonly chunkChars?: number;
  get(key: string): Promise<string | null>;
  // Rejects when the value was not stored (quota, a refused write).
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

// The part of the SDK the backend uses (bridge.getLocalStorage / setLocalStorage). A test gives a map.
export type SdkStorage = { get(key: string): Promise<string | null | undefined>; set(key: string, value: string): Promise<boolean> };

// A key-value store over the SDK's string storage. A value is cut into chunks of `chunkChars`; its header names the
// generation and the chunk count, and is written LAST, so a write that fails half way leaves the old value readable.
// The SDK cannot delete a key: an unused chunk is overwritten with ''. 'index' lists the keys in use.
export function createSdkBackend(storage: SdkStorage, chunkChars = SDK_CHUNK_CHARS_DEFAULT): OfflineBackend {
  if (!Number.isInteger(chunkChars) || chunkChars < 256) throw new Error('chunk size must be at least 256 characters');
  const header = (key: string) => `${SDK_PREFIX}h.${key}`;
  const chunk = (key: string, generation: number, i: number) => `${SDK_PREFIX}c.${key}.${generation}.${i}`;
  const INDEX = `${SDK_PREFIX}index`;
  type Header = { gen: number; n: number; len: number };
  const parse = (raw: string | null | undefined): Header | null => {
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Partial<Header>;
      return Number.isInteger(value.gen) && Number.isInteger(value.n) && Number.isInteger(value.len) ? value as Header : null;
    } catch { return null; }
  };
  const put = async (key: string, value: string) => {
    if (await storage.set(key, value) !== true) throw new Error(`the phone's storage refused ${key}`);
  };
  const readIndex = async (): Promise<string[]> => {
    try {
      const value = JSON.parse(await storage.get(INDEX) || '[]');
      return Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : [];
    } catch { return []; }
  };
  return {
    name: 'sdk',
    chunkChars,
    async get(key) {
      const head = parse(await storage.get(header(key)));
      if (!head) return null;
      let out = '';
      for (let i = 0; i < head.n; i++) {
        const part = await storage.get(chunk(key, head.gen, i));
        if (typeof part !== 'string' || !part) return null;
        out += part;
      }
      return out.length === head.len ? out : null;
    },
    async set(key, value) {
      // Every value this store writes is JSON, never empty ('' is how a deleted chunk reads).
      if (!value) throw new Error('an empty value cannot be stored');
      const old = parse(await storage.get(header(key)));
      const gen = (old?.gen ?? 0) + 1;
      const n = Math.ceil(value.length / chunkChars);
      for (let i = 0; i < n; i++) await put(chunk(key, gen, i), value.slice(i * chunkChars, (i + 1) * chunkChars));
      await put(header(key), JSON.stringify({ gen, n, len: value.length }));
      const index = await readIndex();
      if (!index.includes(key)) await put(INDEX, JSON.stringify([...index, key]));
      if (old) for (let i = 0; i < old.n; i++) await storage.set(chunk(key, old.gen, i), '').catch(() => false);
    },
    async remove(key) {
      const old = parse(await storage.get(header(key)));
      const index = await readIndex();
      if (index.includes(key)) await put(INDEX, JSON.stringify(index.filter(k => k !== key)));
      if (!old) return;
      await storage.set(header(key), '');
      for (let i = 0; i < old.n; i++) await storage.set(chunk(key, old.gen, i), '').catch(() => false);
    },
    async keys() { return readIndex(); },
  };
}

// Finds the largest chunk size the storage keeps exactly (write, read back, compare). Returns null when even the smallest
// fails. The result is recorded by the caller (Settings shows it; the worklog has the phone's answer).
export async function probeChunkChars(storage: SdkStorage, sizes: readonly number[] = SDK_CHUNK_PROBE_SIZES): Promise<number | null> {
  const key = `${SDK_PREFIX}probe`;
  for (const size of sizes) {
    // Non-ASCII on purpose: a limit counted in bytes shows here first.
    const sample = Array.from({ length: size }, (_, i) => (i % 7 === 0 ? 'é' : String.fromCharCode(97 + (i % 26)))).join('');
    try {
      if (await storage.set(key, sample) === true && await storage.get(key) === sample) { await storage.set(key, ''); return size; }
    } catch { /* a smaller size */ }
  }
  await Promise.resolve(storage.set(key, '')).catch(() => false);
  return null;
}

// ---- IndexedDB ----
const IDB_NAME = 'hud-desk-offline';
const IDB_STORE = 'kv';
const request = <T>(r: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
});
// A transaction ends when it completes: a write counts as stored only then.
const finished = (tx: IDBTransaction): Promise<void> => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
});

export async function createIndexedDbBackend(factory: IDBFactory, name = IDB_NAME): Promise<OfflineBackend> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = factory.open(name, 1);
    open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains(IDB_STORE)) open.result.createObjectStore(IDB_STORE); };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error('IndexedDB did not open'));
    open.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });
  const store = (mode: IDBTransactionMode) => {
    const tx = db.transaction(IDB_STORE, mode);
    return { tx, store: tx.objectStore(IDB_STORE) };
  };
  return {
    name: 'indexeddb',
    async get(key) {
      const { store: s } = store('readonly');
      const value = await request(s.get(key));
      return typeof value === 'string' ? value : null;
    },
    async set(key, value) {
      const { tx, store: s } = store('readwrite');
      s.put(value, key);
      await finished(tx);
    },
    async remove(key) {
      const { tx, store: s } = store('readwrite');
      s.delete(key);
      await finished(tx);
    },
    async keys() {
      const { store: s } = store('readonly');
      return (await request(s.getAllKeys())).filter((k): k is string => typeof k === 'string');
    },
  };
}

// The check a backend passes before it is used: write, read back, delete.
export async function checkBackend(backend: OfflineBackend): Promise<boolean> {
  const key = 'check';
  const value = `check-${'é'.repeat(64)}`;
  try {
    await backend.set(key, value);
    const same = await backend.get(key) === value;
    await backend.remove(key);
    return same && (await backend.get(key)) === null;
  } catch { return false; }
}

// The chunk size for the SDK backend: the size a test on this phone found (kept under SDK_CHUNK_KEY), else the test is run
// now and its answer kept, else the safe default.
export const SDK_CHUNK_KEY = `${SDK_PREFIX}chunk`;
export async function resolveChunkChars(sdk: SdkStorage): Promise<number> {
  try {
    const kept = Number(await sdk.get(SDK_CHUNK_KEY));
    if (SDK_CHUNK_PROBE_SIZES.includes(kept)) return kept;
    const found = await probeChunkChars(sdk);
    if (found) { await sdk.set(SDK_CHUNK_KEY, String(found)); return found; }
  } catch { /* the default */ }
  return SDK_CHUNK_CHARS_DEFAULT;
}

// IndexedDB first; the SDK's storage when IndexedDB is missing or fails its check. backend null: neither works (the
// Reader then has no phone copy). why: the reason IndexedDB was not used, for Settings.
export async function selectBackend(env: { indexedDB?: IDBFactory | null; sdk?: SdkStorage | null }): Promise<{ backend: OfflineBackend | null; why: string }> {
  let why = 'IndexedDB is not available';
  if (env.indexedDB) {
    try {
      const idb = await createIndexedDbBackend(env.indexedDB);
      if (await checkBackend(idb)) return { backend: idb, why: '' };
      why = 'IndexedDB failed its write and read check';
    } catch (e) { why = `IndexedDB failed: ${(e as Error)?.message ?? 'error'}`; }
  }
  if (env.sdk) {
    const sdk = createSdkBackend(env.sdk, await resolveChunkChars(env.sdk));
    if (await checkBackend(sdk)) return { backend: sdk, why };
    why = `${why}; the SDK storage failed its check too`;
  }
  return { backend: null, why };
}

// ---- Errors that mean 'the bridge is not there' ----
// call() in api.ts rejects with the bridge's own text for an HTTP error, and with the platform's error (a TypeError from
// fetch, a TimeoutError, an AbortError) or its own 'Bridge is not connected' when the bridge cannot be reached.
export function isUnreachable(error: unknown): boolean {
  const e = error as { name?: string; message?: string } | null;
  const name = String(e?.name ?? '');
  const message = String(e?.message ?? error ?? '');
  if (name === 'TimeoutError' || name === 'AbortError') return true;
  if (/converting|not found|unknown/i.test(message)) return false;
  return /failed to fetch|networkerror|network request failed|load failed|network connection|timed? ?out|aborted|not connected|unreachable|offline|econn|enotfound|no route|relay/i.test(message)
    || (name === 'TypeError' && /fetch|network|load/i.test(message));
}

// ---- Records ----
// What the list needs (a row), kept apart from the text so the list never reads documents.
export type OfflineDocInfo = {
  id: string; title: string; kind: ReaderKind; source: ReaderItem['source']; engine: ReaderEngine | null;
  // The label of where it came from: a News feed's name, a link's host, else ''.
  sourceLabel: string;
  addedAt: number;       // when the bridge added the document
  savedAt: number;       // when this copy was made
  usedAt: number;        // the last open (savedAt until then): the 30-day clock and the eviction order
  pinned: boolean;       // 'Keep on phone': never evicted automatically
  bytes: number;         // the size of the stored record
  position: number; length: number; opened: boolean;
  // News: the feed it was saved from, and whether it is in that feed's latest list.
  newsFeed?: string; inFeed?: boolean;
  // A phone-only copy (2026-12-19, reader-paste.ts): pasted on the phone, not yet on the PC. Its id is 'phone-...'; the
  // sync uploads it when the bridge answers (offline-sync.ts uploadPhoneCopies) and it then takes the PC document's id.
  phone?: true;
  // A phone-only PDF opened on the phone (reader-file-phone.ts): its original is kept under 'file:<id>' (base64) until the
  // PC takes it; bytes counts the base64 so the space limit sees it.
  file?: { name: string; bytes: number };
  status: 'ready';
};
export type OfflineDoc = OfflineDocInfo & { text: string; structure?: ReaderStructure; bookmarks: ReaderBookmark[]; url?: string; redditThread?: boolean };
export type OfflineHeadline = Pick<NewsHeadline, 'key' | 'title' | 'publishedAt' | 'reddit'> & { id: string };
export type OfflineFeedDetails = Pick<NewsFeed, 'id' | 'name' | 'access' | 'allowance' | 'meter' | 'teaserPaused'>;
export type OfflineFeed = OfflineFeedDetails & { refreshedAt: number; headlines: OfflineHeadline[] };
export type QueuedPosition = { position: number; length?: number; at: number };
export type QueuedBookmark = { id: string; at: number; change: { action: 'add'; offset: number; temp: string } | { action: 'delete'; bookmark: string } };
export type OfflineQueue = { positions: Record<string, QueuedPosition>; bookmarks: QueuedBookmark[] };
type Meta = { v: 1; limitBytes: number; lastSyncAt: number | null; lastError: string; feeds: OfflineFeed[] };

export type OfflineStatus = {
  backend: 'indexeddb' | 'sdk'; chunkChars: number | null; usedBytes: number; limitBytes: number; effectiveLimitBytes: number;
  quotaBytes: number | null; usageBytes: number | null; persisted: boolean | null;
  docs: number; pinned: number; news: number; queued: number; lastSyncAt: number | null; lastError: string; overLimit: boolean;
  // Pasted on the phone and not yet on the PC (2026-12-19).
  phoneOnly: number;
};

export type SaveInput = {
  item: Pick<ReaderItem, 'id' | 'title' | 'kind' | 'source' | 'engine' | 'addedAt' | 'opened' | 'position' | 'length'>;
  doc: Pick<ReaderDocument, 'text' | 'structure' | 'position' | 'url' | 'redditThread'>;
  sourceLabel?: string; newsFeed?: string; inFeed?: boolean; pinned?: boolean; used?: boolean;
  // A phone-only copy (reader-paste.ts): saved on the phone, waiting for the PC.
  phone?: boolean;
  // Documents this save must not evict (the sync's own batch: a feed's current articles).
  keep?: readonly string[];
};
export type SaveResult = 'saved' | 'too-large' | 'empty';

const utf8 = (value: string) => new TextEncoder().encode(value).length;
const hostOf = (url?: string) => { try { return url ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };

export type StorageManagerLike = {
  persist?: () => Promise<boolean>; persisted?: () => Promise<boolean>;
  estimate?: () => Promise<{ quota?: number; usage?: number }>;
};

export class OfflineStore {
  private infos: OfflineDocInfo[] = [];
  private meta: Meta = { v: 1, limitBytes: OFFLINE_DEFAULT_LIMIT_MB * MB, lastSyncAt: null, lastError: '', feeds: [] };
  private queue: OfflineQueue = { positions: {}, bookmarks: [] };
  private chain: Promise<unknown> = Promise.resolve();
  private persisted: boolean | null = null;
  private quota: { quota: number | null; usage: number | null } = { quota: null, usage: null };

  private constructor(readonly backend: OfflineBackend, private readonly now: () => number, private readonly manager?: StorageManagerLike) {}

  // Opens the store: reads the index, the meta and the queue; removes records the index does not know (a write that
  // stopped half way); expires what is due. Asks the platform to persist the storage and reads its quota.
  static async open(backend: OfflineBackend, { now = Date.now, manager }: { now?: () => number; manager?: StorageManagerLike } = {}): Promise<OfflineStore> {
    const store = new OfflineStore(backend, now, manager);
    const parse = async <T>(key: string, fallback: T): Promise<T> => {
      try { const raw = await backend.get(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
    };
    store.infos = (await parse<OfflineDocInfo[]>('idx', [])).filter(i => i && typeof i.id === 'string');
    const meta = await parse<Partial<Meta>>('meta', {});
    store.meta = { ...store.meta, ...meta, v: 1, feeds: Array.isArray(meta.feeds) ? meta.feeds : [] };
    if (!(store.meta.limitBytes > 0)) store.meta.limitBytes = OFFLINE_DEFAULT_LIMIT_MB * MB;
    const queue = await parse<Partial<OfflineQueue>>('queue', {});
    store.queue = { positions: queue.positions && typeof queue.positions === 'object' ? queue.positions : {}, bookmarks: Array.isArray(queue.bookmarks) ? queue.bookmarks : [] };
    try {
      const known = new Set(store.infos.map(i => `doc:${i.id}`));
      const files = new Set(store.infos.filter(i => i.file).map(i => `file:${i.id}`));
      for (const key of await backend.keys()) if ((key.startsWith('doc:') && !known.has(key)) || (key.startsWith('file:') && !files.has(key))) await backend.remove(key);
    } catch { /* an orphan stays until the next start */ }
    await store.refreshQuota(true);
    await store.expire();
    return store;
  }

  // Serialises every change: the sync, an open and a position save can overlap.
  private lock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }
  private writeIndex() { return this.backend.set('idx', JSON.stringify(this.infos)); }
  private writeMeta() { return this.backend.set('meta', JSON.stringify(this.meta)); }
  private writeQueue() { return this.backend.set('queue', JSON.stringify(this.queue)); }

  async refreshQuota(ask = false) {
    const m = this.manager;
    if (!m) return;
    try {
      if (ask && m.persist) this.persisted = await m.persist();
      else if (m.persisted) this.persisted = await m.persisted();
    } catch { /* unknown */ }
    try {
      const estimate = await m.estimate?.();
      if (estimate) this.quota = { quota: Number.isFinite(estimate.quota) ? estimate.quota! : null, usage: Number.isFinite(estimate.usage) ? estimate.usage! : null };
    } catch { /* unknown */ }
  }

  // ---- Reading ----
  list(): OfflineDocInfo[] { return this.infos.map(i => ({ ...i })).sort((a, b) => b.addedAt - a.addedAt || a.id.localeCompare(b.id)); }
  info(id: string): OfflineDocInfo | undefined { const i = this.infos.find(x => x.id === id); return i && { ...i }; }
  has(id: string) { return this.infos.some(i => i.id === id); }
  feeds(): OfflineFeed[] { return this.meta.feeds.map(f => ({ ...f, headlines: [...f.headlines] })); }
  get limitBytes() { return this.meta.limitBytes; }
  get usedBytes() { return this.infos.reduce((sum, i) => sum + i.bytes, 0); }
  queued() { return Object.keys(this.queue.positions).length + this.queue.bookmarks.length; }
  pendingQueue(): OfflineQueue { return JSON.parse(JSON.stringify(this.queue)) as OfflineQueue; }
  // The limit the store works to: the setting, and 90 % of what the platform says it may keep.
  effectiveLimit() {
    const quota = this.quota.quota;
    return quota && quota > 0 ? Math.min(this.meta.limitBytes, Math.floor(quota * 0.9)) : this.meta.limitBytes;
  }
  status(): OfflineStatus {
    const used = this.usedBytes;
    return { backend: this.backend.name, chunkChars: this.backend.chunkChars ?? null, usedBytes: used, limitBytes: this.meta.limitBytes,
      effectiveLimitBytes: this.effectiveLimit(), quotaBytes: this.quota.quota, usageBytes: this.quota.usage, persisted: this.persisted,
      docs: this.infos.length, pinned: this.infos.filter(i => i.pinned).length, news: this.infos.filter(i => i.newsFeed).length,
      queued: this.queued(), lastSyncAt: this.meta.lastSyncAt, lastError: this.meta.lastError, overLimit: used > this.effectiveLimit(),
      phoneOnly: this.infos.filter(i => i.phone).length };
  }

  async getDoc(id: string): Promise<OfflineDoc | null> {
    const info = this.infos.find(i => i.id === id);
    if (!info) return null;
    try {
      const raw = await this.backend.get(`doc:${id}`);
      if (!raw) return null;
      const doc = JSON.parse(raw) as Partial<OfflineDoc>;
      if (typeof doc.text !== 'string') return null;
      // The index holds the freshest place (a position save does not rewrite the text).
      return { ...info, ...doc, position: info.position, length: info.length, opened: info.opened, pinned: info.pinned, text: doc.text, bookmarks: Array.isArray(doc.bookmarks) ? doc.bookmarks : [] };
    } catch { return null; }
  }

  // ---- Saving ----
  // Saves (or replaces) a document, evicting the oldest unpinned ones to make room. 'too-large': it does not fit even
  // when everything unpinned is gone, so it is not saved (a pinned document is saved anyway: pins are never evicted, and
  // the Settings line says the copy is over its limit).
  saveDoc(input: SaveInput): Promise<SaveResult> {
    return this.lock(async () => {
      const text = input.doc.text;
      if (typeof text !== 'string' || !text.trim()) return 'empty' as const;
      const old = this.infos.find(i => i.id === input.item.id);
      const now = this.now();
      const doc: OfflineDoc = {
        id: input.item.id, title: input.item.title, kind: input.item.kind, source: input.item.source, engine: input.item.engine ?? null,
        sourceLabel: input.sourceLabel ?? old?.sourceLabel ?? hostOf(input.doc.url), addedAt: input.item.addedAt, savedAt: now,
        usedAt: input.used ? now : old?.usedAt ?? now, pinned: input.pinned ?? old?.pinned ?? false, bytes: 0,
        position: Number.isFinite(input.doc.position) ? input.doc.position : input.item.position ?? 0,
        length: text.length, opened: input.item.opened || old?.opened === true, status: 'ready',
        ...(input.newsFeed ?? old?.newsFeed ? { newsFeed: input.newsFeed ?? old?.newsFeed } : {}),
        ...(input.inFeed ?? old?.inFeed ? { inFeed: input.inFeed ?? old?.inFeed } : {}),
        ...(input.phone ?? old?.phone ? { phone: true as const } : {}),
        text, ...(input.doc.structure ? { structure: input.doc.structure } : {}), bookmarks: [], ...(input.doc.url ? { url: input.doc.url } : {}),
        ...(input.doc.redditThread && { redditThread: true }),
      };
      // A newer place made on the phone (queued, not yet sent) is kept over the bridge's older one.
      const queued = this.queue.positions[doc.id];
      if (queued) { doc.position = queued.position; doc.opened = true; }
      if (old) doc.bookmarks = (await this.readDoc(old.id))?.bookmarks ?? [];
      // A phone-only PDF saved again keeps its original file (stored apart, counted here).
      if (old?.file) doc.file = old.file;
      const serial = JSON.stringify(doc);
      doc.bytes = utf8(serial) + (doc.file?.bytes ?? 0);
      const room = this.effectiveLimit();
      const others = this.infos.filter(i => i.id !== doc.id);
      let used = others.reduce((sum, i) => sum + i.bytes, 0) + doc.bytes;
      const victims: string[] = [];
      if (used > room) {
        for (const candidate of others.filter(i => !i.pinned && !input.keep?.includes(i.id)).sort((a, b) => a.usedAt - b.usedAt || a.savedAt - b.savedAt)) {
          if (used <= room) break;
          victims.push(candidate.id);
          used -= candidate.bytes;
        }
        if (used > room && !doc.pinned) return 'too-large' as const;
      }
      await this.backend.set(`doc:${doc.id}`, JSON.stringify({ ...doc, bytes: doc.bytes }));
      const { text: _text, structure: _structure, bookmarks: _bookmarks, url: _url, ...info } = doc;
      this.infos = [...others.filter(i => !victims.includes(i.id)), info];
      await this.writeIndex();
      for (const id of victims) await this.backend.remove(`doc:${id}`).catch(() => undefined);
      return 'saved' as const;
    });
  }
  private async readDoc(id: string): Promise<OfflineDoc | null> {
    try { const raw = await this.backend.get(`doc:${id}`); return raw ? JSON.parse(raw) as OfflineDoc : null; } catch { return null; }
  }

  // The original file of a phone-only PDF (base64), kept until the upload; its size counts toward the space used.
  setFile(id: string, name: string, base64: string): Promise<boolean> {
    return this.lock(async () => {
      const info = this.infos.find(i => i.id === id);
      if (!info) return false;
      await this.backend.set(`file:${id}`, base64);
      const before = info.file?.bytes ?? 0;
      info.file = { name, bytes: base64.length };
      info.bytes += base64.length - before;
      await this.writeIndex();
      return true;
    });
  }
  async getFile(id: string): Promise<string | null> {
    if (!this.infos.find(i => i.id === id)?.file) return null;
    try { return (await this.backend.get(`file:${id}`)) || null; } catch { return null; }
  }
  private dropFile(id: string) { return this.backend.remove(`file:${id}`).catch(() => undefined); }

  // The phone-only copies (pasted, not yet on the PC), oldest first: the order the sync uploads them.
  phoneOnly(): OfflineDocInfo[] { return this.infos.filter(i => i.phone).map(i => ({ ...i })).sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id)); }

  // A phone-only copy is on the PC now (2026-12-19): it takes the PC document's id, keeps its text, pin and place, and drops
  // the 'phone' mark. The bookmarks become the PC's list (their ids are the PC's). Queued places and bookmarks of the old
  // id went up with the upload, so they leave the queue. When the PC id is already on the phone (the same article was
  // opened from the PC before), that copy stays, pinned, and the phone-only one goes: never two copies.
  // requeue (a PDF sent as its file, which the PC converts itself): the queued places and bookmarks are not in the upload,
  // so they move to the PC id and the sync's queue sends them (a place with its text length, so the PC scales it).
  adoptPhoneCopy(phoneId: string, pcId: string, pc: { position?: number; bookmarks?: ReaderBookmark[]; title?: string; requeue?: boolean }): Promise<boolean> {
    return this.lock(async () => {
      const info = this.infos.find(i => i.id === phoneId);
      if (!info || phoneId === pcId) return false;
      if (pc.requeue) {
        const place = this.queue.positions[phoneId];
        if (place) this.queue.positions[pcId] = place;
        for (const q of this.queue.bookmarks) if (q.id === phoneId) q.id = pcId;
      } else this.queue.bookmarks = this.queue.bookmarks.filter(q => q.id !== phoneId);
      delete this.queue.positions[phoneId];
      await this.dropFile(phoneId);
      const existing = this.infos.find(i => i.id === pcId);
      if (existing) {
        existing.pinned = true;
        this.infos = this.infos.filter(i => i.id !== phoneId);
        await this.writeIndex();
        await this.writeQueue();
        await this.backend.remove(`doc:${phoneId}`).catch(() => undefined);
        return true;
      }
      const doc = await this.readDoc(phoneId);
      if (!doc) return false;
      const position = typeof pc.position === 'number' && Number.isFinite(pc.position) && pc.position >= 0 ? Math.min(pc.position, doc.text.length) : info.position;
      const { phone: _phone, file: _file, ...rest } = { ...doc, ...info };
      const next: OfflineDoc = { ...rest, id: pcId, position, ...(pc.title ? { title: pc.title } : {}), text: doc.text,
        bookmarks: Array.isArray(pc.bookmarks) ? pc.bookmarks : doc.bookmarks ?? [], ...(doc.structure ? { structure: doc.structure } : {}),
        ...(doc.url ? { url: doc.url } : {}) };
      const serial = JSON.stringify(next);
      next.bytes = utf8(serial);
      await this.backend.set(`doc:${pcId}`, JSON.stringify(next));
      const { text: _t, structure: _s, bookmarks: _b, url: _u, redditThread: _r, ...nextInfo } = next;
      this.infos = [...this.infos.filter(i => i.id !== phoneId), nextInfo];
      await this.writeIndex();
      await this.writeQueue();
      await this.backend.remove(`doc:${phoneId}`).catch(() => undefined);
      return true;
    });
  }

  // The user opened it: its 30 days start again.
  touch(id: string): Promise<void> {
    return this.lock(async () => {
      const info = this.infos.find(i => i.id === id);
      if (!info) return;
      info.usedAt = this.now();
      await this.writeIndex();
    });
  }
  setPinned(id: string, pinned: boolean): Promise<boolean> {
    return this.lock(async () => {
      const info = this.infos.find(i => i.id === id);
      if (!info) return false;
      info.pinned = pinned;
      await this.writeIndex();
      return true;
    });
  }
  remove(id: string): Promise<void> {
    return this.lock(async () => {
      this.infos = this.infos.filter(i => i.id !== id);
      this.meta.feeds = this.meta.feeds.map(f => ({ ...f, headlines: f.headlines.filter(h => h.id !== id) }));
      await this.writeIndex();
      await this.writeMeta();
      await this.backend.remove(`doc:${id}`).catch(() => undefined);
      await this.dropFile(id);
    });
  }
  // 'Clear phone copy': every document and saved feed. The queue stays: it holds the user's places and bookmarks that
  // the bridge has not received yet.
  clear(): Promise<void> {
    return this.lock(async () => {
      const ids = this.infos.map(i => i.id);
      this.infos = [];
      this.meta.feeds = [];
      await this.writeIndex();
      await this.writeMeta();
      for (const id of ids) { await this.backend.remove(`doc:${id}`).catch(() => undefined); await this.dropFile(id); }
    });
  }
  setLimitMb(mb: number): Promise<void> {
    return this.lock(async () => {
      if (!Number.isFinite(mb) || mb < 1) throw new Error('the limit must be at least 1 MB');
      this.meta.limitBytes = Math.floor(mb * MB);
      await this.writeMeta();
      await this.evictTo(this.effectiveLimit());
    });
  }
  setSync(at: number | null, error = ''): Promise<void> {
    return this.lock(async () => {
      if (at !== null) this.meta.lastSyncAt = at;
      this.meta.lastError = error;
      await this.writeMeta();
    });
  }
  // The News feeds as the last sync saw them: their saved headlines, and which saved articles are still in a feed.
  setFeeds(feeds: OfflineFeed[], inFeed: ReadonlySet<string>): Promise<void> {
    return this.lock(async () => {
      this.meta.feeds = feeds.map(f => ({ ...f, headlines: [...f.headlines] }));
      for (const info of this.infos) if (info.newsFeed) info.inFeed = inFeed.has(info.id);
      await this.writeMeta();
      await this.writeIndex();
    });
  }
  updateFeedDetails(feeds: readonly OfflineFeedDetails[]): Promise<void> {
    return this.lock(async () => {
      const order = new Map(feeds.map((feed, index) => [feed.id, index]));
      for (const entry of this.meta.feeds) {
        const feed = feeds.find(feed => feed.id === entry.id);
        if (feed) Object.assign(entry, { name: feed.name, access: feed.access, allowance: feed.allowance, meter: feed.meter, teaserPaused: feed.teaserPaused });
      }
      // Retain cached papers absent from this overview, after the configured papers.
      this.meta.feeds.sort((a, b) => (order.get(a.id) ?? feeds.length) - (order.get(b.id) ?? feeds.length));
      await this.writeMeta();
    });
  }
  // Remove the association with this feed while keeping the cached article available to any other feed.
  dismissHeadline(feed: string, key: string): Promise<void> {
    return this.lock(async () => {
      const entry = this.meta.feeds.find(item => item.id === feed);
      const headline = entry?.headlines.find(item => item.key === key);
      if (!entry || !headline) return;
      entry.headlines = entry.headlines.filter(item => item.key !== key);
      const info = this.infos.find(item => item.id === headline.id);
      if (info) info.inFeed = this.meta.feeds.some(item => item.headlines.some(row => row.id === headline.id));
      await this.writeMeta();
      await this.writeIndex();
    });
  }
  // A News article opened from a feed (also in 'When I open it' mode): remember which feed and headline it is.
  attachNews(feed: OfflineFeedDetails, headline: Omit<OfflineHeadline, 'id'>, id: string): Promise<void> {
    return this.lock(async () => {
      const info = this.infos.find(i => i.id === id);
      if (!info) return;
      info.newsFeed = feed.id;
      info.sourceLabel = feed.name;
      const entry = this.meta.feeds.find(f => f.id === feed.id) ?? (() => { const f: OfflineFeed = { ...feed, refreshedAt: 0, headlines: [] }; this.meta.feeds.push(f); return f; })();
      if (!entry.headlines.some(h => h.id === id)) entry.headlines.push({ ...headline, id });
      await this.writeMeta();
      await this.writeIndex();
    });
  }

  // ---- Expiry and eviction ----
  // Unpinned documents past their time: a document in a feed's latest list stays (the space limit decides); a News
  // article never opened leaves 7 days after it was saved; any other 30 days after its last open.
  expire(): Promise<string[]> {
    return this.lock(async () => {
      const now = this.now();
      const due = (i: OfflineDocInfo) => {
        if (i.pinned || i.inFeed) return false;
        const never = i.newsFeed && i.usedAt === i.savedAt;
        return now - i.usedAt > (never ? OFFLINE_KEEP_NEWS_DAYS : OFFLINE_KEEP_OPENED_DAYS) * DAY_MS;
      };
      const gone = this.infos.filter(due).map(i => i.id);
      if (!gone.length) return [];
      this.infos = this.infos.filter(i => !gone.includes(i.id));
      this.meta.feeds = this.meta.feeds.map(f => ({ ...f, headlines: f.headlines.filter(h => !gone.includes(h.id)) }));
      await this.writeIndex();
      await this.writeMeta();
      for (const id of gone) await this.backend.remove(`doc:${id}`).catch(() => undefined);
      return gone;
    });
  }
  private async evictTo(room: number) {
    let used = this.usedBytes;
    const gone: string[] = [];
    for (const i of [...this.infos].filter(x => !x.pinned).sort((a, b) => a.usedAt - b.usedAt || a.savedAt - b.savedAt)) {
      if (used <= room) break;
      gone.push(i.id);
      used -= i.bytes;
    }
    if (!gone.length) return;
    this.infos = this.infos.filter(i => !gone.includes(i.id));
    this.meta.feeds = this.meta.feeds.map(f => ({ ...f, headlines: f.headlines.filter(h => !gone.includes(h.id)) }));
    await this.writeIndex();
    await this.writeMeta();
    for (const id of gone) await this.backend.remove(`doc:${id}`).catch(() => undefined);
  }
  // Room for `bytes` more without evicting a pinned document or a feed's current article: the sync asks before it fetches.
  roomFor(bytes: number): boolean { return this.usedBytes + bytes <= this.effectiveLimit(); }

  // ---- Places and bookmarks ----
  // A place read on the phone. synced true: the bridge has it (only the stored place moves). false: it is queued and
  // sent when the bridge is back; the newest save of a document replaces the older one.
  recordPosition(id: string, position: number, length: number | undefined, synced: boolean): Promise<boolean> {
    return this.lock(async () => {
      if (!Number.isFinite(position) || position < 0) return false;
      const info = this.infos.find(i => i.id === id);
      if (!synced) {
        this.queue.positions[id] = { position, ...(length !== undefined && { length }), at: this.now() };
        await this.writeQueue();
      }
      if (info) {
        info.position = position;
        info.opened = true;
        await this.writeIndex();
      }
      return true;
    });
  }
  ackPosition(id: string, position: number): Promise<void> {
    return this.lock(async () => {
      // A newer queued place (made while the send ran) stays.
      if (this.queue.positions[id]?.position === position) { delete this.queue.positions[id]; await this.writeQueue(); }
    });
  }
  dropPosition(id: string, position?: number, remote?: number): Promise<void> {
    return this.lock(async () => {
      if (position === undefined || this.queue.positions[id]?.position === position) delete this.queue.positions[id];
      const info = this.infos.find(i => i.id === id);
      if (info && remote !== undefined && Number.isFinite(remote)) { info.position = remote; await this.writeIndex(); }
      await this.writeQueue();
    });
  }

  bookmarks(id: string): Promise<ReaderBookmark[]> {
    return this.readDoc(id).then(doc => doc?.bookmarks ?? []);
  }
  private async writeBookmarks(id: string, bookmarks: ReaderBookmark[]) {
    const doc = await this.readDoc(id);
    if (!doc) return;
    await this.backend.set(`doc:${id}`, JSON.stringify({ ...doc, bookmarks }));
  }
  // A bookmark list read from the bridge (sync, or after a change was sent).
  setBookmarks(id: string, items: ReaderBookmark[]): Promise<void> {
    return this.lock(async () => { await this.writeBookmarks(id, items); });
  }
  // A bookmark made or deleted on the phone with no bridge: the stored list changes now, the change is queued.
  // Deleting a bookmark that was itself made offline and not yet sent just removes it from the queue.
  changeBookmark(id: string, change: { action: 'add'; offset: number } | { action: 'delete'; bookmark: string }): Promise<ReaderBookmark[]> {
    return this.lock(async () => {
      const list = (await this.readDoc(id))?.bookmarks ?? [];
      const at = this.now();
      let next = list;
      if (change.action === 'add') {
        const temp = `local-${at}-${this.queue.bookmarks.length}`;
        const doc = await this.readDoc(id);
        const label = doc ? bookmarkLabel(doc.text, change.offset) : '';
        next = [...list, { id: temp, offset: change.offset, label }].sort((a, b) => a.offset - b.offset);
        this.queue.bookmarks.push({ id, at, change: { action: 'add', offset: change.offset, temp } });
      } else {
        next = list.filter(b => b.id !== change.bookmark);
        const own = this.queue.bookmarks.findIndex(q => q.id === id && q.change.action === 'add' && q.change.temp === change.bookmark);
        if (own >= 0) this.queue.bookmarks.splice(own, 1);
        else this.queue.bookmarks.push({ id, at, change: { action: 'delete', bookmark: change.bookmark } });
      }
      await this.writeBookmarks(id, next);
      await this.writeQueue();
      return next;
    });
  }
  ackBookmark(entry: QueuedBookmark): Promise<void> {
    return this.lock(async () => {
      const at = this.queue.bookmarks.findIndex(q => q.at === entry.at && q.id === entry.id && JSON.stringify(q.change) === JSON.stringify(entry.change));
      if (at >= 0) { this.queue.bookmarks.splice(at, 1); await this.writeQueue(); }
    });
  }
}

// A bookmark's label: the first words at its place (the bridge labels its own the same way, from the text).
export function bookmarkLabel(text: string, offset: number): string {
  const at = Math.max(0, Math.min(text.length, Math.floor(offset)));
  return text.slice(at, at + 60).replace(/\s+/g, ' ').trim().slice(0, 40);
}

// The list row of a stored document, in the shape the Reader list uses for a document on the PC.
export function infoToItem(info: OfflineDocInfo): ReaderItem {
  return { id: info.id, title: info.title, kind: info.kind, source: info.source, addedAt: info.addedAt, status: 'ready', engine: info.engine,
    opened: info.opened, position: info.position, length: info.length };
}

// ---- Find on the phone ----
// The bridge's find needs the PC; this one reads the stored text: the query as a phrase, case-insensitive, at most `max`
// matches, each with a snippet and the section (from the contents) and the PDF page where the structure has them.
export function findInText(text: string, query: string, structure?: ReaderStructure, max = 100): ReaderMatch[] {
  const needle = query.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!needle) return [];
  const hay = text.toLowerCase();
  // Lower-casing can change a length (rare: 'İ'); then offsets would drift, so the search is skipped.
  if (hay.length !== text.length) return [];
  const out: ReaderMatch[] = [];
  for (let at = hay.indexOf(needle); at >= 0 && out.length < max; at = hay.indexOf(needle, at + needle.length)) {
    const snippet = text.slice(Math.max(0, at - 30), at + needle.length + 50).replace(/\s+/g, ' ').trim();
    const section = structure?.contents.filter(c => c.offset <= at).at(-1)?.title;
    const pageIndex = structure ? structure.pages.filter(p => p <= at).length : 0;
    out.push({ offset: at, snippet, ...(pageIndex > 0 ? { page: pageIndex } : {}), ...(section ? { section } : {}) });
  }
  return out;
}
