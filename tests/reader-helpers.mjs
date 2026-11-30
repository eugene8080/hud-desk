// Shared set-up for the Reader tests (2026-11-30): a bridge on a free port with a Reader in a
// temporary library, stub engines, and polling helpers. Synthetic data only.
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { request } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBridge } from '../bridge/server.mjs';

export const TOKEN = 'reader-fixture-token';
export const PRIVATE_HOST = 'device.example.test';
export const STUB = fileURLToPath(new URL('./fixtures/reader/stub-engine.mjs', import.meta.url));
export const ARTICLE_HTML = readFileSync(new URL('./fixtures/reader/article.html', import.meta.url), 'utf8');

// Removed after the test and again when the test process exits: node:test runs after-hooks in the
// order they were registered, so a Reader closed by a later hook can still write its index here.
const leftovers = new Set();
process.once('exit', () => { for (const dir of leftovers) rmSync(dir, { recursive: true, force: true }); });
// Claude Code's settings (the cloud runs' proxy, 2026-11-30) come from an empty folder in these tests,
// never from the user's ~/.claude: no test depends on, or connects to, the PC's real proxy.
process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'hud-reader-claude-'));
leftovers.add(process.env.CLAUDE_CONFIG_DIR);
export function tempDir(t, name = 'hud-reader-test-') {
  const dir = mkdtempSync(join(tmpdir(), name));
  leftovers.add(dir);
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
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
  const call = (path, { method = 'GET', body, token = TOKEN, host = PRIVATE_HOST, raw } = {}) => new Promise((resolve, reject) => {
    const data = raw ?? (body === undefined ? null : Buffer.from(JSON.stringify(body)));
    const req = request({ host: '127.0.0.1', port, path, method, headers: {
      host, ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}),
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
