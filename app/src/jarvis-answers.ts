// wake-word personal answers (Eugene, 2026-12-18: "Yes add" four answers, with NO AI and NO tokens): usage, catch me
// up, email from <name>, latest from <name>. Fixed phrases, data lookups and fixed-wording answers only; nothing here
// generates text or calls a model (docs/voice-commands.md, "Personal answers").
//
// This module is pure (no glasses, no bridge): the grammar, the name matching and the answer rows. main.ts reads the
// data (the usage dials' /api/usage, the Messaging and Email modules, the email search) and shows the rows on a
// Jarvis answer page (showJarvisAnswer), where a row opens its chat or email.
//
// The grammar is prescriptive, like WAKE_COMMANDS: a short fixed phrase plus, for two answers, a name. The key words
// are repaired for Whisper's mishearings first (voice-funnel.ts ANSWER_MISHEARINGS), never the name. Names go through
// the Messaging search's matcher (chat-search.ts: phonetic key + edit distance, spelled-out letters).
import type { ChatItem, ChatMessage, MailThread, Usage, UsageLimit } from './api';
import { CLOSE_MARGIN, MAX_CHOICES, nameScore, nameWords, parseSpelled, WORD_MIN } from './chat-search';
import { t } from './i18n';
import { wrapStart, keepStart, type Measure } from './jarvis-display';
import { assistantLabel } from './assistant-name';
import { usageProviders, usageSections } from './usage-reset';
import { repairAnswerWords } from './voice-funnel';
import { wakePhrase } from './wake-word';

export type JarvisAnswer =
  // providers: the named ones ('claude', 'codex', ...), empty for every provider the usage dials show. left: the
  // question asked what is left ("how much usage left"), so percentages read as left rather than used.
  | { kind: 'usage'; providers: string[]; left: boolean }
  | { kind: 'catchUp' }
  // name: the spoken name, or the spelled letters when spelled is true ("eiden spelled E I D E N").
  | { kind: 'mailFrom'; name: string; spelled: boolean }
  | { kind: 'latestFrom'; name: string; spelled: boolean };
export type JarvisAnswerKind = JarvisAnswer['kind'];

// The phrases the '?' voice page and the phone card show (English, as every Jarvis phrase: the matcher reads English).
// Each one must match its own kind (tests/jarvis-answers.test.mjs).
export const JARVIS_ANSWER_ORDER: readonly JarvisAnswerKind[] = ['usage', 'catchUp', 'mailFrom', 'latestFrom'];
export const JARVIS_ANSWER_PHRASES: Record<JarvisAnswerKind, string> = {
  usage: 'Cursor usage · my usage',
  catchUp: 'catch me up',
  mailFrom: 'email from <name>',
  latestFrom: 'latest from <name>',
};

const PROVIDERS = ['claude', 'codex', 'cursor', 'antigravity', 'gemini'] as const;
const PROVIDER = `(?:${PROVIDERS.join('|')})`;

// Words that may come before the key words of an answer: "show me", "what's", "any", "my", "the".
const LEAD = new Set(['show', 'me', 'tell', 'give', 'get', 'read', 'open', 'check', 'find', 'any', 'my', 'the', 'what', 's',
  'whats', 'is', 'are', 'there', 'do', 'i', 'have', 'got', 'please', 'can', 'you', 'a', 'an', 'all', 'new', 'unread',
  'recent', 'latest', 'last', 'newest', 'most']);
const MAIL_WORDS = new Set(['email', 'emails', 'mail', 'mails']);
const LATEST_CORE = /^(?:latest|last|newest|most recent)(?: (?:message|messages|chat|text|texts|news|word))?$/;

