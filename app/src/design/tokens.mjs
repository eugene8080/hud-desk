// HUD Desk Design System: the colour tokens (docs/design-system.md). The ONE place a phone colour is defined.
//
// Eugene, 2026-12-18: "the point of the design system is to unify the design ... there should be a unified set of
// colors; right now you have different colors for the stack columns and the analyst ANR page. more broadly the design
// system should cover the entire app". So a palette here is only a set of BASE tokens (ground, text, accent, the
// semantic states, one categorical series ramp). Every chart role is derived from those by ONE mapping (ROLE_MAP below),
// the same for every palette: no chart picks its own colours.
//
// The switch: ACTIVE_PALETTE. 'current' is the app as it shipped in 1.0.406, kept with its old chart mapping
// (LEGACY_ROLES) until Eugene picks a candidate; the candidates ('terminal-amber', 'neon-rain', 'phosphor-mint') use the
// unified mapping. The previews (scripts/design-preview.mjs) apply a candidate to the real page without switching.
//
// How it flows: `npm run tokens` (scripts/build-tokens.mjs) writes the active palette's declarations into the marked
// regions of app/index.html (dark in :root, light in html[data-theme="light"]) and app/src/markets-entry.css. CSS
// says only var(--name). tests/design-tokens.test.mjs checks the regions, contrast, colour-blind distance, and that no
// phone UI or chart file gains a colour literal of its own.

/** @typedef {'dark' | 'light'} Theme */

// Base tokens every palette defines, per theme. Names say what a colour is FOR.
export const BASE_TOKENS = [
  'ground', 'surface', 'surface2', 'rule', 'ruleStrong', 'text', 'muted', 'accent', 'accentInk',
  'positive', 'positiveText', 'negative', 'negativeText', 'neutral', 'warn', 'warnText',
  'series1', 'series2', 'series3', 'series4', 'series5', 'series6',
];

