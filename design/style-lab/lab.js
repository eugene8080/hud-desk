// HUD Desk phone style lab (design exploration, 2026-11-30).
//
// Draws HUD Desk's phone page (the page inside the Even Realities app) from invented data in four
// directions, lets the lab controls change each direction's tokens, measures the frames (contrast,
// tap targets, type sizes, overflow at 360 px) and exports the chosen tokens.
//
// Why innerHTML: every string drawn here is a constant in this file (invented data, no input from a
// network or a user), so building the frames as HTML strings is safe and keeps the templates short.
// The lab makes no network requests; images and the font are files next to this one.
'use strict';

const STORE_KEY = 'hud-desk-style-lab-v1';

// ---- Fonts: the catalogue, the G2 bitmap drawing and the pickers are in fonts.js -------------------
// A direction keeps three choices (font ids from fonts.js): head, body and values ('auto' = as the
// direction draws its values), and the pixel scale of a G2 bitmap heading (hscale) and values (vscale).
// Departure Mono (local:departure) as the heading font snaps the heading sizes to its 11 px grid.
const isPixelHead = id => fontId(S.dirs[id].head) === 'local:departure';

// ---- The four directions ---------------------------------------------------------------------
// presets: a single accent, or one per theme ({ light, dark }) where the direction has both.
const DIRS = {
  a: {
    letter: 'A', name: 'Phosphor terminal', themes: ['dark'], second: false, corner: 'Corner radius',
    lead: 'The glasses’ own look, as on the website: black, one phosphor colour, Departure Mono headings. Everything you can tap is an outlined box; a selection is drawn inverse, as a terminal draws it. Usage is a block meter. Text, muted text and lines are mixed from the accent, so Amber or White retints the whole page.',
    pros: ['Unmistakably HUD Desk: the phone, the glasses and the website look like one product.', 'Inverse selection is the clearest “this one is on” signal of the four.'],
    cons: ['One hue for everything: hierarchy comes only from size and boxes; long Settings pages get tiring.', 'Departure Mono is sharp only at 11, 22 and 33 px, which fixes the heading sizes.'],
    presets: [{ name: 'G2 green', accent: '#00ff00' }, { name: 'Amber', accent: '#ffb000' }, { name: 'White', accent: '#e8f1ff' }],
    defaults: { theme: 'dark', preset: 0, custom: '#00ff00', custom2: '#00ff00', head: 'local:departure', body: 'sys:sans', values: 'auto', hscale: 2, vscale: 1, density: 'comfortable', radius: 0, scan: true, lens: true, type: { base: 16, ratio: 1.25, over: {} } },
  },
  b: {
    letter: 'B', name: 'Grouped cards', themes: ['light', 'dark'], second: false, corner: 'Corner radius',
    lead: 'Calm and plain, the Weather plugin’s approach: a title above each group, rows split by hairlines, grey values with a chevron, one accent used only for state (switches, ticks, the selected tab). Light and dark.',
    pros: ['The easiest to read and to scan; every row works the same way.', 'Grows to many settings without getting messy.'],
    cons: ['The least distinctive: it could be any well-made app.', 'Nothing in it says “glasses”.'],
    presets: [{ name: 'Green', light: '#0b7d50', dark: '#3ddc97' }, { name: 'Blue', light: '#1f5fd6', dark: '#7aa7ff' }, { name: 'Ink', light: '#15181d', dark: '#f1f3f6', neutral: true }, { name: 'Plum', light: '#7b3fb8', dark: '#c59bff' }],
    defaults: { theme: 'light', preset: 0, custom: '#0b7d50', custom2: '#0b7d50', head: 'sys:sans', body: 'sys:sans', values: 'auto', hscale: 2, vscale: 1, density: 'comfortable', radius: 16, scan: false, lens: true, type: { base: 16, ratio: 1.25, over: {} } },
  },
  c: {
    letter: 'C', name: 'HUD panels', themes: ['dark'], second: true, corner: 'Corner cut',
    lead: 'An instrument panel with its own palette, after the avionics convention: magenta for what you select, green for what is engaged (connected, on, used), amber for a warning (a meter past 80 %). Condensed caps headings, cut corners, scale ticks on the meters.',
    pros: ['Confident and memorable; the two accents carry meaning, not decoration.', 'Meters read like gauges.'],
    cons: ['The busiest of the four; caps headings at 13 px are small.', 'Cut corners need clip-path layers: more CSS to keep.'],
    presets: [{ name: 'Avionics', accent: '#ff4fd8', accent2: '#3cf08a' }, { name: 'Ember', accent: '#ff7a3d', accent2: '#3cf08a' }, { name: 'Violet', accent: '#b48cff', accent2: '#7fe3ff' }],
    defaults: { theme: 'dark', preset: 0, custom: '#ff4fd8', custom2: '#3cf08a', head: 'sys:cond', body: 'sys:sans', values: 'auto', hscale: 2, vscale: 1, density: 'comfortable', radius: 12, scan: false, lens: true, type: { base: 16, ratio: 1.25, over: {} } },
  },
  d: {
    letter: 'D', name: 'Lens (proposal)', themes: ['light', 'dark'], second: false, corner: 'Corner radius',
    lead: 'The quiet look of the Even app itself, plus one device that carries information: a value the glasses show too is printed as a lens chip in monospace green. You see at a glance which settings change the glasses. The accent colours only the phone’s own controls: a soft tint of it marks the selection on light, the accent filled on dark.',
    pros: ['As calm and readable as B, with an identity that comes from the product.', 'Sits naturally inside the Even app; the green appears only where it means “on your glasses”.'],
    cons: ['Two visual languages on one page: the chips must stay strictly for shared values.', 'Light by default; the website is dark.'],
    // One shade per theme: darker on light (text and pill on white), lighter on dark (text on the dark
    // card, black label on the fill). Before 2026-12-01 every dark shade here was near-white (#f2f2f2,
    // #c9d1dc), so D dark had no visible accent choice.
    presets: [
      { name: 'Lens green', light: '#0d6b3b', dark: '#5fd38d' },
      { name: 'Teal', light: '#0a6b6b', dark: '#4fd1c5' },
      { name: 'Blue', light: '#1d5bd0', dark: '#7aa7ff' },
      { name: 'Violet', light: '#6a3fc2', dark: '#b89cff' },
      { name: 'Coral', light: '#b23c25', dark: '#ff8a70' },
      { name: 'Amber', light: '#8a5300', dark: '#f5b942' },
      { name: 'Ink', light: '#121212', dark: '#f2f2f2', neutral: true },
      { name: 'Graphite', light: '#3a4250', dark: '#c9d1dc', neutral: true },
    ],
    accentNote: 'Green chips always mean “the glasses show this”; the accent colours only the phone’s own controls (selection, switches, buttons), so Ink or Graphite is a fine neutral choice.',
    defaults: { theme: 'light', preset: 0, custom: '#0d6b3b', custom2: '#0d6b3b', head: 'sys:sans', body: 'sys:sans', values: 'auto', hscale: 2, vscale: 1, density: 'comfortable', radius: 20, scan: false, lens: true, type: { base: 16, ratio: 1.2, over: {} } },
  },
};
const DIR_IDS = Object.keys(DIRS);
const SHORT = { a: 'Phosphor', b: 'Cards', c: 'HUD', d: 'Lens' };

// ---- Type scale ------------------------------------------------------------------------------------
// Four steps from a base (the body size) and a ratio: small = base / ratio, body = base,
// heading = base x ratio, largest = base x ratio^2, each rounded to 0.5 px; a step can be set on its
// own (an override). What each step is used for differs by direction (ROLES).
const STEP_KEYS = ['s4', 's3', 's2', 's1'];
const ROLES = {
  a: { s4: ['Numbers', 'usage readouts'], s3: ['Title and headings', 'page title, card titles'], s2: ['Body', 'rows, controls, fields'], s1: ['Small', 'notes, captions, tab labels'] },
  b: { s4: ['Title', 'page title'], s3: ['Section heading', 'card titles, usage numbers'], s2: ['Body', 'rows, controls, fields'], s1: ['Small', 'notes, captions, tab labels'] },
  c: { s4: ['Numbers', 'usage readouts'], s3: ['Title', 'page title'], s2: ['Body', 'rows, controls, fields'], s1: ['Small', 'notes, captions, caps card titles, tabs, segments'] },
  d: { s4: ['Title', 'page title'], s3: ['Section heading', 'card titles, usage numbers'], s2: ['Body', 'rows, controls, fields'], s1: ['Small', 'notes, captions, tab labels, lens chips'] },
};
const half = v => Math.round(v * 2) / 2;
function typeSteps(id) {
  const t = S.dirs[id].type;
  const steps = { s1: half(t.base / t.ratio), s2: half(t.base), s3: half(t.base * t.ratio), s4: half(t.base * t.ratio * t.ratio) };
  for (const k of STEP_KEYS) if (typeof t.over?.[k] === 'number') steps[k] = t.over[k];
  // Departure Mono is sharp only on its 11 px grid: the two heading steps snap to 11, 22, 33...
  if (isPixelHead(id)) {
    steps.s3 = Math.max(11, Math.round(steps.s3 / 11) * 11);
    steps.s4 = Math.max(steps.s3 + 11, Math.round(steps.s4 / 11) * 11);
  }
  return steps;
}

