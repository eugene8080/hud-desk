// The phone page's header row (2026-11-30, Eugene on 1.0.127: "the enable BT button can go next to
// the home button. so we can save a row. also just make it go from grey to green I don't like the
// orange color."; D Lens look 2026-12-01). Synthetic only: app/index.html as text, app/src/phone-header.ts
// in a VM, the real dictionaries, and the real page font's characters (app/src/fonts/hd-mono.woff2).
// The keyboard button's states through the real controller are in tests/ui.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { hdMonoChars, monoWidth } from './hd-mono-font.mjs';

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
    title: titlePx => textWidth('HUD Desk', titlePx),
    version: textWidth(VERSION, SMALL_PX),
    word: textWidth(dict.keyFocusShort, px),
    tabs: [textWidth(dict.tabHome, px), textWidth(dict.tabSettings, px)],
  };
}
const stepFor = (lang, viewport) => phoneHeader.pickStep(step => phoneHeader.headerWidth(step, headerText(lang)) <= available(viewport));
const rule = selector => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `${selector} rule`);
  return css.slice(at, css.indexOf('}', at));
};

test('the keyboard button sits in the header row between the title and Home, not in a row of its own', () => {
  assert.ok(header.includes('id="key-focus"'), 'the keyboard button is inside <header>');
  const nav = header.slice(header.indexOf('<nav'), header.indexOf('</nav>'));
  const order = ['id="key-focus"', 'id="tab-home"', 'id="tab-settings"'].map(id => nav.indexOf(id));
  assert.ok(order.every(at => at >= 0), 'button, Home and Settings are in the same nav');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the keyboard button comes first, left of Home');
  assert.ok(header.indexOf('id="app-heading"') < header.indexOf('<nav'), 'the title stays left of the buttons');
  // Home and Settings are one segmented control.
  assert.match(nav, /<span class="nav-seg">\s*<button type="button" id="tab-home" class="tab on"[^>]*>Home<\/button>\s*<button type="button" id="tab-settings" class="tab"[^>]*>Settings<\/button>\s*<\/span>/);
  // Between the header and the first page only the D Lens legend (style lab): the old full-width
  // keyboard row is gone.
  const after = html.slice(html.indexOf('</header>') + '</header>'.length, html.indexOf('<main id="page-home"'));
  assert.match(after.replace(/<!--[\s\S]*?-->/g, '').trim(), /^<p class="mirror-key">[\s\S]*<\/p>$/, 'only the legend between the header and the Home page');
  assert.doesNotMatch(after, /key-focus|<button/);
  assert.equal(html.match(/id="key-focus"/g).length, 1, 'one keyboard button');
  // Its word is a dictionary text; the full state text is its aria-label and title.
  assert.match(header, /<span class="key-word" data-i18n="keyFocusShort">/);
  assert.match(header, /id="key-focus"[^>]*aria-label="Enable BT keyboard"[^>]*title="Enable BT keyboard"/);
  assert.match(header, /<p id="key-hint" class="key-hint" role="status" hidden><\/p>/);
});

