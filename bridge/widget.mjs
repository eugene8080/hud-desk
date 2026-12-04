// HUD Desk Personal (Eugene, 2026-12-04: the PERSONAL route): the Dashboard Widget and the glasses
// notifications of a second, never-public Even Hub app, served by this bridge. docs/personal-build.md has the
// whole picture; Even's contract is in its widgets and notifications skills (even-realities/everything-evenhub).
//
// Off unless bridge/config.local.json has "widget": { "enabled": true }. Off, the three routes answer 404 and
// nothing here is created: no key, no device list, no queue.
//
// Routes (bridge/server.mjs sends them here):
//   GET  /api/widget/key   pairing token (the normal Bearer check) -> { key, storageKey, zoneKey }. The phone
//                          page stores the key with the SDK's setLocalStorage under storageKey; the Widget's
//                          manifest binds that storage key into the data request's query.
//   GET  /api/widget?key=  the Even app (native, no Authorization header) every data.interval seconds. The
//                          read-only key, compared in constant time, opens it; it answers display strings only.
//                          With a valid key, the X-EvenHub-Device-SN header binds those glasses to this bridge.
//   POST /api/notify       the Even app every notify.interval seconds: { receivedIds: [...] }. A bound SN or
//                          the opt-in no-SN poller gets its queue head. Acknowledged ids leave its queue.
// All three answer Cache-Control: no-store and never redirect (the Even app follows no redirect on POST). The
// private-host gate of the mail and chat routes applies (only the tailnet host the phone page uses).
//
// What leaves the PC: counts, session titles, calendar event titles and times. Never a message or mail body,
// never a sender, never the key or the SN in a log line (an SN is logged as 'sn#' + 8 hex of its hash).
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createKeyFile, WIDGET_KEY_FILE } from './secrets.mjs';
import { pcZone, validZone, zoneParts } from './calendar.mjs';
import { before } from './mail.mjs';

// The SDK storage keys the phone page writes and widget/manifest.json binds (personal/widget/manifest.json;
// app/src/widget-key.ts has the same two names; tests/widget.test.mjs checks all three agree).
export const WIDGET_STORAGE_KEY = 'hudWidgetKey';
export const WIDGET_ZONE_KEY = 'hudWidgetZone';

// Even's documented limits (widgets and notifications skills, 2026-12-04).
export const WIDGET_LIMITS = Object.freeze({
  refreshBytes: 512,     // refreshed text per container, UTF-8 bytes
  initialBytes: 32,      // initial layout text per container, UTF-8 bytes
  titleUnits: 100,       // notification title, characters (counted here as UTF-16 units: the stricter reading)
  descriptionUnits: 1000,
  idUnits: 256,          // notification id, UTF-16 code units
  receivedIds: 64,       // the Even app acknowledges at most this many ids per POST
});

const DEFAULT_DIR = fileURLToPath(new URL('../.local/widget/', import.meta.url));
// The notify body is { receivedIds: up to 64 ids of up to 256 units }: well under 64 KB even fully escaped.
const MAX_NOTIFY_BODY = 64 * 1024;
// Glasses bound at most; the oldest binding goes first (a replaced pair of glasses).
const MAX_DEVICES = 8;
const NO_SN_POLLER = Symbol('no-SN poller');
const DEVICE_SN_HEADER = 'x-evenhub-device-sn';
const PLUGIN_VERSION_HEADER = 'x-evenhub-plugin-version';
// Even gives no exact serial grammar. Keep the broad range for existing bindings.
const SN = /^[\x21-\x7e]{1,128}$/;
const HASH = /^[0-9a-f]{64}$/;

