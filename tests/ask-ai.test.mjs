// Ask AI page contexts (app/src/ask-ai.ts) and draft chats (app/src/ai-draft.ts), 2026-12-18. Fixtures only: invented
// names and example.com addresses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const ask = load('ask-ai');
const draft = load('ai-draft');
// VM objects come from another realm: compare as JSON.
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);
const at = Date.parse('2026-12-18T09:30:00Z');

test('Messaging page: unread chats first, with network, time, count and preview; addresses shortened', () => {
  const page = ask.messagingPage([
    { title: 'Robin Vale', network: 'WhatsApp', date: at, unread: false, last: 'See you at noon' },
    { title: 'Project Alder', network: 'Signal', date: at, unread: true, unreadCount: 3, last: 'Mail ops@example.com about it' },
  ], 'WhatsApp, Signal');
  same(page.item, { kind: 'page', id: 'messaging' });
  assert.equal(page.title, 'Messaging');
  const lines = page.text.split('\n');
  assert.equal(lines[0], 'Messaging chat list as shown on the glasses (filter: WhatsApp, Signal):');
  assert.equal(lines[1], '- Project Alder · Signal · 2026-12-18 09:30 UTC · 3 unread · last: Mail ops about it');
  assert.equal(lines[2], '- Robin Vale · WhatsApp · 2026-12-18 09:30 UTC · read · last: See you at noon');
  assert.doesNotMatch(page.text, /example\.com/);
});

test('Email, Reader, Coding and HUD pages carry only what the list shows', () => {
  const mail = ask.mailPage([{ from: 'Kim Ito <kim@example.org>', subject: 'Field survey', date: at, unread: true, count: 2, hasPdf: true }], 'W');
  assert.equal(mail.text, 'Email list as shown on the glasses (mailbox: W):\n- From: Kim Ito <kim> · Subject: Field survey · 2026-12-18 09:30 UTC · unread · 2 messages · PDF attached');
  same(mail.item, { kind: 'page', id: 'email' });
  const reader = ask.readerPage([{ title: 'Annual plan', source: 'PC' }, { title: '' }], 'saved');
  assert.equal(reader.text, 'Reader document list as shown on the glasses (tab: saved):\n- Annual plan · PC');
  const coding = ask.codingPage([{ title: 'Fix login', agent: 'claude', model: 'opus', state: 'busy', unread: true, workspace: 'app' }]);
  assert.equal(coding.text, 'Coding agent sessions as shown on the glasses:\n- Fix login · claude · opus · app · working · new output');
  const hud = ask.hudPage(ask.hudInputLines({ now: at, quotes: { SPX: { price: 6100.5, changePct: 0.42 }, NONE: {} }, unread: 2,
    messages: [{ from: 'Robin', text: 'On my way' }], mailUnread: 4, agenda: [{ title: 'Team sync', startAt: at }],
    weather: { temp: 21, unit: 'c', cond: 'sun' } }));
  same(hud.item, { kind: 'page', id: 'hud' });
  assert.equal(hud.text, ['HUD home as shown on the glasses:', '- Time: 2026-12-18 09:30 UTC', '- Quote SPX: 6100.5 (0.42%)',
    '- Unread chats: 2', '- Message from Robin: On my way', '- Unread email: 4', '- Event: 2026-12-18 09:30 UTC Team sync', '- Weather: 21°C sun'].join('\n'));
});

test('page text is capped: rows, row length and total, with control characters removed', () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({ title: `Chat ${i}\u0007‮` + 'x'.repeat(400) }));
  const page = ask.messagingPage(rows);
  const lines = page.text.split('\n');
  assert.equal(lines.length, 1 + ask.PAGE_ROWS_MAX + 1);
  assert.equal(lines.at(-1), '(20 more rows not included)');
  assert.ok(lines.slice(1, -1).every(line => line.length <= ask.PAGE_ROW_MAX + 40), 'each row capped');
  assert.doesNotMatch(page.text, /[\u0007‮]/);
  assert.ok(page.text.length <= ask.PAGE_CONTEXT_MAX);
});