// The usage questions. Group 1 and 2: providers named before "usage"; group 3: after it ("... left on codex").
const USAGE_PATTERNS = [
  new RegExp(`^(?:(?:what s|whats|what is|show me|show|check|tell me|give me|get|how is|how s|hows)\\s)?(?:my\\s|the\\s)?`
    + `(?:(${PROVIDER})(?: and (${PROVIDER}))?\\s)?(?:usage|usage limits|limits|rate limits)`
    + `(?:\\s(?:left|remaining|status|now|today|limits|limit))?(?: (?:for|on) (${PROVIDER}))?$`),
  new RegExp(`^how much (?:(${PROVIDER})(?: and (${PROVIDER}))? )?(?:usage )?(?:do i have |have i got |have i |is |s |do i have )?`
    + `(?:left|remaining)(?: (?:on|for) (${PROVIDER}))?$`),
];
const CATCH_UP = /^(?:(?:please|can you|could you)\s)*(?:catch me up|catch up|give me a catch up|what did i miss)(?:\s(?:on\s)?(?:everything|things|messages|my messages|chats|email|mail|all|it all))?$/;
const WHAT_DID_SAY = /^what did (.+?) (?:last )?say$/;

// The spoken name with its words capitalised, for the answer heading when nothing matched ("No chat matches Sam Lee").
export function displayName(name: string): string {
  return name.trim().split(/\s+/).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function nameAnswer(kind: 'mailFrom' | 'latestFrom', words: string[]): JarvisAnswer | undefined {
  const text = words.join(' ').replace(/^(?:the|my)\s+/, '').trim();
  if (!text) return;
  // "eiden spelled E I D E N", "E I D E N", "veronika with a K": the letters, as in the Messaging search.
  const spelled = parseSpelled(text);
  return spelled ? { kind, name: spelled.text, spelled: true } : { kind, name: text, spelled: false };
}

// The personal answer a transcript asks for, or undefined. Runs after the navigation grammar missed.
export function matchJarvisAnswer(text: string): JarvisAnswer | undefined {
  const phrase = wakePhrase(text).replace(/^open /, '');
  if (!phrase) return;
  const words = phrase.split(' ');
  if (words.length > 16) return;
  // A name answer: the key words, "from", then the name. Only the key words are repaired.
  const from = words.findIndex(word => repairAnswerWords(word) === 'from');
  if (from > 0 && from < words.length - 1) {
    const lead = repairAnswerWords(words.slice(0, from).join(' ')).split(' ');
    const name = words.slice(from + 1);
    const last = lead.at(-1)!;
    const leading = lead.slice(0, -1);
    if (MAIL_WORDS.has(last) && leading.every(word => LEAD.has(word))) return nameAnswer('mailFrom', name);
    // "latest from", "the latest message from", "what's the last text from".
    for (let start = 0; start < lead.length; start++) {
      if (LATEST_CORE.test(lead.slice(start).join(' ')) && lead.slice(0, start).every(word => LEAD.has(word))) return nameAnswer('latestFrom', name);
    }
  }
  const said = WHAT_DID_SAY.exec(phrase);
  if (said) return nameAnswer('latestFrom', said[1].split(' '));
  const repaired = repairAnswerWords(phrase);
  if (CATCH_UP.test(repaired)) return { kind: 'catchUp' };
  for (const pattern of USAGE_PATTERNS) {
    const match = pattern.exec(repaired);
    if (!match) continue;
    const providers = [...new Set(match.slice(1).filter(Boolean))];
    return { kind: 'usage', providers, left: /\b(?:left|remaining)\b/.test(repaired) };
  }
  return undefined;
}

// ---- Answer rows ----

// What a tap on a row opens. run: a step of the answer itself (a numbered choice picks a name).
export type AnswerOpen = { chat: ChatItem } | { mail: MailThread } | { usage: true } | { run: () => unknown };
// One logical row: wrapped onto as many screen rows as it needs (at most maxLines, the last one ending in an ellipsis).
// marker: the list's gutter mark ('/' unread), on the row's first line.
export type AnswerRow = { text: string; heading?: boolean; open?: AnswerOpen; maxLines?: number; right?: string; marker?: string };
export type AnswerView = { title: string; rows: AnswerRow[] };
// One screen row of the answer page.
export type AnswerLine = { text: string; heading: boolean; open?: AnswerOpen; right: string; marker?: string };

const oneLine = (text: string | undefined) => (text ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();

// The rows wrapped to the page's width in its font. A row's right label (a time) sits on its first line and narrows it.
export function layoutAnswer(view: AnswerView, maxPx: number, measure: Measure, gap = 0): AnswerLine[] {
  const out: AnswerLine[] = [];
  for (const row of view.rows) {
    const text = oneLine(row.text);
    const right = oneLine(row.right);
    if (row.heading) {
      // A heading wraps only when it asks to (the Ask AI prompt); otherwise it is one line, cut with an ellipsis.
      const lines = (row.maxLines ?? 1) > 1 ? wrapStart(text, maxPx, measure, row.maxLines!) : [keepStart(text, maxPx, measure)];
      for (const line of lines) out.push({ text: line, heading: true, right: '' });
      continue;
    }
    const max = Math.max(1, row.maxLines ?? 1);
    const firstPx = right ? Math.max(1, maxPx - measure(right) - gap) : maxPx;
    // wrapStart puts an ellipsis only on its last line, so with two lines asked the first one is whole words (or the
    // first chunk of a word too wide for a line) and the text continues after it.
    const first = wrapStart(text, firstPx, measure, max > 1 ? 2 : 1)[0] ?? '';
    const lines = [first];
    const rest = max > 1 && text.startsWith(first) ? text.slice(first.length).trim() : '';
    if (rest) lines.push(...wrapStart(rest, maxPx, measure, max - 1));
    lines.forEach((line, i) => out.push({ text: line, heading: false, open: row.open, right: i === 0 ? right : '', ...(i === 0 && row.marker && { marker: row.marker }) }));
  }
  return out;
}

// Screen pages of `perPage` rows. A heading is never the last row of a page when its rows follow on the next.
export function answerPages(lines: readonly AnswerLine[], perPage: number): AnswerLine[][] {
  const pages: AnswerLine[][] = [];
  let page: AnswerLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (page.length === perPage || page.length === perPage - 1 && lines[i].heading && i + 1 < lines.length) {
      pages.push(page);
      page = [];
    }
    page.push(lines[i]);
  }
  if (page.length || !pages.length) pages.push(page);
  return pages;
}

// ---- Usage ----

export const providerLabel = (id: string) => ({ claude: 'Claude', codex: 'Codex', cursor: 'Cursor', antigravity: 'Antigravity' } as Record<string, string>)[id]
  ?? (id ? id.charAt(0).toUpperCase() + id.slice(1) : id);

// One row per usage window ('5h 12% used · resets 3:00 PM'), under a heading per provider. reset: the reset time in the
// Usage page's chosen form (usage-reset.ts formatReset). saved: when the data is an earlier read (no PC now).
export function usageAnswer(answer: Extract<JarvisAnswer, { kind: 'usage' }>, usage: Usage | undefined,
  reset: (limit: UsageLimit) => string, saved?: string): AnswerView {
  const title = t('jarvisUsageTitle');
  if (!usage) return { title, rows: [{ text: t('jarvisUsageNeedsPc') }] };
  const all = new Map(usageProviders(usage).map(([name, value]) => [value.provider || name, value]));
  const named = answer.providers.length > 0;
  // Asking for Gemini means Gemini's pools only. Asking for Antigravity includes the third-party pool.
  const ids = named ? answer.providers.filter(id => id !== 'gemini' || !answer.providers.includes('antigravity')) : [...all.keys()];
  const rows: AnswerRow[] = [];
  if (saved) rows.push({ text: t('jarvisUsageSaved', saved), heading: true });
  for (const id of ids) {
    const value = all.get(id === 'gemini' ? 'antigravity' : id);
    const label = providerLabel(id);
    if (value?.status !== 'ok') {
      if (named) rows.push({ text: t('jarvisUsageUnavailable', label) });
      continue;
    }
    const sections = usageSections(value, 'glasses').filter(section => section.rows.length && (id !== 'gemini' || section.group !== 'claudeGpt'));
    if (!sections.length) {
      if (named) rows.push({ text: t('jarvisUsageUnavailable', label) });
      continue;
    }
    rows.push({ text: label, heading: true });
    for (const section of sections) {
      for (const { label: windowLabel, limit } of section.rows) {
        const left = answer.left || limit.remainingPercent !== undefined;
        const raw = left ? limit.remainingPercent ?? 100 - limit.usedPercent : limit.usedPercent;
        const precision = id === 'cursor' || limit.remainingPercent !== undefined ? 10 : 1;
        const amount = Math.round(Math.max(0, Math.min(100, raw)) * precision) / precision;
        const percent = t(left ? 'jarvisUsageLeft' : 'jarvisUsageUsed', amount);
        const when = reset(limit);
        const head = [id === 'gemini' && section.group === 'gemini' ? '' : section.label, windowLabel].filter(Boolean).join(' ');
        rows.push({ text: `${head} ${percent}${when ? ` · ${t('jarvisUsageResets', when)}` : ''}`, maxLines: 2, open: { usage: true } });
      }
    }
  }
  if (rows.length === Number(!!saved)) rows.push({ text: t('jarvisUsageNoWindows') });
  return { title, rows };
}

// ---- Catch me up ----

// A source's part of the answer: its unread count and newest items, 'off' when the module is not set up (no PC and no
// Chesly), 'failed' when the read failed.
export type CatchUpChats = { unread: number; items: { chat: ChatItem; preview: string; time: string }[] } | 'off' | 'failed';
export type CatchUpMail = { unread: number; items: { thread: MailThread; time: string }[] } | 'off' | 'failed';
export const CATCH_UP_ITEMS = 3;

export function catchUpAnswer(chats: CatchUpChats, mail: CatchUpMail): AnswerView {
  const rows: AnswerRow[] = [];
  if (chats === 'off') rows.push({ text: t('jarvisChatsOff'), heading: true });
  else if (chats === 'failed') rows.push({ text: t('jarvisChatsFailed'), heading: true });
  else {
    rows.push({ text: chats.unread ? t('jarvisChatsUnread', chats.unread) : t('jarvisNoUnreadChats'), heading: true });
    for (const { chat, preview, time } of chats.items.slice(0, CATCH_UP_ITEMS)) {
      const title = oneLine(chat.title) || t('chatSender');
      rows.push({ text: preview ? `${title}: ${oneLine(preview)}` : title, right: time, marker: '/', open: { chat } });
    }
  }
  if (mail === 'off') rows.push({ text: t('jarvisMailOff'), heading: true });
  else if (mail === 'failed') rows.push({ text: t('jarvisMailFailed'), heading: true });
  else {
    rows.push({ text: mail.unread ? t('jarvisMailUnread', mail.unread) : t('jarvisNoUnreadMail'), heading: true });
    for (const { thread, time } of mail.items.slice(0, CATCH_UP_ITEMS)) {
      rows.push({ text: `${senderName(thread.from) || t('chatSender')}: ${oneLine(thread.subject) || '-'}`, right: time, marker: '/', open: { mail: thread } });
    }
  }
  return { title: t('jarvisCatchUpTitle'), rows };
}

// ---- Names ----

// A sender as a person reads it: "Sam Lee <sam@example.org>" -> "Sam Lee"; a bare address -> its local part.
export function senderName(from: string): string {
  const text = oneLine(from);
  const named = /^"?([^"<]*?)"?\s*<[^>]*>$/.exec(text);
  if (named && named[1].trim()) return named[1].trim();
  const address = /^<?([^@\s<>]+)@[^>\s]+>?$/.exec(text);
  return address ? address[1] : text;
}