export const PALETTES = {
  // 1.0.406 as shipped (Eugene's D Lens export, 2026-12-01, and the Markets view of 2026-12-10). neutral is new: the
  // grey the unified mapping would use for Hold; series are the old segment hues.
  current: {
    name: 'Current (1.0.406)', legacy: true,
    dark: {
      ground: '#000000', surface: '#161616', surface2: '#262626', rule: '#2a2a2a', ruleStrong: '#7a7a7a',
      text: '#f2f2f2', muted: '#a8a8a8', accent: '#5fd38d', accentInk: '#000000',
      positive: '#38d26f', positiveText: '#38d26f', negative: '#ff5f56', negativeText: '#ff5f56', neutral: '#8a8a8a',
      warn: '#ffb000', warnText: '#ffb000',
      series1: '#3987e5', series2: '#199e70', series3: '#9085e9', series4: '#d55181', series5: '#c98500', series6: '#7a7a7a',
    },
    light: {
      ground: '#f2f2f0', surface: '#ffffff', surface2: '#ebebea', rule: '#e2e2e0', ruleStrong: '#8a8a88',
      text: '#121212', muted: '#5b5b59', accent: '#0d6b3b', accentInk: '#ffffff',
      positive: '#129a4a', positiveText: '#129a4a', negative: '#ff5f56', negativeText: '#b3261e', neutral: '#8a8a88',
      warn: '#ffb000', warnText: '#8a5300',
      series1: '#2a78d6', series2: '#1baf7a', series3: '#6250d6', series4: '#e87ba4', series5: '#eda100', series6: '#8a8a88',
    },
  },
  // Closest to the Bloomberg Terminal: black ground, amber accent, its blue first in the series, cyan-green gains.
  'terminal-amber': {
    name: 'Terminal Amber',
    dark: {
      ground: '#000000', surface: '#0e0d0c', surface2: '#1d1b18', rule: '#2e2a25', ruleStrong: '#76706a',
      text: '#f5efe6', muted: '#aba092', accent: '#ffa028', accentInk: '#000000',
      positive: '#4af6c3', positiveText: '#4af6c3', negative: '#da1d19', negativeText: '#ff4a3d', neutral: '#eddfcc',
      warn: '#ffd84a', warnText: '#ffd84a',
      series1: '#ffa028', series2: '#4d94ff', series3: '#4af6c3', series4: '#ff6fb1', series5: '#b38cff', series6: '#8c8a86',
    },
    light: {
      ground: '#f3f1ed', surface: '#ffffff', surface2: '#ebe8e3', rule: '#e0dcd5', ruleStrong: '#8a847b',
      text: '#141210', muted: '#5c574f', accent: '#8f4e00', accentInk: '#ffffff',
      positive: '#0f9a72', positiveText: '#0b7356', negative: '#e93229', negativeText: '#c4161c', neutral: '#c9bca9',
      warn: '#ffc21a', warnText: '#8a5300',
      series1: '#8f4e00', series2: '#2a6fdb', series3: '#c93a83', series4: '#7a5ae0', series5: '#a87400', series6: '#5a52e0',
    },
  },
  // Blade Runner 1982 at night: cyan and magenta neon on blue-black, amber kept for warnings.
  'neon-rain': {
    name: 'Neon Rain',
    dark: {
      ground: '#04060c', surface: '#0b1020', surface2: '#151b31', rule: '#222a46', ruleStrong: '#5e6a92',
      text: '#e8f4ff', muted: '#93a3c4', accent: '#2ee6ff', accentInk: '#000000',
      positive: '#3cf0a8', positiveText: '#3cf0a8', negative: '#fb3a87', negativeText: '#ff3e8a', neutral: '#282d3d',
      warn: '#ffb000', warnText: '#ffb000',
      series1: '#2ee6ff', series2: '#8b86ff', series3: '#ffb000', series4: '#ff4fae', series5: '#3cf0a8', series6: '#8790a8',
    },
    light: {
      ground: '#eef1f7', surface: '#ffffff', surface2: '#e4e8f1', rule: '#d8deea', ruleStrong: '#7d86a0',
      text: '#0c1222', muted: '#4f5a75', accent: '#006d85', accentInk: '#ffffff',
      positive: '#0c9a68', positiveText: '#0a7350', negative: '#fe4330', negativeText: '#c2261a', neutral: '#d0d4de',
      warn: '#ffb000', warnText: '#8a5300',
      series1: '#006d85', series2: '#6b8cff', series3: '#a87400', series4: '#8a8f9c', series5: '#9c3fb8', series6: '#0f8f63',
    },
  },
  // HUD Desk's mint phosphor kept as the accent (the G2 display is green), Bloomberg's blue first in the series.
  'phosphor-mint': {
    name: 'Phosphor Mint',
    dark: {
      ground: '#000000', surface: '#0c100d', surface2: '#18201a', rule: '#26312a', ruleStrong: '#687a6e',
      text: '#eef6f0', muted: '#a1b3a7', accent: '#5fd38d', accentInk: '#000000',
      positive: '#5fd38d', positiveText: '#5fd38d', negative: '#c80840', negativeText: '#ff6b5e', neutral: '#dfece2',
      warn: '#ffb000', warnText: '#ffb000',
      series1: '#5fd38d', series2: '#4d94ff', series3: '#e3c14a', series4: '#ff6fb1', series5: '#a68cff', series6: '#86908a',
    },
    light: {
      ground: '#f2f2f0', surface: '#ffffff', surface2: '#ebebea', rule: '#e2e2e0', ruleStrong: '#8a8a88',
      text: '#121212', muted: '#5b5b59', accent: '#0d6b3b', accentInk: '#ffffff',
      positive: '#0f8a66', positiveText: '#0b7356', negative: '#e92d54', negativeText: '#c4161c', neutral: '#aeaeac',
      warn: '#ffb000', warnText: '#8a5300',
      series1: '#0d6b3b', series2: '#7a5ae0', series3: '#c93a83', series4: '#2a6fdb', series5: '#7d7a75', series6: '#5a52e0',
    },
  },
};

/** The switch. Change it, run `npm run tokens`, and the whole app follows. */
export const ACTIVE_PALETTE = 'current';

/**
 * How strongly a colour tints the surface when it fills an area (rating bands, the spread), per theme. Light needs
 * more: pastel bands on white lose their colour-blind separation below 50 % (scripts/design-check.mjs).
 */
export const BAND_STRENGTH = { dark: 40, light: 50 };

