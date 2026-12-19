// The phone page's 'Save from Chrome' card (2026-12-19, worker reader-paste; app/src/reader-paste.ts has the format and
// the cleaning, docs/reader.md 'Save from Chrome without the PC'). Works with no PC and no pairing:
// - Paste article: reads the clipboard (navigator.clipboard.readText). Where the Even app's WebView refuses that (no API, no
//   permission, or an empty answer), a paste box opens: long-press, Paste, Save.
// - The setup part: the 'Save to HUD Desk' bookmark's code in the app's language, with Copy, and three steps.
// Every line it shows is textContent; nothing from a page is drawn here.
import { t } from './i18n';
import { copyBookmarkCode, type PasteResult } from './reader-paste';
import { PHONE_FILE_ACCEPT, type FileResult, type PhoneFile } from './reader-file-phone';

export type PasteDeps = {
  // The card is offered: the tier switch allows it and this is not Demo mode.
  offered(): boolean;
  save(raw: string): Promise<PasteResult>;
  // Open a file (2026-12-19): read and save a file from this phone; absent: the button stays hidden.
  openFile?(file: PhoneFile, progress?: (done: number, total: number) => void): Promise<FileResult>;
  // After a save: the Documents card reads its list again.
  saved?(): void;
};

export const PASTE_IDS = ['paste-card', 'paste-read', 'paste-box', 'paste-input', 'paste-save', 'paste-status', 'paste-setup', 'paste-code',
  'paste-copy', 'paste-code-status', 'paste-file', 'paste-file-input', 'paste-file-status', 'paste-pdf'] as const;

const REASON: Record<Extract<PasteResult, { ok: false }>['reason'], string> = {
  empty: 'pasteEmpty', cut: 'pasteCut', version: 'pasteVersion', format: 'pasteFormat', 'not-https': 'pasteNotHttps',
  'too-large': 'pasteTooLarge', short: 'pasteShort', 'link-only': 'pasteLinkOnly', 'no-article': 'pasteNoArticle',
  'no-space': 'pasteNoSpace', 'no-store': 'pasteNoStore',
};
const FILE_REASON: Record<Extract<FileResult, { ok: false }>['reason'], string> = {
  'file-kind': 'fileKind', 'file-too-large': 'fileTooLarge', 'file-empty': 'fileEmpty', 'file-no-text': 'fileNoText',
  'file-password': 'filePassword', 'file-unreadable': 'fileUnreadable', 'no-article': 'pasteNoArticle', 'no-space': 'pasteNoSpace',
  'no-store': 'pasteNoStore',
};
export function fileMessage(result: FileResult): string {
  if (!result.ok) return t(FILE_REASON[result.reason] as Parameters<typeof t>[0]);
  return t(result.replaced ? 'pasteReplaced' : 'pasteSaved', result.title);
}
// The status line for a result, in the interface language.
export function pasteMessage(result: PasteResult): string {
  if (!result.ok) return t(REASON[result.reason] as Parameters<typeof t>[0]);
  return t(result.uploaded ? 'pasteSavedPc' : result.replaced ? 'pasteReplaced' : 'pasteSaved', result.title);
}
// The bookmark's code with its page notes in the interface language.
export const pasteBookmarkCode = () => copyBookmarkCode({ tap: t('pasteBmTap'), done: t('pasteBmDone'), https: t('pasteBmHttps'),
  big: t('pasteBmBig'), failed: t('pasteBmFailed') });

type ClipboardLike = { readText?: () => Promise<string>; writeText?: (value: string) => Promise<void> };

