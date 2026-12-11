// Sharing from the phone (Eugene, 2026-12-01, TODOS.md 'Sharing, chosen by Eugene'; no server, the user
// chooses what to share): a Reader document as Markdown text, and a picture of the glasses' screen.
//
// The Even app's Android WebView support for the Web Share API (navigator.share with text, with a File)
// and for the Clipboard API is UNVERIFIED, so every path is feature-detected and falls back in this order:
//   1. the phone's share sheet (navigator.share; canShare first where the WebView has it)
//   2. copy the text (navigator.clipboard.writeText, then the older copy command on a hidden text box)
//   3. a selectable text box on the page (the user selects and copies by hand)
// and, apart from the chain, 'Save on the PC' (the bridge writes the file to its export folder;
// bridge/reader-export.mjs) and 'Send to a chat' (2026-12-02; app/src/chat-share.ts, phone-chat.ts: one
// Messaging chat through Beeper, reviewed first). The glasses picture offers Share… only where files can be
// shared and Copy picture only where the clipboard takes a PNG (the Even WebView has no long-press save).
// The one-line check in Settings > Diagnostics says which of these the WebView offers and what the last try
// did, so the first real try tells which path the phone takes.
// Pure helpers only: the page is app/src/phone.ts.
import { t } from './i18n';

// The website every footer points to.
export const SITE_URL = 'https://eugene8080.github.io/hud-desk/';
// The 'Converted on Even G2 with HUD Desk' footer: on by default, one tap off, remembered on the phone
// (phone preference; 'off' = no footer, anything else = the footer).
export const SHARE_FOOTER_KEY = 'phone-share-footer';
// A share sheet carries text through Android's intent (about 1 MB with everything else) and messaging
// apps cut long text: past this many characters a document goes as a .md file where the WebView can
// share files, else it is copied.
export const SHARE_TEXT_LIMIT = 100_000;

// What the WebView offers. text/files: navigator.share takes text / a File (canShare says so; a WebView
// with share but no canShare is taken to share text only). clipboard: navigator.clipboard.writeText
// exists. image (2026-12-02): a PNG can be written to the clipboard: navigator.clipboard.write and
// ClipboardItem exist and ClipboardItem.supports('image/png') says yes (a WebView without supports() is
// not trusted with it). command: the older document.execCommand('copy') is reported as supported.
export type ShareSupport = { text: boolean; files: boolean; clipboard: boolean; image: boolean; command: boolean };
// The subset of navigator and document these helpers use (tests pass stubs).
export type ShareNav = {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
  clipboard?: { writeText?: (text: string) => Promise<void>; write?: (items: ClipboardItem[]) => Promise<void> };
};
// The ClipboardItem constructor (the page's, or a test's stub); undefined where the WebView has none.
export type ClipboardItemMaker = { new (items: Record<string, Blob>): ClipboardItem; supports?: (type: string) => boolean };
const pageClipboardItem = () => (globalThis as { ClipboardItem?: ClipboardItemMaker }).ClipboardItem;
export type ShareDoc = Pick<Document, 'createElement' | 'execCommand'> & { body: HTMLElement | null; queryCommandSupported?: (command: string) => boolean };
type FileMaker = (parts: BlobPart[], name: string, type: string) => File;
const makeFile: FileMaker = (parts, name, type) => new File(parts, name, { type });

const canShareWith = (nav: ShareNav, data: ShareData) => {
  if (typeof nav.share !== 'function') return false;
  if (typeof nav.canShare !== 'function') return !data.files;
  try { return nav.canShare(data) === true; } catch { return false; }
};

export function shareSupport(nav: ShareNav, doc?: Pick<ShareDoc, 'queryCommandSupported'>, file: FileMaker = makeFile,
  clipboardItem: ClipboardItemMaker | undefined = pageClipboardItem()): ShareSupport {
  let probe: File | null = null;
  try { probe = file(['HUD Desk'], 'hud-desk.txt', 'text/plain'); } catch { /* no File constructor */ }
  let command = false;
  try { command = typeof doc?.queryCommandSupported === 'function' && doc.queryCommandSupported('copy') === true; } catch { /* older WebView */ }
  let image = false;
  try {
    image = typeof nav.clipboard?.write === 'function' && typeof clipboardItem === 'function' &&
      typeof clipboardItem.supports === 'function' && clipboardItem.supports('image/png') === true;
  } catch { /* a WebView that throws on the question */ }
  return {
    text: canShareWith(nav, { text: 'HUD Desk' }),
    files: !!probe && canShareWith(nav, { files: [probe] }),
    clipboard: typeof nav.clipboard?.writeText === 'function',
    image,
    command,
  };
}

