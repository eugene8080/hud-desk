// Permanent UI guards (2026-12-18, docs/ui-guards.md). Registry-driven checks that fail on the recurring G2 UI bug
// classes: text cut off or ellipsised, a list whose last row cannot be reached, a popup that ignores the keys it
// shows, a back that jumps somewhere unexpected, and a flow that stores something when it is cancelled.
//
// tests/ui.test.mjs calls registerGuards() with its own controller harness (the real app in a VM), so the checks run in
// `npm test`. To cover a new screen, menu or popup add ONE entry to SCENES below; nothing else changes.
import { readFileSync } from 'node:fs';

// Fonts to check: the native list/reader text and every pixel font the picker offers.
const NATIVE = 'native';

// A known violation that is not fixed yet: { scene, font?, check, why }. A listed entry is still run; the test then
// asserts that the violation still happens, so a fix that makes it disappear must delete the entry (never silent).
export const KNOWN_FAILURES = [
];

export function registerGuards(ctx) {
  const { test, assert, harness, moduleHarness, container, wakePaging, settle, fineExports, textExports, mirrorExports, i18nExports, assistantExports, fixtures } = ctx;
  const FONTS = [NATIVE, ...fineExports.FINE_FONTS];
  const nativeWidth = text => textExports.glassTextWidth(text, () => 21);

  // ---- Option sets -------------------------------------------------------------------------------------------------
  // The interface language of the harnesses being built: run() sets it per variant (docs/ui-guards.md, languages).
  let activeLang = 'en';
  const MODULES = ['coding', 'email', 'chat', 'reader', 'markets', 'ai'];
  const optionsFor = (font, extra = {}) => ({
    ...wakePaging,
    capabilities: { wakeWord: true, modules: MODULES, ...extra.capabilities },
    ...extra,
    storage: { 'wake-word-enabled': 'on', 'reader-text': font, 'list-text': font, lang: activeLang, ...extra.storage },
  });
  // The longest name Settings accepts, in wide letters, and the only form it may be cut to: its start, '…', the rest.
  const LONG_NAME = 'Maximilianus';
  const LONG_NAME_CUT = /^\s*Max\S*… standby\s*$/;
  const LONG_REPLY = Array.from({ length: 80 }, (_, i) => `Line ${i + 1}: Coding output paragraph text.`).join('\n');

  // A Coding fixture: four sessions, the reply above, the model name Eugene's footer shows.
  async function codingHarness(font, { activity = { state: 'waiting', elapsedSeconds: null }, model = 'Opus5.5', menu = null, reply = LONG_REPLY, extra = {} } = {}) {
    const h = await harness(4, true, 'tap', '', 0, false, '', '', '', optionsFor(font, extra));
    h.api.thread = async () => ({ text: menu ? 'Public reply' : reply, model, ...(menu && { menu }) });
    h.api.activity = async () => activity;
    return h;
  }
  // moduleHarness has no voice, so no Jarvis slot; the guards want the slot on every screen (it takes room on each).
  const voiceModules = options => harness(15, true, 'tap', '', 0, false, '', '', '', options);
  const modulesHarness = (font, extra = {}) => voiceModules(optionsFor(font, extra));

  // The data-backed modules: each make() builds a fresh fixture, so a scene never sees another scene's state.
  const dataModule = (module, extra = {}) => async font => {
    const fake = fixtures.fakeAi([fixtures.chatRecord({ item: null, title: 'Field survey', history: [
      { role: 'user', content: 'Earlier question' }, { role: 'assistant', content: 'Fixture AI answer.' }] })]);
    const provider = fixtures.marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER;
    const readerFx = fixtures.readerFixture();
    const h = await voiceModules(optionsFor(font, {
      reader: readerFx.reader,
      mail: fixtures.mailFixture().fixture, chat: fixtures.chatFixture().chat, ai: fake.api, markets: fixtures.demoMarketsSource(),
      capabilities: { modules: ['coding', 'email', 'chat', 'markets', 'ai', 'reader'], ai: ['local'], markets: { providers: [provider] }, voice: true },
      ...extra, storage: { module, ...extra.storage },
    }));
    // A saved module loads 400 ms after start (debounced): run that timer so the list shows its rows.
    await h.debounce();
    await settle(h);
    h.guard = { fake };
    return h;
  };

  // ---- The registry ------------------------------------------------------------------------------------------------
  // One entry per screen, menu or popup. Fields:
  //   id       unique name.
  //   area     what it is (docs/ui-guards.md).
  //   kinds    the app's Screen kinds (main.ts `type Screen`: 'list', 'text') or 'menu' / 'popup' this entry covers.
  //   make     (font) => harness; default the Coding fixture. The font is 'native' or a pixel font id.
  //   open(h)  brings the screen up.
  //   back     where Back (a double click) goes: a scene id (the screen it shows is compared with that scene's),
  //            'same' (a popup that closes in place), or 'exit' (the app asks the glasses to close).
  //   fonts    'all' (default: native and every pixel font) or a list.
  //   langs    true: also run in the other eight languages (native, Scientifica, Blex, Galmuri14).
  //   reach    { last: [text of the last row], steps } for a list: scrolled down `steps` times, the last row must be
  //            drawn whole (native: in the body; pixel: in a glyph run that was not cut).
  //   keys     [{ label, press(h), ok(h, font, before) }]: the keys the screen shows (digits, Enter, ring swipe + tap, Esc); after
  //            press() the screen must have acted (ok), in every font.
  //   plain    true: no Markdown emphasis or code marker (** ` __) may be drawn on this screen.
  //   allowCut, allowEllipsis  regular expressions for drawn text where a cut or ellipsis is the design.
  const scenes = [];
  const scene = entry => { scenes.push({ fonts: 'all', make: codingHarness, ...entry }); };
  const longSessions = font => harness(25, true, 'tap', '', 0, false, '', '', '', optionsFor(font));

  scene({ id: 'hud-home', langs: true, area: 'HUD home (the start screen)', kinds: ['text'],
    make: font => dataModule('coding', { storage: { 'hud-start': 'on' } })(font), open: async () => {}, back: 'exit' });
  scene({ id: 'coding-sessions', langs: true, area: 'Coding session list', kinds: ['list'], open: async () => {}, back: 'hud-home' });
  scene({ id: 'coding-sessions-long', area: 'Coding session list, 25 sessions (paging to the last row)', kinds: ['list'], make: longSessions,
    open: async () => {}, back: 'hud-home', reach: { last: 'Session 24', steps: 30 } });
  scene({ id: 'modules-list', langs: true, area: 'Module list with every module offered', kinds: ['list'], make: modulesHarness,
    open: async () => {}, back: 'hud-home' });
  scene({ id: 'coding-reader-waiting', langs: true, area: 'Coding session page, idle (footer with the Jarvis standby slot)', kinds: ['text'],
    open: async h => { await h.pick(2); }, back: 'coding-sessions' });
  scene({ id: 'coding-reader-working', langs: true, area: 'Coding session page while the agent works', kinds: ['text'],
    make: font => codingHarness(font, { activity: { state: 'working', elapsedSeconds: 125 } }),
    open: async h => { await h.pick(2); await settle(h); }, back: 'coding-sessions' });
  // A 12-character custom assistant name (the cap, assistant-name.ts; Eugene, 2026-12-18: "maximum # of characters for
  // mono space or width for proportional text, otherwise ... '...'"): where the standby slot cannot hold it, the NAME
  // ends with '…' and 'standby' stays whole. The only ellipsis allowed on this page is that one.
  scene({ id: 'coding-reader-long-name', area: 'Coding session page with a 12-character assistant name in the standby slot',
    kinds: ['text'], make: font => codingHarness(font, { extra: { storage: { 'wake-name': LONG_NAME } } }),
    open: async h => { await h.pick(2); }, back: 'coding-sessions', allowEllipsis: [LONG_NAME_CUT] });
  scene({ id: 'coding-reader-long-model', area: 'Coding session page with a long model name (the model drops, the state word stays)',
    kinds: ['text'], make: font => codingHarness(font, { model: 'claude-opus-4-6-extended-thinking' }),
    open: async h => { await h.pick(2); }, back: 'coding-sessions' });
  // Eugene's screenshot (2026-12-18): an agent reply with Markdown emphasis and code markers shown raw on the glasses.
  scene({ id: 'coding-reader-markdown', area: 'Coding session page showing an agent reply with Markdown markers', kinds: ['text'], plain: true,
    make: font => codingHarness(font, { reply: ['Beta **1.0.436** is out.', 'Changed `app/src/main.ts` and `npm test`;', '__bold__ and *italic* words.'].join(String.fromCharCode(10)) }),
    open: async h => { await h.pick(2); }, back: 'coding-sessions' });
  scene({ id: 'email-list', area: 'Email thread list', kinds: ['list'], make: dataModule('email'), open: async () => {}, back: 'hud-home' });
  // List row 0 is the module button; the body's first row is row 1 (a Filter row on Email and Messaging), then the items.
  scene({ id: 'email-thread', area: 'Email thread page', kinds: ['text'], make: dataModule('email'),
    open: async h => { await h.pickRow(2); await settle(h); }, back: 'email-list' });
  scene({ id: 'chat-list', area: 'Messaging chat list', kinds: ['list'], make: dataModule('chat'), open: async () => {}, back: 'hud-home' });
  scene({ id: 'chat-reader', area: 'Messaging chat page', kinds: ['text'], make: dataModule('chat'),
    open: async h => { await h.pickRow(2); await settle(h); }, back: 'chat-list' });
  scene({ id: 'ai-list', area: 'AI Chat list', kinds: ['list'], make: dataModule('ai'), open: async () => {}, back: 'hud-home' });
  scene({ id: 'ai-chat', area: 'AI Chat page', kinds: ['text'], make: dataModule('ai'),
    open: async h => { await h.pickRow(3); await settle(h); }, back: 'ai-list' });
  scene({ id: 'markets-list', area: 'Markets watchlist', kinds: ['list'], make: dataModule('markets'), open: async () => {}, back: 'hud-home' });
  scene({ id: 'reader-list', area: 'Reader library list', kinds: ['list'], make: dataModule('reader'), open: async () => {}, back: 'hud-home' });
  scene({ id: 'action-menu', langs: true, area: 'Action menu of the session list (Ctrl+,)', kinds: ['menu'],
    open: async h => { await h.key(',', { ctrlKey: true }); }, back: 'coding-sessions' });
  scene({ id: 'command-palette', langs: true, area: 'Command palette (Ctrl+Shift+P), paged', kinds: ['menu'], make: modulesHarness,
    open: async h => { await h.key('p', { ctrlKey: true, shiftKey: true }); }, back: 'modules-list' });
  scene({ id: 'keys-page', area: 'Keys and voice commands page (the last command row)', kinds: ['text'], make: modulesHarness,
    open: async h => { await h.key('p', { ctrlKey: true, shiftKey: true }); for (let i = 0; i < 40; i++) await h.scroll('down'); await h.tap(); await settle(h); },
    back: 'command-palette' });
  scene({ id: 'font-page', area: 'Compare fonts page (Ctrl+Shift+F)', kinds: ['text'],
    open: async h => { await h.key('F', { ctrlKey: true, shiftKey: true }); await settle(h); }, back: 'coding-sessions' });
  // Claude Code's question dialog as the bridge answers it (synthetic).
  const askPrompt = { id: 'ask-a', kind: 'ask', header: 'Data', question: 'Which data should the example page use?', highlighted: '2', multiSelect: false,
    options: [{ value: '1', label: 'Index data', description: 'Daily index feed.' }, { value: '2', label: 'ETF standings' },
      { value: '3', label: 'Type something.', freeText: true }, { value: '4', label: 'Chat about this' }] };
  const withChoices = font => codingHarness(font, { menu: askPrompt });
  // The session poll: run every interval timer once so the next thread read brings the question dialog in.
  const choiceTimer = async h => { for (let i = 0; i < 3; i++) { for (const fn of [...h.timers.values()]) await fn(); await settle(h); } };
  scene({ id: 'coding-reader-choices', langs: true, area: 'Coding session page with a Claude Code question dialog (numbered options)', kinds: ['text'], make: withChoices,
    open: async h => { await h.pick(2); await choiceTimer(h); }, back: 'coding-sessions' });
  scene({ id: 'coding-choice-list', area: 'Choice list of a question dialog (rows 1. to 4.)', kinds: ['menu'], make: withChoices,
    open: async h => { await h.pick(2); await choiceTimer(h); await h.tap(); await settle(h); }, back: 'coding-reader-choices',
    keys: [
      { label: 'digit 1 opens option 1 (its page asks for the confirming click)', press: async h => { await h.key('1', { code: 'Digit1' }); },
        ok: (h, font, before) => moved(h, before) && (font !== NATIVE || /Index data/.test(container(h, 'body')?.content ?? '')) },
      { label: 'Enter opens the selected option', press: async h => { await h.key('Enter'); }, ok: (h, font, before) => moved(h, before) },
      { label: 'ring swipe + tap opens the next option', press: async h => { await h.scroll('down'); await h.tap(); }, ok: (h, font, before) => moved(h, before) },
      { label: 'Esc goes back to the question', press: async h => { await h.key('Escape'); }, ok: (h, font, before) => moved(h, before) }] });
  const textOptions = Array.from({ length: 9 }, (_, i) => ({ value: String(i + 1), label:
    i === 0 ? 'Review the sample palette and compare the printed colors under the reading lamp before approving the proof'
      : i === 8 ? 'Close sample' : `Sample ${i + 1}` }));
  const withTextChoices = font => codingHarness(font, {
    menu: { id: 'text-a', kind: 'text', question: 'Which sample?', options: textOptions },
    extra: { phoneTextChoiceButtons: true },
  });
  const openTextReply = h => h.pick(2);
  const openTextPicker = async h => { await openTextReply(h); await h.tap(); await settle(h); };
  scene({ id: 'coding-text-choice-reply', area: 'Coding reply with text choice hint', kinds: ['text'],
    make: withTextChoices, open: openTextReply, back: 'coding-sessions' });
  scene({ id: 'coding-text-choices', langs: true, area: 'Numbered text choices from a Coding reply', kinds: ['list'],
    make: withTextChoices, open: openTextPicker, back: 'coding-text-choice-reply', plain: true,
    allowEllipsis: [/1\. Review the sample/], reach: { last: '9. Close sample', steps: 12 },
    keys: [
      { label: 'digit 9 sends option 9 from any page', press: async h => { await h.key('9', { code: 'Digit9' }); },
        ok: h => h.choices.length === 1 && h.choices[0].value === '9' },
      { label: 'ring swipe and tap send option 2', press: async h => { await h.scroll('down'); await h.tap(); },
        ok: h => h.choices.length === 1 && h.choices[0].value === '2' },
      { label: 'Esc returns without sending', press: async h => { await h.key('Escape'); },
        ok: (h, font, before) => moved(h, before) && h.choices.length === 0 },
    ] });
  scene({ id: 'jarvis-popup', langs: true, area: 'Jarvis wake popup with the numbered More actions row', kinds: ['popup'],
    make: font => codingHarness(font, { extra: { wakeText: 'Two.' } }),
    open: async h => { await h.pick(2); h.audio(5120); await settle(h); }, back: 'same',
    keys: [
      { label: 'digit 2 opens More actions', press: async h => { await h.key('2', { code: 'Digit2' }); }, ok: (h, font, before) => moved(h, before) },
      { label: 'ring swipe + tap opens More actions', press: async h => { await h.scroll('down'); await h.tap(); }, ok: (h, font, before) => moved(h, before) },
      { label: 'Esc closes the popup in place', press: async h => { await h.key('Escape'); },
        ok: (h, font, before) => signature(h) === signature({ ...h, pages: [before.page] }) && !/More actions/.test(container(h, 'jarvis-pop')?.content ?? '') }] });

  // ---- Collectors --------------------------------------------------------------------------------------------------
  // Everything the pixel renderer draws goes through Surface.text(). A call whose text needs more cells than it was
  // given is cut off, and an ellipsis in drawn text is a clip: record both, and every run, while a scene runs.
  // Strings the dictionary ends in an ellipsis on purpose ('Loading email…') are progress words, not clips.
  const authored = [...new Set(i18nExports.LANGS.flatMap(lang => Object.values(i18nExports.dictionaryFor(lang)))
    .filter(value => typeof value === 'string' && /…$/.test(value)).map(value => value.replace(/^[\s.]+/, '')))];
  const isAuthored = text => authored.some(value => text.includes(value));
  const ELLIPSIS = /…|\.\.\.\s*$/;
  const MARKDOWN = /\*\*[^*\r\n]+\*\*|__[^_\r\n]+__|`[^`\r\n]+`/;
  function watchPixelText() {
    const proto = fineExports.Surface.prototype;
    const original = proto.text;
    const drawn = [], runs = [];
    proto.text = function (text, x, y, maxCells, level) {
      const trimmed = text.trimEnd();
      const needed = fineExports.fineCells(trimmed, this.font);
      runs.push(trimmed);
      if (needed > maxCells || ELLIPSIS.test(trimmed)) drawn.push({ text: trimmed, font: this.font, needed, maxCells });
      return original.call(this, text, x, y, maxCells, level);
    };
    return { drawn, runs, stop: () => { proto.text = original; } };
  }

  // The native text containers of the page on screen, later in-place updates applied.
  const nativeContainers = h => (h.pages.at(-1).textObject ?? []).map(c => container(h, c.containerName) ?? c);
  // Containers whose text is a paragraph the firmware wraps by design (a reader page's body, the popup).
  const WRAPPING = new Set(['voice-body', 'jarvis-pop']);
  function nativeProblems(h, entry) {
    const problems = [];
    const isReader = h.pages.at(-1).textObject?.some(c => c.containerName === 'hint');
    for (const c of nativeContainers(h)) {
      const lines = (c.content ?? '').split('\n');
      const room = (c.width ?? 576) - 2 * (c.paddingLength ?? 0) - 4;
      const wraps = WRAPPING.has(c.containerName) || (isReader && c.containerName === 'body');
      lines.forEach((line, i) => {
        const w = nativeWidth(line.trimEnd());
        // The harness has no canvas: it measures a non-ASCII character as 9 px in the app and 21 px here, so only ASCII lines have an exact width.
        if (!wraps && w > room && /^[\u0000-\u007f]*$/.test(line)) problems.push(`${c.containerName} line ${i + 1} is ${w} px wide in ${room} px: "${line.trim().slice(0, 40)}"`);
        if (ELLIPSIS.test(line.trimEnd()) && !isAuthored(line) && !(entry.allowEllipsis ?? []).some(re => re.test(line)))
          problems.push(`${c.containerName} line ${i + 1} ends in an ellipsis: "${line.trim().slice(0, 40)}"`);
      });
      const rows = lines.filter(line => line.trim()).length;
      if (!wraps && c.height && c.containerName !== 'menu-cursor' && rows * mirrorExports.NATIVE_LINE > c.height + 4)
        problems.push(`${c.containerName} has ${rows} rows of ${mirrorExports.NATIVE_LINE} px in ${c.height} px`);
    }
    if (entry.plain) for (const c of nativeContainers(h)) if (MARKDOWN.test(c.content ?? '')) problems.push(`${c.containerName} shows Markdown markers: "${(c.content ?? '').match(MARKDOWN)?.[0]}"`);
    // The page-limits preflight (app/src/page-limits.ts) cuts any field over a firmware limit and says so in Diagnostics.
    for (const line of h.diagPages) if (/Page limits/.test(line)) problems.push(line);
    return problems;
  }

  const known = (id, font, check, lang = 'en') => KNOWN_FAILURES.find(k => k.scene === id && (k.font === undefined || k.font === font) && (k.lang ?? 'en') === lang && k.check === check);
  const fontsOf = entry => entry.fonts === 'all' ? FONTS : entry.fonts;

  // Runs `body(entry, font)` over every selected scene and font, collects the problems it returns, and fails on any that
  // is not a listed known failure. A known failure that stopped happening fails too, so the list cannot rot.
  // A scene runs in English in every font; a scene with `langs: true` also runs in the other eight languages in a few fonts
  // (native, the 5 px default, Blex, and the widest proportional font), where a longer translation is most likely to overflow.
  const LANG_FONTS = [NATIVE, 'scientifica', 'blex14', 'galmuri14'];
  const variants = (entry, fonts = fontsOf) => [
    ...fonts(entry).map(font => ({ font, lang: 'en' })),
    ...(entry.langs ? i18nExports.LANGS.filter(lang => lang !== 'en').flatMap(lang => LANG_FONTS.filter(font => fonts(entry).includes(font)).map(font => ({ font, lang }))) : []),
  ];
  async function run(check, body, { select = () => true, fonts = fontsOf } = {}) {
    const violations = [], stale = [];
    for (const entry of scenes.filter(select)) {
      for (const { font, lang } of variants(entry, fonts)) {
        activeLang = lang;
        let problems;
        try { problems = await body(entry, font); } finally { activeLang = 'en'; }
        const listed = known(entry.id, font, check, lang);
        const where = lang === 'en' ? font : `${font}, ${lang}`;
        if (problems.length && !listed) violations.push(`${entry.id} [${where}]: ${problems.join(' | ')}`);
        if (!problems.length && listed) stale.push(`${entry.id} [${where}]: known failure (${listed.why}) no longer happens; delete it from KNOWN_FAILURES`);
      }
    }
    assert.deepEqual(violations, [], `${check}: ${violations.length} violation(s)`);
    assert.deepEqual(stale, []);
  }

  const opened = async (entry, font) => { const h = await entry.make(font); await entry.open(h); await settle(h); return h; };

  // ---- Checks ------------------------------------------------------------------------------------------------------
  test('ui-guard registry: unique ids, every app Screen kind covered, back targets exist, every font offered is run', () => {
    const ids = scenes.map(entry => entry.id);
    assert.equal(new Set(ids).size, ids.length, 'scene ids are unique');
    const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
    const block = main.slice(main.indexOf('type Screen = ('), main.indexOf('type TextScreen'));
    const kinds = [...new Set([...block.matchAll(/\{ kind: '(\w+)'/g)].map(m => m[1]))];
    // A Screen kind that no scene covers is a screen nobody checks: add a scene, or list it here with the reason.
    const waived = {};
    const covered = new Set(scenes.flatMap(entry => entry.kinds));
    for (const kind of kinds) assert.ok(covered.has(kind) || waived[kind], `Screen kind "${kind}" has no ui-guard scene (tests/ui-guards.mjs)`);
    for (const entry of scenes) {
      assert.ok(entry.back, `${entry.id} needs a back rule`);
      assert.ok(['same', 'exit'].includes(entry.back) || ids.includes(entry.back), `${entry.id}: back target "${entry.back}" is not a scene`);
    }
    assert.deepEqual(FONTS.slice(1), [...fineExports.FINE_FONTS], 'every pixel font the picker offers is run');
    for (const k of KNOWN_FAILURES) assert.ok(k.why && (ids.includes(k.scene) || flows.some(f => f.id === k.scene)), 'a known failure names its scene (or flow) and the reason');
  });

  test('ui-guard 1 text overflow: no text is cut off or ellipsised in any scene, native and every pixel font', async () => {
    await run('overflow', async (entry, font) => {
      const watch = font === NATIVE ? undefined : watchPixelText();
      try {
        const h = await opened(entry, font);
        if (font === NATIVE) return nativeProblems(h, entry);
        const markdown = entry.plain ? watch.runs.filter(run => MARKDOWN.test(run)).map(run => `shows Markdown markers: "${run.match(MARKDOWN)[0]}"`) : [];
        return [...markdown, ...new Set(watch.drawn
          .filter(d => !(d.needed <= d.maxCells && isAuthored(d.text)) && !(entry.allowCut ?? []).some(re => re.test(d.text))
            && !(entry.allowEllipsis ?? []).some(re => re.test(d.text)))
          .map(d => `"${d.text}" needs ${d.needed} cells, has ${d.maxCells}`))];
      } finally { watch?.stop(); }
    });
  });

  // The long-name scene, in the fonts where room is tightest: the largest pixel font, Blex (proportional, measured in
  // pixels) and native. The standby label must be drawn, whole in its slot, with the name cut by '…' and the word
  // 'standby' kept; nothing else on the page may be cut.
  test('ui-guard long assistant name: the name ends with … in the largest pixel font, Blex and native; the label keeps its word', async () => {
    const entry = scenes.find(item => item.id === 'coding-reader-long-name');
    const largest = [...fineExports.FINE_FONTS].sort((a, b) => fineExports.fontHeight(b) - fineExports.fontHeight(a))[0];
    try {
      for (const font of [largest, 'blex14', NATIVE]) {
        const watch = font === NATIVE ? undefined : watchPixelText();
        try {
          const h = await opened(entry, font);
          if (font === NATIVE) {
            const slot = nativeContainers(h).map(c => (c.content ?? '').trim()).find(text => /standby$/.test(text));
            assert.ok(slot, `${font}: the standby label is shown`);
            assert.match(slot, /^Maxi\S*… standby$/, `${font}: the name is cut, the word stays ("${slot}")`);
            assert.ok(nativeWidth(slot) <= 160, `${font}: "${slot}" fits the 160 px slot`);
          } else {
            const label = watch.runs.find(run => /standby$/.test(run));
            assert.ok(label, `${font}: the standby label is drawn`);
            assert.match(label, /^Max\S*… standby$/, `${font}: the name is cut, the word stays ("${label}")`);
            const cut = watch.drawn.filter(d => d.needed > d.maxCells);
            assert.deepEqual(cut.map(d => d.text), [], `${font}: nothing drawn past its room`);
          }
        } finally { watch?.stop(); }
      }
    } finally {
      // The app under test set the shared name; later tests start from the default.
      assistantExports.setAssistantIdentity({ name: 'Krakora', phrase: 'Okay Krakora' });
    }
  });

  test('ui-guard 2 reachability: scrolling a list reaches its last row and draws it whole', async () => {
    await run('reach', async (entry, font) => {
      const watch = font === NATIVE ? undefined : watchPixelText();
      try {
        const h = await opened(entry, font);
        const seen = new Set();
        for (let i = 0; i < entry.reach.steps; i++) {
          await h.scroll('down');
          if (font === NATIVE) for (const line of (container(h, 'body')?.content ?? '').split('\n')) seen.add(line.replace(/^[> ]+/, '').trim());
        }
        await settle(h);
        if (font === NATIVE) { for (const line of (container(h, 'body')?.content ?? '').split('\n')) seen.add(line.replace(/^[> ]+/, '').trim()); }
        else for (const run of watch.runs) seen.add(run.replace(/^[> ]+/, '').trim());
        const problems = [];
        if (![...seen].some(line => line.startsWith(entry.reach.last))) problems.push(`the last row "${entry.reach.last}" was never drawn`);
        if (font !== NATIVE && watch.drawn.some(d => d.text.startsWith(entry.reach.last))) problems.push(`the last row "${entry.reach.last}" is cut off`);
        return problems;
      } finally { watch?.stop(); }
    }, { select: entry => entry.reach });
  });

  // A key acted when the glasses got a new page or, in a pixel font (the tiles are redrawn on the same page), new tiles.
  const moved = (h, before) => h.pages.at(-1) !== before.page || h.images.length > before.images;
  // The page on screen, reduced to what makes one screen different from another: its container names and its head text.
  const signature = h => {
    const page = h.pages.at(-1);
    return (page.textObject ?? []).map(c => c.containerName).filter(n => !/^jarvis/.test(n)).join(',') + ' | '
      + (container(h, 'head')?.content ?? '').replace(/\s+/g, ' ').replace(/ ?\{\d+\}/g, '').trim() + ' | images ' + (page.imageObject?.length ?? 0);
  };
  test('ui-guard 4 back target: Back from every scene lands where the registry says', async () => {
    await run('back', async (entry, font) => {
      const h = await opened(entry, font);
      const was = signature(h);
      await h.back();
      await settle(h);
      if (entry.back === 'exit') return h.exited() > 0 ? [] : ['Back did not close the app from a root screen'];
      if (entry.back === 'same') return signature(h) === was && h.exited() === 0 ? [] : ['Back changed the page; it should only close the popup'];
      const target = scenes.find(other => other.id === entry.back);
      const reference = await opened(target, font);
      const got = signature(h), want = signature(reference);
      return got === want ? [] : [`Back went to [${got}] instead of ${entry.back} [${want}]`];
    }, { fonts: () => [NATIVE] });
  });

  test('ui-guard 3 input: every popup and overlay acts on the keys it shows: digits, Enter, ring swipe + tap, Esc', async () => {
    await run('input', async (entry, font) => {
      const problems = [];
      for (const key of entry.keys) {
        const h = await opened(entry, font);
        const before = { page: h.pages.at(-1), images: h.images.length };
        await key.press(h);
        await settle(h);
        if (!key.ok(h, font, before)) problems.push(`${key.label}: nothing happened`);
      }
      return problems;
    }, { select: entry => entry.keys });
  });

  // ---- 5. No side effects ------------------------------------------------------------------------------------------
  // A flow that is opened and cancelled must store nothing and call no write API. `calls(h)` lists the writes made so far.
  const flows = [];
  const flow = entry => flows.push({ fonts: [NATIVE], ...entry });
  flow({ id: 'coding-text-choice-cancel', area: 'Cancelling a text choice has no send', make: withTextChoices,
    open: openTextPicker });
  const stored = h => JSON.stringify([...h.storage].filter(([key]) => !/^(demo:)?(module|last-page|open-thread|view-.*|position|place|wake.*)$/.test(key)).sort());
  const writes = h => JSON.stringify({ sends: h.sends, choices: h.choices, ai: (h.guard?.fake?.calls ?? []).filter(call => ['create', 'delete', 'engine'].includes(call[0])) });
  flow({ id: 'ai-select-models', area: 'AI Chat: Select models opened and cancelled', make: dataModule('ai'),
    open: async h => { await h.pickRow(1); await settle(h); } });
  flow({ id: 'ai-new-chat', area: 'AI Chat: New chat opened and left before anything is sent', make: dataModule('ai'),
    open: async h => { await h.pickRow(2); await settle(h); } });
  flow({ id: 'ai-open-chat', area: 'AI Chat: a chat opened and left', make: dataModule('ai'),
    open: async h => { await h.pickRow(3); await settle(h); } });
  flow({ id: 'coding-filter-agent', area: 'Coding: Filter by Agent opened and cancelled',
    open: async h => { await h.pickRow(1); await settle(h); } });
  flow({ id: 'coding-filter-workspace', area: 'Coding: Filter by Workspace opened and cancelled',
    open: async h => { await h.pickRow(2); await settle(h); } });
  flow({ id: 'chat-filter', area: 'Messaging: Filter opened and cancelled', make: dataModule('chat'),
    open: async h => { await h.pickRow(1); await settle(h); } });
  flow({ id: 'email-filter', area: 'Email: Filter opened and cancelled', make: dataModule('email'),
    open: async h => { await h.pickRow(1); await settle(h); } });
  // Ask AI (2026-12-18, ask-ai worker): a new chat is a draft until its first question (app/src/ai-draft.ts), so each
  // way into Ask AI, opened and left, creates nothing. The bridge capability aiPage offers it on lists and company pages.
  const askAiModule = module => dataModule(module, { capabilities: { modules: ['coding', 'email', 'chat', 'markets', 'ai', 'reader'],
    ai: ['local'], markets: { providers: [fixtures.marketModules['./markets-demo'].DEMO_MARKETS_PROVIDER] }, voice: true, aiPage: true } });
  flow({ id: 'ask-ai-messaging-menu', area: 'Ask AI from the Messaging list menu, opened and left', make: askAiModule('chat'),
    open: async h => { await h.menu(1122); await settle(h); } });
  flow({ id: 'ask-ai-email-ctrl-i', area: 'Ctrl+I (Ask AI) on the Email list, opened and left', make: askAiModule('email'),
    open: async h => { await h.key('i', { ctrlKey: true }); await settle(h); } });
  flow({ id: 'ask-ai-chat-page', area: 'Ask AI from a Messaging chat page, opened and left', make: askAiModule('chat'),
    open: async h => { await h.pickRow(2); await settle(h); await h.menu(1120); await settle(h); } });
  // The company page is opened before the baseline: opening it records the prices seen (markets-seen-prices), not Ask AI.
  flow({ id: 'ask-ai-markets-company', area: 'Ask AI on a Markets company page, opened and left',
    make: async font => { const h = await askAiModule('markets')(font); await h.pickRow(4); await settle(h); return h; },
    open: async h => { await h.menu(1122); await settle(h); } });
  flow({ id: 'font-page', area: 'Compare fonts opened and left', open: async h => { await h.key('F', { ctrlKey: true, shiftKey: true }); await settle(h); } });
  flow({ id: 'command-palette', area: 'Command palette opened and left', open: async h => { await h.key('p', { ctrlKey: true, shiftKey: true }); await settle(h); } });
  flow({ id: 'action-menu', area: 'Action menu opened and left', open: async h => { await h.key(',', { ctrlKey: true }); await settle(h); } });

  test('ui-guard 5 no side effects: a flow that is opened and cancelled stores and writes nothing', async () => {
    const violations = [], stale = [];
    for (const entry of flows) {
      const h = await (entry.make ?? codingHarness)(NATIVE);
      const before = [stored(h), writes(h)];
      await entry.open(h);
      await h.back();
      await settle(h);
      const after = [stored(h), writes(h)];
      const problems = [];
      if (before[0] !== after[0]) problems.push(`storage changed: ${after[0]}`);
      if (before[1] !== after[1]) problems.push(`writes: ${after[1]}`);
      const listed = known(entry.id, NATIVE, 'side-effects');
      if (problems.length && !listed) violations.push(`${entry.id}: ${problems.join(' | ')}`);
      if (!problems.length && listed) stale.push(`${entry.id}: known failure no longer happens; delete it`);
    }
    assert.deepEqual(violations, []);
    assert.deepEqual(stale, []);
  });
}
