// Google Calendar for AI Chat (Eugene, 2026-12-02: "for ai chat, can you give that module access to the users
// logged in calendars?"; his choices when asked: "read and add events. phone app gets a section to filter
// calenders", Google calendars of the Gmail accounts the bridge already has, after a one-time consent on the PC).
//
// What this module does, and nothing more:
// - reads the calendar list and the events of the calendars the user switched on (phone Settings > Calendars),
//   for one window around today, as text an AI Chat turn can carry (only a chat whose Calendar switch is on);
// - checks one event the AI proposed (title, start, end or all-day, calendar, location, notes);
// - adds that event once, after the user's click on the glasses or tap on the phone.
// It never changes or deletes an existing event, and it never calls Google for an account without a calendar
// token. The Google requests are an allowlist (permitted() below): three paths, the insert body built here.
//
// Consent: `npm run calendar:connect -- --account <id>` (scripts/calendar-auth.mjs) writes
// .local/calendar/<id>.json. The Gmail token (.local/mail/<id>.json) is never read or written here, so Email
// works the same with or without calendar access. Google's installed-app flow has no incremental
// authorization (developers.google.com/identity/protocols/oauth2/native-app), so the calendar grant is its own
// token rather than a wider copy of the mail token.
//
// Scopes (developers.google.com/workspace/calendar/api/auth, checked 2026-12-02):
// - calendar.calendarlist.readonly 'See the list of Google calendars you're subscribed to': calendarList.list.
// - calendar.events.readonly 'View events on all your calendars': events.list on every calendar, own or shared.
// - calendar.events.owned 'See, create, change, and delete events on Google calendars you own': events.insert on
//   the user's own calendars. Narrower than calendar.events ('View and edit events on all your calendars'),
//   which would also allow writing to other people's shared calendars. No Google scope allows adding without
//   changing or deleting; the allowlist below allows only the insert.
// Google's granular consent lets the user untick scopes: list + read are required (else 'not connected'); without
// the add scope the calendars are read only.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { readOAuthClient, tokenOAuthClient, TOKEN_URL } from './gmail.mjs';
import { AiError } from './ai-engines.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const GOOGLE = 'https://www.googleapis.com/auth/';
export const CALENDAR_SCOPES = Object.freeze({
  list: GOOGLE + 'calendar.calendarlist.readonly',
  read: GOOGLE + 'calendar.events.readonly',
  add: GOOGLE + 'calendar.events.owned',
});
export const CALENDAR_URL = 'https://www.googleapis.com/calendar/v3';
export const CALENDAR_TOKEN_DIR = '.local/calendar';
export const calendarTokenFile = (root, id) => resolve(root, CALENDAR_TOKEN_DIR, `${id}.json`);
// The command the phone shows for an account that is not connected.
export const connectCommand = id => `npm run calendar:connect -- --account ${id}`;

// The window an AI turn sees: the past 7 days and the next 30. Questions are mostly 'today', 'this week',
// 'next week', 'when did I last meet X' and 'is the 20th free'; 30 days ahead covers next-month planning and 7
// back covers last week. At ~5 events a day that is ~185 events, ~15 KB of text: inside every cloud budget
// (Codex 96 KB is the smallest); a local Ollama model needs about 24k tokens of context, as the bridge counts
// prompt bytes against it (bridge/ai-engines.mjs checkSize).
export const WINDOW_PAST_DAYS = 7;
export const WINDOW_AHEAD_DAYS = 30;
// Caps: Google pages of 250 (events.list allows up to 2500; 250 keeps one answer small), at most 4 pages per
// calendar, 600 events in one context (the text then says how many were left out, so the AI never assumes a
// complete list).
const PAGE_SIZE = 250, MAX_PAGES = 4, MAX_EVENTS = 600;
const LIST_TTL_MS = 5 * 60_000;
// 'Cached briefly': two questions within a minute read Google once. An add or a settings change clears it.
const EVENTS_TTL_MS = 60_000;
const SEND_TTL_MS = 10 * 60_000;
const MAX_CALENDARS = 250;

