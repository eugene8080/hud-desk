// Google Calendar in AI Chat, the app side (2026-12-02; app/src/ai-calendar.ts, app/src/phone-calendar.ts,
// docs/calendar.md): the helpers, the transcript's marks, the nine languages and the glasses widths (German
// widest), and the phone's two cards in linkedom. Invented people and calendars only; no bridge, no Google.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const ZONE = 'Asia/Hong_Kong';
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };
const { exports: i18n } = loadI18n();
// The phone's zone stands in as Hong Kong: Intl's default zone in these modules is fixed to it.
function HKDateTimeFormat(locale, options = {}) { return new Intl.DateTimeFormat(locale, { timeZone: ZONE, ...options }); }
HKDateTimeFormat.supportedLocalesOf = Intl.DateTimeFormat.supportedLocalesOf;
const HKIntl = Object.assign(Object.create(Intl), { DateTimeFormat: HKDateTimeFormat });
const cal = load('ai-calendar.ts', { require: () => i18n, TextEncoder, Intl: HKIntl });
const ai = load('ai-chat.ts', { require: name => name === './ai-calendar' ? cal : i18n });
const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
function inLang(lang, fn) {
  const before = i18n.getLang();
  i18n.setLang(lang);
  try { return fn(); } finally { i18n.setLang(before); }
}
async function inLangAsync(lang, fn) {
  const before = i18n.getLang();
  i18n.setLang(lang);
  try { return await fn(); } finally { i18n.setLang(before); }
}
const sampleEvent = (over = {}) => ({ id: 'e1', account: 'work', accountShort: 'W', calendar: 'robin@example.com', calendarName: 'Work',
  title: 'Dentist', allDay: false, start: '2026-12-03T15:00', end: '2026-12-03T16:00', timeZone: ZONE,
  startAt: Date.parse('2026-12-03T07:00:00Z'), endAt: Date.parse('2026-12-03T08:00:00Z'), status: 'proposed', ...over });
const utf8 = value => new TextEncoder().encode(value).length;

