// HUD Desk Design System (docs/design-system.md; app/src/design/tokens.mjs). Synthetic: the token module, the CSS
// files as text and the colour maths of scripts/design-options.mjs. Checks that
//   1. the generated token regions in app/index.html and app/src/markets-entry.css match the module (npm run tokens);
//   2. every candidate palette meets the contrast and colour-blind limits of scripts/design-check.mjs, both themes;
//   3. one mapping: every chart role of a candidate palette points at a base token, none holds a colour of its own;
//   4. no phone UI or chart file gains a colour literal of its own (the allow-list says why for each exception).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
      assert.match(name, /^--cv-/);
      assert.doesNotMatch(value, /#[0-9a-f]{3,8}|rgba?\(/i, `${name} holds a colour`);
      assert.match(value, /var\(--(series-[1-6]|accent|text|ok|bad|neutral|ok-text|bad-text|surface)\)/, name);
    }
    // Series order is shared: the main series is the actuals, the session line, the first segment and Buy.
    for (const role of ['--cv-s0', '--cv-actual', '--cv-est', '--cv-intraday']) assert.equal(roles[role], 'var(--series-1)', role);
    assert.match(roles['--cv-anr-buy'], /var\(--series-1\)/);
    assert.match(roles['--cv-anr-hold'], /var\(--neutral\)/);
    assert.match(roles['--cv-anr-sell'], /var\(--bad\)/);
    assert.ok(roles['--cv-anr-buy'].includes(`${tokens.BAND_STRENGTH[theme]}%`), 'bands use the theme strength');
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
const GUARDED = [
  'app/index.html', 'app/markets.html', 'app/src/markets-entry.css', 'app/src/theme.ts',
  ...['phone.ts', 'phone-company.ts', 'phone-markets.ts', 'phone-header.ts', 'markets-company.ts', 'markets-chart-axes.ts',
    'markets-entry.ts', 'markets.ts'].map(name => `app/src/${name}`),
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
