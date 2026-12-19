// The nine interface languages (Eugene, 2026-11-30: "I think we should mirror the even apps own
// language support"): every dictionary complete and well-formed, every string the glasses show
// within its row's limit, the language chosen from the phone, and Chat time labels in the language.
// Synthetic data only. `REPORT=1 node --test tests/ui-languages.test.mjs` prints the widest string
// per limit per language.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

const { exports: i18n, sandbox: i18nSandbox } = loadI18n();
const text = load('text.ts', { TextEncoder });

// Width of native text as the app measures it (session-list.ts glassWidth): the firmware advances
// measured for printable ASCII, and for every other character what the phone's canvas reports for
// 21 px Arial. Arial's own advances stand in for that canvas (tests/fixtures/arial-21px-advances.json,
// from Windows arial.ttf); a wide character (CJK, kana, Hangul, full-width forms) is one em, 21 px,
// as a CJK font draws it at 21 px; anything else unknown counts 21 px. Accented letters measure
// wider in Arial than the firmware's base letters (e 10 px, Arial é 11.7 px), so this errs long.
const ARIAL = JSON.parse(readFileSync(new URL('./fixtures/arial-21px-advances.json', import.meta.url), 'utf8')).advances;
const isWide = c => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xa960 && c <= 0xa97f) || (c >= 0xac00 && c <= 0xd7a3) ||
  (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
const canvasWidth = value => [...value].reduce((sum, ch) => {
  const c = ch.codePointAt(0);
  return sum + (isWide(c) ? 21 : ARIAL[c.toString(16)] ?? 21);
}, 0);
const canvasDocument = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: canvasWidth(value) }) }) }) };
const VERSION = '1.0.115';
const list = load('session-list.ts', { __APP_VERSION__: VERSION, TextEncoder, document: canvasDocument,
  require: name => name === './i18n' ? i18n : text });
const glyphs = load('fonts/glyphs.ts'), proportional = load('fonts/proportional.ts');
const fine = load('fine-text.ts', { Uint8ClampedArray,
  require: name => ({ './i18n': i18n, './text': text, './fonts/glyphs': glyphs, './fonts/proportional': proportional })[name] });
const status = load('reader-status.ts', { require: () => i18n });
const hints = load('footer-hint.ts', { require: () => i18n });
const usageReset = load('usage-reset.ts', { require: () => i18n });
const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': { api: {} } })[name] });
const sort = load('sort.ts', { require: () => i18n });
const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': { api: {} }, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
const filters = load('filters.ts', { require: () => i18n });
const reader = load('reader-module.ts', { TextEncoder, require: name => ({ './i18n': i18n, './api': { api: {} }, './chat': chat, './session-list': list })[name] });
const ai = load('ai-chat.ts', { require: name => name === './coding-read' ? load('coding-read.ts') : i18n });

const LANGS = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
const w = list.glassWidth;
const bytes = value => new TextEncoder().encode(value).length;
const REPORT = process.env.REPORT === '1';
const widest = new Map(); // limit -> lang -> [width, text]
function within(limit, lang, value, width, max) {
  const row = widest.get(limit) ?? new Map();
  widest.set(limit, row);
  if (!row.has(lang) || row.get(lang)[0] < width) row.set(lang, [width, value]);
  return width <= max;
}
function inLang(lang, fn) {
  const before = i18n.getLang();
  i18n.setLang(lang);
  try { return fn(i18n.dictionaryFor(lang)); } finally { i18n.setLang(before); }
}
const t = (key, ...args) => i18n.t(key, ...args);

test('no-PC Reader and Markets instructions fit a native and Terminus list row in every language', () => {
  const { right, titleX } = fine.fineListLayout('terminus');
  for (const lang of LANGS) inLang(lang, () => {
    for (const key of ['offlineReaderIntake', 'marketsPhoneSetup']) {
      const line = t(key);
      assert.ok(w(' ' + line) <= list.MENU_LEFT.width - 4, `${lang} ${key}: ${w(' ' + line)}px`);
      assert.equal(fine.fineListTitle(line, right - titleX, 'terminus'), line, `${lang} ${key}`);
    }
  });
});

test('the nine languages are Even app\'s, each listed in its own name, in Even\'s order', () => {
  assert.deepEqual([...i18n.LANGS], LANGS);
  assert.deepEqual({ ...i18n.LANG_NAMES }, { en: 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', fr: 'Français', de: 'Deutsch',
    it: 'Italiano', ja: '日本語', ko: '한국어', es: 'Español' });
  // The phone's Settings list: Automatic first, then the nine in that order, each in its own name.
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const select = html.slice(html.indexOf('<select id="lang"'), html.indexOf('</select>', html.indexOf('<select id="lang"')));
  const options = [...select.matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)].map(m => [m[1], m[3], m[2].trim()]);
  assert.deepEqual(options.map(([value]) => value), ['auto', ...LANGS]);
  assert.deepEqual(options.slice(1).map(([, name]) => name), LANGS.map(l => i18n.LANG_NAMES[l]));
  assert.equal(options[0][2], 'data-i18n="langAuto"', 'Automatic is translated on the page');
});

test('every language has every English key, the same {N} placeholders, HTML tags, names and keys', () => {
  const en = i18n.dictionaryFor('en');
  // {0}..{9} and the assistant's {name} and {phrase} (assistant-name.ts): the same set in every language.
  const holes = value => (value.match(/\{(?:\d|name|phrase)\}/g) || []).sort().join();
  const tags = value => (value.match(/<[^>]+>/g) || []).join('');
  // Product and service names stay as they are; key names and pairing prefixes too.
  const NAMES = ['HUD Desk', 'Orca', 'Codex', 'Claude Code', 'Cursor', 'Hermes', 'Beeper', 'Gmail', 'WhatsApp', 'Even Realities', 'G2',
    'Tailscale', 'Ollama', 'ffmpeg', 'npm run pair', 'eho1.', 'eho2.', 'https://'];
  const keyNames = value => (value.match(/\b(?:Ctrl|Shift|Alt)\+[A-Za-z0-9,]+|\b(?:Enter|Esc|Tab|Space|PgDn|PgUp|F3)\b/g) || []).sort().join();
  for (const lang of LANGS) {
    const d = i18n.dictionaryFor(lang);
    assert.deepEqual(Object.keys(d).sort(), Object.keys(en).sort(), lang);
    for (const key of Object.keys(en)) {
      const where = `${lang}.${key}`;
      assert.equal(typeof d[key], 'string', where);
      assert.ok(d[key].trim(), `${where} is empty`);
      assert.equal(holes(d[key]), holes(en[key]), `${where} placeholders`);
      assert.equal(tags(d[key]), tags(en[key]), `${where} HTML tags`);
      for (const name of NAMES) if (en[key].includes(name)) assert.ok(d[key].includes(name), `${where} keeps '${name}'`);
      // The keys page writes arrows for the arrow keys in some languages ('↓ ↑' for 'Down Up').
      // The browser-site hint and licence button use “Enter” as a verb.
      if (key !== 'keysAll') {
        const keyCopy = value => key === 'readerBrowserHelp' ? value.replace(/^Enter one domain /, 'One domain ')
          : key === 'hudLicenceEnterKey' ? value.replace(/^Enter /, '') : value;
        assert.equal(keyNames(keyCopy(d[key])), keyNames(keyCopy(en[key])), `${where} key names`);
      }
    }
    // The status row logic depends on these shapes.
    assert.equal(d.workingWords.split('|').length, en.workingWords.split('|').length, `${lang} working words`);
    for (const key of ['statusWaiting', 'statusAttention', 'statusUnknown']) assert.ok(d[key].startsWith('/'), `${lang}.${key}`);
    assert.equal(d.backgroundSample.split('\n').length, 2, `${lang} background sample`);
    assert.match(d.backgroundSample, /^\/ [^\n]+\n> /, `${lang} background sample turns`);
    // The keys page: the same rows and group headings as English, every row 'action<TAB>keys'.
    const rows = d.keysAll.split('\n'), enRows = en.keysAll.split('\n');
    assert.equal(rows.length, enRows.length, `${lang} keys rows`);
    rows.forEach((row, i) => {
      assert.equal(row.startsWith('# '), enRows[i].startsWith('# '), `${lang} keys row ${i}: ${row}`);
      if (!row.startsWith('# ')) assert.equal(row.split('\t').length, 2, `${lang} keys row ${i}: ${row}`);
    });
  }
});

test('the Settings pen-review edits have copy in all nine languages', () => {
  const revised = ['settingsAdvanced', 'demoNoSlot', 'demoKept', 'pairHelp', 'extraDimmingNote', 'readerSettingsNote',
    'hudWeatherUnit', 'hudWeatherNote', 'keyAwakeNote', 'localCloudIntro', 'calIntro', 'calApiOff', 'calReadOnly',
    'calNoAccounts', 'mailSignatureNote', 'mailAddRun', 'libraryFoldersNote', 'newsFeedsNote', 'newsModeNote',
    'phoneCopyNote', 'readerSendIntro', 'readerSendStep2', 'readerSendStep3', 'readerSendNewKeyNote',
    'readerSendKeyNote', 'readerShareIntro', 'readerShareStep3', 'readerExtIntro', 'readerExtUpdate', 'readerBrowserHelp'];
  const removed = ['themeFollowing', 'mirrorKey', 'glassesPreviewNote', 'hudStartNote', 'hudStartHint', 'hudSlotsNote',
    'mailAccountsNote', 'languageNote', 'settingsVoiceNote'];
  for (const lang of LANGS) {
    const words = i18n.dictionaryFor(lang);
    for (const key of revised) assert.ok(Object.hasOwn(words, key) && words[key].trim(), lang + ' ' + key);
    for (const key of removed) assert.ok(!Object.hasOwn(words, key), lang + ' removed ' + key);
    assert.ok(words.hudWeatherNote.includes('Open-Meteo'), lang + ' weather disclosure');
    assert.ok(words.mailSignatureNote.includes('{0}'), lang + ' signature disclosure');
  }
});

test('the file header of every new language marks it as an agent translation pending review', () => {
  for (const file of ['zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ko', 'es']) {
    const head = readFileSync(new URL(`../app/src/i18n/${file}.ts`, import.meta.url), 'utf8').split('\n')[0];
    assert.match(head, /agent translation, native review pending \(2026-11-30\)/, file);
  }
});

// ---- Glasses limits ----
const MENU_PX = 210, MENU_BYTES = 32; // a long-press menu row (G2: 'Background: Tube xx dim' 218 px was cut)
const ROW = list.MENU_LEFT.width - 4; // a list row of native text with no right label
const RIGHT = list.MENU_RIGHT.width - 6; // the right label column (nativeRight keeps 6 px slack)
const TITLE_BYTES = 60; // session-list.ts menuTitle cuts a row title at 60 bytes
const LIST_BYTES = 63; // a native list item
const HINT_ROW = 544 - 6; // the voice page's instruction row and the reader status row (VOICE)
// A status-row note ('Find: ...', 'Archived · z undo') is written two spaces in from x 16 (main.ts
// statusNote, VOICE) and must end before the right part starts: the hold hint and page counter,
// right-aligned in HINT (x 280, 280 px, 6 px slack), with a space between.
const noteRoom = () => 280 + 280 - 6 - w(`${t('hintTap')} ${t('pageCounter', 12, 34)}`) - w(' ') - 16;