// The `widget` block of bridge/config.json, overridden by config.local.json. Null = off.
//   enabled          true turns the feature on (default false in bridge/config.json)
//   notifyWithoutSn  true lets a poll with no valid SN read the queue (default false)
//   queueSize        notifications kept at most (default 50; the oldest goes first)
//   expiryMinutes    a notification not delivered by then is dropped (default 120)
//   calendarMinutes  'starts soon' notifications this many minutes ahead; 0 = none (default 10)
export function readWidgetConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.enabled !== true) return null;
  const whole = (value, min, max, fallback) => Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback;
  return {
    notifyWithoutSn: raw.notifyWithoutSn === true,
    queueSize: whole(raw.queueSize, 1, 500, 50),
    expiryMinutes: whole(raw.expiryMinutes, 1, 24 * 60, 120),
    calendarMinutes: whole(raw.calendarMinutes, 0, 120, 10),
  };
}

// ---- Text ----
const bytes = text => Buffer.byteLength(text, 'utf8');
// One line: control characters, line and paragraph separators and runs of space become one space.
export const oneLine = text => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
// At most `max` UTF-8 bytes, cut on a code-point boundary ('for of' walks code points, so a surrogate pair is
// never split), with '…' (3 bytes) when cut.
export function fitBytes(text, max) {
  const value = String(text ?? '');
  if (bytes(value) <= max) return value;
  let out = '', used = 0;
  for (const point of value) {
    const size = bytes(point);
    if (used + size > max - 3) break;
    out += point;
    used += size;
  }
  return out + '…';
}
// At most `max` code points, with '…' when cut: a line's visual budget (the font is proportional, so this is a
// rough width; Even's renderer wraps and clips whatever is left over).
export function fitPoints(text, max) {
  const points = [...String(text ?? '')];
  return points.length <= max ? points.join('') : points.slice(0, Math.max(0, max - 1)).join('') + '…';
}
// At most `max` UTF-16 code units without splitting a surrogate pair, '…' when cut (notification title/body).
export function fitUnits(text, max) {
  const value = String(text ?? '');
  if (value.length <= max) return value;
  let out = '';
  for (const point of value) {
    if (out.length + point.length > max - 1) break;
    out += point;
  }
  return out + '…';
}

const hash = text => createHash('sha256').update(text).digest('hex');
// The SN is kept and compared only as this hash; logs show its first 8 hex digits.
export const snHash = sn => hash(`hud-desk-widget-sn\n${sn}`);
const deviceSn = headers => {
  const raw = headers[DEVICE_SN_HEADER];
  const value = typeof raw === 'string' ? raw.trim() : '';
  return SN.test(value) ? value : null;
};

function requestNote(headers, sn) {
  // Node normalizes incoming header keys to lowercase.
  const names = Object.keys(headers).filter(name => name.startsWith('x-evenhub-')).sort();
  const parts = [`headers=${names.join(',') || '-'}`];
  const version = headers[PLUGIN_VERSION_HEADER];
  // Only echo a version in the package's numeric major.minor.patch format.
  if (typeof version === 'string' && /^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(version)) parts.push(`version=${version}`);
  const rawSn = headers[DEVICE_SN_HEADER];
  if (rawSn !== undefined && !sn) parts.push(`sn invalid len=${Array.isArray(rawSn) ? rawSn.join(', ').length : rawSn.length}`);
  return parts.join(' ');
}

// ---- Time ----
const pad = n => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const clock = (ms, zone) => { const p = zoneParts(ms, zone); return `${pad(p.h)}:${pad(p.mi)}`; };
const dayNumber = ({ y, mo, d }) => Date.UTC(y, mo - 1, d) / 86_400_000;
// '15:00' today, 'Fri 09:00' within the coming week, '12 Dec 09:00' later.
export function eventWhen(startAt, at, zone) {
  const start = zoneParts(startAt, zone), today = zoneParts(at, zone);
  const days = dayNumber(start) - dayNumber(today);
  const time = `${pad(start.h)}:${pad(start.mi)}`;
  if (days <= 0) return time;
  if (days < 7) return `${start.wd} ${time}`;
  return `${start.d} ${MONTHS[start.mo - 1]} ${time}`;
}

