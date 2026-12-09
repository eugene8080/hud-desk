// Public image-only listener for HUD Watch chat photos (2026-12-09; docs/watch-api.md).
// Garmin's makeImageRequest is fetched by Garmin's internet image servers, not the phone, so a
// tailnet-only bridge never sees GET /api/watch/img/*. When configured, the bridge starts a second
// node:http server on 127.0.0.1 only that answers GET/HEAD of that path; Funnel points at this
// listener, not at the main bridge. That separation is the security boundary: this handler never
// reaches any other route, the pairing token, the watch key or the private-host gate.
import { createServer } from 'node:http';
import { PHOTO_PATH } from './watch-photo.mjs';

export const PUBLIC_IMAGE_HEADERS_MS = 10_000;
export const PUBLIC_IMAGE_REQUEST_MS = 15_000;
export const PUBLIC_IMAGE_RATE = 60;
export const PUBLIC_IMAGE_RATE_MS = 60_000;
export const PUBLIC_IMAGE_REFUSED_LOG = 10;

const PHOTO_ROUTE = new RegExp(`^${PHOTO_PATH.replaceAll('/', '\\/')}([A-Za-z0-9_-]{22})$`);

// config.watch.publicImages: { port, origin }. Off (null) unless both are valid. Placeholders only in docs.
export function readPublicImagesConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const port = raw.port;
  // 0: OS-assigned ephemeral port (tests). Live configs use a fixed port such as 8789.
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535) return null;
  if (typeof raw.origin !== 'string' || !raw.origin) return null;
  let url;
  try { url = new URL(raw.origin); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;
  return { port, origin: url.origin };
}

function printableUa(value, max = 60) {
  const text = String(value ?? '').replace(/[^\x20-\x7e]/g, '').slice(0, max);
  return text || '-';
}

// photos: createWatchPhotos(); settings from readPublicImagesConfig. Returns null when settings are off.
export function createPublicImageListener(photos, settings, { log = console.log, now = Date.now } = {}) {
  if (!settings) return null;
  const { port, origin } = settings;
  const hits = [];
  const refusedAt = [];
  let refusedSuppressed = 0;
  let started = false;

  const prune = (list, windowMs) => {
    const cut = now() - windowMs;
    while (list.length && list[0] < cut) list.shift();
  };

  // When the refuse-log window has drained, emit the real suppressed count once (no timer).
  const flushSuppressed = () => {
    prune(refusedAt, PUBLIC_IMAGE_RATE_MS);
    if (refusedAt.length === 0 && refusedSuppressed > 0) {
      log(`[watch] public /api/watch/img/* refused-suppressed count=${refusedSuppressed}`);
      refusedSuppressed = 0;
    }
  };

  const server = createServer((req, res) => {
    const startedAt = now();
    const method = req.method === 'GET' || req.method === 'HEAD' ? req.method : String(req.method || '?');
    // No request body is read; discard anything the client sends.
    req.resume();

    const refuse = status => {
      res.writeHead(status);
      res.end();
      const ms = Math.max(0, now() - startedAt);
      flushSuppressed();
      if (refusedAt.length < PUBLIC_IMAGE_REFUSED_LOG) {
        refusedAt.push(now());
        const ua = status === 429 ? printableUa(req.headers['user-agent']) : '-';
        log(`[watch] public /api/watch/img/* ${status} ${method} bytes=0 ${ms}ms ua=${ua}`);
        return;
      }
      refusedSuppressed++;
    };

    prune(hits, PUBLIC_IMAGE_RATE_MS);
    if (hits.length >= PUBLIC_IMAGE_RATE) {
      // Past the cap: 429 without touching any token and without growing `hits` (a flood must not
      // accumulate one entry per refused request). The window reopens 60 s after the oldest counted hit.
      return refuse(429);
    }
    hits.push(now());

    if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(404);

    let pathname;
    try { pathname = new URL(req.url || '/', 'http://watch.invalid').pathname; }
    catch { return refuse(404); }
    const match = PHOTO_ROUTE.exec(pathname);
    if (!match) return refuse(404);
    const token = match[1];

    if (req.method === 'HEAD') {
      const jpeg = photos.peek(token);
      if (!jpeg) return refuse(404);
      flushSuppressed();
      const ms = Math.max(0, now() - startedAt);
      log(`[watch] public /api/watch/img/* 200 HEAD bytes=${jpeg.length} ${ms}ms ua=${printableUa(req.headers['user-agent'])}`);
      res.writeHead(200, {
        'content-type': 'image/jpeg',
        'content-length': jpeg.length,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      return res.end();
    }

    const jpeg = photos.take(token);
    if (!jpeg) return refuse(404);
    flushSuppressed();
    const ms = Math.max(0, now() - startedAt);
    log(`[watch] public /api/watch/img/* 200 GET bytes=${jpeg.length} ${ms}ms ua=${printableUa(req.headers['user-agent'])}`);
    res.writeHead(200, {
      'content-type': 'image/jpeg',
      'content-length': jpeg.length,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    return res.end(jpeg);
  });

  server.headersTimeout = PUBLIC_IMAGE_HEADERS_MS;
  server.requestTimeout = PUBLIC_IMAGE_REQUEST_MS;
  server.timeout = PUBLIC_IMAGE_REQUEST_MS;

  return {
    origin,
    port,
    server,
    // Counted rate-window entries after prune (at most PUBLIC_IMAGE_RATE). For tests.
    get hitCount() {
      prune(hits, PUBLIC_IMAGE_RATE_MS);
      return hits.length;
    },
    listen() {
      return new Promise(resolve => {
        const fail = error => {
          const reason = error?.code === 'EADDRINUSE' ? `port ${port} in use` : (error?.message || String(error));
          log(`[watch] public image listener did not start: ${reason}`);
          resolve(null);
        };
        server.once('error', fail);
        server.once('listening', () => {
          server.off('error', fail);
          started = true;
          photos.setPublicOrigin(origin);
          resolve(server);
        });
        try {
          server.listen(port, '127.0.0.1');
        } catch (error) {
          fail(error);
        }
      });
    },
    close() {
      photos.setPublicOrigin(null);
      return new Promise(resolve => {
        if (!started && !server.listening) return resolve();
        server.close(() => resolve());
      });
    },
  };
}