const ACCOUNT_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const SEND_ID = /^[\w.:-]{1,80}$/;
const singleLine = (value, max) => String(value ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const keys = object => Reflect.ownKeys(object);

// ---- Time zones ----
// The PC's IANA zone ('Asia/Hong_Kong'); 'UTC' when the runtime has none.
export const pcZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export function validZone(value) {
  if (typeof value !== 'string' || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return null;
  try { return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone; }
  catch { return null; }
}
const partsFormat = new Map();
// Wall-clock fields of an instant in a zone. hourCycle h23: midnight is 00, never 24.
export function zoneParts(ms, zone) {
  let format = partsFormat.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    partsFormat.set(zone, format);
  }
  const p = Object.fromEntries(format.formatToParts(ms).map(part => [part.type, part.value]));
  return { y: Number(p.year), mo: Number(p.month), d: Number(p.day), h: Number(p.hour), mi: Number(p.minute), s: Number(p.second), wd: p.weekday };
}
// The zone's offset from UTC at an instant, in ms (east positive).
export function zoneOffset(ms, zone) {
  const p = zoneParts(ms, zone);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}
// The instant of a wall-clock time in a zone. Two passes settle the offset across a DST change. A wall time
// that occurs twice (the hour repeated in autumn) takes the first; one that does not exist (the hour skipped in
// spring) takes the later candidate, which is that time plus the skipped hour (02:30 -> 03:30), the
// 'compatible' rule of JavaScript's Temporal and of most calendar apps.
export function wallInstant({ y, mo, d, h = 0, mi = 0 }, zone) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - zoneOffset(guess, zone);
  const second = guess - zoneOffset(first, zone);
  const shown = zoneParts(second, zone);
  if (shown.y === y && shown.mo === mo && shown.d === d && shown.h === h && shown.mi === mi) return second;
  return Math.max(first, second);
}
export const offsetLabel = ms => {
  const minutes = Math.round(ms / 60_000), sign = minutes < 0 ? '-' : '+', abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
};
const pad = n => String(n).padStart(2, '0');
const isoDate = ({ y, mo, d }) => `${y}-${pad(mo)}-${pad(d)}`;
const isoWall = p => `${isoDate(p)}T${pad(p.h)}:${pad(p.mi)}`;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayName = ({ y, mo, d }) => WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
// A calendar date plus n days (no zone involved: dates are names of days).
function addDays({ y, mo, d }, n) {
  const t = new Date(Date.UTC(y, mo - 1, d + n));
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
// 'YYYY-MM-DD' that names a real day, else null.
export function parseDate(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? '');
  if (!m) return null;
  const date = { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) };
  const t = new Date(Date.UTC(date.y, date.mo - 1, date.d));
  return t.getUTCFullYear() === date.y && t.getUTCMonth() + 1 === date.mo && t.getUTCDate() === date.d ? date : null;
}
// 'YYYY-MM-DDTHH:MM[:SS]' (a wall time in `zone`) or the same with 'Z' / '+08:00' (an instant, read as the wall
// time it is in `zone`). Returns the wall fields in `zone`, or null.
export function parseDateTime(text, zone) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.exec(text ?? '');
  if (!m) return null;
  const date = parseDate(m[1]);
  const h = Number(m[2]), mi = Number(m[3]), s = Number(m[4] ?? 0);
  if (!date || h > 23 || mi > 59 || s > 59) return null;
  if (!m[5]) return { ...date, h, mi };
  const ms = Date.parse(text);
  if (!Number.isFinite(ms)) return null;
  const p = zoneParts(ms, zone);
  return { y: p.y, mo: p.mo, d: p.d, h: p.h, mi: p.mi };
}

// ---- Google access ----
// Calendar errors carry these codes (AiError, so the AI routes answer { ok: false, error } and a failed turn
// keeps one allowlisted reason; bridge/ai-engines.mjs AI_FAILURES lists the turn ones).
const fail = (code, status = 502) => new AiError(code, status);
const RATE_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded']);

function googleReason(body) {
  const error = body?.error;
  const reasons = Array.isArray(error?.errors) ? error.errors.map(entry => entry?.reason) : [];
  const details = Array.isArray(error?.details) ? error.details.map(entry => entry?.reason) : [];
  return [...reasons, ...details].filter(reason => typeof reason === 'string');
}

