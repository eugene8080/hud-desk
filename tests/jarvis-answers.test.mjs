// wake-word personal answers (Eugene, 2026-12-18: "Yes add", NO AI and NO tokens; app/src/jarvis-answers.ts): the
// phrase grammar (with the funnel's mishearings), each answer's rows from invented fixtures, their fit in the largest
// pixel list font in every language, paging, and the name matching (sound-alike names, spelled letters, numbered choice).
// Invented names and example.org addresses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const i18n = load('i18n.ts');
const answers = load('jarvis-answers');
const { matchJarvisAnswer, usageAnswer, catchUpAnswer, mailFromAnswer, latestAnswer, choiceAnswer, layoutAnswer, answerPages,
  matchName, sendersOf, senderName, displayName, JARVIS_ANSWER_ORDER, JARVIS_ANSWER_PHRASES } = answers;
const { matchWakeCommand, wakeCommandLabel } = load('wake-word');
const { funnelTranscript, repairAnswerWords } = load('voice-funnel');
const { intentChoices, intentMessages } = load('voice-intent');
const fine = load('fine-text');

const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, message);
const kindOf = text => matchJarvisAnswer(text)?.kind;
function inLang(lang, fn) {
  const before = i18n.getLang();
  i18n.setLang(lang);
  try { return fn(); } finally { i18n.setLang(before); }
}

test('the grammar: usage, catch me up, email from and latest from, with the wake word and lead words', () => {
  same(matchJarvisAnswer('Claude usage.'), { kind: 'usage', providers: ['claude'], left: false });
  same(matchJarvisAnswer('Okay Krakora, Codex usage'), { kind: 'usage', providers: ['codex'], left: false });
  same(matchJarvisAnswer('My usage'), { kind: 'usage', providers: [], left: false });
  same(matchJarvisAnswer('usage'), { kind: 'usage', providers: [], left: false });
  same(matchJarvisAnswer('How much usage left?'), { kind: 'usage', providers: [], left: true });
  same(matchJarvisAnswer('how much usage do I have left'), { kind: 'usage', providers: [], left: true });
  same(matchJarvisAnswer("What's my Claude usage?"), { kind: 'usage', providers: ['claude'], left: false });
  same(matchJarvisAnswer('Claude and Codex usage'), { kind: 'usage', providers: ['claude', 'codex'], left: false });
  same(matchJarvisAnswer('how much is left on codex'), { kind: 'usage', providers: ['codex'], left: true });
  same(matchJarvisAnswer('Gemini usage'), { kind: 'usage', providers: ['gemini'], left: false });
  same(matchJarvisAnswer('Cursor usage'), { kind: 'usage', providers: ['cursor'], left: false });
  same(matchJarvisAnswer('Antigravity usage'), { kind: 'usage', providers: ['antigravity'], left: false });
  for (const text of ['Catch me up.', 'catch me up on everything', 'Okay Krakora catch up', 'what did I miss']) assert.equal(kindOf(text), 'catchUp', text);
  same(matchJarvisAnswer('Email from Sam Lee.'), { kind: 'mailFrom', name: 'sam lee', spelled: false });
  same(matchJarvisAnswer('any emails from Dana'), { kind: 'mailFrom', name: 'dana', spelled: false });
  same(matchJarvisAnswer('show me the latest mail from Ben Hall'), { kind: 'mailFrom', name: 'ben hall', spelled: false });
  same(matchJarvisAnswer('Latest from Veronica'), { kind: 'latestFrom', name: 'veronica', spelled: false });
  same(matchJarvisAnswer("what's the latest message from Jon"), { kind: 'latestFrom', name: 'jon', spelled: false });
  same(matchJarvisAnswer('last message from the book club'), { kind: 'latestFrom', name: 'book club', spelled: false });
  same(matchJarvisAnswer('What did Dana say?'), { kind: 'latestFrom', name: 'dana', spelled: false });
  // Spelled out, as in the Messaging search.
  same(matchJarvisAnswer('Latest from Eiden spelled E I D E N'), { kind: 'latestFrom', name: 'eiden', spelled: true });
  same(matchJarvisAnswer('email from E-I-D-E-N'), { kind: 'mailFrom', name: 'eiden', spelled: true });
});

