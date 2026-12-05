// Local smoke test of Send to HUD Desk's Android share target and desktop extension in a real Chrome
// (2026-12-04). It runs, on this PC only:
// - a test bridge on http://localhost:<free port> with a temporary Reader library, private host 'localhost', a
//   link fetch that refuses everything and an address check that accepts only *.example.test names (no site
//   and no DNS server is ever contacted);
// - Chrome, headless, with a NEW temporary profile (deleted at the end), driven over the DevTools protocol. All
//   of Chrome's non-localhost traffic goes to a dead proxy (127.0.0.1:9), so nothing leaves this PC and nothing
//   goes out direct; localhost is outside the proxy (Chrome's own loopback rule).
// Checks: the share pages under the CSP (module scripts, the service worker), the key from the setup address's
// fragment (kept, taken out of the address bar), Chrome's parse of the manifest and its installability errors,
// one share (/share/receive?text=...) reaching the bridge; a local page whose script fills its declared
// paywalled part after 1.5 s, read by the extension's own pageAccess; a delayed credit line that starts as
// Loading... and fills after 1.5 s (the loading-placeholder wait); and the extension loaded unpacked
// through DevTools, with its service worker, APIs, commands, alarm and optional host access. A second
// copy has fixture-only grants to verify that Chrome claims a job via the local bridge's WebSocket
// after the worker's 30-second idle window, with the alarm off. Chrome's own share
// sheet, a WebAPK install and the extension's permission prompt (it needs a click) need a phone and a person:
// not covered.
// Run: node scripts/check-send-share.mjs [path to chrome.exe]   (exit code 1 when a check fails)
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBridge } from '../bridge/server.mjs';
import { copyPage, MAX_PAGE_HTML_BYTES, PAGE_DROP } from '../extension/lib/send-core.js';
import { BROWSER_ALARM } from '../extension/lib/browser-jobs.js';
import { STORE } from '../extension/lib/extension-store.js';
import { pageAccess, partMissing } from '../extension/lib/page-access.js';