// ---- Glasses preview scenes (img/scenes: our own soft SVG paintings) -------------------------------
// scrim: the dark tint over the scene, so the green text keeps 4.5:1 on its brightest part (checked).
const SCENES = {
  // Measured in the lab (95th-percentile luminance of each painting): the least tint that keeps 4.5:1 is
  // 0.594 (office), 0.540 (cafe) and 0.512 (street).
  office: { label: 'Office', scrim: 0.6 },
  cafe: { label: 'Cafe', scrim: 0.55 },
  street: { label: 'Street', scrim: 0.52 },
  plain: { label: 'Plain dark', scrim: 0 },
};

// ---- Invented data (no real people, mail or machines) ------------------------------------------
const MODULES = [['coding', 'Coding'], ['email', 'Email'], ['chat', 'Messaging'], ['reader', 'Reader'], ['ai', 'AI Chat']];
const LENS = {
  coding: ['01-coding-list.png', 'Coding list'], email: ['07-email.png', 'Email'], chat: ['09-messaging.png', 'Messaging'],
  reader: ['12-reader-list.png', 'Reader'], ai: ['14-ai-chat-list.png', 'AI Chat'],
};
const WORKSPACES = [['website', 2], ['docs', 1], ['orca-glass', 2], ['sample-app', 2], ['archive', 1]];
const RESETS = {
  computer: ['Resets Fri 9:00', 'Resets Mon 9:00', 'Resets Dec 3'],
  phone: ['Resets Fri 18:00', 'Resets Mon 18:00', 'Resets Dec 4'],
  absolute: ['In 3 h 12 min', 'In 2 d 5 h', 'In 3 d 1 h'],
};
const USAGE = [
  ['Codex', [[18, '5-hour', 0], [35, 'Weekly', 1]]],
  ['Claude', [[12, '5-hour', 0], [28, 'Weekly', 1]]],
  ['Cursor', [[84, 'Monthly', 2]]],
];
const PROVIDERS = [
  { id: 'local', name: 'Ollama', model: 'qwen3:32b', where: 'local', key: 'phone', note: 'Web search uses ollama.com credits (pay per use).' },
  { id: 'claude', name: 'Claude', model: 'sonnet', where: 'cloud' },
  { id: 'codex', name: 'Codex', model: 'Auto (Codex chooses)', where: 'cloud', note: 'Your Codex account may not have every listed model.' },
  { id: 'cursor', name: 'Cursor', model: 'auto', where: 'cloud' },
  { id: 'openrouter', name: 'OpenRouter', model: 'DeepSeek V3', where: 'cloud', key: 'file', note: 'Web search through OpenRouter costs extra.' },
  { id: 'gemini', name: 'Gemini', model: 'gemini-flash-lite-latest', where: 'cloud', key: 'phone' },
];
const NETWORKS = ['WhatsApp', 'Signal', 'Telegram', 'Messenger'];
const LABELS = [['inbox', 'Inbox', 12], ['primary', 'Primary', 4], ['updates', 'Updates', 31], ['travel', 'Travel', 2], ['receipts', 'Receipts', 0]];
const DOCS = [
  { t: 'Northwind Shoals fact sheet', meta: 'PDF, Marker (local), 09:04', read: false, actions: ['Convert…', 'Delete'] },
  { t: 'How tide tables work', meta: 'Web article, yesterday', read: true, actions: ['Fetch again', 'Delete'] },
  { t: 'Notes from the harbour office', meta: 'Text, Monday', read: true, actions: ['Delete'] },
];
const CHATS = [['Weekend plan for Lisbon', 'Claude'], ['Explain the fact sheet', 'Ollama'], ['Reply ideas for Jo', 'Gemini']];

const DEFAULT_UI = {
  module: 'coding', conn: false, key: false, sessions: 'all', wsOpen: true, wsAll: false,
  ws: { website: true, docs: false, 'orca-glass': true, 'sample-app': false, archive: false },
  reset: 'computer', halo: false, ink: 12, prov: 'local',
  web: { local: true, claude: true, codex: true, cursor: true, openrouter: false, gemini: true },
  nets: { WhatsApp: true, Signal: true, Telegram: false, Messenger: true }, translate: true,
  mailbox: 'work', labels: { inbox: true, primary: false, updates: false, travel: true, receipts: false },
};

// ---- State -------------------------------------------------------------------------------------
const clone = value => JSON.parse(JSON.stringify(value));
function freshState() {
  return {
    dir: 'a', view: 'one', screens: 'both', widths: 'both', exportFmt: 'css', scene: 'office', phoneWidth: 'fit',
    dirs: Object.fromEntries(DIR_IDS.map(id => [id, clone(DIRS[id].defaults)])),
    ui: clone(DEFAULT_UI),
  };
}
function loadState() {
  const state = freshState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      for (const k of ['dir', 'view', 'screens', 'widths', 'exportFmt', 'scene', 'phoneWidth']) if (typeof saved[k] === 'string') state[k] = saved[k];
      for (const id of DIR_IDS) {
        const d = saved.dirs?.[id];
        if (!d) continue;
        // A saved direction from before the text-size sliders has no type: keep the default one.
        const type = { ...clone(DIRS[id].defaults.type), ...(d.type || {}) };
        type.over = { ...(d.type?.over || {}) };
        Object.assign(state.dirs[id], d, { type });
        // Font choices saved before the pickers ('pixel', 'sans', ...) or no longer known fall back.
        for (const role of ['head', 'body']) state.dirs[id][role] = fontId(state.dirs[id][role]) ?? DIRS[id].defaults[role];
        state.dirs[id].values = fontId(state.dirs[id].values ?? 'auto') ?? 'auto';
      }
      if (saved.ui) Object.assign(state.ui, saved.ui);
    }
  } catch (error) {
    console.warn('style lab: saved state ignored', error);
  }
  // URL parameters win (for screenshots): ?dir=b&theme=light&view=all&screens=home&widths=412&chrome=0
  const q = new URLSearchParams(location.search);
  if (DIRS[q.get('dir')]) state.dir = q.get('dir');
  if (['one', 'all'].includes(q.get('view'))) state.view = q.get('view');
  if (['home', 'settings', 'both'].includes(q.get('screens'))) state.screens = q.get('screens');
  if (['both', '412'].includes(q.get('widths'))) state.widths = q.get('widths');
  const theme = q.get('theme');
  if (theme && DIRS[state.dir].themes.includes(theme)) state.dirs[state.dir].theme = theme;
  if (MODULES.some(([id]) => id === q.get('module'))) state.ui.module = q.get('module');
  if (SCENES[q.get('scene')]) state.scene = q.get('scene');
  if (['fit', '360', '412'].includes(q.get('pw'))) state.phoneWidth = q.get('pw');
  if (q.get('controls') === '1') document.body.classList.add('controls-open');
  if (!SCENES[state.scene]) state.scene = 'office';
  if (!['fit', '360', '412'].includes(state.phoneWidth)) state.phoneWidth = 'fit';
  if (q.get('chrome') === '0') document.body.classList.add('bare');
  // ?zoom=2: for a capture browser that renders at half scale (Orca's embedded browser here), so the
  // saved picture has one image pixel per CSS pixel.
  const zoom = Number(q.get('zoom'));
  if (zoom >= 0.5 && zoom <= 4) document.documentElement.style.zoom = String(zoom);
  if (!DIRS[state.dir]) state.dir = 'a';
  return state;
}
const S = loadState();
const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch { /* private mode: not saved */ } };
// A frame's own Home/Settings choice (its header tabs); reset when the screens setting changes.
let flips = {};