// The only Google requests this module makes. A path segment is one encoded calendar ID; the insert body is
// rebuilt from the validated event, never passed through.
const LIST_PATH = '/users/me/calendarList';
// encodeURIComponent leaves letters, digits and -_.!~*'() as they are and writes the rest as %XX.
const EVENTS_PATH = /^\/calendars\/[A-Za-z0-9%._~!*'()-]{1,900}\/events$/;
function permitted(method, path, body) {
  if (method === 'GET' && (path === LIST_PATH || EVENTS_PATH.test(path)) && body === undefined) return undefined;
  if (method === 'POST' && EVENTS_PATH.test(path) && body && typeof body === 'object' &&
      keys(body).every(key => ['id', 'summary', 'location', 'description', 'start', 'end'].includes(key))) {
    return JSON.stringify(body);
  }
  throw fail('calendar unavailable', 500);
}

// Reads the calendar token: null when the account has none (or the file is not this account's), else the
// scopes it carries and the client that issued it.
export async function readCalendarToken(file, address) {
  let token;
  try { token = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (error?.code === 'ENOENT') return null;
    return { broken: true };
  }
  if (typeof token?.account !== 'string' || token.account.toLowerCase() !== String(address).toLowerCase() ||
      !Array.isArray(token.scopes) || typeof token.refresh_token !== 'string' || !token.refresh_token) return { broken: true };
  return { scopes: token.scopes.filter(scope => typeof scope === 'string'), refresh_token: token.refresh_token, token };
}

export function scopeState(scopes) {
  const has = scope => Array.isArray(scopes) && scopes.includes(scope);
  return { connected: has(CALENDAR_SCOPES.list) && has(CALENDAR_SCOPES.read), canAdd: has(CALENDAR_SCOPES.add) };
}

function createGoogle(account, file, { transport, now, sleep, jitter }) {
  let access, refreshing;
  async function send(url, options) {
    try { return await transport(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15_000) }); }
    catch { throw fail('calendar unavailable'); }
  }
  async function refresh() {
    const saved = await readCalendarToken(file, account.address);
    if (!saved || saved.broken || !scopeState(saved.scopes).connected) throw fail('calendar not connected', 409);
    let client;
    try { client = tokenOAuthClient(saved.token) ?? await readOAuthClient(account.oauthClientFile); }
    catch { throw fail('calendar not connected', 409); }
    const response = await send(TOKEN_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: client.client_id, client_secret: client.client_secret,
        refresh_token: saved.refresh_token, grant_type: 'refresh_token' }),
    });
    const token = await response.json().catch(() => ({}));
    if (!response.ok || typeof token.access_token !== 'string' || !token.access_token) {
      // invalid_grant: the grant was revoked or expired (a 'Testing' project's tokens last 7 days).
      throw response.status >= 500 || response.status === 429 ? fail('calendar unavailable') : fail('calendar sign-in expired');
    }
    access = { token: token.access_token, expiresAt: now() + (Number(token.expires_in) || 3600) * 1000 - 60_000 };
    return access.token;
  }
  const accessToken = () => {
    if (access && now() < access.expiresAt) return access.token;
    refreshing ??= refresh().finally(() => { refreshing = undefined; });
    return refreshing;
  };
  return async function google(method, path, { query, body } = {}) {
    const data = permitted(method, path, body);
    const url = new URL(CALENDAR_URL + path);
    if (query) url.search = new URLSearchParams(query).toString();
    let retriedAuth = false;
    for (let attempt = 0; ; attempt++) {
      const token = await accessToken();
      const headers = { Authorization: `Bearer ${token}`, ...(data && { 'Content-Type': 'application/json' }) };
      const response = await send(url, { method, headers, body: data });
      if (response.status === 401 && !retriedAuth) {
        if (access?.token === token) access = undefined;
        retriedAuth = true;
        attempt--;
        continue;
      }
      const result = await response.json().catch(() => null);
      if (response.ok && result !== null) return result;
      const reasons = googleReason(result);
      const limited = response.status === 429 || (response.status === 403 && reasons.some(reason => RATE_REASONS.has(reason)));
      if (limited && attempt < 2) { await sleep(1000 * 2 ** attempt + jitter()); continue; }
      if (limited) throw fail('calendar busy', 503);
      if (response.status === 409 && method === 'POST') return { duplicate: true };
      if (response.status === 403 && reasons.some(reason => reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED')) throw fail('calendar api off');
      if (response.status === 403 && reasons.some(reason => reason === 'insufficientPermissions' || reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT')) {
        throw method === 'POST' ? fail('calendar read-only', 409) : fail('calendar not connected', 409);
      }
      if (response.status === 401) throw fail('calendar sign-in expired');
      if (response.status === 403) throw fail('calendar refused');
      if (response.status === 404) throw fail('unknown calendar', 404);
      throw fail('calendar unavailable');
    }
  };
}

async function atomic(file, text) {
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, text, { mode: 0o600, flag: 'wx' });
    await rename(temp, file);
  } finally { await rm(temp, { force: true }); }
}

// ---- Event text for the AI ----
const eventLine = (event, zone) => {
  const tags = [event.calendarName && `[${event.calendarName}]`, event.tentative && '(tentative)'].filter(Boolean).join(' ');
  const where = event.location ? ` @ ${event.location}` : '';
  if (event.allDay) {
    const first = `${dayName(event.startDate)} ${isoDate(event.startDate)}`;
    const last = event.lastDate && isoDate(event.lastDate) !== isoDate(event.startDate) ? ` to ${dayName(event.lastDate)} ${isoDate(event.lastDate)}` : '';
    return `- ${first}${last} all day: ${event.title}${tags ? ' ' + tags : ''}${where}`;
  }
  const a = zoneParts(event.startAt, zone), b = zoneParts(event.endAt, zone);
  const span = isoDate(a) === isoDate(b) || (b.h === 0 && b.mi === 0 && isoDate(addDays(a, 1)) === isoDate(b))
    ? `${dayName(a)} ${isoDate(a)} ${pad(a.h)}:${pad(a.mi)}-${pad(b.h)}:${pad(b.mi)}`
    : `${dayName(a)} ${isoDate(a)} ${pad(a.h)}:${pad(a.mi)} to ${dayName(b)} ${isoDate(b)} ${pad(b.h)}:${pad(b.mi)}`;
  return `- ${span} ${event.title}${tags ? ' ' + tags : ''}${where}`;
};

