// HUD Desk Design System (docs/design-system.md; app/src/design/tokens.mjs). Synthetic: the token module, the CSS
// files as text and the colour maths of scripts/design-options.mjs. Checks that
//   1. the generated token regions in app/index.html and app/src/markets-entry.css match the module (npm run tokens);
//   2. every candidate palette meets the contrast and colour-blind limits of scripts/design-check.mjs, both themes;
//   3. one mapping: every chart role of a candidate palette points at a base token, none holds a colour of its own;
//   4. no phone UI or chart file gains a colour literal of its own (the allow-list says why for each exception).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as tokens from '../app/src/design/tokens.mjs';
import { outdated } from '../scripts/build-tokens.mjs';
import { failures, measure } from '../scripts/design-check.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the generated token regions match app/src/design/tokens.mjs', () => {
  assert.deepEqual(outdated(), [], 'run npm run tokens');
  for (const file of ['app/index.html', 'app/src/markets-entry.css']) {
    const text = read(file);
    assert.ok(text.includes(tokens.REGION_START) && text.includes(tokens.REGION_END), `${file} has a token region`);
  }
});

test('every palette defines every base token as lower-case #rrggbb, in both themes', () => {
  for (const [id, palette] of Object.entries(tokens.PALETTES)) {
    for (const theme of ['dark', 'light']) {
      assert.deepEqual(Object.keys(palette[theme]).sort(), [...tokens.BASE_TOKENS].sort(), `${id}/${theme} token set`);
      for (const token of tokens.BASE_TOKENS) assert.doesNotThrow(() => tokens.hexToRgb(palette[theme][token]), `${id}/${theme}/${token}`);
    }
  }
  assert.ok(tokens.PALETTES[tokens.ACTIVE_PALETTE], 'the active palette exists');
  for (const value of Object.values(tokens.FIXED)) assert.doesNotThrow(() => tokens.hexToRgb(value));
  assert.throws(() => tokens.hexToRgb('#FFF'), /not a lower-case/);
  assert.throws(() => tokens.rgba('#000000', 2), /alpha/);
});

test('candidate palettes meet the contrast and colour-blind limits in both themes', () => {
  for (const [id, palette] of Object.entries(tokens.PALETTES)) {
    if (palette.legacy) continue;
    assert.deepEqual(failures(id), [], id);
  }
  // The legacy palette is the reason for the system: its rating bands are three greys under 7 dE apart.
  const legacy = measure('current', 'dark');
  assert.ok(legacy.distances.find(d => d.name === 'hold/sell').dE < 7);
});

