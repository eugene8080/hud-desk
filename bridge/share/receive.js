// HUD Desk share target, share page (/share/receive, the manifest's share_target action). Android opens it
// with the shared payload in the query (?title=&text=&url=); it takes the link out of it (sharedLink), sends
// it to this bridge's POST /api/reader/link with the add-only key, and says what happened.
// 2026-12-04 (Eugene: "the Android version only saved the first two paragraphs of the article"): the request asks
// the bridge to wait for the link's own fetch (wait: true), so the page can say 'only the start came through
// (paywall)' while the share is still on screen, with the way to send the page as Chrome shows it.
import { BROWSER_PENDING, sharedLink } from './send-core.js';
import { applyText, registerWorker, storedKey, textOf } from './common.js';

// The bridge waits up to 15 s for the link's fetch (LINK_WAIT_MS in bridge/reader.mjs), then answers 'pending';
// no answer in 30 s means it is not reachable.
export const LINK_TIMEOUT_MS = 30_000;
// Bridge reasons that mean 'not a public https site' (bridge/reader.mjs linkIn).
const REFUSED = new Set(['address refused: public https sites only', 'https links only']);
const hostOf = value => { try { return new URL(value).hostname; } catch { return ''; } };

// -> 'added' | 'already' | 'partial' | 'pending' | 'fetch-failed' | 'no-link' | 'no-key' | 'offline' | 'key' | 'refused'
//    | 'failed' (for the tests). 'added' is a ready article, or an older bridge's answer that does not wait.
export async function runReceive({ document, location, history, localStorage, navigator, fetch, close, setTimeout, timeoutMs = LINK_TIMEOUT_MS }) {
  const text = textOf(navigator);
  const { t } = text;
  applyText(document, text);
  const el = id => document.getElementById(id);
  const say = (heading, line = '', note = '', needsSetup = false) => {
    el('heading').textContent = heading;
    el('detail').textContent = line;
    el('note').textContent = note;
    el('setup').hidden = !needsSetup;
  };
  // Done: an installed app's window opened by the share sheet may close itself; else say it can be closed.
  el('done').addEventListener('click', () => {
    try { close(); } catch { /* not closable */ }
    setTimeout(() => { el('note').textContent = t.closeNote; }, 300);
  });
  registerWorker(navigator);

  const query = new URLSearchParams(String(location.search ?? ''));
  const payload = { title: query.get('title') ?? '', text: query.get('text') ?? '', url: query.get('url') ?? '' };
  // The shared link leaves the address bar and this page's history entry.
  history.replaceState(null, '', '/share/receive');
  const found = sharedLink(payload);
  // No web link (only words, or an app's own deep link): say so, and how to share from Chrome instead.
  if (!found) { say(t.notAdded, t.noLink, t.noLinkHint); return 'no-link'; }
  const line = found.title || hostOf(found.url);
  const key = storedKey(localStorage);
  if (!key) { say(t.notAdded, line, t.noKey, true); return 'no-key'; }
  say(t.sending, line);

  let response, answer;
  try {
    response = await fetch('/api/reader/link', {
      method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ url: found.url, ...(found.title && { title: found.title }), wait: true }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    answer = await response.json().catch(() => ({}));
  } catch {
    // No answer in time, no route to the PC, or the page was opened from the worker's cache while offline.
    say(t.notAdded, line, t.offline);
    return 'offline';
  }
  if (response.ok && answer?.ok) {
    const title = typeof answer.title === 'string' && answer.title ? answer.title : line;
    // The document's state after the bridge's wait; an older bridge answers without one (still fetching).
    switch (answer.status) {
      case 'partial': say(t.added, title, `${t.partial} ${t.sendPage}`); return 'partial';
      // In the Reader as a failed link (Fetch again, Save to Wayback) without text: sending the page is the way.
      case 'failed': say(t.added, title, `${t.fetchFailed} ${typeof answer.reason === 'string' ? answer.reason : '-'}\n${t.sendPage}`); return 'fetch-failed';
      case 'pending': say(t.added, title, answer.reason === BROWSER_PENDING ? t.browserPending : t.stillFetching); return 'pending';
      case 'ready':
        if (answer.existing) { say(t.already, title); return 'already'; }
        say(t.added, title);
        return 'added';
      default:
        if (answer.existing) { say(t.already, title); return 'already'; }
        say(t.added, title, t.fetching);
        return 'added';
    }
  }
  const reason = typeof answer?.error === 'string' ? answer.error : String(response.status);
  if (response.status === 401) { say(t.notAdded, line, t.shareKey, true); return 'key'; }
  if (REFUSED.has(reason)) { say(t.notAdded, line, t.refused); return 'refused'; }
  say(t.notAdded, line, `${t.linkFailed} ${reason}`);
  return 'failed';
}

// In the browser only: <html data-page="receive">; tests call runReceive themselves.
if (globalThis.document?.documentElement?.getAttribute?.('data-page') === 'receive') {
  let storage = null;
  try { storage = globalThis.localStorage; } catch { storage = null; }
  void runReceive({ document: globalThis.document, location: globalThis.location, history: globalThis.history, localStorage: storage,
    navigator: globalThis.navigator, fetch: (...args) => globalThis.fetch(...args), close: () => globalThis.close(),
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) });
}
