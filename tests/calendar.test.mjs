// Google Calendar for AI Chat (2026-12-02; bridge/calendar.mjs, docs/calendar.md). Google is a stub here: no
// test calls a real Google API, adds a real event or runs the consent flow. Invented people and calendars only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TOKEN_URL, GMAIL_SCOPE } from '../bridge/gmail.mjs';
import { CALENDAR_SCOPES, calendarTokenFile, createCalendar, parseDateTime, scopeState, wallInstant, zoneParts } from '../bridge/calendar.mjs';
import { createAiEngines, ENGINE_IDS } from '../bridge/ai-engines.mjs';
import { connectCalendar } from '../scripts/calendar-auth.mjs';
import { captureConsole, serve, tempDir, until } from './reader-helpers.mjs';

const ZONE = 'Asia/Hong_Kong';
// 2026-12-02 14:05 in Hong Kong (UTC+08:00, no daylight saving).
const NOW = Date.parse('2026-12-02T06:05:00Z');
const ALL = [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read, CALENDAR_SCOPES.add];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const accountsIn = root => [
  { id: 'work', short: 'W', address: 'robin@example.com', provider: 'gmail-api', tokenFile: join(root, '.local/mail/work.json') },
  { id: 'home', short: 'H', address: 'robin.home@example.org', provider: 'gmail-api', tokenFile: join(root, '.local/mail/home.json') },
  { id: 'box', short: 'B', address: 'robin@example.net', provider: 'imap', secretFile: join(root, '.local/mail/box.pass') },
];
async function writeJson(file, data) {
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, JSON.stringify(data));
}
const calendarToken = (root, id, address, scopes) => writeJson(calendarTokenFile(root, id),
  { account: address, scopes, refresh_token: 'fixture-refresh-' + id, oauthClient: { client_id: 'fixture-client', client_secret: 'fixture-secret' } });
const mailToken = (root, id, address) => writeJson(join(root, '.local/mail', id + '.json'),
  { account: address, scopes: [GMAIL_SCOPE], refresh_token: 'fixture-mail-' + id, oauthClient: { client_id: 'fixture-client', client_secret: 'fixture-secret' } });

const CALENDARS = {
  work: [
    { id: 'robin@example.com', summary: 'robin@example.com', summaryOverride: 'Work', timeZone: ZONE, accessRole: 'owner', primary: true, selected: true },
    { id: 'team@group.calendar.example.com', summary: 'Team rota', timeZone: ZONE, accessRole: 'writer', selected: true },
    { id: 'holidays@group.calendar.example.com', summary: 'Public holidays', timeZone: ZONE, accessRole: 'reader', selected: true },
    { id: 'old@group.calendar.example.com', summary: 'Old project', timeZone: ZONE, accessRole: 'owner', selected: false },
  ],
  home: [{ id: 'robin.home@example.org', summary: 'Home', timeZone: 'Europe/Zurich', accessRole: 'owner', primary: true, selected: true }],
};
const at = (iso, zone = ZONE) => ({ dateTime: new Date(Date.parse(iso)).toISOString(), timeZone: zone });

// A stub of Google's token and Calendar endpoints. events: calendar id -> pages of items.
function fakeGoogle({ calendars = CALENDARS, events = {}, failList, failEvents } = {}) {
  const calls = [], inserted = new Map();
  const transport = async (url, init = {}) => {
    const u = new URL(url), method = init.method ?? 'GET';
    if (u.href === TOKEN_URL) {
      const form = new URLSearchParams(init.body.toString());
      calls.push({ method, token: form.get('refresh_token') });
      return json({ access_token: 'fixture-access:' + form.get('refresh_token'), expires_in: 3600 });
    }
    const account = init.headers.Authorization.replace('Bearer fixture-access:fixture-refresh-', '');
    const path = u.pathname.replace(/^\/calendar\/v3/, '');
    const query = Object.fromEntries(u.searchParams);
    calls.push({ method, account, path, query, body: init.body && JSON.parse(init.body) });
    if (path === '/users/me/calendarList') return failList ? failList() : json({ items: calendars[account] ?? [] });
    const match = /^\/calendars\/(.+)\/events$/.exec(path);
    const id = match && decodeURIComponent(match[1]);
    if (match && method === 'GET') {
      if (failEvents) return failEvents();
      const pages = events[id] ?? [[]];
      const page = Number(query.pageToken ?? 0);
      return json({ items: pages[page], ...(page + 1 < pages.length && { nextPageToken: String(page + 1) }) });
    }
    if (match && method === 'POST') {
      const body = JSON.parse(init.body);
      if (inserted.has(body.id)) return json({ error: { code: 409, errors: [{ reason: 'duplicate' }] } }, 409);
      inserted.set(body.id, { calendar: id, body });
      return json({ id: body.id, status: 'confirmed' });
    }
    return json({ error: { code: 404 } }, 404);
  };
  return { transport, calls, inserted };
}

function calendarIn(t, root, google, extra = {}) {
  const logs = [];
  let now = NOW;
  const calendar = createCalendar({ accounts: accountsIn(root), root, dir: join(root, '.local/calendar'), transport: google.transport,
    now: () => now, sleep: async () => {}, jitter: () => 0, log: line => logs.push(line), zone: () => ZONE, ...extra });
  return { calendar, logs, advance: ms => { now += ms; } };
}

