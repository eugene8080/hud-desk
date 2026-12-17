// Colour themes for the playground's Colour menu (Eugene, 2026-12-18: "add a color themes drop down just for the colors
// section so i can choose from precomposed colors without affecting the entire style sheet? include my color themes
// from my claude-usage-widget repo. add some blade runner, cyberpunk, vscode, bloomberg terminal themes").
//
// A theme here sets ONLY the 22 colour tokens (dark and light); type, buttons, cards, spacing and charts stay as they
// are. Each is written compactly (ground, text, labels, accent, the three states, six series colours) and derived to
// the full token set by deriveColours, which also lifts any colour that would miss the readability limits (text 4.5:1,
// marks 3:1) so every theme is usable as picked. The colour-blind band limits are measured, not forced: themeChecks
// reports them, and only the four design-system palettes are tuned to pass them.
//
// Sources: 'widget' = claude-usage-widget garmin/faces/grid/editor/claude-grid-editor.html (watch-face THEMES, which
// use the VS Code themes' published accent hexes) and docs/widget-editor/usage-grid-editor.html (widget THEMES);
// 'new' = added here for this request; the editor themes use each theme's published editor background.
import { hexToOklch, oklchToHex } from './ui.mjs';
import { VISION, blend, contrast, deltaE } from '../design-options.mjs';

