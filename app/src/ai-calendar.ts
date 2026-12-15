// Google Calendar in AI Chat (Eugene, 2026-12-02: "for ai chat, can you give that module access to the users
// logged in calendars?"; his choices: "read and add events. phone app gets a section to filter calenders").
// docs/calendar.md has the set-up, the scopes and what goes where.
//
// Pure helpers for the glasses and the phone (no screen code here; main.ts draws the glasses pages, phone.ts the
// cards):
// - the line under an answer that proposed an event, and why a proposal was refused;
// - the review page's text: what is added where, in the phone's time zone (the user's), the event's own zone
//   named when it differs;
// - the error words for the calendar routes.
// Active calendar context is shown once in the glasses status bar (ai-chat.ts aiContextSources / aiContextLabel),
// never prefixed onto every user message.
import { intlLocale, t, type Key } from './i18n';
import type { AiEvent } from './api';

// Bracketed calendar label helper (retained for compatibility; transcript messages no longer carry it).
export const calendarMark = () => `[${t('aiCalendarMark')}]`;

// The phone's IANA zone (the WebView's): the user's time zone for display.
export const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const pad = (n: number) => String(n).padStart(2, '0');
// An all-day event's dates are day names, not instants: format them at noon UTC as UTC so no zone moves them.
const dayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12);
};
function dateText(ms: number, zone: string, withYear: boolean) {
  return new Intl.DateTimeFormat(intlLocale(), { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short',
    ...(withYear && { year: 'numeric' }) }).format(ms);
}
function timeText(ms: number, zone: string) {
  return new Intl.DateTimeFormat(intlLocale(), { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
}
const sameDay = (a: number, b: number, zone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(a) ===
  new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(b);

// When an event happens, in `zone` (the phone's by default): { date, time }.
// Timed, one day: 'Thu, 3 Dec 2026' / '15:00–16:00'. Timed, past midnight: 'Fri, 4 Dec 2026' / '22:00 – Sat, 5 Dec 01:00'.
// All-day: 'Thu, 10 Dec 2026' (– 'Sat, 12 Dec 2026') / 'All day'.
export function eventWhen(event: Pick<AiEvent, 'allDay' | 'start' | 'end' | 'startAt' | 'endAt'>, zone = phoneZone()) {
  if (event.allDay) {
    const first = dateText(dayOf(event.start), 'UTC', true);
    const date = event.end && event.end !== event.start ? `${first} – ${dateText(dayOf(event.end), 'UTC', true)}` : first;
    return { date, time: t('aiEventAllDay') };
  }
  const date = dateText(event.startAt, zone, true);
  // A timed event that ends at midnight still reads as one day (22:00–00:00).
  const ends = event.endAt - 1;
  const time = sameDay(event.startAt, ends, zone)
    ? `${timeText(event.startAt, zone)}–${timeText(event.endAt, zone)}`
    : `${timeText(event.startAt, zone)} – ${dateText(event.endAt, zone, false)} ${timeText(event.endAt, zone)}`;
  return { date, time };
}

// The event's own zone, when it differs from the phone's: 'Europe/Zurich: 08:00–09:00'. Empty otherwise.
export function eventOwnZone(event: Pick<AiEvent, 'allDay' | 'timeZone' | 'start' | 'end'>, zone = phoneZone()) {
  if (event.allDay || !event.timeZone || event.timeZone === zone) return '';
  const hm = (wall: string) => wall.slice(11, 16);
  return t('aiEventOwnZone', event.timeZone, `${hm(event.start)}–${hm(event.end)}`);
}

// The glasses review page: head, title, date, time, the event's own zone when it differs, the calendar, location
// and notes (the phone card shows every field whole). The native page shows 900 bytes (main.ts voiceBodyText) and a
// failure's reason goes above the event, so the lines stay within REVIEW_BYTES: the notes are shortened first, then
// the location, then the title; date, time and calendar are never cut.
export const REVIEW_BYTES = 760;
const utf8 = (text: string) => new TextEncoder().encode(text).length;
// The start of `text` within `bytes` UTF-8 bytes, '…' included; '' when not even one character fits.
function shorten(text: string, bytes: number) {
  if (utf8(text) <= bytes) return text;
  const chars = Array.from(text);
  let size = utf8('…'), at = 0;
  while (at < chars.length && size + utf8(chars[at]) <= bytes) size += utf8(chars[at++]);
  return at ? chars.slice(0, at).join('').trimEnd() + '…' : '';
}
export function eventReviewLines(event: AiEvent, zone = phoneZone(), budget = REVIEW_BYTES) {
  const { date, time } = eventWhen(event, zone);
  const own = eventOwnZone(event, zone);
  const fixed = [t('aiEventReviewHead'), '', date, time, ...(own ? [own] : []),
    t('aiEventCalendar', event.accountShort ? `${event.calendarName} (${event.accountShort})` : event.calendarName)];
  let title = event.title.replace(/\s+/g, ' ').trim();
  let location = (event.location ?? '').replace(/\s+/g, ' ').trim();
  let notes = (event.notes ?? '').replace(/\s+/g, ' ').trim();
  const lines = () => [fixed[0], fixed[1], title, ...fixed.slice(2),
    ...(location ? [t('aiEventLocation', location)] : []), ...(notes ? [t('aiEventNotes', notes)] : [])];
  const over = () => utf8(lines().join('\n')) - budget;
  // Each field gives up what is over, down to nothing for notes and location, and to one character for the title.
  if (over() > 0 && notes) notes = shorten(notes, Math.max(0, utf8(notes) - over()));
  if (over() > 0 && location) location = shorten(location, Math.max(0, utf8(location) - over()));
  if (over() > 0) title = shorten(title, Math.max(utf8('…') + 4, utf8(title) - over())) || title.slice(0, 1) + '…';
  return lines();
}

const STATUS: Record<AiEvent['status'], Key> = { proposed: 'aiEventToReview', added: 'aiEventAdded', cancelled: 'aiEventCancelledShort' };
// The line under an answer that proposed an event: '[Event] Dentist · Thu, 3 Dec 2026 15:00–16:00 · Work: to review'.
export function eventTranscriptLine(event: AiEvent, zone = phoneZone()) {
  const { date, time } = eventWhen(event, zone);
  const when = event.allDay ? `${date} (${time})` : `${date} ${time}`;
  return t('aiEventLine', event.title, when, event.calendarName, t(STATUS[event.status] ?? 'aiEventToReview'));
}

// Why the bridge refused a proposed event (bridge/calendar.mjs checkEvent).
const REFUSED: Record<string, Key> = {
  'bad date': 'aiEventBadDate', 'date out of range': 'aiEventBadDate', 'end before start': 'aiEventEndBeforeStart',
  'event too long': 'aiEventTooLong', 'unknown calendar': 'aiEventUnknownCalendar', 'calendar read-only': 'aiEventReadOnly',
  'more than one event': 'aiEventMoreThanOne', 'bad event': 'aiEventIncomplete', 'no title': 'aiEventIncomplete',
};
export const eventRefusedLine = (code: string) => t('aiEventRefused', t(REFUSED[code] ?? 'aiEventIncomplete'));

// The words for a calendar route's error (add, cancel, the Calendar switch, Settings).
const ERRORS: Record<string, Key> = {
  'calendar not connected': 'aiCalendarNotConnected', 'calendar sign-in expired': 'aiCalendarSignIn',
  'calendar api off': 'aiCalendarApiOff', 'calendar unavailable': 'aiCalendarUnavailable', 'calendar busy': 'aiCalendarBusy',
  'calendar refused': 'aiCalendarRefused', 'calendar read-only': 'aiEventReadOnly', 'unknown calendar': 'aiEventUnknownCalendar',
  'already added': 'aiEventAlreadyAdded', 'event cancelled': 'aiEventCancelled', adding: 'aiEventAdding',
  'phone ai calendar offline': 'aiPhoneCalendarOff',
};
export const calendarErrorKey = (code: string): Key | undefined => ERRORS[code];
export const calendarError = (code: string) => t(ERRORS[code] ?? (/^Delivery uncertain/.test(code) ? 'aiCalendarUncertain' : 'aiCalendarUnavailable'));

// The event to review in a chat: the newest answer's proposal while it waits for the user. An older proposal
// stays reviewable from the long-press menu until it is added or cancelled.
export function pendingEvent(history: { role: string; event?: AiEvent }[]): AiEvent | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const event = history[i].event;
    if (event?.status === 'proposed') return event;
  }
  return null;
}

// A time zone's offset label for the phone's Settings note ('UTC+08:00').
export function offsetLabel(zone: string, at = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  const minutes = Math.round((wall - Math.floor(at / 60_000) * 60_000) / 60_000);
  const abs = Math.abs(minutes);
  return `UTC${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
