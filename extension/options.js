// Send to HUD Desk, the extension's options page: paste the setup code (`<bridge origin>/share/#key=<key>`, the
// same code the Android share target uses), allow access to the bridge's host, and check that the key works.
import { format, hostPattern, parseSetup } from './lib/send-core.js';
import { checkBridge, clearSetup, readSetup, saveSetup, uiText } from './lib/extension-store.js';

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
    });
  });
  el('remove').addEventListener('click', () => {
    saving = clearSetup(chrome).then(showCurrent).then(() => status(t.removed));
  });
  await showCurrent();
  return { saved: () => saving };
}

// In the extension only; tests call runOptions with a fake chrome object.
if (globalThis.chrome?.runtime?.id && globalThis.document) {
  void runOptions({ document: globalThis.document, chrome: globalThis.chrome, fetch: (...args) => globalThis.fetch(...args) });
}
