// トークンと連絡板のトピック名。bridge とトンネル監視のどちらが先に起動しても同じ値を使う
import { linkSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));

// The Dashboard Widget's read-only key (2026-12-04, docs/personal-build.md): next to .token, mode 600,
// gitignored. It opens GET /api/widget only; the pairing token never goes into a URL.
export const WIDGET_KEY_FILE = join(dir, '.widget-key');

// A single-purpose key kept in `file` (moved here from bridge/reader-page.mjs on 2026-12-04, where it was the
// Reader's add-only page key; reader-page.mjs re-exports it as createPageKey). 24 random bytes as base64url,
// so exactly 32 characters of [A-Za-z0-9_-].
// get() makes one if there is none; replace() makes a new one; check() compares in constant time and never
// makes one. Calls are serialised, so two quick replacements cannot leave the file and the memory copy apart.
const KEY = /^[A-Za-z0-9_-]{32}$/;
export function createKeyFile(file) {
  let cached; // undefined: not read yet; null: no key; a string: the key
  let queue = Promise.resolve();
  const serial = job => { const run = queue.then(job, job); queue = run.catch(() => {}); return run; };
  async function read() {
    try {
      const value = (await readFile(file, 'utf8')).trim();
      return KEY.test(value) ? value : null;
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
  }
  async function write() {
    const key = randomBytes(24).toString('base64url');
    await mkdir(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      await writeFile(temporary, key, { mode: 0o600 });
      // rename replaces an existing key file (on Windows too): there is never a moment without one.
      await rename(temporary, file);
    } finally {
      await rm(temporary, { force: true }).catch(() => {});
    }
    return key;
  }
  const current = async () => (cached === undefined ? (cached = await read()) : cached);
  return {
    get: () => serial(async () => (await current()) ?? (cached = await write())),
    replace: () => serial(async () => (cached = await write())),
    async check(candidate) {
      if (typeof candidate !== 'string' || !KEY.test(candidate)) return false;
      const key = await serial(current);
      // Both sides are 32 ASCII bytes here (KEY above), so timingSafeEqual never sees a length mismatch.
      return !!key && timingSafeEqual(Buffer.from(candidate), Buffer.from(key));
    },
  };
}

function secret(name, make) {
  const file = join(dir, name);
  try {
    // 'wx' は既にあれば失敗する。同時起動でも片方の値だけが残る
    writeFileSync(file, make(), { mode: 0o600, flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  return readFileSync(file, 'utf8').trim();
}

export const token = () => secret('.token', () => randomBytes(18).toString('base64url'));
export const topic = () => secret('.topic', () => 'eho-' + randomBytes(12).toString('base64url'));
export function relaySecrets(make) {
  const file = join(dir, '.relay-identity');
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  // Publish both credentials together. Concurrent bridge start and pairing must
  // see either the winning complete file or no file, never a partial JSON write.
  const pending = `${file}.${randomBytes(8).toString('hex')}.tmp`;
  try {
    writeFileSync(pending, make(), { mode: 0o600, flag: 'wx' });
    linkSync(pending, file);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  } finally {
    try { unlinkSync(pending); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return readFileSync(file, 'utf8');
}
