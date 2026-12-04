// HUD Desk Personal (2026-12-04; bridge/widget.mjs, personal/widget/, scripts/build-personal.mjs, app/src/widget-key.ts,
// docs/personal-build.md): the Dashboard Widget routes and the notification queue at the HTTP level, the Widget
// files against Even's documented limits, the personal pack's manifest and the phone page's key step.
// Invented values only: the example.test origin, a made-up glasses serial, fake session rows and events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { createBridge } from '../bridge/server.mjs';
import { DISPLAY_FIELDS, WIDGET_LIMITS, WIDGET_STORAGE_KEY, WIDGET_ZONE_KEY, displayStrings, eventWhen, fitBytes, fitUnits,
  readWidgetConfig, snHash } from '../bridge/widget.mjs';
import { PERSONAL_MIN_APP_VERSION, PERSONAL_NAME, PERSONAL_PACKAGE_ID, personalAppJson, personalManifest, personalOrigin } from '../scripts/build-personal.mjs';

const HOST = 'bridge.example.test';
const ORIGIN = 'https://bridge.example.test:8443';
const TOKEN = 'widget-fixture-token';
const SN = 'EXAMPLE-G2-SN-0001';
const OTHER_SN = 'EXAMPLE-G2-SN-0002';
// Fri 4 Dec 2026, 14:00 in Hong Kong (06:00 UTC).
const T0 = Date.UTC(2026, 11, 4, 6, 0);
const HK = 'Asia/Hong_Kong';
const root = new URL('../', import.meta.url);
const readJson = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const utf8 = text => Buffer.byteLength(text, 'utf8');

function call(port, method, path, { headers = {}, body, host = `${HOST}:8443` } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = httpRequest({ host: '127.0.0.1', port, path, method, headers: { host, ...headers,
      ...(data ? { 'content-type': 'application/json; charset=utf-8', 'content-length': data.length } : {}) } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    req.end(data ?? undefined);
  });
}