test('Markets company page: the loaded pages as sections, the symbol as the chat item', () => {
  const table = { title: 'Fiscal years', columns: [{ label: 'Year' }, { label: 'Revenue' }, { label: 'EPS' }],
    rows: [{ cells: [{ text: 'FY2025' }, { text: '120.0B' }, { text: '6.10' }] }, { cells: [{ text: 'FY2026' }, { text: '131.4B' }, { text: '6.85' }], estimate: true }] };
  const pages = [
    { kind: 'intraday', series: { points: [{ close: 210.1 }, { close: 211.4, time: '15:59' }], currency: 'USD' } },
    { kind: 'overview', title: 'Overview', facts: ['Next earnings: 2027-01-29', 'Fiscal year ends: September'],
      valuation: { title: 'Valuation', columns: [{ label: '' }, { label: 'Value' }], rows: [{ cells: [{ text: 'P/E' }, { text: '31.2' }] }] }, forward: null },
    { kind: 'table', table },
    { kind: 'chart', chart: { kind: 'bars', title: 'EPS (USD)', points: [{ label: 'FY2025', text: '6.10', kind: 'actual' }, { label: 'FY2026', text: '6.85', kind: 'estimate' }] } },
    { kind: 'chart', chart: { kind: 'stack', title: 'Revenue by segment', periods: ['FY2025'], series: [{ name: 'Devices', values: [80] }, { name: 'Services', values: [40] }], totalText: ['120'] } },
    { kind: 'anr', title: 'Analyst ratings', summary: { buy: 30, hold: 8, sell: 1, targetMean: 240, consensusDir: 'up', hasCounts: true } },
    { kind: 'analysts', title: 'Brokers', brokers: [{ firm: 'Example Securities', rating: 'Buy', target: 250, date: '2026-12-01' }], totalBrokers: 39, currency: 'USD', asOf: '2026-12-17' },
  ];
  const page = ask.companyPage('ABC', 'Example Devices Inc.', [{ label: 'Quote', rows: ['Last 211.40 USD', 'Change +0.6%'] }, ...ask.companySections(pages)], ['Source: Fixture data']);
  same(page.item, { kind: 'page', id: 'markets:ABC' });
  assert.equal(page.title, 'ABC · Example Devices Inc.');
  for (const expected of ['[Quote]', 'Last 211.40 USD', '[Today]', 'Last close: 211.4 USD at 15:59', '[Overview]', 'Next earnings: 2027-01-29',
    '[Valuation]', 'P/E | 31.2', '[Fiscal years]', 'Year | Revenue | EPS', 'FY2026 | 131.4B | 6.85 (estimate)', '[EPS (USD)]', 'FY2026: 6.85 (estimate)',
    '[Revenue by segment]', 'Devices: FY2025 80', 'Total: FY2025 120', '[Analyst ratings]', 'buy: 30', 'targetMean: 240',
    '[Brokers (39 brokers, as of 2026-12-17)]', 'Example Securities · Buy · target 250 USD · 2026-12-01', 'Source: Fixture data']) {
    assert.ok(page.text.split('\n').includes(expected), `missing: ${expected}\n${page.text}`);
  }
  assert.equal(ask.companyPage('A B$C', '', []).item.id, 'markets:A-BC', 'symbol cleaned for the bridge id');
});

// A fake desk: records each create; a create can be made to fail once.
function fakeDesk() {
  const calls = [];
  let next = 0, fail = false;
  const desk = {
    calls,
    failNext() { fail = true; },
    async create(engine, item, title, model, effort, source, tools) {
      calls.push(['create', engine, item?.kind ?? null, model ?? null, source ?? null, tools ?? null]);
      if (fail) { fail = false; throw new Error('engine unavailable'); }
      return { id: 'real-' + (++next), engine, model: model ?? 'preset', item, title: title ?? '', updatedAt: at, history: [], working: false, elapsedSeconds: null };
    },
    detail: async id => { calls.push(['detail', id]); return { id, engine: 'local', model: 'm', history: [{ role: 'user', content: 'q' }], working: false }; },
    chatCalendar: async (id, on) => { calls.push(['calendar', id, on]); return { id, calendar: on }; },
    chatMail: async (id, on) => { calls.push(['mail', id, on]); return { id, mail: on }; },
    chatEngine: async (id, choice) => { calls.push(['engine', id, choice.engine]); return { id, ...choice }; },
    chatTools: async (id, tools) => { calls.push(['tools', id, tools]); return { id, tools }; },
    delete: async id => { calls.push(['delete', id]); return { ok: true }; },
    read: async id => { calls.push(['read', id]); return { ok: true, working: false, unread: false, listUnread: 1 }; },
  };
  return desk;
}