function menuLabels() {
  return [t('refreshSessions'), t('menuNewSession'), t('menuUsage'), t('refresh'), t('chatTranscribeMenu'), t('chatTranslateOff'),
    ...LANGS.map(target => t('chatTranslateTo', i18n.LANG_NAMES[target])),
    t('usingFont', `${t('nativeText')} ${fine.NATIVE_SIZE}`), ...fine.FINE_FONTS.map(f => t('usingFont', fine.fineMenuLabel(f))),
    ...fine.TURN_BACKGROUNDS.map(option => t('background', fine.turnBackgroundLabel(option))),
    ...Array.from({ length: 15 }, (_, i) => t('extraDimmingMenu', i === 0 ? t('extraDimmingOff') : i)),
    // A Reader document (2026-11-30): Convert… (one row: the per-engine 'Convert with Claude (cloud)'
    // rows were too wide) and Delete; a link's Fetch again and Save to Wayback… (the same day); the
    // Reader list's 'PDFs: Local' setting row in each of its values.
    t('readerConvertMenu'), t('readerDelete'), ...reader.PDF_SETTINGS.map(setting => reader.pdfSettingMenuLabel(setting)),
    reader.linkActionLabel('refetch'), reader.linkActionLabel('archive'),
    ...['readerContents', 'readerGoPage', 'readerGoPercent', 'readerBookmarks', 'readerFind', 'readerBackToPlace',
      'readerFindNext', 'readerFindPrevious', 'readerMoreActions'].map(key => t(key)),
    // A Chat or Email page with PDFs (2026-11-30); a Chat page with links (2026-12-06).
    t('readerOpenPdf'), t('readerOpenLink'), t('aiAsk'), t('aiOpenItem'),
    // A Reader document's Send to a chat… (2026-12-02).
    t('shareToChatMenu'),
    // The Coding list's sort row (2026-12-02): 'Sort: Recent', 'Sort: Agent activity'.
    ...Array.from(sort.CODING_SORTS, order => sort.sortMenuLabel(order))];
}

test('every long-press menu row fits the glasses menu (210 px, 32 bytes) in every language', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    for (const label of menuLabels()) {
      expect(within('menu row', lang, label, w(label), MENU_PX), `${lang}: '${label}' is ${w(label)} px`);
      expect(bytes(label) <= MENU_BYTES, `${lang}: '${label}' is ${bytes(label)} bytes`);
    }
  });
  assert.deepEqual(problems, []);
});

test('Chat status hints, action words, and working labels fit the status row beside Pg12/34 in every language', () => {
  const problems = [];
  for (const lang of LANGS) inLang(lang, () => {
    const room = 544 - w(t('pageCounter', 12, 34)) - 16;
    for (const label of [
      t('chatTapImage'), t('chatTapTranscribe'), t('chatTapTranslate'), t('chatTapLink'), t('chatTapRetry'),
      chat.chatActionBarText(['image', 'transcribe'], 0),
      chat.chatActionBarText(['transcribe', 'translate'], 1),
      t('chatStatusTranscribing'), t('chatStatusTranscribingOf', 2, 3), t('chatStatusTranslating'),
    ]) {
      if (w(label) > room) problems.push(`${lang}: '${label}' is ${w(label)} px > ${room}`);
    }
    // Every single action word fits a fallback list row well inside 210 px and 32 bytes.
    for (const action of chat.CHAT_ACTION_ORDER) {
      const word = chat.chatActionWord(action);
      if (w(word) > MENU_PX) problems.push(`${lang}: action '${word}' is ${w(word)} px > ${MENU_PX}`);
      if (bytes(word) > MENU_BYTES) problems.push(`${lang}: action '${word}' is ${bytes(word)} bytes > ${MENU_BYTES}`);
    }
  });
  assert.deepEqual(problems, []);
});