// ---- The module ----
export function createCalendar({
  accounts = [], root = ROOT, dir = resolve(root, CALENDAR_TOKEN_DIR), transport = fetch, now = Date.now,
  sleep = delay, jitter = () => Math.floor(Math.random() * 250), log = console.log, zone: zoneOf = pcZone,
} = {}) {
  // Gmail API accounts only: calendar:connect needs the Google client that issued the account's mail token.
  const googleAccounts = accounts.filter(account => account?.provider === 'gmail-api' && ACCOUNT_ID.test(account.id));
  const settingsFile = join(dir, 'settings.json');
  const clients = new Map(googleAccounts.map(account => [account.id,
    createGoogle(account, calendarTokenFile(root, account.id), { transport, now, sleep, jitter })]));
  let settings = { shown: {}, default: null, newChats: false };
  let loading, updating = Promise.resolve();
  const lists = new Map(); // account id -> { at, value | error }
  let eventsCache = null; // { key, at, value }
  const sends = new Map(); // sendId -> { key, at, result }
  const adding = new Map(); // event id -> promise

  const load = () => loading ??= readFile(settingsFile, 'utf8').then(text => {
    const saved = JSON.parse(text);
    settings = {
      shown: saved?.shown && typeof saved.shown === 'object' && !Array.isArray(saved.shown) ? saved.shown : {},
      default: saved?.default && typeof saved.default.account === 'string' && typeof saved.default.calendar === 'string' ? saved.default : null,
      newChats: saved?.newChats === true,
    };
  }, error => { if (error?.code !== 'ENOENT') log('[calendar] settings unreadable; using defaults'); });

  // The account's grant, read on every use (calendar:connect may run while the bridge runs).
  async function grant(account) {
    const saved = await readCalendarToken(calendarTokenFile(root, account.id), account.address);
    if (!saved || saved.broken) return { connected: false, canAdd: false };
    return scopeState(saved.scopes);
  }

  async function calendarList(account) {
    const cached = lists.get(account.id);
    if (cached && now() - cached.at < LIST_TTL_MS) {
      if (cached.error) throw cached.error;
      return cached.value;
    }
    const google = clients.get(account.id);
    const items = [];
    let pageToken = '';
    try {
      for (let page = 0; page < 4; page++) {
        const result = await google('GET', LIST_PATH, { query: {
          maxResults: '250', fields: 'items(id,summary,summaryOverride,timeZone,accessRole,primary,selected),nextPageToken',
          ...(pageToken && { pageToken }) } });
        if (Array.isArray(result.items)) items.push(...result.items);
        pageToken = typeof result.nextPageToken === 'string' ? result.nextPageToken : '';
        if (!pageToken || items.length >= MAX_CALENDARS) break;
      }
    } catch (error) {
      // A short memory of the failure, so a phone that reopens Settings does not hammer Google.
      lists.set(account.id, { at: now() - LIST_TTL_MS + 30_000, error });
      throw error;
    }
    const value = items.filter(item => typeof item?.id === 'string' && item.id && item.id.length <= 300)
      .slice(0, MAX_CALENDARS).map(item => ({
        id: item.id, name: singleLine(item.summaryOverride || item.summary || item.id, 120),
        timeZone: validZone(item.timeZone) ?? null,
        role: ['owner', 'writer', 'reader', 'freeBusyReader'].includes(item.accessRole) ? item.accessRole : 'reader',
        primary: item.primary === true, selected: item.selected === true,
      }));
    lists.set(account.id, { at: now(), value });
    return value;
  }

  const shownFor = (account, entry) => {
    const saved = settings.shown?.[account.id]?.[entry.id];
    // A calendar not yet switched on the phone follows Google's own 'shown in my list' flag.
    return typeof saved === 'boolean' ? saved : entry.selected;
  };

  // Every account with its state and calendars. A Google failure for one account is that account's state.
  async function accountsState() {
    await load();
    return Promise.all(googleAccounts.map(async account => {
      const base = { id: account.id, short: account.short, address: account.address };
      const { connected, canAdd } = await grant(account);
      if (!connected) return { ...base, state: 'not connected', canAdd: false, calendars: [], command: connectCommand(account.id) };
      try {
        const calendars = (await calendarList(account)).map(entry => ({
          ...entry, writable: canAdd && entry.role === 'owner', shown: shownFor(account, entry),
        }));
        return { ...base, state: 'connected', canAdd, calendars };
      } catch (error) {
        const code = error instanceof AiError ? error.code : 'calendar unavailable';
        const state = code === 'calendar sign-in expired' ? 'sign in again' : code === 'calendar api off' ? 'api off'
          : code === 'calendar not connected' ? 'not connected' : 'unavailable';
        return { ...base, state, canAdd: false, calendars: [], ...(state !== 'unavailable' && { command: connectCommand(account.id) }) };
      }
    }));
  }

  // The calendar new events go to: the saved one while it is still writable, else the first own primary.
  function defaultCalendar(states) {
    const writable = states.flatMap(account => account.calendars.filter(entry => entry.writable).map(entry => ({ account, entry })));
    const saved = settings.default && writable.find(({ account, entry }) => account.id === settings.default.account && entry.id === settings.default.calendar);
    const pick = saved ?? writable.find(({ entry }) => entry.primary) ?? writable[0];
    return pick ? { account: pick.account.id, calendar: pick.entry.id } : null;
  }

  async function status() {
    const states = await accountsState();
    return { accounts: states, default: defaultCalendar(states), newChats: settings.newChats, timeZone: zoneOf(),
      windowDays: { past: WINDOW_PAST_DAYS, ahead: WINDOW_AHEAD_DAYS } };
  }

  // Phone Settings > Calendars: { shown?: { <account>: { <calendar id>: boolean } }, default?: { account,
  // calendar } | null, newChats?: boolean }. A switch for a calendar the account does not list is refused.
  function update(input) {
    const work = updating.then(async () => {
      await load();
      if (!input || typeof input !== 'object' || Array.isArray(input) ||
          !keys(input).every(key => ['shown', 'default', 'newChats'].includes(key))) throw fail('bad request', 400);
      const states = await accountsState();
      const shown = structuredClone(settings.shown ?? {});
      if (input.shown !== undefined) {
        if (!input.shown || typeof input.shown !== 'object' || Array.isArray(input.shown)) throw fail('bad request', 400);
        for (const [id, switches] of Object.entries(input.shown)) {
          const account = states.find(entry => entry.id === id && entry.state === 'connected');
          if (!account || !switches || typeof switches !== 'object' || Array.isArray(switches)) throw fail('unknown calendar', 400);
          for (const [calendarId, on] of Object.entries(switches)) {
            if (typeof on !== 'boolean' || !account.calendars.some(entry => entry.id === calendarId)) throw fail('unknown calendar', 400);
            (shown[id] ??= {})[calendarId] = on;
          }
        }
      }
      let chosen = settings.default;
      if (input.default !== undefined) {
        if (input.default === null) chosen = null;
        else {
          const account = states.find(entry => entry.id === input.default?.account);
          const entry = account?.calendars.find(row => row.id === input.default?.calendar);
          if (!entry) throw fail('unknown calendar', 400);
          if (!entry.writable) throw fail('calendar read-only', 409);
          chosen = { account: account.id, calendar: entry.id };
        }
      }
      if (input.newChats !== undefined && typeof input.newChats !== 'boolean') throw fail('bad request', 400);
      const next = { shown, default: chosen, newChats: input.newChats ?? settings.newChats };
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await atomic(settingsFile, JSON.stringify(next));
      settings = next;
      eventsCache = null;
      return status();
    });
    updating = work.catch(() => {});
    return work;
  }

  // New chats start with the calendar on when the phone's switch says so (and an account is connected).
  async function startsOn() {
    await load();
    return settings.newChats && await available();
  }
  // Whether any account can be read. The AI chat detail asks on every poll, so the answer is kept 30 s.
  let availability = null;
  async function available() {
    if (availability && now() - availability.at < 30_000) return availability.value;
    const value = (await Promise.all(googleAccounts.map(grant))).some(entry => entry.connected);
    availability = { at: now(), value };
    return value;
  }

  async function readEvents(account, entry, timeMin, timeMax, zone) {
    const google = clients.get(account.id);
    const out = [];
    let pageToken = '', more = false;
    for (let page = 0; ; page++) {
      const result = await google('GET', `/calendars/${encodeURIComponent(entry.id)}/events`, { query: {
        singleEvents: 'true', orderBy: 'startTime', timeMin, timeMax, timeZone: zone, maxResults: String(PAGE_SIZE),
        fields: 'items(id,status,summary,location,start,end),nextPageToken', ...(pageToken && { pageToken }) } });
      for (const item of Array.isArray(result.items) ? result.items : []) {
        if (item?.status === 'cancelled') continue;
        const title = singleLine(item?.summary, 200) || '(no title)';
        const location = singleLine(item?.location, 120);
        const base = { title, location, calendarName: entry.name, tentative: item?.status === 'tentative' };
        const startDate = parseDate(item?.start?.date), endDate = parseDate(item?.end?.date);
        if (startDate) {
          // All-day: Google's end date is exclusive; the last day is the one before it.
          const lastDate = endDate ? addDays(endDate, -1) : startDate;
          out.push({ ...base, allDay: true, startDate, lastDate, sortAt: wallInstant(startDate, zone) });
          continue;
        }
        const startAt = Date.parse(item?.start?.dateTime), endAt = Date.parse(item?.end?.dateTime);
        if (Number.isFinite(startAt) && Number.isFinite(endAt)) out.push({ ...base, allDay: false, startAt, endAt, sortAt: startAt });
      }
      pageToken = typeof result.nextPageToken === 'string' ? result.nextPageToken : '';
      if (!pageToken) break;
      if (page + 1 >= MAX_PAGES) { more = true; break; }
    }
    return { events: out, more };
  }

  // The events of the calendars switched on (phone Settings > Calendars) in the window around `at`, in `zone`,
  // start order. Shared by the AI context and the Dashboard Widget (upcoming below), and cached EVENTS_TTL_MS,
  // so the Widget's minute-by-minute requests read Google at most once a minute. Throws 'calendar not
  // connected' (or the most useful other reason) when no account can be read.
  async function windowEvents(zone, at) {
    const states = await accountsState();
    const connected = states.filter(account => account.state === 'connected');
    if (!connected.length) {
      // The most useful reason first: a fix on the PC (API off, sign in again), then a passing failure.
      const has = state => states.some(account => account.state === state);
      throw has('api off') ? fail('calendar api off') : has('sign in again') ? fail('calendar sign-in expired')
        : has('unavailable') ? fail('calendar unavailable') : fail('calendar not connected', 409);
    }
    const today = zoneParts(at, zone);
    const from = addDays(today, -WINDOW_PAST_DAYS), to = addDays(today, WINDOW_AHEAD_DAYS + 1);
    const timeMin = new Date(wallInstant(from, zone)).toISOString(), timeMax = new Date(wallInstant(to, zone)).toISOString();
    const shown = connected.flatMap(account => account.calendars.filter(entry => entry.shown).map(entry => ({ account, entry })));
    const cacheKey = JSON.stringify([zone, isoDate(today), shown.map(({ account, entry }) => [account.id, entry.id])]);
    let read;
    if (eventsCache?.key === cacheKey && now() - eventsCache.at < EVENTS_TTL_MS) read = eventsCache.value;
    else {
      const started = now();
      const parts = await Promise.all(shown.map(({ account, entry }) => readEvents(
        googleAccounts.find(row => row.id === account.id), entry, timeMin, timeMax, zone)));
      read = { events: parts.flatMap(part => part.events).sort((a, b) => a.sortAt - b.sortAt), more: parts.some(part => part.more) };
      eventsCache = { key: cacheKey, at: now(), value: read };
      // Counts only: no titles, times or calendar names in the log.
      log(`[calendar] events accounts=${connected.length} calendars=${shown.length} events=${read.events.length} ${now() - started}ms`);
    }
    return { states, connected, shown, today, from, to, read };
  }

  // The Dashboard Widget (2026-12-04, bridge/widget.mjs): the next `count` timed events that start after `at`,
  // from the same shown calendars and window as the AI context. All-day events are left out (holidays and
  // birthdays would push the next meeting off a 4-line card). Title and start only leave this module, plus the
  // end, so the caller can tell 'now' from 'next'; no location, notes or calendar name.
  async function upcoming({ zone = zoneOf(), at = now(), count = 3 } = {}) {
    const { read } = await windowEvents(zone, at);
    return read.events.filter(event => !event.allDay && event.startAt > at).slice(0, Math.max(0, count))
      .map(({ title, startAt, endAt, tentative }) => ({ title, startAt, endAt, tentative }));
  }

  // The calendar text for one AI turn, in `zone` (the user's: the phone's zone the app sends, else the PC's).
  // Throws 'calendar not connected' when no account can be read. `keys` maps C1, C2 ... to the calendars an
  // event may go to, for the proposal check after the answer.
  async function context({ zone = zoneOf(), at = now(), readOnly = false } = {}) {
    const { states, connected, shown, today, from, to, read } = await windowEvents(zone, at);
    const writable = readOnly ? [] : connected.flatMap(account => account.calendars.filter(entry => entry.writable).map(entry => ({ account, entry })));
    const chosen = defaultCalendar(states);
    const targets = writable.map(({ account, entry }, i) => ({ key: `C${i + 1}`, account: account.id, accountShort: account.short,
      calendar: entry.id, name: entry.name, timeZone: entry.timeZone,
      isDefault: chosen?.account === account.id && chosen?.calendar === entry.id }));
    const pc = zoneOf();
    const atOffset = offsetLabel(zoneOffset(at, zone));
    const lines = [
      `Now: ${dayName(today)} ${isoDate(today)} ${pad(today.h)}:${pad(today.mi)} in ${zone} (${atOffset}). All times below are in ${zone}.`,
      pc === zone ? `The PC's time zone is the same (${pc}).` : `The PC's time zone is ${pc} (${offsetLabel(zoneOffset(at, pc))}); the user's time zone is ${zone}.`,
      `Window: ${dayName(from)} ${isoDate(from)} to ${dayName(addDays(to, -1))} ${isoDate(addDays(to, -1))} (${WINDOW_PAST_DAYS} days back, ${WINDOW_AHEAD_DAYS} days ahead). Events outside it are not listed.`,
      '',
      'Calendars shown:',
      ...(shown.length ? shown.map(({ account, entry }) => `- ${entry.name} (account ${account.short}${entry.timeZone ? `, calendar time zone ${entry.timeZone}` : ''}${entry.writable ? '' : ', read only'})`)
        : ['- none (the user switched every calendar off on the phone)']),
      '',
      'Calendars an event can be added to:',
      ...(targets.length ? targets.map(target => `- ${target.key}: ${target.name} (account ${target.accountShort})${target.isDefault ? ' (default)' : ''}`)
        : ['- none (adding events is not allowed for these calendars)']),
      '',
      'Events, in start order:',
    ];
    const listed = read.events.slice(0, MAX_EVENTS);
    if (!listed.length) lines.push('- none in the window');
    for (const event of listed) lines.push(eventLine(event, zone));
    if (read.events.length > listed.length || read.more) {
      lines.push(`(Only the first ${listed.length} events are listed; more exist in the window.)`);
    }
    const rules = targets.length
      ? 'The user\'s Google Calendar is attached as data: use it to answer. You cannot change the calendar yourself. ' +
        'If the user asks you to add an event, propose exactly one event: answer in a sentence or two and end the answer with one block in this exact form:\n' +
        '```hud-event\n{"calendar":"C1","title":"Dentist","start":"2026-12-03T15:00","end":"2026-12-03T16:00","location":"","notes":""}\n```\n' +
        `For an all-day event write "date":"YYYY-MM-DD" and, for more than one day, "endDate":"YYYY-MM-DD" (the last day) instead of start and end. ` +
        `Times are wall-clock times in ${zone}; add "timeZone" with an IANA name only when the event is in another time zone. ` +
        'Leave out "calendar" to use the default. The user reviews the event and adds it; never say that it was added. ' +
        'Never propose a change to or a deletion of an existing event. Never put calendar details in a web search.'
      : 'The user\'s Google Calendar is attached as data: use it to answer. You cannot change the calendar, and no calendar here allows adding events: say so if the user asks. Never put calendar details in a web search.';
    return { text: lines.join('\n'), rules, zone, at, targets, count: listed.length };
  }

  // ---- Proposals ----
  // The AI's answer with its hud-event block taken out, and the checked event (or why it was refused).
  function proposal(answer, ctx) {
    const blocks = [...String(answer).matchAll(/```[ \t]*hud-event[ \t]*\r?\n([\s\S]*?)```/g)];
    const content = blocks.length ? String(answer).replace(/\n*```[ \t]*hud-event[ \t]*\r?\n[\s\S]*?```\n*/g, '\n\n').trim() : String(answer);
    if (!blocks.length) return { content };
    if (blocks.length > 1) return { content, eventError: 'more than one event' };
    let raw;
    try { raw = JSON.parse(blocks[0][1]); } catch { return { content, eventError: 'bad event' }; }
    const checked = checkEvent(raw, ctx);
    return checked.error ? { content, eventError: checked.error } : { content, event: checked.event };
  }

  function checkEvent(raw, { zone, at, targets }) {
    const allowed = ['calendar', 'title', 'start', 'end', 'date', 'endDate', 'location', 'notes', 'timeZone'];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !keys(raw).every(key => allowed.includes(key)) ||
        keys(raw).some(key => raw[key] !== undefined && raw[key] !== null && typeof raw[key] !== 'string')) return { error: 'bad event' };
    const title = singleLine(raw.title, 201);
    if (!title) return { error: 'no title' };
    if (title.length > 200) return { error: 'bad event' };
    let target;
    if (raw.calendar) {
      target = targets.find(entry => entry.key === raw.calendar || entry.name === raw.calendar);
      if (!target) return { error: 'unknown calendar' };
    } else target = targets.find(entry => entry.isDefault) ?? targets[0];
    if (!target) return { error: 'calendar read-only' };
    const eventZone = raw.timeZone ? validZone(raw.timeZone) : zone;
    if (!eventZone) return { error: 'bad date' };
    const location = singleLine(raw.location, 301), notes = String(raw.notes ?? '').replace(/\r\n?/g, '\n').trim();
    if (location.length > 300 || notes.length > 2000 || /[\x00-\x08\x0b-\x1f\x7f]/.test(notes)) return { error: 'bad event' };
    // Dates within a year back and five years ahead: further is a model slip (a wrong year), not a plan.
    const earliest = at - 366 * 86_400_000, latest = at + 5 * 366 * 86_400_000;
    let event;
    if (raw.date || raw.endDate) {
      if (raw.start || raw.end) return { error: 'bad event' };
      const first = parseDate(raw.date), last = raw.endDate ? parseDate(raw.endDate) : first;
      if (!first || !last) return { error: 'bad date' };
      const firstAt = Date.UTC(first.y, first.mo - 1, first.d), lastAt = Date.UTC(last.y, last.mo - 1, last.d);
      if (lastAt < firstAt) return { error: 'end before start' };
      if ((lastAt - firstAt) / 86_400_000 > 30) return { error: 'event too long' };
      const startAt = wallInstant(first, zone), endAt = wallInstant(addDays(last, 1), zone);
      if (startAt < earliest || startAt > latest) return { error: 'date out of range' };
      event = { allDay: true, start: isoDate(first), end: isoDate(last), timeZone: zone, startAt, endAt };
    } else {
      const start = parseDateTime(raw.start, eventZone);
      if (!start) return { error: 'bad date' };
      const startAt = wallInstant(start, eventZone);
      let end, endAt;
      if (raw.end) {
        end = parseDateTime(raw.end, eventZone);
        if (!end) return { error: 'bad date' };
        endAt = wallInstant(end, eventZone);
      } else {
        // No end given: one hour, shown on the review page before anything is added.
        endAt = startAt + 3_600_000;
        end = zoneParts(endAt, eventZone);
      }
      if (endAt <= startAt) return { error: 'end before start' };
      if (endAt - startAt > 14 * 86_400_000) return { error: 'event too long' };
      if (startAt < earliest || startAt > latest) return { error: 'date out of range' };
      event = { allDay: false, start: isoWall(start), end: isoWall(end), timeZone: eventZone, startAt, endAt };
    }
    return { event: { id: randomUUID(), account: target.account, calendar: target.calendar, calendarName: target.name,
      accountShort: target.accountShort, title, ...event, ...(location && { location }), ...(notes && { notes }), status: 'proposed' } };
  }

  // Add a checked event once. The Google event ID is derived from the proposal's ID (base32hex: 'hd' and the
  // UUID's hex digits), so a repeated insert, after a lost answer or a bridge restart, answers 409 and adds
  // nothing a second time; that 409 counts as added.
  async function insert(event) {
    const account = googleAccounts.find(row => row.id === event.account);
    if (!account) throw fail('calendar not connected', 409);
    const { connected, canAdd } = await grant(account);
    if (!connected) throw fail('calendar not connected', 409);
    if (!canAdd) throw fail('calendar read-only', 409);
    const entry = (await calendarList(account)).find(row => row.id === event.calendar);
    if (!entry) throw fail('unknown calendar', 404);
    if (entry.role !== 'owner') throw fail('calendar read-only', 409);
    const when = value => event.allDay ? { date: value } : { dateTime: `${value}:00`, timeZone: event.timeZone };
    const body = {
      id: 'hd' + event.id.replace(/-/g, ''), summary: event.title,
      ...(event.location && { location: event.location }), ...(event.notes && { description: event.notes }),
      start: when(event.start),
      // All-day: Google's end date is the day after the last day.
      end: event.allDay ? { date: isoDate(addDays(parseDate(event.end), 1)) } : when(event.end),
    };
    const started = now();
    const result = await clients.get(account.id)('POST', `/calendars/${encodeURIComponent(entry.id)}/events`, { body });
    eventsCache = null;
    log(`[calendar] add ${result?.duplicate ? 'already there' : 'done'} ${now() - started}ms`);
    return { addedAt: now() };
  }

  // Once per send ID: the same ID within 10 minutes gets the first answer (a relay retry, a second tap while the
  // first runs); a new ID for an event already added gets 'already added' from the caller's state.
  function once(sendId, key, run) {
    if (typeof sendId !== 'string' || !SEND_ID.test(sendId)) throw fail('bad request', 400);
    for (const [id, entry] of sends) if (now() - entry.at > SEND_TTL_MS) sends.delete(id);
    const seen = sends.get(sendId);
    if (seen) {
      if (seen.key !== key) throw fail('bad request', 400);
      return seen.result;
    }
    const result = (adding.get(key) ?? run()).finally(() => adding.delete(key));
    adding.set(key, result);
    sends.set(sendId, { key, at: now(), result });
    // A failed add may be tried again under a new send ID; the deterministic event ID keeps it single.
    result.catch(() => sends.delete(sendId));
    return result;
  }

  return { status, update, context, upcoming, proposal, insert, once, startsOn, available,
    adding: key => adding.has(key), accounts: googleAccounts.map(account => account.id) };
}