// The ONE chart mapping (every palette except the legacy one): each chart role is a base token, by reference.
// Order matters: series 1 is the theme's accent hue and the main series (actual bars, the session line, the first
// segment): Eugene, 2026-12-18, "the bar charts and stacked bar charts are not colored to the theme colors yet".
// Ratings: Buy = series 2, Hold = neutral, Sell = negative, each as a band. Not series 1: the accent target line would
// vanish on an accent band, and amber against red bands collapses on light (measured 3.2 dE). Not the gain green either:
// green against red bands collapse for red-green colour blindness (measured under 4 dE).
export const roleMap = theme => ({
  '--cv-s0': 'var(--series-1)', '--cv-s1': 'var(--series-2)', '--cv-s2': 'var(--series-3)',
  '--cv-s3': 'var(--series-4)', '--cv-s4': 'var(--series-5)', '--cv-s5': 'var(--series-6)',
  '--cv-actual': 'var(--series-1)', '--cv-est': 'var(--series-1)', '--cv-intraday': 'var(--series-1)',
  '--cv-beat': 'var(--ok-text)', '--cv-miss': 'var(--bad-text)',
  // What the analyst chart's bands and spread are drawn from (the colours come from SYSTEM.chart.anr, ANR_STYLES).
  '--band': `${BAND_STRENGTH[theme]}%`, '--sp-pos-ink': 'var(--ok)', '--sp-neg-ink': 'var(--bad)', '--sp-alpha': 'var(--band)',
});

// 1.0.406's chart mapping, kept for the 'current' palette so the app looks the same until a candidate is chosen.
// Its inconsistencies are listed in docs/design-system.md 'Inconsistencies found'.
export const LEGACY_ROLES = {
  dark: {
    '--cv-s0': 'var(--series-1)', '--cv-s1': 'var(--series-2)', '--cv-s2': 'var(--series-3)',
    '--cv-s3': 'var(--series-4)', '--cv-s4': 'var(--series-5)', '--cv-s5': 'var(--series-6)',
    '--cv-actual': 'var(--accent)', '--cv-est': 'var(--accent)', '--cv-intraday': 'var(--accent)',
    '--cv-beat': 'var(--accent)', '--cv-miss': 'var(--bad-text)',
    '--band': '40%', '--sp-pos-ink': 'var(--ok)', '--sp-neg-ink': 'var(--bad)', '--sp-alpha': '35%',
  },
  light: { '--band': '50%', '--sp-pos-ink': 'var(--accent)', '--sp-neg-ink': 'var(--bad-text)', '--sp-alpha': '25%' },
};

/**
 * The analyst (ANR) chart's colours: a system choice (SYSTEM.chart.anr), the same for every palette.
 *   grey       1.0.406: three greys from the text colour, white target, grey price.
 *   series     the one mapping: Buy = series 2, Hold = neutral, Sell = negative as bands; accent target; text price.
 *   bloomberg  Eugene, 2026-12-18 (a screenshot of Bloomberg's ANR): "For the analyst Chart, lets follow bloomberg
 *              colors ... right now yours is all greyed out". Solid green Buy, khaki Hold, red Sell bars, white target,
 *              yellow price, green spread (FIXED bbg* colours: Bloomberg's look, not the theme's).
 * The spread uses the palette's --sp-pos-ink / --sp-neg-ink at --sp-alpha, except under bloomberg.
 */
export const ANR_STYLES = {
  grey: {
    '--cv-anr-buy': 'color-mix(in srgb, var(--text) 20%, var(--surface))',
    '--cv-anr-hold': 'color-mix(in srgb, var(--text) 13.3%, var(--surface))',
    '--cv-anr-sell': 'color-mix(in srgb, var(--text) 6.7%, var(--surface))',
    '--cv-anr-tgt': 'var(--text)', '--cv-anr-px': 'color-mix(in srgb, var(--text) 53.3%, var(--surface))',
    '--cv-anr-sp-pos': 'color-mix(in srgb, var(--sp-pos-ink) var(--sp-alpha), transparent)',
    '--cv-anr-sp-neg': 'color-mix(in srgb, var(--sp-neg-ink) var(--sp-alpha), transparent)',
  },
  series: {
    '--cv-anr-buy': 'color-mix(in srgb, var(--series-2) var(--band), var(--surface))',
    '--cv-anr-hold': 'color-mix(in srgb, var(--neutral) var(--band), var(--surface))',
    '--cv-anr-sell': 'color-mix(in srgb, var(--bad) var(--band), var(--surface))',
    '--cv-anr-tgt': 'var(--accent)', '--cv-anr-px': 'var(--text)',
    '--cv-anr-sp-pos': 'color-mix(in srgb, var(--sp-pos-ink) var(--sp-alpha), transparent)',
    '--cv-anr-sp-neg': 'color-mix(in srgb, var(--sp-neg-ink) var(--sp-alpha), transparent)',
  },
  bloomberg: {
    '--cv-anr-buy': 'var(--fixed-bbg-buy)', '--cv-anr-hold': 'var(--fixed-bbg-hold)', '--cv-anr-sell': 'var(--fixed-bbg-sell)',
    '--cv-anr-tgt': 'var(--fixed-bbg-target)', '--cv-anr-px': 'var(--fixed-bbg-price)',
    '--cv-anr-sp-pos': 'color-mix(in srgb, var(--fixed-bbg-spread) 85%, transparent)',
    '--cv-anr-sp-neg': 'color-mix(in srgb, var(--fixed-bbg-sell) 85%, transparent)',
  },
};

