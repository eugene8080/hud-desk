import { randomUUID } from 'node:crypto';
import { linkSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseOrigin } from '../app/src/bridge-origin.mjs';

const configPath = fileURLToPath(new URL('../bridge/config.local.json', import.meta.url));

// Windows only (2026-12-05, task flaky-tests-2): a file written a moment ago can still be open in another process
// (antivirus, the search indexer), and renaming the pending file over bridge/config.local.json then fails with EPERM,
// EACCES or EBUSY (tests/self-host.test.mjs failed so once in a full test run). Such a rename is tried again for up to
// 2 s, as npm's graceful-fs does; any other error, or the same one after 2 s, still fails the setup. On macOS and
// Linux the first try is the only one. scripts/setup-macos-config.mjs has the same loop as a copy of its own: its test
// runs that script alone from a temporary folder, so it cannot import this one.
// The options exist for tests/self-host.test.mjs: rename, platform, a clock and the pause, so the retry is checked
// without holding a real file open.
const TRANSIENT_RENAME = new Set(['EPERM', 'EACCES', 'EBUSY']);
export function renameRetrying(from, to, {
  rename = renameSync, platform = process.platform, now = Date.now, budgetMs = 2000,
  // A synchronous pause: savePublicOrigin and its caller (scripts/setup-windows.ps1) are synchronous throughout.
  pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
} = {}) {
  const deadline = now() + budgetMs;
  for (let waitMs = 10; ; waitMs = Math.min(waitMs * 2, 200)) {
    try {
      rename(from, to);
      return;
    } catch (error) {
      if (platform !== 'win32' || !TRANSIENT_RENAME.has(error?.code) || now() > deadline) throw error;
      pause(waitMs);
    }
  }
}

export function readLocalConfig(path = configPath) {
  try {
    const config = JSON.parse(readFileSync(path, 'utf8'));
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      throw new Error('bridge/config.local.json must contain a JSON object.');
    }
    return config;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    if (error instanceof SyntaxError) throw new Error('Fix invalid JSON in bridge/config.local.json and rerun setup.');
    throw error;
  }
}

// renameOptions: passed to renameRetrying (tests only).
export function savePublicOrigin(text, path = configPath, renameOptions = {}) {
  const origin = parseOrigin(text);
  if (!origin) throw new Error('The Tailscale address is not a valid HTTPS origin.');
  const existing = readLocalConfig(path);
  if (existing?.publicOrigin === origin) return 'already set';

  // Publish a complete JSON file. Exclusive creation protects a config created
  // after the first read, and a rerun with the same origin does not rewrite it.
  const pending = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(pending, JSON.stringify({ ...existing, publicOrigin: origin }, null, 2) + '\n', {
      flag: 'wx', mode: 0o600,
    });
    if (existing) renameRetrying(pending, path, renameOptions);
    else linkSync(pending, path);
  } finally {
    rmSync(pending, { force: true });
  }
  return existing ? 'merged publicOrigin' : 'created minimal config';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv[2] === '--check') readLocalConfig();
    else console.log(`Bridge config: ${savePublicOrigin(process.argv[2])}.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