// Row 0 (Eugene, 2026-11-30): '[Email 388]' left, 'HUD Desk 1.0.x' centred, '1-8 of 16,454' right.
// Everyday rows keep all three; past that (a deep page of a long list, thousands unread) the version
// gives way and the button and the range still never meet (session-list.ts moduleHeading).
test('row 0 keeps the button with its unread count left of the centred version and the range right of it', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  const version = list.sessionHeading();
  assert.equal(version, `HUD Desk ${VERSION}`);
  const centre = (576 - w(version)) / 2 - list.MENU_HEAD.xPosition;
  const versionEnd = list.MENU_HEAD.xPosition + centre + w(version);
  const rightEnd = list.MENU_COUNT.xPosition + list.MENU_COUNT.width - 6;
  const rightRoom = rightEnd - versionEnd - w(' ');
  const label = module => list.moduleLabel(module);
  for (const lang of LANGS) inLang(lang, () => {
    // Everyday: up to 99 unread sessions, 9,999+ unread mail, 999 unread chats and documents; the
    // first pages of a list of up to 99,999 (exact or still loading).
    const everyday = [['coding', 99, list.rangeLabel(14, 7, 99)], ['email', 388, list.rangeLabel(0, 10, 16454)],
      ['email', 10000, list.rangeLabel(70, 8, 99999, false)], ['chat', 999, list.rangeLabel(16, 8, 999)],
      ['reader', 999, list.rangeLabel(0, 8, 120)], ['email', 388, list.rangeLabel(986, 7, 1200)],
      ['ai', 0, list.rangeLabel(0, 8, 120)],
      // 'of many' (2026-11-30): an older bridge or one still counting.
      ['chat', 999, list.rangeLabel(0, 8)], ['email', 10000, list.rangeLabel(63, 7, 1200, false)]];
    for (const [module, unread, right] of everyday) {
      const button = list.moduleButton(label(module), unread);
      expect(within('module button', lang, button, w(button) + w(' '), centre), `${lang}: ${button}`);
      expect(within('row 0 range', lang, right, w(right), rightRoom), `${lang}: '${right}' is ${w(right)} px of ${rightRoom}`);
      expect(list.moduleHeading(label(module), version, unread, right).endsWith(version), `${lang}: ${button} ... ${right} lost the version`);
    }
    // Toasts in the range's place (listToast) still fit right of the version (the Reader's Fetch again
    // and Save to Wayback toasts from 1.0.123 included).
    for (const toast of [t('readerConverting'), t('readerDeleted'), t('readerFetching'), t('readerSavingWayback'), t('readerPdfSaved')]) {
      expect(within('row 0 toast', lang, toast, w(toast), rightRoom), `${lang}: '${toast}' is ${w(toast)} px of ${rightRoom}`);
    }
    // Extremes (lists of up to 99,999 items): the version gives way; button and range never meet and
    // the range fits its container.
    const extremes = [['coding', 10000, list.rangeLabel(99976, 23, 99999)], ['chat', 10000, list.rangeLabel(9991, 8, 9999, false)],
      ['email', 10000, list.rangeLabel(16440, 14, 16454)], ['reader', 0, list.rangeLabel(99990, 10, 99999)],
      ['email', 10000, list.rangeLabel(99976, 23)], ['email', 10000, list.rangeLabel(993, 7, 1200, false)]];
    for (const [module, unread, right] of [...everyday, ...extremes]) {
      const head = list.moduleHeading(label(module), version, unread, right);
      const button = list.moduleButton(label(module), unread);
      const rightStart = rightEnd - w(right);
      expect(w(right) <= list.MENU_COUNT.width - 6, `${lang}: '${right}' wider than its container`);
      if (head.endsWith(version)) {
        const versionStart = list.MENU_HEAD.xPosition + w(head.slice(0, -version.length));
        expect(versionStart + w(version) + w(' ') <= rightStart, `${lang}: '${head}' runs into '${right}'`);
      } else {
        expect(head === button, `${lang}: '${head}'`);
        expect(list.MENU_HEAD.xPosition + w(button) + w(' ') <= rightStart, `${lang}: '${button}' meets '${right}'`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

test('AI Chat picker rows, confirmation, provider columns and status fit all nine languages', () => {
  const problems = [];
  const check = (ok, why) => { if (!ok) problems.push(why); };
  const engines = ['local', 'claude', 'codex', 'cursor', 'antigravity', 'openrouter', 'gemini'];
  for (const lang of LANGS) inLang(lang, () => {
    const entries = engines.map(engine => ({ engine, title: 'Item', updatedAt: 1 }));
    const labels = [...ai.aiEngineRows(engines.map(id => ({ id, available: true }))).map(row => row.label),
      ...ai.aiEngineRows([{ id: 'local', available: true, web: true }]).map(row => row.label),
      ...entries.map(ai.aiContinue), ...['aiSelectModels', 'aiNew', 'aiDeleteQuestion', 'readerDeleteNo', 'readerDeleteYes', 'cancel'].map(key => t(key))];
    for (const label of labels) {
      check(bytes(label) <= 48 && w('> ' + label) <= 552, `${lang} ${label}: ${bytes(label)} B, ${w(label)} px`);
      for (const font of fine.FINE_FONTS) {
        const layout = fine.fineListLayout(font);
        check(fine.fineListTitle(label, layout.right - layout.itemX, font, false) === label, `${lang} ${font} ${label}`);
      }
    }
    for (const entry of entries) {
      const { right } = ai.aiColumns(entry);
      check(w(right) <= RIGHT && bytes(right) < 48, `${lang} ${right}`);
      for (const font of fine.FINE_FONTS) {
        check(fine.fineMeasure(font)(right) <= RIGHT, `${lang} ${font} ${right}`);
      }
    }
    check(w(t('aiThinking') + '...') + 235 + 40 + w(t('pageCounter', 12, 34)) < HINT_ROW, `${lang} AI status`);
    check(w(t('aiNoWebQuota', 'OpenRouter')) <= 552, `${lang} AI no-web note`);
    check(w(t('aiDefaultFallback', 'Claude', 'Ollama')) <= 552, `${lang} AI default fallback note`);
    for (const key of ['aiOllamaNoWebCredits', 'aiOllamaNoWeb']) {
      check(w('> ' + t(key)) <= 552, `${lang} ${key}`);
    }
    for (const reason of ['model unavailable', 'provider overloaded', 'rate limited', 'quota used up', 'out of credits', 'authentication failed',
      'invalid engine config', 'request rejected', 'location unsupported', 'engine timed out', 'engine did not start', 'answer too long',
      'engine gave no answer', 'engine failed', 'web limit reached']) {
      const label = ai.aiTurnFailure({ engine: 'openrouter', error: reason });
      check(w(label) <= 552, `${lang} ${label}`);
    }
  });
  assert.deepEqual(problems, []);
});

test('large Reader turns localize the first answer line, progress and structured refusal, with a legacy fallback', () => {
  for (const lang of LANGS) inLang(lang, () => {
    const chat = { engine: 'gemini', item: { kind: 'reader', id: 'fixture' } };
    assert.equal(ai.aiTranscript({ ...chat, history: [{ role: 'assistant', content: 'Answer [Page 2].',
      documentMode: 'relevant' }] }).text, '> ' + t('aiDocumentRelevant') + '\nAnswer [Page 2].', lang);
    const pending = { ...chat, history: [], pending: 'Question' };
    assert.equal(ai.aiTranscript({ ...pending, progress: { done: 2, total: 3 } }).text,
      '/ Question\n' + t('aiDocumentProgress', 2, 3), lang);
    assert.equal(ai.aiTranscript({ ...pending, progress: { done: 3, total: 3 } }).text,
      '/ Question\n' + t('aiDocumentCombining'), lang);
    const failure = { ...chat, error: 'context too large' };
    assert.equal(ai.aiTurnFailure(failure), 'Gemini: ' + t('aiTooLarge'), lang);
    assert.equal(ai.aiTurnFailure({ ...failure, size: { sourceTokens: 850, limit: 450, unit: 'tokens', maxCalls: 12,
      alternative: { engine: 'openrouter', model: 'fixture/model' } } }),
    ['Gemini: ' + t('aiSizeTokens', 850, 450), t('aiSizeCallCap', 12), t('aiSizeTryModel', 'OpenRouter fixture/model')].join(' '), lang);
  });
});

test('row 0 numbers are written as the interface language writes them', () => {
  // The last column: 'of many' (Eugene, 2026-11-30) when the bridge cannot give the total, still
  // counting (exact false) or an older bridge (no total), in each language's own words.
  const cases = { en: ['16,454', '1-10 of 16,454', '1-8 of many'], de: ['16.454', '1-10 von 16.454', '1-8 von vielen'],
    fr: ['16 454', '1-10 sur 16 454', '1-8 sur plusieurs'], ja: ['16,454', '1-10 / 16,454', '1-8 / 多数'],
    ko: ['16,454', '16,454개 중 1-10', '다수 중 1-8'], 'zh-Hans': ['16,454', '1-10，共 16,454', '1-8，共多项'],
    'zh-Hant': ['16,454', '1-10，共 16,454', '1-8，共多項'], it: ['16.454', '1-10 di 16.454', '1-8 di molti'],
    es: ['16.454', '1-10 de 16.454', '1-8 de muchos'] };
  assert.deepEqual(Object.keys(cases).sort(), [...LANGS].sort());
  for (const [lang, [count, exact, many]] of Object.entries(cases)) inLang(lang, () => {
    assert.equal(list.formatCount(16454), count, lang);
    assert.equal(list.rangeLabel(0, 10, 16454), exact, lang);
    assert.equal(list.rangeLabel(0, 8, 120, false), many, `${lang}: still counting`);
    assert.equal(list.rangeLabel(0, 8), many, `${lang}: an older bridge, no total`);
    assert.equal(list.rangeLabel(0, 8, 5, false), many, `${lang}: a count below the page end is not shown either`);
    // A plain space, never U+202F (French): the glasses' font draws it.
    assert.doesNotMatch(list.rangeLabel(0, 10, 16454), /[   ]/u, lang);
  });
  inLang('de', () => assert.equal(list.moduleButton(t('moduleEmail'), 16454), '[E-Mail {9.999+}]'));
});

// Braces on row 0's unread count (Eugene, 2026-12-02: "for each of the modules for the unread messages it
// should be in a {} ie. [Messaging {4}]"): only the unread count, never at zero or for an unknown count,
// never on the range; every module in every language, and German (the widest Latin labels) keeps the
// version beside an everyday count.
test('row 0 writes the unread count in braces, none at zero, never on the range, in every language', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  const modules = ['coding', 'email', 'chat', 'reader', 'ai'];
  for (const lang of LANGS) inLang(lang, () => {
    for (const module of modules) {
      const label = list.moduleLabel(module);
      for (const none of [0, -3, NaN, Infinity, undefined]) {
        expect(list.moduleButton(label, none) === `[${label}]`, `${lang} ${module} ${none}: '${list.moduleButton(label, none)}'`);
      }
      expect(list.moduleButton(label, 4) === `[${label} {4}]`, `${lang} ${module}: '${list.moduleButton(label, 4)}'`);
      const many = `${list.formatCount(list.UNREAD_SHOWN_MAX)}+`;
      expect(list.moduleButton(label, 16454) === `[${label} {${many}}]`, `${lang} ${module}: '${list.moduleButton(label, 16454)}'`);
      // One pair of braces, around digits (and the '+' of 9,999+) only.
      expect(/^\[[^{}]+ \{[\d.,  +]+\}\]$/u.test(list.moduleButton(label, 388)), `${lang} ${module}: '${list.moduleButton(label, 388)}'`);
    }
    // The range is a position and a total, not an unread count: no braces.
    for (const range of [list.rangeLabel(0, 8, 56), list.rangeLabel(0, 8), list.rangeLabel(9990, 9, 9999)]) {
      expect(!/[{}]/.test(range), `${lang}: range '${range}'`);
    }
  });
  inLang('en', () => assert.equal(list.moduleButton(t('moduleChat'), 4), '[Messaging {4}]'));
  inLang('de', () => {
    const version = list.sessionHeading();
    for (const [module, unread] of [['chat', 999], ['email', 16454], ['coding', 99], ['reader', 999], ['ai', 999]]) {
      const head = list.moduleHeading(list.moduleLabel(module), version, unread, list.rangeLabel(0, 8, 120));
      expect(head.startsWith(list.moduleButton(list.moduleLabel(module), unread)) && head.endsWith(version), `de ${module} ${unread}: '${head}'`);
    }
    assert.equal(list.moduleButton(t('moduleChat'), 999), '[Nachrichten {999}]');
  });
  assert.deepEqual(problems, []);
});

test('the filter rows show their title whole beside the right label, and list rows fit a row', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    // Filter by Agent under Sessions Orca Panes / Unattached (2026-11-30, renamed 2026-12-01): the setting
    // alone and with each agent name the app knows ('Unattached · OpenCode'), as list.originAgentLabel
    // shortens it.
    const origins = ['originOrca', 'originOutside'].map(key => t(key));
    const agents = ['', 'Hermes', 'Claude', 'Codex', 'Cursor', 'OpenCode', 'Gemini', 'OpenClaude', 'opencode2'];
    const originLeads = origins.flatMap(origin => agents.map(agent => ['filterAgent', list.originAgentLabel(origin, agent)]));
    for (const origin of origins) for (const agent of agents) {
      const label = list.originAgentLabel(origin, agent);
      expect(label.startsWith(`[${origin}`), `${lang}: '${label}' keeps '${origin}' whole`);
      expect(!agent || label.includes(` · ${agent.slice(0, 1)}`), `${lang}: '${label}' names the agent`);
      // The agents session-list.ts agentLabel names are never shortened (an unknown id may be).
      const known = ['Hermes', 'Claude', 'Codex', 'Cursor', 'OpenCode', 'Gemini'].includes(agent);
      expect(!known || label === `[${origin} · ${agent}]`, `${lang}: '${label}' shortens '${agent}'`);
    }
    const leads = [['filterAgent', `[${t('allAgents')}]`], ['filterWorkspace', `[${t('allWorkspaces')}]`],
      ['filterWorkspace', `[${t('countSelected', 12)}]`], ['filterWorkspace', `[${t('noneSelected')}]`],
      ['mailFilter', `[${t('mailNoLabels')}]`], ['mailFilter', `[${t('chatAllNetworks')}]`], ...originLeads];
    for (const [key, right] of leads) {
      const title = t(key);
      expect(within('right label', lang, right, w(right), RIGHT), `${lang}: '${right}' is ${w(right)} px`);
      const room = list.MENU_LEFT.width - 4 - w(right) - 8;
      expect(within('filter row title', lang, title, w(` ${title}`), room), `${lang}: '${title}' beside '${right}'`);
      expect(bytes(title) <= TITLE_BYTES, `${lang}: '${title}' bytes`);
      // The row as the glasses get it: not shortened.
      expect(list.menuNativeText([{ marker: '*', title, right }]) === ` ${title}`, `${lang}: ${key} row shortened`);
    }
    const rows = ['mailLoading', 'mailLoadingMore', 'connectingOrca', 'chatUnavailable', 'mailUnavailable', 'done', 'allAgents',
      'recentWorkspaces', 'otherWorkspaces', 'hermesBots', 'hermesSessions', 'hermesJobs', 'unavailableSection', 'moreBelow', 'moreAbove',
      'mailFilterAddress', 'mailNoMatches', 'finderNoMatch', 'loadingShort', 'commandQuickOpen', 'commandRecent', 'commandCompose',
      'commandFind', 'keysTitle', 'smallerFonts', 'extraDimming', 'compareFonts', 'compareBackgrounds', 'newTitle', 'step1', 'launch',
      'cancel', 'chatEmpty', 'readerEmpty', 'readerUnavailable', 'readerUntitled'].map(key => t(key));
    rows.push(t('mailSearchResult', 'Receipts'), t('commandGoTo', t('moduleEmail')), `[x] ${t('allWorkspaces')}`, `[x] ${t('chatAllNetworks')}`,
      t('unavailableSuffix', 'porttracker'), t('step2', 'porttracker'), t('step3', 'Codex'), t('step4'));
    for (const row of rows) {
      expect(within('list row', lang, row, w(` ${row}`), ROW), `${lang}: '${row}' is ${w(row)} px`);
      expect(bytes(row) <= LIST_BYTES, `${lang}: '${row}' bytes`);
    }
  });
  assert.deepEqual(problems, []);
});

test('Gmail categories fit glasses picker rows and filter summaries in all nine languages', () => {
  const labels = ['PERSONAL', 'PROMOTIONS', 'SOCIAL', 'UPDATES', 'FORUMS']
    .map(id => ({ id: `CATEGORY_${id}`, name: id, unread: 5000, unreadExact: false }));
  const account = { id: 'fixture', short: 'F', ok: true };
  const picks = new Set(labels.map(label => `fixture:${label.id}`));
  for (const lang of LANGS) inLang(lang, () => {
    const [page] = mail.labelPickerPages([{ account, labels }], picks);
    for (const [i, label] of labels.entries()) {
      const name = mail.mailLabelName(label);
      const row = page[i + 2].text;
      assert.equal(row, `[x] ${name} (5000+)`);
      assert.ok(within('Gmail category picker', lang, row, w(`> ${row}`), ROW));
      assert.ok(bytes(row) <= list.COMPACT_ROW_BYTES, `${lang}: ${row}`);
      for (const font of fine.FINE_FONTS) {
        const layout = fine.fineListLayout(font);
        assert.equal(fine.fineListTitle(row, layout.right - layout.itemX, font, false), row, `${lang} ${font}`);
      }
      // Long extras so only the category name fits beside +99 (the packing under test).
      const extras = Array.from({ length: 99 }, () => 'ExtraLabelNameThatWillNotFit');
      const summary = mail.mailFilterColumn([name, ...extras]);
      assert.equal(summary, `[${name} +99]`, lang);
      assert.ok(within('Gmail category filter summary', lang, summary, w(summary), RIGHT));
    }
  });
});

// The pickers' Sessions row (2026-11-30): all three choices with brackets on the current one,
// 'Sessions: All [Orca Panes] Unattached' (renamed 2026-12-01 from 'Orca' and 'Outside Orca'). A native
// picker row is '> ' and the row, cut at 48 bytes
// (main.ts compatibilityText); a pixel-font picker row starts at itemX and is cut with '…' at the
// right edge (fine-text.ts fineListBase). Either cut would lose a bracket: neither may happen.
test('the Sessions toggle row fits every picker with its brackets, in every state and language', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    // The third choice never starts with the second: no row reads 'Orca Orca 以外' (2026-11-30).
    expect(!filters.originLabel('outside').startsWith(filters.originLabel('orca')), `${lang}: '${filters.originLabel('outside')}' starts with '${filters.originLabel('orca')}'`);
    for (const origin of filters.SESSION_ORIGINS) {
      const row = filters.originToggleRow(origin);
      const chosen = `[${filters.originLabel(origin)}]`;
      expect(row.split('[').length === 2 && row.split(']').length === 2 && row.includes(chosen), `${lang}: '${row}' brackets ${chosen}`);
      expect(within('sessions toggle (native)', lang, row, w(`> ${row}`), ROW), `${lang}: '> ${row}' is ${w(`> ${row}`)} of ${ROW} px`);
      expect(bytes(row) <= list.COMPACT_ROW_BYTES, `${lang}: '${row}' is ${bytes(row)} of ${list.COMPACT_ROW_BYTES} bytes`);
      for (const font of fine.FINE_FONTS) {
        const L = fine.fineListLayout(font);
        expect(fine.fineListTitle(row, L.right - L.itemX, font, false) === row, `${lang} ${font}: '${row}' is cut`);
      }
    }
  });
  assert.deepEqual(problems, []);
  // Chinese, Japanese and Korean say 'independent' for Unattached (2026-12-01): one word that also reads
  // alone in the Filter by Agent label ('[独立 · Claude]'). Japanese writes All as 全て here: with すべて
  // the row is 50 bytes, over the compact row's 48.
  // Array.from: a plain array of this realm (the module runs in a vm context).
  const rows = lang => inLang(lang, () => Array.from(filters.SESSION_ORIGINS, filters.originToggleRow));
  assert.deepEqual(rows('en'), ['Sessions: [All] Orca Panes Unattached', 'Sessions: All [Orca Panes] Unattached', 'Sessions: All Orca Panes [Unattached]']);
  assert.deepEqual(rows('zh-Hans'), ['会话: [全部] Orca 窗格 独立', '会话: 全部 [Orca 窗格] 独立', '会话: 全部 Orca 窗格 [独立]']);
  assert.deepEqual(rows('zh-Hant'), ['工作階段: [全部] Orca 窗格 獨立', '工作階段: 全部 [Orca 窗格] 獨立', '工作階段: 全部 Orca 窗格 [獨立]']);
  assert.deepEqual(rows('ja'), ['セッション: [全て] Orca ペイン 独立', 'セッション: 全て [Orca ペイン] 独立', 'セッション: 全て Orca ペイン [独立]']);
  assert.deepEqual(rows('ko'), ['세션: [전체] Orca 패널 독립', '세션: 전체 [Orca 패널] 독립', '세션: 전체 Orca 패널 [독립]']);
  assert.equal(inLang('ja', () => list.originAgentLabel(filters.originLabel('outside'), 'Claude')), '[独立 · Claude]');
  assert.equal(inLang('en', () => list.originAgentLabel(filters.originLabel('outside'), 'Claude')), '[Unattached · Claude]');
});

