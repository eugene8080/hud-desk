// Bridge disk cache for Markets (2026-12-11; docs/markets.md, bridge/markets.mjs).
//
// Persists Bloomberg (and any bridge provider) fundamentals, detail/estimates and intraday bars under
// `.local/markets-cache/` (gitignored) so bridge restarts keep warm data and avoid repeating slow Terminal reads.
//
// Safety rules:
// - Never writes outside `dir` (keys are hashed to flat SHA-256 filenames; no raw symbols in paths).
// - Never logs market values, prices, or payload contents (only terse error codes on unreadable files).
// - Atomic writes via `<file>.tmp` + renameRetry (Windows antivirus/indexer safe), 0o700 dir / 0o600 files.
// - Size cap (default 20 MB): oldest entries by `savedAt` are pruned when over budget.
// - Entries carry CACHE_SCHEMA, not the bridge version (2026-12-18): a release no longer discards saved intraday bars
//   and details. Bump CACHE_SCHEMA when a cached shape changes. Company views of watchlist securities moved to bridge/markets-watchlist-cache.mjs; only watchlist
//   securities are written here, and there is no size-based eviction (limitBytes 0 from bridge/markets.mjs).
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_MARKETS_CACHE_DIR = fileURLToPath(new URL('../.local/markets-cache/', import.meta.url));
export const DEFAULT_BRIDGE_CACHE_LIMIT_BYTES = 20 * 1024 * 1024;
const CACHE_VERSION = 1;
// The shape of the detail and intraday entries. 2: the first schema stamp (entries before it carried bridgeVersion).
export const CACHE_SCHEMA = 2;

const keyFileName = (key) => `${createHash('sha256').update(key).digest('hex')}.json`;

async function renameRetry(from, to) {
  for (let attempt = 0; ; attempt++) {
    try { await rename(from, to); return; }
    catch (error) {
      if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error?.code)) throw error;
      await new Promise(r => setTimeout(r, 50 * (attempt + 1)));
    }
  }
}

export function createBridgeMarketsCache({
  dir = DEFAULT_MARKETS_CACHE_DIR,
  limitBytes = DEFAULT_BRIDGE_CACHE_LIMIT_BYTES,
  log = () => {},
} = {}) {
  const root = resolve(dir);
  let readyDir = false;
  let writeSeq = 0;
  const writes = new Map(); // filename -> Promise chain

  function filePath(key) {
    const name = keyFileName(key);
    const target = resolve(root, name);
    if (!target.startsWith(root)) throw new Error('invalid cache path');
    return { name, target };
  }

  async function ensureDir() {
    if (readyDir) return;
    await mkdir(root, { recursive: true, mode: 0o700 });
    readyDir = true;
  }

  function serialize(name, fn) {
    const prev = writes.get(name) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const tracked = next.finally(() => {
      if (writes.get(name) === tracked) writes.delete(name);
    });
    writes.set(name, tracked);
    return next;
  }

  async function prune() {
    if (!(limitBytes > 0)) return;
    let names;
    try { names = await readdir(root); } catch { return; }
    const entries = [];
    let total = 0;
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      const full = join(root, name);
      try {
        const info = await stat(full);
        if (!info.isFile()) continue;
        total += info.size;
        entries.push({ full, size: info.size, mtimeMs: info.mtimeMs });
      } catch { /* file removed concurrently */ }
    }
    if (total <= limitBytes) return;
    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const entry of entries) {
      if (total <= limitBytes) break;
      await unlink(entry.full).catch(() => {});
      total -= entry.size;
    }
  }

  return {
    dir: root,
    async get(key) {
      const { target } = filePath(key);
      try {
        const raw = await readFile(target, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.v !== CACHE_VERSION || parsed.schema !== CACHE_SCHEMA
            || parsed.key !== key || !parsed.entry || typeof parsed.entry !== 'object') {
          return null;
        }
        return parsed.entry;
      } catch (error) {
        if (error?.code !== 'ENOENT') log(`[markets-cache] unreadable entry (${error?.code ?? 'parse'})`);
        return null;
      }
    },
    async set(key, entry) {
      const { name, target } = filePath(key);
      return serialize(name, async () => {
        try {
          await ensureDir();
          const body = JSON.stringify({ v: CACHE_VERSION, schema: CACHE_SCHEMA, key, entry });
          const bytes = Buffer.byteLength(body, 'utf8');
          if (limitBytes > 0 && bytes > limitBytes) return false;
          const tmp = `${target}.${process.pid}.${++writeSeq}.tmp`;
          await writeFile(tmp, body, { mode: 0o600 });
          await renameRetry(tmp, target);
          if (writeSeq % 16 === 0) void prune().catch(() => {});
          return true;
        } catch (error) {
          log(`[markets-cache] write failed (${error?.code ?? 'error'})`);
          return false;
        }
      });
    },
    async remove(key) {
      const { name, target } = filePath(key);
      return serialize(name, async () => {
        await unlink(target).catch(() => {});
      });
    },
    async prune() {
      await prune();
    },
    // Total bytes of the cache files (Settings > Markets 'Stored on your PC').
    async bytes() {
      let total = 0;
      let names;
      try { names = await readdir(root); } catch { return 0; }
      for (const name of names) {
        if (!name.endsWith('.json')) continue;
        try { total += (await stat(join(root, name))).size; } catch { /* removed meanwhile */ }
      }
      return total;
    },
    // Keeps only entries whose key passes `keep(key)` (bridge start: securities still on a watchlist). The key is read
    // from inside each file, since file names are hashes.
    async retain(keep) {
      await Promise.all([...writes.values()].map(p => p.catch(() => {})));
      let names;
      try { names = await readdir(root); } catch { return 0; }
      let removed = 0;
      for (const name of names) {
        if (!name.endsWith('.json')) continue;
        const full = join(root, name);
        let key = null;
        try { key = JSON.parse(await readFile(full, 'utf8'))?.key; } catch { /* unreadable: removed below */ }
        if (typeof key === 'string' && keep(key)) continue;
        await unlink(full).catch(() => {});
        removed++;
      }
      return removed;
    },
    // Removes every cache file (Settings > Markets > Clear).
    async clear() {
      await Promise.all([...writes.values()].map(p => p.catch(() => {})));
      let names;
      try { names = await readdir(root); } catch { return; }
      for (const name of names) if (name.endsWith('.json') || name.endsWith('.tmp')) await unlink(join(root, name)).catch(() => {});
    },
    async flush() {
      await Promise.all([...writes.values()].map(p => p.catch(() => {})));
    },
  };
}