test('helpers: when, the event\'s own zone, the review lines, the transcript line, the refusals and errors', () => {
  inLang('en', () => {
    assert.deepEqual({ ...cal.eventWhen(sampleEvent(), ZONE) }, { date: 'Thu, 3 Dec 2026', time: '15:00–16:00' });
    // Past midnight; ending at midnight still reads as one day.
    const late = sampleEvent({ startAt: Date.parse('2026-12-04T14:00:00Z'), endAt: Date.parse('2026-12-04T17:00:00Z') });
    assert.equal(cal.eventWhen(late, ZONE).time, '22:00 – Sat 5 Dec 01:00');
    const toMidnight = sampleEvent({ startAt: Date.parse('2026-12-04T15:00:00Z'), endAt: Date.parse('2026-12-04T16:00:00Z') });
    assert.equal(cal.eventWhen(toMidnight, ZONE).time, '23:00–00:00');
    // All-day: names of days, never moved by a zone; the last day inclusive.
    const trip = sampleEvent({ allDay: true, start: '2026-12-10', end: '2026-12-12' });
    assert.deepEqual({ ...cal.eventWhen(trip, 'America/Los_Angeles') }, { date: 'Thu, 10 Dec 2026 – Sat, 12 Dec 2026', time: 'All day' });
    // The phone's zone by default; another zone moves the times.
    assert.equal(cal.eventWhen(sampleEvent()).time, '15:00–16:00');
    assert.equal(cal.eventWhen(sampleEvent(), 'Europe/Zurich').time, '08:00–09:00');
    assert.equal(cal.eventOwnZone(sampleEvent(), ZONE), '');
    assert.equal(cal.eventOwnZone(sampleEvent({ timeZone: 'Europe/Zurich', start: '2026-12-03T08:00', end: '2026-12-03T09:00' }), ZONE),
      'In Europe/Zurich: 08:00–09:00');
    assert.deepEqual([...cal.eventReviewLines(sampleEvent({ location: '12 Example Road', notes: 'Bring the card' }), ZONE)], [
      'Add to your calendar?', '', 'Dentist', 'Thu, 3 Dec 2026', '15:00–16:00', 'Calendar: Work (W)', 'Where: 12 Example Road', 'Notes: Bring the card']);
    assert.equal(cal.eventTranscriptLine(sampleEvent(), ZONE), '[Event] Dentist · Thu, 3 Dec 2026 15:00–16:00 · Work: to review');
    assert.equal(cal.eventTranscriptLine(sampleEvent({ status: 'added' }), ZONE), '[Event] Dentist · Thu, 3 Dec 2026 15:00–16:00 · Work: added');
    assert.equal(cal.eventTranscriptLine(trip, ZONE), '[Event] Dentist · Thu, 10 Dec 2026 – Sat, 12 Dec 2026 (All day) · Work: to review');
    assert.equal(cal.eventRefusedLine('end before start'), '[Event not offered: Ends before it starts]');
    assert.equal(cal.eventRefusedLine('date out of range'), '[Event not offered: Date not valid]');
    assert.equal(cal.eventRefusedLine('something new'), '[Event not offered: Incomplete event]');
    assert.equal(cal.calendarError('calendar api off'), 'The Google Calendar API is off in the Google project of this sign-in');
    assert.equal(cal.calendarError('already added'), 'Already added');
    assert.equal(cal.calendarError('Delivery uncertain. Reopen the thread before sending again.'), 'No answer from the PC; try again (the event is added only once)');
    assert.equal(cal.calendarError('teapot'), 'Google Calendar did not answer; try again');
    // The event to review: the newest still proposed.
    assert.equal(cal.pendingEvent([{ role: 'assistant', event: sampleEvent({ id: 'old' }) }, { role: 'assistant', event: sampleEvent({ id: 'new', status: 'added' }) }]).id, 'old');
    assert.equal(cal.pendingEvent([{ role: 'assistant', event: sampleEvent({ status: 'cancelled' }) }, { role: 'user', content: 'x' }]), null);
    assert.equal(cal.offsetLabel(ZONE), 'UTC+08:00');
    assert.equal(cal.offsetLabel('America/St_Johns', Date.parse('2026-12-02T00:00:00Z')), 'UTC-03:30');
  });
});

test('the review page stays within the native page in every language: notes first, then the place, then the title', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const long = sampleEvent({ title: 'Quarterly planning review with the regional teams '.repeat(4).slice(0, 200),
      location: '香港中環皇后大道中'.repeat(30), notes: 'Bring the printed agenda and the budget sheet. '.repeat(40).slice(0, 2000),
      timeZone: 'Europe/Zurich', start: '2026-12-03T08:00', end: '2026-12-03T09:00' });
    const lines = cal.eventReviewLines(long, ZONE);
    assert.ok(utf8(lines.join('\n')) <= cal.REVIEW_BYTES, `${lang}: ${utf8(lines.join('\n'))} bytes`);
    const { date, time } = cal.eventWhen(long, ZONE);
    for (const kept of [date, time, cal.eventOwnZone(long, ZONE), i18n.t('aiEventCalendar', 'Work (W)')]) assert.ok(lines.includes(kept), `${lang}: ${kept}`);
    assert.ok(lines[2].startsWith('Quarterly planning'), `${lang}: the title is kept longest`);
    // A short event is never cut.
    const short = cal.eventReviewLines(sampleEvent({ location: '12 Example Road', notes: 'Bring the card' }), ZONE);
    assert.ok(short.includes('Dentist') && short.some(line => line.endsWith('Bring the card')), lang);
  });
});