// ---- Colour helpers --------------------------------------------------------------------------
function parseColor(text) {
  let m = /^rgba?\(([^)]+)\)$/.exec(text.trim());
  if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
  m = /^color\(srgb ([^)]+)\)$/.exec(text.trim());
  if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
  m = /^#([0-9a-f]{6})$/i.exec(text.trim());
  if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  return null;
}
const toHex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
// WCAG 2 relative luminance and contrast ratio.
function luminance([r, g, b]) {
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// Black or white, whichever reads better on the accent.
function inkFor(hex) {
  const c = parseColor(hex);
  return contrast(c, [0, 0, 0]) >= contrast(c, [255, 255, 255]) ? '#000000' : '#ffffff';
}

// The accent(s) a direction uses now: its preset for the current theme, or the custom colour.
function accents(id) {
  const d = DIRS[id], s = S.dirs[id];
  const preset = s.preset >= 0 ? d.presets[s.preset] : null;
  const accent = preset ? (preset.accent ?? preset[s.theme]) : s.custom;
  const accent2 = d.second ? (preset ? preset.accent2 : s.custom2) : null;
  return { accent, accent2 };
}

// ---- SVG pieces --------------------------------------------------------------------------------
const icon = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const ICON = {
  coding: icon('<path d="M4 6l6 6-6 6"/><path d="M12 18h8"/>'),
  email: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>'),
  chat: icon('<path d="M4 5h16v11H10l-5 4v-4H4z"/>'),
  reader: icon('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h5"/>'),
  ai: icon('<path d="M12 3l2 6.5 6.5 2.5-6.5 2.5L12 21l-2-6.5L3.5 12 10 9.5z"/>'),
  kbd: icon('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
  refresh: icon('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
};
const CHEV = '<svg class="chev" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg>';
const TICK = '<svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M2.5 7.5l3 3 6-7"/></svg>';

// ---- Component templates -----------------------------------------------------------------------
// The key of the frame being drawn: keeps radio groups apart between frames.
let frameKey = '';

function seg(act, items, on, { full = false, label = '' } = {}) {
  return `<div class="seg${full ? ' full' : ''}" role="group" aria-label="${label}">${items.map(([value, text]) =>
    `<button type="button" class="seg-i${value === on ? ' on' : ''}" aria-pressed="${value === on}" data-act="${act}" data-v="${value}">${text}</button>`).join('')}</div>`;
}
function pick(label, value, { act = 'none', v = '', expanded, mirror = false } = {}) {
  const exp = expanded === undefined ? '' : ` aria-expanded="${expanded}"`;
  return `<button type="button" class="row row-pick" data-act="${act}" data-v="${v}"${exp}><span class="row-l">${label}</span>${value ? `<span class="row-v${mirror ? ' mirror' : ''}">${value}</span>` : ''}${CHEV}</button>`;
}
function toggle(label, act, on, v = '') {
  return `<label class="row row-sw"><span class="row-l">${label}</span><span class="sw"><input type="checkbox" role="switch" data-act="${act}" data-v="${v}"${on ? ' checked' : ''}><i aria-hidden="true"></i></span></label>`;
}
function check(act, v, label, on, { n = null, radio = false, tag = '' } = {}) {
  const type = radio ? `radio" name="${act}-${frameKey}` : 'checkbox';
  return `<label class="check${radio ? ' radio' : ''}"><input type="${type}" data-act="${act}" data-v="${v}"${on ? ' checked' : ''}><span class="box">${TICK}</span><span class="check-t">${label}</span>${n === null ? '' : `<span class="check-n">${n}</span>`}${tag ? `<span class="tag">${tag}</span>` : ''}</label>`;
}
function card(title, body, { cls = '', right = '' } = {}) {
  const head = title ? `<header class="card-h"><h2 class="card-t head-font">${title}</h2>${right}</header>` : '';
  return `<section class="card${cls ? ' ' + cls : ''}"><div class="card-in">${head}<div class="card-b">${body}</div></div></section>`;
}
const note = text => `<p class="note">${text}</p>`;
const iconButton = (svg, label, act = 'none') => `<button type="button" class="icon-btn" data-act="${act}" aria-label="${label}" title="${label}">${svg}</button>`;

// ---- Screens -----------------------------------------------------------------------------------
const U = () => S.ui;

function header(page) {
  const ui = U();
  return `<header class="ph-head">
    <div class="brand"><h1 class="brand-name head-font">HUD Desk</h1><span class="ver">1.0.145</span></div>
    <div class="head-nav">
      <button type="button" class="icon-btn${ui.key ? ' on' : ''}" data-act="key" aria-pressed="${ui.key}" aria-label="Use a Bluetooth keyboard" title="Use a Bluetooth keyboard">${ICON.kbd}</button>
      ${seg('page', [['home', 'Home'], ['settings', 'Settings']], page, { label: 'Page' })}
    </div>
  </header>`;
}
// Direction D's legend: a lens chip means the glasses show this value too.
const mirrorKey = () => '<p class="mirror-key"><i>Terminus 6x12</i><span>A green chip: your glasses show this value too.</span></p>';

function connection() {
  const ui = U();
  const row = `<button type="button" class="disclose" data-act="conn" aria-expanded="${ui.conn}"><i class="dot ok" aria-hidden="true"></i><span class="disclose-t">Connected to your PC</span><span class="meta">42 ms</span>${CHEV}</button>`;
  const form = ui.conn ? `<div class="disclose-b">
      <label class="field"><span class="field-l">Pairing code (run <code>npm run pair</code> on your PC)</span><input class="inp" placeholder="Paste the code" autocomplete="off"></label>
      <label class="field"><span class="field-l">Bridge address (optional)</span><input class="inp" placeholder="https://your-pc.your-tailnet.ts.net:8443" autocomplete="off"></label>
      <div class="btns"><button type="button" class="btn">Save and reconnect</button><button type="button" class="btn sec">Try the demo</button></div>
    </div>` : '';
  return card('', row + form, { cls: 'conn' });
}

// The glasses' text as see-through light over a scene (transparent capture over a drawn background).
function lensStrip() {
  const [file, caption] = LENS[U().module];
  const scene = SCENES[S.scene];
  return `<figure class="lens" data-scene="${S.scene}" style="--scrim:${scene.scrim}"><figcaption class="lens-bar"><span>On your glasses</span><b>${caption}</b></figcaption><div class="lens-view"><img src="img/glasses/${file}" width="576" height="288" alt="What the glasses show: ${caption}, over ${scene.label.toLowerCase()}"></div></figure>`;
}

function moduleTabs() {
  return `<nav class="mods" aria-label="Module">${MODULES.map(([id, text]) =>
    `<button type="button" class="mod${id === U().module ? ' on' : ''}" aria-pressed="${id === U().module}" data-act="module" data-v="${id}">${ICON[id]}<span>${text}</span></button>`).join('')}</nav>`;
}

const HOME = {
  coding() {
    const ui = U();
    const chosen = WORKSPACES.filter(([name]) => ui.ws[name]).length;
    const summary = ui.wsAll ? 'All workspaces' : `${chosen} of ${WORKSPACES.length}`;
    const list = ui.wsOpen ? check('wsall', 'all', 'All workspaces', ui.wsAll) +
      WORKSPACES.map(([name, n]) => check('ws', name, name, !ui.wsAll && ui.ws[name], { n })).join('') : '';
    const filters = card('Filters',
      `<div class="field"><span class="field-l">Sessions</span>${seg('sessions', [['all', 'All'], ['orca', 'Orca'], ['outside', 'Outside Orca']], ui.sessions, { full: true, label: 'Sessions' })}</div>` +
      pick('Agent', 'All coding sessions (7)', { mirror: true }) +
      pick('Workspace', summary, { act: 'wsopen', expanded: ui.wsOpen, mirror: true }) + list +
      note('The glasses’ session list uses the same filters.'));
    const meters = USAGE.map(([name, rows]) => `<div class="prov-usage"><p class="sub">${name}</p>${rows.map(([pct, label, r]) =>
      `<div class="meter"><div class="meter-top"><span class="meter-n">${pct}%</span><span class="meter-l">${label}</span><span class="meter-r">${RESETS[ui.reset][r]}</span></div><div class="bar${pct >= 80 ? ' hot' : ''}" role="img" aria-label="${pct}% used"><i style="--v:${pct}%"></i></div></div>`).join('')}</div>`).join('');
    const usage = card('Usage',
      `<div class="field"><span class="field-l">Show reset times as</span>${seg('reset', [['computer', 'PC time'], ['phone', 'Phone time'], ['absolute', 'Time left']], ui.reset, { full: true, label: 'Show reset times as' })}</div>` +
      `<div class="meters">${meters}</div>`, { right: iconButton(ICON.refresh, 'Refresh usage') });
    const reply = card('Reply',
      note('To <b>Polish search UI</b> in website, Cursor') +
      `<label class="field"><span class="field-l">Message</span><textarea class="inp" rows="3" placeholder="Type, or use your keyboard’s microphone"></textarea></label>` +
      `<div class="btns"><button type="button" class="btn block">Review message</button></div>`);
    return filters + usage + reply;
  },
  email() {
    const ui = U();
    const box = card('Mailbox',
      check('mailbox', 'work', 'sam@example.com', ui.mailbox === 'work', { radio: true, tag: 'Gmail' }) +
      check('mailbox', 'home', 'sam.lee@example.org', ui.mailbox === 'home', { radio: true, tag: 'IMAP' }) +
      note('The glasses show one mailbox at a time.'));
    const labels = card('Labels',
      `<label class="field"><span class="field-l">Search labels</span><input class="inp" type="search" placeholder="Type a label name" autocomplete="off"></label>` +
      LABELS.map(([id, name, n]) => check('label', id, name, ui.labels[id], { n })).join('') +
      note('The glasses’ email list uses the same labels.'));
    return box + labels;
  },
  chat() {
    const ui = U();
    return card('Networks', NETWORKS.map(name => check('net', name, name, ui.nets[name])).join('') +
      toggle('Translate to English', 'translate', ui.translate) +
      note('Translation runs on your PC’s local model.'));
  },
  reader() {
    const add = card('Add to Reader',
      `<label class="field"><span class="field-l">Paste a link or text</span><textarea class="inp" rows="3" placeholder="https://…"></textarea></label>` +
      `<div class="btns"><button type="button" class="btn">Add to Reader</button><button type="button" class="btn sec">Choose file</button></div>` +
      note('PDF, text or Markdown, up to 50 MB.'));
    const docs = card('Documents', note('Tap a title to read it on the glasses.') + DOCS.map(doc =>
      `<div class="doc"><button type="button" class="doc-t${doc.read ? ' read' : ''}">${doc.t}</button><span class="note">${doc.meta}</span><div class="btns">${doc.actions.map(a => `<button type="button" class="btn sec">${a}</button>`).join('')}</div></div>`).join(''),
    { right: iconButton(ICON.refresh, 'Refresh documents') });
    return add + docs;
  },
  ai() {
    return card('Recent chats', CHATS.map(([title, engine]) => pick(title, engine)).join('') +
      note('Start a chat on the glasses: Ask AI in a document, an email or a chat, or New chat in AI Chat.'));
  },
};

function home() {
  return connection() + (S.dirs[currentDir].lens ? lensStrip() : '') + moduleTabs() + HOME[U().module]();
}

function providerBlock(p) {
  const ui = U();
  const open = ui.prov === p.id;
  const head = `<button type="button" class="prov-h" data-act="prov" data-v="${p.id}" aria-expanded="${open}"><span class="prov-n">${p.name}</span><span class="prov-m">${p.model}</span><span class="tag">${p.where}</span>${CHEV}</button>`;
  if (!open) return `<div class="prov">${head}</div>`;
  const key = p.key ? `<div class="field"><span class="field-l">API key</span><div class="key"><span class="key-mask" role="img" aria-label="Key saved, hidden">••••••••••••</span><button type="button" class="btn sec">Replace</button>${p.key === 'phone' ? '<button type="button" class="btn sec">Remove</button>' : ''}</div></div>` +
    note(p.key === 'phone' ? 'Saved from this phone.' : 'Stored on your PC in a key file.') : '';
  return `<div class="prov">${head}<div class="prov-b">${pick('Model', p.model)}${toggle('Web search', 'web', ui.web[p.id], p.id)}${key}${p.note ? note(p.note) : ''}</div></div>`;
}

function settings() {
  const ui = U();
  const display = card('Glasses display',
    pick('Menu font', 'Native ~10x27', { mirror: true }) +
    pick('Reader font', 'Terminus 6x12', { mirror: true }) +
    pick('Background', 'Dim replies', { mirror: true }) +
    toggle('Halo around letters', 'halo', ui.halo) +
    `<div class="row"><span class="row-l">App brightness</span><div class="stepper" role="group" aria-label="App brightness"><button type="button" data-act="ink" data-v="-1" aria-label="Dimmer">−</button><output>${ui.ink}</output><button type="button" data-act="ink" data-v="1" aria-label="Brighter">+</button></div></div>` +
    note('The same choices as the long-press menus on the glasses. Background and Halo apply to the pixel fonts.'));
  const ai = card('AI Chat', PROVIDERS.map(providerBlock).join(''));
  const mail = card('Email accounts',
    check('mailbox', 'work', 'sam@example.com', ui.mailbox === 'work', { radio: true, tag: 'Gmail' }) +
    check('mailbox', 'home', 'sam.lee@example.org', ui.mailbox === 'home', { radio: true, tag: 'IMAP' }) +
    note('The glasses show the chosen mailbox; switch it here or on the glasses.'));
  const chat = card('Messaging networks', NETWORKS.map(name => check('net', name, name, ui.nets[name])).join('') +
    toggle('Translate to English', 'translate', ui.translate));
  const reader = card('Reader',
    pick('PDF conversion', 'Marker (local)', { mirror: true }) +
    note('Runs on your PC. Claude and Codex run only when you pick them for one PDF.') +
    pick('Send pages from Chrome', ''));
  const lang = card('Language', pick('Language', 'Automatic (English)', { mirror: true }) + note('The glasses’ menus follow this too.'));
  const help = card('Help', pick('Getting started on your PC', '') + pick('Gestures on the glasses', '') + pick('Diagnostics', ''));
  return display + ai + mail + chat + reader + lang + help;
}

// ---- Frames ------------------------------------------------------------------------------------
let currentDir = 'a';

function frameStyle(id, w) {
  const s = S.dirs[id];
  const { accent, accent2 } = accents(id);
  const t = typeSteps(id);
  // w 'fit': the frame takes the screen's own width (phone view).
  const vars = [`--w:${w === 'fit' ? '100%' : w + 'px'}`, `--accent:${accent}`, `--accent-ink:${inkFor(accent)}`,
    `--font-head:${fontCss(s.head)}`, `--font-body:${fontCss(s.body)}`, ...(fontId(s.values) !== 'auto' ? [`--font-values:${fontCss(s.values)}`] : []),
    `--s1:${t.s1}px`, `--s2:${t.s2}px`, `--s3:${t.s3}px`, `--s4:${t.s4}px`];
  if (accent2) vars.push(`--accent-2:${accent2}`);
  // C turns the corner control into the size of its cut; the others round their corners.
  if (id === 'c') vars.push(`--cut:${Math.max(4, s.radius)}px`);
  else vars.push(`--r:${s.radius}px`, `--r-ctl:${Math.round(s.radius * 0.6)}px`);
  return vars.join(';');
}

function frameHtml({ dir, page, w, slot }) {
  const key = `${dir}-${slot}-${w}`;
  const shown = flips[key] || page;
  const s = S.dirs[dir];
  currentDir = dir;
  frameKey = key;
  const theme = DIRS[dir].themes.includes(s.theme) ? s.theme : DIRS[dir].themes[0];
  const body = header(shown) + (dir === 'd' ? mirrorKey() : '') + (shown === 'home' ? home() : settings());
  return `<figure class="frame" data-key="${key}">
    <figcaption class="frame-cap"><span><b>${DIRS[dir].letter} ${DIRS[dir].name}</b> · ${shown === 'home' ? 'Home' : 'Settings'}${DIRS[dir].themes.length > 1 ? ' · ' + theme : ''}</span><span class="frame-w">${w === 'fit' ? 'fit' : w + ' px'}</span></figcaption>
    <div class="bezel"><div class="ph" data-dir="${dir}" data-theme="${theme}" data-density="${s.density}" data-hf="${isPixelHead(dir) ? 'pixel' : 'other'}" data-hbm="${bitmapOf(s.head) ? 'on' : 'off'}" data-scan="${dir === 'a' && s.scan ? 'on' : 'off'}" data-key="${key}" style="${frameStyle(dir, w)}">${body}</div></div>
  </figure>`;
}

// Phone view (a narrow screen such as Eugene's phone): one frame at a time, at its true CSS width.
const phoneQuery = matchMedia('(max-width: 700px)');
const isPhone = () => phoneQuery.matches;

function frames() {
  if (isPhone()) return frameHtml({ dir: S.dir, page: S.screens === 'settings' ? 'settings' : 'home', w: S.phoneWidth, slot: 'phone' });
  const pages = S.screens === 'both' ? ['home', 'settings'] : [S.screens];
  if (S.view === 'all') {
    // One column per direction, 412 px, Home above Settings.
    return DIR_IDS.map(dir => `<div class="col">${pages.map(page => frameHtml({ dir, page, w: 412, slot: page })).join('')}</div>`).join('');
  }
  const widths = S.widths === '412' ? [412] : [360, 412];
  return pages.flatMap(page => widths.map(w => frameHtml({ dir: S.dir, page, w, slot: page }))).join('');
}

const stage = document.getElementById('stage');
function render() {
  // Keep the scroll position of the stage while frames redraw (the page itself scrolls).
  const y = window.scrollY;
  for (const id of DIR_IDS) for (const role of ['head', 'body', 'values']) ensureGoogleFont(S.dirs[id][role]);
  const focusInStage = stageFocusKey();
  stage.innerHTML = frames();
  paintBitmaps(stage);
  fitFrames();
  window.scrollTo(0, y);
  restoreStageFocus(focusInStage);
  syncControls();
  // Fonts may still be loading on the first draw; measure once they are in.
  document.fonts.ready.then(() => { runChecks(); writeExport(); });
}

// Focus inside a frame survives a redraw: the same control (same frame, data-act and data-v), else the
// control at the same place in the frame's tab order.
const FOCUSABLE = 'button, input, textarea, select, [tabindex]:not([tabindex="-1"])';
function stageFocusKey() {
  const el = document.activeElement;
  if (!el || !stage.contains(el)) return null;
  const ph = el.closest('.ph');
  if (!ph) return null;
  return { key: ph.dataset.key, act: el.dataset.act, v: el.dataset.v ?? '', index: [...ph.querySelectorAll(FOCUSABLE)].indexOf(el) };
}
function restoreStageFocus(k) {
  if (!k) return;
  const ph = stage.querySelector(`.ph[data-key="${k.key}"]`);
  if (!ph) return;
  const same = k.act && k.act !== 'none' ? [...ph.querySelectorAll(`[data-act="${k.act}"]`)].find(el => (el.dataset.v ?? '') === k.v) : null;
  (same || ph.querySelectorAll(FOCUSABLE)[k.index])?.focus({ preventScroll: true });
}

// A frame wider than the phone's screen (412 on a 390 px phone) is shrunk to fit with a transform, so
// the page never scrolls sideways; its layout stays 412 px wide and the caption says the shown scale.
// The checks divide their measurements by that scale, so tap targets are judged at true size.
function fitFrames() {
  for (const frame of stage.querySelectorAll('.frame')) {
    const bezel = frame.querySelector('.bezel'), ph = frame.querySelector('.ph');
    ph.style.transform = ''; bezel.style.height = ''; bezel.style.width = ''; bezel.style.margin = '';
    const room = isPhone() ? stage.clientWidth : Infinity;
    const k = Math.min(1, room / ph.offsetWidth);
    // Narrower than the screen (360 on a 390 px phone): centred at its own width.
    if (isPhone() && ph.offsetWidth < room) { bezel.style.width = `${ph.offsetWidth}px`; bezel.style.margin = '0 auto'; }
    if (k < 1) {
      ph.style.transform = `scale(${k})`;
      ph.style.transformOrigin = '0 0';
      bezel.style.width = `${room}px`;
      bezel.style.height = `${Math.ceil(ph.offsetHeight * k)}px`;
    }
    frame.querySelector('.frame-w').textContent = `${ph.offsetWidth} px` + (k < 1 ? `, shown at ${Math.round(k * 100)} %` : '');
  }
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { fitFrames(); runChecks(); }, 150); });
phoneQuery.addEventListener('change', () => { flips = {}; render(); });

// ---- Phone interactions (shared state: every frame shows the same choices) -------------------
stage.addEventListener('click', event => {
  const el = event.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const ui = U(), act = el.dataset.act, v = el.dataset.v;
  const frame = el.closest('.ph');
  switch (act) {
    case 'page': flips[frame.dataset.key] = v; break;
    case 'key': ui.key = !ui.key; break;
    case 'module': ui.module = v; break;
    case 'conn': ui.conn = !ui.conn; break;
    case 'sessions': ui.sessions = v; break;
    case 'wsopen': ui.wsOpen = !ui.wsOpen; break;
    case 'reset': ui.reset = v; break;
    case 'prov': ui.prov = ui.prov === v ? '' : v; break;
    case 'ink': ui.ink = Math.max(1, Math.min(15, ui.ink + Number(v))); break;
    default: return;
  }
  save();
  render();
});
stage.addEventListener('change', event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.dataset.act) return;
  const ui = U(), v = input.dataset.v;
  switch (input.dataset.act) {
    case 'wsall': ui.wsAll = input.checked; break;
    case 'ws': ui.ws[v] = input.checked; ui.wsAll = false; break;
    case 'halo': ui.halo = input.checked; break;
    case 'web': ui.web[v] = input.checked; break;
    case 'net': ui.nets[v] = input.checked; break;
    case 'translate': ui.translate = input.checked; break;
    case 'mailbox': ui.mailbox = v; break;
    case 'label': ui.labels[v] = input.checked; break;
    default: return;
  }
  save();
  render();
});