test('one mapping: a candidate palette\'s chart roles are references to base tokens, never colours', () => {
  for (const theme of ['dark', 'light']) {
    const roles = tokens.roleMap(theme);
    for (const [name, value] of Object.entries(roles)) {
      if (!name.startsWith('--cv-')) continue; // --band, --sp-*: the strengths and inks the analyst styles read
      assert.doesNotMatch(value, /#[0-9a-f]{3,8}|rgba?\(/i, `${name} holds a colour`);
      assert.match(value, /var\(--(series-[1-6]|accent|text|ok|bad|neutral|ok-text|bad-text|surface)\)/, name);
    }
    // Series order is shared: series 1 is the actuals, the session line and the first segment; Buy is series 2.
    for (const role of ['--cv-s0', '--cv-actual', '--cv-est', '--cv-intraday']) assert.equal(roles[role], 'var(--series-1)', role);
    assert.equal(roles['--band'], `${tokens.BAND_STRENGTH[theme]}%`, 'bands use the theme strength');
  }
  // Every candidate emits the same declaration names (only values differ), so a switch cannot drop a role.
  const names = id => ['dark', 'light'].map(theme => tokens.themeDeclarations(theme, id).map(line => line.split(':')[0]).join(' '));
  for (const id of ['neon-rain', 'phosphor-mint']) assert.deepEqual(names(id), names('terminal-amber'), id);
});

// ---- The guard: no colour of its own in phone UI and chart code ----
// A colour literal: a hex colour, rgb()/rgba()/hsl()/hsla()/oklch(), outside a token region. Hex is matched only
// where a value starts (after a space, colon, comma or bracket), not followed by a name character, a brace or a selector
// combinator, so CSS ids
// such as #ai-settings never match.
const LITERAL = /(?<=[\s:(,'"`])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])(?!\s*\{)(?!\s+[.#\[>+~])|\b(?:rgba?|hsla?|oklch)\(/gi;
function stripRegions(text) {
  let out = text;
  for (;;) {
    const start = out.indexOf(tokens.REGION_START);
    if (start < 0) return out;
    const end = out.indexOf(tokens.REGION_END, start);
    out = out.slice(0, start) + out.slice(end + tokens.REGION_END.length);
  }
}
// Exceptions, each with its reason. key: file; value: literal texts allowed there.
const ALLOW = {
  // The chevron is a mask: 'black' only marks the shape, the element's colour fills it (named, so the regex skips it).
  'app/index.html': [],
  // Comments that name a colour as history are written without the literal; nothing allowed here.
  'app/src/markets-entry.css': [],
};
// Every phone page and Markets source file (the charts live in phone-company.ts and the Markets modules), found by name
// so a new one is guarded from its first commit.
const GUARDED = [
  'app/index.html', 'app/markets.html', 'app/src/markets-entry.css', 'app/src/theme.ts', 'app/src/phone.ts',
  // The Markets PDF and image shares (one integrated system): the bridge's share layout and the shared stylesheet.
  'bridge/analysis-layout.mjs', 'app/src/design/share-css.mjs',
  ...readdirSync(new URL('../app/src/', import.meta.url)).filter(name => /^(phone|markets)-.*\.ts$/.test(name)).map(name => `app/src/${name}`),
];

test('no phone UI or chart file holds a colour literal outside the token regions', () => {
  // The pattern itself: catches what it must, skips ids and words.
  const hits = text => [...text.matchAll(LITERAL)].map(m => m[0]);
  assert.deepEqual(hits('a { color: #fff; border: 1px solid #2a2a2a; background: rgba(0, 0, 0, .5); }'), ['#fff', '#2a2a2a', 'rgba(']);
  assert.deepEqual(hits("x.fillStyle = '#15171a'; y = hsl(0 0% 0%);"), ['#15171a', 'hsl(']);
  assert.deepEqual(hits('#ai-settings .row, #bad-text { color: var(--bad); } #add { }'), []);
  assert.deepEqual(stripRegions(`a ${tokens.REGION_START} --x: #000000; ${tokens.REGION_END} b`), 'a  b');
  const found = [];
  for (const file of GUARDED) {
    let text;
    try { text = read(file); } catch { continue; } // a file a later change removes is simply not checked
    const body = stripRegions(text);
    const allowed = ALLOW[file] ?? [];
    for (const match of body.matchAll(LITERAL)) {
      if (allowed.includes(match[0])) continue;
      const line = body.slice(0, match.index).split('\n').length;
      found.push(`${file} (after token regions removed) line ${line}: ${match[0]}`);
    }
  }
  assert.deepEqual(found, [], 'use a token (app/src/design/tokens.mjs) instead of a colour literal');
});

test('the glasses picture paints only the fixed G2 and scene colours', () => {
  // app/src/glasses-shot.ts draws on a canvas (no CSS), so it states its colours; each must be a FIXED token value,
  // or that colour at an opacity (rgba of a FIXED colour).
  const text = read('app/src/glasses-shot.ts');
  const fixed = new Set(Object.values(tokens.FIXED));
  const fixedRgb = new Set(Object.values(tokens.FIXED).map(hex => tokens.hexToRgb(hex).join(', ')));
  for (const [hex] of text.matchAll(/#[0-9a-f]{6}\b/gi)) assert.ok(fixed.has(hex.toLowerCase()), `glasses-shot.ts ${hex}`);
  for (const [, rgb] of text.matchAll(/rgba\((\d+, \d+, \d+), /g)) assert.ok(fixedRgb.has(rgb), `glasses-shot.ts rgba(${rgb})`);
});

test('every chart rule takes its colours from tokens: fills, strokes and backgrounds are var() references', () => {
  const html = read('app/index.html');
  const css = stripRegions(html.slice(html.indexOf('<style>'), html.indexOf('</style>')));
  const rules = [...css.matchAll(/([^{}]*\.cv[-\w]*[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length > 40, 'the company-view rules were found');
  const bad = [];
  for (const [, selector, body] of rules) {
    for (const [, prop, value] of body.matchAll(/(fill|stroke|background|color|border(?:-(?:top|right|bottom|left|color))?):\s*([^;]+);/g)) {
      if (/^(none|transparent|inherit|currentColor|0)$/.test(value.trim()) || /^\d+(\.\d+)?px solid var\(/.test(value.trim())) continue;
      if (!/var\(--/.test(value)) bad.push(`${selector.trim()} { ${prop}: ${value} }`);
    }
  }
  assert.deepEqual(bad, [], 'chart colours must be tokens');
  // The renderer draws classes only: no colour attribute or inline style in phone-company.ts.
  const source = read('app/src/phone-company.ts');
  assert.doesNotMatch(source, /['"](fill|stroke|stop-color|color)['"]\s*:/, 'no fill/stroke attributes in the renderer');
});

test('the phone\'s glasses previews paint only the fixed G2 green', () => {
  // app/src/glasses-mirror.ts draws the lens strip on a canvas: green light at the glasses' levels, nothing else.
  const text = read('app/src/glasses-mirror.ts');
  const green = tokens.hexToRgb(tokens.FIXED.g2Green).join(', ');
  const found = [...text.matchAll(/rgba\((\d+, \d+, \d+), /g)].map(m => m[1]);
  assert.ok(found.length > 0);
  for (const rgb of found) assert.equal(rgb, green, `glasses-mirror.ts rgba(${rgb})`);
  assert.doesNotMatch(text, /#[0-9a-f]{6}\b/i);
});

test('the analyst chart colours are a system choice: grey (1.0.406), series (the one mapping), bloomberg', () => {
  const series = tokens.ANR_STYLES.series, grey = tokens.ANR_STYLES.grey, bbg = tokens.ANR_STYLES.bloomberg;
  assert.match(series['--cv-anr-buy'], /var\(--series-2\) var\(--band\)/);
  assert.match(series['--cv-anr-hold'], /var\(--neutral\)/);
  assert.match(series['--cv-anr-sell'], /var\(--bad\)/);
  assert.equal(series['--cv-anr-tgt'], 'var(--accent)');
  assert.match(grey['--cv-anr-buy'], /var\(--text\) 20%/);
  // Bloomberg's look (Eugene's screenshot, 2026-12-18): green / khaki / red bars, white target, yellow price.
  assert.equal(bbg['--cv-anr-buy'], 'var(--fixed-bbg-buy)');
  assert.equal(bbg['--cv-anr-tgt'], 'var(--fixed-bbg-target)');
  assert.equal(bbg['--cv-anr-px'], 'var(--fixed-bbg-price)');
  for (const style of Object.values(tokens.ANR_STYLES)) for (const value of Object.values(style)) assert.doesNotMatch(value, /#[0-9a-f]{3,8}/i);
  // The shipped system keeps 1.0.406's greys; the chosen style is what systemDeclarations writes.
  assert.equal(tokens.SYSTEM.chart.anr, 'grey');
  const decl = anr => tokens.systemDeclarations({ ...tokens.SYSTEM, chart: { ...tokens.SYSTEM.chart, anr } }).join(' ');
  assert.ok(decl('bloomberg').includes('--cv-anr-buy: var(--fixed-bbg-buy);'));
  assert.ok(decl('grey').includes('--cv-anr-buy: color-mix(in srgb, var(--text) 20%, var(--surface));'));
  // An older export without the token is completed with the shipped value, then valid.
  const old = JSON.parse(JSON.stringify(tokens.SYSTEM));
  delete old.chart.anr;
  assert.notDeepEqual(tokens.validateSystem(old), []);
  assert.deepEqual(tokens.validateSystem(tokens.normalizeSystem(old)), []);
});

test('shares are one system with the app: the PDF / image page uses the tokens, fonts and chart rules of the phone', async () => {
  const { analysisHtml } = await import('../bridge/analysis-layout.mjs');
  const { shareCss, chartRulesFrom } = await import('../app/src/design/share-css.mjs');
  const html = analysisHtml({ title: 'Fixture Co', subtitle: '1.00 USD', source: 'Source fixture', content: '<div></div>' });
  // Every token of the active palette in the share theme (light by default) and of the system, in one :root block.
  const light = tokens.PALETTES[tokens.ACTIVE_PALETTE].light;
  assert.equal(tokens.SYSTEM.share.theme, 'light');
  assert.ok(html.includes(`--surface: ${light.surface};`) && html.includes(`--text: ${light.text};`), 'the light theme of the palette');
  assert.ok(html.includes('--cv-s0: var(--series-1);') && html.includes('--cv-anr-buy:'), 'the chart roles');
  assert.ok(html.includes(`--s2: ${tokens.SYSTEM.type.s2}px;`) && html.includes('--font-body: "HD Mono"'), 'the type tokens');
  assert.match(html, /@font-face \{ font-family: "HD Mono"; src: url\("data:font\/woff2;base64,/, 'the UI font is embedded');
  assert.match(html, /font-src data:/, 'and allowed by the page policy');
  assert.match(html, /\.cv-bar \{ fill: var\(--cv-actual\); \}/, "the phone's own chart rules");
  assert.match(html, /data-theme="light"/);
  // No colour of its own: the share stylesheet only says var().
  const css = shareCss({ declarations: ['--x: 0;'], theme: 'light', chartRules: '' });
  assert.doesNotMatch(css.replace('--x: 0;', ''), /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.doesNotMatch(css, /Arial|Consolas/, 'fonts come from the tokens');
  assert.throws(() => shareCss({ declarations: [], theme: 'light', chartRules: '' }), /no token declarations/);
  // A dark share: the dark tokens win, no light override.
  const dark = tokens.shareDeclarations(tokens.PALETTES['terminal-amber'], { ...tokens.SYSTEM, share: { theme: 'dark' } }).join(' ');
  assert.ok(dark.includes(`--surface: ${tokens.PALETTES['terminal-amber'].dark.surface};`));
  assert.ok(!dark.includes(`--surface: ${tokens.PALETTES['terminal-amber'].light.surface};`));
  assert.ok(chartRulesFrom('.cv-bar { fill: var(--cv-actual); } .other { color: red; }').includes('.cv-bar'));
  assert.ok(!chartRulesFrom('.other { color: red; }').includes('red'));
});