const CHROME = process.argv[2] ?? [
  join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(path => path && existsSync(path));
const EXTENSION = fileURLToPath(new URL('../extension', import.meta.url));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---- The test bridge -----------------------------------------------------------------------------------
const library = mkdtempSync(join(tmpdir(), 'hud-share-check-'));
const bridge = createBridge({
  token: randomBytes(18).toString('base64url'), mailConfig: null, beeperConfig: null, privateHosts: ['localhost'],
  localAgentsConfig: false, readerConfig: { folder: false },
  readerOptions: { dir: library, log: () => {},
    checkPublic: async url => { if (!/^https:\/\/[a-z.]+\.example\.test\//.test(url)) throw new Error('remote-refused'); },
    fetch: async () => { throw Object.assign(new Error('remote-failed'), { status: 403 }); } },
});
await new Promise(resolve => bridge.listen(0, '127.0.0.1', resolve));
const origin = `http://localhost:${bridge.address().port}`;
const { setup } = await bridge.reader.routes['GET /api/reader/bookmarklet'](new URLSearchParams({ origin, lang: 'en' }));
const key = /#key=([A-Za-z0-9_-]{32})$/.exec(setup)[1];

// ---- Chrome over the DevTools protocol ---------------------------------------------------------------------
// A new profile, no background traffic, every non-localhost request to a dead proxy.
const QUIET = ['--headless', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
  '--disable-sync', '--disable-default-apps', '--metrics-recording-only', '--proxy-server=http://127.0.0.1:9'];
async function stopChrome(child, profile) {
  child.kill();
  // Chrome's subprocesses can briefly keep profile files open after the parent exits on Windows.
  await rm(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 });
}
async function launch(extraArgs) {
  const profile = mkdtempSync(join(tmpdir(), 'hud-share-chrome-'));
  const child = spawn(CHROME, [...QUIET, `--user-data-dir=${profile}`, '--remote-debugging-port=0', ...extraArgs, 'about:blank'], { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    try { port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* not yet */ }
  }
  if (!port) throw new Error('Chrome did not open its DevTools port');
  const stop = () => stopChrome(child, profile);
  return { port, stop };
}
// Chrome over a pipe (fd 3 in, fd 4 out; messages end with a NUL byte): the transport Extensions.loadUnpacked
// requires, with --enable-unsafe-extension-debugging. send(method, params, sessionId) for an attached target.
async function launchPipe() {
  const profile = mkdtempSync(join(tmpdir(), 'hud-share-chrome-'));
  const child = spawn(CHROME, [...QUIET, `--user-data-dir=${profile}`, '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const pending = new Map();
  let buffer = '', next = 0;
  child.stdio[4].on('data', chunk => {
    buffer += chunk.toString('utf8');
    for (let end = buffer.indexOf('\0'); end >= 0; end = buffer.indexOf('\0')) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const waiting = message.id && pending.get(message.id);
      if (!waiting) continue;
      pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message)); else waiting.resolve(message.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    child.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) })}\0`);
  });
  const stop = () => stopChrome(child, profile);
  await send('Browser.getVersion');
  return { send, stop };
}

async function extensionWorker(pipe, id) {
  for (let i = 0; i < 40; i++) {
    const { targetInfos } = await pipe.send('Target.getTargets');
    const worker = targetInfos.find(entry => entry.type === 'service_worker' && entry.url === `chrome-extension://${id}/background.js`);
    if (worker) return worker;
    await sleep(250);
  }
}

async function checkBrowserWake(pipe) {
  const fixtureDir = join(library, 'extension-fixture');
  cpSync(EXTENSION, fixtureDir, { recursive: true });
  const manifestPath = join(fixtureDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  // The shipped manifest's optional grants were already checked. This test requires no permission dialog.
  manifest.host_permissions = ['http://localhost/*', 'https://*.example.test/*'];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const { id } = await pipe.send('Extensions.loadUnpacked', { path: fixtureDir });
  const worker = await extensionWorker(pipe, id);
  if (!worker) throw new Error('WebSocket fixture worker did not start');

  const seen = new EventEmitter();
  const request = bridge.reader.browserRequest;
  bridge.reader.browserRequest = async input => {
    const answer = await request(input);
    if (input.action === 'poll-profile') seen.emit('poll', true);
    if (input.action === 'claim' && input.wake === 'push') seen.emit('push', answer.job.id);
    return answer;
  };
  const waitFor = event => once(seen, event, { signal: AbortSignal.timeout(5000) }).catch(() => []);
  await bridge.reader.routes['POST /api/reader/settings'](null, { browserSites: ['example.test'] });
  const { sessionId } = await pipe.send('Target.attachToTarget', { targetId: worker.targetId, flatten: true });
  const polling = waitFor('poll');
  const configured = await pipe.send('Runtime.evaluate', { awaitPromise: true, expression: `(async () => {
    await chrome.alarms.clear(${JSON.stringify(BROWSER_ALARM)});
    await chrome.storage.local.set(${JSON.stringify({ [STORE]: { origin, key } })});
  })()` }, sessionId);
  if (configured.exceptionDetails) throw new Error('WebSocket fixture setup failed');
  await pipe.send('Target.detachFromTarget', { sessionId });
  const [firstPoll] = await polling;
  if (!firstPoll) throw new Error('WebSocket fixture did not poll after setup');

  // Chrome would stop an idle worker after 30 seconds. With no alarm or debugger attached, only the socket
  // can bring the share to the worker. The disposable Chrome profile's dead proxy blocks the article load.
  await sleep(32_000);
  const pushed = waitFor('push');
  const { status } = await fetch(`${origin}/api/reader/link`, {
    method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ url: 'https://news.example.test/socket-smoke' }),
  }).then(response => response.json());
  const [claim] = await pushed;
  check('Chrome claims a queued share via the local WebSocket after 32 seconds idle', status === 'pending' && !!claim);
}

