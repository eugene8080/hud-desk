// Markets cache for watchlist securities (2026-12-18; docs/markets.md 'Markets cache').
//
// A local cache of data the user's own subscription (the Bloomberg Terminal on this PC) already returned, kept so a
// company view does not pull closed periods again. It is not a database and it is never sent anywhere else:
// - only securities on the user's watchlist are cached (bridge/markets.mjs decides; this module keeps what it is given);
// - a security removed from the watchlist has its folder deleted at once (forget), and on bridge start every cached
//   security that is no longer on a watchlist is deleted (retain);
// - rows dated more than `historyYears` (default CACHE_HISTORY_YEARS = 5, config markets.cacheYears) before today are
//   dropped on every write and on bridge start (prune);
// - Settings > Markets > Clear deletes the whole cache (clear).
//
// Layout under `dir` (default `.local/markets-watchlist-cache/`, gitignored):
//   <provider>/<key>/index.json        { v, provider, symbol, openedAt, updatedAt }
//   <provider>/<key>/<series>.json     { v, series, meta, data }
// `key` is the first 24 hex digits of SHA-256(provider|symbol): no raw symbol in a path (a Bloomberg ticker has
// spaces and slashes). `meta` is the provider's bookkeeping (fetchedAt, field version, currency ...); this module adds
// `savedAt` and never logs market values. Plain JSON, one file per security and series.
//
// Safety rules (as bridge/markets-cache.mjs): never writes outside `dir` (provider ids and series names are checked);
// no symbol, value or payload in logs; atomic writes (`<file>.<pid>.<n>.tmp` + rename, retried while Windows holds the
// target) so a crash leaves the old file or the new one, never half of one; folders 0o700, files 0o600.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_WATCHLIST_CACHE_DIR = fileURLToPath(new URL('../.local/markets-watchlist-cache/', import.meta.url));
// The cache's own file format. Bump it only when the layout above changes; a provider versions its series in `meta`.
export const WATCHLIST_CACHE_VERSION = 1;
// How far back dated rows are kept (Eugene, 2026-12-18: "data going back 5 years ... maybe we can set that five year
// as a variable"). config.local.json markets.cacheYears overrides it (1..20).
export const CACHE_HISTORY_YEARS = 5;

const PROVIDER_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SERIES_RE = /^[a-z][a-z0-9-]{0,39}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const MEMORY_LIMIT = 400;

export const cacheKey = (provider, symbol) => createHash('sha256').update(`${provider}|${symbol}`).digest('hex').slice(0, 24);

// The first day still kept: today minus `years` calendar years ('YYYY-MM-DD').
export function historyCutoff(nowMs, years) {
  const at = new Date(nowMs);
  return new Date(Date.UTC(at.getUTCFullYear() - years, at.getUTCMonth(), at.getUTCDate())).toISOString().slice(0, 10);
}

// Drops dated rows before `cutoff` from a series' data. Only an array whose rows all carry a `date` is a dated series;
// anything else (a header row, a consensus table, a broker list of current values) is kept as it is.
export function pruneRows(data, cutoff) {
  if (!Array.isArray(data) || !data.length) return data;
  if (!data.every(row => row && typeof row === 'object' && typeof row.date === 'string' && DATE_RE.test(row.date))) return data;
  return data.filter(row => row.date.slice(0, 10) >= cutoff);
}

async function renameRetry(from, to) {
  for (let attempt = 0; ; attempt++) {
    try { await rename(from, to); return; }
    catch (error) {
      if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error?.code)) throw error;
      await new Promise(done => setTimeout(done, 50 * (attempt + 1)));
    }
  }
}

