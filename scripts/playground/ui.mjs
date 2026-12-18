// HUD Desk Design System playground: state, controls, keyboard, persistence and export (docs/design-system.md
// 'Playground'). Eugene, 2026-12-18: "gen a html that I can play with ... with full keyboard navigation functionality
// and ability to tab and click on menus and use arrows up and down without having to pick up the mouse".
//
// Plain ESM with no build step of its own: scripts/build-playground.mjs bundles it (with the token module and the real
// company-view renderer) into docs/design-system/playground.html, and tests/design-playground.test.mjs drives it in
// linkedom. Every control is built from app/src/design/tokens.mjs (BASE_TOKENS, SYSTEM_SCHEMA), so a token added
// there appears here without edits.
//
// Keys (also in the '?' overlay): Tab / Shift+Tab move through menus and controls; Enter / Space open or close a menu;
// Up / Down change the focused control (Shift: bigger steps) or, on a menu title, move to the next title; Left / Right
// switch the preview screen; Esc closes the overlay or the menu around the focus; E exports; L switches dark / light;
// R resets to the chosen preset; ? shows the keys.

export const STORAGE_KEY = 'hud-desk-playground-v1';
export const GROUPS = ['Theme', 'Colour', 'Type', 'Buttons', 'Cards', 'Spacing', 'Charts', 'Share'];
export const SCREENS = [
  { id: 'company', label: 'Company view' }, { id: 'watchlist', label: 'Watchlist' }, { id: 'mail', label: 'Mail list' },
  { id: 'settings', label: 'Settings rows' }, { id: 'ai', label: 'AI settings' }, { id: 'components', label: 'Components' },
  { id: 'type', label: 'Type specimen' }, { id: 'share', label: 'PDF / image share' },
];
// The Share menu holds the share theme and the print type scale's one base size.
const SYSTEM_GROUP = [['Type', 'type'], ['Buttons', 'button'], ['Cards', 'card'], ['Spacing', 'spacing'], ['Charts', 'chart'], ['Share', 'share'], ['Share', 'print']];
// The colour-theme dropdown's sections, in order (colour-themes.mjs 'source').
const THEME_GROUPS = [['palette', 'Design system'], ['widget', 'From claude-usage-widget'], ['new', 'Blade Runner, Cyberpunk, VS Code, Bloomberg']];
const clone = value => JSON.parse(JSON.stringify(value));

