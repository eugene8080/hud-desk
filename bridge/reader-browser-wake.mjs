import { WebSocket, WebSocketServer } from 'ws';
import { BROWSER_WAKE_ROUTE, JOB_AVAILABLE, KEEPALIVE } from '../extension/lib/browser-wake.js';

const MAX_PER_KEY = 4;
const MAX_CONNECTIONS = 16;
const MAX_UPGRADES_PER_WINDOW = 32;
const UPGRADE_WINDOW_MS = 10_000;
const AUTH_MS = 5000;
const IDLE_MS = 45_000;

// checkedIn (2026-12-05): called when a socket authenticates, so a Chrome that comes back counts from its first
// sign of life (bridge/reader-browser.mjs checkIn).
export function createBrowserWake({ checkKey, hasAvailable, checkedIn = () => {} }) {
  const server = new WebSocketServer({ noServer: true, maxPayload: 64 });
  // Each Reader has exactly one active add-only key. Rotation disconnects the old subscribers.
  const subscribers = new Set();
  let windowStart = 0;
  let upgrades = 0;

  function notify(socket) {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 1024) socket.terminate();
    else socket.send(JOB_AVAILABLE);
  }

  function attach(http, privateHostAllowed) {
    http.on('upgrade', (req, socket, head) => {
      // Compare the entire request target. Queries never supply a credential.
      const reject = status => {
        // Release refused sockets after writing the response, even if the peer keeps its end open.
        socket.once('error', () => socket.destroy());
        socket.once('finish', () => socket.destroy());
        socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      };
      if (req.url !== BROWSER_WAKE_ROUTE) return reject('404 Not Found');
      if (!privateHostAllowed(req.headers)) return reject('403 Forbidden');
      const now = Date.now();
      if (now - windowStart >= UPGRADE_WINDOW_MS) {
        windowStart = now;
        upgrades = 0;
      }
      if (++upgrades > MAX_UPGRADES_PER_WINDOW || server.clients.size >= MAX_CONNECTIONS) {
        return reject('429 Too Many Requests');
      }
      server.handleUpgrade(req, socket, head, authenticate);
    });
    // Node waits for upgraded sockets before emitting 'close'. End them when shutdown starts.
    const close = http.close;
    http.close = function (...args) {
      revoke();
      return close.apply(this, args);
    };
    http.once('close', () => server.close());
  }

  function authenticate(socket) {
    let authenticated = false;
    let timer = setTimeout(() => socket.terminate(), AUTH_MS).unref();
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      clearTimeout(timer);
      subscribers.delete(socket);
    });
    socket.once('message', async (key, binary) => {
      const valid = !binary && /^[A-Za-z0-9_-]{32}$/.test(key.toString()) &&
        await checkKey(key.toString()).catch(() => false);
      if (socket.readyState !== WebSocket.OPEN) return;
      if (!valid || subscribers.size >= MAX_PER_KEY) return socket.close(1008);
      authenticated = true;
      subscribers.add(socket);
      clearTimeout(timer);
      timer = setTimeout(() => socket.terminate(), IDLE_MS).unref();
      // A retry this starts is queued later (it checks the address first); its notice reaches this socket then.
      checkedIn();
      // Pick up work queued before this profile connected or while it was reconnecting.
      if (hasAvailable()) notify(socket);
    });
    socket.on('message', (message, binary) => {
      // The first message is handled above. Further authenticated messages only keep the connection alive.
      if (!authenticated) return;
      if (!binary && message.toString() === KEEPALIVE) timer.refresh();
      else socket.close(1008);
    });
  }

  function revoke() {
    for (const socket of server.clients) socket.terminate();
    subscribers.clear();
  }

  return { attach, revoke, available() { for (const socket of subscribers) notify(socket); } };
}