// ---- Agents ----
// Orca's attention classes (bridge/activity.mjs agentAttention): needsYouAt = a question or a permission
// prompt (blocked or waiting, fresh); finishedAt = a turn that ended at most 30 min ago. Both wait for the user.
export function attentionOf(row) {
  if (Number.isFinite(row?.needsYouAt)) return { kind: 'input', at: row.needsYouAt };
  if (Number.isFinite(row?.finishedAt)) return { kind: 'done', at: row.finishedAt };
  return null;
}
const AGENT_NAMES = { claude: 'Claude', codex: 'Codex', cursor: 'Cursor', gemini: 'Gemini', openclaude: 'OpenClaude',
  opencode: 'OpenCode', hermes: 'Hermes', antigravity: 'Antigravity' };
const agentName = agent => AGENT_NAMES[agent] ?? (oneLine(agent) || 'The agent');
const sessionTitle = row => oneLine(row?.title) || oneLine(row?.workspaceLabel) || 'Agent session';

// ---- Display strings ----
// The response fields; widget/manifest.json maps each with responseMap "$.<name>" and binds the container of
// the same name. Card: head, agents, inbox, next. Expanded: head, agents, inbox, waiting, events.
export const DISPLAY_FIELDS = Object.freeze(['head', 'agents', 'inbox', 'next', 'waiting', 'events']);
const DASH = '-';
const count = value => Number.isSafeInteger(value) && value >= 0 ? String(value) : DASH;

// rows: Orca's session rows (null: Orca did not answer); chats, mails: unread counts (undefined: not set up or
// failed); events: upcoming timed events (undefined: no calendar or failed). Every string within 512 bytes.
export function displayStrings({ at, zone, rows, chats, mails, events }) {
  const waiting = rows ? rows.map(row => ({ row, attention: attentionOf(row) })).filter(entry => entry.attention)
    // Questions first, then finished turns; the newest first within each.
    .sort((a, b) => (a.attention.kind === b.attention.kind ? 0 : a.attention.kind === 'input' ? -1 : 1) || b.attention.at - a.attention.at) : [];
  const running = rows ? rows.filter(row => row.state === 'busy').length : null;
  const head = `HUD Desk · ${clock(at, zone)}`;
  const agents = rows ? `Agents: ${waiting.length} waiting, ${running} running` : `Agents: ${DASH}`;
  const inbox = `Chats ${count(chats)} · Mail ${count(mails)}`;
  const line = ({ row, attention }) => `${attention.kind === 'input' ? 'Input' : 'Done'}: ${fitPoints(sessionTitle(row), 36)}`;
  const waitingText = !rows ? `Agents: ${DASH}` : waiting.length ? waiting.slice(0, 3).map(line).join('\n') : 'No agent is waiting for you';
  const eventLine = (event, room) => `${eventWhen(event.startAt, at, zone)} ${fitPoints(oneLine(event.title) || '(no title)', room)}`;
  const list = Array.isArray(events) ? events : undefined;
  const next = !list ? `Next: ${DASH}` : list.length ? `Next: ${eventLine(list[0], 72)}` : 'Next: nothing in 30 days';
  const eventsText = !list ? `Calendar: ${DASH}` : list.length ? list.slice(0, 3).map(event => eventLine(event, 30)).join('\n') : 'No events in the next 30 days';
  const out = { head, agents, inbox, next, waiting: waitingText, events: eventsText };
  for (const name of DISPLAY_FIELDS) out[name] = fitBytes(out[name], WIDGET_LIMITS.refreshBytes);
  return out;
}