export function createPhonePaste(deps: PasteDeps, doc: Document = document, clipboard: () => ClipboardLike | undefined =
  () => (typeof navigator !== 'undefined' ? navigator.clipboard : undefined)) {
  const $ = <T extends HTMLElement = HTMLElement>(id: typeof PASTE_IDS[number]) => doc.getElementById(id) as T;
  const card = $('paste-card'), box = $('paste-box'), input = $<HTMLTextAreaElement>('paste-input'), status = $('paste-status');
  const read = $<HTMLButtonElement>('paste-read'), save = $<HTMLButtonElement>('paste-save');
  const code = $<HTMLTextAreaElement>('paste-code'), codeStatus = $('paste-code-status');
  let busy = false;

  const openBox = (note: string) => {
    box.hidden = false;
    status.textContent = note;
    input.focus?.();
  };
  async function store(raw: string, fromBox: boolean) {
    busy = true;
    read.disabled = save.disabled = true;
    status.textContent = t('pasteSaving');
    try {
      const result = await deps.save(raw);
      status.textContent = pasteMessage(result);
      if (result.ok) {
        input.value = '';
        if (fromBox) box.hidden = true;
        deps.saved?.();
      }
    } catch (e) {
      status.textContent = (e as Error).message || t('readerNotDone');
    } finally {
      busy = false;
      read.disabled = save.disabled = false;
    }
  }

  // Paste article: the clipboard where the WebView gives it; else the box.
  read.addEventListener('click', async () => {
    if (busy) return;
    const api = clipboard();
    if (!api?.readText) { openBox(t('pasteNoRead')); return; }
    let text: string;
    try { text = await api.readText(); } catch { openBox(t('pasteNoRead')); return; }
    // An empty answer can be a refusal the WebView does not report: the box lets the user paste by hand.
    if (!text?.trim()) { openBox(t('pasteEmpty')); return; }
    await store(text, false);
  });
  save.addEventListener('click', () => { if (!busy) void store(input.value, true); });

  // Open a file: the WebView's own file picker (input type=file). Whether the Even app opens one for a plugin page is not
  // known (no phone test yet); where it does not, the tap does nothing and the card's note says what to do instead.
  // Its own block and status line (2026-12-19): the PDF block is a separate feature from Paste article.
  const fileButton = $<HTMLButtonElement>('paste-file'), fileInput = $<HTMLInputElement>('paste-file-input'), fileStatus = $('paste-file-status');
  fileInput.setAttribute('accept', PHONE_FILE_ACCEPT);
  fileButton.addEventListener('click', () => { if (!busy) { fileInput.value = ''; fileInput.click(); } });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file || !deps.openFile || busy) return;
    busy = true;
    read.disabled = save.disabled = fileButton.disabled = true;
    fileStatus.textContent = t('fileReading');
    try {
      const result = await deps.openFile(file, (done, total) => { fileStatus.textContent = t('fileReadingPages', done, total); });
      fileStatus.textContent = fileMessage(result);
      if (result.ok) deps.saved?.();
    } catch (e) {
      fileStatus.textContent = (e as Error).message || t('readerNotDone');
    } finally {
      busy = false;
      read.disabled = save.disabled = fileButton.disabled = false;
      fileInput.value = '';
    }
  });

  // Copy code: the clipboard API where the WebView allows it, else the selection and execCommand.
  $('paste-copy').addEventListener('click', async () => {
    const value = code.value;
    if (!value) return;
    try {
      const api = clipboard();
      if (!api?.writeText) throw new Error('no clipboard');
      await api.writeText(value);
      codeStatus.textContent = t('readerSendCopied');
      return;
    } catch { /* the selection below */ }
    code.focus?.();
    code.select?.();
    let done = false;
    try { done = doc.execCommand('copy'); } catch { done = false; }
    codeStatus.textContent = t(done ? 'readerSendCopied' : 'readerSendCopyFailed');
  });

  return {
    // reading: the Reader page is on screen (with the PC, or on the phone's copy without it).
    render(reading: boolean) {
      card.hidden = !reading || !deps.offered();
      if (card.hidden) return;
      $('paste-pdf').hidden = !deps.openFile;
      // The code follows the interface language; it is cheap to make again.
      const next = pasteBookmarkCode();
      if (code.value !== next) { code.value = next; codeStatus.textContent = ''; }
    },
    reset() { busy = false; box.hidden = true; input.value = ''; status.textContent = ''; codeStatus.textContent = ''; fileStatus.textContent = ''; read.disabled = save.disabled = false; },
  };
}
