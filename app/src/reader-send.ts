// 'Send to HUD Desk' in Settings > Reader (Eugene, 2026-11-30: "Yes, build it"; 2026-12-04: "do the side load
// route for chrome desktop", "do the android share sheet"). Three ways to send to the Reader, one add-only key
// (a key that can do nothing but add a page or a link; GET /api/reader/bookmarklet makes it on first use):
// - Bookmark in Chrome: a bookmark sends the page he is looking at (a gift link, a page he passed a check on,
//   an archive.today or Wayback snapshot); his own browser sends what it already shows, nothing solves a
//   CAPTCHA for him. The bookmark's code, a Copy button and three steps.
// - Share from other apps (Android): the bridge's installable share target (/share/). The setup address
//   (`<bridge origin>/share/#key=<key>`, the key in the fragment, which no server sees) is copied here and
//   opened in Chrome on the phone (not in the Even app's WebView, which cannot install web apps).
// - Desktop Chrome extension: loaded unpacked from the clone's extension/ folder; the same setup code is pasted
//   in its options (or printed on the PC by npm run send:code).
// 'New key' replaces the key: every older bookmark stops working, and the share app and the extension need
// the new setup address, so it asks first. Offered when the bridge says capabilities.readerPage; the share and
// extension parts only when the bridge also sends `setup` (capabilities.readerLink, 2026-12-04).
import { t } from './i18n';

export type SendCodes = {
  // The bookmark's code (javascript:...).
  code: string;
  // The setup address of the share target and the extension; absent from bridges before 2026-12-04.
  setup?: string;
};

