// HUD Desk Design System: the colour tokens (docs/design-system.md). The ONE place a phone colour is defined.
//
// Eugene, 2026-12-18: "the point of the design system is to unify the design ... there should be a unified set of
// colors; right now you have different colors for the stack columns and the analyst ANR page. more broadly the design
// system should cover the entire app". So a palette here is only a set of BASE tokens (ground, text, accent, the
// semantic states, one categorical series ramp). Every chart role is derived from those by ONE mapping (ROLE_MAP below),
// the same for every palette: no chart picks its own colours.
//
// The app's colour themes (Eugene, 2026-12-18, his pick from the playground: "For evertying but the following
// adjustments, i want Option 1: multiple color themes selectable ... tokyo night, nord, night owl, Tyrell Gold,
// cyberpurnk (netrunner megenta), VSCode dark Modern. Bloomberg Terminal Amber and bloomberg terminal navy. analyst
// colors always stay on bloomberg"): the PALETTES entries marked app: true, including the restored Classic palette.
// The user chooses one in Settings > Appearance (app/src/colour-theme.ts); DEFAULT_THEME is the first-run choice.
// 'current' (1.0.406 as shipped, with its old chart mapping LEGACY_ROLES) and the three phase-1 candidates stay for the
// playground and the checks; the app does not offer them.
//
// How it flows: `npm run tokens` (scripts/build-tokens.mjs) writes the default theme's declarations into the marked
// regions of app/index.html (dark in :root, light in html[data-theme="light"]) and app/src/markets-entry.css, and every
// other app theme as html[data-palette="<id>"] blocks after them (one more region in app/index.html). CSS says only
// var(--name). tests/design-tokens.test.mjs checks the regions, contrast, colour-blind distance, and that no
// phone UI or chart file gains a colour literal of its own.

/** @typedef {'dark' | 'light'} Theme */

// Base tokens every palette defines, per theme. Names say what a colour is FOR.
export const BASE_TOKENS = [
  'ground', 'surface', 'surface2', 'rule', 'ruleStrong', 'text', 'muted', 'accent', 'accentInk',
  'positive', 'positiveText', 'negative', 'negativeText', 'neutral', 'warn', 'warnText',
  'series1', 'series2', 'series3', 'series4', 'series5', 'series6',
];

// The original D Lens colours, as shipped before the theme picker (449d43cb).
const CLASSIC_COLOURS = {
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
};

