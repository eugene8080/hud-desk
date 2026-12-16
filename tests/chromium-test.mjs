import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function devToolsPort(profile, browser) {
  const file = join(profile, 'DevToolsActivePort');
  for (let attempt = 0; attempt < 200 && browser.exitCode === null; attempt++) {
    try {
      const [port] = (await readFile(file, 'utf8')).split(/\r?\n/);
      if (/^\d+$/.test(port)) return port;
    } catch (error) {
      // On Windows the browser can have created the file but still hold it open for writing.
      if (error.code !== 'ENOENT' && error.code !== 'EBUSY') throw error;
    }
    await delay(50);
  }
  throw new Error('Browser did not publish its DevTools port');
}