/**
 * Fixed colours that do not follow the palette or the theme: things that ARE black or green whatever the page looks
 * like. g2: the glasses' display; the lens chips show values as the glasses do. scene: the stand-in photo behind the
 * lens preview. blackout: the Black screen. shade / light: black and white used only at a stated opacity.
 */
export const FIXED = {
  g2Black: '#000000', g2Green: '#00ff00', g2GreenDim: '#2f5f2f', g2Mint: '#5fd38d',
  chipLightBg: '#e6f3ea', chipLightInk: '#0b5a2b', chipLightLine: '#c6e2cf',
  blackout: '#000000', blackoutHint: '#7a7a7a',
  sceneGround: '#15171a', sceneHigh: '#2b3036', sceneLow: '#111316', sceneInk: '#ffffff',
  recording: '#bd272c', recordingInk: '#ffffff',
  // Bloomberg's analyst (ANR) chart, taken from Eugene's screenshot of it (2026-12-18): used by ANR_STYLES.bloomberg.
  bbgBuy: '#22a022', bbgHold: '#bfb07a', bbgSell: '#c0182c', bbgTarget: '#ffffff', bbgPrice: '#f5e100', bbgSpread: '#2a9d2a',
  // The HUD Desk mark's words on a shared glasses picture (app/src/glasses-shot.ts, a canvas: no CSS).
  markInk: '#f2f2f2',
  shade: '#000000', light: '#ffffff',
};

/** Custom properties of the base tokens. Existing page names are kept where the page had one. */
export const CSS_VARS = {
  ground: ['--bg'], surface: ['--surface'], surface2: ['--surface-2'], rule: ['--line'], ruleStrong: ['--ctl-line'],
  text: ['--text'], muted: ['--muted'], accent: ['--accent', '--accent-2'], accentInk: ['--accent-ink'],
  positive: ['--ok'], positiveText: ['--ok-text'], negative: ['--bad'], negativeText: ['--bad-text'], neutral: ['--neutral'],
  warn: ['--warn'], warnText: ['--warn-text'],
  series1: ['--series-1'], series2: ['--series-2'], series3: ['--series-3'], series4: ['--series-4'], series5: ['--series-5'], series6: ['--series-6'],
};
const fixedVar = token => `--fixed-${token.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
/** Custom property of a FIXED token: g2Green -> --fixed-g2-green. */
export const FIXED_VARS = Object.fromEntries(Object.keys(FIXED).map(token => [token, fixedVar(token)]));

const HEX = /^#[0-9a-f]{6}$/;
/** '#rrggbb' -> [r, g, b] in 0..255. Throws on anything else, so a typo fails at build or test time. */
export function hexToRgb(hex) {
  if (typeof hex !== 'string' || !HEX.test(hex)) throw new Error(`design tokens: not a lower-case #rrggbb colour: ${hex}`);
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** 'rgba(r, g, b, alpha)' for a token at an opacity (canvas code; CSS uses color-mix instead). */
export function rgba(hex, alpha) {
  if (!(Number.isFinite(alpha) && alpha >= 0 && alpha <= 1)) throw new Error(`design tokens: alpha out of range: ${alpha}`);
  return `rgba(${hexToRgb(hex).join(', ')}, ${alpha})`;
}
export function palette(id = ACTIVE_PALETTE) {
  const found = PALETTES[id];
  if (!found) throw new Error(`design tokens: unknown palette ${id}`);
  for (const theme of ['dark', 'light']) for (const token of BASE_TOKENS) hexToRgb(found[theme][token]);
  return found;
}

// SVG icons as data URIs (CSS cannot pass a custom property into url()), coloured from the tokens.
const svgUri = (viewBox, path, stroke, width) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}'%3E%3Cpath d='${path}' fill='none' stroke='${stroke.replace('#', '%23')}' stroke-width='${width}' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;

/**
 * The CSS declarations of one palette and theme, in a stable order ('--name: value;'). Dark carries everything
 * (it is :root); light carries only what differs by theme.
 */