// The address in a sender, lower case, or '' (two senders with one name and different addresses stay apart).
const senderAddress = (from: string) => /<([^>]+)>/.exec(from)?.[1]?.toLowerCase() ?? (/^[^@\s]+@[^\s]+$/.test(from.trim()) ? from.trim().toLowerCase() : '');

// Spelled letters: every spelled word is the start of a name word, in order (chat-search.ts filterSpelled's rule).
function spelledMatches(spelled: string, name: string): boolean {
  const wanted = nameWords(spelled);
  const words = nameWords(name);
  let from = 0;
  for (const word of wanted) {
    const at = words.findIndex((candidate, i) => i >= from && candidate.startsWith(word));
    if (at < 0) return false;
    from = at + 1;
  }
  return wanted.length > 0;
}

export type NameOutcome<T> = { kind: 'none' } | { kind: 'one'; item: T } | { kind: 'choose'; choices: T[]; extra: number };

// The items a spoken (or spelled) name means: one clear match, several close ones (at most MAX_CHOICES, the rest
// counted), or none. Same scores and margin as the Messaging search (chat-search.ts decideSearch), names only.
export function matchName<T>(name: string, spelled: boolean, items: readonly T[], label: (item: T) => string): NameOutcome<T> {
  if (spelled) {
    const hits = items.filter(item => spelledMatches(name, label(item)));
    if (!hits.length) return { kind: 'none' };
    return hits.length === 1 ? { kind: 'one', item: hits[0] } : { kind: 'choose', choices: hits.slice(0, MAX_CHOICES), extra: Math.max(0, hits.length - MAX_CHOICES) };
  }
  const scored = items.map(item => ({ item, score: nameScore(name, label(item)) })).filter(match => match.score >= WORD_MIN)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return { kind: 'none' };
  const close = scored.filter(match => scored[0].score - match.score <= CLOSE_MARGIN);
  if (close.length === 1) return { kind: 'one', item: close[0].item };
  return { kind: 'choose', choices: close.slice(0, MAX_CHOICES).map(match => match.item), extra: Math.max(0, close.length - MAX_CHOICES) };
}

