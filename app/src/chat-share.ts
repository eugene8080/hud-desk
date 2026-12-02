// Send to a chat (Eugene, 2026-12-02, on beta 1.0.153: "I was hoping that from the g2's context menu, I
// would be able to share the article to the messaging module so you can share directly to friends").
// A Reader document goes to one Messaging chat (Beeper) from the glasses' long-press menu or from the
// phone's share panel; the glasses picture goes from the phone. Every send is reviewed first: the page
// says who it goes to and shows the exact message, and one click (one tap on the phone) sends it once.
//
// What a document's message carries (bridge/reader.mjs shareSource): a web article sends its title, its
// original link (not an archive copy's, unless the article has no other) and, since 2026-12-02, its text
// (below: chatShareMessage); any other document sends
// its title with its original file attached (the PDF, else its Markdown as .md; Beeper's Desktop API
// takes one attachment per message). The HUD Desk line follows the same remembered switch as the
// phone's share panel ('phone-share-footer', on by default) and is part of the text shown for review:
// nothing is added after the review.
//
// A web article's TEXT (2026-12-02, task share-article-text; Eugene on 1.0.154, a paywalled article read
// from an archive copy: "Shared a article but it only send the article link. Where is the text?"): a
// bridge after 1.0.154 also gives the article's text as a chat shows it (body; app/src/chat-article.mjs
// turns the Reader's Markdown into Markdown that Beeper renders: headings bold, links 'words (address)',
// no pictures, a table one line per row) and each chat's cap (ChatItem.shareLimit, UTF-8 bytes). The
// message is then the title, the link, a blank line, the text and the HUD Desk line. A message over the
// chat's cap goes as the title, the link, a line saying the full text is attached, the HUD Desk line,
// and the text as a .txt file; never as several messages. chatShareMessage builds it for the glasses
// and the phone alike, and the bridge refuses a text over the chat's cap, so the review, the send and
// the cap cannot disagree.
//
// Pure helpers only: the glasses pages are in main.ts, the phone's in phone.ts.
import { intlLocale, t } from './i18n';
import { SITE_URL } from './share';
import type { ChatItem, ChatShareLimit, ReaderShareFile, ReaderShareSource } from './api';
import { utf8Length } from './chat-article.mjs';

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();
const blocks = (...parts: string[]) => parts.filter(Boolean).join('\n\n');

// The message a document sends: its title, its link on the next line (web articles), and the HUD Desk
// line after a blank line when the footer switch is on.
export function chatShareText(source: { title: string; url?: string }, footer: boolean): string {
  const head = [oneLine(source.title), source.url?.trim() ?? ''].filter(Boolean).join('\n');
  return footer ? blocks(head, t('shareFooter', SITE_URL)) : head;
}

// A text's length as the bridge counts it against a chat's cap: UTF-8 bytes (never fewer than the
// characters a network counts), from the file the bridge uses (app/src/chat-article.mjs).
export { utf8Length };
// A chat row from a bridge without shareLimit: its one fixed cap then (MAX_SHARE_TEXT, 4,000).
const FIXED_LIMIT: ChatShareLimit = { text: 4000, caption: 4000 };

// What a document's send carries. text: the message exactly as it goes. attach: the web article's text
// goes as its .txt (api.chat.share's attach). file: the file named on the review. For the glasses
// review, text = head, body and tail joined by blank lines (empty parts left out); body is the article
// text, the one part that page shortens.
export type ChatShareMessage = { text: string; attach: boolean; file?: ReaderShareFile; head: string; body: string; tail: string };

export function chatShareMessage(source: ReaderShareSource, chat: Pick<ChatItem, 'shareLimit'>, footer: boolean): ChatShareMessage {
  const url = source.url?.trim() ?? '';
  // A document that is not a web article, or a bridge that gives no text: as in 1.0.154.
  if (typeof source.body !== 'string' || !url) {
    const text = chatShareText(source, footer);
    return { text, attach: false, file: source.file, head: text, body: '', tail: '' };
  }
  const head = [oneLine(source.title), url].filter(Boolean).join('\n');
  const body = source.body.trim();
  const tail = footer ? t('shareFooter', SITE_URL) : '';
  const whole = blocks(head, body, tail);
  const limit = chat.shareLimit ?? FIXED_LIMIT;
  if (!body || !source.textFile || utf8Length(whole) <= limit.text) return { text: whole, attach: false, head, body, tail };
  const top = blocks(head, t('shareTextAttached'));
  return { text: blocks(top, tail), attach: true, file: source.textFile, head: top, body: '', tail };
}

// The glasses review page's text (the phone shows the whole message): the message's head and tail as
// they go, and of the article text its first lines (EXCERPT_BYTES, about four native rows: a native
// swipe moves the page one row, so the count and the HUD Desk line come within a few swipes) and then
// '… + 5,412 more characters of article text'. A text that fits in the excerpt is shown whole. The page
// stays within GLASSES_REVIEW_BYTES (a long title or link shortens the excerpt), so the native page
// (900 bytes, main.ts voiceBodyText) still shows its end with a failure's reason above it.
export const GLASSES_REVIEW_BYTES = 760;
const EXCERPT_BYTES = 200;
const MIN_EXCERPT_BYTES = 80;
export function chatShareGlassesReview(chat: Pick<ChatItem, 'title' | 'network'>, message: ChatShareMessage): string {
  const page = (shown: string) => chatShareReview(chat, blocks(message.head, shown, message.tail), message.file);
  if (!message.body) return page('');
  const total = Array.from(message.body).length;
  const more = (count: number) => t('shareMoreText', new Intl.NumberFormat(intlLocale()).format(count));
  const room = GLASSES_REVIEW_BYTES - utf8Length(page('')) - utf8Length(more(total)) - 3;
  const shown = excerpt(message.body, Math.min(EXCERPT_BYTES, Math.max(MIN_EXCERPT_BYTES, room)));
  if (shown.length === message.body.length) return page(message.body);
  return page(`${shown}\n${more(total - Array.from(shown).length)}`);
}

// The start of a text within `budget` UTF-8 bytes: whole lines while they fit, else the first line cut
// after its last word that fits. Always a true prefix of the text (the count after it is exact), with
// no white space at its end.
function excerpt(text: string, budget: number): string {
  let end = 0;
  for (const match of text.matchAll(/[^\n]*(?:\n|$)/g)) {
    const next = (match.index ?? 0) + match[0].length;
    if (!match[0] || utf8Length(text.slice(0, next).trimEnd()) > budget) break;
    end = next;
  }
  if (end > 0) return text.slice(0, end).trimEnd();
  let cut = '';
  for (const word of text.matchAll(/\S+\s*/g)) {
    const next = text.slice(0, (word.index ?? 0) + word[0].length);
    if (utf8Length(next.trimEnd()) > budget) break;
    cut = next;
  }
  if (cut) return cut.trimEnd();
  // One word longer than the budget: cut it by characters.
  const chars = Array.from(text);
  let size = 0, at = 0;
  while (at < chars.length && size + utf8Length(chars[at]) <= budget) size += utf8Length(chars[at++]);
  return chars.slice(0, at).join('').trimEnd();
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
  // The bridge's cap for the chat is lower than the one the review used (Beeper changed it meanwhile).
  if (message === 'too long for this chat') return t('shareTooLong');
  if (/file not available|nothing to share|not found/i.test(message)) return t('shareFileGone');
  return t('shareNotSent', message);
}