test('the funnel repairs mishearings of the key words, never the name', () => {
  for (const [heard, kind] of [['Cloud usage.', 'usage'], ['codecs usage', 'usage'], ['code x usage', 'usage'], ['claude usages', 'usage'],
    ['Ketch me up.', 'catchUp'], ['catch me app', 'catchUp'], ['Male from Sam.', 'mailFrom'], ['e mail form Dana', 'mailFrom'],
    ['lettest from Ben', 'latestFrom'], ['latest form Ben', 'latestFrom']]) {
    assert.equal(kindOf(heard), kind, heard);
  }
  same(matchJarvisAnswer('cloud usage'), { kind: 'usage', providers: ['claude'], left: false });
  // A name that sounds like a key word stays the name: "Cloud" is a chat here, not Claude.
  same(matchJarvisAnswer('latest from Cloud Nine'), { kind: 'latestFrom', name: 'cloud nine', spelled: false });
  assert.equal(repairAnswerWords('e male form sam'), 'email from sam');
});

test('navigation phrases, sentences that only mention a word, and the removed requests are not answers', () => {
  for (const text of ['email', 'messaging', 'ai chat', 'open email', 'go home', 'next', 'number four', 'check my mail', 'ask Claude what time it is',
    "what's happening with NVIDIA", 'archive mail', 'new chat', 'from', 'email from', 'latest from', 'claude', 'the usage of AI in schools',
    'tell Sam I am late', 'stock chart for Google']) {
    assert.equal(matchJarvisAnswer(text), undefined, text);
  }
  // The navigation grammar is unchanged: it never returns an answer, and the funnel does not turn one into a module.
  for (const phrase of Object.values(JARVIS_ANSWER_PHRASES)) {
    for (const one of phrase.split(' · ')) {
      const spoken = one.replace('<name>', 'Sam');
      assert.equal(matchWakeCommand(spoken), undefined, spoken);
      assert.equal(funnelTranscript(spoken, new Set(['email', 'chat', 'ai', 'coding'])).match, undefined, spoken);
    }
  }
});

test('every phrase on the voice page matches its own answer, and the timing label holds no name', () => {
  same([...JARVIS_ANSWER_ORDER], ['usage', 'catchUp', 'mailFrom', 'latestFrom']);
  for (const kind of JARVIS_ANSWER_ORDER) {
    for (const phrase of JARVIS_ANSWER_PHRASES[kind].split(' · ')) assert.equal(kindOf(phrase.replace('<name>', 'Sam Lee')), kind, phrase);
  }
  const label = wakeCommandLabel({ answer: matchJarvisAnswer('latest from Veronica Example') });
  assert.equal(label, 'answer latest from');
  assert.doesNotMatch(label, /veronica/i);
});

test('Understanding offers usage and catch up as two closed choices only where the app asks for them', () => {
  const screen = { module: 'chat', page: 'module list', commands: new Set(['chat', 'email']), targets: [] };
  const without = intentChoices(screen, 'how am I doing on my limits').map(choice => choice.id);
  assert.ok(!without.some(id => id.startsWith('answer_')), 'benchmarks without answers are unchanged');
  const choices = intentChoices({ ...screen, answers: true }, 'how am I doing on my limits');
  const ids = choices.map(choice => choice.id);
  same(ids.filter(id => id.startsWith('answer_')), ['answer_usage', 'answer_catch_up']);
  assert.equal(ids.at(-1), 'NOT_NAVIGATION');
  for (const choice of choices.filter(choice => choice.id.startsWith('answer_'))) {
    assert.ok(choice.label.length <= 180, 'PC Jev label limit');
    assert.ok(choice.action.answer, choice.id);
    // A classifier answer never carries a name: the name answers need the grammar.
    assert.ok(!['mailFrom', 'latestFrom'].includes(choice.action.answer.kind));
  }
  const system = intentMessages({ transcript: 'x', module: 'chat', page: 'list', choices: choices.map(({ id, label }) => ({ id, label })) })[0].content;
  assert.match(system, /answer_ choice/);
  const plain = intentMessages({ transcript: 'x', module: 'chat', page: 'list', choices: without.map(id => ({ id, label: id })) })[0].content;
  assert.doesNotMatch(plain, /answer_/);
});