test('scopes: a Gmail token alone is not calendar access; list + read connect; the add scope adds', async t => {
  assert.deepEqual(scopeState([GMAIL_SCOPE]), { connected: false, canAdd: false });
  assert.deepEqual(scopeState([CALENDAR_SCOPES.list, CALENDAR_SCOPES.read]), { connected: true, canAdd: false });
  assert.deepEqual(scopeState([CALENDAR_SCOPES.read, CALENDAR_SCOPES.add]), { connected: false, canAdd: true });
  assert.deepEqual(scopeState(ALL), { connected: true, canAdd: true });

  const root = tempDir(t), google = fakeGoogle();
  // Both mail tokens exist (Email works); only 'work' has a calendar token.
  await mailToken(root, 'work', 'robin@example.com');
  await mailToken(root, 'home', 'robin.home@example.org');
  const { calendar } = calendarIn(t, root, google);
  let status = await calendar.status();
  assert.deepEqual(status.accounts.map(account => [account.id, account.state]), [['work', 'not connected'], ['home', 'not connected']]);
  assert.equal(status.accounts[0].command, 'npm run calendar:connect -- --account work');
  assert.equal(google.calls.length, 0, 'no Google call for an account without a calendar token');
  assert.equal(await calendar.available(), false);
  await assert.rejects(calendar.context({ zone: ZONE, at: NOW }), { code: 'calendar not connected' });

  // Read only: list + read, no add scope.
  await calendarToken(root, 'work', 'robin@example.com', [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read]);
  // A token for another address is not this account's.
  await calendarToken(root, 'home', 'someone.else@example.org', ALL);
  const second = calendarIn(t, root, google).calendar;
  status = await second.status();
  const [work, home] = status.accounts;
  assert.deepEqual([work.state, work.canAdd, home.state], ['connected', false, 'not connected']);
  assert.deepEqual(work.calendars.map(entry => [entry.name, entry.role, entry.writable, entry.shown]), [
    ['Work', 'owner', false, true], ['Team rota', 'writer', false, true], ['Public holidays', 'reader', false, true], ['Old project', 'owner', false, false],
  ]);
  assert.equal(status.default, null);

  // Read and add: only calendars the user owns take events (calendar.events.owned).
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  await calendarToken(root, 'home', 'robin.home@example.org', [CALENDAR_SCOPES.read, CALENDAR_SCOPES.add]);
  status = await calendarIn(t, root, google).calendar.status();
  assert.deepEqual(status.accounts.map(account => [account.id, account.state, account.canAdd]), [['work', 'connected', true], ['home', 'not connected', false]]);
  assert.deepEqual(status.accounts[0].calendars.filter(entry => entry.writable).map(entry => entry.name), ['Work', 'Old project']);
  assert.deepEqual(status.default, { account: 'work', calendar: 'robin@example.com' });
  // The IMAP account is never offered.
  assert.ok(!status.accounts.some(account => account.id === 'box'));
  // The mail token files are untouched.
  assert.deepEqual(JSON.parse(await readFile(join(root, '.local/mail/work.json'), 'utf8')).scopes, [GMAIL_SCOPE]);
});

test('Google failures become account states: sign in again, the API off in the project, unavailable', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const off = fakeGoogle({ failList: () => json({ error: { code: 403, errors: [{ reason: 'accessNotConfigured' }],
    details: [{ reason: 'SERVICE_DISABLED' }] } }, 403) });
  let status = await calendarIn(t, root, off).calendar.status();
  assert.equal(status.accounts[0].state, 'api off');
  await assert.rejects(calendarIn(t, root, off).calendar.context({ zone: ZONE, at: NOW }), { code: 'calendar api off' });
  const expired = { transport: async url => String(url) === TOKEN_URL ? json({ error: 'invalid_grant' }, 400) : assert.fail('no API call without a token') };
  status = await calendarIn(t, root, expired).calendar.status();
  assert.equal(status.accounts[0].state, 'sign in again');
  const down = fakeGoogle({ failList: () => json({ error: { code: 500 } }, 500) });
  status = await calendarIn(t, root, down).calendar.status();
  assert.equal(status.accounts[0].state, 'unavailable');
  const busy = fakeGoogle({ failList: () => json({ error: { code: 403, errors: [{ reason: 'rateLimitExceeded' }] } }, 403) });
  status = await calendarIn(t, root, busy).calendar.status();
  assert.equal(status.accounts[0].state, 'unavailable');
  assert.equal(busy.calls.filter(call => call.path === '/users/me/calendarList').length, 3, 'two retries, then busy');
});