export function themeDeclarations(theme, id = ACTIVE_PALETTE) {
  return paletteDeclarations(theme, palette(id));
}

/**
 * The same for a palette object that need not be one of PALETTES (the playground's edited colours):
 * { dark: {...base tokens}, light: {...}, legacy?: boolean }. Every base token is checked.
 */
export function paletteDeclarations(theme, pal) {
  if (theme !== 'dark' && theme !== 'light') throw new Error(`design tokens: unknown theme ${theme}`);
  for (const token of BASE_TOKENS) hexToRgb(pal?.[theme]?.[token]);
  const v = pal[theme];
  const out = [];
  for (const [token, names] of Object.entries(CSS_VARS)) for (const name of names) out.push(`${name}: ${v[token]};`);
  if (theme === 'dark') {
    out.push('--sel-bg: var(--accent);', '--sel-ink: var(--accent-ink);');
    out.push('--chip-g2-bg: var(--fixed-g2-black);', '--chip-g2-ink: var(--fixed-g2-green);', '--chip-g2-line: var(--fixed-g2-green-dim);');
    out.push('--key-warn: var(--bad);', '--key-warn-ink: var(--accent-ink);');
    for (const [token, value] of Object.entries(FIXED)) { hexToRgb(value); out.push(`${FIXED_VARS[token]}: ${value};`); }
  } else {
    out.push('--sel-bg: color-mix(in srgb, var(--accent) 13%, var(--surface));', '--sel-ink: var(--accent);');
    out.push('--chip-g2-bg: var(--fixed-chip-light-bg);', '--chip-g2-ink: var(--fixed-chip-light-ink);', '--chip-g2-line: var(--fixed-chip-light-line);');
    out.push(`--key-warn: ${pal.legacy ? '#c5221f' : 'var(--bad-text)'};`, '--key-warn-ink: var(--accent-ink);');
  }
  // Chart roles: the unified map, or for the legacy palette its 1.0.406 mapping (dark in :root, light overrides).
  const roles = pal.legacy ? LEGACY_ROLES[theme] : roleMap(theme);
  for (const [name, value] of Object.entries(roles)) out.push(`${name}: ${value};`);
  out.push(`--tick: ${svgUri('0 0 14 14', 'M2.5 7.5l3 3 6-7', v.accentInk, '2')};`);
  out.push(`--chev-down: ${svgUri('0 0 20 20', 'M4.5 7.5 10 13l5.5-5.5', v.muted, '2.25')};`);
  return out;
}

export const REGION_START = '/* design tokens: generated by `npm run tokens` from app/src/design/tokens.mjs; do not edit */';
export const REGION_END = '/* end design tokens */';

// ---- The system beyond colour (Eugene, 2026-12-18: "fonts also need selection for font type and sizes. buttons need
// selection. spacing between buttons. card styles, space between cards. this is a full design system build") ----

/**
 * Font candidates. Only HD Mono ships in the app today (app/src/fonts/hd-mono.woff2); the others are OFL fonts already
 * in this repo (design/style-lab/fonts, each with its licence file beside it) or the phone's own fonts (nothing to
 * bundle). Choosing a bundled candidate for the app means adding its @font-face and file; the playground embeds all.
 */
export const FONTS = {
  'hd-mono': { label: 'HD Mono', family: 'HD Mono', weight: '400 650', kind: 'mono', stack: '"HD Mono", "Roboto Mono", "Droid Sans Mono", ui-monospace, monospace',
    file: 'app/src/fonts/hd-mono.woff2', licence: 'SIL OFL 1.1 (IBM Plex Mono derivative; app/src/fonts/HD-MONO-OFL.txt)' },
  'plex-mono': { label: 'IBM Plex Mono', family: 'IBM Plex Mono', weight: '400', kind: 'mono', stack: '"IBM Plex Mono", ui-monospace, monospace',
    file: 'design/style-lab/fonts/outline/IBMPlexMono-Regular.ttf', licence: 'SIL OFL 1.1 (IBMPlexMono-Regular-OFL.txt)' },
  'roboto-mono': { label: 'Roboto Mono', family: 'Roboto Mono', weight: '100 900', kind: 'mono', stack: '"Roboto Mono", ui-monospace, monospace',
    file: 'design/style-lab/fonts/outline/RobotoMono-VariableFont_wght.ttf', licence: 'SIL OFL 1.1 (RobotoMono-VariableFont_wght-OFL.txt)' },
  'chivo-mono': { label: 'Chivo Mono', family: 'Chivo Mono', weight: '100 900', kind: 'mono', stack: '"Chivo Mono", ui-monospace, monospace',
    file: 'design/style-lab/fonts/outline/ChivoMono-VariableFont_wght.ttf', licence: 'SIL OFL 1.1 (ChivoMono-VariableFont_wght-OFL.txt)' },
  'departure-mono': { label: 'Departure Mono', family: 'Departure Mono', weight: '400', kind: 'mono', stack: '"Departure Mono", ui-monospace, monospace',
    file: 'design/style-lab/fonts/DepartureMono-Regular.woff2', licence: 'SIL OFL 1.1 (DEPARTURE-MONO-OFL.txt)' },
  'system-mono': { label: 'Phone monospace', kind: 'mono', stack: 'ui-monospace, "Roboto Mono", "Droid Sans Mono", "Cascadia Mono", Consolas, monospace',
    file: null, licence: "the phone's own font: nothing bundled" },
  'system-sans': { label: 'Phone sans (Roboto on Android)', kind: 'sans', stack: 'system-ui, Roboto, "Segoe UI", sans-serif',
    file: null, licence: "the phone's own font: nothing bundled" },
};