// How the last try went, for the diagnostic line: the path taken and what happened.
export type ShareResult =
  | 'sheet' // the share sheet opened and the user shared
  | 'cancelled' // the share sheet opened and the user closed it
  | 'failed' // the WebView offered the share sheet and then refused it
  | 'clipboard' | 'command' // copied with the Clipboard API / the copy command
  | 'box' // nothing worked: the text box is shown to copy by hand
  | 'image' | 'image-failed' // the picture copied to the clipboard / the WebView refused it
  | 'pc' // saved on the PC
  | 'pc-failed' // the PC refused or could not be reached
  | 'chat' | 'chat-failed'; // sent to a Messaging chat (2026-12-02) / not sent
const RESULT_TEXT: Record<ShareResult, string> = {
  sheet: 'share sheet: shared', cancelled: 'share sheet: cancelled', failed: 'share sheet: refused', clipboard: 'copied (Clipboard API)',
  command: 'copied (copy command)', box: 'copy failed: text box shown', image: 'picture copied (Clipboard API)',
  'image-failed': 'picture copy refused', pc: 'saved on the PC', 'pc-failed': 'Save on the PC failed',
  chat: 'sent to a chat', 'chat-failed': 'Send to a chat failed',
};
// One line in Settings > Diagnostics (English, as the other diagnostic lines): what the WebView offers and
// the last try, e.g. 'Sharing: Web Share text yes, files no; clipboard text yes, picture no; copy command
// yes. Last (document): copied (Clipboard API).'
export function shareDiagLine(support: ShareSupport, last?: { what: 'document' | 'picture'; result: ShareResult }): string {
  const yes = (value: boolean) => value ? 'yes' : 'no';
  return `Sharing: Web Share text ${yes(support.text)}, files ${yes(support.files)}; clipboard text ${yes(support.clipboard)}, ` +
    `picture ${yes(support.image)}; copy command ${yes(support.command)}.` + (last ? ` Last (${last.what}): ${RESULT_TEXT[last.result]}.` : '');
}

// The picture to the clipboard (2026-12-02), offered only where shareSupport says image: a PNG as one
// ClipboardItem. 'failed' when the WebView refuses it all the same (a permission, no user gesture).
export async function copyPicture(nav: ShareNav, png: Uint8Array, clipboardItem: ClipboardItemMaker | undefined = pageClipboardItem()): Promise<'image' | 'image-failed'> {
  try {
    if (typeof nav.clipboard?.write !== 'function' || typeof clipboardItem !== 'function') return 'image-failed';
    await nav.clipboard.write([new clipboardItem({ 'image/png': new Blob([png as BlobPart], { type: 'image/png' }) })]);
    return 'image';
  } catch { return 'image-failed'; }
}