export const PALETTES = {
  current: { name: 'Current (1.0.406)', legacy: true, ...CLASSIC_COLOURS },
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
  'hud-desk-classic': { name: 'HUD Desk Classic', app: true, ...CLASSIC_COLOURS },
  // app themes: generated by `node scripts/design-themes.mjs` from scripts/playground/colour-themes.mjs; do not edit
  'bloomberg-terminal': {
    name: 'Terminal Amber', app: true,
    dark: { ground: '#000000', surface: '#121212', surface2: '#242424', rule: '#2e2e2e', ruleStrong: '#737373', text: '#ffffff', muted: '#d9a24a', accent: '#ffa028', accentInk: '#000000', positive: '#4af6c3', positiveText: '#4af6c3', negative: '#ff433d', negativeText: '#ff433d', neutral: '#d9a24a', warn: '#ffd84a', warnText: '#ffd84a', series1: '#ffa028', series2: '#4d94ff', series3: '#4af6c3', series4: '#c08cff', series5: '#ffd84a', series6: '#8c8a86' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#975a02', accentInk: '#ffffff', positive: '#05a67f', positiveText: '#0b795d', negative: '#ff433d', negativeText: '#d60115', neutral: '#9a9a98', warn: '#af9003', warnText: '#7e6700', series1: '#d3810b', series2: '#4d94ff', series3: '#05a67f', series4: '#b07cee', series5: '#af9003', series6: '#8c8a86' },
  },
  'bloomberg-launchpad': {
    name: 'Terminal Navy', app: true,
    dark: { ground: '#000814', surface: '#111924', surface2: '#222934', rule: '#2c333d', ruleStrong: '#6d737b', text: '#f2f5f9', muted: '#f0a64a', accent: '#fb8b1e', accentInk: '#000000', positive: '#2fd14a', positiveText: '#2fd14a', negative: '#fb3c3d', negativeText: '#fe554f', neutral: '#f0a64a', warn: '#ffe14a', warnText: '#ffe14a', series1: '#fb8b1e', series2: '#2f8cff', series3: '#2fd14a', series4: '#ff5fbf', series5: '#ffe14a', series6: '#8aa0b8' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#a35603', accentInk: '#ffffff', positive: '#009e5b', positiveText: '#067a21', negative: '#ff4040', negativeText: '#d5021d', neutral: '#9a9a98', warn: '#ac9408', warnText: '#796808', series1: '#de780d', series2: '#2f8cff', series3: '#09ab32', series4: '#f455b5', series5: '#ac9408', series6: '#8197af' },
  },
  'tokyo-night': {
    name: 'Tokyo Night', app: true,
    dark: { ground: '#1a1b26', surface: '#262734', surface2: '#313443', rule: '#383b4b', ruleStrong: '#6b7089', text: '#c0caf5', muted: '#949bc5', accent: '#ff9e64', accentInk: '#000000', positive: '#9ece6a', positiveText: '#9ece6a', negative: '#f7768e', negativeText: '#f7768e', neutral: '#737aa2', warn: '#e0af68', warnText: '#e0af68', series1: '#ff9e64', series2: '#7aa2f7', series3: '#9ece6a', series4: '#bb9af7', series5: '#7dcfff', series6: '#e0af68' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#a74e02', accentInk: '#ffffff', positive: '#6b9833', positiveText: '#4c7600', negative: '#e96982', negativeText: '#b83d5a', neutral: '#9a9a98', warn: '#b98a42', warnText: '#8d600e', series1: '#d97b41', series2: '#6b92e6', series3: '#74a13d', series4: '#a584df', series5: '#499cca', series6: '#b98a42' },
  },
  'nord': {
    name: 'Nord', app: true,
    dark: { ground: '#2e3440', surface: '#3b414d', surface2: '#494e59', rule: '#505660', ruleStrong: '#878b94', text: '#eceff4', muted: '#b2c0da', accent: '#f9ac94', accentInk: '#000000', positive: '#a3be8c', positiveText: '#acc895', negative: '#d07079', negativeText: '#fdc1c4', neutral: '#818ea7', warn: '#ebcb8b', warnText: '#ebcb8b', series1: '#d08770', series2: '#88c0d0', series3: '#a3be8c', series4: '#b48ead', series5: '#ebcb8b', series6: '#6d90bc' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#9c5742', accentInk: '#ffffff', positive: '#829b6b', positiveText: '#435a2d', negative: '#b2555f', negativeText: '#a84c56', neutral: '#9a9a98', warn: '#ae8f50', warnText: '#836525', series1: '#c9816a', series2: '#669dad', series3: '#829b6b', series4: '#ae88a7', series5: '#ae8f50', series6: '#5e81ac' },
  },
  'night-owl': {
    name: 'Night Owl', app: true,
    dark: { ground: '#011627', surface: '#102435', surface2: '#1f3242', rule: '#273a4a', ruleStrong: '#61707f', text: '#d6deeb', muted: '#829f9f', accent: '#f78c6c', accentInk: '#000000', positive: '#addb67', positiveText: '#addb67', negative: '#ef5350', negativeText: '#fe6862', neutral: '#7f9c9c', warn: '#ffcb8b', warnText: '#ffcb8b', series1: '#f78c6c', series2: '#82aaff', series3: '#addb67', series4: '#c792ea', series5: '#7fdbca', series6: '#ffcb8b' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#af4b2d', accentInk: '#ffffff', positive: '#76a127', positiveText: '#4e6d06', negative: '#cb2f32', negativeText: '#c72a2f', neutral: '#9a9a98', warn: '#ba894a', warnText: '#8d5f1c', series1: '#df7657', series2: '#6a91e4', series3: '#76a127', series4: '#b47fd6', series5: '#43a192', series6: '#ba894a' },
  },
  'blade-runner-tyrell': {
    name: 'Noir Gold', app: true,
    dark: { ground: '#0a0604', surface: '#1a1511', surface2: '#2b251d', rule: '#342d24', ruleStrong: '#746955', text: '#f5e1b8', muted: '#a68a5c', accent: '#e8a33d', accentInk: '#000000', positive: '#7fc8a9', positiveText: '#7fc8a9', negative: '#d9534f', negativeText: '#eb635e', neutral: '#a68a5c', warn: '#ffd27a', warnText: '#ffd27a', series1: '#e8a33d', series2: '#3fa7d6', series3: '#d9534f', series4: '#f5e1b8', series5: '#8e6fd8', series6: '#a68a5c' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#915e00', accentInk: '#ffffff', positive: '#59a284', positiveText: '#2d775c', negative: '#ce4946', negativeText: '#bd3838', neutral: '#9a9a98', warn: '#b78c30', warnText: '#886306', series1: '#ca8712', series2: '#339ecc', series3: '#d9534f', series4: '#a4926b', series5: '#8e6fd8', series6: '#a68a5c' },
  },
  'cyberpunk-netrunner': {
    name: 'Neon Magenta', app: true,
    dark: { ground: '#0d0221', surface: '#1d1231', surface2: '#2d2240', rule: '#362c49', ruleStrong: '#746a85', text: '#f1e9ff', muted: '#9a86c2', accent: '#fe507b', accentInk: '#000000', positive: '#05d9e8', positiveText: '#05d9e8', negative: '#ff6b35', negativeText: '#ff6b35', neutral: '#9a86c2', warn: '#f9c80e', warnText: '#f9c80e', series1: '#ff2a6d', series2: '#05d9e8', series3: '#f9c80e', series4: '#a06cff', series5: '#d1f7ff', series6: '#9a86c2' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#c9004f', accentInk: '#ffffff', positive: '#13a4b0', positiveText: '#06737b', negative: '#f8642d', negativeText: '#be3f02', neutral: '#9a9a98', warn: '#b18e0e', warnText: '#806607', series1: '#ff2a6d', series2: '#13a4b0', series3: '#b18e0e', series4: '#a06cff', series5: '#769aa1', series6: '#9a86c2' },
  },
  'vscode-dark-modern': {
    name: 'Code Dark Modern', app: true,
    dark: { ground: '#1f1f1f', surface: '#2b2b2b', surface2: '#373737', rule: '#3e3e3e', ruleStrong: '#767676', text: '#cccccc', muted: '#a0a0a0', accent: '#4daafc', accentInk: '#000000', positive: '#089d5d', positiveText: '#49b659', negative: '#f85149', negativeText: '#fe8276', neutral: '#9d9d9d', warn: '#cca700', warnText: '#cca700', series1: '#4daafc', series2: '#ce9178', series3: '#4ec9b0', series4: '#c586c0', series5: '#dcdcaa', series6: '#9d9d9d' },
    light: { ground: '#f4f4f2', surface: '#ffffff', surface2: '#ebebe9', rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent: '#096cb2', accentInk: '#ffffff', positive: '#089d5d', positiveText: '#067927', negative: '#f85149', negativeText: '#cc2123', neutral: '#9a9a98', warn: '#ae8f11', warnText: '#7e6709', series1: '#3897e7', series2: '#c1856c', series3: '#1ba68e', series4: '#be80ba', series5: '#979667', series6: '#949494' },
  },
  // end app themes
};

/** The app's colour themes in Settings order. Classic precedes the generated themes. */
export const APP_THEMES = Object.keys(PALETTES).filter(id => PALETTES[id].app);
/**
 * The theme a new install starts with, and what the page paints before the saved choice is read (Eugene may change it:
 * one constant, then `npm run tokens`). ACTIVE_PALETTE is its older name, kept for the scripts that read it.
 */
export const DEFAULT_THEME = 'hud-desk-classic';
export const ACTIVE_PALETTE = DEFAULT_THEME;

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
  keyboardRed: '#e52222', keyboardRedEdge: '#ef4949',
  keyboardGreenDark: '#61cc72', keyboardGreenLight: '#2e7d32',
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
    for (const [token, value] of Object.entries(FIXED)) { hexToRgb(value); out.push(`${FIXED_VARS[token]}: ${value};`); }
  } else {
    out.push('--sel-bg: color-mix(in srgb, var(--accent) 13%, var(--surface));', '--sel-ink: var(--accent);');
    out.push('--chip-g2-bg: var(--fixed-chip-light-bg);', '--chip-g2-ink: var(--fixed-chip-light-ink);', '--chip-g2-line: var(--fixed-chip-light-line);');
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
  // The print type scale (A4 shares): ONE base size; the steps below it are derived (PRINT_STEPS), so changing the base
  // resizes the whole document, as selecting everything in Excel or Word and changing the font size does.
  print: {
    base: { min: 7, max: 12, step: 0.5, big: 1, unit: 'pt', label: 'Print body size (the one base; Excel-like 9)' },
  },
};

/**
 * The print type scale's steps, all derived from print.base (Eugene, 2026-12-18: "In Excel or Word I just select
 * everything and change the font size ... maybe we need to extend our design system"; "ONE unified standard: one size for
 * titles, one for body, one for labels"). Three sizes: title (page title and section heads), base = body (tables, text),
 * small = labels (chart values, axis ticks, notes, footers); offsets in pt from the base; gap is a multiple of the base: the vertical and horizontal space between stacked or side-by-side
 * tables, a bit more than one body line.
 */
export const PRINT_STEPS = { small: -1.5, title: 2, gap: 1.6 };

/**
 * The system the app ships: Option 1 (docs/design-system/options/option-1.json, Eugene's export of 2026-12-17, picked
 * 2026-12-18 "for everything"), with the analyst chart always in Bloomberg colours. The 1.0.406 system it replaces:
 * LEGACY_SYSTEM below (the playground's 'Current' preset).
 */
export const SYSTEM = {
  type: { uiFont: 'system-sans', valueFont: 'system-sans', s1: 12, s2: 14.5, s3: 16.5, s4: 20, weightBody: 400, weightStrong: 600, weightHead: 650 },
  button: { style: 'ghost', radius: 16, height: 44, padX: 8, gap: 8, weight: 700 },
  card: { style: 'raised', radius: 4, padY: 10, padX: 10, gap: 8 },
  spacing: { side: 12, row: 44, control: 30, gap: 2, ctlRadius: 6 },
  // estLine: Option 1 was exported before the estimate outline weight existed; 1.5 px is the shipped weight.
  chart: { barRadius: 0, barWidth: 90, gridWeight: 0.5, labels: 'above', anr: 'bloomberg', estLine: 1.5 },
  // Value chips (Demo: sample data, a language or font name in a row): G2 green, as the glasses show them, or the
  // theme's accent (Eugene, 2026-12-18: "i think you forgot to include the green on back buttons in the theme").
  // 'theme': with a colour theme chosen the chips follow it, as they did in the playground when he picked his themes.
  chip: { style: 'theme' },
  // Markets PDF and image shares (bridge/analysis-layout.mjs, app/src/design/share-css.mjs): the same tokens as the
  // phone, in the palette's light theme by default (paper) or its dark one. Eugene, 2026-12-18: "we need a design
  // system for the market module pdf and image shares too ... it should be one integrated system".
  share: { theme: 'light' },
  print: { base: 9 },
};

/** The system as it shipped in 1.0.406 (the compact passes of 2026-12-12..15), before Option 1. */
export const LEGACY_SYSTEM = {
  type: { uiFont: 'hd-mono', valueFont: 'system-mono', s1: 12, s2: 14.5, s3: 17.5, s4: 21.5, weightBody: 400, weightStrong: 600, weightHead: 650 },
  button: { style: 'filled', radius: 999, height: 44, padX: 16, gap: 8, weight: 600 },
  card: { style: 'flat', radius: 14, padY: 10, padX: 12, gap: 8 },
  spacing: { side: 12, row: 44, control: 30, gap: 8, ctlRadius: 8 },
  chart: { barRadius: 4, barWidth: 60, gridWeight: 1, labels: 'above', anr: 'grey', estLine: 1.5 },
  chip: { style: 'g2' },
  share: { theme: 'light' },
  print: { base: 9 },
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
    // The ink is the accent with 15 % of the text colour: the plain accent on its own tint fell to 3.98:1 (Neon Magenta light);
    // this mix is at least 5.00:1 in every app theme and mode (tests/phone-style.test.mjs checks each).
    : ['--chip-bg: color-mix(in srgb, var(--accent) 12%, var(--bg));', '--chip-ink: color-mix(in srgb, var(--accent) 85%, var(--text));', '--chip-line: color-mix(in srgb, var(--accent) 45%, var(--surface));']));
  return out;
}

/**
 * The print type scale as CSS (share pages only, so the phone's :root does not carry it): --pt-base (the one size) and
 * the derived --pt-small, --pt-title and --pt-gap, then the phone's --s1..--s4 pointed at them so every rule
 * the share shares with the phone (the .cv-* chart and table rules) prints in the scale.
 */
export function printDeclarations(system = SYSTEM) {
  const { base } = normalizeSystem(system).print;
  const pt = n => `${Math.round(n * 100) / 100}pt`;
  return [
    `--pt-base: ${pt(base)};`,
    `--pt-small: calc(var(--pt-base) - ${pt(-PRINT_STEPS.small)});`,
    `--pt-title: calc(var(--pt-base) + ${pt(PRINT_STEPS.title)});`,
    `--pt-gap: calc(var(--pt-base) * ${PRINT_STEPS.gap});`,
    '--s1: var(--pt-small);', '--s2: var(--pt-base);', '--s3: var(--pt-title);', '--s4: var(--pt-title);',
  ];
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
  return [...paletteDeclarations('dark', pal), ...systemDeclarations(full), ...printDeclarations(full),
    ...(full.share.theme === 'light' ? paletteDeclarations('light', pal) : [])];
}
