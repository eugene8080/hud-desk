// Send to HUD Desk, the extension's options page: paste the setup code (`<bridge origin>/share/#key=<key>`, the
// same code the Android share target uses), allow access to the bridge's host, and check that the key works.
import { format, hostPattern, parseSetup } from './lib/send-core.js';
import { browserSites, sitePattern } from './lib/browser-sites.js';
import { BROWSER_ROUTE } from './lib/browser-jobs.js';
import { bridgePost, checkBridge, clearSetup, hasAccess, readSetup, saveSetup, uiText } from './lib/extension-store.js';

const OUTCOME = { works: 'optWorks', refused: 'optRefused', gate: 'optGate', 'no-answer': 'optNoAnswer' };

export async function runOptions({ document, chrome, fetch }) {
  const t = uiText(chrome);
  document.documentElement.setAttribute('lang', chrome.i18n?.getUILanguage?.() ?? 'en');
  for (const node of document.querySelectorAll('[data-t]')) {
    const text = t[node.getAttribute('data-t')];
    if (typeof text === 'string') node.textContent = text;
  }
  const el = id => document.getElementById(id);
  const status = text => { el('status').textContent = text; };
  let sitesRequest = 0;
  async function showSites() {
    const mine = ++sitesRequest;
    const section = el('browser-sites');
    const list = el('browser-domains');
    const line = el('browser-status');
    list.replaceChildren();
    line.textContent = '';
    const setup = await readSetup(chrome);
    if (mine !== sitesRequest) return;
    section.hidden = !setup;
    if (!setup || !await hasAccess(chrome, setup.origin)) return;
    const answer = await bridgePost(fetch, setup, BROWSER_ROUTE, { action: 'sites' });
    if (mine !== sitesRequest) return;
    if (answer.status === 404 || answer.status === 405) { section.hidden = true; return; }
    const sites = answer.ok && browserSites(answer.data.sites);
    if (!sites) { line.textContent = t.browserSitesUnavailable; return; }
    if (!sites.length) { line.textContent = t.browserEmpty; return; }
    for (const site of sites) {
      const origins = [sitePattern(site)];
      const allowed = await chrome.permissions.contains({ origins }).catch(() => false);
      if (mine !== sitesRequest) return;
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = allowed ? t.browserAllowed : t.browserAllow;
      button.disabled = allowed;
      button.setAttribute('aria-label', `${button.textContent} ${site}`);
      button.addEventListener('click', () => {
        const asked = chrome.permissions.request({ origins });
        button.disabled = true;
        void Promise.resolve(asked).catch(() => false).then(granted => {
          button.disabled = granted;
          button.textContent = granted ? t.browserAllowed : t.browserAllow;
          button.setAttribute('aria-label', `${button.textContent} ${site}`);
          line.textContent = granted ? '' : t.optDenied;
        });
      });
      row.append(`${site} `, button);
      list.append(row);
    }
  }
  el('browser-refresh').addEventListener('click', () => { void showSites(); });
  // The bridge the extension sends to; never the key.
  const showCurrent = async () => {
    const setup = await readSetup(chrome);
    el('current').textContent = setup ? format(t.current, setup.origin) : t.none;
    el('remove').hidden = !setup;
  };
  // Resolves when the save (permission, storage, check) is done: for the tests.
  let saving = Promise.resolve();
  el('form').addEventListener('submit', event => {
    event.preventDefault();
    const parsed = parseSetup(el('code').value);
    if (!parsed) { status(t.badCode); return; }
    // chrome.permissions.request needs the user's click: it is called here, before any await.
    const asked = chrome.permissions.request({ origins: [hostPattern(parsed.origin)] });
    saving = Promise.resolve(asked).catch(() => false).then(async granted => {
      if (!granted) { status(t.optDenied); return; }
      await saveSetup(chrome, parsed);
      el('code').value = '';
      await showCurrent();
      const outcome = await checkBridge(fetch, parsed);
      status(t[OUTCOME[outcome]] ?? `${t.linkFailed} ${outcome}`);
      void showSites();
    });
  });
  el('remove').addEventListener('click', () => {
    saving = clearSetup(chrome).then(showCurrent).then(() => { status(t.removed); void showSites(); });
  });
  await showCurrent();
  void showSites();
  return { saved: () => saving };
}

// In the extension only; tests call runOptions with a fake chrome object.
if (globalThis.chrome?.runtime?.id && globalThis.document) {
  void runOptions({ document: globalThis.document, chrome: globalThis.chrome, fetch: (...args) => globalThis.fetch(...args) });
}
