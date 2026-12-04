// Send to HUD Desk, desktop Chrome extension (Eugene, 2026-12-04: "do the side load route for chrome
// desktop"). Loaded unpacked from the user's clone (chrome://extensions > Developer mode > Load unpacked >
// <clone>/extension); docs/reader.md 'Share from other apps and the desktop extension'.
//
// - The toolbar button, the page's context menu and Alt+Shift+H send the page: its DOM, cleaned as the bookmark
//   cleans it (lib/send-core.js copyPage), to the bridge's POST /api/reader/page. The link context menu sends a
//   link to POST /api/reader/link (the bridge fetches it). Both with the add-only key, never the bridge token.
// - 2026-12-04 (worker paywall-share): the link is sent with wait: true, so the note says what the bridge's fetch
//   got: the article, only the start (a paywall: open the link and send the page with the button), nothing, or
//   still fetching. An http link goes as https (the bridge fetches https only).
// - The requests leave from this service worker, not from the page, so a site's Content-Security-Policy cannot
//   block them (the bookmark's problem). Host access: only the bridge's host, granted on the options page
//   (optional_host_permissions); the page itself is reached through activeTab, which Chrome grants for the tab
//   on a toolbar click, a context-menu click or the shortcut.
// - The result: the bookmark's note at the top of the page (scripting), and a badge with the message as the
//   button's tooltip (also where no note can be shown: chrome:// pages, the Web Store).
import { copyPage, httpsLink, MAX_PAGE_HTML_BYTES, PAGE_DROP, showNote } from './lib/send-core.js';
import { hasAccess, readSetup, uiText } from './lib/extension-store.js';

export const PAGE_MENU = 'hud-desk-page';
export const LINK_MENU = 'hud-desk-link';
export const COMMAND = 'send-page';
// The page route answers once the page is in the library (Readability runs up to 60 s on the bridge).
export const PAGE_TIMEOUT_MS = 90_000;
// The link route waits up to 15 s for the bridge's fetch (LINK_WAIT_MS in bridge/reader.mjs), then answers
// 'pending'; no answer in 30 s means the bridge is not reachable.
export const LINK_TIMEOUT_MS = 30_000;
const BADGE_MS = 8000;
// Bridge reasons that mean 'not a public https site' (bridge/reader.mjs linkIn).
const REFUSED = new Set(['address refused: public https sites only', 'https links only']);