// ---- Lab controls ------------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const dirTabs = $('dir-tabs');
dirTabs.innerHTML = DIR_IDS.map(id => `<button type="button" data-dir="${id}"><b>${DIRS[id].letter}</b><span class="long">${DIRS[id].name}</span><span class="short">${SHORT[id]}</span></button>`).join('');

// Text size: four step rows built once (rebuilding a slider while it is dragged would drop the drag);
// syncControls only updates their labels and values.
$('type-steps').innerHTML = STEP_KEYS.map(k => `<div class="step-row" data-step="${k}">
  <div class="step-head"><label for="step-${k}" class="step-label"></label><output class="step-out" for="step-${k}"></output><button type="button" class="lab-btn small step-reset" data-step="${k}">Reset</button></div>
  <input type="range" id="step-${k}" data-step="${k}" min="10" max="40" step="0.5">
  <p class="step-hint lab-note"></p>
</div>`).join('');
const curType = () => cur().type;
$('type-base').addEventListener('input', e => { curType().base = Number(e.target.value); changed(); });
$('type-ratio').addEventListener('input', e => { curType().ratio = Number(e.target.value); changed(); });
$('type-steps').addEventListener('input', e => {
  const k = e.target.dataset.step;
  if (k && e.target.type === 'range') { curType().over[k] = Number(e.target.value); changed(); }
});
$('type-steps').addEventListener('click', e => {
  const b = e.target.closest('.step-reset');
  if (b) { delete curType().over[b.dataset.step]; changed(); }
});
$('type-reset').addEventListener('click', () => { cur().type = clone(DIRS[S.dir].defaults.type); changed(); });
$('type-all').addEventListener('click', () => { for (const id of DIR_IDS) S.dirs[id].type = clone(cur().type); changed(); });
// Quick starts: a base size with the direction's own ratio, overrides cleared.
$('type-presets').addEventListener('click', e => {
  const b = e.target.closest('button[data-base]');
  if (!b) return;
  cur().type = { base: Number(b.dataset.base), ratio: DIRS[S.dir].defaults.type.ratio, over: {} };
  changed();
});
// Glasses preview scene, the phone view's frame width, and the phone's controls sheet.
$('scene-seg').innerHTML = Object.entries(SCENES).map(([id, sc]) => `<button type="button" data-scene="${id}">${sc.label}</button>`).join('');
$('scene-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.scene = b.dataset.scene; changed(); } });
$('phone-width').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.phoneWidth = b.dataset.pw; flips = {}; changed(); } });