// Distinct senders of a set of threads, newest first: one per address (or per name when there is no address).
export type Sender = { name: string; key: string; threads: MailThread[] };
export function sendersOf(threads: readonly MailThread[]): Sender[] {
  const byKey = new Map<string, Sender>();
  for (const thread of [...threads].sort((a, b) => b.date - a.date)) {
    const name = senderName(thread.from);
    if (!name) continue;
    const key = senderAddress(thread.from) || name.toLowerCase();
    const sender = byKey.get(key);
    if (sender) { if (!sender.threads.some(item => item.account === thread.account && item.id === thread.id)) sender.threads.push(thread); }
    else byKey.set(key, { name, key, threads: [thread] });
  }
  return [...byKey.values()];
}

// The numbered choice rows of a name answer: "1. Veronika Kern", a tap (or the number) runs pick(i).
export function choiceAnswer<T>(title: string, choices: readonly T[], extra: number, label: (item: T) => string,
  pick: (item: T) => unknown): AnswerView {
  const rows: AnswerRow[] = [{ text: t('jarvisWhich'), heading: true },
    ...choices.map((item, i) => ({ text: `${i + 1}. ${oneLine(label(item))}`, open: { run: () => pick(item) } }))];
  if (extra) rows.push({ text: t('jarvisMoreNames', extra), heading: true });
  return { title, rows };
}