/**
 * What each system token may be: a number range (min, max, step; shift-step for Shift+arrows) or a list of choices.
 * The playground builds its controls from this, and an exported set is checked against it (validateSystem).
 */
export const SYSTEM_SCHEMA = {
  type: {
    uiFont: { choices: Object.keys(FONTS), label: 'UI font' },
    valueFont: { choices: Object.keys(FONTS), label: 'Numbers font' },
    s1: { min: 10, max: 16, step: 0.5, big: 2, unit: 'px', label: 'Small (notes, axes)' },
    s2: { min: 12, max: 20, step: 0.5, big: 2, unit: 'px', label: 'Body' },
    s3: { min: 14, max: 26, step: 0.5, big: 2, unit: 'px', label: 'Card title' },
    s4: { min: 16, max: 32, step: 0.5, big: 2, unit: 'px', label: 'Page title' },
    weightBody: { choices: [300, 400, 500], label: 'Body weight' },
    weightStrong: { choices: [500, 600, 700], label: 'Emphasis weight' },
    weightHead: { choices: [500, 600, 650, 700, 800], label: 'Heading weight' },
  },
  button: {
    style: { choices: ['filled', 'tonal', 'outline', 'ghost'], label: 'Primary style' },
    radius: { choices: [0, 4, 6, 8, 12, 16, 999], label: 'Radius (999 = pill)' },
    height: { min: 44, max: 60, step: 1, big: 4, unit: 'px', label: 'Height (44 = tap minimum)' },
    padX: { min: 8, max: 28, step: 1, big: 4, unit: 'px', label: 'Side padding' },
    gap: { min: 4, max: 24, step: 1, big: 4, unit: 'px', label: 'Gap between buttons' },
    weight: { choices: [400, 500, 600, 700], label: 'Label weight' },
  },
  card: {
    style: { choices: ['flat', 'hairline', 'raised'], label: 'Style' },
    radius: { min: 0, max: 24, step: 1, big: 4, unit: 'px', label: 'Radius' },
    padY: { min: 4, max: 24, step: 1, big: 4, unit: 'px', label: 'Padding top/bottom' },
    padX: { min: 4, max: 24, step: 1, big: 4, unit: 'px', label: 'Padding sides' },
    gap: { min: 0, max: 24, step: 1, big: 4, unit: 'px', label: 'Gap between cards' },
  },
  spacing: {
    side: { min: 4, max: 24, step: 1, big: 4, unit: 'px', label: 'Page side margin' },
    row: { min: 44, max: 64, step: 1, big: 4, unit: 'px', label: 'Row height (44 = compact)' },
    control: { min: 24, max: 44, step: 1, big: 4, unit: 'px', label: 'Control in a row' },
    gap: { min: 2, max: 16, step: 1, big: 4, unit: 'px', label: 'Gap between controls' },
    ctlRadius: { min: 0, max: 16, step: 1, big: 4, unit: 'px', label: 'Field radius' },
  },
  chart: {
    barRadius: { min: 0, max: 8, step: 1, big: 2, unit: 'px', label: 'Bar corner radius' },
    barWidth: { min: 30, max: 90, step: 5, big: 15, unit: '%', label: 'Bar width (of its slot)' },
    gridWeight: { min: 0, max: 2, step: 0.5, big: 1, unit: 'px', label: 'Gridline weight' },
    labels: { choices: ['above', 'none'], label: 'Value labels' },
    anr: { choices: ['grey', 'series', 'bloomberg'], label: 'Analyst chart colours' },
    estLine: { min: 0.5, max: 3, step: 0.25, big: 1, unit: 'px', label: 'Estimate outline weight' },
  },
  chip: {
    style: { choices: ['g2', 'theme'], label: 'Value chips (G2 green or theme)' },
  },
  share: {
    theme: { choices: ['light', 'dark'], label: 'PDF and image share theme' },
  },
};