initFontPickers();
// A font that finishes loading (local file or Google) changes widths: measure again.
document.fonts.addEventListener('loadingdone', () => { fitFrames(); runChecks(); writeExport(); });

const cur = () => S.dirs[S.dir];
function changed() { save(); render(); }

dirTabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.dir = b.dataset.dir; flips = {}; changed(); } });
document.querySelector('.lab-view').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.view = b.dataset.view; flips = {}; changed(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('.lab-seg button');
  if (!b) return;
  if (b.dataset.theme) { cur().theme = b.dataset.theme; changed(); }
  else if (b.dataset.density) { cur().density = b.dataset.density; changed(); }
  else if (b.dataset.screens) { S.screens = b.dataset.screens; flips = {}; changed(); }
  else if (b.dataset.widths) { S.widths = b.dataset.widths; changed(); }
  else if (b.dataset.export) { S.exportFmt = b.dataset.export; save(); syncControls(); writeExport(); }
});
$('accent-swatches').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cur().preset = Number(b.dataset.preset); changed(); } });
// A custom colour replaces the preset; the other accent keeps the colour it showed before.
$('accent-pick').addEventListener('input', e => {
  const before = accents(S.dir);
  cur().preset = -1; cur().custom = e.target.value;
  if (before.accent2) cur().custom2 = before.accent2;
  changed();
});
$('accent2-pick').addEventListener('input', e => {
  const before = accents(S.dir);
  cur().preset = -1; cur().custom = before.accent; cur().custom2 = e.target.value;
  changed();
});
// The hex boxes beside the colour pickers: a valid #rrggbb (the # may be left out) applies on Enter or
// when the box loses focus; anything else puts the current colour back.
for (const [box, pick] of [['accent-hex', 'accent-pick'], ['accent2-hex', 'accent2-pick']]) {
  const apply = () => {
    const m = /^#?([0-9a-f]{6})$/i.exec($(box).value.trim());
    if (!m) { syncControls(); return; }
    $(pick).value = `#${m[1].toLowerCase()}`;
    $(pick).dispatchEvent(new Event('input', { bubbles: true }));
  };
  $(box).addEventListener('change', apply);
  $(box).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
}

