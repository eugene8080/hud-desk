// The phone page's header row (2026-11-30, Eugene on 1.0.127: "the enable BT button can go next to
// the home button. so we can save a row. also just make it go from grey to green I don't like the
// orange color."; D Lens look 2026-12-01; 2026-12-03: "no home/setting button at the top anymore", and the
// Black screen button moved in beside the keyboard button). Synthetic only: app/index.html as text,
// app/src/phone-header.ts in a VM, the real dictionaries, and the real page font's characters
// (app/src/fonts/hd-mono.woff2). The keyboard button's states through the real controller are in
// tests/ui.test.mjs; the bottom bar's width in tests/phone-style.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { hdMonoChars, monoWidth } from './hd-mono-font.mjs';
import { DEFAULT_THEME, PALETTES } from '../app/src/design/tokens.mjs';

const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const header = (() => {
  const start = html.indexOf('<header');
  return html.slice(start, html.indexOf('</header>', start) + '</header>'.length);
})();
const VERSION = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8')).version;

const phoneHeader = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/phone-header.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: phoneHeader });
const { exports: i18n } = loadI18n();

// Text width as an Android phone draws the header: HD Mono (0.6 em a character it has, bold too);
// CJK, kana and Hangul from the phone's font, one em each; anything else from Roboto's advances.
const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
const chars = hdMonoChars();
const textWidth = (text, px) => monoWidth(text, px, chars, roboto);
const LANGS = i18n.LANGS;
const VIEWPORT = 360;           // the narrow phone the brief names, CSS px
const BODY_PADDING = 12;        // index.html body padding (--side), each side
const SMALL_PX = 12;            // --s1: the version line
const available = viewport => viewport - 2 * BODY_PADDING;
function headerText(lang) {
  const dict = i18n.dictionaryFor(lang);
  const px = phoneHeader.TAB_FONT_PX;
  return {
    title: textWidth('HUD Desk', phoneHeader.TITLE_PX),
    version: textWidth(VERSION, SMALL_PX),
    word: textWidth(dict.keyFocusShort, px),
    blackWord: textWidth(dict.blackScreen, px),
  };
}
const stepFor = (lang, viewport, black) => phoneHeader.pickStep(step => phoneHeader.headerWidth(step, headerText(lang), black) <= available(viewport));
const rule = selector => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `${selector} rule`);
  return css.slice(at, css.indexOf('}', at));
};

test('the header row: the title, then Black screen and the keyboard button; no Home or Settings at the top', () => {
  assert.ok(header.includes('id="key-focus"'), 'the keyboard button is inside <header>');
  const nav = header.slice(header.indexOf('<div class="tabs">'), header.indexOf('<p id="key-hint"'));
  const order = ['id="black-screen"', 'id="key-focus"'].map(id => nav.indexOf(id));
  assert.ok(order.every(at => at >= 0), 'both buttons in the same group');
  assert.ok(order[0] < order[1], 'Black screen left of the keyboard button, so that one keeps its place');
  assert.ok(header.indexOf('id="app-heading"') < header.indexOf('<div class="tabs">'), 'the title stays left of the buttons');
  // Eugene, 2026-12-03: "no home/setting button at the top anymore": the pages are the bottom bar's buttons.
  assert.doesNotMatch(html, /id="tab-home"|data-i18n="tabHome"|nav-seg/);
  assert.doesNotMatch(header, /tab-settings/);
  assert.equal(i18n.dictionaryFor('en').tabHome, undefined, 'no Home text left in the dictionaries');
  // Between the header and the first page only the D Lens legend (style lab).
  const after = html.slice(html.indexOf('</header>') + '</header>'.length, html.indexOf('<main id="page-home"'));
  assert.equal(after.replace(/<!--[\s\S]*?-->/g, '').trim(), '');
  assert.equal(html.match(/id="key-focus"/g).length, 1, 'one keyboard button');
  // Its word is a dictionary text; the full state text is its aria-label and title.
  assert.match(header, /<span class="key-word" data-i18n="keyFocusShort">/);
  assert.match(header, /id="key-focus"[^>]*aria-label="Enable BT keyboard"[^>]*title="Enable BT keyboard"/);
  assert.match(header, /<span class="black-word" data-i18n="blackScreen">Black screen<\/span>/);
  assert.match(header, /<p id="key-hint" class="key-hint" role="status" hidden><\/p>/);
});

