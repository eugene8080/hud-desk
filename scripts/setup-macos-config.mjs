import fs from 'node:fs';
import path from 'node:path';

const [file, origin] = process.argv.slice(2);

// Windows only (2026-12-04, task flaky-tests): tests/setup-macos.test.mjs runs this macOS script under Git Bash on
// Windows, where a file written a moment ago can still be open in another process (antivirus, the search indexer)
// and a rename then fails with EPERM, EACCES or EBUSY (seen once in a loaded full test run). Such a rename is tried
// again for up to 2 s, as npm's graceful-fs does; any other error, or the same one after 2 s, still fails the
// update. On macOS the first try is the only one.
const TRANSIENT = new Set(['EPERM', 'EACCES', 'EBUSY']);
function renameRetrying(from, to) {
  const deadline = Date.now() + 2000;
  for (let waitMs = 10; ; waitMs = Math.min(waitMs * 2, 200)) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      if (process.platform !== 'win32' || !TRANSIENT.has(error.code) || Date.now() > deadline) throw error;
      // A synchronous pause: this script is synchronous from start to end.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs);
    }
  }
}

try {
  let previous;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile()) throw new Error('expected a regular file');
    previous = { text: fs.readFileSync(file, 'utf8'), mode: stat.mode & 0o777 };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  let config;
  try {
    config = previous ? JSON.parse(previous.text) : {};
  } catch {
    throw new Error('invalid JSON');
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('expected a JSON object');
  }

  // The first call validates the existing file before any Serve or startup changes.
  if (origin && config.publicOrigin !== origin) {
    config.publicOrigin = origin;
    const dir = fs.mkdtempSync(path.join(path.dirname(file), '.setup-macos-'));
    const staged = path.join(dir, 'config.json');
    try {
      fs.writeFileSync(staged, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
      if (previous) {
        fs.chmodSync(staged, previous.mode);
        if (fs.readFileSync(file, 'utf8') !== previous.text) {
          throw new Error('file changed during setup. Rerun setup to apply publicOrigin');
        }
        renameRetrying(staged, file);
      } else {
        // Create atomically and fail if another process has already created the file.
        fs.linkSync(staged, file);
      }
    } finally {
      if (fs.existsSync(staged)) fs.unlinkSync(staged);
      fs.rmdirSync(dir);
    }
  }
} catch (error) {
  console.error(`Could not update ${file}: ${error.code ?? error.message}`);
  process.exitCode = 1;
}