// The sending logic, on the `chrome` object given (tests pass a fake one).
export function createSender(chrome, { fetch = (...args) => globalThis.fetch(...args), timeout = ms => AbortSignal.timeout(ms),
  setTimeout = (fn, ms) => globalThis.setTimeout(fn, ms) } = {}) {
  // One send at a time per tab (a double click on the button).
  const busy = new Set();

  // The setup, if there is one and Chrome still grants access to the bridge's host.
  async function target() {
    const setup = await readSetup(chrome);
    return setup && (await hasAccess(chrome, setup.origin)) ? setup : null;
  }

  // A note in the page (where scripts may run) and the badge with the message as the tooltip.
  // ok: true green 'OK', false red '!', null grey '…' (sending). wait: ms before the note goes; 0 keeps it.
  async function tell(tab, message, ok, wait) {
    const tabId = tab?.id;
    if (!Number.isInteger(tabId)) return;
    const quiet = promise => Promise.resolve(promise).catch(() => {});
    await quiet(chrome.action.setBadgeText({ tabId, text: ok === null ? '…' : ok ? 'OK' : '!' }));
    await quiet(chrome.action.setBadgeBackgroundColor({ tabId, color: ok === null ? '#666' : ok ? '#080' : '#c00' }));
    await quiet(chrome.action.setTitle({ tabId, title: message }));
    await quiet(chrome.scripting.executeScript({ target: { tabId }, func: showNote, args: [message, wait] }));
    if (ok !== null) {
      setTimeout(() => {
        void quiet(chrome.action.setBadgeText({ tabId, text: '' }));
        void quiet(chrome.action.setTitle({ tabId, title: uiText(chrome).menuPage }));
      }, BADGE_MS);
    }
  }

  async function post({ origin, key }, path, body, ms) {
    try {
      const response = await fetch(`${origin}${path}`, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: timeout(ms) });
      const data = await response.json().catch(() => ({}));
      return { status: response.status, ok: response.ok && data?.ok === true, data: data && typeof data === 'object' ? data : {} };
    } catch {
      return { status: 0, ok: false, data: {} };
    }
  }

  // -> 'sent' | 'already' | 'partial' | 'pending' | 'fetch-failed' | 'offline' | 'key' | 'refused' | 'failed' (for the tests).
  async function report(tab, answer, kind) {
    const t = uiText(chrome);
    if (answer.ok) {
      const title = typeof answer.data.title === 'string' ? answer.data.title : '';
      const lines = (...parts) => parts.filter(Boolean).join('\n');
      if (kind === 'link') {
        // What the bridge's fetch got (2026-12-04); an older bridge answers without a status (handled below).
        const reason = typeof answer.data.reason === 'string' ? answer.data.reason : '-';
        switch (answer.data.status) {
          case 'partial': await tell(tab, lines(t.partial, title, t.sendPageExt), false, 0); return 'partial';
          case 'failed': await tell(tab, lines(`${t.fetchFailed} ${reason}`, title, t.sendPageExt), false, 0); return 'fetch-failed';
          case 'pending': await tell(tab, lines(t.linkSent, title), true, 6000); return 'pending';
          case 'ready': await tell(tab, lines(answer.data.existing ? t.already : t.added, title), true, 6000); return answer.data.existing ? 'already' : 'sent';
          default: break;
        }
      }
      const head = kind === 'link' ? (answer.data.existing ? t.already : t.linkSent) : t.done;
      await tell(tab, title ? `${head}\n${title}` : head, true, 6000);
      return answer.data.existing ? 'already' : 'sent';
    }
    if (answer.status === 0) { await tell(tab, t.offline, false, 0); return 'offline'; }
    if (answer.status === 401) { await tell(tab, t.extKey, false, 0); return 'key'; }
    const reason = typeof answer.data.error === 'string' ? answer.data.error : String(answer.status);
    if (kind === 'link' && REFUSED.has(reason)) { await tell(tab, t.refused, false, 0); return 'refused'; }
    await tell(tab, `${kind === 'link' ? t.linkFailed : t.failed} ${reason}`, false, 0);
    return 'failed';
  }

  // Not set up (or access taken back): say so and open the options page.
  async function notSetUp(tab) {
    await tell(tab, uiText(chrome).notSetUp, false, 0);
    await Promise.resolve(chrome.runtime.openOptionsPage?.()).catch(() => {});
    return 'not-set-up';
  }

  async function once(tab, job) {
    if (!tab || !Number.isInteger(tab.id)) return 'no-tab';
    if (busy.has(tab.id)) return 'busy';
    busy.add(tab.id);
    try { return await job(); } finally { busy.delete(tab.id); }
  }

  // The page in `tab` -> POST /api/reader/page. -> as report(), or 'https' | 'big' | 'not-set-up' | 'busy'.
  const sendPage = tab => once(tab, async () => {
    const setup = await target();
    if (!setup) return notSetUp(tab);
    const t = uiText(chrome);
    let copied;
    try {
      const [first] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: copyPage, args: [MAX_PAGE_HTML_BYTES, PAGE_DROP] });
      copied = first?.result;
    } catch {
      copied = null; // chrome:// pages, the Web Store, the PDF viewer: Chrome lets no extension read them
    }
    if (copied?.error === 'big') { await tell(tab, t.big, false, 0); return 'big'; }
    if (!copied || copied.error === 'https' || typeof copied.html !== 'string') { await tell(tab, t.https, false, 8000); return 'https'; }
    await tell(tab, t.sending, null, 0);
    return report(tab, await post(setup, '/api/reader/page', { url: copied.url, title: copied.title, html: copied.html }, PAGE_TIMEOUT_MS), 'page');
  });

  // A link (the link context menu) -> POST /api/reader/link. Only http(s) links leave; the bridge decides
  // the rest (https and a public address).
  const sendLink = (url, tab) => once(tab, async () => {
    const setup = await target();
    if (!setup) return notSetUp(tab);
    const t = uiText(chrome);
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) { await tell(tab, t.refused, false, 0); return 'refused'; }
    let href;
    try { href = httpsLink(url).url; } catch { await tell(tab, t.refused, false, 0); return 'refused'; }
    await tell(tab, t.sending, null, 0);
    return report(tab, await post(setup, '/api/reader/link', { url: href, wait: true }, LINK_TIMEOUT_MS), 'link');
  });

  // The two context-menu entries, in Chrome's language (made again on install and update).
  async function menus() {
    const t = uiText(chrome);
    await Promise.resolve(chrome.contextMenus.removeAll()).catch(() => {});
    chrome.contextMenus.create({ id: PAGE_MENU, title: t.menuPage, contexts: ['page'] });
    chrome.contextMenus.create({ id: LINK_MENU, title: t.menuLink, contexts: ['link'] });
  }

  return { sendPage, sendLink, menus };
}

// Listeners are added at the top level, in the first turn of the service worker (Manifest V3 wakes the worker
// for an event only when its listener was added that way).
export function wire(chrome, sender) {
  chrome.runtime.onInstalled.addListener(() => { void sender.menus(); });
  chrome.action.onClicked.addListener(tab => { void sender.sendPage(tab); });
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === LINK_MENU) void sender.sendLink(info.linkUrl, tab);
    else if (info.menuItemId === PAGE_MENU) void sender.sendPage(tab);
  });
  chrome.commands.onCommand.addListener((command, tab) => { if (command === COMMAND) void sender.sendPage(tab); });
}

// In the extension only (tests import this file without a `chrome` global and wire a fake themselves).
if (globalThis.chrome?.runtime?.id && globalThis.chrome?.action) wire(globalThis.chrome, createSender(globalThis.chrome));