// ---- Email from <name> ----

export const MAIL_FROM_ITEMS = 3;
export function mailFromAnswer(sender: string, threads: readonly { thread: MailThread; time: string }[]): AnswerView {
  const title = t('jarvisMailFromTitle', sender);
  if (!threads.length) return { title, rows: [{ text: t('jarvisNoMailFrom', sender) }] };
  return { title, rows: threads.slice(0, MAIL_FROM_ITEMS).map(({ thread, time }) => ({
    text: oneLine(thread.subject) || '-', ...(thread.unread && { marker: '/' }), right: time, maxLines: 2, open: { mail: thread } })) };
}

// ---- Latest from <name> ----

// The newest message of the chat: who and when on the first row, then the text (as many rows as the page holds).
export const LATEST_LINES = 12;
export function latestAnswer(chat: ChatItem, messages: readonly ChatMessage[], time: (date: number) => string): AnswerView {
  const title = t('jarvisLatestTitle', oneLine(chat.title) || t('chatSender'));
  const message = [...messages].filter(item => Number.isFinite(item.date)).sort((a, b) => a.date - b.date).at(-1) ?? messages.at(-1);
  if (!message) return { title, rows: [{ text: t('jarvisNoMessages'), open: { chat } }] };
  const who = message.own ? t('jarvisYou') : oneLine(message.from) || oneLine(chat.title) || t('chatSender');
  const text = oneLine(message.text) || oneLine(message.voice?.transcript) || (message.media ? `[${message.media.toLowerCase()}]` : '')
    || (message.image ? '[photo]' : '');
  return { title, rows: [
    { text: who, right: time(message.date), open: { chat }, heading: false },
    { text: text || '-', maxLines: LATEST_LINES, open: { chat } },
  ] };
}

// The page heading: 'JARVIS · <title>' fitted to the head's width.
export function answerHead(title: string, maxPx: number, measure: Measure): string {
  return keepStart(`${assistantLabel()} · ${oneLine(title)}`, maxPx, measure);
}