// A bridge on a random port with the Widget on (or off), its own key file and state folder, a fixed clock and
// fake sources. threads defaults to an empty Orca listing, so no test runs the real orca CLI.
async function bridge(t, { enabled = true, sources = {}, settings = {}, budgetMs } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hud-widget-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const logs = [];
  const clock = { now: T0 };
  const keyFile = join(dir, 'widget-key'), state = join(dir, 'state');
  const server = createBridge({ token: TOKEN, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false },
    localAgentsConfig: false, privateHosts: [HOST], widgetConfig: { enabled, ...settings },
    widgetOptions: { keyFile, dir: state, now: () => clock.now, log: line => logs.push(line), zone: () => 'UTC',
      ...(budgetMs && { budgetMs, notifyBudgetMs: budgetMs }), sources: { threads: async () => [], ...sources } } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const port = server.address().port;
  const auth = { authorization: `Bearer ${TOKEN}` };
  return {
    dir, keyFile, state, logs, clock, port,
    call: (method, path, options) => call(port, method, path, options),
    key: async () => (await call(port, 'GET', '/api/widget/key', { headers: auth })).json.key,
    capabilities: async () => (await call(port, 'GET', '/api/capabilities', { headers: auth })).json,
    data: (key, { sn, tz } = {}) => call(port, 'GET', `/api/widget?${new URLSearchParams({ key, ...(tz && { tz }) })}`,
      { headers: sn ? { 'x-evenhub-device-sn': sn } : {} }),
    notify: (receivedIds, sn = SN) => call(port, 'POST', '/api/notify', { body: { receivedIds },
      headers: { accept: 'application/json', 'x-evenhub-plugin-version': '1.0.0', ...(sn && { 'x-evenhub-device-sn': sn }) } }),
  };
}

const row = (handle, fields) => ({ handle, title: `Session ${handle}`, agent: 'claude', workspaceLabel: 'demo-repo', state: 'idle', ...fields });

test('off (the default): the three routes answer 404, no key, no state, no capability', async t => {
  assert.equal(readJson('bridge/config.json').widget.enabled, false, 'the tracked default stays off');
  assert.equal(readJson('bridge/config.json').widget.notifyWithoutSn, false);
  for (const value of [undefined, null, {}, { enabled: 'true' }, { enabled: 1 }, []]) assert.equal(readWidgetConfig(value), null);
  assert.deepEqual(readWidgetConfig({ enabled: true }),
    { notifyWithoutSn: false, queueSize: 50, expiryMinutes: 120, calendarMinutes: 10 });
  assert.deepEqual(readWidgetConfig({ enabled: true, notifyWithoutSn: 'true', queueSize: 0, expiryMinutes: 'x', calendarMinutes: 0 }),
    { notifyWithoutSn: false, queueSize: 50, expiryMinutes: 120, calendarMinutes: 0 });
  const b = await bridge(t, { enabled: false });
  assert.equal((await b.data('A'.repeat(32))).status, 404);
  assert.equal((await b.notify([])).status, 404);
  assert.equal((await b.call('GET', '/api/widget/key', { headers: { authorization: `Bearer ${TOKEN}` } })).status, 404);
  assert.equal((await b.call('GET', '/api/widget/key')).status, 401, 'the key route still wants the pairing token');
  assert.equal((await b.capabilities()).widget, undefined);
  assert.equal(existsSync(b.keyFile), false, 'no key');
  assert.equal(existsSync(b.state), false, 'no device list');
});

test('the key: required, wrong and right; the pairing token never opens the data route; no-store', async t => {
  const b = await bridge(t);
  assert.equal((await b.capabilities()).widget, true);
  assert.equal(existsSync(b.keyFile), false, 'made on first request, not at start');
  const missing = await b.call('GET', '/api/widget');
  assert.equal(missing.status, 401);
  assert.equal(missing.headers['cache-control'], 'no-store');
  assert.equal((await b.call('GET', '/api/widget/key')).status, 401, 'no token');
  assert.equal((await b.call('GET', '/api/widget/key', { headers: { authorization: 'Bearer wrong' } })).status, 401);
  const answer = await b.call('GET', '/api/widget/key', { headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(answer.status, 200);
  assert.equal(answer.headers['cache-control'], 'no-store');
  assert.match(answer.json.key, /^[A-Za-z0-9_-]{32}$/);
  assert.deepEqual([answer.json.storageKey, answer.json.zoneKey], [WIDGET_STORAGE_KEY, WIDGET_ZONE_KEY]);
  assert.equal(readFileSync(b.keyFile, 'utf8'), answer.json.key);
  assert.equal(await b.key(), answer.json.key, 'kept');
  const key = answer.json.key;
  for (const wrong of [TOKEN, '', key.slice(1), `${key}x`, key.replace(/^./, c => (c === 'A' ? 'B' : 'A'))]) {
    const response = await b.data(wrong);
    assert.equal(response.status, 401, wrong);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  const right = await b.data(key);
  assert.equal(right.status, 200);
  assert.equal(right.headers['cache-control'], 'no-store');
  assert.match(right.headers['content-type'], /^application\/json/);
  assert.deepEqual(Object.keys(right.json), DISPLAY_FIELDS);
  // The private-host gate of the mail and chat routes applies, and a Cloudflare tunnel is refused.
  assert.equal((await b.call('GET', `/api/widget?key=${key}`, { host: 'other.example.test' })).status, 403);
  assert.equal((await b.call('GET', `/api/widget?key=${key}`, { headers: { 'cf-ray': 'x' } })).status, 403);
  assert.equal((await b.call('POST', `/api/widget?key=${key}`, { body: {} })).status, 405);
  for (const line of b.logs) {
    assert.doesNotMatch(line, new RegExp(key), 'the key never in a log line');
    assert.doesNotMatch(line, new RegExp(TOKEN));
  }
});

test('display strings: counts, titles and times, a dash per missing or failed source, every field within 512 bytes', async t => {
  const rows = [
    row('term_a', { title: 'Fix the login page', needsYouAt: T0 - 60_000, state: 'unknown' }),
    row('term_b', { title: 'Write the release notes', agent: 'codex', finishedAt: T0 - 120_000 }),
    row('term_c', { title: 'Run the tests', state: 'busy' }),
    row('term_d', { title: 'An old idle session' }),
  ];
  const events = [
    { title: 'Design review', startAt: Date.UTC(2026, 11, 4, 7, 0), endAt: Date.UTC(2026, 11, 4, 8, 0) },
    { title: 'Team call', startAt: Date.UTC(2026, 11, 7, 1, 0), endAt: Date.UTC(2026, 11, 7, 2, 0) },
    { title: 'Dentist', startAt: Date.UTC(2026, 11, 15, 2, 30), endAt: Date.UTC(2026, 11, 15, 3, 30) },
  ];
  let asked;
  const b = await bridge(t, { sources: {
    threads: async () => rows, chatUnread: async () => 3, mailUnread: async () => { throw new Error('mailbox down'); },
    calendar: { upcoming: async options => { asked = options; return events; } },
  } });
  const key = await b.key();
  const { json } = await b.data(key, { tz: HK });
  assert.deepEqual(asked, { zone: HK, at: T0, count: 3 });
  assert.deepEqual(json, {
    head: 'HUD Desk · 14:00',
    agents: 'Agents: 2 waiting, 1 running',
    inbox: 'Chats 3 · Mail -',
    next: 'Next: 15:00 Design review',
    waiting: 'Input: Fix the login page\nDone: Write the release notes',
    events: '15:00 Design review\nMon 09:00 Team call\n15 Dec 10:30 Dentist',
  });
  // An unknown zone falls back to the PC's (UTC here).
  assert.equal((await b.data(key, { tz: 'Not/AZone' })).json.head, 'HUD Desk · 06:00');

  const bare = await bridge(t, { sources: { threads: async () => null } });
  assert.deepEqual((await bare.data(await bare.key())).json, {
    head: 'HUD Desk · 06:00', agents: 'Agents: -', inbox: 'Chats - · Mail -', next: 'Next: -', waiting: 'Agents: -', events: 'Calendar: -',
  });
  // A source that never answers costs at most the budget and shows a dash.
  const slow = await bridge(t, { budgetMs: 150, sources: { threads: () => new Promise(() => {}), chatUnread: async () => 0 } });
  const started = Date.now();
  const late = (await slow.data(await slow.key())).json;
  assert.ok(Date.now() - started < 3_000);
  assert.equal(late.agents, 'Agents: -');
  assert.equal(late.inbox, 'Chats 0 · Mail -');

  // Worst cases: 60 waiting sessions with long multi-byte titles, control characters and emoji; long event titles.
  const long = '会議の議題と予算の確認 🧪 '.repeat(40) + '\u0007\u2028tail';
  const many = Array.from({ length: 60 }, (_, i) => row(`term_${i}`, { title: long, needsYouAt: T0 - i }));
  const huge = displayStrings({ at: T0, zone: HK, rows: many, chats: 12_345, mails: 0,
    events: Array.from({ length: 3 }, (_, i) => ({ title: long, startAt: T0 + (i + 1) * 3_600_000, endAt: T0 + (i + 2) * 3_600_000 })) });
  for (const name of DISPLAY_FIELDS) {
    assert.ok(utf8(huge[name]) <= WIDGET_LIMITS.refreshBytes, `${name}: ${utf8(huge[name])} bytes`);
    assert.doesNotMatch(huge[name], /[\u0000-\u0009\u000b-\u001f\u2028\u2029]/, `${name}: one line per entry`);
    assert.equal(huge[name], huge[name].normalize(), 'whole code points (no broken surrogate pair)');
    assert.doesNotMatch(huge[name], /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/);
  }
  assert.equal(huge.waiting.split('\n').length, 3, 'at most three waiting sessions');
  assert.equal(huge.events.split('\n').length, 3);
});

test('text limits: byte and unit cuts keep whole code points', () => {
  assert.equal(fitBytes('abc', 3), 'abc');
  assert.equal(fitBytes('abcdef', 5), 'ab…');
  assert.equal(fitBytes('🧪🧪🧪', 8), '🧪…');
  assert.ok(utf8(fitBytes('é'.repeat(400), 512)) <= 512);
  assert.equal(fitUnits('🧪'.repeat(60), 100), '🧪'.repeat(49) + '…');
  assert.equal(fitUnits('x'.repeat(100), 100), 'x'.repeat(100));
  assert.equal(eventWhen(Date.UTC(2026, 11, 4, 7, 0), T0, HK), '15:00');
  assert.equal(eventWhen(Date.UTC(2026, 11, 5, 1, 0), T0, HK), 'Sat 09:00');
  assert.equal(eventWhen(Date.UTC(2026, 11, 11, 1, 0), T0, HK), '11 Dec 09:00');
});

test('glasses binding: a data request with a valid key binds the SN (hash only, never logged in full)', async t => {
  let looked = 0;
  const b = await bridge(t, { sources: { threads: async () => { looked++; return []; } } });
  const key = await b.key();
  // Without a valid key, an SN binds nothing.
  assert.equal((await b.data('B'.repeat(32), { sn: SN })).status, 401);
  assert.equal(existsSync(join(b.state, 'devices.json')), false);
  // An unbound SN gets no notification and costs no look at the sources.
  looked = 0;
  const unbound = await b.notify([], SN);
  assert.deepEqual(unbound.json, { notification: { available: false } });
  assert.equal(unbound.headers['cache-control'], 'no-store');
  assert.equal(looked, 0);
  assert.equal((await b.data(key, { sn: SN })).status, 200);
  const saved = readFileSync(join(b.state, 'devices.json'), 'utf8');
  assert.ok(saved.includes(snHash(SN)));
  assert.ok(!saved.includes(SN), 'the SN itself is not stored');
  assert.deepEqual((await b.notify([], OTHER_SN)).json, { notification: { available: false } }, 'another pair of glasses stays unbound');
  assert.deepEqual((await b.notify([], null)).json, { notification: { available: false } }, 'no SN header');
  // A malformed SN header is ignored (spaces, too long).
  assert.equal((await b.data(key, { sn: 'has space' })).status, 200);
  assert.equal((await b.data(key, { sn: 'x'.repeat(200) })).status, 200);
  assert.deepEqual(JSON.parse(readFileSync(join(b.state, 'devices.json'), 'utf8')).devices.map(d => d.sn), [snHash(SN)]);
  const logs = b.logs.join('\n');
  assert.ok(logs.includes(`sn#${snHash(SN).slice(0, 8)}`));
  assert.ok(!logs.includes(SN) && !logs.includes(OTHER_SN), 'never the SN in full');

  // A device list that cannot be written costs the binding, not the card's data; the next request tries again.
  const blocked = await bridge(t);
  writeFileSync(blocked.state, 'a file where the folder should be');
  const blockedKey = await blocked.key();
  assert.equal((await blocked.data(blockedKey, { sn: SN })).status, 200);
  assert.deepEqual((await blocked.notify([])).json, { notification: { available: false } }, 'not bound');
  rmSync(blocked.state);
  assert.equal((await blocked.data(blockedKey, { sn: SN })).status, 200);
  assert.ok(readFileSync(join(blocked.state, 'devices.json'), 'utf8').includes(snHash(SN)), 'bound on the retry');
});

test('widget diagnostics: sorted EvenHub header names, package version and invalid SN length on both routes', async t => {
  const b = await bridge(t);
  const key = await b.key();
  const invalidSn = 'invalid serial';
  const headers = {
    'X-EvenHub-Zeta': 'ignored-zeta-value',
    'X-EvenHub-Plugin-Version': '1.0.173',
    'X-EvenHub-Device-SN': invalidSn,
    'X-EvenHub-Alpha': 'ignored-alpha-value',
    'X-Other': 'ignored-other-value',
  };
  assert.equal((await b.call('GET', `/api/widget?key=${key}&unused=ignored-query-value`, { headers })).status, 200);
  assert.deepEqual((await b.call('POST', '/api/notify', { headers, body: { receivedIds: [] } })).json,
    { notification: { available: false } });
  const suffix = `headers=x-evenhub-alpha,x-evenhub-device-sn,x-evenhub-plugin-version,x-evenhub-zeta version=1.0.173 sn invalid len=${invalidSn.length} 0ms`;
  assert.deepEqual(b.logs.slice(-2), [
    `[widget] GET /api/widget 200 ${suffix}`,
    `[widget] POST /api/notify 200 no sn ${suffix}`,
  ]);
  await b.call('POST', '/api/notify', {
    headers: { 'X-EvenHub-Plugin-Version': 'ignored-malformed-version' },
    body: { receivedIds: [] },
  });
  assert.equal(b.logs.at(-1), '[widget] POST /api/notify 200 no sn headers=x-evenhub-plugin-version 0ms');
});

test('glasses binding: surrounding whitespace does not change an alphanumeric serial', async t => {
  const b = await bridge(t);
  const serial = 'ExampleG200001';
  const padded = `\xa0${serial}\xa0`; // Node can forward nonbreaking spaces without stripping them.
  assert.equal((await b.data(await b.key(), { sn: padded })).status, 200);
  const saved = JSON.parse(readFileSync(join(b.state, 'devices.json'), 'utf8'));
  assert.deepEqual(saved.devices.map(device => device.sn), [snHash(serial)]);
  assert.equal((await b.notify([], padded)).status, 200);
  assert.match(b.logs.at(-1), new RegExp(`sn#${snHash(serial).slice(0, 8)} acked=0`));
});

test('notify: head without removal, acknowledgement, replays, unknown ids, stale and closed sessions, bad bodies', async t => {
  let rows = [row('term_old', { needsYouAt: T0 - 5_000 })];
  const b = await bridge(t, { sources: { threads: async () => rows } });
  const key = await b.key();
  await b.data(key, { sn: SN, tz: HK });
  // A session already waiting when the bridge started is not announced.
  let answer = await b.notify([]);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers['cache-control'], 'no-store');
  assert.equal(answer.headers.location, undefined, 'never a redirect');
  assert.deepEqual(answer.json, { notification: { available: false } });

  // A session that goes from working to waiting for input.
  rows = [row('term_old', { needsYouAt: T0 - 5_000 }), row('term_a', { state: 'busy' })];
  await b.notify([]);
  b.clock.now = T0 + 60_000;
  rows = [row('term_old', { needsYouAt: T0 - 5_000 }), row('term_a', { title: 'Fix the login page', state: 'unknown', needsYouAt: T0 + 30_000 })];
  answer = await b.notify([]);
  const first = answer.json.notification;
  assert.equal(first.available, true);
  assert.match(first.id, /^agent-[0-9a-f]{24}$/);
  assert.equal(first.title, 'Fix the login page');
  assert.equal(first.description, 'Claude needs your input · demo-repo');
  // The head stays until acknowledged; an unknown or malformed id is harmless.
  assert.deepEqual((await b.notify([])).json.notification, first);
  assert.deepEqual((await b.notify(['unknown-id', 'x'.repeat(300), 42, null])).json.notification, first);
  // Acknowledged: gone. Acknowledged again (a replayed POST): still fine.
  assert.deepEqual((await b.notify([first.id])).json, { notification: { available: false } });
  assert.deepEqual((await b.notify([first.id])).json, { notification: { available: false } });
  // The same session state seen again is not queued again (a replayed event).
  assert.deepEqual((await b.notify([])).json, { notification: { available: false } });

  // A finished turn, then working again before delivery: the stale notice is dropped.
  b.clock.now = T0 + 120_000;
  rows = [row('term_a', { title: 'Fix the login page', state: 'idle', finishedAt: T0 + 100_000 })];
  const done = (await b.notify([])).json.notification;
  assert.equal(done.description, 'Claude finished, waiting for you · demo-repo');
  assert.notEqual(done.id, first.id);
  rows = [row('term_a', { title: 'Fix the login page', state: 'busy' })];
  assert.deepEqual((await b.notify([])).json, { notification: { available: false } });
  // A closed session takes its notice with it.
  b.clock.now = T0 + 180_000;
  rows = [row('term_a', { needsYouAt: T0 + 170_000 })];
  assert.equal((await b.notify([])).json.notification.available, true);
  rows = [];
  assert.deepEqual((await b.notify([])).json, { notification: { available: false } });
  // Orca not answering (null) keeps the queue as it is.
  b.clock.now = T0 + 240_000;
  rows = [row('term_e', { needsYouAt: T0 + 230_000 })];
  const kept = (await b.notify([])).json.notification;
  rows = null;
  assert.deepEqual((await b.notify([])).json.notification, kept);

  // Bad bodies: 400 with no-store; GET is refused; nothing redirects.
  for (const body of ['{', '[]', '{"receivedIds":"x"}', '"text"']) {
    const bad = await b.call('POST', '/api/notify', { body, headers: { 'x-evenhub-device-sn': SN } });
    assert.equal(bad.status, 400, body);
    assert.equal(bad.headers['cache-control'], 'no-store');
  }
  assert.equal((await b.call('POST', '/api/notify', { body: '', headers: { 'x-evenhub-device-sn': SN } })).status, 200, 'an empty body reads as no ids');
  assert.equal((await b.call('GET', '/api/notify', { headers: { 'x-evenhub-device-sn': SN } })).status, 405);
  assert.equal((await b.call('POST', '/api/notify', { body: { receivedIds: [] }, host: 'other.example.test', headers: { 'x-evenhub-device-sn': SN } })).status, 403);
  const titles = ['Fix the login page', 'Session term_e'];
  for (const line of b.logs) for (const title of titles) assert.ok(!line.includes(title), 'no title in a log line');
});

test('notify without SN: the opt-in serves and deduplicates a queue while keeping other routes gated', async t => {
  const meeting = { title: 'Design review', startAt: T0 + 5 * 60_000, endAt: T0 + 65 * 60_000 };
  const sources = { calendar: { upcoming: async () => [meeting] } };
  const off = await bridge(t, { sources });
  const empty = { notification: { available: false } };
  assert.deepEqual((await off.notify([], null)).json, empty);

  const b = await bridge(t, { settings: { notifyWithoutSn: true }, sources });
  assert.equal((await b.data('B'.repeat(32))).status, 401);
  assert.equal((await b.call('POST', '/api/notify', { body: { receivedIds: [] }, host: 'other.example.test' })).status, 403);
  assert.deepEqual((await b.notify([], OTHER_SN)).json, empty, 'unbound valid SN cannot use the fallback');
  const head = (await b.notify([], null)).json.notification;
  assert.equal(head.available, true);
  assert.equal(head.title, meeting.title);
  assert.deepEqual((await b.notify([], 'invalid serial')).json.notification, head, 'invalid and missing SN share the head');
  assert.deepEqual((await b.notify([head.id], null)).json, empty);
  assert.deepEqual((await b.notify([head.id], null)).json, empty, 'replayed acknowledgement is harmless');
  assert.equal(existsSync(join(b.state, 'devices.json')), false);

  // Calendar discovery tries the same stable id every poll. A newly bound recipient still cannot see it.
  await b.data(await b.key(), { sn: SN });
  assert.deepEqual((await b.notify([], SN)).json, empty);
});

test('notify without SN: its first poll adds it to the all-recipient acknowledgement rule', async t => {
  let rows = [];
  const b = await bridge(t, { settings: { notifyWithoutSn: true }, sources: { threads: async () => rows } });
  const key = await b.key();
  const empty = { notification: { available: false } };
  await b.data(key, { sn: SN });

  b.clock.now = T0 + 10_000;
  rows = [row('term_before', { needsYouAt: T0 + 5_000 })];
  const before = (await b.notify([])).json.notification;
  assert.equal(before.available, true);
  assert.deepEqual((await b.notify([before.id])).json, empty);
  assert.deepEqual((await b.notify([], null)).json, empty, 'the no-SN poller did not count before its first poll');

  b.clock.now = T0 + 20_000;
  rows.push(row('term_after', { needsYouAt: T0 + 15_000 }));
  const after = (await b.notify([])).json.notification;
  assert.equal(after.available, true);
  assert.notEqual(after.id, before.id);
  assert.deepEqual((await b.notify([after.id])).json, empty);
  assert.deepEqual((await b.notify([], null)).json.notification, after, 'bound SN acknowledgement leaves the no-SN copy');
  assert.deepEqual((await b.notify([after.id], null)).json, empty);
  await b.data(key, { sn: OTHER_SN });
  assert.deepEqual((await b.notify([], OTHER_SN)).json, empty, 'all recipients acknowledged and the event left the queue');
});

for (const notifyWithoutSn of [false, true]) test(`notify (notifyWithoutSn=${notifyWithoutSn}): events expire, and the queue is bounded`, async t => {
  let rows = [];
  const b = await bridge(t, { settings: { notifyWithoutSn, expiryMinutes: 1, queueSize: 3 }, sources: { threads: async () => rows } });
  const sn = notifyWithoutSn ? null : SN;
  if (sn) await b.data(await b.key(), { sn });
  b.clock.now = T0 + 10_000;
  rows = [row('term_x', { needsYouAt: T0 + 5_000 })];
  assert.equal((await b.notify([], sn)).json.notification.available, true);
  b.clock.now = T0 + 10_000 + 60_000;
  assert.deepEqual((await b.notify([], sn)).json, { notification: { available: false } }, 'expired after a minute');

  b.clock.now = T0 + 200_000;
  rows = Array.from({ length: 5 }, (_, i) => row(`term_${i}`, { title: `Task ${i}`, needsYouAt: T0 + 190_000 + i }));
  const head = (await b.notify([], sn)).json.notification;
  assert.equal(head.title, 'Task 2', 'five new events, three kept: the two oldest went');
  const seen = [head.title];
  let next = head;
  for (let i = 0; i < 3; i++) {
    next = (await b.notify([next.id], sn)).json.notification;
    if (next.available) seen.push(next.title);
  }
  assert.deepEqual(seen, ['Task 2', 'Task 3', 'Task 4']);
  assert.deepEqual(next, { available: false });
});

test('notify: a calendar event starting within 10 minutes, once, until it starts', async t => {
  const meeting = { title: 'Design review', startAt: T0 + 5 * 60_000, endAt: T0 + 65 * 60_000 };
  const later = { title: 'Team call', startAt: T0 + 3 * 3_600_000, endAt: T0 + 4 * 3_600_000 };
  const b = await bridge(t, { sources: { calendar: { upcoming: async () => [meeting, later].filter(event => event.startAt > b.clock.now) } } });
  await b.data(await b.key(), { sn: SN, tz: HK });
  const soon = (await b.notify([])).json.notification;
  assert.deepEqual({ ...soon, id: undefined }, { available: true, id: undefined, title: 'Design review', description: 'Starts at 14:05' });
  assert.match(soon.id, /^cal-[0-9a-f]{24}$/);
  assert.deepEqual((await b.notify([soon.id])).json, { notification: { available: false } });
  assert.deepEqual((await b.notify([])).json, { notification: { available: false } }, 'acknowledged once, not queued again');
  // Unacknowledged past its start: dropped.
  const other = await bridge(t, { sources: { calendar: { upcoming: async () => [meeting].filter(event => event.startAt > other.clock.now) } } });
  await other.data(await other.key(), { sn: SN });
  assert.equal((await other.notify([])).json.notification.available, true);
  other.clock.now = meeting.startAt;
  assert.deepEqual((await other.notify([])).json, { notification: { available: false } });
  // calendarMinutes 0: no calendar notices.
  const off = await bridge(t, { settings: { calendarMinutes: 0 }, sources: { calendar: { upcoming: async () => [meeting] } } });
  await off.data(await off.key(), { sn: SN });
  assert.deepEqual((await off.notify([])).json, { notification: { available: false } });
});

test('Widget files: counts, ids, names, bounds, heights in multiples of 28, bindings and storage keys', () => {
  const layout = readJson('personal/widget/layout.json');
  const manifest = readJson('personal/widget/manifest.json');
  const fixture = readJson('personal/widget/fixture.json');
  const views = { card: [352, 288], expanded: [576, 288] };
  const names = new Set();
  for (const [view, [width, height]] of Object.entries(views)) {
    const { textObject, imageObject, containerTotalNum } = layout[view];
    assert.ok(textObject.length >= 1 && textObject.length <= 8, `${view}: 1 to 8 text containers`);
    assert.ok(imageObject.length <= 4, `${view}: at most 4 images`);
    assert.equal(containerTotalNum, textObject.length + imageObject.length);
    const all = [...textObject, ...imageObject];
    assert.equal(new Set(all.map(c => c.containerID)).size, all.length, `${view}: unique ids`);
    assert.equal(new Set(all.map(c => c.containerName)).size, all.length, `${view}: unique names`);
    for (const c of textObject) {
      assert.ok(c.containerName && c.xPosition >= 0 && c.yPosition >= 0, `${view}.${c.containerName}`);
      assert.ok(c.xPosition + c.width <= width && c.yPosition + c.height <= height, `${view}.${c.containerName} inside the view`);
      assert.equal(c.height % 28, 0, `${view}.${c.containerName}: a height in whole lines of 28`);
      assert.ok(utf8(c.content) <= WIDGET_LIMITS.initialBytes, 'initial text within 32 bytes');
      names.add(c.containerName);
    }
    for (const c of imageObject) assert.ok(c.width >= 1 && c.width <= 100 && c.height >= 1 && c.height <= 100);
  }
  assert.deepEqual([...names].sort(), [...DISPLAY_FIELDS].sort(), 'each display field has a container');
  // The data request: GET, equal compatibility fields, the key and zone from the storage keys the app writes.
  assert.equal(manifest.layout, 'layout.json');
  assert.equal(manifest.data.request.method, 'GET');
  assert.equal(manifest.data.endpoint, manifest.data.request.url);
  assert.equal(manifest.data.interval, manifest.interval.seconds);
  assert.ok(manifest.data.interval >= 60 && manifest.notify.interval >= 60);
  assert.deepEqual(Object.keys(manifest.notify).sort(), ['endpoint', 'interval']);
  assert.equal(manifest.timer, undefined);
  assert.equal(manifest.endpoint_notif, undefined);
  assert.deepEqual(manifest.config.key.source, { localStorage: WIDGET_STORAGE_KEY });
  assert.equal(manifest.config.key.required, true);
  assert.deepEqual(manifest.config.tz.source, { localStorage: WIDGET_ZONE_KEY });
  assert.deepEqual(manifest.data.request.query, { key: { from: 'config.key' }, tz: { from: 'config.tz' } });
  assert.deepEqual(manifest.data.responseMap, Object.fromEntries(DISPLAY_FIELDS.map(name => [name, `$.${name}`])));
  assert.deepEqual(manifest.bindings, Object.fromEntries(DISPLAY_FIELDS.map(name => [name, { from: `data.${name}` }])));
  for (const sample of [manifest.defaultData, fixture]) {
    assert.deepEqual(Object.keys(sample.response), DISPLAY_FIELDS);
    for (const value of Object.values(sample.response)) assert.ok(utf8(value) <= WIDGET_LIMITS.refreshBytes);
    assert.deepEqual(Object.keys(sample.config), ['key', 'tz']);
  }
  // The template has a placeholder origin only; the real one is written at pack time.
  const urls = JSON.stringify(manifest).match(/https?:\/\/[^"]+/g);
  assert.ok(urls.length === 3 && urls.every(url => url.startsWith('https://bridge.example.invalid/')), urls.join());
  // The same storage names in the bridge, the manifest and the phone page.
  const app = readFileSync(new URL('app/src/widget-key.ts', root), 'utf8');
  assert.ok(app.includes(`WIDGET_STORAGE_KEY = '${WIDGET_STORAGE_KEY}'`) && app.includes(`WIDGET_ZONE_KEY = '${WIDGET_ZONE_KEY}'`));
});

test('personal pack: both endpoint pairs equal, notify present, only the given origin; its own id and name', t => {
  const template = readJson('personal/widget/manifest.json');
  const manifest = personalManifest(template, ORIGIN);
  assert.equal(manifest.data.endpoint, `${ORIGIN}/api/widget`);
  assert.equal(manifest.data.request.url, manifest.data.endpoint);
  assert.equal(manifest.interval.seconds, manifest.data.interval);
  assert.deepEqual(manifest.notify, { interval: template.notify.interval, endpoint: `${ORIGIN}/api/notify` });
  const text = JSON.stringify(manifest);
  assert.ok(!text.includes('example.invalid'), 'no placeholder left');
  assert.ok(text.match(/https?:\/\/[^"]+/g).every(url => url.startsWith(`${ORIGIN}/`)), 'no other host');
  assert.equal(template.data.endpoint, 'https://bridge.example.invalid/api/widget', 'the template is not changed');

  const app = readJson('app/app.json');
  const personal = personalAppJson(app);
  assert.equal(personal.package_id, PERSONAL_PACKAGE_ID);
  assert.match(PERSONAL_PACKAGE_ID, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/, 'lowercase, no hyphens');
  assert.notEqual(PERSONAL_PACKAGE_ID, app.package_id);
  assert.equal(personal.name, PERSONAL_NAME);
  for (const field of ['version', 'min_sdk_version', 'entrypoint', 'permissions', 'supported_languages', 'edition']) {
    assert.deepEqual(personal[field], app[field], field);
  }
  // Widgets need Even App 2.5.0+: the personal package pins it; the store package keeps its own floor.
  assert.equal(personal.min_app_version, PERSONAL_MIN_APP_VERSION);
  assert.equal(PERSONAL_MIN_APP_VERSION, '2.5.0');
  assert.notEqual(app.min_app_version, PERSONAL_MIN_APP_VERSION, 'the store package is not raised');
  assert.equal(app.package_id, 'com.eugene8080.orcaglass', 'the store package keeps its id');

  // The origin: the environment first, then .local/personal.json; https with no path; a clear message otherwise.
  const dir = mkdtempSync(join(tmpdir(), 'hud-personal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'personal.json');
  assert.throws(() => personalOrigin({ env: {}, file }), /No bridge origin for HUD Desk Personal/);
  writeFileSync(file, JSON.stringify({ origin: ORIGIN }));
  assert.equal(personalOrigin({ env: {}, file }), ORIGIN);
  assert.equal(personalOrigin({ env: { ORCA_GLASS_PERSONAL_ORIGIN: 'https://other.example.test' }, file }), 'https://other.example.test');
  for (const bad of ['http://bridge.example.test:8443', `${ORIGIN}/`, `${ORIGIN}/api`, 'https://user:pw@bridge.example.test', 'bridge.example.test', 'https://bridge.example.test:443']) {
    assert.throws(() => personalOrigin({ env: { ORCA_GLASS_PERSONAL_ORIGIN: bad }, file }), /https origin|not a URL/, bad);
  }
  writeFileSync(file, '{');
  assert.throws(() => personalOrigin({ env: {}, file }), /not valid JSON/);
});

test('the store build has no widget: the template is outside app/, and app/dist has no widget/ folder', () => {
  assert.equal(existsSync(new URL('app/public/widget', root)), false);
  assert.ok(existsSync(new URL('personal/widget/manifest.json', root)));
  const vite = readFileSync(new URL('app/vite.config.ts', root), 'utf8');
  assert.doesNotMatch(vite, /personal|widget/i, 'the store build copies nothing from personal/');
  assert.doesNotMatch(readFileSync(new URL('scripts/build-beta.mjs', root), 'utf8'), /personal|widget/i);
  // Checked when a build exists (npm --prefix app run build; npm run personal:pack copies dist before it adds widget/).
  if (existsSync(new URL('app/dist/index.html', root))) assert.equal(existsSync(new URL('app/dist/widget', root)), false);
});

test('phone page: the key is stored only when offered, checked, and read back', async () => {
  const source = ts.transpileModule(readFileSync(new URL('app/src/widget-key.ts', root), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(source, { exports });
  const { syncWidgetKey } = exports;
  const KEY = 'k'.repeat(32);
  const answer = (over = {}) => async () => ({ key: KEY, storageKey: 'hudWidgetKey', zoneKey: 'hudWidgetZone', ...over });
  const store = (initial = {}, { result = true, drop = false } = {}) => {
    const values = new Map(Object.entries(initial));
    const sets = [];
    return { values, sets, get: async name => values.get(name) ?? '', set: async (name, value) => { sets.push([name, value]); if (!drop) values.set(name, value); return result; } };
  };
  let fetched = 0;
  const s0 = store();
  assert.deepEqual({ ...await syncWidgetKey(false, async () => { fetched++; return {}; }, s0, HK) }, { result: 'off' });
  assert.equal(fetched, 0, 'no call while the bridge does not offer it');
  const s1 = store();
  assert.deepEqual({ ...await syncWidgetKey(true, answer(), s1, HK) }, { result: 'stored' });
  assert.deepEqual(s1.sets, [['hudWidgetKey', KEY], ['hudWidgetZone', HK]]);
  const s2 = store({ hudWidgetKey: KEY, hudWidgetZone: HK });
  assert.deepEqual({ ...await syncWidgetKey(true, answer(), s2, HK) }, { result: 'unchanged' });
  assert.deepEqual(s2.sets, []);
  assert.equal((await syncWidgetKey(true, answer(), store({}, { result: false }), HK)).result, 'failed');
  assert.match((await syncWidgetKey(true, answer(), store({}, { result: false }), HK)).reason, /returned false/);
  assert.match((await syncWidgetKey(true, answer(), store({}, { drop: true }), HK)).reason, /did not read back/);
  assert.match((await syncWidgetKey(true, answer({ key: 'short' }), store(), HK)).reason, /no valid key/);
  assert.match((await syncWidgetKey(true, answer({ storageKey: 'other' }), store(), HK)).reason, /storage keys/);
  assert.match((await syncWidgetKey(true, async () => { throw new Error('offline'); }, store(), HK)).reason, /offline/);
  const s3 = store();
  assert.equal((await syncWidgetKey(true, answer(), s3, 'bad zone!')).result, 'stored');
  assert.deepEqual(s3.sets, [['hudWidgetKey', KEY]], 'an odd zone is not written');
});