// The pickers' sort row (2026-12-02): every order with brackets on the current one, as the Sessions row:
// 'Sort: [Recent] Unread first' on Filter by Network. The same limits as the Sessions row: a native picker
// row is '> ' and the row within the list width, cut at 48 bytes (compact rows); a pixel-font picker row
// is cut with '…' at its right edge. Neither cut may happen: it would lose a bracket or an order's name.
const SORT_ROWS = [['chat', () => sort.CHAT_SORTS], ['coding', () => sort.CODING_SORTS]];
test('the sort rows fit every picker with their brackets, in every order and language', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    for (const [name, options] of SORT_ROWS) {
      const all = Array.from(options());
      for (const current of all) {
        const row = sort.sortToggleRow(all, current);
        const chosen = `[${sort.sortLabel(current)}]`;
        expect(row.split('[').length === 2 && row.split(']').length === 2 && row.includes(chosen), `${lang} ${name}: '${row}' brackets ${chosen}`);
        for (const option of all) expect(row.includes(sort.sortLabel(option)), `${lang} ${name}: '${row}' names ${option}`);
        expect(within(`${name} sort toggle (native)`, lang, row, w(`> ${row}`), ROW), `${lang}: '> ${row}' is ${w(`> ${row}`)} of ${ROW} px`);
        expect(bytes(row) <= list.COMPACT_ROW_BYTES, `${lang}: '${row}' is ${bytes(row)} of ${list.COMPACT_ROW_BYTES} bytes`);
        for (const font of fine.FINE_FONTS) {
          const L = fine.fineListLayout(font);
          expect(fine.fineListTitle(row, L.right - L.itemX, font, false) === row, `${lang} ${font}: '${row}' is cut`);
        }
      }
    }
  });
  assert.deepEqual(problems, []);
  const rows = lang => inLang(lang, () => Array.from(sort.CHAT_SORTS, current => sort.sortToggleRow(sort.CHAT_SORTS, current)));
  assert.deepEqual(rows('en'), ['Sort: [Recent] Unread first', 'Sort: Recent [Unread first]']);
  assert.deepEqual(rows('de'), ['Sortierung: [Neueste] Ungelesene zuerst', 'Sortierung: Neueste [Ungelesene zuerst]']);
  const coding = lang => inLang(lang, () => Array.from(sort.CODING_SORTS, current => sort.sortToggleRow(sort.CODING_SORTS, current)));
  assert.deepEqual(coding('en'), ['Sort: [Recent] Agent activity', 'Sort: Recent [Agent activity]']);
  assert.deepEqual(inLang('en', () => Array.from(sort.CODING_SORTS, sort.sortMenuLabel)), ['Sort: Recent', 'Sort: Agent activity']);
});

// Coding rows' right label (Eugene, 2026-12-01: "shouldn't it show the repo name and embedded worktree
// name?"): '[repo/Agent]' in a main checkout, '[repo/worktree/Agent]' in a child worktree. Too wide for
// the right column: the worktree first, then the repo, each down to one character and '...' (every
// font has '.'; Sony 8x16 and Cronyx 17 have no '…'); the agent is never shortened.
test('Coding rows name repo and worktree; the worktree is shortened first, and a pixel font fits more', () => {
  const label = list.sessionAgentLabel;
  assert.equal(label('orca-glass', 'claude'), '[orca-glass/Claude]');
  assert.equal(label('', 'claude'), '[Claude]');
  assert.equal(label('repo', 'codex', 'fix'), '[repo/fix/Codex]');
  const child = label('orca-glass', 'claude', 'phone-lists');
  assert.match(child, /^\[orca-glass\/ph[a-z-]*\.\.\.\/Claude\]$/);
  const both = label('a-very-long-repository-name-for-tests', 'opencode', 'feature-branch');
  assert.match(both, /^\[a-very-l[a-z-]*\.\.\.\/f\.\.\.\/OpenCode\]$/);
  for (const value of [child, both, label('orca-glass', 'gemini', 'x'.repeat(80)), label('仓库名称很长的仓库', 'claude', '工作树')]) {
    assert.ok(w(value) <= RIGHT, `'${value}' is ${w(value)} of ${RIGHT} px`);
    assert.doesNotMatch(value, /…/);
  }
  // Native text has no room for 'phone-lists'; Terminus 6x12 has: the pixel list fits the parts again.
  const fit = list.sessionAgentFit('orca-glass', 'claude', 'phone-lists');
  assert.equal(text.fitLabel(fit.parts, fit.keep, value => [...value].length * 6 <= fine.RIGHT_LABEL_ROOM), '[orca-glass/phone-lists/Claude]');
  const fitted = fine.fineListBase({ rows: [{ marker: '-', title: 'Fixture', right: child, rightFit: fit }] }, 'terminus');
  const whole = fine.fineListBase({ rows: [{ marker: '-', title: 'Fixture', right: '[orca-glass/phone-lists/Claude]' }] }, 'terminus');
  assert.ok(Buffer.from(fitted).equals(Buffer.from(whole)), 'Terminus draws the whole worktree name');
});

// The phone's 'On your glasses' strip (glasses-mirror.ts) draws row 0 of a native module list from its
// words (2026-12-01: it left out the range '1-7 of 7' that the glasses draw). In the phone's font (HD
// Mono at 15 px: 9 px a letter; CJK and Hangul from the system font, about 15 px) every module, unread
// count, range and language keeps the range whole and right-aligned, the button clear of it, and the
// version, when shown, clear of both.
test('the phone strip draws row 0 with its range in every module and language, the version never overlapping', () => {
  const mirror = load('glasses-mirror.ts', { Proxy, Reflect, Uint8Array, Uint8ClampedArray, ArrayBuffer });
  const phoneWidth = value => [...value].reduce((sum, ch) => sum + (isWide(ch.codePointAt(0)) ? 15 : 9), 0);
  const box = (name, geometry, content) => ({ kind: 'text', name, id: geometry.containerID ?? 1, x: geometry.xPosition, y: 0, w: geometry.width,
    h: 28, z: 0, content, border: 0, borderColor: 15, padding: 0, level: 4 });
  const problems = [];
  let versionShown = 0, rows = 0;
  for (const lang of LANGS) inLang(lang, () => {
    for (const module of ['moduleCoding', 'moduleEmail', 'moduleChat', 'moduleReader', 'moduleAi']) {
      for (const unread of [0, 5, 12345]) {
        for (const range of [list.rangeLabel(0, 7, 7), list.rangeLabel(0, 8), list.rangeLabel(9990, 9, 9999), '']) {
          const head = box('head', list.MENU_HEAD, list.moduleHeading(t(module), `HUD Desk ${VERSION}`, unread, range));
          const count = box('menu-count', list.MENU_COUNT, list.nativeRight(range, list.MENU_COUNT.width));
          const row = mirror.rowZeroLayout(head, count, phoneWidth);
          const where = `${lang} ${module} unread ${unread} '${range}'`;
          rows++;
          if (row.range !== range) problems.push(`${where}: range '${row.range}'`);
          if (range && phoneWidth(range) > row.room) problems.push(`${where}: range ${phoneWidth(range)} of ${row.room} px`);
          if (range && row.rangeX + phoneWidth(range) !== list.MENU_COUNT.xPosition + list.MENU_COUNT.width - 6) problems.push(`${where}: range not right-aligned`);
          if (!row.button.startsWith('[')) problems.push(`${where}: button '${row.button}'`);
          if (phoneWidth(row.button) > row.buttonRoom) problems.push(`${where}: button '${row.button}' runs into the range`);
          if (row.title) {
            versionShown++;
            const gap = phoneWidth(' ');
            if (row.titleX < row.buttonX + phoneWidth(row.button) + gap || row.titleX + phoneWidth(row.title) + gap > row.rangeX) problems.push(`${where}: version overlaps`);
            if (Math.abs(row.titleX + phoneWidth(row.title) / 2 - 288) > 0.5) problems.push(`${where}: version not centred`);
          }
        }
      }
    }
  });
  assert.deepEqual(problems, []);
  assert.ok(versionShown > rows / 2, `version shown on ${versionShown} of ${rows} rows`);
});

// main.ts readerHint and statusLeft: the status row's left part is the model, the spinner's four
// spaces and the working word, or '/Waiting'; the right part is the hint and the page counter, the
// hint shrinking step by step until both fit.
const statusLeft = (label, model) => `${model ? `${model} ` : ''}${label[0] !== '/' && label.length > 2 ? `    ${label.slice(2)}` : label}`;
function hintStep(state, model, choices = false, readOnly = false) {
  const left = state === 'working'
    ? Math.max(...status.workingLabels().map(word => w(statusLeft(`. ${word}...`, model))))
    : w(statusLeft(status.readerStatus(state), model));
  const room = Math.min(544 - 6 - left - 10, 280 - 6);
  const page = t('pageCounter', 77, 78);
  const right = hints.statusRight(null, choices, page, value => w(value) <= room, readOnly);
  const steps = readOnly ? [t('hintReadOnly'), ''] : choices ? hints.choiceHints() : hints.tapHints();
  return { right, room, step: steps.findIndex(hint => right === [hint, page].filter(Boolean).join(' ')) };
}