// ---- Colour maths for Up / Down on a colour: change OKLCH lightness, keep hue and chroma (clip chroma to sRGB) ----
const toLin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
export function hexToOklch(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => toLin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
export function oklchToHex(L, C, h) {
  for (let c = C; c >= 0; c -= 0.004) {
    const a = c * Math.cos(h), b = c * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (rgb.every(v => v >= -0.0005 && v <= 1.0005)) return '#' + rgb.map(v => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('');
  }
  return null;
}
/** A colour one lightness step lighter (dir > 0) or darker; null at the end of the range. */
export function stepColour(hex, dir, big = false) {
  const [L, C, h] = hexToOklch(hex);
  const next = Math.min(1, Math.max(0, L + dir * (big ? 0.08 : 0.02)));
  const out = next === L ? null : oklchToHex(next, C, h);
  return out === hex.toLowerCase() ? null : out; // at the end of the range nothing changes
}

// ---- State ----
// Presets: the saved options first (docs/design-system/options/*.json, Eugene's exports: "set this as a new option 1
// ... i might try more options"), then the palettes. An option carries colours AND system; a palette carries colours
// and a system: an app theme (tokens.APP_THEMES) the shipped one (Option 1, Bloomberg analyst chart); the 1.0.406
// palette its own (LEGACY_SYSTEM); a phase-1 candidate the shipped one with the analyst chart in the one mapping.
// With nothing chosen the playground opens on the app's default theme (tokens.DEFAULT_THEME).
export function presetList(tokens, options = []) {
  return [...options.map(o => ({ id: o.id, name: o.name })), ...Object.entries(tokens.PALETTES).map(([id, p]) => ({ id, name: p.app ? `${p.name} (app)` : p.name }))];
}
export function initialState(tokens, preset = tokens.DEFAULT_THEME ?? 'current', options = []) {
  const option = options.find(o => o.id === preset);
  if (option) {
    return { preset: option.id, base: option.basedOn, mode: 'dark', screen: 'company', colourTheme: 'custom',
      colours: clone(option.colours), system: tokens.normalizeSystem(clone(option.system)) };
  }
  const id = tokens.PALETTES[preset] ? preset : (tokens.DEFAULT_THEME ?? 'current');
  const pal = tokens.PALETTES[id];
  const system = clone(pal.legacy && tokens.LEGACY_SYSTEM ? tokens.LEGACY_SYSTEM : tokens.SYSTEM);
  if (!pal.legacy && !pal.app) system.chart.anr = 'series';
  return { preset: id, base: id, mode: 'dark', screen: 'company', colourTheme: `palette-${id}`, colours: { dark: { ...pal.dark }, light: { ...pal.light } }, system };
}
/** A stored state if it is valid against the token schema, else null (a bad or old save is ignored, never trusted). */
export function parseStored(tokens, text, options = []) {
  try {
    const raw = JSON.parse(text);
    const system = tokens.normalizeSystem(raw?.system);
    const set = { palette: 'stored', colours: raw?.colours, system };
    if (tokens.validateTokenSet(set).length) return null;
    const known = presetList(tokens, options).some(p => p.id === raw.preset);
    const base = raw.base ?? raw.preset;
    if (!known || !tokens.PALETTES[base] || !['dark', 'light'].includes(raw.mode)) return null;
    return { preset: raw.preset, base, mode: raw.mode, screen: SCREENS.some(s => s.id === raw.screen) ? raw.screen : 'company',
      colourTheme: typeof raw.colourTheme === 'string' ? raw.colourTheme : 'custom', colours: clone(raw.colours), system };
  } catch { return null; }
}
/** The token set Eugene sends back: the schema app/src/design/tokens.mjs validateTokenSet checks. */
export function exportSet(tokens, state, now = new Date(), options = []) {
  const name = presetList(tokens, options).find(p => p.id === state.preset)?.name ?? state.preset;
  return { palette: `${name} (edited)`, basedOn: state.base, preset: state.preset, exported: now.toISOString(),
    colours: clone(state.colours), system: clone(state.system) };
}
/** The CSS a preview frame gets: the dark colours and the system in :root, the light colours under data-theme. */
export function previewCss(tokens, state) {
  const pal = { legacy: !!tokens.PALETTES[state.base]?.legacy, dark: state.colours.dark, light: state.colours.light };
  const root = [...tokens.paletteDeclarations('dark', pal), ...tokens.systemDeclarations(state.system)];
  return `:root { ${root.join(' ')} }\nhtml[data-theme="light"] { ${tokens.paletteDeclarations('light', pal).join(' ')} }`;
}

// ---- Controls: one descriptor per editable token ----
export function controlsFor(tokens, state, options = [], themes = []) {
  const presets = presetList(tokens, options);
  const out = [
    { group: 'Theme', id: 'preset', label: 'Preset', choices: presets.map(p => p.id), names: Object.fromEntries(presets.map(p => [p.id, p.name])),
      // A preset brings its colours and its system (an option's own, or the shipped one for a palette).
      get: () => state.preset, set: v => { const fresh = initialState(tokens, v, options); Object.assign(state, { preset: v, base: fresh.base, colourTheme: fresh.colourTheme, colours: fresh.colours, system: fresh.system }); } },
    { group: 'Theme', id: 'mode', label: 'Dark or light', choices: ['dark', 'light'], get: () => state.mode, set: v => { state.mode = v; } },
    { group: 'Theme', id: 'screen', label: 'Preview screen', choices: SCREENS.map(s => s.id), names: Object.fromEntries(SCREENS.map(s => [s.id, s.label])),
      get: () => state.screen, set: v => { state.screen = v; } },
  ];
  // The Colour menu's first control: a precomposed colour theme. It replaces the 22 colours (dark and light) and nothing
  // else; editing any single colour afterwards shows 'Custom'.
  // A dropdown (Eugene, 2026-12-18: "can you make that a drop down so i can see them? but i still want to be able to
  // click on it and use the keyboard to arrow and see the immediate change"): a native select, grouped by source;
  // Up / Down on it change the theme at once. A theme other than the shipped palette also turns the value chips to
  // the theme's accent (they are colours too), the shipped palette back to G2 green.
  if (themes.length) {
    out.push({ group: 'Colour', id: 'colour-theme', label: 'Colour theme', dropdown: true, choices: themes.map(th => th.id),
      groups: THEME_GROUPS.map(([source, label]) => ({ label, ids: themes.filter(th => th.source === source).map(th => th.id) })).filter(g => g.ids.length),
      names: { custom: 'Custom (edited)', ...Object.fromEntries(themes.map(th => [th.id, th.name])) },
      get: () => state.colourTheme ?? 'custom',
      set: v => {
        const th = themes.find(x => x.id === v);
        if (!th) return;
        state.colours = clone(th.colours);
        state.colourTheme = v;
        state.system.chip.style = v === 'palette-current' ? 'g2' : 'theme';
      } });
  }
  out.push({ group: 'Colour', id: 'chip-style', label: tokens.SYSTEM_SCHEMA.chip.style.label, rule: tokens.SYSTEM_SCHEMA.chip.style,
    choices: tokens.SYSTEM_SCHEMA.chip.style.choices, names: { g2: 'G2 green', theme: 'Theme accent' },
    get: () => state.system.chip.style, set: v => { state.system.chip.style = v; } });
  for (const token of tokens.BASE_TOKENS) {
    out.push({ group: 'Colour', id: `colour-${token}`, label: token, colour: true,
      get: () => state.colours[state.mode][token], set: v => { state.colours[state.mode][token] = v; state.colourTheme = 'custom'; } });
  }
  for (const [group, key] of SYSTEM_GROUP) {
    for (const [name, rule] of Object.entries(tokens.SYSTEM_SCHEMA[key])) {
      const fonts = name === 'uiFont' || name === 'valueFont';
      out.push({ group, id: `${key}-${name}`, label: rule.label, rule, choices: rule.choices,
        names: fonts ? Object.fromEntries(Object.entries(tokens.FONTS).map(([k, f]) => [k, f.label])) : undefined,
        get: () => state.system[key][name], set: v => { state.system[key][name] = v; } });
    }
  }
  return out;
}
/** Step a control's value: choices move one place (wrapping), numbers by step (Shift: big step), colours by lightness. */
export function stepValue(control, dir, big = false) {
  const value = control.get();
  if (control.colour) return stepColour(value, dir, big) ?? value;
  if (control.choices) {
    const list = control.choices, i = list.indexOf(value);
    return list[((i < 0 ? 0 : i) + dir + list.length) % list.length];
  }
  const { min, max, step, big: bigStep } = control.rule;
  const next = value + dir * (big ? (bigStep ?? step * 4) : step);
  return Math.round(Math.min(max, Math.max(min, next)) * 1000) / 1000;
}
export function valueText(control) {
  const v = control.get();
  if (control.names) return control.names[v] ?? String(v);
  if (control.rule?.unit) return `${v} ${control.rule.unit}`;
  if (control.id === 'button-radius' && v === 999) return 'pill';
  return String(v);
}

// ---- The page ----
const KEYS = [
  ['Tab / Shift+Tab', 'next / previous menu or control'], ['Enter or Space', 'open or close a menu'],
  ['Up / Down', 'change the focused value (on a menu title: next title)'], ['Shift+Up / Down', 'bigger steps'],
  ['Left / Right', 'previous / next preview screen'], ['Enter on a colour', 'type a hex value'], ['Esc', 'close the overlay or the menu'],
  ['E', 'export the token set (JSON)'], ['L', 'dark / light'], ['R', 'reset to the preset'], ['?', 'this list'],
];

/**
 * Builds the playground in `doc`. host: { tokens, storage?, frames: { render(state, css) }, download?(name, text) }.
 * Returns the API tests use: state, controls, focus helpers, exportSet, keydown.
 */
export function createPlayground(doc, host) {
  const { tokens } = host;
  const options = host.options ?? [];
  const themes = host.colourThemes ?? [];
  const storage = host.storage ?? null;
  let state = (storage && parseStored(tokens, storage.getItem(STORAGE_KEY) ?? '', options)) || initialState(tokens, options[0]?.id ?? 'current', options);
  const el = (tag, attrs = {}, ...kids) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v === undefined || v === null) continue;
      if (k === 'class') node.className = v; else if (k === 'text') node.textContent = v; else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids) node.append(kid);
    return node;
  };

  const panel = doc.getElementById('pg-panel');
  const status = doc.getElementById('pg-status');
  let controls = [];
  const rows = new Map();
  const menus = new Map();

  function save() { try { storage?.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked: changes stay in this page */ } }
  function announce(text) { if (status) status.textContent = text; }
  function apply() {
    host.frames?.render(state, previewCss(tokens, state));
    for (const control of controls) paintRow(control);
    save();
  }
  function paintRow(control) {
    const row = rows.get(control.id);
    if (!row) return;
    const select = row.querySelector('.pg-select');
    if (select) {
      // A browser sets the value directly; a DOM without a settable value (tests) gets the selected attribute.
      try { select.value = control.get(); } catch {
        for (const option of select.querySelectorAll('option')) {
          if (option.getAttribute('value') === control.get()) option.setAttribute('selected', ''); else option.removeAttribute('selected');
        }
      }
      return;
    }
    const value = row.querySelector('.pg-value');
    value.setAttribute('aria-valuetext', valueText(control));
    row.querySelector('.pg-text').textContent = valueText(control);
    value.title = valueText(control); // the whole name when a long one is cut short
    const swatch = row.querySelector('.pg-swatch');
    if (swatch) swatch.style.background = control.get();
  }
  function change(control, next) {
    if (next === control.get()) return;
    control.set(next);
    if (control.id === 'preset' || control.id === 'colour-theme') rebuildColourRows(); // values shown in other rows change
    apply();
    const extra = control.id === 'colour-theme' && host.describeColours ? ` · ${host.describeColours(state.colours)}` : '';
    announce(`${control.label}: ${valueText(control)}${extra}`);
  }

  function buildRow(control) {
    if (control.dropdown) return buildDropdown(control);
    const value = el('div', { class: 'pg-value', role: 'spinbutton', tabindex: 0, 'aria-label': control.label, 'data-control': control.id });
    if (control.colour) value.append(el('span', { class: 'pg-swatch', 'aria-hidden': 'true' }));
    value.append(el('span', { class: 'pg-text' }));
    const minus = el('button', { type: 'button', class: 'pg-step', tabindex: -1, 'aria-hidden': 'true', text: '−' });
    const plus = el('button', { type: 'button', class: 'pg-step', tabindex: -1, 'aria-hidden': 'true', text: '+' });
    minus.addEventListener('click', () => { change(control, stepValue(control, -1)); value.focus(); });
    plus.addEventListener('click', () => { change(control, stepValue(control, 1)); value.focus(); });
    // A click on the value: a choice moves on one; a colour opens the text field (mouse users also get the − / +).
    value.addEventListener('click', () => { if (control.colour) editColour(control, value); else if (control.choices) change(control, stepValue(control, 1)); });
    value.addEventListener('keydown', event => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        change(control, stepValue(control, event.key === 'ArrowUp' ? 1 : -1, event.shiftKey));
      } else if (event.key === 'Enter' && control.colour) {
        event.preventDefault();
        editColour(control, value);
      }
    });
    const row = el('div', { class: 'pg-row' }, el('span', { class: 'pg-label', text: control.label }), minus, value, plus);
    rows.set(control.id, row);
    paintRow(control);
    return row;
  }
  function buildDropdown(control) {
    const select = el('select', { class: 'pg-select', 'aria-label': control.label, 'data-control': control.id });
    select.append(el('option', { value: 'custom', disabled: true, text: control.names.custom }));
    for (const group of control.groups) {
      const optgroup = el('optgroup', { label: group.label });
      for (const id of group.ids) optgroup.append(el('option', { value: id, text: control.names[id] }));
      select.append(optgroup);
    }
    // 'input' fires as the arrow keys move a closed select and when a choice is clicked: the change shows at once.
    const pick = () => change(control, select.value);
    select.addEventListener('input', pick);
    select.addEventListener('change', pick);
    const row = el('div', { class: 'pg-row pg-row-wide' }, el('span', { class: 'pg-label', text: control.label }), select);
    rows.set(control.id, row);
    paintRow(control);
    return row;
  }
  // Enter on a colour (or a click): an inline #rrggbb field; Enter keeps a valid value, Esc or leaving cancels.
  function editColour(control, value) {
    const input = el('input', { class: 'pg-hex', value: control.get(), 'aria-label': `${control.label} hex`, maxlength: 7, spellcheck: 'false' });
    value.after(input);
    value.hidden = true;
    input.focus();
    input.select?.();
    const done = keep => {
      if (!input.isConnected) return;
      const text = input.value.trim().toLowerCase();
      input.remove();
      value.hidden = false;
      if (keep && /^#[0-9a-f]{6}$/.test(text)) change(control, text);
      else if (keep) announce(`${control.label}: ${text} is not a #rrggbb colour`);
      value.focus();
    };
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); done(true); }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); done(false); }
    });
    input.addEventListener('blur', () => done(false));
  }

  function buildMenu(group) {
    const id = `pg-menu-${group.toLowerCase()}`;
    const title = el('button', { type: 'button', class: 'pg-menu', id: `${id}-title`, 'aria-expanded': group === 'Theme' ? 'true' : 'false', 'aria-controls': id, text: group });
    const body = el('div', { class: 'pg-body', id, role: 'group', 'aria-labelledby': `${id}-title`, hidden: group !== 'Theme' });
    title.addEventListener('click', () => toggleMenu(group));
    title.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      event.stopPropagation();
      const titles = [...panel.querySelectorAll('.pg-menu')];
      const next = titles[(titles.indexOf(title) + (event.key === 'ArrowDown' ? 1 : -1) + titles.length) % titles.length];
      next.focus();
    });
    menus.set(group, { title, body });
    return el('section', { class: 'pg-group' }, title, body);
  }
  function toggleMenu(group, open) {
    const { title, body } = menus.get(group);
    const next = open ?? title.getAttribute('aria-expanded') !== 'true';
    title.setAttribute('aria-expanded', String(next));
    body.hidden = !next;
  }
  function fillMenus() {
    controls = controlsFor(tokens, state, options, themes);
    rows.clear();
    for (const group of GROUPS) menus.get(group).body.replaceChildren();
    for (const control of controls) menus.get(control.group).body.append(buildRow(control));
    const theme = menus.get('Theme').body;
    const reset = el('button', { type: 'button', class: 'pg-action', id: 'pg-reset', text: 'Reset to preset (R)' });
    const exp = el('button', { type: 'button', class: 'pg-action', id: 'pg-export', text: 'Export JSON (E)' });
    reset.addEventListener('click', resetToPreset);
    exp.addEventListener('click', doExport);
    theme.append(el('div', { class: 'pg-actions' }, reset, exp));
  }
  function rebuildColourRows() {
    // The colour rows show the mode being edited; the preset and mode change what they point at.
    const focusedId = doc.activeElement?.getAttribute?.('data-control');
    fillMenus();
    if (focusedId) panel.querySelector(`[data-control="${focusedId}"]`)?.focus();
  }

  function resetToPreset() {
    const keep = { mode: state.mode, screen: state.screen };
    state = { ...initialState(tokens, state.preset, options), ...keep };
    rebuildColourRows();
    apply();
    announce(`Reset to ${presetList(tokens, options).find(p => p.id === state.preset)?.name}`);
  }
  function doExport() {
    const set = exportSet(tokens, state, new Date(), options);
    const problems = tokens.validateTokenSet(set);
    if (problems.length) { announce(`Export refused: ${problems[0]}`); return null; }
    const text = JSON.stringify(set, null, 2);
    host.download?.(`hud-desk-tokens-${set.preset}.json`, text);
    const out = doc.getElementById('pg-export-text');
    if (out) { out.value = text; doc.getElementById('pg-export-box').hidden = false; }
    announce('Exported: hud-desk-tokens JSON (also shown below the menus to copy)');
    return set;
  }
  function moveScreen(dir) {
    const i = SCREENS.findIndex(s => s.id === state.screen);
    state.screen = SCREENS[(i + dir + SCREENS.length) % SCREENS.length].id;
    apply();
    announce(`Screen: ${SCREENS.find(s => s.id === state.screen).label}`);
  }
  function overlay(show) {
    const box = doc.getElementById('pg-keys');
    if (!box) return;
    box.hidden = show === undefined ? !box.hidden : !show;
    if (!box.hidden) box.querySelector('button')?.focus();
  }

  function keydown(event) {
    const target = event.target;
    // A field or a dropdown keeps its own keys (typing, type-to-find, Left / Right in a select); Esc still works.
    const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT';
    if (event.key === 'Escape') {
      const keys = doc.getElementById('pg-keys');
      if (keys && !keys.hidden) { overlay(false); return; }
      const group = target?.closest?.('.pg-group');
      const title = group?.querySelector('.pg-menu');
      if (title && title.getAttribute('aria-expanded') === 'true') { toggleMenu(title.textContent, false); title.focus(); }
      return;
    }
    if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); moveScreen(event.key === 'ArrowRight' ? 1 : -1); }
    else if (event.key === '?') { event.preventDefault(); overlay(); }
    else if (event.key === 'e' || event.key === 'E') { event.preventDefault(); doExport(); }
    else if (event.key === 'l' || event.key === 'L') { event.preventDefault(); state.mode = state.mode === 'dark' ? 'light' : 'dark'; rebuildColourRows(); apply(); announce(`Mode: ${state.mode}`); }
    else if (event.key === 'r' || event.key === 'R') { event.preventDefault(); resetToPreset(); }
  }

  // Build: menus, the keys overlay, the export box.
  panel.replaceChildren(...GROUPS.map(buildMenu));
  fillMenus();
  const keysBox = doc.getElementById('pg-keys');
  if (keysBox) {
    const close = el('button', { type: 'button', class: 'pg-action', text: 'Close (Esc)' });
    close.addEventListener('click', () => overlay(false));
    keysBox.replaceChildren(el('h2', { text: 'Keys' }), el('dl', {}, ...KEYS.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])), close);
  }
  doc.getElementById('pg-help')?.addEventListener('click', () => overlay());
  doc.addEventListener('keydown', keydown);
  apply();

  return {
    get state() { return state; },
    get controls() { return controls; },
    control: id => controls.find(c => c.id === id),
    openAll: () => GROUPS.forEach(g => toggleMenu(g, true)),
    presetName: () => presetList(tokens, options).find(p => p.id === state.preset)?.name ?? state.preset,
    toggleMenu, exportSet: () => exportSet(tokens, state, new Date(), options), doExport, keydown, moveScreen,
  };
}