test('the transcript omits per-message [Calendar] prefixes, keeps event lines, and reports context sources once for the status bar', () => {
  inLang('en', () => {
    const chat = { engine: 'claude', calendar: true, history: [
      { role: 'user', content: 'What is on tomorrow?' }, { role: 'assistant', content: 'Nothing.' },
      { role: 'user', content: 'Add the dentist at 3', calendar: true }, { role: 'assistant', content: 'I can add it.', event: sampleEvent() },
      { role: 'user', content: 'And two at once', calendar: true }, { role: 'assistant', content: 'Here.', eventError: 'more than one event' },
      { role: 'user', content: 'Only the block', calendar: true }, { role: 'assistant', content: '', event: sampleEvent({ status: 'cancelled' }) },
    ], pending: 'Anything else?', pendingCalendar: true };
    assert.deepEqual(ai.aiTranscript(chat).text.split('\n\n'), [
      '/ What is on tomorrow?', '> Nothing.', '/ Add the dentist at 3',
      '> I can add it.\n[Event] Dentist · Thu, 3 Dec 2026 15:00–16:00 · Work: to review',
      '/ And two at once', '> Here.\n[Event not offered: More than one event]', '/ Only the block',
      '> [Event] Dentist · Thu, 3 Dec 2026 15:00–16:00 · Work: cancelled', '/ Anything else?']);
    assert.deepEqual([...ai.aiContextSources(chat)], ['calendar']);
    assert.equal(ai.aiContextLabel(ai.aiContextSources(chat)), 'Calendar');
    assert.deepEqual([...ai.aiContextSources({ calendar: true, mail: true })], ['calendar', 'mail']);
    assert.equal(ai.aiContextLabel(ai.aiContextSources({ calendar: true, mail: true })), 'Calendar+Mail');
    assert.deepEqual([...ai.aiContextSources({ mail: true })], ['mail']);
    assert.equal(ai.aiContextLabel(ai.aiContextSources({ mail: true })), 'Mail');
    assert.equal(ai.aiTranscript({ engine: 'claude', mail: true, history: [{ role: 'user', content: 'Check my inbox', mail: true }], pending: 'And chats?', pendingMail: true }).text,
      '/ Check my inbox\n\n/ And chats?');
    assert.deepEqual([...ai.aiContextSources({ calendar: false })], []);
    assert.equal(ai.aiContextLabel([]), '');
    assert.equal(ai.aiError('calendar not connected'), 'Calendar not connected: run npm run calendar:connect on the PC');
    assert.equal(ai.aiTurnFailure({ engine: 'gemini', error: 'calendar api off' }), 'Gemini: The Google Calendar API is off in the Google project of this sign-in');
    const auto = ai.aiTranscript({ engine: 'antigravity', history: [{ role: 'assistant', engine: 'antigravity',
      model: 'auto', content: 'Fixture answer', documentMode: 'relevant', autoModel: true }] }).text.split('\n');
    assert.match(auto[0], /^> Long document: .* \(model chosen by Antigravity\)$/);
    assert.equal(auto.at(-1), 'Antigravity · auto');
  });
  inLang('de', () => {
    const deChat = { engine: 'local', calendar: true, history: [{ role: 'user', content: 'Was steht an?', calendar: true }] };
    assert.equal(ai.aiTranscript(deChat).text, '/ Was steht an?');
    assert.equal(ai.aiContextLabel(ai.aiContextSources(deChat)), 'Kalender');
  });
});

// ---- Glasses widths, measured as tests/ui-languages.test.mjs measures them ----
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xa960 && c <= 0xa97f) || (c >= 0xac00 && c <= 0xd7a3) ||
  (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 21 : ARIAL[ch.codePointAt(0).toString(16)] ?? 21), 0);
const canvasDocument = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const text = load('text.ts', { TextEncoder });
const list = load('session-list.ts', { __APP_VERSION__: '1.0.156', TextEncoder, document: canvasDocument, require: name => name === './i18n' ? i18n : text });
const fine = load('fine-text.ts', { Uint8ClampedArray, require: name => ({ './i18n': i18n, './text': text,
  './fonts/glyphs': load('fonts/glyphs.ts'), './fonts/proportional': load('fonts/proportional.ts') })[name] });