// The setup address's shape (extension/lib/send-core.js setupAddress): an origin, /share/, the key in the fragment.
export const SETUP_ADDRESS = /^https?:\/\/[^/\s?#]+\/share\/#key=[A-Za-z0-9_-]{32}$/;

export type SendPagesDeps = {
  // The codes for this phone's bridge origin; fresh = make a new key first.
  bookmarklet(fresh: boolean): Promise<SendCodes>;
  browserSites(sites?: string[]): Promise<string[] | undefined>;
};

// The section's elements (app/index.html, inside Settings > Reader).
export const SEND_IDS = ['send-pages', 'send-code', 'send-copy', 'send-new', 'send-confirm', 'send-confirm-yes', 'send-confirm-no', 'send-status',
  'send-share', 'send-share-code', 'send-share-copy', 'send-share-status', 'send-ext', 'send-ext-code', 'send-ext-copy', 'send-ext-status',
  'send-browser', 'send-browser-sites', 'send-browser-save', 'send-browser-status'] as const;
type SendId = typeof SEND_IDS[number];

export function createSendPages(deps: SendPagesDeps, byId: (id: SendId) => HTMLElement, doc: Document = document) {
  let code: string | null = null;
  let setup: string | null = null;
  let request = 0;
  let busy = false;
  const section = byId('send-pages');
  const box = byId('send-code') as HTMLTextAreaElement;
  const status = byId('send-status');
  const confirm = byId('send-confirm');
  const shareBox = byId('send-share-code') as HTMLTextAreaElement;
  const extBox = byId('send-ext-code') as HTMLTextAreaElement;
  const browserSection = byId('send-browser');
  const browserBox = byId('send-browser-sites') as HTMLTextAreaElement;
  const browserButton = byId('send-browser-save') as HTMLButtonElement;
  const browserStatus = byId('send-browser-status');
  let browserRequest = 0;

  async function browserList(sites?: string[]) {
    const mine = ++browserRequest;
    const saving = sites !== undefined;
    browserButton.disabled = true;
    browserBox.disabled = true;
    browserStatus.textContent = t('refreshing');
    try {
      const next = await deps.browserSites(sites);
      if (mine !== browserRequest) return;
      browserSection.hidden = next === undefined;
      if (next !== undefined) browserBox.value = next.join('\n');
      browserStatus.textContent = saving ? t('readerBrowserSaved') : '';
    } catch (error) {
      if (mine !== browserRequest) return;
      browserStatus.textContent = t((error as Error).message === 'invalid browser domains' ? 'readerBrowserInvalid' : 'readerBrowserError');
    } finally {
      if (mine === browserRequest) browserBox.disabled = browserButton.disabled = false;
    }
  }

  // The share and extension parts show only with a setup address (a bridge from 2026-12-04 on).
  function showSetup(value: string | null) {
    setup = value;
    shareBox.value = value ?? '';
    extBox.value = value ?? '';
    byId('send-share').hidden = !value;
    byId('send-ext').hidden = !value;
    byId('send-share-status').textContent = '';
    byId('send-ext-status').textContent = '';
  }

  async function load(fresh: boolean) {
    const mine = ++request;
    busy = true;
    status.textContent = t(fresh ? 'readerSendMakingKey' : 'refreshing');
    try {
      const next = await deps.bookmarklet(fresh);
      if (mine !== request) return;
      code = next.code;
      box.value = next.code;
      showSetup(typeof next.setup === 'string' && next.setup ? next.setup : null);
      if (setup && !fresh) void browserList();
      status.textContent = fresh ? t('readerSendNewKeyDone') : '';
    } catch (e) {
      if (mine === request) status.textContent = `${t('readerSendUnavailable')}: ${(e as Error).message}`;
    } finally {
      if (mine === request) busy = false;
    }
  }

  // Copy: the clipboard API where the WebView allows it, else select the text and copy it.
  async function copy(value: string | null, field: HTMLTextAreaElement, line: HTMLElement, copied: 'readerSendCopied' | 'readerShareCopied' | 'readerExtCopied') {
    if (!value) return;
    try {
      if (!navigatorClipboard()) throw new Error('no clipboard');
      await navigatorClipboard()!.writeText(value);
      line.textContent = t(copied);
      return;
    } catch { /* fall through to the selection */ }
    // Selected for a copy by hand when no copy works (optional calls: not every DOM has them).
    field.focus?.();
    field.select?.();
    let done = false;
    try { done = doc.execCommand('copy'); } catch { done = false; }
    line.textContent = t(done ? copied : 'readerSendCopyFailed');
  }
  const navigatorClipboard = () => (typeof navigator !== 'undefined' ? navigator.clipboard : undefined);

  byId('send-copy').addEventListener('click', () => { void copy(code, box, status, 'readerSendCopied'); });
  byId('send-share-copy').addEventListener('click', () => { void copy(setup, shareBox, byId('send-share-status'), 'readerShareCopied'); });
  byId('send-ext-copy').addEventListener('click', () => { void copy(setup, extBox, byId('send-ext-status'), 'readerExtCopied'); });
  browserButton.addEventListener('click', () => {
    if (!browserButton.disabled) void browserList(browserBox.value.split('\n').map(site => site.trim()).filter(Boolean));
  });
  section.addEventListener('toggle', () => {
    if ((section as HTMLDetailsElement).open && setup && browserSection.hidden && !browserButton.disabled) void browserList();
  });
  byId('send-new').addEventListener('click', () => { if (!busy) confirm.hidden = false; });
  byId('send-confirm-no').addEventListener('click', () => { confirm.hidden = true; });
  byId('send-confirm-yes').addEventListener('click', () => {
    confirm.hidden = true;
    if (!busy) void load(true);
  });

  return {
    refreshBrowserSites: () => { if (setup) void browserList(); },
    // The Reader card is on screen; offered = the bridge has the page routes.
    show(offered: boolean) {
      section.hidden = !offered;
      if (!offered) { confirm.hidden = true; return; }
      if (code === null && !busy) void load(false);
    },
    // Another bridge (pairing changed): the codes are read again next time.
    reset() {
      request++;
      busy = false;
      code = null;
      box.value = '';
      status.textContent = '';
      confirm.hidden = true;
      showSetup(null);
      browserRequest++;
      browserSection.hidden = true;
      browserBox.value = '';
      browserStatus.textContent = '';
      browserBox.disabled = browserButton.disabled = false;
    },
    code: () => code,
    setup: () => setup,
  };
}
