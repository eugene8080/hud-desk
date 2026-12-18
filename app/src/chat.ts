import { api, type ImageRequest, type ChatConversation, type ChatItem, type ChatPage, type ChatTranslation, type SearchPage } from './api';
import { intlLocale, LANGS, t, type Lang } from './i18n';
import { isForeignText, isForeignVoice } from './chat-lang.mjs';
import { pruneFilter } from './filters';
import { mailDate, mailFilterColumn, pdfTag, type ReaderContent, type ReaderLink, type ReaderPdf, type ReaderSource } from './mail';
import { glassWidth, MENU_RIGHT, unreadBraces, withPdfMark, type SessionColumns } from './session-list';
import { CHAT_SORTS, nextSort, parseChatSort, type ChatSort } from './sort';

export const CHAT_NETWORKS_KEY = 'chat-networks';
export const CHAT_TRANSLATE_KEY = 'chat-translate';
export const CHAT_TRANSCRIBE_CAP = 24;
export type ChatTranslateChoice = 'off' | Lang;
export type ChatPageAction = 'image' | 'transcribe' | 'translate' | 'link';
export const CHAT_ACTION_ORDER: readonly ChatPageAction[] = ['image', 'transcribe', 'translate', 'link'];

export function chatActionWord(action: ChatPageAction): string {
  switch (action) {
    case 'image': return t('chatActionImage');
    case 'transcribe': return t('chatActionTranscribe');
    case 'translate': return t('chatActionTranslate');
    case 'link': return t('chatActionLink');
  }
}

export function chatTapHint(action: ChatPageAction): string {
  switch (action) {
    case 'image': return t('chatTapImage');
    case 'transcribe': return t('chatTapTranscribe');
    case 'translate': return t('chatTapTranslate');
    case 'link': return t('chatTapLink');
  }
}

export function chatActionBarText(actions: readonly ChatPageAction[], selected?: number): string {
  if (actions.length === 0) return '';
  if (actions.length === 1) return chatTapHint(actions[0]);
  return actions.map((action, i) => i === selected ? `[${chatActionWord(action)}]` : chatActionWord(action)).join(' ');
}

// True when every bracketed highlight state ('[Image] Transcribe', 'Image [Transcribe]', ...) fits
// inside `room` next to the page counter in the current language and font.
export function chatInlineChoiceFits(actions: readonly ChatPageAction[], room: number, measure: (value: string) => number): boolean {
  if (actions.length < 2) return false;
  return actions.every((_, i) => measure(chatActionBarText(actions, i)) <= room);
}

// Saved translation target: 'off' or one of the nine app languages. An old saved boolean `true`
// (or 'true') or 'en' reads as English so existing installs keep translating to English.
export function parseChatTranslate(saved: unknown): ChatTranslateChoice {
  if (saved === true || saved === 'true' || saved === 'en') return 'en';
  if (typeof saved === 'string' && (LANGS as readonly string[]).includes(saved)) return saved as Lang;
  return 'off';
}

// Target languages the bridge accepts in POST /api/chat/translate (capabilities.chatTranslateTargets).
// Older bridges omit the field and translate to English only (without a `target` field in the request).
export function parseChatTranslateTargets(offered: unknown): { targets: Lang[]; multi: boolean } {
  if (!Array.isArray(offered)) return { targets: ['en'], multi: false };
  const allowed = new Set(offered.filter((value): value is Lang => typeof value === 'string' && (LANGS as readonly string[]).includes(value)));
  const targets = LANGS.filter(lang => allowed.has(lang));
  return targets.length ? { targets, multi: true } : { targets: ['en'], multi: false };
}

export type ChatApi = Pick<typeof api.chat, 'networks' | 'list' | 'messages' | 'transcribe' | 'translate' | 'image' | 'pdf'> & {
  search?: typeof api.search.chat;
  imageWithoutReadout?: boolean;
};