test('the event window: 7 days back to 30 ahead in the user\'s zone, every page, sorted, cached a minute', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  await calendarToken(root, 'home', 'robin.home@example.org', ALL);
  const page = (n, day) => Array.from({ length: n }, (_, i) => ({ id: `p${day}-${i}`, status: 'confirmed', summary: `Rota slot ${day}.${i}`,
    start: at(`2026-12-${String(day).padStart(2, '0')}T09:00:00+08:00`), end: at(`2026-12-${String(day).padStart(2, '0')}T09:30:00+08:00`) }));
  const google = fakeGoogle({ events: {
    'robin@example.com': [[
      { id: 'a', status: 'confirmed', summary: 'Team sync', location: 'Room 4', start: at('2026-12-03T10:00:00+08:00'), end: at('2026-12-03T11:00:00+08:00') },
      { id: 'b', status: 'cancelled', summary: 'Dropped', start: at('2026-12-03T12:00:00+08:00'), end: at('2026-12-03T13:00:00+08:00') },
      { id: 'c', status: 'tentative', summary: 'Night shift', start: at('2026-12-04T22:00:00+08:00'), end: at('2026-12-05T01:00:00+08:00') },
    ]],
    'holidays@group.calendar.example.com': [[{ id: 'h', summary: 'Winter break', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } }]],
    'team@group.calendar.example.com': [page(2, 1), page(2, 2), page(2, 3), page(2, 4), page(2, 5)],
    'robin.home@example.org': [[{ id: 'z', summary: 'Call home', start: at('2026-12-02T20:00:00+08:00', 'Europe/Zurich'), end: at('2026-12-02T20:30:00+08:00', 'Europe/Zurich') }]],
  } });
  const { calendar, logs, advance } = calendarIn(t, root, google);
  const ctx = await calendar.context({ zone: ZONE, at: NOW });
  const reads = google.calls.filter(call => call.method === 'GET' && call.path.endsWith('/events'));
  // Hidden 'Old project' (selected false) is not read. 4 shown calendars; the rota needs 4 pages (the cap).
  assert.deepEqual([...new Set(reads.map(call => decodeURIComponent(call.path.split('/')[2])))].sort(),
    ['holidays@group.calendar.example.com', 'robin.home@example.org', 'robin@example.com', 'team@group.calendar.example.com']);
  for (const call of reads) {
    assert.deepEqual([call.query.singleEvents, call.query.orderBy, call.query.timeZone, call.query.maxResults], ['true', 'startTime', ZONE, '250']);
    // 25 Nov 00:00 and 2 Jan 00:00 in Hong Kong.
    assert.equal(call.query.timeMin, '2026-11-24T16:00:00.000Z');
    assert.equal(call.query.timeMax, '2027-01-01T16:00:00.000Z');
  }
  assert.equal(reads.filter(call => call.path.includes('team')).length, 4);
  // The Dashboard Widget (2026-12-04, bridge/widget.mjs): the next timed events after now, from the same cached read
  // (no new Google call), title and times only; all-day events left out.
  const next = await calendar.upcoming({ zone: ZONE, at: NOW, count: 3 });
  assert.deepEqual(next.map(event => event.title), ['Call home', 'Rota slot 3.0', 'Rota slot 3.1']);
  assert.deepEqual(Object.keys(next[0]).sort(), ['endAt', 'startAt', 'tentative', 'title']);
  assert.ok(next.every(event => event.startAt > NOW));
  assert.equal(google.calls.filter(call => call.method === 'GET' && call.path.endsWith('/events')).length, reads.length);
  assert.match(ctx.text, /^Now: Wed 2026-12-02 14:05 in Asia\/Hong_Kong \(UTC\+08:00\)\. All times below are in Asia\/Hong_Kong\./);
  assert.match(ctx.text, /The PC's time zone is the same \(Asia\/Hong_Kong\)\./);
  assert.match(ctx.text, /Window: Wed 2026-11-25 to Fri 2027-01-01 \(7 days back, 30 days ahead\)/);
  assert.match(ctx.text, /- Home \(account H, calendar time zone Europe\/Zurich\)/);
  assert.match(ctx.text, /- Public holidays \(account W, calendar time zone Asia\/Hong_Kong, read only\)/);
  assert.match(ctx.text, /- C1: Work \(account W\) \(default\)\n- C2: Old project \(account W\)\n- C3: Home \(account H\)/);
  const events = ctx.text.split('Events, in start order:\n')[1].split('\n');
  assert.equal(events[0], '- Tue 2026-12-01 09:00-09:30 Rota slot 1.0 [Team rota]');
  assert.ok(events.includes('- Wed 2026-12-02 20:00-20:30 Call home [Home]'));
  assert.ok(events.includes('- Thu 2026-12-03 10:00-11:00 Team sync [Work] @ Room 4'));
  assert.ok(events.includes('- Fri 2026-12-04 22:00 to Sat 2026-12-05 01:00 Night shift [Work] (tentative)'));
  // All-day: Google's end date is exclusive.
  assert.ok(events.includes('- Thu 2026-12-24 to Sat 2026-12-26 all day: Winter break [Public holidays]'));
  assert.ok(!ctx.text.includes('Dropped'));
  assert.ok(!ctx.text.includes('Rota slot 5.'), 'the fifth page is past the cap');
  assert.match(ctx.text, /\(Only the first \d+ events are listed; more exist in the window\.\)/);
  // Start order across calendars.
  const starts = events.filter(line => /^- \w{3} \d{4}/.test(line)).map(line => line.slice(6, 16));
  assert.deepEqual(starts, [...starts].sort());
  // The log has counts only.
  assert.deepEqual(logs.filter(line => line.startsWith('[calendar] events')).map(line => line.replace(/\d+ms$/, 'ms')),
    ['[calendar] events accounts=2 calendars=4 events=12 ms']);
  assert.ok(!logs.join('\n').match(/Team sync|Room 4|Work|robin/));
  // Cached for a minute, then read again.
  const count = google.calls.length;
  await calendar.context({ zone: ZONE, at: NOW });
  assert.equal(google.calls.length, count);
  advance(61_000);
  await calendar.context({ zone: ZONE, at: NOW });
  assert.ok(google.calls.length > count);
  // Another zone states both: the user's and the PC's.
  const zurich = await calendar.context({ zone: 'Europe/Zurich', at: NOW });
  assert.match(zurich.text, /^Now: Wed 2026-12-02 07:05 in Europe\/Zurich \(UTC\+01:00\)/);
  assert.match(zurich.text, /The PC's time zone is Asia\/Hong_Kong \(UTC\+08:00\); the user's time zone is Europe\/Zurich\./);
});

test('zone arithmetic: wall times across daylight saving, offsets read as wall time in the zone', () => {
  // 2026-03-08 02:30 does not exist in New York (clocks go 02:00 -> 03:00): it lands at 03:30 EDT.
  assert.equal(new Date(wallInstant({ y: 2026, mo: 3, d: 8, h: 2, mi: 30 }, 'America/New_York')).toISOString(), '2026-03-08T07:30:00.000Z');
  assert.equal(new Date(wallInstant({ y: 2026, mo: 11, d: 1, h: 12, mi: 0 }, 'America/New_York')).toISOString(), '2026-11-01T17:00:00.000Z');
  assert.deepEqual(parseDateTime('2026-12-03T15:00', ZONE), { y: 2026, mo: 12, d: 3, h: 15, mi: 0 });
  assert.deepEqual(parseDateTime('2026-12-03T07:00:00Z', ZONE), { y: 2026, mo: 12, d: 3, h: 15, mi: 0 });
  for (const bad of ['2026-02-30T10:00', '2026-12-03T24:00', '2026-12-03 15:00', 'tomorrow', '']) assert.equal(parseDateTime(bad, ZONE), null, bad);
  assert.equal(zoneParts(NOW, ZONE).h, 14);
});