// ---- Answers from fixtures ----

const RESET = '2026-12-19T09:00:00Z';
const usageFixture = () => ({
  claude: { provider: 'claude', status: 'ok', session: { usedPercent: 12, resetDescription: '', computerResetDescription: '3:00 PM' },
    weekly: { usedPercent: 39.4, resetDescription: '', computerResetDescription: 'Thu 9:00 AM' } },
  codex: { provider: 'codex', status: 'ok', session: { usedPercent: 3, resetDescription: '' }, weekly: { usedPercent: 61, resetDescription: '' } },
  cursor: { provider: 'cursor', status: 'error', error: 'not signed in' },
});
const reset = limit => limit.computerResetDescription || '';
const texts = view => view.rows.map(row => (row.heading ? '# ' : '') + row.text);

test('usage: per provider the 5-hour and weekly percentages and reset times; "left" reads as left; a named provider only', () => {
  same(texts(usageAnswer({ kind: 'usage', providers: ['claude'], left: false }, usageFixture(), reset)),
    ['# Claude', '5h 12% used · resets 3:00 PM', 'week 39% used · resets Thu 9:00 AM']);
  same(texts(usageAnswer({ kind: 'usage', providers: ['claude', 'codex'], left: true }, usageFixture(), reset)),
    ['# Claude', '5h 88% left · resets 3:00 PM', 'week 61% left · resets Thu 9:00 AM', '# Codex', '5h 97% left', 'week 39% left']);
  // The summary includes providers with windows.
  const all = texts(usageAnswer({ kind: 'usage', providers: [], left: false }, usageFixture(), reset));
  assert.ok(all.every(row => !row.includes('Cursor')));
  assert.equal(all.filter(row => row.startsWith('# ')).length, 2);
  // A provider the bridge does not report.
  same(texts(usageAnswer({ kind: 'usage', providers: ['antigravity'], left: false }, usageFixture(), reset)), ['Antigravity: unavailable']);
  // Each usage row opens the Usage page.
  assert.ok(usageAnswer({ kind: 'usage', providers: ['claude'], left: false }, usageFixture(), reset).rows.filter(row => !row.heading).every(row => row.open.usage));
});

test('Jarvis reports Cursor monthly usage, Gemini-only quotas or all Antigravity quotas from the same data', () => {
  const limit = (usedPercent, remainingPercent, computerResetDescription) => ({ usedPercent, remainingPercent, computerResetDescription });
  const usage = {
    ...usageFixture(),
    cursor: { provider: 'cursor', status: 'ok', monthly: limit(27.2, undefined, 'Tue 8:00 AM') },
    antigravity: { provider: 'antigravity', status: 'ok', groups: {
      gemini: { session: limit(10, 90, '7:00 PM'), weekly: limit(32.5, 67.5, 'Mon 5:00 PM') },
      claudeGpt: { weekly: limit(46, 54) }, argon: { weekly: limit(2, 98) },
    } },
  };
  const ask = phrase => texts(usageAnswer(matchJarvisAnswer(phrase), usage, reset));
  same(ask('Cursor usage'), ['# Cursor', 'Monthly 27.2% used · resets Tue 8:00 AM']);
  same(ask('how much is left on Cursor'), ['# Cursor', 'Monthly 72.8% left · resets Tue 8:00 AM']);
  same(ask('Gemini usage'), ['# Gemini', '5h 90% left · resets 7:00 PM', 'week 67.5% left · resets Mon 5:00 PM', 'Gemini 4 Argon week 98% left']);
  same(ask('Antigravity usage'), ['# Antigravity', 'Gemini 5h 90% left · resets 7:00 PM', 'Gemini week 67.5% left · resets Mon 5:00 PM',
    'Claude + GPT week 54% left', 'Gemini 4 Argon week 98% left']);
  same(ask('my usage').filter(row => row.startsWith('# ')), ['# Claude', '# Codex', '# Cursor', '# Antigravity']);
  assert.deepEqual(Array.from(texts(usageAnswer(matchJarvisAnswer('Gemini usage'), usageFixture(), reset))), ['Gemini: unavailable']);
});

