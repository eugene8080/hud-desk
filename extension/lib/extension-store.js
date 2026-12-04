// Send to HUD Desk desktop extension: the setup kept in chrome.storage.local (never .sync: the key stays on this
// computer), and the bridge check of the options page. Shared by background.js and options.js; every
// function takes the `chrome` object (and fetch), so tests/extension.test.mjs runs them with fakes.
import { hostPattern, parseSetup, pickLang, setupAddress, textFor } from './send-core.js';
import { browserSites, sitePattern } from './browser-sites.js';

export const STORE = 'hudDeskSetup';
const SITE_STORE = 'hudDeskLastBrowserSites';

// The texts in Chrome's own language (chrome.i18n.getUILanguage()).
export const uiText = chrome => textFor(pickLang([chrome.i18n?.getUILanguage?.() ?? 'en']));

// The kept setup -> { origin, key }, or null (none, or not a valid one: it is read through parseSetup again).
export async function readSetup(chrome) {
  const kept = (await chrome.storage.local.get(STORE))?.[STORE];
  if (!kept || typeof kept !== 'object') return null;
  try { return parseSetup(setupAddress(kept.origin, kept.key)); } catch { return null; }
}
export async function saveSetup(chrome, { origin, key }) {
  const parsed = parseSetup(setupAddress(origin, key));
  if (!parsed) throw new Error('bad setup');
  await chrome.storage.local.set({ [STORE]: parsed });
  return parsed;
}
export const clearSetup = chrome => chrome.storage.local.remove(STORE);

export async function cleanHostAccess(chrome, setup, sites, isCurrent) {
  try {
    const { origins = [] } = await chrome.permissions.getAll();
    const cached = browserSites((await chrome.storage.local.get(SITE_STORE))?.[SITE_STORE]);
    const saved = await readSetup(chrome);
    if (!isCurrent() || saved?.origin !== setup?.origin || saved?.key !== setup?.key) return 0;

    // A failed read is not an empty list. Keep the last confirmed site grants. Before the
    // first successful read after upgrade, preserve anything shaped like a valid site grant.
    const known = sites ?? cached;
    const keep = new Set(known?.map(sitePattern));
    if (setup) keep.add(hostPattern(setup.origin));
    const stale = origins.filter(origin => {
      if (keep.has(origin)) return false;
      if (known !== null) return true;
      const site = /^https:\/\/\*\.([^/]+)\/\*$/.exec(origin)?.[1];
      return !site || !browserSites([site]);
    });
    if (sites !== null) await chrome.storage.local.set({ [SITE_STORE]: sites });
    if (stale.length && isCurrent() && await chrome.permissions.remove({ origins: stale })) return stale.length;
  } catch {
    // A permissions or storage read failure leaves the grants in place.
  }
  return 0;
}
// Chrome's grant for the bridge's host (asked on the options page; the user can take it back in the
// extension's details).
export const hasAccess = (chrome, origin) => chrome.permissions.contains({ origins: [hostPattern(origin)] }).catch(() => false);

export async function bridgePost(fetch, { origin, key }, path, body, signal = AbortSignal.timeout(10_000)) {
  try {
    const response = await fetch(`${origin}${path}`, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', redirect: 'error', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, ok: response.ok && data?.ok === true, data: data && typeof data === 'object' ? data : {} };
  } catch {
    return { status: 0, ok: false, data: {} };
  }
}

// The options page's check: POST /api/reader/link with { check: true }. The bridge checks the key before it
// reads the body: 200 { ok, check } means the key works and nothing is added (2026-12-04; a bridge from before
// answers 400 'url', which also means the key works: the bridge's log showed it as '/api/reader/link 400 host=-');
// 401 a replaced key; 403 the bridge's private-host gate refused this address.
// -> 'works' | 'refused' | 'gate' | 'no-answer' | 'HTTP <status>'
export async function checkBridge(fetch, { origin, key }, timeoutMs = 10_000) {
  let response;
  try {
    response = await fetch(`${origin}/api/reader/link`, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: '{"check":true}', signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return 'no-answer';
  }
  if (response.status === 400) return 'works';
  if (response.status === 200) {
    const data = await response.json().catch(() => null);
    if (data?.ok === true && data.check === true) return 'works';
  }
  if (response.status === 401) return 'refused';
  if (response.status === 403) return 'gate';
  return `HTTP ${response.status}`;
}