/** The system as it ships in 1.0.406 (the compact passes of 2026-12-12..15): the defaults of every preset. */
export const SYSTEM = {
  type: { uiFont: 'hd-mono', valueFont: 'system-mono', s1: 12, s2: 14.5, s3: 17.5, s4: 21.5, weightBody: 400, weightStrong: 600, weightHead: 650 },
  button: { style: 'filled', radius: 999, height: 44, padX: 16, gap: 8, weight: 600 },
  card: { style: 'flat', radius: 14, padY: 10, padX: 12, gap: 8 },
  spacing: { side: 12, row: 44, control: 30, gap: 8, ctlRadius: 8 },
  chart: { barRadius: 4, barWidth: 60, gridWeight: 1, labels: 'above', anr: 'grey', estLine: 1.5 },
  // Value chips (Demo: sample data, a language or font name in a row): G2 green, as the glasses show them, or the
  // theme's accent (Eugene, 2026-12-18: "i think you forgot to include the green on back buttons in the theme").
  chip: { style: 'g2' },
  // Markets PDF and image shares (bridge/analysis-layout.mjs, app/src/design/share-css.mjs): the same tokens as the
  // phone, in the palette's light theme by default (paper) or its dark one. Eugene, 2026-12-18: "we need a design
  // system for the market module pdf and image shares too ... it should be one integrated system".
  share: { theme: 'light' },
};

/**
 * A system set with every token present: SYSTEM's value fills any token the set lacks (a set exported before that
 * token existed). Unknown tokens are kept, so validateSystem still reports them.
 */
export function normalizeSystem(system) {
  const out = {};
  for (const group of new Set([...Object.keys(SYSTEM), ...Object.keys(system ?? {})])) {
    out[group] = { ...(SYSTEM[group] ?? {}), ...((system ?? {})[group] ?? {}) };
  }
  return out;
}

/** Problems with a system token set against SYSTEM_SCHEMA (empty = valid). Unknown groups or keys are problems too. */
export function validateSystem(system) {
  const problems = [];
  if (!system || typeof system !== 'object') return ['system: not an object'];
  for (const [group, keys] of Object.entries(SYSTEM_SCHEMA)) {
    const values = system[group];
    if (!values || typeof values !== 'object') { problems.push(`${group}: missing`); continue; }
    for (const [key, rule] of Object.entries(keys)) {
      const v = values[key];
      if (rule.choices) { if (!rule.choices.includes(v)) problems.push(`${group}.${key}: ${JSON.stringify(v)} not one of ${rule.choices.join(', ')}`); }
      else if (typeof v !== 'number' || !Number.isFinite(v) || v < rule.min || v > rule.max) problems.push(`${group}.${key}: ${v} outside ${rule.min}..${rule.max}`);
    }
    for (const key of Object.keys(values)) if (!(key in keys)) problems.push(`${group}.${key}: unknown`);
  }
  for (const group of Object.keys(system)) if (!(group in SYSTEM_SCHEMA)) problems.push(`${group}: unknown group`);
  return problems;
}

/** Problems with a full exported token set { palette, colours: { dark, light }, system } (empty = valid). */
export function validateTokenSet(set) {
  const problems = [];
  if (!set || typeof set !== 'object') return ['set: not an object'];
  if (typeof set.palette !== 'string') problems.push('palette: missing name');
  for (const theme of ['dark', 'light']) {
    const colours = set.colours?.[theme];
    if (!colours) { problems.push(`colours.${theme}: missing`); continue; }
    for (const token of BASE_TOKENS) { try { hexToRgb(colours[token]); } catch { problems.push(`colours.${theme}.${token}: ${colours[token]}`); } }
    for (const key of Object.keys(colours)) if (!BASE_TOKENS.includes(key)) problems.push(`colours.${theme}.${key}: unknown`);
  }
  problems.push(...validateSystem(set.system));
  return problems;
}

