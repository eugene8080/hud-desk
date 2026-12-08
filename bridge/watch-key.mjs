import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WATCH_KEY_FILE = fileURLToPath(new URL('../.local/watch-key.sha256', import.meta.url));
const digest = value => createHash('sha256').update(value).digest();
const KEY = /^[A-Za-z0-9_-]{43}$/;
const HASH = /^[a-f0-9]{64}$/;

export function watchKey(file = WATCH_KEY_FILE) {
  async function stored() {
    try {
      const hash = (await readFile(file, 'utf8')).trim();
      return HASH.test(hash) ? Buffer.from(hash, 'hex') : null;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }
  return {
    async check(candidate) {
      if (!KEY.test(candidate)) return false;
      // Read the hash each time so CLI rotation and revocation apply without a restart.
      const hash = await stored();
      return hash !== null && timingSafeEqual(hash, digest(candidate));
    },
    async status() { return (await stored()) !== null; },
    async revoke() { await rm(file, { force: true }); },
    async replace() {
      const key = randomBytes(32).toString('base64url');
      await mkdir(dirname(file), { recursive: true });
      const temp = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
      try {
        await writeFile(temp, digest(key).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
        await rename(temp, file);
      } finally {
        await rm(temp, { force: true });
      }
      return key;
    },
  };
}