// The shared text of a Reader document: its title as a heading (unless the text starts with it), the web
// article's address, the text, and the footer when it is on. Markdown, as the Reader keeps it.
export function shareDocumentText(doc: { title: string; text: string; url?: string }, footer: boolean): string {
  const body = doc.text.replace(/\r\n?/g, '\n').trim();
  const title = doc.title.replace(/\s+/g, ' ').trim();
  const first = body.slice(0, body.indexOf('\n') < 0 ? undefined : body.indexOf('\n')).replace(/^#+\s*/, '').trim();
  const parts: string[] = [];
  if (title && first !== title) parts.push(`# ${title}`);
  if (doc.url) parts.push(t('shareSource', doc.url));
  if (body) parts.push(body);
  if (footer) parts.push('---', t('shareFooter', SITE_URL));
  return parts.join('\n\n') + '\n';
}

// A file name for the share sheet: the title without characters a phone's file system refuses.
export function shareFileName(title: string, ext: string): string {
  const base = Array.from(title.replace(/[\u0000-\u001f\u007f-\u009f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^[.\s]+/, '')).slice(0, 80).join('').replace(/[.\s]+$/, '');
  return `${base || 'HUD Desk'}.${ext}`;
}

// The share sheet with this data: 'sheet' shared, 'cancelled' closed by the user (AbortError), 'unsupported'
// when the WebView cannot share it, 'failed' for any other refusal (no user gesture, a policy).
export async function openShareSheet(nav: ShareNav, data: ShareData): Promise<'sheet' | 'cancelled' | 'unsupported' | 'failed'> {
  if (!canShareWith(nav, data)) return 'unsupported';
  try {
    await nav.share!(data);
    return 'sheet';
  } catch (error) {
    return (error as { name?: unknown } | null)?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

// Copies text: the Clipboard API, else the copy command on a hidden read-only text box. 'failed' leaves
// the page as it was.
export async function copyText(nav: ShareNav, doc: ShareDoc, text: string): Promise<'clipboard' | 'command' | 'failed'> {
  try {
    if (typeof nav.clipboard?.writeText === 'function') {
      await nav.clipboard.writeText(text);
      return 'clipboard';
    }
  } catch { /* refused: try the copy command */ }
  try {
    if (!doc.body) return 'failed';
    const area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.opacity = '0';
    doc.body.append(area);
    area.select();
    let copied = false;
    try { copied = doc.execCommand('copy') === true; } finally { area.remove(); }
    return copied ? 'command' : 'failed';
  } catch { return 'failed'; }
}

// A Reader document through the chain: the share sheet (text; a long document as a .md file where files
// can be shared), else the clipboard, else 'box' (the caller shows the text to copy by hand).
export async function shareDocument(nav: ShareNav, doc: ShareDoc, payload: { title: string; text: string }, file: FileMaker = makeFile):
  Promise<'sheet' | 'cancelled' | 'clipboard' | 'command' | 'box'> {
  const long = payload.text.length > SHARE_TEXT_LIMIT;
  let sheet: Awaited<ReturnType<typeof openShareSheet>> = 'unsupported';
  if (long) {
    let attachment: File | null = null;
    try { attachment = file([payload.text], shareFileName(payload.title, 'md'), 'text/markdown'); } catch { /* no File constructor */ }
    if (attachment) sheet = await openShareSheet(nav, { files: [attachment], title: payload.title });
  } else sheet = await openShareSheet(nav, { title: payload.title, text: payload.text });
  if (sheet === 'sheet' || sheet === 'cancelled') return sheet;
  const copied = await copyText(nav, doc, payload.text);
  return copied === 'failed' ? 'box' : copied;
}

// What the glasses show is private when it can show mail, chats, session or AI chat text: the picture's
// sheet says so in one line before it is shared. The wording of that line stays shotPrivate.
export const PRIVATE_MODULES: readonly string[] = ['coding', 'email', 'chat', 'ai'];
// Market data licensed to one person: Bloomberg to the Terminal user, Twelve Data and FMP (and Twelve Data + FMP)
// to the key's owner. Demo ('demo') is invented and shows no line. Ids are the contract's (app/src/markets-contract.ts).
export const LICENSED_MARKETS_PROVIDERS: readonly string[] = ['bloomberg', 'twelve-data', 'fmp', 'twelve-fmp'];
export type SharePictureNote = 'shotPrivate' | 'shotMarketsLicence' | 'shotYahooTerms';
// Which line the glasses-picture sheet shows, or none. A private module wins, and keeps its own line.
export function sharePictureNote(module: string | undefined, provider?: string | null): SharePictureNote | null {
  if (module && PRIVATE_MODULES.includes(module)) return 'shotPrivate';
  const id = typeof provider === 'string' ? provider.trim().toLowerCase() : '';
  if (module === 'markets' && id === 'yahoo') return 'shotYahooTerms';
  if (module === 'markets' && LICENSED_MARKETS_PROVIDERS.includes(id)) return 'shotMarketsLicence';
  return null;
}