export const COLOUR_THEME_DEFS = [
  // From the claude-usage-widget watch faces.
  { id: 'claude', name: 'Claude (watch face)', source: 'widget', ground: '#000000', text: '#ffffff', muted: '#9a9a9a', accent: '#ff531a',
    positive: '#3ddc84', negative: '#ff3c3b', warn: '#ffc4a4', series: ['#ff531a', '#7fe8c8', '#ff9c75', '#79a8ff', '#ffc4a4', '#9a9a9a'] },
  { id: 'iv22', name: 'IV-22 VFD teal (watch face)', source: 'widget', ground: '#000000', text: '#a4f5e1', muted: '#5fa892', accent: '#1ec693',
    positive: '#7fe8c8', negative: '#ff6b6b', warn: '#e8d36c', series: ['#1ec693', '#e8d36c', '#a4f5e1', '#ff8a6b', '#5fe3bd', '#6a8f84'] },
  { id: 'github-dark', name: 'GitHub Dark', source: 'widget', ground: '#0d1117', text: '#e6edf3', muted: '#8b949e', accent: '#f78166',
    positive: '#3fb950', negative: '#f85149', warn: '#d29922', series: ['#f78166', '#79c0ff', '#bc8cff', '#3fb950', '#d29922', '#8b949e'] },
  { id: 'one-dark', name: 'One Dark', source: 'widget', ground: '#282c34', text: '#dcdfe4', muted: '#7f848e', accent: '#e06c75',
    positive: '#98c379', negative: '#e06c75', warn: '#e5c07b', series: ['#e06c75', '#61afef', '#e5c07b', '#c678dd', '#98c379', '#56b6c2'] },
  { id: 'dracula', name: 'Dracula', source: 'widget', ground: '#282a36', text: '#f8f8f2', muted: '#6272a4', accent: '#ff79c6',
    positive: '#50fa7b', negative: '#ff5555', warn: '#f1fa8c', series: ['#ff79c6', '#8be9fd', '#bd93f9', '#50fa7b', '#f1fa8c', '#ffb86c'] },
  { id: 'monokai', name: 'Monokai', source: 'widget', ground: '#272822', text: '#f8f8f2', muted: '#88846f', accent: '#f92672',
    positive: '#a6e22e', negative: '#f92672', warn: '#e6db74', series: ['#f92672', '#66d9ef', '#a6e22e', '#fd971f', '#ae81ff', '#e6db74'] },
  { id: 'nord', name: 'Nord', source: 'widget', ground: '#2e3440', text: '#eceff4', muted: '#7b88a1', accent: '#d08770',
    positive: '#a3be8c', negative: '#bf616a', warn: '#ebcb8b', series: ['#d08770', '#88c0d0', '#a3be8c', '#b48ead', '#ebcb8b', '#5e81ac'] },
  { id: 'tokyo-night', name: 'Tokyo Night', source: 'widget', ground: '#1a1b26', text: '#c0caf5', muted: '#737aa2', accent: '#ff9e64',
    positive: '#9ece6a', negative: '#f7768e', warn: '#e0af68', series: ['#ff9e64', '#7aa2f7', '#9ece6a', '#bb9af7', '#7dcfff', '#e0af68'] },
  { id: 'solarized', name: 'Solarized Dark', source: 'widget', ground: '#002b36', text: '#eee8d5', muted: '#839496', accent: '#cb4b16',
    positive: '#859900', negative: '#dc322f', warn: '#b58900', series: ['#cb4b16', '#268bd2', '#859900', '#d33682', '#2aa198', '#b58900'] },
  { id: 'synthwave', name: 'Synthwave (watch face)', source: 'widget', ground: '#241b2f', text: '#ffffff', muted: '#848bbd', accent: '#fede5d',
    positive: '#72f1b8', negative: '#fe4450', warn: '#f97e72', series: ['#fede5d', '#36f9f6', '#ff7edb', '#72f1b8', '#f97e72', '#848bbd'] },
  { id: 'night-owl', name: 'Night Owl', source: 'widget', ground: '#011627', text: '#d6deeb', muted: '#7f9c9c', accent: '#f78c6c',
    positive: '#addb67', negative: '#ef5350', warn: '#ffcb8b', series: ['#f78c6c', '#82aaff', '#addb67', '#c792ea', '#7fdbca', '#ffcb8b'] },
  // From the claude-usage-widget home-screen widget.
  { id: 'neon-halo', name: 'Neon halo (widget)', source: 'widget', ground: '#000000', text: '#ffffff', muted: '#9a9a9a', accent: '#ff5a2a',
    positive: '#3ddc84', negative: '#ff3355', warn: '#ffb000', series: ['#ff5a2a', '#3a5cff', '#bdbdbd', '#ffa27a', '#8fa5ff', '#7a7a7a'] },
  { id: 'cyberpunk-widget', name: 'Cyberpunk (widget)', source: 'widget', ground: '#05070a', text: '#e8f1fa', muted: '#7c8794', accent: '#fcee0a',
    positive: '#00ff9f', negative: '#ff3d00', warn: '#ffb300', series: ['#fcee0a', '#0066ff', '#ff3d00', '#00e5ff', '#ffb300', '#8a96a3'] },
  { id: 'tron', name: 'Tron grid (widget)', source: 'widget', ground: '#000000', text: '#d8f6ff', muted: '#5fb7c9', accent: '#00e5ff',
    positive: '#5bff9c', negative: '#ff3d5a', warn: '#ffd27a', series: ['#00e5ff', '#ff8a00', '#1e88ff', '#9fd8e6', '#ffd27a', '#3f8796'] },
  { id: 'blueprint', name: 'Midnight blueprint (widget)', source: 'widget', ground: '#0a1838', text: '#e6eefb', muted: '#6f84a8', accent: '#3f7cff',
    positive: '#4fd18b', negative: '#ff6b5e', warn: '#ffcc66', series: ['#3f7cff', '#e8744a', '#9cc2ff', '#ffb899', '#8a9bb8', '#566a8d'] },
  { id: 'arctic-glass', name: 'Arctic glass (widget)', source: 'widget', ground: '#0b141c', text: '#ffffff', muted: '#7c93a6', accent: '#4f8dff',
    positive: '#5ad19a', negative: '#ff6b6b', warn: '#ffd27a', series: ['#4f8dff', '#ff7b5c', '#bcd6ff', '#ffc2ad', '#b8c4ce', '#62788b'] },
  { id: 'ember', name: 'Ember (widget)', source: 'widget', ground: '#0d0907', text: '#f0e6df', muted: '#8a7a70', accent: '#ff7a3d',
    positive: '#7fd18b', negative: '#ff4a4a', warn: '#ffcc4d', series: ['#ff7a3d', '#5f7dff', '#c9ced3', '#ffb38a', '#8a9bff', '#8a7a70'] },
  { id: 'amber-terminal', name: 'Amber terminal (widget)', source: 'widget', ground: '#0a0700', text: '#ffe6bf', muted: '#a8853f', accent: '#ffcc4d',
    positive: '#7fd17f', negative: '#ff5a3c', warn: '#ff9a3c', series: ['#ffcc4d', '#8fb0ff', '#ff9a3c', '#ffe6bf', '#5f7dff', '#a3865a'] },
  // New: Blade Runner, Cyberpunk, VS Code, Bloomberg Terminal.
  { id: 'blade-runner-2049', name: 'Blade Runner 2049 (sodium haze)', source: 'new', ground: '#0c0805', text: '#ffe9cc', muted: '#b89c7c', accent: '#ff8a1f',
    positive: '#33d9c6', negative: '#ff5470', warn: '#ffd166', series: ['#ff8a1f', '#2fd6c3', '#ffd166', '#c99bff', '#ff5470', '#8f8274'] },
  { id: 'blade-runner-spinner', name: 'Blade Runner (spinner lights)', source: 'new', ground: '#03060d', text: '#dbe9ff', muted: '#7d8fb0', accent: '#2f7bff',
    positive: '#2fe0a0', negative: '#ff2e4c', warn: '#ff9e2c', series: ['#2f7bff', '#00d5ff', '#ff9e2c', '#ff2e4c', '#9b7bff', '#7d8fb0'] },
  { id: 'blade-runner-tyrell', name: 'Blade Runner (Tyrell gold)', source: 'new', ground: '#0a0604', text: '#f5e1b8', muted: '#a68a5c', accent: '#e8a33d',
    positive: '#7fc8a9', negative: '#d9534f', warn: '#ffd27a', series: ['#e8a33d', '#3fa7d6', '#d9534f', '#f5e1b8', '#8e6fd8', '#a68a5c'] },
  { id: 'cyberpunk-2077', name: 'Cyberpunk 2077 (Night City)', source: 'new', ground: '#0a0a12', text: '#e6f7ff', muted: '#8892b0', accent: '#00f0ff',
    positive: '#00ff9f', negative: '#ff003c', warn: '#fcee0a', series: ['#00f0ff', '#fcee0a', '#ff003c', '#b026ff', '#00ff9f', '#8892b0'] },
  { id: 'cyberpunk-netrunner', name: 'Cyberpunk (netrunner magenta)', source: 'new', ground: '#0d0221', text: '#f1e9ff', muted: '#9a86c2', accent: '#ff2a6d',
    positive: '#05d9e8', negative: '#ff6b35', warn: '#f9c80e', series: ['#ff2a6d', '#05d9e8', '#f9c80e', '#a06cff', '#d1f7ff', '#9a86c2'] },
  { id: 'vscode-dark-plus', name: 'VS Code Dark+', source: 'new', ground: '#1e1e1e', text: '#d4d4d4', muted: '#858585', accent: '#3794ff',
    positive: '#89d185', negative: '#f14c4c', warn: '#cca700', series: ['#3794ff', '#ce9178', '#4ec9b0', '#c586c0', '#dcdcaa', '#9cdcfe'] },
  { id: 'vscode-dark-modern', name: 'VS Code Dark Modern', source: 'new', ground: '#1f1f1f', text: '#cccccc', muted: '#9d9d9d', accent: '#4daafc',
    positive: '#2ea043', negative: '#f85149', warn: '#cca700', series: ['#4daafc', '#ce9178', '#4ec9b0', '#c586c0', '#dcdcaa', '#9d9d9d'] },
  { id: 'vscode-high-contrast', name: 'VS Code High Contrast', source: 'new', ground: '#000000', text: '#ffffff', muted: '#d0d0d0', accent: '#f38518',
    positive: '#89d185', negative: '#f48771', warn: '#ffd700', series: ['#f38518', '#3794ff', '#4ec9b0', '#c586c0', '#dcdcaa', '#9cdcfe'] },
  { id: 'bloomberg-terminal', name: 'Bloomberg Terminal (amber)', source: 'new', ground: '#000000', text: '#ffffff', muted: '#d9a24a', accent: '#ffa028',
    positive: '#4af6c3', negative: '#ff433d', warn: '#ffd84a', series: ['#ffa028', '#4d94ff', '#4af6c3', '#c08cff', '#ffd84a', '#8c8a86'] },
  { id: 'bloomberg-launchpad', name: 'Bloomberg Launchpad (navy panels)', source: 'new', ground: '#000814', text: '#f2f5f9', muted: '#f0a64a', accent: '#fb8b1e',
    positive: '#2fd14a', negative: '#ff4040', warn: '#ffe14a', series: ['#fb8b1e', '#2f8cff', '#2fd14a', '#ff5fbf', '#ffe14a', '#8aa0b8'] },
];

