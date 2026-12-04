// Send to HUD Desk from Android's share sheet (Eugene, 2026-12-04: "do the android share sheet"). The bridge
// serves a small installable web app under /share/ on its own origin (the tailnet https address the phone
// already uses). Installed from Chrome on the phone (menu > Add to home screen > Install), it appears in every
// app's share sheet as HUD Desk; a shared link goes to POST /api/reader/link with the add-only key, and the
// bridge fetches it (docs/reader.md 'Share from other apps and the desktop extension').
//
// - Files: a fixed list (no path from the request reaches the file system), from bridge/share/, plus
//   /share/send-core.js = extension/lib/send-core.js (the code the desktop extension shares).
// - Behind the private-host gate, like every Reader route: the pages hold nothing secret, but a host the gate
//   refuses gets nothing from this bridge.
// - A strict CSP on the pages: scripts, styles, pictures, the manifest, the service worker and fetches from
//   this origin only; no inline script, no frames, no form posts. No third-party request anywhere.
// - The add-only key never travels in a URL the server sees: the setup address carries it in the fragment
//   (#key=...), which the browser keeps to itself; setup.js stores it and removes it from the address bar.
// - The service worker (sw.js) caches the pages so the share page opens, and can say 'the bridge did not
//   answer', while the PC is off. Its cache name carries a hash of every file below, put in when sw.js is
//   served, so a bridge update (new files) makes Chrome install a new worker and drop the old cache.
// - Nothing is logged here: the share page's address carries the shared link in its query.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SHARE_DIR = new URL('./share/', import.meta.url);
const CORE = new URL('../extension/lib/send-core.js', import.meta.url);

export const SHARE_PAGE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; " +
  "manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
// The worker's own CSP: it fetches (and caches) this origin's files only.
const WORKER_CSP = "default-src 'none'; connect-src 'self'";

const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  webmanifest: 'application/manifest+json', png: 'image/png',
};
// path -> the file (a URL), its type.
export const SHARE_FILES = new Map([
  ['/share/', [new URL('index.html', SHARE_DIR), 'html']],
  ['/share/receive', [new URL('receive.html', SHARE_DIR), 'html']],
  ['/share/common.js', [new URL('common.js', SHARE_DIR), 'js']],
  ['/share/setup.js', [new URL('setup.js', SHARE_DIR), 'js']],
  ['/share/receive.js', [new URL('receive.js', SHARE_DIR), 'js']],
  ['/share/send-core.js', [CORE, 'js']],
  ['/share/share.css', [new URL('share.css', SHARE_DIR), 'css']],
  ['/share/manifest.webmanifest', [new URL('manifest.webmanifest', SHARE_DIR), 'webmanifest']],
  ['/share/icon-192.png', [new URL('icon-192.png', SHARE_DIR), 'png']],
  ['/share/icon-512.png', [new URL('icon-512.png', SHARE_DIR), 'png']],
  ['/share/sw.js', [new URL('sw.js', SHARE_DIR), 'js']],
]);
const VERSION_MARK = '@SHARE_VERSION@';

// A hash of every served file: the service worker's cache version.
export async function shareVersion() {
  const hash = createHash('sha256');
  for (const [path, [file]] of SHARE_FILES) {
    hash.update(path);
    hash.update(await readFile(file));
  }
  return hash.digest('hex').slice(0, 16);
}

function reply(res, status, headers, body) {
  res.writeHead(status, headers);
  res.end(body);
}

export async function serveShare(req, res, url, privateHostAllowed) {
  // The bridge's generic answer allows any origin; these files are for this origin's own pages only.
  res.removeHeader('access-control-allow-origin');
  const base = { 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    'cross-origin-resource-policy': 'same-origin' };
  const json = (status, error) => reply(res, status, { ...base, 'content-type': 'application/json; charset=utf-8' }, JSON.stringify({ error }));
  if (!privateHostAllowed(req.headers)) return json(403, 'private-route');
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405, { ...base, allow: 'GET, HEAD' }, '');
  if (url.pathname === '/share') return reply(res, 308, { ...base, location: '/share/' }, '');
  const entry = SHARE_FILES.get(url.pathname);
  if (!entry) return json(404, 'not found');
  const [file, kind] = entry;
  let body;
  try {
    body = await readFile(file);
    if (url.pathname === '/share/sw.js') body = Buffer.from(body.toString('utf8').replaceAll(VERSION_MARK, await shareVersion()));
  } catch (error) {
    console.error(`[share] ${url.pathname}: ${error?.code ?? 'read failed'} (${fileURLToPath(file).split(/[\\/]/).at(-1)})`);
    return json(500, 'internal');
  }
  const headers = { ...base, 'content-type': TYPES[kind], 'content-length': body.length };
  if (kind === 'html') Object.assign(headers, { 'content-security-policy': SHARE_PAGE_CSP, 'x-frame-options': 'DENY' });
  if (url.pathname === '/share/sw.js') headers['content-security-policy'] = WORKER_CSP;
  return reply(res, 200, headers, req.method === 'HEAD' ? undefined : body);
}
