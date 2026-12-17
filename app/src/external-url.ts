import { t } from './i18n';
import { copyText } from './share';
import { openInPlace } from './in-place-link';

// The Even SDK has no external browser method. A button shows the destination in a
// dialog so the user can copy it into a browser without losing their place. The explicit in-place list
// (in-place-link.ts: key sign-ups, premium, Buy Me a Coffee, feedback form) navigates the WebView itself, after
// `beforeLeave` saved the page; the user returns by reopening HUD Desk.
export function installExternalUrls(doc: Document, beforeLeave: () => void = () => {}) {
  const sheet = doc.createElement('dialog');
  sheet.className = 'external-url-sheet';
  sheet.setAttribute('aria-labelledby', 'external-url-title');
  const title = doc.createElement('h2');
  title.id = 'external-url-title';
  const url = doc.createElement('textarea');
  url.readOnly = true;
  url.rows = 2;
  url.dir = 'ltr';
  url.setAttribute('aria-labelledby', title.id);
  const copy = doc.createElement('button');
  copy.type = 'button';
  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'sec';
  close.autofocus = true;
  const status = doc.createElement('p');
  status.setAttribute('role', 'status');
  sheet.append(title, url, copy, close, status);
  doc.body.append(sheet);

  close.addEventListener('click', () => sheet.close());
  copy.addEventListener('click', async () => {
    const text = url.value;
    const result = await copyText(doc.defaultView?.navigator ?? {}, {
      // Keep the fallback textarea inside the modal. Everything outside it is inert.
      body: sheet, createElement: doc.createElement.bind(doc),
      execCommand: command => doc.execCommand(command),
    }, text);
    if (!sheet.open || url.value !== text) return;
    status.textContent = t(result === 'failed' ? 'shareCopyByHand' : 'shareCopied');
    if (result === 'failed') {
      url.focus();
      url.select();
    }
  });

  doc.addEventListener('click', event => {
    const button = (event.target as Element | null)?.closest?.<HTMLButtonElement>('button[data-external-url]');
    const destination = button?.dataset.externalUrl;
    if (!button || !destination || sheet.open) return;
    const win = doc.defaultView;
    if (win && openInPlace(destination, win, beforeLeave)) return;
    // The URL is shown as text only, even when it comes from a bridge response.
    title.textContent = button.textContent?.trim() ?? '';
    url.value = destination;
    copy.textContent = t('shareCopyButton');
    close.textContent = t('shareClose');
    status.textContent = '';
    sheet.showModal();
  });
}
