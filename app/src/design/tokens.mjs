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
      series1: '#4d94ff', series2: '#4af6c3', series3: '#b38cff', series4: '#ff6fb1', series5: '#ffd84a', series6: '#8c8a86',
    },
    light: {
      ground: '#f3f1ed', surface: '#ffffff', surface2: '#ebe8e3', rule: '#e0dcd5', ruleStrong: '#8a847b',
      text: '#141210', muted: '#5c574f', accent: '#8f4e00', accentInk: '#ffffff',
      positive: '#0f9a72', positiveText: '#0b7356', negative: '#e93229', negativeText: '#c4161c', neutral: '#c9bca9',
      warn: '#ffc21a', warnText: '#8a5300',
      series1: '#2a6fdb', series2: '#5f8f00', series3: '#7a5ae0', series4: '#c93a83', series5: '#a87b00', series6: '#7d7a75',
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
      series1: '#2ee6ff', series2: '#8b86ff', series3: '#ff4fae', series4: '#ffb000', series5: '#3cf0a8', series6: '#8790a8',
    },
    light: {
      ground: '#eef1f7', surface: '#ffffff', surface2: '#e4e8f1', rule: '#d8deea', ruleStrong: '#7d86a0',
      text: '#0c1222', muted: '#4f5a75', accent: '#006d85', accentInk: '#ffffff',
      positive: '#0c9a68', positiveText: '#0a7350', negative: '#fe4330', negativeText: '#c2261a', neutral: '#acb4c8',
      warn: '#ffb000', warnText: '#8a5300',
      series1: '#0088a8', series2: '#5a52e0', series3: '#c92a83', series4: '#a87400', series5: '#0f8f63', series6: '#8a8f9c',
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
      series1: '#4d94ff', series2: '#2fc4b2', series3: '#a68cff', series4: '#ff6fb1', series5: '#e3c14a', series6: '#86908a',
    },
    light: {
      ground: '#f2f2f0', surface: '#ffffff', surface2: '#ebebea', rule: '#e2e2e0', ruleStrong: '#8a8a88',
      text: '#121212', muted: '#5b5b59', accent: '#0d6b3b', accentInk: '#ffffff',
      positive: '#0f8a66', positiveText: '#0b7356', negative: '#e92d54', negativeText: '#c4161c', neutral: '#aeaeac',
      warn: '#ffb000', warnText: '#8a5300',
      series1: '#2a6fdb', series2: '#5f8f00', series3: '#7a5ae0', series4: '#c93a83', series5: '#a87b00', series6: '#7d7a75',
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
// Order matters: the first series is the main one (actual bars, the session line, the largest segment, and Buy).
// Ratings: Buy = series 1, Hold = neutral, Sell = negative, each as a band. Buy is NOT the gain green: green against
// red bands collapse for red-green colour blindness (measured: dE under 4), series 1 against negative does not.
export const roleMap = theme => ({
  '--cv-s0': 'var(--series-1)', '--cv-s1': 'var(--series-2)', '--cv-s2': 'var(--series-3)',
  '--cv-s3': 'var(--series-4)', '--cv-s4': 'var(--series-5)', '--cv-s5': 'var(--series-6)',
  '--cv-actual': 'var(--series-1)', '--cv-est': 'var(--series-1)', '--cv-intraday': 'var(--series-1)',
  '--cv-anr-buy': `color-mix(in srgb, var(--series-1) ${BAND_STRENGTH[theme]}%, var(--surface))`,
  '--cv-anr-hold': `color-mix(in srgb, var(--neutral) ${BAND_STRENGTH[theme]}%, var(--surface))`,
  '--cv-anr-sell': `color-mix(in srgb, var(--bad) ${BAND_STRENGTH[theme]}%, var(--surface))`,
  '--cv-anr-tgt': 'var(--accent)', '--cv-anr-px': 'var(--text)',
  '--cv-anr-sp-pos': `color-mix(in srgb, var(--ok) ${BAND_STRENGTH[theme]}%, transparent)`,
  '--cv-anr-sp-neg': `color-mix(in srgb, var(--bad) ${BAND_STRENGTH[theme]}%, transparent)`,
  '--cv-beat': 'var(--ok-text)', '--cv-miss': 'var(--bad-text)',
});

// 1.0.406's chart mapping, kept for the 'current' palette so the app looks the same until a candidate is chosen.
// Its inconsistencies are listed in docs/design-system.md 'Inconsistencies found'.
export const LEGACY_ROLES = {
  dark: {
    '--cv-s0': 'var(--series-1)', '--cv-s1': 'var(--series-2)', '--cv-s2': 'var(--series-3)',
    '--cv-s3': 'var(--series-4)', '--cv-s4': 'var(--series-5)', '--cv-s5': 'var(--series-6)',
    '--cv-actual': 'var(--accent)', '--cv-est': 'var(--accent)', '--cv-intraday': 'var(--accent)',
    '--cv-anr-buy': 'color-mix(in srgb, var(--text) 20%, var(--surface))',
    '--cv-anr-hold': 'color-mix(in srgb, var(--text) 13.3%, var(--surface))',
    '--cv-anr-sell': 'color-mix(in srgb, var(--text) 6.7%, var(--surface))',
    '--cv-anr-tgt': 'var(--text)', '--cv-anr-px': 'color-mix(in srgb, var(--text) 53.3%, var(--surface))',
    '--cv-anr-sp-pos': 'color-mix(in srgb, var(--ok) 35%, transparent)', '--cv-anr-sp-neg': 'color-mix(in srgb, var(--bad) 35%, transparent)',
    '--cv-beat': 'var(--accent)', '--cv-miss': 'var(--bad-text)',
  },
  light: {
    '--cv-anr-sp-pos': 'color-mix(in srgb, var(--accent) 25%, transparent)',
    '--cv-anr-sp-neg': 'color-mix(in srgb, var(--bad-text) 25%, transparent)',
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
  if (theme !== 'dark' && theme !== 'light') throw new Error(`design tokens: unknown theme ${theme}`);
  const pal = palette(id);
  const v = pal[theme];
  const out = [];
  for (const [token, names] of Object.entries(CSS_VARS)) for (const name of names) out.push(`${name}: ${v[token]};`);
  if (theme === 'dark') {
    out.push('--sel-bg: var(--accent);', '--sel-ink: var(--accent-ink);');
    out.push('--chip-bg: var(--fixed-g2-black);', '--chip-ink: var(--fixed-g2-green);', '--chip-line: var(--fixed-g2-green-dim);');
    out.push('--key-warn: var(--bad);', '--key-warn-ink: var(--accent-ink);');
    for (const [token, value] of Object.entries(FIXED)) { hexToRgb(value); out.push(`${FIXED_VARS[token]}: ${value};`); }
  } else {
    out.push('--sel-bg: color-mix(in srgb, var(--accent) 13%, var(--surface));', '--sel-ink: var(--accent);');
    out.push('--chip-bg: var(--fixed-chip-light-bg);', '--chip-ink: var(--fixed-chip-light-ink);', '--chip-line: var(--fixed-chip-light-line);');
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