// createWatchlistCache({ dir, historyYears, now, log }) -> cache. Tests pass a temp dir and a clock.
export function createWatchlistCache({ dir = DEFAULT_WATCHLIST_CACHE_DIR, historyYears = CACHE_HISTORY_YEARS, now = Date.now, log = () => {} } = {}) {
  const root = resolve(dir);
  const years = Number.isInteger(historyYears) && historyYears >= 1 && historyYears <= 20 ? historyYears : CACHE_HISTORY_YEARS;
  let writeSeq = 0;
  const writes = new Map(); // file path -> the last queued write for it
  const memory = new Map(); // file path -> parsed record, most recent last

  function inside(...parts) {
    const target = resolve(root, ...parts);
    if (target !== root && !target.startsWith(root + sep)) throw new Error('invalid cache path');
    return target;
  }
  function folderOf(provider, symbol) {
    if (typeof provider !== 'string' || !PROVIDER_RE.test(provider)) throw new Error('invalid cache provider');
    if (typeof symbol !== 'string' || !symbol || symbol.length > 128) throw new Error('invalid cache symbol');
    return inside(provider, cacheKey(provider, symbol));
  }
  function remember(path, record) {
    memory.delete(path);
    memory.set(path, record);
    if (memory.size > MEMORY_LIMIT) memory.delete(memory.keys().next().value);
  }
  // One write chain per file, so two quick writes of the same series land in order.
  function serialize(path, run) {
    const previous = writes.get(path) ?? Promise.resolve();
    const next = previous.then(run, run);
    const tracked = next.finally(() => { if (writes.get(path) === tracked) writes.delete(path); });
    writes.set(path, tracked);
    return next;
  }
  async function atomicWrite(path, record) {
    const tmp = `${path}.${process.pid}.${++writeSeq}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify(record), { mode: 0o600 });
      await renameRetry(tmp, path);
    } catch (error) {
      await unlink(tmp).catch(() => {});
      throw error;
    }
  }
  async function readJson(path) {
    if (memory.has(path)) {
      const kept = memory.get(path);
      remember(path, kept);
      return kept;
    }
    try {
      const parsed = JSON.parse(await readFile(path, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || parsed.v !== WATCHLIST_CACHE_VERSION) return null;
      remember(path, parsed);
      return parsed;
    } catch (error) {
      if (error?.code !== 'ENOENT') log(`[markets-watchlist-cache] unreadable file (${error?.code ?? 'parse'})`);
      return null;
    }
  }
  const cutoff = () => historyCutoff(now(), years);

  // Every cached security folder: [{ provider, folder, index }] (index null when unreadable: retain still removes it).
  async function folders() {
    const found = [];
    let providers;
    try { providers = await readdir(root, { withFileTypes: true }); } catch { return found; }
    for (const entry of providers) {
      if (!entry.isDirectory() || !PROVIDER_RE.test(entry.name)) continue;
      let keys;
      try { keys = await readdir(inside(entry.name), { withFileTypes: true }); } catch { continue; }
      for (const each of keys) {
        if (!each.isDirectory() || !/^[0-9a-f]{24}$/.test(each.name)) continue;
        const folder = inside(entry.name, each.name);
        const index = await readJson(join(folder, 'index.json'));
        found.push({ provider: entry.name, folder,
          index: index && typeof index.symbol === 'string' && index.provider === entry.name ? index : null });
      }
    }
    return found;
  }
  async function folderBytes(folder) {
    let total = 0;
    let names;
    try { names = await readdir(folder); } catch { return 0; }
    for (const name of names) {
      try {
        const info = await stat(join(folder, name));
        if (info.isFile()) total += info.size;
      } catch { /* removed meanwhile */ }
    }
    return total;
  }
  async function removeFolder(folder) {
    // Wait for queued writes into this folder first, or a late rename would recreate a file in a removed folder.
    await Promise.all([...writes.entries()].filter(([path]) => path.startsWith(folder + sep)).map(([, p]) => p.catch(() => {})));
    for (const path of [...memory.keys()]) if (path.startsWith(folder + sep)) memory.delete(path);
    await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  }
  async function idle() {
    while (writes.size) await Promise.all([...writes.values()].map(p => p.catch(() => {})));
  }

  function security(provider, symbol) {
    const folder = folderOf(provider, symbol);
    const indexPath = join(folder, 'index.json');
    const seriesPath = name => {
      if (typeof name !== 'string' || !SERIES_RE.test(name)) throw new Error('invalid cache series');
      return join(folder, `${name}.json`);
    };
    // mkdir on every write (cheap when it exists): Clear or a watchlist removal may have deleted the folder.
    const ensure = () => mkdir(folder, { recursive: true, mode: 0o700 });
    async function writeIndex(patch) {
      return serialize(indexPath, async () => {
        const before = await readJson(indexPath);
        const record = { v: WATCHLIST_CACHE_VERSION, provider, symbol, openedAt: before?.openedAt ?? now(),
          updatedAt: before?.updatedAt ?? now(), ...patch };
        await ensure();
        await atomicWrite(indexPath, record);
        remember(indexPath, record);
      });
    }
    return {
      provider, symbol,
      // { meta, data } or null. The caller checks meta (age, version, currency) before trusting data. Dated rows past
      // the retention cutoff are left out even before the next prune.
      async read(name) {
        const record = await readJson(seriesPath(name));
        if (!record || record.series !== name || !record.meta || typeof record.meta !== 'object') return null;
        return { meta: record.meta, data: pruneRows(record.data ?? null, cutoff()) };
      },
      // Replaces the series atomically, without rows older than the retention cutoff. Resolves true when it reached
      // the disk; a failure is logged and kept in memory only, so the open still answers.
      async write(name, data, meta = {}) {
        const path = seriesPath(name);
        const record = { v: WATCHLIST_CACHE_VERSION, series: name, meta: { ...meta, savedAt: now() }, data: pruneRows(data ?? null, cutoff()) };
        remember(path, record);
        const saved = await serialize(path, async () => {
          try {
            await ensure();
            await atomicWrite(path, record);
            return true;
          } catch (error) {
            log(`[markets-watchlist-cache] write failed (${error?.code ?? 'error'})`);
            return false;
          }
        });
        if (saved) await writeIndex({ updatedAt: now() }).catch(() => {});
        return saved;
      },
      async opened() {
        await writeIndex({ openedAt: now() }).catch(error => log(`[markets-watchlist-cache] index write failed (${error?.code ?? 'error'})`));
      },
    };
  }

  return {
    dir: root,
    historyYears: years,
    security,
    // Is anything cached for this security? (A watchlist removal deletes only what exists.)
    async has(provider, symbol) {
      try { return (await readdir(folderOf(provider, symbol))).length > 0; } catch { return false; }
    },
    // [{ provider, symbol, openedAt, updatedAt }] for every cached security with a readable index.
    async list() {
      return (await folders()).filter(item => item.index).map(({ index }) =>
        ({ provider: index.provider, symbol: index.symbol, openedAt: index.openedAt, updatedAt: index.updatedAt }));
    },
    // { securities, bytes }: what Settings > Markets shows.
    async stats() {
      await idle();
      let bytes = 0, securities = 0;
      for (const item of await folders()) {
        const size = await folderBytes(item.folder);
        if (!size) continue;
        bytes += size;
        if (item.index) securities++;
      }
      return { securities, bytes };
    },
    // Deletes one security's cache (it left the watchlist).
    async forget(provider, symbol) {
      await removeFolder(folderOf(provider, symbol));
    },
    // Deletes every cached security not in `keep` (a Set of `${provider}|${symbol}`): bridge start and after a
    // watchlist change. Returns the number deleted.
    async retain(keep) {
      await idle();
      let removed = 0;
      for (const item of await folders()) {
        if (item.index && keep.has(`${item.index.provider}|${item.index.symbol}`)) continue;
        await removeFolder(item.folder);
        removed++;
      }
      if (removed) log(`[markets-watchlist-cache] deleted ${removed} securities no longer on a watchlist`);
      return removed;
    },
    // Rewrites every series file without dated rows older than the retention cutoff (bridge start). Stray .tmp files
    // from a crash are removed. Returns the number of files rewritten.
    async prune() {
      await idle();
      const limit = cutoff();
      let rewritten = 0;
      for (const item of await folders()) {
        let names;
        try { names = await readdir(item.folder); } catch { continue; }
        for (const name of names) {
          const path = join(item.folder, name);
          if (name.endsWith('.tmp')) { await unlink(path).catch(() => {}); continue; }
          if (name === 'index.json' || !name.endsWith('.json')) continue;
          const record = await readJson(path);
          if (!record || !Array.isArray(record.data)) continue;
          const kept = pruneRows(record.data, limit);
          if (kept.length === record.data.length) continue;
          const next = { ...record, data: kept };
          await serialize(path, () => atomicWrite(path, next)).then(() => { remember(path, next); rewritten++; },
            error => log(`[markets-watchlist-cache] prune failed (${error?.code ?? 'error'})`));
        }
      }
      return rewritten;
    },
    // Deletes the whole cache (Settings > Markets > Clear).
    async clear() {
      await idle();
      memory.clear();
      for (const item of await folders()) await removeFolder(item.folder);
      return this.stats();
    },
    idle,
  };
}
