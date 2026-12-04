// HUD Desk share target (bridge/share-app.mjs): what the setup page and the share page both use. Every
// function takes its browser objects as arguments, so tests/share-app.test.mjs runs them on linkedom pages.
import { pickLang, textFor } from './send-core.js';

// The add-only key, in this origin's localStorage. Chrome on Android gives the installed web app the same
// storage as the Chrome tab it was installed from, so a key saved on the setup page is there for the share
// page. Never sent anywhere but this bridge's POST /api/reader/link.
export const KEY_STORE = 'hudDeskShareKey';
const KEY = /^[A-Za-z0-9_-]{32}$/;

export function storedKey(storage) {
  try {
    const value = storage?.getItem(KEY_STORE);
    return KEY.test(value ?? '') ? value : null;
  } catch {
    return null; // storage blocked (a private window): treated as not set up
  }
}
export function storeKey(storage, key) {
  if (!KEY.test(key ?? '')) throw new Error('bad key');
  storage.setItem(KEY_STORE, key);
}
export function forgetKey(storage) {
  try { storage?.removeItem(KEY_STORE); } catch { /* nothing kept */ }
}

// The page's texts in the browser's language (the nine of the app; English otherwise).
export function textOf(navigator) {
  const languages = navigator?.languages?.length ? [...navigator.languages] : [navigator?.language];
  const lang = pickLang(languages);
  return { lang, t: textFor(lang) };
}
export function applyText(doc, { lang, t }) {
  doc.documentElement.setAttribute('lang', lang);
  for (const node of doc.querySelectorAll('[data-t]')) {
    const text = t[node.getAttribute('data-t')];
    if (typeof text === 'string') node.textContent = text;
  }
}

// The worker that keeps the pages for when the PC does not answer (bridge/share/sw.js).
export function registerWorker(navigator) {
  if (!navigator?.serviceWorker?.register) return;
  navigator.serviceWorker.register('/share/sw.js', { scope: '/share/' }).catch(() => {});
}