export function chatErrorReason(error: unknown): string {
  const errCode = error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string'
    ? String((error as { code: string }).code).trim() : '';
  if (errCode === 'insufficient_scope') return t('cheslyReadOnlyKey');
  if (errCode === 'invalid_api_key') return t('cheslyInvalidKey');
  if (errCode === 'api_plan_required') return t('cheslyPlanRequired');
  if (errCode === 'transcription_limit_reached') return t('cheslyTranscribePlan');
  if (errCode === 'message_request') return t('cheslyMessageRequest');
  if (errCode === 'replies_disabled') return t('cheslyRepliesOff');
  const raw = typeof error === 'string' ? error
    : error && typeof (error as { message?: unknown }).message === 'string' ? String((error as { message: string }).message) : '';
  const code = raw.trim();
  switch (code) {
    case 'voice-unavailable': return t('chatErrVoiceUnavailable');
    case 'voice-busy':
    case 'translation-busy': return t('chatErrBusy');
    case 'transcription-failed':
    case 'translation-failed': return t('chatErrEngine');
    case 'translation-model': return t('chatErrModel');
    case 'images-unavailable':
    case 'image-unavailable': return t('chatErrUnavailable');
    case 'beeper-network':
    case 'beeper-auth':
    case 'beeper-request':
    case 'beeper-response': return t('chatErrBeeper');
    default: {
      const cleaned = code.replace(/\s+/g, ' ').trim();
      return cleaned || t('chatErrUnknown');
    }
  }
}
// Beeper's message text can carry HTML line breaks ('<br>', '<br/>', '<br />'); show them as line
// breaks (Eugene on G2, 2026-11-27: "right now i see <br>").
export const htmlBreaks = (value: string) => value.replace(/<br\s*\/?>/gi, '\n');
const line = (value: string) => htmlBreaks(value).replace(/\s+/g, ' ').trim();
const chatTitle = (chat: ChatItem) => line(chat.title) || t('chatUntitled');
// The owner's own chat (Eugene, 2026-12-02: "why does the G2 messaging module show me under my phone number instead
// of my name? ... in my actual WhatsApp it shows <his name> (you)"): the bridge names the owner (selfName,
// bridge/beeper.mjs selfChatName) and the title becomes '<name> (You)' in the interface language, on every list
// that reads chats (the glasses' Messaging list and Send to a chat, the phone's chat picker), so the row, the
// review's 'To:', a reply's target and the chat's own title agree. Any other chat is returned unchanged.
export function chatSelfTitle<T extends ChatItem>(chat: T): T {
  const name = typeof chat.selfName === 'string' ? line(chat.selfName) : '';
  return name ? { ...chat, title: t('chatSelf', name) } : chat;
}
// P: a chat list page, or a search page whose rows also carry a snippet (2026-12-02).
export const withSelfTitles = <P extends { items: ChatItem[] }>(page: P): P => ({ ...page, items: page.items.map(chatSelfTitle) });
const withEnglish = (original: string, english?: string | null) => english ? `${original} (${line(english)})` : original;
// Each original line, then its English on the next row, in brackets, indented under the line's text
// (after a bullet or number), so a translated list keeps its shape (Eugene, 2026-11-27).
export function withEnglishLines(original: string, english?: (string | null)[] | null): string {
  if (!english?.length) return original;
  const lines = original.split('\n');
  if (english.length !== lines.length) return original;
  return lines.flatMap((row, n) => {
    const translated = english[n];
    if (!translated) return [row];
    const prefix = /^\s*(?:[•\-*]|\d{1,3}[.)]|>)?\s*/u.exec(row)?.[0] ?? '';
    return [row, `${' '.repeat([...prefix].length)}(${line(translated)})`];
  }).join('\n');
}
// ---- Links in a chat (2026-12-06; Eugene on G2, a forwarded article in a WhatsApp group: "when someone sends an article
// link like this to my WhatsApp can I have a option in the context menu or maybe just one click to send over to the
// article fetching?") ----
// A candidate: 'https://' (any case; not glued to a word before it, so 'xhttps://' is no link) and then every character
// up to a space, '<', '>', '"' or '`' (never valid unescaped in an address), a CJK character or CJK/full-width
// punctuation (Chinese text often follows an address with no space; a browser copies a non-ASCII path percent-encoded),
// or the next 'http(s)://' (two links glued together). Plain http is not matched: the bridge adds https only.
const LINK = /(?<![A-Za-z0-9])https:\/\/(?:(?!https?:\/\/)[^\s<>"`\u3000-\u303f\uff00-\uffef\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])+/giu;
// Characters that end a sentence or a quote rather than an address: dropped from a link's end, repeatedly.
const LINK_TRAILING = new Set(['.', ',', ';', ':', '!', '?', '\'', '"', '*', '‘', '’', '“', '”', '«', '»', '…']);
// A closing bracket is part of the address only when the address opened it ('.../Harbour_(ferry)'); otherwise it closes
// the sentence's bracket ('(see https://example.org/a)').
const LINK_CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
// A host name's characters (letters of any script, digits, '-', '_', '.'), or an IPv6 address in brackets. A loose check:
// it only tells an address from text that merely starts with 'https://'; the bridge parses and refuses what is wrong.
// (No nested repetition, so a long candidate cannot make the match backtrack.)
const HOST = /^[\p{L}\p{N}_.-]+$|^\[[0-9a-f:.]+\]$/iu;
const count = (text: string, ch: string) => text.split(ch).length - 1;

// One candidate as the address to add and its label, or null when it is no address (nothing or no valid host after
// 'https://'). The query is kept: a gift link's code is in it ('?unlocked_article_code=...'). The '#fragment' is dropped
// (the bridge drops it too), so the same article with two fragments is one link.
export function chatLink(candidate: string): { url: string; label: string } | null {
  let text = candidate;
  for (;;) {
    const last = text.slice(-1);
    const open = LINK_CLOSERS[last];
    if (LINK_TRAILING.has(last) || (open !== undefined && count(text, open) < count(text, last))) text = text.slice(0, -1);
    else break;
  }
  const hash = text.indexOf('#');
  const rest = (hash < 0 ? text : text.slice(0, hash)).slice('https://'.length);
  const end = rest.search(/[/?]/);
  const authority = end < 0 ? rest : rest.slice(0, end);
  // user:password@host:port; the bridge refuses an address with credentials and says so.
  const at = authority.lastIndexOf('@');
  const hostPort = authority.slice(at + 1);
  const host = hostPort.replace(/:\d*$/, '').toLowerCase();
  if (!HOST.test(host) || !/[\p{L}\p{N}]/u.test(host)) return null;
  const tail = end < 0 ? '' : rest.slice(end);
  // As URL.href writes it: 'https://example.org?x' is 'https://example.org/?x'.
  const path = tail.startsWith('/') ? tail : `/${tail}`;
  const url = `https://${authority.slice(0, at + 1)}${hostPort.toLowerCase()}${path}`;
  const shownPath = path.split('?')[0];
  let decoded = shownPath;
  try { decoded = decodeURI(shownPath); } catch { /* A malformed %-escape: shown as written. */ }
  return { url, label: `${host.replace(/^www\./, '')}${decoded.replace(/\/+$/, '')}` };
}

// The links in one message's text, each with the line it starts on counted from the text's first line, as the reader
// text shows it: `english` is the message's per-line translation (withEnglishLines puts each English row under its line,
// which moves the lines after it down). Only the message's own text is read, so a translation that repeats the address
// adds nothing. A '\r' alone is a line break in the reader text (chatReaderText); a '\r' before '\n' is not another.
export function textLinks(text: string, english?: (string | null)[] | null): ReaderLink[] {
  const rows = text.split('\n');
  const interleaved = !!english?.length && english.length === rows.length;
  const links: ReaderLink[] = [];
  let line = 0;
  rows.forEach((row, n) => {
    for (const match of row.matchAll(LINK)) {
      const link = chatLink(match[0]);
      if (link) links.push({ ...link, line: line + count(row.slice(0, match.index), '\r') });
    }
    line += 1 + count(row, '\r') - (row.endsWith('\r') && n < rows.length - 1 ? 1 : 0) + (interleaved && english![n] ? 1 : 0);
  });
  return links;
}

type VoiceStatus = 'chatTranscribing' | 'chatNotTranscribed';
// images: message ids of the [Photo N] / [Sticker N] rows, N from 1 (2026-11-27).
// pdfs (2026-11-30): each '[PDF: name]' tag, its message, its place among that message's PDFs, its line.
// links (2026-12-06): the conversation's https links, each address once at its newest place, in line order.
// messageLines (2026-12-11): each message's line span [startLine, endLine] and whether it still needs
// on-demand translation (foreign text or foreign transcribed voice note not yet translated/checked).
export type ChatMessageSpan = { id: string; startLine: number; endLine: number; foreign: boolean };
type ChatContent = ReaderContent & { voiceLines: { id: string; line: number }[]; images: string[];
  pdfs: { messageId: string; file: number; name: string; line: number }[]; links: ReaderLink[];
  messageLines: ChatMessageSpan[] };

function durationTag(duration?: number) {
  if (duration === undefined || !Number.isFinite(duration) || duration < 0) return '';
  const seconds = Math.floor(duration);
  return ` ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// The time label of a Chat row, as WhatsApp Desktop shows it (Eugene, 2026-11-29: "for the chat. i
// want to use whatsapp desktop conventions for time"), by calendar day, not by 24-hour periods:
//   same day        22:17 (24-hour, zero-padded)
//   the day before  Yesterday
//   2 to 7 days     the weekday, 'Monday' (7 days ago is today's weekday, his "last Monday")
//   8 days or more  22/11/2026 (DD/MM/YYYY)
// A timestamp after now (clock skew) counts as today. 'Yesterday' and the weekday are in the
// interface language (2026-11-30: 'Gestern', 'Donnerstag'; the weekday from Intl, as that language
// writes it, e.g. French 'jeudi' in lower case); the time and the date keep these numeric forms.
// The days are the phone's (Eugene, 2026-11-29: "use the user phone's time zone instead. this
// should be dynamic as this app is public"): the WebView's own zone, read again at every call, so
// a phone that changes zone while the app runs (travel) gets labels in the new zone at the next
// list redraw. The bridge PC's zone is not used.
const DAY_MS = 86_400_000;
const CLOCK: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
// The phone's IANA zone now. A formatter made without a timeZone keeps the zone it was made in
// (checked in V8: after a zone change it still formats in the old zone), so formatters are cached
// by the zone resolved at call time, never under one fixed 'default' key.
export function phoneTimeZone(): string | undefined {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && zone ? zone : undefined;
  } catch { return undefined; }
}
const clocks = new Map<string, Intl.DateTimeFormat>();
function chatClock(zone?: string): Intl.DateTimeFormat {
  // No zone name: the engine's default zone, not cached (so it cannot go stale either).
  if (!zone) return new Intl.DateTimeFormat('en-GB', CLOCK);
  let clock = clocks.get(zone);
  if (clock) return clock;
  try { clock = new Intl.DateTimeFormat('en-GB', { ...CLOCK, timeZone: zone }); }
  catch { return new Intl.DateTimeFormat('en-GB', CLOCK); } // RangeError: a zone name this engine does not know.
  if (clocks.size >= 8) clocks.clear(); // One zone per place the phone has been; keep it bounded.
  clocks.set(zone, clock);
  return clock;
}
// The weekday's name in the interface language, in the same zone as the day count. Cached by
// locale and zone together, for the same reason as the clocks (a formatter keeps its zone).
const weekdays = new Map<string, Intl.DateTimeFormat>();
function weekdayName(timestamp: number, zone?: string): string {
  const locale = intlLocale('en-GB');
  const key = `${locale}|${zone ?? ''}`;
  let names = zone ? weekdays.get(key) : undefined;
  if (!names) {
    try { names = new Intl.DateTimeFormat(locale, { weekday: 'long', ...(zone ? { timeZone: zone } : {}) }); }
    catch { names = new Intl.DateTimeFormat(locale, { weekday: 'long' }); } // an unknown zone name
    if (zone) {
      if (weekdays.size >= 16) weekdays.clear();
      weekdays.set(key, names);
    }
  }
  return names.format(timestamp);
}
function wallClock(timestamp: number, clock: Intl.DateTimeFormat) {
  const part: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const { type, value } of clock.formatToParts(timestamp)) part[type] = value;
  const [year, month, day] = [part.year ?? '', part.month ?? '', part.day ?? ''];
  // Some engines ignore hourCycle and write midnight as '24'.
  const hour = (part.hour === '24' ? '00' : part.hour ?? '').padStart(2, '0');
  return {
    // The calendar day as a whole number, so subtracting two of them counts calendar days.
    day: Date.UTC(Number(year), Number(month) - 1, Number(day)) / DAY_MS,
    time: `${hour}:${(part.minute ?? '').padStart(2, '0')}`, date: `${day}/${month}/${year}`,
  };
}
// zone: the phone's zone unless a test passes one.
export function chatTime(timestamp: number, now = Date.now(), zone = phoneTimeZone()): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const clock = chatClock(zone);
  const then = wallClock(timestamp, clock);
  const days = wallClock(Number.isFinite(now) ? now : Date.now(), clock).day - then.day;
  if (days <= 0) return then.time;
  if (days === 1) return t('chatYesterday');
  if (days <= 7) return weekdayName(timestamp, zone);
  return then.date;
}
// Whether opening a chat sends mark-read (2026-12-18, read-state). A chat the list shows unread: always. A chat opened
// from the list (no returnTo): also when the list shows it read, because the list can be older than the chat (a message
// came in since; Eugene: "sometimes it takes 1 or 2 times after I read a message") and a read-chat call is harmless.
// A chat opened from another page (a search result, an AI source) with its read flag false is left alone: an AI source
// is a stand-in row, not Beeper's own state.
export function chatNeedsMarkRead(chat: Pick<ChatItem, 'unread'>, fromOtherPage: boolean): boolean {
  return chat.unread || !fromOtherPage;
}

// '{3}' straight after the title when Beeper counts unread messages (Eugene, 2026-11-29: "{3}
// indicates 3 unread"). A chat marked unread with no count, and a read chat, get none.
export function chatUnreadBadge(chat: ChatItem): string {
  const count = chat.unreadCount;
  return chat.unread && typeof count === 'number' && Number.isSafeInteger(count) && count > 0 ? unreadBraces(String(count)) : '';
}
// The right column: [22:17|WhatsApp] (Eugene, 2026-11-29; it was [27Nov/Signal]). The widest
// labels of the common networks ([30/09/2026|Messenger] 217 px, [30/09/2026|WhatsApp] 211 px,
// [Wednesday|WhatsApp] 208 px) fit the 248 px column less nativeRight's 6 px slack; a longer
// network name ('Google Messages', 'Facebook Messenger') is shortened with '…' so the label never
// wraps onto the next row.
const RIGHT_ROOM = MENU_RIGHT.width - 6;
function chatRight(when: string, network: string): string {
  if (!when && !network) return '';
  const label = (name: string) => `[${[when, name].filter(Boolean).join('|')}]`;
  const chars = Array.from(network);
  let keep = chars.length;
  const name = () => keep === chars.length ? network : `${chars.slice(0, keep).join('').trimEnd()}…`;
  while (keep > 1 && glassWidth(label(name())) > RIGHT_ROOM) keep--;
  return label(name());
}
// now and zone: for tests; otherwise the phone's clock and its zone at this call. An options
// object, so that `.map(chatColumns)` cannot pass an array index as the time (a type error).
export function chatColumns(chat: ChatItem, { now = Date.now(), zone = phoneTimeZone() }: { now?: number; zone?: string } = {}): SessionColumns {
  return { marker: chat.unread ? '/' : '-', title: chatTitle(chat), titleSuffix: withPdfMark(chatUnreadBadge(chat), chat.hasPdf),
    right: chatRight(chatTime(chat.date, now, zone), line(chat.network ?? '')), preserveSuffix: false };
}

export function chatReaderText(conversation: ChatConversation, statuses = new Map<string, VoiceStatus>(),
  translations = new Map<string, ChatTranslation>(), onDemandTarget: Lang | null = null): ChatContent {
  let lineIndex = 0;
  const voiceLines: ChatContent['voiceLines'] = [];
  const messageLines: ChatMessageSpan[] = [];
  const images: string[] = [];
  const pdfs: ChatContent['pdfs'] = [];
  // By address: a later (newer) copy of an address replaces the earlier one and moves to the end, so the values are in
  // line order, each at its newest place.
  const links = new Map<string, ReaderLink>();
  const messages = [...conversation.messages].sort((a, b) => a.date - b.date).map(message => {
    const startLine = lineIndex;
    const who = message.own ? '/' : `> ${line(message.from) || t('chatSender')}:`;
    const voice = message.voice;
    const id = voice?.id;
    const msgId = message.id ?? id ?? '';
    if (id && !voice.transcript) voiceLines.push({ id, line: lineIndex });
    const status = id && statuses.get(id);
    const duration = durationTag(voice?.duration);
    const picture = message.image && message.id ? ` ${images.push(message.id)}` : '';
    const media = message.media ?? (picture ? 'Photo' : '');
    const tag = media ? `[${media}${picture}${duration}${status && !voice?.transcript ? ` · ${t(status)}` : ''}]` : '';
    // PDF attachments on the message's first line (2026-11-30).
    const files = message.id ? message.pdfs ?? [] : [];
    files.forEach((file, i) => pdfs.push({ messageId: message.id!, file: i, name: file.name, line: lineIndex }));
    const fileTags = files.map(file => pdfTag(file.name)).join(' ');
    const translated = translations.get(msgId);
    const original = htmlBreaks(message.text);
    const caption = translated?.textLines ? withEnglishLines(original, translated.textLines)
      : withEnglish(original, translated?.text);
    const transcript = voice?.transcript ? withEnglish(voice.transcript, translated?.voice) : '';
    const lead = `${who} ${[tag, fileTags].filter(Boolean).join(' ')}`;
    // The text's links (2026-12-06): its first line follows the sender and the tags, on the message's first line.
    const first = lineIndex + (lead.match(/\r\n?|\n/g) ?? []).length;
    for (const link of textLinks(original, translated?.textLines)) {
      links.delete(link.url);
      links.set(link.url, { ...link, line: first + link.line });
    }
    const text = `${who} ${[tag, fileTags, caption, transcript].filter(Boolean).join(' ').replace(/\r\n?|\n/g, '\n  ')}`;
    const span = text.split('\n').length;
    lineIndex += span;
    if (msgId) {
      let foreign = false;
      if (onDemandTarget) {
        const textChecked = Boolean(translated && (Object.prototype.hasOwnProperty.call(translated, 'textLines') || Object.prototype.hasOwnProperty.call(translated, 'text')));
        const voiceChecked = Boolean(translated && Object.prototype.hasOwnProperty.call(translated, 'voice'));
        const needsText = !textChecked && isForeignText(original, onDemandTarget);
        const needsVoice = !voiceChecked && isForeignVoice(voice, onDemandTarget);
        foreign = needsText || needsVoice;
      }
      messageLines.push({ id: msgId, startLine, endLine: startLine + span - 1, foreign });
    }
    return text;
  });
  // No blank row between messages (Eugene, 2026-11-27): the '/ ' and '> Sender:' prefixes
  // already mark where each one starts.
  const earlier = messages.slice(0, -1).join('\n');
  return { text: messages.join('\n') || t('chatEmpty'), openingOffset: earlier ? earlier.length + 1 : 0, voiceLines, images, pdfs,
    links: [...links.values()], messageLines };
}

export class ChatReader implements ReaderSource<ChatContent> {
  readonly title: string;
  readonly refreshOnEnd = true;
  private conversation: ChatConversation = { messages: [] };
  private statuses = new Map<string, VoiceStatus>();
  private autoTranslations = new Map<Lang, Map<string, ChatTranslation>>();
  private onDemandTranslations = new Map<Lang, Map<string, ChatTranslation>>();
  private carriedTranscribed = new Set<string>();
  private transcribingProgress: { index: number; total: number } | null = null;
  private translatingCount = 0;
  private notice = '';
  private failure: { text: string; retry?: () => void } | null = null;

  readonly imageWithoutReadout?: boolean;
  private readonly source: ChatApi;

  constructor(readonly chat: ChatItem, private translateTarget: () => Lang | null,
    private onDemandTarget: () => Lang | null,
    private sendTarget: () => boolean, private baseStatus: () => string, readonly hold?: () => void,
    source?: ChatApi) {
    this.title = chatTitle(chat);
    this.source = source ?? api.chat;
    this.imageWithoutReadout = source?.imageWithoutReadout;
  }

  readonly statusText = () => this.activeStatus() || ' ';

  setNotice(text: string) { this.notice = text; this.failure = null; }
  setFailure(text: string, retry?: () => void) { this.failure = { text, retry }; this.notice = ''; }
  clearNotice() { this.notice = ''; this.failure = null; }
  clearOnDemand() { this.onDemandTranslations.clear(); this.carriedTranscribed.clear(); }
  clearCarriedTranscribed() { this.carriedTranscribed.clear(); }
  failureState(): { text: string; retry?: () => void } | null { return this.failure; }
  isWorking(): boolean { return this.transcribingProgress !== null || this.translatingCount > 0; }

  workingStatus(): string {
    if (this.transcribingProgress) {
      const { index, total } = this.transcribingProgress;
      return total > 1 ? t('chatStatusTranscribingOf', index, total) : t('chatStatusTranscribing');
    }
    if (this.translatingCount > 0) return t('chatStatusTranslating');
    return '';
  }

  activeStatus(): string {
    return this.workingStatus() || this.failure?.text || this.notice || this.baseStatus().trim();
  }

  untranscribedIds(newestFirst = false, cap = CHAT_TRANSCRIBE_CAP): string[] {
    const ids = this.content().voiceLines.map(v => v.id);
    return (newestFirst ? [...ids].reverse() : ids).slice(0, cap);
  }

  // Foreign untranslated voice-note IDs just transcribed on this page (Rule 6): follows them even if
  // reflow pushed them onto the next page, until translated or the user turns away.
  carriedForeignIds(): string[] {
    if (!this.carriedTranscribed.size || this.translateTarget() || !this.onDemandTarget()) return [];
    const spans = this.content().messageLines;
    return spans.filter(span => span.foreign && this.carriedTranscribed.has(span.id)).map(span => span.id);
  }

  content() {
    const auto = this.translateTarget();
    const onDemand = auto ? null : this.onDemandTarget();
    const activeMap = auto ? this.autoTranslations.get(auto) : onDemand ? this.onDemandTranslations.get(onDemand) : undefined;
    return chatReaderText(this.conversation, this.statuses, activeMap, onDemand);
  }

  // The chat's PDF attachments (2026-11-30): each adds itself to the Reader through the bridge.
  readonly pdfs = (): ReaderPdf[] => this.content().pdfs.map(file => ({ name: file.name, line: file.line,
    open: () => this.source.pdf(this.chat.id, file.messageId, file.file) }));

  // The chat's https links (2026-12-06), each address once at its newest place; main.ts openLinkFrom adds one to the
  // Reader (POST /api/reader/add).
  readonly links = (): ReaderLink[] => this.content().links;

  // Photo or sticker N of the chat, from Beeper through the bridge or Chesly on the phone.
  readonly image = async (n: number, request?: ImageRequest) => {
    const id = this.content().images[n - 1];
    if (!id) throw new Error('not found');
    return this.source.image(this.chat.id, id, request);
  };

  private preserveCache(source: Map<Lang, Map<string, ChatTranslation>>, previous: Map<string | undefined, ChatConversation['messages'][number]>, incoming: ChatConversation['messages']) {
    const next = new Map<Lang, Map<string, ChatTranslation>>();
    for (const message of incoming) {
      const id = message.id;
      if (!id) continue;
      const before = previous.get(id);
      const voice = message.voice && !message.voice.transcript && before?.voice?.transcript ? before.voice : message.voice;
      for (const [target, cachedMap] of source) {
        const cached = cachedMap.get(id);
        if (!cached) continue;
        let kept = next.get(target);
        if (!kept) { kept = new Map(); next.set(target, kept); }
        const entry: ChatTranslation = { id };
        if (before?.text === message.text) {
          if (Object.prototype.hasOwnProperty.call(cached, 'text')) entry.text = cached.text;
          if (Object.prototype.hasOwnProperty.call(cached, 'textLines')) entry.textLines = cached.textLines;
        }
        if (before?.voice?.transcript === voice?.transcript && Object.prototype.hasOwnProperty.call(cached, 'voice')) {
          entry.voice = cached.voice;
        }
        if (Object.keys(entry).length > 1) kept.set(id, entry);
      }
    }
    return next;
  }

  async load() {
    const incoming = await this.source.messages(this.chat.id);
    const previous = new Map(this.conversation.messages.map(message => [message.id, message]));
    const nextAuto = this.preserveCache(this.autoTranslations, previous, incoming.messages);
    const nextOnDemand = this.preserveCache(this.onDemandTranslations, previous, incoming.messages);
    this.conversation = {
      messages: incoming.messages.map(message => {
        const before = previous.get(message.id);
        const voice = message.voice && !message.voice.transcript && before?.voice?.transcript ? before.voice : message.voice;
        return { ...message, voice: voice && { ...voice } };
      }),
    };
    this.autoTranslations = nextAuto;
    this.onDemandTranslations = nextOnDemand;
    this.carriedTranscribed.clear();
    return this.content();
  }

  async translate(ids?: string[], onStatus?: () => Promise<void> | void, mode: 'auto' | 'onDemand' = 'auto', onRetry?: () => void) {
    const conversation = this.conversation;
    const target = mode === 'auto' ? this.translateTarget() : this.onDemandTarget();
    ids ??= conversation.messages.flatMap(message => message.id ? [message.id] : []);
    if (!target || !ids.length) return false;
    this.failure = null;
    this.translatingCount++;
    await onStatus?.();
    try {
      const { items } = await this.source.translate(this.chat.id, ids, this.sendTarget() ? target : undefined);
      if (this.conversation !== conversation) return false;
      const store = mode === 'auto' ? this.autoTranslations : this.onDemandTranslations;
      let cache = store.get(target);
      if (!cache) { cache = new Map(); store.set(target, cache); }
      const byId = new Map(items.map(item => [item.id, item]));
      for (const item of items) cache.set(item.id, { ...cache.get(item.id), ...item });
      if (mode === 'onDemand') {
        const messagesById = new Map(conversation.messages.map(m => [m.id ?? m.voice?.id ?? '', m]));
        for (const id of ids) {
          this.carriedTranscribed.delete(id);
          const msg = messagesById.get(id);
          const existing = { id, ...cache.get(id), ...byId.get(id) };
          if (msg?.text && !Object.prototype.hasOwnProperty.call(existing, 'textLines') && !Object.prototype.hasOwnProperty.call(existing, 'text')) {
            existing.textLines = null;
          }
          if (msg?.voice?.transcript && !Object.prototype.hasOwnProperty.call(existing, 'voice')) {
            existing.voice = null;
          }
          cache.set(id, existing);
        }
      }
      return mode === 'auto' ? this.translateTarget() === target : (!this.translateTarget() && this.onDemandTarget() === target);
    } catch (error) {
      const stillMatches = mode === 'auto'
        ? this.translateTarget() === target
        : (!this.translateTarget() && this.onDemandTarget() === target);
      if (this.conversation === conversation && stillMatches) {
        this.failure = { text: t('chatTranslateFailed', chatErrorReason(error)), retry: onRetry };
      }
      return false;
    } finally {
      this.translatingCount--;
      await onStatus?.();
    }
  }

  async transcribe(ids: string[], repaint: () => Promise<void>, onStatus?: () => Promise<void> | void, onRetry?: (failedIds: string[]) => void) {
    const pending = ids.filter(id => this.statuses.get(id) !== 'chatTranscribing');
    if (!pending.length) return;
    this.notice = '';
    this.failure = null;
    pending.forEach(id => this.statuses.set(id, 'chatTranscribing'));
    const completed: string[] = [];
    const failed: string[] = [];
    let transcribeError = '';
    try {
      for (let i = 0; i < pending.length; i++) {
        const id = pending[i];
        this.transcribingProgress = { index: i + 1, total: pending.length };
        await repaint();
        try {
          const { text, language } = await this.source.transcribe(this.chat.id, id);
          if (!text) throw new Error('Missing transcript');
          const voice = this.conversation.messages.find(message => message.voice?.id === id)?.voice;
          if (voice) Object.assign(voice, { transcript: text, language });
          this.statuses.delete(id);
          completed.push(id);
        } catch (error) {
          this.statuses.set(id, 'chatNotTranscribed');
          failed.push(id);
          transcribeError = t('chatTranscribeFailed', chatErrorReason(error));
          this.failure = { text: transcribeError, retry: () => onRetry?.([...failed]) };
        }
        await repaint();
      }
    } finally {
      this.transcribingProgress = null;
    }
    if (completed.length && this.translateTarget()) {
      const translated = await this.translate(completed, onStatus, 'auto', () => {
        void this.translate(completed, onStatus, 'auto').then(ok => { if (ok) return repaint(); });
      });
      if (translated) {
        if (failed.length && !this.failure) this.failure = { text: transcribeError, retry: () => onRetry?.(failed) };
        await repaint();
      } else {
        if (failed.length && !this.failure) this.failure = { text: transcribeError, retry: () => onRetry?.(failed) };
        await onStatus?.();
      }
    } else {
      if (completed.length && !this.translateTarget() && this.onDemandTarget()) {
        for (const id of completed) this.carriedTranscribed.add(id);
      }
      if (failed.length) this.failure = { text: transcribeError, retry: () => onRetry?.(failed) };
      await repaint();
    }
  }
}

export class Chat {
  private selected: Set<string> | null = null;
  // The saved order (app/src/sort.ts, 'chat-sort'), and whether this bridge sorts (capabilities.chatSort).
  // A bridge that does not keeps the saved choice: the list is newest first and the option is hidden
  // until a bridge that sorts is connected again.
  private sortChoice: ChatSort;
  private sorting = false;
  private readonly getSource: () => ChatApi;
  constructor(stored: string, private save: (value: string) => void = () => {}, storedSort?: string, getSource?: () => ChatApi) {
    try {
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.every(name => typeof name === 'string')) this.selected = new Set(parsed);
    } catch { /* Default to all networks. */ }
    this.sortChoice = parseChatSort(storedSort);
    this.getSource = getSource ?? (() => api.chat);
  }

  // The order the lists use: the saved choice where the bridge offers it, else newest first.
  sort(): ChatSort { return this.sorting ? this.sortChoice : 'recent'; }
  sortOffered() { return this.sorting; }
  // capabilities.chatSort (true: this bridge takes ?sort=unread). Returns whether the order changed.
  setSortOffered(offered: boolean) {
    const before = this.sort();
    this.sorting = offered;
    return this.sort() !== before;
  }
  // A click on the pickers' sort row (the next choice), or the phone's choice; the value to save.
  setSort(sort?: ChatSort) {
    this.sortChoice = sort ?? nextSort(CHAT_SORTS, this.sortChoice);
    return this.sortChoice;
  }

  async networks() {
    const networks = await this.getSource().networks();
    // The bridge can return an empty catalog during its cold wait.
    if (networks.length) {
      const valid = pruneFilter(this.selected, networks);
      if (valid !== this.selected) {
        this.selected = valid;
        this.save(JSON.stringify(valid && [...valid]));
      }
    }
    return networks;
  }
  isSelected(name: string) { return this.selected?.has(name) ?? true; }
  // Every network is turned off (a saved '[]'): the list is empty and there is nothing to search.
  isNone() { return this.selected?.size === 0; }
  isAll() { return this.selected === null; }

  // name null = the 'All networks' row. Clicked while all are on it turns every network off (an empty
  // Set, saved as '[]'); clicked with none or some on it turns every network on (Eugene, 2026-11-30:
  // "when all networks is on, clicking on all networks should turn everything off").
  toggle(name: string | null, networks: string[]) {
    if (name === null) this.selected = this.selected === null ? new Set() : null;
    else {
      const chosen = this.selected ?? new Set(networks);
      if (!chosen.delete(name)) chosen.add(name);
      this.selected = networks.every(network => chosen.has(network)) ? null : chosen;
    }
    return JSON.stringify(this.selected === null ? null : [...this.selected]);
  }

  async list(page: number, size?: number, freshHud = false) {
    const networks = this.selected?.size ? await this.networks().catch(() => null) : null;
    const picks = this.selected && networks?.length !== 0 ? [...this.selected].sort() : [];
    const result: ChatPage = this.selected?.size === 0 ? { items: [], hasMore: false, unread: 0, total: 0, totalExact: true, size } : await this.getSource().list(picks, page, size, this.sort(), freshHud);
    const filterColumn = picks.length
      ? mailFilterColumn(picks.map(line))
      : `[${t(this.selected?.size === 0 ? 'mailNoLabels' : 'chatAllNetworks')}]`;
    return { ...withSelfTitles(result), filterColumn };
  }

  // Content search (2026-12-02; bridge/search.mjs): the chats whose messages match, in the networks this
  // list shows (none chosen: nothing to search). Each row is a list row plus its snippet.
  async search(query: string, page: number, size: number) {
    const picks = this.selected ? [...this.selected].sort() : [];
    if (this.selected?.size === 0) return { items: [], hasMore: false, total: 0 } as SearchPage<ChatItem>;
    const searchFn = this.getSource().search ?? api.search.chat;
    return withSelfTitles(await searchFn(picks, query, page, size));
  }
}