const px = n => `${n}px`;
/** The CSS declarations of a system token set (theme-independent, so they go in :root only). */
export function systemDeclarations(system = SYSTEM) {
  const problems = validateSystem(system);
  if (problems.length) throw new Error(`design tokens: ${problems.join('; ')}`);
  const { type, button, card, spacing, chart, chip } = system;
  const out = [
    `--font-head: ${FONTS[type.uiFont].stack};`, `--font-body: ${FONTS[type.uiFont].stack};`, `--font-value: ${FONTS[type.valueFont].stack};`,
    `--s1: ${px(type.s1)};`, `--s2: ${px(type.s2)};`, `--s3: ${px(type.s3)};`, `--s4: ${px(type.s4)};`,
    `--w-body: ${type.weightBody};`, `--w-strong: ${type.weightStrong};`, `--head-weight: ${type.weightHead};`,
    `--side: ${px(spacing.side)};`, `--pad: ${px(card.padX)};`, `--pad-y: ${px(card.padY)};`, `--gap: ${px(spacing.gap)};`,
    `--row: ${px(spacing.row)};`, '--tap: 44px;', `--ctl-h: ${px(spacing.control)};`,
    `--r: ${px(card.radius)};`, `--r-ctl: ${px(spacing.ctlRadius)};`, `--card-gap: ${px(card.gap)};`,
    `--btn-h: ${px(button.height)};`, `--btn-radius: ${px(button.radius)};`, `--btn-pad: ${px(button.padX)};`,
    `--btn-gap: ${px(button.gap)};`, `--btn-weight: ${button.weight};`,
    `--chart-bar-radius: ${chart.barRadius};`, `--chart-bar-width: ${chart.barWidth};`, `--chart-grid-w: ${px(chart.gridWeight)};`,
    `--chart-labels: ${chart.labels};`, `--chart-est-w: ${px(chart.estLine)};`,
    ...Object.entries(ANR_STYLES[chart.anr]).map(([name, value]) => `${name}: ${value};`),
  ];
  // Button style: what a primary button's fill, ink and outline are, as references to the colour tokens.
  const BUTTON = {
    filled: ['var(--accent)', 'var(--accent-ink)', 'transparent'],
    tonal: ['color-mix(in srgb, var(--accent) 18%, var(--surface))', 'var(--accent)', 'transparent'],
    outline: ['transparent', 'var(--accent)', 'var(--accent)'],
    ghost: ['transparent', 'var(--accent)', 'transparent'],
  }[button.style];
  out.push(`--btn-bg: ${BUTTON[0]};`, `--btn-ink: ${BUTTON[1]};`, `--btn-line: ${BUTTON[2]};`);
  // Card style: flat (surface only), hairline (a rule round it), raised (a soft shade under it).
  const CARD = {
    flat: ['0 solid transparent', 'none'],
    hairline: ['1px solid var(--line)', 'none'],
    raised: ['0 solid transparent', '0 2px 10px color-mix(in srgb, var(--fixed-shade) 45%, transparent)'],
  }[card.style];
  out.push(`--card-border: ${CARD[0]};`, `--card-shadow: ${CARD[1]};`);
  // Value chips: the palette's G2 look, or a tint of the theme's accent with the accent as ink.
  out.push(...(chip.style === 'g2'
    ? ['--chip-bg: var(--chip-g2-bg);', '--chip-ink: var(--chip-g2-ink);', '--chip-line: var(--chip-g2-line);']
    : ['--chip-bg: color-mix(in srgb, var(--accent) 12%, var(--bg));', '--chip-ink: var(--accent);', '--chip-line: color-mix(in srgb, var(--accent) 45%, var(--surface));']));
  return out;
}

/** :root's declarations: the palette's dark colours and the system tokens. */
export function rootDeclarations(id = ACTIVE_PALETTE, system = SYSTEM) {
  return [...themeDeclarations('dark', id), ...systemDeclarations(system)];
}

/**
 * The declarations of a share page (one :root block): the palette's dark tokens and the system tokens, then, for a light
 * share, the palette's light tokens over them (later declarations win). pal: a PALETTES entry or the playground's
 * { legacy?, dark, light }.
 */
export function shareDeclarations(pal = PALETTES[ACTIVE_PALETTE], system = SYSTEM) {
  const full = normalizeSystem(system);
  return [...paletteDeclarations('dark', pal), ...systemDeclarations(full), ...(full.share.theme === 'light' ? paletteDeclarations('light', pal) : [])];
}
