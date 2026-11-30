// 'Send pages from Chrome' on the phone page's Reader card (Eugene, 2026-11-30: "Yes, build it").
// A bookmark in the phone's Chrome sends the page he is looking at (a gift link, a page he passed a
// check on, an archive.today or Wayback snapshot) to the Reader: his own browser sends what it already
// shows, and nothing solves a CAPTCHA for him. This section shows the bookmark's code (from the bridge:
// GET /api/reader/bookmarklet, with an add-only key that can do nothing but add a page), a Copy
// button, the three steps, and 'New key', which replaces the key (every older bookmark stops working,
// so it asks first). Offered when the bridge says capabilities.readerPage.
import { t } from './i18n';

export type SendPagesDeps = {
  // The code for this phone's bridge origin; fresh = make a new key first.
  bookmarklet(fresh: boolean): Promise<string>;
};

// The section's elements (app/index.html, inside #docs-card).
export const SEND_IDS = ['send-pages', 'send-code', 'send-copy', 'send-new', 'send-confirm', 'send-confirm-yes', 'send-confirm-no', 'send-status'] as const;

export function createSendPages(deps: SendPagesDeps, byId: (id: typeof SEND_IDS[number]) => HTMLElement, doc: Document = document) {
  let code: string | null = null;
  let request = 0;
  let busy = false;
  const section = byId('send-pages');
  const box = byId('send-code') as HTMLTextAreaElement;
  const status = byId('send-status');
  const confirm = byId('send-confirm');

  async function load(fresh: boolean) {
    const mine = ++request;
    busy = true;
    status.textContent = t(fresh ? 'readerSendMakingKey' : 'refreshing');
    try {
      const next = await deps.bookmarklet(fresh);
      if (mine !== request) return;
      code = next;
      box.value = next;
      status.textContent = fresh ? t('readerSendNewKeyDone') : '';
    } catch (e) {
      if (mine === request) status.textContent = `${t('readerSendUnavailable')}: ${(e as Error).message}`;
    } finally {
      if (mine === request) busy = false;
    }
  }

  // Copy: the clipboard API where the WebView allows it, else select the code and copy it.
  async function copy() {
    if (!code) return;
    try {
      if (!navigatorClipboard()) throw new Error('no clipboard');
      await navigatorClipboard()!.writeText(code);
      status.textContent = t('readerSendCopied');
      return;
    } catch { /* fall through to the selection */ }
    // Selected for a copy by hand when no copy works (optional calls: not every DOM has them).
    box.focus?.();
    box.select?.();
    let copied = false;
    try { copied = doc.execCommand('copy'); } catch { copied = false; }
    status.textContent = t(copied ? 'readerSendCopied' : 'readerSendCopyFailed');
  }
  const navigatorClipboard = () => (typeof navigator !== 'undefined' ? navigator.clipboard : undefined);

  byId('send-copy').addEventListener('click', () => { void copy(); });
  byId('send-new').addEventListener('click', () => { if (!busy) confirm.hidden = false; });
  byId('send-confirm-no').addEventListener('click', () => { confirm.hidden = true; });
  byId('send-confirm-yes').addEventListener('click', () => {
    confirm.hidden = true;
    if (!busy) void load(true);
  });

  return {
    // The Reader card is on screen; offered = the bridge has the page routes.
    show(offered: boolean) {
      section.hidden = !offered;
      if (!offered) { confirm.hidden = true; return; }
      if (code === null && !busy) void load(false);
    },
    // Another bridge (pairing changed): the code is read again next time.
    reset() {
      request++;
      busy = false;
      code = null;
      box.value = '';
      status.textContent = '';
      confirm.hidden = true;
    },
    code: () => code,
  };
}