test('the keyboard button: quiet, red warning, dashed wait, accent working; no orange; Black screen always quiet', () => {
  assert.match(rule('.tab.key, .tab.tool'), /background: var\(--surface\);/);
  assert.match(rule('.tab.key.on'), /background: var\(--accent\);/);
  assert.match(rule('.tab.key.on'), /color: var\(--accent-ink\);/);
  assert.match(rule('.tab.key.warn'), /background: var\(--key-warn\);/);
  assert.match(rule('.tab.key.warn'), /color: var\(--key-warn-ink\);/);
  assert.match(rule('.tab.key.warn'), /font-weight: 700;/);
  assert.match(rule('.tab.key.wait'), /border-style: dashed;/);
  assert.match(rule('.tab.key.wait'), /border-color: var\(--accent\);/);
  assert.match(rule('.tab.key.wait'), /background: transparent;/);
  assert.match(header, /id="key-focus" class="tab key"/, 'it starts as a quiet tab');
  assert.match(header, /id="black-screen" class="tab tool"/);
  assert.doesNotMatch(css, /#key-focus[^{]*\{[^}]*background/, 'no background of its own');
  assert.doesNotMatch(css, /data-state/, 'colours do not follow data-state');
  assert.doesNotMatch(html, /#b7791f|#2f7d5b/i, 'the amber and the old armed green are gone');
  assert.doesNotMatch(rule('.tab.key.warn') + rule('.tab.key.wait') + rule('.tab.key.on'), /--warn|#ffb000|#b7791f/i, 'no orange or amber on the button');
  // Theme tokens: dark uses --bad with the accent's ink; light uses the darker error text with the accent's ink
  // (the default colour theme's values, app/src/design/tokens.mjs).
  const dark = css.slice(css.indexOf(':root {'), css.indexOf('html[data-theme="light"]'));
  // Up to the colour themes' own blocks (html[data-palette], 2026-12-18): this checks the default theme.
  const light = css.slice(css.indexOf('html[data-theme="light"]'), css.indexOf('html[data-palette='));
  // The tokens are generated (app/src/design/tokens.mjs): each may point at another, so resolve before comparing.
  const tokensOf = text => Object.fromEntries([...text.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const darkTokens = tokensOf(dark), lightTokens = { ...darkTokens, ...tokensOf(light) };
  const resolve = (tokens, name) => { const ref = /^var\((--[a-z0-9-]+)\)$/.exec(tokens[name]); return ref ? resolve(tokens, ref[1]) : tokens[name]; };
  assert.equal(darkTokens['--key-warn'], 'var(--bad)');
  const theme = PALETTES[DEFAULT_THEME];
  assert.equal(resolve(darkTokens, '--key-warn'), theme.dark.negative);
  assert.equal(resolve(darkTokens, '--key-warn-ink'), theme.dark.accentInk);
  assert.equal(resolve(lightTokens, '--key-warn'), theme.light.negativeText);
  assert.equal(resolve(lightTokens, '--key-warn-ink'), theme.light.accentInk);
  assert.equal(phoneHeader.keyButtonClass('off', true), 'tab key warn');
  assert.equal(phoneHeader.keyButtonClass('off', false), 'tab key');
  assert.equal(phoneHeader.keyButtonClass('armed', true), 'tab key wait');
  assert.equal(phoneHeader.keyButtonClass('armed', false), 'tab key wait');
  assert.equal(phoneHeader.keyButtonClass('working', true), 'tab key on');
  assert.equal(phoneHeader.keyButtonClass('working', false), 'tab key on');
  assert.equal(phoneHeader.KEYS_SEEN_KEY, undefined, 'no first-key condition any more');
  assert.equal(phoneHeader.keyWarns, undefined);
});

test('the CSS draws the sizes the width model counts, and the markup starts on step 0', () => {
  const top = rule('.top');
  assert.match(top, new RegExp(`column-gap: ${phoneHeader.HEADER_COLUMN_GAP}px;`));
  assert.match(top, /flex-wrap: wrap;/);
  const hint = rule('.key-hint');
  assert.match(hint, /flex: 0 0 100%;/);
  assert.match(hint, /overflow-wrap: anywhere;/);
  assert.doesNotMatch(hint, /position:\s*(absolute|fixed)/);
  assert.match(rule('.tabs'), new RegExp(`flex: none;[^}]*gap: ${phoneHeader.NAV_GAP_PX}px;`));
  const step0 = phoneHeader.HEADER_STEPS[0];
  assert.deepEqual({ ...step0 }, { word: true, blackWord: true });
  assert.match(header, /<header class="top" id="app-header" data-word="on" data-black-word="on">/);
  assert.match(css, new RegExp(`--s2: ${phoneHeader.TAB_FONT_PX}px;`));
  assert.match(css, new RegExp(`--s4: ${phoneHeader.TITLE_PX}px;`));
  assert.match(rule('.top h3'), /flex: none; white-space: nowrap;/);
  assert.match(rule('.top h3'), /font-size: var\(--s4\);/);
  assert.match(rule('.tab'), /font-size: var\(--s2\);/);
  assert.match(rule('.tab'), new RegExp(`padding: 0 ${phoneHeader.TAB_PAD_PX}px;`));
  assert.match(rule('.tab.key, .tab.tool'), new RegExp(`gap: ${phoneHeader.WORD_GAP_PX}px;`));
  assert.match(rule('.tab.key, .tab.tool'), new RegExp(`border: ${phoneHeader.TOOL_BORDER_PX}px solid var\\(--line\\);`));
  assert.match(rule('.tab.key'), new RegExp(`border-width: ${phoneHeader.KEY_BORDER_PX}px;`));
  // Every keyboard look keeps the same 2px border, so the header row does not move when the state changes.
  for (const selector of ['.tab.key.on', '.tab.key.warn', '.tab.key.wait']) {
    assert.doesNotMatch(rule(selector), /border-width:/, `${selector} keeps the 2px border`);
  }
  assert.match(rule('#key-focus svg'), new RegExp(`width: ${phoneHeader.KEY_ICON_PX}px;`));
  assert.match(rule('#black-screen svg'), new RegExp(`width: ${phoneHeader.BLACK_ICON_PX}px;`));
  assert.match(css, new RegExp(`--tap: ${phoneHeader.TAP_PX}px;`));
  assert.equal(phoneHeader.KEY_BUTTON_PX, phoneHeader.TAP_PX, 'an icon-only button is one tap target wide');
  assert.match(css, /\.top\[data-word="off"\] \.key-word, \.top\[data-black-word="off"\] \.black-word \{ display: none; \}/);
  // Steps go from widest to narrowest; a word once dropped stays dropped.
  for (let i = 1; i < phoneHeader.HEADER_STEPS.length; i++) {
    const [a, b] = [phoneHeader.HEADER_STEPS[i - 1], phoneHeader.HEADER_STEPS[i]];
    assert.ok((!b.word || a.word) && (!b.blackWord || a.blackWord), `step ${i}`);
  }
  // The keyboard word goes last: the button keeps its width when Black screen shows wherever it can.
  // (JSON: the steps come from the VM's realm, whose arrays deepStrictEqual does not take for this realm's.)
  assert.equal(JSON.stringify(phoneHeader.HEADER_STEPS.map(s => [s.word, s.blackWord])), '[[true,true],[true,false],[false,false]]');
});

test('the header row fits a 360 px phone in all nine languages, with and without Black screen (HD Mono widths)', () => {
  const rows = [];
  for (const lang of LANGS) {
    const text = headerText(lang);
    for (const black of [false, true]) {
      const step = stepFor(lang, VIEWPORT, black);
      const width = phoneHeader.headerWidth(phoneHeader.HEADER_STEPS[step], text, black);
      rows.push(`${lang.padEnd(8)} ${black ? 'black' : 'keys off'}  step ${step}  ${width.toFixed(1).padStart(6)} of ${available(VIEWPORT)} px`);
      assert.ok(width <= available(VIEWPORT), `${lang}: ${width.toFixed(1)} px at step ${step}`);
    }
    // Keys off (Black screen hidden): the keyboard word shows in every language, as the markup draws it.
    assert.equal(stepFor(lang, VIEWPORT, false), 0, `${lang}: step 0 while Black screen is hidden`);
    // Black screen shown: the keyboard keeps its word in every language at 360 px.
    assert.equal(phoneHeader.HEADER_STEPS[stepFor(lang, VIEWPORT, true)].word, true, `${lang}: the keyboard keeps its word`);
    // The last step leaves room for the estimate's error (rounding, a fallback font).
    const last = phoneHeader.headerWidth(phoneHeader.HEADER_STEPS.at(-1), text, true);
    assert.ok(last <= available(VIEWPORT) - 8, `${lang}: the narrowest step is ${last.toFixed(1)} px`);
  }
  console.log(`Header at ${VIEWPORT} px:\n${rows.join('\n')}`);
  // A wide screen shows both words in every language.
  for (const lang of LANGS) assert.equal(stepFor(lang, 600, true), 0, `${lang}: both words on a 600 px screen`);
});

test('fitHeader keeps the first step whose row fits, on a page with layout', () => {
  // A stand-in header whose parts are as wide as the model says for the data attributes set on it.
  function page(lang, viewport, black) {
    const text = headerText(lang);
    const current = () => ({ word: el.dataset.word === 'on', blackWord: el.dataset.blackWord === 'on' });
    const titleWidth = () => Math.max(text.title, text.version);
    const title = { getBoundingClientRect: () => ({ width: titleWidth() }) };
    const nav = { getBoundingClientRect: () => ({ width: phoneHeader.headerWidth(current(), text, black) - titleWidth() - phoneHeader.HEADER_COLUMN_GAP }) };
    const el = {
      clientWidth: available(viewport), dataset: { word: 'on', blackWord: 'on' },
      querySelector: selector => ({ h3: title, '.tabs': nav })[selector] ?? null,
    };
    return el;
  }
  for (const [lang, viewport, black] of [['en', 360, false], ['en', 360, true], ['de', 360, true], ['it', 360, true], ['ko', 360, true], ['de', 600, true]]) {
    const el = page(lang, viewport, black);
    const step = phoneHeader.fitHeader(el);
    // The page measures with 1 px to spare for rounding; the model's step is the same or one after.
    assert.ok(step >= stepFor(lang, viewport, black) && step <= stepFor(lang, viewport, black) + 1, `${lang} at ${viewport}: step ${step}`);
    const chosen = phoneHeader.HEADER_STEPS[step];
    assert.equal(el.dataset.word, chosen.word ? 'on' : 'off');
    assert.equal(el.dataset.blackWord, chosen.blackWord ? 'on' : 'off');
  }
  // A host without layout (the controller tests' stub page) is left alone.
  assert.equal(phoneHeader.fitHeader({ querySelector: () => ({}) }), -1);
  assert.equal(phoneHeader.fitHeader(null), -1);
});