const ratioOk = (fg, bg, need) => contrast(fg, bg) >= need;
/** fg moved in OKLCH lightness (hue and chroma kept) until it reaches `need` against every background; light grounds darken it. */
export function ensureContrast(fg, backgrounds, need) {
  const bgs = [].concat(backgrounds);
  if (bgs.every(bg => ratioOk(fg, bg, need))) return fg;
  const [L, C, h] = hexToOklch(fg);
  const darkGround = contrast(bgs[0], '#000000') < contrast(bgs[0], '#ffffff');
  for (const dir of darkGround ? [1, -1] : [-1, 1]) {
    for (let next = L; next >= 0 && next <= 1; next += dir * 0.01) {
      const hex = oklchToHex(next, C, h);
      if (hex && bgs.every(bg => ratioOk(hex, bg, need))) return hex;
    }
  }
  return darkGround ? '#ffffff' : '#000000';
}
const inkOn = colour => contrast('#000000', colour) >= contrast('#ffffff', colour) ? '#000000' : '#ffffff';

/** The 22 dark tokens of a compact theme, every text 4.5:1 and every mark 3:1 on the surfaces they sit on. */
function deriveDark(def) {
  const g = def.ground, tx = def.text;
  const surface = def.surface ?? blend(tx, g, 0.07);
  const surface2 = blend(tx, g, 0.14);
  const onAll = [g, surface, surface2];
  const text = ensureContrast(tx, onAll, 7);
  const accent = ensureContrast(def.accent, onAll, 4.5);
  return {
    ground: g, surface, surface2, rule: blend(tx, g, 0.18), ruleStrong: ensureContrast(blend(tx, g, 0.45), surface, 3),
    text, muted: ensureContrast(def.muted, onAll, 4.5), accent, accentInk: inkOn(accent),
    positive: ensureContrast(def.positive, surface, 3), positiveText: ensureContrast(def.positive, onAll, 4.5),
    negative: ensureContrast(def.negative, surface, 3), negativeText: ensureContrast(def.negative, onAll, 4.5),
    neutral: ensureContrast(def.muted, surface, 3), warn: ensureContrast(def.warn, surface, 3), warnText: ensureContrast(def.warn, onAll, 4.5),
    ...Object.fromEntries(def.series.map((c, i) => [`series${i + 1}`, ensureContrast(c, surface, 3)])),
  };
}
/** The light tokens: the theme's hues on neutral light surfaces, darkened where they would be too pale on white. */
function deriveLight(def) {
  const ground = '#f4f4f2', surface = '#ffffff', surface2 = '#ebebe9';
  const onAll = [ground, surface, surface2];
  const accent = ensureContrast(def.accent, onAll, 4.5);
  return {
    ground, surface, surface2, rule: '#e0e0de', ruleStrong: '#85857f', text: '#141414', muted: '#5a5a58', accent, accentInk: inkOn(accent),
    positive: ensureContrast(def.positive, surface, 3), positiveText: ensureContrast(def.positive, onAll, 4.5),
    negative: ensureContrast(def.negative, surface, 3), negativeText: ensureContrast(def.negative, onAll, 4.5),
    neutral: '#9a9a98', warn: ensureContrast(def.warn, surface, 3), warnText: ensureContrast(def.warn, onAll, 4.5),
    ...Object.fromEntries(def.series.map((c, i) => [`series${i + 1}`, ensureContrast(c, surface, 3)])),
  };
}
export function deriveColours(def) {
  if (!Array.isArray(def.series) || def.series.length !== 6) throw new Error(`colour theme ${def.id}: needs six series colours`);
  return { dark: deriveDark(def), light: deriveLight(def) };
}