// ---- The module ----
// sources (all optional; a missing one shows '-'):
//   threads()      Orca's session rows, or null when Orca did not answer (bridge/server.mjs codingRoutes)
//   chatUnread()   chats with unread messages (the Messaging list's row-0 count)
//   mailUnread()   unread threads in the inboxes (the Email list's row-0 count)
//   calendar       bridge/calendar.mjs: upcoming({ zone, at, count })
export function createWidget(settings, {
  sources = {}, keyFile = WIDGET_KEY_FILE, dir = DEFAULT_DIR, now = Date.now, log = console.log, zone: zoneOf = pcZone,
  budgetMs = 8_000, notifyBudgetMs = 4_000,
} = {}) {
  const keys = createKeyFile(keyFile);
  const devicesFile = join(dir, 'devices.json');
  // Created now, so a session already waiting when the bridge starts is not announced again after a restart.
  const startedAt = now();
  let lastZone = null; // the phone's zone from the last data request (tz in its query), for 'Starts at 15:00'

  // -- Bound glasses: { hash: { boundAt } } in .local/widget/devices.json (mode 600), never the SN itself.
  let devices, loading, writing = Promise.resolve();
  const loadDevices = () => loading ??= readFile(devicesFile, 'utf8').then(text => {
    const saved = JSON.parse(text);
    devices = new Map((Array.isArray(saved?.devices) ? saved.devices : [])
      .filter(entry => HASH.test(entry?.sn) && Number.isFinite(entry?.boundAt)).map(entry => [entry.sn, { boundAt: entry.boundAt }]));
  }, error => {
    if (error?.code !== 'ENOENT') log('[widget] devices.json unreadable; no glasses bound until the next data request');
    devices = new Map();
  }).then(() => devices);
  async function bind(sn) {
    const id = snHash(sn);
    const known = await loadDevices();
    if (known.has(id)) return `sn#${id.slice(0, 8)}`;
    // The new list is written first and only then taken into memory, so a failed write is tried again next time.
    const next = new Map(known).set(id, { boundAt: now() });
    while (next.size > MAX_DEVICES) next.delete([...next].sort((a, b) => a[1].boundAt - b[1].boundAt)[0][0]);
    const body = JSON.stringify({ v: 1, devices: [...next].map(([hashId, entry]) => ({ sn: hashId, boundAt: entry.boundAt })) });
    // Serialised and atomic (temporary file, then rename), so two quick first requests cannot interleave.
    const job = writing.then(async () => {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const temporary = `${devicesFile}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
      try {
        await writeFile(temporary, body, { mode: 0o600 });
        await rename(temporary, devicesFile);
      } finally {
        await rm(temporary, { force: true }).catch(() => {});
      }
    });
    writing = job.catch(() => {});
    await job;
    // In place: loadDevices() hands out this same Map.
    known.clear();
    for (const [hashId, entry] of next) known.set(hashId, entry);
    log(`[widget] glasses bound sn#${id.slice(0, 8)}`);
    return `sn#${id.slice(0, 8)} new`;
  }

  // -- The notification queue. One event list (oldest first), with acknowledgements per recipient.
  // `known` remembers every id until it expires, so an event seen again
  // (the same session state, the same meeting) is never queued twice, even after it was acknowledged.
  const events = []; // { id, key, title, description, at, expiresAt }
  const acked = new Map(); // SN hash or NO_SN_POLLER -> Set of acknowledged ids
  const known = new Map(); // id -> expiresAt
  const expiry = settings.expiryMinutes * 60_000;
  function remove(predicate) {
    for (let i = events.length - 1; i >= 0; i--) {
      if (!predicate(events[i])) continue;
      const [gone] = events.splice(i, 1);
      for (const seen of acked.values()) seen.delete(gone.id);
    }
  }
  function prune(at = now()) {
    remove(event => event.expiresAt <= at);
    for (const [id, until] of known) if (until <= at) known.delete(id);
  }
  function enqueue(event) {
    prune(event.at);
    if (known.has(event.id) || event.expiresAt <= event.at) return false;
    // A newer state of the same session replaces the older notice (it is no longer true).
    if (event.key) remove(entry => entry.key === event.key);
    events.push(event);
    known.set(event.id, event.expiresAt);
    // Bounded: the oldest notice goes first.
    while (events.length > settings.queueSize) { const oldest = events[0]; remove(entry => entry === oldest); }
    return true;
  }

  // -- Agent sessions: a new attention time (needsYouAt or finishedAt) since the last look, and after this
  // module started, is a session that went from working to waiting for the user. Looked at on each data request
  // and each notify POST, so nothing polls Orca while the phone app is not running.
  const lastAttention = new Map(); // handle -> attention time last seen (undefined: none)
  function observeAgents(rows) {
    const at = now();
    const live = new Set();
    for (const row of rows) {
      if (typeof row?.handle !== 'string' || !row.handle) continue;
      live.add(row.handle);
      const key = `agent:${row.handle}`;
      const attention = attentionOf(row);
      if (!attention) {
        // Working again (answered on the PC or the phone): its notice is stale; drop it before delivery.
        if (row.state === 'busy') remove(event => event.key === key);
        lastAttention.set(row.handle, undefined);
        continue;
      }
      if (attention.at !== lastAttention.get(row.handle) && attention.at > startedAt) {
        enqueue({
          // Stable per event: the session and the time its state began, so a replay is deduplicated.
          id: `agent-${hash(`${row.handle}\n${attention.kind}\n${attention.at}`).slice(0, 24)}`,
          key, at,
          expiresAt: at + expiry,
          title: fitUnits(sessionTitle(row), WIDGET_LIMITS.titleUnits),
          description: fitUnits(`${agentName(row.agent)} ${attention.kind === 'input' ? 'needs your input' : 'finished, waiting for you'}` +
            (oneLine(row.workspaceLabel) && oneLine(row.workspaceLabel) !== sessionTitle(row) ? ` · ${oneLine(row.workspaceLabel)}` : ''),
          WIDGET_LIMITS.descriptionUnits),
        });
      }
      lastAttention.set(row.handle, attention.at);
    }
    // A closed session: its notices and its memory go.
    for (const handle of [...lastAttention.keys()]) {
      if (!live.has(handle)) { lastAttention.delete(handle); remove(event => event.key === `agent:${handle}`); }
    }
  }

  // -- Calendar: a timed event that starts within calendarMinutes. It expires at its start.
  function observeCalendar(list, zone) {
    if (!settings.calendarMinutes || !Array.isArray(list)) return;
    const at = now();
    for (const event of list) {
      const lead = event?.startAt - at;
      if (!Number.isFinite(lead) || lead <= 0 || lead > settings.calendarMinutes * 60_000) continue;
      enqueue({
        id: `cal-${hash(`${event.startAt}\n${oneLine(event.title)}`).slice(0, 24)}`,
        key: null, at, expiresAt: event.startAt,
        title: fitUnits(oneLine(event.title) || 'Calendar', WIDGET_LIMITS.titleUnits),
        description: `Starts at ${clock(event.startAt, zone)}`,
      });
    }
  }

  // Each source on its own, within one deadline: a source that is not set up, fails or is slow gives undefined.
  const settle = (job, deadline) => job ? before(Promise.resolve().then(job), deadline).catch(() => undefined) : Promise.resolve(undefined);
  async function look(zone, deadline, { counts }) {
    const at = now();
    const [rows, chats, mails, upcoming] = await Promise.all([
      settle(sources.threads, deadline),
      counts ? settle(sources.chatUnread, deadline) : undefined,
      counts ? settle(sources.mailUnread, deadline) : undefined,
      settle(sources.calendar?.upcoming && (() => sources.calendar.upcoming({ zone, at, count: 3 })), deadline),
    ]);
    const list = Array.isArray(rows) ? rows : null;
    if (list) observeAgents(list);
    if (Array.isArray(upcoming)) observeCalendar(upcoming, zone);
    return { at, rows: list, chats, mails, events: Array.isArray(upcoming) ? upcoming : undefined };
  }

  const json = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_NOTIFY_BODY) throw Object.assign(new Error('too large'), { status: 413 });
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
  const NONE = { notification: { available: false } };

  async function handle(req, res, url, privateHostAllowed) {
    const started = now();
    const sn = deviceSn(req.headers);
    let note = '';
    try {
      res.setHeader('cache-control', 'no-store');
      if (!privateHostAllowed(req.headers)) return json(res, 403, { error: 'private-route' });
      if (url.pathname === '/api/widget/key') {
        // Bearer-checked by bridge/server.mjs before it gets here.
        if (req.method !== 'GET') return json(res, 405, { error: 'GET only' });
        return json(res, 200, { key: await keys.get(), storageKey: WIDGET_STORAGE_KEY, zoneKey: WIDGET_ZONE_KEY });
      }
      if (url.pathname === '/api/widget') {
        if (req.method !== 'GET') return json(res, 405, { error: 'GET only' });
        if (!await keys.check(url.searchParams.get('key'))) return json(res, 401, { error: 'unauthorized' });
        // A failed write of the device list costs the binding (retried on the next request), not the card's data.
        if (sn) note = await bind(sn).catch(error => `sn#${snHash(sn).slice(0, 8)} not bound (${error?.code ?? 'write failed'})`);
        const zone = validZone(url.searchParams.get('tz') ?? '') ?? zoneOf();
        if (validZone(url.searchParams.get('tz') ?? '')) lastZone = zone;
        const seen = await look(zone, now() + budgetMs, { counts: true });
        return json(res, 200, displayStrings({ ...seen, zone }));
      }
      // POST /api/notify
      if (req.method !== 'POST') return json(res, 405, { error: 'POST only' });
      if (Number(req.headers['content-length']) > MAX_NOTIFY_BODY) return json(res, 413, { error: 'too large' });
      let input;
      try { input = JSON.parse(await readBody(req) || '{}'); }
      catch (error) { return json(res, error?.status ?? 400, { error: error?.status ? 'too large' : 'bad request' }); }
      if (!input || typeof input !== 'object' || Array.isArray(input) ||
          (input.receivedIds !== undefined && !Array.isArray(input.receivedIds))) return json(res, 400, { error: 'bad request' });
      // Unknown, malformed or surplus ids are harmless: only ids of queued events count, at most 256 are read.
      const ids = (input.receivedIds ?? []).slice(0, 256).filter(id => typeof id === 'string' && id.length <= WIDGET_LIMITS.idUnits);
      if (!sn && !settings.notifyWithoutSn) { note = 'no sn'; return json(res, 200, NONE); }
      const id = sn ? snHash(sn) : NO_SN_POLLER;
      note = sn ? `sn#${id.slice(0, 8)}` : 'no-SN poller';
      const bound = await loadDevices();
      if (sn && !bound.has(id)) { note += ' unbound'; return json(res, 200, NONE); }
      // Count the pseudo-device as soon as its first eligible poll joins the queue.
      if (!acked.has(id)) acked.set(id, new Set());
      // A fresh look first (bounded), so a session that is working again is not announced.
      await look(lastZone ?? zoneOf(), now() + notifyBudgetMs, { counts: false });
      prune();
      const seen = acked.get(id);
      let removed = 0;
      for (const received of ids) if (events.some(event => event.id === received) && !seen.has(received)) { seen.add(received); removed++; }
      // An event leaves the list once all recipients acknowledge it. Its id stays in `known`.
      const recipients = [...bound.keys()];
      if (acked.has(NO_SN_POLLER)) recipients.push(NO_SN_POLLER);
      remove(event => recipients.every(device => acked.get(device)?.has(event.id)));
      const next = events.find(event => !seen.has(event.id));
      note += ` acked=${removed} queued=${events.filter(event => !seen.has(event.id)).length}`;
      return json(res, 200, next ? { notification: { available: true, id: next.id, title: next.title, description: next.description } } : NONE);
    } catch (error) {
      log(`[widget] ${url.pathname} failed: ${error?.message ?? error}`);
      return res.headersSent ? res.end() : json(res, 500, { error: 'internal' });
    } finally {
      // Log request metadata and the existing delivery note, never the key, query, SN or any title.
      if (url.pathname !== '/api/widget/key') note = [note, requestNote(req.headers, sn)].filter(Boolean).join(' ');
      log(`[widget] ${req.method} ${url.pathname} ${res.statusCode}${note ? ` ${note}` : ''} ${now() - started}ms`);
    }
  }

  return {
    handle,
    key: () => keys.get(),
    // For tests and diagnostics: the queue as it stands (copies).
    queued: () => { prune(); return events.map(event => ({ ...event })); },
  };
}
