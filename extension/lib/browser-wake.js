import { hasAccess, readSetup, STORE } from './extension-store.js';

export const BROWSER_ROUTE = '/api/reader/browser-jobs';
export const BROWSER_WAKE_ROUTE = BROWSER_ROUTE + '/wake';
export const JOB_AVAILABLE = 'job available';
export const KEEPALIVE = 'keepalive';

// Chrome 116+ resets the service worker's 30-second idle timer on WebSocket messages.
// https://developer.chrome.com/docs/extensions/how-to/web-platform/websockets
const KEEPALIVE_MS = 20_000;
const CONNECT_MS = 10_000;

export function wireBrowserWake(chrome, poll, {
  WebSocket = globalThis.WebSocket, setTimeout = globalThis.setTimeout, clearTimeout = globalThis.clearTimeout,
} = {}) {
  let setup;
  let connection;
  let retry;
  let backoff = 1000;
  let reads = 0;

  function reconnect() {
    if (!setup || retry !== undefined) return;
    retry = setTimeout(() => {
      retry = undefined;
      void refresh();
    }, backoff);
    backoff = Math.min(backoff * 2, KEEPALIVE_MS);
  }

  function connect(target) {
    let socket;
    try {
      const url = new URL(BROWSER_WAKE_ROUTE, target.origin);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(url.href);
    } catch {
      reconnect();
      return;
    }
    let timer = setTimeout(() => disconnect(), CONNECT_MS);
    function disconnect() {
      if (connection !== disconnect) return;
      connection = undefined;
      clearTimeout(timer);
      socket.close();
      reconnect();
    }
    connection = disconnect;

    function send(message) {
      if (connection !== disconnect) return false;
      try { socket.send(message); return true; }
      catch { disconnect(); return false; }
    }
    function keepAlive() {
      timer = setTimeout(() => {
        if (!send(KEEPALIVE)) return;
        // Reset after a sustained connection so an invalid key or a failing proxy backs off.
        backoff = 1000;
        keepAlive();
      }, KEEPALIVE_MS);
    }
    socket.onopen = () => {
      clearTimeout(timer);
      if (send(target.key)) {
        keepAlive();
        // A restarted bridge has no recent profile poll until Chrome checks in again.
        poll();
      }
    };
    socket.onmessage = event => {
      if (connection === disconnect && event.data === JOB_AVAILABLE) poll('push');
    };
    socket.onclose = disconnect;
    socket.onerror = disconnect;
  }

  async function refresh(reopen = false) {
    const read = ++reads;
    const saved = await readSetup(chrome).catch(() => null);
    const next = saved && await hasAccess(chrome, saved.origin) ? saved : null;
    if (read !== reads) return;
    if (next?.key !== setup?.key || next?.origin !== setup?.origin) {
      setup = null;
      connection?.();
      clearTimeout(retry);
      retry = undefined;
      backoff = 1000;
      setup = next;
    }
    if (reopen && !connection) {
      clearTimeout(retry);
      retry = undefined;
    }
    if (setup && !connection && retry === undefined && WebSocket) connect(setup);
  }

  function changed() {
    void refresh();
    poll();
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.hasOwn(changes, STORE)) changed();
  });
  chrome.permissions.onAdded.addListener(changed);
  chrome.permissions.onRemoved.addListener(changed);
  void refresh();
  return refresh;
}