$('radius').addEventListener('input', e => { cur().radius = Number(e.target.value); changed(); });
$('scan').addEventListener('change', e => { cur().scan = e.target.checked; changed(); });
$('lens').addEventListener('change', e => { cur().lens = e.target.checked; changed(); });
$('reset-dir').addEventListener('click', () => { S.dirs[S.dir] = clone(DIRS[S.dir].defaults); changed(); });
$('copy-export').addEventListener('click', async () => {
  const status = $('copy-status');
  try { await navigator.clipboard.writeText($('export-box').value); status.textContent = 'Copied.'; }
  catch { $('export-box').select(); status.textContent = 'Copy blocked: the text is selected, press Ctrl+C.'; }
});

function syncControls() {
  const d = DIRS[S.dir], s = cur(), { accent, accent2 } = accents(S.dir);
  dirTabs.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.dir === S.dir); b.setAttribute('aria-pressed', String(b.dataset.dir === S.dir)); });
  document.querySelectorAll('.lab-view button').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
  document.querySelectorAll('#ctl-theme button').forEach(b => { b.disabled = !d.themes.includes(b.dataset.theme); b.classList.toggle('on', b.dataset.theme === s.theme); });
  document.querySelectorAll('[data-density]').forEach(b => b.classList.toggle('on', b.dataset.density === s.density));
  document.querySelectorAll('[data-screens]').forEach(b => b.classList.toggle('on', b.dataset.screens === S.screens));
  document.querySelectorAll('[data-widths]').forEach(b => { b.classList.toggle('on', b.dataset.widths === S.widths); b.disabled = S.view === 'all'; });
  document.querySelectorAll('[data-export]').forEach(b => b.classList.toggle('on', b.dataset.export === S.exportFmt));
  // Each swatch shows the colour its preset applies in the theme shown now (runChecks compares it with a
  // frame drawn with that preset).
  const swatch = (p, i) => {
    const color = p.accent ?? p[s.theme];
    const dots = `<i style="background:${color}"></i>${p.accent2 ? `<i style="background:${p.accent2}"></i>` : ''}`;
    return `<button type="button" data-preset="${i}" class="${s.preset === i ? 'on' : ''}" aria-pressed="${s.preset === i}" title="${color}">${dots}${p.name}</button>`;
  };
  const swatchFocus = $('accent-swatches').contains(document.activeElement) ? document.activeElement.dataset.preset : null;
  const listed = d.presets.map((p, i) => [p, i]);
  const neutral = listed.filter(([p]) => p.neutral);
  $('accent-swatches').innerHTML = listed.filter(([p]) => !p.neutral).map(([p, i]) => swatch(p, i)).join('') +
    (neutral.length ? `<span class="swatch-group">Neutral</span>${neutral.map(([p, i]) => swatch(p, i)).join('')}` : '');
  $('accent-note').hidden = !d.accentNote;
  $('accent-note').textContent = d.accentNote || '';
  if (swatchFocus != null) $('accent-swatches').querySelector(`button[data-preset="${swatchFocus}"]`)?.focus();
  $('accent-pick').value = accent;
  if (document.activeElement !== $('accent-hex')) $('accent-hex').value = accent;
  $('ctl-accent2').hidden = !d.second;
  if (accent2) { $('accent2-pick').value = accent2; if (document.activeElement !== $('accent2-hex')) $('accent2-hex').value = accent2; }
  syncFontPickers();
  $('radius').value = String(s.radius); $('radius-out').textContent = `${s.radius} px`; $('radius-label').textContent = d.corner;
  $('ctl-scan').hidden = S.dir !== 'a'; $('scan').checked = !!s.scan; $('lens').checked = !!s.lens;
  // Text size controls.
  const t = s.type, steps = typeSteps(S.dir);
  $('type-base').value = String(t.base); $('type-base-out').textContent = `${t.base} px`;
  $('type-ratio').value = String(t.ratio); $('type-ratio-out').textContent = t.ratio.toFixed(2);
  for (const k of STEP_KEYS) {
    const row = document.querySelector(`.step-row[data-step="${k}"]`);
    const [name, hint] = ROLES[S.dir][k];
    const set = typeof t.over[k] === 'number';
    row.querySelector('.step-label').textContent = name;
    row.querySelector('.step-out').textContent = `${steps[k]} px ${set ? '(set)' : '(auto)'}`;
    const input = row.querySelector('input');
    if (document.activeElement !== input) input.value = String(steps[k]);
    row.querySelector('.step-reset').disabled = !set;
    row.querySelector('.step-hint').textContent = hint + (isPixelHead(S.dir) && (k === 's3' || k === 's4') ? '; pixel font: snapped to 11, 22 or 33 px' : '');
  }
  document.querySelectorAll('#type-presets button').forEach(b => b.classList.toggle('on',
    Number(b.dataset.base) === t.base && t.ratio === DIRS[S.dir].defaults.type.ratio && !Object.keys(t.over).length));
  document.querySelectorAll('#scene-seg button').forEach(b => b.classList.toggle('on', b.dataset.scene === S.scene));
  document.querySelectorAll('#phone-width button').forEach(b => b.classList.toggle('on', b.dataset.pw === S.phoneWidth));
  // Phone: the bottom sheet; PC: the side panel (keys.js toggleControls).
  const sheetOpen = document.body.classList.contains('controls-open'), sideHidden = document.body.classList.contains('side-hidden');
  $('toggle-controls').setAttribute('aria-expanded', String(isPhone() ? sheetOpen : !sideHidden));
  $('toggle-controls').textContent = isPhone() ? (sheetOpen ? 'Close controls' : 'Controls') : (sideHidden ? 'Show controls' : 'Hide controls');
  // Roving tab stops of the button rows (keys.js; not yet loaded on the very first draw).
  if (typeof syncRoving === 'function') syncRoving();
  $('dir-info').innerHTML = `<div class="dir-info"><h3>${d.letter} ${d.name}</h3><p>${d.lead}</p>
    <ul>${d.pros.map(x => `<li>+ ${x}</li>`).join('')}${d.cons.map(x => `<li>− ${x}</li>`).join('')}</ul></div>`;
}

// ---- Live checks -------------------------------------------------------------------------------
// Each frame is measured as drawn: colours are read back from the browser (color-mix resolved),
// sizes from layout. Nothing here trusts the token values on paper.
function resolve(ph, cssValue, prop = 'color') {
  const probe = document.createElement('i');
  probe.style.cssText = `position:absolute;visibility:hidden;${prop}:${cssValue}`;
  ph.append(probe);
  const value = getComputedStyle(probe)[prop === 'color' ? 'color' : prop];
  probe.remove();
  return value;
}
const colorOf = (ph, name) => parseColor(resolve(ph, `var(--${name})`));

