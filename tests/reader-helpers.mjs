// Shared set-up for the Reader tests (2026-11-30): a bridge on a free port with a Reader in a
// temporary library, stub engines, and polling helpers. Synthetic data only.
import { mkdtempSync, readFileSync, existsSync, realpathSync, writeFileSync } from 'node:fs';
import { lstat, mkdir, opendir, realpath, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, parse, relative, sep } from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createBridge } from '../bridge/server.mjs';
import { validateReaderFolder } from '../bridge/reader-folder-settings.mjs';

export const TOKEN = 'reader-fixture-token';
export const PRIVATE_HOST = 'device.example.test';
export const STUB = fileURLToPath(new URL('./fixtures/reader/stub-engine.mjs', import.meta.url));
export const ARTICLE_HTML = readFileSync(new URL('./fixtures/reader/article.html', import.meta.url), 'utf8');
export const ARTICLE_INTRO = 'Volunteers are opening the gates for a winter garden tour.';
export const ARTICLE_VARIANTS_HTML = ARTICLE_HTML.replace(/<title>.*?<\/title>/, '<title>Search headline</title>')
  .replace('content="Tidal Gardens of the North Coast"', 'content="Social headline"')
  .replace('</head>', '<script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"Search headline"}</script></head>')
  .replace('</h1>', `</h1>${`<p>${ARTICLE_INTRO}</p>`.repeat(3)}<p>The walk starts at the harbour.</p><p>${ARTICLE_INTRO}</p>`)
  .replace('</article>', `<p>${ARTICLE_INTRO}</p></article>`);

// Match fs/promises.realpath() used by Reader fixtures, including Windows 8.3 temp aliases.
const temp = realpathSync.native(tmpdir());
// Wait for each test's Reader and server to close before removing their files.
const fixtureRoot = mkdtempSync(join(temp, 'hud-reader-suite-'));
after(() => rm(fixtureRoot, { recursive: true, force: true, maxRetries: 5 }));
// Claude Code's settings (the cloud runs' proxy, 2026-11-30) come from an empty folder in these tests,
// never from the user's ~/.claude: no test depends on, or connects to, the PC's real proxy.
process.env.CLAUDE_CONFIG_DIR = join(fixtureRoot, 'claude');
export function tempDir(_t, name = 'hud-reader-test-') {
  return mkdtempSync(join(fixtureRoot, name));
}

// Present OS temp fixtures to the real folder validator under a synthetic top-level path.
// This keeps the checks on fixture descendants without requiring a writable folder outside AppData
// on Windows or /private on macOS. Filesystem operations still use the real temp folder.
const tempPrefix = temp.endsWith(sep) ? temp : temp + sep;
const virtualTemp = join(parse(temp).root, 'HudReaderTest');
const tempPath = path => join(temp, relative(virtualTemp, path));
const fixtureFolderIo = {
  lstat: path => lstat(tempPath(path)),
  mkdir: path => mkdir(tempPath(path)),
  opendir: path => opendir(tempPath(path)),
  realpath: async path => join(virtualTemp, relative(temp, await realpath(tempPath(path)))),
};
export async function validateTempReaderFolder(path, options) {
  if (typeof path !== 'string' || !path.startsWith(tempPrefix)) {
    return validateReaderFolder(path, { repo: fileURLToPath(new URL('..', import.meta.url)), ...options });
  }
  const validated = await validateReaderFolder(virtualTemp + sep + path.slice(tempPrefix.length), { ...options, io: fixtureFolderIo });
  return tempPath(validated);
}

// A folder-intake fixture has its own empty News configuration, so starting it needs no public feeds.
export function existingReaderDir(t) {
  const dir = tempDir(t);
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ news: { feeds: [] } }));
  return dir;
}

// A stub engine command: node <stub> <mode> <record file> <engine args...>.
export const stub = (mode, record) => ({ file: process.execPath, args: [STUB, mode, record] });

export function records(file) {
  return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
}

// An engines object for routes that must not touch Marker, Claude or Codex.
export const noEngines = {
  available: () => ({ text: true, marker: false, claude: false, codex: false }),
  ready: async engine => engine === 'text',
  probeMarker: async () => false,
};

export async function serve(t, { readerConfig = { folder: false }, readerOptions = {}, start = false, aiOptions } = {}) {
  const server = createBridge({ token: TOKEN, mailConfig: null, beeperConfig: null, privateHosts: [PRIVATE_HOST],
    localAgentsConfig: false, readerConfig, readerOptions, aiOptions });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await server.reader?.close();
  });
  if (start) await server.reader.start();
  const { port } = server.address();
  const call = (path, { method = 'GET', body, token = TOKEN, host = PRIVATE_HOST, raw, contentType = 'application/json' } = {}) => new Promise((resolve, reject) => {
    const data = raw ?? (body === undefined ? null : Buffer.from(JSON.stringify(body)));
    const req = request({ host: '127.0.0.1', port, path, method, headers: {
      host, ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(data ? { 'content-type': contentType, 'content-length': data.length } : {}),
    } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, data: json });
      });
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
  return { server, reader: server.reader, call,
    get: path => call(path), post: (path, body) => call(path, { method: 'POST', body }) };
}

export async function until(check, { timeout = 15_000, step = 25 } = {}) {
  const started = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - started > timeout) throw new Error('condition not met in time');
    await new Promise(resolve => setTimeout(resolve, step));
  }
}

// Collects console.log/console.error lines for the duration of a test.
export function captureConsole(t) {
  const lines = [];
  const { log, error } = console;
  console.log = (...args) => { lines.push(args.join(' ')); };
  console.error = (...args) => { lines.push(args.join(' ')); };
  t.after(() => { console.log = log; console.error = error; });
  return lines;
}