test('the reader status row shows the same hint step in every language as in English', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  const cases = [['waiting'], ['attention'], ['unknown'], ['working'], ['waiting', true], ['working', true], ['waiting', false, true]];
  for (const model of ['Opus5.5', 'GPT-5.6 Sol high']) {
    const english = inLang('en', () => cases.map(([state, choices, readOnly]) => hintStep(state, model, choices, readOnly).step));
    for (const lang of LANGS) inLang(lang, () => cases.forEach(([state, choices, readOnly], i) => {
      const { right, room, step } = hintStep(state, model, choices, readOnly);
      within('status row right', lang, right, w(right), room);
      expect(step >= 0 && step <= english[i], `${lang} ${model} ${state}${choices ? ' choices' : ''}${readOnly ? ' read-only' : ''}: '${right}' (step ${step}, English ${english[i]})`);
    }));
  }
  assert.deepEqual(problems, []);
});

test('voice page hints and status-row notes fit their row in every language', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    const rowHints = ['voiceListening', 'voiceSearchListening', 'voiceReview', 'voiceReturn', 'composeHintMail', 'composeHintReply',
      'composeReviewHint', 'composeLoading', 'composeLoadFailed', 'composeNoRecipient', 'composeBadAddress', 'composeTooMany',
      'composeEmpty', 'transcribing', 'finishingTranscription', 'notHeard', 'sending', 'chooseHint', 'micFailed'].map(key => t(key));
    rowHints.push(t('composeNotSent', 'network'), t('inputSent', '2'));
    for (const hint of rowHints) expect(within('one-row hint', lang, hint, w(hint), HINT_ROW), `${lang}: '${hint}' is ${w(hint)} px`);
    const notes = ['composeSent', 'sentDone', 'mailArchived', 'mailTrashed', 'mailMarkedUnread', 'mailMarkedRead', 'mailStarred',
      'mailUnstarred', 'mailUndone', 'mailNothingToUndo', 'refreshing', 'readerPlaceNotSaved'].map(key => t(key));
    notes.push(t('findPrompt', 'invoice|'), t('findFound', 'invoice', 12, 34), t('findNone', 'invoice'), t('mailActionFailed', 'network'));
    for (const note of notes) expect(within('status note', lang, note, w(`  ${note}`), noteRoom()), `${lang}: '${note}' is ${w(`  ${note}`)} of ${noteRoom()} px`);
  });
  assert.deepEqual(problems, []);
});

// The optional mail signature (2026-12-01) is the last line of a reviewed mail on the glasses' compose page:
// one row of the page's native text (main.ts composeContent wraps at 552 px), so it never breaks in two.
test('the mail signature fits one row of the glasses\' compose page in every language', () => {
  const problems = [];
  for (const lang of LANGS) inLang(lang, () => {
    const line = t('mailSignature');
    if (!within('compose row', lang, line, w(line), 552)) problems.push(`${lang}: '${line}' is ${w(line)} px`);
  });
  assert.deepEqual(problems, []);
});

test('Compare fonts keeps Native\'s sentence where the pixel fonts\' sentences start', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, () => {
    const label = `>${t('nativeText')} ${fine.NATIVE_SIZE}  `;
    expect(within('Native label', lang, label, 4 + w(label), fine.compareSampleStart()), `${lang}: '${label}'`);
  });
  assert.deepEqual(problems, []);
});

