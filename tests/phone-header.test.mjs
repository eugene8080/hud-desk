// The phone page's header row (2026-11-30, Eugene on 1.0.127: "the enable BT button can go next to
// the home button. so we can save a row. also just make it go from grey to green I don't like the
// orange color."). Synthetic only: app/index.html as text, app/src/phone-header.ts in a VM, the real
// dictionaries. The keyboard button's states through the real controller are in tests/ui.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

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

// Text width as an Android phone draws the header: Roboto (sans-serif there) from its advance widths
// (tests/fixtures/roboto-advances.json), the title in Bold. CJK ideographs, kana and Hangul come from
// Noto Sans CJK, one em each; any other character not in the table also counts one em (errs long).
const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
const textWidth = (text, px, weight = 'regular') => [...text].reduce((sum, ch) => {
  const em = roboto[weight][ch.codePointAt(0).toString(16)];
  return sum + (em ?? 1) * px;
}, 0);
const LANGS = i18n.LANGS;
const VIEWPORT = 360;           // the narrow phone the brief names, CSS px
const BODY_PADDING = 12;        // index.html body padding, each side
const available = viewport => viewport - 2 * BODY_PADDING;
function headerText(lang) {
  const dict = i18n.dictionaryFor(lang);
  const px = phoneHeader.TAB_FONT_PX;
  return {
    title: titlePx => textWidth(`HUD Desk ${VERSION}`, titlePx, 'bold'),
    word: textWidth(dict.keyFocusShort, px),
    tabs: [textWidth(dict.tabHome, px), textWidth(dict.tabSettings, px)],
  };
}
const stepFor = (lang, viewport) => phoneHeader.pickStep(step => phoneHeader.headerWidth(step, headerText(lang)) <= available(viewport));

test('the keyboard button sits in the header row between the title and Home, not in a row of its own', () => {
  assert.ok(header.includes('id="key-focus"'), 'the keyboard button is inside <header>');
  const nav = header.slice(header.indexOf('<nav'), header.indexOf('</nav>'));
  const order = ['id="key-focus"', 'id="tab-home"', 'id="tab-settings"'].map(id => nav.indexOf(id));
  assert.ok(order.every(at => at >= 0), 'button, Home and Settings are in the same nav');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the keyboard button comes first, left of Home');
  assert.ok(header.indexOf('id="app-heading"') < header.indexOf('<nav'), 'the title stays left of the buttons');
  // Nothing between the header and the first page: the old full-width row is gone.
  const after = html.slice(html.indexOf('</header>') + '</header>'.length, html.indexOf('<main id="page-home"'));
  assert.equal(after.replace(/<!--[\s\S]*?-->/g, '').trim(), '', 'no element between the header and the Home page');
  assert.equal(html.match(/id="key-focus"/g).length, 1, 'one keyboard button');
  // Its word is a dictionary text; the full state text is its aria-label and title.
  assert.match(header, /<span class="key-word" data-i18n="keyFocusShort">/);
  assert.match(header, /id="key-focus"[^>]*aria-label="Enable BT keyboard"[^>]*title="Enable BT keyboard"/);
  assert.match(header, /<p id="key-hint" class="key-hint" role="status" hidden><\/p>/);
});