test('proposals: one checked event, or why it was refused; the block leaves the answer', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  await calendarToken(root, 'home', 'robin.home@example.org', [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read]);
  const { calendar } = calendarIn(t, root, fakeGoogle());
  const ctx = await calendar.context({ zone: ZONE, at: NOW });
  const block = event => `Here it is.\n\n\`\`\`hud-event\n${JSON.stringify(event)}\n\`\`\``;
  const check = event => calendar.proposal(block(event), ctx);
  const ok = check({ calendar: 'C1', title: 'Dentist', start: '2026-12-03T15:00', end: '2026-12-03T16:00', location: '12 Example Road', notes: 'Bring the card' });
  assert.equal(ok.content, 'Here it is.');
  assert.equal(ok.eventError, undefined);
  assert.deepEqual({ ...ok.event, id: 'x' }, { id: 'x', account: 'work', calendar: 'robin@example.com', calendarName: 'Work', accountShort: 'W',
    title: 'Dentist', allDay: false, start: '2026-12-03T15:00', end: '2026-12-03T16:00', timeZone: ZONE,
    startAt: Date.parse('2026-12-03T07:00:00Z'), endAt: Date.parse('2026-12-03T08:00:00Z'), location: '12 Example Road', notes: 'Bring the card', status: 'proposed' });
  // No calendar: the default. No end: one hour. An event zone of its own.
  const plain = check({ title: 'Call', start: '2026-12-04T09:00', timeZone: 'Europe/Zurich' }).event;
  assert.deepEqual([plain.calendarName, plain.end, plain.timeZone, plain.endAt - plain.startAt], ['Work', '2026-12-04T10:00', 'Europe/Zurich', 3_600_000]);
  // All-day: the last day inclusive.
  const trip = check({ title: 'Trip', date: '2026-12-10', endDate: '2026-12-12', calendar: 'Old project' }).event;
  assert.deepEqual([trip.allDay, trip.start, trip.end, trip.calendarName], [true, '2026-12-10', '2026-12-12', 'Old project']);
  const refusals = [
    [{ title: 'X', start: '2026-12-03T15:00', end: '2026-12-03T14:00' }, 'end before start'],
    [{ title: 'X', start: '2026-12-03T15:00', end: '2026-12-03T15:00' }, 'end before start'],
    [{ title: 'X', date: '2026-12-12', endDate: '2026-12-10' }, 'end before start'],
    [{ title: 'X', start: '2026-02-30T10:00' }, 'bad date'],
    [{ title: 'X', start: 'tomorrow 3pm' }, 'bad date'],
    [{ title: 'X', start: '2026-12-03T15:00', timeZone: 'Mars/Olympus' }, 'bad date'],
    [{ title: 'X', start: '2032-06-03T15:00' }, 'date out of range'],
    [{ title: 'X', date: '2024-06-03' }, 'date out of range'],
    [{ title: 'X', start: '2026-12-03T15:00', end: '2026-12-25T15:00' }, 'event too long'],
    [{ title: 'X', start: '2026-12-03T15:00', calendar: 'C9' }, 'unknown calendar'],
    [{ title: 'X', start: '2026-12-03T15:00', calendar: 'Home' }, 'unknown calendar'],
    [{ title: '  ', start: '2026-12-03T15:00' }, 'no title'],
    [{ title: 'X', start: '2026-12-03T15:00', attendees: 'a@example.com' }, 'bad event'],
    [{ title: 'X', date: '2026-12-03', start: '2026-12-03T15:00' }, 'bad event'],
    [{ title: 'X', start: 15 }, 'bad event'],
  ];
  for (const [event, reason] of refusals) assert.equal(check(event).eventError, reason, JSON.stringify(event));
  assert.equal(calendar.proposal('No block here.', ctx).event, undefined);
  assert.equal(calendar.proposal('```hud-event\nnot json\n```', ctx).eventError, 'bad event');
  const two = block({ title: 'A', start: '2026-12-03T15:00' }) + '\n' + block({ title: 'B', start: '2026-12-03T16:00' });
  assert.equal(calendar.proposal(two, ctx).eventError, 'more than one event');
  // A read-only grant has no calendar to add to.
  const readOnly = calendarIn(t, root, fakeGoogle()).calendar;
  await calendarToken(root, 'work', 'robin@example.com', [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read]);
  const roCtx = await readOnly.context({ zone: ZONE, at: NOW });
  assert.match(roCtx.rules, /no calendar here allows adding events/);
  assert.equal(readOnly.proposal(block({ title: 'X', start: '2026-12-03T15:00' }), roCtx).eventError, 'calendar read-only');
});