test('usage without the PC bridge: the last read with its time, or "needs the PC bridge"', () => {
  same(texts(usageAnswer({ kind: 'usage', providers: [], left: false }, undefined, reset)), ['Usage needs the PC bridge']);
  const saved = texts(usageAnswer({ kind: 'usage', providers: ['codex'], left: false }, usageFixture(), reset, '14:05'));
  same(saved, ['# Saved 14:05 · PC not connected', '# Codex', '5h 3% used', 'week 61% used']);
  assert.equal(usageAnswer({ kind: 'usage', providers: [], left: false }, undefined, reset).title, 'Usage');
});

const chat = (id, title, extra = {}) => ({ id, title, date: Date.UTC(2026, 11, 18, 14, 5), unread: true, ...extra });
const thread = (id, from, subject, extra = {}) => ({ account: 'work', id, from, subject, date: Date.UTC(2026, 11, 18, 13, 0), unread: true, count: 1, ...extra });

test('catch me up: unread counts and the newest three of each, rows open their chat or email', () => {
  const chats = { unread: 5, items: [
    { chat: chat('c1', 'Sam Lee'), preview: 'Running late, start without me', time: '14:05' },
    { chat: chat('c2', 'Book club'), preview: '', time: '13:40' },
    { chat: chat('c3', 'Dana Fox'), preview: 'Photo', time: '12:00' },
    { chat: chat('c4', 'Fourth'), preview: 'not shown', time: '11:00' },
  ] };
  const mail = { unread: 12, items: [
    { thread: thread('t1', 'Ana Ruiz <ana@example.org>', 'Q3 invoice'), time: '13:00' },
    { thread: thread('t2', 'billing@example.org', 'Receipt'), time: '09:12' },
  ] };
  const view = catchUpAnswer(chats, mail);
  assert.equal(view.title, 'Catch up');
  same(texts(view), ['# Chats · 5 unread', 'Sam Lee: Running late, start without me', 'Book club', 'Dana Fox: Photo',
    '# Email · 12 unread', 'Ana Ruiz: Q3 invoice', 'billing: Receipt']);
  same(view.rows.filter(row => row.open).map(row => row.open.chat?.id ?? row.open.mail?.id), ['c1', 'c2', 'c3', 't1', 't2']);
  same(view.rows.filter(row => row.right).map(row => row.right), ['14:05', '13:40', '12:00', '13:00', '09:12']);
  same(texts(catchUpAnswer({ unread: 0, items: [] }, 'off')), ['# No unread chats', '# Email is not connected']);
  same(texts(catchUpAnswer('failed', { unread: 0, items: [] })), ['# Could not read Messaging', '# No unread email']);
});

test('email from: the newest three subjects with times; none says so; senders are grouped by address', () => {
  const view = mailFromAnswer('Ana Ruiz', [1, 2, 3, 4].map(n => ({ thread: thread(`t${n}`, 'Ana Ruiz <ana@example.org>', `Subject ${n}`, { unread: n === 1 }), time: `1${n}:00` })));
  assert.equal(view.title, 'Email from Ana Ruiz');
  same(texts(view), ['Subject 1', 'Subject 2', 'Subject 3']);
  same(view.rows.map(row => row.marker ?? ''), ['/', '', '']);
  same(texts(mailFromAnswer('Ana Ruiz', [])), ['No email from Ana Ruiz']);
  const senders = sendersOf([thread('a', 'Ana Ruiz <ana@example.org>', 'One', { date: 1 }), thread('b', '"Ana Ruiz" <ana@example.org>', 'Two', { date: 2 }),
    thread('c', 'Ana Ruiz <ana.ruiz@example.net>', 'Three', { date: 3 }), thread('d', 'Ben Hall <ben@example.org>', 'Four', { date: 4 })]);
  same(senders.map(sender => [sender.name, sender.threads.map(item => item.id)]), [['Ben Hall', ['d']], ['Ana Ruiz', ['c']], ['Ana Ruiz', ['b', 'a']]]);
  assert.equal(senderName('"Sam Lee" <sam@example.org>'), 'Sam Lee');
  assert.equal(senderName('sam@example.org'), 'sam');
});

