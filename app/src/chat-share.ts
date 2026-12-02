// Send to a chat (Eugene, 2026-12-02, on beta 1.0.153: "I was hoping that from the g2's context menu, I
// would be able to share the article to the messaging module so you can share directly to friends").
// A Reader document goes to one Messaging chat (Beeper) from the glasses' long-press menu or from the
// phone's share panel; the glasses picture goes from the phone. Every send is reviewed first: the page
// says who it goes to and shows the exact message, and one click (one tap on the phone) sends it once.
//
// What a document's message carries (bridge/reader.mjs shareSource): a web article sends its title and
// its original link (not an archive copy's, unless the article has no other); any other document sends
// its title with its original file attached (the PDF, else its Markdown as .md; Beeper's Desktop API
// takes one attachment per message). The HUD Desk line follows the same remembered switch as the
// phone's share panel ('phone-share-footer', on by default) and is part of the text shown for review:
// nothing is added after the review.
//
// Pure helpers only: the glasses pages are in main.ts, the phone's in phone.ts.
import { t } from './i18n';
import { SITE_URL } from './share';
import type { ChatItem, ReaderShareFile } from './api';

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

// The message a document sends: its title, its link on the next line (web articles), and the HUD Desk
// line after a blank line when the footer switch is on.
export function chatShareText(source: { title: string; url?: string }, footer: boolean): string {
  const head = [oneLine(source.title), source.url?.trim() ?? ''].filter(Boolean).join('\n');
  return footer ? [head, t('shareFooter', SITE_URL)].filter(Boolean).join('\n\n') : head;
}

// A file's size as phones write it: 834 B, 12 kB, 1.2 MB (decimal units, one decimal under 10).
export function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  const units = ['kB', 'MB', 'GB'];
  let value = bytes / 1000, unit = 0;
  while (value >= 1000 && unit < units.length - 1) { value /= 1000; unit++; }
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)} ${units[unit]}`;
}

// The chat a message goes to, as the review page names it: 'Riverly [WhatsApp]'.
export function chatTarget(chat: Pick<ChatItem, 'title' | 'network'>): string {
  const title = oneLine(chat.title) || t('chatUntitled');
  const network = oneLine(chat.network ?? '');
  return network ? `${title} [${network}]` : title;
}

// The review page's text: 'To: Riverly [WhatsApp]', a blank line, the message exactly as it goes, and the
// attached file with its size. The glasses draw it as the page body; the phone shows the same parts.
export function chatShareReview(chat: Pick<ChatItem, 'title' | 'network'>, message: string, file?: Pick<ReaderShareFile, 'name' | 'size'>): string {
  const parts = [t('shareTo', chatTarget(chat))];
  if (message.trim()) parts.push('', message);
  if (file) parts.push('', t('shareAttached', file.name, fileSize(file.size)));
  return parts.join('\n');
}

// The phone's chat search: the chats whose title or network holds every word typed, ignoring case and
// accents ('rive' finds 'Riverly', 'wh riv' finds 'Riverly [WhatsApp]'). An empty search keeps them all.
const fold = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase();
export function matchChats<T extends Pick<ChatItem, 'title' | 'network'>>(items: readonly T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter(item => {
    const hay = fold(`${item.title} ${item.network ?? ''}`);
    return words.every(word => hay.includes(word));
  });
}

// A failed send in words: Beeper refused a read-only chat; Beeper never answered the bridge (the bridge's
// code 'delivery uncertain': the message may have arrived, and the bridge will not send it again under that
// send id); the document's file is gone; else the reason as it came. The phone's own lost answer
// ('Delivery uncertain. Reopen ...' from api.ts) is not Beeper's: a retry under the same send id is safe,
// because the bridge answers it with the first result.
export function chatShareError(message: string): string {
  if (/read-only/i.test(message)) return t('shareChatReadOnly');
  if (message === 'delivery uncertain') return t('shareUncertain');
  if (/file not available|nothing to share|not found/i.test(message)) return t('shareFileGone');
  return t('shareNotSent', message);
}