test('glasses widths in nine languages: menu rows, the review instructions, status notes, German included', () => {
  const w = list.glassWidth;
  const HINT_ROW = 544 - 6;
  // A status-row note is written two cells in and must end before the hold hint and page counter.
  const noteRoom = () => 280 + 280 - 6 - w(`${i18n.t('hintTap')} ${i18n.t('pageCounter', 12, 34)}`) - w(' ') - 16;
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    // Long-press rows: 210 px and 32 bytes; 180 px, as the simulator cut a 209 px German row (2026-12-02).
    for (const label of ['aiCalendarOn', 'aiCalendarOff', 'aiEventReviewMenu', 'aiMailOn', 'aiMailOff'].map(key => i18n.t(key))) {
      expect(w(label) <= 180 && utf8(label) <= 32, `${lang}: menu '${label}' ${w(label)} px ${utf8(label)} B`);
    }
    // The review page's instruction row, native and in every pixel font.
    for (const hint of ['aiEventReviewHint', 'aiEventAdding', 'shareRetryHint'].map(key => i18n.t(key))) {
      expect(w(hint) <= HINT_ROW, `${lang}: hint '${hint}' ${w(hint)} px`);
      for (const font of fine.FINE_FONTS) {
        expect(fine.fineCells(hint, font) <= fine.fineLayout(font).columns - fine.fineCells(' ', font), `${lang} ${font}: '${hint}'`);
      }
    }
    for (const note of ['aiCalendarOn', 'aiCalendarOff', 'aiEventAddedNote', 'aiEventCancelledNote', 'aiEventAlreadyAdded', 'aiMailOn', 'aiMailOff'].map(key => i18n.t(key))) {
      expect(w(`  ${note}`) <= noteRoom(), `${lang}: note '${note}' ${w(`  ${note}`)} of ${noteRoom()} px`);
    }
    expect(w(cal.calendarMark()) <= 140, `${lang}: mark '${cal.calendarMark()}'`);
    // Status-bar context source + page counter fits to the right of Jarvis (230 px native) and in every pixel font.
    const statusTail = `${ai.aiContextLabel(['calendar'])} · ${i18n.t('pageCounter', 12, 34)}`;
    expect(w(statusTail) <= 230, `${lang}: status tail '${statusTail}' ${w(statusTail)} px`);
    for (const font of fine.FINE_FONTS) {
      expect(fine.fineCells(statusTail, font) <= fine.fineLayout(font).columns / 2, `${lang} ${font}: '${statusTail}'`);
    }
  });
  assert.deepEqual(problems, []);
  // The widest switch row is Japanese (5 wide characters), not German: every language stays inside 180 px.
  const offWidths = Object.fromEntries(LANGS.map(lang => [lang, inLang(lang, () => w(i18n.t('aiCalendarOff')))]));
  assert.ok(offWidths.de >= offWidths.en && Math.max(...Object.values(offWidths)) <= 180, JSON.stringify(offWidths));
});