function measureFrame(ph) {
  const box = ph.getBoundingClientRect();
  // A frame shrunk to fit a phone screen is drawn at scale k: sizes are divided by k (true CSS px).
  const k = box.width / ph.offsetWidth || 1;
  // Type sizes: every element that holds text of its own, and the text fields.
  const sizes = new Set();
  for (const el of ph.querySelectorAll('*')) {
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (own || el.matches('input:not([type=checkbox]):not([type=radio]), textarea')) {
      const st = getComputedStyle(el);
      if (st.display !== 'none' && st.visibility !== 'hidden') sizes.add(Math.round(parseFloat(st.fontSize) * 10) / 10);
    }
  }
  // Tap targets: what a finger hits (a check row's label, a switch row's label, buttons, fields).
  const targets = [...ph.querySelectorAll('button, a[href], textarea, select, input:not([type=checkbox]):not([type=radio]), label.check, label.row-sw')]
    .map(el => el.getBoundingClientRect()).filter(r => r.width && r.height).map(r => ({ width: r.width / k, height: r.height / k }));
  const minH = Math.min(...targets.map(r => r.height)), minW = Math.min(...targets.map(r => r.width));
  const small = targets.filter(r => r.height < 43.5 || r.width < 43.5).length;
  // Anything drawn past the frame's edge (a row too wide for 360 px).
  const over = [...ph.querySelectorAll('*')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.width && (r.right > box.right + 0.5 || r.left < box.left - 0.5);
  }).map(el => el.className.baseVal ?? el.className).filter(Boolean);
  // Text that spills out of its own box (a title pushed under the buttons next to it): the box is
  // narrower than its content and does not clip (clipping with an ellipsis is deliberate).
  const spill = [...ph.querySelectorAll('*')].filter(el => {
    const st = getComputedStyle(el);
    return st.display !== 'inline' && st.overflowX === 'visible' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
  }).map(el => (el.className.baseVal ?? el.className) || el.tagName.toLowerCase());
  const chevs = [...ph.querySelectorAll('.chev')].map(el => el.getBoundingClientRect().width / k);
  const chevColor = ph.querySelector('.chev') ? parseColor(getComputedStyle(ph.querySelector('.chev')).stroke) : null;
  return { sizes, count: targets.length, minH, minW, small, over, spill, chevMin: Math.min(...chevs), chevColor };
}

function contrastRows(ph, dir) {
  const c = name => colorOf(ph, name);
  const rows = [
    ['Text on card', c('text'), c('surface'), 4.5],
    ['Text on page', c('text'), c('bg'), 4.5],
    ['Muted text on card', c('muted'), c('surface'), 4.5],
    ['Muted text on page', c('muted'), c('bg'), 4.5],
    ['Selected label on its fill', c('sel-ink'), c('sel-bg'), 4.5],
    [dir === 'a' || dir === 'c' ? 'Accent text on card' : 'Accent (fills, icons) on card', c('accent'), c('surface'), dir === 'a' || dir === 'c' ? 4.5 : 3],
    ['Control border on card', c('ctl-line'), c('surface'), 3],
  ];
  const chev = ph.querySelector('.chev');
  if (chev) rows.push(['Chevron on card', parseColor(getComputedStyle(chev).stroke), c('surface'), 3]);
  if (dir === 'c') rows.push(['Engaged green on card', c('accent-2'), c('surface'), 3], ['Warning amber on card', c('warn'), c('surface'), 3]);
  if (dir === 'd') rows.push(['Lens chip text', c('chip-ink'), c('chip-bg'), 4.5]);
  if (dir === 'a' && ph.dataset.scan === 'on') {
    // A letter on a darkened scanline row: the muted colour times (1 - 0.3), against black.
    const m = c('muted');
    rows.push(['Muted text on a scanline row', [m[0] * 0.7, m[1] * 0.7, m[2] * 0.7], c('bg'), 4.5]);
  }
  return rows.filter(([, a, b]) => a && b).map(([label, a, b, need]) => ({ label, ratio: contrast(a, b), need, a: toHex(a), b: toHex(b) }));
}

const badge = ok => `<b class="${ok ? 'pass' : 'fail'}">${ok ? 'PASS' : 'FAIL'}</b>`;
const chk = (ok, label, value) => `<div class="chk">${ok === null ? '<b class="info">INFO</b>' : badge(ok)}<span>${label}</span><em>${value}</em></div>`;

function runChecks() {
  const out = [];
  const dirs = S.view === 'all' ? DIR_IDS : [S.dir];
  for (const dir of dirs) {
    const phs = [...stage.querySelectorAll(`.ph[data-dir="${dir}"]`)];
    if (!phs.length) continue;
    const m = phs.map(ph => ({ ph, w: ph.offsetWidth, ...measureFrame(ph) }));
    const sizes = [...new Set(m.flatMap(x => [...x.sizes]))].sort((a, b) => a - b);
    const minH = Math.min(...m.map(x => x.minH)), minW = Math.min(...m.map(x => x.minW));
    const small = m.reduce((n, x) => n + x.small, 0), count = m.reduce((n, x) => n + x.count, 0);
    const narrowest = Math.min(...m.map(x => x.w));
    const narrow = m.filter(x => x.w === narrowest);
    const over = [...new Set(narrow.flatMap(x => x.over))];
    const spill = [...new Set(m.flatMap(x => x.spill))];
    const chevMin = Math.min(...m.map(x => x.chevMin));
    out.push(`<h3>${DIRS[dir].letter} ${DIRS[dir].name}</h3>`);
    out.push(chk(sizes.length <= 4, 'Type sizes', `${sizes.join(' / ')} px`));
    out.push(chk(small === 0, `Tap targets (${count})`, `smallest ${Math.round(minW)} × ${Math.round(minH)} px`));
    out.push(chk(chevMin >= 16, 'Chevron size', `${Math.round(chevMin)} px`));
    out.push(chk(over.length === 0, `Nothing past the edge at ${narrowest} px`, over.length ? over.slice(0, 3).join(', ') : 'none'));
    out.push(chk(spill.length === 0, 'No text spills out of its box', spill.length ? spill.slice(0, 3).join(', ') : 'none'));
    for (const row of contrastRows(m[m.length - 1].ph, dir)) {
      out.push(chk(row.ratio >= row.need, row.label, `${row.ratio.toFixed(1)}:1 (needs ${row.need})`));
    }
    for (const [role, label, scale] of [['head', 'Heading font', S.dirs[dir].hscale || 2], ['body', 'Body font', 1], ['values', 'Glasses values', S.dirs[dir].vscale || 1]]) {
      const f = role === 'values' && fontId(S.dirs[dir].values) === 'auto' ? AUTO_VALUES : fontOf(S.dirs[dir][role]);
      out.push(chk(null, label, f.bitmap ? `${f.name}, ${scale}x (${f.bitmap.height * scale} px line, G2 bitmap)` : `${f.name} (${f.google ? 'Google Fonts' : f.id.startsWith('local:') ? 'local file' : f.id === 'auto' ? 'default' : 'system'})`));
    }
    const body = typeSteps(dir).s2;
    out.push(chk(null, 'Text fields', `${body} px${body < 16 ? '; an iPhone zooms in on focus under 16 px' : ''}`));
  }
  out.push(...presetChecks(S.dir));
  // The glasses preview: green text over the scene's brightest 5 % (after the tint).
  if (stage.querySelector('.lens')) {
    const ratio = sceneContrast(S.scene);
    out.push(`<h3>Glasses preview</h3>`);
    out.push(ratio === null ? chk(null, `Green text over ${SCENES[S.scene].label}`, 'measuring…')
      : Number.isNaN(ratio) ? chk(null, `Green text over ${SCENES[S.scene].label}`, 'scene not readable')
        : chk(ratio >= 4.5, `Green text over ${SCENES[S.scene].label} (brightest 5 %)`, `${ratio.toFixed(1)}:1 (needs 4.5)`));
  }
  $('checks').innerHTML = `<div class="checks">${out.join('')}</div>`;
}