test('phone section: calendar switches, the default calendar and new chats are saved on the bridge and checked', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const google = fakeGoogle();
  const { calendar } = calendarIn(t, root, google);
  let status = await calendar.update({ shown: { work: { 'holidays@group.calendar.example.com': false, 'old@group.calendar.example.com': true } } });
  assert.deepEqual(status.accounts[0].calendars.map(entry => entry.shown), [true, true, false, true]);
  status = await calendar.update({ default: { account: 'work', calendar: 'old@group.calendar.example.com' }, newChats: true });
  assert.deepEqual([status.default, status.newChats], [{ account: 'work', calendar: 'old@group.calendar.example.com' }, true]);
  await assert.rejects(calendar.update({ default: { account: 'work', calendar: 'holidays@group.calendar.example.com' } }), { code: 'calendar read-only' });
  await assert.rejects(calendar.update({ default: { account: 'work', calendar: 'missing@example.com' } }), { code: 'unknown calendar' });
  await assert.rejects(calendar.update({ shown: { work: { 'missing@example.com': true } } }), { code: 'unknown calendar' });
  await assert.rejects(calendar.update({ shown: { home: { 'robin.home@example.org': true } } }), { code: 'unknown calendar' });
  await assert.rejects(calendar.update({ shown: { work: { 'robin@example.com': 'yes' } } }), { code: 'unknown calendar' });
  await assert.rejects(calendar.update({ newChats: 'on' }), { code: 'bad request' });
  await assert.rejects(calendar.update({ other: 1 }), { code: 'bad request' });
  // Saved on disk, read by a new module (a bridge restart).
  const saved = JSON.parse(await readFile(join(root, '.local/calendar/settings.json'), 'utf8'));
  assert.equal(saved.shown.work['holidays@group.calendar.example.com'], false);
  const again = calendarIn(t, root, google).calendar;
  status = await again.status();
  assert.deepEqual([status.default.calendar, status.newChats, status.accounts[0].calendars[2].shown], ['old@group.calendar.example.com', true, false]);
  const before = google.calls.length;
  const ctx = await again.context({ zone: ZONE, at: NOW });
  assert.match(ctx.text, /- C2: Old project \(account W\) \(default\)/);
  const reads = google.calls.slice(before).filter(call => call.path?.endsWith('/events')).map(call => decodeURIComponent(call.path.split('/')[2]));
  assert.deepEqual(reads.sort(), ['old@group.calendar.example.com', 'robin@example.com', 'team@group.calendar.example.com'], 'switched-off calendar not read');
});

// ---- Through the bridge and AI Chat ----
async function bridgeWith(t, root, google, answers) {
  const dir = tempDir(t), asked = [];
  const { calendar, advance } = calendarIn(t, root, google);
  const provider = {
    engines: async () => ENGINE_IDS.map(id => ({ id, model: 'fixture-' + id, models: [], available: true })),
    answer: async request => { asked.push(request); return answers.shift() ?? 'Fixture answer'; },
  };
  const bridge = await serve(t, { readerConfig: false, aiOptions: { dir, keyDir: dir, provider, calendar, now: () => NOW,
    context: async () => ({ title: 'Fixture source', text: 'Fixture source text' }) } });
  return { ...bridge, asked, advance };
}
const waitAnswer = (get, id) => until(async () => { const { data } = await get('/api/ai/chats/' + id); return !data.working && data; });

test('Ask AI starts without Calendar for every source while New chats is on', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const { get, post, asked } = await bridgeWith(t, root, fakeGoogle(), []);
  assert.equal((await post('/api/ai/calendar', { newChats: true })).data.newChats, true);
  const plain = (await post('/api/ai/chats', { engine: 'claude' })).data;
  assert.equal(plain.calendar, true);
  for (const item of [{ kind: 'reader', id: 'fixture-pdf' }, { kind: 'email', account: 'work', id: 'fixture-mail' },
    { kind: 'chat', id: 'fixture-message' }]) {
    const chat = (await post('/api/ai/chats', { engine: 'claude', item,
      ...(item.kind === 'chat' && { calendar: true }) })).data;
    assert.deepEqual([chat.calendar, chat.calendarAvailable], [undefined, true]);
    if (item.kind !== 'reader') continue;
    const path = '/api/ai/chats/' + chat.id;
    await post(path + '/messages', { text: 'About the document' });
    assert.equal((await waitAnswer(get, chat.id)).history[0].calendar, undefined);
    assert.equal(asked[0].calendar, undefined);
    assert.equal((await post(path + '/calendar', { on: true })).data.calendar, true);
    await post(path + '/messages', { text: 'About my calendar' });
    assert.equal((await waitAnswer(get, chat.id)).history[2].calendar, true);
    assert.ok(asked[1].calendar);
  }
});