/**
 * Every colour theme the menu offers: the four design-system palettes (tuned to every limit) first, then the
 * derived ones. Each: { id, name, source, colours: { dark, light } }.
 */
export function colourThemes(tokens) {
  // The app's themes are PALETTES entries (app: true, tuned by scripts/design-themes.mjs); their untuned definitions
  // are left out of the derived list so each theme appears once, as the app ships it.
  return [
    ...Object.entries(tokens.PALETTES).map(([id, p]) => ({ id: `palette-${id}`, name: `${p.name} (${p.app ? 'app' : 'design system'})`, source: 'palette',
      colours: { dark: { ...p.dark }, light: { ...p.light } } })),
    ...COLOUR_THEME_DEFS.filter(def => !tokens.PALETTES[def.id]?.app)
      .map(def => ({ id: def.id, name: def.name, source: def.source, colours: deriveColours(def) })),
  ];
}

/** A one-line report of the colour-blind measures for the analyst bands and gains / losses (dark theme). */
export function themeChecks(colours, band = 0.4) {
  const t = colours.dark;
  const minDE = (a, b) => Math.min(...VISION.map(v => deltaE(a, b, v)));
  const bands = [t.series2, t.neutral, t.negative].map(c => blend(c, t.surface, band));
  const bandDE = Math.min(minDE(bands[0], bands[1]), minDE(bands[1], bands[2]), minDE(bands[0], bands[2]));
  const stateDE = minDE(t.positiveText, t.negativeText);
  return `text and marks pass; colour-blind: rating bands ${bandDE.toFixed(1)} dE (aim 8), gain/loss text ${stateDE.toFixed(1)} dE (aim 6)`;
}