test('latest from: who said it and when, then the text; own messages read as You', () => {
  const item = chat('c1', 'Sam Lee');
  const view = latestAnswer(item, [
    { own: false, from: 'Sam Lee', date: 1, text: 'Earlier' },
    { own: true, from: '', date: 3, text: 'See you at the station at six.' },
    { own: false, from: 'Sam Lee', date: 2, text: 'Middle' },
  ], date => `t${date}`);
  assert.equal(view.title, 'Latest from Sam Lee');
  same(view.rows.map(row => [row.text, row.right ?? '']), [['You', 't3'], ['See you at the station at six.', '']]);
  assert.ok(view.rows.every(row => row.open.chat === item));
  same(texts(latestAnswer(item, [], String)), ['No messages yet']);
  const voice = latestAnswer(item, [{ own: false, from: 'Sam Lee', date: 1, text: '', voice: { transcript: 'On my way' } }], String);
  assert.equal(voice.rows[1].text, 'On my way');
});

test('names: one clear match, a numbered choice of close ones, spelled letters, none', () => {
  const items = ['Veronika Kern', 'Veronica chat', 'Ben Hall', 'Aiden Cole', 'Eiden Ross', 'Jon Park', 'John Reyes'].map((title, i) => chat(`c${i}`, title));
  const title = item => item.title;
  const one = matchName('ben hall', false, items, title);
  same([one.kind, one.item.title], ['one', 'Ben Hall']);
  const choose = matchName('veronica', false, items, title);
  // The exact spelling first, then the sound-alike (scores, as the Messaging search ranks them).
  same([choose.kind, choose.choices.map(title)], ['choose', ['Veronica chat', 'Veronika Kern']]);
  const spelled = matchName('eiden', true, items, title);
  same([spelled.kind, spelled.item.title], ['one', 'Eiden Ross']);
  assert.equal(matchName('zork', false, items, title).kind, 'none');
  assert.equal(matchName('zork', true, items, title).kind, 'none');
  // The numbered choice: rows '1. ...', a tap runs the pick with that item.
  const picked = [];
  const view = choiceAnswer('Latest from Veronica', choose.choices, 0, title, item => picked.push(item.id));
  same(texts(view), ['# Which one? Tap or say its number', '1. Veronica chat', '2. Veronika Kern']);
  view.rows[2].open.run();
  same(picked, ['c0']);
  assert.equal(displayName('sam lee'), 'Sam Lee');
  const many = choiceAnswer('X', items.slice(0, 5), 3, title, () => {});
  assert.equal(texts(many).at(-1), '# +3 more: say more of the name');
});

// The largest pixel list font: the one with the narrowest title column (fewest cells a row).
function narrowestFont() {
  return fine.FINE_FONTS.map(font => ({ font, L: fine.fineListLayout(font) }))
    .sort((a, b) => (a.L.right - a.L.titleX) / fine.unitOf(a.font) - (b.L.right - b.L.titleX) / fine.unitOf(b.font)
      || b.L.line - a.L.line)[0];
}