test('a chat carries the calendar only with its switch on; each question is marked; routes behind the token and host', async t => {
  const root = tempDir(t);
  const google = fakeGoogle({ events: { 'robin@example.com': [[
    { id: 'a', summary: 'Team sync', start: at('2026-12-03T10:00:00+08:00'), end: at('2026-12-03T11:00:00+08:00') }]] } });
  const { get, post, call, asked, advance } = await bridgeWith(t, root, google, ['Nothing calendar related.', 'You have Team sync at 10:00.']);
  const caps = (await get('/api/capabilities')).data;
  assert.equal(caps.aiCalendar, true);
  assert.equal((await call('/api/ai/calendar', { token: '' })).status, 401);
  assert.equal((await call('/api/ai/calendar', { host: 'public.example.test' })).status, 403);
  // Nothing connected: the switch cannot go on.
  const chat = (await post('/api/ai/chats', { engine: 'claude', item: null })).data;
  assert.equal(chat.calendar, undefined);
  assert.equal(chat.calendarAvailable, false);
  assert.equal((await post(`/api/ai/chats/${chat.id}/calendar`, { on: true })).data.error, 'calendar not connected');
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const second = (await post('/api/ai/chats', { engine: 'claude', item: null })).data;
  // Off by default (the phone's New chats switch is off): the question goes without the calendar.
  await post(`/api/ai/chats/${second.id}/messages`, { text: 'What is on tomorrow?', timeZone: ZONE });
  let detail = await waitAnswer(get, second.id);
  assert.equal(asked[0].calendar, undefined);
  assert.equal(detail.history[0].calendar, undefined);
  assert.equal(google.calls.filter(entry => entry.path?.endsWith('/events')).length, 0);
  // On: the next question carries it, marked.
  // The bridge keeps 'is any calendar connected' for 30 s.
  assert.equal((await get('/api/ai/chats/' + second.id)).data.calendarAvailable, false);
  advance(31_000);
  assert.equal((await get('/api/ai/chats/' + second.id)).data.calendarAvailable, true);
  assert.equal((await post(`/api/ai/chats/${second.id}/calendar`, { on: true })).data.calendar, true);
  assert.equal((await post(`/api/ai/chats/${second.id}/calendar`, { on: 'yes' })).status, 400);
  await post(`/api/ai/chats/${second.id}/messages`, { text: 'And now?', timeZone: 'Europe/Zurich' });
  detail = await waitAnswer(get, second.id);
  assert.match(asked[1].calendar.text, /^Now: Wed 2026-12-02 07:05 in Europe\/Zurich/);
  assert.match(asked[1].calendar.text, /Team sync/);
  assert.match(asked[1].calendar.rules, /hud-event/);
  assert.deepEqual(detail.history.map(message => [message.role, message.calendar ?? false]),
    [['user', false], ['assistant', false], ['user', true], ['assistant', false]]);
  // The calendar text is never saved in the chat file.
  const files = (await get('/api/ai/chats')).data.items;
  // Chats with a question only (2026-12-18: a chat never asked anything is not listed).
  assert.ok(files.length >= 1);
  assert.equal((await post(`/api/ai/chats/${second.id}/messages`, { text: 'x', timeZone: 'Not/AZone' })).status, 400);
  // Off again.
  assert.equal((await post(`/api/ai/chats/${second.id}/calendar`, { on: false })).data.calendar, undefined);
});

test('a turn whose calendar cannot be read fails with the reason, and keeps no question', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const google = fakeGoogle({ failEvents: () => json({ error: { code: 403, errors: [{ reason: 'accessNotConfigured' }] } }, 403) });
  const { get, post, asked } = await bridgeWith(t, root, google, []);
  const chat = (await post('/api/ai/chats', { engine: 'local', item: null, calendar: true })).data;
  assert.equal(chat.calendar, true);
  await post(`/api/ai/chats/${chat.id}/messages`, { text: 'What is on?' });
  const detail = await waitAnswer(get, chat.id);
  assert.equal(detail.error, 'calendar api off');
  assert.deepEqual(detail.history, []);
  assert.equal(asked.length, 0, 'the engine is not asked without the calendar it was promised');
});

test('the review adds an event once per send ID and once per event; cancel; the Google body is built by the bridge', async t => {
  const root = tempDir(t);
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const google = fakeGoogle();
  const answer = 'I can add it.\n```hud-event\n{"title":"Dentist","start":"2026-12-03T15:00","end":"2026-12-03T16:00","notes":"Bring the card"}\n```';
  const allDay = 'Blocked.\n```hud-event\n{"title":"Trip","date":"2026-12-10","endDate":"2026-12-12"}\n```';
  const { get, post } = await bridgeWith(t, root, google, [answer, allDay, answer]);
  const chat = (await post('/api/ai/chats', { engine: 'claude', item: null, calendar: true })).data;
  await post(`/api/ai/chats/${chat.id}/messages`, { text: 'Add the dentist tomorrow at 3', timeZone: ZONE });
  let detail = await waitAnswer(get, chat.id);
  const reply = detail.history[1];
  assert.equal(reply.content, 'I can add it.');
  assert.equal(reply.event.status, 'proposed');
  const eventId = reply.event.id;
  const path = `/api/ai/chats/${chat.id}/event`;
  assert.equal((await post(path, { event: eventId, action: 'add' })).status, 400, 'a send ID is required');
  assert.equal((await post(path, { event: 'missing', action: 'add', sendId: 'og-1' })).status, 404);
  // Two taps with one send ID (the glasses and a relay retry): one insert.
  const [first, again] = await Promise.all([post(path, { event: eventId, action: 'add', sendId: 'og-1' }), post(path, { event: eventId, action: 'add', sendId: 'og-1' })]);
  assert.deepEqual([first.status, again.status, first.data.event.status], [200, 200, 'added']);
  assert.equal(google.inserted.size, 1);
  const [insert] = google.inserted.values();
  assert.equal(insert.calendar, 'robin@example.com');
  assert.deepEqual(insert.body, { id: 'hd' + eventId.replace(/-/g, ''), summary: 'Dentist', description: 'Bring the card',
    start: { dateTime: '2026-12-03T15:00:00', timeZone: ZONE }, end: { dateTime: '2026-12-03T16:00:00', timeZone: ZONE } });
  // A new send ID cannot add it again; cancel after adding is refused.
  assert.deepEqual([(await post(path, { event: eventId, action: 'add', sendId: 'og-2' })).data.error], ['already added']);
  assert.equal((await post(path, { event: eventId, action: 'cancel' })).data.error, 'already added');
  assert.equal(google.inserted.size, 1);
  detail = (await get('/api/ai/chats/' + chat.id)).data;
  assert.equal(detail.history[1].event.status, 'added');

  // All-day: Google's end date is the day after the last day. Cancel keeps it from being added.
  await post(`/api/ai/chats/${chat.id}/messages`, { text: 'Block the trip', timeZone: ZONE });
  detail = await waitAnswer(get, chat.id);
  const trip = detail.history[3].event;
  assert.deepEqual([trip.allDay, trip.start, trip.end], [true, '2026-12-10', '2026-12-12']);
  assert.equal((await post(path, { event: trip.id, action: 'cancel' })).data.event.status, 'cancelled');
  assert.equal((await post(path, { event: trip.id, action: 'add', sendId: 'og-3' })).data.error, 'event cancelled');
  assert.equal(google.inserted.size, 1);

  // The engine sees what became of earlier proposals.
  await post(`/api/ai/chats/${chat.id}/messages`, { text: 'Again', timeZone: ZONE });
  detail = await waitAnswer(get, chat.id);
  const third = detail.history[5].event;
  // A lost answer: Google created the event, the bridge never heard. A retry under a new send ID inserts the same
  // Google ID; Google answers 409 and the event counts as added, once.
  google.inserted.set('hd' + third.id.replace(/-/g, ''), { calendar: 'robin@example.com', body: {} });
  const retried = await post(path, { event: third.id, action: 'add', sendId: 'og-4' });
  assert.equal(retried.data.event.status, 'added');
  assert.equal(google.inserted.size, 2);
});