// Pixel-font pages: cells, as fine-text.ts lays them out (a wide character 2 cells, 3 in Scientifica).
test('pixel-font pages fit in every reader font in every language', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  for (const lang of LANGS) inLang(lang, d => {
    const keyRows = d.keysAll.split('\n');
    for (const font of fine.FINE_FONTS) {
      // The keys page: 'action  keys' in each of two columns (renderKeysPage).
      const keysFont = fine.keysPageFont(keyRows, font);
      const { columns } = fine.fineLayout(keysFont);
      const colCells = Math.floor((columns - 2) / 2);
      for (const row of keyRows) {
        const [action, keys = ''] = row.replace(/^# /, '').split('\t');
        const cells = fine.fineCells(action, keysFont) + (keys ? 1 + fine.fineCells(keys) : 0);
        expect(within(`keys row (cells of ${colCells})`, lang, row.replace('\t', '  '), cells, colCells),
          `${lang} ${keysFont}: '${row}' needs ${cells} of ${colCells} cells`);
      }
      // Compare fonts' and Compare backgrounds' back row.
      const back = fine.fineLayout(fine.COMPARE_BACK_FONT);
      expect(fine.fineCells(t('compareBack'), fine.COMPARE_BACK_FONT) <= back.columns - 6, `${lang}: compareBack in Terminus`);
      const bgFont = fine.backgroundComparisonFont(font);
      const bg = fine.fineLayout(bgFont);
      expect(fine.fineCells(t('compareBack'), bgFont) <= bg.columns, `${lang} ${bgFont}: compareBack`);
      const halo = ` ${t('backgroundHalo', t('backgroundHaloOff'))}`;
      expect(fine.fineCells(halo, bgFont) <= bg.columns, `${lang} ${bgFont}: ${halo}`);
      // The option labels leave at least half the row for the sample turn.
      const { labelCells } = fine.backgroundComparisonLayout(bgFont);
      expect(labelCells * fine.unitOf(bgFont) <= bg.textWidth / 2, `${lang} ${bgFont}: background labels take ${labelCells} cells`);
      // Usage: title and reset mode share the first row.
      const grid = fine.gridFont(font);
      const usageColumns = fine.fineLayout(grid).columns;
      for (const mode of usageReset.RESET_MODES) {
        const top = `${t('usageTitle')} ${t('resetLine', usageReset.resetModeLabel(mode))}`;
        expect(fine.fineCells(top, grid) <= usageColumns, `${lang} ${grid}: '${top}'`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

// Every pixel-drawn string draws from the pixel tables (fine-text.ts missingGlyphs), in the font
// its page draws in. Allowed gaps: what English already misses in that font ('…' and '’' in
// Sony 8x16 and Cronyx 17), and in Cronyx 17 (printable ASCII only) every accented Latin letter.
// Korean and Simplified Chinese draw from the CJK table since 1.0.117 (merged here 2026-11-30).
test('pixel-drawn strings in every language draw from the pixel fonts, without the fallback font', () => {
  const problems = [];
  const readerKeys = ['statusWaiting', 'statusAttention', 'statusUnknown', 'workingWords', 'hintTap', 'hintTapShort', 'hintTapTiny',
    'hintReadOnly', 'hintChoices', 'hintChoicesShort', 'refreshing', 'imageViewFit', 'imageViewZoom', 'imageViewRead', 'imageViewLabels',
    'imageLoading', 'imageFailed', 'imageNeedsFfmpeg', 'imageLabelsNone', 'imageLabelling', 'imageReading', 'imageReadingPending', 'imageReadUnavailable',
    'imageReadNoVision', 'imageReadOllamaUnavailable', 'imageReadOllamaTimeout',
    'mailFrom', 'mailDate', 'mailSubject', 'chatSender', 'chatTranscribing', 'chatNotTranscribed', 'chatEmpty', 'findPrompt', 'findFound',
    'findNone', 'composeSent', 'sentDone', 'mailArchived', 'mailTrashed', 'mailMarkedUnread', 'mailMarkedRead', 'mailStarred',
    'mailUnstarred', 'mailUndone', 'mailNothingToUndo', 'mailActionFailed', 'conversationHistory', 'terminalOnly', 'noOlderOutput',
    'sending', 'inputSent', 'readerDocConverting', 'readerDocFailed', 'readerDocMissing', 'readerDocEmpty', 'readerPlaceNotSaved',
    // A PDF's engine in its status row (2026-11-30).
    'readerEngineMarker', 'readerEngineTextLocal', 'readerEngineClaude', 'readerEngineCodex',
    // Send to a chat (2026-12-02): the picker's row 0 and note, the review page in the menu font.
    'shareToChatHead', 'shareReadOnlyShort', 'shareTo', 'shareAttached', 'shareReviewHint', 'shareRetryHint', 'shareBackHint',
    'shareNotSent', 'shareUncertain', 'shareFileGone', 'shareFooter', 'chatUnavailable',
    // Chat tap-action hints and short words (2026-12-11).
    'chatTapImage', 'chatTapTranscribe', 'chatTapTranslate', 'chatTapLink', 'chatTapRetry',
    'chatActionImage', 'chatActionTranscribe', 'chatActionTranslate', 'chatActionLink'];
  const pages = d => [
    // [what, font for this reader font, text]
    ...readerKeys.map(key => [key, f => f, d[key]]),
    ...['Claude', 'Codex', 'Gemini', 'OpenRouter'].map(engine =>
      ['imageReadingEngine', f => f, i18n.t('imageReadingEngine', engine)]),
    ...[{ model: 'qwen3.8-vision:8b' }, { model: 'claude-opus-5-5', modelLabel: 'Opus 5.5' }, { model: null }].map((target, i) =>
      ['imageReadingModel', f => f, i18n.t('imageReadingModel', reader.processingModelText(i === 0 ? 'Ollama' : 'Claude', target, i !== 0))]),
    ['pageCounter', f => f, i18n.t('pageCounter', 12, 34)],
    ['font sample', f => f, fine.fontSample()],
    ['keysAll', f => fine.keysPageFont(d.keysAll.split('\n'), f), d.keysAll.replace(/^# /gm, '')],
    ['compareBack', () => fine.COMPARE_BACK_FONT, d.compareBack],
    ...['compareBack', 'backgroundHalo', 'backgroundHaloOn', 'backgroundHaloOff', 'backgroundSample'].map(key => [key, f => fine.backgroundComparisonFont(f), d[key]]),
    ['background labels', f => fine.backgroundComparisonFont(f), fine.TURN_BACKGROUNDS.map(fine.turnBackgroundLabel).join(' ')],
    ...['usageTitle', 'resetLine', 'resetComputer', 'resetPhone', 'resetAbsolute', 'weekly', 'monthly', 'noInfo', 'unavailable',
      'usageCursorModels', 'usageOtherModels']
      .map(key => [key, f => fine.gridFont(f), d[key]]),
  ];
  const english = inLang('en', d => pages(d));
  for (const lang of LANGS) inLang(lang, d => pages(d).forEach(([what, fontFor, value], i) => {
    for (const reader of fine.FINE_FONTS) {
      const font = fontFor(reader);
      const allowed = new Set(fine.missingGlyphs(english[i][2], english[i][1](reader)));
      const missing = fine.missingGlyphs(value, font).filter(ch => !allowed.has(ch)
        && !(font === 'cronyx17' && ch.codePointAt(0) >= 0xa0 && ch.codePointAt(0) <= 0x17f));
      if (missing.length) problems.push(`${lang} ${what} in ${font}: ${missing.join('')}`);
    }
  }));
  assert.deepEqual(problems, []);
});

// Send to a chat (2026-12-02): the picker's row 0 ('[Send to a chat]' left, the range or the read-only note
// right, main.ts chatSharePicker) and the review page's instruction row, in native text and in every pixel menu
// font (fine-text.ts fineListBase draws row 0's button from titleX and the range right-aligned).
test('Send to a chat: row 0 with its range or note, and the review instructions, fit in every language and menu font', () => {
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  const rightEnd = list.MENU_COUNT.xPosition + list.MENU_COUNT.width - 6;
  for (const lang of LANGS) inLang(lang, () => {
    const head = list.moduleButton(t('shareToChatHead'));
    // A first page while counting, Eugene's 1,040 chats (first and last page), a list of 9,999, page 16 of many.
    const rights = [list.rangeLabel(0, 8), list.rangeLabel(0, 8, 1040), list.rangeLabel(1032, 8, 1040), list.rangeLabel(9984, 8, 9999),
      list.rangeLabel(120, 8), t('shareReadOnlyShort')];
    for (const right of rights) {
      expect(within('share row 0', lang, `${head} ${right}`, list.MENU_HEAD.xPosition + w(head) + w(' ') + w(right), rightEnd),
        `${lang}: '${head}' meets '${right}' in native text`);
      for (const font of fine.FINE_FONTS) {
        const L = fine.fineListLayout(font), px = text => fine.fineCells(text, font) * fine.unitOf(font);
        expect(L.titleX + px(head) + 2 * L.space <= L.right - px(right), `${lang} ${font}: '${head}' meets '${right}'`);
      }
    }
    // The long-press row: the official simulator's menu cut 'An einen Chat senden…' (209 px by this measure,
    // inside the 210 px rule) to 'An einen Chat send…' (2026-12-02); this new row stays at 180 px or less.
    const row = t('shareToChatMenu');
    expect(w(row) <= 180, `${lang}: '${row}' is ${w(row)} px (the simulator's menu cuts near 190)`);
    for (const hint of [t('shareReviewHint'), t('shareRetryHint'), t('shareBackHint'), t('sending')]) {
      expect(within('one-row hint', lang, hint, w(hint), HINT_ROW), `${lang}: '${hint}' is ${w(hint)} px`);
      for (const font of fine.FINE_FONTS) {
        const room = fine.fineLayout(font).columns - fine.fineCells(' ', font);
        expect(fine.fineCells(hint, font) <= room, `${lang} ${font}: '${hint}' past the status row`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

// ---- Language choice ----
test('detectLang maps phone language tags to the nine languages, anything else to English', () => {
  const cases = {
    'zh-TW': 'zh-Hant', 'zh-HK': 'zh-Hant', 'zh-MO': 'zh-Hant', 'zh-Hant': 'zh-Hant', 'zh-Hant-TW': 'zh-Hant', 'zh-Hant-CN': 'zh-Hant',
    zh: 'zh-Hans', 'zh-CN': 'zh-Hans', 'zh-SG': 'zh-Hans', 'zh-Hans': 'zh-Hans', 'zh-Hans-HK': 'zh-Hans', zh_TW: 'zh-Hant', 'ZH-tw': 'zh-Hant',
    'fr-FR': 'fr', 'fr-CA': 'fr', 'de-DE': 'de', 'de-AT': 'de', 'de-CH': 'de', 'it-IT': 'it', 'ja-JP': 'ja', ja: 'ja', 'ko-KR': 'ko',
    'es-ES': 'es', 'es-419': 'es', 'es-MX': 'es', 'en-US': 'en', 'en-GB': 'en', en: 'en',
    'pt-BR': 'en', 'nl-NL': 'en', 'yue-HK': 'en', jp: 'en', '': 'en', auto: 'en', 'x-unknown': 'en',
  };
  for (const [tag, lang] of Object.entries(cases)) assert.equal(i18n.detectLang(tag), lang, tag);
  // A list: the first tag that maps wins (the phone's preference order).
  assert.equal(i18n.detectLang(['nl-NL', 'de-DE', 'fr-FR']), 'de');
  assert.equal(i18n.detectLang(['pt-PT', 'pl-PL']), 'en');
  assert.equal(i18n.detectLang(null), 'en');
  assert.equal(i18n.detectLang([]), 'en');
});

test('Automatic follows the phone\'s language; a saved language (an older en or ja too) stays', () => {
  try {
    i18nSandbox.navigator = { language: 'ko-KR', languages: undefined };
    assert.deepEqual([...i18n.phoneLanguages()], ['ko-KR']);
    for (const saved of ['', null, undefined, 'auto', 'jp', 'xx']) {
      assert.equal(i18n.parseLangPref(saved), 'auto', String(saved));
      assert.equal(i18n.resolveLang(i18n.parseLangPref(saved)), 'ko', String(saved));
    }
    i18nSandbox.navigator = { language: 'en-US', languages: ['zh-HK', 'en-US'] };
    assert.equal(i18n.resolveLang('auto'), 'zh-Hant', 'navigator.languages comes first');
    for (const saved of ['en', 'ja', 'de', 'zh-Hans']) assert.equal(i18n.resolveLang(i18n.parseLangPref(saved)), saved, saved);
    delete i18nSandbox.navigator;
    assert.deepEqual([...i18n.phoneLanguages()], []);
    assert.equal(i18n.resolveLang('auto'), 'en', 'no navigator: English');
  } finally { delete i18nSandbox.navigator; }
});

// ---- Chat time labels ----
test('Chat time labels say Yesterday and the weekday in the interface language', () => {
  // Monday 30/11/2026 10:00 in Hong Kong; the phone's zone passed explicitly.
  const zone = 'Asia/Hong_Kong';
  const now = Date.parse('2026-11-30T02:00:00Z');
  const yesterday = Date.parse('2026-11-29T03:00:00Z'), friday = Date.parse('2026-11-27T03:00:00Z');
  const expected = {
    en: ['Yesterday', 'Friday'], 'zh-Hans': ['昨天', '星期五'], 'zh-Hant': ['昨天', '星期五'], fr: ['Hier', 'vendredi'],
    de: ['Gestern', 'Freitag'], it: ['Ieri', 'venerdì'], ja: ['昨日', '金曜日'], ko: ['어제', '금요일'], es: ['Ayer', 'viernes'],
  };
  for (const lang of LANGS) inLang(lang, () => {
    assert.equal(chat.chatTime(yesterday, now, zone), expected[lang][0], lang);
    assert.equal(chat.chatTime(friday, now, zone), expected[lang][1], lang);
    // Today and older dates keep their numeric forms.
    assert.equal(chat.chatTime(Date.parse('2026-11-30T01:05:00Z'), now, zone), '09:05', lang);
    assert.equal(chat.chatTime(Date.parse('2026-11-12T01:05:00Z'), now, zone), '12/11/2026', lang);
  });
});

test('the Chat right column fits every weekday of every language without shortening the network', () => {
  const zone = 'UTC';
  const now = Date.parse('2026-11-30T12:00:00Z');
  for (const lang of LANGS) inLang(lang, () => {
    for (let days = 1; days <= 7; days++) for (const network of ['WhatsApp', 'Messenger', 'Telegram', 'Signal']) {
      const item = { id: 'c', title: 'Fixture', network, unread: false, date: now - days * 86_400_000 };
      const { right } = chat.chatColumns(item, { now, zone });
      assert.ok(right.endsWith(`|${network}]`), `${lang}: ${right} keeps ${network}`);
      assert.ok(within('chat right column', lang, right, w(right), list.MENU_RIGHT.width - 6), `${lang}: ${right} is ${w(right)} px`);
    }
  });
});

// The owner's own chat (2026-12-02): '<name> (You)' in each language, ASCII parentheses (every pixel font has
// them), the whole title shown with its unread count beside the widest right column, natively and in every
// pixel font, for an everyday name; other chats unchanged.
test("the owner's own chat reads '<name> (You)' in every language and fits a Chat row in every font", () => {
  const problems = [];
  const zone = 'UTC';
  const now = Date.parse('2026-11-30T12:00:00Z');
  const words = { en: 'You', de: 'Du', fr: 'Vous', it: 'Tu', es: 'Tú', ja: '自分', ko: '나', 'zh-Hans': '你', 'zh-Hant': '你' };
  assert.deepEqual(Object.keys(words).sort(), [...LANGS].sort());
  for (const lang of LANGS) inLang(lang, () => {
    const self = chat.chatSelfTitle({ id: 'c', title: '+1 555 0100', selfName: 'Alexandra Example-Smith', network: 'WhatsApp', unread: true, unreadCount: 12, date: now - 9 * 86_400_000 });
    if (self.title !== `Alexandra Example-Smith (${words[lang]})`) problems.push(`${lang}: '${self.title}'`);
    const other = { id: 'd', title: '+1 555 0199', network: 'WhatsApp', unread: false, date: now };
    if (chat.chatSelfTitle(other) !== other) problems.push(`${lang}: another chat changed`);
    const blank = { ...other, selfName: '  ' };
    if (chat.chatSelfTitle(blank) !== blank) problems.push(`${lang}: a blank selfName changed the title`);
    const row = chat.chatColumns({ ...self, network: 'Messenger' }, { now, zone });
    const text = list.menuNativeText([row]).slice(1);
    if (text !== `${self.title}{12}`) problems.push(`${lang}: native '${text}'`);
    for (const font of fine.FINE_FONTS) {
      const L = fine.fineListLayout(font);
      const unit = fine.unitOf(font);
      const room = L.right - fine.fineCells(row.right, font) * unit - 2 * L.space - L.titleX;
      const title = fine.fineListTitle(row.title, room, font, row.preserveSuffix, row.titleSuffix);
      if (title !== `${self.title}{12}`) problems.push(`${lang} ${font}: '${title}'`);
    }
  });
  assert.deepEqual(problems, []);
});

// ---- The PDF mark on Email and Chat rows (2026-11-30) ----
// ' *PDF*' after the title and its unread count, part of titleSuffix: a long title is shortened, the
// count and the mark stay whole, and the row leaves room for the right column, in the native font
// (menuNativeText) and in every pixel font (fineListTitle with the room the list leaves beside the
// right label), in every language (the right labels' weekdays differ; the mark is the same everywhere).
test('the PDF mark stays whole after the title and its unread count, beside the widest right column, in every font and language', () => {
  const problems = [];
  const zone = 'UTC';
  const now = Date.parse('2026-11-30T12:00:00Z');
  const longTitle = 'Sam Lee and the harbour committee, winter planning group for the ferries';
  for (const lang of LANGS) inLang(lang, () => {
    for (const days of [0, 1, 3, 9]) {
      const item = { id: 'c', title: longTitle, network: 'Messenger', unread: true, unreadCount: 99, hasPdf: true, date: now - days * 86_400_000 };
      const row = chat.chatColumns(item, { now, zone });
      if (row.titleSuffix !== '{99} *PDF*') problems.push(`${lang}: suffix '${row.titleSuffix}'`);
      const text = list.menuNativeText([row]);
      if (!text.endsWith('{99} *PDF*') || !text.includes('…')) problems.push(`${lang}: native '${text}'`);
      // The title column ends a gap before the right column's label.
      if (w(text) > list.MENU_LEFT.width - 4 - w(row.right) - 8) problems.push(`${lang}: native row ${w(text)} px beside ${w(row.right)} px`);
      for (const font of fine.FINE_FONTS) {
        const L = fine.fineListLayout(font);
        const unit = fine.unitOf(font);
        const room = L.right - fine.fineCells(row.right, font) * unit - 2 * L.space - L.titleX;
        const title = fine.fineListTitle(row.title, room, font, row.preserveSuffix, row.titleSuffix);
        if (!title.endsWith('{99} *PDF*') || fine.fineCells(title, font) * unit > room) problems.push(`${lang} ${font}: '${title}'`);
      }
    }
    // Email: the mark alone; no mark without a PDF.
    const mailRow = mail.mailColumns({ account: 'work', id: 't', from: 'Harbour Office', subject: 'The winter timetable and the harbour map for every ferry', date: now, unread: false, count: 1, hasPdf: true });
    if (mailRow.titleSuffix !== ' *PDF*' || !list.menuNativeText([mailRow]).endsWith(' *PDF*')) problems.push(`${lang}: mail '${list.menuNativeText([mailRow])}'`);
    if (mail.mailColumns({ account: 'work', id: 't', from: 'A', subject: 'B', date: now, unread: false, count: 1 }).titleSuffix) problems.push(`${lang}: mail mark without a PDF`);
    if (chat.chatColumns({ id: 'c', title: 'Plain', network: 'Signal', unread: true, unreadCount: 2, date: now }, { now, zone }).titleSuffix !== '{2}') problems.push(`${lang}: chat mark without a PDF`);
    if (chat.chatColumns({ id: 'c', title: 'Read', network: 'Signal', unread: false, hasPdf: true, date: now }, { now, zone }).titleSuffix !== ' *PDF*') problems.push(`${lang}: read chat with a PDF`);
  });
  assert.deepEqual(problems, []);
});

// ---- Reader (2026-11-30) ----
// The right column '[kind|method|when]' (Eugene, 2026-11-30: 'in the reader menu can you show
// [pdf|maker|time] or [pdf|claude|time], etc.'), for every kind, engine, state, weekday and date:
// - every pixel menu font shows the full label, at most the native column's 242 px wide, so the title
//   keeps at least the room the native list gives it;
// - Native text shows '[kind|method]' on a row that names a method (Eugene: 'if that's taking too much
//   space then don't show the time on the native text menu, only in the smaller non-native text menus';
//   coordinator: keep the title at least the room today's '[kind|when]' leaves it): every native label is
//   at most the widest '[kind|when]' of before, in its language;
// - the reason: in every language the full label would be wider than that (so all nine drop the time).
function readerColumnCases(now) {
  const ages = [0, 1, 2, 3, 4, 5, 6, 7, 70].map(days => ({ addedAt: now - days * 86_400_000 - 3_600_000 }));
  const items = [];
  for (const kind of ['article', 'pdf', 'text', 'markdown']) {
    const engines = kind === 'pdf' ? [null, 'marker', 'text', 'claude', 'codex'] : kind === 'article' ? ['readability', 'archive', 'browser', null] : ['plain'];
    for (const engine of engines) {
      for (const age of ages) items.push({ kind, engine, status: 'ready', ...age });
      items.push({ kind, engine, status: 'converting', addedAt: now, ...(kind === 'pdf' && engine ? { convertingWith: engine } : {}) });
      items.push({ kind, engine, status: 'failed', addedAt: now, error: 'conversion failed' });
      // A paywalled link that kept the start of its article (2026-12-04): '[Web|Paywall]'.
      if (kind === 'article') items.push({ kind, engine, status: 'failed', addedAt: now, error: 'paywalled, no archive copy', partial: true });
    }
    if (kind === 'pdf') for (const age of ages) items.push({ kind, engine: null, status: 'waiting', length: 0, ...age });
  }
  return items.map(extra => ({ id: 'd', title: 'Fixture', source: 'folder', opened: false, position: 0, length: 1, ...extra }));
}
// The widest '[kind|when]' of before (1.0.132) in the current language: every kind with every 'when'.
function widestBefore(now, zone) {
  const whens = [t('readerConverting'), t('readerFailedShort'), t('readerWaitingShort'),
    ...[0, 1, 2, 3, 4, 5, 6, 7, 70].map(days => chat.chatTime(now - days * 86_400_000 - 3_600_000, now, zone))];
  return Math.max(...['readerKindPdf', 'readerKindWeb', 'readerKindText', 'readerKindMd'].flatMap(kind => whens.map(when => w(`[${t(kind)}|${when}]`))));
}
test('the Reader right column: the full [kind|method|when] in every pixel menu font, [kind|method] in Native, in every language', () => {
  const zone = 'UTC';
  const now = Date.parse('2026-11-30T12:00:00Z');
  const problems = [];
  for (const lang of LANGS) inLang(lang, () => {
    const before = widestBefore(now, zone);
    let widestFull = 0;
    for (const doc of readerColumnCases(now)) {
      const full = reader.readerColumns(doc, { now, zone }).right;
      const native = reader.readerColumns(doc, { now, zone, native: true }).right;
      widestFull = Math.max(widestFull, w(full));
      if (!within('reader right column (native)', lang, native, w(native), Math.min(before, RIGHT))) problems.push(`${lang}: native ${native} is ${w(native)} of ${before} px`);
      for (const font of fine.FINE_FONTS) {
        const px = fine.fineCells(full, font) * fine.unitOf(font);
        if (!within('reader right column (pixel)', lang, full, px, RIGHT)) problems.push(`${lang} ${font}: ${full} is ${px} px`);
      }
      // The time and the kind are never cut: the full label ends with the 'when' of the row.
      if (!full.startsWith(`[${reader.readerKindLabel(doc.kind)}|`)) problems.push(`${lang}: ${full} lost its kind`);
    }
    // Why Native drops the time in this language: the full label would squeeze some title more than before.
    if (!(widestFull > before)) problems.push(`${lang}: the full label (${widestFull} px) fits today's ${before} px: Native could keep the time`);
  });
  assert.deepEqual(problems, []);
});

// The confirmation pages (Convert with Claude or Codex, Remove) are native text pages: the text and
// its tap hint must fit the body (nine rows of 552 px, 900 bytes) without scrolling.
test('the Reader confirmation pages fit one native page in every language', () => {
  const problems = [];
  const measure = value => w(value);
  for (const lang of LANGS) inLang(lang, () => {
    const pages = [
      `${t('readerSendsClaude')}\n\n${t('readerConfirmHint')}`,
      `${t('readerSendsCodex')}\n\n${t('readerConfirmHint')}`,
      t('readerDocConverting'), t('readerDocFailed', 'scanned PDF: no text layer'), t('readerDocMissing'), t('readerDocEmpty'),
      // Save to Wayback (2026-11-30): what it publishes, then the tap hint.
      `${t('readerWaybackNote')}\n\n${t('readerWaybackHint')}`,
      // The 'PDF conversion' setting's Claude and Codex pages, and the converting page with each engine (2026-11-30).
      ...['claude', 'codex'].map(setting => `${reader.pdfSettingNote(setting)}\n\n${t('readerPdfConfirmHint')}`),
      ...reader.CONVERT_ENGINES.map(engine => reader.convertingText(engine)),
    ];
    for (const value of pages) {
      const rows = text.readerPages(value, measure, 552, 99, 900);
      if (rows.length !== 1 || rows[0].text.split('\n').length > 8) problems.push(`${lang}: '${value}' needs ${rows.length} pages, ${rows[0].text.split('\n').length} rows`);
      for (const [title] of [[t('readerDelete')], [t('readerSaveWaybackConfirm')], [t('readerFetchAgain')], [t('readerPdfSetting')],
        ...reader.CONVERT_ENGINES.map(engine => [reader.pdfEngineLabel(engine)]), ...reader.PDF_SETTINGS.map(setting => [reader.pdfSettingLabel(setting)])]) {
        if (w(title) > 544) problems.push(`${lang}: title '${title}'`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

// A failed link with no text (2026-11-30) opens on a native text picker: its title (up to 2 rows),
// 'Failed: <reason>' (up to 4), a blank row, then '> Fetch again' and '  Save to Wayback…'. Every
// row must stay one row: at most 48 bytes (the picker cuts there) and narrower than the body; all of
// them within the picker's ten rows. The reasons are the bridge's (English) with the longest title.
// The Delete Yes/No screen (2026-11-30): the question, the title (up to 2 rows), for a PC folder file
// the Recycle Bin note (up to 2), a blank row, then '  Yes, delete' and '> No'; every row one native row
// (48 bytes, narrower than the body), all of them within the picker's ten rows.
test('the Delete Yes/No screen fits the native text picker in every language', () => {
  const problems = [];
  const title = 'The harbour reopens: what changes for boats, ferries and the fish market this winter (and next spring)';
  for (const lang of LANGS) inLang(lang, () => {
    // The PC file's line: to the Recycle Bin (the last version), or it stays for the others (2026-11-30).
    for (const note of [t('readerDeleteFolderNote'), t('readerDeleteKeepsFile')]) {
    const rows = [t('readerDeleteQuestion'), ...reader.byteRows(title, 48, 2), ...reader.byteRows(note, 48, 2), '',
      `  ${t('readerDeleteYes')}`, `> ${t('readerDeleteNo')}`];
    if (rows.length > 10) problems.push(`${lang}: ${rows.length} rows`);
    for (const row of rows) {
      within('delete row', lang, row, w(row), 560);
      if (bytes(row) > 48) problems.push(`${lang}: '${row}' is ${bytes(row)} bytes`);
      if (w(row) > 560) problems.push(`${lang}: '${row}' is ${w(row)} px`);
    }
    }
  });
  assert.deepEqual(problems, []);
});

// PDFs from Chat and Email (2026-11-30): the picker's heading row and the 'Adding it…' page (a native
// text page: the file name, a blank row, the note) fit one row / one page in every language.
test('the PDF picker heading and the adding page fit in every language', () => {
  const problems = [];
  for (const lang of LANGS) inLang(lang, () => {
    for (const heading of [t('readerPdfChoose'), t('readerLinkChoose')]) {
      within('pdf picker row', lang, heading, w(heading), 560);
      if (bytes(heading) > 48 || w(heading) > 560) problems.push(`${lang}: '${heading}'`);
    }
    const page = `Harbour opening times and the new ferry timetable for the winter.pdf\n\n${t('readerAddingPdf')}`;
    const rows = text.readerPages(page, value => w(value), 552, 99, 900);
    if (rows.length !== 1 || rows[0].text.split('\n').length > 8) problems.push(`${lang}: adding page`);
    // A link's adding page (2026-12-06): its label cut at 192 bytes (main.ts openLinkFrom), no spaces to wrap at.
    const label = text.clipBytes('example.com/2026/12/05/travel/' + 'harbour-ferry-timetable-changes-for-the-winter-season/'.repeat(6), 192);
    const linkRows = text.readerPages(`${label}\n\n${t('readerAddingPdf')}`, value => w(value), 552, 99, 900);
    if (linkRows.length !== 1 || linkRows[0].text.split('\n').length > 8) problems.push(`${lang}: link adding page`);
    for (const title of [t('readerOpenPdf'), t('readerOpenLink')]) if (w(title) > 544) problems.push(`${lang}: title '${title}'`);
  });
  assert.deepEqual(problems, []);
});

test('the failed-link page fits the native text picker in every language, with every bridge reason', () => {
  const problems = [];
  const reasons = ['site refused the fetch, no archive copy', 'paywalled, no archive copy', 'page not found, no archive copy',
    'fetch failed, no archive copy', 'address refused: public https sites only', 'Wayback could not save it (HTTP 520)',
    'no Wayback copy yet, try Fetch again later', 'Wayback saved a page with no article text', 'conversion interrupted'];
  const title = 'The harbour reopens: what changes for boats, ferries and the fish market this winter (and next spring)';
  for (const lang of LANGS) inLang(lang, () => {
    const actions = ['refetch', 'archive'].map(action => `> ${reader.linkActionLabel(action)}`);
    for (const reason of reasons) {
      const rows = [...reader.byteRows(title, 48, 2), ...reader.byteRows(t('readerFailed', reason), 48, 4), '', ...actions];
      if (rows.length > 10) problems.push(`${lang}: ${rows.length} rows for '${reason}'`);
      for (const row of rows) {
        within('failed-link row', lang, row, w(row), 560);
        if (bytes(row) > 48) problems.push(`${lang}: '${row}' is ${bytes(row)} bytes`);
        if (w(row) > 560) problems.push(`${lang}: '${row}' is ${w(row)} px`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

// The choice page (2026-11-30): how to convert a PDF, opened for a waiting PDF ('Ask each time') and by
// a document's 'Convert…' row. A native text picker: the title (up to 2 rows), its state (up to 2: waiting
// with the bridge's reason, failed with a reason, or 'Made with <engine>'), 'Convert this PDF with:', a
// blank row, then the engines ('> ' on the cursor's row) or 'Cancel' and the two cloud engines. Every row
// one native row (48 bytes, narrower than the body); all within the picker's ten rows.
test('the PDF choice page fits the native text picker in every language, in every state', () => {
  const problems = [];
  const title = 'The harbour reopens: what changes for boats, ferries and the fish market this winter (and next spring)';
  for (const lang of LANGS) inLang(lang, () => {
    const states = [t('readerWaitingChoice'), ...['Claude Code is not available', 'Codex is not available', 'conversion interrupted']
      .map(reason => `${t('readerWaitingChoice')}: ${reason}`),
    ...['scanned PDF: no text layer', 'Claude exited with an error', 'conversion timed out'].map(reason => t('readerFailed', reason)),
    ...reader.CONVERT_ENGINES.map(engine => t('readerMadeWith', reader.pdfEngineLabel(engine)))];
    const lists = [reader.CONVERT_ENGINES.map(reader.choiceLabel), [t('cancel'), reader.choiceLabel('claude'), reader.choiceLabel('codex')]];
    for (const state of states) for (const choices of lists) {
      const rows = [...reader.byteRows(title, 48, 2), ...reader.byteRows(state, 48, 2), t('readerChooseLead'), '', ...choices.map(row => `> ${row}`)];
      if (rows.length > 10) problems.push(`${lang}: ${rows.length} rows for '${state}'`);
      for (const row of rows) {
        within('choice page row', lang, row, w(row), 560);
        if (bytes(row) > 48) problems.push(`${lang}: '${row}' is ${bytes(row)} bytes`);
        if (w(row) > 560) problems.push(`${lang}: '${row}' is ${w(row)} px`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

// The 'PDF conversion' setting on the glasses (2026-11-30): 'PDF conversion', a blank row, then the five
// settings with ' ✓' on the current one, each one native row in the picker.
test('the PDF conversion setting fits the glasses picker in every language, with its check mark', () => {
  const problems = [];
  for (const lang of LANGS) inLang(lang, () => {
    const rows = [t('readerPdfSetting'), '', ...reader.PDF_SETTINGS.map(setting => `> ${reader.pdfSettingLabel(setting)} ✓`)];
    for (const row of rows) {
      within('setting picker row', lang, row, w(row), 560);
      if (bytes(row) > 48) problems.push(`${lang}: '${row}' is ${bytes(row)} bytes`);
      if (w(row) > 560) problems.push(`${lang}: '${row}' is ${w(row)} px`);
    }
  });
  assert.deepEqual(problems, []);
});

// A PDF's engine in the reader's status row (2026-11-30), left of the page counter: native text (the
// status row's left part ends before 'Pg123/456' starts, right-aligned in the hint container) and every
// pixel font (cells).
test('a PDF\'s engine label fits the status row beside the page counter, native and in every pixel font', () => {
  const problems = [];
  for (const lang of LANGS) inLang(lang, () => {
    const page = t('pageCounter', 123, 456);
    const room = 280 + 280 - 6 - w(page) - w(' ') - 16;
    const labels = reader.CONVERT_ENGINES.map(engine => reader.pdfEngineLabel(engine));
    labels.push(...[{ engine: 'marker', gpu: true }, { engine: 'text' },
      { engine: 'claude', model: 'claude-opus-5-5', modelLabel: 'Opus 5.5' }, { engine: 'codex', model: null }]
      .map(target => reader.pdfProgressLabel(target.engine, target)));
    for (const label of labels) {
      if (!within('status engine label', lang, label, w(label), room)) problems.push(`${lang}: '${label}' is ${w(label)} of ${room} px`);
      if (w(t('readerPlaceNotSaved')) > room) problems.push(`${lang}: place not saved`);
      // A paywalled link's kept start (2026-12-04), in the same place.
      if (!within('status partial label', lang, t('readerPartial'), w(t('readerPartial')), room)) problems.push(`${lang}: '${t('readerPartial')}' is ${w(t('readerPartial'))} of ${room} px`);
      for (const font of fine.FINE_FONTS) {
        const { columns } = fine.fineLayout(font);
        const cells = fine.fineCells(t('readerPartial'), font) + fine.fineCells(' ', font) + fine.fineCells(page, font);
        if (cells > columns) problems.push(`${lang} ${font}: '${t('readerPartial')} ${page}' needs ${cells} of ${columns} cells`);
      }
      for (const font of fine.FINE_FONTS) {
        const { columns } = fine.fineLayout(font);
        const cells = fine.fineCells(label, font) + fine.fineCells(' ', font) + fine.fineCells(page, font);
        if (cells > columns) problems.push(`${lang} ${font}: '${label} ${page}' needs ${cells} of ${columns} cells`);
      }
    }
  });
  assert.deepEqual(problems, []);
});

test('the Usage page reset times follow the interface language', () => {
  const limit = { usedPercent: 10, resetsAt: Date.parse('2026-12-03T09:00:00Z') }; // a Thursday
  const at = lang => inLang(lang, () => usageReset.formatReset(limit, 'phone', Date.parse('2026-11-30T00:00:00Z'), 'UTC'));
  assert.equal(at('en'), 'Thu 9:00 AM');
  assert.match(at('de'), /^Do\.? 09:00$/);
  assert.match(at('fr'), /^jeu\.? 09:00$/);
  assert.match(at('ja'), /木/);
});

test('report the widest string per limit and language', { skip: !REPORT }, () => {
  for (const [limit, row] of widest) {
    console.log(`\n${limit}`);
    for (const lang of LANGS) if (row.has(lang)) console.log(`  ${lang.padEnd(8)} ${String(Math.round(row.get(lang)[0] * 10) / 10).padStart(6)}  ${row.get(lang)[1]}`);
  }
});

// Find in a module list (2026-12-02): its label sits in row 0's right column, where the range shows (a list has no
// status row). main.ts listFindLabel shortens the query from its start, so every label must fit with the shortest
// query it can show, '…|'. The keys page names Enter's content search in every language.
test('the Find labels fit row 0\'s right column with the shortest query, and the keys page names the search, in every language', () => {
  const problems = [];
  const room = list.MENU_COUNT.width - 6;
  for (const lang of LANGS) inLang(lang, d => {
    for (const label of [t('findPrompt', '…|'), t('findNone', '…|'), t('findWrapped', '…|'), t('findCapped', '…|', 10), t('searchOldBridge')]) {
      if (w(label) > room) problems.push(`${lang}: '${label}' is ${w(label)} px of ${room}`);
    }
    if (!d.keysAll.split('\n').some(row => row.endsWith('\tCtrl+F, Enter'))) problems.push(`${lang}: no keys page row for the search`);
  });
  assert.deepEqual(problems, []);
});

// The module strip (2026-12-10): row 0 after a click on the module button lists every offered module. It fits row 0 in
// every language: native text in the head container (548 px less 6 px slack, session-list.ts STRIP_ROOM), each pixel
// font from the button's x to the right column's end (main.ts fineStripText). Full names whenever they fit; otherwise
// the widest full names give way to their short forms one at a time; the all-short strip fits everywhere.
// `REPORT=1` lists the widest strip per font and language.
test('the module strip fits row 0 in every language, in native text and every pixel font, full names where they fit', () => {
  const ALL = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];
  const problems = [], expect = (ok, message) => { if (!ok) problems.push(message); };
  const shortened = [];
  for (const lang of LANGS) inLang(lang, () => {
    const full = ALL.map(list.moduleLabel), short = ALL.map(list.moduleShortLabel);
    const fonts = [['native', w, list.STRIP_ROOM], ...fine.FINE_FONTS.map(font => {
      const L = fine.fineListLayout(font);
      return [font, fine.fineMeasure(font), L.right - L.titleX];
    })];
    for (const [font, measure, room] of fonts) {
      ALL.forEach((id, i) => {
        expect(short[i].trim() && measure(short[i]) <= measure(full[i]), `${lang} ${id}: short form '${short[i]}' wider than '${full[i]}'`);
        const all = list.stripText(short, i);
        expect(within(`module strip, all short (${font})`, lang, all, measure(all), room), `${lang} ${font}: all short '${all}' ${measure(all)} of ${room} px`);
      });
      // Every set a bridge can offer (Coding always, any of the other five) and every cursor position.
      for (let mask = 0; mask < 32; mask++) {
        const modules = ['coding', ...ALL.slice(1).filter((_, b) => mask & (1 << b))];
        const names = modules.map(list.moduleLabel);
        const labels = list.stripLabels(modules, text => measure(text) <= room, measure);
        modules.forEach((_, i) => {
          const shown = list.stripText(labels, i);
          expect(within(`module strip (${font})`, lang, shown, measure(shown), room), `${lang} ${font} ${modules.join(',')}: '${shown}' ${measure(shown)} of ${room} px`);
        });
        const fullFits = modules.every((_, i) => measure(list.stripText(names, i)) <= room);
        if (fullFits) expect(labels.join('|') === names.join('|'), `${lang} ${font} ${modules.join(',')}: shortened though the full names fit`);
        else if (mask === 31) shortened.push(`${lang} ${font}: ${labels.join(' | ')}`);
      }
      // native: what main.ts sends (moduleStrip) is the same fitting.
      if (font === 'native') expect(list.moduleStrip(ALL, 'email') === list.stripText(list.stripLabels(ALL, list.stripFitsNative, w), 1), `${lang}: moduleStrip`);
      // A pixel font draws a short form from its own glyphs wherever it draws the full names from them.
      else {
        const before = fine.missingGlyphs(full.join(''), font);
        expect(fine.missingGlyphs(short.join(''), font).every(c => before.includes(c)), `${lang} ${font}: a short form needs the fallback font`);
      }
    }
  });
  assert.deepEqual(problems, []);
  // Today one strip needs a short form: Japanese in native text, AI Chat as 'AI' (the full names are 611 px of 542).
  // A new language, module or font that changes this shows up here.
  assert.deepEqual(shortened, ['ja native: コード | メール | メッセージ | リーダー | AI | マーケット']);
});

// The phone's 'On your glasses' strip draws row 0 from its words (rowZeroLayout): the module strip is one line from the
// left in every language and with the brackets on any module, never a button with the rest centred as the version.
test('the phone strip draws the module strip as one line in every language', () => {
  const mirror = load('glasses-mirror.ts', { Proxy, Reflect, Uint8Array, Uint8ClampedArray, ArrayBuffer });
  const phoneWidth = value => [...value].length * 9;
  const box = (name, geometry, content) => ({ kind: 'text', name, id: geometry.containerID ?? 1, x: geometry.xPosition, y: 0, w: geometry.width,
    h: 28, z: 0, content, border: 0, borderColor: 15, padding: 0, level: 4 });
  const ALL = ['coding', 'email', 'chat', 'reader', 'ai', 'markets'];
  for (const lang of LANGS) inLang(lang, () => {
    for (const cursor of ALL) {
      const strip = list.moduleStrip(ALL, cursor);
      const row = mirror.rowZeroLayout(box('head', list.MENU_HEAD, strip), box('menu-count', list.MENU_COUNT, list.nativeRight('', list.MENU_COUNT.width)), phoneWidth);
      assert.equal(row.button, strip.trim(), `${lang} ${cursor}`);
      assert.equal(row.title, '', `${lang} ${cursor}: nothing centred`);
      assert.equal(row.range, '', `${lang} ${cursor}: no range`);
    }
  });
});
