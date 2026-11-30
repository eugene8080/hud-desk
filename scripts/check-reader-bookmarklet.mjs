// Local check of the 'Send to HUD Desk' bookmark against pages with strict Content-Security-Policy
// headers (2026-11-30). Starts, on this PC only:
// - a test bridge on http://localhost:BRIDGE_PORT (default 8797) with a temporary Reader library,
//   private host 'localhost', and a link fetch that refuses everything (no site is ever contacted);
// - a page server on http://localhost:PAGE_PORT (default 8798) with one synthetic article under three
//   policies: /open.html (no CSP), /connect.html (connect-src 'self': the bookmark's fetch is blocked,
//   the form fallback should work), /strict.html (connect-src 'self'; form-action 'self': both
//   blocked, the bookmark should say to paste the text).
// Each page has a button that runs the bookmark's own code (from GET /api/reader/bookmarklet for the
// test bridge) on a click, as tapping the bookmark would; location.href is given as an https article
// address, because the bookmark refuses http pages. GET /library on the page server lists what the
// test bridge received. Stop with Ctrl+C; the temporary library is deleted.
// Run: node scripts/check-reader-bookmarklet.mjs   (in an Orca terminal tab; open the pages in Chrome)
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBridge } from '../bridge/server.mjs';

const BRIDGE_PORT = Number(process.env.BRIDGE_PORT || 8797);
const PAGE_PORT = Number(process.env.PAGE_PORT || 8798);
const ARTICLE = readFileSync(new URL('../tests/fixtures/reader/article.html', import.meta.url), 'utf8');
const SHOWN_AT = 'https://news.example.test/2026/11/29/tidal-gardens.html?unlocked_article_code=GIFT123&smid=url-share';
const POLICIES = {
  '/open.html': null,
  '/connect.html': "default-src 'self'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'",
  '/strict.html': "default-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; style-src 'self' 'unsafe-inline'",
};

const dir = mkdtempSync(join(tmpdir(), 'hud-bookmark-check-'));
const bridge = createBridge({
  token: randomBytes(18).toString('base64url'), mailConfig: null, beeperConfig: null, privateHosts: ['localhost'],
  localAgentsConfig: false, readerConfig: { folder: false },
  readerOptions: { dir, log: line => console.log(`[reader] ${line}`),
    fetch: async () => { throw Object.assign(new Error('remote-failed'), { status: 403 }); } },
});
await new Promise(resolve => bridge.listen(BRIDGE_PORT, '127.0.0.1', resolve));
const { code } = await bridge.reader.routes['GET /api/reader/bookmarklet'](
  new URLSearchParams({ origin: `http://localhost:${BRIDGE_PORT}`, lang: 'en' }));
const body = code.slice('javascript:'.length);
// The bookmark's code with location.href standing in for an https article page.
const script = `(function () {
  var run = function () { (function (location) { ${body} })({ href: ${JSON.stringify(SHOWN_AT)} }); };
  document.getElementById('run').addEventListener('click', run);
  document.addEventListener('securitypolicyviolation', function (e) { console.log('[csp] ' + e.effectiveDirective + ' blocked ' + e.blockedURI); });
})();`;

function page(path) {
  const label = path === '/open.html' ? 'no CSP' : POLICIES[path];
  const bar = `<div style="padding:12px;background:#ffd"><button id="run" type="button" style="font-size:18px">Run HUD Desk bookmark</button> <span>CSP: ${label}</span></div>`;
  return ARTICLE.replace(/<body[^>]*>/i, match => `${match}${bar}`).replace('</body>', '<script src="/bookmark.js"></script></body>');
}

const pages = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/bookmark.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(script);
  }
  if (path === '/library') {
    const list = await bridge.reader.routes['GET /api/reader/list'](new URLSearchParams({ page: '0' }));
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(list.items.map(({ id, title, source, status, engine, length }) => ({ id, title, source, status, engine, length })), null, 1));
  }
  if (!Object.hasOwn(POLICIES, path)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
    ...(POLICIES[path] ? { 'content-security-policy': POLICIES[path] } : {}) });
  res.end(page(path));
});
await new Promise(resolve => pages.listen(PAGE_PORT, '127.0.0.1', resolve));
console.log(`Test bridge http://localhost:${BRIDGE_PORT}  (library ${dir})`);
for (const path of Object.keys(POLICIES)) console.log(`Page http://localhost:${PAGE_PORT}${path}`);
console.log(`Received: http://localhost:${PAGE_PORT}/library`);

const stop = () => {
  pages.close();
  bridge.close();
  rmSync(dir, { recursive: true, force: true });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