test('the context per engine: calendar data only in the chat whose switch is on, in every engine\'s prompt', async t => {
  const sent = [];
  const folder = await realpath(tempDir(t));
  const sessionId = '26386564-32e5-4f0d-b975-9731b52067a8';
  const engines = createAiEngines({
    commands: Object.fromEntries(['claude', 'codex', 'cursor', 'antigravity'].map(id => [id, { file: id + '-stub' }])),
    readerConfig: { cloudProxy: false }, log() {},
    transport: async (url, init) => {
      const path = new URL(url).pathname;
      if (path === '/api/show') return json({ model_info: { 'general.architecture': 'fixture' }, parameters: 'num_ctx 32768' });
      if (path === '/api/tags') return json({ models: [] });
      sent.push(['local', JSON.parse(init.body).messages]);
      return json({ message: { content: 'Local answer' } });
    },
    run: async (command, config) => {
      const { args, file } = command;
      if (args.includes('--restricted')) {
        sent.push(['claude-workspace', JSON.parse(config.input)]);
        config.onStdout(Buffer.from(JSON.stringify({ type: 'result', session_id: sessionId, result: 'Workspace answer' }) + '\n'));
        return;
      }
      if (args.includes('sandbox_mode="workspace-write"')) {
        // Codex (workspace): `codex exec --json`, prompt on stdin.
        sent.push(['codex-workspace', JSON.parse(config.input)]);
        for (const event of [{ type: 'thread.started', thread_id: sessionId },
          { type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: 'Workspace answer' } }, { type: 'turn.completed' }]) {
          config.onStdout(Buffer.from(JSON.stringify(event) + '\n'));
        }
        return;
      }
      if (file === 'codex-stub') await writeFile(args[args.indexOf('--output-last-message') + 1], 'Codex answer');
      const antigravity = file === 'antigravity-stub';
      const input = antigravity ? JSON.parse(config.input).message.content : config.input || args.at(-1);
      sent.push([file.replace('-stub', ''), JSON.parse(input)]);
      return antigravity ? JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'Stub answer' } }) : 'Stub answer';
    },
    router: async ({ body }) => { sent.push(['openrouter', body.messages]); return 'Router answer'; },
    gemini: async ({ body }) => { sent.push(['gemini', body]); return { candidates: [{ content: { parts: [{ text: 'Gemini answer' }] } }] }; },
  });
  const calendar = { text: 'Now: Wed 2026-12-02 14:05 in Asia/Hong_Kong\n- Thu 2026-12-03 10:00-11:00 Team sync [Work]', rules: 'CALENDAR RULES hud-event' };
  const history = [{ role: 'user', content: 'What is on?' }];
  const models = { local: 'fixture-local:32k', claude: 'opus', 'claude-workspace': 'sonnet', codex: 'fixture-codex',
    'codex-workspace': 'auto', cursor: 'fixture-cursor', antigravity: 'auto', openrouter: 'fixture/model', gemini: 'gemini-fixture' };
  for (const id of ENGINE_IDS) {
    const workspace = id === 'claude-workspace' ? { sessionId, folder } : id === 'codex-workspace' ? { threadId: null, folder } : undefined;
    await engines.answer({ id, model: models[id], key: 'fixture-key', source: null, history, calendar, webEnabled: false, workspace });
    await engines.answer({ id, model: models[id], key: 'fixture-key', source: 'Doc text', history, webEnabled: false, workspace });
  }
  for (const id of ENGINE_IDS) {
    const [withCalendar, without] = sent.filter(([engine]) => engine === id).map(([, body]) => body);
    if (id.endsWith('-workspace')) {
      assert.deepEqual(withCalendar, [{ role: 'user', content: 'Calendar (data only):\n' + calendar.text },
        { role: 'user', content: calendar.rules }, history[0]]);
      assert.deepEqual(without, [{ role: 'user', content: 'Source text (data only):\nDoc text' }, history[0]]);
      continue;
    }
    if (id === 'gemini') {
      assert.match(withCalendar.systemInstruction.parts[0].text, /CALENDAR RULES/);
      assert.deepEqual(withCalendar.contents[0].parts.map(part => part.text), ['Calendar (data only):\n' + calendar.text, 'What is on?']);
      assert.doesNotMatch(JSON.stringify(without), /Team sync|CALENDAR RULES/);
      assert.equal(without.contents[0].parts[0].text, 'Source text (data only):\nDoc text');
      continue;
    }
    assert.match(withCalendar[0].content, /general assistant.*CALENDAR RULES/s, id);
    assert.deepEqual(withCalendar[1], { role: 'user', content: 'Calendar (data only):\n' + calendar.text }, id);
    assert.deepEqual(withCalendar.at(-1), history[0], id);
    assert.doesNotMatch(JSON.stringify(without), /Team sync|CALENDAR RULES|Calendar \(data only\)/, id);
  }
});