test('a draft chat is created only by its first question; open, read and leave create nothing', async () => {
  const base = fakeDesk();
  const desk = draft.withAiDrafts(base, draft.createAiDrafts(base, () => at));
  const shown = desk.drafts.open({ engine: 'claude', shown: 'claude-workspace', model: undefined, item: { kind: 'page', id: 'messaging' },
    title: 'Messaging', source: 'Page text', modelLabel: 'sonnet' });
  assert.ok(draft.isAiDraft(shown.id));
  same({ engine: shown.engine, history: shown.history, working: shown.working, title: shown.title }, { engine: 'claude-workspace', history: [], working: false, title: 'Messaging' });
  same(await desk.detail(shown.id), JSON.parse(JSON.stringify(shown)));
  same(await desk.read(shown.id), { ok: true, working: false, unread: false, listUnread: 0 });
  // The Engine menu on a draft changes what it will create, still without a call.
  same((await desk.chatEngine(shown.id, { engine: 'cursor', model: 'auto' })).engine, 'cursor');
  assert.equal(base.calls.length, 0, 'nothing reached the desk');
  // Delete or back: the draft goes, nothing to delete remotely.
  same(await desk.delete(shown.id), { ok: true });
  assert.equal(base.calls.length, 0);
  assert.equal(desk.drafts.size, 0);
});

test('materialize creates once for concurrent sends, keeps the draft id for the page, and retries after a failure', async () => {
  const base = fakeDesk();
  const desk = draft.withAiDrafts(base, draft.createAiDrafts(base, () => at));
  const shown = desk.drafts.open({ engine: 'claude', shown: 'claude-workspace', item: null });
  base.failNext();
  await assert.rejects(desk.drafts.materialize(shown.id), /engine unavailable/);
  assert.equal(desk.drafts.sent(shown.id), false, 'a failed create leaves the draft');
  const [a, b] = await Promise.all([desk.drafts.materialize(shown.id), desk.drafts.materialize(shown.id)]);
  assert.equal(a, 'real-1');
  assert.equal(b, 'real-1');
  same(base.calls.filter(([verb]) => verb === 'create'), [['create', 'claude', null, null, null, null], ['create', 'claude', null, null, null, null]],
    'the old plain id goes to the bridge (tools off there); one create after the failed one');
  // Every call by the draft id now reaches the real chat; the detail comes back under the draft id.
  const detail = await desk.detail(shown.id);
  assert.equal(detail.id, shown.id);
  same(base.calls.at(-1), ['detail', 'real-1']);
  await desk.chatTools(shown.id, { files: true });
  same(base.calls.at(-1), ['tools', 'real-1', { files: true }]);
  await desk.read(shown.id, 5);
  same(base.calls.at(-1), ['read', 'real-1']);
  await desk.delete(shown.id);
  same(base.calls.at(-1), ['delete', 'real-1']);
});

test('a switch on a draft (Calendar, Mail, Tools) creates the chat first', async () => {
  const base = fakeDesk();
  const desk = draft.withAiDrafts(base, draft.createAiDrafts(base));
  const shown = desk.drafts.open({ engine: 'local', item: null });
  const result = await desk.chatMail(shown.id, true);
  assert.equal(result.id, shown.id);
  same(base.calls.map(([verb, id]) => [verb, id ?? null]), [['create', 'local'], ['mail', 'real-1']]);
  // Ids that are not drafts pass through unchanged.
  await desk.detail('plain-id');
  same(base.calls.at(-1), ['detail', 'plain-id']);
});