// ---- The phone cards (app/src/phone-calendar.ts) ----
const { parseHTML } = createRequire(import.meta.url)('linkedom');
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
function phoneCards({ status, review = null }) {
  const { document } = parseHTML(INDEX);
  const make = document.createElement.bind(document);
  // linkedom's select has no settable value: a plain property stands in, as tests/sharing.test.mjs does.
  document.createElement = (tag, options) => {
    const element = make(tag, options);
    if (tag === 'select') { let value = ''; Object.defineProperty(element, 'value', { get: () => value, set: next => { value = String(next); }, configurable: true }); }
    return element;
  };
  document.getElementById('page-settings').hidden = false;
  const saved = [], clipboard = [], actions = [];
  const fakeApi = { ai: { calendar: async () => status, setCalendar: async patch => { saved.push(patch); return status; } } };
  const navigator = { clipboard: { writeText: async value => { clipboard.push(value); } } };
  const module = load('phone-calendar.ts', { document, navigator, TextEncoder, Intl: HKIntl, require: name => ({ './api': { api: fakeApi }, './i18n': i18n,
    './ai-calendar': cal, './pick-rows': load('pick-rows.ts', { document }) })[name] });
  const cards = module.createPhoneCalendar({ offered: () => true, review: () => review, settingsShown: () => true,
    add: async () => { actions.push('add'); }, cancel: async () => { actions.push('cancel'); } });
  return { cards, saved, clipboard, actions, $: id => document.getElementById(id),
    fire: (node, type) => node.dispatchEvent(new document.defaultView.Event(type)) };
}
const plain = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
const STATUS = { timeZone: ZONE, newChats: false, windowDays: { past: 7, ahead: 30 }, default: { account: 'work', calendar: 'robin@example.com' },
  accounts: [
    { id: 'work', short: 'W', address: 'robin@example.com', state: 'connected', canAdd: true, calendars: [
      { id: 'robin@example.com', name: 'Work', timeZone: ZONE, role: 'owner', primary: true, writable: true, shown: true },
      { id: 'holidays@group.calendar.example.com', name: 'Public holidays', timeZone: ZONE, role: 'reader', primary: false, writable: false, shown: true },
      { id: 'old@group.calendar.example.com', name: 'Old project', timeZone: ZONE, role: 'owner', primary: false, writable: true, shown: false },
    ] },
    { id: 'home', short: 'H', address: 'robin.home@example.org', state: 'not connected', canAdd: false, calendars: [], command: 'npm run calendar:connect -- --account home' },
    { id: 'side', short: 'S', address: 'robin.side@example.org', state: 'api off', canAdd: false, calendars: [], command: 'npm run calendar:connect -- --account side' },
    { id: 'reads', short: 'R', address: 'robin.reads@example.org', state: 'connected', canAdd: false, command: 'npm run calendar:connect -- --account reads', calendars: [
      { id: 'robin.reads@example.org', name: 'Reading list', timeZone: ZONE, role: 'owner', primary: true, writable: false, shown: true }] },
  ] };