test('every answer row fits the largest pixel list font in every language; long text wraps and pages', () => {
  const { font, L } = narrowestFont();
  const measure = fine.fineMeasure(font);
  const maxPx = L.right - L.titleX;
  const longText = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
  for (const lang of i18n.LANGS) inLang(lang, () => {
    const views = [
      usageAnswer({ kind: 'usage', providers: [], left: true }, usageFixture(), reset, '14:05'),
      catchUpAnswer({ unread: 120, items: [{ chat: chat('c1', 'A very long group chat name for the weekend trip'), preview: longText, time: 'Yesterday' }] },
        { unread: 3, items: [{ thread: thread('t1', 'Someone With A Long Name <x@example.org>', longText), time: '09:12' }] }),
      mailFromAnswer('Ana Ruiz', [{ thread: thread('t1', 'Ana', longText), time: '13:00' }]),
      latestAnswer(chat('c1', 'Sam Lee'), [{ own: false, from: 'Sam Lee', date: 1, text: longText }], () => '14:05'),
      choiceAnswer('Latest from X', [chat('c1', 'Veronika Kern')], 2, item => item.title, () => {}),
    ];
    for (const view of views) {
      const lines = layoutAnswer(view, maxPx, measure, L.space * 2);
      for (const line of lines) {
        const width = measure(line.text) + (line.right ? measure(line.right) + L.space * 2 : 0);
        assert.ok(width <= maxPx, `${lang} ${font}: '${line.text}' ${width} > ${maxPx}`);
      }
      const pages = answerPages(lines, L.rows - 1);
      assert.ok(pages.every(page => page.length <= L.rows - 1));
      assert.equal(pages.flat().length, lines.length, 'no row is lost between pages');
    }
  });
  // The latest message wraps onto as many rows as it needs (up to LATEST_LINES) and turns onto a second page.
  const latest = layoutAnswer(latestAnswer(chat('c1', 'Sam Lee'), [{ own: false, from: 'Sam Lee', date: 1, text: longText }], () => '14:05'), maxPx, measure, L.space * 2);
  assert.ok(latest.length > 3, `${latest.length} rows`);
  assert.equal(latest.slice(1).map(line => line.text).join(' ').replace(/…$/, '').split(' ').slice(0, 5).join(' '), 'word0 word1 word2 word3 word4');
  // A heading never ends a page when its rows follow.
  const lines = [{ text: 'a', heading: false }, { text: 'H', heading: true }, { text: 'b', heading: false }];
  same(answerPages(lines, 2).map(page => page.map(line => line.text)), [['a'], ['H', 'b']]);
});

// ---- "Okay Krakora, ask AI" (jarvis-ask-ai.ts, 2026-12-18) ----
const { matchAskAi, ASK_AI_PROMPT_MAX } = load('jarvis-ask-ai');

test('ask AI: the bare phrase and its forms; words after the exact prefix are the prompt, as heard', () => {
  for (const text of ['Ask AI.', 'Okay Krakora, ask AI', 'open Ask AI', 'Ask A.I.', 'ask a eye', 'ask hey I', 'asked AI', 'Ask the AI.']) {
    same(matchAskAi(text), {}, text);
  }
  same(matchAskAi('Okay Krakora, ask AI to summarise this chat in two lines.'), { prompt: 'summarise this chat in two lines.' });
  same(matchAskAi('Ask AI: What did Sam decide?'), { prompt: 'What did Sam decide?' });
  same(matchAskAi('Ask A.I. what is next'), { prompt: 'what is next' });
  same(matchAskAi('ask a eye what is next'), { prompt: 'what is next' });
  assert.equal(matchAskAi(`ask ai ${'word '.repeat(200)}`).prompt.length, ASK_AI_PROMPT_MAX);
  // Not the prefix: no guess into AI.
  for (const text of ['ask Claude what time it is', 'ai chat', 'open ai chat', 'tell the ai something', 'aisle seven', 'ask aisle', 'what is AI',
    'ask me anything', 'claude usage']) {
    assert.equal(matchAskAi(text), undefined, text);
  }
  // The navigation grammar and the personal answers do not take it either.
  assert.equal(matchWakeCommand('ask ai'), undefined);
  assert.equal(matchJarvisAnswer('ask ai what is my usage'), undefined);
  assert.equal(wakeCommandLabel({ askAi: { prompt: 'secret words' } }), 'ask ai prompt');
});