test('the keyboard button: quiet while off or armed, the accent while keys arrive, no orange', () => {
  // The button is a tab ('tab key'), so its colours are the tab rules; nothing follows data-state.
  assert.match(rule('.tab.key'), /background: var\(--surface\);/);
  assert.match(rule('.tab.key.on'), /background: var\(--accent\);/);
  assert.match(rule('.tab.key.on'), /color: var\(--accent-ink\);/);
  assert.match(rule('.tab.on'), /background-color: var\(--sel-bg\);/);
  assert.match(header, /id="key-focus" class="tab key"/, 'it starts as a quiet tab');
  assert.doesNotMatch(css, /#key-focus[^{]*\{[^}]*background/, 'no background of its own');
  assert.doesNotMatch(css, /data-state/, 'colours do not follow data-state');
  assert.doesNotMatch(html, /#b7791f|#2f7d5b/i, 'the amber and the old armed green are gone');
  assert.equal(phoneHeader.keyButtonClass('off'), 'tab key');
  assert.equal(phoneHeader.keyButtonClass('armed'), 'tab key');
  assert.equal(phoneHeader.keyButtonClass('working'), 'tab key on');
});

test('the CSS draws the sizes the width model counts, and the header starts on step 1', () => {
  const top = rule('.top');
  assert.match(top, new RegExp(`column-gap: ${phoneHeader.HEADER_COLUMN_GAP}px;`));
  const step1 = phoneHeader.HEADER_STEPS[1];
  assert.equal(step1.word, false);
  assert.match(top, new RegExp(`--tab-pad-x: ${step1.padX}px; --nav-gap: ${step1.navGap}px; --title-size: ${step1.titlePx}px;`));
  assert.match(header, /<header class="top" id="app-header" data-word="off">/);
  // The tab text is the body size --s2, and the model uses the same number.
  assert.match(css, new RegExp(`--s2: ${phoneHeader.TAB_FONT_PX}px;`));
  assert.match(rule('.tab'), /font-size: var\(--s2\);/);
  assert.match(rule('.tab'), new RegExp(`border: ${phoneHeader.TAB_BORDER_PX}px solid transparent;`));
  assert.match(rule('.nav-seg'), new RegExp(`border: ${phoneHeader.SEG_BORDER_PX}px solid var\\(--line\\);`));
  assert.match(rule('.tab.key'), new RegExp(`gap: ${phoneHeader.KEY_WORD_GAP_PX}px;`));
  assert.match(rule('.tab.key'), new RegExp(`border: ${phoneHeader.KEY_BORDER_PX}px solid var\\(--line\\);`));
  assert.match(rule('#key-focus svg'), new RegExp(`width: ${phoneHeader.KEY_ICON_PX}px;`));
  assert.match(css, new RegExp(`--tap: ${phoneHeader.TAP_PX}px;`));
  assert.equal(phoneHeader.KEY_BUTTON_PX, phoneHeader.TAP_PX, 'the icon-only keyboard button is one tap target wide');
  assert.match(rule('.top h3'), /flex: none; white-space: nowrap;/);
  assert.match(rule('.top h3'), /font-size: var\(--title-size\);/);
  assert.match(rule('.tabs'), /flex: none;[^}]*gap: var\(--nav-gap\);/);
  assert.match(css, /\.top\[data-word="off"\] \.key-word \{ display: none; \}/);
  // Steps go from widest to narrowest, never widening anything; titles are type-scale steps.
  const scale = ['--s1', '--s2', '--s3', '--s4'].map(name => Number(new RegExp(`${name}: ([\\d.]+)px;`).exec(css)[1]));
  for (let i = 0; i < phoneHeader.HEADER_STEPS.length; i++) {
    const step = phoneHeader.HEADER_STEPS[i];
    assert.ok(scale.includes(step.titlePx), `step ${i}: title ${step.titlePx} px is a type-scale size`);
    if (i === 0) continue;
    const a = phoneHeader.HEADER_STEPS[i - 1];
    assert.ok(step.padX <= a.padX && step.navGap <= a.navGap && step.titlePx <= a.titlePx && (!step.word || a.word), `step ${i}`);
  }
});

test('the header row fits a 360 px phone in all nine languages (HD Mono widths)', () => {
  const rows = [];
  for (const lang of LANGS) {
    const text = headerText(lang);
    const step = stepFor(lang, VIEWPORT);
    const width = phoneHeader.headerWidth(phoneHeader.HEADER_STEPS[step], text);
    rows.push(`${lang.padEnd(8)} step ${step}  ${width.toFixed(1).padStart(6)} of ${available(VIEWPORT)} px  word '${i18n.dictionaryFor(lang).keyFocusShort}' ${text.word.toFixed(1)} px`);
    assert.ok(width <= available(VIEWPORT), `${lang}: ${width.toFixed(1)} px at step ${step}`);
    // The last step leaves room for the estimate's error (rounding, a fallback font).
    const last = phoneHeader.headerWidth(phoneHeader.HEADER_STEPS.at(-1), text);
    assert.ok(last <= available(VIEWPORT) - 8, `${lang}: the narrowest step is ${last.toFixed(1)} px`);
  }
  console.log(`Header at ${VIEWPORT} px:\n${rows.join('\n')}`);
  // Where the row is short, the word goes first; on a wide screen it shows in every language.
  assert.equal(stepFor('en', 412), 1, 'English on a 412 px phone: the icon only, tabs unchanged');
  for (const lang of LANGS) assert.equal(stepFor(lang, 600), 0, `${lang}: the word shows on a 600 px screen`);
});

test('fitHeader keeps the first step whose row fits, on a page with layout', () => {
  // A stand-in header whose parts are as wide as the model says for the custom properties set on it.
  function page(lang, viewport) {
    const vars = new Map();
    const text = headerText(lang);
    const current = () => ({ word: el.dataset.word === 'on', padX: parseFloat(vars.get('--tab-pad-x')), navGap: parseFloat(vars.get('--nav-gap')), titlePx: parseFloat(vars.get('--title-size')) });
    const titleWidth = () => Math.max(text.title(current().titlePx), text.version);
    const title = { getBoundingClientRect: () => ({ width: titleWidth() }) };
    const nav = { getBoundingClientRect: () => ({ width: phoneHeader.headerWidth(current(), text) - titleWidth() - phoneHeader.HEADER_COLUMN_GAP }) };
    const el = {
      clientWidth: available(viewport), dataset: { word: 'off' },
      style: { setProperty: (name, value) => vars.set(name, value) },
      querySelector: selector => ({ h3: title, '.tabs': nav })[selector] ?? null,
    };
    return { el, vars };
  }
  for (const [lang, viewport] of [['en', 360], ['de', 360], ['it', 360], ['ko', 360], ['en', 412], ['de', 600]]) {
    const { el, vars } = page(lang, viewport);
    const step = phoneHeader.fitHeader(el);
    // The page measures with 1 px to spare for rounding; the model's step is the same or one after.
    assert.ok(step >= stepFor(lang, viewport) && step <= stepFor(lang, viewport) + 1, `${lang} at ${viewport}: step ${step}`);
    const chosen = phoneHeader.HEADER_STEPS[step];
    assert.equal(vars.get('--tab-pad-x'), `${chosen.padX}px`);
    assert.equal(vars.get('--title-size'), `${chosen.titlePx}px`);
    assert.equal(el.dataset.word, chosen.word ? 'on' : 'off');
  }
  // A host without layout (the controller tests' stub page) is left alone.
  assert.equal(phoneHeader.fitHeader({ querySelector: () => ({}) }), -1);
  assert.equal(phoneHeader.fitHeader(null), -1);
});