test('phone Settings > Calendars: a switch per calendar, the default calendar, new chats, the command for an account not connected', async () => {
  await inLangAsync('en', async () => {
    const page = phoneCards({ status: STATUS });
    page.cards.render();
    await settle();
    assert.equal(page.$('calendar-card').hidden, false);
    const [work, home, side, reads] = page.$('calendar-accounts').querySelectorAll('.cal-account');
    assert.equal(work.querySelector('.cal-head .row-l').textContent, 'robin@example.com');
    const switches = [...work.querySelectorAll('input[role="switch"]')];
    assert.deepEqual(switches.map(box => [box.parentNode.querySelector('span').textContent, box.checked]),
      [['Work', true], ['Public holidays', true], ['Old project', false]]);
    assert.deepEqual([...work.querySelectorAll('.tag')].map(tag => tag.textContent), ['W', 'read only']);
    // A switch saves on the bridge, for that account and calendar only.
    switches[1].checked = false;
    page.fire(switches[1], 'change');
    await settle();
    assert.deepEqual(plain(page.saved), [{ shown: { work: { 'holidays@group.calendar.example.com': false } } }]);
    // Not connected, the API off: the note and the command with Copy.
    assert.equal(home.querySelector('.note').textContent, 'Not connected. Run this in the HUD Desk folder on your PC:');
    assert.equal(home.querySelector('code').textContent, 'npm run calendar:connect -- --account home');
    page.fire(home.querySelector('button'), 'click');
    await settle();
    assert.deepEqual(plain(page.clipboard), ['npm run calendar:connect -- --account home']);
    assert.match(page.$('calendar-accounts').querySelectorAll('.cal-account')[1].textContent, /Copied|copied/i);
    assert.match(side.querySelector('.note').textContent, /^Enable the Google Calendar API/);
    // Read only (the add box unticked): its calendars, the note, and the command to grant adding.
    assert.match(reads.querySelector('.note').textContent, /^To grant permission to add events/);
    assert.equal(reads.querySelector('code').textContent, 'npm run calendar:connect -- --account reads');
    // The default calendar lists only calendars that take events.
    const select = page.$('calendar-default');
    assert.deepEqual([...select.querySelectorAll('option')].map(option => option.textContent), ['Work (W)', 'Old project (W)']);
    select.value = JSON.stringify(['work', 'old@group.calendar.example.com']);
    page.fire(select, 'change');
    await settle();
    assert.deepEqual(plain(page.saved.at(-1)), { default: { account: 'work', calendar: 'old@group.calendar.example.com' } });
    const newChats = page.$('calendar-new-chats');
    assert.equal(newChats.checked, false);
    newChats.checked = true;
    page.fire(newChats, 'change');
    await settle();
    assert.deepEqual(plain(page.saved.at(-1)), { newChats: true });
    assert.equal(page.$('calendar-zones').textContent,
      'Times are in your phone’s time zone, Asia/Hong_Kong (UTC+08:00). The PC’s is Asia/Hong_Kong (UTC+08:00).');
  });
  await inLangAsync('en', async () => {
    const page = phoneCards({ status: { ...STATUS, accounts: [], default: null } });
    page.cards.render();
    await settle();
    assert.equal(page.$('calendar-accounts').textContent, 'Connect Gmail in Email accounts first.');
    assert.equal(page.$('calendar-options').children.length, 0);
  });
  // German: the same card in German words.
  await inLangAsync('de', async () => {
    const page = phoneCards({ status: STATUS });
    page.cards.render();
    await settle();
    assert.equal(page.$('calendar-accounts').querySelectorAll('.cal-account')[1].querySelector('.note').textContent,
      'Nicht verbunden. Führe das im Ordner von HUD Desk auf deinem PC aus:');
  });
});

test('phone Add to calendar: the open chat\'s event in the phone\'s zone, Add and Cancel through the shared review', async () => {
  await inLangAsync('en', async () => {
    const event = sampleEvent({ location: '12 Example Road', notes: 'Bring the card', timeZone: 'Europe/Zurich', start: '2026-12-03T08:00', end: '2026-12-03T09:00' });
    const review = { event, sending: false, note: '' };
    const page = phoneCards({ status: STATUS, review });
    page.cards.render();
    assert.equal(page.$('ai-event-card').hidden, false);
    assert.deepEqual([...page.$('ai-event-body').querySelectorAll('p')].map(p => p.textContent), ['Dentist', 'Thu, 3 Dec 2026', '15:00–16:00',
      'In Europe/Zurich: 08:00–09:00', 'Calendar: Work (W)', 'Where: 12 Example Road', 'Notes: Bring the card']);
    page.fire(page.$('ai-event-add'), 'click');
    page.fire(page.$('ai-event-cancel'), 'click');
    assert.deepEqual(plain(page.actions), ['add', 'cancel']);
    // While adding: both buttons off, the state said; a failure's reason shown.
    review.sending = true;
    page.cards.render();
    assert.equal(page.$('ai-event-add').disabled, true);
    assert.equal(page.$('ai-event-status').textContent, 'Adding…');
    review.sending = false;
    review.note = 'Google Calendar is busy; try again in a minute';
    page.cards.render();
    assert.equal(page.$('ai-event-add').disabled, false);
    assert.equal(page.$('ai-event-status').textContent, 'Google Calendar is busy; try again in a minute');
  });
  const none = phoneCards({ status: STATUS, review: null });
  none.cards.render();
  assert.equal(none.$('ai-event-card').hidden, true);
});