// Every accent preset of a direction, in the theme shown now: a hidden frame is drawn with that preset
// (the same frameStyle as the visible frames), its colours are read back, and (1) the preset's swatch
// must show exactly the accent that frame uses, (2) the accent must pass contrast for its uses: the
// selected label on its fill and the button label on the accent (4.5:1), the accent as text on a card
// (4.5:1 in A, C and D, where it colours text; 3:1 in B, where it only fills), and the accent against the
// page as a focus ring or switch (3:1). C's second accent must reach 3:1 on a card.
function presetChecks(dir) {
  const s = S.dirs[dir], d = DIRS[dir];
  const theme = d.themes.includes(s.theme) ? s.theme : d.themes[0];
  const kept = s.preset;
  const live = stage.querySelector(`.ph[data-dir="${dir}"]`);
  const swatches = [...document.querySelectorAll('#accent-swatches button[data-preset]')];
  const textNeed = dir === 'b' ? 3 : 4.5;
  const rows = [], mismatch = [];
  try {
    d.presets.forEach((p, i) => {
      s.preset = i;
      const probe = document.createElement('div');
      probe.className = 'ph';
      Object.assign(probe.dataset, { dir, theme, density: s.density, hf: isPixelHead(dir) ? 'pixel' : 'other' });
      probe.style.cssText = `${frameStyle(dir, 412)};position:absolute;left:-9999px;top:0;visibility:hidden`;
      stage.append(probe);
      const c = n => colorOf(probe, n);
      const accent = c('accent');
      const dots = swatches.find(b => Number(b.dataset.preset) === i)?.querySelectorAll('i') ?? [];
      const same = (el, want) => {
        const got = el ? parseColor(getComputedStyle(el).backgroundColor) : null;
        return got && want && got.slice(0, 3).every((v, k) => Math.abs(v - want[k]) < 1);
      };
      if (!same(dots[0], accent) || (d.second && !same(dots[1], c('accent-2')))) mismatch.push(p.name);
      if (i === kept && live && !same(dots[0], colorOf(live, 'accent'))) mismatch.push(`${p.name} (shown frame)`);
      const uses = [
        ['pill', contrast(c('sel-ink'), c('sel-bg')), 4.5],
        ['button', contrast(c('accent-ink'), accent), 4.5],
        ['text', contrast(accent, c('surface')), textNeed],
        ['ring', contrast(accent, c('bg')), 3],
        ...(d.second ? [['second', contrast(c('accent-2'), c('surface')), 3]] : []),
      ];
      const failed = uses.filter(([, r, need]) => r < need);
      const lowest = uses.reduce((a, b) => (b[1] / b[2] < a[1] / a[2] ? b : a));
      rows.push(chk(failed.length === 0, `${p.name} ${toHex(accent)}`,
        failed.length ? failed.map(([k, r, need]) => `${k} ${r.toFixed(1)} < ${need}`).join(', ') : `lowest ${lowest[1].toFixed(1)}:1 (${lowest[0]})`));
      probe.remove();
    });
  } finally {
    s.preset = kept;
  }
  return [`<h3>Accent presets (${theme})</h3>`,
    chk(mismatch.length === 0, 'Swatches show the colour they apply', mismatch.length ? mismatch.join(', ') : `${d.presets.length} of ${d.presets.length}`),
    ...rows];
}

// Draws the scene into a canvas (same origin, so its pixels can be read), darkens it by the tint and
// takes the 95th percentile of luminance: the green (#00ff00) must keep 4.5:1 against that.
const sceneContrastCache = {};
function sceneContrast(id) {
  if (id in sceneContrastCache) return sceneContrastCache[id];
  sceneContrastCache[id] = null;
  const keep = 1 - SCENES[id].scrim;
  const finish = lum => { sceneContrastCache[id] = (luminance([0, 255, 0]) + 0.05) / (lum + 0.05); runChecks(); };
  if (id === 'plain') { setTimeout(() => finish(luminance([0x2b * keep, 0x30 * keep, 0x36 * keep])), 0); return null; }
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 576; canvas.height = 288;
    const g = canvas.getContext('2d');
    g.drawImage(img, 0, 0, 576, 288);
    const data = g.getImageData(0, 0, 576, 288).data;
    const lums = [];
    for (let i = 0; i < data.length; i += 4) lums.push(luminance([data[i] * keep, data[i + 1] * keep, data[i + 2] * keep]));
    lums.sort((a, b) => a - b);
    finish(lums[Math.floor(lums.length * 0.95)]);
  };
  img.onerror = () => { sceneContrastCache[id] = NaN; runChecks(); };
  img.src = `img/scenes/${id}.svg`;
  return null;
}

// ---- Export ------------------------------------------------------------------------------------
function tokens(dir) {
  const ph = stage.querySelector(`.ph[data-dir="${dir}"]`);
  if (!ph) return null;
  const s = S.dirs[dir];
  const hex = name => { const c = colorOf(ph, name); return c ? toHex(c) : null; };
  const px = name => half(parseFloat(resolve(ph, `var(--${name})`, 'width')));
  const colorNames = ['bg', 'surface', 'surface-2', 'line', 'ctl-line', 'text', 'muted', 'accent', 'accent-ink', 'accent-2', 'ok', 'bad', 'warn'];
  if (dir === 'd') colorNames.push('chip-bg', 'chip-ink', 'chip-line');
  const st = getComputedStyle(ph);
  return {
    direction: { id: dir, name: DIRS[dir].name },
    theme: ph.dataset.theme,
    density: s.density,
    accentPreset: s.preset >= 0 ? DIRS[dir].presets[s.preset].name : 'custom',
    colors: Object.fromEntries(colorNames.map(n => [n, hex(n)])),
    fonts: {
      heading: { ...fontInfo(s.head, s.hscale || 2), weight: st.getPropertyValue('--head-weight').trim(), case: st.getPropertyValue('--head-case').trim(), tracking: st.getPropertyValue('--head-track').trim() },
      body: fontInfo(s.body),
      values: fontInfo(s.values, s.vscale || 1),
    },
    type: { base: s.type.base, ratio: s.type.ratio, overrides: { ...s.type.over }, s1: px('s1'), s2: px('s2'), s3: px('s3'), s4: px('s4'), title: px('title'), cardTitle: px('card-title'), readout: px('readout') },
    glassesPreview: { scene: S.scene, tint: SCENES[S.scene].scrim },
    space: { side: px('side'), pad: px('pad'), gap: px('gap'), stack: px('stack'), row: px('row'), tap: px('tap') },
    shape: dir === 'c' ? { cut: px('cut'), radius: 0, controlRadius: 0 } : { radius: px('r'), controlRadius: px('r-ctl') },
    rules: ['four type sizes', 'spacing 4/8/12/16/24', 'tap targets >= 44 px', 'segmented control for 2-4 options', 'chevrons 20 px, >= 3:1', 'one card header style', 'WCAG AA text 4.5:1, controls 3:1'],
  };
}

function writeExport() {
  const t = tokens(S.dir);
  if (!t) { $('export-box').value = ''; return; }
  if (S.exportFmt === 'json') { $('export-box').value = JSON.stringify(t, null, 2); return; }
  const lines = [
    `/* HUD Desk phone tokens: ${DIRS[S.dir].letter} ${t.direction.name}, ${t.theme}, ${t.density}, accent ${t.accentPreset}.`,
    '   From design/style-lab. Component rules: phone.css, .ph[data-dir="' + S.dir + '"]. */',
    ':root {',
    ...Object.entries(t.colors).filter(([, v]) => v).map(([k, v]) => `  --hd-${k}: ${v};`),
    ...['heading', 'body', 'values'].map(role => { const f = t.fonts[role]; return `  /* ${role}: ${f.name}; ${f.source}${f.bitmap ? `, ${f.bitmap.scale}x = ${f.bitmap.linePx} px line` : ''}; licence: ${f.licence || 'n/a'}${f.file ? `; ${f.file}` : ''}${f.url ? `; ${f.url}` : ''} */`; }),
    `  --hd-font-head: ${t.fonts.heading.stack};`,
    `  --hd-head-weight: ${t.fonts.heading.weight};`,
    `  --hd-head-case: ${t.fonts.heading.case};`,
    `  --hd-head-track: ${t.fonts.heading.tracking};`,
    `  --hd-font-body: ${t.fonts.body.stack};`,
    ...(t.fonts.values.stack ? [`  --hd-font-values: ${t.fonts.values.stack};`] : []),
    `  /* type: base ${t.type.base} px, ratio ${t.type.ratio}${Object.keys(t.type.overrides).length ? ', set by hand: ' + Object.keys(t.type.overrides).join(', ') : ''} */`,
    ...Object.entries(t.type).filter(([, v]) => typeof v === 'number').filter(([k]) => k !== 'base' && k !== 'ratio')
      .map(([k, v]) => `  --hd-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}: ${v}px;`),
    ...Object.entries(t.space).map(([k, v]) => `  --hd-${k}: ${v}px;`),
    ...Object.entries(t.shape).map(([k, v]) => `  --hd-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}: ${v}px;`),
    '}',
  ];
  $('export-box').value = lines.join('\n');
}

render();
