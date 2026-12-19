// The phone page's D Lens look (Eugene, 2026-12-01: "lets use D Lens with these settings. but i want the
// light/dark/system choice in the app so the user can choose"). Synthetic: app/index.html as text, the
// page font decoded from app/src/fonts/hd-mono.woff2, app/src/theme.ts in a VM with stub window and
// document, the real dictionaries. The page as a browser draws it (overflow, targets, contrast in all
// nine languages at 360 and 412 px) was checked by hand in the store fixture; see the commit notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { hdMonoBytes, hdMonoChars, hdMonoNames, monoWidth } from './hd-mono-font.mjs';
import { APP_THEMES, CSS_VARS, DEFAULT_THEME, FONTS, PALETTES, SYSTEM } from '../app/src/design/tokens.mjs';
import { deltaE } from '../scripts/design-options.mjs';

const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const body = html.slice(html.indexOf('<body>'));
const { exports: i18n } = loadI18n();

// The tokens of one theme block: '--name: value;' pairs.
function block(selector) {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `${selector} block`);
  const text = css.slice(at, css.indexOf('\n      }', at));
  return Object.fromEntries([...text.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
}
const dark = block(':root');
const light = { ...dark, ...block('html[data-theme="light"]') };
// Every app colour theme as the page resolves it (2026-12-18, app/src/colour-theme.ts sets html[data-palette]): the
// default theme is :root and the light block; each other theme overrides them with its own two blocks.
const themes = Object.fromEntries(APP_THEMES.map(id => {
  if (id === DEFAULT_THEME) return [id, { dark, light }];
  const own = block(`html[data-palette="${id}"]`);
  return [id, { dark: { ...dark, ...own }, light: { ...light, ...own, ...block(`html[data-palette="${id}"][data-theme="light"]`) } }];
}));

// The default theme's base colours as tokens.mjs defines them (since 2026-12-18 the app ships colour themes; 1.0.406's
// D Lens export lives on as the 'current' palette, tests/design-tokens.test.mjs).
const expected = theme => Object.fromEntries(Object.entries(CSS_VARS).flatMap(([token, names]) =>
  names.map(name => [name.slice(2), PALETTES[DEFAULT_THEME][theme][token]])));
const DARK = expected('dark');
const LIGHT = expected('light');

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// A token's colour: a hex, a var() of another token, or the light theme's 13 % tint of the accent.
function colour(tokens, name) {
  const value = tokens[name];
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  if (ref) return colour(tokens, ref[1]);
  // A mix of two colours (the light selection tint): each side a hex or a var() of another token.
  const mix = /^color-mix\(in srgb, var\((--[a-z0-9-]+)\) (\d+)%, (#[0-9a-f]{6}|var\(--[a-z0-9-]+\))\)$/i.exec(value);
  if (mix) {
    const a = colour(tokens, mix[1]), t = Number(mix[2]) / 100;
    const b = mix[3].startsWith('var(') ? colour(tokens, mix[3].slice(4, -1)) : rgb(mix[3]);
    return a.map((v, i) => v * t + b[i] * (1 - t));
  }
  assert.match(value, /^#[0-9a-f]{6}$/i, `${name}: ${value}`);
  return rgb(value);
}

test('the two themes carry the default colour theme and the shipped system exactly', () => {
  // The tokens are generated from app/src/design/tokens.mjs and may refer to one another.
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  for (const [name, value] of Object.entries(DARK)) assert.equal(hex(colour(dark, `--${name}`)), value, `dark --${name}`);
  for (const [name, value] of Object.entries(LIGHT)) assert.equal(hex(colour(light, `--${name}`)), value, `light --${name}`);
  // Type scale, spacing and shape (the same in both themes): Option 1 (SYSTEM).
  const px = n => `${n}px`;
  assert.deepEqual(['--s1', '--s2', '--s3', '--s4'].map(n => dark[n]), [SYSTEM.type.s1, SYSTEM.type.s2, SYSTEM.type.s3, SYSTEM.type.s4].map(px));
  assert.deepEqual(['--side', '--pad', '--gap', '--row', '--tap', '--r', '--r-ctl'].map(n => dark[n]),
    [SYSTEM.spacing.side, SYSTEM.card.padX, SYSTEM.spacing.gap, SYSTEM.spacing.row, 44, SYSTEM.card.radius, SYSTEM.spacing.ctlRadius].map(px));
  assert.equal(dark['--card-title'], 'var(--s3)');
  assert.equal(dark['--readout'], 'var(--s3)');
  assert.equal(dark['--head-weight'], String(SYSTEM.type.weightHead));
  assert.equal(dark['--font-head'], FONTS[SYSTEM.type.uiFont].stack);
  assert.equal(dark['--font-body'], FONTS[SYSTEM.type.uiFont].stack);
  assert.match(css, /\.top h3 \{[^}]*font-size: var\(--s4\);/, 'the title is --s4');
});

test('text passes WCAG AA in every colour theme, dark and light; controls and focus rings 3:1; state text uses darker shades on light', () => {
  const rows = [];
  for (const [name, tokens] of Object.entries(themes).flatMap(([id, pair]) => [[`${id} dark`, pair.dark], [`${id} light`, pair.light]])) {
    const c = n => colour(tokens, n);
    const pairs = [
      ['text on card', 'text', 'surface', 4.5], ['text on page', 'text', 'bg', 4.5], ['text on a field', 'text', 'surface-2', 4.5],
      ['muted on card', 'muted', 'surface', 4.5], ['muted on page', 'muted', 'bg', 4.5], ['muted on a field', 'muted', 'surface-2', 4.5],
      ['selected tab or segment', 'sel-ink', 'sel-bg', 4.5], ['button label on the accent', 'accent-ink', 'accent', 4.5],
      ['link (the accent as text) on card', 'accent', 'surface', 4.5], ['lens chip', 'chip-ink', 'chip-bg', 4.5],
      ['error text on card', 'bad-text', 'surface', 4.5], ['warning text on card', 'warn-text', 'surface', 4.5],
      ['field border on card', 'ctl-line', 'surface', 3], ['focus ring on page', 'accent', 'bg', 3], ['focus ring on card', 'accent', 'surface', 3],
      ['switch or check on card', 'accent', 'surface', 3],
    ];
    for (const [label, fg, bg, need] of pairs) {
      const r = ratio(c(`--${fg}`), c(`--${bg}`));
      rows.push(`${name.padEnd(26)} ${label.padEnd(34)} ${r.toFixed(2).padStart(5)}:1 (needs ${need})`);
      assert.ok(r >= need, `${name}: ${label} ${r.toFixed(2)}:1`);
    }
  }
  // On light, a bright state colour is a fill (dots); its text is its own darker shade where the fill would be too pale.
  for (const id of APP_THEMES) {
    const t = PALETTES[id].light;
    assert.ok(ratio(rgb(t.negativeText), rgb(t.surface)) >= 4.5 && ratio(rgb(t.warnText), rgb(t.surface)) >= 4.5, id);
  }
  // The state fills are used for dots only, never as text colour.
  assert.doesNotMatch(css, /(?<!background(?:-color)?: )(?<![-a-z])color: var\(--(bad|warn)\)/);
  console.log(rows.join('\n'));
});

test('the keyboard button has readable states distinct from each theme accent', () => {
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  for (const [id, modes] of Object.entries(themes)) {
    for (const [mode, tokens] of Object.entries(modes)) {
      const c = n => colour(tokens, `--${n}`);
      const fill = c('fixed-keyboard-red');
      const redEdge = mode === 'dark' ? c('fixed-keyboard-red-edge') : fill;
      const greenEdge = c(`fixed-keyboard-green-${mode}`);
      const label = `${id}/${mode}`;
      assert.ok(ratio(c('fixed-light'), fill) >= 4.5, `${label} white on red`);
      assert.ok(ratio(redEdge, c('bg')) >= 3, `${label} red boundary`);
      assert.ok(ratio(greenEdge, c('bg')) >= 3, `${label} green boundary`);
      assert.ok(ratio(c('text'), c('bg')) >= 4.5, `${label} working label`);
      assert.ok(deltaE(hex(fill), hex(c('accent'))) >= 8.5, `${label} red vs. accent`);
      assert.ok(fill[0] > fill[1] && fill[1] === fill[2], `${label} true red hue`);
      assert.ok(greenEdge[1] > Math.max(greenEdge[0], greenEdge[2]), `${label} green hue`);
    }
  }
});

test('four text sizes only: every font-size is a type-scale step', () => {
  const sizes = [...css.matchAll(/font-size: ([^;]+);/g)].map(m => m[1].trim());
  const allowed = new Set(['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--title-size)', 'var(--card-title)', 'var(--readout)', '1em']);
  for (const size of sizes) assert.ok(allowed.has(size), `font-size: ${size}`);
  // The font shorthand too (body and pre).
  for (const m of css.matchAll(/ font: ([^;]+);/g)) assert.match(m[1], /var\(--s[1-4]\)|inherit/, `font: ${m[1]}`);
  // No inline styles or sizes in the page body, the scripts or the cards they build.
  assert.doesNotMatch(body.replace(/style="overflow-wrap:anywhere"/g, ''), /style="/);
  for (const file of ['phone.ts', 'main.ts', 'theme.ts', 'reader-send.ts']) {
    assert.doesNotMatch(readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8'), /style\.fontSize|font-size:/, file);
  }
});

test('every tap target is at least 44 px: buttons, fields, rows, segments, tabs, checks and switches', () => {
  const minHeight = selector => {
    const at = css.indexOf(`\n      ${selector} {`);
    assert.ok(at >= 0, `${selector} rule`);
    return css.slice(at, css.indexOf('}', at));
  };
  assert.equal(dark['--tap'], '44px');
  assert.equal(dark['--row'], '44px');
  assert.match(minHeight('button'), /min-height: var\(--tap\); min-width: var\(--tap\);/);
  assert.match(minHeight('input, select, textarea'), /min-height: var\(--tap\);/);
  for (const selector of ['.tab', '.seg-item', '.check', '.card-toggle']) assert.match(minHeight(selector), /min-height: var\(--tap\);/, selector);
  for (const selector of ['.row']) assert.match(minHeight(selector), /min-height: var\(--row\);/, selector);
  assert.match(css, /summary \{ min-height: var\(--tap\);/);
  assert.match(css, /#docs-list \.doc-open \{[^}]*min-height: var\(--tap\);/);
  // Checkboxes and switches sit in a full-width 44 px row (label.check), which is the target.
  assert.match(html, /<label class="check"><input type="checkbox" role="switch" id="reader-halo">/);
  // No rule makes a control smaller again.
  assert.doesNotMatch(css, /min-height: (?:[0-3]?\d|4[0-3])px/);
});

test('a narrow Markets row reserves eight characters for the ticker and lets the quote time wrap', () => {
  assert.match(css, /\.mkt-sym\s*\{[^}]*min-width:\s*8ch\b/);
  assert.match(css, /\.mkt-px\s*\{[^}]*min-width:\s*0\b/);
});

test('calendar account letters keep their own width in account headings and calendar rows', () => {
  assert.match(css, /\.cal-head > \.tag,\s*\.cal-row > \.tag\s*\{[^}]*flex:\s*none\b/);
});

test('chevrons are 20 px and turn with aria-expanded; selects show a 20 px down chevron in the muted colour', () => {
  assert.match(css, /\.chev \{ flex: none; width: 20px; height: 20px;/);
  assert.match(css, /\[aria-expanded="true"\] > \.chev \{ transform: rotate\(90deg\); \}/);
  assert.match(css, /\.pick\.chevron::after \{ content: ""; flex: none; width: 20px; height: 20px;/);
  assert.match(css, /summary::after \{ content: ""; flex: none; width: 20px; height: 20px;/, 'setup sections');
  assert.match(css, /details\[open\] > summary::after \{ transform: rotate\(90deg\); \}/);
  assert.match(css, /var\(--chev-down\) no-repeat right 10px center \/ 20px 20px/);
  for (const [id, pair] of Object.entries(themes)) {
    assert.ok(pair.dark['--chev-down'].includes(`stroke='%23${PALETTES[id].dark.muted.slice(1)}'`), `${id} dark: the muted colour`);
    assert.ok(pair.light['--chev-down'].includes(`stroke='%23${PALETTES[id].light.muted.slice(1)}'`), `${id} light: the muted colour`);
  }
  assert.match(html, /<button type="button" id="conn-toggle" class="card-toggle status" aria-expanded="false" aria-controls="conn-body">[\s\S]*?<span id="conn-chevron" class="chev" aria-hidden="true"><\/span><\/button>/);
  // Value rows (style lab): label, value, a 20 px chevron; the workspace row turns its chevron when open.
  assert.match(html, /<button type="button" id="ws-toggle" class="row pick-row" aria-expanded="false">[\s\S]*?<span class="chev" aria-hidden="true"><\/span><\/button>/);
  const pickRows = [...html.matchAll(/<label class="row pick-row">([\s\S]*?)<\/label>/g)].map(m => m[1]);
  assert.ok(pickRows.length >= 6, 'agent, three glasses values, PDF conversion, language');
  for (const row of pickRows) assert.match(row, /<span class="row-l"[^>]*>[\s\S]*?<span class="row-v[^"]*" aria-hidden="true"><\/span><span class="chev" aria-hidden="true"><\/span><select /);
  assert.match(css, /\.pick-row > \.chev \{ flex: none; \}/);
  // The phone page code no longer writes arrow characters for them.
  assert.doesNotMatch(readFileSync(new URL('../app/src/phone.ts', import.meta.url), 'utf8'), /'▾'|'▴'|▾|▴/);
});

test('HD Mono: a small WOFF2 subset of IBM Plex Mono, renamed (the OFL reserves "Plex"), with its licence bundled', () => {
  const bytes = hdMonoBytes();
  assert.equal(bytes.toString('latin1', 0, 4), 'wOF2');
  assert.ok(bytes.length < 24 * 1024, `${bytes.length} B`);
  assert.match(css, /@font-face \{\s*font-family: "HD Mono";\s*src: url\("\.\/src\/fonts\/hd-mono\.woff2"\) format\("woff2"\);\s*font-weight: 400 650;/);
  // Every name a user or the system sees says HD Mono; the copyright, trademark and licence notices stay.
  const names = new Map(hdMonoNames().map(([id, text]) => [id, text]));
  assert.equal(names.get(1), 'HD Mono');
  assert.equal(names.get(6), 'HDMono-Regular');
  for (const [id, text] of hdMonoNames()) if (![0, 7, 13, 14].includes(id)) assert.doesNotMatch(text, /Plex/, `name ${id}: ${text}`);
  assert.match(names.get(0), /IBM Corp/);
  assert.match(names.get(13), /SIL Open Font License/);
  assert.doesNotMatch(css, /font-family: "IBM Plex|'IBM Plex/);
  // The page's Latin languages are covered; CJK and Hangul are left to the system font.
  const chars = hdMonoChars();
  const latin = ['en', 'fr', 'de', 'it', 'es'].flatMap(lang => Object.values(i18n.dictionaryFor(lang)).join(''));
  const missing = [...new Set(latin.join(''))].filter(ch => ch.codePointAt(0) >= 0x20 && !/[Ͱ-῿←-⇿⌀-⯿⺀-￿]/u.test(ch) && !chars.has(ch.codePointAt(0)));
  assert.deepEqual(missing, [], `characters of the Latin dictionaries missing from HD Mono: ${missing.join(' ')}`);
  assert.ok(!chars.has(0x4e00) && !chars.has(0xac00), 'no CJK or Hangul in the subset');
  // The licence travels with the font.
  const licence = readFileSync(new URL('../app/src/fonts/HD-MONO-OFL.txt', import.meta.url), 'utf8');
  assert.match(licence, /Reserved Font Name "Plex"/);
  assert.match(licence, /Modified Version of IBM Plex Mono/);
  assert.match(readFileSync(new URL('../app/vite.config.ts', import.meta.url), 'utf8'), /readFileSync\(new URL\('\.\/src\/fonts\/HD-MONO-OFL\.txt'/);
});

// The bottom bar's width model (app/src/phone-header.ts barWidth), in a VM.
const headerModel = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/phone-header.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: headerModel });

test('segmented controls and the bottom bar fit at 360 and 412 px in all nine languages (HD Mono widths)', () => {
  const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
  const chars = hdMonoChars();
  const px = 14.5, item = text => Math.max(44, monoWidth(text, px, chars, roboto) + 2 * 8 + 2 * 3);
  const rows = [];
  for (const viewport of [360, 412]) {
    const inner = viewport - 2 * 12 - 2 * 12 - 2; // body padding, card padding, the control's border
    for (const lang of i18n.LANGS) {
      const d = i18n.dictionaryFor(lang);
      const groups = {
        sessions: [d.originAll ?? d.sessionsAll, d.originOrca, d.originOutside].filter(Boolean),
        reset: [d.resetPc, d.resetPhone, d.resetLeft],
        scene: [d.sceneOffice, d.sceneCafe, d.sceneStreet, d.sceneDark],
        appearance: [d.themeLight, d.themeDark, d.themeSystem],
      };
      for (const [name, labels] of Object.entries(groups)) {
        if (labels.length < 2) continue;
        const width = labels.reduce((sum, label) => sum + item(label), 0);
        rows.push(`${viewport} ${lang.padEnd(8)} ${name.padEnd(10)} ${width.toFixed(1).padStart(6)} of ${inner}`);
        assert.ok(width <= inner, `${lang} ${name} at ${viewport} px: ${width.toFixed(1)} of ${inner}`);
      }
    }
  }
  // Icon-only bar (Eugene, 2026-12-10): seven buttons (six modules and Settings), each one tap target.
  // Width does not depend on language. 320 px is the narrow phone; 360 and 412 stay in the same check.
  const seven = headerModel.barWidth(7);
  for (const viewport of [320, 360, 412]) {
    rows.push(`${viewport} bar        ${seven.toFixed(1).padStart(6)} of ${viewport} (7 icons)`);
    assert.ok(seven <= viewport, `seven icon buttons at ${viewport} px: ${seven} of ${viewport}`);
  }
  assert.equal(headerModel.BAR_BUTTON_MIN_PX, 44);
  assert.ok(seven <= 320, 'seven buttons fit a 320 px phone');
  // German and Italian still name Settings 'Optionen' / 'Opzioni': the keys page and the setup steps use that word.
  assert.equal(i18n.dictionaryFor('de').tabSettings, 'Optionen');
  assert.equal(i18n.dictionaryFor('it').tabSettings, 'Opzioni');
  // The CSS the bar's sum above models. No name, so no extra text size.
  assert.match(css, new RegExp(`\\.app-bar \\{[^}]*flex-wrap: nowrap; justify-content: center; gap: ${headerModel.BAR_GAP_PX};[^}]*padding: 4px ${headerModel.BAR_SIDE_PX}px max\\(4px, env\\(safe-area-inset-bottom, 0px\\)\\);`));
  assert.match(css, /\.mod \{\s*position: relative; z-index: 0; flex: 1 1 0; min-width: var\(--tap\); max-width: 120px;[\s\S]*?min-height: var\(--tap\); height: var\(--tap\);/);
  assert.doesNotMatch(css, /\.mod span \{/);
  assert.doesNotMatch(css.slice(css.indexOf('.app-bar {'), css.indexOf('.mod .bar-dot')), /font-size:/, 'the bar adds no text size');
  assert.match(css, /\.mod\.on::before \{ content: ""; position: absolute; z-index: 0; width: 40px; height: 32px; border-radius: 999px; background: var\(--sel-bg\); \}/);
  // The pill is positioned, so it paints over an in-flow icon. The icon stays above it.
  assert.match(css, /\.mod svg \{ position: relative; z-index: 1; width: 24px; height: 24px; flex: none; \}/);
  console.log(rows.filter(r => r.includes('bar') || r.startsWith('360')).join('\n'));
});

test('the selected bar icon uses the pill ink, a different colour from the pill, at least 3:1 in both themes', () => {
  assert.match(css, /\.mod\.on \{ color: var\(--sel-ink\); \}/);
  assert.match(css, /\.mod\.on::before \{[^}]*background: var\(--sel-bg\)/);
  assert.match(css, /\.mod svg \{ position: relative; z-index: 1;/, 'the icon paints above the pill');
  for (const [name, tokens] of [['dark', dark], ['light', light]]) {
    const ink = colour(tokens, '--sel-ink');
    const pill = colour(tokens, '--sel-bg');
    assert.notDeepEqual(ink.map(v => Math.round(v)), pill.map(v => Math.round(v)), `${name}: the selected icon matches the pill`);
    const r = ratio(ink, pill);
    assert.ok(r >= 3, `${name}: selected icon on its pill ${r.toFixed(2)}:1`);
  }
});

test('the bottom bar: fixed to the foot on every page, above the gesture bar, the page padded so no row hides under it', () => {
  const bar = html.slice(html.indexOf('<nav class="app-bar"'), html.indexOf('</nav>', html.indexOf('<nav class="app-bar"')));
  assert.match(bar, /<nav class="app-bar" id="module-switch" aria-label="Module" data-i18n-aria="moduleSelect">/);
  // Outside both pages, so it shows on Settings too; Settings is its last button, with the red dot.
  const before = html.slice(0, html.indexOf('<nav class="app-bar"'));
  assert.ok(before.includes('</main>') && before.lastIndexOf('<main') < before.lastIndexOf('</main>'), 'after both <main>s');
  assert.match(bar, /<button type="button" id="tab-settings" class="mod" aria-pressed="false" aria-label="Settings" title="Settings"><svg [^>]*aria-hidden="true"[\s\S]*?<\/svg><span class="bar-dot" id="settings-dot" aria-hidden="true" hidden><\/span><\/button>/);
  assert.doesNotMatch(bar, /data-i18n="tabSettings"/, 'Settings has no visible name');
  const rule = name => css.slice(css.indexOf(`${name} {`), css.indexOf('}', css.indexOf(`${name} {`)));
  assert.match(rule('.app-bar'), /position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;/);
  // The page ends the bar's height (and the gesture bar's inset) plus 24 px lower.
  assert.equal(dark['--bar-h'], '53px', '1 + 4 + 44 + 4');
  assert.match(rule('body'), /padding: max\(12px, env\(safe-area-inset-top\)\) var\(--side\) calc\(24px \+ var\(--bar-h\) \+ env\(safe-area-inset-bottom, 0px\)\);/);
  // The WebView reports the gesture bar as an inset only with viewport-fit=cover.
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0, viewport-fit=cover" \/>/);
  // The red dot is the bad state colour, ringed in the bar's surface.
  assert.match(rule('.mod .bar-dot'), /background: var\(--bad\); border: 2px solid var\(--surface\);/);
  // The reconnect banner sits above the bar, never over it.
  assert.match(rule('.key-reconnect'), /bottom: calc\(var\(--bar-h\) \+ env\(safe-area-inset-bottom, 0px\) \+ 8px\); z-index: 15;/);
});

test('Appearance: Light / Dark / System as a segmented control, words in all nine languages', () => {
  const settings = html.slice(html.indexOf('<main id="page-settings"'));
  const appearance = settings.match(/<section class="card" id="appearance-card"[\s\S]*?<\/section>/)[0];
  assert.match(appearance, /<span class="card-tt" id="appearance-title" data-i18n="appearanceTitle">Appearance<\/span>/);
  const buttons = [...appearance.matchAll(/<button type="button" class="seg-item" data-theme-pref="(\w+)" data-i18n="(\w+)">/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(buttons, [['light', 'themeLight'], ['dark', 'themeDark'], ['system', 'themeSystem']]);
  assert.match(appearance, /<select id="lang"/);
  assert.doesNotMatch(appearance, /id="theme-note"|data-i18n="languageNote"/);
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    for (const key of ['appearanceTitle', 'themeLight', 'themeDark', 'themeSystem']) assert.ok(d[key], `${lang}: ${key}`);
  }
});

// app/src/theme.ts with stub window and document.
const theme = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/theme.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: theme });
function host({ light = false, saved = null } = {}) {
  const listeners = [];
  const media = { matches: light, addEventListener: (type, fn) => listeners.push(fn) };
  const cache = new Map();
  const win = { matchMedia: query => { assert.equal(query, '(prefers-color-scheme: light)'); return media; }, localStorage: { setItem: (k, v) => cache.set(k, v) } };
  const root = { attrs: new Map(), setAttribute(name, value) { this.attrs.set(name, value); } };
  const button = pref => ({ dataset: { themePref: pref }, on: false, attrs: new Map(), handlers: [],
    classList: { toggle(name, on) { if (name === 'on') button.last = on; } },
    setAttribute(name, value) { this.attrs.set(name, value); }, addEventListener(type, fn) { this.handlers.push(fn); } });
  const buttons = ['light', 'dark', 'system'].map(pref => { const b = button(pref); b.classList = { toggle: (name, on) => { if (name === 'on') b.on = on; } }; return b; });
  const doc = { documentElement: root, querySelectorAll: () => buttons };
  const saves = [];
  const t = theme.createTheme({ win, doc, load: async () => saved, save: async pref => { saves.push(pref); } });
  return { t, media, change: () => listeners.forEach(fn => fn()), root, buttons, saves, cache };
}

test('theme: System by default, follows the phone and its changes; Light and Dark hold; the choice is saved', async () => {
  assert.equal(theme.THEME_KEY, 'phone-theme');
  assert.equal(theme.parseThemePref(null), 'system');
  assert.equal(theme.parseThemePref('sepia'), 'system');
  assert.equal(theme.parseThemePref('light'), 'light');
  assert.equal(theme.resolveTheme('system', 'light'), 'light');
  assert.equal(theme.resolveTheme('dark', 'light'), 'dark');
  // Nothing saved: System; a phone reporting dark (or nothing) gives dark.
  const h = host();
  await h.t.start();
  assert.equal(h.t.pref(), 'system');
  assert.equal(h.root.attrs.get('data-theme'), 'dark');
  assert.deepEqual(h.buttons.map(b => b.on), [false, false, true]);
  assert.deepEqual(h.buttons.map(b => b.attrs.get('aria-pressed')), ['false', 'false', 'true']);
  // The phone switches to light while the page is open: System follows.
  h.media.matches = true;
  h.change();
  assert.equal(h.root.attrs.get('data-theme'), 'light');
  // A tap on Dark: saved, applied, and the phone's changes no longer move it.
  h.buttons[1].handlers[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(h.saves, ['dark']);
  assert.equal(h.cache.get(theme.THEME_CACHE_KEY), 'dark', 'cached for the first paint of the next start');
  assert.equal(h.root.attrs.get('data-theme'), 'dark');
  h.media.matches = false; h.change(); h.media.matches = true; h.change();
  assert.equal(h.root.attrs.get('data-theme'), 'dark');
  // A saved Light on a phone in dark mode stays light.
  const l = host({ saved: 'light', light: false });
  await l.t.start();
  assert.equal(l.root.attrs.get('data-theme'), 'light');
  // A host with no window or document parts (the controller tests' stub page) is left alone.
  const bare = theme.createTheme({ win: undefined, doc: {}, load: async () => null, save: async () => {} });
  await bare.start();
  assert.equal(bare.theme(), 'dark');
});

test('the inline script sets the theme before the first paint: the cached choice, else the phone (dark unless it reports light)', () => {
  const script = /<script>\s*([\s\S]*?)<\/script>/.exec(html.slice(0, html.indexOf('</head>')))[1];
  const run = ({ cached = null, light = false, storage = true }) => {
    const attrs = new Map();
    vm.runInNewContext(script, {
      localStorage: storage ? { getItem: key => (key === 'hd-theme' ? cached : null) } : undefined,
      window: { matchMedia: query => ({ matches: query === '(prefers-color-scheme: light)' && light }) },
      document: { documentElement: { setAttribute: (name, value) => attrs.set(name, value) } },
    });
    return attrs.get('data-theme');
  };
  assert.equal(run({}), 'dark');
  assert.equal(run({ light: true }), 'light');
  assert.equal(run({ cached: 'dark', light: true }), 'dark');
  assert.equal(run({ cached: 'light' }), 'light');
  assert.equal(run({ cached: 'system', light: true }), 'light');
  assert.equal(run({ storage: false, light: true }), 'light', 'no storage: System');
  assert.ok(existsSync(new URL('../app/src/theme.ts', import.meta.url)));
});

// The style lab is the specification (coordinator, 2026-12-01: "Treat the lab ... as the specification").
test('the module page and Settings follow the lab: order of the cards, the Help disclosures, the pairing help', () => {
  const home = html.slice(html.indexOf('<main id="page-home">'), html.indexOf('</main>', html.indexOf('<main id="page-home">')));
  const order = ids => ids.map(id => home.indexOf(`id="${id}"`));
  // The glasses' list page first in its module (2026-12-01): Sessions, Mail, Chats, then the module's filters.
  // 2026-12-03: the connection card moved to Settings and the module tabs to the bottom bar; Add to Reader is
  // below Documents.
  const homeIds = ['glasses-strip', 'sessions-card', 'filters-card', 'usage-card', 'mail-list-card',
    'mailbox-card', 'mail-filters-card', 'chat-list-card', 'chat-filters-card', 'docs-card', 'docs-add-card', 'ai-recent-card', 'ai-event-card', 'composer'];
  assert.ok(order(homeIds).every(at => at >= 0), 'every module-page card');
  assert.deepEqual(order(homeIds), [...order(homeIds)].sort((a, b) => a - b), 'glasses, then the module cards');
  assert.doesNotMatch(home, /id="conn-card"|id="module-switch"/, 'no connection card or module tabs on the module page');
  const settings = html.slice(html.indexOf('<main id="page-settings"'), html.indexOf('</main>', html.indexOf('<main id="page-settings"')));
  assert.deepEqual([...settings.matchAll(/<section class="card" id="([^"]+)"/g)].slice(0, 5).map(match => match[1]),
    ['glasses-preview-card', 'hud-card', 'conn-card', 'appearance-card', 'reader-card']);
  const titles = [...settings.matchAll(/<h4[^>]*>(?:<button[^>]*>)?<span[^>]*data-i18n="(\w+)"/g)].map(m => m[1]);
  // Local or cloud AI (2026-12-05) sits before AI Chat. Calendars follows AI Chat. Bluetooth keyboard is a
  // phone choice, after the display sections and before the AI sections.
  assert.deepEqual(titles, ['glassesPreviewTitle', 'hudHomeTitle', 'connConnecting', 'appearanceTitle', 'readerSettingsTitle', 'keyboardTitle', 'localCloudTitle',
    'moduleAi', 'calTitle', 'mailAccountsTitle', 'messagingNetworksTitle', 'moduleReader', 'moduleMarkets', 'wakeCardTitle', 'helpTitle']);
  const en = i18n.dictionaryFor('en');
  assert.deepEqual([en.readerSettingsTitle, en.mailAccountsTitle, en.messagingNetworksTitle, en.helpTitle],
    ['Glasses display', 'Email accounts', 'Messaging networks', 'Help']);
  // Help opens with What's new (2026-12-16, tests/whats-new.test.mjs), then setup and gestures, with the Even pilot
  // and Diagnostics under Advanced.
  const help = settings.slice(settings.indexOf('id="help-title"'));
  assert.deepEqual([...help.matchAll(/<summary data-i18n="(\w+)"/g)].map(m => m[1]),
    ['whatsNewTitle', 'setupTitle', 'opsTitle', 'settingsAdvanced', 'evenAgentTitle', 'diagTitle', 'imuPace']);
  assert.deepEqual([en.setupTitle, en.opsTitle, en.diagTitle], ['Getting started on your PC', 'Gestures on the glasses', 'Diagnostics']);
  assert.match(help, /id="even-agent-url"/);
  assert.match(help, /id="diag"/);
  // Pairing help in Advanced keeps the setup-guide link.
  assert.doesNotMatch(html, /id="mirror-key-chip"/);
  assert.match(html, /<input id="code"[^>]*>\s*<!--[^>]*-->\s*<p id="pair-code-format" class="note" data-i18n="codeFormat"><\/p>\s*<p id="pair-code-origin"[^>]*><\/p>\s*<!--[^>]*-->\s*<p id="pair-help" class="note" data-i18n="pairHelp"><\/p>/);
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    assert.match(d.evenAgentSetup, /npm run even-agent:key -- new/, lang);
    assert.match(d.pairHelp, /<code>npm run pair<\/code>/, lang);
    assert.match(d.pairHelp, /data-external-url="https:\/\/eugene8080\.github\.io\/hud-desk\/#setup"/, lang);
  }
  // Send pages from Chrome lives in Settings > Reader now; the Demo mode switch in the pairing card.
  assert.match(settings, /<details id="send-pages" hidden>/);
  assert.match(settings, /<label class="check" id="demo-row"><input type="checkbox" role="switch" id="demo-mode">/);
});

// Reader document actions in one row (Eugene, 2026-12-01: "convert these buttons to one row"): 'Convert:',
// short engine pills. Lines the row takes, by flex wrapping at
// HD Mono widths (pills and label at --s1 = 12 px; pill padding 6 px and a 1 px border each side, at least
// 44 px; 4 px gaps). One line for up to three engines; never more than two.
test('Reader document actions: one row, wrapping once at most, at 360 and 412 px in all nine languages', () => {
  const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
  const chars = hdMonoChars();
  const text = label => monoWidth(label, 12, chars, roboto);
  const pill = label => Math.max(44, text(label) + 2 * 6 + 2);
  const lines = (items, inner) => {
    let count = 1, used = 0;
    for (const width of items) {
      if (used && used + 4 + width > inner) { count++; used = width; } else used += (used ? 4 : 0) + width;
    }
    return count;
  };
  assert.match(css, /\.doc-row \.doc-pill \{ margin: 0; min-height: var\(--tap\); min-width: var\(--tap\); padding: 0 6px; font-size: var\(--s1\);/);
  assert.match(css, /\.swipe-delete \{ [^}]*touch-action: pan-y pinch-zoom;/);
  const rows = [];
  const report = {};
  for (const viewport of [360, 412]) {
    const inner = viewport - 2 * 12 - 2 * 12;
    for (const lang of i18n.LANGS) {
      const d = i18n.dictionaryFor(lang);
      const local = name => d.docLocalEngine.replace('{0}', name);
      const label = text(d.docConvertLabel) + 2;
      const cases = {
        'text claude codex': [label, pill(local(d.docTextEngine)), pill('Claude'), pill('Codex')],
        'marker text codex': [label, pill(local('Marker')), pill(local(d.docTextEngine)), pill('Codex')],
        'all four engines': [label, pill(local('Marker')), pill(local(d.docTextEngine)), pill('Claude'), pill('Codex')],
        'failed link': [pill(d.readerFetchAgain), pill(d.readerSaveWayback)],
      };
      for (const [name, items] of Object.entries(cases)) {
        const n = lines(items, inner);
        report[`${viewport} ${name}`] = Math.max(report[`${viewport} ${name}`] ?? 0, n);
        rows.push(`${viewport} ${lang.padEnd(8)} ${name.padEnd(18)} ${n} line${n > 1 ? 's' : ''}`);
        assert.ok(n <= 2, `${lang} ${name} at ${viewport} px: ${n} lines`);
      }
    }
  }
  // Eugene's case (Text, Claude, Codex) and a failed link: one line everywhere.
  for (const key of ['360 text claude codex', '412 text claude codex', '360 failed link', '412 failed link']) assert.equal(report[key], 1, key);
  console.log(JSON.stringify(report));
});

// Sharing (2026-12-01): the buttons of a document's share panel (in the card), of the glasses picture's sheet
// (a bottom sheet, 16 px padding) and of the export folder (Settings > Reader), at --s2 with 16 px padding each
// side and 8 px gaps: two lines at most at 360 px, in every language; the title line of a document keeps at least
// 120 px beside its Share and Delete icons (44 px each, 8 px gaps). Widths at HD Mono advances.
test('sharing controls fit at 360 and 412 px in all nine languages', () => {
  const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
  const chars = hdMonoChars();
  const button = label => Math.max(44, monoWidth(label, 14.5, chars, roboto) + 2 * 16);
  const lines = (items, inner) => {
    let count = 1, used = 0;
    for (const width of items) {
      if (width > inner) return Infinity;
      if (used && used + 8 + width > inner) { count++; used = width; } else used += (used ? 8 : 0) + width;
    }
    return count;
  };
  assert.match(css, /\.doc-head \.doc-share \{ margin: 0; padding: 0;/);
  assert.match(body, /<button type="button" id="glasses-share" class="icon-btn"/);
  const rows = [];
  for (const viewport of [360, 412]) {
    const card = viewport - 2 * 12 - 2 * 12;
    const sheet = Math.min(viewport, 520) - 2 * 16;
    for (const lang of i18n.LANGS) {
      const d = i18n.dictionaryFor(lang);
      const cases = [
        ['share panel', [button(d.shareButton), button(d.shareSavePc), button(d.shareClose)], card],
        ['copy panel', [button(d.shareCopyButton), button(d.shareSavePc), button(d.shareClose)], card],
        ['picture sheet', [button(d.shareButton), button(d.shareSavePc), button(d.shareClose)], sheet],
        ['export folder', [button(d.readerFolderChange), button(d.exportFolderDefault)], card],
        ['export form', [button(d.cancel), button(d.readerFolderSave)], card],
      ];
      for (const [name, items, inner] of cases) {
        const n = lines(items, inner);
        rows.push(`${viewport} ${lang.padEnd(8)} ${name.padEnd(14)} ${n}`);
        assert.ok(n <= 2, `${lang} ${name} at ${viewport} px: ${n} lines`);
      }
    }
    assert.ok(card - 2 * 44 - 2 * 8 >= 120, 'room for a document title beside Share and Delete');
  }
  console.log(rows.filter(r => r.startsWith('360')).join('\n'));
});

// The glasses' list page as a card and the collapsible titles (Eugene, 2026-12-01). Widths at HD Mono advances
// (titles at --card-title 17.5 px, chips and the right column at --s1 12 px; CJK and Hangul 1 em).
test('list cards and collapsible titles fit at 360 and 412 px in all nine languages; rows shorten instead of overflowing', () => {
  const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
  const chars = hdMonoChars();
  const w = (text, px) => monoWidth(text, px, chars, roboto);
  // The title button: the title (it shortens with an ellipsis past this), a lens chip (8 px padding and a 1 px
  // border each side), the 20 px chevron, 8 px gaps; Usage has the 44 px refresh button after it.
  assert.match(css, /\.card-toggle \{\s*display: flex; align-items: center; gap: 8px; width: 100%; min-height: var\(--tap\);/);
  assert.match(css, /\.card-toggle \.card-tt \{ flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
  assert.match(css, /\.card-h > \.card-t \{ flex: 1 1 auto; min-width: 0; \}/);
  // A row: the glasses' cursor and marker (2ch each in the value font), the title and right column shortened.
  assert.match(css, /\.glist-row \{\s*display: flex; align-items: flex-start; gap: 4px; width: 100%; min-height: var\(--row\);/);
  assert.match(css, /\.glist-b \{ flex: 1 1 auto; min-width: 0;/);
  assert.match(css, /\.glist-tt \{ flex: 0 1 auto; min-width: 0; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;/);
  assert.match(css, /\.glist-r \{ overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var\(--s1\);/);
  assert.match(css, /#ai-recent-list \.ai-chat > \.pick-row \{ width: 100%; \}/);
  assert.match(css, /#ai-recent-list \.pick-row > \.glist-m \{ flex: none; width: 16px;/);
  assert.match(css, /#ai-recent-list\.has-marks \.pick-row\.no-mark \{ padding-left: 24px; \}/);
  assert.match(css, /#ai-recent-list \.pick-row > \.row-l \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
  assert.match(css, /#ai-recent-list \.ai-chat-engine \{[^}]*min-height: var\(--tap\);[^}]*background: none;/);
  assert.match(css, /#ai-recent-list \.ai-chat-engine-text \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
  const rows = [];
  for (const viewport of [360, 412]) {
    const inner = viewport - 2 * 12 - 2 * 12;
    for (const lang of i18n.LANGS) {
      const d = i18n.dictionaryFor(lang);
      const n = value => new Intl.NumberFormat(lang).format(value);
      // Row 0's range for a long list's first page (Eugene's Messaging list had 1,040 chats on 2026-11-30).
      const range = d.rangeOf.replace('{0}', n(1)).replace('{1}', n(8)).replace('{2}', n(1040));
      const chip = w(range, 12) + 18;
      for (const [name, title, extra] of [['sessions', d.sessionsLabel, chip], ['mail', d.mailListTitle, chip], ['chats', d.chatListTitle, chip],
        ['usage', d.usageTitle, 8 + 44], ['labels', d.labelsTitle, 0], ['networks', d.networksTitle, 0]]) {
        const width = w(title, 17.5) + (extra ? 8 + extra : 0) + 8 + 20;
        rows.push(`${viewport} ${lang.padEnd(8)} ${name.padEnd(9)} ${width.toFixed(1).padStart(6)} of ${inner}`);
        assert.ok(width <= inner, `${lang} ${name} title at ${viewport} px: ${width.toFixed(1)} of ${inner}`);
      }
      // Recent chats: the engine name and the chevron leave room for the title.
      const fixed = w('OpenRouter', 14.5) + 20 + 8 + 8;
      assert.ok(inner - fixed >= 120, `${lang} recent chat title at ${viewport} px: ${(inner - fixed).toFixed(1)} px left`);
      // A list row's fixed part: two 2ch columns of the value font at --s2, two 4 px gaps, 8 px right padding.
      assert.ok(inner - (2 * 2 * 0.6 * 14.5 + 2 * 4 + 8) >= 240, 'room for the title');
    }
  }
  console.log(rows.filter(r => r.startsWith('360')).join('\n'));
});

// Settings > AI Chat (worker page-limits, 2026-12-08; Eugene: 'the lines between the diff llms in the settings menu
// are not obvious enough'): each engine is an inset card with a control-strength outline, spacing between blocks and an
// accent edge while open. The card sits darker than the settings card in both themes, and its outline clears 3:1.
test('Settings AI Chat: each engine is a separate card, visible in both themes', () => {
  const rule = css.match(/#ai-settings \.ai-provider \{([^}]*)\}/)?.[1] ?? '';
  assert.match(rule, /border: 1px solid var\(--ctl-line\)/);
  assert.match(rule, /background: var\(--bg\)/);
  assert.match(rule, /margin-top: 12px/);
  assert.match(css, /#ai-settings \.ai-provider:has\(\.prov-h\[aria-expanded="true"\]\) \{[^}]*border-left: 4px solid var\(--accent\)/);
  assert.doesNotMatch(css, /\.ai-provider \+ \.ai-provider \{ border-top: 1px solid var\(--line\)/, 'the old faint divider is gone');
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [name, theme] of [['dark', dark], ['light', light]]) {
    assert.ok(ratio(theme['--ctl-line'], theme['--surface']) >= 3, `${name}: outline against the settings card`);
    assert.ok(ratio(theme['--bg'], theme['--surface']) > 1.03, `${name}: the engine card differs from the settings card`);
    assert.ok(ratio(theme['--ctl-line'], theme['--bg']) >= 3, `${name}: outline against the engine card`);
  }
});

// The phone's preview as the ring (Eugene, 2026-12-10; Settings preview too, 2026-12-13; app/src/preview-gestures.ts):
// both preview canvases take every touch (no page scroll, zoom, selection or long-press menu on them), so tap,
// double-tap, hold and swipes reach the glasses. Everywhere else the page scrolls as before: only the preview canvases
// and the black cover take touches, and the feedback layers take none. The hint under the module preview: two lines at
// most at 360 and 412 px in all nine languages (--s1 12 px; the lens padding 8 px and the hint's 4 px indent inside the
// page's 12 px sides). Widths at HD Mono advances.
test('the previews take the touches on their canvases only, and the control hint fits two lines at 360 and 412 px in all nine languages', () => {
  assert.match(css, /#glasses-canvas, #glasses-settings-canvas \{ touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;/);
  assert.match(css, /\.lens-touch \{[^}]*pointer-events: none;/, 'the feedback layer takes no touch');
  const takers = [...css.matchAll(/([^{}]+)\{[^}]*touch-action: none/g)].map(m => m[1].trim().split('\n').pop().trim());
  assert.deepEqual(takers, ['.black-cover', '#glasses-canvas, #glasses-settings-canvas']);
  // The swipe arrow is each canvas's next element (glasses-strip.ts); the touch layer comes after it.
  assert.match(body, /<canvas id="glasses-canvas"[^>]*><\/canvas><span class="lens-swipe-cue" aria-hidden="true"><\/span><span class="lens-touch" id="glasses-touch" aria-hidden="true"><\/span><\/div>/);
  assert.match(body, /<canvas id="glasses-settings-canvas"[^>]*><\/canvas>\s*<span class="lens-swipe-cue" aria-hidden="true"><\/span>\s*<span class="lens-touch" id="glasses-settings-touch" aria-hidden="true"><\/span>\s*<\/div>/);
  assert.match(body, /data-i18n="glassesControlHint">Tap, double-tap, hold or swipe here to control your glasses</);
  assert.match(css, /\.lens-swipe-hint \{ margin: 6px 0 0 4px; color: var\(--muted\); font-size: var\(--s1\); \}/);
  const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
  const chars = hdMonoChars();
  const width = text => monoWidth(text, 12, chars, roboto);
  // Greedy wrap: at spaces; Chinese and Japanese also between characters.
  const lines = (text, inner) => {
    const words = text.split(/(?<=\s)|(?=[　-鿿＀-￯])|(?<=[　-鿿＀-￯])/u);
    let count = 1, line = '';
    for (const word of words) {
      if (width(word.trimEnd()) > inner) return Infinity;
      if (line && width((line + word).trimEnd()) > inner) { count++; line = word.trimStart(); } else line += word;
    }
    return count;
  };
  const rows = [];
  for (const viewport of [360, 412]) {
    const inner = viewport - 2 * 12 - 2 * 8 - 4;
    for (const lang of i18n.LANGS) {
      const text = i18n.dictionaryFor(lang).glassesControlHint;
      assert.ok(text && text !== i18n.dictionaryFor('en').glassesControlHint || lang === 'en', `${lang} translated`);
      const n = lines(text, inner);
      rows.push(`${viewport} ${lang.padEnd(8)} ${n} ${Math.round(width(text))} px`);
      assert.ok(n <= 2, `${lang} at ${viewport} px: ${n} lines`);
    }
  }
  console.log(rows.filter(r => r.startsWith('360')).join('\n'));
});
