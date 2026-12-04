// HUD Desk share target, setup page (/share/, bridge/share-app.mjs). Opened in Chrome on the phone from the
// setup address the phone page copies (`<bridge origin>/share/#key=<add-only key>`), or with the address
// pasted. It keeps the key in this origin's storage, takes it out of the address bar, and says how to install.
import { parseSetup } from './send-core.js';
import { applyText, forgetKey, registerWorker, storeKey, storedKey, textOf } from './common.js';

const KEY = /^[A-Za-z0-9_-]{32}$/;

export function runSetup({ document, location, history, localStorage, navigator }) {
  const text = textOf(navigator);
  const { t } = text;
  applyText(document, text);
  const state = document.getElementById('state');
  const forget = document.getElementById('forget');
  const show = message => {
    const ready = !!storedKey(localStorage);
    state.textContent = message ?? (ready ? t.shareReady : t.none);
    forget.hidden = !ready;
  };
  // A setup address for THIS bridge (a code for another origin would send links elsewhere), or the key alone.
  const take = value => {
    const trimmed = String(value ?? '').trim();
    const parsed = KEY.test(trimmed) ? { origin: location.origin, key: trimmed } : parseSetup(trimmed);
    if (!parsed) return t.badCode;
    if (parsed.origin !== location.origin) return t.shareOther;
    try { storeKey(localStorage, parsed.key); } catch { return t.badCode; }
    return `${t.shareSaved} ${t.shareReady}`;
  };
  let message;
  if (String(location.hash ?? '').includes('key=')) {
    message = take(location.href);
    // The key leaves the address bar and this page's history entry (the fragment never reached the server).
    history.replaceState(null, '', '/share/');
  }
  show(message);
  document.getElementById('paste').addEventListener('submit', event => {
    event.preventDefault();
    const input = document.getElementById('code');
    const result = take(input.value);
    input.value = '';
    show(result);
  });
  forget.addEventListener('click', () => {
    forgetKey(localStorage);
    show(t.removed);
  });
  registerWorker(navigator);
}

// In the browser only: the page marks itself with <html data-page="setup">; tests call runSetup themselves.
if (globalThis.document?.documentElement?.getAttribute?.('data-page') === 'setup') {
  let storage = null;
  try { storage = globalThis.localStorage; } catch { storage = null; }
  runSetup({ document: globalThis.document, location: globalThis.location, history: globalThis.history, localStorage: storage,
    navigator: globalThis.navigator });
}