test('the keyboard button uses the tab colours: grey off and armed, green working, no orange', () => {
  const rule = selector => {
    const at = css.indexOf(`${selector} {`);
    assert.ok(at >= 0, `${selector} rule`);
    return css.slice(at, css.indexOf('}', at));
  };
  assert.match(rule('.tab'), /background: #222;/);
  assert.match(rule('.tab'), /color: #ccc;/);
  assert.match(rule('.tab.on'), /background: #3a7;/);
  // The button is a tab, so these are its colours; nothing gives it a background of its own.
  assert.match(header, /id="key-focus" class="tab key"/, 'it starts as an unselected tab (grey)');
  assert.doesNotMatch(css, /#key-focus[^{]*\{[^}]*background/, 'no background of its own');
  assert.doesNotMatch(css, /data-state/, 'colours do not follow data-state any more');
  assert.doesNotMatch(html, /#b7791f|#2f7d5b/i, 'the amber and the dark armed green are gone');
  assert.equal(phoneHeader.keyButtonClass('off'), 'tab key');
  assert.equal(phoneHeader.keyButtonClass('armed'), 'tab key');
  assert.equal(phoneHeader.keyButtonClass('working'), 'tab key on');
});

test('the CSS draws the sizes the width model counts, and the header starts on step 1', () => {
  const top = css.slice(css.indexOf('.top {'), css.indexOf('}', css.indexOf('.top {')));
  assert.match(top, new RegExp(`column-gap: ${phoneHeader.HEADER_COLUMN_GAP}px;`));
  const step1 = phoneHeader.HEADER_STEPS[1];
  assert.equal(step1.word, false);
  assert.match(top, new RegExp(`--tab-pad-x: ${step1.padX}px; --nav-gap: ${step1.navGap}px; --title-size: ${step1.titlePx}px;`));
  assert.match(header, /<header class="top" id="app-header" data-word="off">/);
  assert.match(css, new RegExp(`\\.tab \\{ margin: 0; padding: 6px var\\(--tab-pad-x\\); font-size: ${phoneHeader.TAB_FONT_PX}px;[^}]*border: ${phoneHeader.TAB_BORDER_PX}px solid #333;`));
  assert.match(css, new RegExp(`#key-focus \\{[^}]*gap: ${phoneHeader.KEY_WORD_GAP_PX}px;`));
  assert.match(css, new RegExp(`#key-focus svg \\{[^}]*width: ${phoneHeader.KEY_ICON_PX}px;`));
  assert.match(css, /\.top h3 \{ flex: none; white-space: nowrap; font-size: var\(--title-size\); \}/);
  assert.match(css, /\.tabs \{ display: flex; flex: none; gap: var\(--nav-gap\); \}/);
  assert.match(css, /\.top\[data-word="off"\] \.key-word \{ display: none; \}/);
  // Steps go from widest to narrowest, never widening anything.
  for (let i = 1; i < phoneHeader.HEADER_STEPS.length; i++) {
    const [a, b] = [phoneHeader.HEADER_STEPS[i - 1], phoneHeader.HEADER_STEPS[i]];
    assert.ok(b.padX <= a.padX && b.navGap <= a.navGap && b.titlePx <= a.titlePx && (!b.word || a.word), `step ${i}`);
  }
});

test('the header row fits a 360 px phone in all nine languages (Roboto advance widths)', () => {
  const rows = [];
  for (const lang of LANGS) {
    const text = headerText(lang);
    const step = stepFor(lang, VIEWPORT);
    const width = phoneHeader.headerWidth(phoneHeader.HEADER_STEPS[step], text);
    rows.push(`${lang.padEnd(8)} step ${step}  ${width.toFixed(1).padStart(6)} of ${available(VIEWPORT)} px  word '${i18n.dictionaryFor(lang).keyFocusShort}' ${text.word.toFixed(1)} px`);
    assert.ok(width <= available(VIEWPORT), `${lang}: ${width.toFixed(1)} px at step ${step}`);
    // The last step leaves room for the estimate's error (another Roboto version, rounding).
    const last = phoneHeader.headerWidth(phoneHeader.HEADER_STEPS.at(-1), text);
    assert.ok(last <= available(VIEWPORT) - 8, `${lang}: the narrowest step is ${last.toFixed(1)} px`);
  }
  console.log(`Header at ${VIEWPORT} px:\n${rows.join('\n')}`);
  // Where the row is short, the word goes first; the tabs keep their padding while the icon fits.
  assert.equal(stepFor('en', 412), 1, 'English on a 412 px phone: the icon only, tabs unchanged');
  for (const lang of LANGS) assert.equal(stepFor(lang, 600), 0, `${lang}: the word shows on a 600 px screen`);
});

test('fitHeader keeps the first step whose row fits, on a page with layout', () => {
  // A stand-in header whose parts are as wide as the model says for the custom properties set on it.
  function page(lang, viewport) {
    const vars = new Map();
    const text = headerText(lang);
    const current = () => ({ word: el.dataset.word === 'on', padX: parseFloat(vars.get('--tab-pad-x')), navGap: parseFloat(vars.get('--nav-gap')), titlePx: parseFloat(vars.get('--title-size')) });
    const title = { getBoundingClientRect: () => ({ width: text.title(current().titlePx) }) };
    const nav = { getBoundingClientRect: () => ({ width: phoneHeader.headerWidth(current(), text) - text.title(current().titlePx) - phoneHeader.HEADER_COLUMN_GAP }) };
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
    // The page measures with 1 px to spare for rounding; the model's step is the same or one before.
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