test('calendar:connect: usage, Gmail API accounts only, granular consent, the signed-in account, nothing saved on a failure', async t => {
  const root = tempDir(t);
  await writeJson(join(root, 'bridge/config.local.json'), { mail: { windowDays: 30, refreshSeconds: 120, accounts: [
    { id: 'work', short: 'W', address: 'robin@example.com', tokenFile: '.local/mail/work.json' },
    { id: 'box', short: 'B', provider: 'imap', address: 'robin@example.net', passwordFile: '.local/mail/box.pass',
      imap: { host: 'imap.example.net', port: 993, tls: 'implicit' }, smtp: { host: 'smtp.example.net', port: 465, tls: 'implicit' } },
  ] } });
  await mailToken(root, 'work', 'robin@example.com');
  const mailBefore = await readFile(join(root, '.local/mail/work.json'), 'utf8');
  let grant = ALL.join(' '), primary = { id: 'robin@example.com' }, primaryStatus = 200, consentUrl;
  const transport = async (url, init = {}) => {
    if (String(url) === TOKEN_URL) {
      const form = new URLSearchParams(init.body.toString());
      assert.equal(form.get('client_id'), 'fixture-client');
      return json({ access_token: 'fixture-access', refresh_token: 'fixture-refresh', scope: grant });
    }
    assert.match(String(url), /\/calendar\/v3\/users\/me\/calendarList\/primary\?fields=id$/);
    return json(primary, primaryStatus);
  };
  // The 'browser' answers the loopback listener as Google would.
  const openBrowser = async href => {
    consentUrl = new URL(href);
    const back = new URL(consentUrl.searchParams.get('redirect_uri'));
    back.search = new URLSearchParams({ code: 'fixture-code', state: consentUrl.searchParams.get('state') }).toString();
    await fetch(back);
  };
  const logs = [];
  const run = args => connectCalendar(args, { root, transport, openBrowser, timeoutMs: 5000, log: line => logs.push(line) });
  await assert.rejects(run(['--account']), /Usage/);
  await assert.rejects(run(['--account', 'nobody']), /No mail account named nobody/);
  await assert.rejects(run(['--account', 'box']), /IMAP account/);
  await run(['--account', 'work']);
  assert.deepEqual(consentUrl.searchParams.get('scope').split(' '), ALL);
  assert.equal(consentUrl.searchParams.get('code_challenge_method'), 'S256');
  const saved = JSON.parse(await readFile(calendarTokenFile(root, 'work'), 'utf8'));
  assert.deepEqual([saved.account, saved.scopes, saved.refresh_token, saved.oauthClient.client_id], ['robin@example.com', ALL, 'fixture-refresh', 'fixture-client']);
  assert.match(logs.at(-1), /read, and add the events you review/);
  assert.equal(await readFile(join(root, '.local/mail/work.json'), 'utf8'), mailBefore, 'the mail token is not written');
  // Read only when the add box was unticked.
  grant = [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read].join(' ');
  await run(['--account', 'work']);
  assert.match(logs.at(-1), /read only/);
  // Reading unticked: refused, the earlier file stays.
  grant = CALENDAR_SCOPES.add;
  await assert.rejects(run(['--account', 'work']), /did not grant calendar reading/);
  // Another Google account, and the API off in the project: nothing saved.
  grant = ALL.join(' ');
  primary = { id: 'someone.else@example.org' };
  await assert.rejects(run(['--account', 'work']), /different Google account/);
  primary = { error: { code: 403, errors: [{ reason: 'accessNotConfigured' }] } };
  primaryStatus = 403;
  await assert.rejects(run(['--account', 'work']), /Calendar API is off/);
  assert.deepEqual(JSON.parse(await readFile(calendarTokenFile(root, 'work'), 'utf8')).scopes, [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read]);
  await run(['--account', 'work', '--disconnect']);
  await assert.rejects(readFile(calendarTokenFile(root, 'work')), { code: 'ENOENT' });
  assert.equal(await readFile(join(root, '.local/mail/work.json'), 'utf8'), mailBefore);
});

test('GET /api/ai/calendar/context serves read-only events for phone OpenRouter chats behind token and host', async t => {
  const root = tempDir(t);
  const google = fakeGoogle({ events: { 'robin@example.com': [[
    { id: 'e1', summary: 'Design review', start: at('2026-12-03T14:00:00+08:00'), end: at('2026-12-03T15:00:00+08:00') }]] } });
  const { get, call } = await bridgeWith(t, root, google, []);
  assert.equal((await call('/api/ai/calendar/context?zone=Asia/Hong_Kong', { token: '' })).status, 401);
  assert.equal((await call('/api/ai/calendar/context?zone=Asia/Hong_Kong', { host: 'public.example.test' })).status, 403);
  assert.equal((await get('/api/ai/calendar/context?zone=Not/AZone')).status, 400);
  // Nothing connected yet -> 409 calendar not connected.
  const empty = await get('/api/ai/calendar/context?zone=Asia/Hong_Kong');
  assert.equal(empty.status, 409);
  assert.equal(empty.data.error, 'calendar not connected');
  // Connected -> returns read-only event text + rules (no write targets, no hud-event block instructions).
  await calendarToken(root, 'work', 'robin@example.com', ALL);
  const res = await get('/api/ai/calendar/context?zone=Europe/Zurich');
  assert.equal(res.status, 200);
  assert.equal(res.data.zone, 'Europe/Zurich');
  assert.equal(res.data.count, 1);
  assert.match(res.data.text, /Design review/);
  assert.match(res.data.text, /none \(adding events is not allowed/);
  assert.doesNotMatch(res.data.rules, /hud-event/);
});