function connect(url) {
  const socket = new WebSocket(url);
  let next = 0;
  const pending = new Map();
  const events = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    } else events.get(message.method)?.(message.params);
  };
  const ready = new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const send = async (method, params = {}) => {
    await ready;
    const id = ++next;
    socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  };
  return { send, on: (method, listener) => events.set(method, listener), close: () => socket.close() };
}
const evaluate = async (page, expression) => (await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
async function until(page, expression, timeoutMs = 10_000) {
  const started = Date.now();
  for (;;) {
    const value = await evaluate(page, expression).catch(() => null);
    if (value) return value;
    if (Date.now() - started > timeoutMs) return value;
    await sleep(150);
  }
}

let chrome;
try {
  if (!CHROME) throw new Error('Chrome not found: pass the path to chrome.exe');
  chrome = await launch(['--disable-extensions']);
  const target = await (await fetch(`http://127.0.0.1:${chrome.port}/json/new?about:blank`, { method: 'PUT' })).json();
  const page = connect(target.webSocketDebuggerUrl);
  await page.send('Page.enable');
  await page.send('Runtime.enable');

  // 1. The setup page with the key in the fragment.
  await page.send('Page.navigate', { url: `${origin}/share/#key=${key}` });
  const kept = await until(page, "localStorage.getItem('hudDeskShareKey')");
  const state = await evaluate(page, "document.getElementById('state').textContent");
  check('setup page ran under its CSP and kept the key', kept === key && state.startsWith('Saved on this phone.'), state);
  check('the key left the address bar', (await evaluate(page, 'location.href')) === `${origin}/share/`);
  const worker = await until(page, "navigator.serviceWorker.getRegistration('/share/').then(r => r && r.active ? r.active.state : '')");
  check('service worker active for /share/', worker === 'activated', worker);

  // 2. Chrome's own reading of the manifest.
  const manifest = await page.send('Page.getAppManifest');
  check('Chrome parsed the manifest without errors', manifest.errors.length === 0, JSON.stringify(manifest.errors));
  const parsed = manifest.data ? JSON.parse(manifest.data) : {};
  check('manifest has the GET share target', parsed.share_target?.action === '/share/receive');
  const installability = await page.send('Page.getInstallabilityErrors').catch(error => ({ installabilityErrors: [{ errorId: error.message }] }));
  check('Chrome reports no installability errors', installability.installabilityErrors.length === 0, JSON.stringify(installability.installabilityErrors));

  // 3. A share, as Android opens the share target.
  const shared = new URLSearchParams({ title: '', text: 'The harbour reopens https://news.example.test/2026/11/29/harbour.html?smid=share' });
  await page.send('Page.navigate', { url: `${origin}/share/receive?${shared}` });
  const heading = await until(page, "document.getElementById('heading').textContent !== 'Sending to HUD Desk…' && document.getElementById('heading').textContent");
  check('the share page said Added to HUD Desk', heading === 'Added to HUD Desk', heading);
  check('the shared link left the address bar', (await evaluate(page, 'location.href')) === `${origin}/share/receive`);
  const items = (await bridge.reader.routes['GET /api/reader/list'](new URLSearchParams({ page: '0' }))).items;
  check('the bridge has the link with the shared title', items.some(item => item.source === 'link' && item.title === 'The harbour reopens'));

  // DevTools serves both HTTPS documents locally before they reach the network.
  const fixture = 'https://news.example.test/capture-smoke/';
  const end = fixture + 'article';
  // A subscriber's page as the site sends it: the free start in the HTML, the declared paywalled part filled by the
  // page's own script after a delay (the site's subscription check). Invented text.
  const paywalled = fixture + 'paywalled';
  const declared = JSON.stringify({ '@context': 'https://schema.org', '@type': 'NewsArticle', isAccessibleForFree: false,
    hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywall' } });
  const locked = '<p>The board also plans a night crossing for the busiest weekends, with the same crew rota.</p>'.repeat(7);
  const paywalledHtml = `<script type="application/ld+json">${declared}</script><article><h1>Harbour opens</h1>` +
    `<p>${'The first ferry departed at dawn. '.repeat(20)}</p></article>` +
    `<script>setTimeout(() => document.querySelector('article').insertAdjacentHTML('beforeend', ${JSON.stringify(`<div class="paywall">${locked}</div>`)}), 1500)</script>`;
  // A late credit line: starts as Loading..., replaced by the page's script after 1.5 s (invented text).
  const delayed = fixture + 'delayed-credit';
  const credit = '— With assistance from Alex Example.';
  const delayedHtml = `<article><h1>Harbour opens</h1><p>${'The first ferry departed at dawn. '.repeat(20)}</p>` +
    `<p><em class="credit">Loading...</em></p></article>` +
    `<script>setTimeout(() => { const n = document.querySelector('.credit'); if (n) n.textContent = ${JSON.stringify(credit)}; }, 1500)</script>`;
  page.on('Fetch.requestPaused', ({ requestId, request }) => {
    if (request.url === fixture + 'slow-image') return; // Withhold the image until Chrome closes.
    const html = request.url === end
      ? `<article><h1>Harbour opens</h1><p>${'The first ferry departed at dawn. '.repeat(20)}</p></article><img src="slow-image">`
      : request.url === paywalled ? paywalledHtml
        : request.url === delayed ? delayedHtml : '<main>Preparing the article</main>';
    void page.send('Fetch.fulfillRequest', { requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
      body: Buffer.from(`<!doctype html><title>Smoke fixture</title>${html}`).toString('base64'),
    }).catch(() => {});
  });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: fixture + '*' }] });
  await page.send('Page.navigate', { url: fixture });
  const start = await until(page, `location.href === ${JSON.stringify(fixture)} && document.readyState === 'complete'`);
  check('the first fixture document completed', start);
  if (start) {
    await evaluate(page, `setTimeout(() => location.replace(${JSON.stringify(end)}), 50)`);
    const interactive = await until(page, `location.href === ${JSON.stringify(end)} && document.readyState === 'interactive'`);
    const captured = interactive && await evaluate(page,
      `(${copyPage})(...${JSON.stringify([MAX_PAGE_HTML_BYTES, PAGE_DROP, ['example.test']])})`);
    check('the second document is copied while its image is still loading',
      captured?.url === end && captured.html.includes('The first ferry departed at dawn.'));
  }
  // The paywall wait's reading in a real Chrome: the extension's own pageAccess source, as executeScript runs it.
  const readAccess = `(${pageAccess})(null, ${JSON.stringify(PAGE_DROP)})`;
  await page.send('Page.navigate', { url: paywalled });
  const paywallLoaded = await until(page, `location.href === ${JSON.stringify(paywalled)} && document.readyState === 'complete'`);
  const before = paywallLoaded && await evaluate(page, readAccess);
  check('a declared paywalled part not yet filled reads as missing', before && before.loading === false && partMissing(before),
    JSON.stringify(before));
  const filled = before && await until(page, `(() => { const a = ${readAccess}; return a.partChars >= 500 && a; })()`);
  check('the same part reads as there once the page filled it', filled && !partMissing(filled), JSON.stringify(filled));
  const fullCopy = filled && await evaluate(page, `(${copyPage})(...${JSON.stringify([MAX_PAGE_HTML_BYTES, PAGE_DROP, ['example.test']])})`);
  check('the copy after the fill holds the paywalled text', fullCopy?.html?.includes('night crossing for the busiest weekends'));
  // Loading placeholder: the same pageAccess reading sees it before the credit fills, then not after.
  await page.send('Page.navigate', { url: delayed });
  const creditLoaded = await until(page, `location.href === ${JSON.stringify(delayed)} && document.readyState === 'complete'`);
  const beforeCredit = creditLoaded && await evaluate(page, readAccess);
  check('a Loading... credit line reads as a placeholder', beforeCredit && beforeCredit.placeholder === true,
    JSON.stringify(beforeCredit));
  const creditFilled = beforeCredit && await until(page,
    `(() => { const a = ${readAccess}; return a.placeholder === false && document.querySelector('.credit')?.textContent; })()`);
  check('the credit fills and the placeholder reading clears', creditFilled === credit, creditFilled);
  const creditCopy = creditFilled && await evaluate(page, `(${copyPage})(...${JSON.stringify([MAX_PAGE_HTML_BYTES, PAGE_DROP, ['example.test']])})`);
  check('the copy after the credit fill holds the assistance line', creditCopy?.html?.includes('With assistance from Alex Example'));
  page.close();
  await chrome.stop();
  chrome = null;

  // 4. The extension, loaded unpacked (as Developer mode > Load unpacked does).
  const pipe = await launchPipe();
  chrome = pipe;
  const loaded = await pipe.send('Extensions.loadUnpacked', { path: EXTENSION }).catch(error => ({ error: error.message }));
  check('Chrome loaded the extension unpacked', loaded.id, loaded.id ?? loaded.error);
  if (loaded.id) {
    const worker = await extensionWorker(pipe, loaded.id);
    check('its module service worker started', worker);
    if (worker) {
      const { sessionId } = await pipe.send('Target.attachToTarget', { targetId: worker.targetId, flatten: true });
      const raw = await pipe.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => JSON.stringify({
        name: chrome.runtime.getManifest().name,
        apis: ['action', 'contextMenus', 'scripting', 'commands', 'storage', 'permissions', 'alarms', 'declarativeNetRequest'].filter(api => !chrome[api]),
        granted: (await chrome.permissions.getAll()).origins,
        pollMinutes: (await chrome.alarms.get('hud-desk-browser-jobs'))?.periodInMinutes,
        commands: (await chrome.commands.getAll()).map(command => command.name),
        // update() fails for a menu id that does not exist: both entries were made on install.
        menus: await Promise.all(['hud-desk-page', 'hud-desk-link'].map(id => chrome.contextMenus.update(id, {}).then(() => true, () => false))),
      }))()` }, sessionId);
      const info = raw.result?.type === 'string' ? JSON.parse(raw.result.value) : { error: raw.exceptionDetails?.exception?.description };
      check('it is Send to HUD Desk, with its APIs', info.name === 'Send to HUD Desk' && info.apis?.length === 0, JSON.stringify(info));
      check('no host access until the options page asks', Array.isArray(info.granted) && info.granted.length === 0, JSON.stringify(info.granted));
      check('its shortcut command is registered', info.commands?.includes('send-page'), JSON.stringify(info.commands));
      check('its two context-menu entries exist', info.menus?.every(Boolean), JSON.stringify(info.menus));
      check('the Chrome job alarm repeats every 30 seconds', info.pollMinutes === 0.5, JSON.stringify(info.pollMinutes));
    }
    await checkBrowserWake(pipe);
  }
} catch (error) {
  check('smoke test ran', false, error.message);
} finally {
  if (chrome) await chrome.stop();
  await new Promise(resolve => bridge.close(resolve));
  await bridge.reader?.close();
  rmSync(library, { recursive: true, force: true, maxRetries: 5 });
}
const failed = results.filter(result => !result.ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
